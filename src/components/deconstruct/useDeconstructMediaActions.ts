/**
 * [INPUT]: 依赖 react、@/lib/deconstructRecorder、@/lib/videoExporter、@/lib/exportPackaging、@/lib/types、../I18nProvider 与 ./types
 * [OUTPUT]: 对外提供 useDeconstructMediaActions Hook，封装 3D 剖面视频/GIF 录制、透明分层 ZIP 打包、展开图集下载与分享卡底图捕获
 * [POS]: components/deconstruct 的衍生媒体导出与录制子 Hook，由 useDeconstructExport 组合调用以保持主导出 Hook 精简
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useState } from 'react';
import {
  recordDeconstructGif,
  recordDeconstructVideo,
} from '@/lib/deconstructRecorder';
import {
  downloadDeconstructZipPack,
  renderUnfoldedSheetPng,
  triggerDataUrlDownload,
} from '@/lib/exportPackaging';
import {
  exportDeconstructHdVideo,
  isWebCodecsVideoSupported,
} from '@/lib/videoExporter';
import type {
  DeconstructLayout,
  DeconstructPlate,
  ReelChoreography,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import type { DeconstructSceneControls } from './types';

export interface UseDeconstructMediaActionsOptions {
  citySlug: string;
  cityName: string;
  themeId: ThemeId;
  deconstructBg: string;
  deconstructBgInner: string;
  lat: number;
  lng: number;
  plates: DeconstructPlate[];
  layout: DeconstructLayout;
  exportStep: 0 | 1 | 2;
  exportPreviewUrl: string | null;
  sharePosterDataUrl: string | null;
  sceneControls: DeconstructSceneControls;
  onSetExportStep: (step: 0 | 1 | 2) => void;
  onEnsureStackLayout: () => void;
  onClearInteractiveOverlays: () => void;
  onCloseReelMenu: () => void;
  showDownloadToast: (msg: string) => void;
  onOpenZipShareModal: (opts: {
    posterDataUrl: string | null;
    message: string;
    actionLabel: string;
  }) => void;
}

export function useDeconstructMediaActions({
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
  onEnsureStackLayout,
  onClearInteractiveOverlays,
  onCloseReelMenu,
  showDownloadToast,
  onOpenZipShareModal,
}: UseDeconstructMediaActionsOptions) {
  const { m, fmt } = useI18n();
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [reelChoreography, setReelChoreography] = useState<ReelChoreography>('growth');
  const [recordingKind, setRecordingKind] = useState<null | 'video' | 'gif' | 'hd'>(null);
  const [recordingProgress, setRecordingProgress] = useState(0);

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
        onOpenZipShareModal({
          posterDataUrl: exportPreviewUrl,
          message: fmt(m.deconstruct.zipBannerMsg, { city: cityName, count: plates.length }),
          actionLabel: m.deconstruct.backToDownloads,
        });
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

  return {
    downloadingZip,
    reelChoreography,
    setReelChoreography,
    recordingKind,
    recordingProgress,
    runReelRecording,
    handleDownloadZip,
    handleDownloadUnfoldedPng,
    captureShareArtworkSource,
  };
}
