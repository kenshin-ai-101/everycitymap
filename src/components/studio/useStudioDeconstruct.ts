/**
 * [INPUT]: 依赖 react、按需动态导入 @/lib/deconstructCapture、@/lib/growthFilm 的 captureGrowthFilm、@/lib/historicalPlaces 的 getHistoricalPlace、@/lib/sectionAxes、../AreaCropOverlay、../MapCanvas 与 ../I18nProvider
 * [OUTPUT]: 对外提供 useStudioDeconstruct Hook，编排 3D 剖面逐层截图、区域框选、GHSL 生长胶片异步捕获与 P3 历史 3D 沙盘一键直达
 * [POS]: components/studio 的 3D 拆解编排 Hook，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { captureGrowthFilm, type GrowthFilm } from '@/lib/growthFilm';
import { getHistoricalPlace } from '@/lib/historicalPlaces';
import { SECTION_AXES, SECTION_AXIS_MIN_ZOOM } from '@/lib/sectionAxes';
import type {
  BBox,
  CameraState,
  DeconstructLayout,
  DeconstructPlate,
  PlateMaskShape,
  SectionAxisId,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import type { ScreenSelectionRect } from '../AreaCropOverlay';
import { useI18n } from '../I18nProvider';
import type { MapCanvasHandle } from '../MapCanvas';

export interface UseStudioDeconstructOptions {
  mapRef: RefObject<MapCanvasHandle | null>;
  citySlug: string;
  cityBbox: BBox;
  camera: CameraState;
  mode: '2d' | '3d';
  themeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  onSetThemeId: (next: ThemeId) => void;
  onResetIsolatedLayer: () => void;
  onClosePanelsAndExport: () => void;
  showToast: (msg: string) => void;
}

export function useStudioDeconstruct({
  mapRef,
  citySlug,
  cityBbox,
  camera,
  mode,
  themeId,
  themeColorOverrides,
  onSetThemeId,
  onResetIsolatedLayer,
  onClosePanelsAndExport,
  showToast,
}: UseStudioDeconstructOptions) {
  const { m, fmt } = useI18n();
  const [splitting, setSplitting] = useState(false);
  const [splitProgressText, setSplitProgressText] = useState('');
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);
  const [sectionAxis, setSectionAxis] = useState<SectionAxisId>('vertical');
  const [customDeconstructBbox, setCustomDeconstructBbox] = useState<BBox | undefined>(undefined);
  const [deconstructPlates, setDeconstructPlates] = useState<DeconstructPlate[] | null>(null);
  const [growthFilm, setGrowthFilm] = useState<GrowthFilm | null>(null);
  const [deconstructInit, setDeconstructInit] = useState<{
    layout: DeconstructLayout;
    filmSource: 'ghsl' | 'historical';
    mask?: PlateMaskShape;
    filmOn?: boolean;
  }>({ layout: 'stack', filmSource: 'ghsl' });

  const growthFilmReqIdRef = useRef(0);
  const growthFilmKeyRef = useRef<string | null>(null);
  const savedPitchBeforeAreaRef = useRef<number | null>(null);
  const colorRebuildTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (colorRebuildTimerRef.current) clearTimeout(colorRebuildTimerRef.current);
    };
  }, []);

  const handleStartDeconstruct = useCallback(
    async (
      overrideTheme?: ThemeId,
      overrideColors?: ThemeColorTriplet | null,
      overrideBbox?: BBox | null,
      overrideAxis?: SectionAxisId,
      initOverride?: {
        layout: DeconstructLayout;
        filmSource: 'ghsl' | 'historical';
        mask?: PlateMaskShape;
        filmOn?: boolean;
        camera?: CameraState;
      }
    ) => {
      if (splitting) return;
      const targetAxis = overrideAxis ?? sectionAxis;
      if (overrideAxis) setSectionAxis(overrideAxis);
      const targetTheme = overrideTheme ?? themeId;
      const targetColors =
        overrideColors === null
          ? undefined
          : overrideColors ?? themeColorOverrides[targetTheme];
      const targetBbox =
        overrideBbox === null
          ? undefined
          : overrideBbox ?? customDeconstructBbox;
      if (overrideTheme) onSetThemeId(overrideTheme);
      if (overrideBbox !== undefined) {
        setCustomDeconstructBbox(overrideBbox ?? undefined);
      }
      if (initOverride) {
        setDeconstructInit(initOverride);
      } else if (deconstructPlates === null) {
        setDeconstructInit({ layout: 'stack', filmSource: 'ghsl' });
      }
      onClosePanelsAndExport();
      setSplitting(true);
      setSplitProgressText(m.studio.splittingLayers);
      try {
        const cam = initOverride?.camera ?? mapRef.current?.getCamera() ?? camera;
        const vp =
          mapRef.current?.getViewportSize() ??
          (typeof window !== 'undefined'
            ? { width: window.innerWidth, height: window.innerHeight }
            : { width: 1440, height: 900 });
        const { captureDeconstructPlates } = await import('@/lib/deconstructCapture');
        const plates = await captureDeconstructPlates({
          camera: cam,
          themeId: targetTheme,
          customColors: targetColors,
          customAreaBbox: targetBbox,
          viewportWidth: vp.width,
          viewportHeight: vp.height,
          cityBbox,
          axis: targetAxis,
          onProgress: (idx) => {
            const meta = SECTION_AXES[targetAxis][idx - 1];
            setSplitProgressText(
              meta
                ? fmt(m.studio.splittingLayer, { index: meta.index, name: m.strata[meta.id].name })
                : m.studio.streamingGeometry
            );
          },
        });
        setDeconstructPlates(plates);
        setAreaPickerOpen(false);
        const filmKey = JSON.stringify({
          lat: Number(cam.lat.toFixed(5)),
          lng: Number(cam.lng.toFixed(5)),
          zoom: Number(cam.zoom.toFixed(3)),
          bearing: Number(cam.bearing.toFixed(2)),
          pitch: Number(cam.pitch.toFixed(2)),
          vw: vp.width,
          vh: vp.height,
          bbox: targetBbox ?? null,
          cityBbox: cityBbox ?? null,
          axis: targetAxis,
        });
        if (growthFilmKeyRef.current !== filmKey && plates[0]?.bbox) {
          const reqId = ++growthFilmReqIdRef.current;
          growthFilmKeyRef.current = filmKey;
          setGrowthFilm(null);
          void captureGrowthFilm({
            bbox: plates[0].bbox,
            bearing: cam.bearing,
          }).then((result) => {
            if (growthFilmReqIdRef.current !== reqId) return;
            if (result.status !== 'ok') growthFilmKeyRef.current = null;
            setGrowthFilm(result.film);
            if (result.status === 'unavailable') showToast(m.studio.growthFilmUnavailable);
          });
        }
        if (SECTION_AXIS_MIN_ZOOM[targetAxis] !== undefined) {
          showToast(m.deconstruct.axisHeightsHint);
        }
      } catch {
        showToast(m.studio.toastSplitFailed);
      } finally {
        setSplitting(false);
      }
    },
    [
      splitting,
      sectionAxis,
      themeId,
      themeColorOverrides,
      customDeconstructBbox,
      deconstructPlates,
      onSetThemeId,
      onClosePanelsAndExport,
      mapRef,
      camera,
      cityBbox,
      showToast,
      m,
      fmt,
    ]
  );

  const handleOpenHistoricalSlab = useCallback(() => {
    const pilot = getHistoricalPlace(citySlug);
    const filmSource = pilot?.pilotMode === 'usgs-htmc' ? 'historical' : 'ghsl';
    void handleStartDeconstruct(undefined, undefined, null, 'vertical', {
      layout: 'slab',
      filmSource,
    });
  }, [citySlug, handleStartDeconstruct]);

  const scheduleColorRebuild = useCallback(
    (tId: ThemeId, nextColors?: ThemeColorTriplet) => {
      if (deconstructPlates === null) return;
      if (colorRebuildTimerRef.current) clearTimeout(colorRebuildTimerRef.current);
      colorRebuildTimerRef.current = setTimeout(() => {
        void handleStartDeconstruct(tId, nextColors ?? null, customDeconstructBbox ?? null);
      }, 180);
    },
    [deconstructPlates, handleStartDeconstruct, customDeconstructBbox]
  );

  const handleOpenAreaPicker = useCallback(() => {
    const curCam = mapRef.current?.getCamera() ?? camera;
    savedPitchBeforeAreaRef.current = curCam.pitch;
    onResetIsolatedLayer();
    setAreaPickerOpen(true);
    if (curCam.pitch > 1) {
      mapRef.current?.flyTo({ pitch: 0 }, 360);
    }
  }, [mapRef, camera, onResetIsolatedLayer]);

  const handleCancelAreaPicker = useCallback(() => {
    setAreaPickerOpen(false);
    if (savedPitchBeforeAreaRef.current !== null && mode === '3d') {
      mapRef.current?.flyTo({ pitch: savedPitchBeforeAreaRef.current }, 360);
    }
    savedPitchBeforeAreaRef.current = null;
  }, [mapRef, mode]);

  const handleApplyAreaCrop = useCallback(
    async (rect: ScreenSelectionRect) => {
      const bbox = mapRef.current?.unprojectRectToBbox(rect);
      if (!bbox) {
        showToast(m.studio.toastAreaFailed);
        return;
      }
      await handleStartDeconstruct(themeId, themeColorOverrides[themeId], bbox);
      if (savedPitchBeforeAreaRef.current !== null && mode === '3d') {
        mapRef.current?.jumpTo({ pitch: savedPitchBeforeAreaRef.current });
      }
      savedPitchBeforeAreaRef.current = null;
    },
    [mapRef, handleStartDeconstruct, themeId, themeColorOverrides, mode, showToast, m]
  );

  const clearDeconstruct = useCallback((resetBbox = false) => {
    growthFilmReqIdRef.current++;
    growthFilmKeyRef.current = null;
    setDeconstructPlates(null);
    setGrowthFilm(null);
    if (resetBbox) setCustomDeconstructBbox(undefined);
  }, []);

  return {
    splitting,
    splitProgressText,
    areaPickerOpen,
    sectionAxis,
    customDeconstructBbox,
    setCustomDeconstructBbox,
    deconstructPlates,
    growthFilm,
    deconstructInit,
    handleStartDeconstruct,
    handleOpenHistoricalSlab,
    scheduleColorRebuild,
    handleOpenAreaPicker,
    handleCancelAreaPicker,
    handleApplyAreaCrop,
    clearDeconstruct,
  };
}
