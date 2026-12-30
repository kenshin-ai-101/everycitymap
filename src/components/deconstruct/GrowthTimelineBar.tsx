/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider 的 useI18n 与 @/lib/growthFilm 的 GrowthFilm
 * [OUTPUT]: 对外提供 GrowthTimelineBar，渲染 1975–2020 GHSL 建成区扩张交互式年代滑块与播放胶囊
 * [POS]: components/deconstruct 的时间轴子组件，在纸质沙盘/3D 地形沙盘开启生长膜且无底栏浮层遮挡时挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { Pause, Play } from 'lucide-react';
import type { GrowthFilm } from '@/lib/growthFilm';
import { useI18n } from '../I18nProvider';

export interface GrowthTimelineBarProps {
  growthFilm: GrowthFilm;
  filmProgress: number;
  filmPlaying: boolean;
  isDarkUi: boolean;
  glassPill: string;
  onTogglePlay: () => void;
  onScrub: (nextProgress: number) => void;
}

export function GrowthTimelineBar({
  growthFilm,
  filmProgress,
  filmPlaying,
  isDarkUi,
  glassPill,
  onTogglePlay,
  onScrub,
}: GrowthTimelineBarProps) {
  const { m } = useI18n();
  const years = growthFilm.years;
  if (years.length < 2) return null;

  const firstYear = years[0];
  const lastYear = years[years.length - 1];
  const activeYear = Math.round(firstYear + (lastYear - firstYear) * filmProgress);

  return (
    <div className="pointer-events-none fixed bottom-[4.6rem] left-1/2 z-30 w-[min(360px,calc(100vw-2rem))] -translate-x-1/2">
      <div
        data-testid="growth-film-timeline"
        className={`pointer-events-auto flex items-center gap-2.5 rounded-full px-3 py-1.5 text-[11px] ${glassPill}`}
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
    </div>
  );
}
