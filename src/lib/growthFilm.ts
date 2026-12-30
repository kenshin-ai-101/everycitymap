/**
 * [INPUT]: 依赖 maplibre-gl，依赖 ./exportEngine 的 createDeconstructCaptureView / waitForMapIdle 与 CaptureDeconstructOptions
 * [OUTPUT]: 对外提供 GROWTH_YEARS、GrowthFilm、GrowthFilmResult 与 captureGrowthFilm（与剖面图板同取景的 GHSL 建成区十年帧序列）
 * [POS]: lib 的城市生长胶片捕获器，被 StudioWorkspace 在拆解完成后调用；帧序列交给 DeconstructView 贴到沙盘顶面做年代交叉淡入
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as maplibregl from 'maplibre-gl';
import {
  createDeconstructCaptureView,
  waitForMapIdle,
  type CaptureDeconstructOptions,
} from './exportEngine';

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

export interface CaptureGrowthFilmOptions extends CaptureDeconstructOptions {
  onFilmProgress?: (pct: number) => void;
}

/** 胶片分辨率：4:3，与 2760×2070 图板同比例 */
const FILM_WIDTH = 1104;
const FILM_HEIGHT = 828;
const SOURCE_ID = 'growth-ghsl';
const LAYER_ID = 'growth-ghsl-layer';
const FRAME_IDLE_TIMEOUT_MS = 45_000;

function buildFilmStyle(origin: string): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      [SOURCE_ID]: {
        type: 'raster',
        tiles: [`${origin}/api/ghsl-tile?year=${GROWTH_YEARS[0]}&bbox={bbox-epsg-3857}`],
        tileSize: 256,
        attribution: '© European Commission, Joint Research Centre (JRC) · GHSL',
      },
    },
    layers: [
      {
        id: LAYER_ID,
        type: 'raster',
        source: SOURCE_ID,
        paint: { 'raster-opacity': 1, 'raster-fade-duration': 0 },
      },
    ],
  };
}

/** 统计非透明像素占比，用于判断该区域是否真的返回了数据 */
function measureInk(canvas: HTMLCanvasElement): number {
  const w = Math.max(1, Math.round(canvas.width / 8));
  const h = Math.max(1, Math.round(canvas.height / 8));
  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 1;
  ctx.drawImage(canvas, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let filled = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 10) filled++;
  return filled / (w * h);
}

/** 并行预热各年份的数据源文件头，同时判定数据源是否可用 */
async function warmSources(origin: string): Promise<boolean[]> {
  return Promise.all(
    GROWTH_YEARS.map(async (year) => {
      try {
        const response = await fetch(`${origin}/api/ghsl-tile?probe=1&year=${year}`, {
          cache: 'no-store',
        });
        if (!response.ok) return false;
        const payload = (await response.json()) as { status?: string };
        return payload.status === 'ok';
      } catch {
        return false;
      }
    })
  );
}

/**
 * 捕获与剖面图板完全同取景的 GHSL 建成区帧序列（1975→2020）。
 * 数据源不可用时返回 unavailable，该区域无数据时返回 empty，调用方据此决定是否提示。
 */
export async function captureGrowthFilm(
  options: CaptureGrowthFilmOptions
): Promise<GrowthFilmResult> {
  if (typeof window === 'undefined') return { film: null, status: 'unavailable' };
  const { onFilmProgress, ...captureOptions } = options;
  const origin = window.location.origin;

  const warm = await warmSources(origin);
  if (!warm.some(Boolean)) return { film: null, status: 'unavailable' };

  const { container, map } = createDeconstructCaptureView(
    captureOptions,
    buildFilmStyle(origin),
    FILM_WIDTH,
    FILM_HEIGHT
  );

  const frames: HTMLCanvasElement[] = [];
  try {
    await waitForMapIdle(map, FRAME_IDLE_TIMEOUT_MS);
    for (let i = 0; i < GROWTH_YEARS.length; i++) {
      const source = map.getSource(SOURCE_ID) as maplibregl.RasterTileSource | undefined;
      if (!source) return { film: null, status: 'unavailable' };
      source.setTiles([
        `${origin}/api/ghsl-tile?year=${GROWTH_YEARS[i]}&bbox={bbox-epsg-3857}`,
      ]);
      map.triggerRepaint();
      await waitForMapIdle(map, FRAME_IDLE_TIMEOUT_MS);

      const frame = document.createElement('canvas');
      frame.width = FILM_WIDTH;
      frame.height = FILM_HEIGHT;
      const ctx = frame.getContext('2d');
      if (!ctx) return { film: null, status: 'unavailable' };
      ctx.drawImage(map.getCanvas(), 0, 0, FILM_WIDTH, FILM_HEIGHT);
      frames.push(frame);
      onFilmProgress?.(Math.round(((i + 1) / GROWTH_YEARS.length) * 100));
    }

    // 全部帧几乎空白视为该区域无建成区数据
    const inked = frames.filter((f) => measureInk(f) > 0.0005).length;
    if (inked === 0) return { film: null, status: 'empty' };

    return {
      film: { years: GROWTH_YEARS, frames, width: FILM_WIDTH, height: FILM_HEIGHT },
      status: 'ok',
    };
  } catch {
    return { film: null, status: 'unavailable' };
  } finally {
    map.remove();
    container.remove();
  }
}
