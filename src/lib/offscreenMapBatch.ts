/**
 * [INPUT]: 依赖 maplibre-gl（按需）、./deconstructCapture、./mapProtocols 与 ./webglSupport
 * [OUTPUT]: 对外提供 OffscreenMapBatchJob、RunOffscreenMapBatchOptions 与 runOffscreenMapBatch（通用单 WebGL2 上下文离屏顺序批抓图基座）
 * [POS]: lib 的离屏 MapLibre 批抓图统一引擎，收口主题联展/批量 ZIP 与多城三联画两条产线的单上下文生命周期、按需跳过重复 setStyle、AbortSignal 中止与安全清理
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { waitForMapIdle, waitTwoFrames } from './deconstructCapture';
import { ensureMapProtocols } from './mapProtocols';
import { createMapLibreWithFallback } from './webglSupport';

export interface OffscreenMapBatchJob {
  /** 调用方自定义唯一标识 */
  key: string;
  /** 样式指纹；连续任务指纹相同时跳过 setStyle，直接 jumpTo 提速 */
  styleKey: string;
  /** 按需构造对应 MapLibre 样式（仅在首次或 styleKey 变化时调用） */
  buildStyle: () => import('maplibre-gl').StyleSpecification;
  center: [number, number];
  zoom: number;
  bearing?: number;
  pitch?: number;
}

export interface RunOffscreenMapBatchOptions {
  jobs: readonly OffscreenMapBatchJob[];
  cssWidth: number;
  cssHeight: number;
  pixelRatio?: number;
  idleTimeoutMs?: number;
  signal?: AbortSignal;
  onJobCaptured?: (
    job: OffscreenMapBatchJob,
    index: number,
    dataUrl: string,
    done: number,
    total: number
  ) => void;
}

/**
 * 复用单个离屏 MapLibre WebGL2 上下文按序执行多组坐标/样式抓图任务，
 * 遇到 signal.aborted 即刻终止并在 finally 中严格释放 WebGL 上下文与离屏宿主 DOM。
 */
export async function runOffscreenMapBatch(
  opts: RunOffscreenMapBatchOptions
): Promise<Record<string, string>> {
  const {
    jobs,
    cssWidth,
    cssHeight,
    pixelRatio = 1,
    idleTimeoutMs = 12000,
    signal,
    onJobCaptured,
  } = opts;

  const captured: Record<string, string> = {};
  if (jobs.length === 0 || signal?.aborted) return captured;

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

    const first = jobs[0];
    map = createMapLibreWithFallback({
      container: host,
      style: first.buildStyle(),
      center: first.center,
      zoom: first.zoom,
      bearing: first.bearing ?? 0,
      pitch: first.pitch ?? 0,
      interactive: false,
      attributionControl: false,
      pixelRatio,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    let activeStyleKey = first.styleKey;

    for (let i = 0; i < jobs.length; i++) {
      if (signal?.aborted || !map) break;
      const job = jobs[i];
      if (i > 0) {
        if (job.styleKey !== activeStyleKey) {
          activeStyleKey = job.styleKey;
          map.setStyle(job.buildStyle());
        }
        map.jumpTo({
          center: job.center,
          zoom: job.zoom,
          bearing: job.bearing ?? 0,
          pitch: job.pitch ?? 0,
        });
      }
      await waitForMapIdle(map, idleTimeoutMs);
      if (signal?.aborted || !map) break;
      await waitTwoFrames();
      if (signal?.aborted || !map) break;

      const dataUrl = map.getCanvas().toDataURL('image/png');
      captured[job.key] = dataUrl;
      onJobCaptured?.(job, i, dataUrl, i + 1, jobs.length);
    }
  } catch {
    // WebGL2 受限时静默返回已捕获子集，由上层调用方兜底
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
