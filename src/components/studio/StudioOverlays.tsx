/**
 * [INPUT]: 依赖 ../CitySearchModal、../ShareModal、../AreaCropOverlay、../ExportStudioOverlay、../ThemeContactSheetModal、../ThemeJsonModal、../DeconstructView、../I18nProvider 与 @/lib/themes
 * [OUTPUT]: 对外提供 StudioOverlays，统一挂载 Studio 所有全屏弹窗与 3D 剖面视图
 * [POS]: components/studio 的覆层与弹窗容器，由 StudioWorkspace 装配以保持主工作台精简
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { CityBoundaryGeometry } from '@/lib/cityBoundary';
import type { GrowthFilm } from '@/lib/growthFilm';
import type { HolidayFrameId } from '@/lib/holidayFrames';
import type { ThematicState } from '@/lib/thematic';
import { getEffectiveThemeColors } from '@/lib/themes';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  DeconstructLayout,
  DeconstructPlate,
  GeocoderResult,
  GpxRoute,
  MapLayerVisibility,
  SectionAxisId,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';
import { AreaCropOverlay, type ScreenSelectionRect } from '../AreaCropOverlay';
import { CitySearchModal } from '../CitySearchModal';
import { DeconstructView } from '../DeconstructView';
import { ExportStudioOverlay } from '../ExportStudioOverlay';
import { useI18n } from '../I18nProvider';
import { ShareModal } from '../ShareModal';
import { ThemeContactSheetModal } from '../ThemeContactSheetModal';
import { ThemeJsonModal } from '../ThemeJsonModal';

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
  atmosphere: AtmosphereState;
  thematic: ThematicState;
  activeRoute: GpxRoute | null;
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
  onCloseExport: () => void;
  onOpenDeconstructFromFlat: () => void;
  contactSheetOpen: boolean;
  onCloseContactSheet: () => void;
  onSelectThemeFromSheet: (nextId: ThemeId) => void;
  themeJsonOpen: boolean;
  onCloseThemeJson: () => void;
  onApplyImportedTheme: (baseTheme: ThemeId, colors: ThemeColorTriplet, name: string) => void;
  deconstructPlates: DeconstructPlate[] | null;
  growthFilm: GrowthFilm | null;
  deconstructInit: { layout: DeconstructLayout; filmSource: 'ghsl' | 'historical' };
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
    atmosphere,
    thematic,
    activeRoute,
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
    onCloseExport,
    onOpenDeconstructFromFlat,
    contactSheetOpen,
    onCloseContactSheet,
    onSelectThemeFromSheet,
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
      <CitySearchModal
        open={searchOpen}
        onClose={onCloseSearch}
        onSelect={onSelectCity}
        isDark={isDarkUi}
      />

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
          shareUrl={shareUrl}
          initialHolidayFrame={exportInitHoliday?.frame ?? 'none'}
          initialHolidayGreeting={exportInitHoliday?.greeting ?? 'Merry Christmas 2026'}
          autoOpenHolidayMenu={exportInitHoliday?.autoOpen ?? false}
          onClose={onCloseExport}
          onOpenDeconstruct={onOpenDeconstructFromFlat}
        />
      )}

      <ThemeContactSheetModal
        open={contactSheetOpen}
        onClose={onCloseContactSheet}
        citySlug={citySlug}
        cityName={cityName}
        country={country}
        camera={camera}
        layers={layers}
        activeThemeId={themeId}
        themeColorOverrides={themeColorOverrides}
        isDarkUi={isDarkUi}
        onSelectTheme={onSelectThemeFromSheet}
        onDownloadedToast={showToast}
      />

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
          initialLayout={deconstructInit.layout}
          initialFilmSource={deconstructInit.filmSource}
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
          onSwitchToFlatExport={onSwitchToFlatExport}
          onClose={onCloseDeconstruct}
        />
      )}
    </>
  );
}
