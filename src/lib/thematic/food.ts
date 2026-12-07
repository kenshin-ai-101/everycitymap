/**
 * [INPUT]: 依赖 ./types 的 CuisineGroupId/FoodStats，依赖 maplibre-gl 的样式类型
 * [OUTPUT]: 对外提供 FOOD_MIN_ZOOM/FOOD_AUTO_ZOOM、CUISINE_GROUP_COLORS、classifyCuisine、primaryCuisine、FOOD_AMENITIES、
 *           LABELED_CUISINES、buildFoodLayers、summarizeFood、FOOD_SOURCE_ID/FOOD_SOURCE_LAYER
 * [POS]: thematic 的饮食版图领域层：菜系归并规则 + 配色 + MapLibre 图层；
 *        归并在 foodTiles 协议中预先完成（瓦片属性 group），样式只做 match，统计复用同一函数
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, SourceSpecification } from 'maplibre-gl';
import type { CuisineGroupId, FoodStats } from './types';

export const FOOD_SOURCE_ID = 'ecm-food';
export const FOOD_SOURCE_LAYER = 'food';
/** z14 才有 POI；z13 由协议把 2×2 个 z14 子瓦片聚合上来 */
export const FOOD_MIN_ZOOM = 13;
/** 切到饮食版图时若视角过远，自动飞到的“街区视角”缩放级别（落在 z13 聚合瓦片区间，一屏约 10–20 块 z14 数据） */
export const FOOD_AUTO_ZOOM = 13.6;

/** 算作“餐饮场所”的 OSM amenity */
export const FOOD_AMENITIES = new Set([
  'restaurant',
  'cafe',
  'fast_food',
  'bar',
  'pub',
  'food_court',
  'ice_cream',
  'biergarten',
]);

/* ========================================================================
 * 菜系 → 大类
 * 以“世界饮食地理”为主轴，另设咖啡、甜点、快餐、海鲜烧烤、素食五个跨地域大类；
 * 这些跨地域类别在城市之间差异最大，是城市性格最鲜明的信号
 * ======================================================================== */
const GROUP_MEMBERS: Record<Exclude<CuisineGroupId, 'other'>, string[]> = {
  eastAsian: [
    'chinese', 'japanese', 'korean', 'ramen', 'sushi', 'noodle', 'noodles', 'dumpling',
    'dumplings', 'hot_pot', 'hotpot', 'cantonese', 'sichuan', 'szechuan', 'shanghai',
    'taiwanese', 'udon', 'soba', 'yakitori', 'izakaya', 'tonkatsu', 'teppanyaki',
    'okonomiyaki', 'hong_kong', 'dim_sum', 'chinese_noodle', 'hunan', 'beijing', 'malatang',
    'yakiniku', 'gyudon', 'tempura', 'japanese_curry', 'mongolian', 'korean_barbecue',
    'bibimbap', 'onigiri', 'donburi', 'rice', 'congee', 'xinjiang', 'dongbei', 'yunnan',
  ],
  southAsian: [
    'thai', 'vietnamese', 'indian', 'malaysian', 'indonesian', 'filipino', 'singaporean',
    'nepalese', 'pakistani', 'bangladeshi', 'sri_lankan', 'asian', 'curry', 'pho',
    'burmese', 'cambodian', 'laotian', 'tibetan', 'banh_mi', 'south_indian', 'north_indian',
  ],
  european: [
    'french', 'italian', 'spanish', 'greek', 'german', 'portuguese', 'british', 'austrian',
    'belgian', 'polish', 'russian', 'regional', 'european', 'mediterranean', 'tapas',
    'swiss', 'scandinavian', 'georgian', 'pasta', 'fish_and_chips', 'bistro', 'brasserie',
    'ukrainian', 'czech', 'hungarian', 'irish', 'dutch', 'danish', 'swedish', 'italian_pizza',
    'savoyard', 'alsatian', 'basque', 'catalan', 'balkan', 'croatian',
  ],
  fastFood: [
    'pizza', 'burger', 'sandwich', 'chicken', 'hot_dog', 'fried_chicken', 'fries', 'fast_food',
    'american', 'bagel', 'wings', 'friture', 'sub', 'wrap', 'diner',
  ],
  coffee: ['coffee_shop', 'coffee', 'tea', 'bubble_tea', 'juice', 'cafe', 'smoothie'],
  sweets: [
    'cake', 'dessert', 'ice_cream', 'pastry', 'bakery', 'donut', 'crepe', 'crepes', 'chocolate',
    'waffle', 'frozen_yogurt', 'confectionery', 'pancake', 'gelato', 'patisserie', 'cookies',
  ],
  middleEastAfrica: [
    'lebanese', 'turkish', 'kebab', 'middle_eastern', 'moroccan', 'persian', 'iranian',
    'israeli', 'ethiopian', 'african', 'falafel', 'arab', 'syrian', 'shawarma', 'north_african',
    'afghan', 'egyptian', 'kurdish', 'senegalese', 'nigerian', 'hummus', 'doner',
  ],
  latin: [
    'mexican', 'tex-mex', 'peruvian', 'brazilian', 'argentinian', 'latin_american', 'tacos',
    'taco', 'burrito', 'colombian', 'cuban', 'venezuelan', 'chilean', 'caribbean', 'empanada',
  ],
  seafoodGrill: [
    'seafood', 'fish', 'steak_house', 'steak', 'barbecue', 'bbq', 'grill', 'oyster', 'meat',
    'churrasco', 'rotisserie',
  ],
  vegetarian: ['vegetarian', 'vegan', 'salad', 'healthy', 'poke', 'organic', 'raw_food'],
};

const CUISINE_TO_GROUP = new Map<string, CuisineGroupId>();
for (const [group, members] of Object.entries(GROUP_MEMBERS)) {
  for (const m of members) CUISINE_TO_GROUP.set(m, group as CuisineGroupId);
}

