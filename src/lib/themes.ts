import type { StyleSpecification, LayerSpecification } from 'maplibre-gl';
import type {
  DeconstructLayerId,
  LayerGroupId,
  MapLayerVisibility,
  ThemeCategory,
  ThemeColorTriplet,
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
  deconstructBgInner: string;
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
    swatchColors: ['#ffffff', '#7fa2d4', '#f0b45b'],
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
      deconstructBg: '#e6ebf2',
      deconstructBgInner: '#f7f9fc',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    subtitle: 'Warm archival parchment',
    category: 'EDITORIAL & PRINT',
    isDarkUi: false,
    swatchColors: ['#f7f1e5', '#b2c4c4', '#c79252'],
    textureMode: 'paper',
    palette: {
      background: '#f7f1e5',
      hillshadeShadow: '#9a8970',
      hillshadeHighlight: '#fcf8ef',
      hillshadeAccent: '#cfc0a6',
      water: '#a8bcbc',
      waterStroke: '#839999',
      waterway: '#bdd0cf',
      park: '#c6ccb0',
      wood: '#9eaa86',
      grass: '#dce0ca',
      zoneCommercial: '#e6d3b5',
      zoneIndustrial: '#dfd2bc',
      zoneResidential: '#f2eadb',
      zoneInstitutional: '#ddd4cf',
      aerowayFill: '#e3d8c5',
      aerowayLine: '#9e8d77',
      buildingFill: '#dfd5c3',
      buildingMid: '#cfc2ad',
      buildingTall: '#b8a890',
      buildingStroke: '#c4b69e',
      roadMotorway: '#4a382c',
      roadMotorwayCasing: '#f8f2e7',
      roadPrimary: '#665042',
      roadSecondary: '#8f7968',
      roadMinor: '#baa695',
      roadService: '#d6c8b8',
      rail: '#8f3e2b',
      boundary: '#b3a189',
      labelPlace: '#302419',
      labelPlaceHalo: '#f7f1e5',
      labelRoad: '#5c4b3b',
      labelRoadHalo: '#f7f1e5',
      labelPoi: '#796754',
      deconstructBg: '#e2d7c7',
      deconstructBgInner: '#f2ebe0',
    },
  },
  {
    id: 'ink',
    name: 'Ink',
    subtitle: 'Crisp monochrome print',
    category: 'EDITORIAL & PRINT',
    isDarkUi: false,
    swatchColors: ['#faf9f6', '#c7ccd4', '#363940'],
    textureMode: 'paper',
    palette: {
      background: '#faf9f6',
      hillshadeShadow: '#858580',
      hillshadeHighlight: '#ffffff',
      hillshadeAccent: '#c4c4be',
      water: '#c7ccd4',
      waterStroke: '#8d949e',
      waterway: '#d8dce2',
      park: '#d6d9dc',
      wood: '#bfc4c9',
      grass: '#e8eaec',
      zoneCommercial: '#e2e4e7',
      zoneIndustrial: '#dadce0',
      zoneResidential: '#f3f3f0',
      zoneInstitutional: '#d4d7dc',
      aerowayFill: '#e4e6e9',
      aerowayLine: '#7d828a',
      buildingFill: '#d8dadc',
      buildingMid: '#bfc2c7',
      buildingTall: '#9da1a8',
      buildingStroke: '#b2b6bc',
      roadMotorway: '#111317',
      roadMotorwayCasing: '#faf9f6',
      roadPrimary: '#262930',
      roadSecondary: '#555961',
      roadMinor: '#92969e',
      roadService: '#c6c9ce',
      rail: '#111317',
      boundary: '#94989f',
      labelPlace: '#0d0f12',
      labelPlaceHalo: '#faf9f6',
      labelRoad: '#2b2e35',
      labelRoadHalo: '#faf9f6',
      labelPoi: '#52565e',
      deconstructBg: '#e3e2dc',
      deconstructBgInner: '#f2f1ed',
    },
  },
  {
    id: 'watercolor',
    name: 'Watercolor Atlas',
    subtitle: 'Lush botanical & turquoise wash',
    category: 'ARTISTIC',
    isDarkUi: false,
    swatchColors: ['#f5f3ed', '#86d3e3', '#e6c188'],
    textureMode: 'watercolor',
    palette: {
      background: '#f5f3ed',
      hillshadeShadow: '#8ea39d',
      hillshadeHighlight: '#fcfaf4',
      hillshadeAccent: '#ccd6cc',
      water: '#78c7db',
      waterStroke: '#489fb8',
      waterway: '#94d7e6',
      park: '#b4dc9b',
      wood: '#88c48c',
      grass: '#d8e8b6',
      zoneCommercial: '#f0dec0',
      zoneIndustrial: '#e8decb',
      zoneResidential: '#f3efe6',
      zoneInstitutional: '#e6dff0',
      aerowayFill: '#eae4d8',
      aerowayLine: '#83a4b0',
      buildingFill: '#e8e3d7',
      buildingMid: '#dbd4c5',
      buildingTall: '#c7beab',
      buildingStroke: '#d0c8b8',
      roadMotorway: '#3589b3',
      roadMotorwayCasing: '#f8f6f0',
      roadPrimary: '#52a3c7',
      roadSecondary: '#7fc0db',
      roadMinor: '#b4d9e6',
      roadService: '#d4e6ec',
      rail: '#d99345',
      boundary: '#97aeb5',
      labelPlace: '#24414f',
      labelPlaceHalo: '#f8f6f0',
      labelRoad: '#3d697d',
      labelRoadHalo: '#f8f6f0',
      labelPoi: '#527380',
      deconstructBg: '#e7e4d9',
      deconstructBgInner: '#f5f3ec',
    },
  },
  {
    id: 'wash',
    name: 'Ink Wash',
    subtitle: 'Cerulean watercolor & ink',
    category: 'ARTISTIC',
    isDarkUi: false,
    swatchColors: ['#fcf7ec', '#82cfe6', '#f0a868'],
    textureMode: 'watercolor',
    palette: {
      background: '#fcf7ec',
      hillshadeShadow: '#828a8c',
      hillshadeHighlight: '#fefbf4',
      hillshadeAccent: '#c9c8c0',
      water: '#7cc4dc',
      waterStroke: '#4c9ab8',
      waterway: '#9cd7e8',
      park: '#b6dfc6',
      wood: '#8bc7a6',
      grass: '#d4ecdc',
      zoneCommercial: '#f6d4b2',
      zoneIndustrial: '#edd6be',
      zoneResidential: '#f7f1e5',
      zoneInstitutional: '#e2dce8',
      aerowayFill: '#ece5d8',
      aerowayLine: '#889296',
      buildingFill: '#ddd8cd',
      buildingMid: '#ccc6b9',
      buildingTall: '#b3aca0',
      buildingStroke: '#c4beb2',
      roadMotorway: '#2b2726',
      roadMotorwayCasing: '#fcf7ec',
      roadPrimary: '#45403d',
      roadSecondary: '#736c68',
      roadMinor: '#a8a09b',
      roadService: '#cfc8c2',
      rail: '#a63428',
      boundary: '#9e9992',
      labelPlace: '#231f1e',
      labelPlaceHalo: '#fcf7ec',
      labelRoad: '#47423e',
      labelRoadHalo: '#fcf7ec',
      labelPoi: '#66605c',
      deconstructBg: '#e8e1d4',
      deconstructBgInner: '#f7f3eb',
    },
  },
  {
    id: 'metro',
    name: 'Metro',
    subtitle: 'Transit & rail arteries',
    category: 'TRANSIT & ARCHITECTURAL',
    isDarkUi: false,
    swatchColors: ['#f7f4ed', '#bdd0dc', '#e08448'],
    textureMode: 'none',
    palette: {
      background: '#f7f4ed',
      hillshadeShadow: '#9a968c',
      hillshadeHighlight: '#fcfaf5',
      hillshadeAccent: '#d6d1c6',
      water: '#b5cad6',
      waterStroke: '#8ca9ba',
      waterway: '#c7d8e2',
      park: '#cedcc8',
      wood: '#b4c9ae',
      grass: '#dfe8da',
      zoneCommercial: '#f0cdb2',
      zoneIndustrial: '#e8d7c5',
      zoneResidential: '#f3efe6',
      zoneInstitutional: '#dfdce6',
      aerowayFill: '#e8e4da',
      aerowayLine: '#8d9299',
      buildingFill: '#e0ddd4',
      buildingMid: '#cfccc3',
      buildingTall: '#b8b4ab',
      buildingStroke: '#c9c5bc',
      roadMotorway: '#d9382c',
      roadMotorwayCasing: '#f8f5ee',
      roadPrimary: '#3a3d42',
      roadSecondary: '#6c7078',
      roadMinor: '#a8abb0',
      roadService: '#d0d2d4',
      rail: '#d9382c',
      boundary: '#a3a098',
      labelPlace: '#1b1e23',
      labelPlaceHalo: '#f7f4ed',
      labelRoad: '#3a3f47',
      labelRoadHalo: '#f7f4ed',
      labelPoi: '#636870',
      deconstructBg: '#e5dfd5',
      deconstructBgInner: '#f4f0e9',
    },
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    subtitle: 'Prussian cyanotype CAD',
    category: 'TRANSIT & ARCHITECTURAL',
    isDarkUi: true,
    swatchColors: ['#13294b', '#1b5894', '#3b7bc2'],
    textureMode: 'blueprint',
    palette: {
      background: '#13294b',
      hillshadeShadow: '#08162b',
      hillshadeHighlight: '#2f6aa8',
      hillshadeAccent: '#1c4478',
      water: '#0c1e3a',
      waterStroke: '#4a98dc',
      waterway: '#163763',
      park: '#1b4378',
      wood: '#21518f',
      grass: '#173966',
      zoneCommercial: '#245896',
      zoneIndustrial: '#1d487d',
      zoneResidential: '#173763',
      zoneInstitutional: '#2a64a8',
      aerowayFill: '#1e4b82',
      aerowayLine: '#6eb4eb',
      buildingFill: '#1e467a',
      buildingMid: '#2a5f9e',
      buildingTall: '#3c7cc2',
      buildingStroke: '#63aae0',
      roadMotorway: '#ffffff',
      roadMotorwayCasing: '#0f2240',
      roadPrimary: '#d8eeff',
      roadSecondary: '#86c2f0',
      roadMinor: '#4b8ac4',
      roadService: '#2b5e94',
      rail: '#ffffff',
      boundary: '#5293cc',
      labelPlace: '#f0f8ff',
      labelPlaceHalo: '#0d2240',
      labelRoad: '#c5e6ff',
      labelRoadHalo: '#0d2240',
      labelPoi: '#8ec7f0',
      deconstructBg: '#081529',
      deconstructBgInner: '#122848',
    },
  },
  {
    id: 'night',
    name: 'Night',
    subtitle: 'Dark nocturnal charcoal',
    category: 'TRANSIT & ARCHITECTURAL',
    isDarkUi: true,
    swatchColors: ['#1c1e22', '#1b4659', '#e59a28'],
    textureMode: 'none',
    palette: {
      background: '#1c1e22',
      hillshadeShadow: '#0a0b0d',
      hillshadeHighlight: '#32363d',
      hillshadeAccent: '#23262b',
      water: '#132f3d',
      waterStroke: '#2d6880',
      waterway: '#1b4659',
      park: '#1d362c',
      wood: '#183026',
      grass: '#223d32',
      zoneCommercial: '#30291c',
      zoneIndustrial: '#262420',
      zoneResidential: '#212328',
      zoneInstitutional: '#262933',
      aerowayFill: '#24272d',
      aerowayLine: '#5a6370',
      buildingFill: '#25282e',
      buildingMid: '#30343c',
      buildingTall: '#424752',
      buildingStroke: '#3a3f47',
      roadMotorway: '#eb7f36',
      roadMotorwayCasing: '#15171a',
      roadPrimary: '#b8bec7',
      roadSecondary: '#707680',
      roadMinor: '#454a52',
      roadService: '#2c3036',
      rail: '#f59a42',
      boundary: '#424750',
      labelPlace: '#f3f4f6',
      labelPlaceHalo: '#14161a',
      labelRoad: '#b8c0cc',
      labelRoadHalo: '#14161a',
      labelPoi: '#8b95a5',
      deconstructBg: '#0d0e11',
      deconstructBgInner: '#1a1c20',
    },
  },
];

