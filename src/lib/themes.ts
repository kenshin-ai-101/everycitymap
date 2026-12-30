/**
 * [INPUT]: 依赖 ./types 的 ThemeId/ThemeCategory/ThemeColorTriplet/DeconstructLayerId，依赖 ./posterThemes 的 8 套策展海报主题扩展
 * [OUTPUT]: 对外提供 THEMES（16 套主题）/getTheme 与调色板类型、颜色工具（mixHex/getEffectiveThemeColors）、
 *           THEME_COLOR_SLOTS/SWATCH_PRESETS、城市剖面分层元数据 DECONSTRUCT_LAYERS（含样式前缀）
 * [POS]: lib 的视觉数据层（纯数据 + 纯函数，不构建样式）；mapStyle / deconstructStyle / exportEngine 依赖它
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type {
  DeconstructLayerId,
  VerticalLayerId,
  ThemeCategory,
  ThemeColorTriplet,
  ThemeId,
} from './types';
import {
  POSTER_CURATED_THEMES,
  POSTER_THEME_SHORT_NAMES,
  POSTER_THEME_SWATCH_PRESETS,
} from './posterThemes';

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
  /** 主题专属海报题签主色（用于渐隐画报与装饰线，如午夜蓝配鎏金、陶土配焦棕） */
  posterText: string;
  /** 实时晕渲与地形剖面色调基调 */
  reliefTone: 'light' | 'warm' | 'dark';
  /** 城市剖面 04 绿地三阶色（林地 / 公园 / 草坪） */
  deconstructGreen: [string, string, string];
  /** 城市剖面 07 建筑三阶色（建成肌理 / 建筑足迹 / 高层） */
  deconstructBuilt: [string, string, string];
  /** 城市剖面轨交主强调色（省略时复用 palette.rail） */
  deconstructRail?: string;
  palette: ThemePalette;
}

