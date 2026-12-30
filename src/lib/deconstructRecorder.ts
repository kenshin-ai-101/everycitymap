/**
 * [INPUT]: 依赖 ./themes 的 getTheme 与 ./exportPackaging 的 formatCoordinates / triggerBlobDownload，依赖 ./posterTypography 的脚本感知标题排版
 * [OUTPUT]: 对外提供 recordDeconstructVideo（MP4/WebM 循环短视频录制）与 recordDeconstructGif（零依赖 GIF89a 循环动图编码）
 * [POS]: lib 的 3D 城市生长动画与短视频/动图导出器，被 DeconstructView 的「动效/录屏」浮层调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { formatCoordinates, triggerBlobDownload } from './exportPackaging';
import { getTheme } from './themes';
import { drawPosterTitle } from './posterTypography';
import type { ReelChoreography, ThemeId } from './types';

export interface ReelRecordOptions {
  /** Callback invoked per frame with normalized progress t in [0..1] to pose camera/spread/growth and render WebGL */
  renderStep: (t: number, choreography: ReelChoreography) => HTMLCanvasElement | null;
  choreography: ReelChoreography;
  citySlug: string;
  cityName: string;
  themeId: ThemeId;
  layoutTag: string;
  lat: number;
  lng: number;
  onProgress?: (pct: number) => void;
  /** 逐帧角标（如生长胶片当前年份），无角标时返回 undefined */
  getBadge?: () => string | undefined;
}

/** Composites one gallery-grade studio reel frame (radial theme backdrop + 3D WebGL canvas + editorial title bar) */
export function drawStudioReelFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  webglCanvas: HTMLCanvasElement,
  cityName: string,
  themeId: ThemeId,
  lat: number,
  lng: number,
  badge?: string
) {
  const theme = getTheme(themeId);
  const dark = theme.isDarkUi;

  // Radial studio gallery backdrop
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.46, w * 0.04, w * 0.5, h * 0.5, w * 0.72);
  bg.addColorStop(0, theme.palette.deconstructBgInner);
  bg.addColorStop(1, theme.palette.deconstructBg);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Contain-fit WebGL 3D stage cleanly above editorial title footer
  const stageH = Math.round(h * 0.88);
  const srcRatio = webglCanvas.width / Math.max(1, webglCanvas.height);
  const dstRatio = w / Math.max(1, stageH);
  let dw = w;
  let dh = stageH;
  if (srcRatio > dstRatio) {
    dh = w / srcRatio;
  } else {
    dw = stageH * srcRatio;
  }
  const dx = Math.round((w - dw) * 0.5);
  const dy = Math.round((stageH - dh) * 0.5);
  ctx.drawImage(webglCanvas, dx, dy, dw, dh);

  // Subtle architectural border
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.09)';
  ctx.lineWidth = Math.max(1, w / 900);
  const pad = Math.round(w * 0.022);
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  // Editorial typography tokens
  const ink = dark ? '#f3f6fb' : '#14171c';
  const muted = dark ? 'rgba(243,246,251,0.58)' : 'rgba(20,23,28,0.55)';
  const ruleInk = dark ? 'rgba(243,246,251,0.42)' : 'rgba(20,23,28,0.36)';
  const scale = w / 1280;

  // 逐帧角标（生长胶片年份）：左上角等宽数字 + 细规线
  if (badge) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = ink;
    ctx.font = `700 ${Math.round(34 * scale)}px "Fira Mono", monospace`;
    const bx = Math.round(w * 0.045);
    const by = Math.round(h * 0.085);
    ctx.fillText(badge, bx, by);
    ctx.strokeStyle = ruleInk;
    ctx.lineWidth = Math.max(1, w / 900);
    ctx.beginPath();
    ctx.moveTo(bx, Math.round(h * 0.098));
    ctx.lineTo(bx + Math.round(84 * scale), Math.round(h * 0.098));
    ctx.stroke();
    ctx.restore();
  }

  // Editorial bottom typography
  ctx.textAlign = 'center';
  ctx.fillStyle = ink;
  ctx.font = `700 ${Math.round(30 * scale)}px Merriweather, Georgia, serif`;
  drawPosterTitle(ctx, cityName, w * 0.5, h - Math.round(52 * scale));

  ctx.fillStyle = muted;
  ctx.font = `500 ${Math.round(13 * scale)}px "Fira Mono", monospace`;
  ctx.fillText(
    `${formatCoordinates(lat, lng)}  ·  EveryCityMap`,
    w * 0.5,
    h - Math.round(28 * scale)
  );
  ctx.textAlign = 'left';
}

