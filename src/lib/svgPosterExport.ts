/**
 * [INPUT]: 依赖 maplibre-gl、./mapStyle、./mapProtocols、./webglSupport、./deconstructCapture、./exportPackaging、./svgPosterBuilder、./themes 与 ./types
 * [OUTPUT]: 对外提供 RenderVectorSvgOptions 与 renderVectorPosterSvgBlob（从离屏矢量瓦片提取真矢量路径并输出分层可编辑 SVG Blob）
 * [POS]: lib 的 MapLibre 矢量瓦片抽取与分层 SVG 导出管线，由 useFlatExportController 按需调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as maplibregl from 'maplibre-gl';
import type { CustomStoryPin, ProjectedPosterPin } from './customStoryPins';
import { waitForMapIdle } from './deconstructCapture';
import { formatCoordinates } from './exportPackaging';
import { ensureMapProtocols } from './mapProtocols';
import { buildMapStyle, getRoadWeightFactor, isNeonGlowActive } from './mapStyle';
import {
  buildVectorPosterSvg,
  computeSvgBleedGeometry,
  computeSvgPosterLayout,
  pointsToSvgPolylinePath,
  ringsToSvgPolygonPath,
  type SvgLayerBuckets,
} from './svgPosterBuilder';
import { getEffectiveThemeColors, getTheme } from './themes';
import type {
  CameraState,
  GpxRoute,
  MapLayerVisibility,
  PosterFontStyle,
  PosterOverlayStyle,
  ThemeColorTriplet,
  ThemeId,
} from './types';
import { createMapLibreWithFallback } from './webglSupport';

export interface RenderVectorSvgOptions {
  /** 目标印刷像素宽高与 DPI，用于计算精确物理毫米尺寸 */
  targetWidthPx: number;
  targetHeightPx: number;
  dpi?: number;
  camera: CameraState;
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  layers: MapLayerVisibility;
  route?: GpxRoute | null;
  customPins?: CustomStoryPin[];
  showJourneyLine?: boolean;
  posterStyle?: PosterOverlayStyle;
  edgeFade?: boolean;
  posterFont?: PosterFontStyle;
  title: string;
  showCityName?: boolean;
  subtitle: string;
  showCoords: boolean;
  /** 可选开启专业印厂 3mm 出血区、外置裁切线与四边套准标 */
  includePrintMarks?: boolean;
  bleedMm?: number;
  onProgress?: (pct: number) => void;
}

const MAJOR_ROAD_CLASSES = new Set(['trunk', 'primary', 'secondary']);
const MOTORWAY_CLASSES = new Set(['motorway']);
const PARK_CLASSES = new Set(['park', 'wood', 'forest', 'grass', 'meadow', 'wetland', 'garden']);

function projectRing(
  map: maplibregl.Map,
  coords: number[][],
  offsetX: number,
  offsetY: number
): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < coords.length; i++) {
    const pt = map.project([coords[i][0], coords[i][1]]);
    out.push([pt.x + offsetX, pt.y + offsetY]);
  }
  return out;
}

