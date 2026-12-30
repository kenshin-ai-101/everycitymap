/**
 * [INPUT]: 依赖 MapCanvas/DeconstructView/ExportStudioOverlay/ShareModal/AreaCropOverlay/CitySearchModal/ThematicPanel/ThematicInsightCard/ThemeContactSheetModal/ThemeJsonModal 子组件，依赖 @/lib/thematic 的统计、罗盘海报与 GHSL 年份归一化，依赖 @/lib 的 themes/customThemeJson/atmosphere/artworkz/gpx/exportEngine/reverseGeocode，依赖 ./I18nProvider 的 useI18n
 * [OUTPUT]: 对外提供 StudioWorkspace 组件；依赖 @/lib/sectionAxes 的 SECTION_AXES 生成按轴拆解进度
 * [POS]: components 的 Studio 编排中枢：持有城市/相机/主题/图层/氛围、潮汐时段与剖面切分轴状态；GHSL 年份播放和城市边界请求按身份同步
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  CloudFog,
  CloudRain,
  CloudSnow,
  Code2,
  Crosshair,
  Download,
  Flower2,
  FolderHeart,
  Grid2X2,
  Layers,
  Leaf,
  Loader2,
  LocateFixed,
  MapPin,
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
  Shuffle,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Telescope,
  Trash2,
  TreePine,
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
import { ThemeContactSheetModal } from './ThemeContactSheetModal';
import { ThemeJsonModal } from './ThemeJsonModal';
import { decodeThemeColorsParam } from '@/lib/customThemeJson';
import { SECTION_AXES, SECTION_AXIS_MIN_ZOOM } from '@/lib/sectionAxes';
import { AreaCropOverlay, type ScreenSelectionRect } from './AreaCropOverlay';
import { useI18n } from './I18nProvider';
import { LanguageSwitcher } from './LanguageSwitcher';
import { THEMATIC_ICONS, ThematicPanel } from './ThematicPanel';
import type { CityBoundaryGeometry, CityBoundaryResponse } from '@/lib/cityBoundary';
import { ThematicInsightCard } from './ThematicInsightCard';
import {
  DEFAULT_THEMATIC_STATE,
  THEMATIC_IDS,
  type FoodStats,
  type PublicLifeStats,
  type OrientationStats,
  type ThematicId,
  type ThematicState,
} from '@/lib/thematic';
import {
  FOOD_AUTO_ZOOM,
  FOOD_MIN_ZOOM,
  FOOD_SOURCE_ID,
  FOOD_SOURCE_LAYER,
  summarizeFood,
} from '@/lib/thematic/food';
import {
  PUBLIC_LIFE_AUTO_ZOOM,
  PUBLIC_LIFE_MIN_ZOOM,
  PUBLIC_LIFE_SOURCE_ID,
  PUBLIC_LIFE_SOURCE_LAYER,
  summarizePublicLife,
} from '@/lib/thematic/publicLife';
import {
  COMPASS_ROAD_CLASSES,
  computeOrientation,
  renderCompassPosterBlob,
} from '@/lib/thematic/compass';
import { normalizeCityGrowthYear } from '@/lib/thematic/storyLayers';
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
  formatCityDate,
  formatMinutesHHMM,
  getCityClock,
} from '@/lib/atmosphere';
import {
  decodeArtworkz,
  encodeArtworkz,
  loadSavedMaps,
  persistSavedMaps,
} from '@/lib/artworkz';
import { parseGpxXml, SAMPLE_ROUTES } from '@/lib/gpx';
import {
  captureDeconstructPlates,
  formatCoordinates,
  triggerBlobDownload,
} from '@/lib/exportEngine';
import { captureGrowthFilm, type GrowthFilm } from '@/lib/growthFilm';
import {
  haversineKm,
  reverseGeocodeCoords,
  type ResolvedLocationInfo,
} from '@/lib/reverseGeocode';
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
  SectionAxisId,
} from '@/lib/types';

function cityFocusBounds(lng: number, lat: number): BBox {
  const latPad = 0.25;
  const lngPad = Math.min(0.9, latPad / Math.max(Math.cos((lat * Math.PI) / 180), 0.15));
  return [
    Math.max(-180, lng - lngPad),
    Math.max(-85, lat - latPad),
    Math.min(180, lng + lngPad),
    Math.min(85, lat + latPad),
  ];
}

type LeftPanelId =
  | null
  | 'theme'
  | 'layers'
  | 'atmosphere'
  | 'saved'
  | 'routes'
  | 'stories';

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
  const [cityBbox, setCityBbox] = useState<BBox>(
    curated?.bbox ?? cityFocusBounds(defaultLng, defaultLat)
  );
  const [themeId, setThemeId] = useState<ThemeId>(initialTheme);
  const [themeColorOverrides, setThemeColorOverrides] = useState<ThemeColorOverrides>({});
  const [activeStudioColorSlot, setActiveStudioColorSlot] = useState<0 | 1 | 2>(0);
  const [expandedColorThemeId, setExpandedColorThemeId] = useState<ThemeId | null>(null);
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [themeJsonOpen, setThemeJsonOpen] = useState(false);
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

  // 专题层（城市故事）：选择状态 + 在地图 idle 时刷新的统计
  const [thematic, setThematic] = useState<ThematicState>(DEFAULT_THEMATIC_STATE);
  const growthPlaybackTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopGrowthPlayback = useCallback(() => {
    if (growthPlaybackTimerRef.current) clearInterval(growthPlaybackTimerRef.current);
    growthPlaybackTimerRef.current = null;
  }, []);
  useEffect(() => () => stopGrowthPlayback(), [stopGrowthPlayback]);
  const [cityBoundaryResult, setCityBoundaryResult] = useState<{
    requestKey: string;
    geometry: CityBoundaryGeometry | null;
    status: 'ready' | 'error';
  } | null>(null);
  const [foodStats, setFoodStats] = useState<FoodStats | null>(null);
  const [publicLifeStats, setPublicLifeStats] = useState<PublicLifeStats | null>(null);
  const [orientation, setOrientation] = useState<OrientationStats | null>(null);
  const [mapZoom, setMapZoom] = useState(14);
  const [downloadingCompass, setDownloadingCompass] = useState(false);
  // Default to crisp editorial daylight (13:00) so maps never open under a dim night tint;
  // users can enable live astronomical time anytime from the Atmosphere panel.
  const [atmosphere, setAtmosphere] = useState<AtmosphereState>({
    live: false,
    minutes: 780,
    month: initClock.month,
    weather: 'clear',
  });

  const boundaryRequestKey = thematic.id === 'cityGrowth'
    ? JSON.stringify([citySlug, cityName, country])
    : null;
  const currentBoundary = boundaryRequestKey && cityBoundaryResult?.requestKey === boundaryRequestKey
    ? cityBoundaryResult
    : null;
  const cityBoundary = currentBoundary?.status === 'ready' ? currentBoundary.geometry : null;
  const cityBoundaryStatus = boundaryRequestKey
    ? currentBoundary?.status ?? 'loading'
    : 'idle';

  useEffect(() => {
    if (!boundaryRequestKey) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ slug: citySlug, name: cityName, country });
    fetch(`/api/city-boundary?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Boundary lookup failed');
        return (await response.json()) as CityBoundaryResponse;
      })
      .then((boundary) => {
        if (controller.signal.aborted) return;
        setCityBoundaryResult({
          requestKey: boundaryRequestKey,
          geometry: boundary.geometry,
          status: 'ready',
        });
      })
      .catch((error: unknown) => {
        if ((error as { name?: string })?.name === 'AbortError') return;
        setCityBoundaryResult({
          requestKey: boundaryRequestKey,
          geometry: null,
          status: 'error',
        });
      });

    return () => controller.abort();
  }, [boundaryRequestKey, citySlug, cityName, country]);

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

  // Map Click Location Pin & Automatic Coordinate-Driven City Resolution
  const [pinnedLocation, setPinnedLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [pinnedInfo, setPinnedInfo] = useState<ResolvedLocationInfo | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const lastResolvedCoordsRef = useRef<{ lat: number; lng: number }>({
    lat: defaultLat,
    lng: defaultLng,
  });
  const panGeocodeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const geocodeAbortRef = useRef<AbortController | null>(null);

  // Saved Maps
  const [savedMaps, setSavedMaps] = useState<SavedMap[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // GPX Route state
  const [activeRoute, setActiveRoute] = useState<GpxRoute | null>(null);
  const [routePlaying, setRoutePlaying] = useState(false);
  const [routeProgress, setRouteProgress] = useState(1);

  // City-section deconstruct + interactive area box-selection state
  const [splitting, setSplitting] = useState(false);
  const [splitProgressText, setSplitProgressText] = useState('');
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);
  const [sectionAxis, setSectionAxis] = useState<SectionAxisId>('vertical');
  const [customDeconstructBbox, setCustomDeconstructBbox] = useState<BBox | undefined>(
    undefined
  );
  const [deconstructPlates, setDeconstructPlates] = useState<DeconstructPlate[] | null>(
    null
  );
  const [growthFilm, setGrowthFilm] = useState<GrowthFilm | null>(null);
  const growthFilmReqIdRef = useRef(0);
  const growthFilmKeyRef = useRef<string | null>(null);
  const savedPitchBeforeAreaRef = useRef<number | null>(null);
  const colorRebuildTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mapRef = useRef<MapCanvasHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const { locale, m, fmt, localeOption } = useI18n();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  // Load saved maps & decode #artworkz hash on mount
  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      setSavedMaps(loadSavedMaps());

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
          if (decoded.camera) {
            setCamera(decoded.camera);
            setTimeout(() => mapRef.current?.jumpTo(decoded.camera!), 80);
          }
        }
      }
      if (typeof window !== 'undefined' && window.location.search) {
        const sp = new URLSearchParams(window.location.search);
        const cc = decodeThemeColorsParam(sp.get('cc'));
        if (cc) {
          const targetTheme = (sp.get('theme') as ThemeId | null) ?? initialTheme;
          setThemeColorOverrides((prev) => ({ ...prev, [targetTheme]: cc }));
        }
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [initialTheme]);

  // Auto-open Deconstruct if ?deconstruct=1 was passed
  const autoDeconstructRan = useRef(false);
  const handleStartDeconstruct = useCallback(
    async (
      overrideTheme?: ThemeId,
      overrideColors?: ThemeColorTriplet | null,
      overrideBbox?: BBox | null,
      overrideAxis?: SectionAxisId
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
      if (overrideTheme) setThemeId(overrideTheme);
      if (overrideBbox !== undefined) {
        setCustomDeconstructBbox(overrideBbox ?? undefined);
      }
      setActivePanel(null);
      setExportOpen(false);
      setSplitting(true);
      setSplitProgressText(m.studio.splittingLayers);
      try {
        const cam = mapRef.current?.getCamera() ?? camera;
        const vp = mapRef.current?.getViewportSize() ?? { width: 1440, height: 900 };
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
        // 生长胶片与图板地理取景严格对齐：仅取景变化时重抓，纯换主题/调色直接复用；竞态锁防旧请求回写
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
        if (SECTION_AXIS_MIN_ZOOM[targetAxis] !== undefined) showToast(m.deconstruct.axisHeightsHint);
      } catch {
        showToast(m.studio.toastSplitFailed);
      } finally {
        setSplitting(false);
      }
    },
    [splitting, sectionAxis, camera, themeId, themeColorOverrides, customDeconstructBbox, cityBbox, showToast, m, fmt]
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
    // Flatten pitch to top-down 0° during region box-selection so the box matches the section projection 1:1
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
        showToast(m.studio.toastAreaFailed);
        return;
      }
      await handleStartDeconstruct(themeId, themeColorOverrides[themeId], bbox);
      if (savedPitchBeforeAreaRef.current !== null && mode === '3d') {
        mapRef.current?.jumpTo({ pitch: savedPitchBeforeAreaRef.current });
      }
      savedPitchBeforeAreaRef.current = null;
    },
    [handleStartDeconstruct, themeId, themeColorOverrides, mode, showToast, m]
  );

  const handleMapReady = useCallback(() => {
    if (initialQuery?.deconstruct === '1' && !autoDeconstructRan.current) {
      autoDeconstructRan.current = true;
      setTimeout(() => void handleStartDeconstruct(), 600);
    }
  }, [initialQuery?.deconstruct, handleStartDeconstruct]);

  /* ----------------------------------------------------------------------
   * 专题统计：只读取已加载瓦片，在地图静止时计算；罗盘不改样式，
   * 不会触发 idle，所以切换到罗盘时立即计算一次
   * -------------------------------------------------------------------- */
  const refreshThematicStats = useCallback((id: ThematicId) => {
    const map = mapRef.current;
    if (!map) return;
    setMapZoom(map.getZoom());
    const bounds = map.getVisibleBounds();
    if (!bounds) return;
    if (id === 'food') {
      const seen = new Set<string>();
      const points: Array<{ cuisine?: string; group?: string; tagged?: number }> = [];
      for (const f of map.querySourceFeatures(FOOD_SOURCE_ID, FOOD_SOURCE_LAYER)) {
        if (f.geometry.type !== 'Point') continue;
        const [x, y] = f.geometry.coordinates;
        if (x < bounds.west || x > bounds.east || y < bounds.south || y > bounds.north) continue;
        const key = `${x.toFixed(6)},${y.toFixed(6)},${f.properties?.cuisine ?? ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        points.push(f.properties as { cuisine?: string; group?: string; tagged?: number });
      }
      setFoodStats(summarizeFood(points));
    } else if (id === 'publicLife') {
      const seen = new Set<string>();
      const features: Array<{ group?: string }> = [];
      for (const feature of map.querySourceFeatures(PUBLIC_LIFE_SOURCE_ID, PUBLIC_LIFE_SOURCE_LAYER)) {
        if (feature.geometry.type !== 'Point') continue;
        const [x, y] = feature.geometry.coordinates;
        if (x < bounds.west || x > bounds.east || y < bounds.south || y > bounds.north) continue;
        const group = feature.properties?.group as string | undefined;
        const key = `${x.toFixed(6)},${y.toFixed(6)},${group ?? ''}`;
        if (seen.has(key)) continue;
        seen.add(key);
        features.push({ group });
      }
      setPublicLifeStats(summarizePublicLife(features));
    } else if (id === 'compass') {
      const roads = map.querySourceFeatures('openmaptiles', 'transportation', [
        'in',
        ['get', 'class'],
        ['literal', [...COMPASS_ROAD_CLASSES]],
      ]);
      setOrientation(computeOrientation(roads, bounds));
    }
  }, []);

  // 打开导出时若有定位钉，把实时地图移到钉位：取景框中心 = 预览中心 = 成品中心
  useEffect(() => {
    if (!exportOpen || !pinnedLocation) return;
    mapRef.current?.flyTo({ lat: pinnedLocation.lat, lng: pinnedLocation.lng }, 500);
  }, [exportOpen, pinnedLocation]);

  const handleMapIdle = useCallback(() => {
    if (thematic.id === 'food' || thematic.id === 'publicLife' || thematic.id === 'compass') {
      refreshThematicStats(thematic.id);
    } else if (thematic.id === 'terrain') {
      setMapZoom(mapRef.current?.getZoom() ?? 14);
    }
  }, [thematic.id, refreshThematicStats]);

  /** 饮食数据只在街区尺度存在：视角过远时平滑放大，用户无需理解“缩放级别” */
  const zoomToFoodView = useCallback(
    (withToast: boolean) => {
      const map = mapRef.current;
      if (!map || map.getZoom() >= FOOD_MIN_ZOOM) return;
      map.flyTo({ zoom: FOOD_AUTO_ZOOM }, 1100);
      if (withToast) showToast(m.thematic.foodAutoZoomToast);
    },
    [showToast, m]
  );

  const zoomToPublicLifeView = useCallback(
    (withToast: boolean) => {
      const map = mapRef.current;
      if (!map || map.getZoom() >= PUBLIC_LIFE_MIN_ZOOM) return;
      map.flyTo({ zoom: PUBLIC_LIFE_AUTO_ZOOM }, 1100);
      if (withToast) showToast(m.thematic.publicLifeAutoZoomToast);
    },
    [showToast, m]
  );

  const handleThematicChange = useCallback(
    (next: ThematicState) => {
      const enteringGrowth = next.id === 'cityGrowth' && thematic.id !== 'cityGrowth';
      stopGrowthPlayback();
      if (next.id !== thematic.id) {
        setFoodStats(null);
        setPublicLifeStats(null);
        setOrientation(null);
      }
      setThematic(enteringGrowth ? { ...next, cityGrowthYear: 1975 } : next);
      if (next.id !== 'none') setIsolatedLayer('all');
      if (next.id === 'compass') refreshThematicStats('compass');
      if (next.id === 'food' && thematic.id !== 'food') zoomToFoodView(true);
      if (next.id === 'publicLife' && thematic.id !== 'publicLife') zoomToPublicLifeView(true);

      if (enteringGrowth) {
        let year = 1975;
        growthPlaybackTimerRef.current = setInterval(() => {
          year += 1;
          setThematic((current) =>
            current.id === 'cityGrowth'
              ? { ...current, cityGrowthYear: normalizeCityGrowthYear(year) }
              : current
          );
          if (year >= 2020) stopGrowthPlayback();
        }, 650);
      }
    },
    [thematic.id, refreshThematicStats, zoomToFoodView, zoomToPublicLifeView, stopGrowthPlayback]
  );

  const handleCityGrowthYearChange = useCallback((year: number) => {
    stopGrowthPlayback();
    setThematic((current) =>
      current.id === 'cityGrowth'
        ? { ...current, cityGrowthYear: normalizeCityGrowthYear(year) }
        : current
    );
  }, [stopGrowthPlayback]);

  const handleDownloadCompass = async () => {
    if (!orientation) return;
    setDownloadingCompass(true);
    try {
      const [cBase, , cAccent] = getEffectiveThemeColors(themeId, themeColorOverrides[themeId]);
      const blob = await renderCompassPosterBlob({
        stats: orientation,
        cityName,
        coordinates: formatCoordinates(camera.lat, camera.lng),
        background: cBase,
        ink: theme.palette.labelPlace,
        accent: cAccent,
      });
      if (blob) {
        triggerBlobDownload(blob, `everycitymap-${citySlug}-street-compass.png`);
        showToast(m.thematic.compassDownloaded);
      }
    } finally {
      setDownloadingCompass(false);
    }
  };

  // Keep live city clock ticking every 30s when atmosphere.live === true
  useEffect(() => {
    return () => {
      if (panGeocodeTimerRef.current) clearTimeout(panGeocodeTimerRef.current);
      geocodeAbortRef.current?.abort();
    };
  }, []);

  const applyResolvedCity = useCallback((info: ResolvedLocationInfo) => {
    setCityName(info.cityName);
    setCountry(info.country);
    setCitySlug(info.slug);
    setTimezone(info.timezone);
    const curated = getCityBySlug(info.slug);
    setCityBbox(curated?.bbox ?? cityFocusBounds(info.lng, info.lat));
    lastResolvedCoordsRef.current = { lat: info.lat, lng: info.lng };
  }, []);

  // Clicking any point on the live map drops a location pin, fetches city brief, and syncs all city text!
  const handleMapClick = useCallback(
    async (coords: { lat: number; lng: number }) => {
      if (areaPickerOpen || exportOpen || deconstructPlates) return;
      if (panGeocodeTimerRef.current) clearTimeout(panGeocodeTimerRef.current);
      geocodeAbortRef.current?.abort();
      const controller = new AbortController();
      geocodeAbortRef.current = controller;

      setPinnedLocation(coords);
      setPinLoading(true);
      setPinnedInfo(null);

      try {
        const info = await reverseGeocodeCoords(coords.lat, coords.lng, {
          lang: locale,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setPinnedInfo(info);
        applyResolvedCity(info);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setPinLoading(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setPinLoading(false);
        }
      }
    },
    [areaPickerOpen, exportOpen, deconstructPlates, applyResolvedCity, locale]
  );

  // When UI language changes while a location pin is active, refresh the city card in the new language
  const lastLocaleForPinRef = useRef(locale);
  useEffect(() => {
    if (lastLocaleForPinRef.current === locale) return;
    lastLocaleForPinRef.current = locale;
    if (!pinnedLocation) return;
    const controller = new AbortController();
    void reverseGeocodeCoords(pinnedLocation.lat, pinnedLocation.lng, {
      lang: locale,
      signal: controller.signal,
    })
      .then((info) => {
        if (controller.signal.aborted) return;
        setPinnedInfo(info);
        applyResolvedCity(info);
      })
      .catch(() => {
        // ignore abort
      })
      .finally(() => {
        if (!controller.signal.aborted) setPinLoading(false);
      });
    return () => controller.abort();
  }, [locale, pinnedLocation, applyResolvedCity]);

  // Automatically sync city name & metadata when user pans/drags map to a new city coordinate
  const handleCameraChange = useCallback(
    (nextCam: CameraState) => {
      setCamera(nextCam);
      // moveend 即同步缩放：专题卡片（如饮食版图的“放大到街区视角”）无需等瓦片加载完的 idle
      setMapZoom(nextCam.zoom);
      if (areaPickerOpen) return;

      const distKm = haversineKm(
        nextCam.lat,
        nextCam.lng,
        lastResolvedCoordsRef.current.lat,
        lastResolvedCoordsRef.current.lng
      );
      // Only re-query reverse geocode when map center moves > 12 km from last resolved city
      if (distKm < 12) return;

      if (panGeocodeTimerRef.current) clearTimeout(panGeocodeTimerRef.current);
      panGeocodeTimerRef.current = setTimeout(() => {
        geocodeAbortRef.current?.abort();
        const controller = new AbortController();
        geocodeAbortRef.current = controller;

        void reverseGeocodeCoords(nextCam.lat, nextCam.lng, {
          lang: locale,
          signal: controller.signal,
        })
          .then((info) => {
            if (controller.signal.aborted) return;
            applyResolvedCity(info);
          })
          .catch(() => {
            // ignore abort/network error during pan
          });
      }, 480);
    },
    [areaPickerOpen, applyResolvedCity, locale]
  );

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
      customColors: themeColorOverrides[themeId],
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
      themeColorOverrides,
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
    setCityBbox(nextBbox ?? cityFocusBounds(place.lng, place.lat));
    setCustomDeconstructBbox(undefined);
    setPinnedLocation(null);
    setPinnedInfo(null);
    lastResolvedCoordsRef.current = { lat: nextCam.lat, lng: nextCam.lng };
    setCamera(nextCam);
    if (nextBbox) {
      mapRef.current?.fitBbox(nextBbox, mode === '3d' ? 35 : 0, 1300);
    } else {
      mapRef.current?.flyTo(nextCam, 1400);
    }
    showToast(fmt(m.studio.toastExploring, { name: place.name }));
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      showToast(m.studio.toastLocationUnsupported);
      return;
    }
    showToast(m.studio.toastLocating);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCityName(m.studio.yourLocation);
        setCountry(m.studio.currentGps);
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
        showToast(m.studio.toastLocationDenied);
      },
      { timeout: 8000 }
    );
  };

  const handleSaveCurrentMap = () => {
    const liveCam = mapRef.current?.getCamera() ?? camera;
    const savedCam: CameraState = pinnedLocation
      ? { ...liveCam, lat: pinnedLocation.lat, lng: pinnedLocation.lng }
      : liveCam;
    const thumb = mapRef.current?.captureThumbnail();
    const normKey = (slug: string, name: string) =>
      (slug || name)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-');
    const targetKey = normKey(citySlug, cityName);
    const existingIdx = savedMaps.findIndex(
      (sm) => normKey(sm.citySlug, sm.cityName) === targetKey
    );

    const item: SavedMap = {
      id: existingIdx >= 0 ? savedMaps[existingIdx].id : `map-${Date.now()}`,
      title: `${cityName} · ${m.themes[themeId].name}`,
      citySlug,
      cityName,
      country,
      theme: themeId,
      mode,
      camera: savedCam,
      layers,
      atmosphere,
      thumbnail: thumb,
      savedAt: new Date().toISOString(),
    };

    // Deduplicate by city: replace existing entry for this city and move to top (only keep 1 per city!)
    const filtered = savedMaps.filter(
      (sm) => normKey(sm.citySlug, sm.cityName) !== targetKey
    );
    const next = [item, ...filtered];
    setSavedMaps(next);
    persistSavedMaps(next);
    showToast(
      existingIdx >= 0
        ? fmt(m.studio.toastUpdatedSaved, { city: cityName })
        : fmt(m.studio.toastSaved, { title: item.title })
    );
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
    setPinnedLocation(null);
    setPinnedInfo(null);
    lastResolvedCoordsRef.current = { lat: item.camera.lat, lng: item.camera.lng };
    const matched = getCityBySlug(item.citySlug);
    setCityBbox(matched?.bbox ?? cityFocusBounds(item.camera.lng, item.camera.lat));
    mapRef.current?.flyTo(item.camera, 1100);
    setActivePanel(null);
  };

  const handleDeleteSavedMap = (id: string) => {
    const next = savedMaps.filter((sm) => sm.id !== id);
    setSavedMaps(next);
    persistSavedMaps(next);
  };

  const handleUploadGpx = async (file: File) => {
    const text = await file.text();
    const parsed = parseGpxXml(text, file.name.replace(/\.gpx$/i, ''));
    if (!parsed) {
      showToast(m.studio.toastInvalidGpx);
      return;
    }
    setActiveRoute(parsed);
    setRouteProgress(1);
    setRoutePlaying(false);
    mapRef.current?.fitRoute(parsed);
    showToast(fmt(m.studio.toastLoadedRoute, { name: parsed.name, km: parsed.distanceKm }));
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
        setCityBbox(c.bbox);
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
        cityBounds={cityBbox}
        citySlug={citySlug}
        cityBoundary={cityBoundary}
        themeId={themeId}
        customColors={themeColorOverrides[themeId]}
        mode={mode}
        layers={layers}
        isolatedLayer={isolatedLayer}
        thematic={thematic}
        atmosphere={atmosphere}
        timezone={timezone}
        route={activeRoute}
        routeProgress={routeProgress}
        pinnedLocation={pinnedLocation}
        onCameraChange={handleCameraChange}
        onMapClick={(coords) => void handleMapClick(coords)}
        onMapReady={handleMapReady}
        onMapIdle={handleMapIdle}
      />

      {/* Live Coordinate-Synced City Indicator Pill (top-center, hidden during Export/Area framing) */}
      {!exportOpen && !areaPickerOpen && !deconstructPlates && (
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          title={m.studio.cityPillTooltip}
          className={`fixed left-1/2 top-4 z-20 inline-flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs transition hover:scale-[1.01] ${dockClass}`}
        >
          <MapPin className="h-3.5 w-3.5 shrink-0 opacity-75" />
          <span className="font-semibold">{cityName}</span>
          {country && (
            <>
              <span className="opacity-35">·</span>
              <span className="opacity-70">{country}</span>
            </>
          )}
          <span className="hidden opacity-35 sm:inline">·</span>
          <span className="hidden font-mono text-[10px] opacity-60 sm:inline">
            {formatCoordinates(
              pinnedLocation ? pinnedLocation.lat : camera.lat,
              pinnedLocation ? pinnedLocation.lng : camera.lng
            )}
          </span>
        </button>
      )}

      {/* Pinned Location / City Brief Card (appears on clicking any point on the map!) */}
      {pinnedLocation && !exportOpen && !areaPickerOpen && !deconstructPlates && (
        <div
          role="region"
          aria-label={m.studio.selectedLocationAria}
          className={`fixed top-4 z-20 w-[288px] rounded-2xl p-4 transition-all ${panelClass} ${
            activePanel ? 'left-[358px]' : 'left-[68px]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  theme.isDarkUi
                    ? 'bg-white/12 text-white'
                    : 'bg-neutral-100 text-neutral-900'
                }`}
              >
                <MapPin className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold leading-tight">
                  {pinLoading ? m.studio.selectedPoint : pinnedInfo?.cityName ?? cityName}
                </h3>
                <p className="mt-0.5 truncate text-[11px] opacity-65">
                  {pinLoading
                    ? m.studio.selectedLocation
                    : [
                        pinnedInfo?.nativeName,
                        pinnedInfo?.district,
                        pinnedInfo?.region,
                        pinnedInfo?.country ?? country,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setPinnedLocation(null);
                setPinnedInfo(null);
              }}
              aria-label={m.studio.clearPinAria}
              className="rounded-lg p-1 opacity-60 transition hover:bg-current/10 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 border-t border-current/10 pt-3">
            {pinLoading ? (
              <div className="flex items-center gap-2 text-xs opacity-70">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{m.studio.findingLocation}</span>
              </div>
            ) : (
              <div className="space-y-2">
                {pinnedInfo?.tagline && (
                  <div className="inline-flex items-center gap-1 rounded-full bg-current/8 px-2 py-0.5 text-[10px] font-semibold">
                    <Sparkles className="h-2.5 w-2.5" />
                    <span>{pinnedInfo.tagline}</span>
                  </div>
                )}
                <p className="m-0 text-xs leading-relaxed opacity-85">
                  {pinnedInfo?.summary}
                </p>
              </div>
            )}

            <div className="mt-2.5 font-mono text-[11px] font-medium opacity-80">
              {formatCoordinates(pinnedLocation.lat, pinnedLocation.lng)}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-current/8 pt-2.5">
              <span className="text-[10px] opacity-55">OpenStreetMap</span>
              <button
                type="button"
                onClick={handleSaveCurrentMap}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  theme.isDarkUi
                    ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                    : 'bg-neutral-950 text-white hover:bg-neutral-800'
                }`}
              >
                <Bookmark className="h-3 w-3" />
                <span>{m.studio.addToSaved}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 专题图例与统计（城市故事） */}
      {!exportOpen && !areaPickerOpen && !deconstructPlates && (
        <ThematicInsightCard
          thematic={thematic}
          citySlug={citySlug}
          cityBoundaryStatus={cityBoundaryStatus}
          food={foodStats}
          publicLife={publicLifeStats}
          orientation={orientation}
          zoom={mapZoom}
          panelClass={panelClass}
          accent={getEffectiveThemeColors(themeId, themeColorOverrides[themeId])[2]}
          isDark={theme.isDarkUi}
          onDownloadCompass={() => void handleDownloadCompass()}
          downloadingCompass={downloadingCompass}
          onZoomToFood={() => zoomToFoodView(false)}
          onZoomToPublicLife={() => zoomToPublicLifeView(false)}
        />
      )}

      {/* Toast feedback pill */}
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-50 -translate-x-1/2 rounded-full bg-neutral-950/90 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* LEFT VERTICAL TOOL DOCK */}
      <aside
        className={`fixed left-4 top-4 z-20 flex flex-col items-center gap-0.5 rounded-2xl p-1.5 ${dockClass}`}
        aria-label={m.studio.toolsAria}
      >
        <Link
          href="/"
          title={m.studio.homeTooltip}
          aria-label={m.studio.homeTooltip}
          className={dockBtn(false)}
        >
          <BrandIcon size={20} />
        </Link>

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          title={m.studio.searchTooltip}
          aria-label={m.studio.searchTooltip}
          className={dockBtn(searchOpen)}
        >
          <Search className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'routes' ? null : 'routes'))
          }
          title={m.studio.routesTooltip}
          aria-label={m.studio.routesTooltip}
          className={dockBtn(activePanel === 'routes' || Boolean(activeRoute))}
        >
          <Route className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={handleLocateMe}
          title={m.studio.locateTooltip}
          aria-label={m.studio.locateTooltip}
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
          title={fmt(m.studio.themeTooltip, { theme: m.themes[themeId].name })}
          aria-label={m.studio.themeTitle}
          className={dockBtn(activePanel === 'theme')}
        >
          <Palette className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'layers' ? null : 'layers'))
          }
          title={m.studio.layersTooltip}
          aria-label={m.studio.layersTitle}
          className={dockBtn(activePanel === 'layers')}
        >
          <Layers className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'atmosphere' ? null : 'atmosphere'))
          }
          title={fmt(m.studio.atmosphereTooltip, { time: formatMinutesHHMM(atmosphere.minutes) })}
          aria-label={m.studio.atmosphereTitle}
          className={dockBtn(activePanel === 'atmosphere')}
        >
          <Sun className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => setActivePanel((p) => (p === 'stories' ? null : 'stories'))}
          title={m.thematic.tooltip}
          aria-label={m.thematic.title}
          data-testid="thematic-dock-button"
          className={dockBtn(activePanel === 'stories' || thematic.id !== 'none')}
        >
          <Telescope className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <div className="my-1 h-px w-6 bg-current opacity-12" />

        <button
          type="button"
          onClick={() =>
            setActivePanel((p) => (p === 'saved' ? null : 'saved'))
          }
          title={m.studio.savedTooltip}
          aria-label={m.studio.savedTooltip}
          className={dockBtn(activePanel === 'saved')}
        >
          <FolderHeart className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => {
            setActivePanel(null);
            setShareOpen(true);
          }}
          title={m.studio.shareTooltip}
          aria-label={m.common.share}
          className={dockBtn(shareOpen)}
        >
          <Share2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </button>

        {/* Holiday Card Frame shortcut (1:1 aligned to everycitymap.com left rail!) */}
        <button
          type="button"
          onClick={() => {
            setActivePanel(null);
            setExportInitHoliday({
              frame: 'pure-gold',
              greeting: 'Merry Christmas 2026',
              autoOpen: false,
            });
            setExportOpen(true);
          }}
          title={m.studio.holidayTooltip}
          aria-label={m.studio.holidayTooltip}
          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
            exportOpen && exportInitHoliday
              ? 'border border-emerald-500/45 bg-emerald-50 text-emerald-700'
              : theme.isDarkUi
                ? 'text-emerald-400 hover:bg-emerald-500/15'
                : 'text-emerald-700 hover:bg-emerald-50'
          }`}
        >
          <TreePine className="h-[18px] w-[18px]" strokeWidth={1.85} />
        </button>

        <button
          type="button"
          onClick={() => {
            setActivePanel(null);
            setExportInitHoliday(null);
            setExportOpen(true);
          }}
          title={m.studio.downloadTooltip}
          aria-label={m.common.download}
          className={`mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl transition ${
            theme.isDarkUi
              ? 'bg-white text-neutral-950 hover:bg-neutral-200'
              : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          <Download className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>

        <div className="my-1 h-px w-6 bg-current opacity-12" />

        <LanguageSwitcher variant="dock" dark={theme.isDarkUi} />
      </aside>

      {/* FLOATING LEFT POPOVER PANELS */}
      {activePanel && (
        <section
          className={`fixed left-[68px] top-4 z-20 max-h-[calc(100vh-148px)] w-[280px] overflow-y-auto rounded-2xl p-4 ${panelClass}`}
        >
          {/* THEME PANEL */}
          {activePanel === 'theme' && (
            <div>
              <div
                className={`sticky -top-4 z-10 -mx-4 -mt-4 mb-3 flex items-center justify-between border-b px-4 pt-4 pb-2.5 backdrop-blur-xl ${
                  theme.isDarkUi
                    ? 'border-white/10 bg-[#12161f]/95'
                    : 'border-black/6 bg-white/95'
                }`}
              >
                <h2 className="text-sm font-semibold">{m.studio.themeTitle}</h2>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="shuffle-theme-btn"
                    title={m.studio.shuffleTheme}
                    onClick={() => {
                      const others = THEMES.filter((t) => t.id !== themeId);
                      const picked = others[Math.floor(Math.random() * others.length)];
                      if (picked) {
                        setThemeId(picked.id);
                        setExpandedColorThemeId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium opacity-70 transition hover:bg-current/10 hover:opacity-100"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>{m.studio.shuffleTheme}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePanel(null)}
                    className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="mb-3 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="open-contact-sheet-btn"
                  onClick={() => setContactSheetOpen(true)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    theme.isDarkUi
                      ? 'border-white/14 bg-white/[0.06] hover:bg-white/14'
                      : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
                  }`}
                >
                  <Grid2X2 className="h-3.5 w-3.5 opacity-80" />
                  <span className="truncate">{m.studio.compareThemes}</span>
                </button>
                <button
                  type="button"
                  data-testid="open-theme-json-btn"
                  onClick={() => setThemeJsonOpen(true)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    theme.isDarkUi
                      ? 'border-white/14 bg-white/[0.06] hover:bg-white/14'
                      : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5 opacity-80" />
                  <span className="truncate">{m.studio.themeJson}</span>
                </button>
              </div>
              <div className="space-y-4">
                {categories.map((cat) => (
                  <div key={cat}>
                    <div className="mb-1.5 px-1 text-[10px] font-semibold tracking-widest opacity-50">
                      {m.themeCategories[cat]}
                    </div>
                    <div className="space-y-1">
                      {THEMES.filter((t) => t.category === cat).map((t) => {
                        const active = t.id === themeId;
                        const colorOpen = active && expandedColorThemeId === t.id;
                        const dots = getEffectiveThemeColors(t.id, themeColorOverrides[t.id]);
                        const hasOverride = Boolean(themeColorOverrides[t.id]);
                        return (
                          <div key={t.id}>
                            <div
                              className={`flex w-full items-center gap-1 rounded-xl px-1.5 py-1 transition ${
                                active
                                  ? theme.isDarkUi
                                    ? 'bg-white/14'
                                    : 'bg-black/7'
                                  : 'hover:bg-current/5'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setThemeId(t.id);
                                  if (t.id !== themeId) setExpandedColorThemeId(null);
                                }}
                                className="flex min-w-0 flex-1 items-center gap-2.5 px-1 py-1 text-left"
                              >
                                <ThemeSwatch themeId={t.id} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold leading-tight">
                                    {m.themes[t.id].name}
                                  </div>
                                  <div className="truncate text-[11px] opacity-60">
                                    {m.themes[t.id].subtitle}
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                data-testid={active ? 'toggle-color-settings' : undefined}
                                title={m.studio.threeColorSettings}
                                aria-label={m.studio.threeColorSettings}
                                aria-expanded={colorOpen}
                                onClick={() => {
                                  if (!active) {
                                    setThemeId(t.id);
                                    setExpandedColorThemeId(null);
                                  } else {
                                    setExpandedColorThemeId((cur) => (cur === t.id ? null : t.id));
                                  }
                                }}
                                className={`flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 transition ${
                                  colorOpen
                                    ? theme.isDarkUi
                                      ? 'bg-white/18 ring-1 ring-white/25'
                                      : 'bg-black/10 ring-1 ring-black/15'
                                    : active
                                      ? theme.isDarkUi
                                        ? 'hover:bg-white/14'
                                        : 'hover:bg-black/8'
                                      : ''
                                }`}
                              >
                                {dots.map((hex, dIdx) => (
                                  <span
                                    key={dIdx}
                                    className={`h-2.5 w-2.5 rounded-full ring-1 ${
                                      theme.isDarkUi ? 'ring-white/25' : 'ring-black/18'
                                    }`}
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </button>
                            </div>

                            {colorOpen && (
                              <div
                                className={`mx-1 my-1.5 rounded-xl border p-2 ${
                                  theme.isDarkUi
                                    ? 'border-white/10 bg-white/[0.04]'
                                    : 'border-black/8 bg-black/[0.025]'
                                }`}
                              >
                                <div className="mb-1.5 flex items-center justify-between">
                                  <span className="text-[10px] font-semibold tracking-wider uppercase opacity-55">
                                    {m.studio.threeColorSettings}
                                  </span>
                                  {hasOverride && (
                                    <button
                                      type="button"
                                      onClick={() => handleChangeThemeColors(t.id, undefined)}
                                      className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium opacity-70 hover:bg-current/10 hover:opacity-100"
                                    >
                                      <RotateCcw className="h-2.5 w-2.5" />
                                      {m.common.reset}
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
                                          className={`h-3.5 w-3.5 rounded-full ring-1 ${
                                            theme.isDarkUi ? 'ring-white/25' : 'ring-black/20'
                                          }`}
                                          style={{ backgroundColor: dots[slot.index] }}
                                        />
                                        <span>{m.colorSlots[slot.key]}</span>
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
                                          title={`${m.colorSlots[THEME_COLOR_SLOTS[activeStudioColorSlot].key]}: ${presetHex}`}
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
                                              : theme.isDarkUi
                                                ? 'ring-1 ring-white/25'
                                                : 'ring-1 ring-black/20'
                                          }`}
                                          style={{ backgroundColor: presetHex }}
                                        />
                                      );
                                    })}
                                  </div>
                                  <label
                                    title={m.studio.pickCustomColor}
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
                <h2 className="text-sm font-semibold">{m.studio.layersTitle}</h2>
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
                    ['hideAllLabels', m.studio.hideAllLabels],
                    ['showPoi', m.studio.pointsOfInterest],
                    ['showPlaceLabels', m.studio.placeNames],
                    ['showRoadLabels', m.studio.roadNames],
                    ['showBuildings', m.studio.buildings3d],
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
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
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
                          className={`pointer-events-none block h-4 w-4 rounded-full shadow-xs transition-transform ${
                            checked
                              ? theme.isDarkUi
                                ? 'translate-x-4 bg-neutral-950'
                                : 'translate-x-4 bg-white'
                              : 'translate-x-0 bg-white'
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
                <h2 className="text-sm font-semibold">{m.studio.atmosphereTitle}</h2>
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
                  <span className="opacity-75">{formatCityDate(timezone, localeOption.htmlLang) ?? liveClock.dateText}</span>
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
                    {m.common.live}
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
                  <span className="opacity-70">{m.studio.seasonMonth}</span>
                  <span className="font-semibold">
                    {m.months[atmosphere.month]}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      [3, Flower2, 'text-pink-500', m.seasons.spring],
                      [6, Trees, 'text-emerald-500', m.seasons.summer],
                      [9, Leaf, 'text-amber-600', m.seasons.autumn],
                      [11, Snowflake, 'text-sky-500', m.seasons.winter],
                    ] as const
                  ).map(([mIdx, Icon, colorCls, lbl]) => (
                    <button
                      key={mIdx}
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
                <div className="text-xs opacity-70">{m.studio.weather}</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['clear', Sun, m.weather.clear],
                      ['rain', CloudRain, m.weather.rain],
                      ['fog', CloudFog, m.weather.fog],
                      ['snow', CloudSnow, m.weather.snow],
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
                <span className="font-mono">{fmt(m.studio.daylight, { text: solar.daylightText })}</span>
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
                  title={m.studio.resetAtmosphereTooltip}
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
                <h2 className="text-sm font-semibold">{m.studio.savedMapsTitle}</h2>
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
                <span>{m.studio.addCurrentMap}</span>
              </button>

              {savedMaps.length === 0 ? (
                <p className="py-6 text-center text-xs opacity-55">
                  {m.studio.noSavedMaps}
                </p>
              ) : (
                <div className="space-y-2">
                  {savedMaps.map((sm) => (
                    <div
                      key={sm.id}
                      className="group overflow-hidden rounded-xl border border-current/12 transition hover:border-current/30"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenSavedMap(sm)}
                        className="block w-full text-left"
                      >
                        {sm.thumbnail && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={sm.thumbnail}
                            alt={sm.title}
                            className="h-24 w-full object-cover"
                          />
                        )}
                        <div className="flex items-center justify-between px-2.5 py-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold">
                              {sm.cityName}
                            </div>
                            <div className="text-[10px] opacity-60">
                              {m.themes[sm.theme].name} · {sm.mode.toUpperCase()}
                            </div>
                          </div>
                        </div>
                      </button>
                      <div className="flex justify-end border-t border-current/8 px-2 py-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedMap(sm.id)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] opacity-55 hover:bg-red-500/15 hover:text-red-500 hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                          {m.common.remove}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ROUTES / GPX PANEL */}
          {activePanel === 'stories' && (
            <ThematicPanel
              value={thematic}
              onChange={handleThematicChange}
              onCityGrowthYearChange={handleCityGrowthYearChange}
              onClose={() => setActivePanel(null)}
              isDark={theme.isDarkUi}
              zoom={mapZoom}
            />
          )}

          {activePanel === 'routes' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">{m.studio.routesTitle}</h2>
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
                <span>{m.studio.importGpx}</span>
              </button>

              {activeRoute && (
                <div className="space-y-2.5 rounded-xl border border-current/12 bg-current/5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold">{activeRoute.name}</div>
                      <div className="mt-0.5 font-mono text-[11px] opacity-65">
                        {activeRoute.distanceKm} km · +{activeRoute.elevationGainM}m {m.studio.elevUnit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRoute(null);
                        setRoutePlaying(false);
                      }}
                      className="rounded p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                      title={m.studio.clearRoute}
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
                        <span>{m.studio.pauseJourney}</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>{m.studio.replayRoute}</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div>
                <div className="mb-1.5 text-[10px] font-semibold tracking-wider uppercase opacity-50">
                  {m.studio.featuredRuns}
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
        aria-label={m.studio.cameraControlsAria}
      >
        <button
          type="button"
          onClick={toggle3D}
          aria-pressed={mode === '3d'}
          title={mode === '3d' ? m.studio.switchTo2d : m.studio.switchTo3d}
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
          title={m.studio.explodedStackTooltip}
          aria-label={m.studio.explodedStackTooltip}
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
          title={m.studio.changeAngleTooltip}
          aria-label={m.studio.changeAngleTooltip}
          className="flex h-9 w-9 items-center justify-center rounded-xl font-mono text-[11px] font-semibold opacity-80 transition hover:bg-current/8 hover:opacity-100"
        >
          {displayPitch}°
        </button>

        <button
          type="button"
          onClick={returnToCity}
          title={fmt(m.studio.returnToCityTooltip, { city: cityName })}
          aria-label={fmt(m.studio.returnToCityTooltip, { city: cityName })}
          className={dockBtn(false)}
        >
          <Crosshair className="h-[17px] w-[17px]" strokeWidth={1.8} />
        </button>

        <div className="my-1 h-px w-6 bg-current opacity-12" />

        <button
          type="button"
          onClick={() => mapRef.current?.rotateBy(-30)}
          title={m.studio.rotateLeft}
          aria-label={m.studio.rotateLeft}
          className={dockBtn(false)}
        >
          <RotateCcw className="h-[16px] w-[16px]" strokeWidth={1.8} />
        </button>

        <button
          type="button"
          onClick={() => mapRef.current?.rotateBy(30)}
          title={m.studio.rotateRight}
          aria-label={m.studio.rotateRight}
          className={dockBtn(false)}
        >
          <RotateCw className="h-[16px] w-[16px]" strokeWidth={1.8} />
        </button>

        <div className="my-1 h-px w-6 bg-current opacity-12" />

        <button
          type="button"
          onClick={() => mapRef.current?.zoomIn()}
          title={m.studio.zoomIn}
          aria-label={m.studio.zoomIn}
          className={dockBtn(false)}
        >
          <Plus className="h-[17px] w-[17px]" strokeWidth={2} />
        </button>

        <button
          type="button"
          onClick={() => mapRef.current?.zoomOut()}
          title={m.studio.zoomOut}
          aria-label={m.studio.zoomOut}
          className={dockBtn(false)}
        >
          <Minus className="h-[17px] w-[17px]" strokeWidth={2} />
        </button>
      </aside>

      {/* BOTTOM-CENTER FLOATING LAYER ISOLATION & DECONSTRUCT BAR */}
      {!exportOpen && !areaPickerOpen && (
        // 外层横跨视口再居中：left-1/2 + translate 的收缩宽度只到视口右缘（≈半屏），会把右侧按钮挤进滚动区；
        // bottom-10 让出地图版权署名（OSM 许可要求署名可见）
        <div className="pointer-events-none fixed inset-x-0 bottom-10 z-20 flex justify-center px-3">
          <div
            className={`pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full p-1.5 text-xs ${dockClass}`}
          >
            <button
              type="button"
              onClick={() => {
                setIsolatedLayer('all');
                if (thematic.id !== 'none') handleThematicChange({ ...thematic, id: 'none' });
              }}
              className={`shrink-0 rounded-full px-3 py-1.5 font-medium transition ${
                isolatedLayer === 'all' && thematic.id === 'none'
                  ? theme.isDarkUi
                    ? 'bg-white/20 text-white'
                    : 'bg-black/10 text-neutral-950'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {m.common.all}
            </button>

            {DECONSTRUCT_LAYERS.map((layer) => {
              const active = isolatedLayer === layer.id;
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => {
                    if (thematic.id !== 'none') handleThematicChange({ ...thematic, id: 'none' });
                    setIsolatedLayer((cur) => (cur === layer.id ? 'all' : layer.id));
                  }}
                  title={`${layer.index} · ${m.strata[layer.id].name}`}
                  aria-label={m.strata[layer.id].name}
                  aria-pressed={active}
                  data-layer-tab={layer.id}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full py-1.5 font-medium transition ${
                    active ? 'px-2.5' : 'px-2 2xl:px-2.5'
                  } ${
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
                  {/* 剖面分层：宽屏显示名称；较窄屏只留色点（选中层展开名称），色点即该层图例色 */}
                  <span className={active ? 'inline' : 'hidden 2xl:inline'}>
                    {m.strata[layer.id].shortName}
                  </span>
                </button>
              );
            })}

            {/* 专题 tabs（与左侧望远镜面板共享同一状态） */}
            <span className="mx-1 h-4 w-px shrink-0 bg-current opacity-15" aria-hidden="true" />
            {THEMATIC_IDS.map((id) => {
              const Icon = THEMATIC_ICONS[id];
              const active = thematic.id === id;
              const label =
                id === 'food'
                  ? m.thematic.foodName
                  : id === 'publicLife'
                    ? m.thematic.publicLifeName
                    : id === 'cityMemory'
                      ? m.thematic.cityMemoryName
                      : id === 'natureShape'
                        ? m.thematic.natureShapeName
                        : id === 'cityGrowth'
                          ? m.thematic.cityGrowthName
                          : id === 'cityMovement'
                            ? m.thematic.cityMovementName
                            : id === 'cityFunction'
                              ? m.thematic.cityFunctionName
                              : id === 'dayNight'
                                ? m.thematic.dayNightName
                                : id === 'compass'
                                  ? m.thematic.compassName
                                  : m.thematic.terrainName;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  data-thematic-tab={id}
                  onClick={() => handleThematicChange({ ...thematic, id: active ? 'none' : id })}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium transition ${
                    active
                      ? theme.isDarkUi
                        ? 'bg-white/20 text-white'
                        : 'bg-black/10 text-neutral-950'
                      : 'opacity-75 hover:bg-current/6 hover:opacity-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span>{label}</span>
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
                  <span>{m.studio.deconstructBtn}</span>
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
        lat={pinnedLocation ? pinnedLocation.lat : camera.lat}
        lng={pinnedLocation ? pinnedLocation.lng : camera.lng}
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
          cityBounds={cityBbox}
          cityBoundary={cityBoundary}
          cityName={cityName}
          country={country}
          camera={camera}
          themeId={themeId}
          customColors={themeColorOverrides[themeId]}
          thematic={thematic}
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

      <ThemeContactSheetModal
        open={contactSheetOpen}
        onClose={() => setContactSheetOpen(false)}
        citySlug={citySlug}
        cityName={cityName}
        country={country}
        camera={camera}
        layers={layers}
        activeThemeId={themeId}
        themeColorOverrides={themeColorOverrides}
        isDarkUi={theme.isDarkUi}
        onSelectTheme={(nextId) => {
          setThemeId(nextId);
          setExpandedColorThemeId(null);
        }}
        onDownloadedToast={showToast}
      />

      <ThemeJsonModal
        open={themeJsonOpen}
        onClose={() => setThemeJsonOpen(false)}
        themeId={themeId}
        activeColors={getEffectiveThemeColors(themeId, themeColorOverrides[themeId])}
        isDarkUi={theme.isDarkUi}
        shareBaseUrl={
          typeof window !== 'undefined'
            ? `${window.location.origin}/studio/${encodeURIComponent(citySlug)}`
            : `https://everycitymap.com/studio/${encodeURIComponent(citySlug)}`
        }
        onApplyImportedTheme={(baseTheme, colors, name) => {
          setThemeId(baseTheme);
          handleChangeThemeColors(baseTheme, colors);
          setExpandedColorThemeId(baseTheme);
          showToast(fmt(m.studio.themeJsonApplied, { name }));
        }}
      />

      {/* INTERACTIVE 3D CITY SECTION STUDIO (hidden while picking custom Area on live map) */}
      {deconstructPlates && !areaPickerOpen && (
        <DeconstructView
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          themeId={themeId}
          themeColorOverrides={themeColorOverrides}
          lat={pinnedLocation ? pinnedLocation.lat : camera.lat}
          lng={pinnedLocation ? pinnedLocation.lng : camera.lng}
          shareUrl={shareUrl}
          plates={deconstructPlates}
          growthFilm={growthFilm}
          reloading={splitting}
          sectionAxis={sectionAxis}
          onChangeSectionAxis={(axis) =>
            void handleStartDeconstruct(
              undefined,
              undefined,
              customDeconstructBbox ?? null,
              axis
            )
          }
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
            growthFilmReqIdRef.current++;
            growthFilmKeyRef.current = null;
            setDeconstructPlates(null);
            setGrowthFilm(null);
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
            growthFilmReqIdRef.current++;
            growthFilmKeyRef.current = null;
            setDeconstructPlates(null);
            setGrowthFilm(null);
            setCustomDeconstructBbox(undefined);
          }}
        />
      )}
    </div>
  );
}
