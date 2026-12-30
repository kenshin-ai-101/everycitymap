/**
 * [INPUT]: 依赖 maplibre-gl（按需）、./deconstructCapture、./mapProtocols、./mapStyle、./triptychPosterRenderer、./webglSupport 与 ./types
 * [OUTPUT]: 对外提供 CaptureTriptychOptions 与 captureTriptychPanelsOffscreen（单 WebGL2 上下文按序跳城同比例尺离屏抓图器）
 * [POS]: lib 的多城三联挂画离屏渲染引擎，按序定位 3 座城市与等效 Zoom 捕获高清矢量底图，支持 AbortSignal 与进度回调
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { waitForMapIdle, waitTwoFrames } from './deconstructCapture';
import { ensureMapProtocols } from './mapProtocols';
import { buildMapStyle } from './mapStyle';
import type { TriptychPanelCamera } from './triptychPosterRenderer';
import type {
  MapLayerVisibility,
  ThemeColorOverrides,
} from './types';
import { createMapLibreWithFallback } from './webglSupport';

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

/**
 * 复用单个离屏 MapLibre WebGL2 上下文，依次跳转 3 座城市坐标与同比例尺等效 Zoom 捕获无损 PNG。
 */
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

  const out: [string | undefined, string | undefined, string | undefined] = [
    undefined,
    undefined,
    undefined,
  ];
  if (signal?.aborted) return out;

  let host: HTMLDivElement | null = null;
  let map: import('maplibre-gl').Map | null = null;

  try {
    const maplibregl = await import('maplibre-gl');
    if (signal?.aborted) return out;
    if (typeof window !== 'undefined') {
      maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
    }
    ensureMapProtocols();

    host = document.createElement('div');
    host.style.cssText = `position:fixed;left:-10000px;top:-10000px;width:${cssWidth}px;height:${cssHeight}px;pointer-events:none;opacity:0;`;
    document.body.appendChild(host);

    const first = cameras[0];
    map = createMapLibreWithFallback({
      container: host,
      style: buildMapStyle(first.themeId, {
        mode: '2d',
        layers: { ...layers, hideAllLabels: true },
        customColors: themeColorOverrides[first.themeId],
      }),
      center: [first.lng, first.lat],
      zoom: first.zoom,
      bearing: 0,
      pitch: 0,
      interactive: false,
      attributionControl: false,
      pixelRatio,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    let activeTheme = first.themeId;

    for (let i = 0; i < 3; i++) {
      if (signal?.aborted || !map) break;
      const panel = cameras[i];
      if (i > 0) {
        if (panel.themeId !== activeTheme) {
          activeTheme = panel.themeId;
          map.setStyle(
            buildMapStyle(panel.themeId, {
              mode: '2d',
              layers: { ...layers, hideAllLabels: true },
              customColors: themeColorOverrides[panel.themeId],
            })
          );
        }
        map.jumpTo({ center: [panel.lng, panel.lat], zoom: panel.zoom, bearing: 0, pitch: 0 });
      }
      await waitForMapIdle(map, idleTimeoutMs);
      if (signal?.aborted || !map) break;
      await waitTwoFrames();
      if (signal?.aborted || !map) break;

      const dataUrl = map.getCanvas().toDataURL('image/png');
      out[i] = dataUrl;
      onPanelCaptured?.(i as 0 | 1 | 2, dataUrl, i + 1, 3);
    }
  } catch {
    // WebGL2 受限时返回已捕获子集，由合成器自动用调色板骨架兜底
  } finally {
    try {
      map?.remove();
    } catch {
      // ignore
    }
    host?.remove();
  }

  return out;
}
