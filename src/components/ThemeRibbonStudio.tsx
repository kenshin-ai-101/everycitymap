/**
 * [INPUT]: 依赖 react、lucide-react、@/lib/themeRibbonRenderer、@/lib/themeRibbonExport（按需）、@/lib/pdfExport、@/lib/exportPackaging、@/lib/themes、./PosterMockupPreview 与 ./I18nProvider
 * [OUTPUT]: 对外提供 ThemeRibbonStudio（多主题色带拼图编排器、实景挂墙装裱预览与 4K 离屏 PNG/PDF 导出面板）
 * [POS]: components 的多主题色带拼图海报子面板，挂载于 ThemeContactSheetModal 的色带模式标签下
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Crop, Download, FileText, Link2, Loader2, Sparkles } from 'lucide-react';
import { trackShareLinkCopied } from '@/lib/analytics';
import { encodeArtworkz } from '@/lib/artworkz';
import { formatCoordinates, triggerBlobDownload } from '@/lib/exportPackaging';
import { buildRibbonShareQuery } from '@/lib/ogCardModel';
import { canvasToPrintPdfBlob } from '@/lib/pdfExport';
import {
  THEME_RIBBON_PRESETS,
  renderThemeRibbonPosterCanvas,
  type RibbonBandAngle,
} from '@/lib/themeRibbonRenderer';
import { THEMES, getEffectiveThemeColors } from '@/lib/themes';
import type {
  AtmosphereState,
  CameraState,
  MapLayerVisibility,
  RibbonShareSnapshot,
  ThemeColorOverrides,
  ThemeId,
} from '@/lib/types';
import { useI18n } from './I18nProvider';
import { PosterMockupPreview } from './PosterMockupPreview';

export interface ThemeRibbonStudioProps {
  citySlug: string;
  cityName: string;
  country: string;
  timezone: string;
  mode: '2d' | '3d';
  camera: CameraState;
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  thumbs: Partial<Record<ThemeId, string>>;
  themeColorOverrides: ThemeColorOverrides;
  isDarkUi: boolean;
  initialSnapshot?: RibbonShareSnapshot | null;
  onDownloadedToast?: (msg: string) => void;
}

export function ThemeRibbonStudio({
  citySlug,
  cityName,
  country,
  timezone,
  mode,
  camera,
  layers,
  atmosphere,
  thumbs,
  themeColorOverrides,
  isDarkUi,
  initialSnapshot,
  onDownloadedToast,
}: ThemeRibbonStudioProps) {
  const { m, fmt } = useI18n();
  const [selectedThemes, setSelectedThemes] = useState<ThemeId[]>(
    initialSnapshot?.themes && initialSnapshot.themes.length >= 2
      ? initialSnapshot.themes
      : ['paper', 'terracotta', 'sunset', 'midnight', 'noir']
  );
  const [angle, setAngle] = useState<RibbonBandAngle>(initialSnapshot?.angle ?? 'diagonal');
  const [darkFrame, setDarkFrame] = useState(initialSnapshot?.darkFrame ?? false);
  const [hdQuality, setHdQuality] = useState<'4k' | 'instant'>('4k');
  const [printMarks, setPrintMarks] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);
  const [renderProgress, setRenderProgress] = useState<{ done: number; total: number } | null>(null);

  const coordsText = formatCoordinates(camera.lat, camera.lng);
  const readyKey = selectedThemes.map((id) => (thumbs[id] ? '1' : '0')).join('');

  // 构造双用途色带分享链接（?mode=ribbon&themes=... 供社交爬虫直出色带 OG 图，#artworkz= 供浏览器打开自动还原）
  const { sharePath, shareUrl } = useMemo(() => {
    const ribbon: RibbonShareSnapshot = {
      themes: selectedThemes,
      angle,
      darkFrame,
    };
    const encoded = encodeArtworkz({
      citySlug,
      cityName,
      country,
      timezone,
      theme: selectedThemes[0] ?? 'paper',
      customColors: themeColorOverrides[selectedThemes[0] ?? 'paper'],
      mode,
      camera,
      layers,
      isolatedLayer: 'all',
      atmosphere,
      ribbon,
    });
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://everycitymap.com';
    const ogQuery = buildRibbonShareQuery({ themes: selectedThemes, angle, darkFrame });
    const hash = encoded ? `#artworkz=${encoded}` : '';
    const path = `/studio/${encodeURIComponent(citySlug)}${ogQuery}${hash}`;
    return { sharePath: path, shareUrl: `${origin}${path}` };
  }, [
    selectedThemes,
    angle,
    darkFrame,
    citySlug,
    cityName,
    country,
    timezone,
    themeColorOverrides,
    mode,
    camera,
    layers,
    atmosphere,
  ]);

  const handleCopyShareLink = () => {
    if (typeof window !== 'undefined' && sharePath) {
      window.history.replaceState(null, '', sharePath);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(shareUrl).catch(() => {});
      }
    }
    setCopiedShare(true);
    trackShareLinkCopied('ribbon', citySlug);
    onDownloadedToast?.(m.studio.ribbonShareCopied);
    setTimeout(() => setCopiedShare(false), 2400);
  };

  useEffect(() => {
    let cancelled = false;
    void renderThemeRibbonPosterCanvas({
      width: 1600,
      height: 1200,
      themes: selectedThemes,
      angle,
      thumbs,
      cityName,
      country,
      coordinatesText: coordsText,
      darkFrame,
    }).then((canvas) => {
      if (!cancelled) setPreviewUrl(canvas.toDataURL('image/jpeg', 0.92));
    });
    return () => {
      cancelled = true;
    };
  }, [selectedThemes, angle, darkFrame, readyKey, cityName, country, coordsText, thumbs]);

  const toggleTheme = (id: ThemeId) => {
    setSelectedThemes((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 2) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 6) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleExport = async (format: 'png' | 'pdf') => {
    setExporting(format);
    setRenderProgress(null);
    try {
      let canvas: HTMLCanvasElement;
      if (hdQuality === '4k') {
        const { renderHighResThemeRibbonCanvas } = await import('@/lib/themeRibbonExport');
        canvas = await renderHighResThemeRibbonCanvas({
          themes: selectedThemes,
          angle,
          camera,
          layers,
          themeColorOverrides,
          fallbackThumbs: thumbs,
          cityName,
          country,
          coordinatesText: coordsText,
          darkFrame,
          onProgress: (done, total) => setRenderProgress({ done, total }),
        });
      } else {
        canvas = await renderThemeRibbonPosterCanvas({
          width: 2400,
          height: 1800,
          themes: selectedThemes,
          angle,
          thumbs,
          cityName,
          country,
          coordinatesText: coordsText,
          darkFrame,
        });
      }
      const slug = selectedThemes.join('-');
      const suffix = hdQuality === '4k' ? '-4k' : '';
      if (format === 'pdf') {
        const pdfBlob = await canvasToPrintPdfBlob(canvas, 300, 0.96, {
          includePrintMarks: printMarks,
        });
        const printSuffix = printMarks ? '-print-bleed' : '';
        triggerBlobDownload(
          pdfBlob,
          `everycitymap-${citySlug}-ribbon-${slug}${suffix}${printSuffix}.pdf`
        );
      } else {
        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (pngBlob) {
          triggerBlobDownload(pngBlob, `everycitymap-${citySlug}-ribbon-${slug}${suffix}.png`);
        }
      }
      onDownloadedToast?.(fmt(m.studio.ribbonDownloaded, { city: cityName }));
    } finally {
      setExporting(null);
      setRenderProgress(null);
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
    <div
      data-testid="theme-ribbon-studio"
      className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 lg:grid-cols-12"
    >
      <div className="flex flex-col items-center justify-center lg:col-span-7">
        <div
          className={`flex min-h-[380px] w-full items-center justify-center rounded-2xl border p-3.5 shadow-lg ${
            isDarkUi ? 'border-white/12 bg-white/[0.04]' : 'border-black/10 bg-[#f6f4ef]/80'
          }`}
        >
          {previewUrl ? (
            <div data-testid="theme-ribbon-preview-img" className="w-full">
              <PosterMockupPreview
                previewUrl={previewUrl}
                previewAlt={`${cityName} theme ribbon poster`}
                heading={`${cityName} · ${m.studio.contactSheetTabRibbon}`}
                presetName={hdQuality === '4k' ? '4K · 3840×2880' : '2K · 2400×1800'}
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
              <span>{m.studio.ribbonPresetsLabel}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {THEME_RIBBON_PRESETS.map((preset) => {
                const isSame =
                  preset.themes.length === selectedThemes.length &&
                  preset.themes.every((id, i) => selectedThemes[i] === id);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`ribbon-preset-${preset.id}`}
                    onClick={() => setSelectedThemes([...preset.themes])}
                    className={pillCls(isSame)}
                  >
                    {m.studio.ribbonPresetNames[preset.id]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="ribbon-angle-diagonal"
              onClick={() => setAngle('diagonal')}
              className={pillCls(angle === 'diagonal')}
            >
              {m.studio.ribbonDiagonal}
            </button>
            <button
              type="button"
              data-testid="ribbon-angle-vertical"
              onClick={() => setAngle('vertical')}
              className={pillCls(angle === 'vertical')}
            >
              {m.studio.ribbonVertical}
            </button>
            <button
              type="button"
              data-testid="ribbon-frame-toggle"
              onClick={() => setDarkFrame((v) => !v)}
              className={pillCls(darkFrame)}
            >
              {darkFrame ? m.studio.ribbonDarkMat : m.studio.ribbonLightMat}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="ribbon-quality-4k"
              onClick={() => setHdQuality('4k')}
              className={pillCls(hdQuality === '4k')}
            >
              {m.studio.ribbonQuality4k}
            </button>
            <button
              type="button"
              data-testid="ribbon-quality-instant"
              onClick={() => setHdQuality('instant')}
              className={pillCls(hdQuality === 'instant')}
            >
              {m.studio.ribbonQualityInstant}
            </button>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold opacity-75">{m.studio.ribbonPickThemes}</span>
              <span className="font-mono text-[11px] opacity-60">
                {selectedThemes.length} / 6
              </span>
            </div>
            <div className="grid max-h-[210px] grid-cols-2 gap-1.5 overflow-y-auto pr-1">
              {THEMES.map((t) => {
                const pos = selectedThemes.indexOf(t.id);
                const picked = pos >= 0;
                const dots = getEffectiveThemeColors(t.id, themeColorOverrides[t.id]);
                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`ribbon-theme-chip-${t.id}`}
                    onClick={() => toggleTheme(t.id)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition ${
                      picked
                        ? isDarkUi
                          ? 'border-white bg-white/12 font-semibold'
                          : 'border-neutral-950 bg-neutral-950/6 font-semibold'
                        : 'border-current/12 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/20"
                        style={{ backgroundColor: dots[2] }}
                      />
                      <span className="truncate">{m.themes[t.id].name}</span>
                    </span>
                    {picked && (
                      <span className="shrink-0 rounded-full bg-current/15 px-1.5 font-mono text-[10px]">
                        {pos + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <button
            type="button"
            disabled={exporting !== null}
            data-testid="ribbon-print-marks-toggle"
            aria-pressed={printMarks}
            onClick={() => setPrintMarks((v) => !v)}
            className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-medium transition disabled:opacity-50 ${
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
          <button
            type="button"
            disabled={exporting !== null}
            data-testid="ribbon-copy-link-btn"
            data-share-url={shareUrl}
            onClick={handleCopyShareLink}
            className={`flex w-full items-center justify-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${
              copiedShare
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                : 'border-current/20 hover:bg-current/8'
            }`}
          >
            {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
            <span>{copiedShare ? m.studio.ribbonShareCopied : m.studio.ribbonCopyLinkBtn}</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="ribbon-download-png-btn"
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
              {exporting === 'png' && renderProgress
                ? `${renderProgress.done}/${renderProgress.total} · 4K`
                : m.studio.ribbonDownloadPng}
            </span>
          </button>
          <button
            type="button"
            data-testid="ribbon-download-pdf-btn"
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
              {exporting === 'pdf' && renderProgress
                ? `${renderProgress.done}/${renderProgress.total} · 4K`
                : m.export.btnDownloadPdf}
            </span>
          </button>
          </div>
        </div>
      </div>
    </div>
  );
}
