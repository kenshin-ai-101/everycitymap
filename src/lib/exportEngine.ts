/**
 * [INPUT]: 依赖 maplibre-gl 离屏渲染，依赖 ./mapStyle、./deconstructStyle、./roadHierarchyStyle 与 ./heightBandStyle 的样式，依赖城市 slug 与 ./thematic 的专题状态和图例，依赖 ./posterTypography 的脚本感知标题排版
 * [OUTPUT]: 对外提供 captureDeconstructPlates、renderHighResPoster(Blob)、renderShareCardFromCanvas、formatCoordinates、triggerBlobDownload/triggerDataUrlDownload
 * [POS]: lib 的离屏渲染引擎，被 StudioWorkspace（六层拆解）与 ExportStudioOverlay/ShareModal（海报、分享卡）调用；onProgress 只承诺百分比语义；饮食与公共生活专题时在海报右上角合成对应图例；
 *        城市潮汐 GeoJSON 与实时地图复用城市 slug 和时段；地理范围由取景框宽度决定，输出分辨率只改变 pixelRatio
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as maplibregl from 'maplibre-gl';
import JSZip from 'jszip';
import { getTheme } from './themes';
import { buildMapStyle } from './mapStyle';
import { buildDeconstructStyle } from './deconstructStyle';
import { buildRoadHierarchyStyle } from './roadHierarchyStyle';
import { SECTION_AXES, SECTION_AXIS_MIN_ZOOM } from './sectionAxes';
import { buildHeightBandStyle } from './heightBandStyle';
import type { ThematicState } from './thematic';
import type { CityBoundaryGeometry } from './cityBoundary';
import {
  createFoodPointCollector,
  drawFoodLegend,
  type FoodLegendLabels,
} from './thematic/foodLegend';
import {
  createPublicLifePointCollector,
  drawPublicLifeLegend,
  type PublicLifeLegendLabels,
} from './thematic/publicLifeLegend';
import { chooseSectionGrid } from './sectionGeometry';
import {
  drawFittedPosterTitle,
  drawPosterTitle,
  getPosterFontFamily,
  POSTER_DISPLAY_SPACING_EM,
} from './posterTypography';
import { ensureMapProtocols } from './mapProtocols';
import { createMapLibreWithFallback } from './webglSupport';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  DeconstructPlate,
  GpxRoute,
  MapLayerVisibility,
  PosterFontStyle,
  PosterOverlayStyle,
  ThemeColorTriplet,
  SectionAxisId,
  ThemeId,
} from './types';
import { computeSolarInfo, getAtmosphereVisuals } from './atmosphere';
import {
  computeHolidayArtworkRect,
  drawHolidayPosterBackdrop,
  drawHolidayPosterOrnamentsAndFooter,
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayFrameId,
} from './holidayFrames';


/* 海报尺度常量：见 renderHighResPosterCanvas 中“统一画面尺度” */
const FALLBACK_FRAME_LONG_EDGE_CSS = 760;
/** 设计尺寸的目标长边（CSS px）：小取景框会被放大到此尺寸以获得更丰富的瓦片细节 */
const DESIGN_LONG_EDGE_CSS = 1400;
const MAX_DETAIL_SCALE = 2;
const MAX_CANVAS_EDGE = 4096;

export function waitForMapIdle(map: maplibregl.Map, timeoutMs = 14000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    };
    const timer = setTimeout(done, timeoutMs);
    map.once('idle', done);
    if (map.loaded() && map.areTilesLoaded()) {
      requestAnimationFrame(() => {
        if (!settled && map.areTilesLoaded()) done();
      });
    }
  });
}

/** 覆盖率低于此值的透明图板视为“当前尺度无数据”（0.05%） */
const SPARSE_COVERAGE = 0.0005;

/** 降采样到 1/10 统计非透明像素占比；只读一次 WebGL 画布，开销约数毫秒 */
function measureCoverage(source: HTMLCanvasElement): number {
  const w = Math.max(1, Math.round(source.width / 10));
  const h = Math.max(1, Math.round(source.height / 10));
  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 1;
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let filled = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 10) filled++;
  return filled / (w * h);
}

function waitTwoFrames(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
}

export type DeconstructAreaSpan = 'metro' | 'current' | 'detail';

export interface CaptureDeconstructOptions {
  camera: CameraState;
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  areaSpan?: DeconstructAreaSpan;
  /** Exact user box-selected geographic area [west, south, east, north] from Area Crop mode */
  customAreaBbox?: BBox;
  viewportWidth?: number;
  viewportHeight?: number;
  cityBbox?: BBox;
  /** 剖面切分轴：决定分层清单与切片样式 */
  axis?: SectionAxisId;
  onProgress?: (stepIndex: number, label: string) => void;
}

export interface DeconstructCaptureView {
  container: HTMLDivElement;
  map: maplibregl.Map;
  width: number;
  height: number;
}

/**
 * 按剖面取景规则创建离屏 MapLibre 视图：分层截图与生长胶片共用同一套机位换算，保证两者像素级对齐。
 * 画布尺寸只改变清晰度，不改变地理范围（缩放随宽度等比换算）。
 */
