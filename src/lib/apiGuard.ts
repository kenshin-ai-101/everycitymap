/**
 * [INPUT]: 零外部依赖，仅使用标准 Web Request / Response 与 Node/Edge 通用原语
 * [OUTPUT]: 对外提供 BoundedTtlCache、SlidingWindowRateLimiter、resolveClientIp、createRateLimitedResponse、buildEdgeCacheHeaders 与严格经纬度/Web Mercator BBox/尺寸参数校验器
 * [POS]: lib 的服务端 API 边缘缓存、滑动窗口限流与请求校验治理层，被全部 5 条 /api/* 路由（reverse-geocode / ghsl-tile / historical-tile / city-boundary / city-tide）复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export const WEB_MERCATOR_LIMIT = 20_037_508.342789244;

export interface CachePolicySpec {
  browserMaxAge: number;
  edgeMaxAge: number;
  staleWhileRevalidate: number;
}

export const EDGE_CACHE_POLICIES = {
  /** 静态历史/GHSL 栅格瓦片：浏览器 1 天，边缘 CDN 30 天，SWR 7 天 */
  tileImmutable: {
    browserMaxAge: 86_400,
    edgeMaxAge: 2_592_000,
    staleWhileRevalidate: 604_800,
  },
  /** 反向地理编码：浏览器 1 小时，边缘 CDN 24 小时，SWR 7 天 */
  reverseGeocode: {
    browserMaxAge: 3_600,
    edgeMaxAge: 86_400,
    staleWhileRevalidate: 604_800,
  },
  /** 上游可用性探针：浏览器 30 秒，边缘 CDN 2 分钟，SWR 5 分钟 */
  probeShort: {
    browserMaxAge: 30,
    edgeMaxAge: 120,
    staleWhileRevalidate: 300,
  },
  /** 城市行政边界 GeoJSON：边缘 CDN 7 天，SWR 30 天 */
  cityBoundary: {
    browserMaxAge: 0,
    edgeMaxAge: 604_800,
    staleWhileRevalidate: 2_592_000,
  },
  /** 城市潮汐客流 GeoJSON：浏览器 5 分钟，边缘 CDN 15 分钟，SWR 1 小时 */
  cityTide: {
    browserMaxAge: 300,
    edgeMaxAge: 900,
    staleWhileRevalidate: 3_600,
  },
  /** 动态 OG 社交分享图：浏览器 1 小时，边缘 CDN 7 天，SWR 30 天 */
  ogCard: {
    browserMaxAge: 3_600,
    edgeMaxAge: 604_800,
    staleWhileRevalidate: 2_592_000,
  },
} as const satisfies Record<string, CachePolicySpec>;

export function buildEdgeCacheHeaders(
  policy: CachePolicySpec,
  extra?: Record<string, string>
): Record<string, string> {
  const edgeDirective = `public, s-maxage=${policy.edgeMaxAge}, stale-while-revalidate=${policy.staleWhileRevalidate}`;
  return {
    'Cache-Control': `public, max-age=${policy.browserMaxAge}, s-maxage=${policy.edgeMaxAge}, stale-while-revalidate=${policy.staleWhileRevalidate}`,
    'CDN-Cache-Control': edgeDirective,
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  };
}

/** 有界 LRU + TTL 内存缓存：防止高并发与恶意探测引发服务端堆内存泄漏 */
export class BoundedTtlCache<V> {
  private readonly store = new Map<string, { value: V; expiresAt: number }>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries: number, ttlMs: number) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string, now = Date.now()): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      return undefined;
    }
    // LRU 提升：刷新至尾部
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V, now = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      // 先淘汰头部最久未访问键
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: now + this.ttlMs });
  }

  get size(): number {
    return this.store.size;
  }
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAfterSec: number;
}

/** 进程内有界滑动窗口限流器：按客户端 IP 限制突发洪峰，内置 maxKeys 上限防 IP 伪造打爆内存 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;

  constructor(limit: number, windowMs: number, maxKeys = 4096) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
  }

  check(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const prev = this.buckets.get(key);
    const active = prev ? prev.filter((ts) => ts > cutoff) : [];

    if (active.length >= this.limit) {
      const oldestTs = active[0] ?? now;
      const resetAfterSec = Math.max(1, Math.ceil((oldestTs + this.windowMs - now) / 1000));
      this.buckets.set(key, active);
      return {
        allowed: false,
        limit: this.limit,
        remaining: 0,
        resetAfterSec,
      };
    }

    if (!this.buckets.has(key) && this.buckets.size >= this.maxKeys) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }

    active.push(now);
    this.buckets.delete(key);
    this.buckets.set(key, active);

    const oldestTs = active[0] ?? now;
    const resetAfterSec = Math.max(1, Math.ceil((oldestTs + this.windowMs - now) / 1000));
    return {
      allowed: true,
      limit: this.limit,
      remaining: Math.max(0, this.limit - active.length),
      resetAfterSec,
    };
  }
}

export function buildRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(result.limit),
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(result.resetAfterSec),
  };
  if (!result.allowed) {
    headers['Retry-After'] = String(result.resetAfterSec);
  }
  return headers;
}

export function createRateLimitedResponse(result: RateLimitResult): Response {
  return Response.json(
    { error: 'Too many requests. Please retry shortly.' },
    {
      status: 429,
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...buildRateLimitHeaders(result),
      },
    }
  );
}

/** 从反向代理头提取标准化客户端 IP；截断至 64 字符防超长头注入 */
export function resolveClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  const realIp = request.headers.get('x-real-ip');
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0];
  const raw = (cfIp || realIp || forwarded || 'local').trim();
  const sanitized = raw.replace(/[^a-zA-Z0-9.:_-]/g, '').slice(0, 64);
  return sanitized || 'local';
}

/** 严格解析 WGS84 经纬度：拒绝缺失/空白字符串，规避 Number(null)===0 放行漏洞 */
export function parseCoordinatesParam(
  latRaw: string | null,
  lngRaw: string | null
): { lat: number; lng: number } | null {
  if (!latRaw || !lngRaw || !latRaw.trim() || !lngRaw.trim()) return null;
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  return { lat, lng };
}

/** 严格解析 EPSG:3857 Web Mercator 边界框，支持最小/最大跨度护栏防止畸形请求 */
export function parseMercatorBbox(
  value: string | null,
  opts?: { minSpanMeters?: number; maxSpanMeters?: number }
): [number, number, number, number] | null {
  if (!value || value.length > 160) return null;
  const parts = value.split(',');
  if (parts.length !== 4 || parts.some((p) => !p.trim())) return null;
  const coords = parts.map(Number);
  if (!coords.every(Number.isFinite)) return null;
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
  const spanX = east - west;
  const spanY = north - south;
  if (opts?.minSpanMeters !== undefined && (spanX < opts.minSpanMeters || spanY < opts.minSpanMeters)) {
    return null;
  }
  if (opts?.maxSpanMeters !== undefined && (spanX > opts.maxSpanMeters || spanY > opts.maxSpanMeters)) {
    return null;
  }
  return [west, south, east, north];
}

/** 严格解析并钳制整数尺寸参数（空值回退默认值，非法非数字显式返回 null 或由调用方兜底） */
export function parseClampedIntParam(
  value: string | null,
  fallback: number,
  min: number,
  max: number
): number | null {
  if (value === null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.max(min, Math.min(max, Math.round(n)));
}
