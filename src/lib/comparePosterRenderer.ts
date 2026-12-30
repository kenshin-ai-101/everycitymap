/**
 * [INPUT]: 依赖 ./exportEngine 的 renderHighResPosterCanvas、./exportPackaging 的 formatCoordinates、./posterTypography 与 ./types / ./thematic / ./cityBoundary / ./customStoryPins
 * [OUTPUT]: 对外提供 ComparePosterLayout、ComparePosterTier、COMPARE_POSTER_TIERS、computeComparePosterGeometry、renderComparePosterDataUrl 与 renderComparePosterBlob
 * [POS]: lib 的分屏卷帘高清对比海报合成引擎，将左右双地图离线渲染并按卷帘/斜切/双联画版式合成为 1080p / 4K / 8K 印刷级 PNG
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { CityBoundaryGeometry } from './cityBoundary';
import type { CustomStoryPin } from './customStoryPins';
import { renderHighResPosterCanvas } from './exportEngine';
import { formatCoordinates } from './exportPackaging';
import { drawFittedPosterTitle, getPosterFontFamily } from './posterTypography';
import type { ThematicState } from './thematic';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  GpxRoute,
  MapLayerVisibility,
  ThemeColorTriplet,
  ThemeId,
} from './types';

export type ComparePosterLayout = 'split' | 'diagonal' | 'diptych';
export type ComparePosterTier = '1080p' | '4k' | '8k';

export interface ComparePosterTierSpec {
  id: ComparePosterTier;
  width: number;
  height: number;
  label: string;
  sublabel: string;
  includeSignature: boolean;
}

export const COMPARE_POSTER_TIERS: readonly ComparePosterTierSpec[] = [
  {
    id: '1080p',
    width: 1920,
    height: 1280,
    label: '1080p HD',
    sublabel: '1920 × 1280 px',
    includeSignature: true,
  },
  {
    id: '4k',
    width: 3840,
    height: 2560,
    label: '4K Print · 300 DPI',
    sublabel: '3840 × 2560 px',
    includeSignature: false,
  },
  {
    id: '8k',
    width: 7680,
    height: 5120,
    label: '8K Archival Wall',
    sublabel: '7680 × 5120 px',
    includeSignature: false,
  },
] as const;

export interface ComparePosterGeometry {
  padX: number;
  padTop: number;
  padBottom: number;
  artW: number;
  artH: number;
  splitX: number;
  diagTopX: number;
  diagBottomX: number;
  diptychGap: number;
  diptychPanelW: number;
}

/** 计算分屏对比海报的画廊留白、卷帘分界、斜切端点与双联画栏宽 */
export function computeComparePosterGeometry(
  width: number,
  height: number,
  splitPct: number,
  layout: ComparePosterLayout
): ComparePosterGeometry {
  const padX = Math.round(width * 0.048);
  const padTop = Math.round(height * 0.052);
  const padBottom = Math.round(height * 0.145);
  const artW = Math.max(100, width - padX * 2);
  const artH = Math.max(100, height - padTop - padBottom);

  const clampedPct = Math.max(12, Math.min(88, splitPct)) / 100;
  const splitX = padX + Math.round(artW * clampedPct);
  const tilt = Math.round(artW * 0.11);
  const diagTopX = Math.max(padX + 20, Math.min(padX + artW - 20, splitX + tilt));
  const diagBottomX = Math.max(padX + 20, Math.min(padX + artW - 20, splitX - tilt));

  const diptychGap = layout === 'diptych' ? Math.max(12, Math.round(artW * 0.024)) : 0;
  const diptychPanelW =
    layout === 'diptych' ? Math.floor((artW - diptychGap) / 2) : artW;

  return {
    padX,
    padTop,
    padBottom,
    artW,
    artH,
    splitX,
    diagTopX,
    diagBottomX,
    diptychGap,
    diptychPanelW,
  };
}

export interface CompareSideRenderConfig {
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  thematic: ThematicState;
  atmosphere: AtmosphereState;
  label: string;
  /** 双城对比模式下单侧独立覆盖的地理参数 */
  citySlug?: string;
  cityName?: string;
  cityBounds?: BBox;
  cityBoundary?: CityBoundaryGeometry | null;
  camera?: CameraState;
  timezone?: string;
  customPins?: CustomStoryPin[];
}

export interface RenderComparePosterOptions {
  width: number;
  height: number;
  splitPct: number;
  layout: ComparePosterLayout;
  citySlug: string;
  cityName: string;
  cityBounds?: BBox;
  cityBoundary?: CityBoundaryGeometry | null;
  camera: CameraState;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  timezone: string;
  route?: GpxRoute | null;
  customPins?: CustomStoryPin[];
  showJourneyLine?: boolean;
  isDarkUi: boolean;
  includeSignature: boolean;
  left: CompareSideRenderConfig;
  right: CompareSideRenderConfig;
  onProgress?: (pct: number) => void;
}

