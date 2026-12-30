/**
 * [INPUT]: 依赖 ./demHeightmap 的 DemHeightmapData
 * [OUTPUT]: 对外提供 FlightKeyframe / FlightSample / FlightClearance / buildFlightPath / sampleFlightPath（单调 C¹ Hermite 关键帧 + 7 tap 高斯云台平滑 + 地形视线净空）
 * [POS]: lib 的纪录片式镜头编排器，被 DeconstructView 的逐帧姿态函数消费，驱动高清视频导出与实时预览；无 DEM 时自动跳过净空校正
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { DemHeightmapData } from './demHeightmap';

export interface FlightSample {
  yaw: number;
  pitch: number;
  distance: number;
  lookY: number;
  spreadRatio: number;
}

export interface FlightKeyframe extends FlightSample {
  /** 归一化时间 [0..1] */
  t: number;
}

export interface FlightClearance {
  dem: DemHeightmapData | null;
  /** 起伏振幅（世界单位），与板材着色器 uReliefAmp 同源 */
  amp: number;
  /** 纸叠/图板顶面的世界 Y */
  surfaceY: number;
  plateW: number;
  plateH: number;
  /** 镜头与视线相对地表的最小净空（世界单位） */
  margin?: number;
}

const LUT_SIZE = 240;
const GAUSS_7 = [0.006, 0.061, 0.242, 0.382, 0.242, 0.061, 0.006];
const CHANNELS = ['yaw', 'pitch', 'distance', 'lookY', 'spreadRatio'] as const;
type Channel = (typeof CHANNELS)[number];

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/**
 * 三段式纪录片运镜：俯视下降开场 → 低空侧滑 → 中空环绕 → 反打主视角 → 对称拉远收尾。
 * 全部关键帧相对当前用户机位生成，因此任何布局与缩放下都成立。
 */
export function buildFlightKeyframes(base: FlightSample): FlightKeyframe[] {
  const { yaw, pitch, distance, lookY, spreadRatio } = base;
  return [
    {
      t: 0.0,
      yaw: yaw - 0.55,
      pitch: clamp(pitch + 0.5, 0.3, 1.28),
      distance: distance * 1.16,
      lookY,
      spreadRatio: spreadRatio * 0.15,
    },
    {
      t: 0.26,
      yaw: yaw + 0.35,
      pitch: clamp(pitch - 0.16, 0.34, 1.2),
      distance: distance * 0.84,
      lookY,
      spreadRatio: spreadRatio * 0.55,
    },
    {
      t: 0.58,
      yaw: yaw + 1.75,
      pitch: clamp(pitch + 0.06, 0.34, 1.2),
      distance: distance * 0.94,
      lookY,
      spreadRatio: spreadRatio * 0.9,
    },
    {
      t: 0.82,
      yaw: yaw + 2.75,
      pitch: clamp(pitch - 0.05, 0.34, 1.2),
      distance: distance * 0.9,
      lookY,
      spreadRatio: spreadRatio,
    },
    {
      t: 1.0,
      yaw: yaw + 3.4,
      pitch: clamp(pitch + 0.12, 0.34, 1.25),
      distance: distance * 1.14,
      lookY,
      spreadRatio: spreadRatio,
    },
  ];
}

/** 单调 C¹ Hermite（PCHIP）：保证镜头不超调、不回摆 */
function pchip(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];

  const d: number[] = [];
  for (let k = 0; k < n - 1; k++) d.push((ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]));

  const m: number[] = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k++) {
    if (d[k - 1] * d[k] <= 0) {
      m[k] = 0;
    } else {
      const h0 = xs[k] - xs[k - 1];
      const h1 = xs[k + 1] - xs[k];
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
    }
  }

  let i = 0;
  while (i < n - 2 && x > xs[i + 1]) i++;
  const h = xs[i + 1] - xs[i];
  const s = (x - xs[i]) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * ys[i] +
    (s3 - 2 * s2 + s) * h * m[i] +
    (-2 * s3 + 3 * s2) * ys[i + 1] +
    (s3 - s2) * h * m[i + 1]
  );
}

