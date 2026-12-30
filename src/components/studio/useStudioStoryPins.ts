/**
 * [INPUT]: 依赖 react 与 @/lib/customStoryPins 的持久化、创建与数据结构工具
 * [OUTPUT]: 对外提供 useStudioStoryPins Hook，管理当前城市的自定义地标钉列表、旅程连线开关与地图点选落钉态
 * [POS]: components/studio 的自定义地标故事状态 Hook，由 StudioWorkspace 挂载并向 MapCanvas、海报导出与 3D 沙盘分发数据
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  STORY_PIN_MAX,
  createCustomStoryPin,
  loadCustomStoryPins,
  saveCustomStoryPins,
  type CustomStoryPin,
} from '@/lib/customStoryPins';

export interface UseStudioStoryPinsOptions {
  citySlug: string;
}

export function useStudioStoryPins({ citySlug }: UseStudioStoryPinsOptions) {
  const [store, setStore] = useState<{ slug: string; pins: CustomStoryPin[] }>({
    slug: '',
    pins: [],
  });
  const [showJourneyLine, setShowJourneyLine] = useState(true);
  const [pinPlacementMode, setPinPlacementMode] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setStore({ slug: citySlug, pins: loadCustomStoryPins(citySlug) });
      setPinPlacementMode(false);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [citySlug]);

  const storyPins = store.slug === citySlug ? store.pins : [];

  const commitPins = useCallback(
    (updater: (prev: CustomStoryPin[]) => CustomStoryPin[]) => {
      setStore((cur) => {
        const base = cur.slug === citySlug ? cur.pins : loadCustomStoryPins(citySlug);
        const next = updater(base).slice(0, STORY_PIN_MAX);
        saveCustomStoryPins(citySlug, next);
        return { slug: citySlug, pins: next };
      });
    },
    [citySlug]
  );

  const addPinAt = useCallback(
    (lat: number, lng: number, defaultPrefix?: string) => {
      let created: CustomStoryPin | null = null;
      commitPins((prev) => {
        if (prev.length >= STORY_PIN_MAX) return prev;
        const idx = prev.length;
        created = createCustomStoryPin({
          lat,
          lng,
          title: defaultPrefix ? `${defaultPrefix} #${idx + 1}` : `Stop #${idx + 1}`,
          index: idx,
        });
        return [...prev, created];
      });
      return created;
    },
    [commitPins]
  );

  const updatePin = useCallback(
    (id: string, patch: Partial<Omit<CustomStoryPin, 'id'>>) => {
      commitPins((prev) =>
        prev.map((pin) => (pin.id === id ? { ...pin, ...patch } : pin))
      );
    },
    [commitPins]
  );

  const deletePin = useCallback(
    (id: string) => {
      commitPins((prev) => prev.filter((pin) => pin.id !== id));
    },
    [commitPins]
  );

  const movePin = useCallback(
    (id: string, dir: -1 | 1) => {
      commitPins((prev) => {
        const idx = prev.findIndex((p) => p.id === id);
        if (idx < 0) return prev;
        const nextIdx = idx + dir;
        if (nextIdx < 0 || nextIdx >= prev.length) return prev;
        const copy = [...prev];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return copy;
      });
    },
    [commitPins]
  );

  const clearPins = useCallback(() => {
    commitPins(() => []);
  }, [commitPins]);

  const replacePins = useCallback(
    (pins: CustomStoryPin[], journeyLine?: boolean, targetSlug?: string) => {
      const slug = targetSlug || citySlug;
      const trimmed = pins.slice(0, STORY_PIN_MAX);
      saveCustomStoryPins(slug, trimmed);
      setStore({ slug, pins: trimmed });
      if (journeyLine !== undefined) setShowJourneyLine(journeyLine);
    },
    [citySlug]
  );

  return {
    storyPins,
    showJourneyLine,
    setShowJourneyLine,
    pinPlacementMode,
    setPinPlacementMode,
    addPinAt,
    updatePin,
    deletePin,
    movePin,
    clearPins,
    replacePins,
  };
}
