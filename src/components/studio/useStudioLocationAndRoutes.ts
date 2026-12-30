/**
 * [INPUT]: 依赖 react、@/lib/artworkz、@/lib/cities、@/lib/gpx、@/lib/reverseGeocode、@/lib/types、../MapCanvas 与 ../I18nProvider
 * [OUTPUT]: 对外提供 cityFocusBounds 与 useStudioLocationAndRoutes Hook，统一管理点击选点反向地理编码、拖动自动识别城市、收藏读写、定位与 GPX 路线回放
 * [POS]: components/studio 的地理定位、收藏与路线状态 Hook，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { loadSavedMaps, persistSavedMaps } from '@/lib/artworkz';
import { getCityBySlug } from '@/lib/cities';
import { parseGpxXml } from '@/lib/gpx';
import {
  haversineKm,
  reverseGeocodeCoords,
  type ResolvedLocationInfo,
} from '@/lib/reverseGeocode';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  GeocoderResult,
  GpxRoute,
  MapLayerVisibility,
  SavedMap,
  ThemeId,
} from '@/lib/types';
import { useI18n } from '../I18nProvider';
import type { MapCanvasHandle } from '../MapCanvas';

export function cityFocusBounds(lng: number, lat: number): BBox {
  const latPad = 0.25;
  const lngPad = Math.min(0.9, latPad / Math.max(Math.cos((lat * Math.PI) / 180), 0.15));
  return [
    Math.max(-180, lng - lngPad),
    Math.max(-85, lat - latPad),
    Math.min(180, lng + lngPad),
    Math.min(85, lat + latPad),
  ];
}

export interface UseStudioLocationAndRoutesOptions {
  mapRef: RefObject<MapCanvasHandle | null>;
  defaultLat: number;
  defaultLng: number;
  citySlug: string;
  cityName: string;
  country: string;
  themeId: ThemeId;
  mode: '2d' | '3d';
  camera: CameraState;
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  overlayBlocked: boolean;
  areaPickerOpen: boolean;
  onSetCityMeta: (patch: {
    slug: string;
    name: string;
    country: string;
    timezone: string;
    bbox: BBox;
  }) => void;
  onApplySavedState: (item: SavedMap) => void;
  onSetCamera: (cam: CameraState) => void;
  onSetMapZoom: (zoom: number) => void;
  onResetCustomBbox: () => void;
  onClosePanel: () => void;
  showToast: (msg: string) => void;
}

export function useStudioLocationAndRoutes({
  mapRef,
  defaultLat,
  defaultLng,
  citySlug,
  cityName,
  country,
  themeId,
  mode,
  camera,
  layers,
  atmosphere,
  overlayBlocked,
  areaPickerOpen,
  onSetCityMeta,
  onApplySavedState,
  onSetCamera,
  onSetMapZoom,
  onResetCustomBbox,
  onClosePanel,
  showToast,
}: UseStudioLocationAndRoutesOptions) {
  const { m, fmt, locale } = useI18n();
  const [pinnedLocation, setPinnedLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [pinnedInfo, setPinnedInfo] = useState<ResolvedLocationInfo | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const [savedMaps, setSavedMaps] = useState<SavedMap[]>([]);
  const [activeRoute, setActiveRoute] = useState<GpxRoute | null>(null);
  const [routePlaying, setRoutePlaying] = useState(false);
  const [routeProgress, setRouteProgress] = useState(1);

  const lastResolvedCoordsRef = useRef({ lat: defaultLat, lng: defaultLng });
  const panGeocodeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const geocodeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setSavedMaps(loadSavedMaps()));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    return () => {
      if (panGeocodeTimerRef.current) clearTimeout(panGeocodeTimerRef.current);
      geocodeAbortRef.current?.abort();
    };
  }, []);

  const applyResolvedCity = useCallback(
    (info: ResolvedLocationInfo) => {
      const matched = getCityBySlug(info.slug);
      onSetCityMeta({
        slug: info.slug,
        name: info.cityName,
        country: info.country,
        timezone: info.timezone,
        bbox: matched?.bbox ?? cityFocusBounds(info.lng, info.lat),
      });
      lastResolvedCoordsRef.current = { lat: info.lat, lng: info.lng };
    },
    [onSetCityMeta]
  );

  const handleMapClick = useCallback(
    async (coords: { lat: number; lng: number }) => {
      if (overlayBlocked) return;
      if (panGeocodeTimerRef.current) clearTimeout(panGeocodeTimerRef.current);
      geocodeAbortRef.current?.abort();
      const controller = new AbortController();
      geocodeAbortRef.current = controller;

      setPinnedLocation(coords);
      setPinLoading(true);
      setPinnedInfo(null);
      try {
        const info = await reverseGeocodeCoords(coords.lat, coords.lng, {
          lang: locale,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setPinnedInfo(info);
        applyResolvedCity(info);
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') setPinLoading(false);
      } finally {
        if (!controller.signal.aborted) setPinLoading(false);
      }
    },
    [overlayBlocked, applyResolvedCity, locale]
  );

  const lastLocaleForPinRef = useRef(locale);
  useEffect(() => {
    if (lastLocaleForPinRef.current === locale) return;
    lastLocaleForPinRef.current = locale;
    if (!pinnedLocation) return;
    const controller = new AbortController();
    void reverseGeocodeCoords(pinnedLocation.lat, pinnedLocation.lng, {
      lang: locale,
      signal: controller.signal,
    })
      .then((info) => {
        if (controller.signal.aborted) return;
        setPinnedInfo(info);
        applyResolvedCity(info);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setPinLoading(false);
      });
    return () => controller.abort();
  }, [locale, pinnedLocation, applyResolvedCity]);

  const handleCameraChange = useCallback(
    (nextCam: CameraState) => {
      onSetCamera(nextCam);
      onSetMapZoom(nextCam.zoom);
      if (areaPickerOpen) return;
      const distKm = haversineKm(
        nextCam.lat,
        nextCam.lng,
        lastResolvedCoordsRef.current.lat,
        lastResolvedCoordsRef.current.lng
      );
      if (distKm < 12) return;
      if (panGeocodeTimerRef.current) clearTimeout(panGeocodeTimerRef.current);
      panGeocodeTimerRef.current = setTimeout(() => {
        geocodeAbortRef.current?.abort();
        const controller = new AbortController();
        geocodeAbortRef.current = controller;
        void reverseGeocodeCoords(nextCam.lat, nextCam.lng, {
          lang: locale,
          signal: controller.signal,
        })
          .then((info) => {
            if (controller.signal.aborted) return;
            applyResolvedCity(info);
          })
          .catch(() => {});
      }, 480);
    },
    [areaPickerOpen, onSetCamera, onSetMapZoom, applyResolvedCity, locale]
  );

  useEffect(() => {
    if (!routePlaying || !activeRoute) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setRouteProgress((prev) => {
        const next = prev + dt * 0.16;
        if (next >= 1) {
          setRoutePlaying(false);
          return 1;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [routePlaying, activeRoute]);

  const handleSelectCity = (place: GeocoderResult) => {
    const matched = place.slug ? getCityBySlug(place.slug) : undefined;
    const nextSlug = matched?.slug ?? place.name.toLowerCase().replace(/\s+/g, '-');
    const nextTz = matched?.timezone ?? place.timezone ?? 'UTC';
    const nextBbox = matched?.bbox ?? place.bbox;
    const nextCam: CameraState = {
      lng: matched?.lng ?? place.lng,
      lat: matched?.lat ?? place.lat,
      zoom: matched?.defaultZoom ?? 10.8,
      bearing: 0,
      pitch: mode === '3d' ? 35 : 0,
    };
    onSetCityMeta({
      slug: nextSlug,
      name: place.name,
      country: place.country,
      timezone: nextTz,
      bbox: nextBbox ?? cityFocusBounds(place.lng, place.lat),
    });
    onResetCustomBbox();
    setPinnedLocation(null);
    setPinnedInfo(null);
    lastResolvedCoordsRef.current = { lat: nextCam.lat, lng: nextCam.lng };
    onSetCamera(nextCam);
    if (nextBbox) mapRef.current?.fitBbox(nextBbox, mode === '3d' ? 35 : 0, 1300);
    else mapRef.current?.flyTo(nextCam, 1400);
    showToast(fmt(m.studio.toastExploring, { name: place.name }));
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      showToast(m.studio.toastLocationUnsupported);
      return;
    }
    showToast(m.studio.toastLocating);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        onSetCityMeta({
          slug: citySlug,
          name: m.studio.yourLocation,
          country: m.studio.currentGps,
          timezone: 'UTC',
          bbox: cityFocusBounds(longitude, latitude),
        });
        const nextCam: CameraState = {
          lng: longitude,
          lat: latitude,
          zoom: 14.2,
          bearing: 0,
          pitch: mode === '3d' ? 45 : 0,
        };
        onSetCamera(nextCam);
        mapRef.current?.flyTo(nextCam, 1300);
      },
      () => showToast(m.studio.toastLocationDenied),
      { timeout: 8000 }
    );
  };

  const handleSaveCurrentMap = () => {
    const liveCam = mapRef.current?.getCamera() ?? camera;
    const savedCam: CameraState = pinnedLocation
      ? { ...liveCam, lat: pinnedLocation.lat, lng: pinnedLocation.lng }
      : liveCam;
    const thumb = mapRef.current?.captureThumbnail();
    const normKey = (slug: string, name: string) =>
      (slug || name).trim().toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-');
    const targetKey = normKey(citySlug, cityName);
    const existingIdx = savedMaps.findIndex(
      (sm) => normKey(sm.citySlug, sm.cityName) === targetKey
    );
    const item: SavedMap = {
      id: existingIdx >= 0 ? savedMaps[existingIdx].id : `map-${Date.now()}`,
      title: `${cityName} · ${m.themes[themeId].name}`,
      citySlug,
      cityName,
      country,
      theme: themeId,
      mode,
      camera: savedCam,
      layers,
      atmosphere,
      thumbnail: thumb,
      savedAt: new Date().toISOString(),
    };
    const next = [
      item,
      ...savedMaps.filter((sm) => normKey(sm.citySlug, sm.cityName) !== targetKey),
    ];
    setSavedMaps(next);
    persistSavedMaps(next);
    showToast(
      existingIdx >= 0
        ? fmt(m.studio.toastUpdatedSaved, { city: cityName })
        : fmt(m.studio.toastSaved, { title: item.title })
    );
  };

  const handleOpenSavedMap = (item: SavedMap) => {
    onApplySavedState(item);
    setPinnedLocation(null);
    setPinnedInfo(null);
    lastResolvedCoordsRef.current = { lat: item.camera.lat, lng: item.camera.lng };
    mapRef.current?.flyTo(item.camera, 1100);
    onClosePanel();
  };

  const handleDeleteSavedMap = (id: string) => {
    const next = savedMaps.filter((sm) => sm.id !== id);
    setSavedMaps(next);
    persistSavedMaps(next);
  };

  const handleUploadGpx = async (file: File) => {
    const text = await file.text();
    const parsed = parseGpxXml(text, file.name.replace(/\.gpx$/i, ''));
    if (!parsed) {
      showToast(m.studio.toastInvalidGpx);
      return;
    }
    setActiveRoute(parsed);
    setRouteProgress(1);
    setRoutePlaying(false);
    mapRef.current?.fitRoute(parsed);
    showToast(fmt(m.studio.toastLoadedRoute, { name: parsed.name, km: parsed.distanceKm }));
  };

  const handleLoadSampleRoute = (r: GpxRoute) => {
    setActiveRoute(r);
    setRouteProgress(1);
    setRoutePlaying(false);
    if (r.citySlug) {
      const c = getCityBySlug(r.citySlug);
      if (c) {
        onSetCityMeta({
          slug: c.slug,
          name: c.name,
          country: c.country,
          timezone: c.timezone,
          bbox: c.bbox,
        });
      }
    }
    setTimeout(() => mapRef.current?.fitRoute(r), 120);
  };

  const clearPin = () => {
    setPinnedLocation(null);
    setPinnedInfo(null);
  };

  const handleClearRoute = () => {
    setActiveRoute(null);
    setRoutePlaying(false);
  };

  const handleChangeRouteColor = (col: string) => {
    setActiveRoute((r) => (r ? { ...r, color: col } : null));
  };

  const handleToggleRoutePlay = () => {
    if (routePlaying) setRoutePlaying(false);
    else {
      if (routeProgress >= 0.99) setRouteProgress(0.02);
      setRoutePlaying(true);
    }
  };

  return {
    pinnedLocation,
    pinnedInfo,
    pinLoading,
    clearPin,
    savedMaps,
    activeRoute,
    setActiveRoute,
    routePlaying,
    setRoutePlaying,
    routeProgress,
    setRouteProgress,
    handleMapClick,
    handleCameraChange,
    handleSelectCity,
    handleLocateMe,
    handleSaveCurrentMap,
    handleOpenSavedMap,
    handleDeleteSavedMap,
    handleUploadGpx,
    handleLoadSampleRoute,
    handleClearRoute,
    handleChangeRouteColor,
    handleToggleRoutePlay,
  };
}
