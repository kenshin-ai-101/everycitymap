'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  CloudFog,
  CloudRain,
  CloudSnow,
  Crosshair,
  Download,
  Flower2,
  FolderHeart,
  Layers,
  Leaf,
  Loader2,
  LocateFixed,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Route,
  Search,
  Share2,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  Trees,
  Upload,
  X,
} from 'lucide-react';
import { BrandIcon } from './BrandMark';
import { MapCanvas, type MapCanvasHandle } from './MapCanvas';
import { ThemeSwatch } from './ThemeSwatch';
import { CitySearchModal } from './CitySearchModal';
import { ExportStudioOverlay } from './ExportStudioOverlay';
import { ShareModal } from './ShareModal';
import { DeconstructView } from './DeconstructView';
import { AreaCropOverlay, type ScreenSelectionRect } from './AreaCropOverlay';
import type { HolidayFrameId } from '@/lib/holidayFrames';
import { getCityBySlug } from '@/lib/cities';
import {
  DECONSTRUCT_LAYERS,
  getEffectiveThemeColors,
  getTheme,
  THEME_COLOR_SLOTS,
  THEME_COLOR_SWATCH_PRESETS,
  THEMES,
} from '@/lib/themes';
import {
  computeSolarInfo,
  formatMinutesHHMM,
  getCityClock,
  MONTH_NAMES,
} from '@/lib/atmosphere';
import {
  decodeArtworkz,
  encodeArtworkz,
  loadSavedMaps,
  persistSavedMaps,
} from '@/lib/artworkz';
import { parseGpxXml, SAMPLE_ROUTES } from '@/lib/gpx';
import { captureSixDeconstructPlates } from '@/lib/exportEngine';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  DeconstructPlate,
  GeocoderResult,
  GpxRoute,
  LayerGroupId,
  MapLayerVisibility,
  SavedMap,
  StudioState,
  ThemeCategory,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
  WeatherType,
} from '@/lib/types';

type LeftPanelId =
  | null
  | 'theme'
  | 'layers'
  | 'atmosphere'
  | 'saved'
  | 'routes';

interface StudioWorkspaceProps {
  initialSlug: string;
  initialQuery?: {
    theme?: string;
    mode?: string;
    panel?: string;
    deconstruct?: string;
    lat?: string;
    lng?: string;
    name?: string;
    country?: string;
    poi?: string;
  };
}

const ROUTE_COLORS = ['#e14b32', '#2563eb', '#0d9488', '#d97706', '#7c3aed', '#ec4899'];

