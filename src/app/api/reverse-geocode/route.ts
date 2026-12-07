import { NextRequest, NextResponse } from 'next/server';
import {
  buildCuratedCitySummary,
  estimateTimezoneFromLng,
  findCuratedCityByCoords,
  findCuratedCityByName,
  slugifyCityName,
  type ResolvedLocationInfo,
} from '@/lib/reverseGeocode';

const serverCache = new Map<string, ResolvedLocationInfo>();
const wikiCache = new Map<string, string>();

// Direct-controlled municipalities / city-states where admin level 4 IS the city itself
const DIRECT_MUNICIPALITIES = new Set([
  'beijing',
  'shanghai',
  'tianjin',
  'chongqing',
  'hong kong',
  'macau',
  'macao',
  'singapore',
  'tokyo',
  'seoul',
  'busan',
  'incheon',
  'daegu',
  'daejeon',
  'gwangju',
  'ulsan',
  'berlin',
  'hamburg',
  'bremen',
  'vienna',
  'moscow',
  'saint petersburg',
  'mexico city',
  'buenos aires',
  'bangkok',
  'district of columbia',
  'washington',
  'taipei',
  'new taipei',
  'kaohsiung',
  'taichung',
  'tainan',
  'taoyuan',
]);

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

async function fetchShortWikiSummary(cityName: string): Promise<string | null> {
  const key = cityName.trim().toLowerCase();
  if (!key) return null;
  if (wikiCache.has(key)) return wikiCache.get(key) || null;

  try {
    const res = await fetchWithTimeout(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cityName)}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'EveryCityMapStudio/1.0',
        },
        cache: 'force-cache',
      },
      1600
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
    const sentences = raw.match(/[^.!?]+[.!?]+/g);
    let brief = sentences ? sentences.slice(0, 2).join(' ').trim() : raw;
    if (brief.length > 195) {
      brief = `${brief.slice(0, 192).replace(/\s+\S*$/, '')}…`;
    }
    if (wikiCache.size > 300) wikiCache.clear();
    wikiCache.set(key, brief);
    return brief;
  } catch {
    return null;
  }
}

interface BdcAdminItem {
  name?: string;
  description?: string;
  adminLevel?: number;
  order?: number;
}

interface BigDataCloudResponse {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
  countryName?: string;
  continent?: string;
  localityInfo?: {
    administrative?: BdcAdminItem[];
  };
}

interface NominatimResponse {
  display_name?: string;
  name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    city_district?: string;
    suburb?: string;
    borough?: string;
    neighbourhood?: string;
    quarter?: string;
    state?: string;
    region?: string;
    province?: string;
    country?: string;
    country_code?: string;
  };
}

function cleanCityName(s?: string): string {
  if (!s) return '';
  return s
    .replace(/\s+(Shi|City|Municipality|Metropolis|Prefecture)$/i, '')
    .trim();
}

function cleanRegionName(s?: string): string {
  if (!s) return '';
  return s
    .replace(
      /\s+(Sheng|Shi|Province|Autonomous Region|Municipality|Prefecture|Special Administrative Region)$/i,
      ''
    )
    .trim();
}

function cleanDistrictName(s?: string): string {
  if (!s) return '';
  return s.replace(/\s+Qu$/i, ' District').trim();
}

function isProvinceOrStateDescription(desc?: string): boolean {
  if (!desc) return false;
  const d = desc.toLowerCase();
  if (
    /\b(municipality|prefecture-level city|capital city|city|metropolis|special administrative region)\b/.test(
      d
    )
  ) {
    return false;
  }
  return /\b(province|autonomous region|administrative region|constituent country|federal state|u\.s\. state|state of|state in|country in)\b/.test(
    d
  );
}

function isCityLevelDescription(desc?: string): boolean {
  if (!desc) return false;
  const d = desc.toLowerCase();
  if (/\b(subdistrict|neighborhood|neighbourhood|quarter|ward|borough|arrondissement|street)\b/.test(d)) {
    return false;
  }
  if (/\bdistrict of\b/.test(d) || /\bdistrict in\b/.test(d) || /^district\b/.test(d)) {
    return false;
  }
  return /\b(prefecture-level city|county-level city|municipality|capital|city|commune|town|metropolis|special administrative region)\b/.test(
    d
  );
}

interface ParsedGeo {
  cityName: string;
  district: string;
  region: string;
  country: string;
  adminDesc?: string;
  source: 'bigdatacloud' | 'nominatim';
}

