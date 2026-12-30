/**
 * [INPUT]: 依赖 react、lucide-react、./I18nProvider、@/lib/holidayFrames、@/lib/mapScale、@/lib/posterTypography 与 @/lib/types
 * [OUTPUT]: 对外提供 ExportFormatPopover（画幅/预设及自定义物理打印尺寸/标题礼物浮层）、ExportHolidayPopover（节日画框浮层）、ExportStep1Toolbar 与 FlatCropTitleOverlay
 * [POS]: components 的 Step 1 共享导出浮层与工具条，被 ExportStudioOverlay 与 deconstruct/DeconstructExportOverlay 共同复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { ReactNode } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Frame,
  Gift,
  Monitor,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  TreePine,
  X,
} from 'lucide-react';
import {
  GIFT_MARK_OPTIONS,
  GIFT_NOTE_PRESETS,
  HOLIDAY_GREETING_PRESETS,
  HOLIDAY_THEMES,
  HOLIDAY_THEME_LIST,
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import type { PhysicalPrintUnit } from '@/lib/mapScale';
import { getPosterFontFamily } from '@/lib/posterTypography';
import type {
  ExportCategory,
  ExportPreset,
  PosterFontStyle,
} from '@/lib/types';
import { useI18n } from './I18nProvider';

export interface ExportFormatPopoverProps {
  listboxId: string;
  coordinatesFormatted: string;
  sizeDropdownOpen: boolean;
  onSetSizeDropdownOpen: (v: boolean | ((cur: boolean) => boolean)) => void;
  titleEditorOpen: boolean;
  onSetTitleEditorOpen: (v: boolean | ((cur: boolean) => boolean)) => void;
  exportCategory: ExportCategory;
  onChangeCategory: (cat: ExportCategory) => void;
  categoryPresets: ExportPreset[];
  activePreset: ExportPreset;
  onSelectPreset: (id: string) => void;
  swapOrient: boolean;
  onToggleSwapOrient: () => void;
  showCityName: boolean;
  onToggleShowCityName: () => void;
  posterTitle: string;
  onChangePosterTitle: (v: string) => void;
  posterSubtitle: string;
  onChangePosterSubtitle: (v: string) => void;
  showPosterCoords: boolean;
  onToggleShowPosterCoords: () => void;
  giftMark: GiftMarkId;
  onChangeGiftMark: (mark: GiftMarkId) => void;
  /** 可选自定义物理打印尺寸（仅 Print 标签可见，支持英寸 in / 厘米 cm 300 DPI 换算） */
  customPrintSize?: {
    enabled: boolean;
    width: number;
    height: number;
    unit: PhysicalPrintUnit;
    onToggle: (nextEnabled: boolean) => void;
    onChange: (next: { width: number; height: number; unit: PhysicalPrintUnit }) => void;
  };
  /** 平面专用（渐隐/字体）或 3D 专用（图层标注开关）的附加排版控件 */
  extraTitleControls?: ReactNode;
  showOverlaySummary?: boolean;
  onClose: () => void;
}

