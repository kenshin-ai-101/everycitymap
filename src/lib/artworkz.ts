/**
 * [INPUT]: 依赖 pako 的 deflateRaw/inflate/inflateRaw、./cities 的 CURATED_CITIES、./customStoryPins 的校验常量、./mapScale 的坐标解析与 ./types 领域类型
 * [OUTPUT]: 提供 encodeArtworkz / decodeArtworkz（含路网粗细、暗黑霓虹发光、自定义地标钉、旅程线与人生三城三联快照的 URL hash 压缩编解码）、本地收藏存取与支持精准经纬度直达的全球地点搜索
 * [POS]: lib 的状态持久化与分享协议层，被 StudioWorkspace、CitySearchModal 与城市目录页消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { deflateRaw, inflate, inflateRaw } from 'pako';
import type {
  AtmosphereState,
  CameraState,
  CompareMode,
  CompareShareRightPlace,
  CompareShareSnapshot,
  CustomStoryPin,
  DeconstructLayout,
  DeconstructShareSnapshot,
  GeocoderResult,
  MapLayerVisibility,
  PlateMaskShape,
  RibbonShareSnapshot,
  SavedMap,
  SectionAxisId,
  StudioState,
  ThemeColorTriplet,
  ThemeId,
  TriptychShareSlot,
  TriptychShareSnapshot,
} from './types';
import { CURATED_CITIES } from './cities';
import { sanitizeStoryPin, STORY_PIN_MAX } from './customStoryPins';
import { parseCoordinateQuery } from './mapScale';
import { THEMES } from './themes';

const SAVED_MAPS_KEY = 'everycitymap.savedMaps.v1';
const VALID_THEME_SET = new Set<string>(THEMES.map((t) => t.id));
const VALID_DECONSTRUCT_LAYOUTS = new Set<DeconstructLayout>([
  'stack',
  'cascade',
  'unfold',
  'cutaway',
  'crystal',
  'fan',
  'helix',
  'blueprint',
  'diorama',
  'slab',
  'lightbox',
  'dome',
]);
const VALID_SECTION_AXES = new Set<SectionAxisId>(['vertical', 'roads', 'heights']);
const VALID_PLATE_MASKS = new Set<PlateMaskShape>(['plate', 'organic', 'circle']);

type CompactPinTuple = [number, number, string, string, string, string, string];
type CompactTriptychSlot = string | [string, string, number, number, number];
type CompactTriptychTuple = [
  [CompactTriptychSlot, CompactTriptychSlot, CompactTriptychSlot],
  [ThemeId, ThemeId, ThemeId],
  0 | 1, // layout: 0=gallery, 1=panoramic
  0 | 1, // darkFrame
  0 | 1, // equalScale
  string, // seriesTitle
  number, // baseZoom
];
type CompactRibbonTuple = [
  ThemeId[], // 2..6 themes
  0 | 1, // angle: 0=diagonal, 1=vertical
  0 | 1, // darkFrame
];
type CompactCompareRightPlace = string | [string, string, number, number, string];
type CompactCompareTuple = [
  't' | 'd' | 'g' | 'c', // mode: theme | daynight | growth | cities
  number, // splitPct 10..90
  ThemeId | '', // rightThemeId
  CompactCompareRightPlace | '', // rightPlace
];
type CompactDeconstructTuple = [
  DeconstructLayout,
  SectionAxisId,
  PlateMaskShape,
  0 | 1, // filmSource: 0=ghsl, 1=historical
  0 | 1, // filmOn
];

interface ArtworkzPayload {
  v: 1;
  citySlug: string;
  cityName?: string;
  country?: string;
  tz?: string;
  theme: ThemeId;
  cc?: ThemeColorTriplet;
  mode: '2d' | '3d';
  c: [number, number, number, number, number]; // lng, lat, zoom, bearing, pitch
  l?: [number, number, number, number, number]; // hideAll, poi, place, road, buildings
  rw?: 'd' | 'b'; // roadWeight: delicate ('d') | bold ('b') (omitted when balanced)
  ng?: 0 | 1; // neonGlow explicit override (omitted when default)
  a?: [number, number, number, string]; // live, minutes, month, weather
  p?: CompactPinTuple[]; // custom story pins: [lng, lat, title, date, note, icon, color]
  pj?: 0 | 1; // showJourneyLine (omitted when true)
  tr?: CompactTriptychTuple; // 3-city triptych snapshot
  rb?: CompactRibbonTuple; // multi-theme ribbon collage snapshot
  cp?: CompactCompareTuple; // split-screen curtain compare snapshot
  dc?: CompactDeconstructTuple; // 3D terrain diorama / deconstruct snapshot
}

function encodeDeconstructTuple(snap: DeconstructShareSnapshot): CompactDeconstructTuple {
  const layout: DeconstructLayout = VALID_DECONSTRUCT_LAYOUTS.has(snap.layout)
    ? snap.layout
    : 'stack';
  const axis: SectionAxisId = VALID_SECTION_AXES.has(snap.axis) ? snap.axis : 'vertical';
  const mask: PlateMaskShape = VALID_PLATE_MASKS.has(snap.mask) ? snap.mask : 'plate';
  return [
    layout,
    axis,
    mask,
    snap.filmSource === 'historical' ? 1 : 0,
    snap.filmOn ? 1 : 0,
  ];
}

function decodeDeconstructTuple(raw: unknown): DeconstructShareSnapshot | undefined {
  if (!Array.isArray(raw) || raw.length < 3) return undefined;
  const [rawLayout, rawAxis, rawMask, rawFilmSource, rawFilmOn] = raw;
  if (typeof rawLayout !== 'string' || !VALID_DECONSTRUCT_LAYOUTS.has(rawLayout as DeconstructLayout)) {
    return undefined;
  }
  const axis: SectionAxisId =
    typeof rawAxis === 'string' && VALID_SECTION_AXES.has(rawAxis as SectionAxisId)
      ? (rawAxis as SectionAxisId)
      : 'vertical';
  const mask: PlateMaskShape =
    typeof rawMask === 'string' && VALID_PLATE_MASKS.has(rawMask as PlateMaskShape)
      ? (rawMask as PlateMaskShape)
      : 'plate';
  const filmSource: 'ghsl' | 'historical' = rawFilmSource === 1 ? 'historical' : 'ghsl';
  const filmOn = rawFilmOn === 1;
  return {
    layout: rawLayout as DeconstructLayout,
    axis,
    mask,
    ...(filmSource === 'historical' ? { filmSource } : {}),
    ...(filmOn ? { filmOn: true } : {}),
  };
}

function encodeCompareTuple(snap: CompareShareSnapshot): CompactCompareTuple {
  const modeCode: 't' | 'd' | 'g' | 'c' =
    snap.mode === 'daynight'
      ? 'd'
      : snap.mode === 'growth'
        ? 'g'
        : snap.mode === 'cities'
          ? 'c'
          : 't';
  const splitPct = Math.max(
    10,
    Math.min(90, Math.round(Number.isFinite(snap.splitPct) ? snap.splitPct : 50))
  );
  const rightTheme: ThemeId | '' =
    snap.rightThemeId && VALID_THEME_SET.has(snap.rightThemeId) ? snap.rightThemeId : '';

  let rightPlace: CompactCompareRightPlace | '' = '';
  if (snap.rightPlace) {
    const rp = snap.rightPlace;
    if (
      typeof rp.lat === 'number' &&
      typeof rp.lng === 'number' &&
      Number.isFinite(rp.lat) &&
      Number.isFinite(rp.lng)
    ) {
      rightPlace = [
        (rp.slug ?? 'custom').slice(0, 48),
        (rp.name ?? 'Custom').slice(0, 60),
        Number(rp.lat.toFixed(4)),
        Number(rp.lng.toFixed(4)),
        (rp.timezone ?? 'UTC').slice(0, 40),
      ];
    } else if (rp.slug?.trim()) {
      rightPlace = rp.slug.trim().slice(0, 48);
    }
  }
  return [modeCode, splitPct, rightTheme, rightPlace];
}

function decodeCompareTuple(raw: unknown): CompareShareSnapshot | undefined {
  if (!Array.isArray(raw) || raw.length < 2) return undefined;
  const [rawMode, rawSplit, rawTheme, rawPlace] = raw;
  const mode: CompareMode | null =
    rawMode === 't'
      ? 'theme'
      : rawMode === 'd'
        ? 'daynight'
        : rawMode === 'g'
          ? 'growth'
          : rawMode === 'c'
            ? 'cities'
            : null;
  if (!mode) return undefined;
  const splitPct =
    typeof rawSplit === 'number' && Number.isFinite(rawSplit)
      ? Math.max(10, Math.min(90, Math.round(rawSplit)))
      : 50;
  const rightThemeId =
    typeof rawTheme === 'string' && VALID_THEME_SET.has(rawTheme)
      ? (rawTheme as ThemeId)
      : undefined;

  let rightPlace: CompareShareRightPlace | undefined;
  if (typeof rawPlace === 'string' && rawPlace.trim()) {
    rightPlace = { slug: rawPlace.trim().slice(0, 48) };
  } else if (
    Array.isArray(rawPlace) &&
    rawPlace.length >= 4 &&
    typeof rawPlace[2] === 'number' &&
    typeof rawPlace[3] === 'number' &&
    Number.isFinite(rawPlace[2]) &&
    Number.isFinite(rawPlace[3]) &&
    Math.abs(rawPlace[2]) <= 90 &&
    Math.abs(rawPlace[3]) <= 180
  ) {
    rightPlace = {
      slug: typeof rawPlace[0] === 'string' ? rawPlace[0].slice(0, 48) : 'custom',
      name: typeof rawPlace[1] === 'string' ? rawPlace[1].slice(0, 60) : 'Custom',
      lat: rawPlace[2],
      lng: rawPlace[3],
      timezone: typeof rawPlace[4] === 'string' ? rawPlace[4].slice(0, 40) : 'UTC',
    };
  }

  return {
    mode,
    ...(rightThemeId ? { rightThemeId } : {}),
    ...(rightPlace ? { rightPlace } : {}),
    splitPct,
  };
}

function encodeRibbonTuple(snap: RibbonShareSnapshot): CompactRibbonTuple {
  const cleanThemes = snap.themes
    .filter((id) => VALID_THEME_SET.has(id))
    .slice(0, 6);
  const themes: ThemeId[] =
    cleanThemes.length >= 2 ? cleanThemes : ['paper', 'sunset', 'midnight'];
  return [themes, snap.angle === 'vertical' ? 1 : 0, snap.darkFrame ? 1 : 0];
}

function decodeRibbonTuple(raw: unknown): RibbonShareSnapshot | undefined {
  if (!Array.isArray(raw) || raw.length < 3) return undefined;
  const [rawThemes, rawAngle, rawDark] = raw;
  if (!Array.isArray(rawThemes)) return undefined;
  const themes = rawThemes
    .filter((t): t is ThemeId => typeof t === 'string' && VALID_THEME_SET.has(t))
    .slice(0, 6);
  if (themes.length < 2) return undefined;
  return {
    themes,
    angle: rawAngle === 1 ? 'vertical' : 'diagonal',
    darkFrame: rawDark === 1,
  };
}

function encodeTriptychTuple(snap: TriptychShareSnapshot): CompactTriptychTuple {
  const slots = snap.slots.map((s): CompactTriptychSlot => {
    if (s.slug && typeof s.lat !== 'number') return s.slug.slice(0, 48);
    if (
      typeof s.lat === 'number' &&
      typeof s.lng === 'number' &&
      Number.isFinite(s.lat) &&
      Number.isFinite(s.lng)
    ) {
      return [
        (s.name ?? 'Custom').slice(0, 60),
        (s.country ?? '').slice(0, 48),
        Number(s.lat.toFixed(4)),
        Number(s.lng.toFixed(4)),
        Number((s.defaultZoom ?? 12).toFixed(2)),
      ];
    }
    return (s.slug ?? 'tokyo').slice(0, 48);
  }) as [CompactTriptychSlot, CompactTriptychSlot, CompactTriptychSlot];

  return [
    slots,
    [snap.themes[0], snap.themes[1], snap.themes[2]],
    snap.layout === 'panoramic' ? 1 : 0,
    snap.darkFrame ? 1 : 0,
    snap.equalScale ? 1 : 0,
    snap.seriesTitle.trim().slice(0, 64),
    Number(Math.max(8, Math.min(16, snap.baseZoom)).toFixed(2)),
  ];
}

function decodeTriptychTuple(raw: unknown): TriptychShareSnapshot | undefined {
  if (!Array.isArray(raw) || raw.length < 7) return undefined;
  const [rawSlots, rawThemes, rawLayout, rawDark, rawEqual, rawTitle, rawZoom] = raw;
  if (!Array.isArray(rawSlots) || rawSlots.length !== 3) return undefined;
  if (!Array.isArray(rawThemes) || rawThemes.length !== 3) return undefined;

  const parsedSlots: TriptychShareSlot[] = [];
  for (const item of rawSlots) {
    if (typeof item === 'string' && item.trim()) {
      parsedSlots.push({ slug: item.trim().slice(0, 48) });
    } else if (
      Array.isArray(item) &&
      item.length >= 4 &&
      typeof item[0] === 'string' &&
      typeof item[2] === 'number' &&
      typeof item[3] === 'number' &&
      Number.isFinite(item[2]) &&
      Number.isFinite(item[3]) &&
      Math.abs(item[2]) <= 90 &&
      Math.abs(item[3]) <= 180
    ) {
      parsedSlots.push({
        name: item[0].slice(0, 60),
        country: typeof item[1] === 'string' ? item[1].slice(0, 48) : '',
        lat: item[2],
        lng: item[3],
        defaultZoom:
          typeof item[4] === 'number' && Number.isFinite(item[4])
            ? Math.max(4, Math.min(18, item[4]))
            : 12,
      });
    } else {
      return undefined;
    }
  }

  const themes = rawThemes.map((t) =>
    typeof t === 'string' && VALID_THEME_SET.has(t) ? (t as ThemeId) : 'paper'
  ) as [ThemeId, ThemeId, ThemeId];

  return {
    slots: parsedSlots as [TriptychShareSlot, TriptychShareSlot, TriptychShareSlot],
    themes,
    layout: rawLayout === 1 ? 'panoramic' : 'gallery',
    darkFrame: rawDark === 1,
    equalScale: rawEqual !== 0,
    seriesTitle: typeof rawTitle === 'string' ? rawTitle.slice(0, 64) : '',
    baseZoom:
      typeof rawZoom === 'number' && Number.isFinite(rawZoom)
        ? Math.max(8, Math.min(16, rawZoom))
        : 11.4,
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeArtworkz(state: StudioState): string {
  const payload: ArtworkzPayload = {
    v: 1,
    citySlug: state.citySlug,
    cityName: state.cityName,
    country: state.country,
    tz: state.timezone,
    theme: state.theme,
    ...(state.customColors ? { cc: state.customColors } : {}),
    mode: state.mode,
    c: [
      Number(state.camera.lng.toFixed(5)),
      Number(state.camera.lat.toFixed(5)),
      Number(state.camera.zoom.toFixed(2)),
      Number(state.camera.bearing.toFixed(1)),
      Number(state.camera.pitch.toFixed(1)),
    ],
    l: [
      state.layers.hideAllLabels ? 1 : 0,
      state.layers.showPoi ? 1 : 0,
      state.layers.showPlaceLabels ? 1 : 0,
      state.layers.showRoadLabels ? 1 : 0,
      state.layers.showBuildings ? 1 : 0,
    ],
    ...(state.layers.roadWeight === 'delicate'
      ? { rw: 'd' as const }
      : state.layers.roadWeight === 'bold'
        ? { rw: 'b' as const }
        : {}),
    ...(typeof state.layers.neonGlow === 'boolean'
      ? { ng: state.layers.neonGlow ? (1 as const) : (0 as const) }
      : {}),
    a: [
      state.atmosphere.live ? 1 : 0,
      Math.round(state.atmosphere.minutes),
      state.atmosphere.month,
      state.atmosphere.weather,
    ],
    ...(state.storyPins && state.storyPins.length > 0
      ? {
          p: state.storyPins.slice(0, STORY_PIN_MAX).map(
            (pin): CompactPinTuple => [
              Number(pin.lng.toFixed(5)),
              Number(pin.lat.toFixed(5)),
              pin.title.slice(0, 80),
              pin.date.slice(0, 32),
              pin.note.slice(0, 160),
              pin.icon,
              pin.color,
            ]
          ),
          ...(state.showJourneyLine === false ? { pj: 0 as const } : {}),
        }
      : {}),
    ...(state.triptych ? { tr: encodeTriptychTuple(state.triptych) } : {}),
    ...(state.ribbon ? { rb: encodeRibbonTuple(state.ribbon) } : {}),
    ...(state.compare ? { cp: encodeCompareTuple(state.compare) } : {}),
    ...(state.deconstruct ? { dc: encodeDeconstructTuple(state.deconstruct) } : {}),
  };

  try {
    const deflated = deflateRaw(JSON.stringify(payload));
    return bytesToBase64Url(deflated);
  } catch {
    return '';
  }
}

export function decodeArtworkz(hash: string): Partial<StudioState> | null {
  try {
    const match = hash.match(/artworkz=([A-Za-z0-9_-]+)/);
    if (!match) return null;
    const bytes = base64UrlToBytes(match[1]);
    let jsonStr = '';
    const decoder = new TextDecoder();
    try {
      jsonStr = decoder.decode(inflateRaw(bytes));
    } catch {
      jsonStr = decoder.decode(inflate(bytes));
    }
    const data = JSON.parse(jsonStr) as ArtworkzPayload;
    if (!data || !Array.isArray(data.c) || data.c.length < 5) return null;

    const camera: CameraState = {
      lng: data.c[0],
      lat: data.c[1],
      zoom: data.c[2],
      bearing: data.c[3],
      pitch: data.c[4],
    };

    const layers: MapLayerVisibility | undefined = data.l
      ? {
          hideAllLabels: Boolean(data.l[0]),
          showPoi: Boolean(data.l[1]),
          showPlaceLabels: Boolean(data.l[2]),
          showRoadLabels: Boolean(data.l[3]),
          showBuildings: Boolean(data.l[4]),
          ...(data.rw === 'd'
            ? { roadWeight: 'delicate' as const }
            : data.rw === 'b'
              ? { roadWeight: 'bold' as const }
              : {}),
          ...(data.ng === 0 || data.ng === 1 ? { neonGlow: data.ng === 1 } : {}),
        }
      : undefined;

    const atmosphere: AtmosphereState | undefined = data.a
      ? {
          live: Boolean(data.a[0]),
          minutes: data.a[1],
          month: data.a[2],
          weather: (data.a[3] as AtmosphereState['weather']) || 'clear',
        }
      : undefined;

    const storyPins: CustomStoryPin[] | undefined = Array.isArray(data.p)
      ? data.p
          .slice(0, STORY_PIN_MAX)
          .map((row, idx) =>
            Array.isArray(row) && row.length >= 2
              ? sanitizeStoryPin(
                  {
                    id: `shared-${idx + 1}`,
                    lng: row[0],
                    lat: row[1],
                    title: row[2] ?? '',
                    date: row[3] ?? '',
                    note: row[4] ?? '',
                    icon: row[5] ?? 'pin',
                    color: row[6] ?? '',
                  },
                  idx
                )
              : null
          )
          .filter((pin): pin is CustomStoryPin => pin !== null)
      : undefined;

    const triptych = decodeTriptychTuple(data.tr);
    const ribbon = decodeRibbonTuple(data.rb);
    const compare = decodeCompareTuple(data.cp);
    const deconstruct = decodeDeconstructTuple(data.dc);

    return {
      citySlug: data.citySlug,
      cityName: data.cityName,
      country: data.country,
      timezone: data.tz,
      theme: data.theme,
      ...(Array.isArray(data.cc) && data.cc.length === 3 ? { customColors: data.cc } : {}),
      mode: data.mode,
      camera,
      layers,
      atmosphere,
      ...(storyPins && storyPins.length > 0
        ? { storyPins, showJourneyLine: data.pj !== 0 }
        : {}),
      ...(triptych ? { triptych } : {}),
      ...(ribbon ? { ribbon } : {}),
      ...(compare ? { compare } : {}),
      ...(deconstruct ? { deconstruct } : {}),
    };
  } catch {
    return null;
  }
}

export function loadSavedMaps(): SavedMap[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_MAPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedMaps(maps: SavedMap[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVED_MAPS_KEY, JSON.stringify(maps.slice(0, 100)));
  } catch {
    // Storage quota exceeded — strip thumbnails and retry
    try {
      const compact = maps.slice(0, 60).map((m) => ({ ...m, thumbnail: undefined }));
      window.localStorage.setItem(SAVED_MAPS_KEY, JSON.stringify(compact));
    } catch {
      // ignore
    }
  }
}

/** Search curated cities instantly + worldwide OSM places via Photon API */
export async function searchPlacesWorldwide(query: string): Promise<GeocoderResult[]> {
  const q = query.trim().toLowerCase();
  if (!q) {
    return CURATED_CITIES.slice(0, 24).map((c) => ({
      id: `curated-${c.slug}`,
      name: c.name,
      nativeName: c.nativeName !== c.name ? c.nativeName : undefined,
      country: c.country,
      lat: c.lat,
      lng: c.lng,
      bbox: c.bbox,
      slug: c.slug,
      isCurated: true,
      timezone: c.timezone,
    }));
  }

  // 0. Instant direct coordinate jump (e.g. "35.6762, 139.6503" or "40°46'36\"N 73°58'16\"W")
  const parsedCoord = parseCoordinateQuery(query);
  if (parsedCoord) {
    const latLabel = `${Math.abs(parsedCoord.lat).toFixed(4)}° ${parsedCoord.lat >= 0 ? 'N' : 'S'}`;
    const lngLabel = `${Math.abs(parsedCoord.lng).toFixed(4)}° ${parsedCoord.lng >= 0 ? 'E' : 'W'}`;
    return [
      {
        id: `coord-${parsedCoord.lat}-${parsedCoord.lng}`,
        slug: `coord-${parsedCoord.lat.toFixed(4)}_${parsedCoord.lng.toFixed(4)}`,
        name: `${latLabel}, ${lngLabel}`,
        country: 'Coordinates',
        lat: parsedCoord.lat,
        lng: parsedCoord.lng,
        isCurated: false,
      },
    ];
  }

  // 1. Instant local match across curated catalog
  const localMatches: GeocoderResult[] = CURATED_CITIES.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.nativeName.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q) ||
      c.slug.toLowerCase().includes(q)
  ).map((c) => ({
    id: `curated-${c.slug}`,
    name: c.name,
    nativeName: c.nativeName !== c.name ? c.nativeName : undefined,
    country: c.country,
    lat: c.lat,
    lng: c.lng,
    bbox: c.bbox,
    slug: c.slug,
    isCurated: true,
    timezone: c.timezone,
  }));

  // 2. Worldwide OSM geocoder (Photon by Komoot, free, CORS-friendly, returns city extent bbox!)
  const remoteMatches: GeocoderResult[] = [];
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query.trim())}&limit=10`;
    const res = await fetch(url);
    if (res.ok) {
      const json = (await res.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            osm_id?: number;
            name?: string;
            city?: string;
            state?: string;
            country?: string;
            type?: string;
            extent?: [number, number, number, number]; // [west, north, east, south] in Photon!
          };
        }>;
      };
      const seen = new Set(localMatches.map((m) => `${m.name.toLowerCase()}|${m.country.toLowerCase()}`));
      for (const f of json.features ?? []) {
        const coords = f.geometry?.coordinates;
        const p = f.properties;
        if (!coords || !p?.name) continue;
        const country = p.country || p.state || '';
        const key = `${p.name.toLowerCase()}|${country.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // Photon extent order is [minLon, maxLat, maxLon, minLat] -> normalize to [west, south, east, north]
        let bbox: [number, number, number, number] | undefined;
        if (Array.isArray(p.extent) && p.extent.length === 4) {
          const west = Math.min(p.extent[0], p.extent[2]);
          const east = Math.max(p.extent[0], p.extent[2]);
          const south = Math.min(p.extent[1], p.extent[3]);
          const north = Math.max(p.extent[1], p.extent[3]);
          if (east - west > 0.01 && north - south > 0.01) {
            bbox = [west, south, east, north];
          }
        }
        remoteMatches.push({
          id: `osm-${p.osm_id ?? Math.random()}`,
          name: p.name,
          state: p.state,
          country,
          lng: coords[0],
          lat: coords[1],
          bbox,
          isCurated: false,
        });
      }
    }
  } catch {
    // Fallback gracefully to local matches if offline
  }

  return [...localMatches, ...remoteMatches].slice(0, 14);
}
