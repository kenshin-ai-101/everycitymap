/**
 * [INPUT]: 依赖 maplibre-gl 的 ExpressionSpecification / LayerSpecification 类型
 * [OUTPUT]: 对外提供 DeconstructUrbanStyleTokens、RAIL_KINDS、VT_NOT_TUNNEL、NOT_YARD 与 buildDeconstructUrbanLayers（05 公共领域 / 06 分区 / 07 建筑 / 08 道路与轨交图层构建器）
 * [POS]: lib 的垂直剖面城市表层样式构建模块，由 deconstructStyle 装配以保持各分层前缀与渲染顺序一致
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';

export const RAIL_KINDS = [
  'rail',
  'narrow_gauge',
  'light_rail',
  'subway',
  'tram',
  'funicular',
  'monorail',
];

export const VT_TUNNEL: ExpressionSpecification = ['==', ['get', 'tunnel'], true];
export const VT_NOT_TUNNEL: ExpressionSpecification = ['!=', ['get', 'tunnel'], true];
/** 编组站/侧线/渡线在剖面尺度只会形成噪点 */
export const NOT_YARD: ExpressionSpecification = [
  '!',
  ['in', ['get', 'service'], ['literal', ['yard', 'siding', 'spur', 'crossover']]],
];

const CIVIC_LANDUSE = [
  'school',
  'college',
  'university',
  'kindergarten',
  'library',
  'hospital',
  'stadium',
  'pitch',
  'track',
  'playground',
  'recreation_ground',
  'theme_park',
  'zoo',
];

const CIVIC_LAND_VT = [
  'recreation_ground',
  'playground',
  'pitch',
  'sports_centre',
  'stadium',
  'zoo',
  'theme_park',
];

export interface DeconstructUrbanStyleTokens {
  publicFill: string;
  publicEdge: string;
  publicCivic: string;
  zoneCommercial: string;
  zoneCommercialEdge: string;
  zoneIndustrial: string;
  zoneAero: string;
  builtFabric: string;
  builtFootprint: string;
  builtTall: string;
  streetMotorway: string;
  streetPrimary: string;
  streetSecondary: string;
  streetMinor: string;
  streetService: string;
  railAccent: string;
}

/**
 * 构建垂直剖面上部四层（05 公共领域 → 06 分区 → 07 建筑 → 08 道路与轨交）的 MapLibre 图层清单。
 * 前缀 dec-public- / dec-zones- / dec-built- / dec-streets- 与 DECONSTRUCT_LAYERS 严格对齐。
 */
export function buildDeconstructUrbanLayers(
  t: DeconstructUrbanStyleTokens
): LayerSpecification[] {
  return [
    // ================= 05 PUBLIC REALM (civic land · squares · pedestrian zones · promenades · piers) =================
    {
      id: 'dec-public-civic',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', CIVIC_LANDUSE]],
      paint: { 'fill-color': t.publicCivic, 'fill-opacity': 0.9 },
    },
    {
      id: 'dec-public-civic-vt',
      type: 'fill',
      source: 'versatiles',
      'source-layer': 'land',
      filter: ['in', ['get', 'kind'], ['literal', CIVIC_LAND_VT]],
      paint: { 'fill-color': t.publicCivic, 'fill-opacity': 0.9 },
    },
    {
      id: 'dec-public-civic-outline',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', CIVIC_LANDUSE]],
      paint: {
        'line-color': t.publicEdge,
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
      paint: { 'fill-color': t.publicFill, 'fill-opacity': 0.94 },
    },
    {
      id: 'dec-public-pier',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['==', ['get', 'class'], 'pier']],
      paint: { 'fill-color': t.publicFill, 'fill-opacity': 0.94 },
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
        'line-color': t.publicEdge,
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 15, 1.2],
        'line-opacity': 0.8,
      },
    },
    {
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
        'line-color': t.publicEdge,
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.0, 13, 1.8, 15, 3.2],
        'line-opacity': 0.92,
      },
    },

    // ================= 06 URBAN ZONES (dense real OSM commercial/industrial + airports) =================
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
      paint: { 'fill-color': t.zoneIndustrial, 'fill-opacity': 0.9 },
    },
    {
      id: 'dec-zones-vt-commercial',
      type: 'fill',
      source: 'vtdense',
      'source-layer': 'land',
      filter: ['in', ['get', 'kind'], ['literal', ['commercial', 'retail']]],
      paint: {
        'fill-color': t.zoneCommercial,
        'fill-outline-color': t.zoneCommercialEdge,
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
      paint: { 'fill-color': t.zoneIndustrial, 'fill-opacity': 0.88 },
    },
    {
      id: 'dec-zones-ofm-commercial',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['commercial', 'retail']]],
      paint: {
        'fill-color': t.zoneCommercial,
        'fill-outline-color': t.zoneCommercialEdge,
        'fill-opacity': 0.94,
      },
    },
    {
      id: 'dec-zones-aeroway',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'aeroway',
      filter: ['in', ['get', 'class'], ['literal', ['aerodrome', 'apron', 'helipad']]],
      paint: { 'fill-color': t.zoneAero, 'fill-opacity': 0.92 },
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
        'fill-color': t.builtFabric,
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
          t.builtFootprint,
          32,
          t.builtTall,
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
        'line-color': t.streetMinor,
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
        'line-color': t.streetService,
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
        'line-color': t.streetMinor,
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
        'line-color': t.streetSecondary,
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
        'line-color': t.streetSecondary,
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
        'line-color': t.streetPrimary,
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
        'line-color': t.streetMotorway,
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.35, 10, 1.9, 12, 2.55, 15, 4.2],
      },
    },
    {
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
        'line-color': t.railAccent,
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.0, 10, 1.45, 12, 1.85, 15, 2.8],
        'line-opacity': 0.94,
      },
    },
    {
      id: 'dec-streets-tram',
      type: 'line',
      source: 'versatiles',
      'source-layer': 'streets',
      filter: ['all', ['==', ['get', 'kind'], 'tram'], VT_NOT_TUNNEL],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.railAccent,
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
        'line-color': t.railAccent,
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
        'line-color': t.railAccent,
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 2.0, 11, 3.2, 13, 4.4, 15, 6.8],
        'line-opacity': 0.96,
      },
    },
  ];
}
