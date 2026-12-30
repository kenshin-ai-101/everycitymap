/**
 * [INPUT]: 零第三方运行时依赖，纯几何计算与浏览器 Canvas 2D 渲染
 * [OUTPUT]: 对外提供 MockupSceneId、FrameFinishId、FrameStyleSpec、FRAME_STYLES、computeMockupFrameRect 与 renderPosterMockupPngBlob
 * [POS]: lib 的实景装裱 Mockup 渲染内核，向 PosterMockupPreview 共享画框色板契约并离线输出 2000×1500 高清宣传 PNG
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
  img: HTMLImageElement,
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

export interface RenderPosterMockupOptions {
  previewUrl: string;
  scene: Exclude<MockupSceneId, 'flat'>;
  finish: FrameFinishId;
  heading: string;
  presetName: string;
}

/** 离屏渲染 2000×1500 高清实景装裱 Mockup PNG Blob（客厅 / 美术馆 / 书桌） */
export async function renderPosterMockupPngBlob(
  opts: RenderPosterMockupOptions
): Promise<Blob> {
  const { previewUrl, scene, finish, heading, presetName } = opts;
  const img = await loadImage(previewUrl);

  const W = 2000;
  const H = 1500;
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

    // Warm sunlit diagonal window wash
    const wash = ctx.createLinearGradient(0, 0, W, H * 0.78);
    wash.addColorStop(0, 'rgba(255,251,240,0.52)');
    wash.addColorStop(0.45, 'rgba(255,251,240,0.10)');
    wash.addColorStop(1, 'rgba(55,44,32,0.10)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, W, H);

    // Subtle botanical shadow top-right
    ctx.save();
    ctx.fillStyle = 'rgba(44,36,27,0.08)';
    ctx.beginPath();
    ctx.moveTo(W - 60, 0);
    ctx.quadraticCurveTo(W - 260, 180, W - 410, 520);
    ctx.quadraticCurveTo(W - 180, 380, W, 170);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const rect = computeMockupFrameRect(img.naturalWidth, img.naturalHeight, {
      centerX: W / 2,
      centerY: H * 0.43,
      maxW: W * 0.56,
      maxH: H * 0.64,
      frameThickness: 32,
      matThickness: 36,
    });
    drawFramedArtwork(ctx, img, rect, finish, { blur: 64, offsetY: 34, alpha: 0.34 });

    // Minimalist walnut credenza & ceramic decor
    const credY = H - 210;
    const credX = W * 0.08;
    const credW = W * 0.84;
    // Left ceramic vase
    ctx.fillStyle = '#c9baa6';
    ctx.beginPath();
    ctx.roundRect(credX + 120, credY - 115, 58, 115, [29, 29, 2, 2]);
    ctx.fill();
    // Right art book + small vessel
    ctx.fillStyle = 'rgba(110,90,71,0.82)';
    ctx.fillRect(credX + credW - 290, credY - 46, 136, 46);
    ctx.fillStyle = '#ece7de';
    ctx.beginPath();
    ctx.roundRect(credX + credW - 135, credY - 78, 48, 78, [24, 24, 2, 2]);
    ctx.fill();

    const credGrad = ctx.createLinearGradient(0, credY, 0, H);
    credGrad.addColorStop(0, '#745136');
    credGrad.addColorStop(1, '#5b3e28');
    ctx.fillStyle = credGrad;
    ctx.fillRect(credX, credY, credW, H - credY);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(credX, credY, credW, 3);
  } else if (scene === 'gallery') {
    const wall = ctx.createRadialGradient(W * 0.5, H * 0.16, 40, W * 0.5, H * 0.45, W * 0.72);
    wall.addColorStop(0, '#ffffff');
    wall.addColorStop(0.58, '#f4f3ef');
    wall.addColorStop(1, '#e4e2dc');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);

    // Overhead spotlight cone
    const cone = ctx.createRadialGradient(W * 0.5, H * 0.04, 20, W * 0.5, H * 0.36, W * 0.48);
    cone.addColorStop(0, 'rgba(255,244,218,0.62)');
    cone.addColorStop(1, 'rgba(255,244,218,0)');
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, W, H);

    // Overhead track rail
    ctx.fillStyle = 'rgba(28,28,32,0.88)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 220, 0, 440, 24, [0, 0, 12, 12]);
    ctx.fill();

    const rect = computeMockupFrameRect(img.naturalWidth, img.naturalHeight, {
      centerX: W * 0.47,
      centerY: H * 0.49,
      maxW: W * 0.56,
      maxH: H * 0.68,
      frameThickness: 32,
      matThickness: 40,
    });
    drawFramedArtwork(ctx, img, rect, finish, { blur: 78, offsetY: 42, alpha: 0.28 });

    // Museum exhibition placard beside artwork
    const cardX = rect.frameX + rect.frameW + 52;
    const cardY = rect.frameY + rect.frameH - 146;
    if (cardX + 220 < W - 40) {
      ctx.save();
      ctx.shadowColor = 'rgba(15,23,42,0.12)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cardX, cardY, 224, 132);
      ctx.restore();
      ctx.strokeStyle = 'rgba(15,23,42,0.10)';
      ctx.lineWidth = 2;
      ctx.strokeRect(cardX, cardY, 224, 132);

      ctx.fillStyle = '#111827';
      ctx.font = '700 22px "Open Sans", system-ui, sans-serif';
      ctx.fillText(heading, cardX + 20, cardY + 42, 184);
      ctx.fillStyle = '#6b7280';
      ctx.font = '500 16px "Open Sans", system-ui, sans-serif';
      ctx.fillText(presetName, cardX + 20, cardY + 70, 184);
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(cardX + 20, cardY + 88, 56, 2);
      ctx.fillStyle = '#9ca3af';
      ctx.font = '500 14px "Open Sans", system-ui, sans-serif';
      ctx.fillText('Archival Print', cardX + 20, cardY + 112);
    }

    // Gallery baseboard
    ctx.fillStyle = 'rgba(221,218,210,0.85)';
    ctx.fillRect(0, H - 78, W, 78);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, H - 78, W, 2);
  } else {
    // Desk scene
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#ede9e2');
    bg.addColorStop(0.68, '#e4dfd6');
    bg.addColorStop(1, '#d2c8ba');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const deskY = H - 280;
    const deskGrad = ctx.createLinearGradient(0, deskY, 0, H);
    deskGrad.addColorStop(0, '#d7b68a');
    deskGrad.addColorStop(0.55, '#c79f6d');
    deskGrad.addColorStop(1, '#b68c58');
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, deskY, W, H - deskY);
    ctx.fillStyle = 'rgba(184,146,102,0.75)';
    ctx.fillRect(0, deskY, W, 4);

    const rect = computeMockupFrameRect(img.naturalWidth, img.naturalHeight, {
      centerX: W / 2,
      centerY: H * 0.45,
      maxW: W * 0.56,
      maxH: H * 0.66,
      frameThickness: 32,
      matThickness: 36,
      anchorBottomY: deskY + 26,
    });

    // Contact shadow along desk edge
    ctx.save();
    const contact = ctx.createRadialGradient(
      W / 2,
      deskY + 24,
      40,
      W / 2,
      deskY + 24,
      rect.frameW * 0.62
    );
    contact.addColorStop(0, 'rgba(32,20,10,0.34)');
    contact.addColorStop(1, 'rgba(32,20,10,0)');
    ctx.fillStyle = contact;
    ctx.fillRect(rect.frameX - 80, deskY, rect.frameW + 160, 72);
    ctx.restore();

    drawFramedArtwork(ctx, img, rect, finish, { blur: 48, offsetY: 22, alpha: 0.30 });

    // Minimalist notebook & espresso cup silhouettes on oak surface
    ctx.fillStyle = 'rgba(247,244,238,0.92)';
    ctx.fillRect(150, deskY + 112, 230, 38);
    ctx.beginPath();
    ctx.arc(W - 190, deskY + 128, 36, 0, Math.PI * 2);
    ctx.fillStyle = '#f7f4ee';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W - 190, deskY + 128, 25, 0, Math.PI * 2);
    ctx.fillStyle = '#4a3525';
    ctx.fill();
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Mockup PNG encoding failed'));
    }, 'image/png');
  });
}
