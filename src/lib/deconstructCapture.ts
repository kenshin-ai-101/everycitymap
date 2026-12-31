/**
 * [INPUT]: 依赖 maplibre-gl 离屏渲染、./deconstructStyle、./roadHierarchyStyle、./heightBandStyle、./sectionAxes、./mapProtocols、./webglSupport 与 ./types
 * [OUTPUT]: 对外提供 waitForMapIdle、waitTwoFrames、DeconstructAreaSpan、CaptureDeconstructOptions、DeconstructCaptureView、createDeconstructCaptureView 与 captureDeconstructPlates
 * [POS]: lib 的城市剖面离屏分层截图捕手，由 exportEngine 统一再导出，被 useStudioDeconstruct 与海报离屏等待共享消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as maplibregl from 'maplibre-gl';
import { buildDeconstructStyle } from './deconstructStyle';
import { buildRoadHierarchyStyle } from './roadHierarchyStyle';
import { buildHeightBandStyle } from './heightBandStyle';
import { SECTION_AXES, SECTION_AXIS_MIN_ZOOM } from './sectionAxes';
import { ensureMapProtocols } from './mapProtocols';
import { createMapLibreWithFallback } from './webglSupport';
import type {
  BBox,
  CameraState,
  DeconstructPlate,
  SectionAxisId,
  ThemeColorTriplet,
  ThemeId,
} from './types';

export function waitForMapIdle(map: maplibregl.Map, timeoutMs = 14000): Promise<void> {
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

/** 覆盖率低于此值的透明图板视为“当前尺度无数据”（0.05%） */
const SPARSE_COVERAGE = 0.0005;

/** 降采样到 1/10 统计非透明像素占比；只读一次 WebGL 画布，开销约数毫秒 */
function measureCoverage(source: HTMLCanvasElement): number {
  const w = Math.max(1, Math.round(source.width / 10));
  const h = Math.max(1, Math.round(source.height / 10));
  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 1;
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let filled = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 10) filled++;
  return filled / (w * h);
}

export function waitTwoFrames(): Promise<void> {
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
  /** 剖面切分轴：决定分层清单与切片样式 */
  axis?: SectionAxisId;
  onProgress?: (stepIndex: number, label: string) => void;
}

export interface DeconstructCaptureView {
  container: HTMLDivElement;
  map: maplibregl.Map;
  width: number;
  height: number;
}

/**
 * 按剖面取景规则创建离屏 MapLibre 视图：分层截图与生长胶片共用同一套机位换算，保证两者像素级对齐。
 * 画布尺寸只改变清晰度，不改变地理范围（缩放随宽度等比换算）。
 */
export function createDeconstructCaptureView(
  options: CaptureDeconstructOptions,
  style: maplibregl.StyleSpecification,
  width: number,
  height: number
): DeconstructCaptureView {
  const {
    camera,
    areaSpan = 'current',
    customAreaBbox,
    viewportWidth = 1440,
    cityBbox,
    axis = 'vertical',
  } = options;

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-12000px';
  container.style.top = '0';
  container.style.width = `${width}px`;
  container.style.height = `${height}px`;
  container.style.pointerEvents = 'none';
  container.style.opacity = '0';
  document.body.appendChild(container);

  const viewportScaleZoomOffset = Math.log2(width / Math.max(640, viewportWidth));
  const pitchRad = (Math.max(0, Math.min(68, camera.pitch)) * Math.PI) / 180;
  const pitchComp = -Math.log2(1 / Math.max(0.45, Math.cos(pitchRad))) * 0.25;
  const spanOffset = areaSpan === 'detail' ? 1.5 : areaSpan === 'metro' ? -0.9 : 0;
  const renderZoom = Math.max(
    5.5,
    Math.min(15.5, camera.zoom + viewportScaleZoomOffset + pitchComp + spanOffset)
  );

  if (typeof window !== 'undefined') {
    maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.mjs`);
    ensureMapProtocols();
  }

  const map = createMapLibreWithFallback({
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

  // 部分切分轴依赖高缩放瓦片字段（如建筑高度仅在 z14）：取景放大到下限，中心不变
  const minZoom = SECTION_AXIS_MIN_ZOOM[axis];
  if (minZoom !== undefined && map.getZoom() < minZoom) map.jumpTo({ zoom: minZoom });

  return { container, map, width, height };
}

/**
 * Captures one ultra-crisp 2× supersampled plate per city-section layer: 4:3 (2760×2070) architectural map plates from real OSM vector geometry.
 * Aligns 1:1 with the live 3D/2D Studio viewport center & geographic extent.
 */
export async function captureDeconstructPlates(
  options: CaptureDeconstructOptions
): Promise<DeconstructPlate[]> {
  const { themeId, customColors, axis = 'vertical', onProgress } = options;

  // Match exact geographic extent of live viewport onto 2760×2070 (4:3) canvas:
  // Naturally crosses into native z10 vector & DEM detail even for huge metros like Beijing (z9.15 -> z10.02),
  // revealing airport footprints (aeroway), universities, hospitals, and 2,000+ dense urban zones directly!
  const plateWidth = 2760;
  const plateHeight = 2070; // crisp 4:3 supersampled plates

  const sectionLayers = SECTION_AXES[axis];
  const style =
    axis === 'roads'
      ? buildRoadHierarchyStyle(themeId, customColors)
      : axis === 'heights'
        ? buildHeightBandStyle(themeId, customColors)
        : buildDeconstructStyle(themeId, customColors);

  const { container, map } = createDeconstructCaptureView(
    options,
    style,
    plateWidth,
    plateHeight
  );

  try {
    onProgress?.(0, 'Streaming 4× HD city geometry…');
    await waitForMapIdle(map, 15000);

    const allStyleLayerIds = map.getStyle().layers.map((l: maplibregl.LayerSpecification) => l.id);
    const bounds = map.getBounds();
    const capturedBbox: BBox = [
      bounds.getWest(),
      bounds.getSouth(),
      bounds.getEast(),
      bounds.getNorth(),
    ];
    const capturedZoom = map.getZoom();
    const plates: DeconstructPlate[] = [];

    for (let i = 0; i < sectionLayers.length; i++) {
      const meta = sectionLayers[i];
      onProgress?.(i + 1, `Splitting ${meta.index} · ${meta.name}…`);

      for (const lid of allStyleLayerIds) {
        const shouldShow = lid.startsWith(meta.prefix);
        try {
          map.setLayoutProperty(lid, 'visibility', shouldShow ? 'visible' : 'none');
        } catch {
          // ignore
        }
      }

      // Register idle listener BEFORE triggering repaint so already-cached layers resolve in ~30ms instead of missing the idle event
      const layerIdle = waitForMapIdle(map, 2500);
      map.triggerRepaint();
      await layerIdle;
      await waitTwoFrames();

      const dataUrl = map.getCanvas().toDataURL('image/png');

      plates.push({
        ...meta,
        dataUrl,
        width: plateWidth,
        height: plateHeight,
        sparse: !meta.opaque && measureCoverage(map.getCanvas()) < SPARSE_COVERAGE,
        bbox: capturedBbox,
        zoom: capturedZoom,
      });
    }

    return plates;
  } finally {
    map.remove();
    container.remove();
  }
}
