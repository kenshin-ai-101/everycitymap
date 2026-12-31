/**
 * [INPUT]: 依赖 react、@/lib/artworkz、@/lib/atmosphere、@/lib/cities、@/lib/customThemeJson、@/lib/types 与 ../MapCanvas
 * [OUTPUT]: 对外提供 useStudioSessionSync Hook，集中管理 #artworkz= / ?cc= 首次还原与防抖同步、分享链接、实时太阳时钟、Escape 快捷键及 2D/3D 相机切换
 * [POS]: components/studio 的会话同步与相机控制 Hook，由 StudioWorkspace 挂载以将主编排器收敛至 ≤620 行
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  useEffect,
  useMemo,
  useRef,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { decodeArtworkz, encodeArtworkz } from '@/lib/artworkz';
import { computeSolarInfo, getCityClock } from '@/lib/atmosphere';
import { getCityBySlug } from '@/lib/cities';
import { decodeThemeColorsParam } from '@/lib/customThemeJson';
import { triggerBlobDownload } from '@/lib/exportPackaging';
import { computeZoomForRadiusKm } from '@/lib/mapScale';
import {
  parseProjectFile,
  serializeProjectFile,
  type ProjectWorkshopsSnapshot,
} from '@/lib/projectFile';
import type { ThematicState } from '@/lib/thematic';
import { THEMES } from '@/lib/themes';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  CompareShareSnapshot,
  CustomStoryPin,
  DeconstructLayout,
  DeconstructShareSnapshot,
  LayerGroupId,
  MapLayerVisibility,
  PlateMaskShape,
  RibbonShareSnapshot,
  SectionAxisId,
  StudioState,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
  TriptychShareSnapshot,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import type { MapCanvasHandle } from '../MapCanvas';
import { cityFocusBounds } from './useStudioLocationAndRoutes';

export interface StudioInitialQuery {
  theme?: string;
  mode?: string;
  panel?: string;
  deconstruct?: string;
  layout?: string;
  axis?: string;
  mask?: string;
  lat?: string;
  lng?: string;
  name?: string;
  country?: string;
  poi?: string;
}

const VALID_DECONSTRUCT_LAYOUTS = new Set<DeconstructLayout>([
  'stack',
  'cascade',
  'unfold',
  'cutaway',
  'crystal',
  'fan',
  'helix',
  'blueprint',
  'diorama',
  'slab',
  'lightbox',
  'dome',
]);

export function resolveDeconstructQueryInit(
  query?: StudioInitialQuery
): DeconstructShareSnapshot | null {
  if (query?.deconstruct !== '1' && query?.mode !== 'deconstruct') return null;
  const layout: DeconstructLayout =
    query.layout && VALID_DECONSTRUCT_LAYOUTS.has(query.layout as DeconstructLayout)
      ? (query.layout as DeconstructLayout)
      : 'stack';
  const axis: SectionAxisId =
    query.axis === 'roads' || query.axis === 'heights' ? query.axis : 'vertical';
  const mask: PlateMaskShape =
    query.mask === 'circle' || query.mask === 'organic' ? query.mask : 'plate';
  return { layout, axis, mask };
}

export function resolveStudioInitialConfig(
  initialSlug: string,
  initialQuery?: StudioInitialQuery
) {
  const curated = getCityBySlug(initialSlug);
  const cityName =
    initialQuery?.name || curated?.name || decodeURIComponent(initialSlug).replace(/-/g, ' ');
  const country = initialQuery?.country || curated?.country || '';
  const timezone = curated?.timezone || 'UTC';
  const lat = initialQuery?.lat ? parseFloat(initialQuery.lat) : curated?.lat ?? 31.232;
  const lng = initialQuery?.lng ? parseFloat(initialQuery.lng) : curated?.lng ?? 121.485;
  const initClock = getCityClock(timezone, lng);
  const initialTheme: ThemeId = THEMES.some((t) => t.id === initialQuery?.theme)
    ? (initialQuery!.theme as ThemeId)
    : curated?.recommendedTheme ?? 'atlas';
  const initialMode: '2d' | '3d' = initialQuery?.mode === '2d' ? '2d' : '3d';
  return {
    curated,
    citySlug: curated?.slug ?? initialSlug,
    cityName,
    country,
    timezone,
    lat,
    lng,
    initClock,
    initialTheme,
    initialMode,
  };
}

export function getStudioChromeClasses(isDarkUi: boolean) {
  const dockClass = isDarkUi
    ? 'border border-white/15 bg-[#14171e]/82 text-white shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-2xl'
    : 'border border-white/80 bg-white/84 text-neutral-900 shadow-[0_6px_28px_rgba(0,0,0,0.12)] backdrop-blur-2xl';
  const panelClass = isDarkUi
    ? 'border border-white/15 bg-[#161a23]/94 text-white shadow-2xl backdrop-blur-2xl'
    : 'border border-black/8 bg-white/95 text-neutral-950 shadow-2xl backdrop-blur-2xl';
  const dockBtn = (active = false) =>
    `flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
      active
        ? isDarkUi
          ? 'bg-white/20 text-white'
          : 'bg-black/10 text-neutral-950'
        : isDarkUi
          ? 'text-white/80 hover:bg-white/12 hover:text-white'
          : 'text-neutral-700 hover:bg-black/7 hover:text-neutral-950'
    }`;
  return { dockClass, panelClass, dockBtn };
}

export interface UseStudioSessionSyncOptions {
  mapRef: RefObject<MapCanvasHandle | null>;
  initialSlug: string;
  initialTheme: ThemeId;
  defaultLat: number;
  defaultLng: number;
  citySlug: string;
  cityName: string;
  country: string;
  timezone: string;
  cityBbox: BBox;
  themeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  mode: '2d' | '3d';
  camera: CameraState;
  layers: MapLayerVisibility;
  isolatedLayer: LayerGroupId;
  atmosphere: AtmosphereState;
  thematic: ThematicState;
  storyPins: CustomStoryPin[];
  showJourneyLine: boolean;
  exportOpen: boolean;
  pinnedLocation: { lat: number; lng: number } | null;
  setCitySlug: Dispatch<SetStateAction<string>>;
  setCityName: Dispatch<SetStateAction<string>>;
  setCountry: Dispatch<SetStateAction<string>>;
  setTimezone: Dispatch<SetStateAction<string>>;
  setCityBbox: Dispatch<SetStateAction<BBox>>;
  setThemeId: Dispatch<SetStateAction<ThemeId>>;
  setThemeColorOverrides: Dispatch<SetStateAction<ThemeColorOverrides>>;
  setMode: Dispatch<SetStateAction<'2d' | '3d'>>;
  setCamera: Dispatch<SetStateAction<CameraState>>;
  setLayers: Dispatch<SetStateAction<MapLayerVisibility>>;
  setIsolatedLayer: Dispatch<SetStateAction<LayerGroupId>>;
  setAtmosphere: Dispatch<SetStateAction<AtmosphereState>>;
  onApplyThematic: (next: ThematicState) => void;
  replaceStoryPins: (
    pins: CustomStoryPin[],
    journeyLine?: boolean,
    targetSlug?: string
  ) => void;
  onHydrateTriptych?: (snapshot: TriptychShareSnapshot) => void;
  onHydrateRibbon?: (snapshot: RibbonShareSnapshot) => void;
  onHydrateCompare?: (snapshot: CompareShareSnapshot) => void;
  onHydrateDeconstruct?: (
    snapshot: DeconstructShareSnapshot,
    theme?: ThemeId,
    customColors?: ThemeColorTriplet,
    camera?: CameraState,
    force?: boolean
  ) => void;
  activeWorkshops?: ProjectWorkshopsSnapshot;
  suppressUrlSync?: boolean;
  showToast: (msg: string) => void;
  onEscapeKey: () => void;
}

export function useStudioSessionSync({
  mapRef,
  initialSlug,
  initialTheme,
  defaultLat,
  defaultLng,
  citySlug,
  cityName,
  country,
  timezone,
  cityBbox,
  themeId,
  themeColorOverrides,
  mode,
  camera,
  layers,
  isolatedLayer,
  atmosphere,
  thematic,
  storyPins,
  showJourneyLine,
  exportOpen,
  pinnedLocation,
  setCitySlug,
  setCityName,
  setCountry,
  setTimezone,
  setCityBbox,
  setThemeId,
  setThemeColorOverrides,
  setMode,
  setCamera,
  setLayers,
  setIsolatedLayer,
  setAtmosphere,
  onApplyThematic,
  replaceStoryPins,
  onHydrateTriptych,
  onHydrateRibbon,
  onHydrateCompare,
  onHydrateDeconstruct,
  activeWorkshops,
  suppressUrlSync = false,
  showToast,
  onEscapeKey,
}: UseStudioSessionSyncOptions) {
  const { m, fmt } = useI18n();
  const hydratedFromUrlRef = useRef(false);

  // 挂载时一次性恢复 #artworkz= 分享态与 ?cc= 自定义主题参数
  useEffect(() => {
    if (hydratedFromUrlRef.current) return;
    hydratedFromUrlRef.current = true;
    const frameId = window.requestAnimationFrame(() => {
      if (window.location.hash.includes('artworkz=')) {
        const decoded = decodeArtworkz(window.location.hash);
        if (decoded) {
          if (decoded.citySlug) setCitySlug(decoded.citySlug);
          if (decoded.cityName) setCityName(decoded.cityName);
          if (decoded.country !== undefined) setCountry(decoded.country);
          if (decoded.timezone) setTimezone(decoded.timezone);
          if (decoded.theme) setThemeId(decoded.theme);
          if (decoded.customColors && decoded.theme) {
            setThemeColorOverrides((prev) => ({
              ...prev,
              [decoded.theme!]: decoded.customColors,
            }));
          }
          if (decoded.mode) setMode(decoded.mode);
          if (decoded.layers) setLayers(decoded.layers);
          if (decoded.atmosphere) setAtmosphere(decoded.atmosphere);
          if (decoded.storyPins && decoded.storyPins.length > 0) {
            replaceStoryPins(
              decoded.storyPins,
              decoded.showJourneyLine,
              decoded.citySlug || initialSlug
            );
          }
          if (decoded.camera) {
            setCamera(decoded.camera);
            setTimeout(() => mapRef.current?.jumpTo(decoded.camera!), 80);
          }
          if (decoded.triptych) {
            onHydrateTriptych?.(decoded.triptych);
          } else if (decoded.ribbon) {
            onHydrateRibbon?.(decoded.ribbon);
          } else if (decoded.compare) {
            onHydrateCompare?.(decoded.compare);
          } else if (decoded.deconstruct) {
            onHydrateDeconstruct?.(
              decoded.deconstruct,
              decoded.theme,
              decoded.customColors,
              decoded.camera
            );
          }
        }
      }
      if (window.location.search) {
        const sp = new URLSearchParams(window.location.search);
        const cc = decodeThemeColorsParam(sp.get('cc'));
        if (cc) {
          const targetTheme = (sp.get('theme') as ThemeId | null) ?? initialTheme;
          setThemeColorOverrides((prev) => ({ ...prev, [targetTheme]: cc }));
        }
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [
    initialTheme,
    initialSlug,
    mapRef,
    onHydrateTriptych,
    onHydrateRibbon,
    onHydrateCompare,
    onHydrateDeconstruct,
    replaceStoryPins,
    setAtmosphere,
    setCamera,
    setCityName,
    setCitySlug,
    setCountry,
    setLayers,
    setMode,
    setThemeColorOverrides,
    setThemeId,
    setTimezone,
  ]);

  useEffect(() => {
    if (!exportOpen || !pinnedLocation) return;
    mapRef.current?.flyTo({ lat: pinnedLocation.lat, lng: pinnedLocation.lng }, 500);
  }, [exportOpen, pinnedLocation, mapRef]);

  useEffect(() => {
    if (!atmosphere.live) return;
    const syncClock = () => {
      const clk = getCityClock(timezone, camera.lng);
      setAtmosphere((prev) =>
        prev.live ? { ...prev, minutes: clk.minutes, month: clk.month } : prev
      );
    };
    syncClock();
    const id = setInterval(syncClock, 30000);
    return () => clearInterval(id);
  }, [atmosphere.live, timezone, camera.lng, setAtmosphere]);

  // Escape key closes open Studio sidebars / compare overlay when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      onEscapeKey();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onEscapeKey]);

  const currentStudioState: StudioState = useMemo(
    () => ({
      citySlug,
      cityName,
      country,
      timezone,
      theme: themeId,
      customColors: themeColorOverrides[themeId],
      mode,
      camera,
      layers,
      isolatedLayer,
      atmosphere,
      storyPins,
      showJourneyLine,
    }),
    [
      citySlug,
      cityName,
      country,
      timezone,
      themeId,
      themeColorOverrides,
      mode,
      camera,
      layers,
      isolatedLayer,
      atmosphere,
      storyPins,
      showJourneyLine,
    ]
  );

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const encoded = encodeArtworkz(currentStudioState);
    return `${window.location.origin}/studio/${encodeURIComponent(citySlug)}#artworkz=${encoded}`;
  }, [currentStudioState, citySlug]);

  useEffect(() => {
    if (typeof window === 'undefined' || suppressUrlSync) return;
    const t = setTimeout(() => {
      const encoded = encodeArtworkz(currentStudioState);
      if (encoded) {
        window.history.replaceState(null, '', `${window.location.pathname}#artworkz=${encoded}`);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [currentStudioState, suppressUrlSync]);

  const solar = useMemo(
    () => computeSolarInfo(camera.lat, camera.lng, atmosphere.month, atmosphere.minutes, timezone),
    [camera.lat, camera.lng, atmosphere.month, atmosphere.minutes, timezone]
  );
  const liveClock = useMemo(() => getCityClock(timezone, camera.lng), [timezone, camera.lng]);

  const toggle3D = () => {
    const nextMode = mode === '3d' ? '2d' : '3d';
    setMode(nextMode);
    mapRef.current?.flyTo({ pitch: nextMode === '3d' ? 45 : 0 }, 700);
  };

  const cyclePitch = () => {
    const curPitch = mapRef.current?.getCamera().pitch ?? camera.pitch;
    const nextPitch = curPitch < 25 ? 35 : curPitch < 48 ? 55 : curPitch < 63 ? 68 : 35;
    if (mode !== '3d') setMode('3d');
    mapRef.current?.flyTo({ pitch: nextPitch }, 600);
  };

  const returnToCity = () => {
    const c = getCityBySlug(citySlug);
    const targetBbox = c?.bbox ?? cityBbox;
    if (targetBbox) {
      mapRef.current?.fitBbox(targetBbox, mode === '3d' ? 35 : 0, 1100);
      return;
    }
    const target: CameraState = c
      ? {
          lng: c.lng,
          lat: c.lat,
          zoom: c.defaultZoom,
          bearing: c.defaultBearing,
          pitch: mode === '3d' ? c.defaultPitch : 0,
        }
      : {
          lng: defaultLng,
          lat: defaultLat,
          zoom: 10.8,
          bearing: 0,
          pitch: mode === '3d' ? 35 : 0,
        };
    setCamera(target);
    mapRef.current?.flyTo(target, 1100);
  };

  const flyToRadiusKm = (radiusKm: number) => {
    const c = mapRef.current?.getCamera() ?? camera;
    const vp = mapRef.current?.getViewportSize() ?? { width: 1200, height: 900 };
    const zoom = computeZoomForRadiusKm(c.lat, radiusKm, Math.min(vp.width, vp.height));
    mapRef.current?.flyTo({ zoom }, 650);
  };

  const handleExportProjectFile = () => {
    const liveCam = mapRef.current?.getCamera() ?? camera;
    const json = serializeProjectFile({
      studio: {
        citySlug,
        cityName,
        country,
        timezone,
        theme: themeId,
        customColors: themeColorOverrides[themeId],
        mode,
        camera: liveCam,
        layers,
        isolatedLayer,
        atmosphere,
      },
      thematic,
      storyPins,
      showJourneyLine,
      ...(activeWorkshops ? { workshops: activeWorkshops } : {}),
    });
    const blob = new Blob([json], { type: 'application/json' });
    triggerBlobDownload(blob, `${citySlug}-${themeId}.everycitymap.json`);
    showToast(fmt(m.studio.projectExportedToast, { city: cityName }));
  };

  const handleImportProjectFile = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = parseProjectFile(raw);
      if (!parsed.ok) {
        showToast(m.studio.projectImportInvalid);
        return;
      }
      const {
        studio: s,
        thematic: nextThematic,
        storyPins: nextPins,
        showJourneyLine: nextLine,
        workshops: nextWorkshops,
      } = parsed.data;
      setCitySlug(s.citySlug);
      setCityName(s.cityName);
      setCountry(s.country);
      setTimezone(s.timezone);
      const matched = getCityBySlug(s.citySlug);
      setCityBbox(matched?.bbox ?? cityFocusBounds(s.camera.lng, s.camera.lat));
      setThemeId(s.theme);
      setThemeColorOverrides((prev) => {
        const copy = { ...prev };
        if (s.customColors) copy[s.theme] = s.customColors;
        else delete copy[s.theme];
        return copy;
      });
      setMode(s.mode);
      setCamera(s.camera);
      setLayers(s.layers);
      setIsolatedLayer(s.isolatedLayer);
      setAtmosphere(s.atmosphere);
      onApplyThematic(nextThematic);
      replaceStoryPins(nextPins, nextLine, s.citySlug);
      setTimeout(() => mapRef.current?.jumpTo(s.camera), 80);
      if (nextWorkshops?.triptych) {
        onHydrateTriptych?.(nextWorkshops.triptych);
      } else if (nextWorkshops?.ribbon) {
        onHydrateRibbon?.(nextWorkshops.ribbon);
      } else if (nextWorkshops?.compare) {
        onHydrateCompare?.(nextWorkshops.compare);
      } else if (nextWorkshops?.deconstruct) {
        onHydrateDeconstruct?.(
          nextWorkshops.deconstruct,
          s.theme,
          s.customColors,
          s.camera,
          true
        );
      }
      showToast(fmt(m.studio.projectImportedToast, { city: s.cityName }));
    } catch {
      showToast(m.studio.projectImportInvalid);
    }
  };

  return {
    shareUrl,
    solar,
    liveClock,
    toggle3D,
    cyclePitch,
    returnToCity,
    flyToRadiusKm,
    handleExportProjectFile,
    handleImportProjectFile,
  };
}
