/**
 * [INPUT]: 依赖 react、@/lib/exportPresets、@/lib/exportPackaging、@/lib/deconstructPoster、@/lib/exportTiers、@/lib/i18n/runtime、@/lib/pdfExport、../I18nProvider、./useDeconstructMediaActions 与 ./types
 * [OUTPUT]: 对外提供 useDeconstructExport Hook，统一管理 3D 剖面两步导出、预览合成、8K 瓦片导出、3mm 印前 PDF 并组合衍生媒体录制/打包动作
 * [POS]: components/deconstruct 的导出编排主 Hook，组合 useDeconstructMediaActions 并消费 DeconstructSceneControls，由 DeconstructView 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  renderTiledDeconstructPosterBlob,
  renderTiledDeconstructPosterCanvas,
  renderUnfoldedDeconstructPosterBlob,
  renderUnfoldedDeconstructPosterCanvas,
} from '@/lib/deconstructPoster';
import { triggerBlobDownload } from '@/lib/exportPackaging';
import { EXPORT_PRESETS } from '@/lib/exportPresets';
import { computeTierDims, TIER_HAS_SIGNATURE, type ExportTier } from '@/lib/exportTiers';
import type { GiftMarkId, HolidayFrameId } from '@/lib/holidayFrames';
import { renderProgressText } from '@/lib/i18n/runtime';
import { pngBlobToPrintPdfBlob } from '@/lib/pdfExport';
import type {
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  ExportCategory,
  PlateMaskShape,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import type { DeconstructSceneControls } from './types';
import { useDeconstructMediaActions } from './useDeconstructMediaActions';

export interface UseDeconstructExportOptions {
  citySlug: string;
  cityName: string;
  themeId: ThemeId;
  activeColors: ThemeColorTriplet;
  deconstructBg: string;
  deconstructBgInner: string;
  lat: number;
  lng: number;
  shareUrl?: string;
  plates: DeconstructPlate[];
  visibleLayers: Record<DeconstructLayerId, boolean>;
  mask: PlateMaskShape;
  layout: DeconstructLayout;
  exportStep: 0 | 1 | 2;
  onSetExportStep: (step: 0 | 1 | 2) => void;
  frameBoxRef: RefObject<HTMLDivElement | null>;
  sceneControls: DeconstructSceneControls;
  onEnsureStackLayout: () => void;
  onClearInteractiveOverlays: () => void;
  onCloseReelMenu: () => void;
}

export function useDeconstructExport({
  citySlug,
  cityName,
  themeId,
  activeColors,
  deconstructBg,
  deconstructBgInner,
  lat,
  lng,
  shareUrl,
  plates,
  visibleLayers,
  mask,
  layout,
  exportStep,
  onSetExportStep,
  frameBoxRef,
  sceneControls,
  onEnsureStackLayout,
  onClearInteractiveOverlays,
  onCloseReelMenu,
}: UseDeconstructExportOptions) {
  const { m, fmt } = useI18n();

  const [unfoldZoom, setUnfoldZoom] = useState(1);
  const [unfoldPan, setUnfoldPan] = useState({ x: 0, y: 0 });
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [sizeDropdownOpen, setSizeDropdownOpen] = useState(false);
  const [titleEditorOpen, setTitleEditorOpen] = useState(false);
  const [holidayMenuOpen, setHolidayMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [exportCategory, setExportCategory] = useState<ExportCategory>('print');
  const [exportPresetId, setExportPresetId] = useState<string>('print-square-18');
  const [swapOrient, setSwapOrient] = useState(false);
  const [exportQuality, setExportQuality] = useState<ExportTier>('1080p');
  const [showCityName, setShowCityName] = useState(true);
  const [posterTitle, setPosterTitle] = useState(cityName);
  const [posterTitleCityName, setPosterTitleCityName] = useState(cityName);
  const [posterSubtitle, setPosterSubtitle] = useState('');
  const [showPosterCoords, setShowPosterCoords] = useState(true);
  const [showPosterCallouts, setShowPosterCallouts] = useState(true);
  const [printMarks, setPrintMarks] = useState(false);
  const showPosterBorder = true;
  const [giftMark, setGiftMark] = useState<GiftMarkId>('none');
  const [holidayFrame, setHolidayFrame] = useState<HolidayFrameId>('none');
  const [holidayGreeting, setHolidayGreeting] = useState('Merry Christmas 2026');
  const [exportPreviewUrl, setExportPreviewUrl] = useState<string | null>(null);
  const [exportingHd, setExportingHd] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [downloadToast, setDownloadToast] = useState<string | null>(null);
  const [sharePosterDataUrl, setSharePosterDataUrl] = useState<string | null>(null);
  const [postDownloadBanner, setPostDownloadBanner] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showDownloadToast = useCallback((msg: string) => {
    setDownloadToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setDownloadToast(null);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  if (cityName !== posterTitleCityName) {
    setPosterTitleCityName(cityName);
    setPosterTitle(cityName);
  }

  const resolvedShareUrl = useMemo(() => {
    if (shareUrl) return shareUrl;
    if (typeof window !== 'undefined') return window.location.href;
    return `https://everycitymap.com/studio/${citySlug}`;
  }, [shareUrl, citySlug]);

  const categoryPresets = useMemo(
    () => EXPORT_PRESETS.filter((p) => p.category === exportCategory),
    [exportCategory]
  );
  const activePreset = useMemo(
    () => EXPORT_PRESETS.find((p) => p.id === exportPresetId) ?? categoryPresets[0],
    [exportPresetId, categoryPresets]
  );
  const presetBaseW = swapOrient ? activePreset.height : activePreset.width;
  const presetBaseH = swapOrient ? activePreset.width : activePreset.height;
  const presetAspect = presetBaseW / Math.max(1, presetBaseH);
  const exportTierDims = useMemo(
    () => computeTierDims(activePreset, presetBaseW, presetBaseH, 'section'),
    [activePreset, presetBaseW, presetBaseH]
  );
  const exportTargetDims = exportTierDims[exportQuality];

  const frameBoxStyle = useMemo(() => {
    if (presetAspect >= 1) {
      return {
        width: `min(74vw, calc(74vh * ${presetAspect.toFixed(4)}))`,
        aspectRatio: `${presetBaseW} / ${presetBaseH}`,
      };
    }
    return {
      height: `min(74vh, calc(74vw / ${presetAspect.toFixed(4)}))`,
      aspectRatio: `${presetBaseW} / ${presetBaseH}`,
    };
  }, [presetAspect, presetBaseW, presetBaseH]);

  const getFrameHeightRatio = useCallback(() => {
    const fEl = frameBoxRef.current;
    const mountH = sceneControls.getMountHeight();
    if (fEl && mountH > 0) {
      return fEl.clientHeight / mountH;
    }
    return 0.74;
  }, [frameBoxRef, sceneControls]);

  const commonPosterArgs = useMemo(
    () => ({
      plates,
      visibleLayers,
      mask,
      themeId,
      title: posterTitle,
      showCityName,
      subtitle: posterSubtitle,
      lat,
      lng,
      showCoords: showPosterCoords,
      showCallouts: showPosterCallouts,
      showBorder: showPosterBorder,
      giftMark,
      holidayFrame,
      holidayGreeting,
    }),
    [
      plates,
      visibleLayers,
      mask,
      themeId,
      posterTitle,
      showCityName,
      posterSubtitle,
      lat,
      lng,
      showPosterCoords,
      showPosterCallouts,
      showPosterBorder,
      giftMark,
      holidayFrame,
      holidayGreeting,
    ]
  );

  const generateDeconstructPosterPreview = useCallback(
    async (withSignature?: boolean) => {
      const includeSig =
        withSignature !== undefined ? withSignature : TIER_HAS_SIGNATURE[exportQuality];
      const previewMax = 1100;
      const scale = previewMax / Math.max(presetBaseW, presetBaseH);
      const pw = Math.round(presetBaseW * scale);
      const ph = Math.round(presetBaseH * scale);

      if (layout === 'unfold') {
        const canvas = await renderUnfoldedDeconstructPosterCanvas({
          ...commonPosterArgs,
          cardBgHex: activeColors[0],
          width: pw,
          height: ph,
          includeSignature: includeSig,
        });
        setExportPreviewUrl(canvas.toDataURL('image/png'));
        return;
      }

      const bundle = sceneControls.getRenderBundle();
      if (!bundle) return;

      sceneControls.setExportingLock(true);
      try {
        const canvas = await renderTiledDeconstructPosterCanvas({
          ...commonPosterArgs,
          renderer: bundle.renderer,
          scene: bundle.scene,
          camera: bundle.camera,
          meshes: bundle.meshes,
          layout,
          width: pw,
          height: ph,
          frameHeightRatio: getFrameHeightRatio(),
          includeSignature: includeSig,
        });
        setExportPreviewUrl(canvas.toDataURL('image/png'));
      } finally {
        sceneControls.setExportingLock(false);
      }
    },
    [
      exportQuality,
      presetBaseW,
      presetBaseH,
      commonPosterArgs,
      layout,
      activeColors,
      getFrameHeightRatio,
      sceneControls,
    ]
  );

  const is1080pSelected = TIER_HAS_SIGNATURE[exportQuality];
  useEffect(() => {
    if (exportStep !== 2) return;
    const t = setTimeout(() => {
      void generateDeconstructPosterPreview(is1080pSelected);
    }, 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [is1080pSelected, exportStep]);

  const media = useDeconstructMediaActions({
    citySlug,
    cityName,
    themeId,
    deconstructBg,
    deconstructBgInner,
    lat,
    lng,
    plates,
    layout,
    exportStep,
    exportPreviewUrl,
    sharePosterDataUrl,
    sceneControls,
    onSetExportStep,
    onEnsureStackLayout,
    onClearInteractiveOverlays,
    onCloseReelMenu,
    showDownloadToast,
    onOpenZipShareModal: ({ posterDataUrl, message, actionLabel }) => {
      setSharePosterDataUrl(posterDataUrl);
      setPostDownloadBanner({
        message,
        actionLabel,
        onAction: () => {
          setShareModalOpen(false);
          setPostDownloadBanner(null);
          setSharePosterDataUrl(null);
          onSetExportStep(2);
        },
      });
      onSetExportStep(1);
      setShareModalOpen(true);
    },
  });

  const handleOpenDownloadFraming = () => {
    onClearInteractiveOverlays();
    setShareModalOpen(false);
    setFormatMenuOpen(false);
    setSizeDropdownOpen(false);
    setHolidayMenuOpen(false);
    onSetExportStep(1);
  };

  const handleToggleHolidayMenu = () => {
    setFormatMenuOpen(false);
    setSizeDropdownOpen(false);
    if (holidayFrame === 'none') {
      setHolidayFrame('pure-gold');
      if (presetAspect >= 0.95) {
        setExportCategory('print');
        setExportPresetId('print-a4');
        setSwapOrient(false);
      }
      setHolidayMenuOpen(true);
    } else {
      setHolidayMenuOpen((v) => !v);
    }
  };

  const renderMaster3dBlob = async (): Promise<Blob | null> => {
    const onProgress = (pct: number) => {
      setExportProgress(pct);
      setExportStatus(renderProgressText(m, pct));
    };
    const shared = {
      ...commonPosterArgs,
      width: exportTargetDims.width,
      height: exportTargetDims.height,
      includeSignature: TIER_HAS_SIGNATURE[exportQuality],
      onProgress,
    };
    if (layout === 'unfold') {
      return await renderUnfoldedDeconstructPosterBlob({
        ...shared,
        cardBgHex: activeColors[0],
      });
    }
    const bundle = sceneControls.getRenderBundle();
    if (!bundle) return null;
    return await renderTiledDeconstructPosterBlob({
      ...shared,
      renderer: bundle.renderer,
      scene: bundle.scene,
      camera: bundle.camera,
      meshes: bundle.meshes,
      layout,
      frameHeightRatio: getFrameHeightRatio(),
    });
  };

  const build3dExportFilename = (ext: 'png' | 'pdf', bleedSuffix = '') => {
    const layoutTag =
      layout === 'unfold' ? 'unfold' : layout === 'stack' ? `${plates.length}-layers` : layout;
    const holidaySuffix = holidayFrame !== 'none' ? `-${holidayFrame}` : '';
    return `everycitymap-${citySlug}-${themeId}-${layoutTag}${holidaySuffix}-${exportTargetDims.width}x${exportTargetDims.height}${bleedSuffix}.${ext}`;
  };

  const handleDownloadHighResPoster = async () => {
    setExportingHd(true);
    setExportProgress(5);
    setExportStatus(
      fmt(m.export.preparingMasterPng, { w: exportTargetDims.width, h: exportTargetDims.height })
    );
    sceneControls.setExportingLock(true);
    try {
      const blob = await renderMaster3dBlob();
      if (!blob) return;
      triggerBlobDownload(blob, build3dExportFilename('png'));
      const tierLabel =
        exportQuality === '1080p'
          ? m.export.tierLabel1080p
          : exportQuality === 'print'
            ? m.export.tierLabelPrint
            : m.export.tierLabel8k;
      showDownloadToast(
        fmt(m.export.downloadedToast, {
          preset: activePreset.name,
          w: exportTargetDims.width,
          h: exportTargetDims.height,
        })
      );
      setSharePosterDataUrl(holidayFrame === 'none' ? exportPreviewUrl : null);
      setPostDownloadBanner({
        message: fmt(m.export.postDownloadMsg, { tier: tierLabel, city: cityName }),
        actionLabel: exportQuality === '8k' ? m.export.exportAnotherSize : m.export.downloadFree8k,
        onAction: () => {
          setShareModalOpen(false);
          setPostDownloadBanner(null);
          setSharePosterDataUrl(null);
          if (exportQuality === '8k') onSetExportStep(1);
          else {
            setExportQuality('8k');
            onSetExportStep(2);
          }
        },
      });
      onSetExportStep(1);
      setShareModalOpen(true);
    } finally {
      sceneControls.setExportingLock(false);
      setExportingHd(false);
    }
  };

  const handleDownload3dPdf = async () => {
    setExportingHd(true);
    setExportProgress(5);
    setExportStatus(
      fmt(m.export.preparingMasterPng, { w: exportTargetDims.width, h: exportTargetDims.height })
    );
    sceneControls.setExportingLock(true);
    try {
      const pngBlob = await renderMaster3dBlob();
      if (!pngBlob) return;
      const pdfBlob = await pngBlobToPrintPdfBlob(pngBlob, activePreset.dpi ?? 300, 0.96, {
        includePrintMarks: printMarks,
      });
      triggerBlobDownload(pdfBlob, build3dExportFilename('pdf', printMarks ? '-print-bleed' : ''));
      showDownloadToast(
        fmt(m.export.downloadedToast, {
          preset: `${activePreset.name} PDF`,
          w: exportTargetDims.width,
          h: exportTargetDims.height,
        })
      );
    } finally {
      sceneControls.setExportingLock(false);
      setExportingHd(false);
    }
  };

  const handleExportCategoryChange = (cat: ExportCategory) => {
    setExportCategory(cat);
    const first = EXPORT_PRESETS.find((p) => p.category === cat);
    if (first) {
      setExportPresetId(first.id);
      setSwapOrient(false);
    }
  };

  const handleContinueToStep2 = () => {
    setFormatMenuOpen(false);
    setSizeDropdownOpen(false);
    setHolidayMenuOpen(false);
    setExportPreviewUrl(null);
    onSetExportStep(2);
  };

  const openShareModal = () => {
    onClearInteractiveOverlays();
    setSharePosterDataUrl(null);
    setPostDownloadBanner(null);
    setShareModalOpen(true);
  };

  const closeShareModal = () => {
    setShareModalOpen(false);
    setPostDownloadBanner(null);
    setSharePosterDataUrl(null);
  };

  return {
    unfoldZoom,
    setUnfoldZoom,
    unfoldPan,
    setUnfoldPan,
    formatMenuOpen,
    setFormatMenuOpen,
    sizeDropdownOpen,
    setSizeDropdownOpen,
    titleEditorOpen,
    setTitleEditorOpen,
    holidayMenuOpen,
    setHolidayMenuOpen,
    shareModalOpen,
    compareModalOpen,
    setCompareModalOpen,
    exportCategory,
    categoryPresets,
    activePreset,
    setExportPresetId,
    swapOrient,
    setSwapOrient,
    exportQuality,
    setExportQuality,
    exportTierDims,
    frameBoxStyle,
    showCityName,
    setShowCityName,
    posterTitle,
    setPosterTitle,
    posterSubtitle,
    setPosterSubtitle,
    showPosterCoords,
    setShowPosterCoords,
    showPosterCallouts,
    setShowPosterCallouts,
    printMarks,
    setPrintMarks,
    giftMark,
    setGiftMark,
    holidayFrame,
    setHolidayFrame,
    holidayGreeting,
    setHolidayGreeting,
    exportPreviewUrl,
    exportingHd,
    exportProgress,
    exportStatus,
    downloadingZip: media.downloadingZip,
    reelChoreography: media.reelChoreography,
    setReelChoreography: media.setReelChoreography,
    recordingKind: media.recordingKind,
    recordingProgress: media.recordingProgress,
    downloadToast,
    sharePosterDataUrl,
    postDownloadBanner,
    resolvedShareUrl,
    runReelRecording: media.runReelRecording,
    handleOpenDownloadFraming,
    handleToggleHolidayMenu,
    handleContinueToStep2,
    handleDownloadHighResPoster,
    handleDownload3dPdf,
    handleDownloadZip: media.handleDownloadZip,
    handleDownloadUnfoldedPng: media.handleDownloadUnfoldedPng,
    handleExportCategoryChange,
    captureShareArtworkSource: media.captureShareArtworkSource,
    openShareModal,
    closeShareModal,
  };
}
