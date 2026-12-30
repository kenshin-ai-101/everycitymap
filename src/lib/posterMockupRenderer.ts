/**
 * [INPUT]: 零第三方运行时依赖，纯几何计算与浏览器 Canvas 2D 渲染
 * [OUTPUT]: 对外提供 MockupSceneId、FrameFinishId、FrameStyleSpec、FRAME_STYLES、computeMockupFrameRect、renderPosterMockupCanvas 与 renderPosterMockupPngBlob
 * [POS]: lib 的实景装裱 Mockup 渲染内核，向 PosterMockupPreview 与 ShareModal 共享画框色板和离线 Canvas 合成能力
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export type MockupSceneId = 'flat' | 'living' | 'gallery' | 'desk';
export type FrameFinishId = 'black' | 'oak' | 'walnut';

export interface FrameStyleSpec {
  id: FrameFinishId;
  outerBorder: string;
  innerBevel: string;
  swatch: string;
  matBg: string;
}

export const FRAME_STYLES: Record<FrameFinishId, FrameStyleSpec> = {
  black: {
    id: 'black',
    outerBorder: '#18181b',
    innerBevel: '#323238',
    swatch: '#1c1c20',
    matBg: '#fbfaf6',
  },
  oak: {
    id: 'oak',
    outerBorder: '#c49d6c',
    innerBevel: '#a57d4d',
    swatch: '#c8a372',
    matBg: '#fcfaf5',
  },
  walnut: {
    id: 'walnut',
    outerBorder: '#573620',
    innerBevel: '#3a2213',
    swatch: '#5a3822',
    matBg: '#f9f6ef',
  },
};

export interface MockupFrameRect {
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
  matX: number;
  matY: number;
  matW: number;
  matH: number;
  artX: number;
  artY: number;
  artW: number;
  artH: number;
}

/** 根据场景可用视窗与原海报宽高比，等比计算外框、卡纸与画芯像素矩形 */
export function computeMockupFrameRect(
  imgW: number,
  imgH: number,
  box: {
    centerX: number;
    centerY: number;
    maxW: number;
    maxH: number;
    frameThickness: number;
    matThickness: number;
    anchorBottomY?: number;
  }
): MockupFrameRect {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const pad = (box.frameThickness + box.matThickness) * 2;
  const availW = Math.max(40, box.maxW - pad);
  const availH = Math.max(40, box.maxH - pad);
  const scale = Math.min(availW / safeW, availH / safeH);
  const artW = Math.round(safeW * scale);
  const artH = Math.round(safeH * scale);
  const matW = artW + box.matThickness * 2;
  const matH = artH + box.matThickness * 2;
  const frameW = matW + box.frameThickness * 2;
  const frameH = matH + box.frameThickness * 2;
  const frameX = Math.round(box.centerX - frameW / 2);
  const frameY =
    box.anchorBottomY !== undefined
      ? Math.round(box.anchorBottomY - frameH)
      : Math.round(box.centerY - frameH / 2);
  const matX = frameX + box.frameThickness;
  const matY = frameY + box.frameThickness;
  const artX = matX + box.matThickness;
  const artY = matY + box.matThickness;
  return { frameX, frameY, frameW, frameH, matX, matY, matW, matH, artX, artY, artW, artH };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load poster preview image'));
    img.src = src;
  });
}