/** 离屏加载矢量瓦片并提取分层可编辑真矢量 SVG 海报（适配 Figma / Illustrator / 绘图仪 / 激光雕刻） */
export async function renderVectorPosterSvgBlob(
  opts: RenderVectorSvgOptions
): Promise<Blob> {
  const {
    targetWidthPx,
    targetHeightPx,
    dpi = 300,
    camera,
    themeId,
    customColors,
    layers,
    route,
    customPins = [],
    showJourneyLine = true,
    posterStyle = 'gallery',
    edgeFade = false,
    posterFont = 'serif',
    title,
    showCityName = true,
    subtitle,
    showCoords,
    includePrintMarks = false,
    bleedMm = 0,
    onProgress,
  } = opts;

  onProgress?.(12);
  const aspect = targetWidthPx / Math.max(1, targetHeightPx);
  const svgW = aspect >= 1 ? 1200 : Math.round(1200 * aspect);
  const svgH = aspect >= 1 ? Math.round(1200 / aspect) : 1200;
  const { padX, padTop, mapW, mapH } = computeSvgPosterLayout(svgW, svgH, posterStyle);
  const physicalWidthMm = (targetWidthPx / Math.max(72, dpi)) * 25.4;
  const physicalHeightMm = (targetHeightPx / Math.max(72, dpi)) * 25.4;
  const bleedGeom = computeSvgBleedGeometry(
    svgW,
    svgH,
    physicalWidthMm,
    physicalHeightMm,
    bleedMm,
    includePrintMarks
  );
  // 满幅版式开启印刷出血时将离屏 MapLibre 容器四周扩展 bleedPx，让真实道路与水系延展入出血区
  const isFullBleedMap = padX === 0 && padTop === 0 && mapW === svgW && mapH === svgH;
  const extraBleedPx = isFullBleedMap && bleedGeom.bleedPx > 0 ? Math.ceil(bleedGeom.bleedPx) : 0;
  const captureW = mapW + extraBleedPx * 2;
  const captureH = mapH + extraBleedPx * 2;
  const projOffsetX = padX - extraBleedPx;
  const projOffsetY = padTop - extraBleedPx;

  const container = document.createElement('div');
  container.style.cssText = `position:fixed;left:-10000px;top:0;width:${captureW}px;height:${captureH}px;pointer-events:none;opacity:0;`;
  document.body.appendChild(container);

  const theme = getTheme(themeId);
  const [effBg, effWater] = getEffectiveThemeColors(themeId, customColors);
  const style = buildMapStyle(themeId, {
    mode: '2d',
    layers: { ...layers, hideAllLabels: true },
    isolatedLayer: 'all',
    includeTerrainDem: false,
    customColors,
  });

  let map: maplibregl.Map | null = null;
  try {
    if (typeof window !== 'undefined') {
      maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
      ensureMapProtocols();
    }
    map = createMapLibreWithFallback({
      container,
      style,
      center: [camera.lng, camera.lat],
      zoom: camera.zoom,
      bearing: camera.bearing,
      pitch: 0,
      interactive: false,
      attributionControl: false,
      pixelRatio: 1,
      fadeDuration: 0,
    });

    onProgress?.(35);
    await waitForMapIdle(map, 16000);
    onProgress?.(68);

    const buckets: SvgLayerBuckets = {
      water: [],
      waterways: [],
      parks: [],
      buildings: [],
      roadsMinor: [],
      roadsMajor: [],
      roadsMotorway: [],
      route: [],
    };
    const seen = new Set<string>();
    const addUnique = (target: string[], d: string) => {
      if (!d || seen.has(d)) return;
      seen.add(d);
      target.push(d);
    };

    const rendered = map.queryRenderedFeatures();
    for (const feat of rendered) {
      const srcLayer = feat.sourceLayer || '';
      const geom = feat.geometry;
      if (!geom) continue;
      const cls = String((feat.properties as Record<string, unknown> | undefined)?.class ?? '');

      if (geom.type === 'Polygon' || geom.type === 'MultiPolygon') {
        let bucket: string[] | null = null;
        if (srcLayer === 'water') bucket = buckets.water;
        else if (srcLayer === 'building' && layers.showBuildings) bucket = buckets.buildings;
        else if (
          srcLayer === 'park' ||
          ((srcLayer === 'landcover' || srcLayer === 'landuse') && PARK_CLASSES.has(cls))
        ) {
          bucket = buckets.parks;
        }
        if (!bucket) continue;

        const polys: number[][][][] =
          geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
        for (const poly of polys) {
          const projected = poly.map((ring: number[][]) =>
            projectRing(map!, ring, projOffsetX, projOffsetY)
          );
          addUnique(bucket, ringsToSvgPolygonPath(projected));
        }
      } else if (
        (geom.type === 'LineString' || geom.type === 'MultiLineString') &&
        (srcLayer === 'transportation' || srcLayer === 'waterway')
      ) {
        const target =
          srcLayer === 'waterway'
            ? buckets.waterways!
            : MOTORWAY_CLASSES.has(cls)
              ? buckets.roadsMotorway
              : MAJOR_ROAD_CLASSES.has(cls)
                ? buckets.roadsMajor
                : buckets.roadsMinor;
        const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
        for (const line of lines) {
          const projected = projectRing(map!, line, projOffsetX, projOffsetY);
          addUnique(target, pointsToSvgPolylinePath(projected));
        }
      }
    }

    if (route && route.points.length >= 2) {
      const routePts = route.points.map((pt) => {
        const p = map!.project([pt.lng, pt.lat]);
        return [p.x + projOffsetX, p.y + projOffsetY] as [number, number];
      });
      addUnique(buckets.route, pointsToSvgPolylinePath(routePts));
    }

    const projectedPins: ProjectedPosterPin[] = customPins.map((pin, index) => {
      const pt = map!.project([pin.lng, pin.lat]);
      return { x: pt.x + projOffsetX, y: pt.y + projOffsetY, index, pin };
    });

    onProgress?.(88);
    const svgString = buildVectorPosterSvg(buckets, {
      width: svgW,
      height: svgH,
      physicalWidthMm,
      physicalHeightMm,
      padX,
      padTop,
      mapW,
      mapH,
      palette: {
        background: effBg,
        matBackground: theme.isDarkUi ? '#0d1016' : '#fbfaf7',
        water: effWater,
        park: theme.palette.park,
        buildingFill: theme.palette.buildingFill,
        buildingStroke: theme.palette.buildingStroke,
        roadMinor: theme.palette.roadMinor,
        roadMajor: theme.palette.roadPrimary,
        roadMotorway: theme.palette.roadMotorway,
        routeColor: route?.color ?? '#e11d48',
        ink: theme.isDarkUi ? '#f4f6fa' : '#14171c',
        mutedInk: theme.isDarkUi ? '#a8b0bf' : '#58606d',
        ruleInk: theme.isDarkUi ? '#303642' : '#d5d2ca',
        isDarkUi: theme.isDarkUi,
      },
      title,
      showCityName,
      subtitle,
      coordinatesText: formatCoordinates(camera.lat, camera.lng),
      showCoords,
      posterFont,
      posterStyle,
      edgeFade,
      themeName: theme.name,
      projectedPins,
      showJourneyLine,
      roadWeightFactor: getRoadWeightFactor(layers.roadWeight),
      neonGlow: isNeonGlowActive(themeId, theme.isDarkUi, layers.neonGlow),
      includePrintMarks,
      bleedMm,
    });

    onProgress?.(100);
    return new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  } finally {
    if (map) map.remove();
    container.remove();
  }
}
