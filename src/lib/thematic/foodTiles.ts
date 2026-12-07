/**
 * [INPUT]: 依赖 @/lib/tileFetch 的 fetchVersaTileRaw/lruSet，依赖 @/lib/mvt 的 MVT 编解码，
 *          依赖 ./food 的 FOOD_AMENITIES/classifyCuisine/FOOD_SOURCE_LAYER
 * [OUTPUT]: 对外提供 fetchFoodTile（vtfood:// 协议的瓦片生产者）
 * [POS]: thematic 饮食版图的数据管线：从 VersaTiles Shortbread `pois` 中只抽取餐饮点，
 *        预先完成菜系归并（写入 group 属性），z13 把 2×2 个 z14 子瓦片聚合为一块，
 *        使样式层与统计层都只面对一个精简、已归类的 `food` 图层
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
import { classifyCuisine, FOOD_AMENITIES, FOOD_SOURCE_LAYER } from './food';

const POI_ZOOM = 14;
const EXTENT = 4096;

interface FoodPoint {
  x: number; // z14 瓦片内坐标（0..EXTENT）
  y: number;
  cuisine: string;
  amenity: string;
  group: string;
  tagged: 0 | 1;
}

// 每块 z14 瓦片只保留精简的餐饮点，内存远小于原始 MVT
const pointCache = new Map<string, FoodPoint[]>();

async function loadZ14FoodPoints(x: number, y: number, signal?: AbortSignal): Promise<FoodPoint[]> {
  const key = `${x}/${y}`;
  const hit = pointCache.get(key);
  if (hit) return hit;

  const raw = await fetchVersaTileRaw(POI_ZOOM, x, y, signal);
  if (!raw || raw.byteLength === 0) return [];

  const layer = decodeMvtLayer(raw, 'pois');
  const points: FoodPoint[] = [];
  if (layer) {
    const scale = EXTENT / layer.extent;
    for (const f of layer.features) {
      if (f.type !== 1) continue;
      const amenity = typeof f.props.amenity === 'string' ? f.props.amenity : '';
      const cuisine = typeof f.props.cuisine === 'string' ? f.props.cuisine : '';
      if (!FOOD_AMENITIES.has(amenity) && !cuisine) continue;
      const group = classifyCuisine(cuisine || undefined, amenity);
      for (const [px, py] of decodePointGeometry(f.geometry)) {
        points.push({
          x: px * scale,
          y: py * scale,
          cuisine,
          amenity,
          group,
          tagged: cuisine || group !== 'other' ? 1 : 0,
        });
      }
    }
  }
  lruSet(pointCache, key, points, 256);
  return points;
}

/**
 * z14：直接抽取；z13：聚合 2×2 子瓦片（坐标缩放回父瓦片空间）。
 * 更低缩放级别不服务——z12 需要 16 块子瓦片（约 4 MB），代价与收益不成比例。
 */
export async function fetchFoodTile(
  z: number,
  x: number,
  y: number,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  if (z < POI_ZOOM - 1 || z > POI_ZOOM) return new ArrayBuffer(0);

  const span = 2 ** (POI_ZOOM - z);
  const jobs: Array<Promise<{ dx: number; dy: number; pts: FoodPoint[] }>> = [];
  for (let dx = 0; dx < span; dx++) {
    for (let dy = 0; dy < span; dy++) {
      jobs.push(
        loadZ14FoodPoints(x * span + dx, y * span + dy, signal).then((pts) => ({ dx, dy, pts }))
      );
    }
  }
  const parts = await Promise.all(jobs);

  const features: MvtFeature[] = [];
  for (const { dx, dy, pts } of parts) {
    for (const p of pts) {
      features.push({
        type: 1,
        geometry: encodePointGeometry((dx * EXTENT + p.x) / span, (dy * EXTENT + p.y) / span),
        props: {
          group: p.group,
          tagged: p.tagged,
          ...(p.cuisine ? { cuisine: p.cuisine } : {}),
          ...(p.amenity ? { amenity: p.amenity } : {}),
        },
      });
    }
  }
  return encodeMvtLayer(FOOD_SOURCE_LAYER, features, EXTENT);
}
