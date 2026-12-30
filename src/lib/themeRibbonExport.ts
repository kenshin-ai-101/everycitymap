/**
 * [INPUT]: 依赖 maplibre-gl、./deconstructCapture、./mapProtocols、./mapStyle、./themeRibbonRenderer、./webglSupport 与 ./types
 * [OUTPUT]: 对外提供 RIBBON_HD_WIDTH、RIBBON_HD_HEIGHT、RenderHighResThemeRibbonOptions 与 renderHighResThemeRibbonCanvas（4K 离屏矢量瓦片多主题色带拼图渲染器）
 * [POS]: lib 的多主题色带 4K 离屏渲染管线，复用单 WebGL2 上下文按序抓取 2–6 套主题真图并委派 themeRibbonRenderer 合成 3840×2880 画廊级海报
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { waitForMapIdle, waitTwoFrames } from './deconstructCapture';
import { ensureMapProtocols } from './mapProtocols';
import { buildMapStyle } from './mapStyle';
import {
  renderThemeRibbonPosterCanvas,
  type RibbonBandAngle,
} from './themeRibbonRenderer';
import type {
  CameraState,
  MapLayerVisibility,
  ThemeColorOverrides,
  ThemeId,
} from './types';
import { createMapLibreWithFallback } from './webglSupport';

export const RIBBON_HD_WIDTH = 3840;
export const RIBBON_HD_HEIGHT = 2880;

export interface RenderHighResThemeRibbonOptions {
  themes: ThemeId[];
  angle: RibbonBandAngle;
  camera: CameraState;
  layers: MapLayerVisibility;
  themeColorOverrides: ThemeColorOverrides;
  fallbackThumbs: Partial<Record<ThemeId, string>>;
  cityName: string;
  country: string;
  coordinatesText: string;
  darkFrame?: boolean;
  onProgress?: (done: number, total: number) => void;
}

/**
 * 创建单次 1920×1440 @2x（实际 3840×2880）离屏 MapLibre 实例，
 * 对所选 2–6 套主题按序切换样式捕获真实矢量瓦片并合成为 4K 色带拼图；
 * 若设备 GPU 上下文受限则自动回退到已缓存的缩略图，确保导出不中断。
 */
export async function renderHighResThemeRibbonCanvas(
  opts: RenderHighResThemeRibbonOptions
): Promise<HTMLCanvasElement> {
  const {
    themes,
    angle,
    camera,
    layers,
    themeColorOverrides,
    fallbackThumbs,
    cityName,
    country,
    coordinatesText,
    darkFrame = false,
    onProgress,
  } = opts;

  const activeThemes: ThemeId[] =
    themes.length >= 2 ? themes.slice(0, 6) : ['paper', 'sunset', 'midnight'];
  const uniqueThemes = Array.from(new Set(activeThemes));
  const captured: Partial<Record<ThemeId, string>> = { ...fallbackThumbs };

  let host: HTMLDivElement | null = null;
  let map: import('maplibre-gl').Map | null = null;

  try {
    const maplibregl = await import('maplibre-gl');
    if (typeof window !== 'undefined') {
      maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
    }
    ensureMapProtocols();

    host = document.createElement('div');
    host.style.cssText =
      'position:fixed;left:-10000px;top:-10000px;width:1920px;height:1440px;pointer-events:none;opacity:0;';
    document.body.appendChild(host);

    const firstTheme = uniqueThemes[0];
    map = createMapLibreWithFallback({
      container: host,
      style: buildMapStyle(firstTheme, {
        mode: '2d',
        layers: { ...layers, hideAllLabels: true },
        customColors: themeColorOverrides[firstTheme],
      }),
      center: [camera.lng, camera.lat],
      zoom: camera.zoom,
      bearing: camera.bearing,
      pitch: 0,
      interactive: false,
      attributionControl: false,
      pixelRatio: 2,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    for (let i = 0; i < uniqueThemes.length; i++) {
      const tId = uniqueThemes[i];
      if (i > 0) {
        map.setStyle(
          buildMapStyle(tId, {
            mode: '2d',
            layers: { ...layers, hideAllLabels: true },
            customColors: themeColorOverrides[tId],
          })
        );
      }
      await waitForMapIdle(map, 14000);
      await waitTwoFrames();
      captured[tId] = map.getCanvas().toDataURL('image/png');
      onProgress?.(i + 1, uniqueThemes.length);
    }
  } catch {
    // WebGL2 受限或离屏捕捉异常时沿用 fallbackThumbs 合成 4K 画幅，避免导出失败
  } finally {
    try {
      map?.remove();
    } catch {
      // ignore cleanup error
    }
    host?.remove();
  }

  return renderThemeRibbonPosterCanvas({
    width: RIBBON_HD_WIDTH,
    height: RIBBON_HD_HEIGHT,
    themes: activeThemes,
    angle,
    thumbs: captured,
    cityName,
    country,
    coordinatesText,
    darkFrame,
  });
}
