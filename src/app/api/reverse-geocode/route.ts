/**
 * [INPUT]: 依赖 next/server、@/lib/i18n 的多语言映射与 @/lib/reverseGeocode 的策展城市匹配工具
 * [OUTPUT]: 提供 GET 接口，聚合 BigDataCloud、Nominatim 与多语言 Wikipedia 摘要返回城市级地理信息
 * [POS]: app/api/reverse-geocode 路由入口，被客户端 reverseGeocodeCoords 调用并按 lang+坐标缓存
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_LOCALE,
  getLocaleOption,
  isLocale,
  type Locale,
} from '@/lib/i18n';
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
// (covers Latin & localized CJK / European spellings so level-4 matching works in all 8 languages)
const DIRECT_MUNICIPALITIES = new Set([
  'beijing',
  'pekín',
  'pékin',
  'peking',
  '北京',
  '北京市',
  '베이징',
  '베이징시',
  'shanghai',
  'shanghái',
  '上海',
  '上海市',
  '상하이',
  '상하이시',
  'tianjin',
  '天津',
  '天津市',
  '톈진',
  'chongqing',
  '重庆',
  '重庆市',
  '重慶',
  '重慶市',
  '충칭',
  'hong kong',
  '香港',
  '홍콩',
  'macau',
  'macao',
  '澳门',
  '澳門',
  '마카오',
  'singapore',
  'singapur',
  'singapour',
  '新加坡',
  'シンガポール',
  '싱가포르',
  'tokyo',
  'tokio',
  '東京',
  '東京都',
  '东京',
  '东京都',
  '도쿄',
  '도쿄도',
  'seoul',
  'seúl',
  'séoul',
  '首尔',
  '首爾',
  'ソウル',
  '서울',
  '서울특별시',
  'busan',
  '釜山',
  '부산',
  '부산광역시',
  'incheon',
  '인천',
  'daegu',
  '대구',
  'daejeon',
  '대전',
  'gwangju',
  '광주',
  'ulsan',
  '울산',
  'berlin',
  'berlín',
  '柏林',
  'ベルリン',
  '베를린',
  'hamburg',
  'hamburgo',
  'hambourg',
  '汉堡',
  '漢堡',
  'bremen',
  'brême',
  'vienna',
  'wien',
  'viena',
  'vienne',
  '维也纳',
  '維也納',
  'ウィーン',
  '빈',
  'moscow',
  'moskau',
  'moscú',
  'moscou',
  '莫斯科',
  'モスクワ',
  '모스크바',
  'saint petersburg',
  'sankt petersburg',
  'san petersburgo',
  'saint-pétersbourg',
  '圣彼得堡',
  '聖彼得堡',
  'mexico city',
  'ciudad de méxico',
  'mexiko-stadt',
  'mexico',
  '墨西哥城',
  'buenos aires',
  '布宜诺斯艾利斯',
  'bangkok',
  '曼谷',
  'バンコク',
  '방콕',
  'district of columbia',
  'washington',
  '华盛顿',
  '華盛頓',
  'taipei',
  'taipéi',
  '台北',
  '台北市',
  '臺北',
  '臺北市',
  '타이베이',
  'new taipei',
  '新北',
  '新北市',
  'kaohsiung',
  '高雄',
  '高雄市',
  'taichung',
  '台中',
  '台中市',
  '臺中',
  '臺中市',
  'tainan',
  '台南',
  '台南市',
  '臺南',
  '臺南市',
  'taoyuan',
  '桃园',
  '桃園',
  '桃園市',
]);

const LOCALE_FALLBACK_COPY: Record<
  Locale,
  {
    cityIn: (city: string, locChain: string) => string;
    cityOnly: (city: string) => string;
    ocean: string;
    coordsSummary: (coords: string) => string;
    international: string;
  }
> = {
  en: {
    cityIn: (city, loc) =>
      `${city} is a city in ${loc}. Explore its topography, waterways, urban zones, and street geometry.`,
    cityOnly: (city) =>
      `Cartographic view centered on ${city}. Explore its urban fabric, green canopy, and street network.`,
    ocean: 'Ocean / Open Terrain',
    coordsSummary: (c) => `Geographic coordinates ${c}.`,
    international: 'International',
  },
  'zh-CN': {
    cityIn: (city, loc) =>
      `${city}位于${loc}，可在此探索其地形起伏、水系格局、城市功能分区与街道肌理。`,
    cityOnly: (city) =>
      `当前地图视角聚焦于${city}，支持分层查看其城市结构、绿地生态与道路网络。`,
    ocean: '海域 / 开阔地貌',
    coordsSummary: (c) => `地理坐标：${c}。`,
    international: '国际区域',
  },
  'zh-TW': {
    cityIn: (city, loc) =>
      `${city}位於${loc}，可在此探索其地形起伏、水系格局、城市分區與街道肌理。`,
    cityOnly: (city) =>
      `目前地圖視角聚焦於${city}，支援分層檢視其城市結構、綠地生態與道路網絡。`,
    ocean: '海域 / 開闊地貌',
    coordsSummary: (c) => `地理座標：${c}。`,
    international: '國際區域',
  },
  ja: {
    cityIn: (city, loc) =>
      `${city}（${loc}）の地形・水系・都市区画・街路パターンを探索できます。`,
    cityOnly: (city) =>
      `${city}を中心とした地図ビューです。都市構造、緑地、道路網をレイヤーごとに確認できます。`,
    ocean: '海域・オープンエリア',
    coordsSummary: (c) => `地理座標：${c}`,
    international: '国際エリア',
  },
  ko: {
    cityIn: (city, loc) =>
      `${city}(${loc})의 지형, 수계, 도시 구역 및 가로망 구조를 탐색할 수 있습니다.`,
    cityOnly: (city) =>
      `${city} 중심의 지도 뷰입니다. 도시 구조, 녹지 및 도로망을 레이어별로 살펴보세요.`,
    ocean: '해역 / 개활지',
    coordsSummary: (c) => `지리 좌표: ${c}`,
    international: '국제 지역',
  },
  es: {
    cityIn: (city, loc) =>
      `${city} es una ciudad en ${loc}. Explora su topografía, cursos de agua, zonas urbanas y trazado viario.`,
    cityOnly: (city) =>
      `Vista cartográfica centrada en ${city}. Explora su tejido urbano, zonas verdes y red de calles.`,
    ocean: 'Océano / Terreno abierto',
    coordsSummary: (c) => `Coordenadas geográficas ${c}.`,
    international: 'Internacional',
  },
  de: {
    cityIn: (city, loc) =>
      `${city} liegt in ${loc}. Entdecke Topografie, Gewässer, Stadtzonen und Straßenstruktur.`,
    cityOnly: (city) =>
      `Kartenansicht zentriert auf ${city}. Entdecke Stadtgefüge, Grünflächen und Straßennetz.`,
    ocean: 'Ozean / Offenes Gelände',
    coordsSummary: (c) => `Geografische Koordinaten ${c}.`,
    international: 'International',
  },
  fr: {
    cityIn: (city, loc) =>
      `${city} se situe en ${loc}. Explorez sa topographie, ses cours d’eau, ses zones urbaines et sa trame viaire.`,
    cityOnly: (city) =>
      `Vue cartographique centrée sur ${city}. Explorez son tissu urbain, sa canopée verte et son réseau de rues.`,
    ocean: 'Océan / Terrain ouvert',
    coordsSummary: (c) => `Coordonnées géographiques ${c}.`,
    international: 'International',
  },
};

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
  if (wikiCache.has(key)) return wikiCache.get(key) || null;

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
    if (wikiCache.size > 400) wikiCache.clear();
    wikiCache.set(key, brief);
  }
  return brief;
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
    ) ||
    /(直辖市|直轄市|地级市|地級市|副省级市|副省級市|县级市|縣級市|省会|省會|首都|特別区|특별시|광역시|ciudad|stadt|ville|commune)/i.test(
      d
    )
  ) {
    return false;
  }
  return (
    /\b(province|autonomous region|administrative region|constituent country|federal state|u\.s\. state|state of|state in|country in|provincia|bundesland|région|département)\b/.test(
      d
    ) || /(省份|自治区|自治區|의 도$|레지옹|日本の地域区分|land der bundesrepublik)/i.test(d)
  );
}

function isCityLevelDescription(desc?: string): boolean {
  if (!desc) return false;
  const d = desc.toLowerCase();
  if (
    /\b(subdistrict|neighborhood|neighbourhood|quarter|ward|borough|arrondissement|street|stadtteil|stadtbezirk|quartier)\b/.test(
      d
    ) ||
    /(街道|市辖区|市轄區|区$|特別区|구$|아롱디스망)/i.test(d)
  ) {
    return false;
  }
  if (/\bdistrict of\b/.test(d) || /\bdistrict in\b/.test(d) || /^district\b/.test(d)) {
    return false;
  }
  return (
    /\b(prefecture-level city|county-level city|municipality|capital|city|commune|town|metropolis|special administrative region|ciudad|stadt|landeshauptstadt|ville|capitale)\b/.test(
      d
    ) ||
    /(直辖市|直轄市|地级市|地級市|副省级市|副省級市|县级市|縣級市|省会|省會|首都|都市|특별시|광역시|수도)/i.test(
      d
    )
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
    cityCandidates.sort((a, b) => (a.adminLevel ?? 99) - (b.adminLevel ?? 99));
    if (cityCandidates.length > 0) {
      chosenCity = cleanCityName(cityCandidates[0].name);
      chosenDesc = cityCandidates[0].description || '';
    }
  }

  // 3. Fallback to locality BEFORE ever falling back to province
  if (!chosenCity && rawLocality && !/^\d+$/.test(rawLocality)) {
    chosenCity = cleanCityName(rawLocality);
  }

  // 4. Only if direct municipality matches subdiv
  if (!chosenCity && rawSubdiv && DIRECT_MUNICIPALITIES.has(rawSubdiv.toLowerCase())) {
    chosenCity = rawSubdiv;
  }

  if (!chosenCity) return null;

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
  const isSubDistrict =
    /\b(district|ward|borough|arrondissement|qu|subdistrict)\b/i.test(rawCityField) ||
    /(区|區|구)$/.test(rawCityField);

  let cityName = '';
  let district = '';
  let region = rawState;

  if (isSubDistrict && rawState && DIRECT_MUNICIPALITIES.has(rawState.toLowerCase())) {
    cityName = rawState;
    district = cleanDistrictName(rawCityField);
    region = '';
  } else if (isSubDistrict && nom.display_name) {
    // Nominatim sometimes puts a district (e.g. "拱墅区" / "Xihu District") into address.city
    // while keeping the true prefecture city ("杭州市" / "Hangzhou") right after it in display_name!
    const parts = nom.display_name
      .split(/,\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const idx = parts.findIndex(
      (p) => p.toLowerCase() === rawCityField.trim().toLowerCase()
    );
    const nextSeg = idx >= 0 && idx + 1 < parts.length ? parts[idx + 1] : '';
    const isNextStateOrCountry =
      !nextSeg ||
      cleanRegionName(nextSeg).toLowerCase() === rawState.toLowerCase() ||
      nextSeg.toLowerCase() === (a.country || '').toLowerCase() ||
      /^\d+$/.test(nextSeg);
    if (!isNextStateOrCountry) {
      cityName = cleanCityName(nextSeg);
      district = cleanDistrictName(rawCityField);
    } else {
      cityName = cleanCityName(rawCityField) || cleanCityName(nom.name);
      district = cleanDistrictName(
        a.suburb || a.city_district || a.borough || a.quarter || a.neighbourhood || ''
      );
    }
  } else {
    cityName = cleanCityName(rawCityField) || cleanCityName(nom.name);
    district = cleanDistrictName(
      a.suburb || a.city_district || a.borough || a.quarter || a.neighbourhood || ''
    );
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
  const langParam = req.nextUrl.searchParams.get('lang');
  const locale: Locale = isLocale(langParam) ? langParam : DEFAULT_LOCALE;
  const opt = getLocaleOption(locale);
  const copy = LOCALE_FALLBACK_COPY[locale];

  const lat = Number(latStr);
  const lng = Number(lngStr);

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: 'Invalid coordinates' }, { status: 400 });
  }

  const key = `${locale}:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = serverCache.get(key);
  if (cached) {
    return NextResponse.json({ ...cached, lat, lng });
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

  if (serverCache.size > 600) {
    const oldest = serverCache.keys().next().value;
    if (oldest) serverCache.delete(oldest);
  }
  serverCache.set(key, resolved);

  return NextResponse.json(resolved);
}