export function getTheme(id: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Reference top-left dropdown theme order matching everycitymap.com */
export const DECONSTRUCT_THEME_ORDER: ThemeId[] = [
  'atlas',
  'watercolor',
  'wash',
  'paper',
  'ink',
  'metro',
  'blueprint',
  'night',
];

export const THEME_SHORT_NAMES: Record<ThemeId, string> = {
  atlas: 'Atlas',
  watercolor: 'Watercolor',
  wash: 'Ink Wash',
  paper: 'Paper',
  ink: 'Ink',
  metro: 'Metro',
  blueprint: 'Blueprint',
  night: 'Night',
};

export const THEME_COLOR_SLOTS: ReadonlyArray<{
  index: 0 | 1 | 2;
  key: 'base' | 'water' | 'accent';
  label: string;
}> = [
  { index: 0, key: 'base', label: 'Base' },
  { index: 1, key: 'water', label: 'Water' },
  { index: 2, key: 'accent', label: 'Accent' },
];

/** Curated harmonious swatch choices per theme & slot for instant 1-click color customization */
export const THEME_COLOR_SWATCH_PRESETS: Record<
  ThemeId,
  [string[], string[], string[]]
> = {
  atlas: [
    ['#ffffff', '#f8f7f2', '#eef2f6', '#f4efe6'],
    ['#7fa2d4', '#5b92c9', '#6ab7c9', '#8ea6b8'],
    ['#f0b45b', '#e08448', '#c95c48', '#7d78c9'],
  ],
  watercolor: [
    ['#f5f3ed', '#faf6ec', '#eef6f3', '#f7efe6'],
    ['#86d3e3', '#52b8cc', '#6ea9d6', '#72c2b2'],
    ['#e6c188', '#df9b62', '#cf7a6e', '#94b572'],
  ],
  wash: [
    ['#fcf7ec', '#f5f2ea', '#eef2f3', '#f9f0e4'],
    ['#82cfe6', '#6da7bd', '#558fa8', '#98bac7'],
    ['#f0a868', '#d97a54', '#c99352', '#708491'],
  ],
  paper: [
    ['#f7f1e5', '#f2e8d4', '#ebe2ce', '#f8f4eb'],
    ['#b2c4c4', '#8ea8a8', '#9eb5c7', '#c7baa2'],
    ['#c79252', '#b06b42', '#8c7a5b', '#6d8259'],
  ],
  ink: [
    ['#faf9f6', '#f2f1ed', '#e8e8e3', '#ffffff'],
    ['#c7ccd4', '#aeb5c0', '#d5d8dd', '#9098a3'],
    ['#363940', '#181a1f', '#5c6069', '#8a4a3a'],
  ],
  metro: [
    ['#f7f4ed', '#ffffff', '#efece4', '#f2f4f7'],
    ['#bdd0dc', '#8fb5cc', '#a4c4bd', '#c7cfd6'],
    ['#e08448', '#d43528', '#d9a036', '#2e6db4'],
  ],
  blueprint: [
    ['#13294b', '#0d1f3c', '#18365e', '#102438'],
    ['#1b5894', '#134273', '#246da8', '#155269'],
    ['#3b7bc2', '#60b5f5', '#f0b85b', '#52d1c4'],
  ],
  night: [
    ['#1c1e22', '#0d1015', '#171923', '#1a181c'],
    ['#1b4659', '#162d47', '#133d3c', '#263445'],
    ['#e59a28', '#f2784b', '#60a5fa', '#a78bfa'],
  ],
};

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [128, 128, 128];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function mixHex(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const t = Math.max(0, Math.min(1, ratioB));
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function getEffectiveThemeColors(
  themeId: ThemeId,
  customColors?: ThemeColorTriplet
): ThemeColorTriplet {
  const def = getTheme(themeId).swatchColors;
  if (!customColors) return [def[0], def[1], def[2]];
  return [
    customColors[0] || def[0],
    customColors[1] || def[1],
    customColors[2] || def[2],
  ];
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
  customColors?: ThemeColorTriplet;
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
    const decStyle = buildDeconstructStyle(themeId, options.customColors);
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
export function buildDeconstructStyle(
  themeId: ThemeId,
  customColors?: ThemeColorTriplet
): StyleSpecification {
  const theme = getTheme(themeId);
  const p = theme.palette;
  const dark = theme.isDarkUi;
  const [cBase, cWater, cAccent] = getEffectiveThemeColors(themeId, customColors);

  // 01 Topography — authentic per-theme ground driven by Color 1 (Base) + alpha-masked Mapterhorn 3D relief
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

  // 02 Hydrology — driven directly by Color 2 (Water) with harmonious deep/shallow/stroke derivation
  const hydroFill = cWater;
  const hydroShallow = mixHex(cWater, cBase, dark ? 0.28 : 0.34);
  const hydroStroke = dark
    ? mixHex(cWater, '#ffffff', 0.42)
    : mixHex(cWater, '#162638', 0.34);
  const hydroWay = dark
    ? mixHex(cWater, '#ffffff', 0.30)
    : mixHex(cWater, '#1f364d', 0.26);

  // 03 Green Canopy — pixel-sampled reference signatures per each of the 8 visual styles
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

  // 04 Urban Zones — driven directly by Color 3 (Accent) + exact reference industrial & institutional harmony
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
  const zoneInstitutional =
    themeId === 'ink'
      ? mixHex(cAccent, cBase, 0.42)
      : themeId === 'blueprint'
        ? mixHex(cAccent, '#9bd0ff', 0.42)
        : themeId === 'night'
          ? '#6e7a8c'
          : themeId === 'paper'
            ? '#a99fa8'
            : themeId === 'metro'
              ? '#a5a7ba'
              : themeId === 'watercolor'
                ? '#c4bdd4'
                : '#b8afd4';
  const zoneAero =
    themeId === 'ink'
      ? '#92979f'
      : themeId === 'blueprint'
        ? '#6ba8e5'
        : themeId === 'night'
          ? '#647082'
          : mixHex(zoneInstitutional, cWater, 0.18);

  // 05 Built-up Areas — exact reference silhouette density per theme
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

  // 06 Streets & Rail — exact reference road web & rail accent per theme (adapts smoothly to custom colors!)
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
        filter: ['in', ['get', 'class'], ['literal', ['service', 'path', 'track', 'pier']]],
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
        filter: ['in', ['get', 'class'], ['literal', ['minor', 'residential', 'living_street', 'unclassified']]],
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
        filter: ['==', ['get', 'class'], 'tertiary'],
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
        filter: ['==', ['get', 'class'], 'secondary'],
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
        filter: ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]],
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
        filter: ['==', ['get', 'class'], 'motorway'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': streetMotorway,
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
