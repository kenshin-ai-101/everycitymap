/**
 * [INPUT]: 依赖请求中的 GHSL 五年快照年份与 Web Mercator 瓦片边界；依赖 @/lib/ghslCog 与 @/lib/apiGuard（限流/边缘缓存/参数校验）
 * [OUTPUT]: 提供 PNG 瓦片与数据源状态探测（?probe=1）；无数据时返回空响应，避免浏览器尝试解码错误文档
 * [POS]: 城市扩张专题与生长胶片的同源栅格代理，施加 IP 限流、边界跨度护栏与静态边缘缓存
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest } from 'next/server';
import {
  buildEdgeCacheHeaders,
  buildRateLimitHeaders,
  createRateLimitedResponse,
  EDGE_CACHE_POLICIES,
  parseClampedIntParam,
  parseMercatorBbox,
  resolveClientIp,
  SlidingWindowRateLimiter,
} from '@/lib/apiGuard';
import { GHSL_COG_YEARS, probeGhslCog, renderGhslCogTile } from '@/lib/ghslCog';

export const runtime = 'nodejs';

const GHSL_YEARS = new Set<number>(GHSL_COG_YEARS);
const rateLimiter = new SlidingWindowRateLimiter(120, 60_000);

function emptyTileResponse(rlHeaders: Record<string, string>): Response {
  return new Response(null, {
    status: 204,
    headers: { 'Cache-Control': 'no-store', ...rlHeaders },
  });
}

export async function GET(request: NextRequest): Promise<Response> {
  const rl = rateLimiter.check(resolveClientIp(request));
  if (!rl.allowed) return createRateLimitedResponse(rl);
  const rlHeaders = buildRateLimitHeaders(rl);

  const params = request.nextUrl.searchParams;

  if (params.get('probe') === '1') {
    const probeYear = Number(params.get('year'));
    const status = await probeGhslCog(
      GHSL_YEARS.has(probeYear) ? probeYear : undefined
    );
    return Response.json(
      { status },
      { headers: buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.probeShort, rlHeaders) }
    );
  }

  const yearRaw = params.get('year');
  const year = yearRaw && yearRaw.trim() ? Number(yearRaw) : Number.NaN;
  const bbox = parseMercatorBbox(params.get('bbox'), { minSpanMeters: 20 });
  const width = parseClampedIntParam(params.get('w'), 256, 64, 1104);
  const height = parseClampedIntParam(params.get('h'), 256, 64, 1104);

  if (!GHSL_YEARS.has(year) || !bbox || width === null || height === null) {
    return new Response('Invalid GHSL tile parameters.', {
      status: 400,
      headers: { 'Cache-Control': 'no-store', ...rlHeaders },
    });
  }

  try {
    const png = await renderGhslCogTile(year, bbox, width, height);
    if (!png) return emptyTileResponse(rlHeaders);
    return new Response(png, {
      headers: buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.tileImmutable, {
        'Content-Type': 'image/png',
        ...rlHeaders,
      }),
    });
  } catch {
    return emptyTileResponse(rlHeaders);
  }
}
