/**
 * [INPUT]: 依赖 @/lib/themes、@/lib/deconstructEffects、@/lib/exportPackaging、@/lib/sectionAxes、@/lib/sectionGeometry，以及 ./deconstruct/* 与 ./LightboxGalleryRig
 * [OUTPUT]: 对外提供 DeconstructView 组件与 DeconstructViewProps 类型
 * [POS]: components 的 3D 城市剖面视图编排器，将 Three.js 场景、历史胶片、导出管线与辅助弹窗分别委托给 deconstruct/* 子模块
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useMemo, useRef, useState } from 'react';
import { trackShareLinkCopied } from '@/lib/analytics';
import { encodeArtworkz } from '@/lib/artworkz';
import type { CustomStoryPin } from '@/lib/customStoryPins';
import { isAdvancedEffect } from '@/lib/deconstructEffects';
import type { TerrainKind } from '@/lib/demHeightmap';
import { formatCoordinates } from '@/lib/exportPackaging';
import type { GrowthFilm } from '@/lib/growthFilm';
import type { HolidayFrameId } from '@/lib/holidayFrames';
import { buildDeconstructShareQuery } from '@/lib/ogCardModel';
import { ALL_SECTION_LAYERS } from '@/lib/sectionAxes';
import { chooseSectionGrid } from '@/lib/sectionGeometry';
import { getEffectiveThemeColors, getTheme } from '@/lib/themes';
import type {
  AtmosphereState,
  CameraState,
  CutawayStyle,
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  MapLayerVisibility,
  PlateMaskShape,
  SectionAxisId,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { useI18n } from './I18nProvider';
import { LIGHTBOX_BRIGHTNESS_STEPS, LightboxGalleryRig } from './LightboxGalleryRig';
import { DeconstructAuxModals } from './deconstruct/DeconstructAuxModals';
import { DeconstructControlDock } from './deconstruct/DeconstructControlDock';
import { DeconstructTopBar } from './deconstruct/DeconstructTopBar';
import {
  DeconstructUnfoldGallery,
  FloatingLayerPills,
} from './deconstruct/DeconstructUnfoldGallery';
import { SpatialStoryOverlay } from './deconstruct/SpatialStoryOverlay';
import { useDeconstructExport } from './deconstruct/useDeconstructExport';
import { useDeconstructHistorical } from './deconstruct/useDeconstructHistorical';
import { useDeconstructScene } from './deconstruct/useDeconstructScene';

export interface DeconstructViewProps {
  citySlug: string;
  cityName: string;
  country?: string;
  timezone?: string;
  mode?: '2d' | '3d';
  camera?: CameraState;
  layers?: MapLayerVisibility;
  atmosphere?: AtmosphereState;
  themeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  lat: number;
  lng: number;
  shareUrl?: string;
  plates: DeconstructPlate[];
  /** 与图板同取景的 GHSL 建成区十年帧序列；缺失时沙盘不显示生长膜 */
  growthFilm?: GrowthFilm | null;
  /** 用户在 Studio 放置的自定义地标钉，合并渲染至 3D 沙盘空间故事层 */
  customStoryPins?: CustomStoryPin[];
  reloading?: boolean;
  /** 初始 3D 布局（如从历史试点或分享链接一键直达纸质沙盘 slab） */
  initialLayout?: DeconstructLayout;
  /** 初始时间轴来源（usgs-htmc 试点城市可直接切入历史地形图） */
  initialFilmSource?: 'ghsl' | 'historical';
  /** 初始图板裁切遮罩形态（分享链接还原用） */
  initialMask?: PlateMaskShape;
  /** 初始时间轴图层开关（分享链接还原用） */
  initialFilmOn?: boolean;
  /** 当前剖面切分轴；切换时由 StudioWorkspace 重新截取图板 */
  sectionAxis?: SectionAxisId;
  onChangeSectionAxis?: (axis: SectionAxisId) => void;
  onChangeTheme?: (nextTheme: ThemeId) => void;
  onChangeThemeColors?: (tId: ThemeId, nextColors?: ThemeColorTriplet) => void;
  onOpenAreaPicker?: () => void;
  onShareToast?: (msg: string) => void;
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
  timezone = 'UTC',
  mode = '3d',
  camera,
  layers,
  atmosphere,
  themeId,
  themeColorOverrides,
  lat,
  lng,
  shareUrl,
  plates,
  growthFilm = null,
  customStoryPins = [],
  reloading = false,
  initialLayout = 'stack',
  initialFilmSource = 'ghsl',
  initialMask = 'plate',
  initialFilmOn,
  sectionAxis = 'vertical',
  onChangeSectionAxis,
  onChangeTheme,
  onChangeThemeColors,
  onOpenAreaPicker,
  onShareToast,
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
  const [mask, setMask] = useState<PlateMaskShape>(initialMask);
  const [spinning, setSpinning] = useState(false);
  const [spread, setSpread] = useState<number>(78);
  const [growthPlaying, setGrowthPlaying] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const hist = useDeconstructHistorical({
    citySlug,
    plates,
    growthFilm,
    initialFilmSource,
    initialFilmOn,
    customStoryPins,
  });

  // 构造双用途 3D 地形沙盘分享链接（?mode=deconstruct 供爬虫直出等轴测分层 OG 图，#artworkz= 供浏览器打开自动还原）
  const { deconstructSharePath, deconstructShareUrl } = useMemo(() => {
    const encoded = encodeArtworkz({
      citySlug,
      cityName,
      country,
      timezone,
      theme: themeId,
      customColors: themeColorOverrides[themeId],
      mode,
      camera: camera ?? { lng, lat, zoom: 11.4, bearing: 0, pitch: 35 },
      layers: layers ?? {
        hideAllLabels: false,
        showPoi: false,
        showPlaceLabels: false,
        showRoadLabels: false,
        showBuildings: true,
      },
      isolatedLayer: 'all',
      atmosphere: atmosphere ?? { live: false, minutes: 780, month: 5, weather: 'clear' },
      storyPins: customStoryPins,
      deconstruct: {
        layout,
        axis: sectionAxis,
        mask,
        filmSource: hist.filmSource,
        filmOn: hist.filmOn,
      },
    });
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://everycitymap.com';
    const ogQuery = buildDeconstructShareQuery({
      theme: themeId,
      layout,
      axis: sectionAxis,
      mask,
    });
    const hash = encoded ? `#artworkz=${encoded}` : '';
    const path = `/studio/${encodeURIComponent(citySlug)}${ogQuery}${hash}`;
    return { deconstructSharePath: path, deconstructShareUrl: `${origin}${path}` };
  }, [
    citySlug,
    cityName,
    country,
    timezone,
    themeId,
    themeColorOverrides,
    mode,
    camera,
    lng,
    lat,
    layers,
    atmosphere,
    customStoryPins,
    layout,
    sectionAxis,
    mask,
    hist.filmSource,
    hist.filmOn,
  ]);

  const handleCopyDeconstructShareLink = () => {
    if (typeof window !== 'undefined' && deconstructSharePath) {
      window.history.replaceState(null, '', deconstructSharePath);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(deconstructShareUrl).catch(() => {});
      }
    }
    setCopiedShare(true);
    trackShareLinkCopied('deconstruct', citySlug);
    onShareToast?.(m.deconstruct.shareLinkCopied);
    setTimeout(() => setCopiedShare(false), 2400);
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
    filmOn: hist.filmOn,
    filmPlaying: hist.filmPlaying,
    growthFilm: hist.activeFilm,
    storyPins: hist.mergedStoryPins,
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
    onFilmTimelineSync: (syncedFilm, nextProg) =>
      hist.setFilmTimelineState((prev) =>
        prev.film === syncedFilm && Math.abs(prev.progress - nextProg) < 0.003
          ? prev
          : { film: syncedFilm, progress: nextProg }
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
    shareUrl: deconstructShareUrl || shareUrl,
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
        shareUrl={deconstructShareUrl}
        copiedShare={copiedShare}
        onCopyShareLink={handleCopyDeconstructShareLink}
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
            hist.storyPinsOn &&
            (layout === 'slab' || layout === 'diorama') &&
            projectedStoryPins.length > 0 && (
              <SpatialStoryOverlay
                pins={projectedStoryPins}
                activeYear={hist.activeStoryYear}
                selectedPinId={hist.selectedPinId}
                isDarkUi={theme.isDarkUi}
                onSelectPin={hist.setSelectedPinId}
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
          filmOn={hist.filmOn}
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
          onToggleFilm={() => hist.setFilmOn((v) => !v)}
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

      <DeconstructAuxModals
        exp={exp}
        hist={hist}
        sceneControls={sceneControls}
        exportStep={exportStep}
        onSetExportStep={setExportStep}
        frameBoxRef={frameBoxRef}
        frameTool={frameTool}
        onSetFrameTool={setFrameTool}
        zoomPercent={zoomPercent}
        onZoom={zoomStack}
        onResetOrbit={resetOrbit}
        layout={layout}
        platesCount={plates.length}
        coordinatesFormatted={coordinatesFormatted}
        glassPill={glassPill}
        menusOpen={effectsMenuOpen || reelMenuOpen || layersMenuOpen}
        lightboxPlate={lightboxPlate}
        onCloseLightbox={() => setLightboxPlate(null)}
        citySlug={citySlug}
        cityName={cityName}
        country={country}
        themeId={themeId}
        lat={lat}
        lng={lng}
        isDarkUi={theme.isDarkUi}
        deconstructBgInner={theme.palette.deconstructBgInner}
        onOpenAreaPicker={onOpenAreaPicker}
        onSwitchToFlatExport={onSwitchToFlatExport}
      />
    </div>
  );
}
