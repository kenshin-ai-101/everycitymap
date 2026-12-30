/**
 * [INPUT]: 依赖 ./themes 的 getTheme/getEffectiveThemeColors/mixHex、./mapSources 的数据源工厂、./deconstructUrbanLayers（05–08 城市表层样式）与 ./types
 * [OUTPUT]: 对外提供 buildDeconstructStyle（完整 8 层垂直城市剖面切片样式）
 * [POS]: lib 的垂直剖面样式装配层；生成 01–04 地下/地形/水系/绿地层并串联 deconstructUrbanLayers，前缀即分层归属的唯一来源
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { StyleSpecification } from 'maplibre-gl';
import { getEffectiveThemeColors, getTheme, mixHex } from './themes';
import {
  makeDenseZonesSource,
  makeReliefSource,
  makeVectorSource,
  makeVersaTilesSource,
  OPENFREEMAP_GLYPHS,
} from './mapSources';
import {
  buildDeconstructUrbanLayers,
  RAIL_KINDS,
  VT_TUNNEL,
} from './deconstructUrbanLayers';
import type { ThemeColorTriplet, ThemeId } from './types';

/**
 * Purpose-built ultra-fine architectural style for the city-section (underground → street level) plate capture.
 * Designed for 2× supersampled 2400×1800 rendering at (zoom + 1.0), streaming 4× higher-resolution
 * OSM vector tiles (z13/z14 buildings, micro-canals, pocket parks, residential alleys, rail & runways).
 */
