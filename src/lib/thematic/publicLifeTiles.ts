/**
 * [INPUT]: 依赖 @/lib/tileFetch 的 VersaTiles 原始 MVT，依赖 @/lib/mvt 的 MVT 编解码，依赖 ./publicLife 的设施分类
 * [OUTPUT]: 对外提供 fetchPublicLifeTile（vtpubliclife:// 的瓦片生产者）
 * [POS]: 从 VersaTiles Shortbread `pois` 图层抽取公共生活设施；z14 直出，z13 汇总四块 z14 子瓦片
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { fetchVersaTileRaw, lruSet } from '@/lib/tileFetch';
import {
  decodeMvtLayer,
  decodePointGeometry,
  encodeMvtLayer,
  encodePointGeometry,
  type MvtFeature,
} from '@/lib/mvt';
import { classifyPublicLife, PUBLIC_LIFE_SOURCE_LAYER } from './publicLife';

const DETAIL_ZOOM = 14;
const EXTENT = 4096;

interface PublicLifePoint {
  x: number;
  y: number;
  group: 'parks' | 'sports' | 'culture';
  name?: string;
}

const pointCache = new Map<string, PublicLifePoint[]>();

async function loadZ14Points(x: number, y: number, signal?: AbortSignal): Promise<PublicLifePoint[]> {
  const key = `${x}/${y}`;
  const cached = pointCache.get(key);
  if (cached) return cached;

  const raw = await fetchVersaTileRaw(DETAIL_ZOOM, x, y, signal);
  if (!raw || raw.byteLength === 0) return [];

  const layer = decodeMvtLayer(raw, 'pois');
  const points: PublicLifePoint[] = [];
  if (layer) {
    const scale = EXTENT / layer.extent;
    for (const feature of layer.features) {
      if (feature.type !== 1) continue;
      const group = classifyPublicLife(feature.props);
      if (!group) continue;
      const name = typeof feature.props.name === 'string' ? feature.props.name : undefined;
      for (const [px, py] of decodePointGeometry(feature.geometry)) {
        points.push({ x: px * scale, y: py * scale, group, name });
      }
    }
  }
  lruSet(pointCache, key, points, 256);
  return points;
}

export async function fetchPublicLifeTile(
  z: number,
  x: number,
  y: number,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  if (z < DETAIL_ZOOM - 1 || z > DETAIL_ZOOM) return new ArrayBuffer(0);

  const span = 2 ** (DETAIL_ZOOM - z);
  const tiles: Array<Promise<{ dx: number; dy: number; points: PublicLifePoint[] }>> = [];
  for (let dx = 0; dx < span; dx++) {
    for (let dy = 0; dy < span; dy++) {
      tiles.push(
        loadZ14Points(x * span + dx, y * span + dy, signal).then((points) => ({ dx, dy, points }))
      );
    }
  }

  const parts = await Promise.all(tiles);
  const features: MvtFeature[] = [];
  for (const { dx, dy, points } of parts) {
    for (const point of points) {
      features.push({
        type: 1,
        geometry: encodePointGeometry((dx * EXTENT + point.x) / span, (dy * EXTENT + point.y) / span),
        props: { group: point.group, ...(point.name ? { name: point.name } : {}) },
      });
    }
  }
  return encodeMvtLayer(PUBLIC_LIFE_SOURCE_LAYER, features, EXTENT);
}
