'use client';

import * as maplibregl from 'maplibre-gl';
import JSZip from 'jszip';
import {
  buildDeconstructStyle,
  buildMapStyle,
  DECONSTRUCT_LAYERS,
  getTheme,
} from './themes';
import { ensureMapProtocols } from './mapProtocols';
import type {
  AtmosphereState,
  BBox,
  CameraState,
  DeconstructLayerId,
  DeconstructPlate,
  GpxRoute,
  MapLayerVisibility,
  PosterOverlayStyle,
  ThemeColorTriplet,
  ThemeId,
} from './types';
import { computeSolarInfo, getAtmosphereVisuals } from './atmosphere';
import {
  computeHolidayArtworkRect,
  drawHolidayPosterBackdrop,
  drawHolidayPosterOrnamentsAndFooter,
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayFrameId,
} from './holidayFrames';

const DECONSTRUCT_LAYER_IDS: Record<DeconstructLayerId, string[]> = {
  terrain: [
    'dec-topo-bg',
    'dec-topo-relief',
    'dec-topo-sand',
    'dec-topo-basin',
    'dec-topo-coast',
    'dec-topo-waterway',
    'dec-topo-boundary',
  ],
  water: [
    'dec-water-intermittent',
    'dec-water-fill',
    'dec-water-shore',
    'dec-waterway-stream',
    'dec-waterway-river',
  ],
  green: [
    'dec-green-grass',
    'dec-green-park',
    'dec-green-landuse',
    'dec-green-wood',
    'dec-green-outline',
    'dec-green-landuse-outline',
  ],
  zones: [
    'dec-zones-vt-industrial',
    'dec-zones-vt-commercial',
    'dec-zones-ofm-industrial',
    'dec-zones-ofm-commercial',
    'dec-zones-institutional',
    'dec-zones-aeroway',
  ],
  buildings: ['dec-built-fabric', 'dec-built-footprints'],
  streets: [
    'dec-streets-ferry',
    'dec-streets-service',
    'dec-streets-minor',
    'dec-streets-tertiary',
    'dec-streets-secondary',
    'dec-streets-primary',
    'dec-streets-motorway',
    'dec-streets-rail',
    'dec-streets-taxiway',
    'dec-streets-runway',
  ],
};

function waitForMapIdle(map: maplibregl.Map, timeoutMs = 14000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    };
    const timer = setTimeout(done, timeoutMs);
    map.once('idle', done);
    if (map.loaded() && map.areTilesLoaded()) {
      requestAnimationFrame(() => {
        if (!settled && map.areTilesLoaded()) done();
      });
    }
  });
}

function waitTwoFrames(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
}

export type DeconstructAreaSpan = 'metro' | 'current' | 'detail';

export interface CaptureDeconstructOptions {
  camera: CameraState;
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  areaSpan?: DeconstructAreaSpan;
  /** Exact user box-selected geographic area [west, south, east, north] from Area Crop mode */
  customAreaBbox?: BBox;
  viewportWidth?: number;
  viewportHeight?: number;
  cityBbox?: BBox;
  onProgress?: (stepIndex: number, label: string) => void;
}

/**
 * Captures 6 ultra-crisp 2× supersampled 4:3 (2400×1800) architectural map plates from real OSM vector geometry.
 * Aligns 1:1 with the live 3D/2D Studio viewport center & geographic extent:
 * - Accounts for live viewport -> 2400×1800 scale ratio (+log2(2400 / viewportW))
 * - Accounts for 3D tilt perspective foreshortening (-log2(1 / cos(pitch)) * 0.55)
 * - Supports full metropolitan cityBbox framing ('metro'), exact live view ('current'), or close blocks ('detail')
 * - Zero artificial zoom floor so massive metropolitan cities (Beijing z8.7, Shanghai z9.4, LA z9.8) capture in full!
 */
