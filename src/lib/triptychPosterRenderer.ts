/**
 * [INPUT]: 依赖 ./cities 的 getCityBySlug、./exportPackaging 的 formatCoordinates、./mapScale 的 computeEquivalentZoom/estimateViewportSpanKm/formatScaleSpan、./posterTypography、./themes 与 ./types
 * [OUTPUT]: 对外提供 TriptychLayout、TriptychTier、TriptychTierSpec、TRIPTYCH_TIERS、TriptychPreset、TRIPTYCH_PRESETS、TriptychPanelRect、TriptychGeometry、TriptychCitySlot、TriptychCustomPlaceSlot、buildTriptychSlotFromSlug、pickInitialTriptychSlugs、resolveInitialTriptychPlaces、computeTriptychGeometry、computeTriptychPanelCameras 与 renderTriptychPosterCanvas
 * [POS]: lib 的多城三联挂画纯数学布局与 Canvas 2D 合成内核（零 MapLibre 依赖），支持 3 座同比例尺城市联排成幅（画廊三联/全景三联）与 1080p/4K/8K 输出
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { getCityBySlug } from './cities';
import { formatCoordinates } from './exportPackaging';
import {
  computeEquivalentZoom,
  estimateViewportSpanKm,
  formatScaleSpan,
} from './mapScale';
import {
  drawFittedPosterTitle,
  getPosterFontFamily,
  POSTER_DISPLAY_SPACING_EM,
} from './posterTypography';
import { getTheme } from './themes';
import type { ThemeId, TriptychShareSnapshot } from './types';

export type TriptychCustomPlaceSlot = Omit<TriptychCitySlot, 'themeId'> | null;

export function buildTriptychSlotFromSlug(
  slug: string,
  themeId: ThemeId,
  fallback?: { slug: string; name: string; country: string; lat: number; lng: number; zoom: number }
): TriptychCitySlot {
  const found = getCityBySlug(slug);
  if (found) {
    return {
      slug: found.slug,
      name: found.name,
      country: found.country,
      lat: found.lat,
      lng: found.lng,
      defaultZoom: found.defaultZoom,
      themeId,
    };
  }
  return {
    slug: fallback?.slug ?? 'tokyo',
    name: fallback?.name ?? 'Tokyo',
    country: fallback?.country ?? 'Japan',
    lat: fallback?.lat ?? 35.6762,
    lng: fallback?.lng ?? 139.6503,
    defaultZoom: fallback?.zoom ?? 11.4,
    themeId,
  };
}

export function pickInitialTriptychSlugs(currentSlug: string): [string, string, string] {
  const defaults = ['tokyo', 'paris', 'newyork', 'london'];
  const second = defaults.find((s) => s !== currentSlug) ?? 'paris';
  const third = defaults.find((s) => s !== currentSlug && s !== second) ?? 'newyork';
  return [currentSlug, second, third];
}

export function resolveInitialTriptychPlaces(
  citySlug: string,
  snapshot?: TriptychShareSnapshot | null
): {
  slugs: [string, string, string];
  customPlaces: [TriptychCustomPlaceSlot, TriptychCustomPlaceSlot, TriptychCustomPlaceSlot];
} {
  const fallback = pickInitialTriptychSlugs(citySlug);
  if (!snapshot) return { slugs: fallback, customPlaces: [null, null, null] };

  const slugs: [string, string, string] = [...fallback];
  const customPlaces: [TriptychCustomPlaceSlot, TriptychCustomPlaceSlot, TriptychCustomPlaceSlot] = [
    null,
    null,
    null,
  ];
  snapshot.slots.forEach((slot, idx) => {
    if (typeof slot.lat === 'number' && typeof slot.lng === 'number') {
      const name = slot.name || `${slot.lat.toFixed(4)}, ${slot.lng.toFixed(4)}`;
      const cleanSlug =
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || `spot-${idx + 1}`;
      customPlaces[idx] = {
        slug: cleanSlug,
        name,
        country: slot.country || '',
        lat: slot.lat,
        lng: slot.lng,
        defaultZoom: slot.defaultZoom ?? 12,
      };
    } else if (slot.slug) {
      slugs[idx] = slot.slug;
    }
  });
  return { slugs, customPlaces };
}

export type TriptychLayout = 'gallery' | 'panoramic';
export type TriptychTier = '1080p' | '4k' | '8k';

export interface TriptychTierSpec {
  id: TriptychTier;
  width: number;
  height: number;
  /** 单幅子图离屏渲染 CSS 宽高与 DPR（最终每幅清晰度 = panelCss * pixelRatio） */
  panelCssW: number;
  panelCssH: number;
  pixelRatio: number;
  label: string;
  sublabel: string;
  includeSignature: boolean;
}

