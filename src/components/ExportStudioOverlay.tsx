/**
 * [INPUT]: 依赖 @/lib/exportEngine 的 renderHighResPoster(Blob)，依赖 @/lib/exportPresets、@/lib/holidayFrames，依赖当前 citySlug 与 ./I18nProvider
 * [OUTPUT]: 对外提供 ExportStudioOverlay 组件（接收 thematic 并透传给导出引擎；饮食专题时注入本地化图例文案；离开 Step 1 时实测取景框 CSS 宽度并传给引擎作为尺度基准）
 * [POS]: components 的平面地图导出流程（Step1 框选构图 → Step2 三档下载），由 StudioWorkspace 打开；尺寸菜单用 listbox 语义，导出 UI 与 DeconstructView 内的导出流程同构
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Frame,
  Gift,
  Layers,
  Loader2,
  Monitor,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  TreePine,
  X,
} from 'lucide-react';
import { EXPORT_PRESETS } from '@/lib/exportPresets';
import {
  formatCoordinates,
  renderHighResPoster,
  renderHighResPosterBlob,
  triggerBlobDownload,
} from '@/lib/exportEngine';
import {
  GIFT_MARK_OPTIONS,
  GIFT_NOTE_PRESETS,
  getGiftMarkSymbol,
  HOLIDAY_GREETING_PRESETS,
  HOLIDAY_THEME_LIST,
  HOLIDAY_THEMES,
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import { getTheme } from '@/lib/themes';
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
import { renderProgressText } from '@/lib/i18n';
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
              <>
                <span className="absolute -left-px -top-px h-3 w-3 border-l-2 border-t-2 border-white" />
                <span className="absolute -right-px -top-px h-3 w-3 border-r-2 border-t-2 border-white" />
                <span className="absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 border-white" />
                <span className="absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 border-white" />

                {/* Live Step 1 Edge Fade Preview matching theme base color */}
                {edgeFade && (() => {
                  const fadeBg = customColors?.[0] || theme.palette.background;
                  return (
                    <>
                      <div
                        className="pointer-events-none absolute inset-x-0 top-0 h-[25%]"
                        style={{
                          background: `linear-gradient(to bottom, ${fadeBg} 0%, transparent 100%)`,
                        }}
                      />
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[25%]"
                        style={{
                          background: `linear-gradient(to top, ${fadeBg} 0%, transparent 100%)`,
                        }}
                      />
                    </>
                  );
                })()}

                {(showCityName && title.trim()) || subtitle.trim() || showCoords ? (
                  <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between">
                    <div
                      className={
                        theme.isDarkUi
                          ? 'text-white drop-shadow'
                          : 'text-neutral-950 drop-shadow-[0_1px_8px_rgba(255,255,255,0.92)]'
                      }
                    >
                      {showCityName && title.trim() && (
                        <div
                          className={`${
                            posterFont === 'sans'
                              ? 'font-sans'
                              : posterFont === 'mono'
                                ? 'font-mono'
                                : 'font-serif'
                          } text-xl font-bold tracking-wider uppercase sm:text-2xl`}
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
                        theme.isDarkUi ? 'text-white' : 'text-neutral-900'
                      }`}
                    >
                      everycitymap.com
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {/* Bottom Floating Framing Controls Pill (1:1 aligned to 04_ref_flat_export_after_switch.png!) */}
          <div className="pointer-events-auto fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
            {/* POPOVER 1: Format, size & title */}
            {formatMenuOpen && (
              <div className="mb-3 w-[368px] max-w-[calc(100vw-2rem)] rounded-2xl border border-black/10 bg-white/98 p-3.5 text-neutral-900 shadow-2xl backdrop-blur-xl">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <SlidersHorizontal className="h-3.5 w-3.5 opacity-70" />
                    {m.export.formatSizeTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFormatMenuOpen(false);
                      setSizeDropdownOpen(false);
                    }}
                    className="rounded-full bg-neutral-950 px-3 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800"
                  >
                    {m.common.done}
                  </button>
                </div>

                {/* Social / Print / Wallpaper tabs */}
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
                      aria-selected={category === catId}
                      onClick={() => {
                        handleCategoryChange(catId);
                        setSizeDropdownOpen(false);
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition ${
                        category === catId
                          ? 'bg-neutral-950 text-white shadow-xs'
                          : 'text-neutral-600 hover:text-neutral-950'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{catLabel}</span>
                    </button>
                  ))}
                </div>

                {/* Size combobox + orientation swap */}
                <div className="relative mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={sizeDropdownOpen}
                    aria-controls="export-output-size-options"
                    aria-label={m.export.outputSizeAria}
                    onClick={() => setSizeDropdownOpen((v) => !v)}
                    className="flex flex-1 items-center justify-between gap-2 truncate rounded-xl border border-black/14 bg-white px-3 py-2 text-left text-xs font-medium text-neutral-900 transition hover:border-black/28"
                  >
                    <span className="truncate">
                      {preset.name} · {preset.subtitle}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 opacity-55 transition-transform ${
                        sizeDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {preset.width !== preset.height && (
                    <button
                      type="button"
                      onClick={() => setSwappedOrientation((s) => !s)}
                      title={m.export.swapOrientation}
                      className={`rounded-xl border p-2 transition ${
                        swappedOrientation
                          ? 'border-neutral-950 bg-neutral-950 text-white'
                          : 'border-black/14 text-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {sizeDropdownOpen && (
                    <div
                      id="export-output-size-options"
                      role="listbox"
                      className="absolute bottom-full left-0 right-0 z-50 mb-1.5 max-h-[260px] overflow-y-auto rounded-xl border border-black/12 bg-white p-1 shadow-2xl"
                    >
                      {categoryPresets.map((p) => {
                        const isPicked = p.id === preset.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            role="option"
                            aria-selected={isPicked}
                            onClick={() => {
                              setPresetId(p.id);
                              setSwappedOrientation(false);
                              setSizeDropdownOpen(false);
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                              isPicked
                                ? 'bg-neutral-100 font-semibold text-neutral-950'
                                : 'text-neutral-700 hover:bg-neutral-50'
                            }`}
                          >
                            <span className="truncate">
                              <span className="font-medium text-neutral-950">
                                {p.name}
                              </span>{' '}
                              <span className="text-neutral-500">· {p.subtitle}</span>
                            </span>
                            {isPicked && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-neutral-950" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Title & layout row */}
                <div className="mt-3 border-t border-black/8 pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-neutral-600">
                      {m.export.titleAndLayout}
                    </span>
                    <button
                      type="button"
                      aria-label={m.export.titleAndLayout}
                      aria-expanded={titleEditorOpen}
                      onClick={() => setTitleEditorOpen((v) => !v)}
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
                          onClick={() => setShowCityName((v) => !v)}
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
                          value={title}
                          onChange={(e) => {
                            const val = e.target.value;
                            userEditedTitleRef.current = val.trim().length > 0 && val !== cityName;
                            setTitle(val);
                          }}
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
                          aria-checked={showCoords}
                          onClick={() => setShowCoords((v) => !v)}
                          className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                            showCoords ? 'bg-neutral-950' : 'bg-neutral-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                              showCoords ? 'translate-x-[15px]' : 'translate-x-[2px]'
                            }`}
                          />
                        </button>
                      </div>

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

                      {/* Gift note / subtitle */}
                      <div className="space-y-1.5 border-t border-black/8 pt-2.5">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-900">
                          <Gift className="h-3 w-3 text-rose-600" />
                          <span>{m.export.giftNoteSubtitle}</span>
                        </span>
                        <input
                          type="text"
                          value={subtitle}
                          onChange={(e) => setSubtitle(e.target.value)}
                          placeholder={m.export.giftNotePlaceholder}
                          maxLength={60}
                          className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-neutral-950"
                        />
                        <div className="flex flex-wrap gap-1">
                          {GIFT_NOTE_PRESETS.map((presetText) => (
                            <button
                              key={presetText}
                              type="button"
                              onClick={() => setSubtitle(presetText)}
                              className={`rounded-full border px-2 py-0.5 text-[10px] transition ${
                                subtitle === presetText
                                  ? 'border-neutral-950 bg-neutral-950 text-white'
                                  : 'border-black/12 bg-white text-neutral-700 hover:bg-neutral-100'
                              }`}
                            >
                              {presetText}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Holiday / gift mark */}
                      <div className="space-y-1 pt-0.5">
                        <span className="text-[11px] font-medium text-neutral-500">
                          {m.export.holidayGiftMark}
                        </span>
                        <div className="grid grid-cols-4 gap-1" role="group">
                          {GIFT_MARK_OPTIONS.map((opt) => {
                            const pressed = giftMark === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={pressed}
                                onClick={() => setGiftMark(opt.id)}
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
                    </div>
                  )}
                </div>

                <div className="mt-2.5 text-[11px] text-neutral-500">
                  {fmt(m.export.formatFooterNote, { subtitle: preset.subtitle })}
                </div>
              </div>
            )}

            {/* POPOVER 2: Holiday Card Frame (aligned 1:1 with everycitymap.com!) */}
            {holidayMenuOpen && (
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
                        setHolidayFrame('none');
                        setHolidayMenuOpen(false);
                      }}
                      className="text-[11px] font-medium text-neutral-500 hover:text-neutral-950"
                    >
                      {m.common.turnOff}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHolidayMenuOpen(false)}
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
                        onClick={() => setHolidayFrame(ht.id)}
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
                    onChange={(e) => setHolidayGreeting(e.target.value)}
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
                      onClick={() => setHolidayGreeting(msg)}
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
            )}

            {/* Bottom Step 1 Framing Toolbar */}
            <div className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white/96 p-1.5 text-xs text-neutral-900 shadow-2xl backdrop-blur-xl">
              <button
                type="button"
                onClick={() => {
                  setHolidayMenuOpen(false);
                  setSizeDropdownOpen(false);
                  setFormatMenuOpen((v) => !v);
                }}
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
                <span>{preset.name}</span>
                <ChevronUp
                  className={`h-3.5 w-3.5 opacity-55 transition-transform ${
                    formatMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* Holiday Card Frame Button */}
              <button
                type="button"
                onClick={handleToggleHolidayMenu}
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
                    style={{
                      backgroundColor: HOLIDAY_THEMES[holidayFrame].dotColor,
                    }}
                  />
                )}
                <span>
                  {holidayFrame !== 'none' ? m.holidayThemes[holidayFrame] : m.export.holidayBtn}
                </span>
              </button>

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

              <button
                type="button"
                onClick={handleContinue}
                className="inline-flex items-center gap-1 rounded-full bg-neutral-950 px-4 py-1.5 font-semibold text-white transition hover:bg-neutral-800"
              >
                <span>{m.common.continue}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label={m.export.exitFraming}
                className="rounded-full p-1.5 text-neutral-500 hover:bg-black/6 hover:text-neutral-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Reference-Aligned Free Flat Map Download Modal */}
      {step === 2 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => !rendering && onClose()}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={fmt(m.export.downloadDialogAria, { city: cityName })}
            className="flex max-h-[92vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
          >
            {/* Borderless Breadcrumb Header */}
            <div className="flex items-center justify-between px-7 pt-5 pb-2">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={rendering}
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/12 bg-white px-3 py-1 font-medium text-neutral-600 transition hover:border-black/25 hover:bg-neutral-50 hover:text-neutral-950"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{fmt(m.export.step1Frame, { preset: preset.name })}</span>
                </button>
                <span className="text-neutral-400">→</span>
                <span className="rounded-full bg-neutral-950 px-3.5 py-1 font-semibold text-white">
                  {m.export.step2Download}
                </span>
              </div>
              <button
                type="button"
                disabled={rendering}
                onClick={onClose}
                aria-label={m.common.close}
                className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Title row */}
            <div className="flex items-baseline justify-between px-7 pt-2 pb-1">
              <h2 className="text-[22px] font-bold tracking-tight text-neutral-950">
                {cityName} · {holidayFrame !== 'none' ? m.holidayThemes[holidayFrame] : m.themes[themeId].name}
              </h2>
              <span className="text-xl font-bold tracking-tight text-neutral-950">
                {m.common.free}
              </span>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-7 overflow-y-auto px-7 pt-3 pb-7 md:grid-cols-12">
              {/* Left Floating Preview */}
              <div className="flex flex-col justify-between md:col-span-6">
                <div className="relative flex min-h-[340px] flex-1 items-center justify-center py-2">
                  {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt={fmt(m.export.previewAlt, { title })}
                      className="max-h-[54vh] max-w-full rounded-[3px] object-contain shadow-[0_12px_36px_rgba(15,23,42,0.14)] ring-1 ring-black/6"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-xs text-neutral-500">
                      <Loader2 className="h-5 w-5 animate-spin text-neutral-800" />
                      <span>{statusText || m.export.generatingPreview}</span>
                    </div>
                  )}
                  {rendering && previewUrl && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-white/85 p-4 text-center backdrop-blur-xs">
                      <Loader2 className="h-6 w-6 animate-spin text-neutral-950" />
                      <div className="mt-2 text-xs font-semibold text-neutral-900">
                        {statusText}
                      </div>
                      <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-neutral-200">
                        <div
                          className="h-full rounded-full bg-neutral-950 transition-all duration-200"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Classic Poster Style Pills (when not in Holiday mode) + Switch to layered city section */}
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
              </div>

              {/* Right Column: Reference-Aligned Free Resolution Tiers */}
              <div className="flex flex-col justify-between gap-3 md:col-span-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50/85 via-teal-50/55 to-emerald-50/70 px-3.5 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-950">
                      <TreePine className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span className="truncate">
                        {m.export.holidayBannerText}
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100/95 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                      <Sparkles className="h-3 w-3" />
                      <span>{m.export.free100Badge}</span>
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={rendering}
                      onClick={() => setQuality('1080p')}
                      className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
                        quality === '1080p'
                          ? 'border-2 border-neutral-950 bg-white'
                          : 'border-black/12 bg-white hover:border-black/28'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-bold tracking-tight text-neutral-950">
                          {m.export.tier1Title}
                        </span>
                        <span className="rounded-md bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-800">
                          {m.common.free}
                        </span>
                      </div>
                      <p className="m-0 text-xs leading-relaxed text-neutral-500">
                        {fmt(m.export.tier1Desc, { preset: preset.name, w: tierDims['1080p'].width, h: tierDims['1080p'].height })}
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={rendering}
                      onClick={() => setQuality('print')}
                      className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
                        quality === 'print'
                          ? 'border-2 border-neutral-950 bg-white'
                          : 'border-black/12 bg-white hover:border-black/28'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-bold tracking-tight text-neutral-950">
                          {m.export.tier2Title}
                        </span>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="rounded-full border border-black/12 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600">
                            {m.export.noAccountNeeded}
                          </span>
                          <span className="text-sm font-bold text-neutral-950">
                            {m.common.free}
                          </span>
                        </div>
                      </div>
                      <p className="m-0 text-xs leading-relaxed text-neutral-500">
                        {fmt(m.export.tier2DescFlat, { city: cityName, preset: preset.name, w: tierDims.print.width, h: tierDims.print.height })}
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={rendering}
                      onClick={() => setQuality('8k')}
                      className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
                        quality === '8k'
                          ? 'border-2 border-neutral-950 bg-white'
                          : 'border-black/12 bg-white hover:border-black/28'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[15px] font-bold tracking-tight text-neutral-950">
                          <Sparkles className="h-4 w-4 shrink-0 text-neutral-800" />
                          <span>{m.export.tier3Title}</span>
                        </span>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="rounded-full bg-neutral-950 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                            {m.export.bestFor8k}
                          </span>
                          <span className="text-sm font-bold text-neutral-950">
                            {m.common.free}
                          </span>
                        </div>
                      </div>
                      <p className="m-0 text-xs leading-relaxed text-neutral-500">
                        {fmt(m.export.tier3DescFlat, { w: tierDims['8k'].width, h: tierDims['8k'].height })}
                      </p>
                    </button>
                  </div>
                </div>

                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    disabled={rendering}
                    onClick={() => void handleExportDownload()}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-neutral-800 disabled:opacity-65"
                  >
                    {rendering ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : quality === '1080p' ? (
                      <Download className="h-4 w-4" />
                    ) : quality === 'print' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    <span>
                      {rendering
                        ? statusText
                        : quality === '1080p'
                          ? m.export.btnDownload1080p
                          : quality === 'print'
                            ? m.export.btnDownload300dpi
                            : m.export.btnDownload8k}
                    </span>
                  </button>
                  <div className="flex items-center justify-between px-1 text-xs text-neutral-500">
                    <span>{m.export.noPaymentSub}</span>
                    <button
                      type="button"
                      disabled={rendering}
                      onClick={() => setCompareModalOpen(true)}
                      className="inline-flex items-center gap-1 font-medium text-neutral-600 transition hover:text-neutral-950 disabled:opacity-50"
                    >
                      <span>{m.export.compareAllPlans}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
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
