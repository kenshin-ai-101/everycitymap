/**
 * [INPUT]: 依赖 ./types 的 PosterFontStyle（字体栈映射）
 * [OUTPUT]: 提供 isLatinScript、posterTitleText、getPosterFontFamily、drawPosterTitle、measurePosterTitle、fitPosterTitleSize 与 drawFittedPosterTitle
 * [POS]: lib 的海报文字排版层；海报、分享卡、纸质沙盘标签卡与视频帧的标题统一经它处理，拉丁文大写加字距、非拉丁原样无字距并支持自适应缩字号防截断
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { PosterFontStyle } from './types';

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

/** 映射海报字体风格到站点已预加载的字体栈（零额外字体下载） */
export function getPosterFontFamily(style: PosterFontStyle = 'serif'): string {
  switch (style) {
    case 'sans':
      return '"Open Sans", system-ui, -apple-system, sans-serif';
    case 'mono':
      return '"Fira Mono", ui-monospace, Menlo, monospace';
    case 'serif':
    default:
      return 'Merriweather, Georgia, serif';
  }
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