export const TRIPTYCH_TIERS: readonly TriptychTierSpec[] = [
  {
    id: '1080p',
    width: 2160,
    height: 1080,
    panelCssW: 600,
    panelCssH: 760,
    pixelRatio: 1,
    label: '1080p HD',
    sublabel: '2160 × 1080 px',
    includeSignature: true,
  },
  {
    id: '4k',
    width: 4320,
    height: 2160,
    panelCssW: 680,
    panelCssH: 860,
    pixelRatio: 2,
    label: '4K Gallery · 300 DPI',
    sublabel: '4320 × 2160 px',
    includeSignature: false,
  },
  {
    id: '8k',
    width: 7680,
    height: 3840,
    panelCssW: 1180,
    panelCssH: 1490,
    pixelRatio: 2,
    label: '8K Archival Wall',
    sublabel: '7680 × 3840 px',
    includeSignature: false,
  },
] as const;

export interface TriptychPreset {
  id: 'globalIcons' | 'waterCities' | 'pacificRim' | 'eastAsia';
  slugs: readonly [string, string, string];
}

export const TRIPTYCH_PRESETS: readonly TriptychPreset[] = [
  { id: 'globalIcons', slugs: ['tokyo', 'paris', 'newyork'] },
  { id: 'waterCities', slugs: ['venice', 'amsterdam', 'stockholm'] },
  { id: 'pacificRim', slugs: ['sanfrancisco', 'tokyo', 'sydney'] },
  { id: 'eastAsia', slugs: ['beijing', 'shanghai', 'tokyo'] },
] as const;

export interface TriptychPanelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TriptychGeometry {
  padX: number;
  padTop: number;
  padBottom: number;
  gap: number;
  panels: [TriptychPanelRect, TriptychPanelRect, TriptychPanelRect];
  footerTop: number;
  footerH: number;
}

/** 计算三联挂画 3 幅子窗格的严格对称布局与页脚区域（有系列主标题时自动舒展顶部标题区） */
export function computeTriptychGeometry(
  width: number,
  height: number,
  layout: TriptychLayout,
  hasSeriesTitle = false
): TriptychGeometry {
  const padX = Math.round(width * (layout === 'gallery' ? 0.044 : 0.026));
  const padTop = Math.round(
    height *
      (hasSeriesTitle
        ? layout === 'gallery'
          ? 0.132
          : 0.108
        : layout === 'gallery'
          ? 0.062
          : 0.036)
  );
  const padBottom = Math.round(height * (layout === 'gallery' ? 0.195 : 0.155));
  const gap = Math.max(8, Math.round(width * (layout === 'gallery' ? 0.028 : 0.0085)));
  const availW = Math.max(180, width - padX * 2 - gap * 2);
  const panelW = Math.floor(availW / 3);
  const usedW = panelW * 3 + gap * 2;
  const startX = Math.round((width - usedW) * 0.5);
  const panelH = Math.max(120, height - padTop - padBottom);

  const panels: [TriptychPanelRect, TriptychPanelRect, TriptychPanelRect] = [
    { x: startX, y: padTop, w: panelW, h: panelH },
    { x: startX + panelW + gap, y: padTop, w: panelW, h: panelH },
    { x: startX + (panelW + gap) * 2, y: padTop, w: panelW, h: panelH },
  ];

  const footerTop = padTop + panelH;
  const footerH = Math.max(40, height - footerTop);
  return { padX: startX, padTop, padBottom, gap, panels, footerTop, footerH };
}

