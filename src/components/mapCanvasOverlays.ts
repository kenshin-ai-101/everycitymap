/**
 * [INPUT]: 依赖 maplibre-gl、@/lib/atmosphere、@/lib/mapStyle 与 @/lib/types
 * [OUTPUT]: 对外提供 syncPinnedLocationMarker、syncGpxRouteOnMap、applyMapSolarLight 与 syncGhslGrowthTiles
 * [POS]: components 的 MapCanvas 覆盖层与光源同步器，将选点 Marker、GPX 轨迹、太阳定向光与 GHSL 瓦片热切换从 MapCanvas 宿主解耦
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import * as maplibregl from 'maplibre-gl';
import type { getAtmosphereVisuals } from '@/lib/atmosphere';
import type { GpxRoute } from '@/lib/types';

type AtmosphereVisuals = ReturnType<typeof getAtmosphereVisuals>;

/** 同步地图点击选点的 SVG 大头针 DOM Marker */
export function syncPinnedLocationMarker(
  map: maplibregl.Map,
  currentMarker: maplibregl.Marker | null,
  pinnedLocation: { lat: number; lng: number } | null
): maplibregl.Marker | null {
  if (!pinnedLocation) {
    currentMarker?.remove();
    return null;
  }

  if (!currentMarker) {
    const el = document.createElement('div');
    el.setAttribute('data-testid', 'map-location-pin');
    el.style.cssText =
      'position:relative;width:30px;height:36px;display:flex;align-items:center;justify-content:center;pointer-events:none;';
    el.innerHTML = `
      <span style="position:absolute;bottom:0;left:50%;transform:translateX(-50%);width:14px;height:14px;border-radius:9999px;background:rgba(15,23,42,0.22);filter:blur(2px);"></span>
      <svg viewBox="0 0 28 34" width="28" height="34" style="position:relative;filter:drop-shadow(0 4px 8px rgba(15,23,42,0.34));">
        <path d="M14 2C7.925 2 3 6.925 3 13c0 7.7 9.3 17.5 10.35 18.58a.92.92 0 0 0 1.3 0C15.7 30.5 25 20.7 25 13 25 6.925 20.075 2 14 2Z" fill="#111827" stroke="#ffffff" stroke-width="2.4"/>
        <circle cx="14" cy="13" r="4.1" fill="#ffffff"/>
      </svg>
    `;
    return new maplibregl.Marker({
      element: el,
      anchor: 'bottom',
    })
      .setLngLat([pinnedLocation.lng, pinnedLocation.lat])
      .addTo(map);
  }

  currentMarker.setLngLat([pinnedLocation.lng, pinnedLocation.lat]);
  return currentMarker;
}

/** 同步 GPX 路线轨迹、描边光晕与回放进度头圆点到 MapLibre 图层 */
export function syncGpxRouteOnMap(
  map: maplibregl.Map,
  route: GpxRoute | null | undefined,
  routeProgress: number,
  isDarkUi: boolean
): void {
  const sourceId = 'ecm-gpx-route';
  const haloId = 'ecm-gpx-route-halo';
  const lineId = 'ecm-gpx-route-line';
  const headSrcId = 'ecm-gpx-head';
  const headLayerId = 'ecm-gpx-head-circle';

  if (!route || route.points.length < 2) {
    if (map.getLayer(headLayerId)) map.removeLayer(headLayerId);
    if (map.getSource(headSrcId)) map.removeSource(headSrcId);
    if (map.getLayer(lineId)) map.removeLayer(lineId);
    if (map.getLayer(haloId)) map.removeLayer(haloId);
    if (map.getSource(sourceId)) map.removeSource(sourceId);
    return;
  }

  const clamped = Math.max(0.02, Math.min(1, routeProgress));
  const endIdx = Math.max(2, Math.ceil(route.points.length * clamped));
  const visibleCoords = route.points.slice(0, endIdx).map((pt) => [pt.lng, pt.lat]);
  const headPt = visibleCoords[visibleCoords.length - 1];

  const lineGeoJson = {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'LineString' as const, coordinates: visibleCoords },
  };

  const headGeoJson = {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Point' as const, coordinates: headPt },
  };

  const existing = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
  if (existing) {
    existing.setData(lineGeoJson);
    if (map.getLayer(lineId)) {
      map.setPaintProperty(lineId, 'line-color', route.color);
      map.setPaintProperty(lineId, 'line-width', route.width);
    }
  } else {
    map.addSource(sourceId, { type: 'geojson', data: lineGeoJson });
    map.addLayer({
      id: haloId,
      type: 'line',
      source: sourceId,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isDarkUi ? '#000000' : '#ffffff',
        'line-width': route.width + 4,
        'line-opacity': 0.72,
      },
    });
    map.addLayer({
      id: lineId,
      type: 'line',
      source: sourceId,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': route.color,
        'line-width': route.width,
        'line-opacity': 0.96,
      },
    });
  }

  const existingHead = map.getSource(headSrcId) as maplibregl.GeoJSONSource | undefined;
  if (existingHead) {
    existingHead.setData(headGeoJson);
  } else {
    map.addSource(headSrcId, { type: 'geojson', data: headGeoJson });
    map.addLayer({
      id: headLayerId,
      type: 'circle',
      source: headSrcId,
      paint: {
        'circle-radius': 6.5,
        'circle-color': route.color,
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#ffffff',
      },
    });
  }
}

/** 将大气太阳方向光参数安全写入 MapLibre */
export function applyMapSolarLight(map: maplibregl.Map, visuals: AtmosphereVisuals): void {
  try {
    map.setLight({
      anchor: 'map',
      color: visuals.lightColor,
      intensity: visuals.lightIntensity,
      position: visuals.lightPosition,
    });
  } catch {
    // ignore during style transitions
  }
}

/** 热更新 GHSL 城市扩张栅格瓦片 URL，避免整套样式重建 */
export function syncGhslGrowthTiles(
  map: maplibregl.Map,
  nextStyle: maplibregl.StyleSpecification
): void {
  const sourceSpec = nextStyle.sources?.['story-growth-ghsl'];
  if (sourceSpec?.type !== 'raster' || !sourceSpec.tiles) return;
  const source = map.getSource<maplibregl.RasterTileSource>('story-growth-ghsl');
  if (source && JSON.stringify(source.serialize().tiles) !== JSON.stringify(sourceSpec.tiles)) {
    source.setTiles(sourceSpec.tiles);
  }
}
