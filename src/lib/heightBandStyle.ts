/**
 * [INPUT]: 依赖 ./themes 的 getTheme/getEffectiveThemeColors/mixHex，依赖 ./mapSources 的 OFM 矢量源与字形，
 *          依赖 ./sectionAxes 的 HEIGHT_BAND_LAYERS/HEIGHT_BAND_FLOORS，依赖 ./types
 * [OUTPUT]: 对外提供 buildHeightBandStyle（建筑高度剖面切片样式）
 * [POS]: lib 的第三条剖面切分轴样式，与 deconstructStyle、roadHierarchyStyle 并列，由 captureDeconstructPlates 按轴选用；
 *        每层只画一个高度带的建筑足迹，颜色自底色到主题强调色逐级加深
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { getEffectiveThemeColors, getTheme, mixHex } from './themes';
import { makeVectorSource, OPENFREEMAP_GLYPHS } from './mapSources';
import { HEIGHT_BAND_FLOORS, HEIGHT_BAND_LAYERS } from './sectionAxes';
import type { ThemeColorTriplet, ThemeId } from './types';

export function buildHeightBandStyle(
  themeId: ThemeId,
  customColors?: ThemeColorTriplet
): StyleSpecification {
  const theme = getTheme(themeId);
  const dark = theme.isDarkUi;
  const [cBase, , cAccent] = getEffectiveThemeColors(themeId, customColors);
  const ink = dark ? '#ffffff' : '#1f2328';
  // 低层接近底色加墨，越高越接近强调色：顶层图板一眼读出天际线
  const low = mixHex(cBase, ink, dark ? 0.38 : 0.4);
  const high = mixHex(cAccent, ink, dark ? 0.0 : 0.32);
  const height: unknown[] = ['coalesce', ['get', 'render_height'], 0];

  const layers: LayerSpecification[] = [];
  HEIGHT_BAND_LAYERS.forEach((meta, i) => {
    const floor = HEIGHT_BAND_FLOORS[i];
    const ceil = HEIGHT_BAND_FLOORS[i + 1];
    const filter = ['all', ['>=', height, floor], ...(ceil !== undefined ? [['<', height, ceil]] : [])];
    const t = i / Math.max(1, HEIGHT_BAND_LAYERS.length - 1);
    const fill = mixHex(low, high, t);
    layers.push(
      {
        id: `${meta.prefix}fill`,
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'building',
        filter: filter as never,
        paint: { 'fill-color': fill, 'fill-opacity': 1 },
      },
      {
        id: `${meta.prefix}outline`,
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'building',
        filter: filter as never,
        paint: {
          'line-color': mixHex(fill, ink, 0.35),
          'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.4, 16, 0.9],
          'line-opacity': 0.7,
        },
      }
    );
  });

  return {
    version: 8,
    name: `EveryCityMap Height Bands · ${theme.name}`,
    glyphs: OPENFREEMAP_GLYPHS,
    sources: { openmaptiles: makeVectorSource() },
    layers,
  };
}
