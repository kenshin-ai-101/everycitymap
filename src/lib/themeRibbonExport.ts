/**
 * [INPUT]: 依赖 ./offscreenThemeBatch、./themeRibbonRenderer 与 ./types
 * [OUTPUT]: 对外提供 RIBBON_HD_WIDTH、RIBBON_HD_HEIGHT、RenderHighResThemeRibbonOptions 与 renderHighResThemeRibbonCanvas（4K 离屏矢量瓦片多主题色带拼图渲染器）
 * [POS]: lib 的多主题色带 4K 离屏渲染管线，委派 offscreenThemeBatch 抓取 2–6 套主题真图并由 themeRibbonRenderer 合成 3840×2880 画廊级海报
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { captureThemeBatchOffscreen } from './offscreenThemeBatch';
import {
  THEME_ZIP_QUALITY_SPECS,
  renderThemeRibbonPosterCanvas,
  type RibbonBandAngle,
} from './themeRibbonRenderer';
import type {
  CameraState,
  MapLayerVisibility,
  ThemeColorOverrides,
  ThemeId,
} from './types';

export const RIBBON_HD_WIDTH = THEME_ZIP_QUALITY_SPECS['4k'].outWidth;
export const RIBBON_HD_HEIGHT = THEME_ZIP_QUALITY_SPECS['4k'].outHeight;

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
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

/**
 * 复用共享单 WebGL2 批渲染器按 3840×2880（1920×1440 @2x）抓取所选 2–6 套主题矢量瓦片并合成为 4K 色带拼图；
 * 若设备 GPU 上下文受限则自动回退到 fallbackThumbs，确保导出不中断。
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
    signal,
    onProgress,
  } = opts;

  const activeThemes: ThemeId[] =
    themes.length >= 2 ? themes.slice(0, 6) : ['paper', 'sunset', 'midnight'];
  const spec = THEME_ZIP_QUALITY_SPECS['4k'];

  const freshCaptured = await captureThemeBatchOffscreen({
    themes: activeThemes,
    cssWidth: spec.cssWidth,
    cssHeight: spec.cssHeight,
    pixelRatio: spec.pixelRatio,
    camera,
    layers,
    themeColorOverrides,
    idleTimeoutMs: 14000,
    signal,
    onThemeCaptured: (_id, _url, done, total) => onProgress?.(done, total),
  });

  const merged: Partial<Record<ThemeId, string>> = {
    ...fallbackThumbs,
    ...freshCaptured,
  };

  return renderThemeRibbonPosterCanvas({
    width: RIBBON_HD_WIDTH,
    height: RIBBON_HD_HEIGHT,
    themes: activeThemes,
    angle,
    thumbs: merged,
    cityName,
    country,
    coordinatesText,
    darkFrame,
  });
}
