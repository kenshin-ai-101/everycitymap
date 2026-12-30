/**
 * [INPUT]: 依赖 @/lib/themes、@/lib/deconstructEffects、@/lib/exportEngine、@/lib/historicalPlaces、@/lib/historicalFilm、@/lib/sectionAxes、@/lib/sectionGeometry，以及 ./deconstruct/* 与 ./LightboxGalleryRig、./FormatCompareModal、./ShareModal
 * [OUTPUT]: 对外提供 DeconstructView 组件与 DeconstructViewProps 类型
 * [POS]: components 的 3D 城市剖面视图编排器，将 Three.js 场景与导出管线分别委托给 deconstruct/useDeconstructScene 与 deconstruct/useDeconstructExport，并挂载空间故事标注与历史地形图试点
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { isAdvancedEffect } from '@/lib/deconstructEffects';
import type { TerrainKind } from '@/lib/demHeightmap';
import { formatCoordinates } from '@/lib/exportEngine';
import type { GrowthFilm } from '@/lib/growthFilm';
import { captureHistoricalMapFilm } from '@/lib/historicalFilm';
import { getHistoricalPlace } from '@/lib/historicalPlaces';
import type { HolidayFrameId } from '@/lib/holidayFrames';
import { ALL_SECTION_LAYERS } from '@/lib/sectionAxes';
import { chooseSectionGrid } from '@/lib/sectionGeometry';
import { getEffectiveThemeColors, getTheme } from '@/lib/themes';
import type {
  CutawayStyle,
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  PlateMaskShape,
  SectionAxisId,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { FormatCompareModal } from './FormatCompareModal';
import { useI18n } from './I18nProvider';
import { LIGHTBOX_BRIGHTNESS_STEPS, LightboxGalleryRig } from './LightboxGalleryRig';
import { ShareModal } from './ShareModal';
import { DeconstructControlDock } from './deconstruct/DeconstructControlDock';
import { DeconstructExportOverlay } from './deconstruct/DeconstructExportOverlay';
import { DeconstructTopBar } from './deconstruct/DeconstructTopBar';
import {
  DeconstructUnfoldGallery,
  FloatingLayerPills,
  LayerLightboxModal,
} from './deconstruct/DeconstructUnfoldGallery';
import { GrowthTimelineBar } from './deconstruct/GrowthTimelineBar';
import { SpatialStoryOverlay } from './deconstruct/SpatialStoryOverlay';
import { useDeconstructExport } from './deconstruct/useDeconstructExport';
import { useDeconstructScene } from './deconstruct/useDeconstructScene';

export interface DeconstructViewProps {
  citySlug: string;
  cityName: string;
  country?: string;
  themeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  lat: number;
  lng: number;
  shareUrl?: string;
  plates: DeconstructPlate[];
  /** 与图板同取景的 GHSL 建成区十年帧序列；缺失时沙盘不显示生长膜 */
  growthFilm?: GrowthFilm | null;
  reloading?: boolean;
  /** 初始 3D 布局（如从历史试点一键直达纸质沙盘 slab） */
  initialLayout?: DeconstructLayout;
  /** 初始时间轴来源（usgs-htmc 试点城市可直接切入历史地形图） */
  initialFilmSource?: 'ghsl' | 'historical';
  /** 当前剖面切分轴；切换时由 StudioWorkspace 重新截取图板 */
  sectionAxis?: SectionAxisId;
  onChangeSectionAxis?: (axis: SectionAxisId) => void;
  onChangeTheme?: (nextTheme: ThemeId) => void;
  onChangeThemeColors?: (tId: ThemeId, nextColors?: ThemeColorTriplet) => void;
  onOpenAreaPicker?: () => void;
  onSwitchToFlatExport?: (opts?: {
    holidayFrame?: HolidayFrameId;
    holidayGreeting?: string;
  }) => void;
  onClose: () => void;
}

