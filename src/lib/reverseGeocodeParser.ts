/**
 * [INPUT]: 依赖 ./i18n/types 的 Locale 类型
 * [OUTPUT]: 对外提供 DIRECT_MUNICIPALITIES、LOCALE_FALLBACK_COPY、provider 载荷类型、名称清洗与 BigDataCloud/Nominatim 纯解析器
 * [POS]: lib 的反向地理编码纯数据与解析器层，被 app/api/reverse-geocode/route 消费并支持无头单测
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Locale } from './i18n/types';

// Direct-controlled municipalities / city-states where admin level 4 IS the city itself
// (covers Latin & localized CJK / European spellings so level-4 matching works in all 8 languages)
export const DIRECT_MUNICIPALITIES = new Set([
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

export const LOCALE_FALLBACK_COPY: Record<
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

export interface BdcAdminItem {
  name?: string;
  description?: string;
  adminLevel?: number;
  order?: number;
}

export interface BigDataCloudResponse {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
  countryName?: string;
  continent?: string;
  localityInfo?: {
    administrative?: BdcAdminItem[];
  };
}

export interface NominatimResponse {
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

export function cleanCityName(s?: string): string {
  if (!s) return '';
  return s
    .replace(/\s+(Shi|City|Municipality|Metropolis|Prefecture)$/i, '')
    .trim();
}

export function cleanRegionName(s?: string): string {
  if (!s) return '';
  return s
    .replace(
      /\s+(Sheng|Shi|Province|Autonomous Region|Municipality|Prefecture|Special Administrative Region)$/i,
      ''
    )
    .trim();
}

export function cleanDistrictName(s?: string): string {
  if (!s) return '';
  return s.replace(/\s+Qu$/i, ' District').trim();
}

export function isProvinceOrStateDescription(desc?: string): boolean {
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

export function isCityLevelDescription(desc?: string): boolean {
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

export interface ParsedGeo {
  cityName: string;
  district: string;
  region: string;
  country: string;
  adminDesc?: string;
  source: 'bigdatacloud' | 'nominatim';
}

export function parseBigDataCloud(bdc: BigDataCloudResponse): ParsedGeo | null {
  const admins = bdc.localityInfo?.administrative ?? [];
  const rawSubdiv = cleanRegionName(bdc.principalSubdivision);
  const rawCity = cleanCityName(bdc.city);
  const rawLocality = cleanDistrictName(bdc.locality);

  const cityAdminMatch = rawCity
    ? admins.find(
        (a) =>
          cleanCityName(a.name).toLowerCase() === rawCity.toLowerCase() ||
          cleanRegionName(a.name).toLowerCase() === rawCity.toLowerCase()
      )
    : undefined;

  let chosenCity = '';
  let chosenDesc = '';

  if (
    rawCity &&
    (!isProvinceOrStateDescription(cityAdminMatch?.description) ||
      DIRECT_MUNICIPALITIES.has(rawCity.toLowerCase()))
  ) {
    chosenCity = rawCity;
    chosenDesc = cityAdminMatch?.description || '';
  }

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

  if (!chosenCity && rawLocality && !/^\d+$/.test(rawLocality)) {
    chosenCity = cleanCityName(rawLocality);
  }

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

export function parseNominatim(nom: NominatimResponse): ParsedGeo | null {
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
