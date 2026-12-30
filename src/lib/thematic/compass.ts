/**
 * [INPUT]: 依赖 ./types 的 OrientationStats，依赖 GeoJSON 线要素（来自 MapLibre querySourceFeatures），依赖 ../posterTypography 的脚本感知标题排版
 * [OUTPUT]: 对外提供 COMPASS_ROAD_CLASSES、computeOrientation、roseWedges、renderCompassPosterBlob
 * [POS]: thematic 的街道罗盘：长度加权方位直方图 + 秩序度 φ（Boeing 2019 的熵方法）；
 *        roseWedges 是 SVG 卡片与 PNG 海报共用的唯一几何来源
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { OrientationStats } from './types';
import { drawPosterTitle } from '../posterTypography';

const BIN_COUNT = 36;
const BIN_DEG = 360 / BIN_COUNT;

/** 参与统计的道路等级：排除步道与 service（车道/停车场通道），只看塑造城市肌理的街道网 */
export const COMPASS_ROAD_CLASSES = [
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'minor',
] as const;

type Position = [number, number];
interface LineLike {
  geometry: { type: string; coordinates: unknown };
}

function toRad(d: number) {
  return (d * Math.PI) / 180;
}

/* ========================================================================
 * 方位统计
 * 每段线段在局部等距投影下求方位角与长度；方位 θ 与 θ+180° 同时计入，
 * 因为一条街没有方向。只统计中点落在视口内的线段，避免瓦片缓冲区重复计数
 * ======================================================================== */
export function computeOrientation(
  features: LineLike[],
  bounds: { west: number; south: number; east: number; north: number }
): OrientationStats {
  const bins = new Array<number>(BIN_COUNT).fill(0);
  let segmentCount = 0;
  let totalM = 0;
  const midLat = (bounds.south + bounds.north) / 2;
  const kx = 111320 * Math.cos(toRad(midLat));
  const ky = 110540;

  const addLine = (coords: Position[]) => {
    for (let i = 1; i < coords.length; i++) {
      const [x1, y1] = coords[i - 1];
      const [x2, y2] = coords[i];
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      if (mx < bounds.west || mx > bounds.east || my < bounds.south || my > bounds.north) continue;
      const dx = (x2 - x1) * kx;
      const dy = (y2 - y1) * ky;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const bearing = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
      const b1 = Math.floor((bearing + BIN_DEG / 2) / BIN_DEG) % BIN_COUNT;
      const b2 = (b1 + BIN_COUNT / 2) % BIN_COUNT;
      bins[b1] += len;
      bins[b2] += len;
      segmentCount++;
      totalM += len;
    }
  };

  for (const f of features) {
    const g = f.geometry;
    if (g.type === 'LineString') addLine(g.coordinates as Position[]);
    else if (g.type === 'MultiLineString') {
      for (const part of g.coordinates as Position[][]) addLine(part);
    }
  }

  const sum = bins.reduce((a, b) => a + b, 0);
  const freq = sum > 0 ? bins.map((b) => b / sum) : bins;

  // φ = 1 - ((H - Hg) / (Hmax - Hg))²，Hg 为完美正交网格（4 个扇区均分）的熵
  let H = 0;
  for (const p of freq) if (p > 0) H -= p * Math.log(p);
  const Hmax = Math.log(BIN_COUNT);
  const Hg = Math.log(4);
  const ratio = Math.max(0, Math.min(1, (H - Hg) / (Hmax - Hg)));
  const order = sum > 0 ? 1 - ratio * ratio : 0;

  let maxIdx = 0;
  for (let i = 0; i < BIN_COUNT; i++) if (freq[i] > freq[maxIdx]) maxIdx = i;

  return {
    bins: freq,
    order,
    dominantBearing: (maxIdx * BIN_DEG) % 180,
    segmentCount,
    totalKm: totalM / 1000,
  };
}

/* ========================================================================
 * 玫瑰图几何
 * 半径取 √(频率/最大频率)：面积与频率成正比，避免长尾方向被视觉夸大
 * 返回极坐标楔形（角度为罗盘角：0 = 北，顺时针）
 * ======================================================================== */
export interface RoseWedge {
  startDeg: number;
  endDeg: number;
  /** 0..1 */
  r: number;
}

export function roseWedges(bins: number[], gapDeg = 1.2): RoseWedge[] {
  const max = Math.max(...bins, 1e-9);
  return bins.map((v, i) => ({
    startDeg: i * BIN_DEG - BIN_DEG / 2 + gapDeg / 2,
    endDeg: i * BIN_DEG + BIN_DEG / 2 - gapDeg / 2,
    r: Math.sqrt(v / max),
  }));
}

/** 罗盘角 → 屏幕坐标（y 向下） */
export function polar(cx: number, cy: number, radius: number, deg: number): [number, number] {
  const a = toRad(deg);
  return [cx + radius * Math.sin(a), cy - radius * Math.cos(a)];
}

/* ========================================================================
 * PNG 海报：极简单图，罗盘居中，城市名 + 坐标 + φ 作为底部题签
 * 海报文字属于作品内容，统一使用英文/数字，不随界面语言变化
 * ======================================================================== */
export async function renderCompassPosterBlob(opts: {
  stats: OrientationStats;
  cityName: string;
  coordinates: string;
  background: string;
  ink: string;
  accent: string;
  width?: number;
  height?: number;
}): Promise<Blob | null> {
  const W = opts.width ?? 2400;
  const H = opts.height ?? 3000;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = opts.background;
  ctx.fillRect(0, 0, W, H);

  const cx = W / 2;
  const cy = H * 0.4;
  const R = W * 0.33;

  // 参考圆环
  ctx.strokeStyle = opts.ink;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = W / 1200;
  for (const f of [0.25, 0.5, 0.75, 1]) {
    ctx.beginPath();
    ctx.arc(cx, cy, R * f, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 楔形
  ctx.fillStyle = opts.accent;
  for (const w of roseWedges(opts.stats.bins)) {
    if (w.r <= 0) continue;
    const [x1, y1] = polar(cx, cy, R * w.r, w.startDeg);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x1, y1);
    ctx.arc(cx, cy, R * w.r, toRad(w.startDeg - 90), toRad(w.endDeg - 90));
    ctx.closePath();
    ctx.fill();
  }

  // 方位标
  ctx.fillStyle = opts.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(W / 46)}px ui-sans-serif, system-ui, sans-serif`;
  for (const [label, deg] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]] as const) {
    const [x, y] = polar(cx, cy, R + W * 0.045, deg);
    ctx.fillText(label, x, y);
  }

  // 题签
  const baseY = H * 0.81;
  ctx.font = `700 ${Math.round(W / 15)}px Georgia, 'Times New Roman', serif`;
  drawPosterTitle(ctx, opts.cityName, cx, baseY);
  ctx.globalAlpha = 0.7;
  ctx.font = `500 ${Math.round(W / 52)}px ui-monospace, Menlo, monospace`;
  ctx.fillText(opts.coordinates, cx, baseY + W * 0.06);
  ctx.fillText(
    `STREET ORIENTATION  ·  φ ${opts.stats.order.toFixed(2)}  ·  ${opts.stats.totalKm.toFixed(0)} KM`,
    cx,
    baseY + W * 0.1
  );
  ctx.globalAlpha = 1;

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
