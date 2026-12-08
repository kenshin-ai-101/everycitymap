/**
 * [INPUT]: 依赖 ./publicLife 的数据契约/配色/统计，依赖 MapLibre 地图的只读查询接口
 * [OUTPUT]: 公共生活海报图例文案、要素采集器与 Canvas 图例绘制
 * [POS]: 与饮食版图图例一致，保证海报离屏渲染时也携带设施颜色说明
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import {
  PUBLIC_LIFE_COLORS,
  PUBLIC_LIFE_GROUPS,
  PUBLIC_LIFE_SOURCE_ID,
  PUBLIC_LIFE_SOURCE_LAYER,
  summarizePublicLife,
} from './publicLife';
import type { PublicLifeGroupId, PublicLifeStats } from './types';

export interface PublicLifeLegendLabels {
  title: string;
  summary: (count: number) => string;
  group: (id: PublicLifeGroupId) => string;
  source: string;
}

interface QueryableMap {
  getSource: (id: string) => unknown;
  getBounds: () => { getWest(): number; getSouth(): number; getEast(): number; getNorth(): number };
  querySourceFeatures: (
    id: string,
    params: { sourceLayer: string }
  ) => Array<{ geometry: { type: string; coordinates?: unknown }; properties: unknown }>;
}

export function createPublicLifePointCollector() {
  const points = new Map<string, { group: string }>();
  return {
    collect(map: QueryableMap) {
      if (!map.getSource(PUBLIC_LIFE_SOURCE_ID)) return;
      const bounds = map.getBounds();
      for (const feature of map.querySourceFeatures(PUBLIC_LIFE_SOURCE_ID, { sourceLayer: PUBLIC_LIFE_SOURCE_LAYER })) {
        if (feature.geometry.type !== 'Point') continue;
        const [x, y] = feature.geometry.coordinates as [number, number];
        if (x < bounds.getWest() || x > bounds.getEast() || y < bounds.getSouth() || y > bounds.getNorth()) continue;
        const group = (feature.properties as { group?: string } | null)?.group;
        if (!group || !PUBLIC_LIFE_GROUPS.includes(group as PublicLifeGroupId)) continue;
        points.set(`${x.toFixed(6)},${y.toFixed(6)},${group}`, { group });
      }
    },
    summarize(): PublicLifeStats {
      return summarizePublicLife([...points.values()]);
    },
  };
}

export function drawPublicLifeLegend(
  ctx: CanvasRenderingContext2D,
  opts: {
    stats: PublicLifeStats;
    labels: PublicLifeLegendLabels;
    right: number;
    top: number;
    scale: number;
    isDark: boolean;
  }
): void {
  if (opts.stats.total === 0) return;
  const s = opts.scale;
  const pad = 14 * s;
  const width = 248 * s;
  const rowHeight = 21 * s;
  const height = (60 + opts.stats.groups.length * 21) * s;
  const x = opts.right - width;
  const y = opts.top;
  ctx.save();
  ctx.fillStyle = opts.isDark ? 'rgba(18,21,27,0.9)' : 'rgba(255,255,252,0.92)';
  ctx.strokeStyle = opts.isDark ? 'rgba(255,255,255,0.18)' : 'rgba(20,23,28,0.14)';
  ctx.lineWidth = Math.max(1, s);
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 12 * s);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = opts.isDark ? '#f4f6fa' : '#14171c';
  ctx.font = `600 ${Math.round(13 * s)}px "Open Sans", sans-serif`;
  ctx.fillText(opts.labels.title, x + pad, y + 17 * s);
  ctx.globalAlpha = 0.62;
  ctx.font = `400 ${Math.round(10 * s)}px "Open Sans", sans-serif`;
  ctx.fillText(opts.labels.summary(opts.stats.total), x + pad, y + 34 * s);
  ctx.globalAlpha = 1;
  opts.stats.groups.forEach((group, index) => {
    const cy = y + (54 + index * rowHeight) * s;
    ctx.fillStyle = PUBLIC_LIFE_COLORS[group.id];
    ctx.beginPath();
    ctx.arc(x + pad + 4 * s, cy, 4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = opts.isDark ? '#f4f6fa' : '#14171c';
    ctx.font = `500 ${Math.round(10 * s)}px "Open Sans", sans-serif`;
    ctx.fillText(opts.labels.group(group.id), x + pad + 14 * s, cy);
    ctx.textAlign = 'right';
    ctx.font = `500 ${Math.round(10 * s)}px "Fira Mono", monospace`;
    ctx.fillText(String(group.count), x + width - pad, cy);
    ctx.textAlign = 'left';
  });
  const bottom = y + height - 8 * s;
  ctx.globalAlpha = 0.45;
  ctx.font = `400 ${Math.round(8 * s)}px "Open Sans", sans-serif`;
  ctx.fillText(opts.labels.source, x + pad, bottom);
  ctx.restore();
}
