/**
 * [INPUT]: 依赖浏览器 fetch / createImageBitmap / Canvas 2D 解码瓦片
 * [OUTPUT]: 对外提供 fetchDemGrid（Mapterhorn terrarium → 512² 海拔 Float32Array）、
 *           fetchVersaTileRaw（VersaTiles Shortbread 原始 MVT）、lruSet、RELIEF_SIZE
 * [POS]: lib 的远程瓦片抓取层，带 LRU 缓存与 in-flight 去重；被 mapProtocols（relief/vtdense）
 *        与 thematic（food/contour 协议）共同依赖，从而避免协议模块之间的循环引用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

const MAPTERHORN_TILE_URL = (z: number, x: number, y: number) =>
  `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`;

const VERSATILES_TILE_URL = (z: number, x: number, y: number) =>
  `https://tiles.versatiles.org/tiles/osm-vector/${z}/${x}/${y}`;

export const RELIEF_SIZE = 512;

const demCache = new Map<string, Float32Array | null>();
const demInFlight = new Map<string, Promise<Float32Array | null>>();
const vtRawCache = new Map<string, ArrayBuffer>();
const vtRawInFlight = new Map<string, Promise<ArrayBuffer | null>>();

export function lruSet<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

export async function fetchDemGrid(z: number, x: number, y: number): Promise<Float32Array | null> {
  const key = `${z}/${x}/${y}`;
  if (demCache.has(key)) return demCache.get(key) ?? null;

  const existing = demInFlight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(MAPTERHORN_TILE_URL(z, x, y), {
        mode: 'cors',
        credentials: 'omit',
      });
      if (!res.ok) {
        lruSet(demCache, key, null, 72);
        return null;
      }
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob);

      const canvas = document.createElement('canvas');
      canvas.width = RELIEF_SIZE;
      canvas.height = RELIEF_SIZE;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        bmp.close();
        return null;
      }
      ctx.drawImage(bmp, 0, 0, RELIEF_SIZE, RELIEF_SIZE);
      bmp.close();

      const imgData = ctx.getImageData(0, 0, RELIEF_SIZE, RELIEF_SIZE).data;
      const grid = new Float32Array(RELIEF_SIZE * RELIEF_SIZE);
      for (let i = 0, p = 0; i < grid.length; i++, p += 4) {
        // Terrarium encoding: meters = R * 256 + G + B / 256 - 32768
        grid[i] =
          imgData[p] * 256 +
          imgData[p + 1] +
          imgData[p + 2] / 256 -
          32768;
      }

      lruSet(demCache, key, grid, 72);
      return grid;
    } catch {
      return null;
    } finally {
      demInFlight.delete(key);
    }
  })();

  demInFlight.set(key, promise);
  return promise;
}

export async function fetchVersaTileRaw(
  z: number,
  x: number,
  y: number,
  signal?: AbortSignal
): Promise<ArrayBuffer | null> {
  const key = `${z}/${x}/${y}`;
  const cached = vtRawCache.get(key);
  if (cached) return cached;

  const existing = vtRawInFlight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(VERSATILES_TILE_URL(z, x, y), {
        mode: 'cors',
        credentials: 'omit',
        signal,
      });
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      if (buf.byteLength > 0) {
        lruSet(vtRawCache, key, buf, 96);
      }
      return buf;
    } catch {
      return null;
    } finally {
      vtRawInFlight.delete(key);
    }
  })();

  vtRawInFlight.set(key, promise);
  return promise;
}
