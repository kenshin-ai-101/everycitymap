/**
 * [INPUT]: 依赖 maplibre-gl 离屏渲染、./mapStyle、./deconstructCapture（离屏剖面捕手与等待辅助）、./exportPackaging（坐标/图集/ZIP/下载工具）、./thematic 专题图例与 ./posterTypography
 * [OUTPUT]: 对外提供 renderHighResPoster(Blob)，并统一再导出 deconstructCapture 与 exportPackaging 的剖面截图、分享卡、图集、ZIP 与下载能力
 * [POS]: lib 的高分辨率平面海报渲染核心与导出总门面，被 ExportStudioOverlay、StudioWorkspace、DeconstructView 与 ShareModal 共享消费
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
  drawFoodLegend,
  type FoodLegendLabels,
} from './thematic/foodLegend';
import {
  createPublicLifePointCollector,
  drawPublicLifeLegend,
  type PublicLifeLegendLabels,
} from './thematic/publicLifeLegend';
import {
  drawFittedPosterTitle,
  drawPosterTitle,
  getPosterFontFamily,
  POSTER_DISPLAY_SPACING_EM,
} from './posterTypography';
import { ensureMapProtocols } from './mapProtocols';
import { createMapLibreWithFallback } from './webglSupport';
import { waitForMapIdle, waitTwoFrames } from './deconstructCapture';
import { formatCoordinates } from './exportPackaging';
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
  drawHolidayPosterOrnamentsAndFooter,
  getGiftMarkSymbol,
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
      const metaLine = [subtitle, showCoords ? coordsStr : ''].filter(Boolean).join(' · ');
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

    // 免费社交预览档的 everycitymap.com 轻量署名（柔和 58% 不透明度，视觉层级退居标题与坐标之下）
    if (includeSignature && !isHoliday) {
      const fontPx = Math.max(10, Math.round(0.0135 * width));
      const x = Math.round(0.028 * width);
      const y = isSwiss ? padTop + mapDestH - Math.round(0.02 * height) : Math.round(0.974 * height);
      ctx.save();
      ctx.globalAlpha = 0.58;
      ctx.font = `500 ${fontPx}px "Open Sans", system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(1.5, fontPx * 0.22);
      ctx.strokeStyle = hexToRgba(themeBaseBg, 0.72);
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
