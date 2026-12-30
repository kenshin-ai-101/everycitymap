/**
 * [INPUT]: 依赖 react、lucide-react、@/lib/themes、@/lib/types、../ThemeSwatch 与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioThemePanel，渲染 16 套主题分类列表、随机主题、联展与 JSON 入口及按需展开三色自定义抽屉
 * [POS]: components/studio 的视觉风格侧边栏面板，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useState } from 'react';
import { Code2, Columns3, Grid2X2, RotateCcw, Shuffle, X } from 'lucide-react';
import {
  THEME_COLOR_SLOTS,
  THEME_COLOR_SWATCH_PRESETS,
  THEMES,
  getEffectiveThemeColors,
} from '@/lib/themes';
import type {
  ThemeCategory,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import { ThemeSwatch } from '../ThemeSwatch';

const CATEGORIES: ThemeCategory[] = [
  'EDITORIAL & PRINT',
  'ARTISTIC',
  'TRANSIT & ARCHITECTURAL',
];

export interface StudioThemePanelProps {
  themeId: ThemeId;
  isDarkUi: boolean;
  themeColorOverrides: ThemeColorOverrides;
  expandedColorThemeId: ThemeId | null;
  onSetExpandedColorThemeId: (next: ThemeId | null | ((cur: ThemeId | null) => ThemeId | null)) => void;
  onSelectTheme: (next: ThemeId) => void;
  onChangeThemeColors: (tId: ThemeId, colors?: ThemeColorTriplet) => void;
  onOpenContactSheet: () => void;
  onOpenTriptych: () => void;
  onOpenThemeJson: () => void;
  onClose: () => void;
}

export function StudioThemePanel({
  themeId,
  isDarkUi,
  themeColorOverrides,
  expandedColorThemeId,
  onSetExpandedColorThemeId,
  onSelectTheme,
  onChangeThemeColors,
  onOpenContactSheet,
  onOpenTriptych,
  onOpenThemeJson,
  onClose,
}: StudioThemePanelProps) {
  const { m } = useI18n();
  const [activeSlot, setActiveSlot] = useState<0 | 1 | 2>(0);

  return (
    <div>
      <div
        className={`sticky -top-4 z-10 -mx-4 -mt-4 mb-3 flex items-center justify-between border-b px-4 pt-4 pb-2.5 backdrop-blur-xl ${
          isDarkUi ? 'border-white/10 bg-[#12161f]/95' : 'border-black/6 bg-white/95'
        }`}
      >
        <h2 className="text-sm font-semibold">{m.studio.themeTitle}</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="shuffle-theme-btn"
            title={m.studio.shuffleTheme}
            onClick={() => {
              const others = THEMES.filter((t) => t.id !== themeId);
              const picked = others[Math.floor(Math.random() * others.length)];
              if (picked) {
                onSelectTheme(picked.id);
                onSetExpandedColorThemeId(null);
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium opacity-70 transition hover:bg-current/10 hover:opacity-100"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>{m.studio.shuffleTheme}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mb-3 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="open-contact-sheet-btn"
            onClick={onOpenContactSheet}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              isDarkUi
                ? 'border-white/14 bg-white/[0.06] hover:bg-white/14'
                : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
            }`}
          >
            <Grid2X2 className="h-3.5 w-3.5 opacity-80" />
            <span className="truncate">{m.studio.compareThemes}</span>
          </button>
          <button
            type="button"
            data-testid="open-theme-json-btn"
            onClick={onOpenThemeJson}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              isDarkUi
                ? 'border-white/14 bg-white/[0.06] hover:bg-white/14'
                : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5 opacity-80" />
            <span className="truncate">{m.studio.themeJson}</span>
          </button>
        </div>
        <button
          type="button"
          data-testid="open-triptych-btn"
          onClick={onOpenTriptych}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
            isDarkUi
              ? 'border-white/14 bg-white/[0.06] hover:bg-white/14'
              : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
          }`}
        >
          <Columns3 className="h-3.5 w-3.5 opacity-80" />
          <span className="truncate">{m.studio.triptychEntryBtn}</span>
        </button>
      </div>

      <div className="space-y-4">
        {CATEGORIES.map((cat) => (
          <div key={cat}>
            <div className="mb-1.5 px-1 text-[10px] font-semibold tracking-widest opacity-50">
              {m.themeCategories[cat]}
            </div>
            <div className="space-y-1">
              {THEMES.filter((t) => t.category === cat).map((t) => {
                const active = t.id === themeId;
                const colorOpen = active && expandedColorThemeId === t.id;
                const dots = getEffectiveThemeColors(t.id, themeColorOverrides[t.id]);
                const hasOverride = Boolean(themeColorOverrides[t.id]);
                return (
                  <div key={t.id}>
                    <div
                      className={`flex w-full items-center gap-1 rounded-xl px-1.5 py-1 transition ${
                        active
                          ? isDarkUi
                            ? 'bg-white/14'
                            : 'bg-black/7'
                          : 'hover:bg-current/5'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTheme(t.id);
                          if (t.id !== themeId) onSetExpandedColorThemeId(null);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2.5 px-1 py-1 text-left"
                      >
                        <ThemeSwatch themeId={t.id} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold leading-tight">
                            {m.themes[t.id].name}
                          </div>
                          <div className="truncate text-[11px] opacity-60">
                            {m.themes[t.id].subtitle}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid={active ? 'toggle-color-settings' : undefined}
                        title={m.studio.threeColorSettings}
                        aria-label={m.studio.threeColorSettings}
                        aria-expanded={colorOpen}
                        onClick={() => {
                          if (!active) {
                            onSelectTheme(t.id);
                            onSetExpandedColorThemeId(null);
                          } else {
                            onSetExpandedColorThemeId((cur) => (cur === t.id ? null : t.id));
                          }
                        }}
                        className={`flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 transition ${
                          colorOpen
                            ? isDarkUi
                              ? 'bg-white/18 ring-1 ring-white/25'
                              : 'bg-black/10 ring-1 ring-black/15'
                            : active
                              ? isDarkUi
                                ? 'hover:bg-white/14'
                                : 'hover:bg-black/8'
                              : ''
                        }`}
                      >
                        {dots.map((hex, dIdx) => (
                          <span
                            key={dIdx}
                            className={`h-2.5 w-2.5 rounded-full ring-1 ${
                              isDarkUi ? 'ring-white/25' : 'ring-black/18'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </button>
                    </div>

                    {colorOpen && (
                      <div
                        className={`mx-1 my-1.5 rounded-xl border p-2 ${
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
                              onClick={() => onChangeThemeColors(t.id, undefined)}
                              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium opacity-70 hover:bg-current/10 hover:opacity-100"
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                              {m.common.reset}
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {THEME_COLOR_SLOTS.map((slot) => {
                            const selected = activeSlot === slot.index;
                            return (
                              <button
                                key={slot.key}
                                type="button"
                                onClick={() => setActiveSlot(slot.index)}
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
                                  style={{ backgroundColor: dots[slot.index] }}
                                />
                                <span>{m.colorSlots[slot.key]}</span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            {THEME_COLOR_SWATCH_PRESETS[t.id][activeSlot].map((presetHex) => {
                              const isPicked =
                                dots[activeSlot].toLowerCase() === presetHex.toLowerCase();
                              return (
                                <button
                                  key={presetHex}
                                  type="button"
                                  title={`${m.colorSlots[THEME_COLOR_SLOTS[activeSlot].key]}: ${presetHex}`}
                                  onClick={() => {
                                    const next: ThemeColorTriplet = [dots[0], dots[1], dots[2]];
                                    next[activeSlot] = presetHex;
                                    onChangeThemeColors(t.id, next);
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
                            })}
                          </div>
                          <label
                            title={m.studio.pickCustomColor}
                            className={`relative flex h-5 cursor-pointer items-center rounded-full border px-1.5 font-mono text-[9px] ${
                              isDarkUi
                                ? 'border-white/20 bg-white/10'
                                : 'border-black/12 bg-white'
                            }`}
                          >
                            <span>{dots[activeSlot].toUpperCase()}</span>
                            <input
                              type="color"
                              value={dots[activeSlot]}
                              onChange={(e) => {
                                const next: ThemeColorTriplet = [dots[0], dots[1], dots[2]];
                                next[activeSlot] = e.target.value;
                                onChangeThemeColors(t.id, next);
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
        ))}
      </div>
    </div>
  );
}
