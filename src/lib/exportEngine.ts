/**
 * [INPUT]: 依赖 maplibre-gl 离屏渲染、./mapStyle、./deconstructCapture（离屏剖面捕手与等待辅助）、./exportPackaging（坐标/图集/ZIP/下载工具）、./posterCanvasRenderer（Canvas 2D 海报排版与装饰层）、./customStoryPins 与 ./thematic 专题采集器
 * [OUTPUT]: 对外提供 renderHighResPosterCanvas、renderHighResPoster(Blob)，并统一再导出 deconstructCapture 与 exportPackaging 的剖面截图、分享卡、图集、ZIP 与下载能力
 * [POS]: lib 的高分辨率平面海报 MapLibre 离屏渲染引擎与导出总门面，被 ExportStudioOverlay、comparePosterRenderer、StudioWorkspace、DeconstructView 与 ShareModal 共享消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as maplibregl from 'maplibre-gl';
import { getTheme } from './themes';
import { buildMapStyle } from './mapStyle';
import type { ThematicState } from './thematic';
import type { CityBoundaryGeometry } from './cityBoundary';
import {
  createFoodPointCollector,
  type FoodLegendLabels,
} from './thematic/foodLegend';
import {
  createPublicLifePointCollector,
  type PublicLifeLegendLabels,
} from './thematic/publicLifeLegend';
import { ensureMapProtocols } from './mapProtocols';
import { createMapLibreWithFallback } from './webglSupport';
import { waitForMapIdle, waitTwoFrames } from './deconstructCapture';
import { decorateHighResPosterCanvas } from './posterCanvasRenderer';
import type { CustomStoryPin, ProjectedPosterPin } from './customStoryPins';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  GpxRoute,
  MapLayerVisibility,
  PosterFontStyle,
  PosterOverlayStyle,
  ThemeColorTriplet,
  ThemeId,
} from './types';
import { computeSolarInfo, getAtmosphereVisuals } from './atmosphere';
import {
  computeHolidayArtworkRect,
  drawHolidayPosterBackdrop,
  type GiftMarkId,
  type HolidayFrameId,
} from './holidayFrames';

export {
  captureDeconstructPlates,
  createDeconstructCaptureView,
  waitForMapIdle,
  type CaptureDeconstructOptions,
  type DeconstructAreaSpan,
  type DeconstructCaptureView,
} from './deconstructCapture';

export {
  downloadDeconstructZipPack,
  formatCoordinates,
  renderShareCardFromCanvas,
  renderUnfoldedSheetPng,
  triggerBlobDownload,
  triggerDataUrlDownload,
} from './exportPackaging';

/* 海报尺度常量：见 renderHighResPosterCanvas 中“统一画面尺度” */
const FALLBACK_FRAME_LONG_EDGE_CSS = 760;
/** 设计尺寸的目标长边（CSS px）：小取景框会被放大到此尺寸以获得更丰富的瓦片细节 */
const DESIGN_LONG_EDGE_CSS = 1400;
const MAX_DETAIL_SCALE = 2;
const MAX_CANVAS_EDGE = 4096;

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
  customPins?: CustomStoryPin[];
  showJourneyLine?: boolean;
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
export async function renderHighResPosterCanvas(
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
    customPins = [],
    showJourneyLine = true,
    posterStyle,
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

    const themeBaseBg = customColors?.[0] || theme.palette.background;
    const isMinimalPoster = !isHoliday && posterStyle === 'poster';
    const matBg = isMinimalPoster
      ? themeBaseBg
      : theme.isDarkUi
        ? '#0d1016'
        : '#fbfaf7';

    if (isHoliday) {
      drawHolidayPosterBackdrop(ctx, width, height, holidayFrame);
    } else {
      ctx.fillStyle = matBg;
      ctx.fillRect(0, 0, width, height);
    }

    // Project user story pins while centered at [camera.lng, camera.lat] at targetZoom
    const projectedPins: ProjectedPosterPin[] = customPins.map((pin, index) => {
      const pt = map!.project([pin.lng, pin.lat]);
      const normX = useTiled2x2 ? (pt.x + 0.5 * renderW) / (2 * renderW) : pt.x / renderW;
      const normY = useTiled2x2 ? (pt.y + 0.5 * renderH) / (2 * renderH) : pt.y / renderH;
      return {
        x: padX + normX * mapDestW,
        y: padTop + normY * mapDestH,
        index,
        pin,
      };
    });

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

    decorateHighResPosterCanvas(ctx, {
      width,
      height,
      padX,
      padTop,
      padBottom,
      mapDestW,
      mapDestH,
      camera,
      theme,
      customColors,
      solar,
      mode,
      posterStyle,
      posterFont: opts.posterFont,
      title,
      showCityName,
      subtitle,
      showCoords,
      giftMark,
      holidayFrame,
      holidayRect,
      holidayGreeting,
      includeSignature,
      edgeFade,
      foodLegend,
      foodStats: foodCollector ? foodCollector.summarize() : null,
      publicLifeLegend,
      publicLifeStats: publicLifeCollector ? publicLifeCollector.summarize() : null,
      projectedPins,
      showJourneyLine,
    });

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