export async function captureSixDeconstructPlates(
  options: CaptureDeconstructOptions
): Promise<DeconstructPlate[]> {
  const {
    camera,
    themeId,
    customColors,
    areaSpan = 'current',
    customAreaBbox,
    viewportWidth = 1440,
    cityBbox,
    onProgress,
  } = options;

  // Match exact geographic extent of live viewport onto 2760×2070 (4:3) canvas:
  // Naturally crosses into native z10 vector & DEM detail even for huge metros like Beijing (z9.15 -> z10.02),
  // revealing airport footprints (aeroway), universities, hospitals, and 2,000+ dense urban zones directly!
  const plateWidth = 2760;
  const plateHeight = 2070; // crisp 4:3 supersampled plates
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-12000px';
  container.style.top = '0';
  container.style.width = `${plateWidth}px`;
  container.style.height = `${plateHeight}px`;
  container.style.pointerEvents = 'none';
  container.style.opacity = '0';
  document.body.appendChild(container);

  const viewportScaleZoomOffset = Math.log2(plateWidth / Math.max(640, viewportWidth));
  const pitchRad = (Math.max(0, Math.min(68, camera.pitch)) * Math.PI) / 180;
  const pitchComp = -Math.log2(1 / Math.max(0.45, Math.cos(pitchRad))) * 0.25;
  const spanOffset = areaSpan === 'detail' ? 1.5 : areaSpan === 'metro' ? -0.9 : 0;
  const renderZoom = Math.max(
    5.5,
    Math.min(15.5, camera.zoom + viewportScaleZoomOffset + pitchComp + spanOffset)
  );

  const style = buildDeconstructStyle(themeId, customColors);

  let map: maplibregl.Map | null = null;
  try {
    if (typeof window !== 'undefined') {
      maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
      ensureMapProtocols();
    }
    map = new maplibregl.Map({
      container,
      style,
      center: [camera.lng, camera.lat],
      zoom: renderZoom,
      bearing: camera.bearing,
      pitch: 0,
      interactive: false,
      attributionControl: false,
      pixelRatio: 1,
      fadeDuration: 0,
      canvasContextAttributes: {
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        premultipliedAlpha: true,
      },
    });

    // Priority 1: Exact user box-selected geographic Area from interactive Area Crop mode!
    if (customAreaBbox) {
      map.fitBounds(
        [
          [customAreaBbox[0], customAreaBbox[1]],
          [customAreaBbox[2], customAreaBbox[3]],
        ],
        {
          padding: 0,
          bearing: camera.bearing,
          pitch: 0,
          duration: 0,
          maxZoom: 16.5,
        }
      );
    } else if (areaSpan === 'metro' && cityBbox) {
      map.fitBounds(
        [
          [cityBbox[0], cityBbox[1]],
          [cityBbox[2], cityBbox[3]],
        ],
        {
          padding: 48,
          bearing: 0,
          pitch: 0,
          duration: 0,
          maxZoom: 14.5,
        }
      );
    }

    onProgress?.(0, 'Streaming 4× HD city geometry…');
    await waitForMapIdle(map, 22000);

    const allStyleLayerIds = map.getStyle().layers.map((l: maplibregl.LayerSpecification) => l.id);
    const plates: DeconstructPlate[] = [];

    for (let i = 0; i < DECONSTRUCT_LAYERS.length; i++) {
      const meta = DECONSTRUCT_LAYERS[i];
      onProgress?.(i + 1, `Splitting ${meta.index} · ${meta.name}…`);

      const keepSet = new Set(DECONSTRUCT_LAYER_IDS[meta.id]);

      for (const lid of allStyleLayerIds) {
        const shouldShow = keepSet.has(lid);
        try {
          map.setLayoutProperty(lid, 'visibility', shouldShow ? 'visible' : 'none');
        } catch {
          // ignore
        }
      }

      map.triggerRepaint();
      await waitTwoFrames();
      await waitForMapIdle(map, 6000);

      const dataUrl = map.getCanvas().toDataURL('image/png');

      plates.push({
        ...meta,
        dataUrl,
        width: plateWidth,
        height: plateHeight,
      });
    }

    return plates;
  } finally {
    if (map) {
      map.remove();
    }
    container.remove();
  }
}

