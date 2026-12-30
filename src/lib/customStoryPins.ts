/**
 * [INPUT]: 依赖 ./historicalPlaces 的 HistoricalStoryPin 类型与 maplibre-gl 仅类型定义
 * [OUTPUT]: 对外提供 CustomStoryPin、ProjectedPosterPin、StoryPinIconId、本地存取、GeoJSON 生成、MapLibre 图层同步、3D 空间故事转换与高分辨率海报 Canvas 绘点函数
 * [POS]: lib 的自定义地标钉与旅程故事线纯数据与渲染内核，零 MapLibre/Three 运行时依赖，被 Studio 地图、海报导出与 3D 沙盘共享消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type * as maplibregl from 'maplibre-gl';
import type { HistoricalStoryPin } from './historicalPlaces';

export type StoryPinIconId = 'pin' | 'heart' | 'star' | 'flag' | 'camera';

export interface CustomStoryPin {
  id: string;
  lng: number;
  lat: number;
  title: string;
  date: string;
  note: string;
  icon: StoryPinIconId;
  color: string;
}

export interface ProjectedPosterPin {
  x: number;
  y: number;
  index: number;
  pin: CustomStoryPin;
}

export const STORY_PIN_MAX = 24;

export const STORY_PIN_COLORS = [
  '#e11d48',
  '#d97706',
  '#059669',
  '#2563eb',
  '#7c3aed',
  '#111827',
] as const;

export const STORY_PIN_ICONS: readonly StoryPinIconId[] = [
  'pin',
  'heart',
  'star',
  'flag',
  'camera',
];

export const STORY_PIN_ICON_SYMBOLS: Record<StoryPinIconId, string> = {
  pin: '●',
  heart: '♥',
  star: '★',
  flag: '⚑',
  camera: '◎',
};

const STORAGE_PREFIX = 'ecm-story-pins-v1:';

function isValidIcon(val: unknown): val is StoryPinIconId {
  return (
    val === 'pin' ||
    val === 'heart' ||
    val === 'star' ||
    val === 'flag' ||
    val === 'camera'
  );
}

export function sanitizeStoryPin(raw: unknown, fallbackIndex = 0): CustomStoryPin | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const lng = Number(obj.lng);
  const lat = Number(obj.lat);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null;
  const id =
    typeof obj.id === 'string' && obj.id.trim().length > 0
      ? obj.id.trim().slice(0, 64)
      : `pin-${fallbackIndex + 1}`;
  const title =
    typeof obj.title === 'string' ? obj.title.trim().slice(0, 80) : `Stop ${fallbackIndex + 1}`;
  const date = typeof obj.date === 'string' ? obj.date.trim().slice(0, 32) : '';
  const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 200) : '';
  const icon = isValidIcon(obj.icon) ? obj.icon : 'pin';
  const color =
    typeof obj.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(obj.color.trim())
      ? obj.color.trim()
      : STORY_PIN_COLORS[fallbackIndex % STORY_PIN_COLORS.length];
  return { id, lng, lat, title, date, note, icon, color };
}

export function loadCustomStoryPins(citySlug: string): CustomStoryPin[] {
  if (typeof window === 'undefined' || !citySlug) return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${citySlug}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: CustomStoryPin[] = [];
    for (let i = 0; i < parsed.length && out.length < STORY_PIN_MAX; i++) {
      const clean = sanitizeStoryPin(parsed[i], i);
      if (clean) out.push(clean);
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomStoryPins(citySlug: string, pins: CustomStoryPin[]): void {
  if (typeof window === 'undefined' || !citySlug) return;
  try {
    const trimmed = pins.slice(0, STORY_PIN_MAX);
    if (trimmed.length === 0) {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${citySlug}`);
    } else {
      window.localStorage.setItem(`${STORAGE_PREFIX}${citySlug}`, JSON.stringify(trimmed));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function createCustomStoryPin(input: {
  lat: number;
  lng: number;
  title: string;
  index: number;
}): CustomStoryPin {
  const year = String(new Date().getFullYear());
  return {
    id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    lat: Number(input.lat.toFixed(6)),
    lng: Number(input.lng.toFixed(6)),
    title: input.title.trim().slice(0, 80) || `Stop ${input.index + 1}`,
    date: year,
    note: '',
    icon: 'pin',
    color: STORY_PIN_COLORS[input.index % STORY_PIN_COLORS.length],
  };
}

export function extractPinYear(dateText: string, fallbackYear = 2026): number {
  const match = dateText.match(/\b(1[89]\d{2}|20\d{2}|2100)\b/);
  if (!match) return fallbackYear;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : fallbackYear;
}

/** 将用户自定义地标钉转换为 3D 沙盘 SpatialStoryOverlay 消费的标准空间故事数据结构 */
export function customPinsToSpatialStoryPins(
  pins: CustomStoryPin[],
  fallbackYear = 2026
): HistoricalStoryPin[] {
  return pins.map((pin, idx) => {
    const summaryParts = [pin.date.trim(), pin.note.trim()].filter(Boolean);
    return {
      id: `custom-${pin.id}`,
      year: extractPinYear(pin.date, fallbackYear),
      title: pin.title.trim() || `#${idx + 1}`,
      summary:
        summaryParts.join(' · ') ||
        `${pin.lat.toFixed(4)}°, ${pin.lng.toFixed(4)}°`,
      lng: pin.lng,
      lat: pin.lat,
      sourceId: 'osm-ofm',
      category: 'landmark',
    };
  });
}

