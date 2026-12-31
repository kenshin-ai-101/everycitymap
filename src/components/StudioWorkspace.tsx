/**
 * [INPUT]: 依赖 MapCanvas、ThematicInsightCard、./studio/*（含 StudioSidePanels、StudioOverlays 与会话/专题/地标/拆解 Hooks）与 @/lib 的 themes/atmosphere/cities
 * [OUTPUT]: 对外提供 StudioWorkspace 组件与 StudioWorkspaceProps 类型
 * [POS]: components 的 Studio 顶层编排器：持有城市/相机/主题核心态，并将 URL 会话同步、侧边面板宿主、HUD 控件、弹窗与卷帘覆层、专题统计、自定义地标、选点路线与 3D 剖面拆解委派给 studio/ 子模块
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCityBySlug } from '@/lib/cities';
import type { HolidayFrameId } from '@/lib/holidayFrames';
import type { ThematicState } from '@/lib/thematic';
import { getEffectiveThemeColors, getTheme } from '@/lib/themes';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  CompareShareSnapshot,
  DeconstructShareSnapshot,
  LayerGroupId,
  MapLayerVisibility,
  RibbonShareSnapshot,
  SavedMap,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
  TriptychShareSnapshot,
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
import {
  getStudioChromeClasses,
  resolveDeconstructQueryInit,
  resolveStudioInitialConfig,
  useStudioSessionSync,
  type StudioInitialQuery,
} from './studio/useStudioSessionSync';
import { useStudioStoryPins } from './studio/useStudioStoryPins';
import { useStudioThematic } from './studio/useStudioThematic';

export interface StudioWorkspaceProps {
  initialSlug: string;
  initialQuery?: StudioInitialQuery;
}

export function StudioWorkspace({ initialSlug, initialQuery }: StudioWorkspaceProps) {
  const init = useMemo(
    () => resolveStudioInitialConfig(initialSlug, initialQuery),
    [initialSlug, initialQuery]
  );
  const {
    curated,
    lat: defaultLat,
    lng: defaultLng,
    initClock,
    initialTheme,
    initialMode,
  } = init;

  const [citySlug, setCitySlug] = useState(init.citySlug);
  const [cityName, setCityName] = useState(init.cityName);
  const [country, setCountry] = useState(init.country);
  const [timezone, setTimezone] = useState(init.timezone);
  const [cityBbox, setCityBbox] = useState<BBox>(
    curated?.bbox ?? cityFocusBounds(defaultLng, defaultLat)
  );
  const [themeId, setThemeId] = useState<ThemeId>(initialTheme);
  const [themeColorOverrides, setThemeColorOverrides] = useState<ThemeColorOverrides>({});
  const [expandedColorThemeId, setExpandedColorThemeId] = useState<ThemeId | null>(null);
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [ribbonSnapshot, setRibbonSnapshot] = useState<RibbonShareSnapshot | null>(null);
  const [triptychOpen, setTriptychOpen] = useState(false);
  const [triptychSnapshot, setTriptychSnapshot] = useState<TriptychShareSnapshot | null>(null);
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
  const [compareSnapshot, setCompareSnapshot] = useState<CompareShareSnapshot | null>(null);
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
    setCompareSnapshot(null);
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

  const handleEscapeKey = useCallback(() => {
    setActivePanel(null);
    story.setPinPlacementMode(false);
    if (compareOpen) {
      setCompareOpen(false);
      setCompareSnapshot(null);
      setCompareThematicOverride(null);
    }
  }, [compareOpen, story]);

  const handleHydrateTriptych = useCallback((snap: TriptychShareSnapshot) => {
    setTriptychSnapshot(snap);
    setTriptychOpen(true);
  }, []);

  const handleHydrateRibbon = useCallback((snap: RibbonShareSnapshot) => {
    setRibbonSnapshot(snap);
    setContactSheetOpen(true);
  }, []);

  const handleHydrateCompare = useCallback((snap: CompareShareSnapshot) => {
    setCompareSnapshot(snap);
    setCompareOpen(true);
  }, []);

  const handleHydrateDeconstruct = useCallback(
    (
      snap: DeconstructShareSnapshot,
      overrideTheme?: ThemeId,
      overrideColors?: ThemeColorTriplet,
      overrideCamera?: CameraState,
      force = false
    ) => {
      if (!force && autoDeconstructRan.current) return;
      autoDeconstructRan.current = true;
      void dec.handleStartDeconstruct(overrideTheme, overrideColors, null, snap.axis, {
        layout: snap.layout,
        filmSource: snap.filmSource ?? 'ghsl',
        mask: snap.mask,
        filmOn: snap.filmOn,
        camera: overrideCamera,
      });
    },
    [dec]
  );

  const activeWorkshops = useMemo(() => {
    const out: {
      triptych?: TriptychShareSnapshot;
      ribbon?: RibbonShareSnapshot;
      compare?: CompareShareSnapshot;
      deconstruct?: DeconstructShareSnapshot;
    } = {};
    if (triptychOpen && triptychSnapshot) out.triptych = triptychSnapshot;
    if (contactSheetOpen && ribbonSnapshot) out.ribbon = ribbonSnapshot;
    if (compareOpen && compareSnapshot) out.compare = compareSnapshot;
    if (dec.deconstructPlates) {
      out.deconstruct = {
        layout: dec.deconstructInit.layout,
        axis: dec.sectionAxis,
        mask: dec.deconstructInit.mask ?? 'plate',
        filmSource: dec.deconstructInit.filmSource,
        filmOn: dec.deconstructInit.filmOn,
      };
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }, [
    triptychOpen,
    triptychSnapshot,
    contactSheetOpen,
    ribbonSnapshot,
    compareOpen,
    compareSnapshot,
    dec.deconstructPlates,
    dec.deconstructInit,
    dec.sectionAxis,
  ]);

  // 直接带 ?mode=deconstruct 或 ?deconstruct=1 访问时立即启动离屏剖面抓图，无需苦等背景主地图瓦片就绪
  useEffect(() => {
    const querySnap = resolveDeconstructQueryInit(initialQuery);
    if (!querySnap || autoDeconstructRan.current) return;
    const timer = setTimeout(() => {
      if (autoDeconstructRan.current) return;
      autoDeconstructRan.current = true;
      void dec.handleStartDeconstruct(undefined, undefined, null, querySnap.axis, {
        layout: querySnap.layout,
        filmSource: 'ghsl',
        mask: querySnap.mask,
        camera,
      });
    }, 120);
    return () => clearTimeout(timer);
  }, [initialQuery, dec, camera]);

  const session = useStudioSessionSync({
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
    thematic: them.thematic,
    storyPins: story.storyPins,
    showJourneyLine: story.showJourneyLine,
    exportOpen,
    pinnedLocation: loc.pinnedLocation,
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
    onApplyThematic: them.handleThematicChange,
    replaceStoryPins: story.replacePins,
    onHydrateTriptych: handleHydrateTriptych,
    onHydrateRibbon: handleHydrateRibbon,
    onHydrateCompare: handleHydrateCompare,
    onHydrateDeconstruct: handleHydrateDeconstruct,
    activeWorkshops,
    suppressUrlSync:
      compareOpen ||
      triptychOpen ||
      contactSheetOpen ||
      Boolean(dec.deconstructPlates) ||
      dec.splitting ||
      Boolean(resolveDeconstructQueryInit(initialQuery)),
    showToast,
    onEscapeKey: handleEscapeKey,
  });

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

  const handleMapReady = useCallback(() => {}, []);

  const { shareUrl, solar, liveClock, toggle3D, cyclePitch, returnToCity } = session;
  const { dockClass, panelClass, dockBtn } = useMemo(
    () => getStudioChromeClasses(theme.isDarkUi),
    [theme.isDarkUi]
  );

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
          onOpenTriptych={() => setTriptychOpen(true)}
          onOpenThemeJson={() => setThemeJsonOpen(true)}
          layers={layers}
          onToggleLayer={(key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
          onChangeRoadWeight={(roadWeight) => setLayers((prev) => ({ ...prev, roadWeight }))}
          onToggleNeonGlow={(neonGlow) => setLayers((prev) => ({ ...prev, neonGlow }))}
          atmosphere={atmosphere}
          timezone={timezone}
          solar={solar}
          liveClock={liveClock}
          onChangeAtmosphere={setAtmosphere}
          savedMaps={loc.savedMaps}
          onSaveCurrentMap={loc.handleSaveCurrentMap}
          onExportProject={session.handleExportProjectFile}
          onImportProject={(file) => void session.handleImportProjectFile(file)}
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
          onClearRoute={loc.handleClearRoute}
          onChangeRouteColor={loc.handleChangeRouteColor}
          onToggleRoutePlay={loc.handleToggleRoutePlay}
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
            if (them.thematic.id !== 'none') them.handleThematicChange({ ...them.thematic, id: 'none' });
          }}
          onToggleIsolatedLayer={(id) => {
            if (them.thematic.id !== 'none') them.handleThematicChange({ ...them.thematic, id: 'none' });
            setIsolatedLayer((cur) => (cur === id ? 'all' : id));
          }}
          onToggleThematic={(id, active) => them.handleThematicChange({ ...them.thematic, id: active ? 'none' : id })}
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
        compareInitialSnapshot={compareSnapshot}
        subscribeLeftMapMove={subscribeLeftMapMove}
        onSwapLeftTheme={(nextId) => {
          setThemeId(nextId);
          setExpandedColorThemeId(null);
        }}
        onSyncCompareThematic={setCompareThematicOverride}
        onCloseCompare={() => {
          setCompareOpen(false);
          setCompareSnapshot(null);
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
        onApplyRadiusKm={session.flyToRadiusKm}
        onCloseExport={() => { setExportOpen(false); setExportInitHoliday(null); }}
        onOpenDeconstructFromFlat={() => void dec.handleStartDeconstruct(undefined, undefined, null)}
        contactSheetOpen={contactSheetOpen}
        ribbonInitialSnapshot={ribbonSnapshot}
        onCloseContactSheet={() => {
          setContactSheetOpen(false);
          setRibbonSnapshot(null);
        }}
        onSelectThemeFromSheet={(nextId) => {
          setThemeId(nextId);
          setExpandedColorThemeId(null);
        }}
        triptychOpen={triptychOpen}
        triptychInitialSnapshot={triptychSnapshot}
        onOpenTriptych={() => {
          setCompareOpen(false);
          setCompareThematicOverride(null);
          setTriptychSnapshot(null);
          setTriptychOpen(true);
        }}
        onCloseTriptych={() => {
          setTriptychOpen(false);
          setTriptychSnapshot(null);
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
            frame: opts?.holidayFrame && opts.holidayFrame !== 'none' ? opts.holidayFrame : 'pure-gold',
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
