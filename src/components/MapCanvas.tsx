/**
 * [INPUT]: 依赖 maplibre-gl，依赖 @/lib/mapStyle 的 buildMapStyle，依赖 @/lib/mapProtocols、@/lib/webglSupport，依赖 @/lib/atmosphere、@/lib/gpx、@/lib/customStoryPins，依赖专题状态与城市 slug，依赖 ./I18nProvider
 * [OUTPUT]: 对外提供 MapCanvas 组件与 MapCanvasHandle（相机、截图、反投影、要素查询，内置 WebGL2 分级降级、自定义地标钉同步与无 WebGL 兜底提示）
 * [POS]: components 的实时地图封装，被 HomeExperience、StudioWorkspace 与 StudioCompareOverlay 持有；地图样式按专题与城市身份更新，潮汐时段驱动客流源切换
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getTheme } from '@/lib/themes';
import { buildMapStyle } from '@/lib/mapStyle';
import { ensureMapProtocols } from '@/lib/mapProtocols';
import {
  createMapLibreWithFallback,
  extractWebglErrorDetail,
} from '@/lib/webglSupport';
import { computeSolarInfo, getAtmosphereVisuals } from '@/lib/atmosphere';
import { syncStoryPinsOnMap, type CustomStoryPin } from '@/lib/customStoryPins';
import { getRouteBounds } from '@/lib/gpx';
import { useI18n } from './I18nProvider';
import { WeatherOverlay } from './WeatherOverlay';
import type { ThematicState } from '@/lib/thematic';
import type { CityBoundaryGeometry } from '@/lib/cityBoundary';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  GpxRoute,
  LayerGroupId,
  MapLayerVisibility,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';

export interface MapCanvasHandle {
  flyTo: (cam: Partial<CameraState>, duration?: number) => void;
  jumpTo: (cam: Partial<CameraState>) => void;
  fitBbox: (bbox: BBox, pitch?: number, duration?: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  rotateBy: (deltaDeg: number) => void;
  getCamera: () => CameraState;
  getViewportSize: () => { width: number; height: number };
  unprojectRectToBbox: (rect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  }) => BBox | null;
  getCanvasElement: () => HTMLCanvasElement | null;
  fitRoute: (route: GpxRoute) => void;
  captureThumbnail: () => string | undefined;
  /** 读取某数据源在当前已加载瓦片中的要素（专题统计用） */
  querySourceFeatures: (
    sourceId: string,
    sourceLayer: string,
    filter?: maplibregl.FilterSpecification
  ) => maplibregl.GeoJSONFeature[];
  getVisibleBounds: () => { west: number; south: number; east: number; north: number } | null;
  getZoom: () => number;
  subscribeMove: (fn: (cam: CameraState) => void) => () => void;
}

