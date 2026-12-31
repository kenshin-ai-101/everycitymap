/**
 * [INPUT]: 依赖 ./themes 的 THEMES、./customStoryPins 的 sanitizeStoryPin / STORY_PIN_MAX、./thematic 的 DEFAULT_THEMATIC_STATE / THEMATIC_IDS 与 ./types 领域类型
 * [OUTPUT]: 对外提供 ProjectWorkshopsSnapshot、EveryCityMapProjectFile、ParsedProjectSnapshot、serializeProjectFile 与 parseProjectFile（离线作品工程文件序列化与严格校验）
 * [POS]: lib 的离线作品工程文件（.everycitymap.json）协议层，支持保存并完整还原相机、主题、三色自定义、图层（含路网粗细与暗黑霓虹）、天象、专题、地标旅程线与四大工坊快照（三联/色带/对比/3D 沙盘）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { sanitizeStoryPin, STORY_PIN_MAX } from './customStoryPins';
import {
  DEFAULT_THEMATIC_STATE,
  THEMATIC_IDS,
  type CityFunctionView,
  type CityTidePeriod,
  type ThematicId,
  type ThematicState,
} from './thematic';
import { THEMES } from './themes';
import type {
  AtmosphereState,
  CameraState,
  CompareMode,
  CompareShareRightPlace,
  CompareShareSnapshot,
  CustomStoryPin,
  DeconstructLayout,
  DeconstructShareSnapshot,
  LayerGroupId,
  MapLayerVisibility,
  PlateMaskShape,
  RibbonShareSnapshot,
  RoadWeightStyle,
  SectionAxisId,
  ThemeColorTriplet,
  ThemeId,
  TriptychShareSlot,
  TriptychShareSnapshot,
  WeatherType,
} from './types';

export interface ProjectWorkshopsSnapshot {
  triptych?: TriptychShareSnapshot;
  ribbon?: RibbonShareSnapshot;
  compare?: CompareShareSnapshot;
  deconstruct?: DeconstructShareSnapshot;
}

export interface EveryCityMapProjectFile {
  format: 'everycitymap-project';
  version: 1;
  exportedAt: string;
  studio: {
    citySlug: string;
    cityName: string;
    country: string;
    timezone: string;
    theme: ThemeId;
    customColors?: ThemeColorTriplet;
    mode: '2d' | '3d';
    camera: CameraState;
    layers: MapLayerVisibility;
    isolatedLayer: LayerGroupId;
    atmosphere: AtmosphereState;
  };
  thematic: ThematicState;
  storyPins: CustomStoryPin[];
  showJourneyLine: boolean;
  workshops?: ProjectWorkshopsSnapshot;
}

export type ParsedProjectSnapshot = Omit<
  EveryCityMapProjectFile,
  'format' | 'version' | 'exportedAt'
>;

export type ParseProjectResult =
  | { ok: true; data: ParsedProjectSnapshot }
  | { ok: false; error: string };

const VALID_THEMES = new Set<string>(THEMES.map((t) => t.id));
const VALID_WEATHERS = new Set<string>(['clear', 'rain', 'fog', 'snow']);
const VALID_ISOLATED = new Set<string>([
  'all',
  'underground',
  'terrain',
  'water',
  'green',
  'publicSpace',
  'zones',
  'buildings',
  'streets',
]);
const VALID_THEMATIC = new Set<string>(['none', ...THEMATIC_IDS]);
const VALID_ROAD_WEIGHTS = new Set<string>(['delicate', 'balanced', 'bold']);
const VALID_COMPARE_MODES = new Set<string>(['theme', 'daynight', 'growth', 'cities']);
const VALID_DECONSTRUCT_LAYOUTS = new Set<string>([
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
const VALID_AXES = new Set<string>(['vertical', 'roads', 'heights']);
const VALID_MASKS = new Set<string>(['plate', 'organic', 'circle']);
const VALID_HEX = /^#[0-9a-fA-F]{6}$/;

function sanitizeWorkshopsSnapshot(raw: unknown): ProjectWorkshopsSnapshot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;
  const out: ProjectWorkshopsSnapshot = {};

  if (src.triptych && typeof src.triptych === 'object') {
    const tr = src.triptych as Record<string, unknown>;
    if (Array.isArray(tr.slots) && tr.slots.length === 3 && Array.isArray(tr.themes) && tr.themes.length === 3) {
      const slots: TriptychShareSlot[] = [];
      let valid = true;
      for (const item of tr.slots) {
        if (!item || typeof item !== 'object') {
          valid = false;
          break;
        }
        const s = item as Record<string, unknown>;
        const lat = typeof s.lat === 'number' && Number.isFinite(s.lat) && Math.abs(s.lat) <= 90 ? s.lat : undefined;
        const lng = typeof s.lng === 'number' && Number.isFinite(s.lng) && Math.abs(s.lng) <= 180 ? s.lng : undefined;
        const slug = typeof s.slug === 'string' && s.slug.trim() ? s.slug.trim().slice(0, 48) : undefined;
        if (!slug && (lat === undefined || lng === undefined)) {
          valid = false;
          break;
        }
        slots.push({
          ...(slug ? { slug } : {}),
          ...(typeof s.name === 'string' && s.name.trim() ? { name: s.name.trim().slice(0, 60) } : {}),
          ...(typeof s.country === 'string' ? { country: s.country.trim().slice(0, 48) } : {}),
          ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
          ...(typeof s.defaultZoom === 'number' && Number.isFinite(s.defaultZoom)
            ? { defaultZoom: Math.max(4, Math.min(18, s.defaultZoom)) }
            : {}),
        });
      }
      if (valid) {
        const themes = tr.themes.map((t) =>
          typeof t === 'string' && VALID_THEMES.has(t) ? (t as ThemeId) : 'paper'
        ) as [ThemeId, ThemeId, ThemeId];
        const baseZoom =
          typeof tr.baseZoom === 'number' && Number.isFinite(tr.baseZoom)
            ? Math.max(8, Math.min(16, tr.baseZoom))
            : 11.4;
        out.triptych = {
          slots: slots as [TriptychShareSlot, TriptychShareSlot, TriptychShareSlot],
          themes,
          layout: tr.layout === 'panoramic' ? 'panoramic' : 'gallery',
          darkFrame: Boolean(tr.darkFrame),
          equalScale: tr.equalScale !== false,
          seriesTitle: typeof tr.seriesTitle === 'string' ? tr.seriesTitle.slice(0, 64) : '',
          baseZoom,
        };
      }
    }
  }

  if (src.ribbon && typeof src.ribbon === 'object') {
    const rb = src.ribbon as Record<string, unknown>;
    if (Array.isArray(rb.themes)) {
      const themes = rb.themes
        .filter((t): t is ThemeId => typeof t === 'string' && VALID_THEMES.has(t))
        .slice(0, 6);
      if (themes.length >= 2) {
        out.ribbon = {
          themes,
          angle: rb.angle === 'vertical' ? 'vertical' : 'diagonal',
          darkFrame: Boolean(rb.darkFrame),
        };
      }
    }
  }

  if (src.compare && typeof src.compare === 'object') {
    const cp = src.compare as Record<string, unknown>;
    if (typeof cp.mode === 'string' && VALID_COMPARE_MODES.has(cp.mode)) {
      const splitRaw = Number(cp.splitPct);
      const splitPct = Number.isFinite(splitRaw)
        ? Math.max(10, Math.min(90, Math.round(splitRaw)))
        : 50;
      const rightThemeId =
        typeof cp.rightThemeId === 'string' && VALID_THEMES.has(cp.rightThemeId)
          ? (cp.rightThemeId as ThemeId)
          : undefined;
      let rightPlace: CompareShareRightPlace | undefined;
      if (cp.rightPlace && typeof cp.rightPlace === 'object') {
        const rp = cp.rightPlace as Record<string, unknown>;
        const lat = typeof rp.lat === 'number' && Number.isFinite(rp.lat) && Math.abs(rp.lat) <= 90 ? rp.lat : undefined;
        const lng = typeof rp.lng === 'number' && Number.isFinite(rp.lng) && Math.abs(rp.lng) <= 180 ? rp.lng : undefined;
        const slug = typeof rp.slug === 'string' && rp.slug.trim() ? rp.slug.trim().slice(0, 48) : undefined;
        if (slug || (lat !== undefined && lng !== undefined)) {
          rightPlace = {
            ...(slug ? { slug } : {}),
            ...(typeof rp.name === 'string' && rp.name.trim() ? { name: rp.name.trim().slice(0, 60) } : {}),
            ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
            ...(typeof rp.timezone === 'string' && rp.timezone.trim()
              ? { timezone: rp.timezone.trim().slice(0, 40) }
              : {}),
          };
        }
      }
      out.compare = {
        mode: cp.mode as CompareMode,
        ...(rightThemeId ? { rightThemeId } : {}),
        ...(rightPlace ? { rightPlace } : {}),
        splitPct,
      };
    }
  }

  if (src.deconstruct && typeof src.deconstruct === 'object') {
    const dc = src.deconstruct as Record<string, unknown>;
    if (typeof dc.layout === 'string' && VALID_DECONSTRUCT_LAYOUTS.has(dc.layout)) {
      out.deconstruct = {
        layout: dc.layout as DeconstructLayout,
        axis:
          typeof dc.axis === 'string' && VALID_AXES.has(dc.axis)
            ? (dc.axis as SectionAxisId)
            : 'vertical',
        mask:
          typeof dc.mask === 'string' && VALID_MASKS.has(dc.mask)
            ? (dc.mask as PlateMaskShape)
            : 'plate',
        ...(dc.filmSource === 'historical' ? { filmSource: 'historical' } : {}),
        ...(dc.filmOn === true ? { filmOn: true } : {}),
      };
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

export function serializeProjectFile(input: ParsedProjectSnapshot): string {
  const hasWorkshops = Boolean(
    input.workshops &&
      (input.workshops.triptych ||
        input.workshops.ribbon ||
        input.workshops.compare ||
        input.workshops.deconstruct)
  );
  const payload: EveryCityMapProjectFile = {
    format: 'everycitymap-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    studio: {
      ...input.studio,
      camera: {
        lng: Number(input.studio.camera.lng.toFixed(6)),
        lat: Number(input.studio.camera.lat.toFixed(6)),
        zoom: Number(input.studio.camera.zoom.toFixed(3)),
        bearing: Number(input.studio.camera.bearing.toFixed(2)),
        pitch: Number(input.studio.camera.pitch.toFixed(2)),
      },
    },
    thematic: input.thematic,
    storyPins: input.storyPins.slice(0, STORY_PIN_MAX),
    showJourneyLine: input.showJourneyLine,
    ...(hasWorkshops ? { workshops: input.workshops } : {}),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function parseProjectFile(rawJson: string): ParseProjectResult {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return { ok: false, error: 'Empty project file' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid project object' };
  }
  const root = parsed as Record<string, unknown>;
  if (root.format !== 'everycitymap-project' || root.version !== 1) {
    return { ok: false, error: 'Unsupported project format' };
  }

  const s = root.studio as Record<string, unknown> | undefined;
  if (!s || typeof s !== 'object') {
    return { ok: false, error: 'Missing studio block' };
  }

  const citySlug =
    typeof s.citySlug === 'string' && s.citySlug.trim() ? s.citySlug.trim().slice(0, 80) : '';
  const cityName =
    typeof s.cityName === 'string' && s.cityName.trim() ? s.cityName.trim().slice(0, 80) : '';
  if (!citySlug || !cityName) {
    return { ok: false, error: 'Missing city identity' };
  }

  const camRaw = s.camera as Record<string, unknown> | undefined;
  const lng = Number(camRaw?.lng);
  const lat = Number(camRaw?.lat);
  const zoom = Number(camRaw?.zoom);
  const bearing = Number(camRaw?.bearing ?? 0);
  const pitch = Number(camRaw?.pitch ?? 0);
  if (
    !Number.isFinite(lng) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(zoom) ||
    lng < -180 ||
    lng > 180 ||
    lat < -85.05 ||
    lat > 85.05
  ) {
    return { ok: false, error: 'Invalid camera coordinates' };
  }

  const theme: ThemeId =
    typeof s.theme === 'string' && VALID_THEMES.has(s.theme)
      ? (s.theme as ThemeId)
      : 'atlas';

  let customColors: ThemeColorTriplet | undefined;
  if (
    Array.isArray(s.customColors) &&
    s.customColors.length === 3 &&
    s.customColors.every((c) => typeof c === 'string' && VALID_HEX.test(c.trim()))
  ) {
    customColors = [
      (s.customColors[0] as string).trim().toLowerCase(),
      (s.customColors[1] as string).trim().toLowerCase(),
      (s.customColors[2] as string).trim().toLowerCase(),
    ];
  }

  const layersRaw = (s.layers ?? {}) as Record<string, unknown>;
  const roadWeight =
    typeof layersRaw.roadWeight === 'string' && VALID_ROAD_WEIGHTS.has(layersRaw.roadWeight)
      ? (layersRaw.roadWeight as RoadWeightStyle)
      : undefined;
  const neonGlow =
    typeof layersRaw.neonGlow === 'boolean' ? layersRaw.neonGlow : undefined;
  const layers: MapLayerVisibility = {
    hideAllLabels: Boolean(layersRaw.hideAllLabels),
    showPoi: Boolean(layersRaw.showPoi),
    showPlaceLabels: Boolean(layersRaw.showPlaceLabels),
    showRoadLabels: Boolean(layersRaw.showRoadLabels),
    showBuildings: layersRaw.showBuildings !== undefined ? Boolean(layersRaw.showBuildings) : true,
    ...(roadWeight ? { roadWeight } : {}),
    ...(neonGlow !== undefined ? { neonGlow } : {}),
  };

  const atmoRaw = (s.atmosphere ?? {}) as Record<string, unknown>;
  const minutesRaw = Number(atmoRaw.minutes);
  const monthRaw = Number(atmoRaw.month);
  const atmosphere: AtmosphereState = {
    live: Boolean(atmoRaw.live),
    minutes: Number.isFinite(minutesRaw) ? Math.max(0, Math.min(1439, Math.round(minutesRaw))) : 780,
    month: Number.isFinite(monthRaw) ? Math.max(0, Math.min(11, Math.round(monthRaw))) : 5,
    weather:
      typeof atmoRaw.weather === 'string' && VALID_WEATHERS.has(atmoRaw.weather)
        ? (atmoRaw.weather as WeatherType)
        : 'clear',
  };

  const isolatedLayer: LayerGroupId =
    typeof s.isolatedLayer === 'string' && VALID_ISOLATED.has(s.isolatedLayer)
      ? (s.isolatedLayer as LayerGroupId)
      : 'all';

  const thRaw = (root.thematic ?? {}) as Record<string, unknown>;
  const thTerrain = (thRaw.terrain ?? {}) as Record<string, unknown>;
  const thYear = Number(thRaw.cityGrowthYear);
  const thematic: ThematicState = {
    id:
      typeof thRaw.id === 'string' && VALID_THEMATIC.has(thRaw.id)
        ? (thRaw.id as ThematicId)
        : DEFAULT_THEMATIC_STATE.id,
    terrain: {
      tint: thTerrain.tint !== undefined ? Boolean(thTerrain.tint) : true,
      contours: thTerrain.contours !== undefined ? Boolean(thTerrain.contours) : true,
      seaLevel: Number.isFinite(Number(thTerrain.seaLevel))
        ? Math.max(0, Math.min(60, Number(thTerrain.seaLevel)))
        : 0,
    },
    cityGrowthYear:
      Number.isFinite(thYear) && thYear >= 1975 && thYear <= 2020 ? thYear : 2020,
    cityFunctionView:
      thRaw.cityFunctionView === 'population'
        ? ('population' as CityFunctionView)
        : ('landuse' as CityFunctionView),
    cityTidePeriod:
      thRaw.cityTidePeriod === 'weekday-pm' || thRaw.cityTidePeriod === 'weekend'
        ? (thRaw.cityTidePeriod as CityTidePeriod)
        : ('weekday-am' as CityTidePeriod),
  };

  const storyPins: CustomStoryPin[] = Array.isArray(root.storyPins)
    ? root.storyPins
        .slice(0, STORY_PIN_MAX)
        .map((item, idx) => sanitizeStoryPin(item, idx))
        .filter((pin): pin is CustomStoryPin => pin !== null)
    : [];

  const workshops = sanitizeWorkshopsSnapshot(root.workshops);

  return {
    ok: true,
    data: {
      studio: {
        citySlug,
        cityName,
        country: typeof s.country === 'string' ? s.country.trim().slice(0, 80) : '',
        timezone: typeof s.timezone === 'string' && s.timezone.trim() ? s.timezone.trim().slice(0, 64) : 'UTC',
        theme,
        ...(customColors ? { customColors } : {}),
        mode: s.mode === '2d' ? '2d' : '3d',
        camera: {
          lng,
          lat,
          zoom: Math.max(1, Math.min(19, zoom)),
          bearing: Number.isFinite(bearing) ? bearing : 0,
          pitch: Number.isFinite(pitch) ? Math.max(0, Math.min(85, pitch)) : 0,
        },
        layers,
        isolatedLayer,
        atmosphere,
      },
      thematic,
      storyPins,
      showJourneyLine: root.showJourneyLine !== false,
      ...(workshops ? { workshops } : {}),
    },
  };
}
