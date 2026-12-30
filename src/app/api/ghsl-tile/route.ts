/**
 * [INPUT]: 依赖请求中的 GHSL 五年快照年份与 Web Mercator 瓦片边界；依赖 @/lib/ghslCog 的 COG 渲染与数据源探测
 * [OUTPUT]: 提供 PNG 瓦片与数据源状态探测（?probe=1）；无数据时返回空响应，避免浏览器尝试解码错误文档
 * [POS]: 城市扩张专题与生长胶片的同源栅格代理，限制年份与边界参数，并缓存静态 GHSL 瓦片
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest } from 'next/server';
import { GHSL_COG_YEARS, probeGhslCog, renderGhslCogTile } from '@/lib/ghslCog';

export const runtime = 'nodejs';

const WEB_MERCATOR_LIMIT = 20_037_508.342789244;
const GHSL_YEARS = new Set<number>(GHSL_COG_YEARS);
const TILE_CACHE = 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800';

function parseBbox(value: string | null): [number, number, number, number] | null {
  if (!value) return null;
  const coordinates = value.split(',').map(Number);
  if (coordinates.length !== 4 || !coordinates.every(Number.isFinite)) return null;
  const [west, south, east, north] = coordinates;
  if (
    west < -WEB_MERCATOR_LIMIT || south < -WEB_MERCATOR_LIMIT ||
    east > WEB_MERCATOR_LIMIT || north > WEB_MERCATOR_LIMIT ||
    west >= east || south >= north
  ) return null;
  return [west, south, east, north];
}

function emptyTileResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function parseDim(value: string | null): number {
  if (!value) return 256;
  const n = Number(value);
  if (!Number.isFinite(n)) return 256;
  return Math.max(64, Math.min(1104, Math.round(n)));
}

export async function GET(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;

  if (params.get('probe') === '1') {
    const probeYear = Number(params.get('year'));
    const status = await probeGhslCog(
      GHSL_YEARS.has(probeYear) ? probeYear : undefined
    );
    return Response.json({ status }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const year = Number(params.get('year'));
  const bbox = parseBbox(params.get('bbox'));
  if (!GHSL_YEARS.has(year) || !bbox) {
    return new Response('Invalid GHSL tile parameters.', { status: 400 });
  }

  const width = parseDim(params.get('w'));
  const height = parseDim(params.get('h'));

  try {
    const png = await renderGhslCogTile(year, bbox, width, height);
    if (!png) return emptyTileResponse();
    return new Response(png, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': TILE_CACHE,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return emptyTileResponse();
  }
}
