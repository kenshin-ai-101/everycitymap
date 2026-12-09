/**
 * [INPUT]: 依赖 ./themes 的 DECONSTRUCT_LAYERS 与 DeconstructLayerMeta，依赖 ./types 的 SectionAxisId
 * [OUTPUT]: 对外提供 ROAD_HIERARCHY_LAYERS、HEIGHT_BAND_LAYERS/HEIGHT_BAND_FLOORS、SECTION_AXES、SECTION_AXIS_IDS、SECTION_AXIS_MIN_ZOOM、ALL_SECTION_LAYERS
 * [POS]: lib 的剖面切分轴注册表；captureDeconstructPlates 按轴取分层清单与样式前缀，
 *        DeconstructView 的切轴控件与可见性状态读取它；垂直剖面清单仍由 themes 持有
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { DECONSTRUCT_LAYERS, type DeconstructLayerMeta } from './themes';
import type { SectionAxisId } from './types';

/**
 * 路网等级剖面：按 OSM 道路等级自下而上，毛细血管在底、动脉在顶。
 * 每层只含一个等级的道路（含隧道与桥梁），轨道不参与——它属于交通方式而非道路等级。
 */
export const ROAD_HIERARCHY_LAYERS: DeconstructLayerMeta[] = [
  {
    id: 'roadPaths',
    index: '01',
    prefix: 'dec-rh-paths-',
    name: 'Paths & Trails',
    shortName: 'Paths',
    description: 'Footways, cycleways, steps & tracks.',
    dotColor: '#9ca3af',
    opaque: false,
  },
  {
    id: 'roadLanes',
    index: '02',
    prefix: 'dec-rh-lanes-',
    name: 'Lanes & Alleys',
    shortName: 'Lanes',
    description: 'Residential streets, alleys & service lanes.',
    dotColor: '#a8896c',
    opaque: false,
  },
  {
    id: 'roadLocal',
    index: '03',
    prefix: 'dec-rh-local-',
    name: 'Local Roads',
    shortName: 'Local',
    description: 'Tertiary roads linking neighbourhoods.',
    dotColor: '#d4a24c',
    opaque: false,
  },
  {
    id: 'roadCollector',
    index: '04',
    prefix: 'dec-rh-collector-',
    name: 'Collector Roads',
    shortName: 'Collector',
    description: 'Secondary roads collecting district traffic.',
    dotColor: '#e07b39',
    opaque: false,
  },
  {
    id: 'roadArterial',
    index: '05',
    prefix: 'dec-rh-arterial-',
    name: 'Arterial Roads',
    shortName: 'Arterial',
    description: 'Primary & trunk roads crossing the city.',
    dotColor: '#d1495b',
    opaque: false,
  },
  {
    id: 'roadExpress',
    index: '06',
    prefix: 'dec-rh-express-',
    name: 'Expressways',
    shortName: 'Express',
    description: 'Motorways, ring roads & their ramps.',
    dotColor: '#7b2cbf',
    opaque: false,
  },
];

/**
 * 建筑高度剖面：按 render_height 分 6 个高度带，低层在底、超高层在顶。
 * 高度字段只存在于 z14 建筑瓦片，截取缩放下限见 SECTION_AXIS_MIN_ZOOM。
 */
export const HEIGHT_BAND_LAYERS: DeconstructLayerMeta[] = [
  { id: 'heightLow', index: '01', prefix: 'dec-hb-low-', name: 'Low-rise', shortName: '<10 m', description: 'Buildings under 10 m.', dotColor: '#cbd5e1', opaque: false },
  { id: 'heightMid', index: '02', prefix: 'dec-hb-mid-', name: 'Mid-rise', shortName: '10–20 m', description: 'Buildings of 10–20 m.', dotColor: '#94a3b8', opaque: false },
  { id: 'heightHigh', index: '03', prefix: 'dec-hb-high-', name: 'High-rise', shortName: '20–40 m', description: 'Buildings of 20–40 m.', dotColor: '#64748b', opaque: false },
  { id: 'heightTower', index: '04', prefix: 'dec-hb-tower-', name: 'Towers', shortName: '40–80 m', description: 'Buildings of 40–80 m.', dotColor: '#f59e0b', opaque: false },
  { id: 'heightSky', index: '05', prefix: 'dec-hb-sky-', name: 'Skyscrapers', shortName: '80–150 m', description: 'Buildings of 80–150 m.', dotColor: '#ea580c', opaque: false },
  { id: 'heightSuper', index: '06', prefix: 'dec-hb-super-', name: 'Supertall', shortName: '150 m+', description: 'Buildings of 150 m and above.', dotColor: '#b91c1c', opaque: false },
];

/** 各高度带的下界（米），与 HEIGHT_BAND_LAYERS 一一对应；上界为下一带的下界 */
export const HEIGHT_BAND_FLOORS = [0, 10, 20, 40, 80, 150];

export const SECTION_AXES: Record<SectionAxisId, DeconstructLayerMeta[]> = {
  vertical: DECONSTRUCT_LAYERS,
  roads: ROAD_HIERARCHY_LAYERS,
  heights: HEIGHT_BAND_LAYERS,
};

export const SECTION_AXIS_IDS: SectionAxisId[] = ['vertical', 'roads', 'heights'];

/** 截取缩放下限：建筑高度只存在于 z14 瓦片，高度剖面按城区尺度截取 */
export const SECTION_AXIS_MIN_ZOOM: Partial<Record<SectionAxisId, number>> = { heights: 14 };

/** 全部轴的分层并集：可见性状态以此初始化，切轴时无需重置 */
export const ALL_SECTION_LAYERS: DeconstructLayerMeta[] = SECTION_AXIS_IDS.flatMap((a) => SECTION_AXES[a]);
