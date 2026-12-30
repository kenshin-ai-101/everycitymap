/**
 * [INPUT]: 依赖 ./sources.json 的合规数据源注册表与 ./types 的 BBox/PlateMaskShape
 * [OUTPUT]: 对外提供 DATA_SOURCES、getLicensedSource、HISTORICAL_PLACES、getHistoricalPlace、projectGeoToPlateLocal 及历史策展与 3D 空间故事类型
 * [POS]: lib 的 P3 历史地图策展试点与 3D 空间故事单一数据源，所有来源须在 sources.json 中登记且具备商用授权
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import sourcesRegistry from './sources.json' with { type: 'json' };
import type { BBox, PlateMaskShape } from './types';

export interface LicensedDataSource {
  id: string;
  name: string;
  license: string;
  commercialAllowed: boolean;
  attribution: string;
  homepage: string;
}

export const DATA_SOURCES: LicensedDataSource[] = sourcesRegistry.sources as LicensedDataSource[];

const SOURCE_MAP = new Map<string, LicensedDataSource>(
  DATA_SOURCES.map((s) => [s.id, s])
);

export function getLicensedSource(sourceId: string): LicensedDataSource | undefined {
  return SOURCE_MAP.get(sourceId);
}

export interface HistoricalStoryPin {
  id: string;
  year: number;
  title: string;
  summary: string;
  lng: number;
  lat: number;
  sourceId: string;
  category: 'civic' | 'transit' | 'waterfront' | 'landmark';
}

export interface HistoricalMapEpoch {
  year: number;
  label: string;
  sourceId: string;
  /** 仅用于 USGS HTMC 等历史栅格代理的上限年份筛选 */
  maxDateCurrent?: number;
}

export interface HistoricalPlaceConfig {
  citySlug: string;
  title: string;
  /** 试点类型：usgs-htmc 叠加真实百年历史地形图；ghsl-global 联动全球 GHSL 1975–2020 */
  pilotMode: 'usgs-htmc' | 'ghsl-global';
  sourceId: string;
  bbox: BBox;
  epochs: HistoricalMapEpoch[];
  pins: HistoricalStoryPin[];
}