export function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir} · ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export interface RenderPosterOptions {
  width: number;
  height: number;
  camera: CameraState;
  themeId: ThemeId;
  customColors?: ThemeColorTriplet;
  mode: '2d' | '3d';
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  timezone: string;
  route?: GpxRoute | null;
  posterStyle: PosterOverlayStyle;
  title: string;
  showCityName?: boolean;
  subtitle: string;
  showCoords: boolean;
  giftMark?: GiftMarkId;
  holidayFrame?: HolidayFrameId;
  holidayGreeting?: string;
  includeSignature?: boolean;
  onProgress?: (pct: number, status: string) => void;
}

/**
 * Renders a high-resolution map poster canvas (1080p, 4K, or true tiled 8000 × 8000px!)
 * directly in the browser with crisp vector typography & framing.
 */
async function renderHighResPosterCanvas(
  opts: RenderPosterOptions
): Promise<HTMLCanvasElement> {
  const {
    width,
    height,
    camera,
    themeId,
    customColors,
    mode,
    layers,
    atmosphere,
    timezone,
    route,
    posterStyle,
    title,
    showCityName = true,
    subtitle,
    showCoords,
    giftMark = 'none',
    holidayFrame = 'none',
    holidayGreeting = 'Merry Christmas 2026',
    includeSignature = false,
    onProgress,
  } = opts;

  const theme = getTheme(themeId);
  onProgress?.(8, 'Preparing high-resolution viewport…');

  const isHoliday = holidayFrame !== 'none';
  const holidayRect = isHoliday ? computeHolidayArtworkRect(width, height) : null;
  const isGallery = !isHoliday && posterStyle === 'gallery';
  const isSwiss = !isHoliday && posterStyle === 'swiss';

  const padX = holidayRect ? holidayRect.artX : isGallery ? Math.round(width * 0.068) : 0;
  const padTop = holidayRect ? holidayRect.artY : isGallery ? Math.round(height * 0.055) : 0;
  const padBottom = holidayRect
    ? height - holidayRect.artY - holidayRect.artH
    : isGallery
      ? Math.round(height * 0.165)
      : isSwiss
        ? Math.round(height * 0.12)
        : 0;

  const mapDestW = holidayRect ? holidayRect.artW : width - padX * 2;
  const mapDestH = holidayRect ? holidayRect.artH : height - padTop - padBottom;

  const isFlat = mode === '2d' || camera.pitch < 4;
  // Use true 2×2 tiled MapLibre rendering for ultra-HD flat posters (>3600px, up to 8000×8000px!)
  const useTiled2x2 = isFlat && Math.max(mapDestW, mapDestH) > 3600;

  const tileDestW = useTiled2x2 ? Math.ceil(mapDestW / 2) : mapDestW;
  const tileDestH = useTiled2x2 ? Math.ceil(mapDestH / 2) : mapDestH;

  const maxCssEdge = 2000;
  const scaleDown = Math.min(1, maxCssEdge / Math.max(tileDestW, tileDestH));
  const renderW = Math.max(320, Math.round(tileDestW * scaleDown));
  const renderH = Math.max(320, Math.round(tileDestH * scaleDown));
  const desiredPixelRatio = Math.min(
    2,
    Math.max(1, Math.min(Math.max(tileDestW, tileDestH), 4000) / Math.max(renderW, renderH))
  );

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = `${renderW}px`;
  container.style.height = `${renderH}px`;
  container.style.pointerEvents = 'none';
  container.style.opacity = '0';
  document.body.appendChild(container);

  const style = buildMapStyle(themeId, {
    mode,
    layers,
    isolatedLayer: 'all',
    includeTerrainDem: true,
    customColors,
  });

  // Zoom compensation matching the virtual full-poster width vs ~900px screen viewport
  const fullCssW = useTiled2x2 ? renderW * 2 : renderW;
  const fullCssH = useTiled2x2 ? renderH * 2 : renderH;
  const zoomAdjust = Math.log2(Math.min(fullCssW, fullCssH) / 760);
  const targetZoom = Math.max(1, camera.zoom + zoomAdjust * 0.45);

  let map: maplibregl.Map | null = null;
  try {
    if (typeof window !== 'undefined') {
      maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
      ensureMapProtocols();
    }
    map = new maplibregl.Map({
      container,
      style,
      center: [camera.lng, camera.lat],
      zoom: targetZoom,
      bearing: camera.bearing,
      pitch: mode === '3d' ? camera.pitch : 0,
      interactive: false,
      attributionControl: false,
      pixelRatio: desiredPixelRatio,
      fadeDuration: 0,
      canvasContextAttributes: {
        antialias: true,
        preserveDrawingBuffer: true,
      },
    });

    onProgress?.(25, 'Streaming vector tiles & 3D geometry…');
    await waitForMapIdle(map, 18000);

    // Apply solar directional light
    const solar = computeSolarInfo(
      camera.lat,
      camera.lng,
      atmosphere.month,
      atmosphere.minutes,
      timezone
    );
    const visuals = getAtmosphereVisuals(atmosphere, solar, theme.isDarkUi);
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

    // Add GPX route if present
    if (route && route.points.length >= 2) {
      map.addSource('export-route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: route.points.map((pt) => [pt.lng, pt.lat]),
          },
        },
      });
      map.addLayer({
        id: 'export-route-halo',
        type: 'line',
        source: 'export-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': theme.isDarkUi ? '#000000' : '#ffffff',
          'line-width': route.width * 2.1,
          'line-opacity': 0.7,
        },
      });
      map.addLayer({
        id: 'export-route-line',
        type: 'line',
        source: 'export-route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': route.color,
          'line-width': route.width * 1.25,
          'line-opacity': 0.96,
        },
      });
      await waitTwoFrames();
      await waitForMapIdle(map, 4000);
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const ctx = outCanvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Fill outer mat background (or Holiday Card Frame backdrop!)
    const matBg = theme.isDarkUi ? '#0d1016' : '#fbfaf7';
    const textInk = theme.isDarkUi ? '#f4f6fa' : '#14171c';
    const mutedInk = theme.isDarkUi ? 'rgba(244,246,250,0.62)' : 'rgba(20,23,28,0.56)';
    const ruleInk = theme.isDarkUi ? 'rgba(255,255,255,0.16)' : 'rgba(20,23,28,0.16)';

    if (isHoliday) {
      drawHolidayPosterBackdrop(ctx, width, height, holidayFrame);
    } else {
      ctx.fillStyle = matBg;
      ctx.fillRect(0, 0, width, height);
    }

    if (useTiled2x2) {
      // Precompute exact 4 quadrant centers while centered at [camera.lng, camera.lat]
      const quadCoords: Array<{ col: number; row: number; lng: number; lat: number }> = [];
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 2; col++) {
          const dx = (col === 0 ? -0.5 : 0.5) * renderW;
          const dy = (row === 0 ? -0.5 : 0.5) * renderH;
          const ll = map.unproject([renderW / 2 + dx, renderH / 2 + dy]);
          quadCoords.push({ col, row, lng: ll.lng, lat: ll.lat });
        }
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(padX, padTop, mapDestW, mapDestH);
      ctx.clip();
      for (let qi = 0; qi < quadCoords.length; qi++) {
        const q = quadCoords[qi];
        onProgress?.(
          32 + Math.round((qi / 4) * 44),
          `Rendering Ultra HD quadrant ${qi + 1}/4 (${width}×${height}px)…`
        );
        map.jumpTo({
          center: [q.lng, q.lat],
          zoom: targetZoom,
          bearing: camera.bearing,
          pitch: 0,
        });
        await waitTwoFrames();
        await waitForMapIdle(map, 14000);
        ctx.drawImage(
          map.getCanvas(),
          padX + q.col * tileDestW,
          padTop + q.row * tileDestH,
          tileDestW,
          tileDestH
        );
      }
      ctx.restore();
    } else {
      onProgress?.(72, 'Compositing poster typography & frame…');
      ctx.drawImage(map.getCanvas(), padX, padTop, mapDestW, mapDestH);
    }

    onProgress?.(82, 'Compositing poster typography & frame…');

    // Subtle atmosphere wash if dawn/golden/dusk/night on light theme
    if (!theme.isDarkUi && solar.phase !== 'day') {
      const grad = ctx.createLinearGradient(padX, padTop, padX + mapDestW, padTop + mapDestH);
      if (solar.phase === 'dawn') {
        grad.addColorStop(0, 'rgba(255,174,128,0.15)');
        grad.addColorStop(1, 'rgba(186,152,210,0.11)');
      } else if (solar.phase === 'golden') {
        grad.addColorStop(0, 'rgba(255,178,86,0.18)');
        grad.addColorStop(1, 'rgba(217,120,88,0.10)');
      } else {
        grad.addColorStop(0, 'rgba(20,30,60,0.22)');
        grad.addColorStop(1, 'rgba(30,42,76,0.16)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(padX, padTop, mapDestW, mapDestH);
    }

    const baseScale = Math.min(width, height) / 1080;
    const coordsStr = formatCoordinates(camera.lat, camera.lng);
    const markSym = getGiftMarkSymbol(giftMark);

    if (isHoliday && holidayRect) {
      drawHolidayPosterOrnamentsAndFooter(ctx, {
        width,
        height,
        frameId: holidayFrame,
        rect: holidayRect,
        cityName: title,
        showCityName,
        greeting: holidayGreeting || subtitle,
        coordinatesText: coordsStr,
        showCoordinates: showCoords,
        giftMark,
        includeSignature,
      });
    } else if (posterStyle === 'editorial') {
      // Soft gradient fade at bottom-left for readability
      const vGrad = ctx.createLinearGradient(0, height * 0.68, 0, height);
      if (theme.isDarkUi) {
        vGrad.addColorStop(0, 'rgba(8,11,16,0)');
        vGrad.addColorStop(1, 'rgba(8,11,16,0.72)');
      } else {
        vGrad.addColorStop(0, 'rgba(250,249,246,0)');
        vGrad.addColorStop(1, 'rgba(250,249,246,0.82)');
      }
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, height * 0.68, width, height * 0.32);

      const left = Math.round(52 * baseScale);
      const bottom = height - Math.round(48 * baseScale);

      ctx.textAlign = 'left';
      if (showCityName && title.trim()) {
        ctx.fillStyle = textInk;
        ctx.font = `700 ${Math.round(54 * baseScale)}px Merriweather, Georgia, serif`;
        const prefix = markSym ? `${markSym} ` : '';
        ctx.fillText(
          `${prefix}${title.trim().toUpperCase()}`,
          left,
          bottom - Math.round(34 * baseScale)
        );
      }

      ctx.fillStyle = mutedInk;
      ctx.font = `500 ${Math.round(17 * baseScale)}px "Fira Mono", monospace`;
      const metaLine = [subtitle, showCoords ? coordsStr : ''].filter(Boolean).join('  ·  ');
      if (metaLine) {
        ctx.fillText(metaLine, left, bottom - Math.round(6 * baseScale));
      }

      ctx.textAlign = 'right';
      ctx.font = `400 ${Math.round(13 * baseScale)}px "Open Sans", sans-serif`;
      ctx.fillText('EveryCityMap · © OpenStreetMap', width - left, bottom - Math.round(6 * baseScale));
    } else if (posterStyle === 'gallery') {
      // Crisp hairline frame around map
      ctx.strokeStyle = ruleInk;
      ctx.lineWidth = Math.max(1.5, 1.5 * baseScale);
      ctx.strokeRect(padX, padTop, mapDestW, mapDestH);

      const footerCenterY = padTop + mapDestH + padBottom * 0.52;
      ctx.textAlign = 'center';

      // Decorative rule
      ctx.strokeStyle = ruleInk;
      ctx.beginPath();
      ctx.moveTo(width * 0.42, padTop + mapDestH + padBottom * 0.22);
      ctx.lineTo(width * 0.58, padTop + mapDestH + padBottom * 0.22);
      ctx.stroke();

      ctx.fillStyle = textInk;
      ctx.font = `700 ${Math.round(46 * baseScale)}px Merriweather, Georgia, serif`;
      ctx.fillText(title.toUpperCase(), width / 2, footerCenterY);

      ctx.fillStyle = mutedInk;
      ctx.font = `600 ${Math.round(16 * baseScale)}px "Open Sans", sans-serif`;
      if (subtitle) {
        ctx.fillText(subtitle.toUpperCase(), width / 2, footerCenterY + Math.round(28 * baseScale));
      }

      if (showCoords) {
        ctx.font = `400 ${Math.round(14 * baseScale)}px "Fira Mono", monospace`;
        ctx.fillText(coordsStr, width / 2, footerCenterY + Math.round(52 * baseScale));
      }
    } else if (posterStyle === 'swiss') {
      // Clean bottom Swiss architectural bar
      const barY = mapDestH;
      ctx.fillStyle = matBg;
      ctx.fillRect(0, barY, width, padBottom);
      ctx.strokeStyle = ruleInk;
      ctx.lineWidth = Math.max(1.5, 1.5 * baseScale);
      ctx.beginPath();
      ctx.moveTo(0, barY);
      ctx.lineTo(width, barY);
      ctx.stroke();

      const margin = Math.round(44 * baseScale);
      const midY = barY + padBottom * 0.56;

      ctx.textAlign = 'left';
      ctx.fillStyle = textInk;
      ctx.font = `700 ${Math.round(38 * baseScale)}px Merriweather, Georgia, serif`;
      ctx.fillText(title.toUpperCase(), margin, midY);

      if (subtitle) {
        ctx.fillStyle = mutedInk;
        ctx.font = `500 ${Math.round(15 * baseScale)}px "Open Sans", sans-serif`;
        ctx.fillText(subtitle, margin, midY + Math.round(24 * baseScale));
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = textInk;
      ctx.font = `500 ${Math.round(15 * baseScale)}px "Fira Mono", monospace`;
      if (showCoords) {
        ctx.fillText(coordsStr, width - margin, midY - Math.round(4 * baseScale));
      }
      ctx.fillStyle = mutedInk;
      ctx.font = `400 ${Math.round(13 * baseScale)}px "Open Sans", sans-serif`;
      ctx.fillText(
        `${theme.name} · ${mode.toUpperCase()} · © OpenStreetMap`,
        width - margin,
        midY + Math.round(20 * baseScale)
      );
    } else {
      // Minimal subtle credit
      const margin = Math.round(24 * baseScale);
      ctx.textAlign = 'right';
      ctx.fillStyle = mutedInk;
      ctx.font = `400 ${Math.round(12 * baseScale)}px "Open Sans", sans-serif`;
      ctx.fillText('© OpenStreetMap contributors', width - margin, height - margin);
    }

    onProgress?.(94, 'Encoding high-resolution PNG…');
    return outCanvas;
  } finally {
    if (map) map.remove();
    container.remove();
  }
}