function pickSupportedVideoMime(): { mime: string; ext: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    return { mime: '', ext: 'webm' };
  }
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mime)) return c;
    } catch {
      // continue
    }
  }
  return { mime: '', ext: 'webm' };
}

/**
 * Records a smooth 6-second 1280×720 30fps studio video reel (MP4 or WebM) locally in the browser!
 */
export async function recordDeconstructVideo(
  opts: ReelRecordOptions
): Promise<{ filename: string; ext: 'mp4' | 'webm' }> {
  const {
    renderStep,
    choreography,
    citySlug,
    cityName,
    themeId,
    layoutTag,
    lat,
    lng,
    onProgress,
    getBadge,
  } = opts;

  const picked = pickSupportedVideoMime();
  if (typeof MediaRecorder === 'undefined' || !picked.mime) {
    throw new Error('MediaRecorder is not supported in this browser');
  }

  const w = 1280;
  const h = 720;
  const compCanvas = document.createElement('canvas');
  compCanvas.width = w;
  compCanvas.height = h;
  const ctx = compCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const fps = 30;
  const durationSec = 5.5;
  const totalFrames = Math.round(fps * durationSec);
  const frameIntervalMs = 1000 / fps;

  const stream = compCanvas.captureStream(fps);
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: picked.mime,
    videoBitsPerSecond: 6_000_000,
  });
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: picked.mime }));
    };
  });

  recorder.start(250);

  for (let i = 0; i <= totalFrames; i++) {
    const t = i / totalFrames;
    const glCanvas = renderStep(t, choreography);
    if (glCanvas) {
      drawStudioReelFrame(ctx, w, h, glCanvas, cityName, themeId, lat, lng, getBadge?.());
    }
    onProgress?.(Math.min(96, Math.round((i / totalFrames) * 95)));
    await new Promise((res) => setTimeout(res, frameIntervalMs));
  }

  recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  const blob = await donePromise;
  onProgress?.(100);

  const filename = `everycitymap-${citySlug}-${themeId}-${layoutTag}-${choreography}.${picked.ext}`;
  triggerBlobDownload(blob, filename);
  return { filename, ext: picked.ext };
}

/* ============================================================================
 * ZERO-DEPENDENCY GIF89a LOOP ENCODER (256-Color Quantizer + LZW Bitstream)
 * ============================================================================ */

function buildUniversalPalette(): Uint8Array {
  // 6×6×6 RGB cube (216 colors) + 40 fine grayscale tones = 256 colors (clean for light & dark themes!)
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  const steps = [0, 51, 102, 153, 204, 255];
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx++] = steps[r];
        pal[idx++] = steps[g];
        pal[idx++] = steps[b];
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i / 39) * 255);
    pal[idx++] = v;
    pal[idx++] = v;
    pal[idx++] = v;
  }
  return pal;
}

function quantizeFrameToPalette(rgba: Uint8ClampedArray): Uint8Array {
  const n = rgba.length >> 2;
  const out = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    // Low-saturation tones map to our high-precision 40-step grayscale ramp (indices 216..255)
    if (maxC - minC <= 10) {
      const luma = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
      out[i] = 216 + Math.round((luma / 255) * 39);
    } else {
      const ri = Math.round((r / 255) * 5);
      const gi = Math.round((g / 255) * 5);
      const bi = Math.round((b / 255) * 5);
      out[i] = ri * 36 + gi * 6 + bi;
    }
  }
  return out;
}

