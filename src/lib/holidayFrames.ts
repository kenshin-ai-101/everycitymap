/**
 * [INPUT]: 依赖 ./qrcode 的 drawQrCodeOnCanvas、./themes 的 DECONSTRUCT_LAYER_COUNT 与 ./posterTypography 的 drawPosterTitle
 * [OUTPUT]: 提供 HolidayFrameId / ShareCardStyleId / GiftMarkId、HOLIDAY_THEMES 及节日画框与分享卡 Canvas 合成器
 * [POS]: lib 的节日卡片视觉与合成层，被 ExportStudioOverlay、DeconstructView、ShareModal 与 deconstructPoster 复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { drawQrCodeOnCanvas } from './qrcode';
import { DECONSTRUCT_LAYER_COUNT } from './themes';
import { drawPosterTitle } from './posterTypography';

export type HolidayFrameId = 'none' | 'pure-gold' | 'pine-snow' | 'berry-bell' | 'ice-gold';
export type ShareCardStyleId = 'classic' | 'pure-gold' | 'pine-snow' | 'berry-bell' | 'ice-gold';
export type GiftMarkId = 'none' | 'heart' | 'star' | 'snow';

export interface HolidayThemeMeta {
  id: Exclude<HolidayFrameId, 'none'>;
  name: string;
  dotColor: string;
  bgTop: string;
  bgBottom: string;
  borderOuter: string;
  borderInner: string;
  accent: string;
  greetingColor: string;
  titleColor: string;
  mutedColor: string;
  snowflakeColor: string;
}

export const HOLIDAY_THEMES: Record<Exclude<HolidayFrameId, 'none'>, HolidayThemeMeta> = {
  'pure-gold': {
    id: 'pure-gold',
    name: 'Pure Gold',
    dotColor: '#c59a2d',
    bgTop: '#fffdf4',
    bgBottom: '#fdf5dc',
    borderOuter: '#d4a63a',
    borderInner: '#e7cb7c',
    accent: '#d4a63a',
    greetingColor: '#b45309',
    titleColor: '#1f232c',
    mutedColor: '#7a6c4e',
    snowflakeColor: '#d4a63a',
  },
  'pine-snow': {
    id: 'pine-snow',
    name: 'Pine Snow',
    dotColor: '#16a34a',
    bgTop: '#eefcf5',
    bgBottom: '#daf6e7',
    borderOuter: '#84d1a6',
    borderInner: '#b5e7cb',
    accent: '#15803d',
    greetingColor: '#166534',
    titleColor: '#162820',
    mutedColor: '#567a68',
    snowflakeColor: '#67c191',
  },
  'berry-bell': {
    id: 'berry-bell',
    name: 'Berry Bell',
    dotColor: '#e15b64',
    bgTop: '#fff5f4',
    bgBottom: '#fde8e6',
    borderOuter: '#efb1b4',
    borderInner: '#f7cfd1',
    accent: '#dc2626',
    greetingColor: '#be123c',
    titleColor: '#2a191c',
    mutedColor: '#8d5b61',
    snowflakeColor: '#e15b64',
  },
  'ice-gold': {
    id: 'ice-gold',
    name: 'Ice Gold',
    dotColor: '#eab308',
    bgTop: '#eef6fd',
    bgBottom: '#dfeefb',
    borderOuter: '#e0c482',
    borderInner: '#ecd9a8',
    accent: '#d99b26',
    greetingColor: '#b45309',
    titleColor: '#1a2433',
    mutedColor: '#5d738c',
    snowflakeColor: '#68a6e2',
  },
};

export const HOLIDAY_THEME_LIST: HolidayThemeMeta[] = [
  HOLIDAY_THEMES['pure-gold'],
  HOLIDAY_THEMES['pine-snow'],
  HOLIDAY_THEMES['berry-bell'],
  HOLIDAY_THEMES['ice-gold'],
];

export const HOLIDAY_GREETING_PRESETS = [
  'Merry Christmas 2026',
  'Happy New Year 2027',
  'Home for Christmas · 2026',
  'Where we met · 2026',
] as const;

export const GIFT_NOTE_PRESETS = [
  'Where we met',
  'Home for Christmas · 2026',
  'Our favorite trip · 2026',
  'Merry Christmas 2026',
] as const;

export const GIFT_MARK_OPTIONS: Array<{
  id: GiftMarkId;
  symbol: string;
  label: string;
}> = [
  { id: 'none', symbol: '—', label: 'None' },
  { id: 'heart', symbol: '♥', label: 'Heart' },
  { id: 'star', symbol: '✦', label: 'Star' },
  { id: 'snow', symbol: '❄', label: 'Snow' },
];

export function getGiftMarkSymbol(mark: GiftMarkId): string {
  if (mark === 'heart') return '♥';
  if (mark === 'star') return '✦';
  if (mark === 'snow') return '❄';
  return '';
}

export interface HolidayArtworkRect {
  artX: number;
  artY: number;
  artW: number;
  artH: number;
  footerCenterY: number;
  marginX: number;
  marginTop: number;
  footerH: number;
}

/**
 * Computes the inner map window rectangle inside a Holiday Card Frame poster
 * so the WebGL map sits framed above the holiday greeting footer (matching 06_ref_dl_step2_holiday.png).
 */
