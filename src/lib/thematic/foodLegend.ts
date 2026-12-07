/**
 * [INPUT]: 依赖 ./food 的 FOOD_SOURCE_ID/FOOD_SOURCE_LAYER/CUISINE_GROUP_COLORS/summarizeFood，
 *          依赖 ./types 的 CuisineGroupId/FoodStats，依赖 Canvas 2D
 * [OUTPUT]: 对外提供 FoodLegendLabels、createFoodPointCollector、drawFoodLegend
 * [POS]: thematic 饮食版图的“海报图例”层，被 exportEngine 调用：
 *        ① 渲染时从离屏地图逐视野（含 2×2 分块）累积餐饮点，统计范围与海报画面严格一致；
 *        ② 在地图区右上角绘制图例插页。文案由调用方注入，lib 保持语言无关
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { CUISINE_GROUP_COLORS, FOOD_SOURCE_ID, FOOD_SOURCE_LAYER, summarizeFood } from './food';
import type { CuisineGroupId, FoodStats } from './types';

/** 图例文案：由 UI 层按当前语言注入 */
export interface FoodLegendLabels {
  title: string;
  summary: (venues: number, tagged: number) => string;
  group: (id: CuisineGroupId) => string;
  cuisine: (raw: string) => string;
  signature: string;
  source: string;
}

type FoodProps = { cuisine?: string; group?: string; tagged?: number };

/** 离屏地图的最小结构化接口，避免本模块依赖 maplibre 运行时 */
interface QueryableMap {
  getSource: (id: string) => unknown;
  getBounds: () => { getWest(): number; getSouth(): number; getEast(): number; getNorth(): number };
  querySourceFeatures: (
    id: string,
    params: { sourceLayer: string }
  ) => Array<{ geometry: { type: string; coordinates?: unknown }; properties: unknown }>;
}

/* ========================================================================
 * 采集：分块渲染时相邻视野会重叠，按“坐标+菜系”去重
 * ======================================================================== */