function parseBigDataCloud(bdc: BigDataCloudResponse): ParsedGeo | null {
  const admins = bdc.localityInfo?.administrative ?? [];
  const rawSubdiv = cleanRegionName(bdc.principalSubdivision);
  const rawCity = cleanCityName(bdc.city);
  const rawLocality = cleanDistrictName(bdc.locality);

  // Find admin entry matching bdc.city (if any) to verify it's a city, not a province
  const cityAdminMatch = rawCity
    ? admins.find(
        (a) =>
          cleanCityName(a.name).toLowerCase() === rawCity.toLowerCase() ||
          cleanRegionName(a.name).toLowerCase() === rawCity.toLowerCase()
      )
    : undefined;

  let chosenCity = '';
  let chosenDesc = '';

  // 1. Prefer bdc.city when present and NOT a province/state (or IS a direct municipality)
  if (
    rawCity &&
    (!isProvinceOrStateDescription(cityAdminMatch?.description) ||
      DIRECT_MUNICIPALITIES.has(rawCity.toLowerCase()))
  ) {
    chosenCity = rawCity;
    chosenDesc = cityAdminMatch?.description || '';
  }

  // 2. Otherwise inspect localityInfo.administrative for the exact City/Prefecture-level city!
  if (!chosenCity) {
    // Prefer level 5 (Chinese prefecture-level city), then 6, 7, 8, then level 4 direct municipality
    const cityCandidates = admins.filter((a) => {
      const nm = cleanCityName(a.name);
      if (!nm) return false;
      const lvl = a.adminLevel ?? 99;
      if (lvl === 2 || lvl === 3) return false;
      if (lvl === 4) {
        return (
          DIRECT_MUNICIPALITIES.has(nm.toLowerCase()) ||
          isCityLevelDescription(a.description)
        );
      }
      return lvl >= 5 && lvl <= 8 && isCityLevelDescription(a.description);
    });
    // Pick the broadest true city level (e.g. level 5 prefecture-level city over level 6 county)
    cityCandidates.sort((a, b) => (a.adminLevel ?? 99) - (b.adminLevel ?? 99));
    if (cityCandidates.length > 0) {
      chosenCity = cleanCityName(cityCandidates[0].name);
      chosenDesc = cityCandidates[0].description || '';
    }
  }

  // 3. Fallback to locality (e.g. smaller towns / suburbs) BEFORE ever falling back to province
  if (!chosenCity && rawLocality && !/^\d+$/.test(rawLocality)) {
    chosenCity = cleanCityName(rawLocality);
  }

  // 4. Only if direct municipality matches subdiv
  if (!chosenCity && rawSubdiv && DIRECT_MUNICIPALITIES.has(rawSubdiv.toLowerCase())) {
    chosenCity = rawSubdiv;
  }

  if (!chosenCity) return null;

  // Clean district & region so neither duplicates chosenCity
  const cleanDistrict =
    rawLocality &&
    rawLocality.toLowerCase() !== chosenCity.toLowerCase() &&
    cleanCityName(rawLocality).toLowerCase() !== chosenCity.toLowerCase()
      ? rawLocality
      : '';
  const cleanRegion =
    rawSubdiv && rawSubdiv.toLowerCase() !== chosenCity.toLowerCase()
      ? rawSubdiv
      : '';

  return {
    cityName: chosenCity,
    district: cleanDistrict,
    region: cleanRegion,
    country: bdc.countryName || '',
    adminDesc: chosenDesc || undefined,
    source: 'bigdatacloud',
  };
}

function parseNominatim(nom: NominatimResponse): ParsedGeo | null {
  const a = nom.address ?? {};
  const rawState = cleanRegionName(a.state || a.province || a.region || '');
  const rawCityField = a.city || a.municipality || a.town || a.village || a.county || '';
  const isSubDistrict = /\b(district|ward|borough|arrondissement|qu|subdistrict)\b/i.test(
    rawCityField
  );

  let cityName = '';
  let district = '';
  let region = rawState;

  if (isSubDistrict && rawState && DIRECT_MUNICIPALITIES.has(rawState.toLowerCase())) {
    // Only promote state -> city for true direct municipalities (Beijing/Tianjin/Shanghai/Chongqing/Tokyo/etc.)
    cityName = rawState;
    district = cleanDistrictName(rawCityField);
    region = '';
  } else {
    cityName = cleanCityName(rawCityField) || cleanCityName(nom.name);
    district = cleanDistrictName(
      a.suburb || a.city_district || a.borough || a.quarter || a.neighbourhood || ''
    );
    // Avoid ever returning a non-municipality province name as cityName if a county/town exists
    if (!cityName && rawState && DIRECT_MUNICIPALITIES.has(rawState.toLowerCase())) {
      cityName = rawState;
      region = '';
    }
  }

  if (!cityName) return null;

  return {
    cityName,
    district:
      district && district.toLowerCase() !== cityName.toLowerCase() ? district : '',
    region: region && region.toLowerCase() !== cityName.toLowerCase() ? region : '',
    country: a.country || '',
    source: 'nominatim',
  };
}