export function computeHolidayArtworkRect(
  width: number,
  height: number
): HolidayArtworkRect {
  const minDim = Math.min(width, height);
  const marginX = Math.round(minDim * 0.068);
  const marginTop = Math.round(height * 0.072);
  const footerH = Math.round(Math.max(height * 0.145, minDim * 0.145));
  const artX = marginX;
  const artY = marginTop;
  const artW = width - marginX * 2;
  const artH = Math.max(120, height - marginTop - footerH);
  const footerCenterY = artY + artH + footerH * 0.5;
  return { artX, artY, artW, artH, footerCenterY, marginX, marginTop, footerH };
}

// ---------- Vector Ornament Primitives (crisp at 1080px AND 8000px!) ----------

function drawSixPointSnowflake(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  lineW: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    // Branches
    ctx.moveTo(0, -r * 0.52);
    ctx.lineTo(-r * 0.24, -r * 0.74);
    ctx.moveTo(0, -r * 0.52);
    ctx.lineTo(r * 0.24, -r * 0.74);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  glow = true
): void {
  ctx.save();
  if (glow) {
    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 2.1);
    grad.addColorStop(0, 'rgba(245, 197, 66, 0.42)');
    grad.addColorStop(1, 'rgba(245, 197, 66, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.22;
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner;
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFestivePineTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  h: number
): void {
  ctx.save();
  const w = h * 0.62;
  // Trunk
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(cx - w * 0.11, bottomY - h * 0.16, w * 0.22, h * 0.16);

  // 3 Layered evergreen tiers
  const tiers = [
    { topY: bottomY - h * 0.50, baseY: bottomY - h * 0.14, halfW: w * 0.50, col: '#166534' },
    { topY: bottomY - h * 0.74, baseY: bottomY - h * 0.36, halfW: w * 0.40, col: '#15803d' },
    { topY: bottomY - h * 0.94, baseY: bottomY - h * 0.60, halfW: w * 0.29, col: '#22c55e' },
  ];
  for (const t of tiers) {
    ctx.fillStyle = t.col;
    ctx.beginPath();
    ctx.moveTo(cx, t.topY);
    ctx.lineTo(cx - t.halfW, t.baseY);
    ctx.lineTo(cx + t.halfW, t.baseY);
    ctx.closePath();
    ctx.fill();
  }
  // Tiny ornaments
  const dots: Array<[number, number, string]> = [
    [-0.14, 0.34, '#ef4444'],
    [0.16, 0.28, '#f59e0b'],
    [0.08, 0.54, '#ef4444'],
    [-0.10, 0.62, '#fbbf24'],
  ];
  for (const [dx, dy, col] of dots) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx + w * dx, bottomY - h * dy, Math.max(1.5, h * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
  // Star topper
  drawFourPointStar(ctx, cx, bottomY - h * 0.99, h * 0.13, '#eab308', false);
  ctx.restore();
}

function drawHollySprig(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  flipX = false
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (flipX) ctx.scale(-1, 1);

  // Two emerald leaves
  const drawLeaf = (angle: number) => {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(size * 0.45, -size * 0.36, size * 0.95, 0);
    ctx.quadraticCurveTo(size * 0.45, size * 0.36, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawLeaf(-0.55);
  drawLeaf(-2.45);

  // Three crimson berries at center
  const br = size * 0.16;
  const pts: Array<[number, number]> = [
    [0, -br * 0.6],
    [-br * 0.85, br * 0.65],
    [br * 0.85, br * 0.65],
  ];
  for (const [bx, by] of pts) {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.28, by - br * 0.28, br * 0.26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTopStringLights(
  ctx: CanvasRenderingContext2D,
  x1: number,
  x2: number,
  topY: number,
  sag: number,
  scale: number
): void {
  ctx.save();
  // Wire
  ctx.strokeStyle = 'rgba(22, 101, 52, 0.42)';
  ctx.lineWidth = Math.max(1.2, 1.4 * scale);
  ctx.beginPath();
  ctx.moveTo(x1, topY);
  ctx.quadraticCurveTo((x1 + x2) * 0.5, topY + sag, x2, topY);
  ctx.stroke();

  // Glowing bulbs along curve
  const colors = ['#f59e0b', '#10b981', '#ef4444', '#fbbf24', '#14b8a6', '#f43f5e', '#22c55e', '#f59e0b', '#10b981'];
  const count = colors.length;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const inv = 1 - t;
    const bx = inv * inv * x1 + 2 * inv * t * ((x1 + x2) * 0.5) + t * t * x2;
    const by = inv * inv * topY + 2 * inv * t * (topY + sag) + t * t * topY + 3 * scale;
    const col = colors[i];

    // Soft glow halo
    const glow = ctx.createRadialGradient(bx, by, 1 * scale, bx, by, 13 * scale);
    glow.addColorStop(0, `${col}66`);
    glow.addColorStop(1, `${col}00`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, 13 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Bulb core
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, by, 4.2 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTopRibbonBell(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  // Green holly backdrop leaves
  drawHollySprig(ctx, 0, -size * 0.1, size * 0.85, false);
  // Red bow loops
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.ellipse(-size * 0.36, -size * 0.14, size * 0.32, size * 0.18, -0.25, 0, Math.PI * 2);
  ctx.ellipse(size * 0.36, -size * 0.14, size * 0.32, size * 0.18, 0.25, 0, Math.PI * 2);
  ctx.fill();
  // Golden bell underneath
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.arc(0, size * 0.24, size * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(-size * 0.07, size * 0.16, size * 0.08, 0, Math.PI * 2);
  ctx.fill();
  // Center bow knot
  ctx.fillStyle = '#be123c';
  ctx.beginPath();
  ctx.arc(0, -size * 0.12, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSoftBokehField(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scale: number,
  themeId: Exclude<HolidayFrameId, 'none'>
): void {
  // Deterministic subtle sparkle/snow dust dots around border margins
  const spots: Array<[number, number, number, string]> = [
    [0.032, 0.18, 3.2, '#ffffff'],
    [0.968, 0.24, 2.8, '#ffffff'],
    [0.025, 0.56, 2.4, '#f59e0b'],
    [0.975, 0.62, 3.0, '#ffffff'],
    [0.045, 0.82, 4.2, '#f59e0b'],
    [0.955, 0.80, 3.8, '#f59e0b'],
    [0.14, 0.94, 2.6, '#ffffff'],
    [0.86, 0.93, 2.6, '#ffffff'],
    [0.24, 0.032, 2.4, '#fbbf24'],
    [0.76, 0.035, 2.4, '#fbbf24'],
    [0.36, 0.96, 2.2, '#fbbf24'],
    [0.64, 0.955, 2.2, '#fbbf24'],
  ];
  ctx.save();
  for (const [nx, ny, r, col] of spots) {
    const px = nx * width;
    const py = ny * height;
    const rad = r * scale;
    ctx.globalAlpha = themeId === 'pure-gold' || themeId === 'ice-gold' ? 0.55 : 0.45;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws the Holiday Card Frame background + border + festive ornaments + footer typography
 * around the inner artwork window at ANY resolution (1080p up to 8000 × 8000 px!).
 */
export function drawHolidayPosterBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frameId: Exclude<HolidayFrameId, 'none'>
): HolidayArtworkRect {
  const theme = HOLIDAY_THEMES[frameId];
  const rect = computeHolidayArtworkRect(width, height);
  const scale = Math.min(width, height) / 1080;

  // Festive card mat gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, theme.bgTop);
  grad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  drawSoftBokehField(ctx, width, height, scale, frameId);

  // Outer decorative frame border(s)
  const insetOuter = Math.round(Math.min(width, height) * 0.022);
  const insetSecond = insetOuter + Math.round(6 * scale);
  ctx.save();
  ctx.strokeStyle = theme.borderOuter;
  ctx.lineWidth = Math.max(1.5, 2.1 * scale);
  ctx.strokeRect(
    insetOuter,
    insetOuter,
    width - insetOuter * 2,
    height - insetOuter * 2
  );
  if (frameId === 'pure-gold' || frameId === 'ice-gold') {
    ctx.strokeStyle = theme.borderInner;
    ctx.lineWidth = Math.max(1, 1.15 * scale);
    ctx.strokeRect(
      insetSecond,
      insetSecond,
      width - insetSecond * 2,
      height - insetSecond * 2
    );
  }
  ctx.restore();

  // Crisp white mat rim framing the map artwork window
  const matRim = Math.round(6 * scale);
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(
    rect.artX - matRim,
    rect.artY - matRim,
    rect.artW + matRim * 2,
    rect.artH + matRim * 2
  );
  ctx.strokeStyle = theme.borderInner;
  ctx.lineWidth = Math.max(1, 1.2 * scale);
  ctx.strokeRect(
    rect.artX - matRim,
    rect.artY - matRim,
    rect.artW + matRim * 2,
    rect.artH + matRim * 2
  );
  ctx.restore();

  return rect;
}

export function drawHolidayPosterOrnamentsAndFooter(
  ctx: CanvasRenderingContext2D,
  opts: {
    width: number;
    height: number;
    frameId: Exclude<HolidayFrameId, 'none'>;
    rect: HolidayArtworkRect;
    cityName: string;
    showCityName: boolean;
    greeting: string;
    coordinatesText: string;
    showCoordinates: boolean;
    giftMark: GiftMarkId;
    includeSignature?: boolean;
  }
): void {
  const {
    width,
    height,
    frameId,
    rect,
    cityName,
    showCityName,
    greeting,
    coordinatesText,
    showCoordinates,
    giftMark,
    includeSignature = false,
  } = opts;
  const theme = HOLIDAY_THEMES[frameId];
  const scale = Math.min(width, height) / 1080;
  const topBandY = rect.marginTop * 0.5;
  const insetOuter = Math.round(Math.min(width, height) * 0.022);
  const cornerXOffset = insetOuter + Math.round(32 * scale);
  const bottomCornerY = height - insetOuter - Math.round(28 * scale);

  // Top & Corner Ornaments per Holiday Theme
  if (frameId === 'pure-gold') {
    drawSixPointSnowflake(ctx, cornerXOffset, topBandY, 13 * scale, theme.snowflakeColor, 1.7 * scale);
    drawSixPointSnowflake(ctx, width - cornerXOffset, topBandY, 13 * scale, theme.snowflakeColor, 1.7 * scale);
    drawSixPointSnowflake(ctx, width * 0.36, topBandY, 8 * scale, theme.snowflakeColor, 1.3 * scale);
    drawSixPointSnowflake(ctx, width * 0.64, topBandY, 8 * scale, theme.snowflakeColor, 1.3 * scale);
    drawFourPointStar(ctx, width * 0.5, topBandY, 18 * scale, theme.accent, true);
    drawSixPointSnowflake(ctx, cornerXOffset, bottomCornerY, 12 * scale, theme.snowflakeColor, 1.6 * scale);
    drawSixPointSnowflake(ctx, width - cornerXOffset, bottomCornerY, 12 * scale, theme.snowflakeColor, 1.6 * scale);
    drawFourPointStar(ctx, cornerXOffset + 42 * scale, bottomCornerY - 34 * scale, 9 * scale, theme.accent, false);
    drawFourPointStar(ctx, width - cornerXOffset - 42 * scale, bottomCornerY - 34 * scale, 9 * scale, theme.accent, false);
  } else if (frameId === 'pine-snow') {
    drawTopStringLights(
      ctx,
      insetOuter + 14 * scale,
      width - insetOuter - 14 * scale,
      insetOuter + 12 * scale,
      20 * scale,
      scale
    );
    drawFestivePineTree(ctx, cornerXOffset + 12 * scale, bottomCornerY + 12 * scale, 48 * scale);
    drawFestivePineTree(ctx, width - cornerXOffset - 12 * scale, bottomCornerY + 12 * scale, 48 * scale);
  } else if (frameId === 'berry-bell') {
    drawSixPointSnowflake(ctx, cornerXOffset + 10 * scale, topBandY, 13 * scale, theme.snowflakeColor, 1.7 * scale);
    drawSixPointSnowflake(ctx, width - cornerXOffset - 10 * scale, topBandY, 13 * scale, theme.snowflakeColor, 1.7 * scale);
    drawTopRibbonBell(ctx, width * 0.5, topBandY, 24 * scale);
    drawHollySprig(ctx, cornerXOffset + 16 * scale, bottomCornerY - 4 * scale, 22 * scale, false);
    drawHollySprig(ctx, width - cornerXOffset - 16 * scale, bottomCornerY - 4 * scale, 22 * scale, true);
  } else if (frameId === 'ice-gold') {
    drawSixPointSnowflake(ctx, cornerXOffset + 10 * scale, topBandY, 13 * scale, theme.snowflakeColor, 1.7 * scale);
    drawSixPointSnowflake(ctx, width - cornerXOffset - 10 * scale, topBandY, 13 * scale, theme.snowflakeColor, 1.7 * scale);
    drawHollySprig(ctx, width * 0.42, topBandY, 12 * scale, false);
    drawHollySprig(ctx, width * 0.58, topBandY, 12 * scale, true);
    drawFourPointStar(ctx, width * 0.5, topBandY, 18 * scale, theme.accent, true);
    drawFestivePineTree(ctx, cornerXOffset + 12 * scale, bottomCornerY + 12 * scale, 44 * scale);
    drawFestivePineTree(ctx, width - cornerXOffset - 12 * scale, bottomCornerY + 12 * scale, 44 * scale);
  }

  // Dedicated Holiday Card Greeting Footer (aligned to 06_ref_dl_step2_holiday.png!)
  ctx.save();
  ctx.textAlign = 'center';
  const cx = width * 0.5;
  let curY = rect.artY + rect.artH + Math.round(rect.footerH * 0.24);

  // Small top ornament mark above city name (giftMark or golden 4-point star)
  if (giftMark !== 'none') {
    ctx.fillStyle = theme.accent;
    ctx.font = `600 ${Math.round(16 * scale)}px Georgia, serif`;
    ctx.fillText(getGiftMarkSymbol(giftMark), cx, curY);
  } else {
    drawFourPointStar(ctx, cx, curY - 4 * scale, 8 * scale, theme.accent, false);
  }
  curY += Math.round(30 * scale);

  if (showCityName && cityName.trim()) {
    ctx.fillStyle = theme.titleColor;
    ctx.font = `700 ${Math.round(34 * scale)}px Merriweather, Georgia, serif`;
    drawPosterTitle(ctx, cityName, cx, curY);
    curY += Math.round(26 * scale);
  }

  if (greeting.trim()) {
    ctx.fillStyle = theme.greetingColor;
    ctx.font = `italic 600 ${Math.round(19 * scale)}px Merriweather, Georgia, serif`;
    ctx.fillText(greeting.trim(), cx, curY);
    curY += Math.round(20 * scale);
  }

  if (showCoordinates && coordinatesText.trim()) {
    ctx.fillStyle = theme.mutedColor;
    ctx.font = `500 ${Math.round(11.5 * scale)}px "Fira Mono", monospace`;
    ctx.fillText(coordinatesText.trim(), cx, curY);
  }

  if (includeSignature) {
    ctx.fillStyle = theme.mutedColor;
    ctx.globalAlpha = 0.65;
    ctx.font = `500 ${Math.round(10 * scale)}px "Open Sans", sans-serif`;
    ctx.fillText('everycitymap.com', cx, height - Math.round(11 * scale));
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------- Editorial Share Card Renderer (aligned 1:1 to 01_ref_dec_share.png & 01d_ref_share_puregold.png) ----------

export interface EditorialShareCardOptions {
  artworkSource: HTMLCanvasElement | HTMLImageElement;
  artworkFit?: 'cover' | 'contain';
  artworkBg?: string;
  cityName: string;
  country: string;
  coordinatesText: string;
  showCoordinates: boolean;
  shareUrl: string;
  cardStyle: ShareCardStyleId;
  holidayGreeting?: string;
  authorName?: string;
  authorAvatarImg?: HTMLImageElement | null;
}

export function renderEditorialShareCardCanvas(
  opts: EditorialShareCardOptions
): HTMLCanvasElement {
  const {
    artworkSource,
    artworkFit = 'cover',
    artworkBg = '#f5f7fa',
    cityName,
    country,
    coordinatesText,
    showCoordinates,
    shareUrl,
    cardStyle,
    holidayGreeting = 'Merry Christmas 2026',
    authorName = '',
    authorAvatarImg = null,
  } = opts;

  const w = 1600;
  const h = 1320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const isHoliday = cardStyle !== 'classic';
  const holidayMeta = isHoliday ? HOLIDAY_THEMES[cardStyle] : null;
  const scale = w / 1080;

  // 1. Card Outer Paper / Festive Background
  if (holidayMeta) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, holidayMeta.bgTop);
    grad.addColorStop(1, holidayMeta.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawSoftBokehField(ctx, w, h, scale * 0.8, holidayMeta.id);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Outer Card Frame & Editorial Crop Marks / Festive Borders
  const pad = 22;
  const innerX = 42;
  const headerTop = 36;
  const headerH = 196;
  const artTop = headerTop + headerH;
  const footerH = 54;
  const artH = h - artTop - footerH;
  const artW = w - innerX * 2;

  if (holidayMeta) {
    ctx.save();
    ctx.strokeStyle = holidayMeta.borderOuter;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.strokeStyle = holidayMeta.borderInner;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pad + 8, pad + 8, w - (pad + 8) * 2, h - (pad + 8) * 2);
    ctx.restore();

    // Subtle top festive ornaments along top border
    if (holidayMeta.id === 'pure-gold' || holidayMeta.id === 'ice-gold') {
      drawFourPointStar(ctx, w * 0.28, pad + 1, 9, holidayMeta.accent, false);
      drawFourPointStar(ctx, w * 0.50, pad + 1, 11, holidayMeta.accent, false);
      drawFourPointStar(ctx, w * 0.72, pad + 1, 9, holidayMeta.accent, false);
    } else if (holidayMeta.id === 'pine-snow') {
      drawTopStringLights(ctx, pad + 26, w - pad - 26, pad + 8, 12, 0.78);
    } else if (holidayMeta.id === 'berry-bell') {
      drawTopRibbonBell(ctx, w * 0.5, pad + 12, 16);
    }
  } else {
    ctx.strokeStyle = 'rgba(20, 24, 32, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    // Classic L-shaped editorial corner crop marks inside top-left and top-right
    ctx.strokeStyle = 'rgba(20, 24, 32, 0.26)';
    ctx.lineWidth = 1.5;
    const cm = 24;
    const cOff = pad + 14;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(cOff, cOff + cm);
    ctx.lineTo(cOff, cOff);
    ctx.lineTo(cOff + cm, cOff);
    // Top-right
    ctx.moveTo(w - cOff - cm, cOff);
    ctx.lineTo(w - cOff, cOff);
    ctx.lineTo(w - cOff, cOff + cm);
    ctx.stroke();
  }

  // 3. Top Header Bar — Left: City Name + Optional Holiday Greeting + Subtitle/Coords + Optional Author
  const titleColor = holidayMeta ? holidayMeta.titleColor : '#15181e';
  const mutedColor = holidayMeta ? holidayMeta.mutedColor : '#667085';
  const dividerColor = holidayMeta ? holidayMeta.borderInner : 'rgba(20, 24, 32, 0.16)';

  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = titleColor;
  ctx.font = '700 66px Merriweather, Georgia, serif';
  ctx.fillText(cityName, innerX + 6, headerTop + 76);

  if (holidayMeta && holidayGreeting.trim()) {
    ctx.fillStyle = holidayMeta.greetingColor;
    ctx.font = 'italic 600 24px Merriweather, Georgia, serif';
    ctx.fillText(`✦ ${holidayGreeting.trim()}`, innerX + 8, headerTop + 116);
  }

  const subItems: string[] = [];
  if (cityName && country) subItems.push(`${cityName} · ${country}`);
  else if (country) subItems.push(country);
  if (showCoordinates && coordinatesText) subItems.push(coordinatesText);

  ctx.fillStyle = mutedColor;
  ctx.font = '500 21px "Open Sans", sans-serif';
  ctx.fillText(
    subItems.join('  ·  '),
    innerX + 8,
    headerTop + (holidayMeta ? 156 : 146)
  );

  // Optional Author Avatar + Name badge on top header right-of-title
  if (authorName.trim() || authorAvatarImg) {
    const badgeY = headerTop + (holidayMeta ? 172 : 168);
    let textStartX = innerX + 8;
    if (authorAvatarImg) {
      const avR = 14;
      ctx.save();
      ctx.beginPath();
      ctx.arc(innerX + 8 + avR, badgeY - 4, avR, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(authorAvatarImg, innerX + 8, badgeY - 4 - avR, avR * 2, avR * 2);
      ctx.restore();
      textStartX = innerX + 8 + avR * 2 + 10;
    } else if (authorName.trim()) {
      const avR = 13;
      const g = ctx.createLinearGradient(innerX + 8, badgeY - 17, innerX + 34, badgeY + 9);
      g.addColorStop(0, '#0ea5e9');
      g.addColorStop(1, '#10b981');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(innerX + 8 + avR, badgeY - 4, avR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px "Open Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(authorName.trim()[0].toUpperCase(), innerX + 8 + avR, badgeY);
      ctx.textAlign = 'left';
      textStartX = innerX + 8 + avR * 2 + 10;
    }
    if (authorName.trim()) {
      ctx.fillStyle = titleColor;
      ctx.font = '600 18px "Open Sans", sans-serif';
      ctx.fillText(`Shared by ${authorName.trim()}`, textStartX, badgeY + 2);
    }
  }
  ctx.restore();

  // 4. Top Header Bar — Right: Vertical Hairline Divider + EveryCityMap Brand Mark + Crisp Scannable QR Code
  const qrSize = 152;
  const qrX = w - innerX - qrSize;
  const qrY = headerTop + 18;
  const dividerX = qrX - 246;

  ctx.save();
  ctx.strokeStyle = dividerColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(dividerX, headerTop + 26);
  ctx.lineTo(dividerX, headerTop + headerH - 22);
  ctx.stroke();

  // Geometric diamond logo icon + "EveryCityMap" wordmark
  const logoX = dividerX + 32;
  const logoY = headerTop + headerH * 0.5 - 2;
  ctx.fillStyle = titleColor;
  ctx.beginPath();
  ctx.moveTo(logoX, logoY - 13);
  ctx.lineTo(logoX + 11, logoY);
  ctx.lineTo(logoX, logoY + 13);
  ctx.lineTo(logoX - 11, logoY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = holidayMeta ? holidayMeta.bgTop : '#ffffff';
  ctx.beginPath();
  ctx.arc(logoX, logoY, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = titleColor;
  ctx.font = '700 24px "Open Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('EveryCityMap', logoX + 20, logoY + 1);
  ctx.restore();

  // Crisp scannable QR Code (white mat behind QR on Holiday styles for 100% camera contrast)
  ctx.save();
  if (holidayMeta) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12);
    ctx.strokeStyle = holidayMeta.borderInner;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12);
  }
  drawQrCodeOnCanvas(ctx, shareUrl, qrX, qrY, qrSize, '#181c24', '#ffffff');
  ctx.restore();

  // 5. Main Artwork Body (cover for live 3D viewport snapshots; contain for framed exported posters so borders never clip)
  ctx.save();
  ctx.beginPath();
  ctx.rect(innerX, artTop, artW, artH);
  ctx.clip();
  ctx.fillStyle = artworkBg;
  ctx.fillRect(innerX, artTop, artW, artH);

  const srcW =
    artworkSource instanceof HTMLCanvasElement
      ? artworkSource.width
      : artworkSource.naturalWidth || artworkSource.width;
  const srcH =
    artworkSource instanceof HTMLCanvasElement
      ? artworkSource.height
      : artworkSource.naturalHeight || artworkSource.height;

  const srcAspect = srcW / Math.max(1, srcH);
  const dstAspect = artW / Math.max(1, artH);
  let drawW = artW;
  let drawH = artH;
  let drawX = innerX;
  let drawY = artTop;

  if (artworkFit === 'contain') {
    const padInner = 16;
    const availW = artW - padInner * 2;
    const availH = artH - padInner * 2;
    const availAspect = availW / Math.max(1, availH);
    if (srcAspect > availAspect) {
      drawW = availW;
      drawH = availW / srcAspect;
    } else {
      drawH = availH;
      drawW = availH * srcAspect;
    }
    drawX = innerX + (artW - drawW) * 0.5;
    drawY = artTop + (artH - drawH) * 0.5;
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
  } else if (srcAspect > dstAspect) {
    drawH = artH;
    drawW = artH * srcAspect;
    drawX = innerX - (drawW - artW) * 0.5;
  } else {
    drawW = artW;
    drawH = artW / srcAspect;
    drawY = artTop - (drawH - artH) * 0.5;
  }
  ctx.drawImage(artworkSource, drawX, drawY, drawW, drawH);
  ctx.restore();

  // Crisp frame line around the artwork body
  ctx.strokeStyle = holidayMeta ? holidayMeta.borderOuter : 'rgba(20, 24, 32, 0.28)';
  ctx.lineWidth = holidayMeta ? 2 : 1.4;
  ctx.strokeRect(innerX, artTop, artW, artH);

  // 6. Subtle Editorial Attribution Footer
  ctx.save();
  ctx.fillStyle = mutedColor;
  ctx.font = '500 16px "Open Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`EveryCityMap · ${DECONSTRUCT_LAYER_COUNT}-Layer City Section`, innerX, h - 22);
  ctx.textAlign = 'right';
  ctx.fillText('© OpenStreetMap contributors · Free Local Export', w - innerX, h - 22);
  ctx.restore();

  return canvas;
}
