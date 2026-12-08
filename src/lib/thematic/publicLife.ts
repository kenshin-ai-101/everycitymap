/**
 * [INPUT]: 依赖 ./types 的 PublicLifeGroupId/PublicLifeStats，依赖 maplibre-gl 样式类型
 * [OUTPUT]: 公共生活版图的分类、颜色、专题图层与视口统计
 * [POS]: thematic 的公共生活领域层：公园/公共空间、运动、文化与社区设施
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, SourceSpecification } from 'maplibre-gl';
import type { PublicLifeGroupId, PublicLifeStats } from './types';

export const PUBLIC_LIFE_SOURCE_ID = 'ecm-public-life';
export const PUBLIC_LIFE_SOURCE_LAYER = 'public_life';
export const PUBLIC_LIFE_MIN_ZOOM = 13;
export const PUBLIC_LIFE_AUTO_ZOOM = 13.6;

export const PUBLIC_LIFE_GROUPS: PublicLifeGroupId[] = ['parks', 'sports', 'culture'];

export const PUBLIC_LIFE_COLORS: Record<PublicLifeGroupId, string> = {
  parks: '#3f9b6f',
  sports: '#e08a33',
  culture: '#7764c6',
};

const PARK_LEISURE = new Set([
  'park', 'garden', 'playground', 'recreation_ground', 'picnic_site', 'nature_reserve', 'square',
]);
const SPORTS_LEISURE = new Set([
  'sports_centre', 'pitch', 'stadium', 'swimming_pool', 'track', 'fitness_centre', 'fitness_station',
]);
const CULTURE_AMENITY = new Set([
  'library', 'arts_centre', 'cinema', 'theatre', 'museum', 'community_centre', 'social_centre',
  'public_bookcase',
]);

export function classifyPublicLife(props: Record<string, unknown>): PublicLifeGroupId | null {
  const leisure = typeof props.leisure === 'string' ? props.leisure : '';
  const amenity = typeof props.amenity === 'string' ? props.amenity : '';
  const tourism = typeof props.tourism === 'string' ? props.tourism : '';
  if (PARK_LEISURE.has(leisure)) return 'parks';
  if (SPORTS_LEISURE.has(leisure)) return 'sports';
  if (CULTURE_AMENITY.has(amenity) || tourism === 'museum' || tourism === 'gallery') return 'culture';
  return null;
}

export function buildPublicLifeLayers(opts: {
  background: string;
  isDark: boolean;
}): { sources: Record<string, SourceSpecification>; layers: LayerSpecification[] } {
  const matchColor: unknown[] = ['match', ['get', 'group']];
  for (const [group, color] of Object.entries(PUBLIC_LIFE_COLORS)) matchColor.push(group, color);
  matchColor.push(opts.isDark ? '#c2c7ce' : '#747b84');

  const radius = (base: number) =>
    ['interpolate', ['exponential', 1.6], ['zoom'], 13, base, 15, base * 2, 17, base * 3.6];

  return {
    sources: {
      [PUBLIC_LIFE_SOURCE_ID]: {
        type: 'vector',
        tiles: ['vtpubliclife://{z}/{x}/{y}'],
        minzoom: PUBLIC_LIFE_MIN_ZOOM,
        maxzoom: 14,
        attribution: '© VersaTiles · © OpenStreetMap contributors',
      },
    },
    layers: [
      {
        id: 'thematic-public-life-dots',
        type: 'circle',
        source: PUBLIC_LIFE_SOURCE_ID,
        'source-layer': PUBLIC_LIFE_SOURCE_LAYER,
        paint: {
          'circle-radius': radius(2.4) as never,
          'circle-color': matchColor as never,
          'circle-opacity': 0.93,
          'circle-stroke-color': opts.background,
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13, 0.45, 16, 1.1] as never,
        },
      },
    ],
  };
}

export function summarizePublicLife(
  features: Array<{ group?: string }>
): PublicLifeStats {
  const counts: Record<PublicLifeGroupId, number> = { parks: 0, sports: 0, culture: 0 };
  for (const feature of features) {
    if (feature.group && feature.group in counts) counts[feature.group as PublicLifeGroupId]++;
  }
  const groups = PUBLIC_LIFE_GROUPS.map((id) => ({ id, count: counts[id] })).filter((g) => g.count > 0);
  return { total: groups.reduce((sum, group) => sum + group.count, 0), groups };
}