export async function GET(req: NextRequest) {
  const latStr = req.nextUrl.searchParams.get('lat');
  const lngStr = req.nextUrl.searchParams.get('lng');
  const lat = Number(latStr);
  const lng = Number(lngStr);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: 'Invalid coordinates' }, { status: 400 });
  }

  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = serverCache.get(key);
  if (cached) {
    return NextResponse.json({ ...cached, lat, lng });
  }

  const curatedByCoords = findCuratedCityByCoords(lat, lng);

  // 1. Primary: BigDataCloud (fast ~250ms, exact prefecture/city level globally, zero API key!)
  let parsed: ParsedGeo | null = null;
  try {
    const bdcRes = await fetchWithTimeout(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(5)}&longitude=${lng.toFixed(5)}&localityLanguage=en`,
      { headers: { Accept: 'application/json' }, cache: 'no-store' },
      3200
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
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}&zoom=10&addressdetails=1&accept-language=en`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'EveryCityMapStudio/1.0 (https://everycitymap.com)',
          },
          cache: 'no-store',
        },
        3200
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

  // 3. Reconcile with our 65 curated cities for rich editorial city bios & accurate slugs/timezones
  const matchedCurated =
    (cityName ? findCuratedCityByName(cityName) : null) ??
    (!cityName ? curatedByCoords : null);

  let resolved: ResolvedLocationInfo;
  if (matchedCurated) {
    const cleanDist =
      district && district.toLowerCase() !== matchedCurated.name.toLowerCase()
        ? district
        : undefined;
    const cleanReg =
      region && region.toLowerCase() !== matchedCurated.name.toLowerCase()
        ? region
        : undefined;
    resolved = {
      cityName: matchedCurated.name,
      nativeName:
        matchedCurated.nativeName !== matchedCurated.name
          ? matchedCurated.nativeName
          : undefined,
      district: cleanDist,
      region: cleanReg,
      country: matchedCurated.country,
      continent: matchedCurated.continent,
      slug: matchedCurated.slug,
      timezone: matchedCurated.timezone,
      lat,
      lng,
      tagline: matchedCurated.tagline,
      summary: buildCuratedCitySummary(matchedCurated),
      source: source === 'fallback' ? 'curated' : source,
    };
  } else if (cityName) {
    const wikiBrief = await fetchShortWikiSummary(cityName);
    const adminDescCap = parsed?.adminDesc
      ? `${cityName} — ${parsed.adminDesc.charAt(0).toUpperCase()}${parsed.adminDesc.slice(1)}.`
      : '';
    const locChain = [district, region, country].filter(Boolean).join(', ');
    const fallbackSummary =
      adminDescCap ||
      (locChain
        ? `${cityName} is a city in ${locChain}. Explore its topography, waterways, urban zones, and street geometry.`
        : `Cartographic view centered on ${cityName}. Explore its urban fabric, green canopy, and street network.`);

    resolved = {
      cityName,
      district: district || undefined,
      region: region || undefined,
      country: country || 'International',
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
    resolved = {
      cityName: `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lng).toFixed(2)}°${lngDir}`,
      country: 'Ocean / Open Terrain',
      slug: `loc-${Math.round(lat * 100)}-${Math.round(lng * 100)}`,
      timezone: estimateTimezoneFromLng(lng),
      lat,
      lng,
      summary: `Geographic coordinates ${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}.`,
      source: 'fallback',
    };
  }

  if (serverCache.size > 500) {
    const oldest = serverCache.keys().next().value;
    if (oldest) serverCache.delete(oldest);
  }
  serverCache.set(key, resolved);

  return NextResponse.json(resolved);
}
