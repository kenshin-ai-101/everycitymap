/**
 * [INPUT]: 依赖 react、@/lib/cityBoundary、@/lib/thematic/*、@/lib/themes、@/lib/exportEngine、../MapCanvas 与 ../I18nProvider
 * [OUTPUT]: 对外提供 useStudioThematic Hook，管理城市故事专题选择、行政边界请求、GHSL 播放循环、街区餐饮/公共生活/街道罗盘统计与罗盘海报导出
 * [POS]: components/studio 的专题编排 Hook，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { CityBoundaryGeometry, CityBoundaryResponse } from '@/lib/cityBoundary';
import { formatCoordinates, triggerBlobDownload } from '@/lib/exportEngine';
import {
  DEFAULT_THEMATIC_STATE,
  type FoodStats,
  type OrientationStats,
  type PublicLifeStats,
  type ThematicId,
  type ThematicState,
} from '@/lib/thematic';
import {
  COMPASS_ROAD_CLASSES,
  computeOrientation,
  renderCompassPosterBlob,
} from '@/lib/thematic/compass';
import {
  FOOD_AUTO_ZOOM,
  FOOD_MIN_ZOOM,
  FOOD_SOURCE_ID,
  FOOD_SOURCE_LAYER,
  summarizeFood,
} from '@/lib/thematic/food';
import {
  PUBLIC_LIFE_AUTO_ZOOM,
  PUBLIC_LIFE_MIN_ZOOM,
  PUBLIC_LIFE_SOURCE_ID,
  PUBLIC_LIFE_SOURCE_LAYER,
  summarizePublicLife,
} from '@/lib/thematic/publicLife';
import { normalizeCityGrowthYear } from '@/lib/thematic/storyLayers';
import { getEffectiveThemeColors } from '@/lib/themes';
import type { CameraState, ThemeColorOverrides, ThemeId } from '@/lib/types';
import { useI18n } from '../I18nProvider';
import type { MapCanvasHandle } from '../MapCanvas';

export interface UseStudioThematicOptions {
  mapRef: RefObject<MapCanvasHandle | null>;
  citySlug: string;
  cityName: string;
  country: string;
  camera: CameraState;
  themeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  labelPlaceColor: string;
  onResetIsolatedLayer: () => void;
  showToast: (msg: string) => void;
}

export function useStudioThematic({
  mapRef,
  citySlug,
  cityName,
  country,
  camera,
  themeId,
  themeColorOverrides,
  labelPlaceColor,
  onResetIsolatedLayer,
  showToast,
}: UseStudioThematicOptions) {
  const { m } = useI18n();
  const [thematic, setThematic] = useState<ThematicState>(DEFAULT_THEMATIC_STATE);
  const [cityBoundaryResult, setCityBoundaryResult] = useState<{
    requestKey: string;
    geometry: CityBoundaryGeometry | null;
    status: 'ready' | 'error';
  } | null>(null);
  const [foodStats, setFoodStats] = useState<FoodStats | null>(null);
  const [publicLifeStats, setPublicLifeStats] = useState<PublicLifeStats | null>(null);
  const [orientation, setOrientation] = useState<OrientationStats | null>(null);
  const [mapZoom, setMapZoom] = useState(14);
  const [downloadingCompass, setDownloadingCompass] = useState(false);

  const growthPlaybackTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopGrowthPlayback = useCallback(() => {
    if (growthPlaybackTimerRef.current) clearInterval(growthPlaybackTimerRef.current);
    growthPlaybackTimerRef.current = null;
  }, []);
  useEffect(() => () => stopGrowthPlayback(), [stopGrowthPlayback]);

  const boundaryRequestKey =
    thematic.id === 'cityGrowth' ? JSON.stringify([citySlug, cityName, country]) : null;
  const currentBoundary =
    boundaryRequestKey && cityBoundaryResult?.requestKey === boundaryRequestKey
      ? cityBoundaryResult
      : null;
  const cityBoundary = currentBoundary?.status === 'ready' ? currentBoundary.geometry : null;
  const cityBoundaryStatus: 'idle' | 'loading' | 'ready' | 'error' = boundaryRequestKey
    ? currentBoundary?.status ?? 'loading'
    : 'idle';

  useEffect(() => {
    if (!boundaryRequestKey) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ slug: citySlug, name: cityName, country });
    fetch(`/api/city-boundary?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Boundary lookup failed');
        return (await response.json()) as CityBoundaryResponse;
      })
      .then((boundary) => {
        if (controller.signal.aborted) return;
        setCityBoundaryResult({
          requestKey: boundaryRequestKey,
          geometry: boundary.geometry,
          status: 'ready',
        });
      })
      .catch((error: unknown) => {
        if ((error as { name?: string })?.name === 'AbortError') return;
        setCityBoundaryResult({
          requestKey: boundaryRequestKey,
          geometry: null,
          status: 'error',
        });
      });
    return () => controller.abort();
  }, [boundaryRequestKey, citySlug, cityName, country]);

  const refreshThematicStats = useCallback(
    (id: ThematicId) => {
      const map = mapRef.current;
      if (!map) return;
      setMapZoom(map.getZoom());
      const bounds = map.getVisibleBounds();
      if (!bounds) return;
      if (id === 'food') {
        const seen = new Set<string>();
        const points: Array<{ cuisine?: string; group?: string; tagged?: number }> = [];
        for (const f of map.querySourceFeatures(FOOD_SOURCE_ID, FOOD_SOURCE_LAYER)) {
          if (f.geometry.type !== 'Point') continue;
          const [x, y] = f.geometry.coordinates;
          if (x < bounds.west || x > bounds.east || y < bounds.south || y > bounds.north) continue;
          const key = `${x.toFixed(6)},${y.toFixed(6)},${f.properties?.cuisine ?? ''}`;
          if (seen.has(key)) continue;
          seen.add(key);
          points.push(f.properties as { cuisine?: string; group?: string; tagged?: number });
        }
        setFoodStats(summarizeFood(points));
      } else if (id === 'publicLife') {
        const seen = new Set<string>();
        const features: Array<{ group?: string }> = [];
        for (const feature of map.querySourceFeatures(
          PUBLIC_LIFE_SOURCE_ID,
          PUBLIC_LIFE_SOURCE_LAYER
        )) {
          if (feature.geometry.type !== 'Point') continue;
          const [x, y] = feature.geometry.coordinates;
          if (x < bounds.west || x > bounds.east || y < bounds.south || y > bounds.north) continue;
          const group = feature.properties?.group as string | undefined;
          const key = `${x.toFixed(6)},${y.toFixed(6)},${group ?? ''}`;
          if (seen.has(key)) continue;
          seen.add(key);
          features.push({ group });
        }
        setPublicLifeStats(summarizePublicLife(features));
      } else if (id === 'compass') {
        const roads = map.querySourceFeatures('openmaptiles', 'transportation', [
          'in',
          ['get', 'class'],
          ['literal', [...COMPASS_ROAD_CLASSES]],
        ]);
        setOrientation(computeOrientation(roads, bounds));
      }
    },
    [mapRef]
  );

  const handleMapIdle = useCallback(() => {
    if (thematic.id === 'food' || thematic.id === 'publicLife' || thematic.id === 'compass') {
      refreshThematicStats(thematic.id);
    } else if (thematic.id === 'terrain') {
      setMapZoom(mapRef.current?.getZoom() ?? 14);
    }
  }, [thematic.id, refreshThematicStats, mapRef]);

  const zoomToFoodView = useCallback(
    (withToast: boolean) => {
      const map = mapRef.current;
      if (!map || map.getZoom() >= FOOD_MIN_ZOOM) return;
      map.flyTo({ zoom: FOOD_AUTO_ZOOM }, 1100);
      if (withToast) showToast(m.thematic.foodAutoZoomToast);
    },
    [mapRef, showToast, m]
  );

  const zoomToPublicLifeView = useCallback(
    (withToast: boolean) => {
      const map = mapRef.current;
      if (!map || map.getZoom() >= PUBLIC_LIFE_MIN_ZOOM) return;
      map.flyTo({ zoom: PUBLIC_LIFE_AUTO_ZOOM }, 1100);
      if (withToast) showToast(m.thematic.publicLifeAutoZoomToast);
    },
    [mapRef, showToast, m]
  );

  const handleThematicChange = useCallback(
    (next: ThematicState) => {
      const enteringGrowth = next.id === 'cityGrowth' && thematic.id !== 'cityGrowth';
      stopGrowthPlayback();
      if (next.id !== thematic.id) {
        setFoodStats(null);
        setPublicLifeStats(null);
        setOrientation(null);
      }
      setThematic(enteringGrowth ? { ...next, cityGrowthYear: 1975 } : next);
      if (next.id !== 'none') onResetIsolatedLayer();
      if (next.id === 'compass') refreshThematicStats('compass');
      if (next.id === 'food' && thematic.id !== 'food') zoomToFoodView(true);
      if (next.id === 'publicLife' && thematic.id !== 'publicLife') zoomToPublicLifeView(true);

      if (enteringGrowth) {
        let year = 1975;
        growthPlaybackTimerRef.current = setInterval(() => {
          year += 1;
          setThematic((current) =>
            current.id === 'cityGrowth'
              ? { ...current, cityGrowthYear: normalizeCityGrowthYear(year) }
              : current
          );
          if (year >= 2020) stopGrowthPlayback();
        }, 650);
      }
    },
    [
      thematic.id,
      stopGrowthPlayback,
      onResetIsolatedLayer,
      refreshThematicStats,
      zoomToFoodView,
      zoomToPublicLifeView,
    ]
  );

  const handleCityGrowthYearChange = useCallback(
    (year: number) => {
      stopGrowthPlayback();
      setThematic((current) =>
        current.id === 'cityGrowth'
          ? { ...current, cityGrowthYear: normalizeCityGrowthYear(year) }
          : current
      );
    },
    [stopGrowthPlayback]
  );

  const handleDownloadCompass = async () => {
    if (!orientation) return;
    setDownloadingCompass(true);
    try {
      const [cBase, , cAccent] = getEffectiveThemeColors(themeId, themeColorOverrides[themeId]);
      const blob = await renderCompassPosterBlob({
        stats: orientation,
        cityName,
        coordinates: formatCoordinates(camera.lat, camera.lng),
        background: cBase,
        ink: labelPlaceColor,
        accent: cAccent,
      });
      if (blob) {
        triggerBlobDownload(blob, `everycitymap-${citySlug}-street-compass.png`);
        showToast(m.thematic.compassDownloaded);
      }
    } finally {
      setDownloadingCompass(false);
    }
  };

  return {
    thematic,
    cityBoundary,
    cityBoundaryStatus,
    foodStats,
    publicLifeStats,
    orientation,
    mapZoom,
    setMapZoom,
    downloadingCompass,
    handleThematicChange,
    handleCityGrowthYearChange,
    handleMapIdle,
    zoomToFoodView,
    zoomToPublicLifeView,
    handleDownloadCompass,
  };
}
