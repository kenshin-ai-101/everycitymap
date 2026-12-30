/**
 * [INPUT]: 依赖 react、next/dynamic、lucide-react、@/lib/cities、@/lib/themes、@/lib/mapScale、@/lib/customStoryPins、@/lib/thematic、../MapCanvas、./StudioCompareBar、./StudioCompareExportModal、../CitySearchModal 与 ../I18nProvider
 * [OUTPUT]: 对外提供 CompareMode 与 StudioCompareOverlay（分屏卷帘对比模式：双主题 / 昼夜 / 1975 vs 2020 / 全球双城 1:1 同尺，60fps 相机同步与高清 4K/8K 导出）
 * [POS]: components/studio 的双屏卷帘对比覆层，顶部控制条委托给 StudioCompareBar，由 StudioOverlays 按需懒加载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { GripVertical } from 'lucide-react';
import { CURATED_CITIES } from '@/lib/cities';
import type { CityBoundaryGeometry } from '@/lib/cityBoundary';
import type { CustomStoryPin } from '@/lib/customStoryPins';
import {
  computeEquivalentZoom,
  estimateViewportSpanKm,
  formatScaleSpan,
  panCoordsByScreenDelta,
} from '@/lib/mapScale';
import type { ThematicState } from '@/lib/thematic';
import { getTheme } from '@/lib/themes';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  GeocoderResult,
  GpxRoute,
  LayerGroupId,
  MapLayerVisibility,
  ThemeColorOverrides,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import { MapCanvas, type MapCanvasHandle } from '../MapCanvas';
import { StudioCompareBar, type CompareMode } from './StudioCompareBar';
import { cityFocusBounds } from './useStudioLocationAndRoutes';

export type { CompareMode };

const StudioCompareExportModal = dynamic(
  () =>
    import('./StudioCompareExportModal').then((mod) => mod.StudioCompareExportModal),
  { ssr: false }
);
const CitySearchModal = dynamic(
  () => import('../CitySearchModal').then((mod) => mod.CitySearchModal),
  { ssr: false }
);

export interface StudioCompareOverlayProps {
  citySlug: string;
  cityName: string;
  cityBbox: BBox;
  cityBoundary: CityBoundaryGeometry | null;
  camera: CameraState;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  isolatedLayer: LayerGroupId;
  atmosphere: AtmosphereState;
  timezone: string;
  route: GpxRoute | null;
  customPins: CustomStoryPin[];
  showJourneyLine: boolean;
  leftThemeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  thematic: ThematicState;
  isDarkUi: boolean;
  subscribeLeftMapMove: (fn: (cam: CameraState) => void) => () => void;
  onSwapLeftTheme: (nextLeftTheme: ThemeId) => void;
  onSyncCompareThematic: (override: ThematicState | null) => void;
  onOpenTriptych?: () => void;
  onClose: () => void;
}

function pickContrastingTheme(leftThemeId: ThemeId): ThemeId {
  const left = getTheme(leftThemeId);
  if (left.isDarkUi) {
    return leftThemeId === 'atlas' ? 'paper' : 'atlas';
  }
  return leftThemeId === 'night' ? 'midnight' : 'night';
}

function pickContrastingCitySlug(leftSlug: string): string {
  const pairs: Record<string, string> = {
    shanghai: 'newyork',
    beijing: 'paris',
    newyork: 'tokyo',
    tokyo: 'paris',
    paris: 'newyork',
    london: 'tokyo',
  };
  const preferred = pairs[leftSlug];
  if (preferred && preferred !== leftSlug && CURATED_CITIES.some((c) => c.slug === preferred)) {
    return preferred;
  }
  return CURATED_CITIES.find((c) => c.slug !== leftSlug)?.slug ?? 'newyork';
}

export function StudioCompareOverlay({
  citySlug,
  cityName,
  cityBbox,
  cityBoundary,
  camera,
  mode,
  layers,
  isolatedLayer,
  atmosphere,
  timezone,
  route,
  customPins,
  showJourneyLine,
  leftThemeId,
  themeColorOverrides,
  thematic,
  isDarkUi,
  subscribeLeftMapMove,
  onSwapLeftTheme,
  onSyncCompareThematic,
  onOpenTriptych,
  onClose,
}: StudioCompareOverlayProps) {
  const { m } = useI18n();
  const [compareMode, setCompareMode] = useState<CompareMode>('theme');
  const [rightThemeId, setRightThemeId] = useState<ThemeId>(() =>
    pickContrastingTheme(leftThemeId)
  );
  const [rightCitySlug, setRightCitySlug] = useState<string>(() =>
    pickContrastingCitySlug(citySlug)
  );
  const [customRightPlace, setCustomRightPlace] = useState<{
    slug: string;
    name: string;
    lng: number;
    lat: number;
    bbox: BBox;
    timezone: string;
  } | null>(null);
  const [rightSearchOpen, setRightSearchOpen] = useState(false);
  const [rightPanMode, setRightPanMode] = useState(false);
  const [rightCenterOverride, setRightCenterOverride] = useState<{
    lng: number;
    lat: number;
  } | null>(null);
  const [splitPct, setSplitPct] = useState(50);
  const [dragging, setDragging] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const rightMapRef = useRef<MapCanvasHandle | null>(null);
  const rightPanDragRef = useRef<{
    startX: number;
    startY: number;
    startLat: number;
    startLng: number;
  } | null>(null);

  const rightCity = useMemo(() => {
    if (customRightPlace) return customRightPlace;
    const curated =
      CURATED_CITIES.find((c) => c.slug === rightCitySlug) ??
      CURATED_CITIES.find((c) => c.slug !== citySlug) ??
      CURATED_CITIES[0];
    return {
      slug: curated.slug,
      name: curated.name,
      lng: curated.lng,
      lat: curated.lat,
      bbox: curated.bbox,
      timezone: curated.timezone,
    };
  }, [customRightPlace, rightCitySlug, citySlug]);

  const effectiveRightCenter = useMemo(
    () => rightCenterOverride ?? { lng: rightCity.lng, lat: rightCity.lat },
    [rightCenterOverride, rightCity.lng, rightCity.lat]
  );

  const rightCamera = useMemo<CameraState>(() => {
    if (compareMode !== 'cities') return camera;
    return {
      lng: effectiveRightCenter.lng,
      lat: effectiveRightCenter.lat,
      zoom: computeEquivalentZoom(camera.zoom, camera.lat, effectiveRightCenter.lat),
      bearing: camera.bearing,
      pitch: camera.pitch,
    };
  }, [compareMode, camera, effectiveRightCenter]);

  const handleSelectWorldwideRightCity = (place: GeocoderResult) => {
    const slug = place.slug || place.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'custom';
    setCustomRightPlace({
      slug,
      name: place.name,
      lng: place.lng,
      lat: place.lat,
      bbox: place.bbox ?? cityFocusBounds(place.lng, place.lat),
      timezone: place.timezone || 'UTC',
    });
    setRightCenterOverride(null);
    setRightSearchOpen(false);
  };

  const groundSpanLabel = useMemo(
    () => formatScaleSpan(estimateViewportSpanKm(camera.lat, camera.zoom)),
    [camera.lat, camera.zoom]
  );

  // Sync secondary map camera at 60fps with left interactive Studio map
  useEffect(() => {
    rightMapRef.current?.jumpTo(rightCamera);
  }, [rightCamera]);

  useEffect(() => {
    return subscribeLeftMapMove((cam) => {
      if (compareMode === 'cities') {
        rightMapRef.current?.jumpTo({
          lng: effectiveRightCenter.lng,
          lat: effectiveRightCenter.lat,
          zoom: computeEquivalentZoom(cam.zoom, cam.lat, effectiveRightCenter.lat),
          bearing: cam.bearing,
          pitch: cam.pitch,
        });
      } else {
        rightMapRef.current?.jumpTo(cam);
      }
    });
  }, [subscribeLeftMapMove, compareMode, effectiveRightCenter]);

  // Synchronize left map thematic state to GHSL 1975 when in 'growth' mode, restoring on exit
  useEffect(() => {
    if (compareMode === 'growth') {
      onSyncCompareThematic({
        ...thematic,
        id: 'cityGrowth',
        cityGrowthYear: 1975,
      });
    } else {
      onSyncCompareThematic(null);
    }
    return () => {
      onSyncCompareThematic(null);
    };
  }, [compareMode, thematic, onSyncCompareThematic]);

  const effectiveRightThemeId: ThemeId = useMemo(() => {
    if (compareMode === 'theme') return rightThemeId;
    if (compareMode === 'daynight') return isDarkUi ? 'atlas' : 'night';
    return leftThemeId;
  }, [compareMode, rightThemeId, isDarkUi, leftThemeId]);

  const effectiveRightAtmosphere: AtmosphereState = useMemo(() => {
    if (compareMode !== 'daynight') return atmosphere;
    return {
      ...atmosphere,
      live: false,
      minutes: isDarkUi ? 750 : 1350,
    };
  }, [compareMode, atmosphere, isDarkUi]);

  const effectiveRightThematic: ThematicState = useMemo(() => {
    if (compareMode === 'growth') {
      return {
        ...thematic,
        id: 'cityGrowth',
        cityGrowthYear: 2020,
      };
    }
    return thematic;
  }, [compareMode, thematic]);

  const updateSplitFromClientX = (clientX: number) => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const pct = Math.max(5, Math.min(95, (clientX / Math.max(1, w)) * 100));
    setSplitPct(pct);
  };

  const leftBadge =
    compareMode === 'cities'
      ? cityName
      : compareMode === 'growth'
        ? '1975'
        : compareMode === 'daynight'
          ? isDarkUi
            ? '☾ 22:30'
            : '☀ 12:30'
          : m.themes[leftThemeId].name;

  const rightBadge =
    compareMode === 'cities'
      ? rightCity.name
      : compareMode === 'growth'
        ? '2020'
        : compareMode === 'daynight'
          ? isDarkUi
            ? '☀ 12:30'
            : '☾ 22:30'
          : m.themes[effectiveRightThemeId].name;

  const compareExportLeft = useMemo(
    () => ({
      themeId: leftThemeId,
      customColors: themeColorOverrides[leftThemeId],
      thematic:
        compareMode === 'growth'
          ? { ...thematic, id: 'cityGrowth' as const, cityGrowthYear: 1975 }
          : thematic,
      atmosphere,
      label: leftBadge,
      citySlug,
      cityName,
      cityBounds: cityBbox,
      cityBoundary,
      camera,
      timezone,
      customPins,
    }),
    [
      leftThemeId,
      themeColorOverrides,
      compareMode,
      thematic,
      atmosphere,
      leftBadge,
      citySlug,
      cityName,
      cityBbox,
      cityBoundary,
      camera,
      timezone,
      customPins,
    ]
  );

  const compareExportRight = useMemo(
    () => ({
      themeId: effectiveRightThemeId,
      customColors:
        compareMode === 'theme'
          ? themeColorOverrides[effectiveRightThemeId]
          : compareMode === 'growth' || compareMode === 'cities'
            ? themeColorOverrides[leftThemeId]
            : undefined,
      thematic: effectiveRightThematic,
      atmosphere: effectiveRightAtmosphere,
      label: rightBadge,
      citySlug: compareMode === 'cities' ? rightCity.slug : citySlug,
      cityName: compareMode === 'cities' ? rightCity.name : cityName,
      cityBounds: compareMode === 'cities' ? rightCity.bbox : cityBbox,
      cityBoundary: compareMode === 'cities' ? null : cityBoundary,
      camera: rightCamera,
      timezone: compareMode === 'cities' ? rightCity.timezone : timezone,
      customPins: compareMode === 'cities' ? [] : customPins,
    }),
    [
      effectiveRightThemeId,
      compareMode,
      themeColorOverrides,
      leftThemeId,
      effectiveRightThematic,
      effectiveRightAtmosphere,
      rightBadge,
      rightCity,
      citySlug,
      cityName,
      cityBbox,
      cityBoundary,
      rightCamera,
      timezone,
      customPins,
    ]
  );

  const barGlass = isDarkUi
    ? 'border border-white/15 bg-[#14171e]/88 text-white shadow-[0_10px_34px_rgba(0,0,0,0.5)] backdrop-blur-2xl'
    : 'border border-black/10 bg-white/92 text-neutral-950 shadow-[0_10px_34px_rgba(15,23,42,0.14)] backdrop-blur-2xl';

  return (
    <>
    <div
      data-testid="studio-compare-overlay"
      className="pointer-events-none fixed inset-0 z-[15] overflow-hidden"
    >
      {/* Clipped right-side synchronized map */}
      <div
        data-testid="compare-right-pane"
        className="pointer-events-none absolute inset-0"
        style={{ clipPath: `inset(0 0 0 ${splitPct}%)` }}
      >
        <MapCanvas
          ref={rightMapRef}
          initialCamera={rightCamera}
          cityBounds={compareMode === 'cities' ? rightCity.bbox : cityBbox}
          citySlug={compareMode === 'cities' ? rightCity.slug : citySlug}
          cityBoundary={compareMode === 'cities' ? null : cityBoundary}
          themeId={effectiveRightThemeId}
          customColors={
            compareMode === 'theme'
              ? themeColorOverrides[effectiveRightThemeId]
              : compareMode === 'growth' || compareMode === 'cities'
                ? themeColorOverrides[leftThemeId]
                : undefined
          }
          mode={mode}
          layers={layers}
          isolatedLayer={isolatedLayer}
          thematic={effectiveRightThematic}
          atmosphere={effectiveRightAtmosphere}
          timezone={compareMode === 'cities' ? rightCity.timezone : timezone}
          route={compareMode === 'cities' ? null : route}
          customPins={compareMode === 'cities' ? [] : customPins}
          showJourneyLine={showJourneyLine}
          interactive={false}
          onMapReady={() => rightMapRef.current?.jumpTo(rightCamera)}
        />
      </div>

      {/* Independent 1:1 scale-locked right-pane pan drag surface in Dual-City mode */}
      {compareMode === 'cities' && rightPanMode && (
        <div
          data-testid="compare-right-pan-surface"
          className="pointer-events-auto absolute inset-0 z-[18] cursor-grab active:cursor-grabbing"
          style={{ clipPath: `inset(0 0 0 ${splitPct}%)` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            rightPanDragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              startLat: effectiveRightCenter.lat,
              startLng: effectiveRightCenter.lng,
            };
          }}
          onPointerMove={(e) => {
            const drag = rightPanDragRef.current;
            if (!drag) return;
            const next = panCoordsByScreenDelta(
              drag.startLat,
              drag.startLng,
              rightCamera.zoom,
              camera.bearing,
              e.clientX - drag.startX,
              e.clientY - drag.startY
            );
            setRightCenterOverride(next);
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            rightPanDragRef.current = null;
          }}
          onPointerCancel={() => {
            rightPanDragRef.current = null;
          }}
        />
      )}

      {/* Draggable vertical curtain divider */}
      <div
        className="pointer-events-none absolute inset-y-0 z-20"
        style={{ left: `${splitPct}%` }}
      >
        <div className="h-full w-[2px] -translate-x-1/2 bg-white/90 shadow-[0_0_12px_rgba(0,0,0,0.55)]" />
        <div
          role="slider"
          tabIndex={0}
          data-testid="compare-curtain-handle"
          aria-label={m.studio.compareDragHint}
          aria-valuemin={5}
          aria-valuemax={95}
          aria-valuenow={Math.round(splitPct)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            updateSplitFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            updateSplitFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            setDragging(false);
          }}
          onPointerCancel={() => setDragging(false)}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 10 : 2;
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setSplitPct((p) => Math.max(5, p - step));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              setSplitPct((p) => Math.min(95, p + step));
            }
          }}
          className="pointer-events-auto absolute top-1/2 left-0 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border-2 border-white bg-neutral-950/90 text-white shadow-[0_6px_22px_rgba(0,0,0,0.45)] transition-transform hover:scale-105 active:scale-95"
        >
          <GripVertical className="h-4 w-4" />
        </div>
      </div>

      {/* Side comparison labels */}
      <div className="pointer-events-none fixed bottom-20 left-20 z-20 flex items-center gap-2">
        <span
          data-testid="compare-left-badge"
          className={`rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide ${barGlass}`}
        >
          {leftBadge}
        </span>
      </div>
      <div className="pointer-events-none fixed right-20 bottom-20 z-20 flex items-center gap-2">
        <span
          data-testid="compare-right-badge"
          className={`rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide ${barGlass}`}
        >
          {rightBadge}
        </span>
      </div>

      <StudioCompareBar
        compareMode={compareMode}
        isDarkUi={isDarkUi}
        barGlass={barGlass}
        leftThemeId={leftThemeId}
        rightThemeId={rightThemeId}
        customRightCityName={customRightPlace?.name ?? null}
        rightCitySlug={rightCity.slug}
        rightPanMode={rightPanMode}
        hasRightCenterOverride={Boolean(rightCenterOverride)}
        groundSpanLabel={groundSpanLabel}
        onChangeMode={setCompareMode}
        onChangeRightTheme={setRightThemeId}
        onSwapThemes={() => {
          const prevLeft = leftThemeId;
          const prevRight = rightThemeId;
          setRightThemeId(prevLeft);
          onSwapLeftTheme(prevRight);
        }}
        onSelectCuratedRightCity={(slug) => {
          setCustomRightPlace(null);
          setRightCenterOverride(null);
          setRightCitySlug(slug);
        }}
        onOpenRightCitySearch={() => setRightSearchOpen(true)}
        onToggleRightPanMode={() => setRightPanMode((v) => !v)}
        onRecenterRightCity={() => setRightCenterOverride(null)}
        onOpenTriptych={onOpenTriptych}
        onOpenExportModal={() => setExportModalOpen(true)}
        onClose={onClose}
      />
    </div>

    {exportModalOpen && (
      <StudioCompareExportModal
        citySlug={citySlug}
        cityName={cityName}
        cityBbox={cityBbox}
        cityBoundary={cityBoundary}
        camera={camera}
        mode={mode}
        layers={layers}
        timezone={timezone}
        route={route}
        customPins={customPins}
        showJourneyLine={showJourneyLine}
        isDarkUi={isDarkUi}
        splitPct={splitPct}
        initialLayout={compareMode === 'cities' ? 'diptych' : 'split'}
        left={compareExportLeft}
        right={compareExportRight}
        onClose={() => setExportModalOpen(false)}
      />
    )}

    {rightSearchOpen && (
      <CitySearchModal
        open={rightSearchOpen}
        onClose={() => setRightSearchOpen(false)}
        onSelect={handleSelectWorldwideRightCity}
        isDark={isDarkUi}
      />
    )}
    </>
  );
}
