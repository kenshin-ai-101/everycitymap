/**
 * [INPUT]: 依赖 next/dynamic 按需懒加载 ../CitySearchModal、../ShareModal、../AreaCropOverlay、../ExportStudioOverlay、../ThemeContactSheetModal、../ThemeJsonModal、../DeconstructView、./StudioCompareOverlay 与 ./StudioTriptychModal，依赖 ../I18nProvider 与 @/lib/themes
 * [OUTPUT]: 对外提供 StudioOverlays，按需挂载 Studio 所有全屏弹窗、分屏卷帘对比与 3D 剖面视图
 * [POS]: components/studio 的覆层与弹窗容器，由 StudioWorkspace 装配并按需拆分重型弹窗包体
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import dynamic from 'next/dynamic';
import type { CityBoundaryGeometry } from '@/lib/cityBoundary';
import type { CustomStoryPin } from '@/lib/customStoryPins';
import type { GrowthFilm } from '@/lib/growthFilm';
import type { HolidayFrameId } from '@/lib/holidayFrames';
import type { ThematicState } from '@/lib/thematic';
import { getEffectiveThemeColors } from '@/lib/themes';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  CompareShareSnapshot,
  DeconstructLayout,
  DeconstructPlate,
  GeocoderResult,
  GpxRoute,
  LayerGroupId,
  MapLayerVisibility,
  PlateMaskShape,
  RibbonShareSnapshot,
  SectionAxisId,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
  TriptychShareSnapshot,
} from '@/lib/types';
import type { ScreenSelectionRect } from '../AreaCropOverlay';
import { useI18n } from '../I18nProvider';

const AreaCropOverlay = dynamic(
  () => import('../AreaCropOverlay').then((mod) => mod.AreaCropOverlay),
  { ssr: false }
);
const CitySearchModal = dynamic(
  () => import('../CitySearchModal').then((mod) => mod.CitySearchModal),
  { ssr: false }
);
const DeconstructView = dynamic(
  () => import('../DeconstructView').then((mod) => mod.DeconstructView),
  { ssr: false }
);
const ExportStudioOverlay = dynamic(
  () => import('../ExportStudioOverlay').then((mod) => mod.ExportStudioOverlay),
  { ssr: false }
);
const ShareModal = dynamic(
  () => import('../ShareModal').then((mod) => mod.ShareModal),
  { ssr: false }
);
const ThemeContactSheetModal = dynamic(
  () => import('../ThemeContactSheetModal').then((mod) => mod.ThemeContactSheetModal),
  { ssr: false }
);
const ThemeJsonModal = dynamic(
  () => import('../ThemeJsonModal').then((mod) => mod.ThemeJsonModal),
  { ssr: false }
);
const StudioCompareOverlay = dynamic(
  () => import('./StudioCompareOverlay').then((mod) => mod.StudioCompareOverlay),
  { ssr: false }
);
const StudioTriptychModal = dynamic(
  () => import('./StudioTriptychModal').then((mod) => mod.StudioTriptychModal),
  { ssr: false }
);

export interface StudioOverlaysProps {
  citySlug: string;
  cityName: string;
  country: string;
  timezone: string;
  cityBbox: BBox;
  cityBoundary: CityBoundaryGeometry | null;
  camera: CameraState;
  pinnedLocation: { lat: number; lng: number } | null;
  themeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  isDarkUi: boolean;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  isolatedLayer: LayerGroupId;
  atmosphere: AtmosphereState;
  thematic: ThematicState;
  activeRoute: GpxRoute | null;
  customStoryPins: CustomStoryPin[];
  showJourneyLine: boolean;
  compareOpen: boolean;
  compareInitialSnapshot: CompareShareSnapshot | null;
  subscribeLeftMapMove: (fn: (cam: CameraState) => void) => () => void;
  onSwapLeftTheme: (nextLeftTheme: ThemeId) => void;
  onSyncCompareThematic: (override: ThematicState | null) => void;
  onCloseCompare: () => void;
  shareUrl: string;
  searchOpen: boolean;
  onCloseSearch: () => void;
  onSelectCity: (place: GeocoderResult) => void;
  shareOpen: boolean;
  onCloseShare: () => void;
  getMapCanvas: () => HTMLCanvasElement | null;
  areaPickerOpen: boolean;
  splitting: boolean;
  splitProgressText: string;
  onCancelAreaPicker: () => void;
  onApplyAreaCrop: (rect: ScreenSelectionRect) => void;
  exportOpen: boolean;
  exportInitHoliday: { frame: HolidayFrameId; greeting: string; autoOpen: boolean } | null;
  onApplyRadiusKm: (radiusKm: number) => void;
  onCloseExport: () => void;
  onOpenDeconstructFromFlat: () => void;
  contactSheetOpen: boolean;
  ribbonInitialSnapshot: RibbonShareSnapshot | null;
  onCloseContactSheet: () => void;
  onSelectThemeFromSheet: (nextId: ThemeId) => void;
  triptychOpen: boolean;
  triptychInitialSnapshot: TriptychShareSnapshot | null;
  onOpenTriptych: () => void;
  onCloseTriptych: () => void;
  themeJsonOpen: boolean;
  onCloseThemeJson: () => void;
  onApplyImportedTheme: (baseTheme: ThemeId, colors: ThemeColorTriplet, name: string) => void;
  deconstructPlates: DeconstructPlate[] | null;
  growthFilm: GrowthFilm | null;
  deconstructInit: {
    layout: DeconstructLayout;
    filmSource: 'ghsl' | 'historical';
    mask?: PlateMaskShape;
    filmOn?: boolean;
  };
  sectionAxis: SectionAxisId;
  customDeconstructBbox: BBox | undefined;
  onStartDeconstruct: (
    overrideTheme?: ThemeId,
    overrideColors?: ThemeColorTriplet | null,
    overrideBbox?: BBox | null,
    overrideAxis?: SectionAxisId
  ) => void;
  onChangeThemeColors: (tId: ThemeId, nextColors?: ThemeColorTriplet) => void;
  onOpenAreaPicker: () => void;
  onSwitchToFlatExport: (opts?: {
    holidayFrame?: HolidayFrameId;
    holidayGreeting?: string;
  }) => void;
  onCloseDeconstruct: () => void;
  showToast: (msg: string) => void;
}

export function StudioOverlays(props: StudioOverlaysProps) {
  const { m, fmt } = useI18n();
  const {
    citySlug,
    cityName,
    country,
    timezone,
    cityBbox,
    cityBoundary,
    camera,
    pinnedLocation,
    themeId,
    themeColorOverrides,
    isDarkUi,
    mode,
    layers,
    isolatedLayer,
    atmosphere,
    thematic,
    activeRoute,
    customStoryPins,
    showJourneyLine,
    compareOpen,
    compareInitialSnapshot,
    subscribeLeftMapMove,
    onSwapLeftTheme,
    onSyncCompareThematic,
    onCloseCompare,
    shareUrl,
    searchOpen,
    onCloseSearch,
    onSelectCity,
    shareOpen,
    onCloseShare,
    getMapCanvas,
    areaPickerOpen,
    splitting,
    splitProgressText,
    onCancelAreaPicker,
    onApplyAreaCrop,
    exportOpen,
    exportInitHoliday,
    onApplyRadiusKm,
    onCloseExport,
    onOpenDeconstructFromFlat,
    contactSheetOpen,
    ribbonInitialSnapshot,
    onCloseContactSheet,
    onSelectThemeFromSheet,
    triptychOpen,
    triptychInitialSnapshot,
    onOpenTriptych,
    onCloseTriptych,
    themeJsonOpen,
    onCloseThemeJson,
    onApplyImportedTheme,
    deconstructPlates,
    growthFilm,
    deconstructInit,
    sectionAxis,
    customDeconstructBbox,
    onStartDeconstruct,
    onChangeThemeColors,
    onOpenAreaPicker,
    onSwitchToFlatExport,
    onCloseDeconstruct,
    showToast,
  } = props;

  return (
    <>
      {compareOpen && !exportOpen && !areaPickerOpen && !deconstructPlates && (
        <StudioCompareOverlay
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          cityBbox={cityBbox}
          cityBoundary={cityBoundary}
          camera={camera}
          mode={mode}
          layers={layers}
          isolatedLayer={isolatedLayer}
          atmosphere={atmosphere}
          timezone={timezone}
          route={activeRoute}
          customPins={customStoryPins}
          showJourneyLine={showJourneyLine}
          leftThemeId={themeId}
          themeColorOverrides={themeColorOverrides}
          thematic={thematic}
          isDarkUi={isDarkUi}
          initialSnapshot={compareInitialSnapshot}
          subscribeLeftMapMove={subscribeLeftMapMove}
          onSwapLeftTheme={onSwapLeftTheme}
          onSyncCompareThematic={onSyncCompareThematic}
          onShareToast={showToast}
          onOpenTriptych={onOpenTriptych}
          onClose={onCloseCompare}
        />
      )}

      {searchOpen && (
        <CitySearchModal
          open={searchOpen}
          onClose={onCloseSearch}
          onSelect={onSelectCity}
          isDark={isDarkUi}
        />
      )}

      {shareOpen && (
        <ShareModal
          open={shareOpen}
          onClose={onCloseShare}
          getArtworkSource={getMapCanvas}
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          themeId={themeId}
          lat={pinnedLocation ? pinnedLocation.lat : camera.lat}
          lng={pinnedLocation ? pinnedLocation.lng : camera.lng}
          shareUrl={shareUrl}
        />
      )}

      {areaPickerOpen && (
        <AreaCropOverlay
          applying={splitting}
          progressText={splitProgressText}
          onCancel={onCancelAreaPicker}
          onApply={onApplyAreaCrop}
        />
      )}

      {exportOpen && (
        <ExportStudioOverlay
          citySlug={citySlug}
          cityBounds={cityBbox}
          cityBoundary={cityBoundary}
          cityName={cityName}
          country={country}
          camera={
            pinnedLocation
              ? { ...camera, lat: pinnedLocation.lat, lng: pinnedLocation.lng }
              : camera
          }
          themeId={themeId}
          customColors={themeColorOverrides[themeId]}
          thematic={thematic}
          mode={mode}
          layers={layers}
          atmosphere={atmosphere}
          timezone={timezone}
          route={activeRoute}
          customPins={customStoryPins}
          showJourneyLine={showJourneyLine}
          shareUrl={shareUrl}
          initialHolidayFrame={exportInitHoliday?.frame ?? 'none'}
          initialHolidayGreeting={exportInitHoliday?.greeting ?? 'Merry Christmas 2026'}
          autoOpenHolidayMenu={exportInitHoliday?.autoOpen ?? false}
          onApplyRadiusKm={onApplyRadiusKm}
          onClose={onCloseExport}
          onOpenDeconstruct={onOpenDeconstructFromFlat}
        />
      )}

      {contactSheetOpen && (
        <ThemeContactSheetModal
          open={contactSheetOpen}
          onClose={onCloseContactSheet}
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          timezone={timezone}
          mode={mode}
          camera={camera}
          layers={layers}
          atmosphere={atmosphere}
          activeThemeId={themeId}
          themeColorOverrides={themeColorOverrides}
          isDarkUi={isDarkUi}
          ribbonInitialSnapshot={ribbonInitialSnapshot}
          onSelectTheme={onSelectThemeFromSheet}
          onDownloadedToast={showToast}
        />
      )}

      {triptychOpen && (
        <StudioTriptychModal
          open={triptychOpen}
          onClose={onCloseTriptych}
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          timezone={timezone}
          mode={mode}
          camera={camera}
          layers={layers}
          atmosphere={atmosphere}
          activeThemeId={themeId}
          themeColorOverrides={themeColorOverrides}
          isDarkUi={isDarkUi}
          initialSnapshot={triptychInitialSnapshot}
          onDownloadedToast={showToast}
        />
      )}

      {themeJsonOpen && (
        <ThemeJsonModal
          open={themeJsonOpen}
          onClose={onCloseThemeJson}
          themeId={themeId}
          activeColors={getEffectiveThemeColors(themeId, themeColorOverrides[themeId])}
          isDarkUi={isDarkUi}
          shareBaseUrl={
            typeof window !== 'undefined'
              ? `${window.location.origin}/studio/${encodeURIComponent(citySlug)}`
              : `https://everycitymap.com/studio/${encodeURIComponent(citySlug)}`
          }
          onApplyImportedTheme={(baseTheme, colors, name) => {
            onApplyImportedTheme(baseTheme, colors, name);
            showToast(fmt(m.studio.themeJsonApplied, { name }));
          }}
        />
      )}

      {deconstructPlates && !areaPickerOpen && (
        <DeconstructView
          citySlug={citySlug}
          cityName={cityName}
          country={country}
          timezone={timezone}
          mode={mode}
          camera={camera}
          layers={layers}
          atmosphere={atmosphere}
          themeId={themeId}
          themeColorOverrides={themeColorOverrides}
          lat={pinnedLocation ? pinnedLocation.lat : camera.lat}
          lng={pinnedLocation ? pinnedLocation.lng : camera.lng}
          shareUrl={shareUrl}
          plates={deconstructPlates}
          growthFilm={growthFilm}
          customStoryPins={customStoryPins}
          reloading={splitting}
          initialLayout={deconstructInit.layout}
          initialFilmSource={deconstructInit.filmSource}
          initialMask={deconstructInit.mask}
          initialFilmOn={deconstructInit.filmOn}
          sectionAxis={sectionAxis}
          onChangeSectionAxis={(axis) =>
            onStartDeconstruct(undefined, undefined, customDeconstructBbox ?? null, axis)
          }
          onChangeTheme={(nextTheme) =>
            onStartDeconstruct(
              nextTheme,
              themeColorOverrides[nextTheme] ?? null,
              customDeconstructBbox ?? null
            )
          }
          onChangeThemeColors={onChangeThemeColors}
          onOpenAreaPicker={onOpenAreaPicker}
          onShareToast={showToast}
          onSwitchToFlatExport={onSwitchToFlatExport}
          onClose={onCloseDeconstruct}
        />
      )}
    </>
  );
}
