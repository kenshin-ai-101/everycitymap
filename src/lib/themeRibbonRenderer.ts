/**
 * [INPUT]: 依赖 ./posterTypography、./themes 与 ./types；packageThemesZipBlob 按需动态加载 jszip（零静态包体积开销）
 * [OUTPUT]: 对外提供 RibbonBandAngle、ThemeZipQuality、ThemeZipQualitySpec、THEME_ZIP_QUALITY_SPECS、ThemeRibbonPreset、THEME_RIBBON_PRESETS、computeRibbonBandPolygon、renderThemeRibbonPosterCanvas 与 packageThemesZipBlob
 * [POS]: lib 的多主题色带拼图海报合成器与批量主题 ZIP 打包器（灵感源自 maptoposter Issue #125 与 --all-themes），被 ThemeRibbonStudio 与 ThemeContactSheetModal 消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { drawFittedPosterTitle, getPosterFontFamily, POSTER_DISPLAY_SPACING_EM } from './posterTypography';
import { getTheme } from './themes';
import type { ThemeId } from './types';

export type RibbonBandAngle = 'vertical' | 'diagonal';
export type ThemeZipQuality = 'quick' | '2k' | '4k';

export interface ThemeZipQualitySpec {
  id: ThemeZipQuality;
  cssWidth: number;
  cssHeight: number;
  pixelRatio: number;
  outWidth: number;
  outHeight: number;
}

export const THEME_ZIP_QUALITY_SPECS: Readonly<Record<ThemeZipQuality, ThemeZipQualitySpec>> = {
  quick: { id: 'quick', cssWidth: 420, cssHeight: 315, pixelRatio: 1, outWidth: 420, outHeight: 315 },
  '2k': { id: '2k', cssWidth: 1024, cssHeight: 768, pixelRatio: 2, outWidth: 2048, outHeight: 1536 },
  '4k': { id: '4k', cssWidth: 1920, cssHeight: 1440, pixelRatio: 2, outWidth: 3840, outHeight: 2880 },
};

export interface ThemeRibbonPreset {
  id: 'dawnToNight' | 'coastalInk' | 'botanical' | 'neonCity';
  themes: readonly ThemeId[];
}

export const THEME_RIBBON_PRESETS: ReadonlyArray<ThemeRibbonPreset> = [
  {
    id: 'dawnToNight',
    themes: ['paper', 'terracotta', 'sunset', 'midnight', 'noir'],
  },
  {
    id: 'coastalInk',
    themes: ['contrast', 'ocean', 'cobalt', 'blueprint', 'midnight'],
  },
  {
    id: 'botanical',
    themes: ['beige', 'autumn', 'forest', 'emerald', 'copper'],
  },
  {
    id: 'neonCity',
    themes: ['paper', 'pastel', 'sunset', 'cyberpunk', 'noir'],
  },
];

/**
 * 计算多主题色带拼图中第 index 条色带的精确闭合裁剪多边形（支持垂直直切与 12% 画廊斜切）。
 * 首尾外边缘严格贴合画幅边界，保证四角 100% 满幅零留白。
 */
export function computeRibbonBandPolygon(
  artX: number,
  artY: number,
  artW: number,
  artH: number,
  index: number,
  total: number,
  angle: RibbonBandAngle
): Array<[number, number]> {
  const count = Math.max(1, total);
  const i = Math.max(0, Math.min(count - 1, index));
  const slant = angle === 'diagonal' ? artW * 0.11 : 0;

  const seamX = (k: number, isTop: boolean): number => {
    if (k <= 0) return artX;
    if (k >= count) return artX + artW;
    const base = artX + (artW * k) / count;
    const offset = isTop ? slant * 0.5 : -slant * 0.5;
    return Math.max(artX, Math.min(artX + artW, base + offset));
  };

  const xTopLeft = seamX(i, true);
  const xTopRight = seamX(i + 1, true);
  const xBotRight = seamX(i + 1, false);
  const xBotLeft = seamX(i, false);

  return [
    [xTopLeft, artY],
    [xTopRight, artY],
    [xBotRight, artY + artH],
    [xBotLeft, artY + artH],
  ];
}

