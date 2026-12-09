/**
 * [INPUT]: 依赖 food、publicLife、storyLayers 与 terrain 的图层构建器、./types 的 ThematicState、城市边界与城市标识
 * [OUTPUT]: 对外提供 applyThematicLayers（把当前专题层编排进底图样式），并转出 thematic 的类型
 * [POS]: thematic 模块门面；themes.buildMapStyle 只调用这一个函数，
 *        城市潮汐按城市标识和时段接入 GeoJSON；Studio 与离屏导出共享其样式编排
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { buildFoodLayers } from './food';
import { buildPublicLifeLayers } from './publicLife';
import { buildStoryLayers } from './storyLayers';
import { buildTerrainLayers, type AnchoredLayer } from './terrain';
import type { ThematicState } from './types';
import type { BBox } from '@/lib/types';
import type { CityBoundaryGeometry } from '@/lib/cityBoundary';

export * from './types';

export interface ThematicStyleContext {
  background: string;
  water: string;
  contourInk: string;
  labelHalo: string;
  isDark: boolean;
  mix: (a: string, b: string, ratioB: number) => string;
}

function insertAnchored(layers: LayerSpecification[], anchored: AnchoredLayer[]): LayerSpecification[] {
  const out = [...layers];
  for (const { before, layer } of anchored) {
    const idx = out.findIndex((l) => l.id === before);
    if (idx >= 0) out.splice(idx, 0, layer);
    else out.push(layer);
  }
  return out;
}

/** 街道罗盘是纯计算型专题（读取已有道路要素），不向样式注入任何图层 */
export function applyThematicLayers(
  style: StyleSpecification,
  thematic: ThematicState | undefined,
  ctx: ThematicStyleContext,
  cityBounds?: BBox,
  cityBoundary?: CityBoundaryGeometry | null,
  citySlug?: string
): StyleSpecification {
  if (!thematic || thematic.id === 'none' || thematic.id === 'compass') return style;

  if (thematic.id === 'food') {
    const food = buildFoodLayers({ background: ctx.background, isDark: ctx.isDark });
    return {
      ...style,
      sources: { ...style.sources, ...food.sources },
      layers: insertAnchored(
        style.layers,
        food.layers.map((layer) => ({ before: 'labels-roads', layer }))
      ),
    };
  }

  if (thematic.id === 'publicLife') {
    const publicLife = buildPublicLifeLayers({ background: ctx.background, isDark: ctx.isDark });
    return {
      ...style,
      sources: { ...style.sources, ...publicLife.sources },
      layers: insertAnchored(
        style.layers,
        publicLife.layers.map((layer) => ({ before: 'labels-roads', layer }))
      ),
    };
  }

  if (
    thematic.id === 'cityMemory' ||
    thematic.id === 'natureShape' ||
    thematic.id === 'cityGrowth' ||
    thematic.id === 'cityMovement' ||
    thematic.id === 'cityFunction' ||
    thematic.id === 'dayNight'
  ) {
    const story = buildStoryLayers(thematic.id, {
      background: ctx.background,
      isDark: ctx.isDark,
      growthYear: thematic.cityGrowthYear,
      cityFunctionView: thematic.cityFunctionView,
      cityTidePeriod: thematic.cityTidePeriod,
      citySlug,
      growthBounds: cityBounds,
      growthBoundary: cityBoundary ?? undefined,
    });
    return {
      ...style,
      sources: { ...style.sources, ...story.sources },
      layers:
        thematic.id === 'cityGrowth'
          ? [
              ...insertAnchored(
                style.layers,
                story.layers.slice(0, 1).map((layer) => ({ before: 'labels-roads', layer }))
              ),
              ...story.layers.slice(1),
            ]
          : insertAnchored(
              style.layers,
              story.layers.map((layer) => ({ before: 'labels-roads', layer }))
            ),
    };
  }

  const terrain = buildTerrainLayers(thematic.terrain, ctx);
  return {
    ...style,
    sources: { ...style.sources, ...terrain.sources },
    layers: insertAnchored(style.layers, terrain.layers),
  };
}
