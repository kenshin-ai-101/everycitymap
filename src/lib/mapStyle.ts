/**
 * [INPUT]: 依赖 ./themes 的调色板与颜色工具、./mapSources 的数据源、./deconstructStyle（单层隔离视图）、城市标识与边界、
 *          ./thematic 的 applyThematicLayers、./types
 * [OUTPUT]: 对外提供 buildMapStyle、BuildStyleOptions、getRoadWeightFactor 与 isNeonGlowActive
 * [POS]: lib 的实时地图样式门面，支持三档路网线宽与暗黑 GPU 霓虹发光路网，被 MapCanvas、exportEngine 与 svgPosterExport 调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { CityBoundaryGeometry } from './cityBoundary';
import {
  DECONSTRUCT_LAYERS,
  getEffectiveThemeColors,
  getTheme,
  mixHex,
  type ThemePalette,
} from './themes';
import { makeReliefSource, makeVectorSource, OPENFREEMAP_GLYPHS } from './mapSources';
import { buildDeconstructStyle } from './deconstructStyle';
import { applyThematicLayers, type ThematicState } from './thematic';
import type {
  BBox,
  LayerGroupId,
  MapLayerVisibility,
  RoadWeightStyle,
  ThemeColorTriplet,
  ThemeId,
} from './types';

const NEON_DEFAULT_THEMES = new Set<ThemeId>(['cyberpunk', 'midnight']);

/** 三档路网线宽缩放倍率：纤细（0.68×）/ 标准（1.0×）/ 粗犷（1.42×） */
export function getRoadWeightFactor(weight?: RoadWeightStyle): number {
  if (weight === 'delicate') return 0.68;
  if (weight === 'bold') return 1.42;
  return 1.0;
}

/** 判定暗黑主题是否启用 GPU 霓虹发光路网（cyberpunk 与 midnight 默认开启，其余暗黑主题可手动开启） */
export function isNeonGlowActive(
  themeId: ThemeId,
  isDarkUi: boolean,
  neonGlow?: boolean
): boolean {
  if (!isDarkUi) return false;
  if (typeof neonGlow === 'boolean') return neonGlow;
  return NEON_DEFAULT_THEMES.has(themeId);
}

function scaleZoomStops(stops: number[], factor: number): number[] {
  return stops.map((v, i) => (i % 2 === 1 ? Number((v * factor).toFixed(2)) : v));
}

export interface BuildStyleOptions {
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  isolatedLayer?: LayerGroupId;
  transparentBackground?: boolean;
  includeTerrainDem?: boolean;
  customColors?: ThemeColorTriplet;
  /** 专题层（饮食版图 / 地形等高线…），叠加在 6 层地理底图之上 */
  thematic?: ThematicState;
  /** Metropolitan bounds for city-scoped GHSL raster rendering */
  cityBounds?: BBox;
  /** Administrative polygon used to mask and outline GHSL inside the city */
  cityBoundary?: CityBoundaryGeometry | null;
  /** Curated city identity for city-specific mobility feeds */
  citySlug?: string;
}

function vis(show: boolean): 'visible' | 'none' {
  return show ? 'visible' : 'none';
}