export interface StoryPinPointFeature {
  type: 'Feature';
  properties: {
    id: string;
    index: number;
    title: string;
    label: string;
    color: string;
    symbol: string;
  };
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
}

export interface StoryPinLineFeature {
  type: 'Feature';
  properties: {
    color: string;
  };
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
}

export interface StoryPinsGeoJsonBundle {
  points: {
    type: 'FeatureCollection';
    features: StoryPinPointFeature[];
  };
  journey: {
    type: 'FeatureCollection';
    features: StoryPinLineFeature[];
  };
}

export function buildStoryPinsGeoJson(
  pins: CustomStoryPin[],
  showJourneyLine: boolean
): StoryPinsGeoJsonBundle {
  const points: StoryPinPointFeature[] = pins.map((pin, idx) => {
    const badge = pin.icon === 'pin' ? String(idx + 1) : STORY_PIN_ICON_SYMBOLS[pin.icon];
    const label = pin.title.trim()
      ? pin.date.trim()
        ? `${pin.title.trim()} · ${pin.date.trim()}`
        : pin.title.trim()
      : `#${idx + 1}`;
    return {
      type: 'Feature',
      properties: {
        id: pin.id,
        index: idx + 1,
        title: pin.title,
        label,
        color: pin.color,
        symbol: badge,
      },
      geometry: {
        type: 'Point',
        coordinates: [pin.lng, pin.lat],
      },
    };
  });

  const journey: StoryPinLineFeature[] =
    showJourneyLine && pins.length >= 2
      ? [
          {
            type: 'Feature',
            properties: { color: pins[0].color },
            geometry: {
              type: 'LineString',
              coordinates: pins.map((p) => [p.lng, p.lat]),
            },
          },
        ]
      : [];

  return {
    points: { type: 'FeatureCollection', features: points },
    journey: { type: 'FeatureCollection', features: journey },
  };
}

const STORY_JOURNEY_SRC = 'ecm-story-journey';
const STORY_JOURNEY_HALO = 'ecm-story-journey-halo';
const STORY_JOURNEY_LINE = 'ecm-story-journey-line';
const STORY_PINS_SRC = 'ecm-story-pins';
const STORY_PINS_CIRCLE = 'ecm-story-pins-circle';
const STORY_PINS_LABEL = 'ecm-story-pins-label';

/** 将用户自定义地标钉与虚线旅程同步到 MapLibre 实时地图图层 */
export function syncStoryPinsOnMap(
  map: maplibregl.Map,
  pins: CustomStoryPin[],
  showJourneyLine: boolean,
  isDarkUi: boolean
): void {
  const removeIfExists = () => {
    for (const lid of [
      STORY_PINS_LABEL,
      STORY_PINS_CIRCLE,
      STORY_JOURNEY_LINE,
      STORY_JOURNEY_HALO,
    ]) {
      if (map.getLayer(lid)) map.removeLayer(lid);
    }
    for (const sid of [STORY_PINS_SRC, STORY_JOURNEY_SRC]) {
      if (map.getSource(sid)) map.removeSource(sid);
    }
  };

  if (pins.length === 0) {
    removeIfExists();
    return;
  }

  const bundle = buildStoryPinsGeoJson(pins, showJourneyLine);
  type GeoJsonSourceData = Parameters<maplibregl.GeoJSONSource['setData']>[0];
  const journeyData = bundle.journey as unknown as GeoJsonSourceData;
  const pointsData = bundle.points as unknown as GeoJsonSourceData;

  const journeySrc = map.getSource(STORY_JOURNEY_SRC) as maplibregl.GeoJSONSource | undefined;
  if (journeySrc) {
    journeySrc.setData(journeyData);
  } else {
    map.addSource(STORY_JOURNEY_SRC, {
      type: 'geojson',
      data: journeyData,
    });
    map.addLayer({
      id: STORY_JOURNEY_HALO,
      type: 'line',
      source: STORY_JOURNEY_SRC,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isDarkUi ? '#000000' : '#ffffff',
        'line-width': 6,
        'line-opacity': 0.7,
        'line-dasharray': [2, 1.5],
      },
    });
    map.addLayer({
      id: STORY_JOURNEY_LINE,
      type: 'line',
      source: STORY_JOURNEY_SRC,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['coalesce', ['get', 'color'], '#e11d48'],
        'line-width': 2.8,
        'line-opacity': 0.92,
        'line-dasharray': [2.2, 1.8],
      },
    });
  }

  const pinsSrc = map.getSource(STORY_PINS_SRC) as maplibregl.GeoJSONSource | undefined;
  if (pinsSrc) {
    pinsSrc.setData(pointsData);
  } else {
    map.addSource(STORY_PINS_SRC, {
      type: 'geojson',
      data: pointsData,
    });
    map.addLayer({
      id: STORY_PINS_CIRCLE,
      type: 'circle',
      source: STORY_PINS_SRC,
      paint: {
        'circle-radius': 8,
        'circle-color': ['coalesce', ['get', 'color'], '#e11d48'],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#ffffff',
      },
    });
    map.addLayer({
      id: STORY_PINS_LABEL,
      type: 'symbol',
      source: STORY_PINS_SRC,
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['Noto Sans Regular'],
        'text-size': 11,
        'text-offset': [0, -1.35],
        'text-anchor': 'bottom',
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': isDarkUi ? '#f8fafc' : '#111827',
        'text-halo-color': isDarkUi ? 'rgba(10,14,22,0.92)' : 'rgba(255,255,255,0.94)',
        'text-halo-width': 1.8,
      },
    });
  }
}

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export interface DrawPosterPinsOptions {
  mapLeft: number;
  mapTop: number;
  mapWidth: number;
  mapHeight: number;
  scale: number;
  isDark: boolean;
  showJourneyLine: boolean;
}

