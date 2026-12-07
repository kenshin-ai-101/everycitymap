/**
 * [INPUT]: 依赖 @/lib/tileFetch 的 fetchDemGrid/RELIEF_SIZE/lruSet，依赖 @/lib/mvt 的 encodeMvtLayer/encodeLineGeometry
 * [OUTPUT]: 对外提供 fetchContourTile（contour:// 协议的瓦片生产者）、contourInterval、CONTOUR_SOURCE_LAYER
 * [POS]: thematic 地形专题的数据管线：Mapterhorn DEM → 2× 降采样 → marching squares → 拼接折线
 *        → 抽稀 → MVT `contour` 图层（属性 ele / major）。与 relief:// 共享同一份 DEM 缓存
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { fetchDemGrid, lruSet, RELIEF_SIZE } from '@/lib/tileFetch';
import { encodeLineGeometry, encodeMvtLayer, type MvtFeature } from '@/lib/mvt';

export const CONTOUR_SOURCE_LAYER = 'contour';
const EXTENT = 4096;
const DOWN = 2; // 降采样倍率：抑制 DSM 中建筑造成的噪点
const N = RELIEF_SIZE / DOWN; // 256
const CELL = EXTENT / N; // 每个降采样格在瓦片坐标中的宽度
const MAJOR_EVERY = 5;

/** 等高距随缩放变化：远景保持疏朗，近景展现细部 */
export function contourInterval(z: number): number {
  if (z <= 8) return 200;
  if (z === 9) return 100;
  if (z === 10) return 50;
  if (z === 11) return 20;
  return 10;
}

const tileCache = new Map<string, ArrayBuffer>();

function downsample(grid: Float32Array): Float32Array {
  const out = new Float32Array(N * N);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let dy = 0; dy < DOWN; dy++) {
        const row = (j * DOWN + dy) * RELIEF_SIZE;
        for (let dx = 0; dx < DOWN; dx++) s += grid[row + i * DOWN + dx];
      }
      out[j * N + i] = s / (DOWN * DOWN);
    }
  }
  return out;
}

/**
 * 组装 (N+1)² 采样网格：最后一列/行取自右侧、下方、右下邻瓦片，
 * 使相邻瓦片在共享边上算出完全相同的交点，等高线跨瓦片连续
 */
async function buildSampleGrid(z: number, x: number, y: number): Promise<Float32Array | null> {
  const max = 2 ** z;
  const [center, right, bottom, corner] = await Promise.all([
    fetchDemGrid(z, x, y),
    fetchDemGrid(z, (x + 1) % max, y),
    y + 1 < max ? fetchDemGrid(z, x, y + 1) : Promise.resolve(null),
    y + 1 < max ? fetchDemGrid(z, (x + 1) % max, y + 1) : Promise.resolve(null),
  ]);
  if (!center) return null;
  const c = downsample(center);
  const r = right ? downsample(right) : null;
  const b = bottom ? downsample(bottom) : null;
  const br = corner ? downsample(corner) : null;

  const M = N + 1;
  const g = new Float32Array(M * M);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) g[j * M + i] = c[j * N + i];
    g[j * M + N] = r ? r[j * N] : c[j * N + N - 1];
  }
  for (let i = 0; i < N; i++) g[N * M + i] = b ? b[i] : c[(N - 1) * N + i];
  g[N * M + N] = br ? br[0] : g[N * M + N - 1];
  return g;
}

/* ========================================================================
 * Marching squares
 * 交点以“所在格边”编号（h=水平边，v=竖直边），同一边上的交点唯一，
 * 因此可以用边编号做邻接表，把线段无歧义地拼成折线
 * ======================================================================== */
type Pt = [number, number];

