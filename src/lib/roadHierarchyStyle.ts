/**
 * [INPUT]: 依赖 ./themes 的 getTheme/getEffectiveThemeColors/mixHex，依赖 ./mapSources 的 OFM 矢量源与字形，
 *          依赖 ./sectionAxes 的 ROAD_HIERARCHY_LAYERS（前缀），依赖 ./types
 * [OUTPUT]: 对外提供 buildRoadHierarchyStyle（路网等级剖面切片样式）
 * [POS]: lib 的第二条剖面切分轴样式，与 deconstructStyle（垂直剖面）并列，由 captureDeconstructPlates 按轴选用；
 *        每层只画一个 OSM 道路等级，图层 id 以该层前缀命名，逐层截图按前缀筛选
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { getEffectiveThemeColors, getTheme, mixHex } from './themes';
import { makeVectorSource, OPENFREEMAP_GLYPHS } from './mapSources';
import { ROAD_HIERARCHY_LAYERS } from './sectionAxes';
import type { RoadTierId, ThemeColorTriplet, ThemeId } from './types';

interface TierSpec {
  classes: string[];
  color: string;
  /** 线宽停靠点：[zoom, width, …] */
  width: number[];
  dash?: number[];
  casing?: string;
}

export function buildRoadHierarchyStyle(
  themeId: ThemeId,
  customColors?: ThemeColorTriplet
): StyleSpecification {
  const theme = getTheme(themeId);
  const p = theme.palette;
  const dark = theme.isDarkUi;
  const [cBase, , cAccent] = getEffectiveThemeColors(themeId, customColors);
  // 低等级道路在主题里接近底色；单独成层时加墨，保证在图板底色上可读
  const ink = dark ? '#ffffff' : '#1f2328';
  const accent = (c: string) => (customColors ? mixHex(c, cAccent, 0.35) : c);

  const tiers: Record<RoadTierId, TierSpec> = {
    roadPaths: {
      classes: ['path', 'track'],
      color: mixHex(p.roadService, ink, 0.35),
      width: [10, 0.5, 13, 0.9, 15, 1.4],
      dash: [2, 1.5],
    },
    roadLanes: {
      classes: ['minor', 'service'],
      color: mixHex(p.roadMinor, ink, 0.3),
      width: [10, 0.6, 13, 1.1, 15, 1.9],
    },
    roadLocal: {
      classes: ['tertiary'],
      color: mixHex(mixHex(p.roadSecondary, p.roadMinor, 0.4), ink, 0.15),
      width: [9, 0.9, 12, 1.6, 15, 2.8],
    },
    roadCollector: {
      classes: ['secondary'],
      color: p.roadSecondary,
      width: [8, 1.1, 12, 2.1, 15, 3.6],
    },
    roadArterial: {
      classes: ['primary', 'trunk'],
      color: accent(p.roadPrimary),
      width: [7, 1.4, 12, 2.8, 15, 4.8],
    },
    roadExpress: {
      classes: ['motorway'],
      color: accent(p.roadMotorway),
      width: [6, 1.8, 12, 3.6, 15, 6.2],
      casing: cBase,
    },
  };

  const layers: LayerSpecification[] = [];
  for (const meta of ROAD_HIERARCHY_LAYERS) {
    const spec = tiers[meta.id as RoadTierId];
    const filter = [
      'all',
      ['==', ['geometry-type'], 'LineString'],
      ['in', ['get', 'class'], ['literal', spec.classes]],
    ];
    const width = ['interpolate', ['linear'], ['zoom'], ...spec.width];
    if (spec.casing) {
      const casingWidth = spec.width.map((v, i) => (i % 2 === 1 ? v + 1.6 : v));
      layers.push({
        id: `${meta.prefix}casing`,
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        filter: filter as never,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': spec.casing,
          'line-width': ['interpolate', ['linear'], ['zoom'], ...casingWidth] as never,
        },
      });
    }
    layers.push({
      id: `${meta.prefix}line`,
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: filter as never,
      layout: { 'line-cap': spec.dash ? 'butt' : 'round', 'line-join': 'round' },
      paint: {
        'line-color': spec.color,
        'line-width': width as never,
        ...(spec.dash ? { 'line-dasharray': spec.dash } : {}),
      },
    });
  }

  return {
    version: 8,
    name: `EveryCityMap Road Hierarchy · ${theme.name}`,
    glyphs: OPENFREEMAP_GLYPHS,
    sources: { openmaptiles: makeVectorSource() },
    layers,
  };
}