function lzwEncodeGif(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const maxTable = 4096;

  // Compact hash table for (prefix << 8 | suffix) -> code
  const HASH_SIZE = 8192;
  const keys = new Int32Array(HASH_SIZE);
  const vals = new Int16Array(HASH_SIZE);
  keys.fill(-1);

  const outBytes: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;
  let subBlock: number[] = [];

  const flushSubBlock = () => {
    if (subBlock.length === 0) return;
    outBytes.push(subBlock.length);
    for (let i = 0; i < subBlock.length; i++) outBytes.push(subBlock[i]);
    subBlock = [];
  };

  const emitCode = (code: number, size: number) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      subBlock.push(bitBuf & 0xff);
      if (subBlock.length === 255) flushSubBlock();
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  emitCode(clearCode, codeSize);

  let prefix = indices[0] ?? 0;
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    let slot = ((key * 2654435761) >>> 19) & (HASH_SIZE - 1);
    let found = -1;
    while (keys[slot] !== -1) {
      if (keys[slot] === key) {
        found = vals[slot];
        break;
      }
      slot = (slot + 1) & (HASH_SIZE - 1);
    }

    if (found !== -1) {
      prefix = found;
    } else {
      emitCode(prefix, codeSize);
      if (nextCode < maxTable) {
        keys[slot] = key;
        vals[slot] = nextCode++;
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitCode(clearCode, codeSize);
        keys.fill(-1);
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }

  emitCode(prefix, codeSize);
  emitCode(eoiCode, codeSize);
  if (bitCount > 0) {
    subBlock.push(bitBuf & 0xff);
  }
  flushSubBlock();
  outBytes.push(0); // block terminator
  return new Uint8Array(outBytes);
}

function encodeGif89a(
  frames: Uint8Array[],
  width: number,
  height: number,
  delayCentiseconds: number,
  palette: Uint8Array
): Blob {
  const parts: BlobPart[] = [];

  // Header + Logical Screen Descriptor (Global Color Table, 256 entries)
  const header = new Uint8Array(13);
  header.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0); // GIF89a
  header[6] = width & 0xff;
  header[7] = (width >> 8) & 0xff;
  header[8] = height & 0xff;
  header[9] = (height >> 8) & 0xff;
  header[10] = 0xf7; // GCT flag=1, color res=7, sort=0, size=7 (256 colors)
  header[11] = 0;
  header[12] = 0;
  parts.push(header);
  parts.push(palette.slice());

  // NETSCAPE2.0 Infinite Loop Application Extension
  parts.push(
    new Uint8Array([
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00,
    ])
  );

  for (const frameIndices of frames) {
    // Graphic Control Extension
    parts.push(
      new Uint8Array([
        0x21, 0xf9, 0x04, 0x00,
        delayCentiseconds & 0xff,
        (delayCentiseconds >> 8) & 0xff,
        0x00, 0x00,
      ])
    );
    // Image Descriptor
    const imgDesc = new Uint8Array(10);
    imgDesc[0] = 0x2c;
    imgDesc[5] = width & 0xff;
    imgDesc[6] = (width >> 8) & 0xff;
    imgDesc[7] = height & 0xff;
    imgDesc[8] = (height >> 8) & 0xff;
    imgDesc[9] = 0x00;
    parts.push(imgDesc);
    // Min LZW code size + LZW compressed blocks
    parts.push(new Uint8Array([8]));
    parts.push(lzwEncodeGif(frameIndices, 8).slice());
  }

  parts.push(new Uint8Array([0x3b])); // Trailer
  return new Blob(parts, { type: 'image/gif' });
}

/**
 * Exports a silky 4-second 640×480 12fps infinite-loop Animated GIF locally in the browser!
 */
export async function recordDeconstructGif(
  opts: ReelRecordOptions
): Promise<{ filename: string }> {
  const {
    renderStep,
    choreography,
    citySlug,
    cityName,
    themeId,
    layoutTag,
    lat,
    lng,
    onProgress,
    getBadge,
  } = opts;

  const w = 640;
  const h = 480;
  const compCanvas = document.createElement('canvas');
  compCanvas.width = w;
  compCanvas.height = h;
  const ctx = compCanvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const totalFrames = 48; // 4 seconds at ~12.5 fps (8 centiseconds/frame)
  const frames: Uint8Array[] = [];

  for (let i = 0; i < totalFrames; i++) {
    const t = i / totalFrames;
    const glCanvas = renderStep(t, choreography);
    if (glCanvas) {
      drawStudioReelFrame(ctx, w, h, glCanvas, cityName, themeId, lat, lng, getBadge?.());
      const rgba = ctx.getImageData(0, 0, w, h).data;
      frames.push(quantizeFrameToPalette(rgba));
    }
    onProgress?.(Math.min(82, Math.round((i / totalFrames) * 82)));
    // Yield periodically to keep UI progress bar responsive
    if (i % 4 === 0) {
      await new Promise((res) => setTimeout(res, 4));
    }
  }

  onProgress?.(88);
  await new Promise((res) => setTimeout(res, 10));
  const palette = buildUniversalPalette();
  const blob = encodeGif89a(frames, w, h, 8, palette);
  onProgress?.(100);

  const filename = `everycitymap-${citySlug}-${themeId}-${layoutTag}-${choreography}.gif`;
  triggerBlobDownload(blob, filename);
  return { filename };
}
