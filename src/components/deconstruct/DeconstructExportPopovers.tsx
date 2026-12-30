/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider、@/lib/holidayFrames 与 @/lib/types
 * [OUTPUT]: 对外提供 FormatSettingsPopover（画幅/尺寸/标题与礼物附言浮层）与 HolidayFramePopover（节日画框与祝词浮层）
 * [POS]: components/deconstruct 的 Step 1 导出框选浮层集合，由 DeconstructExportOverlay 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  Check,
  ChevronDown,
  Frame,
  Gift,
  Monitor,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  TreePine,
} from 'lucide-react';
import {
  GIFT_MARK_OPTIONS,
  GIFT_NOTE_PRESETS,
  HOLIDAY_GREETING_PRESETS,
  HOLIDAY_THEME_LIST,
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import type { ExportCategory, ExportPreset } from '@/lib/types';
import { useI18n } from '../I18nProvider';

export interface FormatSettingsPopoverProps {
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
  showPosterCallouts: boolean;
  onToggleShowPosterCallouts: () => void;
  giftMark: GiftMarkId;
  onChangeGiftMark: (mark: GiftMarkId) => void;
  onClose: () => void;
}

export function FormatSettingsPopover({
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
  showPosterCallouts,
  onToggleShowPosterCallouts,
  giftMark,
  onChangeGiftMark,
  onClose,
}: FormatSettingsPopoverProps) {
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
          aria-controls="deconstruct-output-size-options"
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
            id="deconstruct-output-size-options"
            role="listbox"
            className="absolute bottom-full left-0 right-0 z-50 mb-1.5 max-h-[260px] overflow-y-auto rounded-xl border border-black/12 bg-white p-1 shadow-2xl"
          >
            {categoryPresets.map((p) => {
              const isPicked = p.id === activePreset.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={isPicked}
                  onClick={() => {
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

      <div className="mt-3 border-t border-black/8 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-neutral-600">
            {m.export.titleAndLayout}
          </span>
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

            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-neutral-800">{m.export.layerCallouts}</span>
              <button
                type="button"
                role="switch"
                aria-checked={showPosterCallouts}
                onClick={onToggleShowPosterCallouts}
                className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                  showPosterCallouts ? 'bg-neutral-950' : 'bg-neutral-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                    showPosterCallouts ? 'translate-x-[15px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
            </div>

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
          </div>
        )}
      </div>

      <div className="mt-2.5 text-[11px] text-neutral-500">
        {fmt(m.export.formatFooterNote, { subtitle: activePreset.subtitle })}
      </div>
    </div>
  );
}

export function HolidayFramePopover({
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
          <span className="text-xs font-bold text-neutral-950">
            {m.export.holidayCardFrame}
          </span>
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
              <span className="truncate">{ht.name}</span>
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
