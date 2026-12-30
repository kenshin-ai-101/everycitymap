/**
 * [INPUT]: 依赖 ./types 的 PosterFontStyle（字体栈映射与按需 Google Fonts 加载）
 * [OUTPUT]: 提供 POSTER_FONT_SPECS、isLatinScript、posterTitleText、getPosterFontFamily、ensurePosterFontLoaded、drawPosterTitle、measurePosterTitle、fitPosterTitleSize 与 drawFittedPosterTitle
 * [POS]: lib 的海报文字排版层；统一管理 3 套零网络内置字体与 4 套按需 Google Fonts 艺术/中日文字体，拉丁文大写加字距、非拉丁原样无字距并支持自适应缩字号防截断
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { PosterFontStyle } from './types';

export interface PosterFontSpec {
  id: PosterFontStyle;
  label: string;
  family: string;
  /** 可选 Google Fonts CSS2 family 参数（仅在用户选中时按需加载，零首屏开销） */
  googleQuery?: string;
  /** 加载时预热的字重 */
  loadWeight: number;
}

export const POSTER_FONT_SPECS: ReadonlyArray<PosterFontSpec> = [
  {
    id: 'serif',
    label: 'Editorial',
    family: 'Merriweather, Georgia, serif',
    loadWeight: 700,
  },
  {
    id: 'sans',
    label: 'Clean Sans',
    family: '"Open Sans", system-ui, -apple-system, sans-serif',
    loadWeight: 700,
  },
  {
    id: 'mono',
    label: 'Mono',
    family: '"Fira Mono", ui-monospace, Menlo, monospace',
    loadWeight: 700,
  },
  {
    id: 'didone',
    label: 'Playfair',
    family: '"Playfair Display", Georgia, serif',
    googleQuery: 'Playfair+Display:wght@600;700',
    loadWeight: 700,
  },
  {
    id: 'architect',
    label: 'Cinzel',
    family: 'Cinzel, Georgia, serif',
    googleQuery: 'Cinzel:wght@600;700',
    loadWeight: 700,
  },
  {
    id: 'grotesk',
    label: 'Grotesk',
    family: '"Space Grotesk", system-ui, sans-serif',
    googleQuery: 'Space+Grotesk:wght@600;700',
    loadWeight: 700,
  },
  {
    id: 'cjkSerif',
    label: '宋体/明朝',
    family: '"Noto Serif SC", "Noto Serif JP", "Songti SC", "SimSun", Georgia, serif',
    googleQuery: 'Noto+Serif+SC:wght@600;700',
    loadWeight: 700,
  },
];

const loadedGoogleFonts = new Set<PosterFontStyle>();

/** 拉丁字母上界：Basic Latin + Latin-1 Supplement + Latin Extended-A/B */
const LATIN_CODE_POINT_LIMIT = 0x250;
/** 判定为拉丁文所需的字母占比 */
const LATIN_RATIO_THRESHOLD = 0.8;
/** 默认拉丁标题字距（em）：收紧到不改变既有版式宽度 */
const LATIN_SPACING_EM = 0.12;
/** 渐隐画报模式的大标题拉丁字距（em）：呈现极简展墙海报呼吸感 */
export const POSTER_DISPLAY_SPACING_EM = 0.24;

export interface PosterTitleText {
  /** 拉丁文转大写，非拉丁文保持原样 */
  text: string;
  /** 绘制时套用的字距（em） */
  letterSpacingEm: number;
}

/** 映射海报字体风格到内置或按需加载的艺术字体栈 */
export function getPosterFontFamily(style: PosterFontStyle = 'serif'): string {
  const spec = POSTER_FONT_SPECS.find((s) => s.id === style);
  return spec ? spec.family : POSTER_FONT_SPECS[0].family;
}

