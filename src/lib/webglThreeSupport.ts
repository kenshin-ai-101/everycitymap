/**
 * [INPUT]: 依赖 three（仅客户端 Three.js WebGLRenderer 构造）
 * [OUTPUT]: 对外提供 createThreeRendererWithFallback（Three.js WebGLRenderer 分级降级工厂）
 * [POS]: lib 的 Three.js 专属 WebGL2 容错工厂，与 MapLibre 的 webglSupport 解耦，仅被 3D 剖面舞台装配模块按需加载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as THREE from 'three';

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