export interface TriptychCitySlot {
  slug: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
  defaultZoom: number;
  themeId: ThemeId;
}

export interface TriptychPanelCamera {
  slug: string;
  lat: number;
  lng: number;
  zoom: number;
  themeId: ThemeId;
}

/** 计算三座城市各自的渲染相机参数；equalScale=true 时按首城纬度进行 Web Mercator 1:1 同比例尺换算 */
export function computeTriptychPanelCameras(
  slots: readonly [TriptychCitySlot, TriptychCitySlot, TriptychCitySlot],
  baseZoom: number,
  equalScale: boolean,
  panelWidthPx = 680
): {
  cameras: [TriptychPanelCamera, TriptychPanelCamera, TriptychPanelCamera];
  scaleSpanLabel: string;
} {
  const anchorLat = slots[0].lat;
  const clampedBase = Math.max(9.5, Math.min(15.5, baseZoom));
  const cameras = slots.map((slot, idx) => ({
    slug: slot.slug,
    lat: slot.lat,
    lng: slot.lng,
    zoom: equalScale
      ? idx === 0
        ? clampedBase
        : computeEquivalentZoom(clampedBase, anchorLat, slot.lat)
      : slot.defaultZoom,
    themeId: slot.themeId,
  })) as [TriptychPanelCamera, TriptychPanelCamera, TriptychPanelCamera];

  const spanKm = estimateViewportSpanKm(anchorLat, clampedBase, panelWidthPx);
  return {
    cameras,
    scaleSpanLabel: formatScaleSpan(spanKm),
  };
}

export interface RenderTriptychPosterOptions {
  width: number;
  height: number;
  layout: TriptychLayout;
  slots: readonly [TriptychCitySlot, TriptychCitySlot, TriptychCitySlot];
  images: readonly [string | undefined, string | undefined, string | undefined];
  darkFrame?: boolean;
  equalScale?: boolean;
  scaleSpanLabel?: string;
  /** 可选顶部系列纪念主标题（如 "HOME · UNIVERSITY · LIFE" 或 "我们的三座城"） */
  seriesTitle?: string;
  includeSignature?: boolean;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** 将 3 座城市捕获图按画廊三联/全景三联版式合成为 1080p / 4K / 8K 挂墙级三联海报 Canvas */
export async function renderTriptychPosterCanvas(
  opts: RenderTriptychPosterOptions
): Promise<HTMLCanvasElement> {
  const {
    width,
    height,
    layout,
    slots,
    images,
    darkFrame = false,
    equalScale = true,
    scaleSpanLabel = '',
    seriesTitle = '',
    includeSignature = false,
  } = opts;

  const trimmedSeriesTitle = seriesTitle.trim();
  const hasSeriesTitle = trimmedSeriesTitle.length > 0;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const scale = height / 1080;
  const geom = computeTriptychGeometry(width, height, layout, hasSeriesTitle);

  // Museum mat background
  ctx.fillStyle = darkFrame ? '#0d1117' : '#faf8f4';
  ctx.fillRect(0, 0, width, height);

  const loadedImgs = await Promise.all(
    images.map((src) => (src ? loadImg(src) : Promise.resolve(null)))
  );

  const ink = darkFrame ? '#f4f6fb' : '#15181e';
  const muted = darkFrame ? 'rgba(244,246,251,0.58)' : 'rgba(21,24,30,0.56)';
  const rule = darkFrame ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.15)';

