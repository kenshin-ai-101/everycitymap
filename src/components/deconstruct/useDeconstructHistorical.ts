/**
 * [INPUT]: 依赖 react、@/lib/customStoryPins、@/lib/growthFilm、@/lib/historicalFilm、@/lib/historicalPlaces 与 @/lib/types
 * [OUTPUT]: 对外提供 useDeconstructHistorical Hook，封装 3D 剖面视图的生长/历史地形图时间轴切换、并行抓取与历史+自定义空间故事标注态
 * [POS]: components/deconstruct 的历史与生长胶片状态 Hook，被 DeconstructView 调用以收敛主编排器体积
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  customPinsToSpatialStoryPins,
  type CustomStoryPin,
} from '@/lib/customStoryPins';
import type { GrowthFilm } from '@/lib/growthFilm';
import { captureHistoricalMapFilm } from '@/lib/historicalFilm';
import { getHistoricalPlace } from '@/lib/historicalPlaces';
import type { DeconstructPlate } from '@/lib/types';

export interface UseDeconstructHistoricalParams {
  citySlug: string;
  plates: DeconstructPlate[];
  growthFilm: GrowthFilm | null;
  initialFilmSource: 'ghsl' | 'historical';
  initialFilmOn?: boolean;
  customStoryPins?: CustomStoryPin[];
}

export function useDeconstructHistorical({
  citySlug,
  plates,
  growthFilm,
  initialFilmSource,
  initialFilmOn,
  customStoryPins = [],
}: UseDeconstructHistoricalParams) {
  // 默认关闭 GHSL 生长绿膜，保持纯沙盘雕塑质感；从历史沙盘或分享链接直达时按初始态开启
  const [filmOn, setFilmOn] = useState(initialFilmOn ?? initialFilmSource === 'historical');
  const [filmPlaying, setFilmPlaying] = useState(false);
  const [filmSource, setFilmSource] = useState<'ghsl' | 'historical'>(initialFilmSource);
  const [historicalFilmState, setHistoricalFilmState] = useState<{
    key: string;
    film: GrowthFilm | null;
    loading: boolean;
  }>({ key: '', film: null, loading: false });
  const [storyPinsOn, setStoryPinsOn] = useState(true);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const historicalPlace = useMemo(() => getHistoricalPlace(citySlug), [citySlug]);
  const mergedStoryPins = useMemo(
    () => [
      ...(historicalPlace?.pins ?? []),
      ...customPinsToSpatialStoryPins(customStoryPins),
    ],
    [historicalPlace, customStoryPins]
  );
  const hasHistoricalPilot = historicalPlace?.pilotMode === 'usgs-htmc';
  const historicalFilmKey = `${citySlug}:${plates[0]?.bbox?.join(',') ?? ''}`;
  const historicalFilm =
    historicalFilmState.key === historicalFilmKey ? historicalFilmState.film : null;
  const historicalLoading =
    historicalFilmState.key === historicalFilmKey && historicalFilmState.loading;
  const activeFilm =
    filmSource === 'historical' && historicalFilm ? historicalFilm : growthFilm;

  const [filmTimelineState, setFilmTimelineState] = useState<{
    film: GrowthFilm | null;
    progress: number;
  }>({ film: null, progress: 1 });
  const filmProgress =
    filmTimelineState.film === activeFilm ? filmTimelineState.progress : 1;

  const historicalReqRef = useRef(0);
  const autoHistFetchedRef = useRef(false);

  const triggerHistoricalFetch = (targetKey: string) => {
    if (!hasHistoricalPilot || !historicalPlace || !plates[0]?.bbox) return;
    const reqId = ++historicalReqRef.current;
    setHistoricalFilmState({ key: targetKey, film: null, loading: true });
    void captureHistoricalMapFilm({
      place: historicalPlace,
      bbox: plates[0].bbox,
    }).then((film) => {
      if (historicalReqRef.current !== reqId) return;
      setHistoricalFilmState({ key: targetKey, film, loading: false });
    });
  };

  useEffect(() => {
    if (
      initialFilmSource !== 'historical' ||
      autoHistFetchedRef.current ||
      !hasHistoricalPilot ||
      !historicalPlace ||
      !plates[0]?.bbox
    ) {
      return;
    }
    autoHistFetchedRef.current = true;
    const reqId = ++historicalReqRef.current;
    const targetKey = historicalFilmKey;
    const bbox = plates[0].bbox;
    void captureHistoricalMapFilm({ place: historicalPlace, bbox }).then((film) => {
      if (historicalReqRef.current !== reqId) return;
      setHistoricalFilmState({ key: targetKey, film, loading: false });
    });
  }, [initialFilmSource, hasHistoricalPilot, historicalPlace, historicalFilmKey, plates]);

  const handleChangeFilmSource = (next: 'ghsl' | 'historical') => {
    setFilmOn(true);
    setFilmSource(next);
    setFilmPlaying(false);
    setSelectedPinId(null);
    if (next === 'historical' && !historicalFilm && !historicalLoading) {
      triggerHistoricalFetch(historicalFilmKey);
    }
  };

  const activeStoryYear =
    activeFilm && activeFilm.years.length >= 2 && filmOn
      ? Math.round(
          activeFilm.years[0] +
            (activeFilm.years[activeFilm.years.length - 1] - activeFilm.years[0]) *
              filmProgress
        )
      : null;

  return {
    historicalPlace,
    mergedStoryPins,
    hasHistoricalPilot,
    filmOn,
    setFilmOn,
    filmPlaying,
    setFilmPlaying,
    filmSource,
    historicalLoading,
    activeFilm,
    filmProgress,
    setFilmTimelineState,
    storyPinsOn,
    setStoryPinsOn,
    selectedPinId,
    setSelectedPinId,
    activeStoryYear,
    handleChangeFilmSource,
  };
}