/** 浅色/深色主题下都保持可辨识的 10 色定性色板 + 中性色 */
export const CUISINE_GROUP_COLORS: Record<CuisineGroupId, string> = {
  eastAsian: '#e5484d',
  southAsian: '#f08c00',
  european: '#3e63dd',
  fastFood: '#e2b100',
  coffee: '#8d5b3a',
  sweets: '#e05ba6',
  middleEastAfrica: '#12a594',
  latin: '#8e4ec6',
  seafoodGrill: '#0797c4',
  vegetarian: '#46a758',
  other: '#9aa0a6',
};

/** OSM cuisine 可能是 "pizza;italian"，取第一个、小写、去空白 */
export function primaryCuisine(raw: string): string {
  return raw.split(';')[0].trim().toLowerCase().replace(/\s+/g, '_');
}

export function classifyCuisine(raw: string | undefined, amenity?: string): CuisineGroupId {
  if (raw) {
    const g = CUISINE_TO_GROUP.get(primaryCuisine(raw));
    if (g) return g;
  }
  // 无菜系标注时，用 amenity 兜底到跨地域大类
  if (amenity === 'cafe') return 'coffee';
  if (amenity === 'ice_cream') return 'sweets';
  if (amenity === 'fast_food') return 'fastFood';
  return 'other';
}

/** i18n 字典中有专门译名的菜系（见 Messages.cuisines），其余回退为原始值美化 */
export const LABELED_CUISINES = [
  'chinese', 'japanese', 'korean', 'ramen', 'sushi', 'noodle', 'hot_pot', 'thai', 'vietnamese',
  'indian', 'french', 'italian', 'spanish', 'greek', 'german', 'regional', 'mediterranean',
  'pizza', 'burger', 'sandwich', 'chicken', 'american', 'coffee_shop', 'tea', 'bubble_tea',
  'cake', 'ice_cream', 'bakery', 'crepe', 'kebab', 'lebanese', 'turkish', 'mexican',
  'seafood', 'steak_house', 'barbecue', 'vegetarian', 'vegan', 'asian',
] as const;
export type LabeledCuisine = (typeof LABELED_CUISINES)[number];

const LABELED_SET = new Set<string>(LABELED_CUISINES);
export function isLabeledCuisine(c: string): c is LabeledCuisine {
  return LABELED_SET.has(c);
}

export function prettifyCuisine(c: string): string {
  const s = c.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ========================================================================
 * 样式：餐饮点 = 主色圆点 + 底色描边；无菜系的场所降为细小中性点，
 * 让“有故事的点”浮在“城市密度”之上
 * ======================================================================== */
export function buildFoodLayers(opts: {
  background: string;
  isDark: boolean;
}): { sources: Record<string, SourceSpecification>; layers: LayerSpecification[] } {
  const matchColor: unknown[] = ['match', ['get', 'group']];
  for (const [g, color] of Object.entries(CUISINE_GROUP_COLORS)) {
    if (g === 'other') continue;
    matchColor.push(g, color);
  }
  matchColor.push(opts.isDark ? '#b9bec6' : '#8a8f98');

  const radius = (base: number) =>
    ['interpolate', ['exponential', 1.6], ['zoom'], 13, base, 15, base * 2, 17, base * 3.6];

  return {
    sources: {
      [FOOD_SOURCE_ID]: {
        type: 'vector',
        tiles: ['vtfood://{z}/{x}/{y}'],
        minzoom: FOOD_MIN_ZOOM,
        maxzoom: 14,
        attribution: '© VersaTiles · © OpenStreetMap contributors',
      },
    },
    layers: [
      {
        id: 'thematic-food-untagged',
        type: 'circle',
        source: FOOD_SOURCE_ID,
        'source-layer': FOOD_SOURCE_LAYER,
        filter: ['==', ['get', 'tagged'], 0],
        paint: {
          'circle-radius': radius(1.1) as never,
          'circle-color': opts.isDark ? '#ffffff' : '#30343a',
          'circle-opacity': opts.isDark ? 0.22 : 0.18,
        },
      },
      {
        id: 'thematic-food-dots',
        type: 'circle',
        source: FOOD_SOURCE_ID,
        'source-layer': FOOD_SOURCE_LAYER,
        filter: ['==', ['get', 'tagged'], 1],
        paint: {
          'circle-radius': radius(2.2) as never,
          'circle-color': matchColor as never,
          'circle-opacity': 0.92,
          'circle-stroke-color': opts.background,
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13, 0.3, 16, 1.1] as never,
        },
      },
    ],
  };
}

/* ========================================================================
 * 统计：输入为视口内的餐饮点属性（来自 querySourceFeatures）
 * ======================================================================== */
export function summarizeFood(
  points: Array<{ cuisine?: string; group?: string; tagged?: number }>
): FoodStats {
  const groupCount = new Map<CuisineGroupId, number>();
  const cuisineCount = new Map<string, { group: CuisineGroupId; count: number }>();
  let total = 0;
  for (const p of points) {
    if (p.tagged !== 1) continue;
    total++;
    const group = (p.group as CuisineGroupId) || 'other';
    groupCount.set(group, (groupCount.get(group) ?? 0) + 1);
    if (p.cuisine) {
      const c = primaryCuisine(p.cuisine);
      const entry = cuisineCount.get(c) ?? { group, count: 0 };
      entry.count++;
      cuisineCount.set(c, entry);
    }
  }
  return {
    total,
    venues: points.length,
    groups: [...groupCount.entries()]
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count),
    topCuisines: [...cuisineCount.entries()]
      .map(([cuisine, v]) => ({ cuisine, group: v.group, count: v.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
  };
}
