/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider、@/lib/historicalPlaces 的 getLicensedSource 与 ./types 的 ProjectedStoryPin
 * [OUTPUT]: 对外提供 SpatialStoryOverlay，在 3D 纸质沙盘/地形沙盘上绘制烟熏玻璃博物馆标注卡、发丝级引线与白色锚点并随时间轴同步
 * [POS]: components/deconstruct 的 3D 空间故事标注覆层，由 DeconstructView 在纸质沙盘/地形沙盘模式挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { getLicensedSource } from '@/lib/historicalPlaces';
import { useI18n } from '../I18nProvider';
import type { ProjectedStoryPin } from './types';

export interface SpatialStoryOverlayProps {
  pins: ProjectedStoryPin[];
  activeYear: number | null;
  selectedPinId: string | null;
  isDarkUi: boolean;
  onSelectPin: (id: string | null) => void;
}

export function SpatialStoryOverlay({
  pins,
  activeYear,
  selectedPinId,
  isDarkUi,
  onSelectPin,
}: SpatialStoryOverlayProps) {
  const { m } = useI18n();
  const visiblePins = pins.filter((p) => p.visible);
  if (visiblePins.length === 0) return null;

  // 若用户未手动选中，则在时间轴推进时自动高亮最贴近 activeYear 的已发生里程碑
  const unlockedPins =
    activeYear !== null
      ? visiblePins.filter((p) => p.pin.year <= activeYear)
      : visiblePins;

  const focusedItem =
    (selectedPinId ? visiblePins.find((p) => p.pin.id === selectedPinId) : undefined) ??
    (unlockedPins.length > 0 ? unlockedPins[unlockedPins.length - 1] : visiblePins[0]);

  const focusedIdx = focusedItem
    ? visiblePins.findIndex((p) => p.pin.id === focusedItem.pin.id)
    : -1;

  const stepPin = (delta: -1 | 1) => {
    if (visiblePins.length === 0) return;
    const base = focusedIdx >= 0 ? focusedIdx : 0;
    const next = (base + delta + visiblePins.length) % visiblePins.length;
    onSelectPin(visiblePins[next].pin.id);
  };

  const leaderStroke = isDarkUi ? 'rgba(255,255,255,0.72)' : 'rgba(18,22,30,0.56)';
  const sourceMeta = focusedItem ? getLicensedSource(focusedItem.pin.sourceId) : undefined;

  return (
    <div
      data-testid="spatial-story-overlay"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      {/* 发丝级引线（SVG 全画布矢量层） */}
      <svg className="h-full w-full" aria-hidden="true">
        {focusedItem && (
          <g>
            <line
              x1={focusedItem.anchorX}
              y1={focusedItem.anchorY}
              x2={focusedItem.tipX}
              y2={focusedItem.tipY}
              stroke={leaderStroke}
              strokeWidth={1}
              strokeDasharray="none"
            />
            <circle
              cx={focusedItem.anchorX}
              cy={focusedItem.anchorY}
              r={7}
              fill="none"
              stroke={leaderStroke}
              strokeWidth={1}
              opacity={0.55}
            />
          </g>
        )}
      </svg>

      {/* 所有 3D 地形表面白色小圆点锚点 */}
      {visiblePins.map((item) => {
        const isSelected = focusedItem?.pin.id === item.pin.id;
        const isUnlocked = activeYear === null || item.pin.year <= activeYear;
        return (
          <button
            key={item.pin.id}
            type="button"
            data-story-pin={item.pin.id}
            aria-label={`${item.pin.year} ${item.pin.title}`}
            onClick={() => onSelectPin(isSelected ? null : item.pin.id)}
            style={{
              transform: `translate3d(${Math.round(item.anchorX - 9)}px, ${Math.round(item.anchorY - 9)}px, 0)`,
            }}
            className="pointer-events-auto absolute left-0 top-0 flex h-[18px] w-[18px] items-center justify-center rounded-full transition-transform hover:scale-125"
          >
            <span
              className={`block rounded-full transition-all ${
                isSelected
                  ? 'h-2.5 w-2.5 bg-white ring-2 ring-neutral-950/75 shadow-[0_0_12px_rgba(255,255,255,0.95)]'
                  : isUnlocked
                    ? 'h-2 w-2 bg-white ring-[1.5px] ring-neutral-950/65 shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                    : 'h-1.5 w-1.5 bg-white/65 ring-1 ring-neutral-950/45'
              }`}
            />
          </button>
        );
      })}

      {/* 烟熏玻璃博物馆叙事面板（自动锚定引线顶端） */}
      {focusedItem && (
        <div
          data-testid="spatial-story-card"
          style={{
            left: `clamp(16px, ${Math.round(focusedItem.tipX - 134)}px, calc(100vw - 286px))`,
            top: `clamp(68px, ${Math.round(focusedItem.tipY - 136)}px, calc(100vh - 230px))`,
          }}
          className="pointer-events-auto absolute w-[268px] rounded-xl border border-white/16 bg-[#10141c]/84 px-3.5 py-2.5 text-white shadow-[0_14px_38px_rgba(0,0,0,0.38)] backdrop-blur-xl"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-amber-300/95">
              <span>{focusedItem.pin.year}</span>
              <span className="opacity-45">·</span>
              <span className="uppercase opacity-75">{focusedItem.pin.category}</span>
            </span>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label={m.deconstruct.storyPrev}
                onClick={() => stepPin(-1)}
                className="rounded p-0.5 text-white/70 hover:bg-white/12 hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={m.deconstruct.storyNext}
                onClick={() => stepPin(1)}
                className="rounded p-0.5 text-white/70 hover:bg-white/12 hover:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={m.common.close}
                onClick={() => onSelectPin(null)}
                className="rounded p-0.5 text-white/60 hover:bg-white/12 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="text-xs font-semibold leading-snug text-white">
            {focusedItem.pin.title}
          </div>
          <p className="mt-1 mb-0 text-[11px] leading-relaxed text-white/76">
            {focusedItem.pin.summary}
          </p>

          {sourceMeta && (
            <div className="mt-1.5 border-t border-white/14 pt-1 text-[10px] tracking-wide text-white/72">
              {m.deconstruct.storySourcePrefix}: {sourceMeta.attribution}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