export function ExportFormatPopover({
  listboxId,
  coordinatesFormatted,
  sizeDropdownOpen,
  onSetSizeDropdownOpen,
  titleEditorOpen,
  onSetTitleEditorOpen,
  exportCategory,
  onChangeCategory,
  categoryPresets,
  activePreset,
  onSelectPreset,
  swapOrient,
  onToggleSwapOrient,
  showCityName,
  onToggleShowCityName,
  posterTitle,
  onChangePosterTitle,
  posterSubtitle,
  onChangePosterSubtitle,
  showPosterCoords,
  onToggleShowPosterCoords,
  giftMark,
  onChangeGiftMark,
  customPrintSize,
  extraTitleControls,
  showOverlaySummary = false,
  onClose,
}: ExportFormatPopoverProps) {
  const { m, fmt } = useI18n();

  return (
    <div className="mb-3 w-[368px] max-w-[calc(100vw-2rem)] rounded-2xl border border-black/10 bg-white/98 p-3.5 text-neutral-900 shadow-2xl backdrop-blur-xl">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <SlidersHorizontal className="h-3.5 w-3.5 opacity-70" />
          {m.export.formatSizeTitle}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-neutral-950 px-3 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800"
        >
          {m.common.done}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 text-xs">
        {(
          [
            ['social', m.export.social, Share2],
            ['print', m.export.print, Frame],
            ['wallpaper', m.export.wallpaper, Monitor],
          ] as const
        ).map(([catId, catLabel, Icon]) => (
          <button
            key={catId}
            type="button"
            role="tab"
            aria-selected={exportCategory === catId}
            onClick={() => {
              onChangeCategory(catId);
              onSetSizeDropdownOpen(false);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition ${
              exportCategory === catId
                ? 'bg-neutral-950 text-white shadow-xs'
                : 'text-neutral-600 hover:text-neutral-950'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{catLabel}</span>
          </button>
        ))}
      </div>

      <div className="relative mt-2.5 flex items-center gap-1.5">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={sizeDropdownOpen}
          aria-controls={listboxId}
          aria-label={m.export.outputSizeAria}
          onClick={() => onSetSizeDropdownOpen((v) => !v)}
          className="flex flex-1 items-center justify-between gap-2 truncate rounded-xl border border-black/14 bg-white px-3 py-2 text-left text-xs font-medium text-neutral-900 transition hover:border-black/28"
        >
          <span className="truncate">
            {activePreset.name} · {activePreset.subtitle}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 opacity-55 transition-transform ${
              sizeDropdownOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {activePreset.width !== activePreset.height && (
          <button
            type="button"
            onClick={onToggleSwapOrient}
            title={m.export.swapOrientation}
            aria-label={m.export.swapOrientation}
            className={`rounded-xl border p-2 transition ${
              swapOrient
                ? 'border-neutral-950 bg-neutral-950 text-white'
                : 'border-black/14 text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        )}

        {sizeDropdownOpen && (
          <div
            id={listboxId}
            role="listbox"
            className="absolute bottom-full left-0 right-0 z-50 mb-1.5 max-h-[260px] overflow-y-auto rounded-xl border border-black/12 bg-white p-1 shadow-2xl"
          >
            {categoryPresets.map((p) => {
              const isPicked = !customPrintSize?.enabled && p.id === activePreset.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={isPicked}
                  onClick={() => {
                    customPrintSize?.onToggle(false);
                    onSelectPreset(p.id);
                    onSetSizeDropdownOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    isPicked
                      ? 'bg-neutral-100 font-semibold text-neutral-950'
                      : 'text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  <span className="truncate">
                    <span className="font-medium text-neutral-950">{p.name}</span>{' '}
                    <span className="text-neutral-500">· {p.subtitle}</span>
                  </span>
                  {isPicked && <Check className="h-3.5 w-3.5 shrink-0 text-neutral-950" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {exportCategory === 'print' && customPrintSize && (
        <div className="mt-2 rounded-xl border border-black/10 bg-neutral-50/85 px-2.5 py-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-neutral-700">{m.export.customPhysicalSize}</span>
            <button
              type="button"
              role="switch"
              data-testid="custom-print-size-toggle"
              aria-checked={customPrintSize.enabled}
              onClick={() => customPrintSize.onToggle(!customPrintSize.enabled)}
              className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                customPrintSize.enabled ? 'bg-neutral-950' : 'bg-neutral-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                  customPrintSize.enabled ? 'translate-x-[15px]' : 'translate-x-[2px]'
                }`}
              />
            </button>
          </div>
          {customPrintSize.enabled && (
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type="number"
                data-testid="custom-print-width"
                min={customPrintSize.unit === 'in' ? 4 : 10}
                max={customPrintSize.unit === 'in' ? 36 : 90}
                step={0.5}
                value={customPrintSize.width}
                onChange={(e) =>
                  customPrintSize.onChange({
                    ...customPrintSize,
                    width: Number(e.target.value) || (customPrintSize.unit === 'in' ? 16 : 50),
                  })
                }
                aria-label="Width"
                className="w-16 rounded-lg border border-black/14 bg-white px-2 py-1 font-mono text-xs text-neutral-900"
              />
              <span className="text-neutral-400">×</span>
              <input
                type="number"
                data-testid="custom-print-height"
                min={customPrintSize.unit === 'in' ? 4 : 10}
                max={customPrintSize.unit === 'in' ? 36 : 90}
                step={0.5}
                value={customPrintSize.height}
                onChange={(e) =>
                  customPrintSize.onChange({
                    ...customPrintSize,
                    height: Number(e.target.value) || (customPrintSize.unit === 'in' ? 20 : 70),
                  })
                }
                aria-label="Height"
                className="w-16 rounded-lg border border-black/14 bg-white px-2 py-1 font-mono text-xs text-neutral-900"
              />
              <div className="ml-auto inline-flex rounded-lg border border-black/12 bg-white p-0.5 text-[10px]">
                {(['in', 'cm'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    data-testid={`custom-print-unit-${u}`}
                    onClick={() => {
                      if (u === customPrintSize.unit) return;
                      const factor = u === 'cm' ? 2.54 : 1 / 2.54;
                      customPrintSize.onChange({
                        unit: u,
                        width: Number((customPrintSize.width * factor).toFixed(1)),
                        height: Number((customPrintSize.height * factor).toFixed(1)),
                      });
                    }}
                    className={`rounded-md px-2 py-0.5 font-mono font-semibold transition ${
                      customPrintSize.unit === u
                        ? 'bg-neutral-950 text-white'
                        : 'text-neutral-600 hover:text-neutral-950'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 border-t border-black/8 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-neutral-600">{m.export.titleAndLayout}</span>
          <button
            type="button"
            aria-label={m.export.titleAndLayout}
            aria-expanded={titleEditorOpen}
            onClick={() => onSetTitleEditorOpen((v) => !v)}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
              titleEditorOpen
                ? 'border-neutral-950 bg-neutral-950 text-white'
                : 'border-black/12 bg-white text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>

        {titleEditorOpen && (
          <div className="mt-2.5 space-y-2.5 rounded-xl border border-black/10 bg-neutral-50/90 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-neutral-800">{m.export.cityName}</span>
              <button
                type="button"
                role="switch"
                aria-checked={showCityName}
                onClick={onToggleShowCityName}
                className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                  showCityName ? 'bg-neutral-950' : 'bg-neutral-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    showCityName ? 'translate-x-[15px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
            </div>

            {showCityName && (
              <input
                type="text"
                value={posterTitle}
                onChange={(e) => onChangePosterTitle(e.target.value)}
                placeholder={m.export.cityName}
                maxLength={40}
                className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-neutral-950"
              />
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-neutral-800">{m.export.coordinates}</span>
              <button
                type="button"
                role="switch"
                aria-checked={showPosterCoords}
                onClick={onToggleShowPosterCoords}
                className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                  showPosterCoords ? 'bg-neutral-950' : 'bg-neutral-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    showPosterCoords ? 'translate-x-[15px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
            </div>

            {extraTitleControls}

            <div className="space-y-1.5 border-t border-black/8 pt-2.5">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-900">
                <Gift className="h-3 w-3 text-rose-600" />
                <span>{m.export.giftNoteSubtitle}</span>
              </span>
              <input
                type="text"
                value={posterSubtitle}
                onChange={(e) => onChangePosterSubtitle(e.target.value)}
                aria-label={m.export.giftNoteSubtitle}
                placeholder={m.export.giftNotePlaceholder}
                maxLength={60}
                className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-neutral-950"
              />
              <div className="flex flex-wrap gap-1">
                {GIFT_NOTE_PRESETS.map((presetText) => (
                  <button
                    key={presetText}
                    type="button"
                    onClick={() => onChangePosterSubtitle(presetText)}
                    className={`rounded-full border px-2 py-0.5 text-[10px] transition ${
                      posterSubtitle === presetText
                        ? 'border-neutral-950 bg-neutral-950 text-white'
                        : 'border-black/12 bg-white text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    {presetText}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1 pt-0.5">
              <span className="text-[11px] font-medium text-neutral-500">
                {m.export.holidayGiftMark}
              </span>
              <div
                className="grid grid-cols-4 gap-1"
                role="group"
                aria-label={m.export.holidayGiftMark}
              >
                {GIFT_MARK_OPTIONS.map((opt) => {
                  const pressed = giftMark === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => onChangeGiftMark(opt.id)}
                      className={`inline-flex h-7 items-center justify-center gap-1 rounded-md border px-1.5 text-[11px] font-medium transition ${
                        pressed
                          ? 'border-neutral-950 bg-neutral-950 text-white shadow-2xs'
                          : 'border-black/12 bg-white text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      <span aria-hidden="true">{opt.symbol}</span>
                      <span>{m.giftMarks[opt.id]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {showOverlaySummary && (
              <p className="m-0 truncate border-t border-black/8 pt-2 font-mono text-[10px] text-neutral-500">
                {[
                  giftMark !== 'none' ? getGiftMarkSymbol(giftMark) : '',
                  showCityName && posterTitle.trim() ? posterTitle.trim().toUpperCase() : '',
                  posterSubtitle.trim(),
                  showPosterCoords ? coordinatesFormatted : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || m.export.noTitleOverlay}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="mt-2.5 text-[11px] text-neutral-500">
        {fmt(m.export.formatFooterNote, { subtitle: activePreset.subtitle })}
      </div>
    </div>
  );
}

export function ExportHolidayPopover({
  holidayFrame,
  onChangeHolidayFrame,
  holidayGreeting,
  onChangeHolidayGreeting,
  onClose,
}: {
  holidayFrame: HolidayFrameId;
  onChangeHolidayFrame: (frame: HolidayFrameId) => void;
  holidayGreeting: string;
  onChangeHolidayGreeting: (v: string) => void;
  onClose: () => void;
}) {
  const { m } = useI18n();

  return (
    <div className="mb-3 w-[368px] max-w-[calc(100vw-2rem)] rounded-2xl border border-black/10 bg-white/98 p-3.5 text-neutral-900 shadow-2xl backdrop-blur-xl">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <TreePine className="h-4 w-4 text-emerald-700" />
          <span className="text-xs font-bold text-neutral-950">{m.export.holidayCardFrame}</span>
          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100/90 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
            <Sparkles className="h-2.5 w-2.5" />
            {m.export.winterBadge}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onChangeHolidayFrame('none');
              onClose();
            }}
            className="text-[11px] font-medium text-neutral-500 hover:text-neutral-950"
          >
            {m.common.turnOff}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-neutral-950 px-3 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800"
          >
            {m.common.done}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {HOLIDAY_THEME_LIST.map((ht) => {
          const active = holidayFrame === ht.id;
          return (
            <button
              key={ht.id}
              type="button"
              onClick={() => onChangeHolidayFrame(ht.id)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                active
                  ? 'border-emerald-600 bg-white font-semibold text-neutral-950 shadow-2xs ring-1 ring-emerald-600/20'
                  : 'border-black/10 bg-neutral-50/70 text-neutral-700 hover:border-black/25 hover:bg-white'
              }`}
            >
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-black/12 bg-white">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: ht.dotColor }}
                />
              </span>
              <span className="truncate">{m.holidayThemes[ht.id]}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2.5">
        <input
          type="text"
          value={holidayGreeting}
          onChange={(e) => onChangeHolidayGreeting(e.target.value)}
          aria-label={m.export.holidayGreetingAria}
          placeholder="Merry Christmas 2026"
          maxLength={48}
          className="w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-xs font-medium text-neutral-900 outline-none focus:border-emerald-600"
        />
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {HOLIDAY_GREETING_PRESETS.map((msg) => (
          <button
            key={msg}
            type="button"
            onClick={() => onChangeHolidayGreeting(msg)}
            className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
              holidayGreeting === msg
                ? 'border-neutral-950 bg-neutral-950 font-medium text-white'
                : 'border-black/10 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            {msg}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ExportStep1Toolbar({
  category,
  presetName,
  formatMenuOpen,
  onToggleFormatMenu,
  holidayFrame,
  onToggleHolidayMenu,
  extraAction,
  onContinue,
  onExit,
}: {
  category: ExportCategory;
  presetName: string;
  formatMenuOpen: boolean;
  onToggleFormatMenu: () => void;
  holidayFrame: HolidayFrameId;
  onToggleHolidayMenu: () => void;
  extraAction?: ReactNode;
  onContinue: () => void;
  onExit: () => void;
}) {
  const { m } = useI18n();

  return (
    <div className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white/96 p-1.5 text-xs text-neutral-900 shadow-2xl backdrop-blur-xl">
      <button
        type="button"
        onClick={onToggleFormatMenu}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
          formatMenuOpen ? 'bg-neutral-100 text-neutral-950' : 'hover:bg-black/6'
        }`}
      >
        {category === 'social' ? (
          <Share2 className="h-3.5 w-3.5 opacity-70" />
        ) : category === 'wallpaper' ? (
          <Monitor className="h-3.5 w-3.5 opacity-70" />
        ) : (
          <Frame className="h-3.5 w-3.5 opacity-70" />
        )}
        <span>{presetName}</span>
        <ChevronUp
          className={`h-3.5 w-3.5 opacity-55 transition-transform ${
            formatMenuOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      <button
        type="button"
        onClick={onToggleHolidayMenu}
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
          holidayFrame !== 'none'
            ? 'border border-emerald-500/40 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/80'
            : 'text-neutral-700 hover:bg-black/6 hover:text-neutral-950'
        }`}
      >
        <TreePine className="h-3.5 w-3.5 text-emerald-700" />
        {holidayFrame !== 'none' && (
          <span
            className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
            style={{ backgroundColor: HOLIDAY_THEMES[holidayFrame].dotColor }}
          />
        )}
        <span>{holidayFrame !== 'none' ? m.holidayThemes[holidayFrame] : m.export.holidayBtn}</span>
      </button>

      {extraAction}

      <button
        type="button"
        onClick={onContinue}
        className="inline-flex items-center gap-1 rounded-full bg-neutral-950 px-4 py-1.5 font-semibold text-white transition hover:bg-neutral-800"
      >
        <span>{m.common.continue}</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={onExit}
        title={m.export.exitFraming}
        aria-label={m.export.exitFraming}
        className="rounded-full p-1.5 text-neutral-500 hover:bg-black/6 hover:text-neutral-950"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function FlatCropTitleOverlay({
  edgeFade,
  fadeBg,
  isDarkUi,
  showCityName,
  title,
  subtitle,
  showCoords,
  coordinatesFormatted,
  posterFont,
  giftMark,
}: {
  edgeFade: boolean;
  fadeBg: string;
  isDarkUi: boolean;
  showCityName: boolean;
  title: string;
  subtitle: string;
  showCoords: boolean;
  coordinatesFormatted: string;
  posterFont: PosterFontStyle;
  giftMark: GiftMarkId;
}) {
  return (
    <>
      <span className="absolute -left-px -top-px h-3 w-3 border-l-2 border-t-2 border-white" />
      <span className="absolute -right-px -top-px h-3 w-3 border-r-2 border-t-2 border-white" />
      <span className="absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 border-white" />
      <span className="absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 border-white" />

      {edgeFade && (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[25%]"
            style={{ background: `linear-gradient(to bottom, ${fadeBg} 0%, transparent 100%)` }}
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[25%]"
            style={{ background: `linear-gradient(to top, ${fadeBg} 0%, transparent 100%)` }}
          />
        </>
      )}

      {(showCityName && title.trim()) || subtitle.trim() || showCoords ? (
        <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between">
          <div
            className={
              isDarkUi
                ? 'text-white drop-shadow'
                : 'text-neutral-950 drop-shadow-[0_1px_8px_rgba(255,255,255,0.92)]'
            }
          >
            {showCityName && title.trim() && (
              <div
                style={{ fontFamily: getPosterFontFamily(posterFont) }}
                className="text-xl font-bold tracking-wider uppercase sm:text-2xl"
              >
                {giftMark !== 'none' ? `${getGiftMarkSymbol(giftMark)} ` : ''}
                {title}
              </div>
            )}
            {(subtitle.trim() || showCoords) && (
              <div className="font-mono text-[10px] opacity-80">
                {[subtitle.trim(), showCoords ? coordinatesFormatted : '']
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
          </div>
          <div
            className={`text-[10px] font-medium opacity-55 ${
              isDarkUi ? 'text-white' : 'text-neutral-900'
            }`}
          >
            everycitymap.com
          </div>
        </div>
      ) : null}
    </>
  );
}
