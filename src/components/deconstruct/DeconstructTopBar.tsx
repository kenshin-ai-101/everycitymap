/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider、../LanguageSwitcher、@/lib/themes、@/lib/sectionAxes、@/lib/demHeightmap 与 @/lib/types
 * [OUTPUT]: 对外提供 DeconstructTopBar，渲染 3D 视图顶部城市/16 主题切换器、剖面切分轴、翻页/地形/悬浮提示胶囊与返回按钮
 * [POS]: components/deconstruct 的顶部导航栏组件，与 Studio 侧边栏保持一致的点击三色点按需展开调色交互
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Link2,
  Loader2,
  Mountain,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { DemHeightmapData, TerrainKind } from '@/lib/demHeightmap';
import { SECTION_AXIS_IDS } from '@/lib/sectionAxes';
import {
  DECONSTRUCT_THEME_ORDER,
  THEME_COLOR_SLOTS,
  THEME_COLOR_SWATCH_PRESETS,
  getEffectiveThemeColors,
} from '@/lib/themes';
import type {
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  SectionAxisId,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import { LanguageSwitcher } from '../LanguageSwitcher';

export interface DeconstructTopBarProps {
  cityName: string;
  themeId: ThemeId;
  activeColors: ThemeColorTriplet;
  themeColorOverrides: ThemeColorOverrides;
  isDarkUi: boolean;
  glassPill: string;
  reloading: boolean;
  themeMenuOpen: boolean;
  onToggleThemeMenu: () => void;
  onChangeTheme?: (nextTheme: ThemeId) => void;
  onChangeThemeColors?: (themeId: ThemeId, colors?: ThemeColorTriplet) => void;
  sectionAxis: SectionAxisId;
  onChangeSectionAxis?: (axis: SectionAxisId) => void;
  layout: DeconstructLayout;
  exportStep: 0 | 1 | 2;
  plates: DeconstructPlate[];
  hoveredLayer: DeconstructLayerId | null;
  focusedLayer: DeconstructLayerId | null;
  bookPageIdx: number;
  bookAutoFlip: boolean;
  onBookPrevPage: () => void;
  onBookNextPage: () => void;
  onToggleBookAutoFlip: () => void;
  demLoading: boolean;
  demData: DemHeightmapData | null;
  getTerrainKindLabel: (kind: TerrainKind) => string;
  shareUrl?: string;
  copiedShare?: boolean;
  onCopyShareLink?: () => void;
  onClose: () => void;
}

export function DeconstructTopBar({
  cityName,
  themeId,
  activeColors,
  themeColorOverrides,
  isDarkUi,
  glassPill,
  reloading,
  themeMenuOpen,
  onToggleThemeMenu,
  onChangeTheme,
  onChangeThemeColors,
  sectionAxis,
  onChangeSectionAxis,
  layout,
  exportStep,
  plates,
  hoveredLayer,
  focusedLayer,
  bookPageIdx,
  bookAutoFlip,
  onBookPrevPage,
  onBookNextPage,
  onToggleBookAutoFlip,
  demLoading,
  demData,
  getTerrainKindLabel,
  shareUrl,
  copiedShare = false,
  onCopyShareLink,
  onClose,
}: DeconstructTopBarProps) {
  const { m, fmt } = useI18n();
  const [activeColorSlot, setActiveColorSlot] = useState<0 | 1 | 2>(0);
  const [expandedColorThemeId, setExpandedColorThemeId] = useState<ThemeId | null>(null);

  return (
    <div className="pointer-events-none relative z-30 flex items-center justify-between px-5 py-4">
      <div className="pointer-events-auto flex items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={onToggleThemeMenu}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition hover:scale-[1.01] ${glassPill}`}
          >
            <span className="flex items-center gap-0.5">
              {activeColors.map((c, idx) => (
                <span
                  key={idx}
                  className={`h-2.5 w-2.5 rounded-full ring-1 ${
                    isDarkUi ? 'ring-white/25' : 'ring-black/15'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </span>
            <span className="font-semibold">{cityName}</span>
            <span className="opacity-40">·</span>
            <span className="opacity-75">{m.themes[themeId].shortName}</span>
            {reloading ? (
              <Loader2 className="h-3 w-3 animate-spin opacity-70" />
            ) : (
              onChangeTheme && (
                <ChevronDown
                  className={`h-3 w-3 opacity-55 transition-transform ${
                    themeMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              )
            )}
          </button>

          {themeMenuOpen && onChangeTheme && (
            <div
              className={`absolute left-0 top-11 z-40 max-h-[70vh] w-[238px] overflow-y-auto rounded-2xl p-1.5 shadow-2xl ${glassPill}`}
            >
              <div className="space-y-0.5">
                {DECONSTRUCT_THEME_ORDER.map((tId) => {
                  const isActive = tId === themeId;
                  const colorOpen = isActive && expandedColorThemeId === tId;
                  const dots = getEffectiveThemeColors(tId, themeColorOverrides[tId]);
                  const hasOverride = Boolean(themeColorOverrides[tId]);
                  return (
                    <div key={tId}>
                      <div
                        className={`flex w-full items-center justify-between rounded-xl px-1.5 py-1 text-xs transition ${
                          isActive
                            ? isDarkUi
                              ? 'bg-white/14 font-semibold'
                              : 'bg-black/7 font-semibold'
                            : 'hover:bg-current/6'
                        }`}
                      >
                        <button
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onClick={() => {
                            if (tId !== themeId) {
                              setExpandedColorThemeId(null);
                              onChangeTheme(tId);
                            }
                          }}
                          className="min-w-0 flex-1 truncate px-1.5 py-1 text-left"
                        >
                          {m.themes[tId].shortName}
                        </button>
                        <button
                          type="button"
                          title={m.studio.threeColorSettings}
                          aria-label={m.studio.threeColorSettings}
                          aria-expanded={colorOpen}
                          onClick={() => {
                            if (!isActive) {
                              setExpandedColorThemeId(null);
                              onChangeTheme(tId);
                            } else if (onChangeThemeColors) {
                              setExpandedColorThemeId((cur) => (cur === tId ? null : tId));
                            }
                          }}
                          className={`flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 transition ${
                            colorOpen
                              ? isDarkUi
                                ? 'bg-white/18 ring-1 ring-white/25'
                                : 'bg-black/10 ring-1 ring-black/15'
                              : isActive
                                ? isDarkUi
                                  ? 'hover:bg-white/14'
                                  : 'hover:bg-black/8'
                                : ''
                          }`}
                        >
                          {dots.map((hex, dotIdx) => (
                            <span
                              key={dotIdx}
                              className={`h-2.5 w-2.5 rounded-full ring-1 ${
                                isDarkUi ? 'ring-white/25' : 'ring-black/18'
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </button>
                      </div>

                      {colorOpen && onChangeThemeColors && (
                        <div
                          className={`mx-1 my-1 rounded-xl border p-2 ${
                            isDarkUi
                              ? 'border-white/10 bg-white/[0.04]'
                              : 'border-black/8 bg-black/[0.025]'
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-[10px] font-semibold tracking-wider uppercase opacity-55">
                              {m.studio.threeColorSettings}
                            </span>
                            {hasOverride && (
                              <button
                                type="button"
                                onClick={() => onChangeThemeColors(tId, undefined)}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium opacity-70 hover:bg-current/10 hover:opacity-100"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                {m.common.reset}
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-1">
                            {THEME_COLOR_SLOTS.map((slot) => {
                              const selected = activeColorSlot === slot.index;
                              const curHex = dots[slot.index];
                              return (
                                <button
                                  key={slot.key}
                                  type="button"
                                  onClick={() => setActiveColorSlot(slot.index)}
                                  className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-1.5 text-[10px] transition ${
                                    selected
                                      ? isDarkUi
                                        ? 'bg-white/16 font-semibold text-white'
                                        : 'bg-white font-semibold text-neutral-950 shadow-xs ring-1 ring-black/10'
                                      : 'opacity-75 hover:bg-current/6 hover:opacity-100'
                                  }`}
                                >
                                  <span
                                    className={`h-3.5 w-3.5 rounded-full ring-1 ${
                                      isDarkUi ? 'ring-white/25' : 'ring-black/20'
                                    }`}
                                    style={{ backgroundColor: curHex }}
                                  />
                                  <span>{m.colorSlots[slot.key]}</span>
                                </button>
                              );
                            })}
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              {THEME_COLOR_SWATCH_PRESETS[tId][activeColorSlot].map(
                                (presetHex) => {
                                  const isPicked =
                                    dots[activeColorSlot].toLowerCase() ===
                                    presetHex.toLowerCase();
                                  return (
                                    <button
                                      key={presetHex}
                                      type="button"
                                      title={`${m.colorSlots[THEME_COLOR_SLOTS[activeColorSlot].key]}: ${presetHex}`}
                                      onClick={() => {
                                        const next: ThemeColorTriplet = [
                                          dots[0],
                                          dots[1],
                                          dots[2],
                                        ];
                                        next[activeColorSlot] = presetHex;
                                        onChangeThemeColors(tId, next);
                                      }}
                                      className={`h-5 w-5 rounded-full transition hover:scale-110 ${
                                        isPicked
                                          ? 'ring-2 ring-blue-500 ring-offset-1'
                                          : isDarkUi
                                            ? 'ring-1 ring-white/25'
                                            : 'ring-1 ring-black/20'
                                      }`}
                                      style={{ backgroundColor: presetHex }}
                                    />
                                  );
                                }
                              )}
                            </div>

                            <label
                              title={m.studio.pickCustomColor}
                              className={`relative flex h-5 cursor-pointer items-center gap-1 rounded-full border px-1.5 font-mono text-[9px] ${
                                isDarkUi
                                  ? 'border-white/20 bg-white/10'
                                  : 'border-black/12 bg-white'
                              }`}
                            >
                              <span>{dots[activeColorSlot].toUpperCase()}</span>
                              <input
                                type="color"
                                value={dots[activeColorSlot]}
                                onChange={(e) => {
                                  const next: ThemeColorTriplet = [dots[0], dots[1], dots[2]];
                                  next[activeColorSlot] = e.target.value;
                                  onChangeThemeColors(tId, next);
                                }}
                                className="absolute inset-0 cursor-pointer opacity-0"
                              />
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {onChangeSectionAxis && (
          <div
            role="radiogroup"
            aria-label={m.deconstruct.sectionAxis}
            className={`inline-flex items-center gap-0.5 rounded-full p-0.5 text-xs ${glassPill}`}
          >
            {SECTION_AXIS_IDS.map((axisId) => (
              <button
                key={axisId}
                type="button"
                role="radio"
                aria-checked={sectionAxis === axisId}
                data-section-axis={axisId}
                disabled={reloading}
                onClick={() => axisId !== sectionAxis && onChangeSectionAxis(axisId)}
                className={`rounded-full px-3 py-1 font-medium transition disabled:opacity-60 ${
                  sectionAxis === axisId
                    ? isDarkUi
                      ? 'bg-white text-neutral-950'
                      : 'bg-neutral-950 text-white'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                {axisId === 'vertical'
                  ? m.deconstruct.axisVertical
                  : axisId === 'roads'
                    ? m.deconstruct.axisRoads
                    : m.deconstruct.axisHeights}
              </button>
            ))}
          </div>
        )}
      </div>

      {layout !== 'unfold' && layout !== 'lightbox' && exportStep === 0 && (
        <div
          className={`pointer-events-auto hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-xs transition-all md:inline-flex ${glassPill} ${
            focusedLayer || layout === 'fan' ? 'opacity-100' : 'opacity-85'
          }`}
        >
          {(() => {
            if (layout === 'fan') {
              const openPlate =
                (hoveredLayer ? plates.find((p) => p.id === hoveredLayer) : null) ??
                plates[Math.max(0, Math.min(plates.length - 1, bookPageIdx))];
              return (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="book-prev-page"
                    title={m.deconstruct.bookPrevPage}
                    onClick={onBookPrevPage}
                    className="rounded-full p-1 opacity-75 transition hover:bg-current/10 hover:opacity-100"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  {openPlate && (
                    <span className="inline-flex items-center gap-1.5 px-1">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: openPlate.dotColor }}
                      />
                      <span className="font-mono text-[10px] opacity-55">{openPlate.index}</span>
                      <span className="font-semibold">{m.strata[openPlate.id].name}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    data-testid="book-next-page"
                    title={m.deconstruct.bookNextPage}
                    onClick={onBookNextPage}
                    className="rounded-full p-1 opacity-75 transition hover:bg-current/10 hover:opacity-100"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <span className="mx-0.5 h-3.5 w-px bg-current opacity-15" />
                  <button
                    type="button"
                    data-testid="book-auto-flip"
                    onClick={onToggleBookAutoFlip}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      bookAutoFlip
                        ? 'bg-emerald-500 text-white'
                        : 'bg-current/8 hover:bg-current/15'
                    }`}
                  >
                    {bookAutoFlip ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    <span>
                      {bookAutoFlip ? m.deconstruct.bookStopFlip : m.deconstruct.bookAutoFlip}
                    </span>
                  </button>
                </div>
              );
            }
            const activePlate = focusedLayer
              ? plates.find((p) => p.id === focusedLayer)
              : null;
            if (!activePlate) {
              if (layout === 'diorama' || layout === 'slab') {
                return (
                  <>
                    {layout === 'slab' ? (
                      <Landmark className="h-3.5 w-3.5 opacity-75" />
                    ) : (
                      <Mountain className="h-3.5 w-3.5 opacity-75" />
                    )}
                    <span className="font-semibold" data-testid="diorama-terrain-pill">
                      {demLoading
                        ? m.deconstruct.dioramaLoadingDem
                        : demData
                          ? fmt(m.deconstruct.dioramaTerrainBadge, {
                              kind: getTerrainKindLabel(demData.terrainKind),
                              min: demData.minMeters,
                              max: demData.maxMeters,
                            })
                          : layout === 'slab'
                            ? m.deconstruct.effectSlabName
                            : m.deconstruct.effectDioramaName}
                    </span>
                  </>
                );
              }
              return <span>{m.deconstruct.hoverHint}</span>;
            }
            return (
              <>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: activePlate.dotColor }}
                />
                <span className="font-mono text-[10px] opacity-55">{activePlate.index}</span>
                <span className="font-semibold">{m.strata[activePlate.id].name}</span>
                <span className="opacity-45">·</span>
                <span className="opacity-75">{m.strata[activePlate.id].description}</span>
              </>
            );
          })()}
        </div>
      )}

      <div className="pointer-events-auto flex items-center gap-2">
        {onCopyShareLink && shareUrl && exportStep === 0 && (
          <button
            type="button"
            data-testid="deconstruct-copy-link-btn"
            data-share-url={shareUrl}
            onClick={onCopyShareLink}
            title={copiedShare ? m.deconstruct.shareLinkCopied : m.deconstruct.copyShareLink}
            aria-label={copiedShare ? m.deconstruct.shareLinkCopied : m.deconstruct.copyShareLink}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition hover:scale-[1.02] ${
              copiedShare
                ? 'border border-emerald-500/45 bg-emerald-500/15 text-emerald-500 backdrop-blur-xl'
                : glassPill
            }`}
          >
            {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {copiedShare ? m.deconstruct.shareLinkCopied : m.deconstruct.copyShareLink}
            </span>
          </button>
        )}
        <LanguageSwitcher variant="pill" dark={isDarkUi} align="right" />
        <button
          type="button"
          onClick={onClose}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition hover:scale-[1.02] ${glassPill}`}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{m.deconstruct.mapView}</span>
        </button>
      </div>
    </div>
  );
}
