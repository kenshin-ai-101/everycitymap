/**
 * [INPUT]: 依赖 react、lucide-react、maplibre-gl、@/lib/themes、@/lib/mapStyle、@/lib/mapProtocols、@/lib/webglSupport、@/lib/exportPackaging、@/lib/posterTypography、@/lib/themeRibbonRenderer、./ThemeRibbonStudio 与 ./I18nProvider
 * [OUTPUT]: 对外提供 ThemeContactSheetModal，在当前城市取景下复用单 WebGL 上下文渐进渲染全部主题实景联展画廊，支持联展海报、全套 .ZIP 打包与多主题色带拼图模式
 * [POS]: components 的全主题联展对比与色带拼图画廊弹窗，由 StudioWorkspace 主题面板触发
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useState } from 'react';
import { Archive, Check, Columns3, Download, Grid2X2, Loader2, X } from 'lucide-react';
import { formatCoordinates, triggerBlobDownload } from '@/lib/exportPackaging';
import { ensureMapProtocols } from '@/lib/mapProtocols';
import { buildMapStyle } from '@/lib/mapStyle';
import { drawPosterTitle, getPosterFontFamily } from '@/lib/posterTypography';
import { packageThemesZipBlob } from '@/lib/themeRibbonRenderer';
import { THEMES, getEffectiveThemeColors } from '@/lib/themes';
import type {
  CameraState,
  MapLayerVisibility,
  ThemeCategory,
  ThemeColorOverrides,
  ThemeId,
} from '@/lib/types';
import { createMapLibreWithFallback } from '@/lib/webglSupport';
import { useI18n } from './I18nProvider';
import { ThemeRibbonStudio } from './ThemeRibbonStudio';

export interface ThemeContactSheetModalProps {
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
  onSelectTheme: (themeId: ThemeId) => void;
  onDownloadedToast?: (msg: string) => void;
}

const THUMB_W = 420;
const THUMB_H = 315;

export function ThemeContactSheetModal({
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
  onSelectTheme,
  onDownloadedToast,
}: ThemeContactSheetModalProps) {
  const { m, fmt } = useI18n();
  const [viewMode, setViewMode] = useState<'grid' | 'ribbon'>('grid');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ThemeCategory>('ALL');
  const [thumbs, setThumbs] = useState<Partial<Record<ThemeId, string>>>({});
  const [exportingSheet, setExportingSheet] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);

  // 单 WebGL2 上下文按序切 style 渲染 16 套主题真图（复用浏览器已缓存矢量瓦片，零多上下文 GPU 压力）
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let mapInstance: import('maplibre-gl').Map | null = null;
    let host: HTMLDivElement | null = null;

    const run = async () => {
      try {
        const maplibregl = await import('maplibre-gl');
        if (typeof window !== 'undefined') {
          maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
        }
        ensureMapProtocols();
        if (cancelled) return;

        host = document.createElement('div');
        host.style.cssText = `position:fixed;left:-9999px;top:-9999px;width:${THUMB_W}px;height:${THUMB_H}px;pointer-events:none;opacity:0;`;
        document.body.appendChild(host);

        const firstTheme = THEMES[0].id;
        mapInstance = createMapLibreWithFallback({
          container: host,
          style: buildMapStyle(firstTheme, {
            mode: '2d',
            layers: { ...layers, hideAllLabels: true },
            customColors: themeColorOverrides[firstTheme],
          }),
          center: [camera.lng, camera.lat],
          zoom: Math.max(9.5, camera.zoom - 0.55),
          bearing: camera.bearing,
          pitch: 0,
          interactive: false,
          attributionControl: false,
          pixelRatio: 1,
          canvasContextAttributes: { preserveDrawingBuffer: true },
        });

        const waitIdle = (mp: import('maplibre-gl').Map, timeoutMs = 4200) =>
          new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              mp.off('idle', finish);
              resolve();
            };
            mp.once('idle', finish);
            setTimeout(finish, timeoutMs);
          });

        for (let i = 0; i < THEMES.length; i++) {
          if (cancelled || !mapInstance) break;
          const tId = THEMES[i].id;
          if (i > 0) {
            mapInstance.setStyle(
              buildMapStyle(tId, {
                mode: '2d',
                layers: { ...layers, hideAllLabels: true },
                customColors: themeColorOverrides[tId],
              })
            );
          }
          await waitIdle(mapInstance);
          if (cancelled || !mapInstance) break;
          await new Promise((r) => requestAnimationFrame(r));
          const dataUrl = mapInstance.getCanvas().toDataURL('image/png');
          setThumbs((prev) => ({ ...prev, [tId]: dataUrl }));
        }
      } catch {
        // GPU 上下文受限时保留调色板卡片兜底，不阻断对比与切换
      } finally {
        try {
          mapInstance?.remove();
        } catch {
          // ignore
        }
        host?.remove();
      }
    };

    void run();
    return () => {
      cancelled = true;
      try {
        mapInstance?.remove();
      } catch {
        // ignore
      }
      host?.remove();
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
    try {
      const targetIds = visibleThemes.map((t) => t.id);
      const { blob, count } = await packageThemesZipBlob(citySlug, thumbs, targetIds);
      if (count > 0) {
        triggerBlobDownload(blob, `everycitymap-${citySlug}-${count}-themes-pack.zip`);
        onDownloadedToast?.(fmt(m.studio.contactSheetZipDownloaded, { city: cityName, count }));
      }
    } finally {
      setExportingZip(false);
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
                <button
                  type="button"
                  data-testid="contact-sheet-zip-btn"
                  disabled={exportingZip || renderedCount === 0}
                  onClick={() => void handleDownloadAllZip()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-current/20 px-3.5 py-2 text-xs font-semibold transition hover:bg-current/8 disabled:opacity-45"
                >
                  {exportingZip ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )}
                  <span>{m.studio.contactSheetDownloadZip}</span>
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
            camera={camera}
            layers={layers}
            thumbs={thumbs}
            themeColorOverrides={themeColorOverrides}
            isDarkUi={isDarkUi}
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
