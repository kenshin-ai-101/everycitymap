import type { StyleSpecification, LayerSpecification } from 'maplibre-gl';
import type {
  DeconstructLayerId,
  LayerGroupId,
  MapLayerVisibility,
  ThemeCategory,
  ThemeId,
} from './types';

export interface ThemePalette {
  background: string;
  hillshadeShadow: string;
  hillshadeHighlight: string;
  hillshadeAccent: string;
  water: string;
  waterStroke: string;
  waterway: string;
  park: string;
  wood: string;
  grass: string;
  zoneCommercial: string;
  zoneIndustrial: string;
  zoneResidential: string;
  zoneInstitutional: string;
  aerowayFill: string;
  aerowayLine: string;
  buildingFill: string;
  buildingMid: string;
  buildingTall: string;
  buildingStroke: string;
  roadMotorway: string;
  roadMotorwayCasing: string;
  roadPrimary: string;
  roadSecondary: string;
  roadMinor: string;
  roadService: string;
  rail: string;
  boundary: string;
  labelPlace: string;
  labelPlaceHalo: string;
  labelRoad: string;
  labelRoadHalo: string;
  labelPoi: string;
  deconstructBg: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  category: ThemeCategory;
  isDarkUi: boolean;
  swatchColors: [string, string, string];
  textureMode?: 'none' | 'paper' | 'watercolor' | 'blueprint';
  palette: ThemePalette;
}

