/**
 * [INPUT]: 依赖 react、@/lib/exportEngine、@/lib/exportPackaging、@/lib/exportPresets、@/lib/exportTiers、@/lib/holidayFrames、@/lib/i18n/runtime、@/lib/pdfExport、@/lib/svgPosterExport、@/lib/thematic/food、@/lib/themes、./I18nProvider 与 @/lib/types
 * [OUTPUT]: 对外提供 ExportStudioOverlayProps、useFlatExportController Hook，封装平面地图两步导出的画幅、排版、专题图例、预览合成与 PNG/PDF/矢量 SVG 下载状态流
 * [POS]: components 的平面导出状态与渲染控制器，由 ExportStudioOverlay 挂载以保持弹窗渲染壳层精简
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { getCityBySlug } from '@/lib/cities';
import type { CityBoundaryGeometry } from '@/lib/cityBoundary';
import type { CustomStoryPin } from '@/lib/customStoryPins';
import {
  renderHighResPoster,
  renderHighResPosterBlob,
  renderHighResPosterCanvas,
} from '@/lib/exportEngine';
import { formatCoordinates, triggerBlobDownload } from '@/lib/exportPackaging';
import { EXPORT_PRESETS } from '@/lib/exportPresets';
import { computeTierDims, TIER_HAS_SIGNATURE, type ExportTier } from '@/lib/exportTiers';
import type { GiftMarkId, HolidayFrameId } from '@/lib/holidayFrames';
import { renderProgressText } from '@/lib/i18n/runtime';
import { buildCustomPrintPreset, type PhysicalPrintUnit } from '@/lib/mapScale';
import { canvasToPrintPdfBlob } from '@/lib/pdfExport';
import { ensurePosterFontLoaded } from '@/lib/posterTypography';
import { renderVectorPosterSvgBlob } from '@/lib/svgPosterExport';
import type { PublicLifeGroupId, ThematicState } from '@/lib/thematic';
import { isLabeledCuisine, prettifyCuisine } from '@/lib/thematic/food';
import type { FoodLegendLabels } from '@/lib/thematic/foodLegend';
import type { PublicLifeLegendLabels } from '@/lib/thematic/publicLifeLegend';
import { getTheme } from '@/lib/themes';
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
import { useI18n } from './I18nProvider';

export interface ExportStudioOverlayProps {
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
  customPins?: CustomStoryPin[];
  showJourneyLine?: boolean;
  shareUrl?: string;
  /** When switched from 3D "Switch to flat map export →", jumps straight into Holiday Card Frame mode */
  initialHolidayFrame?: HolidayFrameId;
  initialHolidayGreeting?: string;
  autoOpenHolidayMenu?: boolean;
  onApplyRadiusKm?: (radiusKm: number) => void;
  onClose: () => void;
  onOpenDeconstruct: () => void;
}

