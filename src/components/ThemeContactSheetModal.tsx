/**
 * [INPUT]: 依赖 react、lucide-react、@/lib/themes、@/lib/offscreenThemeBatch（按需）、@/lib/exportPackaging、@/lib/posterTypography、@/lib/themeRibbonRenderer、./ThemeRibbonStudio 与 ./I18nProvider
 * [OUTPUT]: 对外提供 ThemeContactSheetModal，复用共享单 WebGL 批渲染器渐进渲染全部主题实景联展画廊，支持联展海报、Quick/2K/4K 批量 .ZIP 打包与多主题色带拼图模式
 * [POS]: components 的全主题联展对比与色带拼图画廊弹窗，由 StudioWorkspace 主题面板触发
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Check, Columns3, Download, Grid2X2, Loader2, X } from 'lucide-react';
import { formatCoordinates, triggerBlobDownload } from '@/lib/exportPackaging';
import { drawPosterTitle, getPosterFontFamily } from '@/lib/posterTypography';
import {
  THEME_ZIP_QUALITY_SPECS,
  packageThemesZipBlob,
  type ThemeZipQuality,
} from '@/lib/themeRibbonRenderer';
import { THEMES, getEffectiveThemeColors } from '@/lib/themes';
import type {
  AtmosphereState,
  CameraState,
  MapLayerVisibility,
  RibbonShareSnapshot,
  ThemeCategory,
  ThemeColorOverrides,
  ThemeId,
} from '@/lib/types';
import { useI18n } from './I18nProvider';
import { ThemeRibbonStudio } from './ThemeRibbonStudio';

export interface ThemeContactSheetModalProps {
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
  initialViewMode?: 'grid' | 'ribbon';
  ribbonInitialSnapshot?: RibbonShareSnapshot | null;
  onSelectTheme: (themeId: ThemeId) => void;
  onDownloadedToast?: (msg: string) => void;
}

export function ThemeContactSheetModal({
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
  initialViewMode = 'grid',
  ribbonInitialSnapshot,
  onSelectTheme,
  onDownloadedToast,
}: ThemeContactSheetModalProps) {
  const { m, fmt } = useI18n();
  const [viewMode, setViewMode] = useState<'grid' | 'ribbon'>(
    ribbonInitialSnapshot ? 'ribbon' : initialViewMode
  );
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ThemeCategory>('ALL');
  const [thumbs, setThumbs] = useState<Partial<Record<ThemeId, string>>>({});
  const [exportingSheet, setExportingSheet] = useState(false);
  const [zipQuality, setZipQuality] = useState<ThemeZipQuality>('2k');
  const [exportingZip, setExportingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);
  const zipAbortRef = useRef<AbortController | null>(null);

  // 复用共享单 WebGL2 批渲染器按序渲染全部 22 套主题实景缩略图（零多上下文 GPU 压力）
  useEffect(() => {
    if (!open) {
      zipAbortRef.current?.abort();
      return;
    }
    const controller = new AbortController();
    const spec = THEME_ZIP_QUALITY_SPECS.quick;
    const stableCam: CameraState = {
      lng: camera.lng,
      lat: camera.lat,
      zoom: camera.zoom,
      bearing: camera.bearing,
      pitch: 0,
    };

    void import('@/lib/offscreenThemeBatch').then(({ captureThemeBatchOffscreen }) =>
      captureThemeBatchOffscreen({
        themes: THEMES.map((t) => t.id),
        cssWidth: spec.cssWidth,
        cssHeight: spec.cssHeight,
        pixelRatio: spec.pixelRatio,
        camera: stableCam,
        zoomOffset: Math.max(9.5, stableCam.zoom - 0.55) - stableCam.zoom,
        layers,
        themeColorOverrides,
        idleTimeoutMs: 4200,
        signal: controller.signal,
        onThemeCaptured: (tId, dataUrl) => {
          setThumbs((prev) => ({ ...prev, [tId]: dataUrl }));
        },
      })
    );

    return () => {
      controller.abort();
      zipAbortRef.current?.abort();
    };
  }, [open, camera.lng, camera.lat, camera.zoom, camera.bearing, layers, themeColorOverrides]);

  const renderedCount = useMemo(() => Object.keys(thumbs).length, [thumbs]);
  const visibleThemes = useMemo(
    () =>
      categoryFilter === 'ALL'
        ? THEMES
        : THEMES.filter((t) => t.category === categoryFilter),
    [categoryFilter]
  );

  if (!open) return null;

  const handleDownloadContactSheet = async () => {
    setExportingSheet(true);
    try {
      const cols = 4;
      const rows = Math.ceil(THEMES.length / cols);
      const cellW = 520;
      const cellH = 390;
      const padX = 96;
      const padTop = 210;
      const padBottom = 110;
      const gapX = 36;
      const gapY = 58;
      const width = padX * 2 + cols * cellW + (cols - 1) * gapX;
      const height = padTop + padBottom + rows * cellH + (rows - 1) * gapY;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#faf8f4';
      ctx.fillRect(0, 0, width, height);

      // 顶部标题与坐标
      ctx.fillStyle = '#15181e';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `700 54px ${getPosterFontFamily('serif')}`;
      drawPosterTitle(ctx, cityName, width / 2, 98);

      ctx.fillStyle = '#5c6470';
      ctx.font = `500 22px ${getPosterFontFamily('sans')}`;
      const subLine = [
        country ? country.toUpperCase() : '',
        formatCoordinates(camera.lat, camera.lng),
        `${THEMES.length} CURATED THEMES`,
      ]
        .filter(Boolean)
        .join('  ·  ');
      ctx.fillText(subLine, width / 2, 144);

      const loadImage = (src: string) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        });

      for (let i = 0; i < THEMES.length; i++) {
        const t = THEMES[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = padX + col * (cellW + gapX);
        const y = padTop + row * (cellH + gapY);

        ctx.fillStyle = t.palette.background;
        ctx.fillRect(x, y, cellW, cellH);

        const thumbSrc = thumbs[t.id];
        if (thumbSrc) {
          const img = await loadImage(thumbSrc);
          if (img) ctx.drawImage(img, x, y, cellW, cellH);
        } else {
          // 离线兜底色块构图
          ctx.fillStyle = t.palette.water;
          ctx.fillRect(x, y + cellH * 0.62, cellW, cellH * 0.38);
          ctx.fillStyle = t.palette.park;
          ctx.fillRect(x + cellW * 0.14, y + cellH * 0.18, cellW * 0.32, cellH * 0.28);
          ctx.strokeStyle = t.palette.roadMotorway;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x + 24, y + cellH * 0.48);
          ctx.lineTo(x + cellW - 24, y + cellH * 0.34);
          ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, cellW, cellH);

        // 卡片底部标题 + 3 色圆点
        const dots = getEffectiveThemeColors(t.id, themeColorOverrides[t.id]);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#181c24';
        ctx.font = `600 22px ${getPosterFontFamily('sans')}`;
        ctx.fillText(t.name, x + 2, y + cellH + 34);

        dots.forEach((hex, dIdx) => {
          const cx = x + cellW - 10 - (2 - dIdx) * 22;
          const cy = y + cellH + 26;
          ctx.beginPath();
          ctx.arc(cx, cy, 7, 0, Math.PI * 2);
          ctx.fillStyle = hex;
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        });
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = '#8b929e';
      ctx.font = `500 18px ${getPosterFontFamily('mono')}`;
      ctx.fillText('EVERYCITYMAP.COM · ALL-THEMES CONTACT SHEET', width / 2, height - 42);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (blob) {
        triggerBlobDownload(
          blob,
          `everycitymap-${citySlug}-all-${THEMES.length}-themes-contact-sheet.png`
        );
        onDownloadedToast?.(fmt(m.studio.contactSheetDownloaded, { city: cityName }));
      }
    } finally {
      setExportingSheet(false);
    }
  };

  const handleDownloadAllZip = async () => {
    setExportingZip(true);
    setZipProgress(null);
    const controller = new AbortController();
    zipAbortRef.current = controller;
    try {
      const targetIds = visibleThemes.map((t) => t.id);
      let sourceImages: Partial<Record<ThemeId, string>> = thumbs;
      if (zipQuality !== 'quick') {
        const spec = THEME_ZIP_QUALITY_SPECS[zipQuality];
        const { captureThemeBatchOffscreen } = await import('@/lib/offscreenThemeBatch');
        const hdCaptured = await captureThemeBatchOffscreen({
          themes: targetIds,
          cssWidth: spec.cssWidth,
          cssHeight: spec.cssHeight,
          pixelRatio: spec.pixelRatio,
          camera,
          layers,
          themeColorOverrides,
          idleTimeoutMs: zipQuality === '4k' ? 14000 : 10000,
          signal: controller.signal,
          onThemeCaptured: (_id, _url, done, total) => setZipProgress({ done, total }),
        });
        if (controller.signal.aborted) return;
        sourceImages = { ...thumbs, ...hdCaptured };
      }
      const { blob, count } = await packageThemesZipBlob(citySlug, sourceImages, targetIds);
      if (count > 0 && !controller.signal.aborted) {
        const tag = zipQuality === 'quick' ? '' : `-${zipQuality}`;
        triggerBlobDownload(blob, `everycitymap-${citySlug}-${count}-themes${tag}-pack.zip`);
        onDownloadedToast?.(fmt(m.studio.contactSheetZipDownloaded, { city: cityName, count }));
      }
    } finally {
      if (zipAbortRef.current === controller) zipAbortRef.current = null;
      setExportingZip(false);
      setZipProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={fmt(m.studio.contactSheetTitle, { city: cityName })}
        data-testid="theme-contact-sheet-modal"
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
              <Grid2X2 className="h-4 w-4 opacity-75" />
              <h2 className="text-base font-bold tracking-tight">
                {fmt(m.studio.contactSheetTitle, { city: cityName })}
              </h2>
              {renderedCount < THEMES.length && (
                <span className="inline-flex items-center gap-1 rounded-full bg-current/10 px-2.5 py-0.5 font-mono text-[11px] opacity-75">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {fmt(m.studio.contactSheetRendering, {
                    done: renderedCount,
                    total: THEMES.length,
                  })}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs opacity-60">{m.studio.contactSheetSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-current/15 p-0.5 text-xs">
              <button
                type="button"
                data-testid="contact-sheet-tab-grid"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
                  viewMode === 'grid'
                    ? isDarkUi
                      ? 'bg-white text-neutral-950'
                      : 'bg-neutral-950 text-white'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                <Grid2X2 className="h-3.5 w-3.5" />
                <span>{m.studio.contactSheetTabGrid}</span>
              </button>
              <button
                type="button"
                data-testid="contact-sheet-tab-ribbon"
                onClick={() => setViewMode('ribbon')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
                  viewMode === 'ribbon'
                    ? isDarkUi
                      ? 'bg-white text-neutral-950'
                      : 'bg-neutral-950 text-white'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                <Columns3 className="h-3.5 w-3.5" />
                <span>{m.studio.contactSheetTabRibbon}</span>
              </button>
            </div>
            {viewMode === 'grid' && (
              <>
                <div className="inline-flex items-center rounded-full border border-current/15 p-0.5 text-[11px]">
                  {(
                    [
                      ['quick', m.studio.zipQualityQuick],
                      ['2k', '2K'],
                      ['4k', '4K'],
                    ] as const
                  ).map(([qId, qLabel]) => (
                    <button
                      key={qId}
                      type="button"
                      disabled={exportingZip}
                      data-testid={`zip-quality-${qId}`}
                      onClick={() => setZipQuality(qId)}
                      className={`rounded-full px-2 py-0.5 font-semibold transition disabled:opacity-50 ${
                        zipQuality === qId
                          ? isDarkUi
                            ? 'bg-white text-neutral-950'
                            : 'bg-neutral-950 text-white'
                          : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      {qLabel}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  data-testid="contact-sheet-zip-btn"
                  disabled={exportingZip || (zipQuality === 'quick' && renderedCount === 0)}
                  onClick={() => void handleDownloadAllZip()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-current/20 px-3.5 py-2 text-xs font-semibold transition hover:bg-current/8 disabled:opacity-45"
                >
                  {exportingZip ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {exportingZip && zipProgress
                      ? `${zipProgress.done}/${zipProgress.total} · ${zipQuality.toUpperCase()}`
                      : m.studio.contactSheetDownloadZip}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="contact-sheet-download-btn"
                  disabled={exportingSheet || renderedCount < THEMES.length}
                  onClick={() => void handleDownloadContactSheet()}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition disabled:opacity-45 ${
                    isDarkUi
                      ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                      : 'bg-neutral-950 text-white hover:bg-neutral-800'
                  }`}
                >
                  {exportingSheet ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>{m.studio.contactSheetDownload}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={m.common.close}
              className="rounded-lg p-1.5 opacity-60 hover:bg-current/10 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {viewMode === 'ribbon' ? (
          <ThemeRibbonStudio
            citySlug={citySlug}
            cityName={cityName}
            country={country}
            timezone={timezone}
            mode={mode}
            camera={camera}
            layers={layers}
            atmosphere={atmosphere}
            thumbs={thumbs}
            themeColorOverrides={themeColorOverrides}
            isDarkUi={isDarkUi}
            initialSnapshot={ribbonInitialSnapshot}
            onDownloadedToast={onDownloadedToast}
          />
        ) : (
        <>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-current/8 px-6 py-2.5 text-xs">
          {(
            [
              ['ALL', m.common.all],
              ['EDITORIAL & PRINT', m.themeCategories['EDITORIAL & PRINT']],
              ['ARTISTIC', m.themeCategories['ARTISTIC']],
              ['TRANSIT & ARCHITECTURAL', m.themeCategories['TRANSIT & ARCHITECTURAL']],
            ] as const
          ).map(([catId, label]) => (
            <button
              key={catId}
              type="button"
              onClick={() => setCategoryFilter(catId)}
              className={`rounded-full px-3 py-1 font-medium transition ${
                categoryFilter === catId
                  ? isDarkUi
                    ? 'bg-white text-neutral-950'
                    : 'bg-neutral-950 text-white'
                  : 'opacity-65 hover:bg-current/10 hover:opacity-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid flex-1 grid-cols-2 gap-3.5 overflow-y-auto p-6 sm:grid-cols-3 lg:grid-cols-4">
          {visibleThemes.map((t) => {
            const isPicked = t.id === activeThemeId;
            const dots = getEffectiveThemeColors(t.id, themeColorOverrides[t.id]);
            const thumb = thumbs[t.id];
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`contact-sheet-card-${t.id}`}
                onClick={() => {
                  onSelectTheme(t.id);
                  onClose();
                }}
                className={`group flex flex-col overflow-hidden rounded-xl border text-left transition hover:-translate-y-0.5 hover:shadow-lg ${
                  isPicked
                    ? isDarkUi
                      ? 'border-white ring-2 ring-white/40'
                      : 'border-neutral-950 ring-2 ring-neutral-950/20'
                    : isDarkUi
                      ? 'border-white/12 bg-white/[0.03] hover:border-white/30'
                      : 'border-black/10 bg-neutral-50/70 hover:border-black/28'
                }`}
              >
                <div
                  className="relative aspect-[4/3] w-full overflow-hidden"
                  style={{ backgroundColor: t.palette.background }}
                >
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb}
                      alt={m.themes[t.id].name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col justify-between p-3">
                      <div className="flex items-center justify-between">
                        <span
                          className="h-2 w-12 rounded-full opacity-50"
                          style={{ backgroundColor: t.palette.roadMotorway }}
                        />
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin opacity-40"
                          style={{ color: t.posterText }}
                        />
                      </div>
                      <div className="space-y-1">
                        <div
                          className="h-1.5 w-3/4 rounded-full opacity-60"
                          style={{ backgroundColor: t.palette.water }}
                        />
                        <div
                          className="h-1.5 w-1/2 rounded-full opacity-45"
                          style={{ backgroundColor: t.palette.park }}
                        />
                      </div>
                    </div>
                  )}
                  {isPicked && (
                    <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-neutral-950/85 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                      <Check className="h-2.5 w-2.5" />
                      {m.common.selected}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{m.themes[t.id].name}</div>
                    <div className="truncate text-[10px] opacity-60">
                      {m.themes[t.id].subtitle}
                    </div>
                  </div>
                  <span className="flex shrink-0 items-center gap-1">
                    {dots.map((hex, idx) => (
                      <span
                        key={idx}
                        className={`h-2.5 w-2.5 rounded-full ring-1 ${
                          isDarkUi ? 'ring-white/35' : 'ring-black/22'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        </>
        )}
      </div>
    </div>
  );
}
