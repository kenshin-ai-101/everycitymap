/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider、../HolidayCardOverlay、../ExportTierPanel、同目录 DeconstructExportPopovers、@/lib/holidayFrames、@/lib/exportTiers 与 @/lib/types
 * [OUTPUT]: 对外提供 DeconstructExportOverlay（3D 城市剖面 Step 1 实时框选构图与 Step 2 高清导出弹窗）
 * [POS]: components/deconstruct 的两步导出覆层，复用 ExportTierPanel 共享三档壳层，由 DeconstructView 受控挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { CSSProperties, RefObject } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronUp,
  Crop,
  FileArchive,
  Frame,
  Loader2,
  Monitor,
  Move,
  Rotate3d,
  RotateCcw,
  Share2,
  TreePine,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ExportTier } from '@/lib/exportTiers';
import {
  HOLIDAY_THEMES,
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import type { DeconstructLayout, ExportCategory, ExportPreset } from '@/lib/types';
import { ExportTierPanel, type ExportTierDimsMap } from '../ExportTierPanel';
import { HolidayCardOverlay } from '../HolidayCardOverlay';
import { useI18n } from '../I18nProvider';
import { FormatSettingsPopover, HolidayFramePopover } from './DeconstructExportPopovers';

export interface DeconstructExportOverlayProps {
  exportStep: 0 | 1 | 2;
  cityName: string;
  platesCount: number;
  isDarkUi: boolean;
  layout: DeconstructLayout;
  coordinatesFormatted: string;
  frameBoxRef: RefObject<HTMLDivElement | null>;
  frameBoxStyle: CSSProperties;
  frameTool: 'rotate' | 'move';
  onSetFrameTool: (tool: 'rotate' | 'move') => void;
  zoomPercent: number;
  unfoldZoom: number;
  onZoom: (delta: number) => void;
  onResetOrbit: () => void;
  formatMenuOpen: boolean;
  onSetFormatMenuOpen: (v: boolean | ((cur: boolean) => boolean)) => void;
  sizeDropdownOpen: boolean;
  onSetSizeDropdownOpen: (v: boolean | ((cur: boolean) => boolean)) => void;
  titleEditorOpen: boolean;
  onSetTitleEditorOpen: (v: boolean | ((cur: boolean) => boolean)) => void;
  holidayMenuOpen: boolean;
  onSetHolidayMenuOpen: (v: boolean | ((cur: boolean) => boolean)) => void;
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
  holidayFrame: HolidayFrameId;
  onChangeHolidayFrame: (frame: HolidayFrameId) => void;
  holidayGreeting: string;
  onChangeHolidayGreeting: (v: string) => void;
  onToggleHolidayMenu: () => void;
  onOpenAreaPicker?: () => void;
  onContinueToStep2: () => void;
  onSetExportStep: (step: 0 | 1 | 2) => void;
  exportPreviewUrl: string | null;
  exportQuality: ExportTier;
  onSelectQuality: (q: ExportTier) => void;
  exportTierDims: ExportTierDimsMap;
  exportingHd: boolean;
  exportProgress: number;
  exportStatus: string;
  downloadingZip: boolean;
  onDownloadHighRes: () => void;
  onDownloadZip: () => void;
  onOpenCompare: () => void;
  onSwitchToFlatExport?: (opts?: {
    holidayFrame?: HolidayFrameId;
    holidayGreeting?: string;
  }) => void;
}

export function DeconstructExportOverlay(props: DeconstructExportOverlayProps) {
  const {
    exportStep,
    cityName,
    platesCount,
    isDarkUi,
    layout,
    coordinatesFormatted,
    frameBoxRef,
    frameBoxStyle,
    frameTool,
    onSetFrameTool,
    zoomPercent,
    unfoldZoom,
    onZoom,
    onResetOrbit,
    formatMenuOpen,
    onSetFormatMenuOpen,
    sizeDropdownOpen,
    onSetSizeDropdownOpen,
    titleEditorOpen,
    onSetTitleEditorOpen,
    holidayMenuOpen,
    onSetHolidayMenuOpen,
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
    holidayFrame,
    onChangeHolidayFrame,
    holidayGreeting,
    onChangeHolidayGreeting,
    onToggleHolidayMenu,
    onOpenAreaPicker,
    onContinueToStep2,
    onSetExportStep,
    exportPreviewUrl,
    exportQuality,
    onSelectQuality,
    exportTierDims,
    exportingHd,
    exportProgress,
    exportStatus,
    downloadingZip,
    onDownloadHighRes,
    onDownloadZip,
    onOpenCompare,
    onSwitchToFlatExport,
  } = props;
  const { m, fmt } = useI18n();

  if (exportStep === 1) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
        <div
          ref={frameBoxRef}
          style={{
            ...frameBoxStyle,
            boxShadow: '0 0 0 9999px rgba(10, 12, 16, 0.44)',
          }}
          className="pointer-events-none relative rounded-[2px] border border-white/80 transition-all duration-200"
        >
          <div className="absolute -top-7 left-0 z-10 whitespace-nowrap text-xs font-medium text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]">
            {layout === 'unfold' ? m.deconstruct.unfoldFrameHint : m.deconstruct.stackFrameHint}
          </div>

          <div className="pointer-events-auto absolute -top-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-black/10 bg-white/95 px-2 py-1 text-xs text-neutral-900 shadow-lg backdrop-blur-xl">
            {layout !== 'unfold' ? (
              <>
                <button
                  type="button"
                  onClick={() => onSetFrameTool('rotate')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                    frameTool === 'rotate'
                      ? 'bg-neutral-950 text-white'
                      : 'text-neutral-600 hover:bg-black/6 hover:text-neutral-950'
                  }`}
                >
                  <Rotate3d className="h-3.5 w-3.5" />
                  <span>{m.deconstruct.rotate}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetFrameTool('move')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                    frameTool === 'move'
                      ? 'bg-neutral-950 text-white'
                      : 'text-neutral-600 hover:bg-black/6 hover:text-neutral-950'
                  }`}
                >
                  <Move className="h-3.5 w-3.5" />
                  <span>{m.deconstruct.move}</span>
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-neutral-900">
                <Move className="h-3.5 w-3.5" />
                <span>{m.deconstruct.move}</span>
              </span>
            )}
            <span className="mx-0.5 h-3.5 w-px bg-black/12" />
            <button
              type="button"
              onClick={() => onZoom(0.8)}
              title={m.studio.zoomOut}
              className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[38px] text-center font-mono text-[11px] font-medium text-neutral-700">
              {layout === 'unfold' ? Math.round(unfoldZoom * 100) : zoomPercent}%
            </span>
            <button
              type="button"
              onClick={() => onZoom(-0.8)}
              title={m.studio.zoomIn}
              className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onResetOrbit}
              title={m.deconstruct.resetAnglePos}
              className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {holidayFrame !== 'none' ? (
            <HolidayCardOverlay
              frameId={holidayFrame}
              cityName={posterTitle}
              showCityName={showCityName}
              greeting={holidayGreeting || posterSubtitle}
              coordinatesText={coordinatesFormatted}
              showCoordinates={showPosterCoords}
              giftMark={giftMark}
            />
          ) : (showCityName && posterTitle.trim()) ||
            posterSubtitle.trim() ||
            showPosterCoords ||
            giftMark !== 'none' ? (
            <div className="absolute bottom-4 left-0 right-0 text-center">
              {giftMark !== 'none' && (
                <div
                  className={`mb-0.5 text-xs ${
                    giftMark === 'heart'
                      ? 'text-rose-500'
                      : giftMark === 'star'
                        ? 'text-amber-500'
                        : 'text-sky-400'
                  }`}
                >
                  {getGiftMarkSymbol(giftMark)}
                </div>
              )}
              {showCityName && posterTitle.trim() && (
                <div
                  className={`font-serif text-base font-bold tracking-[0.12em] uppercase ${
                    isDarkUi ? 'text-white/90' : 'text-neutral-900/90'
                  }`}
                >
                  {posterTitle}
                </div>
              )}
              {(posterSubtitle.trim() || showPosterCoords) && (
                <div
                  className={`font-mono text-[9px] tracking-wider ${
                    isDarkUi ? 'text-white/60' : 'text-neutral-600'
                  }`}
                >
                  {[posterSubtitle.trim(), showPosterCoords ? coordinatesFormatted : '']
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div className="pointer-events-auto fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
          {formatMenuOpen && (
            <FormatSettingsPopover
              coordinatesFormatted={coordinatesFormatted}
              sizeDropdownOpen={sizeDropdownOpen}
              onSetSizeDropdownOpen={onSetSizeDropdownOpen}
              titleEditorOpen={titleEditorOpen}
              onSetTitleEditorOpen={onSetTitleEditorOpen}
              exportCategory={exportCategory}
              onChangeCategory={onChangeCategory}
              categoryPresets={categoryPresets}
              activePreset={activePreset}
              onSelectPreset={onSelectPreset}
              swapOrient={swapOrient}
              onToggleSwapOrient={onToggleSwapOrient}
              showCityName={showCityName}
              onToggleShowCityName={onToggleShowCityName}
              posterTitle={posterTitle}
              onChangePosterTitle={onChangePosterTitle}
              posterSubtitle={posterSubtitle}
              onChangePosterSubtitle={onChangePosterSubtitle}
              showPosterCoords={showPosterCoords}
              onToggleShowPosterCoords={onToggleShowPosterCoords}
              showPosterCallouts={showPosterCallouts}
              onToggleShowPosterCallouts={onToggleShowPosterCallouts}
              giftMark={giftMark}
              onChangeGiftMark={onChangeGiftMark}
              onClose={() => {
                onSetFormatMenuOpen(false);
                onSetSizeDropdownOpen(false);
              }}
            />
          )}

          {holidayMenuOpen && (
            <HolidayFramePopover
              holidayFrame={holidayFrame}
              onChangeHolidayFrame={onChangeHolidayFrame}
              holidayGreeting={holidayGreeting}
              onChangeHolidayGreeting={onChangeHolidayGreeting}
              onClose={() => onSetHolidayMenuOpen(false)}
            />
          )}

          <div className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white/96 p-1.5 text-xs text-neutral-900 shadow-2xl backdrop-blur-xl">
            <button
              type="button"
              onClick={() => {
                onSetHolidayMenuOpen(false);
                onSetSizeDropdownOpen(false);
                onSetFormatMenuOpen((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
                formatMenuOpen ? 'bg-neutral-100 text-neutral-950' : 'hover:bg-black/6'
              }`}
            >
              {exportCategory === 'social' ? (
                <Share2 className="h-3.5 w-3.5 opacity-70" />
              ) : exportCategory === 'wallpaper' ? (
                <Monitor className="h-3.5 w-3.5 opacity-70" />
              ) : (
                <Frame className="h-3.5 w-3.5 opacity-70" />
              )}
              <span>{activePreset.name}</span>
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
              <span>
                {holidayFrame !== 'none' ? m.holidayThemes[holidayFrame] : m.export.holidayBtn}
              </span>
            </button>

            {onOpenAreaPicker && (
              <button
                type="button"
                onClick={() => {
                  onSetExportStep(0);
                  onSetFormatMenuOpen(false);
                  onSetHolidayMenuOpen(false);
                  onOpenAreaPicker();
                }}
                className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-3 py-1.5 font-medium text-neutral-800 hover:bg-neutral-200"
              >
                <Crop className="h-3.5 w-3.5" />
                <span>{m.deconstruct.area}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onContinueToStep2}
              className="inline-flex items-center gap-1 rounded-full bg-neutral-950 px-4 py-1.5 font-semibold text-white transition hover:bg-neutral-800"
            >
              <span>{m.common.continue}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                onSetExportStep(0);
                onSetFormatMenuOpen(false);
                onSetSizeDropdownOpen(false);
                onSetHolidayMenuOpen(false);
              }}
              title={m.export.exitFraming}
              aria-label={m.export.exitFraming}
              className="rounded-full p-1.5 text-neutral-500 hover:bg-black/6 hover:text-neutral-950"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (exportStep !== 2) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={() => !exportingHd && onSetExportStep(0)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${cityName} · ${m.common.cityLayers} · ${m.common.download}`}
        className="flex max-h-[92vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
      >
        <div className="flex items-center justify-between px-7 pt-5 pb-2">
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              disabled={exportingHd}
              onClick={() => onSetExportStep(1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/12 bg-white px-3 py-1 font-medium text-neutral-600 transition hover:border-black/25 hover:bg-neutral-50 hover:text-neutral-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{fmt(m.export.step1Frame, { preset: activePreset.name })}</span>
            </button>
            <span className="text-neutral-400">→</span>
            <span className="rounded-full bg-neutral-950 px-3.5 py-1 font-semibold text-white">
              {m.export.step2Download}
            </span>
          </div>
          <button
            type="button"
            disabled={exportingHd}
            onClick={() => onSetExportStep(0)}
            aria-label={m.common.close}
            className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-baseline justify-between px-7 pt-2 pb-1">
          <h2 className="text-[22px] font-bold tracking-tight text-neutral-950">
            {cityName} · {m.common.cityLayers}
          </h2>
          <span className="text-xl font-bold tracking-tight text-neutral-950">
            {m.common.free}
          </span>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-7 overflow-y-auto px-7 pt-3 pb-7 md:grid-cols-12">
          <div className="flex flex-col justify-between md:col-span-6">
            <div className="relative flex min-h-[340px] flex-1 items-center justify-center py-2">
              {exportPreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={exportPreviewUrl}
                  alt={fmt(m.export.previewAlt, { title: cityName })}
                  className="max-h-[54vh] max-w-full rounded-[3px] object-contain shadow-[0_12px_36px_rgba(15,23,42,0.14)] ring-1 ring-black/6"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-xs text-neutral-500">
                  <Loader2 className="h-5 w-5 animate-spin text-neutral-800" />
                  <span>{m.export.generatingPreview}</span>
                </div>
              )}
              {exportingHd && (
                <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-white/85 p-4 text-center backdrop-blur-xs">
                  <Loader2 className="h-6 w-6 animate-spin text-neutral-950" />
                  <div className="mt-2 text-xs font-semibold text-neutral-900">{exportStatus}</div>
                  <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-neutral-200">
                    <div
                      className="h-full rounded-full bg-neutral-950 transition-all duration-200"
                      style={{ width: `${exportProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {onSwitchToFlatExport && (
              <button
                type="button"
                onClick={() => {
                  onSetExportStep(0);
                  onSwitchToFlatExport({
                    holidayFrame: holidayFrame !== 'none' ? holidayFrame : 'pure-gold',
                    holidayGreeting,
                  });
                }}
                className="mt-4 inline-flex w-fit items-center gap-1 text-xs font-medium text-neutral-600 transition hover:text-neutral-950"
              >
                <span>{m.deconstruct.switchToFlatExport}</span>
              </button>
            )}
          </div>

          <ExportTierPanel
            variant="3d"
            cityName={cityName}
            presetName={activePreset.name}
            tierDims={exportTierDims}
            quality={exportQuality}
            onSelectQuality={onSelectQuality}
            busy={exportingHd}
            busyLabel={exportStatus}
            onDownload={onDownloadHighRes}
            onOpenCompare={onOpenCompare}
            extraFooter={
              <button
                type="button"
                disabled={downloadingZip || exportingHd}
                onClick={onDownloadZip}
                className="flex w-full items-center justify-between rounded-2xl border border-black/12 bg-white px-4 py-3 text-left transition hover:border-black/28 hover:bg-neutral-50/70 disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-neutral-900">
                  {downloadingZip ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileArchive className="h-4 w-4 text-neutral-700" />
                  )}
                  <span>{fmt(m.export.zipPackLabel, { count: platesCount })}</span>
                </span>
                <span className="rounded-full border border-black/12 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600">
                  {m.export.zipPackBadge}
                </span>
              </button>
            }
          />
        </div>
      </div>
    </div>
  );
}