export function createFoodPointCollector() {
  const points = new Map<string, FoodProps>();
  return {
    collect(map: QueryableMap) {
      if (!map.getSource(FOOD_SOURCE_ID)) return;
      const b = map.getBounds();
      const [w, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
      for (const f of map.querySourceFeatures(FOOD_SOURCE_ID, { sourceLayer: FOOD_SOURCE_LAYER })) {
        if (f.geometry.type !== 'Point') continue;
        const [x, y] = f.geometry.coordinates as [number, number];
        if (x < w || x > e || y < s || y > n) continue;
        const props = (f.properties ?? {}) as FoodProps;
        points.set(`${x.toFixed(6)},${y.toFixed(6)},${props.cuisine ?? ''}`, props);
      }
    },
    summarize(): FoodStats {
      return summarizeFood([...points.values()]);
    },
  };
}

/* ========================================================================
 * 绘制：印刷地图惯用的“图例插页”——半透明纸底 + 发丝边框，
 * 大类按数量排序配比例条，底部列出招牌菜系与数据署名
 * ======================================================================== */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

export function drawFoodLegend(
  ctx: CanvasRenderingContext2D,
  opts: {
    stats: FoodStats;
    labels: FoodLegendLabels;
    /** 图例右上角锚点 */
    right: number;
    top: number;
    scale: number;
    isDark: boolean;
  }
): void {
  const { stats, labels, scale: s, isDark } = opts;
  if (stats.total === 0) return;

  const groups = stats.groups.slice(0, 7);
  const top = stats.topCuisines.slice(0, 4);
  const pad = 18 * s;
  const W = 300 * s;
  const rowH = 22 * s;
  const headerH = 50 * s;
  const signatureH = top.length ? 44 * s : 0;
  const footerH = 28 * s;
  const H = pad + headerH + groups.length * rowH + signatureH + footerH + pad * 0.4;
  const x = opts.right - W;
  const y = opts.top;

  const ink = isDark ? '#f4f6fa' : '#14171c';
  const muted = isDark ? 'rgba(244,246,250,0.62)' : 'rgba(20,23,28,0.58)';
  const rule = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(20,23,28,0.14)';
  const track = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(20,23,28,0.08)';
  const sans = '"Open Sans", system-ui, -apple-system, "PingFang SC", "Noto Sans CJK SC", sans-serif';
  const mono = '"Fira Mono", ui-monospace, Menlo, monospace';

  ctx.save();

  // 插页底板
  ctx.fillStyle = isDark ? 'rgba(13,16,22,0.86)' : 'rgba(251,250,247,0.9)';
  ctx.strokeStyle = rule;
  ctx.lineWidth = Math.max(1, s);
  ctx.beginPath();
  ctx.roundRect(x, y, W, H, 14 * s);
  ctx.fill();
  ctx.stroke();

  // 标题与概要
  let cy = y + pad;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  ctx.font = `700 ${Math.round(17 * s)}px Merriweather, Georgia, ${sans}`;
  ctx.fillText(fitText(ctx, labels.title, W - pad * 2), x + pad, cy);
  ctx.fillStyle = muted;
  ctx.font = `500 ${Math.round(11 * s)}px ${sans}`;
  ctx.fillText(fitText(ctx, labels.summary(stats.venues, stats.total), W - pad * 2), x + pad, cy + 24 * s);
  cy += headerH;

  // 大类行：色点 · 名称 · 比例条 · 数量
  const max = Math.max(...groups.map((g) => g.count), 1);
  const labelW = 132 * s;
  const countW = 38 * s;
  const barX = x + pad + 16 * s + labelW;
  const barW = W - pad * 2 - 16 * s - labelW - countW;
  ctx.textBaseline = 'middle';
  for (const g of groups) {
    const midY = cy + rowH / 2;
    const color = CUISINE_GROUP_COLORS[g.id];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + pad + 5 * s, midY, 5 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ink;
    ctx.font = `500 ${Math.round(12.5 * s)}px ${sans}`;
    ctx.fillText(fitText(ctx, labels.group(g.id), labelW - 6 * s), x + pad + 16 * s, midY);

    ctx.fillStyle = track;
    ctx.beginPath();
    ctx.roundRect(barX, midY - 3 * s, barW, 6 * s, 3 * s);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(barX, midY - 3 * s, Math.max(6 * s, (barW * g.count) / max), 6 * s, 3 * s);
    ctx.fill();

    ctx.fillStyle = muted;
    ctx.font = `500 ${Math.round(10.5 * s)}px ${mono}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(g.count), x + W - pad, midY);
    ctx.textAlign = 'left';
    cy += rowH;
  }

  // 招牌菜系
  if (top.length) {
    cy += 8 * s;
    ctx.strokeStyle = rule;
    ctx.beginPath();
    ctx.moveTo(x + pad, cy);
    ctx.lineTo(x + W - pad, cy);
    ctx.stroke();
    cy += 10 * s;
    ctx.textBaseline = 'top';
    ctx.fillStyle = muted;
    ctx.font = `600 ${Math.round(9.5 * s)}px ${sans}`;
    ctx.fillText(labels.signature, x + pad, cy);
    ctx.fillStyle = ink;
    ctx.font = `500 ${Math.round(12 * s)}px ${sans}`;
    const line = top.map((c) => `${labels.cuisine(c.cuisine)} ${c.count}`).join('  ·  ');
    ctx.fillText(fitText(ctx, line, W - pad * 2), x + pad, cy + 14 * s);
    cy += signatureH - 18 * s;
  }

  // 数据署名
  ctx.textBaseline = 'top';
  ctx.fillStyle = muted;
  ctx.font = `400 ${Math.round(9 * s)}px ${sans}`;
  ctx.fillText(fitText(ctx, labels.source, W - pad * 2), x + pad, cy + 12 * s);

  ctx.restore();
}
