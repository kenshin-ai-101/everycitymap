/**
 * [INPUT]: 无
 * [OUTPUT]: 对外提供 ThematicId、TerrainThematicOptions、CityFunctionView、CityTidePeriod、ThematicState、DEFAULT_THEMATIC_STATE、
 *           CuisineGroupId、CUISINE_GROUP_IDS、OrientationStats、FoodStats
 * [POS]: thematic 模块的类型契约；被 i18n/types（字典键）、themes.buildMapStyle（样式注入）、
 *        StudioWorkspace（状态）、ThematicPanel（控制）与 Insight 卡片共同依赖
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

/* ========================================================================
 * 专题层：叠加在 6 层地理底图之上的“城市故事”，一次只激活一个
 * ======================================================================== */
export type ThematicId =
  | 'none'
  | 'food'
  | 'publicLife'
  | 'cityMemory'
  | 'natureShape'
  | 'cityGrowth'
  | 'cityMovement'
  | 'cityFunction'
  | 'dayNight'
  | 'compass'
  | 'terrain';

export const THEMATIC_IDS: Exclude<ThematicId, 'none'>[] = [
  'food',
  'publicLife',
  'cityMemory',
  'natureShape',
  'cityGrowth',
  'cityMovement',
  'cityFunction',
  'dayNight',
  'compass',
  'terrain',
];

export interface TerrainThematicOptions {
  /** 海拔分层设色 */
  tint: boolean;
  /** 等高线 */
  contours: boolean;
  /** 海平面上升模拟（米），0 表示关闭 */
  seaLevel: number;
}

export type CityFunctionView = 'landuse' | 'population';
export type CityTidePeriod = 'weekday-am' | 'weekday-pm' | 'weekend';

export interface ThematicState {
  id: ThematicId;
  terrain: TerrainThematicOptions;
  /** GHSL built-up surface epoch, 1975–2020 in five-year steps */
  cityGrowthYear: number;
  /** Mutually exclusive rendering mode for land use and population proxy */
  cityFunctionView: CityFunctionView;
  /** Representative time window used by the city-tide story */
  cityTidePeriod: CityTidePeriod;
}

export const DEFAULT_THEMATIC_STATE: ThematicState = {
  id: 'none',
  terrain: { tint: true, contours: true, seaLevel: 0 },
  cityGrowthYear: 2020,
  cityFunctionView: 'landuse',
  cityTidePeriod: 'weekday-am',
};

/* ========================================================================
 * 饮食版图
 * ======================================================================== */
export const CUISINE_GROUP_IDS = [
  'eastAsian',
  'southAsian',
  'european',
  'fastFood',
  'coffee',
  'sweets',
  'middleEastAfrica',
  'latin',
  'seafoodGrill',
  'vegetarian',
  'other',
] as const;

export type CuisineGroupId = (typeof CUISINE_GROUP_IDS)[number];

export interface FoodStats {
  /** 视口内带菜系标注的餐饮点数 */
  total: number;
  /** 视口内全部餐饮点（含无菜系标注） */
  venues: number;
  groups: Array<{ id: CuisineGroupId; count: number }>;
  /** 出现频次最高的具体菜系（原始 OSM 值） */
  topCuisines: Array<{ cuisine: string; group: CuisineGroupId; count: number }>;
}

export type PublicLifeGroupId = 'parks' | 'sports' | 'culture';

export interface PublicLifeStats {
  total: number;
  groups: Array<{ id: PublicLifeGroupId; count: number }>;
}

/* ========================================================================
 * 街道罗盘
 * ======================================================================== */
export interface OrientationStats {
  /** 36 个 10° 扇区的长度加权频率（已双向对称），和为 1 */
  bins: number[];
  /** 街道朝向秩序度 φ ∈ [0,1]：1 = 完美正交网格，0 = 各向均匀 */
  order: number;
  /** 主导方向（0–180°，正北为 0，顺时针） */
  dominantBearing: number;
  segmentCount: number;
  totalKm: number;
}