export function useFlatExportController(
  props: ExportStudioOverlayProps,
  frameBoxRef: RefObject<HTMLDivElement | null>
) {
  const {
    citySlug,
    cityBounds,
    cityBoundary,
    cityName,
    camera,
    themeId,
    customColors,
    thematic,
    mode,
    layers,
    atmosphere,
    timezone,
    route,
    customPins,
    showJourneyLine = true,
    shareUrl,
    initialHolidayFrame = 'none',
    initialHolidayGreeting = 'Merry Christmas 2026',
    autoOpenHolidayMenu = false,
  } = props;

  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const { m, fmt } = useI18n();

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
  const [customPrintEnabled, setCustomPrintEnabled] = useState(false);
  const [customPrintW, setCustomPrintW] = useState(50);
  const [customPrintH, setCustomPrintH] = useState(70);
  const [customPrintUnit, setCustomPrintUnit] = useState<PhysicalPrintUnit>('cm');
  const [swappedOrientation, setSwappedOrientation] = useState(false);

  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [sizeDropdownOpen, setSizeDropdownOpen] = useState(false);
  const [titleEditorOpen, setTitleEditorOpen] = useState(false);
  const [holidayMenuOpen, setHolidayMenuOpen] = useState(
    startsInHoliday && autoOpenHolidayMenu
  );

  const [posterStyle, setPosterStyle] = useState<PosterOverlayStyle>('editorial');
  const [posterFont, setPosterFontState] = useState<PosterFontStyle>('serif');
  const setPosterFont = useCallback((next: PosterFontStyle) => {
    setPosterFontState(next);
    void ensurePosterFontLoaded(next);
  }, []);
  const [showCityName, setShowCityName] = useState(true);
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  const title = customTitle ?? cityName;
  const nativeCityName = useMemo(() => {
    const raw = getCityBySlug(citySlug)?.nativeName?.trim();
    return raw && raw !== cityName ? raw : null;
  }, [citySlug, cityName]);
  const setTitle = useCallback(
    (val: string) => {
      setCustomTitle(val === cityName ? null : val);
    },
    [cityName]
  );
  const [subtitle, setSubtitle] = useState('');
  const [showCoords, setShowCoords] = useState(true);
  const [svgPrintMarks, setSvgPrintMarks] = useState(false);
  const [edgeFade, setEdgeFade] = useState(false);
  const [giftMark, setGiftMark] = useState<GiftMarkId>('none');
  const [holidayFrame, setHolidayFrame] = useState<HolidayFrameId>(initialHolidayFrame);
  const [holidayGreeting, setHolidayGreeting] = useState(initialHolidayGreeting);
  const [quality, setQuality] = useState<ExportTier>('1080p');

  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const previewReqIdRef = useRef(0);
  const [frameCssWidth, setFrameCssWidth] = useState<number | undefined>(undefined);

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

  const preset = useMemo(() => {
    if (category === 'print' && customPrintEnabled) {
      return buildCustomPrintPreset(customPrintW, customPrintH, customPrintUnit);
    }
    return EXPORT_PRESETS.find((p) => p.id === presetId) ?? categoryPresets[0];
  }, [category, customPrintEnabled, customPrintW, customPrintH, customPrintUnit, presetId, categoryPresets]);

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
        await ensurePosterFontLoaded(nextFont);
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
          customPins,
          showJourneyLine,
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
      customPins,
      showJourneyLine,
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
        customPins,
        showJourneyLine,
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

  const handleExportPdf = async () => {
    setRendering(true);
    setProgress(8);
    setStatusText(fmt(m.export.renderingPng, { w: targetDims.width, h: targetDims.height }));
    try {
      const canvas = await renderHighResPosterCanvas({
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
        customPins,
        showJourneyLine,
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
      const pdfBlob = await canvasToPrintPdfBlob(canvas, preset.dpi ?? 300, 0.96, {
        includePrintMarks: svgPrintMarks,
      });
      const holidaySuffix = holidayFrame !== 'none' ? `-${holidayFrame}` : '';
      const printSuffix = svgPrintMarks ? '-print-bleed' : '';
      triggerBlobDownload(
        pdfBlob,
        `everycitymap-${citySlug}-${themeId}${holidaySuffix}-${targetDims.width}x${targetDims.height}${printSuffix}.pdf`
      );
      showDownloadToast(
        fmt(m.export.downloadedToast, {
          preset: `${preset.name} PDF`,
          w: targetDims.width,
          h: targetDims.height,
        })
      );
    } finally {
      setRendering(false);
    }
  };

  const handleExportSvg = async () => {
    setRendering(true);
    setProgress(10);
    setStatusText(renderProgressText(m, 10));
    try {
      const svgDims = tierDims.print;
      const svgBlob = await renderVectorPosterSvgBlob({
        targetWidthPx: svgDims.width,
        targetHeightPx: svgDims.height,
        dpi: preset.dpi ?? 300,
        camera,
        themeId,
        customColors,
        layers,
        route,
        customPins,
        showJourneyLine,
        posterStyle,
        edgeFade,
        posterFont,
        title,
        showCityName,
        subtitle,
        showCoords,
        includePrintMarks: svgPrintMarks,
        onProgress: (p) => {
          setProgress(p);
          setStatusText(renderProgressText(m, p));
        },
      });
      const printSuffix = svgPrintMarks ? '-print-bleed' : '';
      triggerBlobDownload(svgBlob, `everycitymap-${citySlug}-${themeId}-vector${printSuffix}.svg`);
      showDownloadToast(
        fmt(m.export.downloadedToast, {
          preset: `${preset.name} SVG`,
          w: svgDims.width,
          h: svgDims.height,
        })
      );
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

  return {
    theme,
    m,
    fmt,
    step,
    setStep,
    category,
    setPresetId,
    customPrintEnabled,
    setCustomPrintEnabled,
    customPrintW,
    customPrintH,
    customPrintUnit,
    setCustomPrintSize: (next: { width: number; height: number; unit: PhysicalPrintUnit }) => {
      setCustomPrintW(next.width);
      setCustomPrintH(next.height);
      setCustomPrintUnit(next.unit);
      setSwappedOrientation(false);
    },
    swappedOrientation,
    setSwappedOrientation,
    formatMenuOpen,
    setFormatMenuOpen,
    sizeDropdownOpen,
    setSizeDropdownOpen,
    titleEditorOpen,
    setTitleEditorOpen,
    holidayMenuOpen,
    setHolidayMenuOpen,
    posterStyle,
    setPosterStyle,
    posterFont,
    setPosterFont,
    showCityName,
    setShowCityName,
    title,
    nativeCityName,
    setTitle,
    subtitle,
    setSubtitle,
    showCoords,
    setShowCoords,
    svgPrintMarks,
    setSvgPrintMarks,
    edgeFade,
    setEdgeFade,
    giftMark,
    setGiftMark,
    holidayFrame,
    setHolidayFrame,
    holidayGreeting,
    setHolidayGreeting,
    quality,
    setQuality,
    rendering,
    progress,
    statusText,
    previewUrl,
    setPreviewUrl,
    shareModalOpen,
    setShareModalOpen,
    compareModalOpen,
    setCompareModalOpen,
    downloadToast,
    postDownloadBanner,
    setPostDownloadBanner,
    resolvedShareUrl,
    coordinatesFormatted,
    categoryPresets,
    preset,
    tierDims,
    frameStyle,
    handleCategoryChange,
    handleToggleHolidayMenu,
    generatePreview,
    handleContinue,
    handleExportDownload,
    handleExportPdf,
    handleExportSvg,
    captureFlatShareSource,
  };
}