export function createDeconstructCaptureView(
  options: CaptureDeconstructOptions,
  style: maplibregl.StyleSpecification,
  width: number,
  height: number
): DeconstructCaptureView {
  const {
    camera,
    areaSpan = 'current',
    customAreaBbox,
    viewportWidth = 1440,
    cityBbox,
    axis = 'vertical',
  } = options;

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-12000px';
  container.style.top = '0';
  container.style.width = `${width}px`;
  container.style.height = `${height}px`;
  container.style.pointerEvents = 'none';
  container.style.opacity = '0';
  document.body.appendChild(container);

  const viewportScaleZoomOffset = Math.log2(width / Math.max(640, viewportWidth));
  const pitchRad = (Math.max(0, Math.min(68, camera.pitch)) * Math.PI) / 180;
  const pitchComp = -Math.log2(1 / Math.max(0.45, Math.cos(pitchRad))) * 0.25;
  const spanOffset = areaSpan === 'detail' ? 1.5 : areaSpan === 'metro' ? -0.9 : 0;
  const renderZoom = Math.max(
    5.5,
    Math.min(15.5, camera.zoom + viewportScaleZoomOffset + pitchComp + spanOffset)
  );

  if (typeof window !== 'undefined') {
    maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
    ensureMapProtocols();
  }

  const map = createMapLibreWithFallback({
    container,
    style,
    center: [camera.lng, camera.lat],
    zoom: renderZoom,
    bearing: camera.bearing,
    pitch: 0,
    interactive: false,
    attributionControl: false,
    pixelRatio: 1,
    fadeDuration: 0,
    canvasContextAttributes: {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      premultipliedAlpha: true,
    },
  });

  // Priority 1: Exact user box-selected geographic Area from interactive Area Crop mode!
  if (customAreaBbox) {
    map.fitBounds(
      [
        [customAreaBbox[0], customAreaBbox[1]],
        [customAreaBbox[2], customAreaBbox[3]],
      ],
      {
        padding: 0,
        bearing: camera.bearing,
        pitch: 0,
        duration: 0,
        maxZoom: 16.5,
      }
    );
  } else if (areaSpan === 'metro' && cityBbox) {
    map.fitBounds(
      [
        [cityBbox[0], cityBbox[1]],
        [cityBbox[2], cityBbox[3]],
      ],
      {
        padding: 48,
        bearing: 0,
        pitch: 0,
        duration: 0,
        maxZoom: 14.5,
      }
    );
  }

  // 部分切分轴依赖高缩放瓦片字段（如建筑高度仅在 z14）：取景放大到下限，中心不变
  const minZoom = SECTION_AXIS_MIN_ZOOM[axis];
  if (minZoom !== undefined && map.getZoom() < minZoom) map.jumpTo({ zoom: minZoom });

  return { container, map, width, height };
}

/**
 * Captures one ultra-crisp 2× supersampled plate per city-section layer: 4:3 (2400×1800) architectural map plates from real OSM vector geometry.
 * Aligns 1:1 with the live 3D/2D Studio viewport center & geographic extent:
 * - Accounts for live viewport -> 2400×1800 scale ratio (+log2(2400 / viewportW))
 * - Accounts for 3D tilt perspective foreshortening (-log2(1 / cos(pitch)) * 0.55)
 * - Supports full metropolitan cityBbox framing ('metro'), exact live view ('current'), or close blocks ('detail')
 * - Zero artificial zoom floor so massive metropolitan cities (Beijing z8.7, Shanghai z9.4, LA z9.8) capture in full!
 */
export async function captureDeconstructPlates(
  options: CaptureDeconstructOptions
): Promise<DeconstructPlate[]> {
  const { themeId, customColors, axis = 'vertical', onProgress } = options;

  // Match exact geographic extent of live viewport onto 2760×2070 (4:3) canvas:
  // Naturally crosses into native z10 vector & DEM detail even for huge metros like Beijing (z9.15 -> z10.02),
  // revealing airport footprints (aeroway), universities, hospitals, and 2,000+ dense urban zones directly!
  const plateWidth = 2760;
  const plateHeight = 2070; // crisp 4:3 supersampled plates

  const sectionLayers = SECTION_AXES[axis];
  const style =
    axis === 'roads'
      ? buildRoadHierarchyStyle(themeId, customColors)
      : axis === 'heights'
        ? buildHeightBandStyle(themeId, customColors)
        : buildDeconstructStyle(themeId, customColors);

  const { container, map } = createDeconstructCaptureView(
    options,
    style,
    plateWidth,
    plateHeight
  );

  try {
    onProgress?.(0, 'Streaming 4× HD city geometry…');
    await waitForMapIdle(map, 22000);

    const allStyleLayerIds = map.getStyle().layers.map((l: maplibregl.LayerSpecification) => l.id);
    const bounds = map.getBounds();
    const capturedBbox: BBox = [
      bounds.getWest(),
      bounds.getSouth(),
      bounds.getEast(),
      bounds.getNorth(),
    ];
    const capturedZoom = map.getZoom();
    const plates: DeconstructPlate[] = [];

    for (let i = 0; i < sectionLayers.length; i++) {
      const meta = sectionLayers[i];
      onProgress?.(i + 1, `Splitting ${meta.index} · ${meta.name}…`);

      for (const lid of allStyleLayerIds) {
        const shouldShow = lid.startsWith(meta.prefix);
        try {
          map.setLayoutProperty(lid, 'visibility', shouldShow ? 'visible' : 'none');
        } catch {
          // ignore
        }
      }

      map.triggerRepaint();
      await waitTwoFrames();
      await waitForMapIdle(map, 6000);

      const dataUrl = map.getCanvas().toDataURL('image/png');

      plates.push({
        ...meta,
        dataUrl,
        width: plateWidth,
        height: plateHeight,
        sparse: !meta.opaque && measureCoverage(map.getCanvas()) < SPARSE_COVERAGE,
        bbox: capturedBbox,
        zoom: capturedZoom,
      });
    }

    return plates;
  } finally {
    map.remove();
    container.remove();
  }
}

export function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir} · ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

/** 边缘渐隐高度占地图区的比例：上下各四分之一淡出到画布底色 */
const EDGE_FADE_RATIO = 0.25;

