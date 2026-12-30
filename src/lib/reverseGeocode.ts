/**
 * [INPUT]: 依赖 ./cities 的 CURATED_CITIES、./i18n/types 的 Locale 与 ./types 的 City
 * [OUTPUT]: 提供 ResolvedLocationInfo、haversineKm、slugifyCityName、策展城市匹配与客户端 reverseGeocodeCoords
 * [POS]: lib 的反向地理编码与坐标工具层，串联 /api/reverse-geocode 与离线策展城市回退逻辑
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { CURATED_CITIES } from './cities';
import type { Locale } from './i18n/types';
import type { City } from './types';

export interface ResolvedLocationInfo {
  cityName: string;
  nativeName?: string;
  district?: string;
  region?: string;
  country: string;
  continent?: string;
  slug: string;
  timezone: string;
  lat: number;
  lng: number;
  tagline?: string;
  summary: string;
  source: 'curated' | 'nominatim' | 'bigdatacloud' | 'fallback';
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function slugifyCityName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'custom-city';
}

export function estimateTimezoneFromLng(lng: number): string {
  const offset = Math.round(lng / 15);
  if (offset === 0) return 'UTC';
  // Etc/GMT signs are inverted per IANA standard
  return offset > 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${Math.abs(offset)}`;
}

/**
 * Matches a coordinate against our 65 curated cities by bounding box or <= 28 km radius.
 */
export function findCuratedCityByCoords(lat: number, lng: number): City | null {
  let best: City | null = null;
  let bestDist = Infinity;

  for (const c of CURATED_CITIES) {
    const [w, s, e, n] = c.bbox;
    const inBbox = lng >= w && lng <= e && lat >= s && lat <= n;
    const dist = haversineKm(lat, lng, c.lat, c.lng);
    if (inBbox || dist <= 28) {
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
  }
  return best;
}

export function findCuratedCityByName(name: string): City | null {
  const target = name.trim().toLowerCase();
  if (!target) return null;
  for (const c of CURATED_CITIES) {
    if (
      c.name.toLowerCase() === target ||
      c.nativeName.toLowerCase() === target ||
      c.slug === target
    ) {
      return c;
    }
  }
  return null;
}

export function buildCuratedCitySummary(city: City): string {
  if (city.editorialNote) return city.editorialNote;
  if (city.characteristics?.primaryForm?.[1]) {
    return `${city.tagline} — ${city.characteristics.primaryForm[1]}`;
  }
  return `${city.name} (${city.country}) · ${city.tagline}.`;
}

const clientCache = new Map<string, ResolvedLocationInfo>();

function cacheKey(lat: number, lng: number, lang: Locale): string {
  return `${lang}:${lat.toFixed(3)},${lng.toFixed(3)}`;
}

/**
 * Client-side reverse geocoder calling our zero-API-key `/api/reverse-geocode` endpoint,
 * with instant curated fallback if network fails.
 */
export async function reverseGeocodeCoords(
  lat: number,
  lng: number,
  options?: { lang?: Locale; signal?: AbortSignal } | AbortSignal
): Promise<ResolvedLocationInfo> {
  const signal =
    options && 'aborted' in options ? options : options?.signal;
  const lang: Locale =
    options && !('aborted' in options) && options.lang ? options.lang : 'en';

  const key = cacheKey(lat, lng, lang);
  const hit = clientCache.get(key);
  if (hit) {
    return { ...hit, lat, lng };
  }

  try {
    const res = await fetch(
      `/api/reverse-geocode?lat=${encodeURIComponent(lat.toFixed(5))}&lng=${encodeURIComponent(lng.toFixed(5))}&lang=${encodeURIComponent(lang)}`,
      { signal }
    );
    if (res.ok) {
      const data = (await res.json()) as ResolvedLocationInfo;
      if (data && data.cityName) {
        if (clientCache.size > 240) {
          const firstKey = clientCache.keys().next().value;
          if (firstKey) clientCache.delete(firstKey);
        }
        clientCache.set(key, data);
        return { ...data, lat, lng };
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw err;
    }
  }

  // Graceful offline fallback using curated cities or coordinates
  const curated = findCuratedCityByCoords(lat, lng);
  if (curated) {
    const info: ResolvedLocationInfo = {
      cityName: curated.name,
      nativeName: curated.nativeName !== curated.name ? curated.nativeName : undefined,
      country: curated.country,
      continent: curated.continent,
      slug: curated.slug,
      timezone: curated.timezone,
      lat,
      lng,
      tagline: curated.tagline,
      summary: buildCuratedCitySummary(curated),
      source: 'curated',
    };
    clientCache.set(key, info);
    return info;
  }

  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return {
    cityName: `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lng).toFixed(2)}°${lngDir}`,
    country: 'Earth',
    slug: `loc-${Math.round(lat * 100)}-${Math.round(lng * 100)}`,
    timezone: estimateTimezoneFromLng(lng),
    lat,
    lng,
    summary: `Selected coordinates at ${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}.`,
    source: 'fallback',
  };
}
