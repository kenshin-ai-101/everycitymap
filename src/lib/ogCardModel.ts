/**
 * [INPUT]: 依赖 ./cities 的 getCityBySlug/CURATED_CITIES、./themes 的 THEMES/getTheme 与 ./types
 * [OUTPUT]: 对外提供 SITE_URL、OgCardVariant、OgCardCityItem、OgCompareCardData、OgDeconstructCardData、OgCardModel、OgMapArtGeometry、OgImageQueryParams、buildOgImageUrl、buildTriptychShareQuery、buildRibbonShareQuery、buildCompareShareQuery、buildDeconstructShareQuery、generateDeterministicCityArt 与 resolveOgCardModel
 * [POS]: lib 的动态 OG 社交分享卡纯数据与确定性地图矢量纹理模型（零 DOM/Next/打包依赖），被 /api/og 路由、页面 generateMetadata 与单元测试共同消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { CURATED_CITIES, getCityBySlug } from './cities';
import { DECONSTRUCT_LAYER_COUNT, THEMES, getTheme } from './themes';
import type {
  CompareMode,
  DeconstructLayout,
  PlateMaskShape,
  SectionAxisId,
  ThemeId,
} from './types';

function formatOgCoordinates(lat: number, lng: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${ns}  ·  ${Math.abs(lng).toFixed(4)}° ${ew}`;
}

function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  const vercelPreview = process.env.VERCEL_URL?.trim();
  if (vercelPreview) {
    return `https://${vercelPreview.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  }
  return 'https://everycitymap.com';
}

export const SITE_URL = resolveSiteUrl();

export type OgCardVariant =
  | 'brand'
  | 'city'
  | 'triptych'
  | 'ribbon'
  | 'compare'
  | 'calculator'
  | 'deconstruct';

export interface OgImageQueryParams {
  city?: string;
  theme?: string;
  mode?: 'triptych' | 'ribbon' | 'compare' | 'calculator' | 'deconstruct';
  cities?: string[];
  themes?: string[];
  angle?: 'vertical' | 'diagonal';
  darkFrame?: boolean;
  compareMode?: CompareMode;
  rightTheme?: string;
  rightCity?: string;
  rightName?: string;
  splitPct?: number;
  layout?: DeconstructLayout;
  axis?: SectionAxisId;
  mask?: PlateMaskShape;
  title?: string;
}

export interface OgDeconstructCardData {
  city: OgCardCityItem;
  layout: DeconstructLayout;
  layoutLabel: string;
  axis: SectionAxisId;
  axisLabel: string;
  mask: PlateMaskShape;
  layerCount: number;
  layerColors: string[];
}

export interface OgCompareCardData {
  mode: CompareMode;
  leftCity: OgCardCityItem;
  rightCity: OgCardCityItem;
  leftBadge: string;
  rightBadge: string;
  splitPct: number;
}

export interface OgCardCityItem {
  slug: string;
  name: string;
  country: string;
  coordinatesText: string;
  themeId: ThemeId;
  themeName: string;
  isDarkUi: boolean;
  palette: {
    background: string;
    water: string;
    park: string;
    buildingFill: string;
    roadMinor: string;
    roadPrimary: string;
    roadMotorway: string;
    ink: string;
    mutedInk: string;
  };
  swatches: [string, string, string];
}

export interface OgCardModel {
  variant: OgCardVariant;
  headline: string;
  subtitle: string;
  badge: string;
  primaryCity: OgCardCityItem;
  triptychCities?: [OgCardCityItem, OgCardCityItem, OgCardCityItem];
  ribbonBands?: OgCardCityItem[];
  ribbonDarkFrame?: boolean;
  compare?: OgCompareCardData;
  deconstruct?: OgDeconstructCardData;
  brandRibbonSwatches: Array<{ id: ThemeId; bg: string; road: string; water: string }>;
}

export interface OgMapArtGeometry {
  waterPath: string;
  parkPaths: string[];
  minorRoads: Array<[number, number, number, number]>;
  primaryRoads: Array<[number, number, number, number]>;
  motorwayPath: string;
  blocks: Array<{ x: number; y: number; w: number; h: number }>;
}

const VALID_THEME_IDS = new Set<string>(THEMES.map((t) => t.id));
const DECONSTRUCT_LAYOUT_LABELS: Record<DeconstructLayout, string> = {
  stack: '3D Isometric Stack',
  cascade: 'Stepped Cascade',
  unfold: 'Unfolded Atlas Grid',
  cutaway: 'Architectural Cutaway',
  crystal: 'Acrylic Crystal Block',
  fan: 'Pop-Up Atlas Folio',
  helix: 'Helical Strata Tower',
  blueprint: 'Technical Blueprint',
  diorama: '3D Terrain Diorama',
  slab: 'Paper Relief Slab',
  lightbox: 'Paper-Cut Lightbox',
  dome: 'Orbital Relief Dome',
};
const VALID_LAYOUTS = new Set<string>(Object.keys(DECONSTRUCT_LAYOUT_LABELS));
const VALID_AXES = new Set<string>(['vertical', 'roads', 'heights']);
const VALID_MASKS = new Set<string>(['plate', 'organic', 'circle']);

/** 统一构造 /api/og 图像 URL，供全站 metadata 与分享卡复用 */
export function buildOgImageUrl(params: OgImageQueryParams = {}): string {
  const sp = new URLSearchParams();
  if (params.mode === 'triptych') {
    sp.set('mode', 'triptych');
    if (params.cities && params.cities.length > 0) {
      sp.set('cities', params.cities.slice(0, 3).join(','));
    }
    if (params.title?.trim()) {
      sp.set('title', params.title.trim().slice(0, 48));
    }
  } else if (params.mode === 'ribbon') {
    sp.set('mode', 'ribbon');
    if (params.city?.trim()) {
      sp.set('city', params.city.trim().toLowerCase());
    }
    const validThemes = (params.themes ?? [])
      .filter((t) => VALID_THEME_IDS.has(t))
      .slice(0, 6);
    if (validThemes.length >= 2) {
      sp.set('themes', validThemes.join(','));
    }
    if (params.angle === 'vertical') sp.set('angle', 'vertical');
    if (params.darkFrame) sp.set('mat', 'dark');
  } else if (params.mode === 'compare') {
    sp.set('mode', 'compare');
    if (params.city?.trim()) sp.set('city', params.city.trim().toLowerCase());
    if (params.compareMode) sp.set('cm', params.compareMode);
    if (params.rightTheme && VALID_THEME_IDS.has(params.rightTheme)) {
      sp.set('rtheme', params.rightTheme);
    }
    if (params.rightCity?.trim()) sp.set('rcity', params.rightCity.trim().toLowerCase());
    if (params.rightName?.trim()) sp.set('rname', params.rightName.trim().slice(0, 40));
    if (
      typeof params.splitPct === 'number' &&
      Number.isFinite(params.splitPct) &&
      Math.round(params.splitPct) !== 50
    ) {
      sp.set('split', String(Math.max(15, Math.min(85, Math.round(params.splitPct)))));
    }
  } else if (params.mode === 'calculator') {
    sp.set('mode', 'calculator');
  } else if (params.mode === 'deconstruct') {
    sp.set('mode', 'deconstruct');
    if (params.city?.trim()) sp.set('city', params.city.trim().toLowerCase());
    if (params.layout && VALID_LAYOUTS.has(params.layout)) sp.set('layout', params.layout);
    if (params.axis && params.axis !== 'vertical' && VALID_AXES.has(params.axis)) {
      sp.set('axis', params.axis);
    }
    if (params.mask && params.mask !== 'plate' && VALID_MASKS.has(params.mask)) {
      sp.set('mask', params.mask);
    }
  } else if (params.city?.trim()) {
    sp.set('city', params.city.trim().toLowerCase());
  }
  if (params.theme && VALID_THEME_IDS.has(params.theme)) {
    sp.set('theme', params.theme);
  }
  const qs = sp.toString();
  return qs ? `/api/og?${qs}` : '/api/og';
}