interface MapCanvasProps {
  initialCamera: CameraState;
  initialBbox?: BBox;
  cityBounds?: BBox;
  citySlug?: string;
  cityBoundary?: CityBoundaryGeometry | null;
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  isolatedLayer: LayerGroupId;
  thematic?: ThematicState;
  atmosphere: AtmosphereState;
  timezone: string;
  route?: GpxRoute | null;
  routeProgress?: number; // 0..1 for animated GPX playback
  pinnedLocation?: { lat: number; lng: number } | null;
  customPins?: CustomStoryPin[];
  showJourneyLine?: boolean;
  pinPlacementMode?: boolean;
  interactive?: boolean;
  onCameraChange?: (cam: CameraState) => void;
  onMapClick?: (coords: { lat: number; lng: number }) => void;
  onMapReady?: () => void;
  /** 地图渲染静止（瓦片加载完毕）时触发，用于刷新专题统计 */
  onMapIdle?: () => void;
  className?: string;
}

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(
  function MapCanvas(
    {
      initialCamera,
      initialBbox,
      cityBounds,
      citySlug,
      cityBoundary,
      themeId,
      customColors,
      mode,
      layers,
      isolatedLayer,
      thematic,
      atmosphere,
      timezone,
      route,
      routeProgress = 1,
      pinnedLocation = null,
      customPins,
      showJourneyLine = true,
      pinPlacementMode = false,
      interactive = true,
      onCameraChange,
      onMapClick,
      onMapReady,
      onMapIdle,
      className = '',
    },
    ref
  ) {
    const { m } = useI18n();
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);
    const pinMarkerRef = useRef<maplibregl.Marker | null>(null);
    const styleLoadedRef = useRef(false);
    const [styleRevision, setStyleRevision] = useState(0);
    const [webglError, setWebglError] = useState<string | null>(null);
    const [retryTick, setRetryTick] = useState(0);
    const onCameraChangeRef = useRef(onCameraChange);
    const onMapClickRef = useRef(onMapClick);
    const onMapReadyRef = useRef(onMapReady);
    const onMapIdleRef = useRef(onMapIdle);
    onCameraChangeRef.current = onCameraChange;
    onMapClickRef.current = onMapClick;
    onMapReadyRef.current = onMapReady;
    onMapIdleRef.current = onMapIdle;

    const theme = useMemo(() => getTheme(themeId), [themeId]);

    const solar = useMemo(
      () =>
        computeSolarInfo(
          initialCamera.lat,
          initialCamera.lng,
          atmosphere.month,
          atmosphere.minutes,
          timezone
        ),
      [initialCamera.lat, initialCamera.lng, atmosphere.month, atmosphere.minutes, timezone]
    );

    const visuals = useMemo(
      () => getAtmosphereVisuals(atmosphere, solar, theme.isDarkUi),
      [atmosphere, solar, theme.isDarkUi]
    );

    // Initialize MapLibre once (or on explicit user retry after GPU recovery)
    useEffect(() => {
      if (!containerRef.current) return;

      if (typeof window !== 'undefined') {
        maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
        ensureMapProtocols();
      }

      const style = buildMapStyle(themeId, {
        mode,
        layers,
        isolatedLayer,
        includeTerrainDem: true,
        customColors,
        thematic,
        cityBounds,
        citySlug,
        cityBoundary,
      });

      let map: maplibregl.Map;
      try {
        map = createMapLibreWithFallback({
          container: containerRef.current,
          style,
          center: [initialCamera.lng, initialCamera.lat],
          zoom: initialCamera.zoom,
          bearing: initialCamera.bearing,
          pitch: mode === '3d' ? initialCamera.pitch : 0,
          interactive,
          attributionControl: false,
          maxPitch: 75,
          canvasContextAttributes: {
            antialias: true,
            preserveDrawingBuffer: true,
          },
        });
      } catch (err) {
        const detail = extractWebglErrorDetail(err);
        queueMicrotask(() => setWebglError(detail ?? 'WebGL2 unavailable'));
        return;
      }

      queueMicrotask(() => setWebglError(null));

      const canvasEl = map.getCanvas();
      const onContextLost = (event: Event) => {
        event.preventDefault();
      };
      const onContextRestored = () => {
        setWebglError(null);
        map.triggerRepaint();
      };
      canvasEl.addEventListener('webglcontextlost', onContextLost, false);
      canvasEl.addEventListener('webglcontextrestored', onContextRestored, false);

      // Only fitBounds on load if initialBbox was explicitly provided for a searched non-curated place
      if (initialBbox) {
        map.once('load', () => {
          const cam = map.cameraForBounds(
            [
              [initialBbox[0], initialBbox[1]],
              [initialBbox[2], initialBbox[3]],
            ],
            { padding: 32, maxZoom: 13.5 }
          );
          if (cam) {
            map.jumpTo({
              center: cam.center,
              zoom: cam.zoom,
              pitch: mode === '3d' ? initialCamera.pitch : 0,
              bearing: initialCamera.bearing,
            });
          }
        });
      }

      map.addControl(
        new maplibregl.AttributionControl({ compact: true }),
        'bottom-right'
      );

      map.on('style.load', () => {
        styleLoadedRef.current = true;
        setStyleRevision((revision) => revision + 1);
        try {
          map.setLight({
            anchor: 'map',
            color: visuals.lightColor,
            intensity: visuals.lightIntensity,
            position: visuals.lightPosition,
          });
        } catch {
          // ignore
        }
      });

      map.on('load', () => {
        onMapReadyRef.current?.();
      });
      map.on('idle', () => {
        onMapIdleRef.current?.();
      });

      const emitCamera = () => {
        const c = map.getCenter();
        onCameraChangeRef.current?.({
          lng: c.lng,
          lat: c.lat,
          zoom: map.getZoom(),
          bearing: map.getBearing(),
          pitch: map.getPitch(),
        });
      };

      map.on('moveend', emitCamera);
      map.on('click', (e) => {
        onMapClickRef.current?.({
          lat: e.lngLat.lat,
          lng: e.lngLat.lng,
        });
      });

      mapRef.current = map;

      return () => {
        canvasEl.removeEventListener('webglcontextlost', onContextLost);
        canvasEl.removeEventListener('webglcontextrestored', onContextRestored);
        pinMarkerRef.current?.remove();
        pinMarkerRef.current = null;
        styleLoadedRef.current = false;
        map.remove();
        mapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [retryTick]);

    // Render sleek location pin marker when user clicks any coordinate on the map
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      if (!pinnedLocation) {
        pinMarkerRef.current?.remove();
        pinMarkerRef.current = null;
        return;
      }

      if (!pinMarkerRef.current) {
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
        pinMarkerRef.current = new maplibregl.Marker({
          element: el,
          anchor: 'bottom',
        })
          .setLngLat([pinnedLocation.lng, pinnedLocation.lat])
          .addTo(map);
      } else {
        pinMarkerRef.current.setLngLat([pinnedLocation.lng, pinnedLocation.lat]);
      }
    }, [pinnedLocation]);

    // Update style when theme, customColors, mode, layers, or isolatedLayer changes
    const firstRenderRef = useRef(true);
    const customColorKey = customColors ? customColors.join('|') : '';
    const thematicKey = thematic
      ? JSON.stringify({
          ...thematic,
          cityGrowthYear: thematic.id === 'cityGrowth' ? undefined : thematic.cityGrowthYear,
        })
      : '';
    useEffect(() => {
      if (firstRenderRef.current) {
        firstRenderRef.current = false;
        return;
      }
      const map = mapRef.current;
      if (!map) return;

      const nextStyle = buildMapStyle(themeId, {
        mode,
        layers,
        isolatedLayer,
        includeTerrainDem: true,
        customColors,
        thematic,
        cityBounds,
        citySlug,
        cityBoundary,
      });

      styleLoadedRef.current = false;
      map.setStyle(nextStyle, { diff: true });
      // thematicKey and customColorKey represent the serialized style inputs.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [themeId, customColorKey, mode, layers, isolatedLayer, thematicKey, cityBounds, cityBoundary, citySlug]);

    // GHSL snapshots share one source. Changing year swaps only its tile URL, not the map style.
    const cityGrowthYear = thematic?.id === 'cityGrowth' ? thematic.cityGrowthYear : null;
    useEffect(() => {
      const map = mapRef.current;
      if (cityGrowthYear === null || !map || !styleLoadedRef.current) return;
      const nextStyle = buildMapStyle(themeId, {
        mode,
        layers,
        isolatedLayer,
        includeTerrainDem: true,
        customColors,
        thematic,
        cityBounds,
        citySlug,
        cityBoundary,
      });
      const sourceSpec = nextStyle.sources?.['story-growth-ghsl'];
      if (sourceSpec?.type !== 'raster' || !sourceSpec.tiles) return;
      const source = map.getSource<maplibregl.RasterTileSource>('story-growth-ghsl');
      if (source && JSON.stringify(source.serialize().tiles) !== JSON.stringify(sourceSpec.tiles)) {
        source.setTiles(sourceSpec.tiles);
      }
      // Style changes trigger styleRevision; thematic year changes trigger cityGrowthYear.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cityGrowthYear, styleRevision]);

    // Update directional light smoothly when atmosphere changes
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      const applyLight = () => {
        try {
          map.setLight({
            anchor: 'map',
            color: visuals.lightColor,
            intensity: visuals.lightIntensity,
            position: visuals.lightPosition,
          });
        } catch {
          // ignore
        }
      };
      if (map.isStyleLoaded()) applyLight();
      else map.once('style.load', applyLight);
    }, [visuals]);

    // Sync GPX route overlay onto map
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      const syncRoute = () => {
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
        const visibleCoords = route.points
          .slice(0, endIdx)
          .map((pt) => [pt.lng, pt.lat]);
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
              'line-color': theme.isDarkUi ? '#000000' : '#ffffff',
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
      };

      if (map.isStyleLoaded()) {
        syncRoute();
      } else {
        map.once('style.load', syncRoute);
      }
    }, [route, routeProgress, theme.isDarkUi, themeId, mode, layers, isolatedLayer]);

    // Sync user custom story pins & journey line onto map
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      const run = () =>
        syncStoryPinsOnMap(map, customPins ?? [], showJourneyLine, theme.isDarkUi);
      if (map.isStyleLoaded()) run();
      else map.once('style.load', run);
    }, [customPins, showJourneyLine, theme.isDarkUi, styleRevision]);

    useImperativeHandle(ref, () => ({
      flyTo: (cam, duration = 1200) => {
        const map = mapRef.current;
        if (!map) return;
        map.flyTo({
          center:
            cam.lng !== undefined && cam.lat !== undefined
              ? [cam.lng, cam.lat]
              : undefined,
          zoom: cam.zoom,
          bearing: cam.bearing,
          pitch: cam.pitch,
          duration,
          essential: true,
        });
      },
      jumpTo: (cam) => {
        const map = mapRef.current;
        if (!map) return;
        map.jumpTo({
          center:
            cam.lng !== undefined && cam.lat !== undefined
              ? [cam.lng, cam.lat]
              : undefined,
          zoom: cam.zoom,
          bearing: cam.bearing,
          pitch: cam.pitch,
        });
      },
      fitBbox: (bbox, pitch = 35, duration = 1200) => {
        const map = mapRef.current;
        if (!map) return;
        // Compute flat bounds camera first so 35° pitch doesn't over-zoom-out the metropolitan overview
        const cam = map.cameraForBounds(
          [
            [bbox[0], bbox[1]],
            [bbox[2], bbox[3]],
          ],
          { padding: 36, maxZoom: 13.5 }
        );
        if (cam) {
          map.flyTo({
            center: cam.center,
            zoom: cam.zoom,
            pitch,
            bearing: 0,
            duration,
            essential: true,
          });
        }
      },
      zoomIn: () => mapRef.current?.zoomIn({ duration: 300 }),
      zoomOut: () => mapRef.current?.zoomOut({ duration: 300 }),
      rotateBy: (deltaDeg) => {
        const map = mapRef.current;
        if (!map) return;
        map.rotateTo(map.getBearing() + deltaDeg, { duration: 400 });
      },
      getCamera: () => {
        const map = mapRef.current;
        if (!map) return initialCamera;
        const c = map.getCenter();
        return {
          lng: c.lng,
          lat: c.lat,
          zoom: map.getZoom(),
          bearing: map.getBearing(),
          pitch: map.getPitch(),
        };
      },
      getViewportSize: () => {
        const el = containerRef.current;
        return {
          width: el?.clientWidth || 1440,
          height: el?.clientHeight || 900,
        };
      },
      unprojectRectToBbox: (rect) => {
        const map = mapRef.current;
        const el = containerRef.current;
        if (!map || !el) return null;
        const cRect = el.getBoundingClientRect();
        const pts: [number, number][] = [
          [rect.left - cRect.left, rect.top - cRect.top],
          [rect.right - cRect.left, rect.top - cRect.top],
          [rect.left - cRect.left, rect.bottom - cRect.top],
          [rect.right - cRect.left, rect.bottom - cRect.top],
        ];
        const lngLats = pts.map(([x, y]) => map.unproject([x, y]));
        const lngs = lngLats.map((p) => p.lng);
        const lats = lngLats.map((p) => p.lat);
        return [
          Math.min(...lngs),
          Math.min(...lats),
          Math.max(...lngs),
          Math.max(...lats),
        ];
      },
      getCanvasElement: () => mapRef.current?.getCanvas() ?? null,
      fitRoute: (r) => {
        const map = mapRef.current;
        if (!map || r.points.length < 2) return;
        map.fitBounds(getRouteBounds(r.points), {
          padding: { top: 90, bottom: 110, left: 120, right: 120 },
          duration: 1100,
        });
      },
      captureThumbnail: () => {
        const c = mapRef.current?.getCanvas();
        if (!c) return undefined;
        try {
          const thumb = document.createElement('canvas');
          thumb.width = 320;
          thumb.height = 200;
          const ctx = thumb.getContext('2d');
          if (!ctx) return undefined;
          ctx.drawImage(c, 0, 0, 320, 200);
          return thumb.toDataURL('image/jpeg', 0.72);
        } catch {
          return undefined;
        }
      },
      querySourceFeatures: (sourceId, sourceLayer, filter) => {
        const map = mapRef.current;
        if (!map || !map.getSource(sourceId)) return [];
        return map.querySourceFeatures(sourceId, { sourceLayer, filter });
      },
      getVisibleBounds: () => {
        const b = mapRef.current?.getBounds();
        if (!b) return null;
        return { west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() };
      },
      getZoom: () => mapRef.current?.getZoom() ?? initialCamera.zoom,
      subscribeMove: (fn) => {
        const map = mapRef.current;
        if (!map) return () => {};
        const onMove = () => {
          const c = map.getCenter();
          fn({
            lng: c.lng,
            lat: c.lat,
            zoom: map.getZoom(),
            bearing: map.getBearing(),
            pitch: map.getPitch(),
          });
        };
        map.on('move', onMove);
        return () => {
          map.off('move', onMove);
        };
      },
    }));

    return (
      <div
        className={`relative h-full w-full overflow-hidden ${className}`}
        style={{ backgroundColor: theme.palette.background }}
      >
        <div
          ref={containerRef}
          className={`h-full w-full ${pinPlacementMode ? 'cursor-crosshair' : ''}`}
        />

        {/* Subtle tactile paper / watercolor / blueprint grid surface overlay */}
        {theme.textureMode === 'blueprint' && (
          <div
            className="pointer-events-none absolute inset-0 z-[2] opacity-[0.14]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(160,216,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(160,216,255,0.45) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
            }}
          />
        )}
        {(theme.textureMode === 'paper' || theme.textureMode === 'watercolor') && (
          <div
            className="pointer-events-none absolute inset-0 z-[2] mix-blend-multiply opacity-[0.18]"
            style={{
              backgroundImage:
                'radial-gradient(rgba(120,96,64,0.08) 1px, transparent 0), radial-gradient(rgba(80,68,52,0.05) 1px, transparent 0)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0, 10px 10px',
            }}
          />
        )}

        {/* Solar atmosphere lighting wash (disabled when inspecting isolated architectural layers) */}
        {isolatedLayer === 'all' &&
          visuals.overlayOpacity > 0 &&
          visuals.overlayGradient !== 'none' && (
          <div
            className="pointer-events-none absolute inset-0 z-[3] transition-all duration-700"
            style={{
              background: visuals.overlayGradient,
              opacity: visuals.overlayOpacity,
            }}
          />
        )}

        {/* Animated weather particle overlay */}
        <WeatherOverlay weather={atmosphere.weather} isDarkTheme={theme.isDarkUi} />

        {/* Graceful WebGL2 unavailable fallback (never crashes page shell) */}
        {webglError && (
          <div
            data-testid="webgl-fallback"
            className={`absolute inset-0 z-[20] flex items-center justify-center p-6 ${
              theme.isDarkUi ? 'text-white' : 'text-neutral-900'
            }`}
          >
            <div
              className={`pointer-events-auto max-w-md rounded-2xl border p-6 text-center shadow-xl backdrop-blur-md ${
                theme.isDarkUi
                  ? 'border-white/15 bg-neutral-950/85'
                  : 'border-black/10 bg-white/90'
              }`}
            >
              <div className="text-sm font-semibold">{m.common.webglUnavailableTitle}</div>
              <p className="mt-2 text-xs leading-relaxed opacity-75">
                {m.common.webglUnavailableDesc}
              </p>
              <p className="mt-2 truncate font-mono text-[10px] opacity-50" title={webglError}>
                {webglError}
              </p>
              <button
                type="button"
                data-testid="webgl-retry-btn"
                onClick={() => {
                  setWebglError(null);
                  setRetryTick((n) => n + 1);
                }}
                className={`mt-4 inline-flex items-center justify-center rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  theme.isDarkUi
                    ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                    : 'bg-neutral-950 text-white hover:bg-neutral-800'
                }`}
              >
                {m.common.webglRetry}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }
);
