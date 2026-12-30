/**
 * [INPUT]: 依赖 ./types 的 DeconstructLayerId 与 VerticalLayerId
 * [OUTPUT]: 对外提供 DeconstructLayerMeta、DECONSTRUCT_LAYERS（8 层垂直城市剖面元数据与样式前缀）、DECONSTRUCT_LAYER_COUNT 与 getDeconstructLayerMeta
 * [POS]: lib 的垂直剖面分层元数据注册表，由 ./themes 统一再导出，被 mapStyle、deconstructStyle、sectionAxes 与 DeconstructView 消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { DeconstructLayerId, VerticalLayerId } from './types';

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