function drawBadgePill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: 'left' | 'right',
  scale: number,
  isDarkUi: boolean
): void {
  const fontSize = Math.max(13, Math.round(20 * scale));
  const padX = Math.round(16 * scale);
  const pillH = Math.round(36 * scale);
  ctx.save();
  ctx.font = `700 ${fontSize}px "Open Sans", system-ui, sans-serif`;
  const tw = ctx.measureText(text).width;
  const pillW = tw + padX * 2;
  const bx = align === 'left' ? x : x - pillW;

  ctx.beginPath();
  ctx.roundRect(bx, y, pillW, pillH, pillH / 2);
  ctx.fillStyle = isDarkUi ? 'rgba(13,16,22,0.84)' : 'rgba(255,255,255,0.90)';
  ctx.fill();
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.strokeStyle = isDarkUi ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.14)';
  ctx.stroke();

  ctx.fillStyle = isDarkUi ? '#f8fafc' : '#111827';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + pillW / 2, y + pillH / 2 + 0.5 * scale);
  ctx.restore();
}

export async function renderComparePosterCanvas(
  opts: RenderComparePosterOptions
): Promise<HTMLCanvasElement> {
  const {
    width,
    height,
    splitPct,
    layout,
    citySlug,
    cityName,
    cityBounds,
    cityBoundary,
    camera,
    mode,
    layers,
    timezone,
    route,
    customPins = [],
    showJourneyLine = true,
    isDarkUi,
    includeSignature,
    left,
    right,
    onProgress,
  } = opts;

  const geom = computeComparePosterGeometry(width, height, splitPct, layout);
  const renderPanelW = layout === 'diptych' ? geom.diptychPanelW : geom.artW;
  const renderPanelH = geom.artH;

  onProgress?.(10);
  const sharedBase = {
    width: renderPanelW,
    height: renderPanelH,
    camera,
    citySlug,
    cityBounds,
    cityBoundary,
    mode,
    layers,
    timezone,
    route,
    customPins,
    showJourneyLine,
    posterStyle: 'minimal' as const,
    title: '',
    showCityName: false,
    subtitle: '',
    showCoords: false,
    includeSignature: false,
  };

  const leftCanvas = await renderHighResPosterCanvas({
    ...sharedBase,
    citySlug: left.citySlug ?? citySlug,
    cityBounds: left.cityBounds ?? cityBounds,
    cityBoundary: left.cityBoundary !== undefined ? left.cityBoundary : cityBoundary,
    camera: left.camera ?? camera,
    timezone: left.timezone ?? timezone,
    customPins: left.customPins ?? customPins,
    themeId: left.themeId,
    customColors: left.customColors,
    thematic: left.thematic,
    atmosphere: left.atmosphere,
    onProgress: (p) => onProgress?.(10 + Math.round(p * 0.38)),
  });

  const rightCanvas = await renderHighResPosterCanvas({
    ...sharedBase,
    citySlug: right.citySlug ?? citySlug,
    cityBounds: right.cityBounds ?? cityBounds,
    cityBoundary: right.cityBoundary !== undefined ? right.cityBoundary : cityBoundary,
    camera: right.camera ?? camera,
    timezone: right.timezone ?? timezone,
    customPins: right.customPins ?? customPins,
    themeId: right.themeId,
    customColors: right.customColors,
    thematic: right.thematic,
    atmosphere: right.atmosphere,
    onProgress: (p) => onProgress?.(48 + Math.round(p * 0.38)),
  });

  onProgress?.(88);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const matBg = isDarkUi ? '#0d1016' : '#fbfaf7';
  const ink = isDarkUi ? '#f4f6fa' : '#14171c';
  const mutedInk = isDarkUi ? 'rgba(244,246,250,0.62)' : 'rgba(20,23,28,0.56)';
  const hairlineInk = isDarkUi ? 'rgba(255,255,255,0.20)' : 'rgba(20,23,28,0.16)';
  const scale = Math.min(width, height) / 1080;

  ctx.fillStyle = matBg;
  ctx.fillRect(0, 0, width, height);

  if (layout === 'diptych') {
    const lx = geom.padX;
    const rx = geom.padX + geom.diptychPanelW + geom.diptychGap;
    ctx.drawImage(leftCanvas, lx, geom.padTop, geom.diptychPanelW, geom.artH);
    ctx.drawImage(rightCanvas, rx, geom.padTop, geom.diptychPanelW, geom.artH);

    ctx.strokeStyle = hairlineInk;
    ctx.lineWidth = Math.max(1.5, 1.8 * scale);
    ctx.strokeRect(lx, geom.padTop, geom.diptychPanelW, geom.artH);
    ctx.strokeRect(rx, geom.padTop, geom.diptychPanelW, geom.artH);

    const badgePad = Math.round(18 * scale);
    drawBadgePill(ctx, left.label, lx + badgePad, geom.padTop + badgePad, 'left', scale, isDarkUi);
    drawBadgePill(
      ctx,
      right.label,
      rx + geom.diptychPanelW - badgePad,
      geom.padTop + badgePad,
      'right',
      scale,
      isDarkUi
    );
  } else {
    // Draw left base across full frame, then clip right overlay
    ctx.drawImage(leftCanvas, geom.padX, geom.padTop, geom.artW, geom.artH);

    ctx.save();
    ctx.beginPath();
    if (layout === 'diagonal') {
      ctx.moveTo(geom.diagTopX, geom.padTop);
      ctx.lineTo(geom.padX + geom.artW, geom.padTop);
      ctx.lineTo(geom.padX + geom.artW, geom.padTop + geom.artH);
      ctx.lineTo(geom.diagBottomX, geom.padTop + geom.artH);
    } else {
      ctx.rect(geom.splitX, geom.padTop, geom.padX + geom.artW - geom.splitX, geom.artH);
    }
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(rightCanvas, geom.padX, geom.padTop, geom.artW, geom.artH);
    ctx.restore();

    // Crisp white architectural seam divider
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.94)';
    ctx.lineWidth = Math.max(2.5, 3.2 * scale);
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = 10 * scale;
    ctx.beginPath();
    if (layout === 'diagonal') {
      ctx.moveTo(geom.diagTopX, geom.padTop);
      ctx.lineTo(geom.diagBottomX, geom.padTop + geom.artH);
    } else {
      ctx.moveTo(geom.splitX, geom.padTop);
      ctx.lineTo(geom.splitX, geom.padTop + geom.artH);
    }
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = hairlineInk;
    ctx.lineWidth = Math.max(1.5, 1.8 * scale);
    ctx.strokeRect(geom.padX, geom.padTop, geom.artW, geom.artH);

    const badgePad = Math.round(18 * scale);
    drawBadgePill(
      ctx,
      left.label,
      geom.padX + badgePad,
      geom.padTop + badgePad,
      'left',
      scale,
      isDarkUi
    );
    drawBadgePill(
      ctx,
      right.label,
      geom.padX + geom.artW - badgePad,
      geom.padTop + badgePad,
      'right',
      scale,
      isDarkUi
    );
  }

  // Editorial gallery footer
  const isDualCity = Boolean(
    left.cityName && right.cityName && left.cityName !== right.cityName
  );
  const footerTitle = isDualCity ? `${left.cityName}  ×  ${right.cityName}` : cityName;
  const footerTop = geom.padTop + geom.artH;
  const footerMidY = footerTop + geom.padBottom * 0.44;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  drawFittedPosterTitle(ctx, footerTitle, width / 2, footerMidY, {
    weight: 700,
    family: getPosterFontFamily('serif'),
    baseSize: Math.round(42 * scale),
    maxWidth: width * 0.82,
    minSize: Math.round(20 * scale),
  });

  const subtitle = isDualCity
    ? '1:1 EQUAL GROUND SCALE COMPARISON'
    : `${left.label}  ·  vs  ·  ${right.label}`;
  ctx.fillStyle = mutedInk;
  ctx.font = `600 ${Math.round(16 * scale)}px "Open Sans", sans-serif`;
  ctx.fillText(subtitle, width / 2, footerMidY + Math.round(32 * scale));

  const leftCam = left.camera ?? camera;
  const rightCam = right.camera ?? camera;
  const coordsLine = isDualCity
    ? `${formatCoordinates(leftCam.lat, leftCam.lng)}   ·   ${formatCoordinates(rightCam.lat, rightCam.lng)}`
    : formatCoordinates(camera.lat, camera.lng);
  ctx.font = `400 ${Math.round(13.5 * scale)}px "Fira Mono", monospace`;
  ctx.fillText(coordsLine, width / 2, footerMidY + Math.round(56 * scale));

  if (includeSignature) {
    ctx.save();
    ctx.globalAlpha = 0.56;
    ctx.fillStyle = ink;
    ctx.textAlign = 'right';
    ctx.font = `500 ${Math.max(11, Math.round(14 * scale))}px "Open Sans", sans-serif`;
    ctx.fillText('everycitymap.com', width - geom.padX, height - Math.round(18 * scale));
    ctx.restore();
  }

  onProgress?.(98);
  return out;
}

export async function renderComparePosterDataUrl(
  opts: RenderComparePosterOptions
): Promise<string> {
  const canvas = await renderComparePosterCanvas(opts);
  opts.onProgress?.(100);
  return canvas.toDataURL('image/png');
}

export async function renderComparePosterBlob(
  opts: RenderComparePosterOptions
): Promise<Blob> {
  const canvas = await renderComparePosterCanvas(opts);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Comparison poster PNG encoding failed'));
    }, 'image/png');
  });
  opts.onProgress?.(100);
  return blob;
}