/** 按需注入 Google Fonts 样式表并等待字形就绪（仅对 4 套扩展艺术/中文字体生效，零首屏开销） */
export async function ensurePosterFontLoaded(style: PosterFontStyle): Promise<void> {
  if (typeof document === 'undefined' || loadedGoogleFonts.has(style)) return;
  const spec = POSTER_FONT_SPECS.find((s) => s.id === style);
  if (!spec?.googleQuery) {
    loadedGoogleFonts.add(style);
    return;
  }
  const linkId = `ecm-gfont-${style}`;
  if (!document.getElementById(linkId)) {
    const link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${spec.googleQuery}&display=swap`;
    document.head.appendChild(link);
  }
  try {
    if (document.fonts && typeof document.fonts.load === 'function') {
      await Promise.race([
        document.fonts.load(`${spec.loadWeight} 48px ${spec.family}`),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    }
  } catch {
    // 离线或字体加载受限时静默回退系统衬线/无衬线
  }
  loadedGoogleFonts.add(style);
}

/** 字母中超过 80% 落在拉丁区段即视为拉丁文；无字母时按拉丁文处理 */
export function isLatinScript(text: string): boolean {
  let latin = 0;
  let alphabetic = 0;
  for (const char of text) {
    if (!/\p{L}/u.test(char)) continue;
    alphabetic++;
    if ((char.codePointAt(0) ?? 0) < LATIN_CODE_POINT_LIMIT) latin++;
  }
  if (alphabetic === 0) return true;
  return latin / alphabetic > LATIN_RATIO_THRESHOLD;
}

/** 把用户输入的标题转成排版后的文本与字距（可指定拉丁字距） */
export function posterTitleText(
  text: string,
  latinSpacingEm: number = LATIN_SPACING_EM
): PosterTitleText {
  const trimmed = text.trim();
  if (!trimmed) return { text: trimmed, letterSpacingEm: 0 };
  if (isLatinScript(trimmed)) {
    return { text: trimmed.toUpperCase(), letterSpacingEm: latinSpacingEm };
  }
  return { text: trimmed, letterSpacingEm: 0 };
}

/** 按脚本感知规则绘制标题：拉丁文大写加字距，非拉丁文原样；绘制后复位字距 */
export function drawPosterTitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  latinSpacingEm: number = LATIN_SPACING_EM
): void {
  const { text: label, letterSpacingEm } = posterTitleText(text, latinSpacingEm);
  const previous = ctx.letterSpacing;
  ctx.letterSpacing = `${letterSpacingEm}em`;
  ctx.fillText(label, x, y);
  ctx.letterSpacing = previous;
}

/** 按脚本感知规则测量标题宽度（含字距），用于自适应字号与避让 */
export function measurePosterTitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  latinSpacingEm: number = LATIN_SPACING_EM
): number {
  const { text: label, letterSpacingEm } = posterTitleText(text, latinSpacingEm);
  const previous = ctx.letterSpacing;
  ctx.letterSpacing = `${letterSpacingEm}em`;
  const width = ctx.measureText(label).width;
  ctx.letterSpacing = previous;
  return width;
}

/**
 * 按实测像素宽度动态收敛字号，避免长城市名（如 San Francisco / Rio de Janeiro）在海报上截断溢边。
 */
export function fitPosterTitleSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  opts: {
    weight: number;
    family: string;
    baseSize: number;
    maxWidth: number;
    minSize?: number;
    latinSpacingEm?: number;
  }
): number {
  const {
    weight,
    family,
    baseSize,
    maxWidth,
    minSize = Math.max(12, Math.round(baseSize * 0.36)),
    latinSpacingEm = LATIN_SPACING_EM,
  } = opts;
  if (!text.trim() || maxWidth <= 0) return baseSize;

  let size = baseSize;
  ctx.font = `${weight} ${Math.round(size)}px ${family}`;
  const measured = measurePosterTitle(ctx, text, latinSpacingEm);
  if (measured <= maxWidth) return size;

  // 一次比例预估 + 精修，避免长标题多次循环测量
  size = Math.max(minSize, Math.floor((size * maxWidth) / measured));
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > minSize && measurePosterTitle(ctx, text, latinSpacingEm) > maxWidth) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

/** 一步完成自适应字号设置与脚本感知标题绘制 */
export function drawFittedPosterTitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    weight: number;
    family: string;
    baseSize: number;
    maxWidth: number;
    minSize?: number;
    latinSpacingEm?: number;
  }
): number {
  const size = fitPosterTitleSize(ctx, text, opts);
  ctx.font = `${opts.weight} ${Math.round(size)}px ${opts.family}`;
  drawPosterTitle(ctx, text, x, y, opts.latinSpacingEm ?? LATIN_SPACING_EM);
  return size;
}