export function StudioWorkspace({
  initialSlug,
  initialQuery,
}: StudioWorkspaceProps) {
  const curated = useMemo(() => getCityBySlug(initialSlug), [initialSlug]);

  const defaultCityName =
    initialQuery?.name || curated?.name || decodeURIComponent(initialSlug).replace(/-/g, ' ');
  const defaultCountry = initialQuery?.country || curated?.country || '';
  const defaultTz = curated?.timezone || 'UTC';
  const defaultLat = initialQuery?.lat
    ? parseFloat(initialQuery.lat)
    : curated?.lat ?? 31.232;
  const defaultLng = initialQuery?.lng
    ? parseFloat(initialQuery.lng)
    : curated?.lng ?? 121.485;

  const initClock = useMemo(
    () => getCityClock(defaultTz, defaultLng),
    [defaultTz, defaultLng]
  );

  const initialTheme: ThemeId =
    THEMES.some((t) => t.id === initialQuery?.theme)
      ? (initialQuery!.theme as ThemeId)
      : curated?.recommendedTheme ?? 'atlas';

  const initialMode: '2d' | '3d' =
    initialQuery?.mode === '2d' ? '2d' : '3d';

  const [citySlug, setCitySlug] = useState(curated?.slug ?? initialSlug);
  const [cityName, setCityName] = useState(defaultCityName);
  const [country, setCountry] = useState(defaultCountry);
  const [timezone, setTimezone] = useState(defaultTz);
  const [cityBbox, setCityBbox] = useState<BBox | undefined>(curated?.bbox);
  const [themeId, setThemeId] = useState<ThemeId>(initialTheme);
  const [themeColorOverrides, setThemeColorOverrides] = useState<ThemeColorOverrides>({});
  const [activeStudioColorSlot, setActiveStudioColorSlot] = useState<0 | 1 | 2>(0);
  const [mode, setMode] = useState<'2d' | '3d'>(initialMode);
  const [camera, setCamera] = useState<CameraState>({
    lng: defaultLng,
    lat: defaultLat,
    zoom: curated?.defaultZoom ?? 10.8,
    bearing: curated?.defaultBearing ?? 0,
    pitch: initialMode === '3d' ? curated?.defaultPitch ?? 35 : 0,
  });

  // Curated cities already carry exact calibrated metropolitan center & defaultZoom;
  // only fit initialBbox if a non-curated searched place supplied one.
  const initialBbox = undefined;

  const [layers, setLayers] = useState<MapLayerVisibility>({
    hideAllLabels: false,
    showPoi: initialQuery?.poi === '1',
    showPlaceLabels: false,
    showRoadLabels: false,
    showBuildings: true,
  });

  const [isolatedLayer, setIsolatedLayer] = useState<LayerGroupId>('all');
  // Default to crisp editorial daylight (13:00) so maps never open under a dim night tint;
  // users can enable live astronomical time anytime from the Atmosphere panel.
  const [atmosphere, setAtmosphere] = useState<AtmosphereState>({
    live: false,
    minutes: 780,
    month: initClock.month,
    weather: 'clear',
  });

  // Panels & Modals
  const [activePanel, setActivePanel] = useState<LeftPanelId>(
    initialQuery?.panel === 'routes' ? 'routes' : null
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportInitHoliday, setExportInitHoliday] = useState<{
    frame: HolidayFrameId;
    greeting: string;
    autoOpen: boolean;
  } | null>(null);

  // Saved Maps
  const [savedMaps, setSavedMaps] = useState<SavedMap[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // GPX Route state
  const [activeRoute, setActiveRoute] = useState<GpxRoute | null>(null);
  const [routePlaying, setRoutePlaying] = useState(false);
  const [routeProgress, setRouteProgress] = useState(1);

  // Deconstruct 6-Layer + Interactive Area Box Selection state
  const [splitting, setSplitting] = useState(false);
  const [splitProgressText, setSplitProgressText] = useState('Splitting…');
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);
  const [customDeconstructBbox, setCustomDeconstructBbox] = useState<BBox | undefined>(
    undefined
  );
  const [deconstructPlates, setDeconstructPlates] = useState<DeconstructPlate[] | null>(
    null
  );
  const savedPitchBeforeAreaRef = useRef<number | null>(null);
  const colorRebuildTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mapRef = useRef<MapCanvasHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const theme = useMemo(() => getTheme(themeId), [themeId]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  // Load saved maps & decode #artworkz hash on mount
  useEffect(() => {
    setSavedMaps(loadSavedMaps());

    if (typeof window !== 'undefined' && window.location.hash.includes('artworkz=')) {
      const decoded = decodeArtworkz(window.location.hash);
      if (decoded) {
        if (decoded.citySlug) setCitySlug(decoded.citySlug);
        if (decoded.cityName) setCityName(decoded.cityName);
        if (decoded.country !== undefined) setCountry(decoded.country);
        if (decoded.timezone) setTimezone(decoded.timezone);
        if (decoded.theme) setThemeId(decoded.theme);
        if (decoded.mode) setMode(decoded.mode);
        if (decoded.layers) setLayers(decoded.layers);
        if (decoded.atmosphere) setAtmosphere(decoded.atmosphere);
        if (decoded.camera) {
          setCamera(decoded.camera);
          setTimeout(() => mapRef.current?.jumpTo(decoded.camera!), 80);
        }
      }
    }
  }, []);

  // Auto-open Deconstruct if ?deconstruct=1 was passed
  const autoDeconstructRan = useRef(false);
  const handleStartDeconstruct = useCallback(
    async (
      overrideTheme?: ThemeId,
      overrideColors?: ThemeColorTriplet | null,
      overrideBbox?: BBox | null
    ) => {
      if (splitting) return;
      const targetTheme = overrideTheme ?? themeId;
      const targetColors =
        overrideColors === null
          ? undefined
          : overrideColors ?? themeColorOverrides[targetTheme];
      const targetBbox =
        overrideBbox === null
          ? undefined
          : overrideBbox ?? customDeconstructBbox;
      if (overrideTheme) setThemeId(overrideTheme);
      if (overrideBbox !== undefined) {
        setCustomDeconstructBbox(overrideBbox ?? undefined);
      }
      setActivePanel(null);
      setExportOpen(false);
      setSplitting(true);
      setSplitProgressText('Splitting 4× HD…');
      try {
        const cam = mapRef.current?.getCamera() ?? camera;
        const vp = mapRef.current?.getViewportSize() ?? { width: 1440, height: 900 };
        const plates = await captureSixDeconstructPlates({
          camera: cam,
          themeId: targetTheme,
          customColors: targetColors,
          customAreaBbox: targetBbox,
          viewportWidth: vp.width,
          viewportHeight: vp.height,
          cityBbox,
          onProgress: (_idx, msg) => setSplitProgressText(msg),
        });
        setDeconstructPlates(plates);
        setAreaPickerOpen(false);
      } catch {
        showToast('Could not split map layers — please try again.');
      } finally {
        setSplitting(false);
      }
    },
    [splitting, camera, themeId, themeColorOverrides, customDeconstructBbox, cityBbox, showToast]
  );

  const handleChangeThemeColors = useCallback(
    (tId: ThemeId, nextColors?: ThemeColorTriplet) => {
      setThemeColorOverrides((prev) => {
        const updated = { ...prev };
        if (nextColors) {
          updated[tId] = nextColors;
        } else {
          delete updated[tId];
        }
        return updated;
      });
      if (deconstructPlates !== null) {
        if (colorRebuildTimerRef.current) {
          clearTimeout(colorRebuildTimerRef.current);
        }
        colorRebuildTimerRef.current = setTimeout(() => {
          void handleStartDeconstruct(
            tId,
            nextColors ?? null,
            customDeconstructBbox ?? null
          );
        }, 180);
      }
    },
    [deconstructPlates, handleStartDeconstruct, customDeconstructBbox]
  );

  const handleOpenAreaPicker = useCallback(() => {
    const curCam = mapRef.current?.getCamera() ?? camera;
    savedPitchBeforeAreaRef.current = curCam.pitch;
    setIsolatedLayer('all');
    setAreaPickerOpen(true);
    // Flatten pitch to top-down 0° during region box-selection so the box matches 6-layer projection 1:1
    if (curCam.pitch > 1) {
      mapRef.current?.flyTo({ pitch: 0 }, 360);
    }
  }, [camera]);

  const handleCancelAreaPicker = useCallback(() => {
    setAreaPickerOpen(false);
    if (savedPitchBeforeAreaRef.current !== null && mode === '3d') {
      mapRef.current?.flyTo({ pitch: savedPitchBeforeAreaRef.current }, 360);
    }
    savedPitchBeforeAreaRef.current = null;
  }, [mode]);

  const handleApplyAreaCrop = useCallback(
    async (rect: ScreenSelectionRect) => {
      const bbox = mapRef.current?.unprojectRectToBbox(rect);
      if (!bbox) {
        showToast('Could not determine selected map area.');
        return;
      }
      await handleStartDeconstruct(themeId, themeColorOverrides[themeId], bbox);
      if (savedPitchBeforeAreaRef.current !== null && mode === '3d') {
        mapRef.current?.jumpTo({ pitch: savedPitchBeforeAreaRef.current });
      }
      savedPitchBeforeAreaRef.current = null;
    },
    [handleStartDeconstruct, themeId, themeColorOverrides, mode, showToast]
  );

  const handleMapReady = useCallback(() => {
    if (initialQuery?.deconstruct === '1' && !autoDeconstructRan.current) {
      autoDeconstructRan.current = true;
      setTimeout(() => void handleStartDeconstruct(), 600);
    }
  }, [initialQuery?.deconstruct, handleStartDeconstruct]);

  // Keep live city clock ticking every 30s when atmosphere.live === true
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
  }, [atmosphere.live, timezone, camera.lng]);

  // Route animation loop
  useEffect(() => {
    if (!routePlaying || !activeRoute) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setRouteProgress((prev) => {
        const next = prev + dt * 0.16;
        if (next >= 1) {
          setRoutePlaying(false);
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [routePlaying, activeRoute]);

  // Sync URL hash lazily so any view can be copied directly from the address bar
  const currentStudioState: StudioState = useMemo(
    () => ({
      citySlug,
      cityName,
      country,
      timezone,
      theme: themeId,
      mode,
      camera,
      layers,
      isolatedLayer,
      atmosphere,
    }),
    [
      citySlug,
      cityName,
      country,
      timezone,
      themeId,
      mode,
      camera,
      layers,
      isolatedLayer,
      atmosphere,
    ]
  );

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const encoded = encodeArtworkz(currentStudioState);
    return `${window.location.origin}/studio/${encodeURIComponent(citySlug)}#artworkz=${encoded}`;
  }, [currentStudioState, citySlug]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const t = setTimeout(() => {
      const encoded = encodeArtworkz(currentStudioState);
      if (encoded) {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}#artworkz=${encoded}`
        );
      }
    }, 450);
    return () => clearTimeout(t);
  }, [currentStudioState]);

  const solar = useMemo(
    () =>
      computeSolarInfo(
        camera.lat,
        camera.lng,
        atmosphere.month,
        atmosphere.minutes,
        timezone
      ),
    [camera.lat, camera.lng, atmosphere.month, atmosphere.minutes, timezone]
  );

  const liveClock = useMemo(
    () => getCityClock(timezone, camera.lng),
    [timezone, camera.lng]
  );

  // Camera actions
  const toggle3D = () => {
    const nextMode = mode === '3d' ? '2d' : '3d';
    setMode(nextMode);
    mapRef.current?.flyTo(
      { pitch: nextMode === '3d' ? 45 : 0 },
      700
    );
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

  const handleSelectCity = (place: GeocoderResult) => {
    const matched = place.slug ? getCityBySlug(place.slug) : undefined;
    const nextSlug = matched?.slug ?? place.name.toLowerCase().replace(/\s+/g, '-');
    const nextTz = matched?.timezone ?? place.timezone ?? 'UTC';
    const nextBbox = matched?.bbox ?? place.bbox;
    const nextCam: CameraState = {
      lng: matched?.lng ?? place.lng,
      lat: matched?.lat ?? place.lat,
      zoom: matched?.defaultZoom ?? 10.8,
      bearing: 0,
      pitch: mode === '3d' ? 35 : 0,
    };
    setCitySlug(nextSlug);
    setCityName(place.name);
    setCountry(place.country);
    setTimezone(nextTz);
    setCityBbox(nextBbox);
    setCustomDeconstructBbox(undefined);
    setCamera(nextCam);
    if (nextBbox) {
      mapRef.current?.fitBbox(nextBbox, mode === '3d' ? 35 : 0, 1300);
    } else {
      mapRef.current?.flyTo(nextCam, 1400);
    }
    showToast(`Exploring ${place.name}`);
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported in this browser.');
      return;
    }
    showToast('Locating your position…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCityName('Your Location');
        setCountry('Current GPS');
        const nextCam: CameraState = {
          lng: longitude,
          lat: latitude,
          zoom: 14.2,
          bearing: 0,
          pitch: mode === '3d' ? 45 : 0,
        };
        setCamera(nextCam);
        mapRef.current?.flyTo(nextCam, 1300);
      },
      () => {
        showToast('Location permission denied.');
      },
      { timeout: 8000 }
    );
  };

  const handleSaveCurrentMap = () => {
    const cam = mapRef.current?.getCamera() ?? camera;
    const thumb = mapRef.current?.captureThumbnail();
    const item: SavedMap = {
      id: `map-${Date.now()}`,
      title: `${cityName} · ${theme.name}`,
      citySlug,
      cityName,
      country,
      theme: themeId,
      mode,
      camera: cam,
      layers,
      atmosphere,
      thumbnail: thumb,
      savedAt: new Date().toISOString(),
    };
    const next = [item, ...savedMaps];
    setSavedMaps(next);
    persistSavedMaps(next);
    showToast(`Saved “${item.title}”`);
  };

  const handleOpenSavedMap = (item: SavedMap) => {
    setCitySlug(item.citySlug);
    setCityName(item.cityName);
    setCountry(item.country);
    setThemeId(item.theme);
    setMode(item.mode);
    setLayers(item.layers);
    setAtmosphere(item.atmosphere);
    setCamera(item.camera);
    mapRef.current?.flyTo(item.camera, 1100);
    setActivePanel(null);
  };

  const handleDeleteSavedMap = (id: string) => {
    const next = savedMaps.filter((m) => m.id !== id);
    setSavedMaps(next);
    persistSavedMaps(next);
  };

  const handleUploadGpx = async (file: File) => {
    const text = await file.text();
    const parsed = parseGpxXml(text, file.name.replace(/\.gpx$/i, ''));
    if (!parsed) {
      showToast('Invalid GPX file — no track points found.');
      return;
    }
    setActiveRoute(parsed);
    setRouteProgress(1);
    setRoutePlaying(false);
    mapRef.current?.fitRoute(parsed);
    showToast(`Loaded route: ${parsed.name} (${parsed.distanceKm} km)`);
  };

  const handleLoadSampleRoute = (r: GpxRoute) => {
    setActiveRoute(r);
    setRouteProgress(1);
    setRoutePlaying(false);
    if (r.citySlug) {
      const c = getCityBySlug(r.citySlug);
      if (c) {
        setCitySlug(c.slug);
        setCityName(c.name);
        setCountry(c.country);
        setTimezone(c.timezone);
      }
    }
    setTimeout(() => mapRef.current?.fitRoute(r), 120);
  };

  // Adaptive frosted-glass token classes (light vs night/blueprint)
  const dockClass = theme.isDarkUi
    ? 'border border-white/15 bg-[#14171e]/82 text-white shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-2xl'
    : 'border border-white/80 bg-white/84 text-neutral-900 shadow-[0_6px_28px_rgba(0,0,0,0.12)] backdrop-blur-2xl';

  const panelClass = theme.isDarkUi
    ? 'border border-white/15 bg-[#161a23]/94 text-white shadow-2xl backdrop-blur-2xl'
    : 'border border-black/8 bg-white/95 text-neutral-950 shadow-2xl backdrop-blur-2xl';

  const dockBtn = (active = false) =>
    `flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
      active
        ? theme.isDarkUi
          ? 'bg-white/20 text-white'
          : 'bg-black/10 text-neutral-950'
        : theme.isDarkUi
          ? 'text-white/80 hover:bg-white/12 hover:text-white'
          : 'text-neutral-700 hover:bg-black/7 hover:text-neutral-950'
    }`;

  const categories: ThemeCategory[] = [
    'EDITORIAL & PRINT',
    'ARTISTIC',
    'TRANSIT & ARCHITECTURAL',
  ];

  const displayPitch = Math.round(camera.pitch);

  return (
    <div
      className="relative h-screen w-screen overflow-hidden select-none"
      data-ui-theme={theme.isDarkUi ? 'night' : 'light'}
    >
      {/* Interactive 2D/3D Map Canvas */}
      <MapCanvas
        ref={mapRef}
        initialCamera={camera}
        initialBbox={initialBbox}
        themeId={themeId}
        customColors={themeColorOverrides[themeId]}
        mode={mode}
        layers={layers}
        isolatedLayer={isolatedLayer}
        atmosphere={atmosphere}
        timezone={timezone}
        route={activeRoute}
        routeProgress={routeProgress}
        onCameraChange={setCamera}
        onMapReady={handleMapReady}
      />

      {/* Toast feedback pill */}
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-5 z-50 -translate-x-1/2 rounded-full bg-neutral-950/90 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* LEFT VERTICAL TOOL DOCK */}
      <aside
        className={`fixed left-4 top-4 z-20 flex flex-col items-center gap-0.5 rounded-2xl p-1.5 ${dockClass}`}
        aria-label="Studio tools"
      >
        <Link
          href="/"
          title="EveryCityMap Home"
          aria-label="EveryCityMap home"
          className={dockBtn(false)}
        >
          <BrandIcon size={20} />
        </Link>

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          title="Search cities"
          aria-label="Search cities"
          className={dockBtn(searchOpen)}
        >
          <Search className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'routes' ? null : 'routes'))
          }
          title="Routes & GPX"
          aria-label="Routes"
          className={dockBtn(activePanel === 'routes' || Boolean(activeRoute))}
        >
          <Route className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={handleLocateMe}
          title="Show my location"
          aria-label="Show my location"
          className={dockBtn(false)}
        >
          <LocateFixed className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <div className="my-1 h-px w-6 bg-current opacity-12" />

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'theme' ? null : 'theme'))
          }
          title={`Theme: ${theme.name}`}
          aria-label="Theme"
          className={dockBtn(activePanel === 'theme')}
        >
          <Palette className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'layers' ? null : 'layers'))
          }
          title="Layers & labels"
          aria-label="Layers"
          className={dockBtn(activePanel === 'layers')}
        >
          <Layers className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'atmosphere' ? null : 'atmosphere'))
          }
          title={`Atmosphere · ${formatMinutesHHMM(atmosphere.minutes)}`}
          aria-label="Atmosphere"
          className={dockBtn(activePanel === 'atmosphere')}
        >
          <Sun className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <div className="my-1 h-px w-6 bg-current opacity-12" />

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'saved' ? null : 'saved'))
          }
          title="Saved maps"
          aria-label="Saved maps"
          className={dockBtn(activePanel === 'saved')}
        >
          <FolderHeart className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => setShareOpen(true)}
          title="Share this view"
          aria-label="Share"
          className={dockBtn(shareOpen)}
        >
          <Share2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => {
            setActivePanel(null);
            setExportOpen(true);
          }}
          title="Frame & download your map"
          aria-label="Download"
          className={`mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl transition ${
            theme.isDarkUi
              ? 'bg-white text-neutral-950 hover:bg-neutral-200'
              : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          <Download className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>
      </aside>

      {/* FLOATING LEFT POPOVER PANELS */}
      {activePanel && (
        <section
          className={`fixed left-[68px] top-4 z-20 max-h-[calc(100vh-2rem)] w-[280px] overflow-y-auto rounded-2xl p-4 ${panelClass}`}
        >
          {/* THEME PANEL */}
          {activePanel === 'theme' && (
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Theme</h2>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-4">
                {categories.map((cat) => (
                  <div key={cat}>
                    <div className="mb-1.5 px-1 text-[10px] font-semibold tracking-widest opacity-50">
                      {cat}
                    </div>
                    <div className="space-y-1">
                      {THEMES.filter((t) => t.category === cat).map((t) => {
                        const active = t.id === themeId;
                        const dots = getEffectiveThemeColors(t.id, themeColorOverrides[t.id]);
                        const hasOverride = Boolean(themeColorOverrides[t.id]);
                        return (
                          <div key={t.id}>
                            <button
                              type="button"
                              onClick={() => setThemeId(t.id)}
                              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                                active
                                  ? theme.isDarkUi
                                    ? 'bg-white/14'
                                    : 'bg-black/7'
                                  : 'hover:bg-current/5'
                              }`}
                            >
                              <ThemeSwatch themeId={t.id} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold leading-tight">
                                  {t.name}
                                </div>
                                <div className="truncate text-[11px] opacity-60">
                                  {t.subtitle}
                                </div>
                              </div>
                              <span className="flex shrink-0 items-center gap-1">
                                {dots.map((hex, dIdx) => (
                                  <span
                                    key={dIdx}
                                    className="h-2.5 w-2.5 rounded-full ring-1 ring-black/18"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                            </button>

                            {active && (
                              <div
                                className={`mx-1 my-1.5 rounded-xl border p-2 ${
                                  theme.isDarkUi
                                    ? 'border-white/10 bg-white/[0.04]'
                                    : 'border-black/8 bg-black/[0.025]'
                                }`}
                              >
                                <div className="mb-1.5 flex items-center justify-between">
                                  <span className="text-[10px] font-semibold tracking-wider uppercase opacity-55">
                                    3 Color Settings
                                  </span>
                                  {hasOverride && (
                                    <button
                                      type="button"
                                      onClick={() => handleChangeThemeColors(t.id, undefined)}
                                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium opacity-70 hover:bg-current/10 hover:opacity-100"
                                    >
                                      <RotateCcw className="h-2.5 w-2.5" />
                                      Reset
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-3 gap-1">
                                  {THEME_COLOR_SLOTS.map((slot) => {
                                    const selected = activeStudioColorSlot === slot.index;
                                    return (
                                      <button
                                        key={slot.key}
                                        type="button"
                                        onClick={() => setActiveStudioColorSlot(slot.index)}
                                        className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-1.5 text-[10px] transition ${
                                          selected
                                            ? theme.isDarkUi
                                              ? 'bg-white/16 font-semibold text-white'
                                              : 'bg-white font-semibold text-neutral-950 shadow-xs ring-1 ring-black/10'
                                            : 'opacity-75 hover:bg-current/6 hover:opacity-100'
                                        }`}
                                      >
                                        <span
                                          className="h-3.5 w-3.5 rounded-full ring-1 ring-black/20"
                                          style={{ backgroundColor: dots[slot.index] }}
                                        />
                                        <span>{slot.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                                <div className="mt-2 flex items-center justify-between gap-1.5">
                                  <div className="flex items-center gap-1.5">
                                    {THEME_COLOR_SWATCH_PRESETS[t.id][
                                      activeStudioColorSlot
                                    ].map((presetHex) => {
                                      const isPicked =
                                        dots[activeStudioColorSlot].toLowerCase() ===
                                        presetHex.toLowerCase();
                                      return (
                                        <button
                                          key={presetHex}
                                          type="button"
                                          title={`${THEME_COLOR_SLOTS[activeStudioColorSlot].label}: ${presetHex}`}
                                          onClick={() => {
                                            const next: ThemeColorTriplet = [
                                              dots[0],
                                              dots[1],
                                              dots[2],
                                            ];
                                            next[activeStudioColorSlot] = presetHex;
                                            handleChangeThemeColors(t.id, next);
                                          }}
                                          className={`h-5 w-5 rounded-full transition hover:scale-110 ${
                                            isPicked
                                              ? 'ring-2 ring-blue-500 ring-offset-1'
                                              : 'ring-1 ring-black/20'
                                          }`}
                                          style={{ backgroundColor: presetHex }}
                                        />
                                      );
                                    })}
                                  </div>
                                  <label
                                    title="Pick custom color"
                                    className={`relative flex h-5 cursor-pointer items-center rounded-full border px-1.5 font-mono text-[9px] ${
                                      theme.isDarkUi
                                        ? 'border-white/20 bg-white/10'
                                        : 'border-black/12 bg-white'
                                    }`}
                                  >
                                    <span>{dots[activeStudioColorSlot].toUpperCase()}</span>
                                    <input
                                      type="color"
                                      value={dots[activeStudioColorSlot]}
                                      onChange={(e) => {
                                        const next: ThemeColorTriplet = [
                                          dots[0],
                                          dots[1],
                                          dots[2],
                                        ];
                                        next[activeStudioColorSlot] = e.target.value;
                                        handleChangeThemeColors(t.id, next);
                                      }}
                                      className="absolute inset-0 cursor-pointer opacity-0"
                                    />
                                  </label>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LAYERS PANEL */}
          {activePanel === 'layers' && (
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Layers</h2>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                {(
                  [
                    ['hideAllLabels', 'Hide all labels'],
                    ['showPoi', 'Points of interest'],
                    ['showPlaceLabels', 'Place names'],
                    ['showRoadLabels', 'Road names'],
                    ['showBuildings', '3D buildings'],
                  ] as const
                ).map(([key, label]) => {
                  const checked = layers[key];
                  const disabled =
                    key !== 'hideAllLabels' &&
                    key !== 'showBuildings' &&
                    layers.hideAllLabels;
                  return (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 transition hover:bg-current/5 ${
                        disabled ? 'opacity-40' : ''
                      }`}
                    >
                      <span className="font-medium">{label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        disabled={disabled}
                        onClick={() =>
                          setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        className={`relative h-5 w-9 rounded-full transition-colors ${
                          checked
                            ? theme.isDarkUi
                              ? 'bg-white'
                              : 'bg-neutral-950'
                            : theme.isDarkUi
                              ? 'bg-white/20'
                              : 'bg-black/15'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-4 w-4 rounded-full transition-transform ${
                            checked
                              ? theme.isDarkUi
                                ? 'translate-x-4 bg-neutral-950'
                                : 'translate-x-4 bg-white'
                              : 'translate-x-0.5 bg-white'
                          }`}
                        />
                      </button>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* ATMOSPHERE PANEL */}
          {activePanel === 'atmosphere' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Atmosphere</h2>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Date + Live clock */}
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="opacity-75">{liveClock.dateText}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAtmosphere((prev) => ({
                        ...prev,
                        live: true,
                        minutes: liveClock.minutes,
                        month: liveClock.month,
                      }))
                    }
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      atmosphere.live
                        ? 'bg-emerald-500/18 text-emerald-600 dark:text-emerald-400'
                        : 'border border-current/15 opacity-60 hover:opacity-100'
                    }`}
                  >
                    Live
                  </button>
                </div>
                <span className="font-mono text-sm font-semibold">
                  {formatMinutesHHMM(atmosphere.minutes)}
                </span>
              </div>

              {/* Solar presets */}
              <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    setAtmosphere((p) => ({
                      ...p,
                      live: false,
                      minutes: Math.round(solar.sunriseMinutes),
                    }))
                  }
                  className="flex flex-col items-center gap-1 rounded-xl border border-current/10 py-2 hover:bg-current/6"
                >
                  <Sunrise className="h-4 w-4 text-amber-500" />
                  <span className="font-mono opacity-75">{solar.sunriseText}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAtmosphere((p) => ({
                      ...p,
                      live: false,
                      minutes: Math.round(solar.noonMinutes),
                    }))
                  }
                  className="flex flex-col items-center gap-1 rounded-xl border border-current/10 py-2 hover:bg-current/6"
                >
                  <Sun className="h-4 w-4 text-amber-400" />
                  <span className="font-mono opacity-75">{solar.noonText}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAtmosphere((p) => ({
                      ...p,
                      live: false,
                      minutes: Math.round(solar.sunsetMinutes),
                    }))
                  }
                  className="flex flex-col items-center gap-1 rounded-xl border border-current/10 py-2 hover:bg-current/6"
                >
                  <Sunset className="h-4 w-4 text-orange-500" />
                  <span className="font-mono opacity-75">{solar.sunsetText}</span>
                </button>
              </div>

              {/* 24h solar scrubber */}
              <div>
                <input
                  type="range"
                  min={0}
                  max={1439}
                  value={Math.round(atmosphere.minutes)}
                  onChange={(e) =>
                    setAtmosphere((p) => ({
                      ...p,
                      live: false,
                      minutes: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-neutral-900 dark:accent-white"
                />
              </div>

              {/* Season Month */}
              <div className="space-y-2 border-t border-current/10 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="opacity-70">Season month</span>
                  <span className="font-semibold">
                    {MONTH_NAMES[atmosphere.month]}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      [3, Flower2, 'text-pink-500', 'Spring'],
                      [6, Trees, 'text-emerald-500', 'Summer'],
                      [9, Leaf, 'text-amber-600', 'Autumn'],
                      [11, Snowflake, 'text-sky-500', 'Winter'],
                    ] as const
                  ).map(([mIdx, Icon, colorCls, lbl]) => (
                    <button
                      key={lbl}
                      type="button"
                      title={lbl}
                      onClick={() =>
                        setAtmosphere((p) => ({ ...p, live: false, month: mIdx }))
                      }
                      className={`flex items-center justify-center rounded-xl border py-1.5 transition ${
                        Math.abs(atmosphere.month - mIdx) <= 1
                          ? 'border-current/35 bg-current/8'
                          : 'border-current/10 hover:bg-current/5'
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${colorCls}`} />
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={0}
                  max={11}
                  value={atmosphere.month}
                  onChange={(e) =>
                    setAtmosphere((p) => ({
                      ...p,
                      live: false,
                      month: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-neutral-900 dark:accent-white"
                />
              </div>

              {/* Weather Effects */}
              <div className="space-y-2 border-t border-current/10 pt-3">
                <div className="text-xs opacity-70">Weather</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['clear', Sun, 'Clear'],
                      ['rain', CloudRain, 'Rain'],
                      ['fog', CloudFog, 'Mist'],
                      ['snow', CloudSnow, 'Snow'],
                    ] as const
                  ).map(([wId, Icon, wLabel]) => (
                    <button
                      key={wId}
                      type="button"
                      title={wLabel}
                      onClick={() =>
                        setAtmosphere((p) => ({
                          ...p,
                          weather: wId as WeatherType,
                        }))
                      }
                      className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[10px] font-medium transition ${
                        atmosphere.weather === wId
                          ? 'border-current/45 bg-current/10'
                          : 'border-current/10 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{wLabel}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Footer daylight summary */}
              <div className="flex items-center justify-between border-t border-current/10 pt-2.5 text-xs opacity-75">
                <span className="font-mono">Daylight · {solar.daylightText}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAtmosphere({
                      live: true,
                      minutes: liveClock.minutes,
                      month: liveClock.month,
                      weather: 'clear',
                    })
                  }
                  className="rounded-lg p-1 hover:bg-current/10"
                  title="Reset atmosphere to live"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* SAVED MAPS PANEL */}
          {activePanel === 'saved' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Saved maps</h2>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveCurrentMap}
                className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  theme.isDarkUi
                    ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                    : 'bg-neutral-950 text-white hover:bg-neutral-800'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                <span>Add current map</span>
              </button>

              {savedMaps.length === 0 ? (
                <p className="py-6 text-center text-xs opacity-55">
                  No saved views yet. Capture this framing to reopen anytime.
                </p>
              ) : (
                <div className="space-y-2">
                  {savedMaps.map((m) => (
                    <div
                      key={m.id}
                      className="group overflow-hidden rounded-xl border border-current/12 transition hover:border-current/30"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenSavedMap(m)}
                        className="block w-full text-left"
                      >
                        {m.thumbnail && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.thumbnail}
                            alt={m.title}
                            className="h-24 w-full object-cover"
                          />
                        )}
                        <div className="flex items-center justify-between px-2.5 py-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold">
                              {m.cityName}
                            </div>
                            <div className="text-[10px] opacity-60">
                              {getTheme(m.theme).name} · {m.mode.toUpperCase()}
                            </div>
                          </div>
                        </div>
                      </button>
                      <div className="flex justify-end border-t border-current/8 px-2 py-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedMap(m.id)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] opacity-55 hover:bg-red-500/15 hover:text-red-500 hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ROUTES / GPX PANEL */}
          {activePanel === 'routes' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Routes &amp; GPX</h2>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".gpx,application/gpx+xml,text/xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadGpx(f);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-current/25 py-3 text-xs font-medium transition hover:border-current/55 hover:bg-current/5"
              >
                <Upload className="h-4 w-4" />
                <span>Import .GPX track file</span>
              </button>

              {activeRoute && (
                <div className="space-y-2.5 rounded-xl border border-current/12 bg-current/5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold">{activeRoute.name}</div>
                      <div className="mt-0.5 font-mono text-[11px] opacity-65">
                        {activeRoute.distanceKm} km · +{activeRoute.elevationGainM}m elev
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRoute(null);
                        setRoutePlaying(false);
                      }}
                      className="rounded p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                      title="Clear route"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Color swatches */}
                  <div className="flex items-center gap-1.5">
                    {ROUTE_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() =>
                          setActiveRoute((r) => (r ? { ...r, color: col } : null))
                        }
                        style={{ backgroundColor: col }}
                        className={`h-5 w-5 rounded-full transition ${
                          activeRoute.color === col
                            ? 'ring-2 ring-current ring-offset-2 ring-offset-transparent'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Playback button */}
                  <button
                    type="button"
                    onClick={() => {
                      if (routePlaying) {
                        setRoutePlaying(false);
                      } else {
                        if (routeProgress >= 0.99) setRouteProgress(0.02);
                        setRoutePlaying(true);
                      }
                    }}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold ${
                      theme.isDarkUi
                        ? 'bg-white text-neutral-950'
                        : 'bg-neutral-950 text-white'
                    }`}
                  >
                    {routePlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>Pause journey</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>Replay route journey</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div>
                <div className="mb-1.5 text-[10px] font-semibold tracking-wider uppercase opacity-50">
                  Featured city runs &amp; walks
                </div>
                <div className="space-y-1">
                  {SAMPLE_ROUTES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleLoadSampleRoute(r)}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                        activeRoute?.id === r.id
                          ? 'bg-current/10 font-semibold'
                          : 'hover:bg-current/6'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: r.color }}
                        />
                        <span className="truncate">{r.name}</span>
                      </span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] opacity-60">
                        {r.distanceKm} km
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* RIGHT VERTICAL CAMERA DOCK */}
      <aside
        className={`fixed right-4 top-4 z-20 flex flex-col items-center gap-0.5 rounded-2xl p-1.5 ${dockClass}`}
        aria-label="Camera controls"
      >
        <button
          type="button"
          onClick={toggle3D}
          aria-pressed={mode === '3d'}
          title={mode === '3d' ? 'Switch to 2D flat view' : 'Switch to 3D tilted view'}
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold transition ${
            mode === '3d'
              ? theme.isDarkUi
                ? 'bg-white/20 text-white'
                : 'bg-black/10 text-neutral-950'
              : 'opacity-65 hover:bg-current/8 hover:opacity-100'
          }`}
        >
          {mode === '3d' ? '3D' : '2D'}
        </button>

        <button
          type="button"
          onClick={() => void handleStartDeconstruct()}
          disabled={splitting}
          title="Exploded 6-layer stack"
          aria-label="Exploded 6-layer stack"
          className={dockBtn(Boolean(deconstructPlates))}
        >
          {splitting ? (
            <Loader2 className="h-[17px] w-[17px] animate-spin" />
          ) : (
            <Layers className="h-[17px] w-[17px]" strokeWidth={1.8} />
          )}
        </button>

        <button
          type="button"
          onClick={cyclePitch}
          title="Change viewing angle"
          aria-label="Change viewing angle"
          className="flex h-9 w-9 items-center justify-center rounded-xl font-mono text-[11px] font-semibold opacity-80 transition hover:bg-current/8 hover:opacity-100"
        >
          {displayPitch}°
        </button>

        <button
          type="button"
          onClick={returnToCity}
          title={`Return to ${cityName}`}
          aria-label="Return to city"
          className={dockBtn(false)}
        >
          <Crosshair className="h-[17px] w-[17px]" strokeWidth={1.8} />
        </button>

        <div className="my-1 h-px w-6 bg-current opacity-12" />

        <button
          type="button"
          onClick={() => mapRef.current?.rotateBy(-30)}
          title="Rotate left"
          aria-label="Rotate left"
          className={dockBtn(false)}
        >
          <RotateCcw className="h-[16px] w-[16px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => mapRef.current?.rotateBy(30)}
          title="Rotate right"
          aria-label="Rotate right"
          className={dockBtn(false)}
        >
          <RotateCw className="h-[16px] w-[16px]" strokeWidth={1.8} />
        </button>

        <div className="my-1 h-px w-6 bg-current opacity-12" />

        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          title="Zoom in"
          aria-label="Zoom in"
          className={dockBtn(false)}
        >
          <Plus className="h-[17px] w-[17px]" strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          title="Zoom out"
          aria-label="Zoom out"
          className={dockBtn(false)}
        >
          <Minus className="h-[17px] w-[17px]" strokeWidth={2} />
        </button>
      </aside>

      {/* BOTTOM-CENTER FLOATING LAYER ISOLATION & DECONSTRUCT BAR */}
      {!exportOpen && !areaPickerOpen && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 max-w-[calc(100vw-1.5rem)] -translate-x-1/2">
          <div
            className={`pointer-events-auto flex items-center gap-0.5 overflow-x-auto rounded-full p-1.5 text-xs ${dockClass}`}
          >
            <button
              type="button"
              onClick={() => setIsolatedLayer('all')}
              className={`shrink-0 rounded-full px-3 py-1.5 font-medium transition ${
                isolatedLayer === 'all'
                  ? theme.isDarkUi
                    ? 'bg-white/20 text-white'
                    : 'bg-black/10 text-neutral-950'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              All
            </button>

            {DECONSTRUCT_LAYERS.map((layer) => {
              const active = isolatedLayer === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() =>
                    setIsolatedLayer((cur) => (cur === layer.id ? 'all' : layer.id))
                  }
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium transition ${
                    active
                      ? theme.isDarkUi
                        ? 'bg-white/20 text-white'
                        : 'bg-black/10 text-neutral-950'
                      : 'opacity-75 hover:bg-current/6 hover:opacity-100'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: layer.dotColor }}
                  />
                  <span>{layer.shortName}</span>
                </button>
              );
            })}

            <button
              type="button"
              disabled={splitting}
              onClick={() => void handleStartDeconstruct(undefined, undefined, null)}
              className={`ml-1 inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition ${
                theme.isDarkUi
                  ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                  : 'bg-neutral-950 text-white hover:bg-neutral-800'
              }`}
            >
              {splitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{splitProgressText}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Deconstruct</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* CITY SEARCH MODAL */}
      <CitySearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={handleSelectCity}
        isDark={theme.isDarkUi}
      />

      {/* SHARE MODAL */}
      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        getCanvas={() => mapRef.current?.getCanvasElement() ?? null}
        citySlug={citySlug}
        cityName={cityName}
        country={country}
        themeId={themeId}
        lat={camera.lat}
        lng={camera.lng}
        shareUrl={shareUrl}
      />

      {/* INTERACTIVE MAP AREA BOX-SELECTION OVERLAY FOR 6 LAYERS */}
      {areaPickerOpen && (
        <AreaCropOverlay
          applying={splitting}
          progressText={splitProgressText}
          onCancel={handleCancelAreaPicker}
          onApply={(rect) => void handleApplyAreaCrop(rect)}
        />
      )}

      {/* EXPORT / FRAME & POSTER OVERLAY */}
      {exportOpen && (
        <ExportStudioOverlay
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          camera={mapRef.current?.getCamera() ?? camera}
          themeId={themeId}
          customColors={themeColorOverrides[themeId]}
          mode={mode}
          layers={layers}
          atmosphere={atmosphere}
          timezone={timezone}
          route={activeRoute}
          shareUrl={shareUrl}
          initialHolidayFrame={exportInitHoliday?.frame ?? 'none'}
          initialHolidayGreeting={
            exportInitHoliday?.greeting ?? 'Merry Christmas 2026'
          }
          autoOpenHolidayMenu={exportInitHoliday?.autoOpen ?? false}
          onClose={() => {
            setExportOpen(false);
            setExportInitHoliday(null);
          }}
          onOpenDeconstruct={() => void handleStartDeconstruct(undefined, undefined, null)}
        />
      )}

      {/* INTERACTIVE 6-LAYER 3D DECONSTRUCT STUDIO (hidden while picking custom Area on live map) */}
      {deconstructPlates && !areaPickerOpen && (
        <DeconstructView
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          themeId={themeId}
          themeColorOverrides={themeColorOverrides}
          lat={camera.lat}
          lng={camera.lng}
          shareUrl={shareUrl}
          plates={deconstructPlates}
          reloading={splitting}
          onChangeTheme={(nextTheme) =>
            void handleStartDeconstruct(
              nextTheme,
              themeColorOverrides[nextTheme] ?? null,
              customDeconstructBbox ?? null
            )
          }
          onChangeThemeColors={handleChangeThemeColors}
          onOpenAreaPicker={handleOpenAreaPicker}
          onSwitchToFlatExport={(opts) => {
            setDeconstructPlates(null);
            setExportInitHoliday({
              frame:
                opts?.holidayFrame && opts.holidayFrame !== 'none'
                  ? opts.holidayFrame
                  : 'pure-gold',
              greeting: opts?.holidayGreeting || 'Merry Christmas 2026',
              autoOpen: true,
            });
            setExportOpen(true);
          }}
          onClose={() => {
            setDeconstructPlates(null);
            setCustomDeconstructBbox(undefined);
          }}
        />
      )}
    </div>
  );
}