/** 在高分辨率平面海报 Canvas 上叠加用户地标钉与虚线旅程连线 */
export function drawCustomPinsOnPosterCanvas(
  ctx: CanvasRenderingContext2D,
  projectedPins: ProjectedPosterPin[],
  opts: DrawPosterPinsOptions
): void {
  if (projectedPins.length === 0) return;
  const { mapLeft, mapTop, mapWidth, mapHeight, scale, isDark, showJourneyLine } = opts;

  ctx.save();
  ctx.beginPath();
  ctx.rect(mapLeft, mapTop, mapWidth, mapHeight);
  ctx.clip();

  // 1. Chronological dashed journey connector with contrasting halo
  if (showJourneyLine && projectedPins.length >= 2) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const tracePath = () => {
      ctx.beginPath();
      ctx.moveTo(projectedPins[0].x, projectedPins[0].y);
      for (let i = 1; i < projectedPins.length; i++) {
        ctx.lineTo(projectedPins[i].x, projectedPins[i].y);
      }
    };

    ctx.setLineDash([10 * scale, 8 * scale]);
    ctx.strokeStyle = isDark ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.86)';
    ctx.lineWidth = Math.max(4, 6.2 * scale);
    tracePath();
    ctx.stroke();

    ctx.strokeStyle = projectedPins[0].pin.color;
    ctx.lineWidth = Math.max(2, 3.2 * scale);
    tracePath();
    ctx.stroke();
    ctx.restore();
  }

  // 2. Pin badges + readable glass label pills
  const radius = Math.max(9, 13 * scale);
  const strokeW = Math.max(2, 2.8 * scale);
  const fontSize = Math.max(11, Math.round(13.5 * scale));
  const pillPadX = Math.round(9 * scale);
  const pillH = Math.round(fontSize * 1.72);
  const margin = Math.round(12 * scale);

  for (const item of projectedPins) {
    const { x, y, index, pin } = item;
    if (
      x < mapLeft - radius * 2 ||
      x > mapLeft + mapWidth + radius * 2 ||
      y < mapTop - radius * 2 ||
      y > mapTop + mapHeight + radius * 2
    ) {
      continue;
    }

    // Outer ambient ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius + 4 * scale, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? 'rgba(0,0,0,0.34)' : 'rgba(15,23,42,0.16)';
    ctx.fill();

    // Solid colored pin marker with crisp white rim
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = pin.color;
    ctx.fill();
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Center symbol or ordinal number
    const glyph = pin.icon === 'pin' ? String(index + 1) : STORY_PIN_ICON_SYMBOLS[pin.icon];
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(radius * 1.02)}px "Open Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, x, y + 0.5 * scale);

    // Label pill above pin
    const labelText = pin.title.trim()
      ? pin.date.trim()
        ? `${pin.title.trim()} · ${pin.date.trim()}`
        : pin.title.trim()
      : '';
    if (labelText) {
      ctx.font = `600 ${fontSize}px "Open Sans", system-ui, sans-serif`;
      const textW = ctx.measureText(labelText).width;
      const pillW = Math.min(mapWidth * 0.48, textW + pillPadX * 2);
      const rawX = x - pillW / 2;
      const pillX = Math.max(
        mapLeft + margin,
        Math.min(mapLeft + mapWidth - margin - pillW, rawX)
      );
      const rawY = y - radius - pillH - 7 * scale;
      const pillY =
        rawY < mapTop + margin ? y + radius + 7 * scale : rawY;

      drawRoundedPill(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fillStyle = isDark ? 'rgba(14,18,26,0.88)' : 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.lineWidth = Math.max(1, 1.2 * scale);
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.14)';
      ctx.stroke();

      ctx.fillStyle = isDark ? '#f8fafc' : '#111827';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, pillX + pillW / 2, pillY + pillH / 2 + 0.5 * scale, pillW - pillPadX * 1.4);
    }
    ctx.restore();
  }

  ctx.restore();
}