/** 把 3/6 位十六进制底色转成带透明度的 rgba，用于渐隐渐变 */
function hexToRgba(hex: string, alpha: number): string {
  const raw = hex.trim().replace(/^#/, '');
  const normalized =
    raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return `rgba(0,0,0,${alpha})`;
  }
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export interface RenderPosterOptions {
  width: number;
  height: number;
  camera: CameraState;
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  /** 专题层随海报一起导出（所见即所得） */
  thematic?: ThematicState;
  citySlug?: string;
  /** City bounds used to clip city-scoped GHSL imagery */
  cityBounds?: BBox;
  cityBoundary?: CityBoundaryGeometry | null;
  /** 饮食版图的海报图例文案（由 UI 按当前语言注入）；仅 thematic.id === 'food' 时生效 */
  foodLegend?: FoodLegendLabels;
  /** 公共生活版图的海报图例文案（由 UI 按当前语言注入） */
  publicLifeLegend?: PublicLifeLegendLabels;
  /**
   * Step 1 取景框（整张海报）在屏幕上的实测 CSS 宽度。它定义了“海报像素 ↔ 屏幕地图像素”的比例，
   * 是预览与各档成品共享同一地理范围的唯一依据；缺省时按 760px 长边估算
   */
  frameCssWidth?: number;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  timezone: string;
  route?: GpxRoute | null;
  posterStyle: PosterOverlayStyle;
  /** 海报标题字体风格（衬线 / 无衬线 / 等宽） */
  posterFont?: PosterFontStyle;
  title: string;
  showCityName?: boolean;
  subtitle: string;
  showCoords: boolean;
  giftMark?: GiftMarkId;
  holidayFrame?: HolidayFrameId;
  holidayGreeting?: string;
  includeSignature?: boolean;
  /** 地图上下边缘渐隐到画布底色 */
  edgeFade?: boolean;
  onProgress?: (pct: number, status: string) => void;
}

/**
 * Renders a high-resolution map poster canvas (1080p, 4K, or true tiled 8000 × 8000px!)
 * directly in the browser with crisp vector typography & framing.
 */
async function renderHighResPosterCanvas(
  opts: RenderPosterOptions
): Promise<HTMLCanvasElement> {
  const {
    width,
    height,
    camera,
    themeId,
    customColors,
    thematic,
    citySlug,
    cityBounds,
    cityBoundary,
    foodLegend,
    publicLifeLegend,
    frameCssWidth,
    mode,
    layers,
    atmosphere,
    timezone,
    route,
    posterStyle,
    posterFont = 'serif',
    title,
    showCityName = true,
    subtitle,
    showCoords,
    giftMark = 'none',
    holidayFrame = 'none',
    holidayGreeting = 'Merry Christmas 2026',
    includeSignature = false,
    edgeFade = false,
    onProgress,
  } = opts;

  const theme = getTheme(themeId);
  onProgress?.(8, 'Preparing high-resolution viewport…');

  const isHoliday = holidayFrame !== 'none';
  const holidayRect = isHoliday ? computeHolidayArtworkRect(width, height) : null;
  const isGallery = !isHoliday && posterStyle === 'gallery';
  const isSwiss = !isHoliday && posterStyle === 'swiss';

  const padX = holidayRect ? holidayRect.artX : isGallery ? Math.round(width * 0.068) : 0;
  const padTop = holidayRect ? holidayRect.artY : isGallery ? Math.round(height * 0.055) : 0;
  const padBottom = holidayRect
    ? height - holidayRect.artY - holidayRect.artH
    : isGallery
      ? Math.round(height * 0.165)
      : isSwiss
        ? Math.round(height * 0.12)
        : 0;

  const mapDestW = holidayRect ? holidayRect.artW : width - padX * 2;
  const mapDestH = holidayRect ? holidayRect.artH : height - padTop - padBottom;

  const isFlat = mode === '2d' || camera.pitch < 4;
  // Use true 2×2 tiled MapLibre rendering for ultra-HD flat posters (>3600px, up to 8000×8000px!)
  const useTiled2x2 = isFlat && Math.max(mapDestW, mapDestH) > 3600;

  const tileDestW = useTiled2x2 ? Math.ceil(mapDestW / 2) : mapDestW;
  const tileDestH = useTiled2x2 ? Math.ceil(mapDestH / 2) : mapDestH;

  /* ----------------------------------------------------------------------
   * 统一画面尺度（预览 = 成品的缩小版）
   * 1. 由取景框实测宽度得到“海报像素 ↔ 屏幕 CSS 像素”比例，换算出地图区在屏幕上的 CSS 尺寸；
   * 2. 设计尺寸 = 该尺寸 × detailScale（只取决于取景框，与输出分辨率无关），缩放级别随之确定；
   * 3. 输出分辨率只通过 pixelRatio 体现——地理范围、道路粗细、标注大小、瓦片细节在各档完全一致。
   * -------------------------------------------------------------------- */
  const frameW =
    frameCssWidth && frameCssWidth > 0
      ? frameCssWidth
      : (FALLBACK_FRAME_LONG_EDGE_CSS * width) / Math.max(width, height);
  const posterPxPerFrameCss = width / frameW;
  const mapFrameCssW = mapDestW / posterPxPerFrameCss;
  const mapFrameCssH = mapDestH / posterPxPerFrameCss;
  const detailScale = Math.min(
    MAX_DETAIL_SCALE,
    Math.max(1, DESIGN_LONG_EDGE_CSS / Math.max(mapFrameCssW, mapFrameCssH))
  );
  const targetZoom = Math.max(1, camera.zoom + Math.log2(detailScale));
  const tileCssW = (mapFrameCssW * detailScale) / (useTiled2x2 ? 2 : 1);
  const tileCssH = (mapFrameCssH * detailScale) / (useTiled2x2 ? 2 : 1);
  const renderW = Math.max(1, Math.round(tileCssW));
  const renderH = Math.max(1, Math.round(tileCssH));
  // 单块画布不超过 MAX_CANVAS_EDGE；超出时（仅 3D 大图不分块）退化为放大绘制
  const desiredPixelRatio = Math.min(
    tileDestW / renderW,
    MAX_CANVAS_EDGE / Math.max(renderW, renderH)
  );

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = `${renderW}px`;
  container.style.height = `${renderH}px`;
  container.style.pointerEvents = 'none';
  container.style.opacity = '0';
  document.body.appendChild(container);

  const style = buildMapStyle(themeId, {
    mode,
    layers,
    isolatedLayer: 'all',
    includeTerrainDem: true,
    customColors,
    thematic,
    citySlug,
    cityBounds,
    cityBoundary,
  });


  let map: maplibregl.Map | null = null;
  try {
    if (typeof window !== 'undefined') {
      maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
      ensureMapProtocols();
    }
    map = createMapLibreWithFallback({
      container,
      style,
      center: [camera.lng, camera.lat],
      zoom: targetZoom,
      bearing: camera.bearing,
      pitch: mode === '3d' ? camera.pitch : 0,
      interactive: false,
      attributionControl: false,
      pixelRatio: desiredPixelRatio,
      fadeDuration: 0,
      canvasContextAttributes: {
        antialias: true,
        preserveDrawingBuffer: true,
      },
    });

    onProgress?.(25, 'Streaming vector tiles & 3D geometry…');
    await waitForMapIdle(map, 18000);

    // Apply solar directional light
    const solar = computeSolarInfo(
      camera.lat,
      camera.lng,
      atmosphere.month,
      atmosphere.minutes,
      timezone
    );
    const visuals = getAtmosphereVisuals(atmosphere, solar, theme.isDarkUi);
    try {
      map.setLight({
        anchor: 'map',
        color: visuals.lightColor,
        intensity: visuals.lightIntensity,
        position: visuals.lightPosition,
      });
    } catch {
      // ignore
    }

    // Add GPX route if present
    if (route && route.points.length >= 2) {
      map.addSource('export-route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: route.points.map((pt) => [pt.lng, pt.lat]),
          },
        },
      });
      map.addLayer({
        id: 'export-route-halo',
        type: 'line',
        source: 'export-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': theme.isDarkUi ? '#000000' : '#ffffff',
          'line-width': route.width * 2.1,
          'line-opacity': 0.7,
        },
      });
      map.addLayer({
        id: 'export-route-line',
        type: 'line',
        source: 'export-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': route.color,
          'line-width': route.width * 1.25,
          'line-opacity': 0.96,
        },
      });
      await waitTwoFrames();
      await waitForMapIdle(map, 4000);
    }

    // 饮食版图：从海报自己的离屏地图统计，范围与画面严格一致（分块渲染时逐块累积）
    const foodCollector =
      thematic?.id === 'food' && foodLegend ? createFoodPointCollector() : null;
    const publicLifeCollector =
      thematic?.id === 'publicLife' && publicLifeLegend ? createPublicLifePointCollector() : null;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const ctx = outCanvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 主题真实底色（跟随自定义 Base 色槽），用于渐隐画报与边缘渐隐，确保过渡零色差
    const themeBaseBg = customColors?.[0] || theme.palette.background;
    const isMinimalPoster = !isHoliday && posterStyle === 'poster';
    const matBg = isMinimalPoster
      ? themeBaseBg
      : theme.isDarkUi
        ? '#0d1016'
        : '#fbfaf7';
    const posterAccentInk = theme.posterText || (theme.isDarkUi ? '#f4f6fa' : '#14171c');
    const textInk = isMinimalPoster
      ? posterAccentInk
      : theme.isDarkUi
        ? '#f4f6fa'
        : '#14171c';
    const mutedInk = isMinimalPoster
      ? hexToRgba(posterAccentInk, 0.72)
      : theme.isDarkUi
        ? 'rgba(244,246,250,0.62)'
        : 'rgba(20,23,28,0.56)';
    const ruleInk = isMinimalPoster
      ? hexToRgba(posterAccentInk, 0.65)
      : theme.isDarkUi
        ? 'rgba(255,255,255,0.16)'
        : 'rgba(20,23,28,0.16)';
    const titleFontFamily = getPosterFontFamily(
      posterStyle === 'poster' && opts.posterFont === undefined ? 'sans' : posterFont
    );

    if (isHoliday) {
      drawHolidayPosterBackdrop(ctx, width, height, holidayFrame);
    } else {
      ctx.fillStyle = matBg;
      ctx.fillRect(0, 0, width, height);
    }

    if (useTiled2x2) {
      // Precompute exact 4 quadrant centers while centered at [camera.lng, camera.lat]
      const quadCoords: Array<{ col: number; row: number; lng: number; lat: number }> = [];
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 2; col++) {
          const dx = (col === 0 ? -0.5 : 0.5) * renderW;
          const dy = (row === 0 ? -0.5 : 0.5) * renderH;
          const ll = map.unproject([renderW / 2 + dx, renderH / 2 + dy]);
          quadCoords.push({ col, row, lng: ll.lng, lat: ll.lat });
        }
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(padX, padTop, mapDestW, mapDestH);
      ctx.clip();
      for (let qi = 0; qi < quadCoords.length; qi++) {
        const q = quadCoords[qi];
        onProgress?.(
          32 + Math.round((qi / 4) * 44),
          `Rendering Ultra HD quadrant ${qi + 1}/4 (${width}×${height}px)…`
        );
        map.jumpTo({
          center: [q.lng, q.lat],
          zoom: targetZoom,
          bearing: camera.bearing,
          pitch: 0,
        });
        await waitTwoFrames();
        await waitForMapIdle(map, 14000);
        foodCollector?.collect(map);
        publicLifeCollector?.collect(map);
        ctx.drawImage(
          map.getCanvas(),
          padX + q.col * tileDestW,
          padTop + q.row * tileDestH,
          tileDestW,
          tileDestH
        );
      }
      ctx.restore();
    } else {
      onProgress?.(72, 'Compositing poster typography & frame…');
      foodCollector?.collect(map);
      publicLifeCollector?.collect(map);
      ctx.drawImage(map.getCanvas(), padX, padTop, mapDestW, mapDestH);
    }

    onProgress?.(82, 'Compositing poster typography & frame…');

    // Subtle atmosphere wash if dawn/golden/dusk/night on light theme
    if (!theme.isDarkUi && solar.phase !== 'day') {
      const grad = ctx.createLinearGradient(padX, padTop, padX + mapDestW, padTop + mapDestH);
      if (solar.phase === 'dawn') {
        grad.addColorStop(0, 'rgba(255,174,128,0.15)');
        grad.addColorStop(1, 'rgba(186,152,210,0.11)');
      } else if (solar.phase === 'golden') {
        grad.addColorStop(0, 'rgba(255,178,86,0.18)');
        grad.addColorStop(1, 'rgba(217,120,88,0.10)');
      } else {
        grad.addColorStop(0, 'rgba(20,30,60,0.22)');
        grad.addColorStop(1, 'rgba(30,42,76,0.16)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(padX, padTop, mapDestW, mapDestH);
    }

    // 边缘渐隐：地图上下各四分之一淡出到主题真实底色（poster 渐隐画报模式始终启用，其余模式由 edgeFade 控制）
    const applyEdgeFade = edgeFade || isMinimalPoster;
    if (applyEdgeFade) {
      const fadeColor = isGallery ? matBg : themeBaseBg;
      const fadeHeight = mapDestH * EDGE_FADE_RATIO;
      const topFade = ctx.createLinearGradient(0, padTop, 0, padTop + fadeHeight);
      topFade.addColorStop(0, hexToRgba(fadeColor, 1));
      topFade.addColorStop(1, hexToRgba(fadeColor, 0));
      ctx.fillStyle = topFade;
      ctx.fillRect(padX, padTop, mapDestW, fadeHeight);

      const bottomFadeHeight = isMinimalPoster ? mapDestH * 0.28 : fadeHeight;
      const bottomTop = padTop + mapDestH - bottomFadeHeight;
      const bottomFade = ctx.createLinearGradient(0, bottomTop, 0, padTop + mapDestH);
      bottomFade.addColorStop(0, hexToRgba(fadeColor, 0));
      bottomFade.addColorStop(0.72, hexToRgba(fadeColor, 0.92));
      bottomFade.addColorStop(1, hexToRgba(fadeColor, 1));
      ctx.fillStyle = bottomFade;
      ctx.fillRect(padX, bottomTop, mapDestW, bottomFadeHeight);
    }

    const baseScale = Math.min(width, height) / 1080;
    const coordsStr = formatCoordinates(camera.lat, camera.lng);
    const markSym = getGiftMarkSymbol(giftMark);

    if (isHoliday && holidayRect) {
      drawHolidayPosterOrnamentsAndFooter(ctx, {
        width,
        height,
        frameId: holidayFrame,
        rect: holidayRect,
        cityName: title,
        showCityName,
        greeting: holidayGreeting || subtitle,
        coordinatesText: coordsStr,
        showCoordinates: showCoords,
        giftMark,
        includeSignature,
      });
    } else if (posterStyle === 'poster') {
      // 渐隐画报版式（致敬 maptoposter）：全幅主题色上下渐隐 + 底部对称宽字距题签、装饰细线、副标题与坐标
      const cx = width * 0.5;
      const titleY = Math.round(height * 0.858);
      const ruleY = Math.round(height * 0.878);
      const subY = Math.round(height * 0.908);
      const coordY = Math.round(height * 0.936);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';

      if (showCityName && title.trim()) {
        ctx.fillStyle = textInk;
        const prefix = markSym ? `${markSym} ` : '';
        drawFittedPosterTitle(ctx, `${prefix}${title}`, cx, titleY, {
          weight: 700,
          family: titleFontFamily,
          baseSize: Math.round(62 * baseScale),
          maxWidth: width * 0.84,
          minSize: Math.round(22 * baseScale),
          latinSpacingEm: POSTER_DISPLAY_SPACING_EM,
        });
      }

      // 居中装饰细线（画幅 20% 宽）
      ctx.strokeStyle = ruleInk;
      ctx.lineWidth = Math.max(1.25, 1.6 * baseScale);
      ctx.beginPath();
      ctx.moveTo(width * 0.4, ruleY);
      ctx.lineTo(width * 0.6, ruleY);
      ctx.stroke();

      if (subtitle.trim()) {
        ctx.fillStyle = textInk;
        drawFittedPosterTitle(ctx, subtitle, cx, subY, {
          weight: 400,
          family: titleFontFamily,
          baseSize: Math.round(22 * baseScale),
          maxWidth: width * 0.72,
          minSize: Math.round(13 * baseScale),
          latinSpacingEm: 0.16,
        });
      }

      if (showCoords) {
        ctx.fillStyle = mutedInk;
        ctx.font = `400 ${Math.round(15 * baseScale)}px "Fira Mono", ui-monospace, monospace`;
        ctx.fillText(coordsStr, cx, subtitle.trim() ? coordY : subY + Math.round(4 * baseScale));
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = hexToRgba(posterAccentInk, 0.45);
      ctx.font = `400 ${Math.round(11 * baseScale)}px "Open Sans", sans-serif`;
      ctx.fillText(
        '© OpenStreetMap contributors',
        width - Math.round(24 * baseScale),
        height - Math.round(20 * baseScale)
      );
    } else if (posterStyle === 'editorial') {
      // Soft gradient fade at bottom-left for readability
      const vGrad = ctx.createLinearGradient(0, height * 0.68, 0, height);
      vGrad.addColorStop(0, hexToRgba(themeBaseBg, 0));
      vGrad.addColorStop(1, hexToRgba(themeBaseBg, theme.isDarkUi ? 0.78 : 0.85));
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, height * 0.68, width, height * 0.32);

      const left = Math.round(52 * baseScale);
      const bottom = height - Math.round(48 * baseScale);

      ctx.textAlign = 'left';
      if (showCityName && title.trim()) {
        ctx.fillStyle = textInk;
        const prefix = markSym ? `${markSym} ` : '';
        drawFittedPosterTitle(ctx, `${prefix}${title}`, left, bottom - Math.round(34 * baseScale), {
          weight: 700,
          family: titleFontFamily,
          baseSize: Math.round(54 * baseScale),
          maxWidth: width - left * 2,
          minSize: Math.round(24 * baseScale),
        });
      }

      ctx.fillStyle = mutedInk;
      ctx.font = `500 ${Math.round(17 * baseScale)}px "Fira Mono", monospace`;
      const metaLine = [subtitle, showCoords ? coordsStr : ''].filter(Boolean).join('  ·  ');
      if (metaLine) {
        ctx.fillText(metaLine, left, bottom - Math.round(6 * baseScale));
      }

      ctx.textAlign = 'right';
      ctx.font = `400 ${Math.round(13 * baseScale)}px "Open Sans", sans-serif`;
      ctx.fillText('EveryCityMap · © OpenStreetMap', width - left, bottom - Math.round(6 * baseScale));
    } else if (posterStyle === 'gallery') {
      // Crisp hairline frame around map
      ctx.strokeStyle = ruleInk;
      ctx.lineWidth = Math.max(1.5, 1.5 * baseScale);
      ctx.strokeRect(padX, padTop, mapDestW, mapDestH);

      const footerCenterY = padTop + mapDestH + padBottom * 0.52;
      ctx.textAlign = 'center';

      // Decorative rule
      ctx.strokeStyle = ruleInk;
      ctx.beginPath();
      ctx.moveTo(width * 0.42, padTop + mapDestH + padBottom * 0.22);
      ctx.lineTo(width * 0.58, padTop + mapDestH + padBottom * 0.22);
      ctx.stroke();

      ctx.fillStyle = textInk;
      drawFittedPosterTitle(ctx, title, width / 2, footerCenterY, {
        weight: 700,
        family: titleFontFamily,
        baseSize: Math.round(46 * baseScale),
        maxWidth: width * 0.82,
        minSize: Math.round(20 * baseScale),
      });

      ctx.fillStyle = mutedInk;
      ctx.font = `600 ${Math.round(16 * baseScale)}px "Open Sans", sans-serif`;
      if (subtitle) {
        drawPosterTitle(ctx, subtitle, width / 2, footerCenterY + Math.round(28 * baseScale));
      }

      if (showCoords) {
        ctx.font = `400 ${Math.round(14 * baseScale)}px "Fira Mono", monospace`;
        ctx.fillText(coordsStr, width / 2, footerCenterY + Math.round(52 * baseScale));
      }
    } else if (posterStyle === 'swiss') {
      // Clean bottom Swiss architectural bar
      const barY = mapDestH;
      ctx.fillStyle = matBg;
      ctx.fillRect(0, barY, width, padBottom);
      ctx.strokeStyle = ruleInk;
      ctx.lineWidth = Math.max(1.5, 1.5 * baseScale);
      ctx.beginPath();
      ctx.moveTo(0, barY);
      ctx.lineTo(width, barY);
      ctx.stroke();

      const margin = Math.round(44 * baseScale);
      const midY = barY + padBottom * 0.56;

      ctx.textAlign = 'left';
      ctx.fillStyle = textInk;
      drawFittedPosterTitle(ctx, title, margin, midY, {
        weight: 700,
        family: titleFontFamily,
        baseSize: Math.round(38 * baseScale),
        maxWidth: width * 0.52,
        minSize: Math.round(18 * baseScale),
      });

      if (subtitle) {
        ctx.fillStyle = mutedInk;
        ctx.font = `500 ${Math.round(15 * baseScale)}px "Open Sans", sans-serif`;
        ctx.fillText(subtitle, margin, midY + Math.round(24 * baseScale));
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = textInk;
      ctx.font = `500 ${Math.round(15 * baseScale)}px "Fira Mono", monospace`;
      if (showCoords) {
        ctx.fillText(coordsStr, width - margin, midY - Math.round(4 * baseScale));
      }
      ctx.fillStyle = mutedInk;
      ctx.font = `400 ${Math.round(13 * baseScale)}px "Open Sans", sans-serif`;
      ctx.fillText(
        `${theme.name} · ${mode.toUpperCase()} · © OpenStreetMap`,
        width - margin,
        midY + Math.round(20 * baseScale)
      );
    } else {
      // Minimal subtle credit
      const margin = Math.round(24 * baseScale);
      ctx.textAlign = 'right';
      ctx.fillStyle = mutedInk;
      ctx.font = `400 ${Math.round(12 * baseScale)}px "Open Sans", sans-serif`;
      ctx.fillText('© OpenStreetMap contributors', width - margin, height - margin);
    }

    // 免费社交预览档的 everycitymap.com 签名（对齐参考站：画宽 1.6%、左下角、主题文字色）。
    // 节日画框自带签名位，由 drawHolidayPosterOrnamentsAndFooter 处理；swiss 底栏左侧有副标题，签名改放地图区左下角
    if (includeSignature && !isHoliday) {
      const fontPx = Math.max(10, Math.round(0.016 * width));
      const x = Math.round(0.025 * width);
      const y = isSwiss ? padTop + mapDestH - Math.round(0.02 * height) : Math.round(0.98 * height);
      ctx.save();
      ctx.font = `600 ${fontPx}px "Open Sans", system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, fontPx * 0.28);
      ctx.strokeStyle = theme.isDarkUi ? 'rgba(13,16,22,0.7)' : 'rgba(251,250,247,0.85)';
      ctx.strokeText('everycitymap.com', x, y);
      ctx.fillStyle = textInk;
      ctx.fillText('everycitymap.com', x, y);
      ctx.restore();
    }

    if (foodCollector && foodLegend) {
      const inset = Math.round(24 * baseScale);
      drawFoodLegend(ctx, {
        stats: foodCollector.summarize(),
        labels: foodLegend,
        right: padX + mapDestW - inset,
        top: padTop + inset,
        scale: baseScale,
        isDark: theme.isDarkUi,
      });
    }

    if (publicLifeCollector && publicLifeLegend) {
      const inset = Math.round(24 * baseScale);
      drawPublicLifeLegend(ctx, {
        stats: publicLifeCollector.summarize(),
        labels: publicLifeLegend,
        right: padX + mapDestW - inset,
        top: padTop + inset,
        scale: baseScale,
        isDark: theme.isDarkUi,
      });
    }

    onProgress?.(94, 'Encoding high-resolution PNG…');
    return outCanvas;
  } finally {
    if (map) map.remove();
    container.remove();
  }
}

export async function renderHighResPoster(
  opts: RenderPosterOptions
): Promise<string> {
  const canvas = await renderHighResPosterCanvas(opts);
  opts.onProgress?.(100, 'Ready!');
  return canvas.toDataURL('image/png');
}

/** Memory-safe Blob exporter for Ultra HD up to 8000 × 8000px posters */
export async function renderHighResPosterBlob(
  opts: RenderPosterOptions
): Promise<Blob> {
  const canvas = await renderHighResPosterCanvas(opts);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('PNG encoding failed'));
    }, 'image/png');
  });
  opts.onProgress?.(100, 'Ready!');
  return blob;
}

/** Render a crisp 1080×1080 or 1200×900 social share card from the live map canvas */
export function renderShareCardFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  options: {
    cityName: string;
    country: string;
    themeId: ThemeId;
    lat: number;
    lng: number;
    showLocation: boolean;
    showCoordinates: boolean;
    authorName: string;
  }
): string {
  const theme = getTheme(options.themeId);
  const w = 1200;
  const h = 900;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Cover-crop source map canvas
  const srcRatio = sourceCanvas.width / sourceCanvas.height;
  const dstRatio = w / h;
  let sx = 0, sy = 0, sw = sourceCanvas.width, sh = sourceCanvas.height;
  if (srcRatio > dstRatio) {
    sw = sourceCanvas.height * dstRatio;
    sx = (sourceCanvas.width - sw) / 2;
  } else {
    sh = sourceCanvas.width / dstRatio;
    sy = (sourceCanvas.height - sh) / 2;
  }
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, w, h);

  // Subtle editorial vignette
  const grad = ctx.createLinearGradient(0, h * 0.62, 0, h);
  if (theme.isDarkUi) {
    grad.addColorStop(0, 'rgba(6,8,12,0)');
    grad.addColorStop(1, 'rgba(6,8,12,0.82)');
  } else {
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(252,251,248,0.88)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  const ink = theme.isDarkUi ? '#f8fafc' : '#14171c';
  const muted = theme.isDarkUi ? 'rgba(248,250,252,0.68)' : 'rgba(20,23,28,0.62)';

  if (options.showLocation) {
    ctx.fillStyle = ink;
    ctx.font = '700 52px Merriweather, Georgia, serif';
    drawPosterTitle(ctx, options.cityName, 48, h - 78);

    ctx.fillStyle = muted;
    ctx.font = '500 18px "Open Sans", sans-serif';
    const subParts = [options.country, `${theme.name} theme`].filter(Boolean);
    ctx.fillText(subParts.join(' · '), 48, h - 44);
  }

  if (options.showCoordinates) {
    ctx.fillStyle = muted;
    ctx.font = '500 16px "Fira Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(formatCoordinates(options.lat, options.lng), w - 48, h - 44);
    ctx.textAlign = 'left';
  }

  if (options.authorName.trim()) {
    ctx.fillStyle = theme.isDarkUi ? 'rgba(20,24,32,0.76)' : 'rgba(255,255,255,0.82)';
    const label = `Curated by ${options.authorName.trim()}`;
    ctx.font = '600 15px "Open Sans", sans-serif';
    const tw = ctx.measureText(label).width;
    const rx = 44;
    const ry = 38;
    const rw = tw + 34;
    const rh = 38;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 19);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillText(label, rx + 17, ry + 24);
  }

  // Subtle corner mark
  ctx.textAlign = 'right';
  ctx.fillStyle = muted;
  ctx.font = '600 14px "Open Sans", sans-serif';
  ctx.fillText('EveryCityMap', w - 48, 60);

  return canvas.toDataURL('image/png');
}

/** 展开图集 PNG：网格随层数自适应（见 chooseSectionGrid），画布高度随行数计算 */
export async function renderUnfoldedSheetPng(
  plates: DeconstructPlate[],
  cityName: string,
  themeId: ThemeId,
  lat: number,
  lng: number
): Promise<string> {
  const theme = getTheme(themeId);
  const w = 2400;
  const grid = chooseSectionGrid(plates.length, 2.2);
  const cols = grid.cols;
  const marginX = 96;
  const startY = 170;
  const gapX = 52;
  const gapY = 56;
  const cardW = (w - marginX * 2 - gapX * (cols - 1)) / cols;
  const cardH = Math.round(cardW * 0.75);
  const h = Math.round(startY + grid.rows * cardH + (grid.rows - 1) * gapY + 130);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = theme.palette.deconstructBg;
  ctx.fillRect(0, 0, w, h);

  const ink = theme.isDarkUi ? '#f3f5f8' : '#15181e';
  const muted = theme.isDarkUi ? 'rgba(243,245,248,0.6)' : 'rgba(21,24,30,0.55)';
  const cardBg = theme.swatchColors[0];
  const borderCol = theme.isDarkUi ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';

  // Header
  ctx.fillStyle = ink;
  ctx.font = '700 44px Merriweather, Georgia, serif';
  drawPosterTitle(ctx, `${cityName} · ${plates.length}-LAYER CITY SECTION`, 90, 108);

  ctx.fillStyle = muted;
  ctx.font = '500 18px "Fira Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${theme.name.toUpperCase()}  ·  ${formatCoordinates(lat, lng)}`,
    w - 90,
    102
  );
  ctx.textAlign = 'left';

  // Load images
  const images = await Promise.all(
    plates.map(
      (pl) =>
        new Promise<HTMLImageElement>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.src = pl.dataUrl;
        })
    )
  );

  for (let i = 0; i < plates.length; i++) {
    const col = grid.colOf(i);
    const row = grid.rowOf(i);
    const x = marginX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    ctx.save();
    ctx.shadowColor = theme.isDarkUi ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.12)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = cardBg;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.clip();
    ctx.fillStyle = cardBg;
    ctx.fillRect(x, y, cardW, cardH);
    ctx.drawImage(images[i], x, y, cardW, cardH);
    ctx.restore();

    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.stroke();

    // Tucked frosted pill badge in bottom-left corner
    const pillText = `${plates[i].index}  ${plates[i].name}`;
    ctx.font = '600 17px "Open Sans", sans-serif';
    const tw = ctx.measureText(pillText).width;
    const px = x + 18;
    const py = y + cardH - 48;
    const pw = tw + 42;
    const ph = 32;

    ctx.fillStyle = theme.isDarkUi
      ? 'rgba(15,20,28,0.82)'
      : 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 16);
    ctx.fill();

    ctx.fillStyle = plates[i].dotColor;
    ctx.beginPath();
    ctx.arc(px + 16, py + ph / 2, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ink;
    ctx.fillText(pillText, px + 29, py + 22);
  }

  // Footer
  ctx.fillStyle = muted;
  ctx.font = '400 15px "Open Sans", sans-serif';
  ctx.fillText(
    `EveryCityMap · ${plates.length}-Layer City Section Sheet · © OpenStreetMap contributors (ODbL 1.0) · VersaTiles`,
    90,
    h - 38
  );

  return canvas.toDataURL('image/png');
}

