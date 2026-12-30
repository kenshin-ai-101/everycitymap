/**
 * [INPUT]: 依赖 maplibre-gl 与 three（仅客户端 WebGL2 上下文构造）
 * [OUTPUT]: 对外提供 buildWebgl2Profiles、createMapLibreWithFallback、createThreeRendererWithFallback 与 extractWebglErrorDetail
 * [POS]: lib 的 WebGL2 容错工厂，被 MapCanvas、exportEngine 与 DeconstructView 复用，消除低功耗/软件渲染模式下的 GPUInitializationError 崩溃
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as maplibregl from 'maplibre-gl';
import * as THREE from 'three';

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

/** 逐档尝试创建 Three.js WebGLRenderer（高配抗锯齿 → 兼容低配 → 失败返回 null 供调用方降级） */
export function createThreeRendererWithFallback(
  preferred?: THREE.WebGLRendererParameters
): THREE.WebGLRenderer | null {
  const attempts: THREE.WebGLRendererParameters[] = [
    {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      failIfMajorPerformanceCaveat: false,
      ...preferred,
    },
    {
      antialias: false,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
      ...preferred,
    },
    {
      antialias: false,
      alpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    },
  ];
  for (const params of attempts) {
    try {
      return new THREE.WebGLRenderer(params);
    } catch {
      // 继续尝试下一兼容档位
    }
  }
  return null;
}
