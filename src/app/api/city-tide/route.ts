/**
 * [INPUT]: 接收城市 slug 与代表时段；依赖 @/lib/apiGuard（限流与边缘缓存），读取 TransitLab 的 MTA 镜像、TfL BUSTO/GLA TfL Bus Stops 坐标与 IDFM Lambert-93 数据
 * [OUTPUT]: 返回标准 GeoJSON FeatureCollection，点属性包含客流值、归一强度、时段与来源元数据
 * [POS]: 城市潮汐数据适配器；将纽约、伦敦与巴黎的站点客流转换为地图专题可消费的统一点要素并施加限流与边缘缓存
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import {
  buildEdgeCacheHeaders,
  buildRateLimitHeaders,
  createRateLimitedResponse,
  EDGE_CACHE_POLICIES,
  resolveClientIp,
  SlidingWindowRateLimiter,
} from '@/lib/apiGuard';
import type { CityTidePeriod } from '@/lib/thematic/types';
import londonTideStops from '@/lib/thematic/londonTideData.json';
import { parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';

export const runtime = 'nodejs';

const rateLimiter = new SlidingWindowRateLimiter(90, 60_000);

interface TideProperties {
  name: string;
  count: number;
  intensity: number;
  unit: string;
  period: CityTidePeriod;
  source: string;
  window: string;
}

interface TideFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: TideProperties;
}

interface TideCollection {
  type: 'FeatureCollection';
  features: TideFeature[];
  attribution: string;
}

const EMPTY: TideFeature[] = [];
const CITY_SLUGS = new Set(['newyork', 'london', 'paris']);
const PERIODS = new Set<CityTidePeriod>(['weekday-am', 'weekday-pm', 'weekend']);
let newYorkFeaturesPromise: Promise<Record<CityTidePeriod, TideFeature[]>> | null = null;
let newYorkFeaturesCachedAt = 0;

export async function GET(request: Request) {
  const rl = rateLimiter.check(resolveClientIp(request));
  if (!rl.allowed) return createRateLimitedResponse(rl);
  const rlHeaders = buildRateLimitHeaders(rl);

  const { searchParams } = new URL(request.url);
  const city = searchParams.get('city') ?? '';
  const period = searchParams.get('period') as CityTidePeriod | null;

  if (!CITY_SLUGS.has(city) || !period || !PERIODS.has(period)) {
    return Response.json(
      { error: 'Unsupported city or period.' },
      { status: 400, headers: { 'Cache-Control': 'no-store', ...rlHeaders } }
    );
  }

  try {
    if (city === 'newyork') {
      const features = await getNewYorkFeatures(period);
      return geoJsonResponse(features, 'MTA · NY Open Data · TransitLab mirror', rlHeaders);
    }
    if (city === 'paris') {
      const features = await getParisFeatures(period);
      return geoJsonResponse(features, 'Île-de-France Mobilités', rlHeaders);
    }
    const features = await getLondonFeatures(period);
    return geoJsonResponse(
      features,
      'TfL BUSTO · Greater London Authority TfL Bus Stops',
      rlHeaders
    );
  } catch (error) {
    console.error(`[city-tide:${city}]`, error);
    const attribution = city === 'paris'
      ? 'Île-de-France Mobilités · source unavailable'
      : city === 'london'
        ? 'TfL BUSTO · source unavailable'
        : 'MTA · source unavailable';
    return geoJsonResponse(EMPTY, attribution, rlHeaders);
  }
}

function geoJsonResponse(
  features: TideFeature[],
  attribution: string,
  rlHeaders: Record<string, string>
) {
  const body: TideCollection = {
    type: 'FeatureCollection',
    features,
    attribution,
  };
  return Response.json(body, {
    headers: buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.cityTide, rlHeaders),
  });
}

async function getNewYorkFeatures(period: CityTidePeriod): Promise<TideFeature[]> {
  if (!newYorkFeaturesPromise || Date.now() - newYorkFeaturesCachedAt > 6 * 60 * 60 * 1000) {
    newYorkFeaturesPromise = buildNewYorkPeriodFeatures();
  }
  const pending = newYorkFeaturesPromise;
  try {
    const features = await pending;
    newYorkFeaturesCachedAt = Date.now();
    return features[period];
  } catch (error) {
    if (newYorkFeaturesPromise === pending) newYorkFeaturesPromise = null;
    throw error;
  }
}

interface NyRidershipRow {
  transit_timestamp: Date;
  transit_mode: string;
  station_complex_id: string;
  station_complex: string;
  latitude: number;
  longitude: number;
  ridership: number | bigint;
}

interface DailyStationCount {
  date: string;
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  count: number;
}

async function buildNewYorkPeriodFeatures(): Promise<Record<CityTidePeriod, TideFeature[]>> {
  const dailyCounts: Record<CityTidePeriod, Map<string, DailyStationCount>> = {
    'weekday-am': new Map(),
    'weekday-pm': new Map(),
    weekend: new Map(),
  };
  let latestDate = '';
  let loadedMonths = 0;
  const now = new Date();

  for (let monthOffset = 0; monthOffset < 4 && loadedMonths < 2; monthOffset += 1) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthOffset, 1));
    const year = month.getUTCFullYear();
    const monthNumber = String(month.getUTCMonth() + 1).padStart(2, '0');
    const monthLabel = `${year}-${monthNumber}`;
    const url = `https://data.transitlab.nyc/v1/subway_hourly_ridership/year=${year}/month=${monthNumber}/${monthLabel}.parquet`;
    let response: Response;
    try {
      response = await fetchWithRetry(url);
    } catch (error) {
      throw new Error(`TransitLab monthly request failed for ${monthLabel}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    if (response.status === 404) continue;
    if (!response.ok) throw new Error(`TransitLab monthly file returned ${response.status}`);
    const buffer = await response.arrayBuffer();
    const file = {
      byteLength: buffer.byteLength,
      slice: (start: number, end?: number) => buffer.slice(start, end),
    };
    const rows = await parquetReadObjects({
      file,
      compressors,
      columns: ['transit_timestamp', 'transit_mode', 'station_complex_id', 'station_complex', 'latitude', 'longitude', 'ridership'],
      rowFormat: 'object',
      filter: { transit_mode: { $eq: 'subway' } },
    }) as NyRidershipRow[];
    loadedMonths += 1;

    for (const row of rows) {
      const timestamp = row.transit_timestamp;
      const date = `${timestamp.getUTCFullYear()}-${String(timestamp.getUTCMonth() + 1).padStart(2, '0')}-${String(timestamp.getUTCDate()).padStart(2, '0')}`;
      if (date > latestDate) latestDate = date;
      const day = timestamp.getUTCDay();
      const hour = timestamp.getUTCHours();
      const count = Number(row.ridership);
      if (!Number.isFinite(count) || count <= 0) continue;
      const candidatePeriods: CityTidePeriod[] = [];
      if (day >= 1 && day <= 5 && hour >= 7 && hour <= 9) candidatePeriods.push('weekday-am');
      if (day >= 1 && day <= 5 && hour >= 16 && hour <= 18) candidatePeriods.push('weekday-pm');
      if (day === 0 || day === 6) candidatePeriods.push('weekend');
      for (const candidate of candidatePeriods) {
        const key = `${date}|${row.station_complex_id}`;
        const previous = dailyCounts[candidate].get(key);
        dailyCounts[candidate].set(key, {
          date,
          id: row.station_complex_id,
          name: row.station_complex,
          latitude: row.latitude,
          longitude: row.longitude,
          count: (previous?.count ?? 0) + count,
        });
      }
    }
  }
  if (loadedMonths === 0 || !latestDate) throw new Error('No recent MTA ridership month is available');

  const firstDate = new Date(`${latestDate}T00:00:00Z`);
  firstDate.setUTCDate(firstDate.getUTCDate() - 34);
  const startDate = firstDate.toISOString().slice(0, 10);
  const windows: Record<CityTidePeriod, string> = {
    'weekday-am': `${startDate}–${latestDate} · weekdays 07:00–10:00`,
    'weekday-pm': `${startDate}–${latestDate} · weekdays 16:00–19:00`,
    weekend: `${startDate}–${latestDate} · Saturday and Sunday`,
  };
  const result = {} as Record<CityTidePeriod, TideFeature[]>;
  for (const period of PERIODS) {
    const rows = [...dailyCounts[period].values()].filter((row) => row.date >= startDate && row.date <= latestDate);
    const stationCounts = new Map<string, DailyStationCount>();
    for (const row of rows) {
      const previous = stationCounts.get(row.id);
      stationCounts.set(row.id, { ...row, count: (previous?.count ?? 0) + row.count });
    }
    const stations = [...stationCounts.values()];
    const maxCount = Math.max(...stations.map((row) => row.count), 1);
    result[period] = stations.map((row) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [row.longitude, row.latitude] },
      properties: {
        name: row.name,
        count: row.count,
        intensity: Math.sqrt(row.count / maxCount),
        unit: 'entries',
        period,
        source: 'MTA Subway Hourly Ridership · TransitLab monthly mirror',
        window: windows[period],
      },
    }));
  }
  return result;
}

async function fetchWithRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    try {
      const response = await fetch(input, init);
      if (response.status < 500 || attempt === 6) return response;
      lastError = new Error(`TransitLab returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error('TransitLab request failed');
}

interface OpenDataRecord {
  fields?: Record<string, string | number | undefined>;
  [key: string]: string | number | Record<string, string | number | undefined> | undefined;
}

interface OpenDataResponse {
  results?: OpenDataRecord[];
}

async function getParisFeatures(period: CityTidePeriod): Promise<TideFeature[]> {
  const peakHours = period === 'weekday-am'
    ? ['7H-8H', '8H-9H', '9H-10H']
    : period === 'weekday-pm'
      ? ['16H-17H', '17H-18H', '18H-19H']
      : undefined;
  const dayTypeFilter = period === 'weekend'
    ? "cat_jour IN ('SAHV', 'SAVS', 'DIJFP')"
    : "cat_jour='JOHV'";
  const where = peakHours
    ? `${dayTypeFilter} AND trnc_horr_60 IN (${peakHours.map((hour) => `'${hour}'`).join(',')})`
    : dayTypeFilter;
  const [profileData, stopData] = await Promise.all([
    fetchLatestParisProfileRecords(where),
    fetchOpenDataRecords('zones-de-correspondance'),
  ]);

  const locations = new Map<string, { name: string; coordinates: [number, number] }>();
  for (const record of stopData.results ?? []) {
    const fields = record.fields ?? record as Record<string, string | number | undefined>;
    const id = String(fields.zdcid ?? '');
    const x = Number(fields.zdcxepsg2154);
    const y = Number(fields.zdcyepsg2154);
    if (!id || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    locations.set(id, {
      name: String(fields.zdcname ?? ''),
      coordinates: lambert93ToWgs84(x, y),
    });
  }

  const stationTotals = new Map<string, {
    name: string;
    coordinates: [number, number];
    count: number;
    dayTypes: Set<string>;
  }>();
  for (const record of profileData.results ?? []) {
    const fields = record.fields ?? record as Record<string, string | number | undefined>;
    const id = String(fields.id_zdc ?? '');
    const location = locations.get(id);
    const value = Number(fields.pourcentage_validations);
    if (!location || !Number.isFinite(value) || value <= 0) continue;
    const dayType = String(fields.cat_jour ?? '');
    const previous = stationTotals.get(id);
    stationTotals.set(id, {
      ...location,
      count: (previous?.count ?? 0) + value,
      dayTypes: new Set([...(previous?.dayTypes ?? []), dayType]),
    });
  }
  const rows = [...stationTotals.values()].map((row) => ({
    ...row,
    count: row.count / Math.max(row.dayTypes.size, 1),
  }));
  const maxCount = Math.max(...rows.map((row) => row.count), 1);
  const window = period === 'weekday-am'
    ? 'Typical school-term weekday · 07:00–10:00'
    : period === 'weekday-pm'
      ? 'Typical school-term weekday · 16:00–19:00'
      : 'Typical Saturday, Sunday or public holiday · full day';

  return rows.map((row) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: row.coordinates },
    properties: {
      name: row.name,
      count: row.count,
      intensity: Math.sqrt(row.count / maxCount),
      unit: 'share of daily validations (%)',
      period,
      source: 'Île-de-France Mobilités · hourly validation profiles',
      window,
    },
  }));
}

interface LondonTideStop {
  code: string;
  name: string;
  coordinates: [number, number];
  weekdayAm: number;
  weekdayPm: number;
  weekend: number;
}

async function getLondonFeatures(period: CityTidePeriod): Promise<TideFeature[]> {
  const rows = londonTideStops as LondonTideStop[];
  const countForPeriod = (row: LondonTideStop) => period === 'weekday-am'
    ? row.weekdayAm
    : period === 'weekday-pm'
      ? row.weekdayPm
      : row.weekend;
  const maxCount = Math.max(...rows.map(countForPeriod), 1);
  const window = period === 'weekday-am'
    ? 'Typical weekday AM peak · 07:00–10:00 · 2023–24 autumn sample'
    : period === 'weekday-pm'
      ? 'Typical weekday PM peak · 16:00–19:00 · 2023–24 autumn sample'
      : 'Typical Saturday and Sunday midday · 10:00–19:00 · 2023–24 autumn sample';
  return rows.map((row) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: row.coordinates },
    properties: {
      name: row.name,
      count: countForPeriod(row),
      intensity: Math.sqrt(countForPeriod(row) / maxCount),
      unit: 'boardings at route-stop peak hour',
      period,
      source: 'TfL BUSTO · 2023–24 maximum-demand-hour summary',
      window,
    },
  }));
}

async function fetchOpenDataRecords(dataset: string, where?: string): Promise<OpenDataResponse> {
  const query = where ? `?where=${encodeURIComponent(where)}` : '';
  const url = `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/${dataset}/exports/json${query}`;
  const response = await fetchWithRetry(url, {
    next: { revalidate: 86400 },
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Île-de-France Mobilités returned ${response.status} for ${dataset}`);
  const records = await response.json() as OpenDataRecord[];
  return { results: records };
}

async function fetchLatestParisProfileRecords(where: string): Promise<OpenDataResponse> {
  const quarterNames = ['1er-trimestre', '2eme-trimestre', '3eme-trimestre', '4eme-trimestre'];
  const base = 'https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets';
  const metadata = await Promise.all(quarterNames.map(async (quarterName) => {
    const dataset = `validations-reseau-ferre-profils-horaires-par-jour-type-${quarterName}`;
    try {
      const response = await fetchWithRetry(`${base}/${dataset}`, {
        next: { revalidate: 86400 },
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return null;
      const body = await response.json() as {
        metas?: { default?: { data_processed?: string } };
      };
      const updatedAt = body.metas?.default?.data_processed;
      return updatedAt ? { dataset, updatedAt } : null;
    } catch {
      return null;
    }
  }));
  const latest = metadata
    .filter((entry): entry is { dataset: string; updatedAt: string } => entry !== null)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0];
  if (!latest) throw new Error('No Île-de-France Mobilités quarterly validation profile is available');
  return fetchOpenDataRecords(latest.dataset, where);
}

/** Convert the Île-de-France Lambert-93 station centroid to WGS84. */
function lambert93ToWgs84(x: number, y: number): [number, number] {
  const e = 0.0818191910428158;
  const n = 0.725607765053267;
  const c = 11754255.426096;
  const xs = 700000;
  const ys = 12655612.049876;
  const lon0 = (3 * Math.PI) / 180;
  const dx = x - xs;
  const dy = ys - y;
  const r = Math.sign(n) * Math.hypot(dx, dy);
  const gamma = Math.atan2(dx, dy);
  const lon = lon0 + gamma / n;
  const isometricLatitude = Math.log(c / r) / n;
  let lat = 2 * Math.atan(Math.exp(isometricLatitude)) - Math.PI / 2;
  for (let iteration = 0; iteration < 8; iteration += 1) {
    const sinLat = Math.sin(lat);
    const correction = Math.pow((1 + e * sinLat) / (1 - e * sinLat), e / 2);
    lat = 2 * Math.atan(Math.exp(isometricLatitude) * correction) - Math.PI / 2;
  }
  return [(lon * 180) / Math.PI, (lat * 180) / Math.PI];
}
