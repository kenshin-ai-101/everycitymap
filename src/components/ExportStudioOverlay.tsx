/**
 * [INPUT]: 依赖 @/lib/exportEngine 的 renderHighResPoster(Blob)，依赖 @/lib/exportPresets、@/lib/holidayFrames、./ExportTierPanel、./ExportStep1Popovers，依赖当前 citySlug 与 ./I18nProvider
 * [OUTPUT]: 对外提供 ExportStudioOverlay 组件（接收 thematic 并透传给导出引擎；饮食专题时注入本地化图例文案；离开 Step 1 时实测取景框 CSS 宽度并传给引擎作为尺度基准）
 * [POS]: components 的平面地图导出流程（Step1 框选构图 → Step2 三档下载），由 StudioWorkspace 打开；Step 1 与 Step 2 均复用共享导出外壳
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Layers } from 'lucide-react';
import { EXPORT_PRESETS } from '@/lib/exportPresets';
import {
  formatCoordinates,
  renderHighResPoster,
  renderHighResPosterBlob,
  triggerBlobDownload,
} from '@/lib/exportEngine';
import {
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import { getTheme } from '@/lib/themes';
import {
  ExportFormatPopover,
  ExportHolidayPopover,
  ExportStep1Toolbar,
  FlatCropTitleOverlay,
} from './ExportStep1Popovers';
import { ExportStep2ModalShell, ExportTierPanel } from './ExportTierPanel';
import { HolidayCardOverlay } from './HolidayCardOverlay';
import { ShareModal } from './ShareModal';
import { FormatCompareModal } from './FormatCompareModal';
import { useI18n } from './I18nProvider';
import type { ThematicState } from '@/lib/thematic';
import { isLabeledCuisine, prettifyCuisine } from '@/lib/thematic/food';
import { computeTierDims, TIER_HAS_SIGNATURE, type ExportTier } from '@/lib/exportTiers';
import type { FoodLegendLabels } from '@/lib/thematic/foodLegend';
import type { PublicLifeLegendLabels } from '@/lib/thematic/publicLifeLegend';
import type { PublicLifeGroupId } from '@/lib/thematic';
import type { CityBoundaryGeometry } from '@/lib/cityBoundary';
import { renderProgressText } from '@/lib/i18n/runtime';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  ExportCategory,
  GpxRoute,
  MapLayerVisibility,
  PosterFontStyle,
  PosterOverlayStyle,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';

interface ExportStudioOverlayProps {
  citySlug: string;
  cityBounds?: BBox;
  cityBoundary?: CityBoundaryGeometry | null;
  cityName: string;
  country: string;
  camera: CameraState;
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  thematic?: ThematicState;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  timezone: string;
  route?: GpxRoute | null;
  shareUrl?: string;
  /** When switched from 3D "Switch to flat map export →", jumps straight into Holiday Card Frame mode */
  initialHolidayFrame?: HolidayFrameId;
  initialHolidayGreeting?: string;
  autoOpenHolidayMenu?: boolean;
  onClose: () => void;
  onOpenDeconstruct: () => void;
}

type QualityScale = ExportTier;