export function buildMapStyle(
  themeId: ThemeId,
  options: BuildStyleOptions
): StyleSpecification {
  const iso = options.isolatedLayer ?? 'all';
  if (iso !== 'all') {
    const decStyle = buildDeconstructStyle(themeId, options.customColors);
    const prefix = DECONSTRUCT_LAYERS.find((l) => l.id === iso)?.prefix ?? 'dec-topo-';
    const [effBase] = getEffectiveThemeColors(themeId, options.customColors);
    const filteredLayers = decStyle.layers.filter((l) => l.id.startsWith(prefix));
    const usedSources = new Set<string>();
    for (const l of filteredLayers) {
      if ('source' in l && typeof l.source === 'string') {
        usedSources.add(l.source);
      }
    }
    const filteredSources: StyleSpecification['sources'] = {};
    for (const [key, spec] of Object.entries(decStyle.sources)) {
      if (usedSources.has(key)) {
        filteredSources[key] = spec;
      }
    }
    return {
      ...decStyle,
      sources: filteredSources,
      layers: [
        {
          id: 'iso-bg',
          type: 'background',
          paint: {
            'background-color': options.transparentBackground
              ? 'rgba(0,0,0,0)'
              : effBase,
          },
        },
        ...filteredLayers,
      ],
    };
  }

  const theme = getTheme(themeId);
  const [cBase, cWater, cAccent] = getEffectiveThemeColors(themeId, options.customColors);
  const hasCustom = Boolean(options.customColors);
  const p: ThemePalette = hasCustom
    ? {
        ...theme.palette,
        background: cBase,
        water: cWater,
        waterStroke: mixHex(cWater, theme.isDarkUi ? '#ffffff' : '#102030', theme.isDarkUi ? 0.35 : 0.28),
        waterway: mixHex(cWater, cBase, 0.25),
        zoneCommercial: mixHex(cAccent, cBase, theme.isDarkUi ? 0.52 : 0.66),
        zoneIndustrial: mixHex(cAccent, cBase, theme.isDarkUi ? 0.65 : 0.78),
        zoneResidential: mixHex(cBase, theme.isDarkUi ? '#ffffff' : '#1a1a1a', 0.035),
        rail: theme.isDarkUi ? mixHex(cAccent, '#ffffff', 0.25) : mixHex(cAccent, '#2a1a14', 0.28),
      }
    : theme.palette;
  const showAnyLabels = !options.layers.hideAllLabels;
  const showPlace = showAnyLabels && options.layers.showPlaceLabels;
  const showRoad = showAnyLabels && options.layers.showRoadLabels;
  const showPoi = showAnyLabels && options.layers.showPoi;
  const use3DBuildings = options.mode === '3d' && options.layers.showBuildings;
  const show2DBuildings = options.mode === '2d' || !options.layers.showBuildings;

  const liveReliefVariant = theme.reliefTone;

  const sources: StyleSpecification['sources'] = {
    openmaptiles: makeVectorSource(),
    relief: makeReliefSource(liveReliefVariant),
  };

  const layers: LayerSpecification[] = [
    // 01. TERRAIN / BACKGROUND
    {
      id: 'bg-ground',
      type: 'background',
      paint: {
        'background-color': options.transparentBackground
          ? 'rgba(0,0,0,0)'
          : p.background,
      },
    },
    {
      id: 'terrain-landform',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['sand', 'rock', 'ice', 'glacier', 'farmland']]],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.hillshadeAccent,
        'fill-opacity': 0.16,
      },
    },
  ];

  // 04. URBAN ZONES (rendered beneath green/water/buildings for clean hierarchy)
  layers.push(
    {
      id: 'zones-residential',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood']]],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.zoneResidential,
        'fill-opacity': 0.65,
      },
    },
    {
      id: 'zones-commercial',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['commercial', 'retail']]],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.zoneCommercial,
        'fill-opacity': 0.78,
      },
    },
    {
      id: 'zones-industrial',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['industrial', 'railway', 'quarry', 'military']]],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.zoneIndustrial,
        'fill-opacity': 0.78,
      },
    },
    {
      id: 'zones-institutional',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['hospital', 'school', 'university', 'college', 'stadium']]],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.zoneInstitutional,
        'fill-opacity': 0.85,
      },
    },
    {
      id: 'zones-aeroway',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'aeroway',
      filter: ['in', ['get', 'class'], ['literal', ['aerodrome', 'apron', 'helipad']]],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.aerowayFill,
        'fill-opacity': 0.85,
      },
    }
  );

  // 03. GREEN CANOPY
  layers.push(
    {
      id: 'green-landcover-grass',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      filter: ['in', ['get', 'class'], ['literal', ['grass', 'farmland', 'wetland']]],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.grass,
        'fill-opacity': 0.72,
      },
    },
    {
      id: 'green-landcover-wood',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'wood'],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.wood,
        'fill-opacity': 0.82,
      },
    },
    {
      id: 'green-parks',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'park',
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.park,
        'fill-opacity': 0.84,
      },
    },
    {
      id: 'green-landuse-park',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['park', 'cemetery', 'pitch', 'playground', 'grass']]],
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.park,
        'fill-opacity': 0.84,
      },
    },
    // Sculpted 3D mountain relief overlaid cleanly above forest/landcover (100% transparent on flat plains)
    {
      id: 'terrain-relief',
      type: 'raster',
      source: 'relief',
      layout: { visibility: 'visible' },
      paint: {
        'raster-opacity': theme.isDarkUi ? 0.92 : 0.88,
        'raster-fade-duration': 0,
      },
    }
  );

  // 02. HYDROLOGY (WATER)
  layers.push(
    {
      id: 'water-fill',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      layout: { visibility: 'visible' },
      paint: {
        'fill-color': p.water,
        'fill-opacity': 0.98,
      },
    },
    {
      id: 'water-shoreline',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'water',
      layout: { visibility: 'visible' },
      paint: {
        'line-color': p.waterStroke,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.4, 14, 1.15],
        'line-opacity': 0.65,
      },
    },
    {
      id: 'waterway-line',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'waterway',
      layout: {
        visibility: 'visible',
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': p.waterway,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.7, 14, 2.2, 16, 4.0],
        'line-opacity': 0.9,
      },
    }
  );

  // 05. BUILDING MASS (2D height-graded footprints + 3D fill-extrusion)
  layers.push(
    {
      id: 'buildings-2d',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 12,
      layout: { visibility: vis(show2DBuildings && !use3DBuildings) },
      paint: {
        'fill-color': [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'render_height'], 10],
          0,
          p.buildingFill,
          35,
          p.buildingMid,
          120,
          p.buildingTall,
        ],
        'fill-outline-color': p.buildingStroke,
        'fill-opacity': 0.85,
      },
    },
    {
      id: 'buildings-3d',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 12.2,
      filter: ['!=', ['get', 'hide_3d'], true],
      layout: { visibility: vis(use3DBuildings) },
      paint: {
        'fill-extrusion-color': [
          'interpolate',
          ['linear'],
          ['coalesce', ['get', 'render_height'], 12],
          0,
          p.buildingFill,
          40,
          p.buildingMid,
          140,
          p.buildingTall,
        ],
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 10],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.92,
      },
    }
  );

  // 06. STREETS & RAIL (with 3-tier road weight & optional dark-theme GPU neon glow + luminous core)
  const rw = getRoadWeightFactor(options.layers.roadWeight);
  const neonActive = isNeonGlowActive(themeId, theme.isDarkUi, options.layers.neonGlow);
  const neonCoreColor = mixHex(p.roadMotorway, '#ffffff', 0.68);
  const wStops = (stops: number[], mul = 1) =>
    ['interpolate', ['linear'], ['zoom'], ...scaleZoomStops(stops, rw * mul)] as never;

  layers.push(
    {
      id: 'streets-runway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'aeroway',
      filter: ['in', ['get', 'class'], ['literal', ['runway', 'taxiway']]],
      layout: { visibility: 'visible', 'line-cap': 'butt' },
      paint: {
        'line-color': p.aerowayLine,
        'line-width': wStops([8, 1.0, 14, 5.5]),
      },
    },
    {
      id: 'streets-service',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 13.5,
      filter: ['in', ['get', 'class'], ['literal', ['service', 'path', 'track']]],
      layout: {
        visibility: 'visible',
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': p.roadService,
        'line-width': wStops([13.5, 0.35, 16, 1.2]),
        'line-opacity': 0.72,
      },
    },
    {
      id: 'streets-minor',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      minzoom: 11.2,
      filter: ['in', ['get', 'class'], ['literal', ['minor', 'residential', 'living_street', 'unclassified']]],
      layout: {
        visibility: 'visible',
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': p.roadMinor,
        'line-width': wStops([11.2, 0.35, 14, 1.05, 16, 2.3]),
        'line-opacity': 0.85,
      },
    },
    {
      id: 'streets-secondary',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
      layout: {
        visibility: 'visible',
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': p.roadSecondary,
        'line-width': wStops([7, 0.35, 9, 0.55, 12, 1.0, 14, 1.85, 16, 3.6]),
        'line-opacity': 0.9,
      },
    },
    {
      id: 'streets-rail',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['rail', 'transit']]],
      layout: { visibility: 'visible' },
      paint: {
        'line-color': p.rail,
        'line-width': wStops([7, 0.5, 10, 0.8, 14, themeId === 'metro' ? 2.1 : 1.15]),
        'line-dasharray': themeId === 'metro' ? [1, 0] : [3, 2],
        'line-opacity': themeId === 'metro' ? 0.95 : 0.72,
      },
    },
    ...(neonActive
      ? ([
          {
            id: 'streets-primary-glow',
            type: 'line',
            source: 'openmaptiles',
            'source-layer': 'transportation',
            filter: ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]],
            layout: {
              visibility: 'visible',
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': p.roadPrimary,
              'line-width': wStops([7, 0.55, 9, 0.85, 12, 1.55, 14, 2.6, 16, 5.0], 2.7),
              'line-blur': ['interpolate', ['linear'], ['zoom'], 8, 3.5, 14, 7.5],
              'line-opacity': 0.34,
            },
          },
        ] as LayerSpecification[])
      : []),
    {
      id: 'streets-primary',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]],
      layout: {
        visibility: 'visible',
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': p.roadPrimary,
        'line-width': wStops([7, 0.55, 9, 0.85, 12, 1.55, 14, 2.6, 16, 5.0]),
        'line-opacity': 0.96,
      },
    },
    {
      id: 'streets-motorway-casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['==', ['get', 'class'], 'motorway'],
      layout: {
        visibility: vis(!options.transparentBackground),
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': p.roadMotorwayCasing,
        'line-width': wStops([7, 1.25, 9, 1.9, 12, 3.1, 14, 5.2, 16, 8.6]),
        'line-opacity': 0.85,
      },
    },
    ...(neonActive
      ? ([
          {
            id: 'streets-motorway-glow',
            type: 'line',
            source: 'openmaptiles',
            'source-layer': 'transportation',
            filter: ['==', ['get', 'class'], 'motorway'],
            layout: {
              visibility: 'visible',
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': p.roadMotorway,
              'line-width': wStops([7, 0.85, 9, 1.25, 12, 2.1, 14, 3.4, 16, 6.2], 3.1),
              'line-blur': ['interpolate', ['linear'], ['zoom'], 8, 5, 14, 10.5],
              'line-opacity': 0.46,
            },
          },
        ] as LayerSpecification[])
      : []),
    {
      id: 'streets-motorway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['==', ['get', 'class'], 'motorway'],
      layout: {
        visibility: 'visible',
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': p.roadMotorway,
        'line-width': wStops([7, 0.85, 9, 1.25, 12, 2.1, 14, 3.4, 16, 6.2]),
      },
    },
    ...(neonActive
      ? ([
          {
            id: 'streets-motorway-core',
            type: 'line',
            source: 'openmaptiles',
            'source-layer': 'transportation',
            filter: ['==', ['get', 'class'], 'motorway'],
            layout: {
              visibility: 'visible',
              'line-cap': 'round',
              'line-join': 'round',
            },
            paint: {
              'line-color': neonCoreColor,
              'line-width': wStops([7, 0.85, 9, 1.25, 12, 2.1, 14, 3.4, 16, 6.2], 0.36),
              'line-opacity': 0.88,
            },
          },
        ] as LayerSpecification[])
      : [])
  );

  // Subtle boundary line (only in full view)
  layers.push({
    id: 'boundary-admin',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'boundary',
    filter: ['<=', ['get', 'admin_level'], 4],
    layout: { visibility: 'visible' },
    paint: {
      'line-color': p.boundary,
      'line-width': 0.8,
      'line-dasharray': [4, 3],
      'line-opacity': 0.45,
    },
  });

  // LABELS (Place names, Road names, POI)
  layers.push(
    {
      id: 'labels-roads',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation_name',
      minzoom: 13,
      layout: {
        visibility: vis(showRoad),
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 13, 9.5, 16, 12],
        'text-max-angle': 30,
      },
      paint: {
        'text-color': p.labelRoad,
        'text-halo-color': p.labelRoadHalo,
        'text-halo-width': 1.4,
      },
    },
    {
      id: 'labels-poi',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'poi',
      minzoom: 14,
      layout: {
        visibility: vis(showPoi),
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': 10.5,
        'text-max-width': 8,
      },
      paint: {
        'text-color': p.labelPoi,
        'text-halo-color': p.labelPlaceHalo,
        'text-halo-width': 1.2,
      },
    },
    {
      id: 'labels-water',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'water_name',
      layout: {
        visibility: vis(showPlace),
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Italic'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10, 14, 12.5],
        'text-letter-spacing': 0.14,
      },
      paint: {
        'text-color': p.labelRoad,
        'text-halo-color': p.labelPlaceHalo,
        'text-halo-width': 1.2,
        'text-opacity': 0.8,
      },
    },
    {
      id: 'labels-places-minor',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      filter: ['in', ['get', 'class'], ['literal', ['suburb', 'neighbourhood', 'quarter', 'island', 'village']]],
      layout: {
        visibility: vis(showPlace),
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 14, 12.5],
        'text-letter-spacing': 0.04,
      },
      paint: {
        'text-color': p.labelPlace,
        'text-halo-color': p.labelPlaceHalo,
        'text-halo-width': 1.5,
        'text-opacity': 0.85,
      },
    },
    {
      id: 'labels-places-major',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
      layout: {
        visibility: vis(showPlace),
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 8, 12, 12, 16, 15, 20],
        'text-letter-spacing': 0.05,
      },
      paint: {
        'text-color': p.labelPlace,
        'text-halo-color': p.labelPlaceHalo,
        'text-halo-width': 1.8,
      },
    }
  );

  const style: StyleSpecification = {
    version: 8,
    name: `EveryCityMap · ${theme.name}`,
    glyphs: OPENFREEMAP_GLYPHS,
    sources,
    layers,
  };

  return applyThematicLayers(style, options.thematic, {
    background: p.background,
    water: p.water,
    contourInk: theme.isDarkUi
      ? mixHex(p.hillshadeHighlight, '#ffffff', 0.35)
      : mixHex(p.hillshadeShadow, '#2b2118', 0.45),
    labelHalo: p.labelPlaceHalo,
    isDark: theme.isDarkUi,
    mix: mixHex,
  }, options.cityBounds, options.cityBoundary, options.citySlug);
}
