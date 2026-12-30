/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider 的 useI18n 与 @/lib/growthFilm 的 GrowthFilm
 * [OUTPUT]: 对外提供 GrowthTimelineBar，渲染 GHSL 1975–2020 或 P3 USGS 历史地形图时间轴、数据源切换与 3D 空间故事标注开关
 * [POS]: components/deconstruct 的时间轴与历史叙事控制胶囊，在纸质沙盘/3D 地形沙盘且无底栏浮层遮挡时挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { History, Loader2, MapPin, Pause, Play } from 'lucide-react';
import type { GrowthFilm } from '@/lib/growthFilm';
import { useI18n } from '../I18nProvider';

export interface GrowthTimelineBarProps {
  growthFilm: GrowthFilm | null;
  filmProgress: number;
  filmPlaying: boolean;
  isDarkUi: boolean;
  glassPill: string;
  onTogglePlay: () => void;
  onScrub: (nextProgress: number) => void;
  hasHistoricalPilot?: boolean;
  filmSource?: 'ghsl' | 'historical';
  historicalLoading?: boolean;
  onChangeFilmSource?: (next: 'ghsl' | 'historical') => void;
  storyPinsCount?: number;
  storyPinsOn?: boolean;
  onToggleStoryPins?: () => void;
}

export function GrowthTimelineBar({
  growthFilm,
  filmProgress,
  filmPlaying,
  isDarkUi,
  glassPill,
  onTogglePlay,
  onScrub,
  hasHistoricalPilot = false,
  filmSource = 'ghsl',
  historicalLoading = false,
  onChangeFilmSource,
  storyPinsCount = 0,
  storyPinsOn = false,
  onToggleStoryPins,
}: GrowthTimelineBarProps) {
  const { m } = useI18n();
  const years = growthFilm?.years ?? [];
  const hasScrubber = years.length >= 2;
  if (!hasScrubber && !hasHistoricalPilot && storyPinsCount === 0) return null;

  const firstYear = hasScrubber ? years[0] : 1975;
  const lastYear = hasScrubber ? years[years.length - 1] : 2020;
  const activeYear = Math.round(firstYear + (lastYear - firstYear) * filmProgress);

  return (
    <div className="pointer-events-none fixed bottom-[4.6rem] left-1/2 z-30 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5">
      {hasHistoricalPilot && onChangeFilmSource && (
        <div
          className={`pointer-events-auto inline-flex items-center gap-0.5 rounded-full p-0.5 text-[11px] ${glassPill}`}
        >
          <button
            type="button"
            data-testid="film-source-ghsl"
            onClick={() => onChangeFilmSource('ghsl')}
            className={`rounded-full px-2.5 py-1 font-medium transition ${
              filmSource === 'ghsl'
                ? isDarkUi
                  ? 'bg-white text-neutral-950'
                  : 'bg-neutral-950 text-white'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            {m.deconstruct.ghslFilmLabel}
          </button>
          <button
            type="button"
            data-testid="film-source-historical"
            onClick={() => onChangeFilmSource('historical')}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
              filmSource === 'historical'
                ? isDarkUi
                  ? 'bg-amber-300 text-neutral-950'
                  : 'bg-amber-700 text-white'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            {historicalLoading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <History className="h-3 w-3" />
            )}
            <span>
              {historicalLoading
                ? m.deconstruct.historicalLoading
                : m.deconstruct.historicalFilmToggle}
            </span>
          </button>
        </div>
      )}

      {hasScrubber && (
        <div
          data-testid="growth-film-timeline"
          className={`pointer-events-auto flex w-[min(340px,calc(100vw-2rem))] items-center gap-2.5 rounded-full px-3 py-1.5 text-[11px] ${glassPill}`}
        >
          <button
            type="button"
            data-testid="growth-film-play"
            aria-label={m.deconstruct.growthFilmToggle}
            onClick={onTogglePlay}
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition ${
              filmPlaying
                ? 'bg-emerald-500 text-white'
                : isDarkUi
                  ? 'bg-white/14 text-white hover:bg-white/24'
                  : 'bg-neutral-950/10 text-neutral-950 hover:bg-neutral-950/18'
            }`}
          >
            {filmPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <span
            data-testid="growth-film-year"
            className="w-10 shrink-0 font-mono text-xs font-bold tabular-nums"
          >
            {activeYear}
          </span>
          <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-50">
            {firstYear}
          </span>
          <input
            type="range"
            data-testid="growth-film-scrubber"
            aria-label={m.deconstruct.growthFilmToggle}
            min={0}
            max={1000}
            step={1}
            value={Math.round(filmProgress * 1000)}
            onChange={(e) => onScrub(Number(e.target.value) / 1000)}
            className={`h-1.5 flex-1 cursor-pointer appearance-none rounded-full ${
              isDarkUi ? 'bg-white/20 accent-emerald-400' : 'bg-black/15 accent-emerald-600'
            }`}
          />
          <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-50">
            {lastYear}
          </span>
        </div>
      )}

      {storyPinsCount > 0 && onToggleStoryPins && (
        <button
          type="button"
          data-testid="story-pins-toggle"
          aria-pressed={storyPinsOn}
          onClick={onToggleStoryPins}
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
            storyPinsOn
              ? isDarkUi
                ? 'border border-amber-300/40 bg-amber-300/18 text-amber-200 backdrop-blur-xl'
                : 'border border-neutral-950 bg-neutral-950 text-white shadow-lg'
              : glassPill
          }`}
        >
          <MapPin className="h-3 w-3" />
          <span>{m.deconstruct.storyPinsToggle}</span>
          <span className="rounded-full bg-current/15 px-1.5 py-0.2 font-mono text-[10px]">
            {storyPinsCount}
          </span>
        </button>
      )}
    </div>
  );
}