export function ExportStudioOverlay({
  citySlug,
  cityBounds,
  cityBoundary,
  cityName,
  country,
  camera,
  themeId,
  customColors,
  thematic,
  mode,
  layers,
  atmosphere,
  timezone,
  route,
  shareUrl,
  initialHolidayFrame = 'none',
  initialHolidayGreeting = 'Merry Christmas 2026',
  autoOpenHolidayMenu = false,
  onClose,
  onOpenDeconstruct,
}: ExportStudioOverlayProps) {
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const { m, fmt } = useI18n();

  // 饮食版图海报图例：文案随界面语言，统计由导出引擎从海报自身的离屏地图计算
  const foodLegend = useMemo<FoodLegendLabels | undefined>(
    () =>
      thematic?.id === 'food'
        ? {
            title: m.thematic.foodName,
            summary: (venues, tagged) => fmt(m.thematic.foodVenues, { venues, tagged }),
            group: (id) => m.cuisineGroups[id],
            cuisine: (c) => (isLabeledCuisine(c) ? m.cuisines[c] : prettifyCuisine(c)),
            signature: m.thematic.foodSignature,
            source: '© OpenStreetMap contributors · VersaTiles',
          }
        : undefined,
    [thematic?.id, m, fmt]
  );
  const publicLifeLegend = useMemo<PublicLifeLegendLabels | undefined>(
    () =>
      thematic?.id === 'publicLife'
        ? {
            title: m.thematic.publicLifeName,
            summary: (count) => fmt(m.thematic.publicLifeCount, { count }),
            group: (id: PublicLifeGroupId) =>
              id === 'parks'
                ? m.thematic.publicLifeParks
                : id === 'sports'
                  ? m.thematic.publicLifeSports
                  : m.thematic.publicLifeCulture,
            source: '© OpenStreetMap contributors · VersaTiles',
          }
        : undefined,
    [thematic?.id, m, fmt]
  );
  const startsInHoliday = initialHolidayFrame !== 'none';

  const [step, setStep] = useState<1 | 2>(1);
  const [category, setCategory] = useState<ExportCategory>('print');
  const [presetId, setPresetId] = useState<string>(
    startsInHoliday ? 'print-a4' : 'print-square-18'
  );
  const [swappedOrientation, setSwappedOrientation] = useState(false);

  // Format, Title & Holiday Popover state (aligned 1:1 with everycitymap.com)
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [sizeDropdownOpen, setSizeDropdownOpen] = useState(false);
  const [titleEditorOpen, setTitleEditorOpen] = useState(false);
  const [holidayMenuOpen, setHolidayMenuOpen] = useState(
    startsInHoliday && autoOpenHolidayMenu
  );

  // Poster Typography & Holiday Card Frame state
  const [posterStyle, setPosterStyle] = useState<PosterOverlayStyle>('editorial');
  const [posterFont, setPosterFont] = useState<PosterFontStyle>('serif');
  const [showCityName, setShowCityName] = useState(true);
  const [title, setTitle] = useState(cityName);
  const userEditedTitleRef = useRef(false);
  const [subtitle, setSubtitle] = useState('');

  // Automatically keep poster title synced whenever map coordinates resolve to a new city
  useEffect(() => {
    if (!userEditedTitleRef.current) {
      setTitle(cityName);
    }
  }, [cityName]);
  const [showCoords, setShowCoords] = useState(true);
  const [edgeFade, setEdgeFade] = useState(false);
  const [giftMark, setGiftMark] = useState<GiftMarkId>('none');
  const [holidayFrame, setHolidayFrame] = useState<HolidayFrameId>(initialHolidayFrame);
  const [holidayGreeting, setHolidayGreeting] = useState(initialHolidayGreeting);
  const [quality, setQuality] = useState<QualityScale>('1080p');

  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewReqIdRef = useRef(0);
  // Step 1 取景框的实测 CSS 宽度：预览与各档成品共享的尺度基准（见 exportEngine“统一画面尺度”）
  const frameBoxRef = useRef<HTMLDivElement | null>(null);
  const [frameCssWidth, setFrameCssWidth] = useState<number | undefined>(undefined);

  // Post-download auto-Share & confirmation toast
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [downloadToast, setDownloadToast] = useState<string | null>(null);
  const [postDownloadBanner, setPostDownloadBanner] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showDownloadToast = useCallback((msg: string) => {
    setDownloadToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setDownloadToast(null), 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const resolvedShareUrl = useMemo(() => {
    if (shareUrl) return shareUrl;
    if (typeof window !== 'undefined') return window.location.href;
    return `https://everycitymap.com/studio/${citySlug}`;
  }, [shareUrl, citySlug]);

  const coordinatesFormatted = useMemo(
    () => formatCoordinates(camera.lat, camera.lng),
    [camera.lat, camera.lng]
  );

  const categoryPresets = useMemo(
    () => EXPORT_PRESETS.filter((p) => p.category === category),
    [category]
  );

  const preset = useMemo(
    () => EXPORT_PRESETS.find((p) => p.id === presetId) ?? categoryPresets[0],
    [presetId, categoryPresets]
  );

  const baseW = swappedOrientation ? preset.height : preset.width;
  const baseH = swappedOrientation ? preset.width : preset.height;
  const aspect = baseW / Math.max(1, baseH);

  const tierDims = useMemo(
    () => computeTierDims(preset, baseW, baseH, 'flat'),
    [preset, baseW, baseH]
  );

  const targetDims = tierDims[quality];

  const handleCategoryChange = (cat: ExportCategory) => {
    setCategory(cat);
    const first = EXPORT_PRESETS.find((p) => p.category === cat);
    if (first) {
      setPresetId(first.id);
      setSwappedOrientation(false);
    }
  };

  const handleToggleHolidayMenu = () => {
    setFormatMenuOpen(false);
    setSizeDropdownOpen(false);
    if (holidayFrame === 'none') {
      setHolidayFrame('pure-gold');
      if (aspect >= 0.95) {
        setCategory('print');
        setPresetId('print-a4');
        setSwappedOrientation(false);
      }
      setHolidayMenuOpen(true);
    } else {
      setHolidayMenuOpen((v) => !v);
    }
  };

  const generatePreview = useCallback(
    async (
      nextStyle = posterStyle,
      withSignature?: boolean,
      nextFont = posterFont
    ) => {
      const reqId = ++previewReqIdRef.current;
      const includeSig =
        withSignature !== undefined ? withSignature : TIER_HAS_SIGNATURE[quality];
      setRendering(true);
      setProgress(12);
      setStatusText(m.export.preparingPreview);
      try {
        const pMax = 1080;
        const s = Math.min(1, pMax / Math.max(baseW, baseH));
        const url = await renderHighResPoster({
          width: Math.round(baseW * s),
          height: Math.round(baseH * s),
          camera,
          themeId,
          customColors,
          thematic,
          citySlug,
          cityBounds,
          cityBoundary,
          mode,
          layers,
          atmosphere,
          timezone,
          route,
          posterStyle: nextStyle,
          posterFont: nextFont,
          title,
          showCityName,
          subtitle,
          showCoords,
          giftMark,
          holidayFrame,
          holidayGreeting,
          includeSignature: includeSig,
          edgeFade,
          foodLegend,
          publicLifeLegend,
          frameCssWidth,
          onProgress: (p) => {
            if (previewReqIdRef.current !== reqId) return;
            setProgress(p);
            setStatusText(renderProgressText(m, p));
          },
        });
        if (previewReqIdRef.current !== reqId) return;
        setPreviewUrl(url);
      } finally {
        if (previewReqIdRef.current === reqId) {
          setRendering(false);
        }
      }
    },
    [
      quality,
      posterStyle,
      posterFont,
      baseW,
      baseH,
      camera,
      themeId,
      customColors,
      thematic,
      citySlug,
      cityBounds,
      cityBoundary,
      mode,
      layers,
      atmosphere,
      timezone,
      route,
      title,
      showCityName,
      subtitle,
      showCoords,
      edgeFade,
      giftMark,
      holidayFrame,
      holidayGreeting,
      m,
      foodLegend,
      publicLifeLegend,
      frameCssWidth,
    ]
  );

  const isFlat1080p = TIER_HAS_SIGNATURE[quality];
  useEffect(() => {
    if (step !== 2) return;
    const t = setTimeout(() => {
      void generatePreview(posterStyle, isFlat1080p, posterFont);
    }, 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFlat1080p, step, edgeFade, posterFont]);

  const handleContinue = () => {
    setFormatMenuOpen(false);
    setSizeDropdownOpen(false);
    setHolidayMenuOpen(false);
    setPreviewUrl(null);
    const w = frameBoxRef.current?.getBoundingClientRect().width;
    if (w && w > 0) setFrameCssWidth(w);
    setStep(2);
  };

  const handleExportDownload = async () => {
    setRendering(true);
    setProgress(8);
    setStatusText(fmt(m.export.renderingPng, { w: targetDims.width, h: targetDims.height }));
    try {
      const blob = await renderHighResPosterBlob({
        width: targetDims.width,
        height: targetDims.height,
        camera,
        themeId,
        customColors,
        thematic,
        citySlug,
        cityBounds,
        cityBoundary,
        mode,
        layers,
        atmosphere,
        timezone,
        route,
        posterStyle,
        posterFont,
        title,
        showCityName,
        subtitle,
        showCoords,
        giftMark,
        holidayFrame,
        holidayGreeting,
        includeSignature: TIER_HAS_SIGNATURE[quality],
        edgeFade,
        foodLegend,
        publicLifeLegend,
        frameCssWidth,
        onProgress: (p) => {
          setProgress(p);
          setStatusText(renderProgressText(m, p));
        },
      });
      const holidaySuffix = holidayFrame !== 'none' ? `-${holidayFrame}` : '';
      triggerBlobDownload(
        blob,
        `everycitymap-${citySlug}-${themeId}${holidaySuffix}-${targetDims.width}x${targetDims.height}.png`
      );

      // Auto-pop Share this map + confirmation toast matching everycitymap.com!
      const tierLabel =
        quality === '1080p'
          ? m.export.tierLabel1080p
          : quality === 'print'
            ? m.export.tierLabelPrint
            : m.export.tierLabel8k;
      showDownloadToast(
        fmt(m.export.downloadedToast, {
          preset: preset.name,
          w: targetDims.width,
          h: targetDims.height,
        })
      );
      setPostDownloadBanner({
        message: fmt(m.export.postDownloadMsg, { tier: tierLabel, city: cityName }),
        actionLabel: quality === '8k' ? m.export.exportAnotherSize : m.export.downloadFree8k,
        onAction: () => {
          setShareModalOpen(false);
          setPostDownloadBanner(null);
          if (quality === '8k') {
            setStep(1);
          } else {
            setQuality('8k');
            setStep(2);
          }
        },
      });
      setStep(1);
      setShareModalOpen(true);
    } finally {
      setRendering(false);
    }
  };

  const captureFlatShareSource = useCallback(async (): Promise<HTMLImageElement | null> => {
    if (!previewUrl) return null;
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = previewUrl;
    });
  }, [previewUrl]);

  const frameStyle = useMemo(() => {
    if (aspect >= 1) {
      return {
        width: `min(74vw, calc(72vh * ${aspect.toFixed(4)}))`,
        aspectRatio: `${baseW} / ${baseH}`,
      };
    }
    return {
      height: `min(72vh, calc(74vw / ${aspect.toFixed(4)}))`,
      aspectRatio: `${baseW} / ${baseH}`,
    };
  }, [aspect, baseW, baseH]);

  return (
    <>
      {/* STEP 1: Live Interactive Crop Frame over draggable map (supports Classic & Holiday Card Frame!) */}
      {step === 1 && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center">
          {/* Transparent Crop Window with dark outer scrim */}
          <div
            ref={frameBoxRef}
            style={{
              ...frameStyle,
              boxShadow: '0 0 0 9999px rgba(10, 12, 16, 0.56)',
            }}
            className="pointer-events-none relative rounded-[2px] border border-white/80 transition-all duration-200"
          >
            {/* Top-left subtle guide text */}
            <div className="absolute -top-7 left-0 z-10 whitespace-nowrap text-xs font-medium text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
              Drag &amp; zoom the live map to frame your city
            </div>

            {holidayFrame !== 'none' ? (
              <HolidayCardOverlay
                frameId={holidayFrame}
                cityName={title}
                showCityName={showCityName}
                greeting={holidayGreeting || subtitle}
                coordinatesText={coordinatesFormatted}
                showCoordinates={showCoords}
                giftMark={giftMark}
              />
            ) : (
              <FlatCropTitleOverlay
                edgeFade={edgeFade}
                fadeBg={customColors?.[0] || theme.palette.background}
                isDarkUi={theme.isDarkUi}
                showCityName={showCityName}
                title={title}
                subtitle={subtitle}
                showCoords={showCoords}
                coordinatesFormatted={coordinatesFormatted}
                posterFont={posterFont}
                giftMark={giftMark}
              />
            )}
          </div>

          {/* Bottom Floating Framing Controls Pill (shared Step 1 popovers & toolbar) */}
          <div className="pointer-events-auto fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
            {formatMenuOpen && (
              <ExportFormatPopover
                listboxId="export-output-size-options"
                coordinatesFormatted={coordinatesFormatted}
                sizeDropdownOpen={sizeDropdownOpen}
                onSetSizeDropdownOpen={setSizeDropdownOpen}
                titleEditorOpen={titleEditorOpen}
                onSetTitleEditorOpen={setTitleEditorOpen}
                exportCategory={category}
                onChangeCategory={handleCategoryChange}
                categoryPresets={categoryPresets}
                activePreset={preset}
                onSelectPreset={(id) => {
                  setPresetId(id);
                  setSwappedOrientation(false);
                }}
                swapOrient={swappedOrientation}
                onToggleSwapOrient={() => setSwappedOrientation((s) => !s)}
                showCityName={showCityName}
                onToggleShowCityName={() => setShowCityName((v) => !v)}
                posterTitle={title}
                onChangePosterTitle={(val) => {
                  userEditedTitleRef.current = val.trim().length > 0 && val !== cityName;
                  setTitle(val);
                }}
                posterSubtitle={subtitle}
                onChangePosterSubtitle={setSubtitle}
                showPosterCoords={showCoords}
                onToggleShowPosterCoords={() => setShowCoords((v) => !v)}
                giftMark={giftMark}
                onChangeGiftMark={setGiftMark}
                extraTitleControls={
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-neutral-800">{m.export.edgeFade}</span>
                      <button
                        type="button"
                        role="switch"
                        data-testid="edge-fade-toggle"
                        aria-checked={edgeFade}
                        onClick={() => setEdgeFade((v) => !v)}
                        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                          edgeFade ? 'bg-neutral-950' : 'bg-neutral-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            edgeFade ? 'translate-x-[15px]' : 'translate-x-[2px]'
                          }`}
                        />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-neutral-800">{m.export.posterFont}</span>
                      <div className="inline-flex rounded-lg border border-black/12 bg-white p-0.5 text-[10px]">
                        {(
                          [
                            ['serif', m.export.fontSerif],
                            ['sans', m.export.fontSans],
                            ['mono', m.export.fontMono],
                          ] as const
                        ).map(([fId, fLbl]) => (
                          <button
                            key={fId}
                            type="button"
                            data-testid={`poster-font-${fId}`}
                            onClick={() => setPosterFont(fId)}
                            className={`rounded-md px-2 py-0.5 font-medium transition ${
                              posterFont === fId
                                ? 'bg-neutral-950 text-white'
                                : 'text-neutral-600 hover:text-neutral-950'
                            }`}
                          >
                            {fLbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                }
                onClose={() => {
                  setFormatMenuOpen(false);
                  setSizeDropdownOpen(false);
                }}
              />
            )}

            {holidayMenuOpen && (
              <ExportHolidayPopover
                holidayFrame={holidayFrame}
                onChangeHolidayFrame={setHolidayFrame}
                holidayGreeting={holidayGreeting}
                onChangeHolidayGreeting={setHolidayGreeting}
                onClose={() => setHolidayMenuOpen(false)}
              />
            )}

            <ExportStep1Toolbar
              category={category}
              presetName={preset.name}
              formatMenuOpen={formatMenuOpen}
              onToggleFormatMenu={() => {
                setHolidayMenuOpen(false);
                setSizeDropdownOpen(false);
                setFormatMenuOpen((v) => !v);
              }}
              holidayFrame={holidayFrame}
              onToggleHolidayMenu={handleToggleHolidayMenu}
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
              onContinue={handleContinue}
              onExit={onClose}
            />
          </div>
        </div>
      )}

      {/* STEP 2: Shared Free Flat Map Download Modal */}
      {step === 2 && (
        <ExportStep2ModalShell
          ariaLabel={fmt(m.export.downloadDialogAria, { city: cityName })}
          heading={`${cityName} · ${
            holidayFrame !== 'none' ? m.holidayThemes[holidayFrame] : m.themes[themeId].name
          }`}
          presetName={preset.name}
          previewUrl={previewUrl}
          previewAlt={fmt(m.export.previewAlt, { title })}
          busy={rendering}
          progress={progress}
          statusText={statusText}
          onBackToStep1={() => setStep(1)}
          onClose={onClose}
          bottomLeft={
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {holidayFrame === 'none' ? (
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
                        setPosterStyle(id);
                        setPreviewUrl(null);
                        void generatePreview(id, undefined, posterFont);
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        posterStyle === id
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
              presetName={preset.name}
              tierDims={tierDims}
              quality={quality}
              onSelectQuality={setQuality}
              busy={rendering}
              busyLabel={statusText}
              onDownload={() => void handleExportDownload()}
              onOpenCompare={() => setCompareModalOpen(true)}
            />
          }
        />
      )}

      {/* Post-Download Confirmation Toast */}
      {downloadToast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-[60] -translate-x-1/2">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-black/10 bg-white px-5 py-3 text-xs font-semibold text-neutral-950 shadow-[0_12px_36px_rgba(15,23,42,0.18)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 fill-neutral-950 text-white" />
            <span>{downloadToast}</span>
          </div>
        </div>
      )}

      {/* Compare All Export Formats Modal */}
      <FormatCompareModal
        open={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        cityName={cityName}
        presetName={preset.name}
        dims1080={`${tierDims['1080p'].width} × ${tierDims['1080p'].height} px`}
        dimsPrint={`${tierDims.print.width} × ${tierDims.print.height} px`}
        dims8k={`${tierDims['8k'].width} × ${tierDims['8k'].height} px`}
        selectedQuality={quality}
        onSelectQuality={(q) => setQuality(q)}
      />

      {/* Post-Download Auto Share Modal */}
      <ShareModal
        open={shareModalOpen}
        onClose={() => {
          setShareModalOpen(false);
          setPostDownloadBanner(null);
        }}
        getArtworkSource={captureFlatShareSource}
        artworkFit="contain"
        artworkBg={theme.palette.deconstructBgInner}
        postDownloadBanner={postDownloadBanner}
        citySlug={citySlug}
        cityName={cityName}
        country={country}
        themeId={themeId}
        lat={camera.lat}
        lng={camera.lng}
        shareUrl={resolvedShareUrl}
        initialStyle={holidayFrame === 'none' ? 'classic' : holidayFrame}
        initialHolidayGreeting={holidayGreeting}
      />
    </>
  );
}