const CORE_THEMES: ThemeDefinition[] = [
  {
    id: 'atlas',
    name: 'Atlas',
    subtitle: 'Modern color geography',
    category: 'EDITORIAL & PRINT',
    isDarkUi: false,
    swatchColors: ['#ffffff', '#7fa2d4', '#f0b45b'],
    textureMode: 'none',
    posterText: '#171b21',
    reliefTone: 'light',
    deconstructGreen: ['#3c9c74', '#5db982', '#acdcbc'],
    deconstructBuilt: ['#c8ccd0', '#78828f', '#38414f'],
    deconstructRail: '#c93b2b',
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
    posterText: '#302419',
    reliefTone: 'warm',
    deconstructGreen: ['#5c7454', '#849474', '#bcc4a4'],
    deconstructBuilt: ['#c7bcb0', '#8e8275', '#594d42'],
    deconstructRail: '#8f3e2b',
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
    posterText: '#0d0f12',
    reliefTone: 'light',
    deconstructGreen: ['#2c3438', '#525a60', '#a8aeb4'],
    deconstructBuilt: ['#c4c6ca', '#7a7e85', '#2e3138'],
    deconstructRail: '#111317',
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
    posterText: '#24414f',
    reliefTone: 'light',
    deconstructGreen: ['#5cac8c', '#8bc776', '#d4e49c'],
    deconstructBuilt: ['#e5e1d5', '#b3ad9e', '#7d776a'],
    deconstructRail: '#d99345',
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
    posterText: '#231f1e',
    reliefTone: 'warm',
    deconstructGreen: ['#449c74', '#74bd96', '#ace4c4'],
    deconstructBuilt: ['#ccc8bc', '#8a867a', '#4a4740'],
    deconstructRail: '#a63428',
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
    posterText: '#1b1e23',
    reliefTone: 'light',
    deconstructGreen: ['#5c7c5c', '#849c7c', '#c2d0bc'],
    deconstructBuilt: ['#ccc8c0', '#86837c', '#474540'],
    deconstructRail: '#d9382c',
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
    posterText: '#e8f4ff',
    reliefTone: 'dark',
    deconstructGreen: ['#347cc4', '#4a94db', '#214f85'],
    deconstructBuilt: ['#224373', '#4a82bd', '#8ec4f5'],
    deconstructRail: '#ffffff',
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
    posterText: '#f3f4f6',
    reliefTone: 'dark',
    deconstructGreen: ['#2c7c5c', '#3aa374', '#1d523e'],
    deconstructBuilt: ['#2e3238', '#4d535c', '#7c8490'],
    deconstructRail: '#eb7f36',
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

export const THEMES: ThemeDefinition[] = [...CORE_THEMES, ...POSTER_CURATED_THEMES];

export function getTheme(id: ThemeId): ThemeDefinition {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

/** Top-left dropdown theme order in 3D City Section studio */
export const DECONSTRUCT_THEME_ORDER: ThemeId[] = [
  'atlas',
  'contrast',
  'beige',
  'terracotta',
  'autumn',
  'cobalt',
  'noir',
  'watercolor',
  'wash',
  'sunset',
  'pastel',
  'ocean',
  'forest',
  'copper',
  'emerald',
  'paper',
  'ink',
  'metro',
  'blueprint',
  'night',
  'midnight',
  'cyberpunk',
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
  ...POSTER_THEME_SHORT_NAMES,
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
  ...POSTER_THEME_SWATCH_PRESETS,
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

/* ========================================================================
 * 城市剖面：自下（地下）而上（地面路网）的物理分层；轨道按位置互斥（隧道 → 地下，其余 → 道路与轨交）
 * prefix 是“样式图层 → 分层”归属的唯一来源：deconstructStyle 以它命名图层，
 * exportEngine 逐层截图、mapStyle 单层视图都按它筛选
 * ======================================================================== */
export interface DeconstructLayerMeta<Id extends DeconstructLayerId = DeconstructLayerId> {
  id: Id;
  index: string;
  /** 样式图层 id 前缀（互不为前缀，避免误归属） */
  prefix: string;
  name: string;
  shortName: string;
  description: string;
  dotColor: string;
  opaque: boolean;
}

export const DECONSTRUCT_LAYERS: DeconstructLayerMeta<VerticalLayerId>[] = [
  {
    id: 'underground',
    index: '01',
    prefix: 'dec-under-',
    name: 'Underground',
    shortName: 'Underground',
    description: 'Metro lines, rail & road tunnels beneath the surface.',
    dotColor: '#6b5b95',
    opaque: false,
  },
  {
    id: 'terrain',
    index: '02',
    prefix: 'dec-topo-',
    name: 'Topography',
    shortName: 'Terrain',
    description: 'Landmass base, coastlines & regional boundaries.',
    dotColor: '#8b6b4a',
    opaque: true,
  },
  {
    id: 'water',
    index: '03',
    prefix: 'dec-water',
    name: 'Hydrology',
    shortName: 'Water',
    description: 'Coastlines, bays, rivers, canals & wetlands.',
    dotColor: '#4a78a8',
    opaque: false,
  },
  {
    id: 'green',
    index: '04',
    prefix: 'dec-green-',
    name: 'Green Canopy',
    shortName: 'Green',
    description: 'Parks, woods, meadows & ecological reserves.',
    dotColor: '#3f9b6f',
    opaque: false,
  },
  {
    id: 'publicSpace',
    index: '05',
    prefix: 'dec-public-',
    name: 'Public Realm',
    shortName: 'Public',
    description: 'Campuses, hospitals, sports & leisure grounds, squares, pedestrian zones & piers.',
    dotColor: '#c97b9a',
    opaque: false,
  },
  {
    id: 'zones',
    index: '06',
    prefix: 'dec-zones-',
    name: 'Urban Zones',
    shortName: 'Zones',
    description: 'Commercial cores, industry, logistics & airports.',
    dotColor: '#d99a3c',
    opaque: false,
  },
  {
    id: 'buildings',
    index: '07',
    prefix: 'dec-built-',
    name: 'Built-up Areas',
    shortName: 'Built-up',
    description: 'Urban built-up fabric & height-graded building mass.',
    dotColor: '#4b5563',
    opaque: false,
  },
  {
    id: 'streets',
    index: '08',
    prefix: 'dec-streets-',
    name: 'Streets & Rail',
    shortName: 'Streets',
    description: 'Street web incl. bridges & viaducts, surface & elevated rail, runways & hubs.',
    dotColor: '#c84632',
    opaque: false,
  },
];

export const DECONSTRUCT_LAYER_COUNT = DECONSTRUCT_LAYERS.length;

export function getDeconstructLayerMeta(id: VerticalLayerId): DeconstructLayerMeta<VerticalLayerId> {
  return DECONSTRUCT_LAYERS.find((l) => l.id === id) ?? DECONSTRUCT_LAYERS[1];
}