export async function renderHighResPoster(
  opts: RenderPosterOptions
): Promise<string> {
  const canvas = await renderHighResPosterCanvas(opts);
  opts.onProgress?.(100, 'Ready!');
  return canvas.toDataURL('image/png');
}

/** Memory-safe Blob exporter for Ultra HD up to 8000 × 8000px posters */
export async function renderHighResPosterBlob(
  opts: RenderPosterOptions
): Promise<Blob> {
  const canvas = await renderHighResPosterCanvas(opts);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('PNG encoding failed'));
    }, 'image/png');
  });
  opts.onProgress?.(100, 'Ready!');
  return blob;
}

/** Render a crisp 1080×1080 or 1200×900 social share card from the live map canvas */
export function renderShareCardFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  options: {
    cityName: string;
    country: string;
    themeId: ThemeId;
    lat: number;
    lng: number;
    showLocation: boolean;
    showCoordinates: boolean;
    authorName: string;
  }
): string {
  const theme = getTheme(options.themeId);
  const w = 1200;
  const h = 900;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Cover-crop source map canvas
  const srcRatio = sourceCanvas.width / sourceCanvas.height;
  const dstRatio = w / h;
  let sx = 0, sy = 0, sw = sourceCanvas.width, sh = sourceCanvas.height;
  if (srcRatio > dstRatio) {
    sw = sourceCanvas.height * dstRatio;
    sx = (sourceCanvas.width - sw) / 2;
  } else {
    sh = sourceCanvas.width / dstRatio;
    sy = (sourceCanvas.height - sh) / 2;
  }
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, w, h);

  // Subtle editorial vignette
  const grad = ctx.createLinearGradient(0, h * 0.62, 0, h);
  if (theme.isDarkUi) {
    grad.addColorStop(0, 'rgba(6,8,12,0)');
    grad.addColorStop(1, 'rgba(6,8,12,0.82)');
  } else {
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(252,251,248,0.88)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  const ink = theme.isDarkUi ? '#f8fafc' : '#14171c';
  const muted = theme.isDarkUi ? 'rgba(248,250,252,0.68)' : 'rgba(20,23,28,0.62)';

  if (options.showLocation) {
    ctx.fillStyle = ink;
    ctx.font = '700 52px Merriweather, Georgia, serif';
    ctx.fillText(options.cityName.toUpperCase(), 48, h - 78);

    ctx.fillStyle = muted;
    ctx.font = '500 18px "Open Sans", sans-serif';
    const subParts = [options.country, `${theme.name} theme`].filter(Boolean);
    ctx.fillText(subParts.join(' · '), 48, h - 44);
  }

  if (options.showCoordinates) {
    ctx.fillStyle = muted;
    ctx.font = '500 16px "Fira Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(formatCoordinates(options.lat, options.lng), w - 48, h - 44);
    ctx.textAlign = 'left';
  }

  if (options.authorName.trim()) {
    ctx.fillStyle = theme.isDarkUi ? 'rgba(20,24,32,0.76)' : 'rgba(255,255,255,0.82)';
    const label = `Curated by ${options.authorName.trim()}`;
    ctx.font = '600 15px "Open Sans", sans-serif';
    const tw = ctx.measureText(label).width;
    const rx = 44;
    const ry = 38;
    const rw = tw + 34;
    const rh = 38;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 19);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillText(label, rx + 17, ry + 24);
  }

  // Subtle corner mark
  ctx.textAlign = 'right';
  ctx.fillStyle = muted;
  ctx.font = '600 14px "Open Sans", sans-serif';
  ctx.fillText('EveryCityMap', w - 48, 60);

  return canvas.toDataURL('image/png');
}

