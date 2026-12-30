/**
 * [INPUT]: 依赖 lucide-react、@/lib/cities、@/lib/themes、@/lib/triptychPosterRenderer、@/lib/types 与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioTriptychControls，渲染多城三联挂画工坊的策展预设、三城与全球搜城选择器、纪念主标题、版式/比例尺/档位、3mm 出血开关、三城分享链接复制与 PNG/PDF 导出栏
 * [POS]: components/studio 的三联挂画工坊右侧受控面板子组件，由 StudioTriptychModal 挂载以保持主弹窗精简
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  Check,
  Crop,
  Download,
  FileText,
  Globe2,
  Link2,
  Loader2,
  Search,
  Sparkles,
  Type,
} from 'lucide-react';
import { CURATED_CITIES, getCityBySlug } from '@/lib/cities';
import { THEMES } from '@/lib/themes';
import {
  TRIPTYCH_PRESETS,
  TRIPTYCH_TIERS,
  type TriptychCitySlot,
  type TriptychLayout,
  type TriptychTier,
} from '@/lib/triptychPosterRenderer';
import type { ThemeId } from '@/lib/types';
import { useI18n } from '../I18nProvider';

export interface StudioTriptychControlsProps {
  isDarkUi: boolean;
  slugs: [string, string, string];
  customPlaces: [
    Omit<TriptychCitySlot, 'themeId'> | null,
    Omit<TriptychCitySlot, 'themeId'> | null,
    Omit<TriptychCitySlot, 'themeId'> | null,
  ];
  slots: [TriptychCitySlot, TriptychCitySlot, TriptychCitySlot];
  panelThemes: [ThemeId, ThemeId, ThemeId];
  seriesTitle: string;
  layout: TriptychLayout;
  equalScale: boolean;
  darkFrame: boolean;
  tier: TriptychTier;
  printMarks: boolean;
  exporting: 'png' | 'pdf' | null;
  exportProgress: { done: number; total: number } | null;
  shareUrl: string;
  copiedShare: boolean;
  onApplyPreset: (slugs: readonly [string, string, string]) => void;
  onSlotCityChange: (idx: 0 | 1 | 2, nextSlug: string) => void;
  onOpenSlotSearch: (idx: 0 | 1 | 2) => void;
  onSlotThemeChange: (idx: 0 | 1 | 2, nextTheme: ThemeId) => void;
  onUnifyThemes: () => void;
  onSeriesTitleChange: (val: string) => void;
  onLayoutChange: (next: TriptychLayout) => void;
  onToggleEqualScale: () => void;
  onToggleDarkFrame: () => void;
  onTierChange: (next: TriptychTier) => void;
  onTogglePrintMarks: () => void;
  onCopyShareLink: () => void;
  onExport: (format: 'png' | 'pdf') => void;
}

export function StudioTriptychControls({
  isDarkUi,
  slugs,
  customPlaces,
  slots,
  panelThemes,
  seriesTitle,
  layout,
  equalScale,
  darkFrame,
  tier,
  printMarks,
  exporting,
  exportProgress,
  shareUrl,
  copiedShare,
  onApplyPreset,
  onSlotCityChange,
  onOpenSlotSearch,
  onSlotThemeChange,
  onUnifyThemes,
  onSeriesTitleChange,
  onLayoutChange,
  onToggleEqualScale,
  onToggleDarkFrame,
  onTierChange,
  onTogglePrintMarks,
  onCopyShareLink,
  onExport,
}: StudioTriptychControlsProps) {
  const { m } = useI18n();

  const pillCls = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium transition ${
      active
        ? isDarkUi
          ? 'bg-white text-neutral-950'
          : 'bg-neutral-950 text-white'
        : 'border border-current/15 opacity-75 hover:opacity-100'
    }`;

  return (
    <div className="flex flex-col justify-between gap-4 lg:col-span-5">
      <div className="space-y-3.5">
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold opacity-75">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{m.studio.triptychPresetsLabel}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TRIPTYCH_PRESETS.map((preset) => {
              const active =
                !customPlaces[0] &&
                !customPlaces[1] &&
                !customPlaces[2] &&
                preset.slugs[0] === slugs[0] &&
                preset.slugs[1] === slugs[1] &&
                preset.slugs[2] === slugs[2];
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`triptych-preset-${preset.id}`}
                  onClick={() => onApplyPreset(preset.slugs)}
                  className={pillCls(active)}
                >
                  {m.studio.triptychPresetNames[preset.id]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold opacity-75">
              <Globe2 className="h-3.5 w-3.5" />
              <span>{m.studio.triptychCitiesLabel}</span>
            </span>
            <button
              type="button"
              data-testid="triptych-unify-themes-btn"
              onClick={onUnifyThemes}
              className="text-[11px] font-medium opacity-65 underline-offset-2 hover:underline hover:opacity-100"
            >
              {m.studio.triptychSyncTheme}
            </button>
          </div>
          {([0, 1, 2] as const).map((idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-1.5">
              <span className="col-span-1 font-mono text-[11px] font-semibold opacity-50">
                0{idx + 1}
              </span>
              <select
                aria-label={`Triptych city ${idx + 1}`}
                data-testid={`triptych-city-${idx}`}
                value={customPlaces[idx] ? '__custom__' : slugs[idx]}
                onChange={(e) => onSlotCityChange(idx, e.target.value)}
                className={`col-span-5 rounded-xl border px-2 py-1.5 text-xs font-medium focus:outline-none ${
                  isDarkUi
                    ? 'border-white/15 bg-[#1b202b] text-white'
                    : 'border-black/12 bg-neutral-50 text-neutral-900'
                }`}
              >
                {customPlaces[idx] ? (
                  <option value="__custom__">{customPlaces[idx]!.name}</option>
                ) : (
                  !getCityBySlug(slugs[idx]) && (
                    <option value={slugs[idx]}>{slots[idx].name}</option>
                  )
                )}
                {CURATED_CITIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-testid={`triptych-search-city-${idx}`}
                title={m.studio.triptychSearchAnyCity}
                aria-label={`${m.studio.triptychSearchAnyCity} ${idx + 1}`}
                onClick={() => onOpenSlotSearch(idx)}
                className={`col-span-1 flex h-8 items-center justify-center rounded-xl border transition ${
                  isDarkUi
                    ? 'border-white/15 bg-white/8 hover:bg-white/16'
                    : 'border-black/12 bg-neutral-50 hover:bg-black/8'
                }`}
              >
                <Search className="h-3.5 w-3.5" />
              </button>
              <select
                aria-label={`Triptych theme ${idx + 1}`}
                data-testid={`triptych-theme-${idx}`}
                value={panelThemes[idx]}
                onChange={(e) => onSlotThemeChange(idx, e.target.value as ThemeId)}
                className={`col-span-5 rounded-xl border px-2 py-1.5 text-xs font-medium focus:outline-none ${
                  isDarkUi
                    ? 'border-white/15 bg-[#1b202b] text-white'
                    : 'border-black/12 bg-neutral-50 text-neutral-900'
                }`}
              >
                {THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {m.themes[t.id].name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <label className="block space-y-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-75">
            <Type className="h-3.5 w-3.5" />
            <span>{m.studio.triptychSeriesTitleLabel}</span>
          </span>
          <input
            type="text"
            maxLength={48}
            data-testid="triptych-series-title-input"
            value={seriesTitle}
            onChange={(e) => onSeriesTitleChange(e.target.value)}
            placeholder={m.studio.triptychSeriesTitlePlaceholder}
            className={`w-full rounded-xl border px-3 py-1.5 text-xs focus:outline-none ${
              isDarkUi
                ? 'border-white/15 bg-[#1b202b] text-white placeholder:text-white/35'
                : 'border-black/12 bg-neutral-50 text-neutral-900 placeholder:text-neutral-400'
            }`}
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="triptych-layout-gallery"
            onClick={() => onLayoutChange('gallery')}
            className={pillCls(layout === 'gallery')}
          >
            {m.studio.triptychLayoutGallery}
          </button>
          <button
            type="button"
            data-testid="triptych-layout-panoramic"
            onClick={() => onLayoutChange('panoramic')}
            className={pillCls(layout === 'panoramic')}
          >
            {m.studio.triptychLayoutPanoramic}
          </button>
          <button
            type="button"
            data-testid="triptych-scale-toggle"
            onClick={onToggleEqualScale}
            className={pillCls(equalScale)}
          >
            {m.studio.triptychEqualScale}
          </button>
          <button
            type="button"
            data-testid="triptych-frame-toggle"
            onClick={onToggleDarkFrame}
            className={pillCls(darkFrame)}
          >
            {darkFrame ? m.studio.ribbonDarkMat : m.studio.ribbonLightMat}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {TRIPTYCH_TIERS.map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`triptych-tier-${t.id}`}
              onClick={() => onTierChange(t.id)}
              className={`rounded-xl border px-2.5 py-2 text-left transition ${
                tier === t.id
                  ? isDarkUi
                    ? 'border-white bg-white/12'
                    : 'border-neutral-950 bg-neutral-950/6'
                  : 'border-current/12 opacity-70 hover:opacity-100'
              }`}
            >
              <div className="text-xs font-bold">{t.id.toUpperCase()}</div>
              <div className="font-mono text-[10px] opacity-65">{t.sublabel}</div>
            </button>
          ))}
        </div>

        <button
          type="button"
          data-testid="triptych-print-marks-toggle"
          aria-pressed={printMarks}
          onClick={onTogglePrintMarks}
          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-medium transition ${
            printMarks
              ? isDarkUi
                ? 'border-white bg-white/12'
                : 'border-neutral-950 bg-neutral-950/6'
              : 'border-current/12 opacity-75 hover:opacity-100'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Crop className="h-3.5 w-3.5" />
            <span>{m.export.svgPrintMarksLabel}</span>
          </span>
          <span className="rounded-full bg-current/12 px-2 py-0.5 text-[10px] font-semibold">
            {printMarks ? '3mm ON' : 'OFF'}
          </span>
        </button>
      </div>

      <div className="space-y-2 pt-1">
        <button
          type="button"
          data-testid="triptych-copy-link-btn"
          data-share-url={shareUrl}
          disabled={exporting !== null}
          onClick={onCopyShareLink}
          className={`flex w-full items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${
            copiedShare
              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
              : 'border-current/20 hover:bg-current/8'
          }`}
        >
          {copiedShare ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Link2 className="h-3.5 w-3.5" />
          )}
          <span>
            {copiedShare ? m.studio.triptychShareCopied : m.studio.triptychCopyLinkBtn}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="triptych-download-png-btn"
            disabled={exporting !== null}
            onClick={() => onExport('png')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${
              isDarkUi
                ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                : 'bg-neutral-950 text-white hover:bg-neutral-800'
            }`}
          >
            {exporting === 'png' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {exporting === 'png' && exportProgress
                ? `${exportProgress.done}/${exportProgress.total} · ${tier.toUpperCase()}`
                : m.studio.triptychDownloadPng}
            </span>
          </button>
          <button
            type="button"
            data-testid="triptych-download-pdf-btn"
            disabled={exporting !== null}
            onClick={() => onExport('pdf')}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-current/20 px-4 py-2.5 text-xs font-semibold transition hover:bg-current/8 disabled:opacity-50"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
            <span>
              {exporting === 'pdf' && exportProgress
                ? `${exportProgress.done}/${exportProgress.total} · PDF`
                : m.export.btnDownloadPdf}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