function isolines(g: Float32Array, level: number): Pt[][] {
  const M = N + 1;
  const pointOf = new Map<number, Pt>();
  const adj = new Map<number, number[]>();
  // 边编号：水平边 (i,j)-(i+1,j) → 2*(j*M+i)；竖直边 (i,j)-(i,j+1) → 2*(j*M+i)+1
  const hEdge = (i: number, j: number) => 2 * (j * M + i);
  const vEdge = (i: number, j: number) => 2 * (j * M + i) + 1;
  const pos = (i: number, j: number): Pt => [(i + 0.5) * CELL, (j + 0.5) * CELL];
  const interp = (e: number): Pt => {
    const cached = pointOf.get(e);
    if (cached) return cached;
    const base = e >> 1;
    const i = base % M;
    const j = (base - i) / M;
    const isV = (e & 1) === 1;
    const a = g[j * M + i];
    const bv = isV ? g[(j + 1) * M + i] : g[j * M + i + 1];
    const t = a === bv ? 0.5 : (level - a) / (bv - a);
    const [x0, y0] = pos(i, j);
    const p: Pt = isV ? [x0, y0 + t * CELL] : [x0 + t * CELL, y0];
    pointOf.set(e, p);
    return p;
  };
  const link = (e1: number, e2: number) => {
    interp(e1);
    interp(e2);
    (adj.get(e1) ?? adj.set(e1, []).get(e1)!).push(e2);
    (adj.get(e2) ?? adj.set(e2, []).get(e2)!).push(e1);
  };

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const tl = g[j * M + i];
      const tr = g[j * M + i + 1];
      const brv = g[(j + 1) * M + i + 1];
      const bl = g[(j + 1) * M + i];
      const code =
        (tl >= level ? 8 : 0) | (tr >= level ? 4 : 0) | (brv >= level ? 2 : 0) | (bl >= level ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const top = hEdge(i, j);
      const bottom = hEdge(i, j + 1);
      const left = vEdge(i, j);
      const right = vEdge(i + 1, j);
      switch (code) {
        case 1: case 14: link(left, bottom); break;
        case 2: case 13: link(bottom, right); break;
        case 3: case 12: link(left, right); break;
        case 4: case 11: link(top, right); break;
        case 6: case 9: link(top, bottom); break;
        case 7: case 8: link(left, top); break;
        case 5: case 10: {
          // 鞍点：以格中心均值消歧
          const centerHigh = (tl + tr + brv + bl) / 4 >= level;
          if ((code === 5) === centerHigh) {
            link(left, top);
            link(bottom, right);
          } else {
            link(left, bottom);
            link(top, right);
          }
          break;
        }
      }
    }
  }

  // 拼接：从度为 1 的端点开始走开放折线，剩下的都是闭合环
  const lines: Pt[][] = [];
  const visited = new Set<string>();
  const edgeKey = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const walk = (start: number) => {
    const line: Pt[] = [pointOf.get(start)!];
    let prev = -1;
    let cur = start;
    for (;;) {
      const next = (adj.get(cur) ?? []).find((n) => n !== prev && !visited.has(edgeKey(cur, n)));
      if (next === undefined) break;
      visited.add(edgeKey(cur, next));
      line.push(pointOf.get(next)!);
      prev = cur;
      cur = next;
      if (cur === start) break;
    }
    if (line.length > 1) lines.push(line);
  };
  for (const [e, ns] of adj) if (ns.length === 1) walk(e);
  for (const [e, ns] of adj) {
    if (ns.some((n) => !visited.has(edgeKey(e, n)))) walk(e);
  }
  return lines;
}

/* Douglas–Peucker 抽稀，容差以瓦片坐标计 */
function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [ax, ay] = pts[s];
    const [bx, by] = pts[e];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let maxD = 0;
    let idx = -1;
    for (let k = s + 1; k < e; k++) {
      const d = Math.abs(dy * pts[k][0] - dx * pts[k][1] + bx * ay - by * ax) / len;
      if (d > maxD) {
        maxD = d;
        idx = k;
      }
    }
    if (idx >= 0 && maxD > tol) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return pts.filter((_, k) => keep[k] === 1);
}

function lineLength(pts: Pt[]): number {
  let l = 0;
  for (let k = 1; k < pts.length; k++) l += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  return l;
}

export async function fetchContourTile(z: number, x: number, y: number): Promise<ArrayBuffer> {
  const key = `${z}/${x}/${y}`;
  const hit = tileCache.get(key);
  if (hit) return hit.slice(0);

  const g = await buildSampleGrid(z, x, y);
  if (!g) return new ArrayBuffer(0);

  let min = Infinity;
  let max = -Infinity;
  for (let k = 0; k < g.length; k++) {
    const v = g[k];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const interval = contourInterval(z);
  const features: MvtFeature[] = [];
  // 0 m 及以下不画：海岸线由水体图层负责，DEM 在海面附近噪点很多
  const first = Math.max(interval, Math.ceil(min / interval) * interval);
  for (let level = first; level <= max; level += interval) {
    const major = Math.round(level / interval) % MAJOR_EVERY === 0 ? 1 : 0;
    for (const line of isolines(g, level)) {
      // 丢弃短于 3 格的碎片：多为建筑/桥梁在 DSM 里留下的伪地形
      if (lineLength(line) < CELL * 3) continue;
      const geometry = encodeLineGeometry(simplify(line, CELL * 0.35));
      if (geometry.length) features.push({ type: 2, geometry, props: { ele: level, major } });
    }
  }
  const buf = encodeMvtLayer(CONTOUR_SOURCE_LAYER, features, EXTENT);
  lruSet(tileCache, key, buf, 96);
  return buf.slice(0);
}