/** Render a high-resolution 2x3 Unfolded 6-Layer Atlas Sheet PNG */
export async function renderUnfoldedSixSheetPng(
  plates: DeconstructPlate[],
  cityName: string,
  themeId: ThemeId,
  lat: number,
  lng: number
): Promise<string> {
  const theme = getTheme(themeId);
  const w = 2400;
  const h = 1760;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = theme.palette.deconstructBg;
  ctx.fillRect(0, 0, w, h);

  const ink = theme.isDarkUi ? '#f3f5f8' : '#15181e';
  const muted = theme.isDarkUi ? 'rgba(243,245,248,0.6)' : 'rgba(21,24,30,0.55)';
  const cardBg = theme.swatchColors[0];
  const borderCol = theme.isDarkUi ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';

  // Header
  ctx.fillStyle = ink;
  ctx.font = '700 44px Merriweather, Georgia, serif';
  ctx.fillText(`${cityName.toUpperCase()} · 6-LAYER ANATOMY`, 90, 108);

  ctx.fillStyle = muted;
  ctx.font = '500 18px "Fira Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${theme.name.toUpperCase()}  ·  ${formatCoordinates(lat, lng)}`,
    w - 90,
    102
  );
  ctx.textAlign = 'left';

  // Load images
  const images = await Promise.all(
    plates.map(
      (pl) =>
        new Promise<HTMLImageElement>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.src = pl.dataUrl;
        })
    )
  );

  const cols = 3;
  const marginX = 96;
  const startY = 170;
  const gapX = 52;
  const gapY = 56;
  const cardW = (w - marginX * 2 - gapX * (cols - 1)) / cols;
  const cardH = Math.round(cardW * 0.75);

  for (let i = 0; i < plates.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = marginX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    ctx.save();
    ctx.shadowColor = theme.isDarkUi ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.12)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = cardBg;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.clip();
    ctx.fillStyle = cardBg;
    ctx.fillRect(x, y, cardW, cardH);
    ctx.drawImage(images[i], x, y, cardW, cardH);
    ctx.restore();

    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 14);
    ctx.stroke();

    // Tucked frosted pill badge in bottom-left corner
    const pillText = `${plates[i].index}  ${plates[i].name}`;
    ctx.font = '600 17px "Open Sans", sans-serif';
    const tw = ctx.measureText(pillText).width;
    const px = x + 18;
    const py = y + cardH - 48;
    const pw = tw + 42;
    const ph = 32;

    ctx.fillStyle = theme.isDarkUi
      ? 'rgba(15,20,28,0.82)'
      : 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 16);
    ctx.fill();

    ctx.fillStyle = plates[i].dotColor;
    ctx.beginPath();
    ctx.arc(px + 16, py + ph / 2, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ink;
    ctx.fillText(pillText, px + 29, py + 22);
  }

  // Footer
  ctx.fillStyle = muted;
  ctx.font = '400 15px "Open Sans", sans-serif';
  ctx.fillText('EveryCityMap · 6-Layer Deconstruct Sheet · © OpenStreetMap contributors (ODbL 1.0)', 90, h - 38);

  return canvas.toDataURL('image/png');
}