export function DeconstructView({
  citySlug,
  cityName,
  country = '',
  themeId,
  themeColorOverrides,
  lat,
  lng,
  shareUrl,
  plates,
  growthFilm = null,
  reloading = false,
  initialLayout = 'stack',
  initialFilmSource = 'ghsl',
  sectionAxis = 'vertical',
  onChangeSectionAxis,
  onChangeTheme,
  onChangeThemeColors,
  onOpenAreaPicker,
  onSwitchToFlatExport,
  onClose,
}: DeconstructViewProps) {
  const { m } = useI18n();
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const activeColors = useMemo(
    () => getEffectiveThemeColors(themeId, themeColorOverrides[themeId]),
    [themeId, themeColorOverrides]
  );

  // 舞台布局、特效与交互态
  const [layout, setLayout] = useState<DeconstructLayout>(initialLayout);
  const [cutawayStyle, setCutawayStyle] = useState<CutawayStyle>('diagonal');
  const [lightboxLit, setLightboxLit] = useState<boolean>(true);
  const [lightboxBrightness, setLightboxBrightness] = useState<number>(1.0);
  const [bookPageIdx, setBookPageIdx] = useState<number>(() => Math.max(0, plates.length - 5));
  const [bookAutoFlip, setBookAutoFlip] = useState<boolean>(false);
  const [mask, setMask] = useState<PlateMaskShape>('plate');
  const [spinning, setSpinning] = useState(false);
  const [spread, setSpread] = useState<number>(78);
  const [growthPlaying, setGrowthPlaying] = useState(false);
  const [filmOn, setFilmOn] = useState(true);
  const [filmPlaying, setFilmPlaying] = useState(false);
  const [filmSource, setFilmSource] = useState<'ghsl' | 'historical'>(initialFilmSource);
  const [historicalFilmState, setHistoricalFilmState] = useState<{
    key: string;
    film: GrowthFilm | null;
    loading: boolean;
  }>({ key: '', film: null, loading: false });
  const [storyPinsOn, setStoryPinsOn] = useState(true);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  const historicalPlace = useMemo(() => getHistoricalPlace(citySlug), [citySlug]);
  const hasHistoricalPilot = historicalPlace?.pilotMode === 'usgs-htmc';
  const historicalFilmKey = `${citySlug}:${plates[0]?.bbox?.join(',') ?? ''}`;
  const historicalFilm =
    historicalFilmState.key === historicalFilmKey ? historicalFilmState.film : null;
  const historicalLoading =
    historicalFilmState.key === historicalFilmKey && historicalFilmState.loading;
  const activeFilm =
    filmSource === 'historical' && historicalFilm ? historicalFilm : growthFilm;

  const [filmTimelineState, setFilmTimelineState] = useState<{
    film: GrowthFilm | null;
    progress: number;
  }>({ film: null, progress: 1 });
  const filmProgress =
    filmTimelineState.film === activeFilm ? filmTimelineState.progress : 1;

  const historicalReqRef = useRef(0);
  const autoHistFetchedRef = useRef(false);

  const triggerHistoricalFetch = (targetKey: string) => {
    if (!hasHistoricalPilot || !historicalPlace || !plates[0]?.bbox) return;
    const reqId = ++historicalReqRef.current;
    setHistoricalFilmState({ key: targetKey, film: null, loading: true });
    void captureHistoricalMapFilm({
      place: historicalPlace,
      bbox: plates[0].bbox,
    }).then((film) => {
      if (historicalReqRef.current !== reqId) return;
      setHistoricalFilmState({ key: targetKey, film, loading: false });
    });
  };

  useEffect(() => {
    if (
      initialFilmSource !== 'historical' ||
      autoHistFetchedRef.current ||
      !hasHistoricalPilot ||
      !historicalPlace ||
      !plates[0]?.bbox
    ) {
      return;
    }
    autoHistFetchedRef.current = true;
    const reqId = ++historicalReqRef.current;
    const targetKey = historicalFilmKey;
    const bbox = plates[0].bbox;
    void captureHistoricalMapFilm({ place: historicalPlace, bbox }).then((film) => {
      if (historicalReqRef.current !== reqId) return;
      setHistoricalFilmState({ key: targetKey, film, loading: false });
    });
  }, [initialFilmSource, hasHistoricalPilot, historicalPlace, historicalFilmKey, plates]);

  const handleChangeFilmSource = (next: 'ghsl' | 'historical') => {
    setFilmSource(next);
    setFilmPlaying(false);
    setSelectedPinId(null);
    if (next === 'historical' && !historicalFilm && !historicalLoading) {
      triggerHistoricalFetch(historicalFilmKey);
    }
  };

  const [visibleLayers, setVisibleLayers] = useState<Record<DeconstructLayerId, boolean>>(
    () =>
      Object.fromEntries(ALL_SECTION_LAYERS.map((l) => [l.id, true])) as Record<
        DeconstructLayerId,
        boolean
      >
  );
  const [hoveredLayer, setHoveredLayer] = useState<DeconstructLayerId | null>(null);
  const [pinnedLayer, setPinnedLayer] = useState<DeconstructLayerId | null>(null);
  const [lightboxPlate, setLightboxPlate] = useState<DeconstructPlate | null>(null);

  // 顶栏与底栏浮层开关
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [effectsMenuOpen, setEffectsMenuOpen] = useState(false);
  const [reelMenuOpen, setReelMenuOpen] = useState(false);
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);

  const frameBoxRef = useRef<HTMLDivElement | null>(null);
  const coordinatesFormatted = useMemo(() => formatCoordinates(lat, lng), [lat, lng]);
  const unfoldGrid = useMemo(() => chooseSectionGrid(plates.length, 1.6), [plates.length]);
  const activeLayerCount = useMemo(
    () => plates.filter((pl) => visibleLayers[pl.id]).length,
    [plates, visibleLayers]
  );

  const [exportStep, setExportStep] = useState<0 | 1 | 2>(0);
  const [frameTool, setFrameTool] = useState<'rotate' | 'move'>('rotate');
  const [zoomPercent, setZoomPercent] = useState(100);
  const focusedLayer = exportStep === 0 ? hoveredLayer ?? pinnedLayer : null;

  const {
    mountRef,
    controls: sceneControls,
    demData,
    demLoading,
    projectedLabels,
    projectedStoryPins,
  } = useDeconstructScene({
    plates,
    cityName,
    coordinatesFormatted,
    lat,
    lng,
    isDarkUi: theme.isDarkUi,
    accentColor: activeColors[2],
    layout,
    cutawayStyle,
    lightboxLit,
    lightboxBrightness,
    bookPageIdx,
    bookAutoFlip,
    growthPlaying,
    mask,
    spinning,
    spread,
    visibleLayers,
    focusedLayer,
    hoveredLayer,
    exportStep,
    frameTool,
    filmOn,
    filmPlaying,
    growthFilm: activeFilm,
    storyPins: historicalPlace?.pins,
    onWebglFallbackToUnfold: () => setLayout('unfold'),
    onHoverLayerChange: (id) => setHoveredLayer(id),
    onTogglePinLayer: (id) =>
      setPinnedLayer((cur) => (id ? (cur === id ? null : id) : null)),
    onBookFlipClick: (forward) => {
      setBookAutoFlip(false);
      setBookPageIdx((cur) =>
        forward
          ? (cur - 1 + plates.length) % plates.length
          : (cur + 1) % plates.length
      );
    },
    onZoomPercentChange: (pct) => setZoomPercent((prev) => (prev === pct ? prev : pct)),
    onFilmTimelineSync: (activeFilm, nextProg) =>
      setFilmTimelineState((prev) =>
        prev.film === activeFilm && Math.abs(prev.progress - nextProg) < 0.003
          ? prev
          : { film: activeFilm, progress: nextProg }
      ),
  });

  const handleLayoutChange = (next: DeconstructLayout) => {
    setLayout(next);
    setHoveredLayer(null);
    setPinnedLayer(null);
    sceneControls.resetHoverSource();
    if (next === 'fan') {
      setBookAutoFlip(false);
      setBookPageIdx(Math.max(0, plates.length - 5));
    } else {
      setBookAutoFlip(false);
    }
    if (next === 'lightbox') {
      setLightboxLit(true);
      setLightboxBrightness(1.0);
    }
    if (next !== 'unfold') {
      sceneControls.applyOrbitPreset(next, plates.length);
    }
  };

  const clearInteractiveOverlays = () => {
    setLayersMenuOpen(false);
    setThemeMenuOpen(false);
    setEffectsMenuOpen(false);
    setReelMenuOpen(false);
    setSpinning(false);
    setGrowthPlaying(false);
    setHoveredLayer(null);
    setPinnedLayer(null);
  };

  const exp = useDeconstructExport({
    citySlug,
    cityName,
    themeId,
    activeColors,
    deconstructBg: theme.palette.deconstructBg,
    deconstructBgInner: theme.palette.deconstructBgInner,
    lat,
    lng,
    shareUrl,
    plates,
    visibleLayers,
    mask,
    layout,
    exportStep,
    onSetExportStep: setExportStep,
    frameBoxRef,
    sceneControls,
    onEnsureStackLayout: () => handleLayoutChange('stack'),
    onClearInteractiveOverlays: clearInteractiveOverlays,
    onCloseReelMenu: () => setReelMenuOpen(false),
  });

  const resetOrbit = () => {
    if (layout === 'unfold') {
      exp.setUnfoldZoom(1);
      exp.setUnfoldPan({ x: 0, y: 0 });
      return;
    }
    sceneControls.applyOrbitPreset(layout, plates.length);
    setZoomPercent(100);
    setHoveredLayer(null);
    setPinnedLayer(null);
    sceneControls.resetHoverSource();
  };

  const zoomStack = (delta: number) => {
    if (layout === 'unfold') {
      exp.setUnfoldZoom((z) =>
        Math.max(0.55, Math.min(1.85, Number((z - delta * 0.14).toFixed(2))))
      );
      return;
    }
    sceneControls.zoomCamera(delta);
  };

  const handleToggleGrowthAnimation = () => {
    if (layout === 'unfold') handleLayoutChange('stack');
    setGrowthPlaying((prev) => {
      const next = !prev;
      if (next) sceneControls.markGrowthStarted();
      return next;
    });
  };

  const getTerrainKindLabel = (kind: TerrainKind): string => {
    switch (kind) {
      case 'plain':
        return m.deconstruct.terrainPlain;
      case 'basin':
        return m.deconstruct.terrainBasin;
      case 'mountain':
        return m.deconstruct.terrainMountain;
      case 'hills':
      default:
        return m.deconstruct.terrainHills;
    }
  };

  const handleStepLightboxBrightness = (delta: -1 | 1) => {
    if (!lightboxLit) {
      if (delta > 0) {
        setLightboxLit(true);
        setLightboxBrightness(LIGHTBOX_BRIGHTNESS_STEPS[0]);
      }
      return;
    }
    const idx = LIGHTBOX_BRIGHTNESS_STEPS.findIndex(
      (v) => Math.abs(v - lightboxBrightness) < 0.06
    );
    const cur = idx >= 0 ? idx : LIGHTBOX_BRIGHTNESS_STEPS.length - 1;
    const nextIdx = cur + delta;
    if (nextIdx < 0) {
      setLightboxLit(false);
    } else {
      setLightboxBrightness(
        LIGHTBOX_BRIGHTNESS_STEPS[Math.min(LIGHTBOX_BRIGHTNESS_STEPS.length - 1, nextIdx)]
      );
    }
  };

  const glassPill = theme.isDarkUi
    ? 'border border-white/15 bg-[#151922]/85 text-white shadow-xl backdrop-blur-xl'
    : 'border border-black/8 bg-white/90 text-neutral-900 shadow-[0_6px_26px_rgba(15,23,42,0.10)] backdrop-blur-xl';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden select-none transition-[background] duration-700"
      style={{
        background:
          layout === 'lightbox' && lightboxLit
            ? 'radial-gradient(ellipse 68% 58% at 50% 18%, #2e241b 0%, #141110 48%, #070709 100%)'
            : `radial-gradient(circle at 50% 46%, ${theme.palette.deconstructBgInner} 0%, ${theme.palette.deconstructBg} 100%)`,
      }}
    >
      <DeconstructTopBar
        cityName={cityName}
        themeId={themeId}
        activeColors={activeColors}
        themeColorOverrides={themeColorOverrides}
        isDarkUi={theme.isDarkUi}
        glassPill={glassPill}
        reloading={reloading}
        themeMenuOpen={themeMenuOpen}
        onToggleThemeMenu={() => setThemeMenuOpen((v) => !v)}
        onChangeTheme={onChangeTheme}
        onChangeThemeColors={onChangeThemeColors}
        sectionAxis={sectionAxis}
        onChangeSectionAxis={onChangeSectionAxis}
        layout={layout}
        exportStep={exportStep}
        plates={plates}
        hoveredLayer={hoveredLayer}
        focusedLayer={focusedLayer}
        bookPageIdx={bookPageIdx}
        bookAutoFlip={bookAutoFlip}
        onBookPrevPage={() => {
          setBookAutoFlip(false);
          setBookPageIdx((cur) => (cur + 1) % plates.length);
        }}
        onBookNextPage={() => {
          setBookAutoFlip(false);
          setBookPageIdx((cur) => (cur - 1 + plates.length) % plates.length);
        }}
        onToggleBookAutoFlip={() => {
          setBookAutoFlip((prev) => {
            const next = !prev;
            if (next) sceneControls.markBookAutoStarted();
            return next;
          });
        }}
        demLoading={demLoading}
        demData={demData}
        getTerrainKindLabel={getTerrainKindLabel}
        onClose={onClose}
      />

      {layout === 'lightbox' && (
        <LightboxGalleryRig
          lit={lightboxLit}
          brightness={lightboxBrightness}
          showRemote={exportStep === 0}
          onTogglePower={() => setLightboxLit((v) => !v)}
          onStepBrightness={handleStepLightboxBrightness}
          labels={{
            lampOn: m.deconstruct.lightboxLampOn,
            lampOff: m.deconstruct.lightboxLampOff,
            turnOn: m.deconstruct.lightboxTurnOn,
            turnOff: m.deconstruct.lightboxTurnOff,
            brightness: m.deconstruct.lightboxBrightness,
          }}
        />
      )}

      {layout !== 'unfold' ? (
        <div key="stage-3d" className="relative flex-1 overflow-hidden">
          <div ref={mountRef} className="h-full w-full" />
          {exportStep === 0 && layout !== 'slab' && (
            <FloatingLayerPills
              labels={projectedLabels}
              plates={plates}
              layout={layout}
              hoveredLayer={hoveredLayer}
              focusedLayer={focusedLayer}
              bookPageIdx={bookPageIdx}
              isDarkUi={theme.isDarkUi}
              onEnterPill={(id) => {
                sceneControls.setHoverPill(id);
                setHoveredLayer(id);
                if (layout === 'fan') setBookAutoFlip(false);
              }}
              onLeavePill={() => {
                if (sceneControls.clearHoverPill()) setHoveredLayer(null);
              }}
              onClickPill={(id) => {
                if (layout === 'fan') {
                  const pIdx = plates.findIndex((p) => p.id === id);
                  if (pIdx >= 0) {
                    setBookAutoFlip(false);
                    setBookPageIdx(pIdx);
                  }
                  return;
                }
                setPinnedLayer((cur) => (cur === id ? null : id));
              }}
            />
          )}
          {exportStep === 0 &&
            storyPinsOn &&
            (layout === 'slab' || layout === 'diorama') &&
            projectedStoryPins.length > 0 && (
              <SpatialStoryOverlay
                pins={projectedStoryPins}
                activeYear={
                  activeFilm && activeFilm.years.length >= 2 && filmOn
                    ? Math.round(
                        activeFilm.years[0] +
                          (activeFilm.years[activeFilm.years.length - 1] - activeFilm.years[0]) *
                            filmProgress
                      )
                    : null
                }
                selectedPinId={selectedPinId}
                isDarkUi={theme.isDarkUi}
                onSelectPin={setSelectedPinId}
              />
            )}
        </div>
      ) : (
        <DeconstructUnfoldGallery
          plates={plates}
          visibleLayers={visibleLayers}
          unfoldGrid={unfoldGrid}
          citySlug={citySlug}
          cityName={cityName}
          themeId={themeId}
          cardBgHex={activeColors[0]}
          mask={mask}
          isDarkUi={theme.isDarkUi}
          exportStep={exportStep}
          unfoldZoom={exp.unfoldZoom}
          unfoldPan={exp.unfoldPan}
          onSetUnfoldPan={exp.setUnfoldPan}
          onSetUnfoldZoom={exp.setUnfoldZoom}
          onInspectPlate={setLightboxPlate}
        />
      )}

      {lightboxPlate && exportStep === 0 && (
        <LayerLightboxModal
          plate={lightboxPlate}
          citySlug={citySlug}
          themeId={themeId}
          isDarkUi={theme.isDarkUi}
          onClose={() => setLightboxPlate(null)}
        />
      )}

      <DeconstructExportOverlay
        exportStep={exportStep}
        cityName={cityName}
        platesCount={plates.length}
        isDarkUi={theme.isDarkUi}
        layout={layout}
        coordinatesFormatted={coordinatesFormatted}
        frameBoxRef={frameBoxRef}
        frameBoxStyle={exp.frameBoxStyle}
        frameTool={frameTool}
        onSetFrameTool={setFrameTool}
        zoomPercent={zoomPercent}
        unfoldZoom={exp.unfoldZoom}
        onZoom={zoomStack}
        onResetOrbit={resetOrbit}
        formatMenuOpen={exp.formatMenuOpen}
        onSetFormatMenuOpen={exp.setFormatMenuOpen}
        sizeDropdownOpen={exp.sizeDropdownOpen}
        onSetSizeDropdownOpen={exp.setSizeDropdownOpen}
        titleEditorOpen={exp.titleEditorOpen}
        onSetTitleEditorOpen={exp.setTitleEditorOpen}
        holidayMenuOpen={exp.holidayMenuOpen}
        onSetHolidayMenuOpen={exp.setHolidayMenuOpen}
        exportCategory={exp.exportCategory}
        onChangeCategory={exp.handleExportCategoryChange}
        categoryPresets={exp.categoryPresets}
        activePreset={exp.activePreset}
        onSelectPreset={(id) => {
          exp.setExportPresetId(id);
          exp.setSwapOrient(false);
        }}
        swapOrient={exp.swapOrient}
        onToggleSwapOrient={() => exp.setSwapOrient((v) => !v)}
        showCityName={exp.showCityName}
        onToggleShowCityName={() => exp.setShowCityName((v) => !v)}
        posterTitle={exp.posterTitle}
        onChangePosterTitle={exp.setPosterTitle}
        posterSubtitle={exp.posterSubtitle}
        onChangePosterSubtitle={exp.setPosterSubtitle}
        showPosterCoords={exp.showPosterCoords}
        onToggleShowPosterCoords={() => exp.setShowPosterCoords((v) => !v)}
        showPosterCallouts={exp.showPosterCallouts}
        onToggleShowPosterCallouts={() => exp.setShowPosterCallouts((v) => !v)}
        giftMark={exp.giftMark}
        onChangeGiftMark={exp.setGiftMark}
        holidayFrame={exp.holidayFrame}
        onChangeHolidayFrame={exp.setHolidayFrame}
        holidayGreeting={exp.holidayGreeting}
        onChangeHolidayGreeting={exp.setHolidayGreeting}
        onToggleHolidayMenu={exp.handleToggleHolidayMenu}
        onOpenAreaPicker={onOpenAreaPicker}
        onContinueToStep2={exp.handleContinueToStep2}
        onSetExportStep={setExportStep}
        exportPreviewUrl={exp.exportPreviewUrl}
        exportQuality={exp.exportQuality}
        onSelectQuality={exp.setExportQuality}
        exportTierDims={exp.exportTierDims}
        exportingHd={exp.exportingHd}
        exportProgress={exp.exportProgress}
        exportStatus={exp.exportStatus}
        downloadingZip={exp.downloadingZip}
        onDownloadHighRes={() => void exp.handleDownloadHighResPoster()}
        onDownloadZip={() => void exp.handleDownloadZip()}
        onOpenCompare={() => exp.setCompareModalOpen(true)}
        onSwitchToFlatExport={onSwitchToFlatExport}
      />

      {exportStep === 0 &&
        !effectsMenuOpen &&
        !reelMenuOpen &&
        !layersMenuOpen &&
        (layout === 'slab' || layout === 'diorama') &&
        ((activeFilm && activeFilm.years.length > 1 && filmOn) ||
          hasHistoricalPilot ||
          (historicalPlace?.pins.length ?? 0) > 0) && (
          <GrowthTimelineBar
            growthFilm={filmOn ? activeFilm : null}
            filmProgress={filmProgress}
            filmPlaying={filmPlaying}
            isDarkUi={theme.isDarkUi}
            glassPill={glassPill}
            hasHistoricalPilot={hasHistoricalPilot}
            filmSource={filmSource}
            historicalLoading={historicalLoading}
            onChangeFilmSource={handleChangeFilmSource}
            storyPinsCount={historicalPlace?.pins.length ?? 0}
            storyPinsOn={storyPinsOn}
            onToggleStoryPins={() => setStoryPinsOn((v) => !v)}
            onTogglePlay={() => {
              if (!activeFilm) return;
              if (!filmPlaying && filmProgress >= 0.995) {
                sceneControls.setFilmProgress(0);
                setFilmTimelineState({ film: activeFilm, progress: 0 });
              }
              setFilmPlaying((p) => !p);
            }}
            onScrub={(next) => {
              if (!activeFilm) return;
              setFilmPlaying(false);
              sceneControls.setFilmProgress(next);
              setFilmTimelineState({ film: activeFilm, progress: next });
            }}
          />
        )}

      {exportStep === 0 && (
        <DeconstructControlDock
          plates={plates}
          visibleLayers={visibleLayers}
          activeLayerCount={activeLayerCount}
          layout={layout}
          cutawayStyle={cutawayStyle}
          mask={mask}
          spinning={spinning}
          spread={spread}
          isDarkUi={theme.isDarkUi}
          glassPill={glassPill}
          reloading={reloading}
          downloadingZip={exp.downloadingZip}
          demLoading={demLoading}
          demData={demData}
          getTerrainKindLabel={getTerrainKindLabel}
          growthFilm={growthFilm}
          filmOn={filmOn}
          growthPlaying={growthPlaying}
          reelChoreography={exp.reelChoreography}
          recordingKind={exp.recordingKind}
          recordingProgress={exp.recordingProgress}
          effectsMenuOpen={effectsMenuOpen}
          reelMenuOpen={reelMenuOpen}
          layersMenuOpen={layersMenuOpen}
          onSelectLayout={(next) => {
            if (!isAdvancedEffect(next)) {
              setEffectsMenuOpen(false);
              setReelMenuOpen(false);
            }
            handleLayoutChange(next);
          }}
          onSelectCutawayStyle={setCutawayStyle}
          onChangeMask={setMask}
          onToggleSpin={() => {
            if (layout === 'unfold') handleLayoutChange('stack');
            setSpinning((s) => !s);
          }}
          onChangeSpread={setSpread}
          onToggleFilm={() => setFilmOn((v) => !v)}
          onToggleEffectsMenu={() => {
            setLayersMenuOpen(false);
            setThemeMenuOpen(false);
            setReelMenuOpen(false);
            setEffectsMenuOpen((v) => !v);
          }}
          onToggleReelMenu={() => {
            setLayersMenuOpen(false);
            setThemeMenuOpen(false);
            setEffectsMenuOpen(false);
            setReelMenuOpen((v) => !v);
          }}
          onToggleLayersMenu={() => {
            setThemeMenuOpen(false);
            setEffectsMenuOpen(false);
            setReelMenuOpen(false);
            setLayersMenuOpen((v) => !v);
          }}
          onToggleGrowth={handleToggleGrowthAnimation}
          onSelectChoreography={exp.setReelChoreography}
          onExportHdVideo={() => void exp.runReelRecording('hd')}
          onRecordReel={(kind) => void exp.runReelRecording(kind)}
          onZoom={zoomStack}
          onResetOrbit={resetOrbit}
          onToggleLayer={(id) =>
            setVisibleLayers((prev) => ({ ...prev, [id]: !prev[id] }))
          }
          onOpenAreaPicker={onOpenAreaPicker}
          onOpenShare={exp.openShareModal}
          onOpenDownload={exp.handleOpenDownloadFraming}
        />
      )}

      {exp.downloadToast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-[60] -translate-x-1/2">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-black/10 bg-white px-5 py-3 text-xs font-semibold text-neutral-950 shadow-[0_12px_36px_rgba(15,23,42,0.18)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 fill-neutral-950 text-white" />
            <span>{exp.downloadToast}</span>
          </div>
        </div>
      )}

      <FormatCompareModal
        open={exp.compareModalOpen}
        onClose={() => exp.setCompareModalOpen(false)}
        cityName={cityName}
        presetName={exp.activePreset.name}
        dims1080={`${exp.exportTierDims['1080p'].width} × ${exp.exportTierDims['1080p'].height} px`}
        dimsPrint={`${exp.exportTierDims.print.width} × ${exp.exportTierDims.print.height} px`}
        dims8k={`${exp.exportTierDims['8k'].width} × ${exp.exportTierDims['8k'].height} px`}
        selectedQuality={exp.exportQuality}
        onSelectQuality={exp.setExportQuality}
        onDownloadZip={() => void exp.handleDownloadZip()}
        onDownloadUnfolded={() => void exp.handleDownloadUnfoldedPng()}
      />

      <ShareModal
        open={exp.shareModalOpen}
        onClose={exp.closeShareModal}
        getArtworkSource={exp.captureShareArtworkSource}
        artworkFit={exp.sharePosterDataUrl ? 'contain' : 'cover'}
        artworkBg={theme.palette.deconstructBgInner}
        postDownloadBanner={exp.postDownloadBanner}
        citySlug={citySlug}
        cityName={cityName}
        country={country}
        themeId={themeId}
        lat={lat}
        lng={lng}
        shareUrl={exp.resolvedShareUrl}
        initialStyle={exp.holidayFrame === 'none' ? 'classic' : exp.holidayFrame}
        initialHolidayGreeting={exp.holidayGreeting}
      />
    </div>
  );
}