/** 构造挂在 3D 地形沙盘分享 URL 上的轻量查询串，供社交爬虫（不发 hash）直出 3D 等轴测剖面 OG 预览图 */
export function buildDeconstructShareQuery(params: {
  theme?: ThemeId;
  layout?: DeconstructLayout;
  axis?: SectionAxisId;
  mask?: PlateMaskShape;
}): string {
  const sp = new URLSearchParams();
  sp.set('mode', 'deconstruct');
  if (params.theme && VALID_THEME_IDS.has(params.theme)) sp.set('theme', params.theme);
  if (params.layout && VALID_LAYOUTS.has(params.layout)) sp.set('layout', params.layout);
  if (params.axis && params.axis !== 'vertical' && VALID_AXES.has(params.axis)) {
    sp.set('axis', params.axis);
  }
  if (params.mask && params.mask !== 'plate' && VALID_MASKS.has(params.mask)) {
    sp.set('mask', params.mask);
  }
  return `?${sp.toString()}`;
}

/** 构造挂在分屏卷帘对比分享 URL 上的轻量查询串，供社交爬虫（不发 hash）直出对比 OG 预览图 */
export function buildCompareShareQuery(params: {
  compareMode: CompareMode;
  leftTheme?: ThemeId;
  rightTheme?: ThemeId;
  rightCitySlug?: string;
  rightCityName?: string;
  splitPct?: number;
}): string {
  const sp = new URLSearchParams();
  sp.set('mode', 'compare');
  sp.set('cm', params.compareMode);
  if (params.leftTheme && VALID_THEME_IDS.has(params.leftTheme)) {
    sp.set('theme', params.leftTheme);
  }
  if (params.compareMode === 'theme' && params.rightTheme && VALID_THEME_IDS.has(params.rightTheme)) {
    sp.set('rtheme', params.rightTheme);
  }
  if (params.compareMode === 'cities') {
    if (params.rightCitySlug?.trim()) {
      sp.set('rcity', params.rightCitySlug.trim().toLowerCase().slice(0, 40));
    }
    if (params.rightCityName?.trim() && !getCityBySlug(params.rightCitySlug ?? '')) {
      sp.set('rname', params.rightCityName.trim().slice(0, 40));
    }
  }
  if (typeof params.splitPct === 'number' && Number.isFinite(params.splitPct)) {
    const rounded = Math.max(15, Math.min(85, Math.round(params.splitPct)));
    if (rounded !== 50) sp.set('split', String(rounded));
  }
  return `?${sp.toString()}`;
}

