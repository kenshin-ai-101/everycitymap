/**
 * [INPUT]: 依赖 MapLibre 样式类型、OpenFreeMap / VersaTiles 矢量源与城市潮汐 GeoJSON API
 * [OUTPUT]: 对外提供 buildStoryLayers、城市功能与昼夜色板、normalizeCityGrowthYear
 * [POS]: 城市故事图层构建器；城市移动用热区与站点圆点呈现时段客流，城市扩张映射到 GHSL 五年快照
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, SourceSpecification } from 'maplibre-gl';
import { makeVersaTilesSource } from '@/lib/mapSources';
import type { BBox } from '@/lib/types';
import { buildOutsideCityMask, type CityBoundaryGeometry } from '@/lib/cityBoundary';
import type { CityFunctionView, CityTidePeriod, ThematicId } from './types';

type StoryId = Extract<ThematicId, 'cityMemory' | 'natureShape' | 'cityGrowth' | 'cityMovement' | 'cityFunction' | 'dayNight'>;

const lineWidth = ['interpolate', ['linear'], ['zoom'], 8, 0.7, 12, 1.6, 15, 3.2, 17, 5];
const circleRadius = ['interpolate', ['linear'], ['zoom'], 12, 2.4, 14, 4.2, 17, 7];
const circleHaloRadius = ['interpolate', ['linear'], ['zoom'], 12, 5.4, 14, 7.2, 17, 10];
const poiFilter = (values: string[]) => [
  'any',
  ['in', ['get', 'class'], ['literal', values]],
  ['in', ['get', 'subclass'], ['literal', values]],
];

export const CITY_FUNCTION_COLORS = {
  residential: '#5b8d69',
  commercial: '#e99548',
  public: '#4b91ad',
  industrial: '#8b75b8',
} as const;

export const DAY_NIGHT_COLORS = {
  education: '#e9a93c',
  markets: '#4c9a75',
  malls: '#e47b56',
  nightlife: '#6757bf',
  cinema: '#d45f86',
  dayPlaces: '#4488a5',
  foodStay: '#a35f38',
} as const;

export function normalizeCityGrowthYear(year: number): number {
  return Math.max(1975, Math.min(2020, Math.round(year)));
}

function cityGrowthSnapshotYear(year: number): number {
  return Math.max(1975, Math.min(2020, Math.round(year / 5) * 5));
}

function cityBoundaryBounds(geometry: CityBoundaryGeometry): BBox | undefined {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (const position of ring) {
        west = Math.min(west, position[0]);
        south = Math.min(south, position[1]);
        east = Math.max(east, position[0]);
        north = Math.max(north, position[1]);
      }
    }
  }
  return Number.isFinite(west) ? [west, south, east, north] : undefined;
}

export function buildStoryLayers(
  id: StoryId,
  opts: {
    background: string;
    isDark: boolean;
    growthYear?: number;
    cityFunctionView?: CityFunctionView;
    cityTidePeriod?: CityTidePeriod;
    citySlug?: string;
    growthBounds?: BBox;
    growthBoundary?: CityBoundaryGeometry;
  }
): { sources: Record<string, SourceSpecification>; layers: LayerSpecification[] } {
  const ink = opts.isDark ? '#f6f3eb' : '#29251f';
  const layers: LayerSpecification[] = [];
  const sources: Record<string, SourceSpecification> = {};

  if (id === 'cityGrowth') {
    if (!opts.growthBoundary) return { sources, layers };
    const year = cityGrowthSnapshotYear(opts.growthYear ?? 2020);
    const growthSourceId = 'story-growth-ghsl';
    const growthLayerId = 'story-growth-builtup';
    const boundaryFeature = {
      type: 'Feature' as const,
      properties: {},
      geometry: opts.growthBoundary,
    };
    const exactBounds = cityBoundaryBounds(opts.growthBoundary) ?? opts.growthBounds;
    if (!exactBounds) return { sources, layers };
    sources[growthSourceId] = {
      type: 'raster',
      bounds: exactBounds,
      tiles: [`/api/ghsl-tile?year=${year}&bbox={bbox-epsg-3857}`],
      tileSize: 256,
      minzoom: 2,
      maxzoom: 12,
      attribution: '© European Commission, Joint Research Centre (JRC) · GHSL',
    };
    sources['story-growth-city-boundary'] = {
      type: 'geojson',
      data: boundaryFeature as never,
    };
    sources['story-growth-city-mask'] = {
      type: 'geojson',
      data: buildOutsideCityMask(opts.growthBoundary) as never,
    };
    layers.push({
      id: growthLayerId,
      type: 'raster',
      source: growthSourceId,
      paint: { 'raster-opacity': 0.9, 'raster-resampling': 'nearest' },
    }, {
      id: 'story-growth-outside-mask',
      type: 'fill',
      source: 'story-growth-city-mask',
      paint: { 'fill-color': opts.background, 'fill-opacity': 1 },
    }, {
      id: 'story-growth-boundary-casing',
      type: 'line',
      source: 'story-growth-city-boundary',
      minzoom: 4,
      paint: {
        'line-color': opts.isDark ? '#102b3a' : '#f4efe5',
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.2, 10, 2.2, 15, 4],
        'line-opacity': 0.85,
      },
    }, {
      id: 'story-growth-boundary-line',
      type: 'line',
      source: 'story-growth-city-boundary',
      minzoom: 4,
      paint: {
        'line-color': opts.isDark ? '#f2b58f' : '#9e5848',
        'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.65, 10, 1.2, 15, 2.4],
        'line-opacity': 0.98,
      },
    });
    return { sources, layers };
  }

  if (id === 'cityMemory') {
    const heritage = [
      'attraction', 'castle', 'monument', 'memorial', 'museum', 'archaeological_site',
      'ruins', 'fort', 'historic', 'wayside_shrine',
    ];
    layers.push(
      {
        id: 'story-memory-halo',
        type: 'circle',
        source: 'openmaptiles',
        'source-layer': 'poi',
        minzoom: 14,
        filter: poiFilter(heritage) as never,
        paint: {
          'circle-radius': circleHaloRadius as never,
          'circle-color': '#b94e45',
          'circle-opacity': 0.2,
        },
      },
      {
        id: 'story-memory-points',
        type: 'circle',
        source: 'openmaptiles',
        'source-layer': 'poi',
        minzoom: 14,
        filter: poiFilter(heritage) as never,
        paint: {
          'circle-radius': circleRadius as never,
          'circle-color': '#b94e45',
          'circle-stroke-color': opts.background,
          'circle-stroke-width': 1.1,
        },
      },
      {
        id: 'story-memory-labels',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'poi',
        minzoom: 15,
        filter: poiFilter(heritage) as never,
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 10,
          'text-offset': [0, 1.1],
          'text-optional': true,
        },
        paint: { 'text-color': ink, 'text-halo-color': opts.background, 'text-halo-width': 1.4 },
      }
    );
  }

  if (id === 'natureShape') {
    layers.push(
      {
        id: 'story-nature-green',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['wood', 'forest', 'grass', 'farmland', 'scrub', 'wetland']]] as never,
        paint: {
          'fill-color': [
            'match', ['get', 'class'],
            'wood', '#286c50', 'forest', '#286c50', 'wetland', '#498d80',
            'farmland', '#b3a965', '#73a969',
          ] as never,
          'fill-opacity': 0.42,
        },
      },
      {
        id: 'story-nature-parks',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        paint: { 'fill-color': '#58a876', 'fill-opacity': 0.5, 'fill-outline-color': '#438c61' },
      },
      {
        id: 'story-nature-waterways',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        paint: {
          'line-color': '#39a6c7',
          'line-width': lineWidth as never,
          'line-opacity': 0.9,
        },
      },
      {
        id: 'story-nature-water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        paint: { 'fill-color': '#39a6c7', 'fill-opacity': 0.3 },
      }
    );
  }

  if (id === 'cityMovement') {
    sources.versatiles = makeVersaTilesSource() as SourceSpecification;
    const tideLayers: LayerSpecification[] = [];
    if (opts.citySlug && ['newyork', 'london', 'paris'].includes(opts.citySlug)) {
      const query = new URLSearchParams({
        city: opts.citySlug,
        period: opts.cityTidePeriod ?? 'weekday-am',
      });
      sources['story-city-tide'] = {
        type: 'geojson',
        data: `/api/city-tide?${query.toString()}`,
        attribution: cityTideAttribution(opts.citySlug),
      };
      tideLayers.push({
        id: 'story-movement-tide-heatmap',
        type: 'heatmap',
        source: 'story-city-tide',
        filter: ['>', ['get', 'count'], 0],
        maxzoom: 15,
        paint: {
          'heatmap-weight': ['interpolate', ['linear'], ['get', 'intensity'], 0, 0.2, 0.35, 0.7, 1, 1],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 10, 1.4, 14, 2.1],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 10, 9, 18, 12, 26, 15, 34],
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.72, 12, 0.58, 15, 0.34],
          'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(30, 45, 68, 0)',
            0.15, '#416c9a',
            0.38, '#368bb0',
            0.62, '#e3a344',
            0.82, '#ee7044',
            1, '#b82e3b',
          ],
        },
      }, {
        id: 'story-movement-tide-halo',
        type: 'circle',
        source: 'story-city-tide',
        filter: ['>', ['get', 'count'], 0],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'intensity'], 0, 10, 0.5, 22, 1, 38],
          'circle-color': '#ff7954',
          'circle-opacity': ['interpolate', ['linear'], ['get', 'intensity'], 0, 0.2, 0.5, 0.32, 1, 0.46],
          'circle-blur': 0.45,
        },
      }, {
        id: 'story-movement-tide-points',
        type: 'circle',
        source: 'story-city-tide',
        filter: ['>', ['get', 'count'], 0],
        layout: { 'circle-sort-key': ['get', 'intensity'] },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'intensity'], 0, 4.5, 0.25, 7, 0.5, 10, 1, 15],
          'circle-color': ['interpolate', ['linear'], ['get', 'intensity'], 0, '#e76f45', 0.55, '#ed493b', 1, '#a91f3b'],
          'circle-stroke-color': opts.isDark ? '#fff4e8' : '#fffaf1',
          'circle-stroke-width': ['interpolate', ['linear'], ['get', 'intensity'], 0, 0.8, 1, 1.8],
          'circle-opacity': ['interpolate', ['linear'], ['get', 'intensity'], 0, 0.82, 1, 1],
        },
      });
    }
    layers.push(
      {
        id: 'story-movement-major-roads',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]] as never,
        paint: {
          'line-color': '#e77b42',
          'line-width': lineWidth as never,
          'line-opacity': 0.9,
        },
      },
      {
        id: 'story-movement-rail',
        type: 'line',
        source: 'versatiles',
        'source-layer': 'streets',
        filter: ['in', ['get', 'kind'], ['literal', ['rail', 'narrow_gauge', 'light_rail', 'subway', 'tram', 'funicular', 'monorail']]] as never,
        paint: {
          'line-color': '#8259be',
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1, 12, 2, 16, 3.5] as never,
          'line-dasharray': [1.1, 1.5],
          'line-opacity': 0.95,
        },
      },
      {
        id: 'story-movement-ferry',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'ferry'],
        paint: { 'line-color': '#208fae', 'line-width': 2.2, 'line-dasharray': [2, 2], 'line-opacity': 0.85 },
      }
    );
    layers.push(...tideLayers);
  }

  if (id === 'cityFunction') {
    const cityFunctionView = opts.cityFunctionView ?? 'landuse';
    if (cityFunctionView === 'landuse') {
      layers.push({
        id: 'story-function-landuse',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood', 'commercial', 'retail', 'industrial', 'school', 'university', 'college', 'kindergarten', 'hospital', 'civic', 'public', 'government']]] as never,
        paint: {
          'fill-color': [
            'match', ['get', 'class'],
            'commercial', CITY_FUNCTION_COLORS.commercial,
            'retail', CITY_FUNCTION_COLORS.commercial,
            'industrial', CITY_FUNCTION_COLORS.industrial,
            'school', CITY_FUNCTION_COLORS.public,
            'university', CITY_FUNCTION_COLORS.public,
            'college', CITY_FUNCTION_COLORS.public,
            'kindergarten', CITY_FUNCTION_COLORS.public,
            'hospital', CITY_FUNCTION_COLORS.public,
            'civic', CITY_FUNCTION_COLORS.public,
            'public', CITY_FUNCTION_COLORS.public,
            'government', CITY_FUNCTION_COLORS.public,
            CITY_FUNCTION_COLORS.residential,
          ] as never,
          'fill-opacity': 0.46,
          'fill-outline-color': opts.background,
        },
      });
    }

    if (cityFunctionView === 'population') layers.push({
      id: 'story-function-population-heatmap',
      type: 'heatmap',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 5,
      filter: [
        'all',
        ['has', 'rank'],
        ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'hamlet', 'suburb', 'neighbourhood']]],
      ] as never,
      paint: {
        'heatmap-weight': [
          'interpolate', ['linear'], ['to-number', ['get', 'rank'], 10],
          1, 1, 5, 0.72, 10, 0.42,
        ] as never,
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 5, 1.3, 10, 2.4, 14, 3.2] as never,
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 5, 18, 9, 42, 14, 66] as never,
        'heatmap-color': [
          'interpolate', ['linear'], ['heatmap-density'],
          0, 'rgba(35, 59, 120, 0)',
          0.08, 'rgba(36, 111, 190, 0.82)',
          0.24, 'rgba(70, 190, 205, 0.9)',
          0.44, 'rgba(249, 224, 101, 0.94)',
          0.68, 'rgba(245, 137, 65, 0.97)',
          1, 'rgba(190, 35, 55, 0.99)',
        ] as never,
        'heatmap-opacity': 0.98,
      },
    });
  }

  if (id === 'dayNight') {
    const categories = [
      { id: 'education', values: ['school', 'university', 'college', 'kindergarten'], color: DAY_NIGHT_COLORS.education },
      { id: 'markets', values: ['marketplace', 'supermarket', 'farmers_market'], color: DAY_NIGHT_COLORS.markets },
      { id: 'malls', values: ['mall', 'shopping_mall', 'department_store'], color: DAY_NIGHT_COLORS.malls },
      { id: 'nightlife', values: ['bar', 'pub', 'nightclub'], color: DAY_NIGHT_COLORS.nightlife },
      { id: 'cinema', values: ['cinema', 'theatre'], color: DAY_NIGHT_COLORS.cinema },
      { id: 'day-places', values: ['library', 'office', 'cafe'], color: DAY_NIGHT_COLORS.dayPlaces },
      { id: 'food-stay', values: ['restaurant', 'hotel'], color: DAY_NIGHT_COLORS.foodStay },
    ] as const;
    for (const category of categories) {
      layers.push({
        id: `story-rhythm-${category.id}`,
        type: 'circle',
        source: 'openmaptiles',
        'source-layer': 'poi',
        minzoom: 14,
        filter: poiFilter([...category.values]) as never,
        paint: {
          'circle-radius': circleRadius as never,
          'circle-color': category.color,
          'circle-stroke-color': opts.background,
          'circle-stroke-width': 1.2,
          'circle-opacity': 0.92,
        },
      });
    }
  }

  return { sources, layers };
}

function cityTideAttribution(citySlug: string): string {
  if (citySlug === 'newyork') return 'MTA · NY Open Data · TransitLab mirror';
  if (citySlug === 'london') return 'TfL BUSTO · Greater London Authority TfL Bus Stops';
  if (citySlug === 'paris') return 'Île-de-France Mobilités · Open Data';
  return 'Open transport data';
}
