/**
 * [INPUT]: 依赖 lucide-react、@/lib/cities、@/lib/themes、@/lib/types 与 ../I18nProvider
 * [OUTPUT]: 对外提供 CompareMode 与 StudioCompareBar，渲染分屏卷帘顶部模式切换、主题互换、全球双城选择/搜索/右侧微调、比例尺胶囊、分享链接复制与导出按钮
 * [POS]: components/studio 的分屏对比顶栏控件子组件，由 StudioCompareOverlay 消费以收敛主覆层体积
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  ArrowLeftRight,
  Check,
  Columns3,
  Download,
  Globe2,
  History,
  Layers2,
  Link2,
  Moon,
  Move,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { CURATED_CITIES } from '@/lib/cities';
import { THEMES } from '@/lib/themes';
import type { CompareMode, ThemeId } from '@/lib/types';
import { useI18n } from '../I18nProvider';

export type { CompareMode };

export interface StudioCompareBarProps {
  compareMode: CompareMode;
  isDarkUi: boolean;
  barGlass: string;
  leftThemeId: ThemeId;
  rightThemeId: ThemeId;
  customRightCityName: string | null;
  rightCitySlug: string;
  rightPanMode: boolean;
  hasRightCenterOverride: boolean;
  groundSpanLabel: string;
  shareUrl: string;
  copiedShare: boolean;
  onChangeMode: (mode: CompareMode) => void;
  onChangeRightTheme: (next: ThemeId) => void;
  onSwapThemes: () => void;
  onSelectCuratedRightCity: (slug: string) => void;
  onOpenRightCitySearch: () => void;
  onToggleRightPanMode: () => void;
  onRecenterRightCity: () => void;
  onCopyShareLink: () => void;
  onOpenTriptych?: () => void;
  onOpenExportModal: () => void;
  onClose: () => void;
}

export function StudioCompareBar({
  compareMode,
  isDarkUi,
  barGlass,
  rightThemeId,
  customRightCityName,
  rightCitySlug,
  rightPanMode,
  hasRightCenterOverride,
  groundSpanLabel,
  shareUrl,
  copiedShare,
  onChangeMode,
  onChangeRightTheme,
  onSwapThemes,
  onSelectCuratedRightCity,
  onOpenRightCitySearch,
  onToggleRightPanMode,
  onRecenterRightCity,
  onCopyShareLink,
  onOpenTriptych,
  onOpenExportModal,
  onClose,
}: StudioCompareBarProps) {
  const { m } = useI18n();

  return (
    <div
      data-testid="compare-mode-bar"
      className={`pointer-events-auto fixed top-4 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-2xl px-2.5 py-1.5 ${barGlass}`}
    >
      <div className="flex items-center gap-1">
        {(
          [
            { id: 'theme', label: m.studio.compareDualTheme, icon: Layers2 },
            { id: 'daynight', label: m.studio.compareDayNight, icon: Moon },
            { id: 'growth', label: m.studio.compareGrowth, icon: History },
            { id: 'cities', label: m.studio.compareDualCity, icon: Globe2 },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = compareMode === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`compare-mode-${id}`}
              onClick={() => onChangeMode(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
                active
                  ? isDarkUi
                    ? 'bg-white text-neutral-950'
                    : 'bg-neutral-950 text-white'
                  : isDarkUi
                    ? 'text-white/75 hover:bg-white/10 hover:text-white'
                    : 'text-neutral-700 hover:bg-black/6 hover:text-neutral-950'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {compareMode === 'theme' && (
        <>
          <div className="mx-0.5 h-5 w-px bg-current opacity-15" />
          <label className="sr-only" htmlFor="compare-right-theme-select">
            {m.studio.compareRightTheme}
          </label>
          <select
            id="compare-right-theme-select"
            data-testid="compare-right-theme-select"
            value={rightThemeId}
            onChange={(e) => onChangeRightTheme(e.target.value as ThemeId)}
            className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold focus:outline-none ${
              isDarkUi
                ? 'border-white/15 bg-[#1b202b] text-white'
                : 'border-black/10 bg-neutral-100 text-neutral-900'
            }`}
          >
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {m.themes[t.id].name}
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="compare-swap-btn"
            title={m.studio.compareSwap}
            aria-label={m.studio.compareSwap}
            onClick={onSwapThemes}
            className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${
              isDarkUi ? 'hover:bg-white/12' : 'hover:bg-black/8'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      {compareMode === 'cities' && (
        <>
          <div className="mx-0.5 h-5 w-px bg-current opacity-15" />
          <label className="sr-only" htmlFor="compare-right-city-select">
            {m.studio.compareRightCity}
          </label>
          <select
            id="compare-right-city-select"
            data-testid="compare-right-city-select"
            value={customRightCityName ? '__custom__' : rightCitySlug}
            onChange={(e) => {
              if (e.target.value !== '__custom__') onSelectCuratedRightCity(e.target.value);
            }}
            className={`max-w-[140px] rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold focus:outline-none ${
              isDarkUi
                ? 'border-white/15 bg-[#1b202b] text-white'
                : 'border-black/10 bg-neutral-100 text-neutral-900'
            }`}
          >
            {customRightCityName && (
              <option value="__custom__">{customRightCityName}</option>
            )}
            {CURATED_CITIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            data-testid="compare-search-right-city-btn"
            title={m.studio.compareSearchCity}
            aria-label={m.studio.compareSearchCity}
            onClick={onOpenRightCitySearch}
            className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${
              isDarkUi ? 'hover:bg-white/12' : 'hover:bg-black/8'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="compare-right-pan-toggle"
            title={m.studio.comparePanRight}
            aria-label={m.studio.comparePanRight}
            aria-pressed={rightPanMode}
            onClick={onToggleRightPanMode}
            className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${
              rightPanMode
                ? isDarkUi
                  ? 'bg-white text-neutral-950'
                  : 'bg-neutral-950 text-white'
                : isDarkUi
                  ? 'hover:bg-white/12'
                  : 'hover:bg-black/8'
            }`}
          >
            <Move className="h-3.5 w-3.5" />
          </button>
          {hasRightCenterOverride && (
            <button
              type="button"
              data-testid="compare-recenter-right-btn"
              title={m.studio.compareRecenterRight}
              aria-label={m.studio.compareRecenterRight}
              onClick={onRecenterRightCity}
              className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${
                isDarkUi ? 'hover:bg-white/12' : 'hover:bg-black/8'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <span
            data-testid="compare-scale-badge"
            className={`hidden rounded-lg px-2 py-1 font-mono text-[10px] font-semibold sm:inline-block ${
              isDarkUi ? 'bg-white/10 text-white/80' : 'bg-black/6 text-neutral-700'
            }`}
          >
            1:1 · ⌀ {groundSpanLabel}
          </span>
        </>
      )}

      <div className="mx-0.5 h-5 w-px bg-current opacity-15" />

      {onOpenTriptych && (
        <button
          type="button"
          data-testid="compare-open-triptych-btn"
          onClick={onOpenTriptych}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
            isDarkUi
              ? 'border-white/15 bg-white/8 text-white hover:bg-white/16'
              : 'border-black/12 bg-black/[0.04] text-neutral-900 hover:bg-black/[0.08]'
          }`}
        >
          <Columns3 className="h-3.5 w-3.5" />
          <span>{m.studio.triptychShortBtn}</span>
        </button>
      )}

      <button
        type="button"
        data-testid="compare-copy-link-btn"
        data-share-url={shareUrl}
        onClick={onCopyShareLink}
        title={copiedShare ? m.studio.compareShareCopied : m.studio.compareCopyLinkBtn}
        aria-label={copiedShare ? m.studio.compareShareCopied : m.studio.compareCopyLinkBtn}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
          copiedShare
            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-500'
            : isDarkUi
              ? 'border-white/15 bg-white/8 text-white hover:bg-white/16'
              : 'border-black/12 bg-black/[0.04] text-neutral-900 hover:bg-black/[0.08]'
        }`}
      >
        {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
        <span className="hidden md:inline">
          {copiedShare ? m.studio.compareShareCopied : m.studio.compareCopyLinkBtn}
        </span>
      </button>

      <button
        type="button"
        data-testid="compare-export-btn"
        onClick={onOpenExportModal}
        className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition ${
          isDarkUi
            ? 'bg-white text-neutral-950 hover:bg-neutral-200'
            : 'bg-neutral-950 text-white hover:bg-neutral-800'
        }`}
      >
        <Download className="h-3.5 w-3.5" />
        <span>{m.studio.compareExportBtn}</span>
      </button>

      <button
        type="button"
        data-testid="compare-close-btn"
        onClick={onClose}
        title={m.common.close}
        aria-label={m.common.close}
        className={`flex h-7 w-7 items-center justify-center rounded-xl transition ${
          isDarkUi ? 'hover:bg-white/12' : 'hover:bg-black/8'
        }`}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
