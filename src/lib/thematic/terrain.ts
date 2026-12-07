/**
 * [INPUT]: 依赖 ./types 的 TerrainThematicOptions，依赖 ./contours 的 CONTOUR_SOURCE_LAYER，
 *          依赖 maplibre-gl 的样式类型（color-relief 需 MapLibre ≥ 5.6）
 * [OUTPUT]: 对外提供 buildTerrainLayers、HYPSO_STOPS、TERRAIN_DEM_SOURCE_ID、CONTOUR_SOURCE_ID
 * [POS]: thematic 地形专题的样式层：海拔分层设色、海平面上升淹没、等高线（主/次曲线 + 标注），
 *        各自声明插入锚点，由 thematic/index 统一编排进底图
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, SourceSpecification } from 'maplibre-gl';
import { CONTOUR_SOURCE_LAYER } from './contours';
import type { TerrainThematicOptions } from './types';

export const TERRAIN_DEM_SOURCE_ID = 'ecm-dem';
export const CONTOUR_SOURCE_ID = 'ecm-contours';

/** 经典分层设色：低地绿 → 丘陵黄 → 山地褐 → 高山灰白；与主题底色混合后使用 */
export const HYPSO_STOPS: Array<[number, string]> = [
  [0, '#8fbf8a'],
  [60, '#b9d39a'],
  [200, '#e4dcaa'],
  [500, '#dbbb87'],
  [1000, '#bf966c'],
  [2000, '#a5877a'],
  [3500, '#f2efe9'],
];

export interface AnchoredLayer {
  /** 插入到该图层之前；不存在时追加到末尾 */
  before: string;
  layer: LayerSpecification;
}

export function buildTerrainLayers(
  opts: TerrainThematicOptions,
  ctx: {
    background: string;
    water: string;
    contourInk: string;
    labelHalo: string;
    isDark: boolean;
    mix: (a: string, b: string, ratioB: number) => string;
  }
): { sources: Record<string, SourceSpecification>; layers: AnchoredLayer[] } {
  const sources: Record<string, SourceSpecification> = {};
  const layers: AnchoredLayer[] = [];

  if (opts.tint || opts.seaLevel > 0) {
    sources[TERRAIN_DEM_SOURCE_ID] = {
      type: 'raster-dem',
      tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'],
      encoding: 'terrarium',
      tileSize: 512,
      maxzoom: 12,
      attribution: '© Mapterhorn',
    };
  }

  if (opts.tint) {
    const stops: unknown[] = [];
    for (const [ele, color] of HYPSO_STOPS) {
      stops.push(ele, ctx.mix(color, ctx.background, ctx.isDark ? 0.62 : 0.35));
    }
    layers.push({
      before: 'terrain-relief',
      layer: {
        id: 'thematic-hypso',
        type: 'color-relief',
        source: TERRAIN_DEM_SOURCE_ID,
        paint: {
          'color-relief-color': ['interpolate', ['linear'], ['elevation'], ...stops] as never,
          'color-relief-opacity': ctx.isDark ? 0.55 : 0.62,
        },
      } as LayerSpecification,
    });
  }

  if (opts.seaLevel > 0) {
    // 淹没区刻意不用主题水色：必须与真实水体、蓝色系主题底色都区分开，一眼读出“会被淹的陆地”
    const flood = ctx.isDark ? '#38bdf8' : '#1d6fe0';
    layers.push({
      before: 'water-fill',
      layer: {
        id: 'thematic-flood',
        type: 'color-relief',
        source: TERRAIN_DEM_SOURCE_ID,
        paint: {
          'color-relief-color': [
            'interpolate',
            ['linear'],
            ['elevation'],
            -500,
            flood,
            opts.seaLevel,
            flood,
            opts.seaLevel + 0.25,
            'rgba(0,0,0,0)',
          ] as never,
          'color-relief-opacity': ctx.isDark ? 0.5 : 0.55,
        },
      } as LayerSpecification,
    });
  }

  if (opts.contours) {
    sources[CONTOUR_SOURCE_ID] = {
      type: 'vector',
      tiles: ['contour://{z}/{x}/{y}'],
      minzoom: 6,
      maxzoom: 12,
      attribution: '© Mapterhorn',
    };
    layers.push(
      {
        before: 'buildings-2d',
        layer: {
          id: 'thematic-contour-minor',
          type: 'line',
          source: CONTOUR_SOURCE_ID,
          'source-layer': CONTOUR_SOURCE_LAYER,
          filter: ['==', ['get', 'major'], 0],
          layout: { 'line-join': 'round' },
          paint: {
            'line-color': ctx.contourInk,
            'line-opacity': ctx.isDark ? 0.42 : 0.5,
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.35, 14, 0.7],
          },
        },
      },
      {
        before: 'buildings-2d',
        layer: {
          id: 'thematic-contour-major',
          type: 'line',
          source: CONTOUR_SOURCE_ID,
          'source-layer': CONTOUR_SOURCE_LAYER,
          filter: ['==', ['get', 'major'], 1],
          layout: { 'line-join': 'round' },
          paint: {
            'line-color': ctx.contourInk,
            'line-opacity': ctx.isDark ? 0.72 : 0.8,
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 14, 1.5],
          },
        },
      },
      {
        before: 'labels-roads',
        layer: {
          id: 'thematic-contour-label',
          type: 'symbol',
          source: CONTOUR_SOURCE_ID,
          'source-layer': CONTOUR_SOURCE_LAYER,
          filter: ['==', ['get', 'major'], 1],
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 340,
            'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'],
            'text-font': ['Noto Sans Regular'],
            'text-size': 10,
            'text-max-angle': 30,
          },
          paint: {
            'text-color': ctx.contourInk,
            'text-halo-color': ctx.labelHalo,
            'text-halo-width': 1.4,
          },
        },
      }
    );
  }

  return { sources, layers };
}
