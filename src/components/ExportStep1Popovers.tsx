/**
 * [INPUT]: 依赖 react、lucide-react、./I18nProvider、./ExportStep1Chrome、@/lib/holidayFrames、@/lib/mapScale 与 @/lib/types
 * [OUTPUT]: 对外提供 ExportFormatPopover（画幅/预设及自定义物理打印尺寸/标题礼物浮层）并再导出 ExportStep1Chrome 的节日浮层、底部操作栏与取景标题覆层
 * [POS]: components 的 Step 1 共享导出画幅与排版浮层门面，被 ExportStudioOverlay 与 deconstruct/DeconstructExportOverlay 共同复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  Frame,
  Gift,
  Monitor,
  RefreshCw,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  GIFT_MARK_OPTIONS,
  GIFT_NOTE_PRESETS,
  getGiftMarkSymbol,
  type GiftMarkId,
} from '@/lib/holidayFrames';
import type { PhysicalPrintUnit } from '@/lib/mapScale';
import { posterTitleText } from '@/lib/posterTypography';
import type { ExportCategory, ExportPreset } from '@/lib/types';
import { useI18n } from './I18nProvider';

export {
  ExportHolidayPopover,
  ExportStep1Toolbar,
  FlatCropTitleOverlay,
} from './ExportStep1Chrome';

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
                  showCityName && posterTitle.trim() ? posterTitleText(posterTitle).text : '',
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