export function buildDeconstructStyle(
  themeId: ThemeId,
  customColors?: ThemeColorTriplet
): StyleSpecification {
  const theme = getTheme(themeId);
  const p = theme.palette;
  const dark = theme.isDarkUi;
  const [cBase, cWater, cAccent] = getEffectiveThemeColors(themeId, customColors);

  // 02 Topography — authentic per-theme ground driven by Color 1 (Base) + alpha-masked Mapterhorn 3D relief
  const topoLand = cBase;
  const topoReliefVariant =
    theme.reliefTone === 'dark'
      ? 'topo-dark'
      : theme.reliefTone === 'warm'
        ? 'topo-warm'
        : 'topo';
  const topoBasin = mixHex(cBase, cWater, dark ? 0.32 : 0.24);
  const topoCoast = mixHex(cBase, cWater, dark ? 0.58 : 0.46);
  const topoDrainage = mixHex(cBase, cWater, dark ? 0.40 : 0.34);
  const topoBorder = dark
    ? mixHex(cBase, '#ffffff', 0.24)
    : mixHex(cBase, '#334155', 0.24);
  const topoSand = dark
    ? mixHex(cBase, '#ffffff', 0.06)
    : mixHex(cBase, '#d6ccb8', 0.28);

  // 03 Hydrology — driven directly by Color 2 (Water) with harmonious deep/shallow/stroke derivation
  const hydroFill = cWater;
  const hydroShallow = mixHex(cWater, cBase, dark ? 0.28 : 0.34);
  const hydroStroke = dark
    ? mixHex(cWater, '#ffffff', 0.42)
    : mixHex(cWater, '#162638', 0.34);
  const hydroWay = dark
    ? mixHex(cWater, '#ffffff', 0.30)
    : mixHex(cWater, '#1f364d', 0.26);

  // 04 Green Canopy — driven declaratively by ThemeDefinition.deconstructGreen (open for new themes without editing style builder)
  const [greenWood, greenPark, greenGrass] = theme.deconstructGreen;

  // 06 Urban Zones — driven directly by Color 3 (Accent) + harmonious industrial & institutional derivation
  const zoneCommercial = cAccent;
  const zoneCommercialEdge = dark
    ? mixHex(cAccent, '#ffffff', 0.24)
    : mixHex(cAccent, '#2a1c0a', 0.20);
  const zoneIndustrial = dark
    ? mixHex(cAccent, cBase, 0.30)
    : themeId === 'ink'
      ? mixHex(cAccent, cBase, 0.28)
      : mixHex(cAccent, '#b89674', 0.26);
  const zoneAero = dark
    ? mixHex(cAccent, '#ffffff', 0.24)
    : themeId === 'ink'
      ? '#92979f'
      : mixHex(mixHex(cAccent, '#b8afd4', 0.7), cWater, 0.18);

  // 07 Built-up Areas — driven declaratively by ThemeDefinition.deconstructBuilt
  const [builtFabric, builtFootprint, builtTall] = theme.deconstructBuilt;

  // 08 Streets & Rail — exact theme road web & rail accent (adapts smoothly to custom colors!)
  const hasCustom = Boolean(customColors);
  const streetMotorway =
    themeId === 'watercolor' && hasCustom
      ? mixHex(cWater, '#18445c', 0.42)
      : themeId === 'metro' && hasCustom
        ? mixHex(cAccent, '#d9382c', 0.52)
        : dark && hasCustom
          ? cAccent
          : p.roadMotorway;
  const streetPrimary =
    themeId === 'watercolor' && hasCustom
      ? mixHex(cWater, '#205570', 0.25)
      : p.roadPrimary;
  const streetSecondary =
    themeId === 'watercolor' && hasCustom
      ? mixHex(cWater, cBase, 0.16)
      : p.roadSecondary;
  const streetMinor =
    themeId === 'watercolor' && hasCustom
      ? mixHex(cWater, cBase, 0.44)
      : p.roadMinor;
  const streetService =
    themeId === 'watercolor' && hasCustom
      ? mixHex(cWater, cBase, 0.66)
      : p.roadService;

  const baseRail = theme.deconstructRail ?? p.rail;
  const railAccent = !hasCustom
    ? baseRail
    : dark
      ? mixHex(cAccent, '#ffffff', themeId === 'blueprint' ? 0.62 : 0.14)
      : themeId === 'ink'
        ? cAccent
        : mixHex(cAccent, baseRail, 0.52);

  // 01 Underground — 地铁为主角（发光轨迹），铁路隧道次之，道路隧道用虚线（制图惯例）
  const underMetro = dark ? mixHex(railAccent, '#ffffff', 0.18) : mixHex(railAccent, '#3b2a6b', 0.32);
  const underRail = mixHex(underMetro, cBase, 0.38);
  const underRoad = dark ? mixHex(cBase, '#ffffff', 0.42) : mixHex(cBase, '#2b2f36', 0.52);

  // 05 Public Realm — 石材/赤陶色系，与绿地的“软”开敞区分开
  const publicFill = dark ? mixHex(cBase, '#f0d9c4', 0.5) : mixHex(cBase, '#b8704f', 0.62);
  const publicEdge = dark ? mixHex(publicFill, '#ffffff', 0.3) : mixHex(publicFill, '#3a2216', 0.35);
  const publicCivic = mixHex(cBase, publicFill, dark ? 0.58 : 0.56);

  const ROAD_KINDS = [
    'motorway', 'trunk', 'primary', 'secondary', 'tertiary',
    'unclassified', 'residential', 'living_street', 'service',
  ];

  return {
    version: 8,
    name: `EveryCityMap Deconstruct · ${theme.name}`,
    glyphs: OPENFREEMAP_GLYPHS,
    sources: {
      openmaptiles: makeVectorSource(),
      vtdense: makeDenseZonesSource(),
      relief_topo: makeReliefSource(topoReliefVariant),
      versatiles: makeVersaTilesSource(),
    },
    layers: [
      // ================= 01 UNDERGROUND (VersaTiles streets: tunnel / subway) =================
      {
        id: 'dec-under-road',
        type: 'line',
        source: 'versatiles',
        'source-layer': 'streets',
        filter: [
          'all',
          ['==', ['get', 'tunnel'], true],
          ['in', ['get', 'kind'], ['literal', ROAD_KINDS]],
        ],
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': underRoad,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 12, 1.6, 15, 3.0],
          'line-dasharray': [2.2, 1.4],
          'line-opacity': 0.85,
        },
      },
      {
        id: 'dec-under-rail',
        type: 'line',
        source: 'versatiles',
        'source-layer': 'streets',
        filter: [
          'all',
          VT_TUNNEL,
          ['in', ['get', 'kind'], ['literal', RAIL_KINDS.filter((k) => k !== 'subway')]],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': underRail,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.0, 12, 1.8, 15, 3.0],
          'line-opacity': 0.92,
        },
      },
      {
        // 地铁隧道段（地面与高架段归「道路与轨交」）
        id: 'dec-under-metro-glow',
        type: 'line',
        source: 'versatiles',
        'source-layer': 'streets',
        filter: ['all', ['==', ['get', 'kind'], 'subway'], VT_TUNNEL],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': underMetro,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 4.0, 12, 6.5, 15, 10],
          'line-opacity': 0.22,
          'line-blur': 2,
        },
      },
      {
        id: 'dec-under-metro',
        type: 'line',
        source: 'versatiles',
        'source-layer': 'streets',
        filter: ['all', ['==', ['get', 'kind'], 'subway'], VT_TUNNEL],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': underMetro,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.4, 12, 2.4, 15, 3.8],
        },
      },

      // ================= 02 TOPOGRAPHY =================
      {
        id: 'dec-topo-bg',
        type: 'background',
        paint: { 'background-color': topoLand },
      },
      {
        id: 'dec-topo-relief',
        type: 'raster',
        source: 'relief_topo',
        paint: {
          'raster-opacity': 1,
          'raster-fade-duration': 0,
        },
      },
      {
        id: 'dec-topo-sand',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['sand', 'rock', 'glacier', 'ice_shelf']]],
        paint: { 'fill-color': topoSand, 'fill-opacity': 0.55 },
      },
      {
        id: 'dec-topo-basin',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: { 'fill-color': topoBasin, 'fill-opacity': 1 },
      },
      {
        id: 'dec-topo-coast',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: {
          'line-color': topoCoast,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 14, 1.35],
          'line-opacity': 0.92,
        },
      },
      {
        id: 'dec-topo-waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: {
          'line-color': topoDrainage,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.55, 14, 1.0],
          'line-opacity': 0.72,
        },
      },
      {
        id: 'dec-topo-boundary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        filter: ['<=', ['get', 'admin_level'], 8],
        paint: {
          'line-color': topoBorder,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 14, 1.2],
          'line-dasharray': [5, 3],
          'line-opacity': 0.82,
        },
      },

      // ================= 03 HYDROLOGY =================
      {
        id: 'dec-water-intermittent',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: ['==', ['get', 'intermittent'], 1],
        paint: { 'fill-color': hydroShallow, 'fill-opacity': 0.72 },
      },
      {
        id: 'dec-water-fill',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: ['all', ['!=', ['get', 'intermittent'], 1], ['!=', ['get', 'brunnel'], 'tunnel']],
        paint: { 'fill-color': hydroFill, 'fill-opacity': 0.96 },
      },
      {
        id: 'dec-water-shore',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'water',
        filter: ['!=', ['get', 'brunnel'], 'tunnel'],
        paint: {
          'line-color': hydroStroke,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.85, 14, 1.4],
          'line-opacity': 0.85,
        },
      },
      {
        id: 'dec-waterway-stream',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        filter: ['all', ['!=', ['get', 'class'], 'river'], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': hydroWay,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.75, 12, 1.15, 15, 2.2],
          'line-opacity': 0.88,
        },
      },
      {
        id: 'dec-waterway-river',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        filter: ['all', ['==', ['get', 'class'], 'river'], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': hydroStroke,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.25, 12, 2.0, 15, 3.8],
          'line-opacity': 0.96,
        },
      },

      // ================= 04 GREEN CANOPY =================
      {
        id: 'dec-green-grass',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['grass', 'wetland', 'farmland']]],
        paint: { 'fill-color': greenGrass, 'fill-opacity': 0.86 },
      },
      {
        id: 'dec-green-park',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        paint: { 'fill-color': greenPark, 'fill-opacity': 0.94 },
      },
      {
        id: 'dec-green-landuse',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['park', 'cemetery', 'grass', 'meadow', 'forest', 'garden', 'golf_course']],
        ],
        paint: { 'fill-color': greenPark, 'fill-opacity': 0.92 },
      },
      {
        id: 'dec-green-wood',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: ['==', ['get', 'class'], 'wood'],
        paint: {
          'fill-color': greenWood,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.52, 11, 0.72, 14, 0.9],
        },
      },
      {
        id: 'dec-green-outline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'park',
        paint: { 'line-color': greenWood, 'line-width': 0.85, 'line-opacity': 0.65 },
      },
      {
        id: 'dec-green-landuse-outline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['park', 'cemetery']]],
        paint: { 'line-color': greenWood, 'line-width': 0.7, 'line-opacity': 0.5 },
      },

      ...buildDeconstructUrbanLayers({
        publicFill,
        publicEdge,
        publicCivic,
        zoneCommercial,
        zoneCommercialEdge,
        zoneIndustrial,
        zoneAero,
        builtFabric,
        builtFootprint,
        builtTall,
        streetMotorway,
        streetPrimary,
        streetSecondary,
        streetMinor,
        streetService,
        railAccent,
      }),
    ],
  };
}
