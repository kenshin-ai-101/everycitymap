/**
 * [INPUT]: 依赖 react、next/dynamic、lucide-react、@/lib/artworkz、@/lib/cities、@/lib/triptychPosterRenderer、@/lib/triptychCapture（按需）、@/lib/pdfExport、@/lib/exportPackaging、../CitySearchModal（按需）、../PosterMockupPreview、./StudioTriptychControls 与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioTriptychModal（多城三联挂画工坊编排壳层：支持 #artworkz= 链接分享与自动还原、全球任意搜城、1:1 同比例尺离屏抓图、实景挂墙预览与 1080p/4K/8K PNG 及 300 DPI 印前 PDF 下载）
 * [POS]: components/studio 的多城三联挂画工坊弹窗，右侧交互委派给 StudioTriptychControls，由 StudioOverlays 按需懒加载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Columns3, Loader2, X } from 'lucide-react';
import { trackShareLinkCopied } from '@/lib/analytics';
import { encodeArtworkz } from '@/lib/artworkz';
import { getCityBySlug } from '@/lib/cities';
import { triggerBlobDownload } from '@/lib/exportPackaging';
import { buildTriptychShareQuery } from '@/lib/ogCardModel';
import { canvasToPrintPdfBlob } from '@/lib/pdfExport';
import {
  TRIPTYCH_TIERS,
  buildTriptychSlotFromSlug,
  computeTriptychPanelCameras,
  renderTriptychPosterCanvas,
  resolveInitialTriptychPlaces,
  type TriptychCitySlot,
  type TriptychCustomPlaceSlot,
  type TriptychLayout,
  type TriptychTier,
} from '@/lib/triptychPosterRenderer';
import type {
  AtmosphereState,
  CameraState,
  GeocoderResult,
  MapLayerVisibility,
  ThemeColorOverrides,
  ThemeId,
  TriptychShareSlot,
  TriptychShareSnapshot,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import { PosterMockupPreview } from '../PosterMockupPreview';
import { StudioTriptychControls } from './StudioTriptychControls';

const CitySearchModal = dynamic(
  () => import('../CitySearchModal').then((mod) => mod.CitySearchModal),
  { ssr: false }
);

export interface StudioTriptychModalProps {
  open: boolean;
  onClose: () => void;
  citySlug: string;
  cityName: string;
  country: string;
  timezone: string;
  mode: '2d' | '3d';
  camera: CameraState;
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  activeThemeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  isDarkUi: boolean;
  initialSnapshot?: TriptychShareSnapshot | null;
  onDownloadedToast?: (msg: string) => void;
}

export function StudioTriptychModal({
  open,
  onClose,
  citySlug,
  cityName,
  country,
  timezone,
  mode,
  camera,
  layers,
  atmosphere,
  activeThemeId,
  themeColorOverrides,
  isDarkUi,
  initialSnapshot,
  onDownloadedToast,
}: StudioTriptychModalProps) {
  const { m, fmt } = useI18n();
  const initPlaces = useMemo(
    () => resolveInitialTriptychPlaces(citySlug, initialSnapshot),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [slugs, setSlugs] = useState<[string, string, string]>(initPlaces.slugs);
  const [customPlaces, setCustomPlaces] = useState<
    [TriptychCustomPlaceSlot, TriptychCustomPlaceSlot, TriptychCustomPlaceSlot]
  >(initPlaces.customPlaces);
  const [searchingSlot, setSearchingSlot] = useState<0 | 1 | 2 | null>(null);
  const [seriesTitle, setSeriesTitle] = useState(initialSnapshot?.seriesTitle ?? '');
  const [panelThemes, setPanelThemes] = useState<[ThemeId, ThemeId, ThemeId]>(
    initialSnapshot?.themes ?? [activeThemeId, activeThemeId, activeThemeId]
  );
  const [layout, setLayout] = useState<TriptychLayout>(initialSnapshot?.layout ?? 'gallery');
  const [darkFrame, setDarkFrame] = useState(initialSnapshot?.darkFrame ?? isDarkUi);
  const [equalScale, setEqualScale] = useState(initialSnapshot?.equalScale ?? true);
  const [baseZoomOverride] = useState<number | null>(initialSnapshot?.baseZoom ?? null);
  const [tier, setTier] = useState<TriptychTier>('4k');
  const [printMarks, setPrintMarks] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const [panelImages, setPanelImages] = useState<
    [string | undefined, string | undefined, string | undefined]
  >([undefined, undefined, undefined]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capturingPreview, setCapturingPreview] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const selectedTier = TRIPTYCH_TIERS.find((t) => t.id === tier) ?? TRIPTYCH_TIERS[1];
  const effectiveBaseZoom = baseZoomOverride ?? camera.zoom;

  const slots = useMemo<[TriptychCitySlot, TriptychCitySlot, TriptychCitySlot]>(() => {
    const firstFallback = {
      slug: citySlug,
      name: cityName,
      country,
      lat: camera.lat,
      lng: camera.lng,
      zoom: camera.zoom,
    };
    return [
      customPlaces[0]
        ? { ...customPlaces[0], themeId: panelThemes[0] }
        : buildTriptychSlotFromSlug(slugs[0], panelThemes[0], firstFallback),
      customPlaces[1]
        ? { ...customPlaces[1], themeId: panelThemes[1] }
        : buildTriptychSlotFromSlug(slugs[1], panelThemes[1]),
      customPlaces[2]
        ? { ...customPlaces[2], themeId: panelThemes[2] }
        : buildTriptychSlotFromSlug(slugs[2], panelThemes[2]),
    ];
  }, [slugs, customPlaces, panelThemes, citySlug, cityName, country, camera.lat, camera.lng, camera.zoom]);

  const { cameras: panelCameras, scaleSpanLabel } = useMemo(
    () => computeTriptychPanelCameras(slots, effectiveBaseZoom, equalScale, 680),
    [slots, effectiveBaseZoom, equalScale]
  );

  // 构造可一键分享的人生三城 URL（查询串供社交爬虫直出三联 OG 卡片，#artworkz= 供浏览器打开自动还原工坊）
  const { sharePath, shareUrl } = useMemo(() => {
    const shareSlots = ([0, 1, 2] as const).map((idx): TriptychShareSlot => {
      const cp = customPlaces[idx];
      if (cp) {
        return {
          name: cp.name,
          country: cp.country,
          lat: cp.lat,
          lng: cp.lng,
          defaultZoom: cp.defaultZoom,
        };
      }
      return { slug: slugs[idx] };
    }) as [TriptychShareSlot, TriptychShareSlot, TriptychShareSlot];

    const triptych: TriptychShareSnapshot = {
      slots: shareSlots,
      themes: panelThemes,
      layout,
      darkFrame,
      equalScale,
      seriesTitle: seriesTitle.trim(),
      baseZoom: effectiveBaseZoom,
    };

    const encoded = encodeArtworkz({
      citySlug: slots[0].slug,
      cityName: slots[0].name,
      country: slots[0].country,
      timezone,
      theme: panelThemes[0],
      customColors: themeColorOverrides[panelThemes[0]],
      mode,
      camera: {
        ...camera,
        lat: slots[0].lat,
        lng: slots[0].lng,
        zoom: effectiveBaseZoom,
      },
      layers,
      isolatedLayer: 'all',
      atmosphere,
      triptych,
    });

    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://everycitymap.com';
    const ogQuery = buildTriptychShareQuery({
      cities: slots.map((s) => (getCityBySlug(s.slug) ? s.slug : s.name)),
      theme: panelThemes[0],
      title: seriesTitle,
    });
    const hash = encoded ? `#artworkz=${encoded}` : '';
    const path = `/studio/${encodeURIComponent(slots[0].slug)}${ogQuery}${hash}`;
    const url = `${origin}${path}`;
    return { sharePath: path, shareUrl: url };
  }, [
    customPlaces,
    slugs,
    panelThemes,
    layout,
    darkFrame,
    equalScale,
    seriesTitle,
    effectiveBaseZoom,
    slots,
    timezone,
    themeColorOverrides,
    mode,
    camera,
    layers,
    atmosphere,
  ]);

  const captureKey = useMemo(
    () =>
      panelCameras
        .map((c) => `${c.slug}:${c.lat.toFixed(3)},${c.lng.toFixed(3)}@${c.zoom.toFixed(2)}#${c.themeId}`)
        .join('|'),
    [panelCameras]
  );

  useEffect(() => {
    if (!open) {
      exportAbortRef.current?.abort();
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      if (controller.signal.aborted) return;
      setCapturingPreview(true);
      setPanelImages([undefined, undefined, undefined]);

      void import('@/lib/triptychCapture').then(async ({ captureTriptychPanelsOffscreen }) => {
        await captureTriptychPanelsOffscreen({
          cameras: panelCameras,
          cssWidth: 420,
          cssHeight: 530,
          pixelRatio: 1,
          layers,
          themeColorOverrides,
          idleTimeoutMs: 7000,
          signal: controller.signal,
          onPanelCaptured: (idx, dataUrl) => {
            if (controller.signal.aborted) return;
            setPanelImages((prev) => {
              const next: [string | undefined, string | undefined, string | undefined] = [...prev];
              next[idx] = dataUrl;
              return next;
            });
          },
        });
        if (!controller.signal.aborted) setCapturingPreview(false);
      });
    }, 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
      exportAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, captureKey, layers, themeColorOverrides]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void renderTriptychPosterCanvas({
      width: 1440,
      height: 720,
      layout,
      slots,
      images: panelImages,
      darkFrame,
      equalScale,
      scaleSpanLabel,
      seriesTitle,
      includeSignature: tier === '1080p',
    }).then((canvas) => {
      if (!cancelled) setPreviewUrl(canvas.toDataURL('image/jpeg', 0.92));
    });
    return () => {
      cancelled = true;
    };
  }, [open, layout, slots, panelImages, darkFrame, equalScale, scaleSpanLabel, seriesTitle, tier]);

  if (!open) return null;

  const handleApplyPreset = (presetSlugs: readonly [string, string, string]) => {
    setCustomPlaces([null, null, null]);
    setSlugs([presetSlugs[0], presetSlugs[1], presetSlugs[2]]);
  };

  const handleSlotCityChange = (index: 0 | 1 | 2, nextSlug: string) => {
    if (nextSlug === '__custom__') return;
    setCustomPlaces((prev) => {
      const next: [TriptychCustomPlaceSlot, TriptychCustomPlaceSlot, TriptychCustomPlaceSlot] = [
        ...prev,
      ];
      next[index] = null;
      return next;
    });
    setSlugs((prev) => {
      const next: [string, string, string] = [...prev];
      next[index] = nextSlug;
      return next;
    });
  };

  const handleSelectWorldwidePlace = (place: GeocoderResult) => {
    if (searchingSlot === null) return;
    const idx = searchingSlot;
    setSearchingSlot(null);
    const curated = place.slug ? getCityBySlug(place.slug) : null;
    if (curated) {
      handleSlotCityChange(idx, curated.slug);
      return;
    }
    const cleanSlug =
      place.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `spot-${idx + 1}`;
    setCustomPlaces((prev) => {
      const next: [TriptychCustomPlaceSlot, TriptychCustomPlaceSlot, TriptychCustomPlaceSlot] = [
        ...prev,
      ];
      next[idx] = {
        slug: cleanSlug,
        name: place.name,
        country: place.country || '',
        lat: place.lat,
        lng: place.lng,
        defaultZoom: 12.0,
      };
      return next;
    });
  };

  const handleSlotThemeChange = (index: 0 | 1 | 2, nextTheme: ThemeId) => {
    setPanelThemes((prev) => {
      const next: [ThemeId, ThemeId, ThemeId] = [...prev];
      next[index] = nextTheme;
      return next;
    });
  };

  const handleCopyShareLink = () => {
    if (typeof window !== 'undefined' && sharePath) {
      window.history.replaceState(null, '', sharePath);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(shareUrl).catch(() => {});
      }
    }
    setCopiedShare(true);
    trackShareLinkCopied('triptych', citySlug);
    onDownloadedToast?.(m.studio.triptychShareCopied);
    setTimeout(() => setCopiedShare(false), 2400);
  };

  const handleExport = async (format: 'png' | 'pdf') => {
    setExporting(format);
    setExportProgress(null);
    const controller = new AbortController();
    exportAbortRef.current = controller;
    try {
      const { captureTriptychPanelsOffscreen } = await import('@/lib/triptychCapture');
      const hdImages = await captureTriptychPanelsOffscreen({
        cameras: panelCameras,
        cssWidth: selectedTier.panelCssW,
        cssHeight: selectedTier.panelCssH,
        pixelRatio: selectedTier.pixelRatio,
        layers,
        themeColorOverrides,
        idleTimeoutMs: tier === '8k' ? 16000 : 12000,
        signal: controller.signal,
        onPanelCaptured: (_idx, _url, done, total) => setExportProgress({ done, total }),
      });
      if (controller.signal.aborted) return;

      const merged: [string | undefined, string | undefined, string | undefined] = [
        hdImages[0] ?? panelImages[0],
        hdImages[1] ?? panelImages[1],
        hdImages[2] ?? panelImages[2],
      ];

      const canvas = await renderTriptychPosterCanvas({
        width: selectedTier.width,
        height: selectedTier.height,
        layout,
        slots,
        images: merged,
        darkFrame,
        equalScale,
        scaleSpanLabel,
        seriesTitle,
        includeSignature: selectedTier.includeSignature,
      });

      const slugTag = slots.map((s) => s.slug).join('-');
      if (format === 'pdf') {
        const pdfBlob = await canvasToPrintPdfBlob(canvas, 300, 0.96, {
          includePrintMarks: printMarks,
        });
        const printSuffix = printMarks ? '-print-bleed' : '';
        triggerBlobDownload(
          pdfBlob,
          `everycitymap-triptych-${slugTag}-${tier}${printSuffix}.pdf`
        );
      } else {
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (pngBlob) {
          triggerBlobDownload(pngBlob, `everycitymap-triptych-${slugTag}-${tier}.png`);
        }
      }

      onDownloadedToast?.(
        fmt(m.studio.triptychDownloaded, {
          cities: slots.map((s) => s.name).join(' · '),
        })
      );
    } finally {
      if (exportAbortRef.current === controller) exportAbortRef.current = null;
      setExporting(null);
      setExportProgress(null);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
        onClick={() => !exporting && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={m.studio.triptychTitle}
          data-testid="studio-triptych-modal"
          onClick={(e) => e.stopPropagation()}
          className={`flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
            isDarkUi
              ? 'border-white/15 bg-[#11151d] text-white'
              : 'border-black/10 bg-white text-neutral-950'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/10 px-6 py-4">
            <div>
              <div className="flex items-center gap-2">
                <Columns3 className="h-4 w-4 opacity-75" />
                <h2 className="text-base font-bold tracking-tight">{m.studio.triptychTitle}</h2>
                {equalScale && (
                  <span
                    data-testid="triptych-scale-badge"
                    className="rounded-full bg-current/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold opacity-80"
                  >
                    1:1 · ⌀ {scaleSpanLabel}
                  </span>
                )}
                {capturingPreview && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-current/10 px-2 py-0.5 text-[11px] opacity-70">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>{m.studio.triptychRendering}</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs opacity-60">{m.studio.triptychSubtitle}</p>
            </div>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={onClose}
              aria-label={m.common.close}
              className="rounded-lg p-1.5 opacity-60 hover:bg-current/10 hover:opacity-100 disabled:opacity-30"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 lg:grid-cols-12">
            <div className="flex flex-col items-center justify-center lg:col-span-7">
              <div
                className={`flex min-h-[380px] w-full items-center justify-center rounded-2xl border p-3.5 shadow-lg ${
                  isDarkUi ? 'border-white/12 bg-white/[0.04]' : 'border-black/10 bg-[#f6f4ef]/80'
                }`}
              >
                {previewUrl ? (
                  <div data-testid="triptych-preview-stage" className="w-full">
                    <PosterMockupPreview
                      previewUrl={previewUrl}
                      previewAlt={`${slots.map((s) => s.name).join(' · ')} triptych poster`}
                      heading={seriesTitle.trim() || slots.map((s) => s.name).join(' · ')}
                      presetName={selectedTier.label}
                    />
                  </div>
                ) : (
                  <div className="flex h-[320px] items-center justify-center">
                    <Loader2 className="h-5 w-5 animate-spin opacity-50" />
                  </div>
                )}
              </div>
            </div>

            <StudioTriptychControls
              isDarkUi={isDarkUi}
              slugs={slugs}
              customPlaces={customPlaces}
              slots={slots}
              panelThemes={panelThemes}
              seriesTitle={seriesTitle}
              layout={layout}
              equalScale={equalScale}
              darkFrame={darkFrame}
              tier={tier}
              printMarks={printMarks}
              exporting={exporting}
              exportProgress={exportProgress}
              shareUrl={shareUrl}
              copiedShare={copiedShare}
              onApplyPreset={handleApplyPreset}
              onSlotCityChange={handleSlotCityChange}
              onOpenSlotSearch={(idx) => setSearchingSlot(idx)}
              onSlotThemeChange={handleSlotThemeChange}
              onUnifyThemes={() => setPanelThemes([panelThemes[0], panelThemes[0], panelThemes[0]])}
              onSeriesTitleChange={setSeriesTitle}
              onLayoutChange={setLayout}
              onToggleEqualScale={() => setEqualScale((v) => !v)}
              onToggleDarkFrame={() => setDarkFrame((v) => !v)}
              onTierChange={setTier}
              onTogglePrintMarks={() => setPrintMarks((v) => !v)}
              onCopyShareLink={handleCopyShareLink}
              onExport={(fmtId) => void handleExport(fmtId)}
            />
          </div>
        </div>
      </div>

      {searchingSlot !== null && (
        <CitySearchModal
          open={searchingSlot !== null}
          onClose={() => setSearchingSlot(null)}
          onSelect={handleSelectWorldwidePlace}
          isDark={isDarkUi}
        />
      )}
    </>
  );
}
