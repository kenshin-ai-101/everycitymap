/**
 * [INPUT]: 依赖 next/server、@/lib/apiGuard（边缘缓存/滑动窗口限流/LRU+TTL 缓存/严格坐标校验）、@/lib/i18n/runtime、@/lib/reverseGeocode 与 @/lib/reverseGeocodeParser
 * [OUTPUT]: 提供 GET 接口，聚合 BigDataCloud、Nominatim 与多语言 Wikipedia 摘要返回城市级地理信息
 * [POS]: app/api/reverse-geocode 路由入口，被客户端 reverseGeocodeCoords 调用并施加边缘缓存与 IP 限流
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  BoundedTtlCache,
  buildEdgeCacheHeaders,
  buildRateLimitHeaders,
  createRateLimitedResponse,
  EDGE_CACHE_POLICIES,
  parseCoordinatesParam,
  resolveClientIp,
  SlidingWindowRateLimiter,
} from '@/lib/apiGuard';
import {
  DEFAULT_LOCALE,
  getLocaleOption,
  isLocale,
  type Locale,
} from '@/lib/i18n/runtime';
import {
  buildCuratedCitySummary,
  estimateTimezoneFromLng,
  findCuratedCityByCoords,
  findCuratedCityByName,
  slugifyCityName,
  type ResolvedLocationInfo,
} from '@/lib/reverseGeocode';
import {
  LOCALE_FALLBACK_COPY,
  parseBigDataCloud,
  parseNominatim,
  type BigDataCloudResponse,
  type NominatimResponse,
  type ParsedGeo,
} from '@/lib/reverseGeocodeParser';

const serverCache = new BoundedTtlCache<ResolvedLocationInfo>(1000, 12 * 60 * 60 * 1000);
const wikiCache = new BoundedTtlCache<string>(600, 24 * 60 * 60 * 1000);
const rateLimiter = new SlidingWindowRateLimiter(60, 60_000);

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchShortWikiSummary(
  cityName: string,
  locale: Locale
): Promise<string | null> {
  const trimmed = cityName.trim();
  if (!trimmed) return null;
  const opt = getLocaleOption(locale);
  const key = `${locale}:${trimmed.toLowerCase()}`;
  const cachedWiki = wikiCache.get(key);
  if (cachedWiki) return cachedWiki;

  const isCjk =
    locale === 'zh-CN' ||
    locale === 'zh-TW' ||
    locale === 'ja' ||
    locale === 'ko';

  const queryWiki = async (
    wikiSubdomain: string,
    title: string,
    acceptLang?: string
  ): Promise<string | null> => {
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'User-Agent': 'EveryCityMapStudio/1.0',
      };
      if (acceptLang) {
        headers['Accept-Language'] = acceptLang;
      }
      const res = await fetchWithTimeout(
        `https://${wikiSubdomain}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
        {
          headers,
          cache: 'force-cache',
        },
        1700
      );
      if (!res.ok) return null;
      const json = (await res.json()) as {
        type?: string;
        extract?: string;
        description?: string;
      };
      if (json.type === 'disambiguation') return null;
      const raw = (json.extract || json.description || '').trim();
      if (!raw) return null;

      const sentences = raw.match(/[^.!?。！？]+[.!?。！？]+/g);
      let brief = sentences
        ? sentences.slice(0, 2).join(isCjk ? '' : ' ').trim()
        : raw;
      const maxLen = isCjk ? 135 : 195;
      if (brief.length > maxLen) {
        brief = isCjk
          ? `${brief.slice(0, maxLen - 1)}…`
          : `${brief.slice(0, maxLen - 3).replace(/\s+\S*$/, '')}…`;
      }
      return brief;
    } catch {
      return null;
    }
  };

  let brief = await queryWiki(opt.wikiLang, trimmed, opt.htmlLang);
  // If Chinese/Japanese city ends in 市/都/府 (e.g. 杭州市 -> 杭州), retry without suffix if 404
  if (!brief && /[市都]$/.test(trimmed) && trimmed.length >= 3) {
    brief = await queryWiki(opt.wikiLang, trimmed.slice(0, -1), opt.htmlLang);
  }
  if (brief) {
    wikiCache.set(key, brief);
  }
  return brief;
}

export async function GET(req: NextRequest) {
  const rl = rateLimiter.check(resolveClientIp(req));
  if (!rl.allowed) return createRateLimitedResponse(rl);
  const rlHeaders = buildRateLimitHeaders(rl);

  const coords = parseCoordinatesParam(
    req.nextUrl.searchParams.get('lat'),
    req.nextUrl.searchParams.get('lng')
  );
  if (!coords) {
    return NextResponse.json(
      { error: 'Invalid coordinates' },
      { status: 400, headers: { 'Cache-Control': 'no-store', ...rlHeaders } }
    );
  }

  const { lat, lng } = coords;
  const langParam = req.nextUrl.searchParams.get('lang');
  const locale: Locale = isLocale(langParam) ? langParam : DEFAULT_LOCALE;
  const opt = getLocaleOption(locale);
  const copy = LOCALE_FALLBACK_COPY[locale];
  const responseHeaders = buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.reverseGeocode, rlHeaders);

  const key = `${locale}:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = serverCache.get(key);
  if (cached) {
    return NextResponse.json({ ...cached, lat, lng }, { headers: responseHeaders });
  }

  const curatedByCoords = findCuratedCityByCoords(lat, lng);

  // 1. Primary: BigDataCloud (fast ~250ms warm / ~3.2s cold TLS, exact prefecture/city level globally in all 8 languages!)
  let parsed: ParsedGeo | null = null;
  try {
    const bdcRes = await fetchWithTimeout(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(5)}&longitude=${lng.toFixed(5)}&localityLanguage=${encodeURIComponent(opt.bdcLang)}`,
      { headers: { Accept: 'application/json' }, cache: 'no-store' },
      5200
    );
    if (bdcRes.ok) {
      const bdc = (await bdcRes.json()) as BigDataCloudResponse;
      parsed = parseBigDataCloud(bdc);
    }
  } catch {
    // fall through to Nominatim
  }

  // 2. Fallback: OpenStreetMap Nominatim if BigDataCloud failed or had no city match
  if (!parsed) {
    try {
      const nomRes = await fetchWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}&zoom=10&addressdetails=1&accept-language=${encodeURIComponent(opt.nominatimLang)}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'EveryCityMapStudio/1.0 (https://everycitymap.com)',
          },
          cache: 'no-store',
        },
        4500
      );
      if (nomRes.ok) {
        const nom = (await nomRes.json()) as NominatimResponse;
        parsed = parseNominatim(nom);
      }
    } catch {
      // fall through
    }
  }

  const cityName = parsed?.cityName || '';
  const district = parsed?.district || '';
  const region = parsed?.region || '';
  const country = parsed?.country || '';
  const source: ResolvedLocationInfo['source'] = parsed?.source ?? 'fallback';

  // 3. Reconcile with our 65 curated cities for slugs/timezones & rich editorial bios
  //    (Never overwrite a distinct resolved suburb/city like Versailles with a nearby curated metro!)
  const matchedCurated =
    (cityName ? findCuratedCityByName(cityName) : null) ??
    (cityName && /[市都]$/.test(cityName)
      ? findCuratedCityByName(cityName.slice(0, -1))
      : null) ??
    (!cityName ? curatedByCoords : null);

  let resolved: ResolvedLocationInfo;
  if (matchedCurated) {
    const useLocalized = locale !== 'en' && Boolean(cityName);
    const displayCity = useLocalized ? cityName : matchedCurated.name;
    const displayCountry =
      useLocalized && country ? country : matchedCurated.country;
    const secondaryName = useLocalized
      ? matchedCurated.name.toLowerCase() !== displayCity.toLowerCase()
        ? matchedCurated.name
        : undefined
      : matchedCurated.nativeName !== matchedCurated.name
        ? matchedCurated.nativeName
        : undefined;

    const cleanDist =
      district && district.toLowerCase() !== displayCity.toLowerCase()
        ? district
        : undefined;
    const cleanReg =
      region && region.toLowerCase() !== displayCity.toLowerCase()
        ? region
        : undefined;

    let summary = buildCuratedCitySummary(matchedCurated);
    if (useLocalized) {
      const wikiBrief = await fetchShortWikiSummary(displayCity, locale);
      if (wikiBrief) {
        summary = wikiBrief;
      } else if (parsed?.adminDesc) {
        summary = `${displayCity} — ${parsed.adminDesc}`;
      }
    }

    resolved = {
      cityName: displayCity,
      nativeName: secondaryName,
      district: cleanDist,
      region: cleanReg,
      country: displayCountry,
      continent: matchedCurated.continent,
      slug: matchedCurated.slug,
      timezone: matchedCurated.timezone,
      lat,
      lng,
      tagline: locale === 'en' ? matchedCurated.tagline : undefined,
      summary,
      source: source === 'fallback' ? 'curated' : source,
    };
  } else if (cityName) {
    const wikiBrief = await fetchShortWikiSummary(cityName, locale);
    const adminDescCap = parsed?.adminDesc
      ? `${cityName} — ${parsed.adminDesc.charAt(0).toUpperCase()}${parsed.adminDesc.slice(1)}`
      : '';
    const locChain = [district, region, country].filter(Boolean).join(
      locale === 'zh-CN' || locale === 'zh-TW' || locale === 'ja' ? ' · ' : ', '
    );
    const fallbackSummary =
      adminDescCap || (locChain ? copy.cityIn(cityName, locChain) : copy.cityOnly(cityName));

    resolved = {
      cityName,
      district: district || undefined,
      region: region || undefined,
      country: country || copy.international,
      slug: slugifyCityName(cityName),
      timezone: estimateTimezoneFromLng(lng),
      lat,
      lng,
      summary: wikiBrief || fallbackSummary,
      source,
    };
  } else {
    const latDir = lat >= 0 ? 'N' : 'S';
    const lngDir = lng >= 0 ? 'E' : 'W';
    const coordsLabel = `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
    resolved = {
      cityName: `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lng).toFixed(2)}°${lngDir}`,
      country: copy.ocean,
      slug: `loc-${Math.round(lat * 100)}-${Math.round(lng * 100)}`,
      timezone: estimateTimezoneFromLng(lng),
      lat,
      lng,
      summary: copy.coordsSummary(coordsLabel),
      source: 'fallback',
    };
  }

  serverCache.set(key, resolved);

  return NextResponse.json(resolved, { headers: responseHeaders });
}