export interface RenderThemeRibbonOptions {
  width: number;
  height: number;
  themes: ThemeId[];
  angle: RibbonBandAngle;
  thumbs: Partial<Record<ThemeId, string>>;
  cityName: string;
  country: string;
  coordinatesText: string;
  darkFrame?: boolean;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** 将 2–6 套同取景主题地图无缝拼接为单张画廊级多主题色带拼图海报 Canvas */
export async function renderThemeRibbonPosterCanvas(
  opts: RenderThemeRibbonOptions
): Promise<HTMLCanvasElement> {
  const {
    width,
    height,
    themes,
    angle,
    thumbs,
    cityName,
    country,
    coordinatesText,
    darkFrame = false,
  } = opts;

  const activeThemes: ThemeId[] = themes.length >= 2 ? themes.slice(0, 6) : ['paper', 'sunset', 'midnight'];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const scale = Math.min(width, height) / 1080;

  // Museum mat background
  ctx.fillStyle = darkFrame ? '#0e1218' : '#faf8f4';
  ctx.fillRect(0, 0, width, height);

  const padX = Math.round(width * 0.055);
  const padTop = Math.round(height * 0.055);
  const footerH = Math.round(height * 0.175);
  const artW = width - padX * 2;
  const artH = height - padTop - footerH;

  // Load all available theme images in parallel
  const loadedImgs = await Promise.all(
    activeThemes.map((tId) => (thumbs[tId] ? loadImg(thumbs[tId]!) : Promise.resolve(null)))
  );

  for (let i = 0; i < activeThemes.length; i++) {
    const t = getTheme(activeThemes[i]);
    const poly = computeRibbonBandPolygon(padX, padTop, artW, artH, i, activeThemes.length, angle);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let k = 1; k < poly.length; k++) ctx.lineTo(poly[k][0], poly[k][1]);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = t.palette.background;
    ctx.fillRect(padX, padTop, artW, artH);

    const img = loadedImgs[i];
    if (img) {
      // Cover-fit image identically across every band so streets align seamlessly across seams!
      const srcRatio = img.width / Math.max(1, img.height);
      const dstRatio = artW / Math.max(1, artH);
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
      ctx.drawImage(img, sx, sy, sw, sh, padX, padTop, artW, artH);
    } else {
      ctx.fillStyle = t.palette.water;
      ctx.fillRect(padX, padTop + artH * 0.62, artW, artH * 0.38);
      ctx.strokeStyle = t.palette.roadMotorway;
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(padX, padTop + artH * 0.48);
      ctx.lineTo(padX + artW, padTop + artH * 0.36);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Crisp gallery seam hairlines between bands
  ctx.strokeStyle = darkFrame ? 'rgba(255,255,255,0.42)' : 'rgba(250,248,244,0.88)';
  ctx.lineWidth = Math.max(1.5, 2.2 * scale);
  for (let i = 1; i < activeThemes.length; i++) {
    const poly = computeRibbonBandPolygon(padX, padTop, artW, artH, i, activeThemes.length, angle);
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    ctx.lineTo(poly[3][0], poly[3][1]);
    ctx.stroke();
  }

  // Outer gallery hairline frame
  ctx.strokeStyle = darkFrame ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.16)';
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.strokeRect(padX, padTop, artW, artH);

  // Footer typography & theme spectrum legend bar
  const footerTop = padTop + artH;
  const ink = darkFrame ? '#f3f6fb' : '#14171c';
  const muted = darkFrame ? 'rgba(243,246,251,0.62)' : 'rgba(20,23,28,0.58)';

  // Multi-theme color spectrum strip centered right below frame
  const swatchW = Math.round(36 * scale);
  const swatchH = Math.round(6 * scale);
  const swatchGap = Math.round(8 * scale);
  const totalSwatchW = activeThemes.length * swatchW + (activeThemes.length - 1) * swatchGap;
  const swatchY = footerTop + Math.round(footerH * 0.14);
  activeThemes.forEach((tId, idx) => {
    const def = getTheme(tId);
    const sx = (width - totalSwatchW) * 0.5 + idx * (swatchW + swatchGap);
    ctx.fillStyle = def.swatchColors[2] || def.palette.roadMotorway;
    ctx.fillRect(sx, swatchY, swatchW, swatchH);
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink;
  drawFittedPosterTitle(ctx, cityName, width * 0.5, footerTop + footerH * 0.58, {
    weight: 700,
    family: getPosterFontFamily('serif'),
    baseSize: Math.round(46 * scale),
    maxWidth: artW * 0.88,
    latinSpacingEm: POSTER_DISPLAY_SPACING_EM,
  });

  ctx.fillStyle = muted;
  ctx.font = `500 ${Math.round(14 * scale)}px ${getPosterFontFamily('mono')}`;
  const subParts = [
    country ? country.toUpperCase() : '',
    coordinatesText,
    activeThemes.map((id) => getTheme(id).name.toUpperCase()).join(' / '),
  ].filter(Boolean);
  ctx.fillText(subParts.join('  ·  '), width * 0.5, footerTop + footerH * 0.82);

  return canvas;
}

/** 按需动态加载 jszip，将多套已渲染主题地图打包为单一离线 .zip 合集 */
export async function packageThemesZipBlob(
  citySlug: string,
  thumbs: Partial<Record<ThemeId, string>>,
  themeIds: ThemeId[]
): Promise<{ blob: Blob; count: number }> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  let count = 0;
  for (const id of themeIds) {
    const dataUrl = thumbs[id];
    if (!dataUrl || !dataUrl.includes(',')) continue;
    const base64 = dataUrl.split(',')[1];
    zip.file(`everycitymap-${citySlug}-${id}.png`, base64, { base64: true });
    count++;
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, count };
}
