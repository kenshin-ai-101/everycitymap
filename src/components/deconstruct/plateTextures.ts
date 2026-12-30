/**
 * [INPUT]: 依赖 @/lib/types 的 PlateMaskShape（纯浏览器 Canvas 2D 裁切与光学散焦生成）
 * [OUTPUT]: 对外提供 createMaskedPlateCanvases、createMaskedFilmCanvas 与 createFocusBackingCanvas
 * [POS]: components/deconstruct 的 2D 遮罩纹理工厂，被 useDeconstructScene 消费以生成图板、生长膜与悬浮毛玻璃底衬
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { PlateMaskShape } from '@/lib/types';

/**
 * 构建 4:3 图板的清晰纹理（2400×1800）与光学散焦纹理（512×384），
 * 使 Three.js 在 60fps 下丝滑把非聚焦层过渡到真实景深虚化。
 */
export async function createMaskedPlateCanvases(
  dataUrl: string,
  mask: PlateMaskShape,
  isBaseOpaque: boolean,
  isDarkTheme: boolean
): Promise<{ sharpCanvas: HTMLCanvasElement; blurCanvas: HTMLCanvasElement }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  const w = 2400;
  const h = 1800;
  const sharpCanvas = document.createElement('canvas');
  sharpCanvas.width = w;
  sharpCanvas.height = h;
  const ctx = sharpCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (mask === 'organic') {
    ctx.drawImage(img, 0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1.16, 0.94);
    const r = h * 0.48;
    const grad = ctx.createRadialGradient(0, 0, r * 0.44, 0, 0, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.62, 'rgba(0,0,0,0.96)');
    grad.addColorStop(0.84, 'rgba(0,0,0,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.restore();
  } else if (mask === 'circle') {
    const cx = w / 2;
    const cy = h / 2;
    const rad = h * 0.475;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.clip();

    if (!isBaseOpaque) {
      ctx.fillStyle = isDarkTheme
        ? 'rgba(255, 255, 255, 0.015)'
        : 'rgba(255, 255, 255, 0.03)';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad - 1, 0, Math.PI * 2);
    ctx.strokeStyle = isDarkTheme
      ? 'rgba(255, 255, 255, 0.22)'
      : 'rgba(20, 30, 48, 0.14)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  } else {
    const pad = 5;
    const radius = 16;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);
    ctx.clip();

    if (!isBaseOpaque) {
      ctx.fillStyle = isDarkTheme
        ? 'rgba(255, 255, 255, 0.018)'
        : 'rgba(255, 255, 255, 0.035)';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad + 0.5, pad + 0.5, w - pad * 2 - 1, h - pad * 2 - 1, radius);
    ctx.strokeStyle = isDarkTheme
      ? 'rgba(255, 255, 255, 0.20)'
      : 'rgba(18, 28, 45, 0.11)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  const bw = 512;
  const bh = 384;
  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = bw;
  blurCanvas.height = bh;
  const bctx = blurCanvas.getContext('2d')!;
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.filter = 'blur(8.5px)';
  bctx.drawImage(sharpCanvas, 0, 0, bw, bh);
  bctx.filter = 'none';

  return { sharpCanvas, blurCanvas };
}

/**
 * 按当前图板遮罩形状裁切 GHSL 生长胶片帧，保证圆形与有机岛屿沙盘不露出矩形四角。
 */
export function createMaskedFilmCanvas(
  source: HTMLCanvasElement,
  mask: PlateMaskShape
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (mask === 'organic') {
    ctx.drawImage(source, 0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1.16, 0.94);
    const r = h * 0.48;
    const grad = ctx.createRadialGradient(0, 0, r * 0.44, 0, 0, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.62, 'rgba(0,0,0,0.96)');
    grad.addColorStop(0.84, 'rgba(0,0,0,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.restore();
    return canvas;
  }

  if (mask === 'circle') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, h * 0.475, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(source, 0, 0, w, h);
    ctx.restore();
    return canvas;
  }

  const scale = w / 2400;
  const pad = 5 * scale;
  const radius = 16 * scale;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);
  ctx.clip();
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();
  return canvas;
}

/** 悬浮透明层背后的磨砂玻璃托底，保证浮起层在散焦堆叠之上保持清晰对比 */
export function createFocusBackingCanvas(
  mask: PlateMaskShape,
  isDarkTheme: boolean
): HTMLCanvasElement {
  const w = 1024;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const fillCol = isDarkTheme
    ? 'rgba(13, 19, 29, 0.90)'
    : 'rgba(255, 255, 255, 0.90)';
  const strokeCol = isDarkTheme
    ? 'rgba(255, 255, 255, 0.30)'
    : 'rgba(15, 23, 42, 0.16)';

  if (mask === 'organic') {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1.16, 0.94);
    const r = h * 0.48;
    const grad = ctx.createRadialGradient(0, 0, r * 0.40, 0, 0, r);
    grad.addColorStop(0, fillCol);
    grad.addColorStop(
      0.65,
      isDarkTheme ? 'rgba(13, 19, 29, 0.84)' : 'rgba(255, 255, 255, 0.84)'
    );
    grad.addColorStop(
      0.86,
      isDarkTheme ? 'rgba(13, 19, 29, 0.30)' : 'rgba(255, 255, 255, 0.30)'
    );
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.restore();
    return canvas;
  }

  if (mask === 'circle') {
    const cx = w / 2;
    const cy = h / 2;
    const rad = h * 0.475;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2;
    ctx.stroke();
    return canvas;
  }

  const pad = 2;
  const radius = 8;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 2;
  ctx.stroke();
  return canvas;
}
