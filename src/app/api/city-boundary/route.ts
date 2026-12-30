/**
 * [INPUT]: 依赖 next/server、@/lib/apiGuard（限流/有界缓存/边缘缓存头）、@/lib/cities 的 getCityBySlug、@/lib/reverseGeocode 的 findCuratedCityByName 与 @/lib/cityBoundary 的几何契约
 * [OUTPUT]: 提供 GET 接口，按城市身份经 Nominatim 节流队列返回行政边界 GeoJSON
 * [POS]: app/api/city-boundary 路由入口，为城市扩张专题的行政区外遮罩提供服务端边界数据源并施加限流与边缘缓存
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  BoundedTtlCache,
  buildEdgeCacheHeaders,
  buildRateLimitHeaders,
  createRateLimitedResponse,
  EDGE_CACHE_POLICIES,
  resolveClientIp,
  SlidingWindowRateLimiter,
} from '@/lib/apiGuard';
import { getCityBySlug } from '@/lib/cities';
import { findCuratedCityByName } from '@/lib/reverseGeocode';
import type { CityBoundaryGeometry } from '@/lib/cityBoundary';

interface CachedCityBoundary {
  geometry: CityBoundaryGeometry;
  osmId: number;
  osmType: string;
}

const rateLimiter = new SlidingWindowRateLimiter(30, 60_000);
const boundaryCache = new BoundedTtlCache<CachedCityBoundary>(200, 24 * 60 * 60 * 1000);

let lastNominatimRequestAt = 0;
let nominatimRequestQueue: Promise<void> = Promise.resolve();

async function waitForNominatimSlot(): Promise<void> {
  const slot = nominatimRequestQueue.then(async () => {
    const delay = Math.max(0, 1100 - (Date.now() - lastNominatimRequestAt));
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    lastNominatimRequestAt = Date.now();
  });
  nominatimRequestQueue = slot.catch(() => undefined);
  await slot;
}

function hasClosedOuterRing(geometry: CityBoundaryGeometry): boolean {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some((polygon) => {
    const ring = polygon[0];
    if (!Array.isArray(ring) || ring.length < 4) return false;
    return ring.every(
      (position) =>
        Array.isArray(position) &&
        Number.isFinite(position[0]) &&
        Number.isFinite(position[1]) &&
        Math.abs(position[0]) <= 180 &&
        Math.abs(position[1]) <= 90
    );
  });
}

export async function GET(request: NextRequest) {
  const rl = rateLimiter.check(resolveClientIp(request));
  if (!rl.allowed) return createRateLimitedResponse(rl);
  const rlHeaders = buildRateLimitHeaders(rl);

  const params = request.nextUrl.searchParams;
  const rawName = params.get('name')?.trim() ?? '';
  const rawCountry = params.get('country')?.trim() ?? '';
  const rawSlug = params.get('slug')?.trim() ?? '';
  if (!rawName || rawName.length > 100 || rawCountry.length > 100) {
    return NextResponse.json(
      { error: 'A city name is required.' },
      { status: 400, headers: { 'Cache-Control': 'no-store', ...rlHeaders } }
    );
  }

  const curated = getCityBySlug(rawSlug) ?? findCuratedCityByName(rawName);
  const name = curated?.name ?? rawName;
  const country = curated?.country ?? rawCountry;
  const cacheKey = `${name.toLowerCase()}|${country.toLowerCase()}`;
  const responseHeaders = buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.cityBoundary, rlHeaders);
  const cached = boundaryCache.get(cacheKey);
  if (cached) {
    return NextResponse.json(cached, { headers: responseHeaders });
  }

  const query = new URLSearchParams({
    format: 'geojson',
    polygon_geojson: '1',
    polygon_threshold: '0.0005',
    featureType: 'city',
    limit: '5',
    q: [name, country].filter(Boolean).join(', '),
  });

  try {
    await waitForNominatimSlot();
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${query}`, {
      headers: {
        Accept: 'application/geo+json',
        'User-Agent': 'EveryCityMapStudio/1.0 (https://everycitymap.com)',
      },
      next: { revalidate: 60 * 60 * 24 * 7 },
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: 'City boundary service unavailable.' },
        { status: 502, headers: { 'Cache-Control': 'no-store', ...rlHeaders } }
      );
    }

    const data = (await response.json()) as {
      features?: Array<{
        geometry?: CityBoundaryGeometry;
        properties?: { osm_id?: number | string; osm_type?: string; type?: string };
      }>;
    };
    const feature = data.features?.find((item) => {
      const geometry = item.geometry;
      const type = geometry?.type;
      return (
        geometry !== undefined &&
        (type === 'Polygon' || type === 'MultiPolygon') &&
        hasClosedOuterRing(geometry) &&
        Number(item.properties?.osm_id) > 0 &&
        (item.properties?.osm_type === 'relation' || item.properties?.osm_type === 'way')
      );
    });
    if (!feature?.geometry) {
      return NextResponse.json(
        { error: 'No administrative boundary found.' },
        { status: 404, headers: { 'Cache-Control': 'no-store', ...rlHeaders } }
      );
    }

    const payload: CachedCityBoundary = {
      geometry: feature.geometry,
      osmId: Number(feature.properties?.osm_id),
      osmType: String(feature.properties?.osm_type ?? 'relation'),
    };
    boundaryCache.set(cacheKey, payload);

    return NextResponse.json(payload, { headers: responseHeaders });
  } catch {
    return NextResponse.json(
      { error: 'City boundary service unavailable.' },
      { status: 502, headers: { 'Cache-Control': 'no-store', ...rlHeaders } }
    );
  }
}
