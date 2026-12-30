/**
 * [INPUT]: 依赖 react、@/lib/exportPresets、@/lib/exportPackaging、@/lib/deconstructPoster、@/lib/deconstructRecorder、@/lib/videoExporter、@/lib/exportTiers、@/lib/i18n/runtime 与 ../I18nProvider、./types
 * [OUTPUT]: 对外提供 useDeconstructExport Hook，统一管理 3D 剖面两步导出、预览合成、8K 瓦片导出、ZIP/展开 PNG 打包、WebCodecs/GIF 录屏、分享取图与下载轻提示
 * [POS]: components/deconstruct 的导出与录制编排 Hook，消费 DeconstructSceneControls，由 DeconstructView 挂载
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
import {
  recordDeconstructGif,
  recordDeconstructVideo,
} from '@/lib/deconstructRecorder';
import {
  downloadDeconstructZipPack,
  renderUnfoldedSheetPng,
  triggerBlobDownload,
  triggerDataUrlDownload,
} from '@/lib/exportPackaging';
import { EXPORT_PRESETS } from '@/lib/exportPresets';
import { computeTierDims, TIER_HAS_SIGNATURE, type ExportTier } from '@/lib/exportTiers';
import type { GiftMarkId, HolidayFrameId } from '@/lib/holidayFrames';
import { renderProgressText } from '@/lib/i18n/runtime';
import { pngBlobToPrintPdfBlob } from '@/lib/pdfExport';
import {
  exportDeconstructHdVideo,
  isWebCodecsVideoSupported,
} from '@/lib/videoExporter';
import type {
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  ExportCategory,
  PlateMaskShape,
  ReelChoreography,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import type { DeconstructSceneControls } from './types';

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
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [reelChoreography, setReelChoreography] = useState<ReelChoreography>('growth');
  const [recordingKind, setRecordingKind] = useState<null | 'video' | 'gif' | 'hd'>(null);
  const [recordingProgress, setRecordingProgress] = useState(0);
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
          plates,
          visibleLayers,
          mask,
          themeId,
          cardBgHex: activeColors[0],
          width: pw,
          height: ph,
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
          renderer: bundle.renderer,
          scene: bundle.scene,
          camera: bundle.camera,
          meshes: bundle.meshes,
          plates,
          visibleLayers,
          mask,
          layout,
          themeId,
          width: pw,
          height: ph,
          frameHeightRatio: getFrameHeightRatio(),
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
      plates,
      visibleLayers,
      mask,
      layout,
      themeId,
      activeColors,
      getFrameHeightRatio,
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

  const runReelRecording = async (kind: 'video' | 'gif' | 'hd') => {
    if (recordingKind) return;
    if (layout === 'unfold') {
      onEnsureStackLayout();
      await new Promise((r) => setTimeout(r, 200));
    }
    const poser = sceneControls.getFramePoser();
    if (!poser) return;

    setRecordingKind(kind);
    setRecordingProgress(2);
    onClearInteractiveOverlays();
    sceneControls.setExportingLock(true);
    try {
      const base = {
        renderStep: poser,
        choreography: reelChoreography,
        citySlug,
        cityName,
        themeId,
        layoutTag: layout,
        lat,
        lng,
        onProgress: (pct: number) => setRecordingProgress(pct),
        getBadge: () => sceneControls.getFrameBadge(),
      };
      const res =
        kind === 'gif'
          ? await recordDeconstructGif(base)
          : kind === 'hd' && isWebCodecsVideoSupported()
            ? await exportDeconstructHdVideo({
                ...base,
                beginViewport: (size) => sceneControls.setExportViewport(size),
                endViewport: () => sceneControls.setExportViewport(null),
              })
            : await recordDeconstructVideo(base);
      showDownloadToast(fmt(m.deconstruct.recordedToast, { file: res.filename }));
      onCloseReelMenu();
    } catch {
      showDownloadToast(m.deconstruct.recordUnsupported);
    } finally {
      sceneControls.setExportingLock(false);
      setRecordingKind(null);
      setRecordingProgress(0);
    }
  };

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
    if (layout === 'unfold') {
      return await renderUnfoldedDeconstructPosterBlob({
        plates,
        visibleLayers,
        mask,
        themeId,
        cardBgHex: activeColors[0],
        width: exportTargetDims.width,
        height: exportTargetDims.height,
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
        includeSignature: TIER_HAS_SIGNATURE[exportQuality],
        onProgress: (pct) => {
          setExportProgress(pct);
          setExportStatus(renderProgressText(m, pct));
        },
      });
    }
    const bundle = sceneControls.getRenderBundle();
    if (!bundle) return null;
    return await renderTiledDeconstructPosterBlob({
      renderer: bundle.renderer,
      scene: bundle.scene,
      camera: bundle.camera,
      meshes: bundle.meshes,
      plates,
      visibleLayers,
      mask,
      layout,
      themeId,
      width: exportTargetDims.width,
      height: exportTargetDims.height,
      frameHeightRatio: getFrameHeightRatio(),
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
      includeSignature: TIER_HAS_SIGNATURE[exportQuality],
      onProgress: (pct) => {
        setExportProgress(pct);
        setExportStatus(renderProgressText(m, pct));
      },
    });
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
      const layoutTag =
        layout === 'unfold'
          ? 'unfold'
          : layout === 'stack'
            ? `${plates.length}-layers`
            : layout;
      const holidaySuffix = holidayFrame !== 'none' ? `-${holidayFrame}` : '';
      triggerBlobDownload(
        blob,
        `everycitymap-${citySlug}-${themeId}-${layoutTag}${holidaySuffix}-${exportTargetDims.width}x${exportTargetDims.height}.png`
      );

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
        actionLabel:
          exportQuality === '8k' ? m.export.exportAnotherSize : m.export.downloadFree8k,
        onAction: () => {
          setShareModalOpen(false);
          setPostDownloadBanner(null);
          setSharePosterDataUrl(null);
          if (exportQuality === '8k') {
            onSetExportStep(1);
          } else {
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
      const layoutTag =
        layout === 'unfold'
          ? 'unfold'
          : layout === 'stack'
            ? `${plates.length}-layers`
            : layout;
      const holidaySuffix = holidayFrame !== 'none' ? `-${holidayFrame}` : '';
      const printSuffix = printMarks ? '-print-bleed' : '';
      triggerBlobDownload(
        pdfBlob,
        `everycitymap-${citySlug}-${themeId}-${layoutTag}${holidaySuffix}-${exportTargetDims.width}x${exportTargetDims.height}${printSuffix}.pdf`
      );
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

  const captureShareArtworkSource = useCallback(async (): Promise<
    HTMLCanvasElement | HTMLImageElement | null
  > => {
    if (sharePosterDataUrl) {
      return await new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = sharePosterDataUrl;
      });
    }

    if (layout === 'unfold') {
      const sheetDataUrl = await renderUnfoldedSheetPng(plates, cityName, themeId, lat, lng);
      return await new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = sheetDataUrl;
      });
    }

    return sceneControls.captureCanvasSnapshot(deconstructBgInner, deconstructBg, true);
  }, [
    sharePosterDataUrl,
    layout,
    plates,
    cityName,
    themeId,
    lat,
    lng,
    deconstructBg,
    deconstructBgInner,
    sceneControls,
  ]);

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      const snapCanvas = exportPreviewUrl
        ? null
        : sceneControls.captureCanvasSnapshot(deconstructBgInner, deconstructBg, false);
      const snap = exportPreviewUrl ?? snapCanvas?.toDataURL('image/png');
      await downloadDeconstructZipPack({
        plates,
        citySlug,
        cityName,
        themeId,
        lat,
        lng,
        stackSnapshotDataUrl: snap,
      });
      showDownloadToast(
        fmt(m.deconstruct.downloadedZipToast, { city: cityName, count: plates.length })
      );
      if (exportStep === 2) {
        setSharePosterDataUrl(exportPreviewUrl);
        setPostDownloadBanner({
          message: fmt(m.deconstruct.zipBannerMsg, { city: cityName, count: plates.length }),
          actionLabel: m.deconstruct.backToDownloads,
          onAction: () => {
            setShareModalOpen(false);
            setPostDownloadBanner(null);
            setSharePosterDataUrl(null);
            onSetExportStep(2);
          },
        });
        onSetExportStep(1);
        setShareModalOpen(true);
      }
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadUnfoldedPng = async () => {
    const url = await renderUnfoldedSheetPng(plates, cityName, themeId, lat, lng);
    triggerDataUrlDownload(url, `everycitymap-${citySlug}-${themeId}-unfolded-6.png`);
    showDownloadToast(fmt(m.deconstruct.downloadedUnfoldedToast, { city: cityName }));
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
    downloadingZip,
    reelChoreography,
    setReelChoreography,
    recordingKind,
    recordingProgress,
    downloadToast,
    sharePosterDataUrl,
    postDownloadBanner,
    resolvedShareUrl,
    runReelRecording,
    handleOpenDownloadFraming,
    handleToggleHolidayMenu,
    handleContinueToStep2,
    handleDownloadHighResPoster,
    handleDownload3dPdf,
    handleDownloadZip,
    handleDownloadUnfoldedPng,
    handleExportCategoryChange,
    captureShareArtworkSource,
    openShareModal,
    closeShareModal,
  };
}