function drawFramedArtwork(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement | HTMLImageElement,
  rect: MockupFrameRect,
  finish: FrameFinishId,
  shadow: { blur: number; offsetY: number; alpha: number }
): void {
  const frame = FRAME_STYLES[finish];

  // Outer frame with realistic architectural drop shadow
  ctx.save();
  ctx.shadowColor = `rgba(24, 18, 12, ${shadow.alpha})`;
  ctx.shadowBlur = shadow.blur;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = shadow.offsetY;
  const frameGrad = ctx.createLinearGradient(
    rect.frameX,
    rect.frameY,
    rect.frameX + rect.frameW,
    rect.frameY + rect.frameH
  );
  frameGrad.addColorStop(0, frame.outerBorder);
  frameGrad.addColorStop(1, frame.innerBevel);
  ctx.fillStyle = frameGrad;
  ctx.fillRect(rect.frameX, rect.frameY, rect.frameW, rect.frameH);
  ctx.restore();

  // Subtle rim highlight on outer top/left bevel
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.frameX + 1, rect.frameY + 1, rect.frameW - 2, rect.frameH - 2);

  // Cotton passe-partout mat
  ctx.fillStyle = frame.matBg;
  ctx.fillRect(rect.matX, rect.matY, rect.matW, rect.matH);
  ctx.strokeStyle = 'rgba(15,23,42,0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.matX + 1, rect.matY + 1, rect.matW - 2, rect.matH - 2);

  // Poster artwork
  ctx.drawImage(img, rect.artX, rect.artY, rect.artW, rect.artH);
  ctx.strokeStyle = 'rgba(15,23,42,0.10)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rect.artX, rect.artY, rect.artW, rect.artH);

  // Subtle glazed museum acrylic diagonal sheen
  const sheen = ctx.createLinearGradient(
    rect.matX,
    rect.matY,
    rect.matX + rect.matW * 0.72,
    rect.matY + rect.matH * 0.82
  );
  sheen.addColorStop(0, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(0.62, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(rect.matX, rect.matY, rect.matW, rect.matH);
}

export interface RenderPosterMockupCanvasOptions {
  scene: Exclude<MockupSceneId, 'flat'>;
  finish: FrameFinishId;
  heading: string;
  presetName: string;
  width?: number;
  height?: number;
}

export interface RenderPosterMockupOptions {
  previewUrl: string;
  scene: Exclude<MockupSceneId, 'flat'>;
  finish: FrameFinishId;
  heading: string;
  presetName: string;
}

/** 同步将任意海报图像或画布合成为实景装裱 Mockup Canvas（默认 2000×1500） */
export function renderPosterMockupCanvas(
  source: HTMLCanvasElement | HTMLImageElement,
  opts: RenderPosterMockupCanvasOptions
): HTMLCanvasElement {
  const { scene, finish, heading, presetName, width = 2000, height = 1500 } = opts;
  const imgW =
    source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const imgH =
    source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

  const W = width;
  const H = height;
  const s = W / 2000;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (scene === 'living') {
    const wall = ctx.createLinearGradient(0, 0, W * 0.85, H);
    wall.addColorStop(0, '#f0ebe2');
    wall.addColorStop(0.54, '#e4ddd1');
    wall.addColorStop(1, '#d5ccb9');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);

    const wash = ctx.createLinearGradient(0, 0, W, H * 0.78);
    wash.addColorStop(0, 'rgba(255,251,240,0.52)');
    wash.addColorStop(0.45, 'rgba(255,251,240,0.10)');
    wash.addColorStop(1, 'rgba(55,44,32,0.10)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.fillStyle = 'rgba(44,36,27,0.08)';
    ctx.beginPath();
    ctx.moveTo(W - 60 * s, 0);
    ctx.quadraticCurveTo(W - 260 * s, 180 * s, W - 410 * s, 520 * s);
    ctx.quadraticCurveTo(W - 180 * s, 380 * s, W, 170 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const rect = computeMockupFrameRect(imgW, imgH, {
      centerX: W / 2,
      centerY: H * 0.43,
      maxW: W * 0.56,
      maxH: H * 0.64,
      frameThickness: Math.max(12, Math.round(32 * s)),
      matThickness: Math.max(14, Math.round(36 * s)),
    });
    drawFramedArtwork(ctx, source, rect, finish, {
      blur: Math.round(64 * s),
      offsetY: Math.round(34 * s),
      alpha: 0.34,
    });

    const credY = H - Math.round(210 * s);
    const credX = W * 0.08;
    const credW = W * 0.84;
    ctx.fillStyle = '#c9baa6';
    ctx.beginPath();
    ctx.roundRect(credX + 120 * s, credY - 115 * s, 58 * s, 115 * s, [29 * s, 29 * s, 2, 2]);
    ctx.fill();
    ctx.fillStyle = 'rgba(110,90,71,0.82)';
    ctx.fillRect(credX + credW - 290 * s, credY - 46 * s, 136 * s, 46 * s);
    ctx.fillStyle = '#ece7de';
    ctx.beginPath();
    ctx.roundRect(credX + credW - 135 * s, credY - 78 * s, 48 * s, 78 * s, [24 * s, 24 * s, 2, 2]);
    ctx.fill();

    const credGrad = ctx.createLinearGradient(0, credY, 0, H);
    credGrad.addColorStop(0, '#745136');
    credGrad.addColorStop(1, '#5b3e28');
    ctx.fillStyle = credGrad;
    ctx.fillRect(credX, credY, credW, H - credY);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(credX, credY, credW, Math.max(2, 3 * s));
  } else if (scene === 'gallery') {
    const wall = ctx.createRadialGradient(W * 0.5, H * 0.16, 40 * s, W * 0.5, H * 0.45, W * 0.72);
    wall.addColorStop(0, '#ffffff');
    wall.addColorStop(0.58, '#f4f3ef');
    wall.addColorStop(1, '#e4e2dc');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);

    const cone = ctx.createRadialGradient(W * 0.5, H * 0.04, 20 * s, W * 0.5, H * 0.36, W * 0.48);
    cone.addColorStop(0, 'rgba(255,244,218,0.62)');
    cone.addColorStop(1, 'rgba(255,244,218,0)');
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(28,28,32,0.88)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 220 * s, 0, 440 * s, 24 * s, [0, 0, 12 * s, 12 * s]);
    ctx.fill();

    const rect = computeMockupFrameRect(imgW, imgH, {
      centerX: W * 0.47,
      centerY: H * 0.49,
      maxW: W * 0.56,
      maxH: H * 0.68,
      frameThickness: Math.max(12, Math.round(32 * s)),
      matThickness: Math.max(14, Math.round(40 * s)),
    });
    drawFramedArtwork(ctx, source, rect, finish, {
      blur: Math.round(78 * s),
      offsetY: Math.round(42 * s),
      alpha: 0.28,
    });

    const cardW = Math.round(224 * s);
    const cardH = Math.round(132 * s);
    const cardX = rect.frameX + rect.frameW + Math.round(52 * s);
    const cardY = rect.frameY + rect.frameH - Math.round(146 * s);
    if (cardX + cardW < W - 36 * s) {
      ctx.save();
      ctx.shadowColor = 'rgba(15,23,42,0.12)';
      ctx.shadowBlur = 16 * s;
      ctx.shadowOffsetY = 4 * s;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cardX, cardY, cardW, cardH);
      ctx.restore();
      ctx.strokeStyle = 'rgba(15,23,42,0.10)';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.strokeRect(cardX, cardY, cardW, cardH);

      ctx.fillStyle = '#111827';
      ctx.font = `700 ${Math.round(22 * s)}px "Open Sans", system-ui, sans-serif`;
      ctx.fillText(heading, cardX + 20 * s, cardY + 42 * s, cardW - 40 * s);
      ctx.fillStyle = '#6b7280';
      ctx.font = `500 ${Math.round(16 * s)}px "Open Sans", system-ui, sans-serif`;
      ctx.fillText(presetName, cardX + 20 * s, cardY + 70 * s, cardW - 40 * s);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(cardX + 20 * s, cardY + 88 * s, 56 * s, 2 * s);
      ctx.fillStyle = '#9ca3af';
      ctx.font = `500 ${Math.round(14 * s)}px "Open Sans", system-ui, sans-serif`;
      ctx.fillText('Archival Print', cardX + 20 * s, cardY + 112 * s);
    }

    ctx.fillStyle = 'rgba(221,218,210,0.85)';
    ctx.fillRect(0, H - 78 * s, W, 78 * s);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, H - 78 * s, W, 2 * s);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#ede9e2');
    bg.addColorStop(0.68, '#e4dfd6');
    bg.addColorStop(1, '#d2c8ba');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const deskY = H - Math.round(280 * s);
    const deskGrad = ctx.createLinearGradient(0, deskY, 0, H);
    deskGrad.addColorStop(0, '#d7b68a');
    deskGrad.addColorStop(0.55, '#c79f6d');
    deskGrad.addColorStop(1, '#b68c58');
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, deskY, W, H - deskY);
    ctx.fillStyle = 'rgba(184,146,102,0.75)';
    ctx.fillRect(0, deskY, W, Math.max(2, 4 * s));

    const rect = computeMockupFrameRect(imgW, imgH, {
      centerX: W / 2,
      centerY: H * 0.45,
      maxW: W * 0.56,
      maxH: H * 0.66,
      frameThickness: Math.max(12, Math.round(32 * s)),
      matThickness: Math.max(14, Math.round(36 * s)),
      anchorBottomY: deskY + Math.round(26 * s),
    });

    ctx.save();
    const contact = ctx.createRadialGradient(
      W / 2,
      deskY + 24 * s,
      40 * s,
      W / 2,
      deskY + 24 * s,
      rect.frameW * 0.62
    );
    contact.addColorStop(0, 'rgba(32,20,10,0.34)');
    contact.addColorStop(1, 'rgba(32,20,10,0)');
    ctx.fillStyle = contact;
    ctx.fillRect(rect.frameX - 80 * s, deskY, rect.frameW + 160 * s, 72 * s);
    ctx.restore();

    drawFramedArtwork(ctx, source, rect, finish, {
      blur: Math.round(48 * s),
      offsetY: Math.round(22 * s),
      alpha: 0.30,
    });

    ctx.fillStyle = 'rgba(247,244,238,0.92)';
    ctx.fillRect(150 * s, deskY + 112 * s, 230 * s, 38 * s);
    ctx.beginPath();
    ctx.arc(W - 190 * s, deskY + 128 * s, 36 * s, 0, Math.PI * 2);
    ctx.fillStyle = '#f7f4ee';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W - 190 * s, deskY + 128 * s, 25 * s, 0, Math.PI * 2);
    ctx.fillStyle = '#4a3525';
    ctx.fill();
  }

  return canvas;
}

/** 离屏渲染 2000×1500 高清实景装裱 Mockup PNG Blob（客厅 / 美术馆 / 书桌） */
export async function renderPosterMockupPngBlob(
  opts: RenderPosterMockupOptions
): Promise<Blob> {
  const { previewUrl, scene, finish, heading, presetName } = opts;
  const img = await loadImage(previewUrl);
  const canvas = renderPosterMockupCanvas(img, { scene, finish, heading, presetName });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Mockup PNG encoding failed'));
    }, 'image/png');
  });
}