export const HISTORICAL_PLACES: HistoricalPlaceConfig[] = [
  {
    citySlug: 'sanfrancisco',
    title: 'San Francisco Historical Pilot (1895–2020)',
    pilotMode: 'usgs-htmc',
    sourceId: 'usgs-htmc',
    bbox: [-122.52, 37.70, -122.35, 37.84],
    epochs: [
      { year: 1895, label: '1895 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1900 },
      { year: 1915, label: '1915 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1920 },
      { year: 1950, label: '1950 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1956 },
      { year: 1995, label: '1995 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 2000 },
    ],
    pins: [
      {
        id: 'sf-ferry-building',
        year: 1898,
        title: 'Ferry Building',
        summary: 'Arthur Page Brown’s Beaux-Arts clock tower opened as the Bay’s primary rail-ferry gateway and survived the 1906 quake.',
        lng: -122.3935,
        lat: 37.7955,
        sourceId: 'usgs-htmc',
        category: 'waterfront',
      },
      {
        id: 'sf-civic-center',
        year: 1915,
        title: 'Civic Center & City Hall',
        summary: 'Rebuilt after the 1906 earthquake and fire as a Beaux-Arts civic ensemble crowned by Bakewell & Brown’s dome.',
        lng: -122.4192,
        lat: 37.7793,
        sourceId: 'usgs-htmc',
        category: 'civic',
      },
      {
        id: 'sf-palace-fine-arts',
        year: 1915,
        title: 'Palace of Fine Arts',
        summary: 'Bernard Maybeck’s rotunda built on reclaimed Marina tidal flats for the 1915 Panama-Pacific Exposition.',
        lng: -122.4484,
        lat: 37.8029,
        sourceId: 'usgs-htmc',
        category: 'landmark',
      },
      {
        id: 'sf-coit-tower',
        year: 1933,
        title: 'Coit Tower on Telegraph Hill',
        summary: 'Art Deco concrete beacon overlooking the Embarcadero, adorned inside with 1934 Public Works of Art Project murals.',
        lng: -122.4058,
        lat: 37.8024,
        sourceId: 'usgs-htmc',
        category: 'landmark',
      },
      {
        id: 'sf-bay-bridge',
        year: 1936,
        title: 'San Francisco–Oakland Bay Bridge',
        summary: 'Twin suspension spans anchored at Yerba Buena Island linked the peninsula directly to the East Bay road network.',
        lng: -122.3778,
        lat: 37.7983,
        sourceId: 'usgs-htmc',
        category: 'transit',
      },
      {
        id: 'sf-golden-gate',
        year: 1937,
        title: 'Golden Gate Bridge',
        summary: 'International Orange suspension span engineered across the mile-wide Golden Gate strait into Marin.',
        lng: -122.4783,
        lat: 37.8199,
        sourceId: 'usgs-htmc',
        category: 'transit',
      },
    ],
  },
  {
    citySlug: 'newyork',
    title: 'New York Harbor & Manhattan Pilot (1897–2020)',
    pilotMode: 'usgs-htmc',
    sourceId: 'usgs-htmc',
    bbox: [-74.06, 40.66, -73.90, 40.82],
    epochs: [
      { year: 1897, label: '1897 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1902 },
      { year: 1924, label: '1924 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1930 },
      { year: 1955, label: '1955 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1960 },
      { year: 1995, label: '1995 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 2000 },
    ],
    pins: [
      {
        id: 'nyc-brooklyn-bridge',
        year: 1883,
        title: 'Brooklyn Bridge',
        summary: 'John and Emily Roebling’s steel-wire suspension bridge united Manhattan and Brooklyn across the East River.',
        lng: -73.9969,
        lat: 40.7061,
        sourceId: 'usgs-htmc',
        category: 'transit',
      },
      {
        id: 'nyc-city-hall-irt',
        year: 1904,
        title: 'IRT Subway · City Hall',
        summary: 'Guastavino-tiled subterranean loop station inaugurated New York City’s underground rapid transit system.',
        lng: -74.006,
        lat: 40.713,
        sourceId: 'usgs-htmc',
        category: 'transit',
      },
      {
        id: 'nyc-grand-central',
        year: 1913,
        title: 'Grand Central Terminal',
        summary: 'Electrified two-level rail yards buried beneath Park Avenue created Midtown’s grand Beaux-Arts concourse.',
        lng: -73.9772,
        lat: 40.7527,
        sourceId: 'usgs-htmc',
        category: 'civic',
      },
      {
        id: 'nyc-empire-state',
        year: 1931,
        title: 'Empire State Building',
        summary: 'Limestone and stainless-steel Art Deco mast completed in 410 days, anchoring Midtown’s skyline profile.',
        lng: -73.9857,
        lat: 40.7484,
        sourceId: 'usgs-htmc',
        category: 'landmark',
      },
      {
        id: 'nyc-un-headquarters',
        year: 1952,
        title: 'East River Civic Waterfront',
        summary: 'Postwar Secretariat slab transformed former Turtle Bay slaughterhouses into an international civic campus.',
        lng: -73.968,
        lat: 40.7489,
        sourceId: 'usgs-htmc',
        category: 'civic',
      },
      {
        id: 'nyc-battery-park-city',
        year: 1976,
        title: 'Battery Park City Shoreline',
        summary: '92 acres of Hudson River parkland and esplanade sculpted from Lower Manhattan excavation fill.',
        lng: -74.0159,
        lat: 40.7115,
        sourceId: 'usgs-htmc',
        category: 'waterfront',
      },
    ],
  },
  {
    citySlug: 'shanghai',
    title: 'Shanghai Huangpu Evolution Pilot (1975–2020)',
    pilotMode: 'ghsl-global',
    sourceId: 'aws-ghsl',
    bbox: [121.36, 31.14, 121.62, 31.32],
    epochs: [
      { year: 1975, label: '1975 GHSL', sourceId: 'aws-ghsl' },
      { year: 1990, label: '1990 GHSL', sourceId: 'aws-ghsl' },
      { year: 2005, label: '2005 GHSL', sourceId: 'aws-ghsl' },
      { year: 2020, label: '2020 GHSL', sourceId: 'aws-ghsl' },
    ],
    pins: [
      {
        id: 'sh-bund-customs',
        year: 1975,
        title: 'The Bund Riverfront',
        summary: 'Historic Puxi waterfront embankment lining the western bend of the Huangpu before Pudong’s east-bank rise.',
        lng: 121.4903,
        lat: 31.2397,
        sourceId: 'openhistoricalmap',
        category: 'waterfront',
      },
      {
        id: 'sh-peoples-square',
        year: 1984,
        title: 'People’s Square Civic Core',
        summary: 'Former racecourse grounds evolved into Shanghai’s green civic plaza, museum district, and metro interchange.',
        lng: 121.4737,
        lat: 31.2304,
        sourceId: 'aws-ghsl',
        category: 'civic',
      },
      {
        id: 'sh-pudong-opening',
        year: 1990,
        title: 'Pudong New Area Opening',
        summary: 'State-level east-bank development turned agricultural river bends across from the Bund into a second urban core.',
        lng: 121.5055,
        lat: 31.2362,
        sourceId: 'aws-ghsl',
        category: 'civic',
      },
      {
        id: 'sh-nanpu-bridge',
        year: 1991,
        title: 'Nanpu Bridge Spiral',
        summary: 'Cable-stayed span with an iconic helical approach ramp forged the first direct road bridge linking Puxi and Pudong.',
        lng: 121.5003,
        lat: 31.2096,
        sourceId: 'aws-ghsl',
        category: 'transit',
      },
      {
        id: 'sh-lujiazui-pearl',
        year: 1994,
        title: 'Lujiazui Skyline Anchor',
        summary: 'Oriental Pearl Tower established the vertical focal point of Pudong’s river-bend financial peninsula.',
        lng: 121.4998,
        lat: 31.2397,
        sourceId: 'aws-ghsl',
        category: 'landmark',
      },
      {
        id: 'sh-shanghai-tower',
        year: 2015,
        title: 'Shanghai Tower',
        summary: '632 m twisting glass double-skin tower completed Lujiazui’s supertall triad along Century Avenue.',
        lng: 121.5057,
        lat: 31.2335,
        sourceId: 'aws-ghsl',
        category: 'landmark',
      },
    ],
  },
];

const PLACE_BY_SLUG = new Map<string, HistoricalPlaceConfig>(
  HISTORICAL_PLACES.map((p) => [p.citySlug, p])
);

export function getHistoricalPlace(citySlug: string): HistoricalPlaceConfig | null {
  return PLACE_BY_SLUG.get(citySlug.toLowerCase()) ?? null;
}

/**
 * 将经纬度映射到图板局部平面坐标（u, v ∈ [-0.5, 0.5]），超出当前取景框或圆形遮罩返回 null。
 */
export function projectGeoToPlateLocal(
  lng: number,
  lat: number,
  bbox: BBox,
  mask: PlateMaskShape
): { u: number; v: number; normU: number; normV: number } | null {
  const [west, south, east, north] = bbox;
  const spanX = east - west;
  const spanY = north - south;
  if (spanX <= 0 || spanY <= 0) return null;

  const normU = (lng - west) / spanX;
  const normV = (lat - south) / spanY;
  if (normU < 0.03 || normU > 0.97 || normV < 0.03 || normV > 0.97) return null;

  const u = normU - 0.5;
  const v = normV - 0.5;
  if (mask === 'circle') {
    // 圆形遮罩半径以短边 PLATE_H (3.15) 为准，相对宽度 PLATE_W (4.2) 的水平缩放为 4/3
    const rx = u * (4 / 3);
    const ry = v;
    if (rx * rx + ry * ry > 0.46 * 0.46) return null;
  }
  return { u, v, normU, normV };
}
