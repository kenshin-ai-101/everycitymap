/**
 * [INPUT]: 依赖 next/dynamic、react、lucide-react、./DeconstructUnfoldGallery 的 LayerLightboxModal、./DeconstructExportOverlay、./GrowthTimelineBar、./useDeconstructExport、./useDeconstructHistorical、../FormatCompareModal、../ShareModal 与 @/lib/holidayFrames / @/lib/types
 * [OUTPUT]: 对外提供 DeconstructAuxModals 组件（导出浮层、历史/生长时间轴、单层大图灯箱、下载提示条、规格对比弹窗与分享弹窗容器）
 * [POS]: components/deconstruct 的辅助覆层与弹窗容器，由 DeconstructView 挂载并按需懒加载次级弹窗
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { RefObject } from 'react';
import dynamic from 'next/dynamic';
import { CheckCircle2 } from 'lucide-react';
import type { HolidayFrameId } from '@/lib/holidayFrames';
import type { DeconstructLayout, DeconstructPlate, ThemeId } from '@/lib/types';
import { LayerLightboxModal } from './DeconstructUnfoldGallery';
import { GrowthTimelineBar } from './GrowthTimelineBar';
import type { useDeconstructExport } from './useDeconstructExport';
import type { useDeconstructHistorical } from './useDeconstructHistorical';
import type { DeconstructSceneControls } from './types';

const DeconstructExportOverlay = dynamic(
  () => import('./DeconstructExportOverlay').then((mod) => mod.DeconstructExportOverlay),
  { ssr: false }
);

const FormatCompareModal = dynamic(
  () => import('../FormatCompareModal').then((mod) => mod.FormatCompareModal),
  { ssr: false }
);

const ShareModal = dynamic(
  () => import('../ShareModal').then((mod) => mod.ShareModal),
  { ssr: false }
);

export type DeconstructExportController = ReturnType<typeof useDeconstructExport>;
export type DeconstructHistoricalController = ReturnType<typeof useDeconstructHistorical>;

export interface DeconstructAuxModalsProps {
  exp: DeconstructExportController;
  hist: DeconstructHistoricalController;
  sceneControls: DeconstructSceneControls;
  exportStep: 0 | 1 | 2;
  onSetExportStep: (step: 0 | 1 | 2) => void;
  frameBoxRef: RefObject<HTMLDivElement | null>;
  frameTool: 'rotate' | 'move';
  onSetFrameTool: (tool: 'rotate' | 'move') => void;
  zoomPercent: number;
  onZoom: (delta: number) => void;
  onResetOrbit: () => void;
  layout: DeconstructLayout;
  platesCount: number;
  coordinatesFormatted: string;
  glassPill: string;
  menusOpen: boolean;
  lightboxPlate: DeconstructPlate | null;
  onCloseLightbox: () => void;
  citySlug: string;
  cityName: string;
  country: string;
  themeId: ThemeId;
  lat: number;
  lng: number;
  isDarkUi: boolean;
  deconstructBgInner: string;
  onOpenAreaPicker?: () => void;
  onSwitchToFlatExport?: (opts?: {
    holidayFrame?: HolidayFrameId;
    holidayGreeting?: string;
  }) => void;
}

export function DeconstructAuxModals({
  exp,
  hist,
  sceneControls,
  exportStep,
  onSetExportStep,
  frameBoxRef,
  frameTool,
  onSetFrameTool,
  zoomPercent,
  onZoom,
  onResetOrbit,
  layout,
  platesCount,
  coordinatesFormatted,
  glassPill,
  menusOpen,
  lightboxPlate,
  onCloseLightbox,
  citySlug,
  cityName,
  country,
  themeId,
  lat,
  lng,
  isDarkUi,
  deconstructBgInner,
  onOpenAreaPicker,
  onSwitchToFlatExport,
}: DeconstructAuxModalsProps) {
  return (
    <>
      {lightboxPlate && exportStep === 0 && (
        <LayerLightboxModal
          plate={lightboxPlate}
          citySlug={citySlug}
          themeId={themeId}
          isDarkUi={isDarkUi}
          onClose={onCloseLightbox}
        />
      )}

      {exportStep > 0 && (
        <DeconstructExportOverlay
          exportStep={exportStep}
          cityName={cityName}
          platesCount={platesCount}
          isDarkUi={isDarkUi}
          layout={layout}
          coordinatesFormatted={coordinatesFormatted}
          frameBoxRef={frameBoxRef}
          frameBoxStyle={exp.frameBoxStyle}
          frameTool={frameTool}
          onSetFrameTool={onSetFrameTool}
          zoomPercent={zoomPercent}
          unfoldZoom={exp.unfoldZoom}
          onZoom={onZoom}
          onResetOrbit={onResetOrbit}
          formatMenuOpen={exp.formatMenuOpen}
          onSetFormatMenuOpen={exp.setFormatMenuOpen}
          sizeDropdownOpen={exp.sizeDropdownOpen}
          onSetSizeDropdownOpen={exp.setSizeDropdownOpen}
          titleEditorOpen={exp.titleEditorOpen}
          onSetTitleEditorOpen={exp.setTitleEditorOpen}
          holidayMenuOpen={exp.holidayMenuOpen}
          onSetHolidayMenuOpen={exp.setHolidayMenuOpen}
          exportCategory={exp.exportCategory}
          onChangeCategory={exp.handleExportCategoryChange}
          categoryPresets={exp.categoryPresets}
          activePreset={exp.activePreset}
          onSelectPreset={(id) => {
            exp.setExportPresetId(id);
            exp.setSwapOrient(false);
          }}
          swapOrient={exp.swapOrient}
          onToggleSwapOrient={() => exp.setSwapOrient((v) => !v)}
          showCityName={exp.showCityName}
          onToggleShowCityName={() => exp.setShowCityName((v) => !v)}
          posterTitle={exp.posterTitle}
          onChangePosterTitle={exp.setPosterTitle}
          posterSubtitle={exp.posterSubtitle}
          onChangePosterSubtitle={exp.setPosterSubtitle}
          showPosterCoords={exp.showPosterCoords}
          onToggleShowPosterCoords={() => exp.setShowPosterCoords((v) => !v)}
          showPosterCallouts={exp.showPosterCallouts}
          onToggleShowPosterCallouts={() => exp.setShowPosterCallouts((v) => !v)}
          giftMark={exp.giftMark}
          onChangeGiftMark={exp.setGiftMark}
          holidayFrame={exp.holidayFrame}
          onChangeHolidayFrame={exp.setHolidayFrame}
          holidayGreeting={exp.holidayGreeting}
          onChangeHolidayGreeting={exp.setHolidayGreeting}
          onToggleHolidayMenu={exp.handleToggleHolidayMenu}
          onOpenAreaPicker={onOpenAreaPicker}
          onContinueToStep2={exp.handleContinueToStep2}
          onSetExportStep={onSetExportStep}
          exportPreviewUrl={exp.exportPreviewUrl}
          exportQuality={exp.exportQuality}
          onSelectQuality={exp.setExportQuality}
          exportTierDims={exp.exportTierDims}
          exportingHd={exp.exportingHd}
          exportProgress={exp.exportProgress}
          exportStatus={exp.exportStatus}
          downloadingZip={exp.downloadingZip}
          onDownloadHighRes={() => void exp.handleDownloadHighResPoster()}
          onDownloadPdf={() => void exp.handleDownload3dPdf()}
          printMarks={exp.printMarks}
          onTogglePrintMarks={() => exp.setPrintMarks((v) => !v)}
          onDownloadZip={() => void exp.handleDownloadZip()}
          onOpenCompare={() => exp.setCompareModalOpen(true)}
          onSwitchToFlatExport={onSwitchToFlatExport}
        />
      )}

      {exportStep === 0 &&
        !menusOpen &&
        (layout === 'slab' || layout === 'diorama') &&
        ((hist.activeFilm && hist.activeFilm.years.length > 1) ||
          hist.hasHistoricalPilot ||
          hist.mergedStoryPins.length > 0) && (
          <GrowthTimelineBar
            growthFilm={hist.activeFilm}
            filmOn={hist.filmOn}
            onToggleFilm={() => {
              hist.setFilmOn((v) => {
                if (v) hist.setFilmPlaying(false);
                return !v;
              });
            }}
            filmProgress={hist.filmProgress}
            filmPlaying={hist.filmPlaying}
            isDarkUi={isDarkUi}
            glassPill={glassPill}
            hasHistoricalPilot={hist.hasHistoricalPilot}
            filmSource={hist.filmSource}
            historicalLoading={hist.historicalLoading}
            onChangeFilmSource={hist.handleChangeFilmSource}
            storyPinsCount={hist.mergedStoryPins.length}
            storyPinsOn={hist.storyPinsOn}
            onToggleStoryPins={() => hist.setStoryPinsOn((v) => !v)}
            onTogglePlay={() => {
              if (!hist.activeFilm) return;
              if (!hist.filmOn) hist.setFilmOn(true);
              if (!hist.filmPlaying && hist.filmProgress >= 0.995) {
                sceneControls.setFilmProgress(0);
                hist.setFilmTimelineState({ film: hist.activeFilm, progress: 0 });
              }
              hist.setFilmPlaying((p) => !p);
            }}
            onScrub={(next) => {
              if (!hist.activeFilm) return;
              if (!hist.filmOn) hist.setFilmOn(true);
              hist.setFilmPlaying(false);
              sceneControls.setFilmProgress(next);
              hist.setFilmTimelineState({ film: hist.activeFilm, progress: next });
            }}
          />
        )}

      {exp.downloadToast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-[60] -translate-x-1/2">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-black/10 bg-white px-5 py-3 text-xs font-semibold text-neutral-950 shadow-[0_12px_36px_rgba(15,23,42,0.18)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 fill-neutral-950 text-white" />
            <span>{exp.downloadToast}</span>
          </div>
        </div>
      )}

      {exp.compareModalOpen && (
        <FormatCompareModal
          open={exp.compareModalOpen}
          onClose={() => exp.setCompareModalOpen(false)}
          cityName={cityName}
          presetName={exp.activePreset.name}
          dims1080={`${exp.exportTierDims['1080p'].width} × ${exp.exportTierDims['1080p'].height} px`}
          dimsPrint={`${exp.exportTierDims.print.width} × ${exp.exportTierDims.print.height} px`}
          dims8k={`${exp.exportTierDims['8k'].width} × ${exp.exportTierDims['8k'].height} px`}
          selectedQuality={exp.exportQuality}
          onSelectQuality={exp.setExportQuality}
          onDownloadZip={() => void exp.handleDownloadZip()}
          onDownloadUnfolded={() => void exp.handleDownloadUnfoldedPng()}
        />
      )}

      {exp.shareModalOpen && (
        <ShareModal
          open={exp.shareModalOpen}
          onClose={exp.closeShareModal}
          getArtworkSource={exp.captureShareArtworkSource}
          artworkFit={exp.sharePosterDataUrl ? 'contain' : 'cover'}
          artworkBg={deconstructBgInner}
          postDownloadBanner={exp.postDownloadBanner}
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          themeId={themeId}
          lat={lat}
          lng={lng}
          shareUrl={exp.resolvedShareUrl}
          initialStyle={exp.holidayFrame === 'none' ? 'classic' : exp.holidayFrame}
          initialHolidayGreeting={exp.holidayGreeting}
        />
      )}
    </>
  );
}
