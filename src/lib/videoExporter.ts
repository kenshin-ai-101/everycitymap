/**
 * [INPUT]: 按需动态加载 mp4-muxer 的 Muxer/ArrayBufferTarget，依赖 ./deconstructRecorder 的 ReelRecordOptions 与 drawStudioReelFrame，依赖 ./exportPackaging 的 triggerBlobDownload
 * [OUTPUT]: 对外提供 isWebCodecsVideoSupported 与 exportDeconstructHdVideo（浏览器内逐帧离线渲染的帧精确 H.264 MP4）
 * [POS]: lib 的确定性高清视频导出器，与 deconstructRecorder 的实时 MediaRecorder 录制互补：逐帧渲染不受机器负载影响，成片不掉帧
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { triggerBlobDownload } from './exportPackaging';
import { drawStudioReelFrame, type ReelRecordOptions } from './deconstructRecorder';

export interface HdVideoExportOptions extends ReelRecordOptions {
  /** 输出宽度（自动取偶数），默认 1920 */
  width?: number;
  /** 输出高度（自动取偶数），默认 1080 */
  height?: number;
  fps?: number;
  durationSec?: number;
  /** 导出期间把 WebGL 画布切到目标分辨率，结束后还原 */
  beginViewport?: (size: { width: number; height: number }) => void;
  endViewport?: () => void;
}

/** H.264 编码档位从高到低探测，兼容不同浏览器的 WebCodecs 实现 */
const H264_CODECS = ['avc1.640033', 'avc1.64002a', 'avc1.4d0032', 'avc1.4d002a', 'avc1.42002a'];

export function isWebCodecsVideoSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof VideoEncoder === 'function' &&
    typeof VideoFrame === 'function'
  );
}

const toEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);

async function pickH264Config(width: number, height: number, fps: number, bitrate: number) {
  for (const codec of H264_CODECS) {
    const cfg: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      avc: { format: 'avc' },
    };
    try {
      const sup = await VideoEncoder.isConfigSupported(cfg);
      if (sup.supported) return cfg;
    } catch {
      // 继续尝试下一个档位
    }
  }
  throw new Error('H.264 VideoEncoder is not supported in this browser.');
}

/**
 * 逐帧离线渲染 3D 剖面动画并编码为 H.264 MP4。
 * 每一帧都由 renderStep(t) 确定性生成，因此成片帧精确、与机器性能无关。
 */
export async function exportDeconstructHdVideo(
  opts: HdVideoExportOptions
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
    beginViewport,
    endViewport,
  } = opts;

  if (!isWebCodecsVideoSupported()) {
    throw new Error('WebCodecs is not supported in this browser');
  }

  const width = toEven(opts.width ?? 1920);
  const height = toEven(opts.height ?? 1080);
  const fps = opts.fps ?? 30;
  const durationSec = opts.durationSec ?? 8;
  const totalFrames = Math.max(1, Math.round(fps * durationSec));
  const bitrate = Math.min(16_000_000, Math.max(6_000_000, Math.round(width * height * 5.2)));

  const compCanvas = document.createElement('canvas');
  compCanvas.width = width;
  compCanvas.height = height;
  const ctx = compCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const { ArrayBufferTarget, Muxer } = await import('mp4-muxer');
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height },
    fastStart: 'in-memory',
  });

  let encoderError: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      encoderError = e;
    },
  });

  const frameDurationUs = Math.round(1_000_000 / fps);
  const keyFrameInterval = Math.max(1, fps * 2);

  try {
    encoder.configure(await pickH264Config(width, height, fps, bitrate));
    beginViewport?.({ width, height });

    for (let i = 0; i < totalFrames; i++) {
      if (encoderError) throw encoderError;
      const t = i / totalFrames;
      const glCanvas = renderStep(t, choreography);
      if (glCanvas) {
        drawStudioReelFrame(
          ctx,
          width,
          height,
          glCanvas,
          cityName,
          themeId,
          lat,
          lng,
          getBadge?.()
        );
      }
      const frame = new VideoFrame(compCanvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });
      encoder.encode(frame, { keyFrame: i % keyFrameInterval === 0 });
      frame.close();

      onProgress?.(Math.min(96, Math.round((i / totalFrames) * 96)));
      // 背压：编码队列过长时让出主线程，避免内存峰值
      while (encoder.encodeQueueSize > 8) {
        await new Promise((res) => setTimeout(res, 4));
      }
      if (i % 6 === 0) {
        await new Promise((res) => setTimeout(res, 0));
      }
    }

    await encoder.flush();
    if (encoderError) throw encoderError;
    muxer.finalize();
  } finally {
    endViewport?.();
    if (encoder.state !== 'closed') encoder.close();
  }

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  onProgress?.(100);

  const filename = `everycitymap-${citySlug}-${themeId}-${layoutTag}-${choreography}-${height}p.mp4`;
  triggerBlobDownload(blob, filename);
  return { filename };
}
