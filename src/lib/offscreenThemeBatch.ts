/**
 * [INPUT]: 依赖 maplibre-gl（按需）、./deconstructCapture、./mapProtocols、./mapStyle、./webglSupport 与 ./types
 * [OUTPUT]: 对外提供 CaptureThemeBatchOptions 与 captureThemeBatchOffscreen（共享单 WebGL2 上下文多主题顺序离屏抓图引擎）
 * [POS]: lib 的多主题离屏批渲染核心，统一服务全主题联展缩略图、批量 2K/4K ZIP 合集与 4K 色带拼图，消除重复 WebGL 上下文样板并支持 AbortSignal 中止
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { waitForMapIdle, waitTwoFrames } from './deconstructCapture';
import { ensureMapProtocols } from './mapProtocols';
import { buildMapStyle } from './mapStyle';
import type {
  CameraState,
  MapLayerVisibility,
  ThemeColorOverrides,
  ThemeId,
} from './types';
import { createMapLibreWithFallback } from './webglSupport';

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

/**
 * 复用单个离屏 MapLibre WebGL2 上下文，按序对去重后的主题列表切换 style 并捕获无损 PNG dataUrl。
 * 任何阶段检测到 signal.aborted 即刻终止，finally 保证释放 WebGL 上下文与离屏 DOM 节点。
 */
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
  const captured: Partial<Record<ThemeId, string>> = {};
  if (uniqueThemes.length === 0 || signal?.aborted) return captured;

  let host: HTMLDivElement | null = null;
  let map: import('maplibre-gl').Map | null = null;

  try {
    const maplibregl = await import('maplibre-gl');
    if (signal?.aborted) return captured;
    if (typeof window !== 'undefined') {
      maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
    }
    ensureMapProtocols();

    host = document.createElement('div');
    host.style.cssText = `position:fixed;left:-10000px;top:-10000px;width:${cssWidth}px;height:${cssHeight}px;pointer-events:none;opacity:0;`;
    document.body.appendChild(host);

    const targetZoom = Math.max(2, camera.zoom + zoomOffset);
    const firstTheme = uniqueThemes[0];
    map = createMapLibreWithFallback({
      container: host,
      style: buildMapStyle(firstTheme, {
        mode: '2d',
        layers: { ...layers, hideAllLabels: true },
        customColors: themeColorOverrides[firstTheme],
      }),
      center: [camera.lng, camera.lat],
      zoom: targetZoom,
      bearing: camera.bearing,
      pitch: 0,
      interactive: false,
      attributionControl: false,
      pixelRatio,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    for (let i = 0; i < uniqueThemes.length; i++) {
      if (signal?.aborted || !map) break;
      const tId = uniqueThemes[i];
      if (i > 0) {
        map.setStyle(
          buildMapStyle(tId, {
            mode: '2d',
            layers: { ...layers, hideAllLabels: true },
            customColors: themeColorOverrides[tId],
          })
        );
      }
      await waitForMapIdle(map, idleTimeoutMs);
      if (signal?.aborted || !map) break;
      await waitTwoFrames();
      if (signal?.aborted || !map) break;

      const dataUrl = map.getCanvas().toDataURL('image/png');
      captured[tId] = dataUrl;
      onThemeCaptured?.(tId, dataUrl, i + 1, uniqueThemes.length);
    }
  } catch {
    // WebGL2 受限时静默返回已捕获子集，由调用方按需回退缩略图或调色板兜底
  } finally {
    try {
      map?.remove();
    } catch {
      // ignore cleanup error
    }
    host?.remove();
  }

  return captured;
}