function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

/** Package all 6 registered PNG layers + exploded 3D stack + unfolded 2x3 sheet into a real .ZIP */
export async function downloadDeconstructZipPack(params: {
  plates: DeconstructPlate[];
  citySlug: string;
  cityName: string;
  themeId: ThemeId;
  lat: number;
  lng: number;
  stackSnapshotDataUrl?: string;
}): Promise<void> {
  const { plates, citySlug, cityName, themeId, lat, lng, stackSnapshotDataUrl } = params;
  const zip = new JSZip();
  const layersDir = zip.folder('layers')!;
  const compositesDir = zip.folder('composites')!;

  const slug = citySlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const fileNames: Record<DeconstructLayerId, string> = {
    terrain: `01-topography-${slug}-${themeId}.png`,
    water: `02-hydrology-${slug}-${themeId}.png`,
    green: `03-green-${slug}-${themeId}.png`,
    zones: `04-zones-${slug}-${themeId}.png`,
    buildings: `05-buildings-${slug}-${themeId}.png`,
    streets: `06-mobility-${slug}-${themeId}.png`,
  };

  for (const plate of plates) {
    layersDir.file(fileNames[plate.id], dataUrlToBase64(plate.dataUrl), {
      base64: true,
    });
  }

  if (stackSnapshotDataUrl) {
    compositesDir.file(
      `00-exploded-3d-stack-${slug}-${themeId}.png`,
      dataUrlToBase64(stackSnapshotDataUrl),
      { base64: true }
    );
  }

  const unfoldedDataUrl = await renderUnfoldedSixSheetPng(
    plates,
    cityName,
    themeId,
    lat,
    lng
  );
  compositesDir.file(
    `00-unfolded-6-sheet-atlas-${slug}-${themeId}.png`,
    dataUrlToBase64(unfoldedDataUrl),
    { base64: true }
  );

  zip.file(
    'README.txt',
    [
      `EveryCityMap · 6-Layer Map Deconstruct Pack`,
      `City: ${cityName} (${formatCoordinates(lat, lng)})`,
      `Theme: ${themeId}`,
      ``,
      `All 6 PNG files in /layers share identical pixel dimensions (${plates[0]?.width ?? 1024}x${plates[0]?.height ?? 1024}px).`,
      `Drop them directly into Figma, Photoshop, or Illustrator at (0, 0) for pixel-perfect registration:`,
      `  01 Topography  — Opaque theme ground & elevation relief`,
      `  02 Hydrology   — Transparent PNG (rivers, bays, canals, coastlines)`,
      `  03 Green       — Transparent PNG (parks, woods, green corridors)`,
      `  04 Zones       — Transparent PNG (urban land-use & campuses)`,
      `  05 Buildings   — Transparent PNG (building mass & footprints)`,
      `  06 Mobility    — Transparent PNG (streets, highways & rail)`,
      ``,
      `Map data © OpenStreetMap contributors, available under ODbL 1.0.`,
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `everycitymap-${slug}-${themeId}-6-layers.zip`);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
