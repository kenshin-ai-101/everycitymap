/**
 * [INPUT]: 依赖 MapLibre 样式类型与底图 OpenFreeMap / VersaTiles Shortbread 矢量源
 * [OUTPUT]: 对外提供 buildStoryLayers，为五个城市故事方向构造数据驱动的叠加图层
 * [POS]: 复用底图已加载的 OSM 地形、土地利用、POI、聚居地与道路数据，不额外请求新服务
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, SourceSpecification } from 'maplibre-gl';
import { makeVersaTilesSource } from '@/lib/mapSources';
import type { ThematicId } from './types';

type StoryId = Extract<ThematicId, 'cityMemory' | 'natureShape' | 'cityMovement' | 'cityFunction' | 'dayNight'>;

const lineWidth = ['interpolate', ['linear'], ['zoom'], 8, 0.7, 12, 1.6, 15, 3.2, 17, 5];
const circleRadius = ['interpolate', ['linear'], ['zoom'], 12, 2.4, 14, 4.2, 17, 7];
const circleHaloRadius = ['interpolate', ['linear'], ['zoom'], 12, 5.4, 14, 7.2, 17, 10];
const poiFilter = (values: string[]) => [
  'any',
  ['in', ['get', 'class'], ['literal', values]],
  ['in', ['get', 'subclass'], ['literal', values]],
];

export function buildStoryLayers(
  id: StoryId,
  opts: { background: string; isDark: boolean }
): { sources: Record<string, SourceSpecification>; layers: LayerSpecification[] } {
  const ink = opts.isDark ? '#f6f3eb' : '#29251f';
  const layers: LayerSpecification[] = [];
  const sources: Record<string, SourceSpecification> = {};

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
  }

  if (id === 'cityFunction') {
    layers.push(
      {
        id: 'story-function-landuse',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        filter: ['in', ['get', 'class'], ['literal', ['residential', 'suburb', 'neighbourhood', 'commercial', 'retail', 'industrial', 'school', 'university', 'college', 'kindergarten', 'hospital']]] as never,
        paint: {
          'fill-color': [
            'match', ['get', 'class'],
            'commercial', '#e99548', 'retail', '#e99548', 'industrial', '#8b75b8',
            'school', '#4b91ad', 'university', '#4b91ad', 'college', '#4b91ad', 'kindergarten', '#4b91ad', 'hospital', '#c36f83',
            '#5b8d69',
          ] as never,
          'fill-opacity': 0.38,
          'fill-outline-color': opts.background,
        },
      },
      {
        id: 'story-function-population',
        type: 'circle',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 5,
        filter: [
          'all',
          ['has', 'rank'],
          ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'hamlet', 'suburb', 'neighbourhood']]],
        ] as never,
        paint: {
          'circle-radius': [
            'interpolate', ['linear'], ['to-number', ['get', 'rank'], 10],
            1, 13, 10, 3,
          ] as never,
          'circle-color': '#d84d55',
          'circle-opacity': 0.24,
          'circle-stroke-color': '#d84d55',
          'circle-stroke-opacity': 0.8,
          'circle-stroke-width': 1.2,
        },
      }
    );
  }

  if (id === 'dayNight') {
    const daytime = ['school', 'university', 'college', 'marketplace', 'library', 'office', 'cafe'];
    const nighttime = ['bar', 'pub', 'nightclub', 'cinema', 'theatre', 'restaurant', 'hotel'];
    for (const [suffix, values, color] of [
      ['day', daytime, '#e9a93c'],
      ['night', nighttime, '#6757bf'],
    ] as const) {
      layers.push({
        id: `story-rhythm-${suffix}`,
        type: 'circle',
        source: 'openmaptiles',
        'source-layer': 'poi',
        minzoom: 14,
        filter: poiFilter([...values]) as never,
        paint: {
          'circle-radius': circleRadius as never,
          'circle-color': color,
          'circle-stroke-color': opts.background,
          'circle-stroke-width': 1.2,
          'circle-opacity': 0.92,
        },
      });
    }
  }

  return { sources, layers };
}
