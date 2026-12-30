/**
 * [INPUT]: 依赖 ./mapStyle、./offscreenMapBatch 与 ./types
 * [OUTPUT]: 对外提供 CaptureThemeBatchOptions 与 captureThemeBatchOffscreen（共享单 WebGL2 上下文多主题顺序离屏抓图引擎）
 * [POS]: lib 的多主题离屏批渲染适配层，委托 offscreenMapBatch 统一服务全主题联展缩略图、批量 2K/4K ZIP 合集与 4K 色带拼图
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { buildMapStyle } from './mapStyle';
import { runOffscreenMapBatch, type OffscreenMapBatchJob } from './offscreenMapBatch';
import type {
  CameraState,
  MapLayerVisibility,
  ThemeColorOverrides,
  ThemeId,
} from './types';

export interface CaptureThemeBatchOptions {
  themes: readonly ThemeId[];
  cssWidth: number;
  cssHeight: number;
  pixelRatio?: number;
  camera: CameraState;
  /** 可选缩放微调（联展小图可用 -0.55 展宽城市视野，高清导出默认 0） */
  zoomOffset?: number;
  layers: MapLayerVisibility;
  themeColorOverrides: ThemeColorOverrides;
  idleTimeoutMs?: number;
  signal?: AbortSignal;
  onThemeCaptured?: (themeId: ThemeId, dataUrl: string, done: number, total: number) => void;
}

/** 委托通用离屏批抓图基座，按序对去重后的主题列表切换 style 并捕获无损 PNG dataUrl */
export async function captureThemeBatchOffscreen(
  opts: CaptureThemeBatchOptions
): Promise<Partial<Record<ThemeId, string>>> {
  const {
    themes,
    cssWidth,
    cssHeight,
    pixelRatio = 1,
    camera,
    zoomOffset = 0,
    layers,
    themeColorOverrides,
    idleTimeoutMs = 12000,
    signal,
    onThemeCaptured,
  } = opts;

  const uniqueThemes = Array.from(new Set(themes));
  const targetZoom = Math.max(2, camera.zoom + zoomOffset);
  const jobs: OffscreenMapBatchJob[] = uniqueThemes.map((tId) => ({
    key: tId,
    styleKey: tId,
    buildStyle: () =>
      buildMapStyle(tId, {
        mode: '2d',
        layers: { ...layers, hideAllLabels: true },
        customColors: themeColorOverrides[tId],
      }),
    center: [camera.lng, camera.lat],
    zoom: targetZoom,
    bearing: camera.bearing,
    pitch: 0,
  }));

  const raw = await runOffscreenMapBatch({
    jobs,
    cssWidth,
    cssHeight,
    pixelRatio,
    idleTimeoutMs,
    signal,
    onJobCaptured: (job, _idx, dataUrl, done, total) =>
      onThemeCaptured?.(job.key as ThemeId, dataUrl, done, total),
  });

  return raw as Partial<Record<ThemeId, string>>;
}
