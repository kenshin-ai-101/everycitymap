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
  /** 试点类型：usgs-htmc 叠加真实百年历史地形图；ghsl-global / ohm-global 联动全球 GHSL 与 OHM 空间叙事 */
  pilotMode: 'usgs-htmc' | 'ghsl-global' | 'ohm-global';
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
  {
    citySlug: 'boston',
    title: 'Boston Harbor & Back Bay Pilot (1890–2020)',
    pilotMode: 'usgs-htmc',
    sourceId: 'usgs-htmc',
    bbox: [-71.22, 42.23, -70.92, 42.45],
    epochs: [
      { year: 1890, label: '1890 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1896 },
      { year: 1918, label: '1918 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1924 },
      { year: 1946, label: '1946 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1952 },
      { year: 1987, label: '1987 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1995 },
    ],
    pins: [
      {
        id: 'bos-back-bay-fill',
        year: 1857,
        title: 'Back Bay Tidal Landfill',
        summary: 'Gravel hauled by rail from Needham filled 450 acres of Charles River marshland into Boston’s Victorian street grid.',
        lng: -71.081,
        lat: 42.3503,
        sourceId: 'usgs-htmc',
        category: 'waterfront',
      },
      {
        id: 'bos-public-library',
        year: 1895,
        title: 'Boston Public Library · Copley',
        summary: 'McKim, Mead & White’s Renaissance Revival palace established the first major free municipal library in the US.',
        lng: -71.0783,
        lat: 42.3494,
        sourceId: 'usgs-htmc',
        category: 'civic',
      },
      {
        id: 'bos-tremont-subway',
        year: 1897,
        title: 'Tremont Street Subway',
        summary: 'North America’s first underground streetcar tunnel moved congested surface trams beneath Boston Common.',
        lng: -71.0631,
        lat: 42.3555,
        sourceId: 'usgs-htmc',
        category: 'transit',
      },
      {
        id: 'bos-longfellow-bridge',
        year: 1906,
        title: 'Longfellow Bridge',
        summary: 'Granite-towered steel arch span carried both roadway and elevated transit across the Charles toward Cambridge.',
        lng: -71.0764,
        lat: 42.3616,
        sourceId: 'usgs-htmc',
        category: 'transit',
      },
      {
        id: 'bos-charles-dam',
        year: 1910,
        title: 'Charles River Basin & Esplanade',
        summary: 'Completion of the Charles River Dam turned tidal mudflats into a freshwater basin ringed by civic parkland.',
        lng: -71.0717,
        lat: 42.3679,
        sourceId: 'usgs-htmc',
        category: 'waterfront',
      },
      {
        id: 'bos-zakim-corridor',
        year: 2002,
        title: 'Charles River Crossing & Greenway',
        summary: 'Cable-stayed span and underground Central Artery tunnel reconnected downtown Boston to its historic harbor edge.',
        lng: -71.0632,
        lat: 42.3688,
        sourceId: 'usgs-htmc',
        category: 'transit',
      },
    ],
  },
  {
    citySlug: 'chicago',
    title: 'Chicago Lakefront & Loop Pilot (1893–2020)',
    pilotMode: 'usgs-htmc',
    sourceId: 'usgs-htmc',
    bbox: [-87.95, 41.64, -87.45, 42.04],
    epochs: [
      { year: 1893, label: '1893 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1900 },
      { year: 1929, label: '1929 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1934 },
      { year: 1953, label: '1953 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 1960 },
      { year: 1997, label: '1997 USGS Topo', sourceId: 'usgs-htmc', maxDateCurrent: 2002 },
    ],
    pins: [
      {
        id: 'chi-jackson-park',
        year: 1893,
        title: 'Jackson Park & Columbian Expo',
        summary: 'Olmsted’s lagoons and Burnham’s White City reshaped American civic planning along the South Side lakefront.',
        lng: -87.583,
        lat: 41.7906,
        sourceId: 'usgs-htmc',
        category: 'civic',
      },
      {
        id: 'chi-the-loop',
        year: 1897,
        title: 'Union Loop Elevated Railway',
        summary: 'Iron-viaduct transit ring knit Chicago’s radiating elevated rail lines into the dense downtown Loop district.',
        lng: -87.6298,
        lat: 41.882,
        sourceId: 'usgs-htmc',
        category: 'transit',
      },
      {
        id: 'chi-river-reversal',
        year: 1900,
        title: 'Chicago River Reversal',
        summary: 'Opening of the Sanitary and Ship Canal reversed the river’s flow away from Lake Michigan to protect drinking water.',
        lng: -87.638,
        lat: 41.8866,
        sourceId: 'usgs-htmc',
        category: 'waterfront',
      },
      {
        id: 'chi-navy-pier',
        year: 1916,
        title: 'Municipal Pier (Navy Pier)',
        summary: '3,300-foot freight and recreation pier realized part of Burnham’s 1909 Plan of Chicago lakefront promenade.',
        lng: -87.6051,
        lat: 41.8917,
        sourceId: 'usgs-htmc',
        category: 'waterfront',
      },
      {
        id: 'chi-michigan-bridge',
        year: 1920,
        title: 'DuSable / Michigan Ave Bridge',
        summary: 'Double-deck bascule bridge linked the Loop north across the river, anchoring the Magnificent Mile civic corridor.',
        lng: -87.6244,
        lat: 41.8891,
        sourceId: 'usgs-htmc',
        category: 'civic',
      },
      {
        id: 'chi-willis-tower',
        year: 1973,
        title: 'Bundled-Tube Skyline Landmark',
        summary: 'Fazlur Khan and Bruce Graham’s nine-tube steel structure defined Chicago’s late-century vertical engineering.',
        lng: -87.6359,
        lat: 41.8789,
        sourceId: 'usgs-htmc',
        category: 'landmark',
      },
    ],
  },
  {
    citySlug: 'tokyo',
    title: 'Tokyo Rail & Bayfront Evolution Pilot (1914–2020)',
    pilotMode: 'ohm-global',
    sourceId: 'openhistoricalmap',
    bbox: [139.56, 35.53, 139.93, 35.83],
    epochs: [
      { year: 1910, label: '1910 OHM', sourceId: 'openhistoricalmap' },
      { year: 1945, label: '1945 OHM', sourceId: 'openhistoricalmap' },
      { year: 1975, label: '1975 GHSL', sourceId: 'aws-ghsl' },
      { year: 2020, label: '2020 GHSL', sourceId: 'aws-ghsl' },
    ],
    pins: [
      {
        id: 'tyo-tokyo-station',
        year: 1914,
        title: 'Tokyo Station Marunouchi',
        summary: 'Tatsuno Kingo’s red-brick central terminal anchored the civic avenue running straight to the Imperial Palace moat.',
        lng: 139.7671,
        lat: 35.6812,
        sourceId: 'openhistoricalmap',
        category: 'transit',
      },
      {
        id: 'tyo-ginza-line',
        year: 1927,
        title: 'Ginza Line · Asia’s First Subway',
        summary: 'Ueno-to-Asakusa underground rail inaugurated Tokyo’s high-density metropolitan subway fabric.',
        lng: 139.7774,
        lat: 35.7138,
        sourceId: 'openhistoricalmap',
        category: 'transit',
      },
      {
        id: 'tyo-tokyo-tower',
        year: 1958,
        title: 'Tokyo Tower · Shiba Park',
        summary: '333 m steel lattice broadcast tower symbolized postwar urban reconstruction across Minato and Tokyo Bay.',
        lng: 139.7454,
        lat: 35.6586,
        sourceId: 'openhistoricalmap',
        category: 'landmark',
      },
      {
        id: 'tyo-yoyogi-shinkansen',
        year: 1964,
        title: 'Yoyogi Gymnasium & 1964 Axis',
        summary: 'Kenzo Tange’s suspension-roof civic arena opened alongside the Tokaido Shinkansen high-speed corridor.',
        lng: 139.7003,
        lat: 35.6675,
        sourceId: 'openhistoricalmap',
        category: 'civic',
      },
      {
        id: 'tyo-rainbow-odaiba',
        year: 1993,
        title: 'Rainbow Bridge & Odaiba Bay',
        summary: 'Two-level harbor suspension bridge connected central Shibaura to reclaimed Tokyo Bay waterfront islands.',
        lng: 139.7632,
        lat: 35.6366,
        sourceId: 'aws-ghsl',
        category: 'waterfront',
      },
      {
        id: 'tyo-skytree',
        year: 2012,
        title: 'Sumida East-Bank Tower',
        summary: '634 m seismic-damped broadcast spire revitalized the historic Sumida River craft district.',
        lng: 139.8107,
        lat: 35.7101,
        sourceId: 'aws-ghsl',
        category: 'landmark',
      },
    ],
  },
  {
    citySlug: 'paris',
    title: 'Paris Seine & Haussmann Axis Pilot (1889–2020)',
    pilotMode: 'ohm-global',
    sourceId: 'openhistoricalmap',
    bbox: [2.22, 48.81, 2.47, 48.91],
    epochs: [
      { year: 1889, label: '1889 OHM', sourceId: 'openhistoricalmap' },
      { year: 1930, label: '1930 OHM', sourceId: 'openhistoricalmap' },
      { year: 1975, label: '1975 GHSL', sourceId: 'aws-ghsl' },
      { year: 2020, label: '2020 GHSL', sourceId: 'aws-ghsl' },
    ],
    pins: [
      {
        id: 'par-eiffel-tower',
        year: 1889,
        title: 'Eiffel Tower · Champ de Mars',
        summary: 'Gustave Eiffel’s wrought-iron lattice arch anchored the 1889 Exposition Universelle along the Left Bank.',
        lng: 2.2945,
        lat: 48.8584,
        sourceId: 'openhistoricalmap',
        category: 'landmark',
      },
      {
        id: 'par-pont-alexandre-metro',
        year: 1900,
        title: 'Métro Line 1 & Pont Alexandre III',
        summary: 'Paris’s first underground metro line and Belle Époque Seine arch opened together for the 1900 World’s Fair.',
        lng: 2.3135,
        lat: 48.8639,
        sourceId: 'openhistoricalmap',
        category: 'transit',
      },
      {
        id: 'par-palais-chaillot',
        year: 1937,
        title: 'Palais de Chaillot Terrace',
        summary: 'Twin curved wings framed the monumental Trocadéro esplanade overlooking the Seine toward the Champ de Mars.',
        lng: 2.2883,
        lat: 48.862,
        sourceId: 'openhistoricalmap',
        category: 'civic',
      },
      {
        id: 'par-la-defense',
        year: 1958,
        title: 'La Défense Western Axis',
        summary: 'The vaulted CNIT exhibition hall extended the Louvre–Champs-Élysées historic axis beyond the ring boulevard.',
        lng: 2.2385,
        lat: 48.892,
        sourceId: 'openhistoricalmap',
        category: 'civic',
      },
      {
        id: 'par-centre-pompidou',
        year: 1977,
        title: 'Centre Pompidou · Beaubourg',
        summary: 'Piano and Rogers’s inside-out cultural machine paired exposed circulation tubes with a sloping public square.',
        lng: 2.3522,
        lat: 48.8606,
        sourceId: 'aws-ghsl',
        category: 'civic',
      },
      {
        id: 'par-louvre-pyramid',
        year: 1989,
        title: 'Cour Napoléon Glass Pyramid',
        summary: 'I. M. Pei’s subterranean concourse reorganized the Grand Louvre courtyard as a luminous public gateway.',
        lng: 2.3358,
        lat: 48.861,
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
