/**
 * [INPUT]: 依赖 MapCanvas、ThematicInsightCard、./studio/*（含 StudioSidePanels、StudioOverlays 与状态 Hooks）与 @/lib 的 themes/customThemeJson/atmosphere/artworkz/cities
 * [OUTPUT]: 对外提供 StudioWorkspace 组件与 StudioWorkspaceProps 类型
 * [POS]: components 的 Studio 顶层编排器：持有城市/相机/主题状态，并将侧边面板宿主、HUD 控件、弹窗与卷帘覆层、专题统计、自定义地标、选点路线与 3D 剖面拆解委派给 studio/ 子模块
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodeArtworkz, encodeArtworkz } from '@/lib/artworkz';
import { computeSolarInfo, getCityClock } from '@/lib/atmosphere';
import { getCityBySlug } from '@/lib/cities';
import { decodeThemeColorsParam } from '@/lib/customThemeJson';
import type { HolidayFrameId } from '@/lib/holidayFrames';
import type { ThematicState } from '@/lib/thematic';
import { getEffectiveThemeColors, getTheme, THEMES } from '@/lib/themes';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  LayerGroupId,
  MapLayerVisibility,
  SavedMap,
  StudioState,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { MapCanvas, type MapCanvasHandle } from './MapCanvas';
import { ThematicInsightCard } from './ThematicInsightCard';
import {
  StudioBottomStrip,
  StudioCameraDock,
  StudioCityPill,
  StudioPinnedCard,
} from './studio/StudioHudControls';
import { StudioLeftDock, type LeftPanelId } from './studio/StudioLeftDock';
import { StudioOverlays } from './studio/StudioOverlays';
import { StudioSidePanels } from './studio/StudioSidePanels';
import { useStudioDeconstruct } from './studio/useStudioDeconstruct';
import {
  cityFocusBounds,
  useStudioLocationAndRoutes,
} from './studio/useStudioLocationAndRoutes';
import { useStudioStoryPins } from './studio/useStudioStoryPins';
import { useStudioThematic } from './studio/useStudioThematic';

export interface StudioWorkspaceProps {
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

export function StudioWorkspace({ initialSlug, initialQuery }: StudioWorkspaceProps) {
  const curated = useMemo(() => getCityBySlug(initialSlug), [initialSlug]);

  const defaultCityName =
    initialQuery?.name || curated?.name || decodeURIComponent(initialSlug).replace(/-/g, ' ');
  const defaultCountry = initialQuery?.country || curated?.country || '';
  const defaultTz = curated?.timezone || 'UTC';
  const defaultLat = initialQuery?.lat ? parseFloat(initialQuery.lat) : curated?.lat ?? 31.232;
  const defaultLng = initialQuery?.lng ? parseFloat(initialQuery.lng) : curated?.lng ?? 121.485;

  const initClock = useMemo(() => getCityClock(defaultTz, defaultLng), [defaultTz, defaultLng]);
  const initialTheme: ThemeId = THEMES.some((t) => t.id === initialQuery?.theme)
    ? (initialQuery!.theme as ThemeId)
    : curated?.recommendedTheme ?? 'atlas';
  const initialMode: '2d' | '3d' = initialQuery?.mode === '2d' ? '2d' : '3d';

  const [citySlug, setCitySlug] = useState(curated?.slug ?? initialSlug);
  const [cityName, setCityName] = useState(defaultCityName);
  const [country, setCountry] = useState(defaultCountry);
  const [timezone, setTimezone] = useState(defaultTz);
  const [cityBbox, setCityBbox] = useState<BBox>(
    curated?.bbox ?? cityFocusBounds(defaultLng, defaultLat)
  );
  const [themeId, setThemeId] = useState<ThemeId>(initialTheme);
  const [themeColorOverrides, setThemeColorOverrides] = useState<ThemeColorOverrides>({});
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
  const [layers, setLayers] = useState<MapLayerVisibility>({
    hideAllLabels: false,
    showPoi: initialQuery?.poi === '1',
    showPlaceLabels: false,
    showRoadLabels: false,
    showBuildings: true,
  });
  const [isolatedLayer, setIsolatedLayer] = useState<LayerGroupId>('all');
  const [atmosphere, setAtmosphere] = useState<AtmosphereState>({
    live: false,
    minutes: 780,
    month: initClock.month,
    weather: 'clear',
  });

  const [activePanel, setActivePanel] = useState<LeftPanelId>(
    initialQuery?.panel === 'routes' ? 'routes' : null
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareThematicOverride, setCompareThematicOverride] =
    useState<ThematicState | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportInitHoliday, setExportInitHoliday] = useState<{
    frame: HolidayFrameId;
    greeting: string;
    autoOpen: boolean;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const mapRef = useRef<MapCanvasHandle | null>(null);
  const autoDeconstructRan = useRef(false);
  const theme = useMemo(() => getTheme(themeId), [themeId]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2600);
  }, []);

  const resetIsolatedLayer = useCallback(() => setIsolatedLayer('all'), []);
  const closePanelsAndExport = useCallback(() => {
    setActivePanel(null);
    setExportOpen(false);
    setCompareOpen(false);
    setCompareThematicOverride(null);
  }, []);
  const subscribeLeftMapMove = useCallback(
    (fn: (cam: CameraState) => void) => mapRef.current?.subscribeMove(fn) ?? (() => {}),
    []
  );
  const story = useStudioStoryPins({ citySlug });

  const setCityMeta = useCallback(
    (patch: { slug: string; name: string; country: string; timezone: string; bbox: BBox }) => {
      setCitySlug(patch.slug);
      setCityName(patch.name);
      setCountry(patch.country);
      setTimezone(patch.timezone);
      setCityBbox(patch.bbox);
    },
    []
  );

  const dec = useStudioDeconstruct({
    mapRef,
    citySlug,
    cityBbox,
    camera,
    mode,
    themeId,
    themeColorOverrides,
    onSetThemeId: setThemeId,
    onResetIsolatedLayer: resetIsolatedLayer,
    onClosePanelsAndExport: closePanelsAndExport,
    showToast,
  });

  const them = useStudioThematic({
    mapRef,
    citySlug,
    cityName,
    country,
    camera,
    themeId,
    themeColorOverrides,
    labelPlaceColor: theme.palette.labelPlace,
    onResetIsolatedLayer: resetIsolatedLayer,
    showToast,
  });

  const applySavedState = useCallback((item: SavedMap) => {
    setCitySlug(item.citySlug);
    setCityName(item.cityName);
    setCountry(item.country);
    setThemeId(item.theme);
    setMode(item.mode);
    setLayers(item.layers);
    setAtmosphere(item.atmosphere);
    setCamera(item.camera);
    const matched = getCityBySlug(item.citySlug);
    setCityBbox(matched?.bbox ?? cityFocusBounds(item.camera.lng, item.camera.lat));
  }, []);

  const loc = useStudioLocationAndRoutes({
    mapRef,
    defaultLat,
    defaultLng,
    citySlug,
    cityName,
    country,
    themeId,
    mode,
    camera,
    layers,
    atmosphere,
    overlayBlocked: dec.areaPickerOpen || exportOpen || Boolean(dec.deconstructPlates),
    areaPickerOpen: dec.areaPickerOpen,
    onSetCityMeta: setCityMeta,
    onApplySavedState: applySavedState,
    onSetCamera: setCamera,
    onSetMapZoom: them.setMapZoom,
    onResetCustomBbox: () => dec.setCustomDeconstructBbox(undefined),
    onClosePanel: () => setActivePanel(null),
    showToast,
  });

  const hydratedFromUrlRef = useRef(false);
  const replaceStoryPins = story.replacePins;

  // 挂载时恢复 #artworkz 分享态与 ?cc= 自定义主题链接（仅首次挂载执行）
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
  }, [initialTheme, initialSlug, replaceStoryPins]);

  useEffect(() => {
    if (!exportOpen || !loc.pinnedLocation) return;
    mapRef.current?.flyTo({ lat: loc.pinnedLocation.lat, lng: loc.pinnedLocation.lng }, 500);
  }, [exportOpen, loc.pinnedLocation]);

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

  const handleChangeThemeColors = useCallback(
    (tId: ThemeId, nextColors?: ThemeColorTriplet) => {
      setThemeColorOverrides((prev) => {
        const updated = { ...prev };
        if (nextColors) updated[tId] = nextColors;
        else delete updated[tId];
        return updated;
      });
      dec.scheduleColorRebuild(tId, nextColors);
    },
    [dec]
  );

  const handleMapReady = useCallback(() => {
    if (initialQuery?.deconstruct === '1' && !autoDeconstructRan.current) {
      autoDeconstructRan.current = true;
      setTimeout(() => void dec.handleStartDeconstruct(), 600);
    }
  }, [initialQuery?.deconstruct, dec]);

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
      storyPins: story.storyPins,
      showJourneyLine: story.showJourneyLine,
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
      story.storyPins,
      story.showJourneyLine,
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
        window.history.replaceState(null, '', `${window.location.pathname}#artworkz=${encoded}`);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [currentStudioState]);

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
      : { lng: defaultLng, lat: defaultLat, zoom: 10.8, bearing: 0, pitch: mode === '3d' ? 35 : 0 };
    setCamera(target);
    mapRef.current?.flyTo(target, 1100);
  };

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

  return (
    <div
      className="relative h-screen w-screen overflow-hidden select-none"
      data-ui-theme={theme.isDarkUi ? 'night' : 'light'}
    >
      <MapCanvas
        ref={mapRef}
        initialCamera={camera}
        initialBbox={undefined}
        cityBounds={cityBbox}
        citySlug={citySlug}
        cityBoundary={them.cityBoundary}
        themeId={themeId}
        customColors={themeColorOverrides[themeId]}
        mode={mode}
        layers={layers}
        isolatedLayer={isolatedLayer}
        thematic={
          compareOpen && compareThematicOverride ? compareThematicOverride : them.thematic
        }
        atmosphere={atmosphere}
        timezone={timezone}
        route={loc.activeRoute}
        routeProgress={loc.routeProgress}
        pinnedLocation={loc.pinnedLocation}
        customPins={story.storyPins}
        showJourneyLine={story.showJourneyLine}
        pinPlacementMode={story.pinPlacementMode}
        onCameraChange={loc.handleCameraChange}
        onMapClick={(coords) => {
          if (story.pinPlacementMode) {
            story.addPinAt(coords.lat, coords.lng, cityName);
            return;
          }
          void loc.handleMapClick(coords);
        }}
        onMapReady={handleMapReady}
        onMapIdle={them.handleMapIdle}
      />

      {!exportOpen && !compareOpen && !dec.areaPickerOpen && !dec.deconstructPlates && (
        <StudioCityPill
          cityName={cityName}
          country={country}
          lat={loc.pinnedLocation ? loc.pinnedLocation.lat : camera.lat}
          lng={loc.pinnedLocation ? loc.pinnedLocation.lng : camera.lng}
          dockClass={dockClass}
          onOpenSearch={() => setSearchOpen(true)}
        />
      )}

      {loc.pinnedLocation && !exportOpen && !dec.areaPickerOpen && !dec.deconstructPlates && (
        <StudioPinnedCard
          pinnedLocation={loc.pinnedLocation}
          pinnedInfo={loc.pinnedInfo}
          pinLoading={loc.pinLoading}
          cityName={cityName}
          country={country}
          hasActivePanel={Boolean(activePanel)}
          panelClass={panelClass}
          isDarkUi={theme.isDarkUi}
          onClearPin={loc.clearPin}
          onSaveCurrentMap={loc.handleSaveCurrentMap}
        />
      )}

      {!exportOpen && !dec.areaPickerOpen && !dec.deconstructPlates && (
        <ThematicInsightCard
          thematic={them.thematic}
          citySlug={citySlug}
          cityBoundaryStatus={them.cityBoundaryStatus}
          food={them.foodStats}
          publicLife={them.publicLifeStats}
          orientation={them.orientation}
          zoom={them.mapZoom}
          panelClass={panelClass}
          accent={getEffectiveThemeColors(themeId, themeColorOverrides[themeId])[2]}
          isDark={theme.isDarkUi}
          onDownloadCompass={() => void them.handleDownloadCompass()}
          downloadingCompass={them.downloadingCompass}
          onZoomToFood={() => them.zoomToFoodView(false)}
          onZoomToPublicLife={() => them.zoomToPublicLifeView(false)}
        />
      )}

      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-50 -translate-x-1/2 rounded-full bg-neutral-950/90 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}

      <StudioLeftDock
        dockClass={dockClass}
        dockBtn={dockBtn}
        isDarkUi={theme.isDarkUi}
        themeId={themeId}
        atmosphereMinutes={atmosphere.minutes}
        activePanel={activePanel}
        searchOpen={searchOpen}
        shareOpen={shareOpen}
        compareOpen={compareOpen}
        storyPinsCount={story.storyPins.length}
        hasActiveRoute={Boolean(loc.activeRoute)}
        hasActiveThematic={them.thematic.id !== 'none'}
        holidayShortcutActive={exportOpen && Boolean(exportInitHoliday)}
        onTogglePanel={(panel) => {
          setCompareOpen(false);
          setCompareThematicOverride(null);
          setActivePanel((p) => (p === panel ? null : panel));
        }}
        onToggleCompare={() => {
          setActivePanel(null);
          setCompareOpen((v) => {
            if (v) setCompareThematicOverride(null);
            return !v;
          });
        }}
        onOpenSearch={() => setSearchOpen(true)}
        onLocateMe={loc.handleLocateMe}
        onOpenShare={() => {
          setActivePanel(null);
          setShareOpen(true);
        }}
        onOpenHolidayExport={() => {
          setActivePanel(null);
          setExportInitHoliday({
            frame: 'pure-gold',
            greeting: 'Merry Christmas 2026',
            autoOpen: false,
          });
          setExportOpen(true);
        }}
        onOpenDownloadExport={() => {
          setActivePanel(null);
          setExportInitHoliday(null);
          setExportOpen(true);
        }}
      />

      {activePanel && (
        <StudioSidePanels
          activePanel={activePanel}
          panelClass={panelClass}
          citySlug={citySlug}
          themeId={themeId}
          isDarkUi={theme.isDarkUi}
          themeColorOverrides={themeColorOverrides}
          expandedColorThemeId={expandedColorThemeId}
          onSetExpandedColorThemeId={setExpandedColorThemeId}
          onSelectTheme={setThemeId}
          onChangeThemeColors={handleChangeThemeColors}
          onOpenContactSheet={() => setContactSheetOpen(true)}
          onOpenThemeJson={() => setThemeJsonOpen(true)}
          layers={layers}
          onToggleLayer={(key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
          atmosphere={atmosphere}
          timezone={timezone}
          solar={solar}
          liveClock={liveClock}
          onChangeAtmosphere={setAtmosphere}
          savedMaps={loc.savedMaps}
          onSaveCurrentMap={loc.handleSaveCurrentMap}
          onOpenSavedMap={loc.handleOpenSavedMap}
          onDeleteSavedMap={loc.handleDeleteSavedMap}
          thematic={them.thematic}
          mapZoom={them.mapZoom}
          onThematicChange={them.handleThematicChange}
          onCityGrowthYearChange={them.handleCityGrowthYearChange}
          onOpenHistoricalSlab={dec.handleOpenHistoricalSlab}
          storyPins={story.storyPins}
          showJourneyLine={story.showJourneyLine}
          pinPlacementMode={story.pinPlacementMode}
          onTogglePlacementMode={() => story.setPinPlacementMode((v) => !v)}
          onDropPinAtCenter={() => {
            const c = mapRef.current?.getCamera() ?? camera;
            story.addPinAt(c.lat, c.lng, cityName);
          }}
          onToggleJourneyLine={() => story.setShowJourneyLine((v) => !v)}
          onUpdatePin={story.updatePin}
          onDeletePin={story.deletePin}
          onMovePin={story.movePin}
          onFlyToPin={(pin) =>
            mapRef.current?.flyTo(
              { lng: pin.lng, lat: pin.lat, zoom: Math.max(camera.zoom, 13.5) },
              900
            )
          }
          onOpenPins3dSlab={() =>
            void dec.handleStartDeconstruct(undefined, undefined, null, undefined, {
              layout: 'slab',
              filmSource: 'ghsl',
            })
          }
          activeRoute={loc.activeRoute}
          routePlaying={loc.routePlaying}
          routeProgress={loc.routeProgress}
          onUploadGpx={(file) => void loc.handleUploadGpx(file)}
          onClearRoute={() => {
            loc.setActiveRoute(null);
            loc.setRoutePlaying(false);
          }}
          onChangeRouteColor={(col) =>
            loc.setActiveRoute((r) => (r ? { ...r, color: col } : null))
          }
          onToggleRoutePlay={() => {
            if (loc.routePlaying) loc.setRoutePlaying(false);
            else {
              if (loc.routeProgress >= 0.99) loc.setRouteProgress(0.02);
              loc.setRoutePlaying(true);
            }
          }}
          onLoadSampleRoute={loc.handleLoadSampleRoute}
          onClose={() => {
            story.setPinPlacementMode(false);
            setActivePanel(null);
          }}
        />
      )}

      <StudioCameraDock
        dockClass={dockClass}
        dockBtn={dockBtn}
        isDarkUi={theme.isDarkUi}
        mode={mode}
        displayPitch={Math.round(camera.pitch)}
        cityName={cityName}
        splitting={dec.splitting}
        hasDeconstructPlates={Boolean(dec.deconstructPlates)}
        onToggle3D={toggle3D}
        onStartDeconstruct={() => void dec.handleStartDeconstruct()}
        onCyclePitch={cyclePitch}
        onReturnToCity={returnToCity}
        onRotateLeft={() => mapRef.current?.rotateBy(-30)}
        onRotateRight={() => mapRef.current?.rotateBy(30)}
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
      />

      {!exportOpen && !dec.areaPickerOpen && (
        <StudioBottomStrip
          dockClass={dockClass}
          isDarkUi={theme.isDarkUi}
          isolatedLayer={isolatedLayer}
          thematic={them.thematic}
          splitting={dec.splitting}
          splitProgressText={dec.splitProgressText}
          onSelectAll={() => {
            setIsolatedLayer('all');
            if (them.thematic.id !== 'none') {
              them.handleThematicChange({ ...them.thematic, id: 'none' });
            }
          }}
          onToggleIsolatedLayer={(id) => {
            if (them.thematic.id !== 'none') {
              them.handleThematicChange({ ...them.thematic, id: 'none' });
            }
            setIsolatedLayer((cur) => (cur === id ? 'all' : id));
          }}
          onToggleThematic={(id, active) =>
            them.handleThematicChange({ ...them.thematic, id: active ? 'none' : id })
          }
          onStartDeconstruct={() => void dec.handleStartDeconstruct(undefined, undefined, null)}
        />
      )}

      <StudioOverlays
        citySlug={citySlug}
        cityName={cityName}
        country={country}
        timezone={timezone}
        cityBbox={cityBbox}
        cityBoundary={them.cityBoundary}
        camera={camera}
        pinnedLocation={loc.pinnedLocation}
        themeId={themeId}
        themeColorOverrides={themeColorOverrides}
        isDarkUi={theme.isDarkUi}
        mode={mode}
        layers={layers}
        isolatedLayer={isolatedLayer}
        atmosphere={atmosphere}
        thematic={them.thematic}
        activeRoute={loc.activeRoute}
        customStoryPins={story.storyPins}
        showJourneyLine={story.showJourneyLine}
        compareOpen={compareOpen}
        subscribeLeftMapMove={subscribeLeftMapMove}
        onSwapLeftTheme={(nextId) => {
          setThemeId(nextId);
          setExpandedColorThemeId(null);
        }}
        onSyncCompareThematic={setCompareThematicOverride}
        onCloseCompare={() => {
          setCompareOpen(false);
          setCompareThematicOverride(null);
        }}
        shareUrl={shareUrl}
        searchOpen={searchOpen}
        onCloseSearch={() => setSearchOpen(false)}
        onSelectCity={loc.handleSelectCity}
        shareOpen={shareOpen}
        onCloseShare={() => setShareOpen(false)}
        getMapCanvas={() => mapRef.current?.getCanvasElement() ?? null}
        areaPickerOpen={dec.areaPickerOpen}
        splitting={dec.splitting}
        splitProgressText={dec.splitProgressText}
        onCancelAreaPicker={dec.handleCancelAreaPicker}
        onApplyAreaCrop={dec.handleApplyAreaCrop}
        exportOpen={exportOpen}
        exportInitHoliday={exportInitHoliday}
        onCloseExport={() => {
          setExportOpen(false);
          setExportInitHoliday(null);
        }}
        onOpenDeconstructFromFlat={() => void dec.handleStartDeconstruct(undefined, undefined, null)}
        contactSheetOpen={contactSheetOpen}
        onCloseContactSheet={() => setContactSheetOpen(false)}
        onSelectThemeFromSheet={(nextId) => {
          setThemeId(nextId);
          setExpandedColorThemeId(null);
        }}
        themeJsonOpen={themeJsonOpen}
        onCloseThemeJson={() => setThemeJsonOpen(false)}
        onApplyImportedTheme={(baseTheme, colors) => {
          setThemeId(baseTheme);
          handleChangeThemeColors(baseTheme, colors);
          setExpandedColorThemeId(baseTheme);
        }}
        deconstructPlates={dec.deconstructPlates}
        growthFilm={dec.growthFilm}
        deconstructInit={dec.deconstructInit}
        sectionAxis={dec.sectionAxis}
        customDeconstructBbox={dec.customDeconstructBbox}
        onStartDeconstruct={(t, c, b, a) => void dec.handleStartDeconstruct(t, c, b, a)}
        onChangeThemeColors={handleChangeThemeColors}
        onOpenAreaPicker={dec.handleOpenAreaPicker}
        onSwitchToFlatExport={(opts) => {
          dec.clearDeconstruct(false);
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
        onCloseDeconstruct={() => dec.clearDeconstruct(true)}
        showToast={showToast}
      />
    </div>
  );
}
