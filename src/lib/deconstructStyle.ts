/**
 * [INPUT]: 依赖 ./themes 的 getTheme/getEffectiveThemeColors/mixHex，依赖 ./mapSources 的数据源工厂，依赖 ./types
 * [OUTPUT]: 对外提供 buildDeconstructStyle（城市剖面切片样式）
 * [POS]: lib 的剖面样式层。每个样式图层以所属分层的前缀命名（见 DECONSTRUCT_LAYERS[].prefix），
 *        exportEngine 逐层截图、mapStyle 单层视图都按前缀筛选——前缀即分层归属的唯一来源
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';
import { getEffectiveThemeColors, getTheme, mixHex } from './themes';
import {
  makeDenseZonesSource,
  makeReliefSource,
  makeVectorSource,
  makeVersaTilesSource,
  OPENFREEMAP_GLYPHS,
} from './mapSources';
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
  const topoReliefVariant = dark
    ? 'topo-dark'
    : themeId === 'paper' || themeId === 'wash'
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

  // 04 Green Canopy — pixel-sampled reference signatures per each of the 8 visual styles
  const greenMap: Record<ThemeId, [string, string, string]> = {
    atlas: ['#3c9c74', '#5db982', '#acdcbc'],
    watercolor: ['#5cac8c', '#8bc776', '#d4e49c'],
    wash: ['#449c74', '#74bd96', '#ace4c4'],
    paper: ['#5c7454', '#849474', '#bcc4a4'],
    ink: ['#2c3438', '#525a60', '#a8aeb4'],
    metro: ['#5c7c5c', '#849c7c', '#c2d0bc'],
    blueprint: ['#347cc4', '#4a94db', '#214f85'],
    night: ['#2c7c5c', '#3aa374', '#1d523e'],
  };
  const [greenWood, greenPark, greenGrass] = greenMap[themeId];

  // 06 Urban Zones — driven directly by Color 3 (Accent) + exact reference industrial & institutional harmony
  const zoneCommercial = cAccent;
  const zoneCommercialEdge = dark
    ? mixHex(cAccent, '#ffffff', 0.24)
    : mixHex(cAccent, '#2a1c0a', 0.20);
  const zoneIndustrial =
    themeId === 'ink'
      ? mixHex(cAccent, cBase, 0.28)
      : themeId === 'blueprint'
        ? mixHex(cAccent, cBase, 0.30)
        : themeId === 'night'
          ? mixHex(cAccent, '#6b4a14', 0.28)
          : mixHex(cAccent, '#b89674', 0.26);
  const zoneAero =
    themeId === 'ink'
      ? '#92979f'
      : themeId === 'blueprint'
        ? '#6ba8e5'
        : themeId === 'night'
          ? '#647082'
          : mixHex(mixHex(cAccent, '#b8afd4', 0.7), cWater, 0.18);

  // 07 Built-up Areas — exact reference silhouette density per theme
  const builtMap: Record<ThemeId, [string, string, string]> = {
    atlas: ['#c8ccd0', '#78828f', '#38414f'],
    watercolor: ['#e5e1d5', '#b3ad9e', '#7d776a'],
    wash: ['#ccc8bc', '#8a867a', '#4a4740'],
    paper: ['#c7bcb0', '#8e8275', '#594d42'],
    ink: ['#c4c6ca', '#7a7e85', '#2e3138'],
    metro: ['#ccc8c0', '#86837c', '#474540'],
    blueprint: ['#224373', '#4a82bd', '#8ec4f5'],
    night: ['#2e3238', '#4d535c', '#7c8490'],
  };
  const [builtFabric, builtFootprint, builtTall] = builtMap[themeId];

  // 08 Streets & Rail — exact reference road web & rail accent per theme (adapts smoothly to custom colors!)
  const hasCustom = Boolean(customColors);
  const streetMotorway =
    themeId === 'watercolor' && hasCustom
      ? mixHex(cWater, '#18445c', 0.42)
      : themeId === 'metro' && hasCustom
        ? mixHex(cAccent, '#d9382c', 0.52)
        : themeId === 'night' && hasCustom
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

  const railAccent =
    themeId === 'blueprint'
      ? hasCustom
        ? mixHex(cAccent, '#ffffff', 0.62)
        : '#ffffff'
      : themeId === 'night'
        ? hasCustom
          ? cAccent
          : '#eb7f36'
        : themeId === 'watercolor'
          ? hasCustom
            ? mixHex(cAccent, '#c97c2e', 0.42)
            : '#d99345'
          : themeId === 'ink'
            ? hasCustom
              ? cAccent
              : '#111317'
            : themeId === 'paper'
              ? hasCustom
                ? mixHex(cAccent, '#8f3e2b', 0.55)
                : '#8f3e2b'
              : themeId === 'wash'
                ? hasCustom
                  ? mixHex(cAccent, '#a63428', 0.55)
                  : '#a63428'
                : themeId === 'metro'
                  ? hasCustom
                    ? mixHex(cAccent, '#d9382c', 0.55)
                    : '#d9382c'
                  : hasCustom
                    ? mixHex(cAccent, '#c93b2b', 0.55)
                    : '#c93b2b';

  // 01 Underground — 地铁为主角（发光轨迹），铁路隧道次之，道路隧道用虚线（制图惯例）
  const underMetro = dark ? mixHex(railAccent, '#ffffff', 0.18) : mixHex(railAccent, '#3b2a6b', 0.32);
  const underRail = mixHex(underMetro, cBase, 0.38);
  const underRoad = dark ? mixHex(cBase, '#ffffff', 0.42) : mixHex(cBase, '#2b2f36', 0.52);

  // 05 Public Realm — 石材/赤陶色系，与绿地的“软”开敞区分开；两级层次：
  //   公共设施用地（教育/医疗/体育/文化游憩）浅色打底，整城尺度即有数据；
  //   广场/步行区/码头（硬质公共空间）深色压在上层，街区尺度浮现
  const publicFill = dark ? mixHex(cBase, '#f0d9c4', 0.5) : mixHex(cBase, '#b8704f', 0.62);
  const publicEdge = dark ? mixHex(publicFill, '#ffffff', 0.3) : mixHex(publicFill, '#3a2216', 0.35);
  const publicCivic = mixHex(cBase, publicFill, dark ? 0.58 : 0.56);
  const CIVIC_LANDUSE = [
    'school', 'college', 'university', 'kindergarten', 'library', 'hospital',
    'stadium', 'pitch', 'track', 'playground', 'recreation_ground', 'theme_park', 'zoo',
  ];
  const CIVIC_LAND_VT = ['recreation_ground', 'playground', 'pitch', 'sports_centre', 'stadium', 'zoo', 'theme_park'];

  const RAIL_KINDS = ['rail', 'narrow_gauge', 'light_rail', 'subway', 'tram', 'funicular', 'monorail'];
  /*
   * 剖面按“物理位置”分层：
   *   轨道（严格互斥）：tunnel = true → 地下网络；其余（地面 + 高架）→ 道路与轨交
   *   道路：隧道 → 地下网络；地面道路与道路桥 → 道路与轨交
   * 轨道统一取自 VersaTiles：OFM 在 z<14 缺少地铁/轻轨，地面轨道只有 VersaTiles 的 40–50%。
   */
  const VT_TUNNEL: ExpressionSpecification = ['==', ['get', 'tunnel'], true];
  const VT_NOT_TUNNEL: ExpressionSpecification = ['!=', ['get', 'tunnel'], true];
  // 编组站/侧线/渡线在剖面尺度只会形成噪点
  const NOT_YARD: ExpressionSpecification = ['!', ['in', ['get', 'service'], ['literal', ['yard', 'siding', 'spur', 'crossover']]]];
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

      // ================= 05 PUBLIC REALM (civic land · squares · pedestrian zones · promenades · piers) =================
      {
        // 公共设施用地（OFM landuse）
        id: 'dec-public-civic',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', CIVIC_LANDUSE]],
        paint: { 'fill-color': publicCivic, 'fill-opacity': 0.9 },
      },
      {
        // 体育与游憩用地（VersaTiles land，补足 OFM 在部分城市缺失的休闲场地）
        id: 'dec-public-civic-vt',
        type: 'fill',
        source: 'versatiles',
        'source-layer': 'land',
        filter: ['in', ['get', 'kind'], ['literal', CIVIC_LAND_VT]],
        paint: { 'fill-color': publicCivic, 'fill-opacity': 0.9 },
      },
      {
        id: 'dec-public-civic-outline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', CIVIC_LANDUSE]],
        paint: {
          'line-color': publicEdge,
          // 远景加粗描边：都会尺度下几十米的设施用地仍能读作可见色块；近景回到细线
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.6, 11, 1.0, 13, 0.8, 15, 1.2],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.85, 13, 0.55],
        },
      },
      {
        id: 'dec-public-plaza',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['==', ['geometry-type'], 'Polygon'],
          ['==', ['get', 'class'], 'path'],
          ['==', ['get', 'subclass'], 'pedestrian'],
        ],
        paint: { 'fill-color': publicFill, 'fill-opacity': 0.94 },
      },
      {
        id: 'dec-public-pier',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['==', ['get', 'class'], 'pier']],
        paint: { 'fill-color': publicFill, 'fill-opacity': 0.94 },
      },
      {
        id: 'dec-public-outline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['==', ['geometry-type'], 'Polygon'],
          [
            'any',
            ['==', ['get', 'class'], 'pier'],
            ['all', ['==', ['get', 'class'], 'path'], ['==', ['get', 'subclass'], 'pedestrian']],
          ],
        ],
        paint: {
          'line-color': publicEdge,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 15, 1.2],
          'line-opacity': 0.8,
        },
      },
      {
        // 步行街与滨水步道（线）
        id: 'dec-public-promenade',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          [
            'any',
            ['==', ['get', 'class'], 'pier'],
            ['all', ['==', ['get', 'class'], 'path'], ['==', ['get', 'subclass'], 'pedestrian']],
          ],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': publicEdge,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.0, 13, 1.8, 15, 3.2],
          'line-opacity': 0.92,
        },
      },
      // ================= 06 URBAN ZONES (dense real OSM commercial/industrial + institutional/airports) =================
      {
        id: 'dec-zones-vt-industrial',
        type: 'fill',
        source: 'vtdense',
        'source-layer': 'land',
        filter: [
          'in',
          ['get', 'kind'],
          ['literal', ['industrial', 'brownfield', 'railway', 'quarry', 'garages', 'construction', 'landfill']],
        ],
        paint: { 'fill-color': zoneIndustrial, 'fill-opacity': 0.9 },
      },
      {
        id: 'dec-zones-vt-commercial',
        type: 'fill',
        source: 'vtdense',
        'source-layer': 'land',
        filter: ['in', ['get', 'kind'], ['literal', ['commercial', 'retail']]],
        paint: {
          'fill-color': zoneCommercial,
          'fill-outline-color': zoneCommercialEdge,
          'fill-opacity': 0.95,
        },
      },
      {
        id: 'dec-zones-ofm-industrial',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['industrial', 'railway', 'quarry', 'military', 'garages', 'dam', 'construction', 'bus_station']],
        ],
        paint: { 'fill-color': zoneIndustrial, 'fill-opacity': 0.88 },
      },
      {
        id: 'dec-zones-ofm-commercial',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['commercial', 'retail']]],
        paint: {
          'fill-color': zoneCommercial,
          'fill-outline-color': zoneCommercialEdge,
          'fill-opacity': 0.94,
        },
      },
      {
        id: 'dec-zones-aeroway',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        filter: ['in', ['get', 'class'], ['literal', ['aerodrome', 'apron', 'helipad']]],
        paint: { 'fill-color': zoneAero, 'fill-opacity': 0.92 },
      },

      // ================= 07 BUILT-UP AREAS & BUILDING MASS =================
      {
        id: 'dec-built-fabric',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: [
          'in',
          ['get', 'class'],
          [
            'literal',
            [
              'residential',
              'commercial',
              'retail',
              'industrial',
              'hospital',
              'school',
              'university',
              'college',
              'suburb',
              'neighbourhood',
              'garages',
            ],
          ],
        ],
        paint: {
          'fill-color': builtFabric,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.92, 14, 0.72, 16, 0.35],
        },
      },
      {
        id: 'dec-built-footprints',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        paint: {
          'fill-color': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], 12],
            0,
            builtFootprint,
            32,
            builtTall,
          ],
          'fill-opacity': 0.92,
        },
      },

      // ================= 08 STREETS & RAIL (surface + bridges/viaducts — tunnels live in 01 Underground) =================
      {
        id: 'dec-streets-ferry',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'ferry'],
        paint: {
          'line-color': streetMinor,
          'line-width': 1.0,
          'line-dasharray': [4, 4],
          'line-opacity': 0.65,
        },
      },
      {
        id: 'dec-streets-service',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['all', ['in', ['get', 'class'], ['literal', ['service', 'path', 'track']]], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': streetService,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.35, 14, 0.6, 16, 1.15],
          'line-opacity': 0.72,
        },
      },
      {
        id: 'dec-streets-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['all', ['in', ['get', 'class'], ['literal', ['minor', 'residential', 'living_street', 'unclassified']]], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': streetMinor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.45, 13, 0.8, 15, 1.45],
          'line-opacity': 0.88,
        },
      },
      {
        id: 'dec-streets-tertiary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['all', ['==', ['get', 'class'], 'tertiary'], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': streetSecondary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.45, 10, 0.72, 12, 1.0, 15, 2.0],
          'line-opacity': 0.9,
        },
      },
      {
        id: 'dec-streets-secondary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['all', ['==', ['get', 'class'], 'secondary'], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': streetSecondary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.65, 10, 0.95, 12, 1.3, 15, 2.5],
          'line-opacity': 0.95,
        },
      },
      {
        id: 'dec-streets-primary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['all', ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': streetPrimary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.95, 10, 1.35, 12, 1.85, 15, 3.2],
          'line-opacity': 0.98,
        },
      },
      {
        id: 'dec-streets-motorway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['all', ['==', ['get', 'class'], 'motorway'], ['!=', ['get', 'brunnel'], 'tunnel']],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': streetMotorway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.35, 10, 1.9, 12, 2.55, 15, 4.2],
        },
      },
      {
        // 地面与高架轨道：铁路、地铁出地面/高架段、轻轨、单轨、缆索铁路（VersaTiles）
        id: 'dec-streets-rail',
        type: 'line',
        source: 'versatiles',
        'source-layer': 'streets',
        filter: [
          'all',
          ['in', ['get', 'kind'], ['literal', RAIL_KINDS.filter((k) => k !== 'tram')]],
          VT_NOT_TUNNEL,
          NOT_YARD,
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': railAccent,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.0, 10, 1.45, 12, 1.85, 15, 2.8],
          'line-opacity': 0.94,
        },
      },
      {
        // 有轨电车：在街道上行驶，线宽更细
        id: 'dec-streets-tram',
        type: 'line',
        source: 'versatiles',
        'source-layer': 'streets',
        filter: ['all', ['==', ['get', 'kind'], 'tram'], VT_NOT_TUNNEL],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': railAccent,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.7, 12, 1.1, 15, 1.8],
          'line-opacity': 0.78,
        },
      },
      {
        id: 'dec-streets-taxiway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        filter: ['==', ['get', 'class'], 'taxiway'],
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': railAccent,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.85, 14, 1.8],
          'line-opacity': 0.85,
        },
      },
      {
        id: 'dec-streets-runway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        filter: ['==', ['get', 'class'], 'runway'],
        layout: { 'line-cap': 'butt' },
        paint: {
          'line-color': railAccent,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.0, 11, 3.2, 13, 4.4, 15, 6.8],
          'line-opacity': 0.96,
        },
      },
    ],
  };
}
