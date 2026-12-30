/**
 * [INPUT]: 依赖 react、lucide-react、./I18nProvider、@/lib/holidayFrames、@/lib/posterTypography 与 @/lib/types
 * [OUTPUT]: 对外提供 ExportHolidayPopover（节日画框浮层）、ExportStep1Toolbar（Step 1 底部操作栏）与 FlatCropTitleOverlay（平面取景标题与上下渐隐覆层）
 * [POS]: components 的 Step 1 导出底栏、节日浮层与取景标题覆层组件，由 ExportStep1Popovers 统一再导出并被平面/3D 导出壳层复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { ReactNode } from 'react';
import {
  ArrowRight,
  ChevronUp,
  Frame,
  Monitor,
  Share2,
  Sparkles,
  TreePine,
  X,
} from 'lucide-react';
import {
  HOLIDAY_GREETING_PRESETS,
  HOLIDAY_THEMES,
  HOLIDAY_THEME_LIST,
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import { getPosterFontFamily, isLatinScript, posterTitleText } from '@/lib/posterTypography';
import type { ExportCategory, PosterFontStyle } from '@/lib/types';
import { useI18n } from './I18nProvider';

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
                className={`text-xl font-bold sm:text-2xl ${
                  isLatinScript(title) ? 'tracking-wider uppercase' : ''
                }`}
              >
                {giftMark !== 'none' ? `${getGiftMarkSymbol(giftMark)} ` : ''}
                {posterTitleText(title).text}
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
