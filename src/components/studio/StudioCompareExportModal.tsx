/**
 * [INPUT]: 依赖 react、lucide-react、@/lib/comparePosterRenderer、@/lib/exportPackaging、../PosterMockupPreview 与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioCompareExportModal，提供卷帘/斜切/双联画三版式、1080p/4K/8K 三档下载与实景装裱 Mockup 预览
 * [POS]: components/studio 的分屏对比高清海报导出弹窗，由 StudioCompareOverlay 按需动态懒加载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import { Columns2, Crop, Download, FileText, Loader2, Slash, SplitSquareHorizontal, X } from 'lucide-react';
import type { CityBoundaryGeometry } from '@/lib/cityBoundary';
import {
  COMPARE_POSTER_TIERS,
  renderComparePosterBlob,
  renderComparePosterCanvas,
  renderComparePosterDataUrl,
  type ComparePosterLayout,
  type ComparePosterTier,
  type CompareSideRenderConfig,
} from '@/lib/comparePosterRenderer';
import type { CustomStoryPin } from '@/lib/customStoryPins';
import { triggerBlobDownload } from '@/lib/exportPackaging';
import { canvasToPrintPdfBlob } from '@/lib/pdfExport';
import type {
  BBox,
  CameraState,
  GpxRoute,
  MapLayerVisibility,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import { PosterMockupPreview } from '../PosterMockupPreview';

export interface StudioCompareExportModalProps {
  citySlug: string;
  cityName: string;
  cityBbox: BBox;
  cityBoundary: CityBoundaryGeometry | null;
  camera: CameraState;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  timezone: string;
  route: GpxRoute | null;
  customPins: CustomStoryPin[];
  showJourneyLine: boolean;
  isDarkUi: boolean;
  splitPct: number;
  initialLayout?: ComparePosterLayout;
  left: CompareSideRenderConfig;
  right: CompareSideRenderConfig;
  onClose: () => void;
}

export function StudioCompareExportModal(props: StudioCompareExportModalProps) {
  const {
    citySlug,
    cityName,
    cityBbox,
    cityBoundary,
    camera,
    mode,
    layers,
    timezone,
    route,
    customPins,
    showJourneyLine,
    isDarkUi,
    splitPct,
    initialLayout = 'split',
    left,
    right,
    onClose,
  } = props;

  const { m } = useI18n();
  const [layout, setLayout] = useState<ComparePosterLayout>(initialLayout);
  const [tier, setTier] = useState<ComparePosterTier>('4k');
  const [printMarks, setPrintMarks] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(12);
  const reqIdRef = useRef(0);

  const selectedTier =
    COMPARE_POSTER_TIERS.find((t) => t.id === tier) ?? COMPARE_POSTER_TIERS[1];

  useEffect(() => {
    const reqId = ++reqIdRef.current;
    let cancelled = false;
    const timer = setTimeout(() => {
      setRendering(true);
      setProgress(12);
      void renderComparePosterDataUrl({
        width: 1140,
        height: 760,
        splitPct,
        layout,
        citySlug,
        cityName,
        cityBounds: cityBbox,
        cityBoundary,
        camera,
        mode,
        layers,
        timezone,
        route,
        customPins,
        showJourneyLine,
        isDarkUi,
        includeSignature: tier === '1080p',
        left,
        right,
        onProgress: (p) => {
          if (!cancelled && reqIdRef.current === reqId) setProgress(p);
        },
      })
        .then((url) => {
          if (!cancelled && reqIdRef.current === reqId) {
            setPreviewUrl(url);
            setRendering(false);
          }
        })
        .catch(() => {
          if (!cancelled && reqIdRef.current === reqId) setRendering(false);
        });
    }, 40);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    layout,
    tier,
    splitPct,
    citySlug,
    cityName,
    cityBbox,
    cityBoundary,
    camera,
    mode,
    layers,
    timezone,
    route,
    customPins,
    showJourneyLine,
    isDarkUi,
    left,
    right,
  ]);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setProgress(8);
    try {
      const blob = await renderComparePosterBlob({
        width: selectedTier.width,
        height: selectedTier.height,
        splitPct,
        layout,
        citySlug,
        cityName,
        cityBounds: cityBbox,
        cityBoundary,
        camera,
        mode,
        layers,
        timezone,
        route,
        customPins,
        showJourneyLine,
        isDarkUi,
        includeSignature: selectedTier.includeSignature,
        left,
        right,
        onProgress: setProgress,
      });
      triggerBlobDownload(
        blob,
        `everycitymap-${citySlug}-compare-${layout}-${selectedTier.width}x${selectedTier.height}.png`
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    setProgress(8);
    try {
      const canvas = await renderComparePosterCanvas({
        width: selectedTier.width,
        height: selectedTier.height,
        splitPct,
        layout,
        citySlug,
        cityName,
        cityBounds: cityBbox,
        cityBoundary,
        camera,
        mode,
        layers,
        timezone,
        route,
        customPins,
        showJourneyLine,
        isDarkUi,
        includeSignature: selectedTier.includeSignature,
        left,
        right,
        onProgress: setProgress,
      });
      const pdfBlob = await canvasToPrintPdfBlob(canvas, 300, 0.96, {
        includePrintMarks: printMarks,
      });
      const printSuffix = printMarks ? '-print-bleed' : '';
      triggerBlobDownload(
        pdfBlob,
        `everycitymap-${citySlug}-compare-${layout}-${selectedTier.width}x${selectedTier.height}${printSuffix}.pdf`
      );
    } finally {
      setDownloading(false);
    }
  };

  const busy = rendering || downloading;
  const heading = `${cityName} · ${left.label} vs ${right.label}`;

  return (
    <div
      data-testid="compare-export-modal"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={() => !downloading && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={m.studio.compareExportTitle}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-black/8 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight">{m.studio.compareExportTitle}</h2>
            <p className="text-xs text-neutral-500">{heading}</p>
          </div>
          <button
            type="button"
            disabled={downloading}
            data-testid="compare-export-close-btn"
            onClick={onClose}
            aria-label={m.common.close}
            className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 md:grid-cols-12">
          {/* Left: Real-world Mockup Preview + Framed Mockup Download */}
          <div className="relative flex min-h-[340px] flex-col justify-center md:col-span-7">
            {previewUrl ? (
              <PosterMockupPreview
                previewUrl={previewUrl}
                previewAlt={heading}
                heading={cityName}
                presetName={`${left.label} vs ${right.label}`}
              />
            ) : (
              <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-xl border border-black/8 bg-neutral-50 text-xs text-neutral-500">
                <Loader2 className="h-5 w-5 animate-spin text-neutral-900" />
                <span>{m.studio.compareRendering}</span>
              </div>
            )}

            {busy && previewUrl && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-white/85 p-4 text-center backdrop-blur-xs">
                <Loader2 className="h-6 w-6 animate-spin text-neutral-950" />
                <div className="mt-2 text-xs font-semibold text-neutral-900">
                  {m.studio.compareRendering} {progress}%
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

          {/* Right: Layout & Resolution Tiers */}
          <div className="flex flex-col justify-between gap-4 md:col-span-5">
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">
                  {m.export.titleAndLayout}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'split', label: m.studio.compareLayoutSplit, icon: SplitSquareHorizontal },
                      { id: 'diagonal', label: m.studio.compareLayoutDiagonal, icon: Slash },
                      { id: 'diptych', label: m.studio.compareLayoutDiptych, icon: Columns2 },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      disabled={downloading}
                      data-testid={`compare-layout-${id}`}
                      onClick={() => setLayout(id)}
                      className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition ${
                        layout === id
                          ? 'border-neutral-950 bg-neutral-950 text-white'
                          : 'border-black/10 bg-neutral-50 text-neutral-700 hover:border-black/25'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {COMPARE_POSTER_TIERS.map((spec) => {
                  const active = tier === spec.id;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      disabled={downloading}
                      data-testid={`compare-tier-${spec.id}`}
                      onClick={() => setTier(spec.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        active
                          ? 'border-neutral-950 bg-neutral-950 text-white shadow-sm'
                          : 'border-black/10 bg-white text-neutral-900 hover:border-black/25'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold">{spec.label}</div>
                        <div
                          className={`font-mono text-[10px] ${
                            active ? 'text-white/70' : 'text-neutral-500'
                          }`}
                        >
                          {spec.sublabel}
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          active ? 'bg-white/15 text-white' : 'bg-neutral-100 text-neutral-700'
                        }`}
                      >
                        {m.common.free}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={busy}
                data-testid="compare-export-download-btn"
                onClick={() => void handleDownload()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 py-3 text-xs font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>
                  {downloading
                    ? `${m.studio.compareRendering} ${progress}%`
                    : `${m.studio.compareDownloadBtn} (${selectedTier.width}×${selectedTier.height})`}
                </span>
              </button>
              <button
                type="button"
                disabled={busy}
                data-testid="compare-print-marks-toggle"
                aria-pressed={printMarks}
                onClick={() => setPrintMarks((v) => !v)}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-medium transition disabled:opacity-50 ${
                  printMarks
                    ? 'border-neutral-950 bg-neutral-950/6 text-neutral-950'
                    : 'border-black/10 bg-neutral-50/70 text-neutral-600 hover:border-black/22 hover:text-neutral-950'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Crop className="h-3.5 w-3.5 shrink-0" />
                  <span>{m.export.svgPrintMarksLabel}</span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    printMarks ? 'bg-neutral-950 text-white' : 'bg-black/8 text-neutral-500'
                  }`}
                >
                  {printMarks ? '3mm ON' : 'OFF'}
                </span>
              </button>
              <button
                type="button"
                disabled={busy}
                data-testid="compare-export-pdf-btn"
                onClick={() => void handleDownloadPdf()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-black/14 bg-white py-2.5 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{m.export.btnDownloadPdf}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