export const THEMES: ThemeDefinition[] = [
  {
    id: 'atlas',
    name: 'Atlas',
    subtitle: 'Modern color geography',
    category: 'EDITORIAL & PRINT',
    isDarkUi: false,
    swatchColors: ['#f8f8f5', '#7ea1c6', '#21262d'],
    textureMode: 'none',
    palette: {
      background: '#f8f8f5',
      hillshadeShadow: '#8c96a4',
      hillshadeHighlight: '#ffffff',
      hillshadeAccent: '#cfd5dc',
      water: '#80a3c8',
      waterStroke: '#5f84ab',
      waterway: '#92b4d6',
      park: '#cfe2c4',
      wood: '#bed7b1',
      grass: '#dcebd3',
      zoneCommercial: '#efe8dd',
      zoneIndustrial: '#e8e4ec',
      zoneResidential: '#f4f3ee',
      zoneInstitutional: '#ddd0ee',
      aerowayFill: '#e7e4dc',
      aerowayLine: '#9ea5b0',
      buildingFill: '#e3e2dc',
      buildingMid: '#d5d3cb',
      buildingTall: '#c0bdb3',
      buildingStroke: '#cbc9c0',
      roadMotorway: '#1b1f25',
      roadMotorwayCasing: '#ffffff',
      roadPrimary: '#2f353f',
      roadSecondary: '#555d69',
      roadMinor: '#9299a4',
      roadService: '#c1c6ce',
      rail: '#5e6877',
      boundary: '#a8b0bc',
      labelPlace: '#171b21',
      labelPlaceHalo: '#ffffff',
      labelRoad: '#38404c',
      labelRoadHalo: '#ffffff',
      labelPoi: '#596370',
      deconstructBg: '#eff2f6',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    subtitle: 'Warm archival parchment',
    category: 'EDITORIAL & PRINT',
    isDarkUi: false,
    swatchColors: ['#f2eadc', '#d5c7ae', '#4a3a2b'],
    textureMode: 'paper',
    palette: {
      background: '#f2eadc',
      hillshadeShadow: '#9e8b70',
      hillshadeHighlight: '#fbf6ec',
      hillshadeAccent: '#cbbba0',
      water: '#dcd0b8',
      waterStroke: '#baa88c',
      waterway: '#d0c2a7',
      park: '#e2dec8',
      wood: '#d6d2b8',
      grass: '#eae5d2',
      zoneCommercial: '#ebe0cc',
      zoneIndustrial: '#e6dbc7',
      zoneResidential: '#eee5d5',
      zoneInstitutional: '#e3d5bd',
      aerowayFill: '#e5d9c3',
      aerowayLine: '#a4937b',
      buildingFill: '#e1d6c1',
      buildingMid: '#d2c4aa',
      buildingTall: '#bcab8e',
      buildingStroke: '#c7b89c',
      roadMotorway: '#3a2d22',
      roadMotorwayCasing: '#f6efe3',
      roadPrimary: '#594838',
      roadSecondary: '#816f5d',
      roadMinor: '#ad9d8a',
      roadService: '#cfc2b0',
      rail: '#746352',
      boundary: '#b3a189',
      labelPlace: '#302419',
      labelPlaceHalo: '#f5eee1',
      labelRoad: '#5c4b3b',
      labelRoadHalo: '#f5eee1',
      labelPoi: '#796754',
      deconstructBg: '#efe9dd',
    },
  },
  {
    id: 'ink',
    name: 'Ink',
    subtitle: 'Crisp monochrome print',
    category: 'EDITORIAL & PRINT',
    isDarkUi: false,
    swatchColors: ['#f7f6f2', '#deded9', '#111111'],
    textureMode: 'paper',
    palette: {
      background: '#f7f6f2',
      hillshadeShadow: '#858580',
      hillshadeHighlight: '#ffffff',
      hillshadeAccent: '#c4c4be',
      water: '#e3e3de',
      waterStroke: '#a9a9a2',
      waterway: '#d2d2cc',
      park: '#ebebea',
      wood: '#e2e2de',
      grass: '#f0f0ec',
      zoneCommercial: '#efefeb',
      zoneIndustrial: '#e8e8e4',
      zoneResidential: '#f4f4f0',
      zoneInstitutional: '#e6e6e1',
      aerowayFill: '#eaeae5',
      aerowayLine: '#888882',
      buildingFill: '#deded9',
      buildingMid: '#cacac4',
      buildingTall: '#aeaea7',
      buildingStroke: '#bcbcb5',
      roadMotorway: '#0a0a0a',
      roadMotorwayCasing: '#f7f6f2',
      roadPrimary: '#1d1d1d',
      roadSecondary: '#474747',
      roadMinor: '#848484',
      roadService: '#bcbcb8',
      rail: '#3d3d3d',
      boundary: '#999993',
      labelPlace: '#0d0d0d',
      labelPlaceHalo: '#f9f9f6',
      labelRoad: '#2b2b2b',
      labelRoadHalo: '#f9f9f6',
      labelPoi: '#525252',
      deconstructBg: '#f0f0ed',
    },
  },
  {
    id: 'watercolor',
    name: 'Watercolor Atlas',
    subtitle: 'Lush botanical & turquoise wash',
    category: 'ARTISTIC',
    isDarkUi: false,
    swatchColors: ['#f6f2e8', '#68c3d0', '#96ca8c'],
    textureMode: 'watercolor',
    palette: {
      background: '#f6f2e8',
      hillshadeShadow: '#8ea39d',
      hillshadeHighlight: '#fdfaf2',
      hillshadeAccent: '#cad5cc',
      water: '#6ec3d1',
      waterStroke: '#469eae',
      waterway: '#84d0dc',
      park: '#a8d59b',
      wood: '#8dc181',
      grass: '#c2e2b6',
      zoneCommercial: '#f1dfc8',
      zoneIndustrial: '#e9dfd0',
      zoneResidential: '#f4ede0',
      zoneInstitutional: '#ecd4be',
      aerowayFill: '#eadfce',
      aerowayLine: '#8c9c9e',
      buildingFill: '#e7dcc9',
      buildingMid: '#d9c9b1',
      buildingTall: '#c4b195',
      buildingStroke: '#cfbfa6',
      roadMotorway: '#394b52',
      roadMotorwayCasing: '#faf6ed',
      roadPrimary: '#52676f',
      roadSecondary: '#7b8f96',
      roadMinor: '#adb9bc',
      roadService: '#d0d7d6',
      rail: '#5d737a',
      boundary: '#97a9ad',
      labelPlace: '#27383f',
      labelPlaceHalo: '#faf6ee',
      labelRoad: '#4d6168',
      labelRoadHalo: '#faf6ee',
      labelPoi: '#5b7075',
      deconstructBg: '#edf3f1',
    },
  },
  {
    id: 'wash',
    name: 'Ink Wash',
    subtitle: 'Cerulean watercolor & ink',
    category: 'ARTISTIC',
    isDarkUi: false,
    swatchColors: ['#efede7', '#89adbd', '#2a3339'],
    textureMode: 'watercolor',
    palette: {
      background: '#efede7',
      hillshadeShadow: '#7d8a8e',
      hillshadeHighlight: '#f9f8f4',
      hillshadeAccent: '#bfc8c9',
      water: '#8eb1c1',
      waterStroke: '#618596',
      waterway: '#a3c1ce',
      park: '#c3cfc1',
      wood: '#aebfae',
      grass: '#d3ddd0',
      zoneCommercial: '#e4e1d8',
      zoneIndustrial: '#dddad2',
      zoneResidential: '#ebe8e1',
      zoneInstitutional: '#d8dad4',
      aerowayFill: '#e1ded6',
      aerowayLine: '#859094',
      buildingFill: '#d4d5cf',
      buildingMid: '#bfc2bc',
      buildingTall: '#a2a7a2',
      buildingStroke: '#b5b8b2',
      roadMotorway: '#1e262c',
      roadMotorwayCasing: '#f1efe9',
      roadPrimary: '#38434a',
      roadSecondary: '#69747b',
      roadMinor: '#9ca4a8',
      roadService: '#c4c9cb',
      rail: '#4b5861',
      boundary: '#96a0a5',
      labelPlace: '#1c2429',
      labelPlaceHalo: '#f2f0ea',
      labelRoad: '#3d4951',
      labelRoadHalo: '#f2f0ea',
      labelPoi: '#5b676e',
      deconstructBg: '#eaece9',
    },
  },
  {
    id: 'metro',
    name: 'Metro',
    subtitle: 'Transit & rail arteries',
    category: 'TRANSIT & ARCHITECTURAL',
    isDarkUi: false,
    swatchColors: ['#f5f1e8', '#c9382b', '#22262b'],
    textureMode: 'none',
    palette: {
      background: '#f5f1e8',
      hillshadeShadow: '#9a968c',
      hillshadeHighlight: '#fcfaf5',
      hillshadeAccent: '#d6d1c6',
      water: '#c5d6e1',
      waterStroke: '#9cb5c5',
      waterway: '#d0dfe8',
      park: '#dbe5d4',
      wood: '#cad8c1',
      grass: '#e5ece0',
      zoneCommercial: '#ece6da',
      zoneIndustrial: '#e6e0d5',
      zoneResidential: '#f2ede3',
      zoneInstitutional: '#e6dfd3',
      aerowayFill: '#e8e2d6',
      aerowayLine: '#8d9299',
      buildingFill: '#e3ddd2',
      buildingMid: '#d5cec1',
      buildingTall: '#c0b8a9',
      buildingStroke: '#cdc6b9',
      roadMotorway: '#c9382b',
      roadMotorwayCasing: '#f8f5ee',
      roadPrimary: '#24282e',
      roadSecondary: '#666c75',
      roadMinor: '#aaa79f',
      roadService: '#d2cec5',
      rail: '#c9382b',
      boundary: '#a3a098',
      labelPlace: '#1b1e23',
      labelPlaceHalo: '#f7f4ec',
      labelRoad: '#3a3f47',
      labelRoadHalo: '#f7f4ec',
      labelPoi: '#636870',
      deconstructBg: '#f0ede6',
    },
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    subtitle: 'Prussian cyanotype CAD',
    category: 'TRANSIT & ARCHITECTURAL',
    isDarkUi: true,
    swatchColors: ['#133456', '#3c83ba', '#eaf6ff'],
    textureMode: 'blueprint',
    palette: {
      background: '#123354',
      hillshadeShadow: '#081b2e',
      hillshadeHighlight: '#2c6596',
      hillshadeAccent: '#1c4d7a',
      water: '#0a2139',
      waterStroke: '#57a8e0',
      waterway: '#102e4d',
      park: '#184068',
      wood: '#1b4773',
      grass: '#153a5f',
      zoneCommercial: '#194570',
      zoneIndustrial: '#173f67',
      zoneResidential: '#14385c',
      zoneInstitutional: '#1e4e7d',
      aerowayFill: '#19456e',
      aerowayLine: '#72b8eb',
      buildingFill: '#1d4d7c',
      buildingMid: '#255f96',
      buildingTall: '#3176b5',
      buildingStroke: '#5ea9de',
      roadMotorway: '#ffffff',
      roadMotorwayCasing: '#0d2640',
      roadPrimary: '#d5eeff',
      roadSecondary: '#86c2eb',
      roadMinor: '#4d8bb9',
      roadService: '#2d628d',
      rail: '#9ad4ff',
      boundary: '#5293c4',
      labelPlace: '#f0f8ff',
      labelPlaceHalo: '#0d2742',
      labelRoad: '#c5e6ff',
      labelRoadHalo: '#0d2742',
      labelPoi: '#8ec7f0',
      deconstructBg: '#0c2238',
    },
  },
  {
    id: 'night',
    name: 'Night',
    subtitle: 'Dark nocturnal charcoal',
    category: 'TRANSIT & ARCHITECTURAL',
    isDarkUi: true,
    swatchColors: ['#0d1015', '#1d2430', '#f0eee8'],
    textureMode: 'none',
    palette: {
      background: '#0d1015',
      hillshadeShadow: '#050709',
      hillshadeHighlight: '#242c38',
      hillshadeAccent: '#171c24',
      water: '#06080c',
      waterStroke: '#222d3d',
      waterway: '#0a0e16',
      park: '#111a16',
      wood: '#0f1713',
      grass: '#131d19',
      zoneCommercial: '#141922',
      zoneIndustrial: '#12161e',
      zoneResidential: '#10141b',
      zoneInstitutional: '#181e29',
      aerowayFill: '#151a22',
      aerowayLine: '#4a5568',
      buildingFill: '#171c24',
      buildingMid: '#202836',
      buildingTall: '#2d394c',
      buildingStroke: '#2a3342',
      roadMotorway: '#f5f2e9',
      roadMotorwayCasing: '#090b0f',
      roadPrimary: '#c6cbd4',
      roadSecondary: '#737c8c',
      roadMinor: '#3c4452',
      roadService: '#232933',
      rail: '#9ca3af',
      boundary: '#3a4250',
      labelPlace: '#f3f4f6',
      labelPlaceHalo: '#0a0c10',
      labelRoad: '#b8c0cc',
      labelRoadHalo: '#0a0c10',
      labelPoi: '#8b95a5',
      deconstructBg: '#090c11',
    },
  },
];

export function getTheme(id: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export interface DeconstructLayerMeta {
  id: DeconstructLayerId;
  index: string;
  name: string;
  shortName: string;
  description: string;
  dotColor: string;
  opaque: boolean;
}

export const DECONSTRUCT_LAYERS: DeconstructLayerMeta[] = [
  {
    id: 'terrain',
    index: '01',
    name: 'Topography',
    shortName: 'Terrain',
    description: 'Landmass base, coastlines & regional boundaries.',
    dotColor: '#8b6b4a',
    opaque: true,
  },
  {
    id: 'water',
    index: '02',
    name: 'Hydrology',
    shortName: 'Water',
    description: 'Coastlines, bays, rivers, canals & wetlands.',
    dotColor: '#4a78a8',
    opaque: false,
  },
  {
    id: 'green',
    index: '03',
    name: 'Green Canopy',
    shortName: 'Green',
    description: 'Parks, woods, meadows & ecological reserves.',
    dotColor: '#3f9b6f',
    opaque: false,
  },
  {
    id: 'zones',
    index: '04',
    name: 'Urban Zones',
    shortName: 'Zones',
    description: 'Commercial cores, campuses, industry & airports.',
    dotColor: '#d99a3c',
    opaque: false,
  },
  {
    id: 'buildings',
    index: '05',
    name: 'Built-up Areas',
    shortName: 'Built-up',
    description: 'Urban built-up fabric & height-graded building mass.',
    dotColor: '#4b5563',
    opaque: false,
  },
  {
    id: 'streets',
    index: '06',
    name: 'Streets & Rail',
    shortName: 'Streets',
    description: 'Street web, rail arteries, runways & hubs.',
    dotColor: '#c84632',
    opaque: false,
  },
];

export interface BuildStyleOptions {
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  isolatedLayer?: LayerGroupId;
  transparentBackground?: boolean;
  includeTerrainDem?: boolean;
}

const OPENFREEMAP_TILEJSON = 'https://tiles.openfreemap.org/planet';
const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

function makeVectorSource(): StyleSpecification['sources'][string] {
  return {
    type: 'vector',
    url: OPENFREEMAP_TILEJSON,
    attribution: '© OpenStreetMap contributors · ODbL 1.0',
  };
}

function makeDenseZonesSource(): StyleSpecification['sources'][string] {
  // Custom vtdense:// protocol streams VersaTiles Shortbread 1.1 dense OSM `land` zones
  // (direct pass-through at z >= 10, 2×2 z10-to-z9 stitched MVT at z === 9).
  return {
    type: 'vector',
    tiles: ['vtdense://{z}/{x}/{y}'],
    minzoom: 9,
    maxzoom: 14,
    attribution: '© VersaTiles · © OpenStreetMap contributors',
  };
}

function makeReliefSource(
  variant: 'light' | 'warm' | 'dark' | 'topo' | 'topo-warm' | 'topo-dark'
): StyleSpecification['sources'][string] {
  // Custom relief:// protocol renders alpha-masked Swiss/Imhof 3D shaded relief from
  // global Mapterhorn Terrarium DEM tiles (pure transparent flat plains, zero stencil bugs).
  return {
    type: 'raster',
    tiles: [`relief://${variant}/{z}/{x}/{y}`],
    tileSize: 512,
    minzoom: 0,
    maxzoom: 12,
    attribution: '© Mapterhorn',
  };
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
    const decStyle = buildDeconstructStyle(themeId);
    const groupPrefixes: Record<DeconstructLayerId, string> = {
      terrain: 'dec-topo-',
      water: 'dec-water',
      green: 'dec-green-',
      zones: 'dec-zones-',
      buildings: 'dec-built-',
      streets: 'dec-streets-',
    };
    const prefix = groupPrefixes[iso];
    const theme = getTheme(themeId);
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
              : theme.isDarkUi
                ? theme.palette.background
                : themeId === 'paper'
                  ? '#f5efe3'
                  : '#ffffff',
          },
        },
        ...filteredLayers,
      ],
    };
  }

  const theme = getTheme(themeId);
  const p = theme.palette;
  const showAnyLabels = !options.layers.hideAllLabels;
  const showPlace = showAnyLabels && options.layers.showPlaceLabels;
  const showRoad = showAnyLabels && options.layers.showRoadLabels;
  const showPoi = showAnyLabels && options.layers.showPoi;
  const use3DBuildings = options.mode === '3d' && options.layers.showBuildings;
  const show2DBuildings = options.mode === '2d' || !options.layers.showBuildings;

  const liveReliefVariant = theme.isDarkUi
    ? 'dark'
    : themeId === 'paper'
      ? 'warm'
      : 'light';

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

  // 06. STREETS & RAIL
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.0, 14, 5.5],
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 13.5, 0.35, 16, 1.2],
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 11.2, 0.35, 14, 1.05, 16, 2.3],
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.35, 9, 0.55, 12, 1.0, 14, 1.85, 16, 3.6],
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.5, 10, 0.8, 14, themeId === 'metro' ? 2.1 : 1.15],
        'line-dasharray': themeId === 'metro' ? [1, 0] : [3, 2],
        'line-opacity': themeId === 'metro' ? 0.95 : 0.72,
      },
    },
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.55, 9, 0.85, 12, 1.55, 14, 2.6, 16, 5.0],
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.25, 9, 1.9, 12, 3.1, 14, 5.2, 16, 8.6],
        'line-opacity': 0.85,
      },
    },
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
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.85, 9, 1.25, 12, 2.1, 14, 3.4, 16, 6.2],
      },
    }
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

  return style;
}

