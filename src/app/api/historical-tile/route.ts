/**
 * [INPUT]: 依赖请求参数 sourceId、year、Web Mercator bbox 与宽高 w/h，校验 @/lib/historicalPlaces 授权数据源注册表并复用 @/lib/apiGuard（限流/边缘缓存/有界内存缓存/参数校验）
 * [OUTPUT]: 对外提供 GET 处理器，代理公有领域 USGS HTMC 历史地形图（含 USA Topo 降级）返回带边缘缓存与授权头的 PNG 图像
 * [POS]: app/api 的 P3 历史地图同源栅格代理，保证前端离屏抓取零 CORS 阻塞且严格执行授权白名单与限流防护
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest } from 'next/server';
import {
  BoundedTtlCache,
  buildEdgeCacheHeaders,
  buildRateLimitHeaders,
  createRateLimitedResponse,
  EDGE_CACHE_POLICIES,
  parseClampedIntParam,
  parseMercatorBbox,
  resolveClientIp,
  SlidingWindowRateLimiter,
} from '@/lib/apiGuard';
import { getLicensedSource } from '@/lib/historicalPlaces';

export const runtime = 'nodejs';

const USGS_HTMC_EXPORT =
  'https://historical1.arcgis.com/arcgis/rest/services/USGS_Historical_Topographic_Maps/ImageServer/exportImage';
const USA_TOPO_FALLBACK =
  'https://services.arcgisonline.com/ArcGIS/rest/services/USA_Topo_Maps/MapServer/export';

const rateLimiter = new SlidingWindowRateLimiter(80, 60_000);
// 进程内热图缓存（最多 48 帧，TTL 6 小时），避免重复刷新同一试点城市反复穿透 ArcGIS
const tileMemoryCache = new BoundedTtlCache<ArrayBuffer>(48, 6 * 60 * 60 * 1000);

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
  const rl = rateLimiter.check(resolveClientIp(request));
  if (!rl.allowed) return createRateLimitedResponse(rl);
  const rlHeaders = buildRateLimitHeaders(rl);

  const params = request.nextUrl.searchParams;
  const sourceId = (params.get('sourceId') ?? 'usgs-htmc').trim();
  const source = getLicensedSource(sourceId);
  if (!source || !source.commercialAllowed || sourceId !== 'usgs-htmc') {
    return new Response('Unlicensed or unsupported historical map source.', {
      status: 403,
      headers: { 'Cache-Control': 'no-store', ...rlHeaders },
    });
  }

  const bbox = parseMercatorBbox(params.get('bbox'), {
    minSpanMeters: 50,
    maxSpanMeters: 1_200_000,
  });
  const yearRaw = params.get('year');
  const year = yearRaw && yearRaw.trim() ? Number(yearRaw) : Number.NaN;
  const width = parseClampedIntParam(params.get('w'), 512, 64, 1024);
  const height = parseClampedIntParam(params.get('h'), 384, 64, 1024);

  if (
    !bbox ||
    !Number.isFinite(year) ||
    year < 1880 ||
    year > 2025 ||
    width === null ||
    height === null
  ) {
    return new Response('Invalid historical tile parameters.', {
      status: 400,
      headers: { 'Cache-Control': 'no-store', ...rlHeaders },
    });
  }

  const roundedYear = Math.round(year);
  const cacheKey = `${sourceId}:${roundedYear}:${bbox.map((v) => Math.round(v)).join(',')}:${width}x${height}`;
  let png: ArrayBuffer | null = tileMemoryCache.get(cacheKey) ?? null;

  if (!png) {
    const maxDateCurrent = Math.min(2025, roundedYear + 5);
    const mosaicRule = JSON.stringify({
      mosaicMethod: 'esriMosaicAttribute',
      sortField: 'DateCurrent',
      ascending: false,
      where: `Map_Scale<=125000 AND DateCurrent<=${maxDateCurrent}`,
    });

    const bboxStr = bbox.join(',');
    const primaryUrl = `${USGS_HTMC_EXPORT}?bbox=${encodeURIComponent(bboxStr)}&bboxSR=3857&imageSR=3857&size=${width},${height}&format=png32&transparent=true&f=image&mosaicRule=${encodeURIComponent(mosaicRule)}`;
    png = await fetchPngWithTimeout(primaryUrl);

    if (!png) {
      const fallbackUrl = `${USA_TOPO_FALLBACK}?bbox=${encodeURIComponent(bboxStr)}&bboxSR=3857&imageSR=3857&size=${width},${height}&format=png&f=image`;
      png = await fetchPngWithTimeout(fallbackUrl, 8000);
    }

    if (png) {
      tileMemoryCache.set(cacheKey, png);
    }
  }

  if (!png) {
    return new Response(null, {
      status: 204,
      headers: { 'Cache-Control': 'no-store', ...rlHeaders },
    });
  }

  return new Response(png, {
    headers: buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.tileImmutable, {
      'Content-Type': 'image/png',
      'X-Data-License': source.license,
      ...rlHeaders,
    }),
  });
}