function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

/** 打包全部剖面分层 PNG（按 index-名称 命名，自下而上）+ 3D 堆叠快照 + 展开图集为 .ZIP */
export async function downloadDeconstructZipPack(params: {
  plates: DeconstructPlate[];
  citySlug: string;
  cityName: string;
  themeId: ThemeId;
  lat: number;
  lng: number;
  stackSnapshotDataUrl?: string;
}): Promise<void> {
  const { plates, citySlug, cityName, themeId, lat, lng, stackSnapshotDataUrl } = params;
  const zip = new JSZip();
  const layersDir = zip.folder('layers')!;
  const compositesDir = zip.folder('composites')!;

  const slug = citySlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const kebab = (t: string) => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');


  for (const plate of plates) {
    layersDir.file(`${plate.index}-${kebab(plate.name)}-${slug}-${themeId}.png`, dataUrlToBase64(plate.dataUrl), {
      base64: true,
    });
  }

  if (stackSnapshotDataUrl) {
    compositesDir.file(
      `00-exploded-3d-stack-${slug}-${themeId}.png`,
      dataUrlToBase64(stackSnapshotDataUrl),
      { base64: true }
    );
  }

  const unfoldedDataUrl = await renderUnfoldedSheetPng(
    plates,
    cityName,
    themeId,
    lat,
    lng
  );
  compositesDir.file(
    `00-unfolded-sheet-atlas-${slug}-${themeId}.png`,
    dataUrlToBase64(unfoldedDataUrl),
    { base64: true }
  );

  // README 由分层元数据生成：分层增删后清单自动同步
  zip.file(
    'README.txt',
    [
      `EveryCityMap · ${plates.length}-Layer City Section Pack (underground → street level)`,
      `City: ${cityName} (${formatCoordinates(lat, lng)})`,
      `Theme: ${themeId}`,
      '',
      `All ${plates.length} PNG files in /layers share identical pixel dimensions (${plates[0]?.width ?? 1024}x${plates[0]?.height ?? 1024}px).`,
      'Drop them directly into Figma, Photoshop, or Illustrator at (0, 0) for pixel-perfect registration:',
      ...plates.map(
        (pl) =>
          `  ${pl.index} ${pl.name.padEnd(20)} — ${pl.opaque ? 'Opaque base' : 'Transparent PNG'} (${pl.description})`
      ),
      '',
      'Map data © OpenStreetMap contributors (ODbL 1.0) · VersaTiles · Mapterhorn.',
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `everycitymap-${slug}-${themeId}-${plates.length}-layers.zip`);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