/**
 * Purpose-built ultra-fine architectural style for the 6-Layer Deconstruct plate capture.
 * Designed for 2× supersampled 2400×1800 rendering at (zoom + 1.0), streaming 4× higher-resolution
 * OSM vector tiles (z13/z14 buildings, micro-canals, pocket parks, residential alleys, rail & runways).
 */
export function buildDeconstructStyle(themeId: ThemeId): StyleSpecification {
  const theme = getTheme(themeId);
  const p = theme.palette;
  const dark = theme.isDarkUi;

  // 01 Topography — pure white/parchment/dark landmass + alpha-masked Mapterhorn 3D relief + pale basin
  const topoLand = dark ? p.background : themeId === 'paper' ? '#f6f0e4' : '#ffffff';
  const topoReliefVariant = dark
    ? 'topo-dark'
    : themeId === 'paper'
      ? 'topo-warm'
      : 'topo';
  const topoBasin = dark
    ? themeId === 'blueprint'
      ? '#0d2640'
      : '#070a0f'
    : themeId === 'paper'
      ? '#ebe2ce'
      : '#e3ecf6';
  const topoCoast = dark
    ? themeId === 'blueprint'
      ? '#559cd1'
      : '#3b485c'
    : '#aebac7';
  const topoDrainage = dark ? 'rgba(148,184,224,0.28)' : '#c5cfd9';
  const topoBorder = dark ? 'rgba(255,255,255,0.26)' : '#bcc5cf';
  const topoSand = dark ? 'rgba(255,255,255,0.06)' : '#f2efe7';

  // 02 Hydrology — two-tone ocean/river cobalt + crisp canal/stream filigree
  const hydroFill =
    themeId === 'atlas'
      ? '#7b9ec9'
      : themeId === 'watercolor'
        ? '#58bdd2'
        : themeId === 'wash'
          ? '#7ba3b8'
          : themeId === 'blueprint'
            ? '#1d5a91'
            : themeId === 'night'
              ? '#1e3e66'
              : p.water;
  const hydroShallow =
    themeId === 'atlas'
      ? '#a8c6e0'
      : themeId === 'watercolor'
        ? '#97dce6'
        : themeId === 'blueprint'
          ? '#2a75b3'
          : themeId === 'night'
            ? '#2a5385'
            : p.waterway;
  const hydroStroke =
    themeId === 'blueprint'
      ? '#73c7ff'
      : themeId === 'night'
        ? '#457db8'
        : themeId === 'ink'
          ? '#70706a'
          : '#4a73a8';
  const hydroWay =
    themeId === 'blueprint'
      ? '#62b8f2'
      : themeId === 'night'
        ? '#3f73ab'
        : themeId === 'ink'
          ? '#82827c'
          : themeId === 'paper'
            ? '#a69375'
            : '#547fb8';

  // 03 Green Canopy — rich multi-tiered botanical emerald, forest, park & wetland wash
  const greenWood =
    themeId === 'ink'
      ? '#8a8a84'
      : themeId === 'paper'
        ? '#83916a'
        : themeId === 'blueprint'
          ? '#298f7c'
          : themeId === 'night'
            ? '#1f8058'
            : '#348d5d';
  const greenPark =
    themeId === 'ink'
      ? '#b0b0aa'
      : themeId === 'paper'
        ? '#a5b28c'
        : themeId === 'blueprint'
          ? '#3db09a'
          : themeId === 'night'
            ? '#2da171'
            : '#5db982';
  const greenGrass =
    themeId === 'ink'
      ? '#cccccc'
      : themeId === 'paper'
        ? '#c3cbb0'
        : themeId === 'blueprint'
          ? '#247569'
          : themeId === 'night'
            ? '#1a6144'
            : '#9cd9b0';

  // 04 Urban Zones — crisp multi-hued functional planning mosaic
  const zoneCommercial =
    themeId === 'ink'
      ? '#666660'
      : themeId === 'blueprint'
        ? '#f5bd6c'
        : themeId === 'night'
          ? '#e0a040'
          : '#dda03e';
  const zoneCommercialEdge =
    themeId === 'ink'
      ? '#444440'
      : themeId === 'blueprint'
        ? '#ffd699'
        : '#bd8326';
  const zoneIndustrial =
    themeId === 'ink'
      ? '#94948e'
      : themeId === 'blueprint'
        ? '#cfa07a'
        : themeId === 'night'
          ? '#b88b68'
          : '#cca06e';
  const zoneInstitutional =
    themeId === 'ink'
      ? '#7c7c76'
      : themeId === 'blueprint'
        ? '#a494eb'
        : themeId === 'night'
          ? '#9280de'
          : '#9c86cc';
  const zoneAero =
    themeId === 'blueprint' ? '#8dbce8' : themeId === 'night' ? '#7b88a8' : '#a799cc';

  // 05 Built-up Areas — continuous metropolitan built-up silhouette + dense z13/z14 building footprints
  const builtFabric =
    themeId === 'blueprint'
      ? '#3872a6'
      : themeId === 'night'
        ? '#334054'
        : themeId === 'paper'
          ? '#cac0ad'
          : '#c3c8cf';
  const builtFootprint =
    themeId === 'blueprint'
      ? '#6bb3eb'
      : themeId === 'night'
        ? '#64748b'
        : themeId === 'paper'
          ? '#98886e'
          : '#78828f';
  const builtTall =
    themeId === 'blueprint'
      ? '#bae3ff'
      : themeId === 'night'
        ? '#a0aec0'
        : themeId === 'paper'
          ? '#64523c'
          : '#38414f';

  // 06 Streets & Rail — copperplate hairline road web + signature crimson transit/rail/runways
  const railAccent =
    themeId === 'blueprint'
      ? '#7dd3fc'
      : themeId === 'night'
        ? '#fb923c'
        : themeId === 'ink'
          ? '#1a1a1a'
          : '#c9412e';

  return {
    version: 8,
    name: `EveryCityMap Deconstruct · ${theme.name}`,
    glyphs: OPENFREEMAP_GLYPHS,
    sources: {
      openmaptiles: makeVectorSource(),
      vtdense: makeDenseZonesSource(),
      relief_topo: makeReliefSource(topoReliefVariant),
    },
    layers: [
      // ================= 01 TOPOGRAPHY =================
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

      // ================= 02 HYDROLOGY =================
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

      // ================= 03 GREEN CANOPY =================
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
          ['literal', ['park', 'cemetery', 'pitch', 'playground', 'grass', 'stadium', 'recreation_ground', 'meadow', 'forest', 'garden', 'golf_course']],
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
        filter: ['in', ['get', 'class'], ['literal', ['park', 'cemetery', 'pitch']]],
        paint: { 'line-color': greenWood, 'line-width': 0.7, 'line-opacity': 0.5 },
      },

      // ================= 04 URBAN ZONES (dense real OSM commercial/industrial + institutional/airports) =================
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
        filter: ['in', ['get', 'class'], ['literal', ['commercial', 'retail', 'theme_park']]],
        paint: {
          'fill-color': zoneCommercial,
          'fill-outline-color': zoneCommercialEdge,
          'fill-opacity': 0.94,
        },
      },
      {
        id: 'dec-zones-institutional',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: [
          'in',
          ['get', 'class'],
          ['literal', ['hospital', 'school', 'university', 'college', 'stadium', 'track']],
        ],
        paint: { 'fill-color': zoneInstitutional, 'fill-opacity': 0.94 },
      },
      {
        id: 'dec-zones-aeroway',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        filter: ['in', ['get', 'class'], ['literal', ['aerodrome', 'apron', 'helipad']]],
        paint: { 'fill-color': zoneAero, 'fill-opacity': 0.92 },
      },

      // ================= 05 BUILT-UP AREAS & BUILDING MASS =================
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

      // ================= 06 STREETS & RAIL =================
      {
        id: 'dec-streets-ferry',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'ferry'],
        paint: {
          'line-color': p.roadMinor,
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
        filter: ['in', ['get', 'class'], ['literal', ['service', 'path', 'track', 'pier']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.roadService,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.35, 14, 0.6, 16, 1.15],
          'line-opacity': 0.72,
        },
      },
      {
        id: 'dec-streets-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['minor', 'residential', 'living_street', 'unclassified']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.roadMinor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.45, 13, 0.8, 15, 1.45],
          'line-opacity': 0.88,
        },
      },
      {
        id: 'dec-streets-tertiary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'tertiary'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.roadSecondary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.45, 10, 0.72, 12, 1.0, 15, 2.0],
          'line-opacity': 0.9,
        },
      },
      {
        id: 'dec-streets-secondary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'secondary'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.roadSecondary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.65, 10, 0.95, 12, 1.3, 15, 2.5],
          'line-opacity': 0.95,
        },
      },
      {
        id: 'dec-streets-primary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.roadPrimary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.95, 10, 1.35, 12, 1.85, 15, 3.2],
          'line-opacity': 0.98,
        },
      },
      {
        id: 'dec-streets-motorway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'motorway'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': p.roadMotorway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.35, 10, 1.9, 12, 2.55, 15, 4.2],
        },
      },
      {
        id: 'dec-streets-rail',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['rail', 'transit', 'cable_car']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': railAccent,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.0, 10, 1.45, 12, 1.85, 15, 2.8],
          'line-opacity': 0.94,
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
