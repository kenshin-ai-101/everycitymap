/**
 * [INPUT]: 依赖 ./mapStyle、./offscreenMapBatch、./triptychPosterRenderer 与 ./types
 * [OUTPUT]: 对外提供 CaptureTriptychOptions 与 captureTriptychPanelsOffscreen（单 WebGL2 上下文按序跳城同比例尺离屏抓图器）
 * [POS]: lib 的多城三联挂画离屏渲染适配层，委托 offscreenMapBatch 定位 3 座城市与等效 Zoom 捕获高清矢量底图
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { buildMapStyle } from './mapStyle';
import { runOffscreenMapBatch, type OffscreenMapBatchJob } from './offscreenMapBatch';
import type { TriptychPanelCamera } from './triptychPosterRenderer';
import type { MapLayerVisibility, ThemeColorOverrides } from './types';

export interface CaptureTriptychOptions {
  cameras: readonly [TriptychPanelCamera, TriptychPanelCamera, TriptychPanelCamera];
  cssWidth: number;
  cssHeight: number;
  pixelRatio?: number;
  layers: MapLayerVisibility;
  themeColorOverrides: ThemeColorOverrides;
  idleTimeoutMs?: number;
  signal?: AbortSignal;
  onPanelCaptured?: (index: 0 | 1 | 2, dataUrl: string, done: number, total: number) => void;
}

/** 委托通用离屏批抓图基座，依次跳转 3 座城市坐标与同比例尺等效 Zoom 捕获无损 PNG */
export async function captureTriptychPanelsOffscreen(
  opts: CaptureTriptychOptions
): Promise<[string | undefined, string | undefined, string | undefined]> {
  const {
    cameras,
    cssWidth,
    cssHeight,
    pixelRatio = 1,
    layers,
    themeColorOverrides,
    idleTimeoutMs = 14000,
    signal,
    onPanelCaptured,
  } = opts;

  const jobs: OffscreenMapBatchJob[] = cameras.map((panel, idx) => ({
    key: String(idx),
    styleKey: panel.themeId,
    buildStyle: () =>
      buildMapStyle(panel.themeId, {
        mode: '2d',
        layers: { ...layers, hideAllLabels: true },
        customColors: themeColorOverrides[panel.themeId],
      }),
    center: [panel.lng, panel.lat],
    zoom: panel.zoom,
    bearing: 0,
    pitch: 0,
  }));

  const raw = await runOffscreenMapBatch({
    jobs,
    cssWidth,
    cssHeight,
    pixelRatio,
    idleTimeoutMs,
    signal,
    onJobCaptured: (_job, idx, dataUrl, done, total) =>
      onPanelCaptured?.(idx as 0 | 1 | 2, dataUrl, done, total),
  });

  return [raw['0'], raw['1'], raw['2']];
}
