/**
 * [INPUT]: 依赖 lucide-react、../I18nProvider、../HolidayCardOverlay、../ExportTierPanel、../ExportStep1Popovers、@/lib/holidayFrames、@/lib/exportTiers 与 @/lib/types
 * [OUTPUT]: 对外提供 DeconstructExportOverlay（3D 城市剖面 Step 1 实时框选构图与 Step 2 高清导出弹窗）
 * [POS]: components/deconstruct 的两步导出覆层，同时复用 ExportStep1Popovers 与 ExportTierPanel 共享壳层，由 DeconstructView 受控挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { CSSProperties, RefObject } from 'react';
import {
  Crop,
  FileArchive,
  Loader2,
  Move,
  Rotate3d,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ExportTier } from '@/lib/exportTiers';
import {
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import { isLatinScript, posterTitleText } from '@/lib/posterTypography';
import type { DeconstructLayout, ExportCategory, ExportPreset } from '@/lib/types';
import {
  ExportFormatPopover,
  ExportHolidayPopover,
  ExportStep1Toolbar,
} from '../ExportStep1Popovers';
import {
  ExportStep2ModalShell,
  ExportTierPanel,
  type ExportTierDimsMap,
} from '../ExportTierPanel';
import { HolidayCardOverlay } from '../HolidayCardOverlay';
import { useI18n } from '../I18nProvider';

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
  onDownloadPdf: () => void;
  printMarks?: boolean;
  onTogglePrintMarks?: () => void;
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
    onDownloadPdf,
    printMarks,
    onTogglePrintMarks,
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
                  className={`font-serif text-base font-bold ${
                    isLatinScript(posterTitle) ? 'tracking-[0.12em] uppercase' : ''
                  } ${isDarkUi ? 'text-white/90' : 'text-neutral-900/90'}`}
                >
                  {posterTitleText(posterTitle).text}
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
            <ExportFormatPopover
              listboxId="deconstruct-output-size-options"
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
              giftMark={giftMark}
              onChangeGiftMark={onChangeGiftMark}
              showOverlaySummary
              extraTitleControls={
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
              }
              onClose={() => {
                onSetFormatMenuOpen(false);
                onSetSizeDropdownOpen(false);
              }}
            />
          )}

          {holidayMenuOpen && (
            <ExportHolidayPopover
              holidayFrame={holidayFrame}
              onChangeHolidayFrame={onChangeHolidayFrame}
              holidayGreeting={holidayGreeting}
              onChangeHolidayGreeting={onChangeHolidayGreeting}
              onClose={() => onSetHolidayMenuOpen(false)}
            />
          )}

          <ExportStep1Toolbar
            category={exportCategory}
            presetName={activePreset.name}
            formatMenuOpen={formatMenuOpen}
            onToggleFormatMenu={() => {
              onSetHolidayMenuOpen(false);
              onSetSizeDropdownOpen(false);
              onSetFormatMenuOpen((v) => !v);
            }}
            holidayFrame={holidayFrame}
            onToggleHolidayMenu={onToggleHolidayMenu}
            extraAction={
              onOpenAreaPicker ? (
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
              ) : undefined
            }
            onContinue={onContinueToStep2}
            onExit={() => {
              onSetExportStep(0);
              onSetFormatMenuOpen(false);
              onSetSizeDropdownOpen(false);
              onSetHolidayMenuOpen(false);
            }}
          />
        </div>
      </div>
    );
  }

  if (exportStep !== 2) return null;

  return (
    <ExportStep2ModalShell
      ariaLabel={`${cityName} · ${m.common.cityLayers} · ${m.common.download}`}
      heading={`${cityName} · ${m.common.cityLayers}`}
      presetName={activePreset.name}
      previewUrl={exportPreviewUrl}
      previewAlt={fmt(m.export.previewAlt, { title: cityName })}
      busy={exportingHd}
      progress={exportProgress}
      statusText={exportStatus}
      showProgressWithoutPreview
      onBackToStep1={() => onSetExportStep(1)}
      onClose={() => onSetExportStep(0)}
      bottomLeft={
        onSwitchToFlatExport ? (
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
        ) : undefined
      }
      rightPanel={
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
          onDownloadPdf={onDownloadPdf}
          svgPrintMarks={printMarks}
          onToggleSvgPrintMarks={onTogglePrintMarks}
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
      }
    />
  );
}
