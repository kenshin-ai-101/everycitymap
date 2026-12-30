/**
 * [INPUT]: 依赖 ./historicalPlaces 的 HistoricalPlaceConfig、./growthFilm 的 GrowthFilm 与 ./types 的 BBox
 * [OUTPUT]: 对外提供 captureHistoricalMapFilm，并行请求 /api/historical-tile 合成与 3D 图板地理对齐的历史地形图时间序列
 * [POS]: lib 的 P3 历史地图胶片加载器，输出与 GrowthFilm 同构的帧序列以零改动复用 3D 沙盘交叉淡入管线
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { GrowthFilm } from './growthFilm';
import type { HistoricalPlaceConfig } from './historicalPlaces';
import type { BBox } from './types';

const FRAME_W = 640;
const FRAME_H = 480;
const DEG_TO_RAD = Math.PI / 180;
const EARTH_R = 6_378_137;

function lonLatToMercator(lon: number, lat: number): [number, number] {
  const x = lon * DEG_TO_RAD * EARTH_R;
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const y = Math.log(Math.tan(Math.PI / 4 + (clampedLat * DEG_TO_RAD) / 2)) * EARTH_R;
  return [x, y];
}

function loadBitmap(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawAlignedFrame(img: HTMLImageElement, bearingDeg: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  if (Math.abs(bearingDeg) > 0.25) {
    ctx.translate(FRAME_W / 2, FRAME_H / 2);
    ctx.rotate((-bearingDeg * Math.PI) / 180);
    ctx.drawImage(img, -FRAME_W / 2, -FRAME_H / 2, FRAME_W, FRAME_H);
  } else {
    ctx.drawImage(img, 0, 0, FRAME_W, FRAME_H);
  }
  ctx.restore();

  // 仅对有图幅像素的区域叠加档案纸暖调，严格保留 alpha=0 缺测海面透明（绝不在透明区涂实色块），并淡化纯白图廓边
  const imgData = ctx.getImageData(0, 0, FRAME_W, FRAME_H);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    if (minC > 236 && maxC - minC < 14) {
      const fade = Math.max(0, 1 - (minC - 236) / 16);
      d[i + 3] = Math.round(a * fade);
    }
    d[i] = Math.round(r * 0.975);
    d[i + 1] = Math.round(g * 0.95);
    d[i + 2] = Math.round(b * 0.895);
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export async function captureHistoricalMapFilm(opts: {
  place: HistoricalPlaceConfig;
  bbox: BBox;
  bearing?: number;
}): Promise<GrowthFilm | null> {
  const { place, bbox, bearing = 0 } = opts;
  if (place.pilotMode !== 'usgs-htmc') return null;

  const [west, south, east, north] = bbox;
  const [mx0, my0] = lonLatToMercator(west, south);
  const [mx1, my1] = lonLatToMercator(east, north);
  const mercBbox = `${mx0.toFixed(1)},${my0.toFixed(1)},${mx1.toFixed(1)},${my1.toFixed(1)}`;

  const results = await Promise.all(
    place.epochs.map(async (ep) => {
      const targetYear = ep.maxDateCurrent ?? ep.year;
      const url = `/api/historical-tile?sourceId=${encodeURIComponent(ep.sourceId)}&year=${targetYear}&bbox=${encodeURIComponent(mercBbox)}&w=${FRAME_W}&h=${FRAME_H}`;
      const img = await loadBitmap(url);
      if (!img) return null;
      return { year: ep.year, canvas: drawAlignedFrame(img, bearing) };
    })
  );

  const valid = results.filter(
    (item): item is { year: number; canvas: HTMLCanvasElement } => item !== null
  );
  if (valid.length === 0) return null;

  return {
    years: valid.map((v) => v.year),
    frames: valid.map((v) => v.canvas),
    width: FRAME_W,
    height: FRAME_H,
  };
}
