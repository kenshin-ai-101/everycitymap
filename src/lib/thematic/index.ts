/**
 * [INPUT]: 依赖 ./food 与 ./publicLife 的专题图层构建器、./terrain 的 buildTerrainLayers、./types 的 ThematicState
 * [OUTPUT]: 对外提供 applyThematicLayers（把当前专题层编排进底图样式），并转出 thematic 的类型
 * [POS]: thematic 模块门面；themes.buildMapStyle 只调用这一个函数，
 *        因此 Studio 实时地图与离屏导出引擎天然得到同一份专题层（所见即所得）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { buildFoodLayers } from './food';
import { buildPublicLifeLayers } from './publicLife';
import { buildStoryLayers } from './storyLayers';
import { buildTerrainLayers, type AnchoredLayer } from './terrain';
import type { ThematicState } from './types';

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
  ctx: ThematicStyleContext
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
    thematic.id === 'cityMovement' ||
    thematic.id === 'cityFunction' ||
    thematic.id === 'dayNight'
  ) {
    const story = buildStoryLayers(thematic.id, { background: ctx.background, isDark: ctx.isDark });
    return {
      ...style,
      sources: { ...style.sources, ...story.sources },
      layers: insertAnchored(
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
