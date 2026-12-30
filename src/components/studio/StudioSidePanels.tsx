/**
 * [INPUT]: 依赖 ../ThematicPanel、./StudioThemePanel、./StudioLayersAtmospherePanels、./StudioSavedRoutesPanels、./StudioStoryPinsPanel、./StudioLeftDock 与 @/lib/* 类型
 * [OUTPUT]: 对外提供 StudioSidePanels，集中分发左侧工具坞对应的 7 个可折叠侧边栏面板
 * [POS]: components/studio 的左侧浮动面板宿主容器，由 StudioWorkspace 挂载以保持主编排器体积精简
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { SolarInfo } from '@/lib/atmosphere';
import type { CustomStoryPin } from '@/lib/customStoryPins';
import type { ThematicState } from '@/lib/thematic';
import type {
  AtmosphereState,
  GpxRoute,
  MapLayerVisibility,
  RoadWeightStyle,
  SavedMap,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { ThematicPanel } from '../ThematicPanel';
import {
  StudioAtmospherePanel,
  StudioLayersPanel,
} from './StudioLayersAtmospherePanels';
import type { LeftPanelId } from './StudioLeftDock';
import {
  StudioRoutesPanel,
  StudioSavedMapsPanel,
} from './StudioSavedRoutesPanels';
import { StudioStoryPinsPanel } from './StudioStoryPinsPanel';
import { StudioThemePanel } from './StudioThemePanel';

export interface StudioSidePanelsProps {
  activePanel: Exclude<LeftPanelId, null>;
  panelClass: string;
  citySlug: string;
  themeId: ThemeId;
  isDarkUi: boolean;
  themeColorOverrides: ThemeColorOverrides;
  expandedColorThemeId: ThemeId | null;
  onSetExpandedColorThemeId: (
    next: ThemeId | null | ((cur: ThemeId | null) => ThemeId | null)
  ) => void;
  onSelectTheme: (next: ThemeId) => void;
  onChangeThemeColors: (tId: ThemeId, nextColors?: ThemeColorTriplet) => void;
  onOpenContactSheet: () => void;
  onOpenTriptych: () => void;
  onOpenThemeJson: () => void;
  layers: MapLayerVisibility;
  onToggleLayer: (
    key: 'hideAllLabels' | 'showPoi' | 'showPlaceLabels' | 'showRoadLabels' | 'showBuildings'
  ) => void;
  onChangeRoadWeight: (weight: RoadWeightStyle) => void;
  onToggleNeonGlow: (next: boolean) => void;
  atmosphere: AtmosphereState;
  timezone: string;
  solar: SolarInfo;
  liveClock: { dateText: string; minutes: number; month: number };
  onChangeAtmosphere: (
    next: AtmosphereState | ((prev: AtmosphereState) => AtmosphereState)
  ) => void;
  savedMaps: SavedMap[];
  onSaveCurrentMap: () => void;
  onExportProject: () => void;
  onImportProject: (file: File) => void;
  onOpenSavedMap: (item: SavedMap) => void;
  onDeleteSavedMap: (id: string) => void;
  thematic: ThematicState;
  mapZoom: number;
  onThematicChange: (next: ThematicState) => void;
  onCityGrowthYearChange: (year: number) => void;
  onOpenHistoricalSlab: () => void;
  storyPins: CustomStoryPin[];
  showJourneyLine: boolean;
  pinPlacementMode: boolean;
  onTogglePlacementMode: () => void;
  onDropPinAtCenter: () => void;
  onToggleJourneyLine: () => void;
  onUpdatePin: (id: string, patch: Partial<Omit<CustomStoryPin, 'id'>>) => void;
  onDeletePin: (id: string) => void;
  onMovePin: (id: string, dir: -1 | 1) => void;
  onFlyToPin: (pin: CustomStoryPin) => void;
  onOpenPins3dSlab: () => void;
  activeRoute: GpxRoute | null;
  routePlaying: boolean;
  routeProgress: number;
  onUploadGpx: (file: File) => void;
  onClearRoute: () => void;
  onChangeRouteColor: (col: string) => void;
  onToggleRoutePlay: () => void;
  onLoadSampleRoute: (route: GpxRoute) => void;
  onClose: () => void;
}

export function StudioSidePanels(props: StudioSidePanelsProps) {
  const { activePanel, panelClass, isDarkUi, onClose } = props;

  return (
    <section
      className={`fixed left-[68px] top-4 z-20 max-h-[calc(100vh-148px)] w-[280px] overflow-y-auto rounded-2xl p-4 ${panelClass}`}
    >
      {activePanel === 'theme' && (
        <StudioThemePanel
          themeId={props.themeId}
          isDarkUi={isDarkUi}
          themeColorOverrides={props.themeColorOverrides}
          expandedColorThemeId={props.expandedColorThemeId}
          onSetExpandedColorThemeId={props.onSetExpandedColorThemeId}
          onSelectTheme={props.onSelectTheme}
          onChangeThemeColors={props.onChangeThemeColors}
          onOpenContactSheet={props.onOpenContactSheet}
          onOpenTriptych={props.onOpenTriptych}
          onOpenThemeJson={props.onOpenThemeJson}
          onClose={onClose}
        />
      )}

      {activePanel === 'layers' && (
        <StudioLayersPanel
          themeId={props.themeId}
          layers={props.layers}
          isDarkUi={isDarkUi}
          onToggleLayer={props.onToggleLayer}
          onChangeRoadWeight={props.onChangeRoadWeight}
          onToggleNeonGlow={props.onToggleNeonGlow}
          onClose={onClose}
        />
      )}

      {activePanel === 'atmosphere' && (
        <StudioAtmospherePanel
          atmosphere={props.atmosphere}
          timezone={props.timezone}
          solar={props.solar}
          liveClock={props.liveClock}
          onChangeAtmosphere={props.onChangeAtmosphere}
          onClose={onClose}
        />
      )}

      {activePanel === 'saved' && (
        <StudioSavedMapsPanel
          savedMaps={props.savedMaps}
          isDarkUi={isDarkUi}
          onSaveCurrent={props.onSaveCurrentMap}
          onExportProject={props.onExportProject}
          onImportProject={props.onImportProject}
          onOpenSaved={props.onOpenSavedMap}
          onDeleteSaved={props.onDeleteSavedMap}
          onClose={onClose}
        />
      )}

      {activePanel === 'stories' && (
        <ThematicPanel
          value={props.thematic}
          onChange={props.onThematicChange}
          onCityGrowthYearChange={props.onCityGrowthYearChange}
          onClose={onClose}
          isDark={isDarkUi}
          zoom={props.mapZoom}
          citySlug={props.citySlug}
          onOpenHistoricalSlab={props.onOpenHistoricalSlab}
        />
      )}

      {activePanel === 'pins' && (
        <StudioStoryPinsPanel
          pins={props.storyPins}
          showJourneyLine={props.showJourneyLine}
          pinPlacementMode={props.pinPlacementMode}
          isDarkUi={isDarkUi}
          onTogglePlacementMode={props.onTogglePlacementMode}
          onDropAtCenter={props.onDropPinAtCenter}
          onToggleJourneyLine={props.onToggleJourneyLine}
          onUpdatePin={props.onUpdatePin}
          onDeletePin={props.onDeletePin}
          onMovePin={props.onMovePin}
          onFlyToPin={props.onFlyToPin}
          onOpen3dSlab={props.onOpenPins3dSlab}
          onClose={onClose}
        />
      )}

      {activePanel === 'routes' && (
        <StudioRoutesPanel
          activeRoute={props.activeRoute}
          routePlaying={props.routePlaying}
          routeProgress={props.routeProgress}
          isDarkUi={isDarkUi}
          onUploadGpx={props.onUploadGpx}
          onClearRoute={props.onClearRoute}
          onChangeRouteColor={props.onChangeRouteColor}
          onToggleRoutePlay={props.onToggleRoutePlay}
          onLoadSampleRoute={props.onLoadSampleRoute}
          onClose={onClose}
        />
      )}
    </section>
  );
}
