/**
 * [INPUT]: 依赖 react 的 RefObject、./MapCanvas 与 @/lib/types
 * [OUTPUT]: 对外提供 HomeHeroLiveMap 组件（通过 mapHandleRef 暴露 MapCanvasHandle 并支持 next/dynamic 懒加载）
 * [POS]: components 的首页实时 3D 地图动态桥接壳，由 HomeExperience 在空闲或首次交互后按需加载，避免首屏携带 1 MB MapLibre
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { RefObject } from 'react';
import { MapCanvas, type MapCanvasHandle } from './MapCanvas';
import type {
  AtmosphereState,
  CameraState,
  MapLayerVisibility,
  ThemeId,
} from '@/lib/types';

export interface HomeHeroLiveMapProps {
  mapHandleRef: RefObject<MapCanvasHandle | null>;
  initialCamera: CameraState;
  themeId: ThemeId;
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  timezone: string;
  onMapReady: () => void;
}

export function HomeHeroLiveMap({
  mapHandleRef,
  initialCamera,
  themeId,
  layers,
  atmosphere,
  timezone,
  onMapReady,
}: HomeHeroLiveMapProps) {
  return (
    <MapCanvas
      ref={mapHandleRef}
      initialCamera={initialCamera}
      themeId={themeId}
      mode="3d"
      layers={layers}
      isolatedLayer="all"
      atmosphere={atmosphere}
      timezone={timezone}
      onMapReady={onMapReady}
    />
  );
}
