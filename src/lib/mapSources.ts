/**
 * [INPUT]: 依赖 maplibre-gl 的 StyleSpecification 类型；vtdense:// / relief:// 协议由 ./mapProtocols 注册
 * [OUTPUT]: 对外提供 OPENFREEMAP_TILEJSON/GLYPHS 与数据源工厂 makeVectorSource（OFM）、makeDenseZonesSource（vtdense）、
 *           makeReliefSource（晕渲）、makeVersaTilesSource（VersaTiles Shortbread 原始矢量瓦片）
 * [POS]: lib 的数据源工厂，被 mapStyle 与 deconstructStyle 共用，保证两套样式引用同一份数据定义
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { StyleSpecification } from 'maplibre-gl';

export const OPENFREEMAP_TILEJSON = 'https://tiles.openfreemap.org/planet';
export const OPENFREEMAP_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

export function makeVectorSource(): StyleSpecification['sources'][string] {
  return {
    type: 'vector',
    url: OPENFREEMAP_TILEJSON,
    attribution: '© OpenStreetMap contributors · ODbL 1.0',
  };
}

export function makeDenseZonesSource(): StyleSpecification['sources'][string] {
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

export function makeReliefSource(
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

/**
 * VersaTiles Shortbread 原始矢量瓦片（CORS *，零密钥）。
 * 地下网络与「道路与轨交」的轨道依赖其 streets 图层的 tunnel 布尔标记：
 * OFM 的地铁（subclass=subway）只存在于 z14，而 VersaTiles 在 z10–13 即带完整地铁网。
 */
export function makeVersaTilesSource(): StyleSpecification['sources'][string] {
  return {
    type: 'vector',
    tiles: ['https://tiles.versatiles.org/tiles/osm-vector/{z}/{x}/{y}'],
    minzoom: 0,
    maxzoom: 14,
    attribution: '© VersaTiles · © OpenStreetMap contributors',
  };
}
