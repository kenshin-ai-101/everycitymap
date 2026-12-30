/**
 * [INPUT]: 依赖 maplibre-gl（仅客户端 MapLibre WebGL2 上下文构造）
 * [OUTPUT]: 对外提供 buildWebgl2Profiles、createMapLibreWithFallback 与 extractWebglErrorDetail
 * [POS]: lib 的 MapLibre WebGL2 容错工厂（无 Three.js 依赖），被 MapCanvas、deconstructCapture、exportEngine 与 ThemeContactSheetModal 复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as maplibregl from 'maplibre-gl';

/**
 * 按画质从高到低生成 WebGL2 上下文配置档位：
 * 1. 首选用户要求的抗锯齿与保底缓冲，同时显式关闭 failIfMajorPerformanceCaveat，避免软件/节能 GPU 被误拒；
 * 2. 关闭 MSAA 抗锯齿与高功耗偏好（macOS 省电模式、远程桌面、虚拟显卡与 SwiftShader 最常在此档恢复）；
 * 3. 最小上下文（同时关闭 preserveDrawingBuffer），尽最大可能先点亮地图。
 */
export function buildWebgl2Profiles(
  preferred?: WebGLContextAttributes
): WebGLContextAttributes[] {
  const base: WebGLContextAttributes = {
    antialias: true,
    preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: false,
    ...preferred,
  };
  return [
    { ...base, failIfMajorPerformanceCaveat: false },
    {
      ...base,
      antialias: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    },
    {
      ...base,
      antialias: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    },
  ];
}

export function extractWebglErrorDetail(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const status = (error as { statusMessage?: unknown }).statusMessage;
  if (typeof status === 'string' && status.trim()) return status.trim();
  const msg = (error as { message?: unknown }).message;
  if (typeof msg === 'string' && msg.trim()) return msg.trim();
  return null;
}

/** 逐档尝试创建 MapLibre GL 实例，避免单一高配 WebGL2 属性失败直接炸穿页面 */
export function createMapLibreWithFallback(
  options: maplibregl.MapOptions
): maplibregl.Map {
  const profiles = buildWebgl2Profiles(
    options.canvasContextAttributes as WebGLContextAttributes | undefined
  );
  let lastError: unknown;
  for (const attrs of profiles) {
    if (options.container instanceof HTMLElement) {
      options.container.innerHTML = '';
    }
    try {
      return new maplibregl.Map({
        ...options,
        canvasContextAttributes: attrs,
      });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}