/** 构造挂在多主题色带分享 URL 上的轻量查询串，供社交爬虫（不发 hash）直出色带 OG 预览图 */
export function buildRibbonShareQuery(params: {
  themes: readonly ThemeId[];
  angle?: 'vertical' | 'diagonal';
  darkFrame?: boolean;
}): string {
  const sp = new URLSearchParams();
  sp.set('mode', 'ribbon');
  const valid = params.themes.filter((t) => VALID_THEME_IDS.has(t)).slice(0, 6);
  if (valid.length >= 2) sp.set('themes', valid.join(','));
  if (params.angle === 'vertical') sp.set('angle', 'vertical');
  if (params.darkFrame) sp.set('mat', 'dark');
  return `?${sp.toString()}`;
}

/** 构造挂在三城分享 URL 上的轻量查询串，供社交爬虫（不发 hash）直出三联 OG 预览图 */
export function buildTriptychShareQuery(params: {
  cities: readonly string[];
  theme?: string;
  title?: string;
}): string {
  const sp = new URLSearchParams();
  sp.set('mode', 'triptych');
  const cleanCities = params.cities
    .slice(0, 3)
    .map((c) => c.trim().slice(0, 40))
    .filter(Boolean);
  if (cleanCities.length > 0) sp.set('cities', cleanCities.join(','));
  if (params.theme && VALID_THEME_IDS.has(params.theme)) sp.set('theme', params.theme);
  if (params.title?.trim()) sp.set('title', params.title.trim().slice(0, 48));
  return `?${sp.toString()}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 按城市 slug 确定性生成独一无二且边缘可缓存的矢量街区、水系河湾与主干道构图（400×400 归一化视口） */
export function generateDeterministicCityArt(seedKey: string): OgMapArtGeometry {
  const rand = mulberry32(hashSeed(seedKey || 'tokyo'));

  // Organic river / bay contour across lower-right or diagonal
  const riverY0 = Math.round(170 + rand() * 110);
  const riverY1 = Math.round(120 + rand() * 150);
  const riverY2 = Math.round(210 + rand() * 120);
  const riverW = Math.round(38 + rand() * 34);
  const waterPath =
    `M -10 ${riverY0} Q 130 ${riverY1}, 250 ${riverY2} T 410 ${Math.round(140 + rand() * 140)} ` +
    `L 410 ${Math.round(330 + rand() * 70)} L -10 ${riverY0 + riverW + 90} Z`;

  // 3 curated park polygons
  const parkPaths: string[] = [];
  for (let i = 0; i < 3; i++) {
    const px = Math.round(35 + rand() * 270);
    const py = Math.round(28 + rand() * 160);
    const pw = Math.round(42 + rand() * 68);
    const ph = Math.round(34 + rand() * 54);
    parkPaths.push(`M ${px} ${py} L ${px + pw} ${py + 6} L ${px + pw - 8} ${py + ph} L ${px + 5} ${py + ph - 5} Z`);
  }

  // Fine orthogonal + slight rotated street lattice
  const minorRoads: Array<[number, number, number, number]> = [];
  const step = Math.round(26 + rand() * 10);
  const skew = Math.round((rand() - 0.5) * 44);
  for (let x = -40; x <= 440; x += step) {
    minorRoads.push([x, 0, x + skew, 400]);
  }
  for (let y = -40; y <= 440; y += step) {
    minorRoads.push([0, y, 400, y - Math.round(skew * 0.65)]);
  }

  // 5 primary urban avenues
  const primaryRoads: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 5; i++) {
    if (i % 2 === 0) {
      const y = Math.round(52 + i * 64 + rand() * 24);
      primaryRoads.push([0, y, 400, Math.round(y + (rand() - 0.5) * 70)]);
    } else {
      const x = Math.round(70 + i * 62 + rand() * 22);
      primaryRoads.push([x, 0, Math.round(x + (rand() - 0.5) * 70), 400]);
    }
  }

  // Hero motorway / expressway arc
  const mStartY = Math.round(60 + rand() * 140);
  const mMidX = Math.round(140 + rand() * 120);
  const mMidY = Math.round(120 + rand() * 120);
  const mEndY = Math.round(80 + rand() * 220);
  const motorwayPath = `M -10 ${mStartY} Q ${mMidX} ${mMidY}, 410 ${mEndY}`;

  // Subtle architectural footprint blocks
  const blocks: Array<{ x: number; y: number; w: number; h: number }> = [];
  for (let i = 0; i < 18; i++) {
    blocks.push({
      x: Math.round(18 + rand() * 340),
      y: Math.round(18 + rand() * 310),
      w: Math.round(12 + rand() * 24),
      h: Math.round(10 + rand() * 20),
    });
  }

  return { waterPath, parkPaths, minorRoads, primaryRoads, motorwayPath, blocks };
}

function buildCityCardItem(slugRaw: string, themeOverride?: string): OgCardCityItem {
  const cleanSlug = slugRaw.trim().toLowerCase();
  const curated = getCityBySlug(cleanSlug);
  const fallbackCity = curated ?? CURATED_CITIES[0];
  const resolvedThemeId: ThemeId =
    themeOverride && VALID_THEME_IDS.has(themeOverride)
      ? (themeOverride as ThemeId)
      : fallbackCity.recommendedTheme;
  const theme = getTheme(resolvedThemeId);

  const displayName = curated
    ? curated.name
    : cleanSlug
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
        .slice(0, 32) || fallbackCity.name;

  return {
    slug: curated?.slug ?? (cleanSlug || fallbackCity.slug),
    name: displayName,
    country: curated?.country ?? '',
    coordinatesText: formatOgCoordinates(fallbackCity.lat, fallbackCity.lng),
    themeId: theme.id,
    themeName: theme.name,
    isDarkUi: theme.isDarkUi,
    palette: {
      background: theme.palette.background,
      water: theme.palette.water,
      park: theme.palette.park,
      buildingFill: theme.palette.buildingFill,
      roadMinor: theme.palette.roadMinor,
      roadPrimary: theme.palette.roadPrimary,
      roadMotorway: theme.palette.roadMotorway,
      ink: theme.isDarkUi ? '#f4f6fa' : '#14171c',
      mutedInk: theme.isDarkUi ? 'rgba(244,246,250,0.68)' : 'rgba(20,23,28,0.62)',
    },
    swatches: theme.swatchColors,
  };
}

/** 根据查询参数解析完整的动态 OG 卡片数据模型（品牌主卡 / 单城画廊卡 / 三城联画卡 / 多主题色带卡 / 分屏对比卡 / 打印计算器卡 / 3D 沙盘卡） */
export function resolveOgCardModel(params: {
  city?: string | null;
  theme?: string | null;
  mode?: string | null;
  cities?: string | null;
  themes?: string | null;
  mat?: string | null;
  cm?: string | null;
  rtheme?: string | null;
  rcity?: string | null;
  rname?: string | null;
  split?: string | null;
  layout?: string | null;
  axis?: string | null;
  mask?: string | null;
  title?: string | null;
}): OgCardModel {
  const ribbonIds: ThemeId[] = ['paper', 'terracotta', 'sunset', 'cobalt', 'midnight', 'cyberpunk'];
  const brandRibbonSwatches = ribbonIds.map((id) => {
    const t = getTheme(id);
    return {
      id,
      bg: t.palette.background,
      road: t.palette.roadMotorway,
      water: t.palette.water,
    };
  });

  if (params.mode === 'deconstruct') {
    const cityItem = buildCityCardItem(params.city?.trim() || 'tokyo', params.theme ?? undefined);
    const layout: DeconstructLayout =
      params.layout && VALID_LAYOUTS.has(params.layout)
        ? (params.layout as DeconstructLayout)
        : 'diorama';
    const axis: SectionAxisId =
      params.axis && VALID_AXES.has(params.axis) ? (params.axis as SectionAxisId) : 'vertical';
    const mask: PlateMaskShape =
      params.mask && VALID_MASKS.has(params.mask) ? (params.mask as PlateMaskShape) : 'plate';
    const layerCount = axis === 'vertical' ? DECONSTRUCT_LAYER_COUNT : 6;
    const axisLabel =
      axis === 'roads'
        ? 'ROAD HIERARCHY'
        : axis === 'heights'
          ? 'BUILDING HEIGHTS'
          : 'VERTICAL STRATA';
    const layoutLabel = DECONSTRUCT_LAYOUT_LABELS[layout];
    const p = cityItem.palette;
    const layerColors =
      axis === 'vertical'
        ? [
            p.buildingFill,
            p.background,
            p.water,
            p.park,
            p.background,
            p.buildingFill,
            p.roadPrimary,
            p.roadMotorway,
          ]
        : [
            p.background,
            p.park,
            p.water,
            p.buildingFill,
            p.roadPrimary,
            p.roadMotorway,
          ];
    return {
      variant: 'deconstruct',
      headline: cityItem.name.toUpperCase(),
      subtitle: [
        cityItem.country.toUpperCase(),
        cityItem.coordinatesText,
        `${layerCount} LAYERS · 30M DEM RELIEF`,
      ]
        .filter(Boolean)
        .join('  ·  '),
      badge: `${layoutLabel.toUpperCase()} · ${axisLabel}`,
      primaryCity: cityItem,
      deconstruct: {
        city: cityItem,
        layout,
        layoutLabel,
        axis,
        axisLabel,
        mask,
        layerCount,
        layerColors,
      },
      brandRibbonSwatches,
    };
  }

  if (params.mode === 'calculator') {
    const specimenCity = buildCityCardItem('tokyo', 'paper');
    return {
      variant: 'calculator',
      headline: 'Print Size & 300 DPI Calculator',
      subtitle:
        'Convert inches/cm to exact gallery pixels · 18×24″ · A2 · 50×70 cm · 3mm Bleed PDF',
      badge: 'PREPRESS & PRINT RESOLUTION SPEC',
      primaryCity: specimenCity,
      brandRibbonSwatches,
    };
  }

  if (params.mode === 'compare') {
    const cmRaw = params.cm ?? 'theme';
    const compareMode: CompareMode =
      cmRaw === 'daynight' || cmRaw === 'growth' || cmRaw === 'cities' ? cmRaw : 'theme';
    const leftSlug = params.city?.trim() || 'tokyo';
    const leftCity = buildCityCardItem(leftSlug, params.theme ?? undefined);

    const parsedSplit = Number(params.split);
    const splitPct =
      Number.isFinite(parsedSplit) && parsedSplit >= 15 && parsedSplit <= 85
        ? Math.round(parsedSplit)
        : 50;

    let rightCity: OgCardCityItem;
    let leftBadge: string;
    let rightBadge: string;
    let headline: string;
    let subtitle: string;
    let badge: string;

    if (compareMode === 'cities') {
      const rightSlug =
        params.rcity?.trim() || (leftCity.slug === 'paris' ? 'newyork' : 'paris');
      const builtRight = buildCityCardItem(rightSlug, leftCity.themeId);
      const customRightName = params.rname?.trim().slice(0, 36);
      rightCity = customRightName ? { ...builtRight, name: customRightName } : builtRight;
      leftBadge = leftCity.name.toUpperCase();
      rightBadge = rightCity.name.toUpperCase();
      headline = `${leftCity.name.toUpperCase()}  vs  ${rightCity.name.toUpperCase()}`;
      subtitle = `1:1 TRUE-SCALE DUAL-CITY COMPARE  ·  ${leftCity.themeName.toUpperCase()} EDITION`;
      badge = '1:1 DUAL-CITY SPLIT COMPARE';
    } else if (compareMode === 'growth') {
      rightCity = buildCityCardItem(leftCity.slug, leftCity.isDarkUi ? 'sunset' : 'terracotta');
      leftBadge = '1975';
      rightBadge = '2020';
      headline = `${leftCity.name.toUpperCase()} · 1975 vs 2020`;
      subtitle = [leftCity.country.toUpperCase(), '45-YEAR URBAN EXPANSION CURTAIN COMPARE']
        .filter(Boolean)
        .join('  ·  ');
      badge = 'GHSL URBAN GROWTH COMPARE';
    } else if (compareMode === 'daynight') {
      const rightTheme: ThemeId = leftCity.isDarkUi ? 'atlas' : 'night';
      rightCity = buildCityCardItem(leftCity.slug, rightTheme);
      leftBadge = leftCity.isDarkUi ? 'NIGHT · 22:30' : 'DAY · 12:30';
      rightBadge = leftCity.isDarkUi ? 'DAY · 12:30' : 'NIGHT · 22:30';
      headline = `${leftCity.name.toUpperCase()} · DAY vs NIGHT`;
      subtitle = [leftCity.country.toUpperCase(), leftCity.coordinatesText]
        .filter(Boolean)
        .join('  ·  ');
      badge = 'DAY / NIGHT SPLIT COMPARE';
    } else {
      const fallbackRight: ThemeId = leftCity.isDarkUi
        ? leftCity.themeId === 'atlas'
          ? 'paper'
          : 'atlas'
        : leftCity.themeId === 'night'
          ? 'midnight'
          : 'night';
      const rightTheme =
        params.rtheme && VALID_THEME_IDS.has(params.rtheme) ? params.rtheme : fallbackRight;
      rightCity = buildCityCardItem(leftCity.slug, rightTheme);
      leftBadge = leftCity.themeName.toUpperCase();
      rightBadge = rightCity.themeName.toUpperCase();
      headline = `${leftCity.name.toUpperCase()}`;
      subtitle = `${leftCity.themeName.toUpperCase()}  vs  ${rightCity.themeName.toUpperCase()}  ·  ${leftCity.coordinatesText}`;
      badge = 'DUAL-THEME SPLIT COMPARE';
    }

    return {
      variant: 'compare',
      headline,
      subtitle,
      badge,
      primaryCity: leftCity,
      compare: {
        mode: compareMode,
        leftCity,
        rightCity,
        leftBadge,
        rightBadge,
        splitPct,
      },
      brandRibbonSwatches,
    };
  }

  if (params.mode === 'ribbon') {
    const citySlug = params.city?.trim() || 'tokyo';
    const rawThemes = (params.themes ?? 'paper,terracotta,sunset,midnight,noir')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => VALID_THEME_IDS.has(s))
      .slice(0, 6);
    const chosen: ThemeId[] =
      rawThemes.length >= 2
        ? (rawThemes as ThemeId[])
        : ['paper', 'terracotta', 'sunset', 'midnight', 'noir'];
    const bands = chosen.map((tId) => buildCityCardItem(citySlug, tId));
    const darkMat = params.mat === 'dark';
    return {
      variant: 'ribbon',
      headline: bands[0].name.toUpperCase(),
      subtitle: [
        bands[0].country ? bands[0].country.toUpperCase() : '',
        bands[0].coordinatesText,
        bands.map((b) => b.themeName.toUpperCase()).join(' / '),
      ]
        .filter(Boolean)
        .join('  ·  '),
      badge: `${bands.length}-THEME RIBBON COLLAGE`,
      primaryCity: bands[0],
      ribbonBands: bands,
      ribbonDarkFrame: darkMat,
      brandRibbonSwatches,
    };
  }

  if (params.mode === 'triptych') {
    const rawList = (params.cities ?? 'tokyo,paris,newyork')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const padded = [
      rawList[0] || 'tokyo',
      rawList[1] || 'paris',
      rawList[2] || 'newyork',
    ];
    const items = padded.map((slug) =>
      buildCityCardItem(slug, params.theme ?? undefined)
    ) as [OgCardCityItem, OgCardCityItem, OgCardCityItem];
    const customTitle = params.title?.trim().slice(0, 48);
    return {
      variant: 'triptych',
      headline: customTitle || items.map((c) => c.name.toUpperCase()).join(' · '),
      subtitle: '1:1 TRUE SCALE CITY TRIPTYCH · 4K / 8K ARCHIVAL PRINT',
      badge: 'CITY TRIPTYCH STUDIO',
      primaryCity: items[0],
      triptychCities: items,
      brandRibbonSwatches,
    };
  }

  if (params.city && params.city.trim()) {
    const cityItem = buildCityCardItem(params.city, params.theme ?? undefined);
    return {
      variant: 'city',
      headline: cityItem.name,
      subtitle: [cityItem.country, cityItem.coordinatesText].filter(Boolean).join('  ·  '),
      badge: `${cityItem.themeName.toUpperCase()} EDITION`,
      primaryCity: cityItem,
      brandRibbonSwatches,
    };
  }

  const heroCity = buildCityCardItem('tokyo', params.theme ?? 'paper');
  return {
    variant: 'brand',
    headline: 'EveryCityMap',
    subtitle: `${CURATED_CITIES.length}+ Curated Cities · ${THEMES.length} Art Themes · ${DECONSTRUCT_LAYER_COUNT}-Layer 3D Relief`,
    badge: '8K PNG · VECTOR SVG · 300 DPI PRINT PDF',
    primaryCity: heroCity,
    brandRibbonSwatches,
  };
}