function gaussianSmooth(values: number[]): number[] {
  const n = values.length;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let k = -3; k <= 3; k++) {
      const idx = clamp(i + k, 0, n - 1);
      acc += values[idx] * GAUSS_7[k + 3];
    }
    out[i] = acc;
  }
  return out;
}

/** 采样世界坐标 (x, z) 处的地表高度；落在图板范围外返回 null（那里只有更低的摄影棚地面） */
function terrainHeightAt(x: number, z: number, ctx: FlightClearance): number | null {
  const { dem, amp, surfaceY, plateW, plateH } = ctx;
  if (!dem || amp <= 0.001) return null;
  const u = x / plateW + 0.5;
  const v = z / plateH + 0.5;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  const c = Math.round(u * (dem.cols - 1));
  const r = Math.round(v * (dem.rows - 1));
  return surfaceY + dem.normalized[r * dem.cols + c] * amp;
}

/** 镜头位置与到注视点的视线是否全程高于地表 */
function isSightlineClear(s: FlightSample, ctx: FlightClearance): boolean {
  const margin = ctx.margin ?? 0.35;
  const rH = Math.cos(s.pitch) * s.distance;
  const cx = Math.sin(s.yaw) * rH;
  const cz = Math.cos(s.yaw) * rH;
  const cy = Math.sin(s.pitch) * s.distance;
  for (let i = 0; i <= 5; i++) {
    const f = i / 5;
    const px = cx * (1 - f);
    const pz = cz * (1 - f);
    const py = cy + (s.lookY - cy) * f;
    const ground = terrainHeightAt(px, pz, ctx);
    if (ground !== null && py < ground + margin) return false;
  }
  return true;
}

/**
 * 生成一条可直接按 t 采样的平滑镜头路径。
 * 顺序：PCHIP 插值 → 视线净空抬升俯仰 → 7 tap 高斯云台平滑。
 */
export function buildFlightPath(base: FlightSample, clearance?: FlightClearance): FlightSample[] {
  const keys = buildFlightKeyframes(base);
  const xs = keys.map((k) => k.t);

  const lut: FlightSample[] = [];
  for (let i = 0; i < LUT_SIZE; i++) {
    const t = i / (LUT_SIZE - 1);
    const sample = {} as FlightSample;
    for (const ch of CHANNELS) {
      sample[ch] = pchip(xs, keys.map((k) => k[ch]), t);
    }
    lut.push(sample);
  }

  if (clearance?.dem && clearance.amp > 0.001) {
    for (const s of lut) {
      let guard = 0;
      while (!isSightlineClear(s, clearance) && guard < 16) {
        s.pitch = clamp(s.pitch + 0.03, 0.2, 1.38);
        guard++;
      }
    }
  }

  const smoothed = {} as Record<Channel, number[]>;
  for (const ch of CHANNELS) {
    smoothed[ch] = gaussianSmooth(lut.map((s) => s[ch]));
  }

  return lut.map((_, i) => ({
    yaw: smoothed.yaw[i],
    pitch: smoothed.pitch[i],
    distance: smoothed.distance[i],
    lookY: smoothed.lookY[i],
    spreadRatio: clamp(smoothed.spreadRatio[i], 0, 1),
  }));
}

/** 按归一化时间 t 线性采样已平滑的镜头路径 */
export function sampleFlightPath(path: FlightSample[], t: number): FlightSample {
  const n = path.length;
  if (n === 0) {
    return { yaw: 0, pitch: 0.5, distance: 9, lookY: 0.2, spreadRatio: 1 };
  }
  const f = clamp(t, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(f));
  const k = f - i;
  const a = path[i];
  const b = path[i + 1];
  return {
    yaw: a.yaw + (b.yaw - a.yaw) * k,
    pitch: a.pitch + (b.pitch - a.pitch) * k,
    distance: a.distance + (b.distance - a.distance) * k,
    lookY: a.lookY + (b.lookY - a.lookY) * k,
    spreadRatio: a.spreadRatio + (b.spreadRatio - a.spreadRatio) * k,
  };
}
