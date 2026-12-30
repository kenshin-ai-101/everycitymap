/**
 * [INPUT]: 依赖 ./types 的 BBox，服务端 /api/ghsl-tile 整帧 PNG 渲染接口（无需额外 MapLibre WebGL2 上下文）
 * [OUTPUT]: 对外提供 GROWTH_YEARS、GrowthFilm、GrowthFilmResult 与 captureGrowthFilm（并行 10 年 GHSL 建成区整帧序列）
 * [POS]: lib 的城市生长胶片捕获器，被 StudioWorkspace 在拆解完成后调用；按图板真实 bbox 并行抓取 1975–2020 帧序列交给 DeconstructView
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import type { BBox } from './types';

/** GHSL 建成区五年快照年份（与 /api/ghsl-tile 的白名单一致） */
export const GROWTH_YEARS = [
  1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020,
] as const;

export interface GrowthFilm {
  years: readonly number[];
  /** 与图板同取景的透明底帧，尺寸一致 */
  frames: HTMLCanvasElement[];
  width: number;
  height: number;
}

/** ok = 捕获成功；empty = 上游可用但该区域无建成区数据；unavailable = 数据源不可用 */
export type GrowthFilmStatus = 'ok' | 'empty' | 'unavailable';

export interface GrowthFilmResult {
  film: GrowthFilm | null;
  status: GrowthFilmStatus;
}

export interface CaptureGrowthFilmOptions {
  /** 图板真实地理边界 [west, south, east, north]（WGS84，来自 plates[0].bbox） */
  bbox: BBox;
  /** 相机航向角（度），非零时按旋转投影对齐图板 */
  bearing?: number;
  onFilmProgress?: (pct: number) => void;
}

/** 胶片分辨率：4:3，单帧单次 COG range 读取即可覆盖整块 100m 栅格，兼顾清晰度与 5–8s 极速并行加载 */
const FILM_WIDTH = 736;
const FILM_HEIGHT = 552;
const WEB_MERCATOR_RADIUS = 6378137;
const MAX_MERCATOR_LAT = 85.05112878;

function lngToMercatorX(lng: number): number {
  return ((lng * Math.PI) / 180) * WEB_MERCATOR_RADIUS;
}

function latToMercatorY(lat: number): number {
  const clamped = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  const rad = (clamped * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2)) * WEB_MERCATOR_RADIUS;
}

function makeEmptyFrame(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = FILM_WIDTH;
  canvas.height = FILM_HEIGHT;
  return canvas;
}

async function decodePngToCanvas(
  blob: Blob,
  bearingDeg: number,
  drawScaleX: number,
  drawScaleY: number
): Promise<HTMLCanvasElement> {
  const frame = makeEmptyFrame();
  const ctx = frame.getContext('2d');
  if (!ctx) return frame;
  const bitmap = await createImageBitmap(blob);
  try {
    if (Math.abs(bearingDeg) < 0.05) {
      ctx.drawImage(bitmap, 0, 0, FILM_WIDTH, FILM_HEIGHT);
    } else {
      ctx.save();
      ctx.translate(FILM_WIDTH * 0.5, FILM_HEIGHT * 0.5);
      ctx.rotate((-bearingDeg * Math.PI) / 180);
      const dw = FILM_WIDTH * drawScaleX;
      const dh = FILM_HEIGHT * drawScaleY;
      ctx.drawImage(bitmap, -dw * 0.5, -dh * 0.5, dw, dh);
      ctx.restore();
    }
  } finally {
    bitmap.close();
  }
  return frame;
}

/**
 * 并行捕获与剖面图板完全同取景的 GHSL 建成区帧序列（1975→2020）。
 * 直接向 /api/ghsl-tile 请求整帧 4:3 PNG，零额外 WebGL2 上下文、10 年并行抓取（较旧逐年瓦片法提速 10–15×）。
 */
export async function captureGrowthFilm(
  options: CaptureGrowthFilmOptions
): Promise<GrowthFilmResult> {
  if (typeof window === 'undefined') return { film: null, status: 'unavailable' };
  const { bbox, bearing = 0, onFilmProgress } = options;
  const [west, south, east, north] = bbox;
  if (![west, south, east, north].every(Number.isFinite) || west >= east || south >= north) {
    return { film: null, status: 'empty' };
  }

  const origin = window.location.origin;
  const mx0 = lngToMercatorX(west);
  const mx1 = lngToMercatorX(east);
  const my0 = latToMercatorY(south);
  const my1 = latToMercatorY(north);

  const absBearing = Math.abs(bearing % 360);
  const rotated = absBearing > 0.05 && Math.abs(absBearing - 360) > 0.05;
  const reqW = rotated ? FILM_WIDTH : FILM_WIDTH;
  const reqH = rotated ? FILM_WIDTH : FILM_HEIGHT;

  let queryBbox: [number, number, number, number] = [mx0, my0, mx1, my1];
  let drawScaleX = 1;
  let drawScaleY = 1;
  if (rotated) {
    const cx = (mx0 + mx1) * 0.5;
    const cy = (my0 + my1) * 0.5;
    const span = Math.max(mx1 - mx0, my1 - my0);
    queryBbox = [cx - span * 0.5, cy - span * 0.5, cx + span * 0.5, cy + span * 0.5];
    drawScaleX = span / Math.max(1, mx1 - mx0);
    drawScaleY = span / Math.max(1, my1 - my0);
  }

  const bboxParam = queryBbox.map((v) => v.toFixed(2)).join(',');
  let completed = 0;
  let inkedCount = 0;
  let reachableCount = 0;

  try {
    const frames = await Promise.all(
      GROWTH_YEARS.map(async (year) => {
        const url = `${origin}/api/ghsl-tile?year=${year}&bbox=${bboxParam}&w=${reqW}&h=${reqH}`;
        const response = await fetch(url);
        completed++;
        onFilmProgress?.(Math.round((completed / GROWTH_YEARS.length) * 100));

        if (response.status === 204) {
          reachableCount++;
          return makeEmptyFrame();
        }
        if (!response.ok) {
          return makeEmptyFrame();
        }
        reachableCount++;
        const blob = await response.blob();
        if (blob.size === 0) return makeEmptyFrame();
        inkedCount++;
        return decodePngToCanvas(blob, bearing, drawScaleX, drawScaleY);
      })
    );

    if (reachableCount === 0) return { film: null, status: 'unavailable' };
    if (inkedCount === 0) return { film: null, status: 'empty' };

    return {
      film: { years: GROWTH_YEARS, frames, width: FILM_WIDTH, height: FILM_HEIGHT },
      status: 'ok',
    };
  } catch {
    return { film: null, status: 'unavailable' };
  }
}
