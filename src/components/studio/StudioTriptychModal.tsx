/**
 * [INPUT]: 依赖 react、next/dynamic、lucide-react、@/lib/cities、@/lib/themes、@/lib/triptychPosterRenderer、@/lib/triptychCapture（按需）、@/lib/pdfExport、@/lib/exportPackaging、../CitySearchModal（按需）、../PosterMockupPreview 与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioTriptychModal（多城三联挂画工坊：4 套策展预设、3 城全球任意搜城/坐标直达与 1:1 同比例尺联排、自定义系列主标题、独立/统一主题、实景挂墙预览与 1080p/4K/8K PNG 及 300 DPI 印前 PDF 下载）
 * [POS]: components/studio 的多城三联挂画工坊弹窗，由 StudioOverlays 按需懒加载，从视觉风格面板与分屏对比顶栏均可一键直达
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Columns3,
  Crop,
  Download,
  FileText,
  Globe2,
  Loader2,
  Search,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { CURATED_CITIES, getCityBySlug } from '@/lib/cities';
import { triggerBlobDownload } from '@/lib/exportPackaging';
import { canvasToPrintPdfBlob } from '@/lib/pdfExport';
import { THEMES } from '@/lib/themes';
import {
  TRIPTYCH_PRESETS,
  TRIPTYCH_TIERS,
  computeTriptychPanelCameras,
  renderTriptychPosterCanvas,
  type TriptychCitySlot,
  type TriptychLayout,
  type TriptychTier,
} from '@/lib/triptychPosterRenderer';
import type {
  CameraState,
  GeocoderResult,
  MapLayerVisibility,
  ThemeColorOverrides,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import { PosterMockupPreview } from '../PosterMockupPreview';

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
  camera: CameraState;
  layers: MapLayerVisibility;
  activeThemeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  isDarkUi: boolean;
  onDownloadedToast?: (msg: string) => void;
}

function buildSlotFromSlug(
  slug: string,
  themeId: ThemeId,
  fallback?: { slug: string; name: string; country: string; lat: number; lng: number; zoom: number }
): TriptychCitySlot {
  const found = getCityBySlug(slug);
  if (found) {
    return {
      slug: found.slug,
      name: found.name,
      country: found.country,
      lat: found.lat,
      lng: found.lng,
      defaultZoom: found.defaultZoom,
      themeId,
    };
  }
  return {
    slug: fallback?.slug ?? 'tokyo',
    name: fallback?.name ?? 'Tokyo',
    country: fallback?.country ?? 'Japan',
    lat: fallback?.lat ?? 35.6762,
    lng: fallback?.lng ?? 139.6503,
    defaultZoom: fallback?.zoom ?? 11.4,
    themeId,
  };
}

function pickInitialSlugs(currentSlug: string): [string, string, string] {
  const defaults = ['tokyo', 'paris', 'newyork', 'london'];
  const second = defaults.find((s) => s !== currentSlug) ?? 'paris';
  const third = defaults.find((s) => s !== currentSlug && s !== second) ?? 'newyork';
  return [currentSlug, second, third];
}

export function StudioTriptychModal({
  open,
  onClose,
  citySlug,
  cityName,
  country,
  camera,
  layers,
  activeThemeId,
  themeColorOverrides,
  isDarkUi,
  onDownloadedToast,
}: StudioTriptychModalProps) {
  const { m, fmt } = useI18n();
  const [slugs, setSlugs] = useState<[string, string, string]>(() => pickInitialSlugs(citySlug));
  const [customPlaces, setCustomPlaces] = useState<
    [Omit<TriptychCitySlot, 'themeId'> | null, Omit<TriptychCitySlot, 'themeId'> | null, Omit<TriptychCitySlot, 'themeId'> | null]
  >([null, null, null]);
  const [searchingSlot, setSearchingSlot] = useState<0 | 1 | 2 | null>(null);
  const [seriesTitle, setSeriesTitle] = useState('');
  const [panelThemes, setPanelThemes] = useState<[ThemeId, ThemeId, ThemeId]>([
    activeThemeId,
    activeThemeId,
    activeThemeId,
  ]);
  const [layout, setLayout] = useState<TriptychLayout>('gallery');
  const [darkFrame, setDarkFrame] = useState(isDarkUi);
  const [equalScale, setEqualScale] = useState(true);
  const [tier, setTier] = useState<TriptychTier>('4k');
  const [printMarks, setPrintMarks] = useState(false);

  const [panelImages, setPanelImages] = useState<
    [string | undefined, string | undefined, string | undefined]
  >([undefined, undefined, undefined]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capturingPreview, setCapturingPreview] = useState(false);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const selectedTier = TRIPTYCH_TIERS.find((t) => t.id === tier) ?? TRIPTYCH_TIERS[1];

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
        : buildSlotFromSlug(slugs[0], panelThemes[0], firstFallback),
      customPlaces[1]
        ? { ...customPlaces[1], themeId: panelThemes[1] }
        : buildSlotFromSlug(slugs[1], panelThemes[1]),
      customPlaces[2]
        ? { ...customPlaces[2], themeId: panelThemes[2] }
        : buildSlotFromSlug(slugs[2], panelThemes[2]),
    ];
  }, [slugs, customPlaces, panelThemes, citySlug, cityName, country, camera.lat, camera.lng, camera.zoom]);

  const { cameras: panelCameras, scaleSpanLabel } = useMemo(
    () => computeTriptychPanelCameras(slots, camera.zoom, equalScale, 680),
    [slots, camera.zoom, equalScale]
  );

  // 3 城坐标、比例尺或主题变化时复用单 WebGL2 上下文按序抓取 3 张预览底图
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

  // 版式/卡纸/捕获图变化时实时合成左侧预览图（纯 Canvas，切换版式 0ms 响应）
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

  const applyPreset = (presetSlugs: readonly [string, string, string]) => {
    setCustomPlaces([null, null, null]);
    setSlugs([presetSlugs[0], presetSlugs[1], presetSlugs[2]]);
  };

  const handleSlotCityChange = (index: 0 | 1 | 2, nextSlug: string) => {
    if (nextSlug === '__custom__') return;
    setCustomPlaces((prev) => {
      const next: [
        Omit<TriptychCitySlot, 'themeId'> | null,
        Omit<TriptychCitySlot, 'themeId'> | null,
        Omit<TriptychCitySlot, 'themeId'> | null,
      ] = [...prev];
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
      const next: [
        Omit<TriptychCitySlot, 'themeId'> | null,
        Omit<TriptychCitySlot, 'themeId'> | null,
        Omit<TriptychCitySlot, 'themeId'> | null,
      ] = [...prev];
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

  const pillCls = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium transition ${
      active
        ? isDarkUi
          ? 'bg-white text-neutral-950'
          : 'bg-neutral-950 text-white'
        : 'border border-current/15 opacity-75 hover:opacity-100'
    }`;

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
                    heading={slots.map((s) => s.name).join(' · ')}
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

          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold opacity-75">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{m.studio.triptychPresetsLabel}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TRIPTYCH_PRESETS.map((preset) => {
                    const active =
                      preset.slugs[0] === slugs[0] &&
                      preset.slugs[1] === slugs[1] &&
                      preset.slugs[2] === slugs[2];
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`triptych-preset-${preset.id}`}
                        onClick={() => applyPreset(preset.slugs)}
                        className={pillCls(active)}
                      >
                        {m.studio.triptychPresetNames[preset.id]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold opacity-75">
                    <Globe2 className="h-3.5 w-3.5" />
                    <span>{m.studio.triptychCitiesLabel}</span>
                  </span>
                  <button
                    type="button"
                    data-testid="triptych-unify-themes-btn"
                    onClick={() => setPanelThemes([panelThemes[0], panelThemes[0], panelThemes[0]])}
                    className="text-[11px] font-medium opacity-65 underline-offset-2 hover:underline hover:opacity-100"
                  >
                    {m.studio.triptychSyncTheme}
                  </button>
                </div>
                {([0, 1, 2] as const).map((idx) => (
                  <div key={idx} className="grid grid-cols-12 items-center gap-1.5">
                    <span className="col-span-1 font-mono text-[11px] font-semibold opacity-50">
                      0{idx + 1}
                    </span>
                    <select
                      aria-label={`Triptych city ${idx + 1}`}
                      data-testid={`triptych-city-${idx}`}
                      value={customPlaces[idx] ? '__custom__' : slugs[idx]}
                      onChange={(e) => handleSlotCityChange(idx, e.target.value)}
                      className={`col-span-5 rounded-xl border px-2 py-1.5 text-xs font-medium focus:outline-none ${
                        isDarkUi
                          ? 'border-white/15 bg-[#1b202b] text-white'
                          : 'border-black/12 bg-neutral-50 text-neutral-900'
                      }`}
                    >
                      {customPlaces[idx] ? (
                        <option value="__custom__">{customPlaces[idx]!.name}</option>
                      ) : (
                        !getCityBySlug(slugs[idx]) && (
                          <option value={slugs[idx]}>{slots[idx].name}</option>
                        )
                      )}
                      {CURATED_CITIES.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      data-testid={`triptych-search-city-${idx}`}
                      title={m.studio.triptychSearchAnyCity}
                      aria-label={`${m.studio.triptychSearchAnyCity} ${idx + 1}`}
                      onClick={() => setSearchingSlot(idx)}
                      className={`col-span-1 flex h-8 items-center justify-center rounded-xl border transition ${
                        isDarkUi
                          ? 'border-white/15 bg-white/8 hover:bg-white/16'
                          : 'border-black/12 bg-neutral-50 hover:bg-black/8'
                      }`}
                    >
                      <Search className="h-3.5 w-3.5" />
                    </button>
                    <select
                      aria-label={`Triptych theme ${idx + 1}`}
                      data-testid={`triptych-theme-${idx}`}
                      value={panelThemes[idx]}
                      onChange={(e) => handleSlotThemeChange(idx, e.target.value as ThemeId)}
                      className={`col-span-5 rounded-xl border px-2 py-1.5 text-xs font-medium focus:outline-none ${
                        isDarkUi
                          ? 'border-white/15 bg-[#1b202b] text-white'
                          : 'border-black/12 bg-neutral-50 text-neutral-900'
                      }`}
                    >
                      {THEMES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {m.themes[t.id].name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-75">
                  <Type className="h-3.5 w-3.5" />
                  <span>{m.studio.triptychSeriesTitleLabel}</span>
                </span>
                <input
                  type="text"
                  maxLength={48}
                  data-testid="triptych-series-title-input"
                  value={seriesTitle}
                  onChange={(e) => setSeriesTitle(e.target.value)}
                  placeholder={m.studio.triptychSeriesTitlePlaceholder}
                  className={`w-full rounded-xl border px-3 py-1.5 text-xs focus:outline-none ${
                    isDarkUi
                      ? 'border-white/15 bg-[#1b202b] text-white placeholder:text-white/35'
                      : 'border-black/12 bg-neutral-50 text-neutral-900 placeholder:text-neutral-400'
                  }`}
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="triptych-layout-gallery"
                  onClick={() => setLayout('gallery')}
                  className={pillCls(layout === 'gallery')}
                >
                  {m.studio.triptychLayoutGallery}
                </button>
                <button
                  type="button"
                  data-testid="triptych-layout-panoramic"
                  onClick={() => setLayout('panoramic')}
                  className={pillCls(layout === 'panoramic')}
                >
                  {m.studio.triptychLayoutPanoramic}
                </button>
                <button
                  type="button"
                  data-testid="triptych-scale-toggle"
                  onClick={() => setEqualScale((v) => !v)}
                  className={pillCls(equalScale)}
                >
                  {m.studio.triptychEqualScale}
                </button>
                <button
                  type="button"
                  data-testid="triptych-frame-toggle"
                  onClick={() => setDarkFrame((v) => !v)}
                  className={pillCls(darkFrame)}
                >
                  {darkFrame ? m.studio.ribbonDarkMat : m.studio.ribbonLightMat}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {TRIPTYCH_TIERS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`triptych-tier-${t.id}`}
                    onClick={() => setTier(t.id)}
                    className={`rounded-xl border px-2.5 py-2 text-left transition ${
                      tier === t.id
                        ? isDarkUi
                          ? 'border-white bg-white/12'
                          : 'border-neutral-950 bg-neutral-950/6'
                        : 'border-current/12 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <div className="text-xs font-bold">{t.id.toUpperCase()}</div>
                    <div className="font-mono text-[10px] opacity-65">{t.sublabel}</div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-testid="triptych-print-marks-toggle"
                aria-pressed={printMarks}
                onClick={() => setPrintMarks((v) => !v)}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-medium transition ${
                  printMarks
                    ? isDarkUi
                      ? 'border-white bg-white/12'
                      : 'border-neutral-950 bg-neutral-950/6'
                    : 'border-current/12 opacity-75 hover:opacity-100'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Crop className="h-3.5 w-3.5" />
                  <span>{m.export.svgPrintMarksLabel}</span>
                </span>
                <span className="rounded-full bg-current/12 px-2 py-0.5 text-[10px] font-semibold">
                  {printMarks ? '3mm ON' : 'OFF'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                data-testid="triptych-download-png-btn"
                disabled={exporting !== null}
                onClick={() => void handleExport('png')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50 ${
                  isDarkUi
                    ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                    : 'bg-neutral-950 text-white hover:bg-neutral-800'
                }`}
              >
                {exporting === 'png' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>
                  {exporting === 'png' && exportProgress
                    ? `${exportProgress.done}/${exportProgress.total} · ${tier.toUpperCase()}`
                    : m.studio.triptychDownloadPng}
                </span>
              </button>
              <button
                type="button"
                data-testid="triptych-download-pdf-btn"
                disabled={exporting !== null}
                onClick={() => void handleExport('pdf')}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-current/20 px-4 py-2.5 text-xs font-semibold transition hover:bg-current/8 disabled:opacity-50"
              >
                {exporting === 'pdf' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                <span>
                  {exporting === 'pdf' && exportProgress
                    ? `${exportProgress.done}/${exportProgress.total} · PDF`
                    : m.export.btnDownloadPdf}
                </span>
              </button>
            </div>
          </div>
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