  if (hasSeriesTitle) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ink;
    const headerBaseline = Math.round(geom.padTop * 0.62);
    drawFittedPosterTitle(ctx, trimmedSeriesTitle, width * 0.5, headerBaseline, {
      weight: 700,
      family: getPosterFontFamily('serif'),
      baseSize: Math.round(38 * scale),
      maxWidth: width * 0.78,
      latinSpacingEm: POSTER_DISPLAY_SPACING_EM,
    });
    const ruleW = Math.round(width * 0.14);
    const ruleY = Math.round(geom.padTop * 0.8);
    ctx.strokeStyle = rule;
    ctx.lineWidth = Math.max(1, 1.4 * scale);
    ctx.beginPath();
    ctx.moveTo(width * 0.5 - ruleW * 0.5, ruleY);
    ctx.lineTo(width * 0.5 + ruleW * 0.5, ruleY);
    ctx.stroke();
  }

  for (let i = 0; i < 3; i++) {
    const rect = geom.panels[i];
    const slot = slots[i];
    const theme = getTheme(slot.themeId);
    const img = loadedImgs[i];

    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();

    ctx.fillStyle = theme.palette.background;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    if (img) {
      const srcRatio = img.width / Math.max(1, img.height);
      const dstRatio = rect.w / Math.max(1, rect.h);
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (srcRatio > dstRatio) {
        sw = img.height * dstRatio;
        sx = (img.width - sw) * 0.5;
      } else {
        sh = img.width / dstRatio;
        sy = (img.height - sh) * 0.5;
      }
      ctx.drawImage(img, sx, sy, sw, sh, rect.x, rect.y, rect.w, rect.h);
    } else {
      ctx.fillStyle = theme.palette.water;
      ctx.fillRect(rect.x, rect.y + rect.h * 0.62, rect.w, rect.h * 0.38);
      ctx.strokeStyle = theme.palette.roadMotorway;
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(rect.x + 18 * scale, rect.y + rect.h * 0.45);
      ctx.lineTo(rect.x + rect.w - 18 * scale, rect.y + rect.h * 0.35);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle hairline border around each map frame
    ctx.strokeStyle = rule;
    ctx.lineWidth = Math.max(1, 1.4 * scale);
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    // Per-panel editorial caption below each city
    const cx = rect.x + rect.w * 0.5;
    const titleY = geom.footerTop + Math.round(geom.footerH * (layout === 'gallery' ? 0.36 : 0.46));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ink;
    drawFittedPosterTitle(ctx, slot.name, cx, titleY, {
      weight: 700,
      family: getPosterFontFamily('serif'),
      baseSize: Math.round((layout === 'gallery' ? 34 : 30) * scale),
      maxWidth: rect.w * 0.9,
      latinSpacingEm: POSTER_DISPLAY_SPACING_EM,
    });

    ctx.fillStyle = muted;
    ctx.font = `500 ${Math.round(13 * scale)}px ${getPosterFontFamily('mono')}`;
    const metaParts = [
      slot.country ? slot.country.toUpperCase() : '',
      formatCoordinates(slot.lat, slot.lng),
    ].filter(Boolean);
    ctx.fillText(
      metaParts.join(' · '),
      cx,
      titleY + Math.round((layout === 'gallery' ? 28 : 24) * scale)
    );
  }

  // Bottom series footer line & 1:1 true scale stamp
  const footerLineY = height - Math.round(geom.footerH * 0.19);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = muted;
  ctx.font = `500 ${Math.round(12 * scale)}px ${getPosterFontFamily('mono')}`;
  const bottomParts = [
    equalScale && scaleSpanLabel ? `1:1 TRUE SCALE · ⌀ ${scaleSpanLabel}` : 'CURATED CITY TRIPTYCH',
    includeSignature ? 'EVERYCITYMAP.COM' : '© OPENSTREETMAP',
  ];
  ctx.fillText(bottomParts.join('  ·  '), width * 0.5, footerLineY);

  return canvas;
}
