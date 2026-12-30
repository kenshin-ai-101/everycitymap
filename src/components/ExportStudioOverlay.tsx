/**
 * [INPUT]: 依赖 next/dynamic、lucide-react、./useFlatExportController、./ExportStep1Popovers、./ExportTierPanel、./HolidayCardOverlay、./ShareModal 与 ./FormatCompareModal
 * [OUTPUT]: 对外提供 ExportStudioOverlay 组件（平面地图两步导出 Step 1 框选构图与 Step 2 三档下载壳层）
 * [POS]: components 的平面地图导出 UI 壳层，状态与渲染管线委派给 useFlatExportController，由 StudioOverlays 按需懒加载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useRef } from 'react';
import dynamic from 'next/dynamic';
import { CheckCircle2, Layers } from 'lucide-react';
import {
  estimateViewportSpanKm,
  formatScaleSpan,
  SCALE_RADIUS_PRESETS_KM,
} from '@/lib/mapScale';
import { POSTER_FONT_SPECS } from '@/lib/posterTypography';
import {
  ExportFormatPopover,
  ExportHolidayPopover,
  ExportStep1Toolbar,
  FlatCropTitleOverlay,
} from './ExportStep1Popovers';
import { ExportStep2ModalShell, ExportTierPanel } from './ExportTierPanel';
import { HolidayCardOverlay } from './HolidayCardOverlay';
import {
  useFlatExportController,
  type ExportStudioOverlayProps,
} from './useFlatExportController';

const ShareModal = dynamic(
  () => import('./ShareModal').then((mod) => mod.ShareModal),
  { ssr: false }
);
const FormatCompareModal = dynamic(
  () => import('./FormatCompareModal').then((mod) => mod.FormatCompareModal),
  { ssr: false }
);

export function ExportStudioOverlay(props: ExportStudioOverlayProps) {
  const {
    citySlug,
    cityName,
    country,
    camera,
    themeId,
    customColors,
    onApplyRadiusKm,
    onClose,
    onOpenDeconstruct,
  } = props;

  const frameBoxRef = useRef<HTMLDivElement | null>(null);
  const ctrl = useFlatExportController(props, frameBoxRef);
  const { theme, m, fmt } = ctrl;
  const spanLabel = formatScaleSpan(estimateViewportSpanKm(camera.lat, camera.zoom));

  return (
    <>
      {/* STEP 1: Live Interactive Crop Frame over draggable map (Classic & Holiday Card Frame) */}
      {ctrl.step === 1 && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center">
          <div
            ref={frameBoxRef}
            style={{
              ...ctrl.frameStyle,
              boxShadow: '0 0 0 9999px rgba(10, 12, 16, 0.56)',
            }}
            className="pointer-events-none relative rounded-[2px] border border-white/80 transition-all duration-200"
          >
            <div className="pointer-events-auto absolute -top-8 left-0 right-0 z-10 flex items-center justify-between gap-2 whitespace-nowrap text-xs font-medium text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
              <span>{m.export.dragZoomHint}</span>
              {onApplyRadiusKm && (
                <div className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] backdrop-blur-md">
                  <span className="font-mono text-white/75">⌀ {spanLabel}</span>
                  <span className="mx-0.5 text-white/30">|</span>
                  {SCALE_RADIUS_PRESETS_KM.map((km) => (
                    <button
                      key={km}
                      type="button"
                      data-testid={`radius-preset-${km}`}
                      onClick={() => onApplyRadiusKm(km)}
                      className="rounded-full px-1.5 py-0.5 font-semibold text-white/85 transition hover:bg-white hover:text-neutral-950"
                    >
                      {km}km
                    </button>
                  ))}
                </div>
              )}
            </div>

            {ctrl.holidayFrame !== 'none' ? (
              <HolidayCardOverlay
                frameId={ctrl.holidayFrame}
                cityName={ctrl.title}
                showCityName={ctrl.showCityName}
                greeting={ctrl.holidayGreeting || ctrl.subtitle}
                coordinatesText={ctrl.coordinatesFormatted}
                showCoordinates={ctrl.showCoords}
                giftMark={ctrl.giftMark}
              />
            ) : (
              <FlatCropTitleOverlay
                edgeFade={ctrl.edgeFade}
                fadeBg={customColors?.[0] || theme.palette.background}
                isDarkUi={theme.isDarkUi}
                showCityName={ctrl.showCityName}
                title={ctrl.title}
                subtitle={ctrl.subtitle}
                showCoords={ctrl.showCoords}
                coordinatesFormatted={ctrl.coordinatesFormatted}
                posterFont={ctrl.posterFont}
                giftMark={ctrl.giftMark}
              />
            )}
          </div>

          <div className="pointer-events-auto fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
            {ctrl.formatMenuOpen && (
              <ExportFormatPopover
                listboxId="export-output-size-options"
                coordinatesFormatted={ctrl.coordinatesFormatted}
                sizeDropdownOpen={ctrl.sizeDropdownOpen}
                onSetSizeDropdownOpen={ctrl.setSizeDropdownOpen}
                titleEditorOpen={ctrl.titleEditorOpen}
                onSetTitleEditorOpen={ctrl.setTitleEditorOpen}
                exportCategory={ctrl.category}
                onChangeCategory={ctrl.handleCategoryChange}
                categoryPresets={ctrl.categoryPresets}
                activePreset={ctrl.preset}
                onSelectPreset={(id) => {
                  ctrl.setPresetId(id);
                  ctrl.setSwappedOrientation(false);
                }}
                swapOrient={ctrl.swappedOrientation}
                onToggleSwapOrient={() => ctrl.setSwappedOrientation((s) => !s)}
                showCityName={ctrl.showCityName}
                onToggleShowCityName={() => ctrl.setShowCityName((v) => !v)}
                posterTitle={ctrl.title}
                onChangePosterTitle={ctrl.setTitle}
                posterSubtitle={ctrl.subtitle}
                onChangePosterSubtitle={ctrl.setSubtitle}
                showPosterCoords={ctrl.showCoords}
                onToggleShowPosterCoords={() => ctrl.setShowCoords((v) => !v)}
                giftMark={ctrl.giftMark}
                onChangeGiftMark={ctrl.setGiftMark}
                customPrintSize={{
                  enabled: ctrl.customPrintEnabled,
                  width: ctrl.customPrintW,
                  height: ctrl.customPrintH,
                  unit: ctrl.customPrintUnit,
                  onToggle: ctrl.setCustomPrintEnabled,
                  onChange: ctrl.setCustomPrintSize,
                }}
                extraTitleControls={
                  <>
                    {ctrl.nativeCityName && ctrl.showCityName && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-neutral-800">
                          {m.export.nativeScriptTitle}
                        </span>
                        <button
                          type="button"
                          data-testid="native-script-title-btn"
                          onClick={() =>
                            ctrl.setTitle(
                              ctrl.title === ctrl.nativeCityName
                                ? cityName
                                : ctrl.nativeCityName!
                            )
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                            ctrl.title === ctrl.nativeCityName
                              ? 'border-neutral-950 bg-neutral-950 text-white'
                              : 'border-black/14 bg-white text-neutral-700 hover:border-black/30'
                          }`}
                        >
                          {ctrl.nativeCityName}
                        </button>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-neutral-800">{m.export.edgeFade}</span>
                      <button
                        type="button"
                        role="switch"
                        data-testid="edge-fade-toggle"
                        aria-checked={ctrl.edgeFade}
                        onClick={() => ctrl.setEdgeFade((v) => !v)}
                        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                          ctrl.edgeFade ? 'bg-neutral-950' : 'bg-neutral-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            ctrl.edgeFade ? 'translate-x-[15px]' : 'translate-x-[2px]'
                          }`}
                        />
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      <span className="block font-medium text-neutral-800">{m.export.posterFont}</span>
                      <div className="flex flex-wrap gap-1 text-[10px]">
                        {POSTER_FONT_SPECS.map((spec) => {
                          const fLbl =
                            spec.id === 'serif'
                              ? m.export.fontSerif
                              : spec.id === 'sans'
                                ? m.export.fontSans
                                : spec.id === 'mono'
                                  ? m.export.fontMono
                                  : spec.label;
                          return (
                            <button
                              key={spec.id}
                              type="button"
                              data-testid={`poster-font-${spec.id}`}
                              onClick={() => ctrl.setPosterFont(spec.id)}
                              className={`rounded-md border px-2 py-0.5 font-medium transition ${
                                ctrl.posterFont === spec.id
                                  ? 'border-neutral-950 bg-neutral-950 text-white'
                                  : 'border-black/12 bg-white text-neutral-600 hover:border-black/28 hover:text-neutral-950'
                              }`}
                            >
                              {fLbl}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                }
                onClose={() => {
                  ctrl.setFormatMenuOpen(false);
                  ctrl.setSizeDropdownOpen(false);
                }}
              />
            )}

            {ctrl.holidayMenuOpen && (
              <ExportHolidayPopover
                holidayFrame={ctrl.holidayFrame}
                onChangeHolidayFrame={ctrl.setHolidayFrame}
                holidayGreeting={ctrl.holidayGreeting}
                onChangeHolidayGreeting={ctrl.setHolidayGreeting}
                onClose={() => ctrl.setHolidayMenuOpen(false)}
              />
            )}

            <ExportStep1Toolbar
              category={ctrl.category}
              presetName={ctrl.preset.name}
              formatMenuOpen={ctrl.formatMenuOpen}
              onToggleFormatMenu={() => {
                ctrl.setHolidayMenuOpen(false);
                ctrl.setSizeDropdownOpen(false);
                ctrl.setFormatMenuOpen((v) => !v);
              }}
              holidayFrame={ctrl.holidayFrame}
              onToggleHolidayMenu={ctrl.handleToggleHolidayMenu}
              extraAction={
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDeconstruct();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1.5 font-medium text-neutral-800 hover:bg-neutral-200"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{m.common.cityLayers}</span>
                </button>
              }
              onContinue={ctrl.handleContinue}
              onExit={onClose}
            />
          </div>
        </div>
      )}

      {/* STEP 2: Shared Free Flat Map Download Modal */}
      {ctrl.step === 2 && (
        <ExportStep2ModalShell
          ariaLabel={fmt(m.export.downloadDialogAria, { city: cityName })}
          heading={`${cityName} · ${
            ctrl.holidayFrame !== 'none'
              ? m.holidayThemes[ctrl.holidayFrame]
              : m.themes[themeId].name
          }`}
          presetName={ctrl.preset.name}
          previewUrl={ctrl.previewUrl}
          previewAlt={fmt(m.export.previewAlt, { title: ctrl.title })}
          busy={ctrl.rendering}
          progress={ctrl.progress}
          statusText={ctrl.statusText}
          onBackToStep1={() => ctrl.setStep(1)}
          onClose={onClose}
          bottomLeft={
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {ctrl.holidayFrame === 'none' ? (
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ['poster', m.export.posterStylePoster],
                      ['editorial', m.export.posterStyleEditorial],
                      ['gallery', m.export.posterStyleGallery],
                      ['swiss', m.export.posterStyleSwiss],
                      ['minimal', m.export.posterStyleClean],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`poster-style-${id}`}
                      onClick={() => {
                        ctrl.setPosterStyle(id);
                        ctrl.setPreviewUrl(null);
                        void ctrl.generatePreview(id, undefined, ctrl.posterFont);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        ctrl.posterStyle === id
                          ? 'border-neutral-950 bg-neutral-950 text-white'
                          : 'border-black/12 text-neutral-600 hover:border-black/28'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeconstruct();
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 transition hover:text-neutral-950"
              >
                <span>{m.export.switchToLayeredExport}</span>
              </button>
            </div>
          }
          rightPanel={
            <ExportTierPanel
              variant="flat"
              cityName={cityName}
              presetName={ctrl.preset.name}
              tierDims={ctrl.tierDims}
              quality={ctrl.quality}
              onSelectQuality={ctrl.setQuality}
              busy={ctrl.rendering}
              busyLabel={ctrl.statusText}
              onDownload={() => void ctrl.handleExportDownload()}
              onDownloadPdf={() => void ctrl.handleExportPdf()}
              onDownloadSvg={() => void ctrl.handleExportSvg()}
              svgPrintMarks={ctrl.svgPrintMarks}
              onToggleSvgPrintMarks={() => ctrl.setSvgPrintMarks((v) => !v)}
              onOpenCompare={() => ctrl.setCompareModalOpen(true)}
            />
          }
        />
      )}

      {ctrl.downloadToast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-[60] -translate-x-1/2">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-black/10 bg-white px-5 py-3 text-xs font-semibold text-neutral-950 shadow-[0_12px_36px_rgba(15,23,42,0.18)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 fill-neutral-950 text-white" />
            <span>{ctrl.downloadToast}</span>
          </div>
        </div>
      )}

      {ctrl.compareModalOpen && (
        <FormatCompareModal
          open={ctrl.compareModalOpen}
          onClose={() => ctrl.setCompareModalOpen(false)}
          cityName={cityName}
          presetName={ctrl.preset.name}
          dims1080={`${ctrl.tierDims['1080p'].width} × ${ctrl.tierDims['1080p'].height} px`}
          dimsPrint={`${ctrl.tierDims.print.width} × ${ctrl.tierDims.print.height} px`}
          dims8k={`${ctrl.tierDims['8k'].width} × ${ctrl.tierDims['8k'].height} px`}
          selectedQuality={ctrl.quality}
          onSelectQuality={(q) => ctrl.setQuality(q)}
        />
      )}

      {ctrl.shareModalOpen && (
        <ShareModal
          open={ctrl.shareModalOpen}
          onClose={() => {
            ctrl.setShareModalOpen(false);
            ctrl.setPostDownloadBanner(null);
          }}
          getArtworkSource={ctrl.captureFlatShareSource}
          artworkFit="contain"
          artworkBg={theme.palette.deconstructBgInner}
          postDownloadBanner={ctrl.postDownloadBanner}
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          themeId={themeId}
          lat={camera.lat}
          lng={camera.lng}
          shareUrl={ctrl.resolvedShareUrl}
          initialStyle={ctrl.holidayFrame === 'none' ? 'classic' : ctrl.holidayFrame}
          initialHolidayGreeting={ctrl.holidayGreeting}
        />
      )}
    </>
  );
}
