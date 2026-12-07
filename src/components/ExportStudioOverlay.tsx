'use client';

import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Frame,
  Layers,
  Loader2,
  Monitor,
  Printer,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { EXPORT_PRESETS } from '@/lib/exportPresets';
import {
  formatCoordinates,
  renderHighResPoster,
  renderHighResPosterBlob,
  triggerBlobDownload,
} from '@/lib/exportEngine';
import { getTheme } from '@/lib/themes';
import type {
  AtmosphereState,
  CameraState,
  ExportCategory,
  GpxRoute,
  MapLayerVisibility,
  PosterOverlayStyle,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';

interface ExportStudioOverlayProps {
  citySlug: string;
  cityName: string;
  country: string;
  camera: CameraState;
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  timezone: string;
  route?: GpxRoute | null;
  onClose: () => void;
  onOpenDeconstruct: () => void;
}

type QualityScale = '1080p' | '4k' | 'full';

export function ExportStudioOverlay({
  citySlug,
  cityName,
  country,
  camera,
  themeId,
  customColors,
  mode,
  layers,
  atmosphere,
  timezone,
  route,
  onClose,
  onOpenDeconstruct,
}: ExportStudioOverlayProps) {
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const [step, setStep] = useState<1 | 2>(1);
  const [category, setCategory] = useState<ExportCategory>('print');
  const [presetId, setPresetId] = useState<string>('print-square-18');
  const [swappedOrientation, setSwappedOrientation] = useState(false);

  // Step 2 customization state
  const [posterStyle, setPosterStyle] = useState<PosterOverlayStyle>('editorial');
  const [title, setTitle] = useState(cityName);
  const [subtitle, setSubtitle] = useState(country);
  const [showCoords, setShowCoords] = useState(true);
  const [quality, setQuality] = useState<QualityScale>('4k');

  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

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
  const aspect = baseW / baseH;

  const targetDims = useMemo(() => {
    const maxLong =
      quality === '1080p'
        ? 1600
        : quality === '4k'
          ? 4000
          : 8000;
    const scale = maxLong / Math.max(baseW, baseH);
    return {
      width: Math.round(baseW * scale),
      height: Math.round(baseH * scale),
    };
  }, [baseW, baseH, quality]);

  const handleCategoryChange = (cat: ExportCategory) => {
    setCategory(cat);
    const first = EXPORT_PRESETS.find((p) => p.category === cat);
    if (first) {
      setPresetId(first.id);
      setSwappedOrientation(false);
    }
  };

  const generatePreview = async (
    nextStyle = posterStyle,
    nextTitle = title,
    nextSub = subtitle,
    nextCoords = showCoords
  ) => {
    setRendering(true);
    setProgress(12);
    setStatusText('Preparing preview…');
    try {
      const pMax = 1080;
      const s = Math.min(1, pMax / Math.max(baseW, baseH));
      const url = await renderHighResPoster({
        width: Math.round(baseW * s),
        height: Math.round(baseH * s),
        camera,
        themeId,
        customColors,
        mode,
        layers,
        atmosphere,
        timezone,
        route,
        posterStyle: nextStyle,
        title: nextTitle,
        subtitle: nextSub,
        showCoords: nextCoords,
        onProgress: (p, msg) => {
          setProgress(p);
          setStatusText(msg);
        },
      });
      setPreviewUrl(url);
    } finally {
      setRendering(false);
    }
  };

  const handleContinue = () => {
    setStep(2);
    void generatePreview();
  };

  const handleExportDownload = async () => {
    setRendering(true);
    setProgress(8);
    setStatusText(`Rendering ${targetDims.width} × ${targetDims.height}px PNG…`);
    try {
      const blob = await renderHighResPosterBlob({
        width: targetDims.width,
        height: targetDims.height,
        camera,
        themeId,
        customColors,
        mode,
        layers,
        atmosphere,
        timezone,
        route,
        posterStyle,
        title,
        subtitle,
        showCoords,
        onProgress: (p, msg) => {
          setProgress(p);
          setStatusText(msg);
        },
      });
      triggerBlobDownload(
        blob,
        `everycitymap-${citySlug}-${themeId}-${targetDims.width}x${targetDims.height}.png`
      );
    } finally {
      setRendering(false);
    }
  };

  // Compute Step 1 crop frame box in viewport %
  const frameStyle = useMemo(() => {
    // Fit comfortably inside 70vh height and 72vw width
    if (aspect >= 1) {
      return {
        width: `min(68vw, calc(66vh * ${aspect.toFixed(4)}))`,
        aspectRatio: `${baseW} / ${baseH}`,
      };
    }
    return {
      height: `min(66vh, calc(68vw / ${aspect.toFixed(4)}))`,
      aspectRatio: `${baseW} / ${baseH}`,
    };
  }, [aspect, baseW, baseH]);

  return (
    <>
      {/* STEP 1: Live Interactive Crop Frame over draggable map */}
      {step === 1 && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center">
          {/* Top hint pill */}
          <div className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-neutral-950/75 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md">
            Drag the map to choose your area
          </div>

          {/* Transparent Crop Window with dark outer scrim via massive box-shadow */}
          <div
            style={{
              ...frameStyle,
              boxShadow: '0 0 0 9999px rgba(10, 12, 16, 0.62)',
            }}
            className="pointer-events-none relative rounded-xs border border-white/75 transition-all duration-200"
          >
            {/* Corner ticks */}
            <span className="absolute -left-px -top-px h-3 w-3 border-l-2 border-t-2 border-white" />
            <span className="absolute -right-px -top-px h-3 w-3 border-r-2 border-t-2 border-white" />
            <span className="absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 border-white" />
            <span className="absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 border-white" />

            {/* Live Title Preview inside crop frame */}
            <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between">
              <div
                className={
                  theme.isDarkUi ? 'text-white drop-shadow' : 'text-neutral-950 drop-shadow-[0_1px_8px_rgba(255,255,255,0.9)]'
                }
              >
                <div className="font-serif text-xl font-bold tracking-wider uppercase sm:text-2xl">
                  {title}
                </div>
                <div className="font-mono text-[10px] opacity-80">
                  {formatCoordinates(camera.lat, camera.lng)}
                </div>
              </div>
              <div
                className={`text-[10px] font-medium opacity-75 ${
                  theme.isDarkUi ? 'text-white' : 'text-neutral-900'
                }`}
              >
                everycitymap
              </div>
            </div>
          </div>

          {/* Floating Bottom Export Frame Control Card */}
          <div className="pointer-events-auto fixed bottom-5 left-1/2 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-black/10 bg-white/95 p-3 text-neutral-950 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between gap-1">
              <div className="flex flex-1 items-center gap-1 rounded-xl bg-neutral-100 p-1">
                {(
                  [
                    ['social', 'Social', Share2],
                    ['print', 'Print', Printer],
                    ['wallpaper', 'Wallpaper', Monitor],
                  ] as const
                ).map(([catId, label, Icon]) => (
                  <button
                    key={catId}
                    type="button"
                    onClick={() => handleCategoryChange(catId)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                      category === catId
                        ? 'bg-neutral-950 text-white shadow-xs'
                        : 'text-neutral-600 hover:text-neutral-950'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close export frame"
                className="ml-1 rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <select
                value={preset.id}
                onChange={(e) => {
                  setPresetId(e.target.value);
                  setSwappedOrientation(false);
                }}
                className="flex-1 rounded-xl border border-black/12 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-neutral-950"
              >
                {categoryPresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.subtitle}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setSwappedOrientation((s) => !s)}
                title="Swap Portrait / Landscape"
                className="rounded-xl border border-black/12 p-2 text-neutral-700 hover:bg-neutral-100"
              >
                <RefreshCw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleContinue}
                className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-neutral-800"
              >
                <span>Continue</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-black/8 pt-2 text-[11px] text-neutral-500">
              <span>
                {baseW.toLocaleString()} × {baseH.toLocaleString()} px · Free 1080p, 4K &amp; 8K PNG
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeconstruct();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-black/12 px-2 py-1 font-medium text-neutral-800 hover:bg-neutral-100"
              >
                <Layers className="h-3 w-3" />
                <span>6 Layers</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Poster Typography & High-Resolution Render Dialog */}
      {step === 2 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
          >
            {/* Header breadcrumb */}
            <div className="flex items-center justify-between border-b border-black/8 px-6 py-4">
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>1. Frame ({preset.name})</span>
                </button>
                <span className="text-neutral-400">→</span>
                <span className="rounded-full bg-neutral-950 px-2.5 py-1 font-semibold text-white">
                  2. Style &amp; Download
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid flex-1 grid-cols-1 overflow-y-auto md:grid-cols-12">
              {/* Left Preview Canvas */}
              <div className="flex flex-col items-center justify-center bg-neutral-100/80 p-6 md:col-span-7">
                <div className="relative flex max-h-[54vh] w-full items-center justify-center">
                  {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt={`${title} map poster preview`}
                      className="max-h-[52vh] max-w-full rounded-lg border border-black/10 object-contain shadow-xl"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 py-20 text-xs text-neutral-500">
                      <Loader2 className="h-6 w-6 animate-spin text-neutral-800" />
                      <span>{statusText || 'Preparing preview…'}</span>
                    </div>
                  )}
                  {rendering && previewUrl && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center rounded-lg bg-white/70 backdrop-blur-xs">
                      <Loader2 className="h-6 w-6 animate-spin text-neutral-900" />
                      <span className="mt-2 text-xs font-medium text-neutral-800">
                        {statusText} ({progress}%)
                      </span>
                    </div>
                  )}
                </div>
                <div className="mt-3 font-mono text-[11px] text-neutral-500">
                  Output: {targetDims.width.toLocaleString()} × {targetDims.height.toLocaleString()} px · PNG
                </div>
              </div>

              {/* Right Customization Controls */}
              <div className="flex flex-col justify-between gap-5 border-t border-black/8 p-6 md:col-span-5 md:border-l md:border-t-0">
                <div className="space-y-4">
                  {/* Poster Layout */}
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">
                      <Frame className="h-3.5 w-3.5" />
                      Poster Layout
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['editorial', 'Editorial'],
                          ['gallery', 'Gallery Mat'],
                          ['swiss', 'Swiss Grid'],
                          ['minimal', 'Clean Map'],
                        ] as const
                      ).map(([id, lbl]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            setPosterStyle(id);
                            void generatePreview(id, title, subtitle, showCoords);
                          }}
                          className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                            posterStyle === id
                              ? 'border-neutral-950 bg-neutral-950 text-white'
                              : 'border-black/12 text-neutral-700 hover:border-black/30'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Typography Fields */}
                  {posterStyle !== 'minimal' && (
                    <div className="space-y-2.5">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-neutral-600">
                          City Title
                        </label>
                        <input
                          type="text"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          onBlur={() =>
                            void generatePreview(posterStyle, title, subtitle, showCoords)
                          }
                          className="w-full rounded-xl border border-black/14 px-3 py-2 text-xs font-medium outline-none focus:border-neutral-950"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-neutral-600">
                          Subtitle / Country
                        </label>
                        <input
                          type="text"
                          value={subtitle}
                          onChange={(e) => setSubtitle(e.target.value)}
                          onBlur={() =>
                            void generatePreview(posterStyle, title, subtitle, showCoords)
                          }
                          className="w-full rounded-xl border border-black/14 px-3 py-2 text-xs outline-none focus:border-neutral-950"
                        />
                      </div>
                      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-black/10 px-3 py-2 text-xs">
                        <span>Show coordinates</span>
                        <input
                          type="checkbox"
                          checked={showCoords}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setShowCoords(next);
                            void generatePreview(posterStyle, title, subtitle, next);
                          }}
                          className="h-4 w-4 accent-neutral-950"
                        />
                      </label>
                    </div>
                  )}

                  {/* Resolution Tier */}
                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">
                      Export Resolution (All Unlocked)
                    </label>
                    <div className="space-y-1.5">
                      {(
                        [
                          [
                            '1080p',
                            'Social Preview · 1080p',
                            'Fast 1600px render ready to share',
                          ],
                          [
                            '4k',
                            'Print Studio · 4K (4000px)',
                            'Crisp 300 DPI wall print & desktop display',
                          ],
                          [
                            'full',
                            'Ultra HD Gallery · 8000px',
                            'Up to 8000 × 8000px true tiled HD master PNG',
                          ],
                        ] as const
                      ).map(([qId, qTitle, qDesc]) => (
                        <button
                          key={qId}
                          type="button"
                          onClick={() => setQuality(qId)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                            quality === qId
                              ? 'border-neutral-950 bg-neutral-50 ring-1 ring-neutral-950'
                              : 'border-black/12 hover:border-black/30'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold">{qTitle}</div>
                            <div className="text-[11px] text-neutral-500">
                              {qDesc}
                            </div>
                          </div>
                          {quality === qId && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-neutral-950 text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    disabled={rendering}
                    onClick={handleExportDownload}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {rendering ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>
                      {rendering
                        ? statusText
                        : `Download PNG (${targetDims.width} × ${targetDims.height})`}
                    </span>
                  </button>
                  <p className="text-center text-[11px] text-neutral-500">
                    Rendered locally in your browser · Watermark-free · ODbL 1.0
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
