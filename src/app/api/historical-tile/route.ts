/**
 * [INPUT]: 依赖请求参数 sourceId、year、Web Mercator bbox 与宽高 w/h，校验 @/lib/historicalPlaces 的授权数据源注册表
 * [OUTPUT]: 对外提供 GET 处理器，代理公有领域 USGS HTMC 历史地形图（含 USA Topo 降级）返回缓存 PNG 图像
 * [POS]: app/api 的 P3 历史地图同源栅格代理，保证前端离屏抓取零 CORS 阻塞且严格执行授权白名单
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest } from 'next/server';
import { getLicensedSource } from '@/lib/historicalPlaces';

export const runtime = 'nodejs';

const WEB_MERCATOR_LIMIT = 20_037_508.342789244;
const TILE_CACHE = 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800';
const USGS_HTMC_EXPORT =
  'https://historical1.arcgis.com/arcgis/rest/services/USGS_Historical_Topographic_Maps/ImageServer/exportImage';
const USA_TOPO_FALLBACK =
  'https://services.arcgisonline.com/ArcGIS/rest/services/USA_Topo_Maps/MapServer/export';

function parseBbox(value: string | null): [number, number, number, number] | null {
  if (!value) return null;
  const coords = value.split(',').map(Number);
  if (coords.length !== 4 || !coords.every(Number.isFinite)) return null;
  const [west, south, east, north] = coords;
  if (
    west < -WEB_MERCATOR_LIMIT ||
    south < -WEB_MERCATOR_LIMIT ||
    east > WEB_MERCATOR_LIMIT ||
    north > WEB_MERCATOR_LIMIT ||
    west >= east ||
    south >= north
  ) {
    return null;
  }
  return [west, south, east, north];
}

function parseDim(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(64, Math.min(1024, Math.round(n)));
}

async function fetchPngWithTimeout(url: string, timeoutMs = 11000): Promise<ArrayBuffer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'image/png,image/*;q=0.8' },
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('image/')) return null;
    const buf = await res.arrayBuffer();
    return buf.byteLength > 256 ? buf : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;
  const sourceId = params.get('sourceId') ?? 'usgs-htmc';
  const source = getLicensedSource(sourceId);
  if (!source || !source.commercialAllowed || sourceId !== 'usgs-htmc') {
    return new Response('Unlicensed or unsupported historical map source.', { status: 403 });
  }

  const bbox = parseBbox(params.get('bbox'));
  const year = Number(params.get('year'));
  if (!bbox || !Number.isFinite(year) || year < 1880 || year > 2025) {
    return new Response('Invalid historical tile parameters.', { status: 400 });
  }

  const width = parseDim(params.get('w'), 512);
  const height = parseDim(params.get('h'), 384);
  const maxDateCurrent = Math.min(2025, Math.round(year) + 5);
  const mosaicRule = JSON.stringify({
    mosaicMethod: 'esriMosaicAttribute',
    sortField: 'DateCurrent',
    ascending: false,
    where: `Map_Scale<=125000 AND DateCurrent<=${maxDateCurrent}`,
  });

  const bboxStr = bbox.join(',');
  const primaryUrl = `${USGS_HTMC_EXPORT}?bbox=${encodeURIComponent(bboxStr)}&bboxSR=3857&imageSR=3857&size=${width},${height}&format=png32&transparent=true&f=image&mosaicRule=${encodeURIComponent(mosaicRule)}`;
  let png = await fetchPngWithTimeout(primaryUrl);

  if (!png) {
    const fallbackUrl = `${USA_TOPO_FALLBACK}?bbox=${encodeURIComponent(bboxStr)}&bboxSR=3857&imageSR=3857&size=${width},${height}&format=png&f=image`;
    png = await fetchPngWithTimeout(fallbackUrl, 8000);
  }

  if (!png) {
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }

  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': TILE_CACHE,
      'X-Content-Type-Options': 'nosniff',
      'X-Data-License': source.license,
    },
  });
}
