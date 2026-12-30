/**
 * [INPUT]: 依赖 ./customStoryPins 的 ProjectedPosterPin/STORY_PIN_ICON_SYMBOLS、./posterTypography 与 ./types
 * [OUTPUT]: 对外提供 SvgLayerBuckets、SvgPosterLayoutRect、VectorPosterSvgOptions、computeSvgPosterLayout、escapeXml、pointsToSvgPolylinePath、ringsToSvgPolygonPath 与 buildVectorPosterSvg
 * [POS]: lib 的纯真矢量分层 SVG 海报文档构建器（零 MapLibre/DOM 依赖），支持全部 5 套海报版式（Poster/Editorial/Gallery/Swiss/Minimal）与暗黑霓虹发光滤镜
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { STORY_PIN_ICON_SYMBOLS, type ProjectedPosterPin } from './customStoryPins';
import {
  getPosterFontFamily,
  POSTER_DISPLAY_SPACING_EM,
  posterTitleText,
} from './posterTypography';
import type { PosterFontStyle, PosterOverlayStyle } from './types';

export interface SvgPosterLayoutRect {
  padX: number;
  padTop: number;
  padBottom: number;
  mapW: number;
  mapH: number;
}

/** 按 5 套海报版式计算真矢量 SVG 的地图取景矩形与留白几何，与 posterCanvasRenderer 严格对齐 */
export function computeSvgPosterLayout(
  width: number,
  height: number,
  posterStyle: PosterOverlayStyle = 'gallery'
): SvgPosterLayoutRect {
  if (posterStyle === 'gallery') {
    const padX = Math.round(width * 0.062);
    const padTop = Math.round(height * 0.052);
    const padBottom = Math.round(height * 0.155);
    return {
      padX,
      padTop,
      padBottom,
      mapW: Math.max(120, width - padX * 2),
      mapH: Math.max(120, height - padTop - padBottom),
    };
  }
  if (posterStyle === 'swiss') {
    const padBottom = Math.round(height * 0.145);
    return {
      padX: 0,
      padTop: 0,
      padBottom,
      mapW: Math.max(120, width),
      mapH: Math.max(120, height - padBottom),
    };
  }
  // poster / editorial / minimal: 满幅地图
  return {
    padX: 0,
    padTop: 0,
    padBottom: 0,
    mapW: Math.max(120, width),
    mapH: Math.max(120, height),
  };
}

export interface SvgLayerBuckets {
  water: string[];
  waterways?: string[];
  parks: string[];
  buildings: string[];
  roadsMinor: string[];
  roadsMajor: string[];
  roadsMotorway: string[];
  route: string[];
}

export interface VectorPosterPalette {
  background: string;
  matBackground: string;
  water: string;
  park: string;
  buildingFill: string;
  buildingStroke: string;
  roadMinor: string;
  roadMajor: string;
  roadMotorway: string;
  routeColor: string;
  ink: string;
  mutedInk: string;
  ruleInk: string;
  isDarkUi: boolean;
}

export interface VectorPosterSvgOptions {
  width: number;
  height: number;
  /** 物理打印尺寸（毫米），写入 SVG 根节点以供绘图仪/激光/排版软件直接按真实尺寸打开 */
  physicalWidthMm: number;
  physicalHeightMm: number;
  padX: number;
  padTop: number;
  mapW: number;
  mapH: number;
  palette: VectorPosterPalette;
  title: string;
  showCityName: boolean;
  subtitle: string;
  coordinatesText: string;
  showCoords: boolean;
  posterFont: PosterFontStyle;
  /** 5 套海报排版风格（默认 gallery，与平面海报预览一致） */
  posterStyle?: PosterOverlayStyle;
  /** 是否叠加地图上下渐隐（poster 模式自动开启） */
  edgeFade?: boolean;
  /** 可选主题名，用于 swiss 版式元信息行 */
  themeName?: string;
  projectedPins: ProjectedPosterPin[];
  showJourneyLine: boolean;
  /** 路网线宽倍率（0.68 / 1.0 / 1.42） */
  roadWeightFactor?: number;
  /** 暗黑主题启用 SVG 霓虹高斯发光滤镜与亮芯 */
  neonGlow?: boolean;
}

export function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmtCoord(n: number): string {
  return Number.isFinite(n) ? n.toFixed(1) : '0';
}

export function pointsToSvgPolylinePath(pts: ReadonlyArray<[number, number]>): string {
  if (pts.length < 2) return '';
  let d = `M${fmtCoord(pts[0][0])},${fmtCoord(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    d += `L${fmtCoord(pts[i][0])},${fmtCoord(pts[i][1])}`;
  }
  return d;
}

export function ringsToSvgPolygonPath(
  rings: ReadonlyArray<ReadonlyArray<[number, number]>>
): string {
  let d = '';
  for (const ring of rings) {
    if (ring.length < 3) continue;
    d += `M${fmtCoord(ring[0][0])},${fmtCoord(ring[0][1])}`;
    for (let i = 1; i < ring.length; i++) {
      d += `L${fmtCoord(ring[i][0])},${fmtCoord(ring[i][1])}`;
    }
    d += 'Z';
  }
  return d;
}

/** 组装结构清晰、分层命名的可编辑真矢量 SVG 海报文档 */
export function buildVectorPosterSvg(
  buckets: SvgLayerBuckets,
  opts: VectorPosterSvgOptions
): string {
  const {
    width,
    height,
    physicalWidthMm,
    physicalHeightMm,
    padX,
    padTop,
    mapW,
    mapH,
    palette,
    title,
    showCityName,
    subtitle,
    coordinatesText,
    showCoords,
    posterFont,
    posterStyle = 'gallery',
    edgeFade = false,
    themeName = '',
    projectedPins,
    showJourneyLine,
    roadWeightFactor = 1.0,
    neonGlow = false,
  } = opts;

  const scale = Math.min(width, height) / 1080;
  const rwScale = scale * Math.max(0.4, Math.min(2.2, roadWeightFactor));
  const fontFamily = escapeXml(getPosterFontFamily(posterFont));
  const sansFamily = escapeXml('"Open Sans", system-ui, sans-serif');
  const monoFamily = escapeXml('"Fira Mono", monospace');
  const applyEdgeFade = edgeFade || posterStyle === 'poster';
  const fadeColor = posterStyle === 'gallery' ? palette.matBackground : palette.background;

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${physicalWidthMm.toFixed(1)}mm" height="${physicalHeightMm.toFixed(1)}mm" viewBox="0 0 ${width} ${height}" data-poster-style="${posterStyle}">`,
    '  <defs>',
    `    <clipPath id="map-frame"><rect x="${padX}" y="${padTop}" width="${mapW}" height="${mapH}" /></clipPath>`,
    ...(applyEdgeFade
      ? [
          `    <linearGradient id="edge-fade-top" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${fadeColor}" stop-opacity="1" /><stop offset="100%" stop-color="${fadeColor}" stop-opacity="0" /></linearGradient>`,
          `    <linearGradient id="edge-fade-bottom" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${fadeColor}" stop-opacity="0" /><stop offset="72%" stop-color="${fadeColor}" stop-opacity="0.92" /><stop offset="100%" stop-color="${fadeColor}" stop-opacity="1" /></linearGradient>`,
        ]
      : []),
    ...(posterStyle === 'editorial'
      ? [
          `    <linearGradient id="editorial-scrim" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${palette.background}" stop-opacity="0" /><stop offset="100%" stop-color="${palette.background}" stop-opacity="${palette.isDarkUi ? '0.82' : '0.88'}" /></linearGradient>`,
        ]
      : []),
    ...(neonGlow
      ? [
          '    <filter id="neon-glow" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="3.2" /></filter>',
        ]
      : []),
    '  </defs>',
    '  <g id="background">',
    `    <rect x="0" y="0" width="${width}" height="${height}" fill="${posterStyle === 'gallery' || posterStyle === 'swiss' ? palette.matBackground : palette.background}" />`,
    `    <rect x="${padX}" y="${padTop}" width="${mapW}" height="${mapH}" fill="${palette.background}" />`,
    '  </g>',
    '  <g id="map-layers" clip-path="url(#map-frame)">',
  ];

  if (buckets.water.length > 0) {
    lines.push(`    <g id="water" fill="${palette.water}" fill-rule="evenodd" stroke="none">`);
    lines.push(`      <path d="${buckets.water.join(' ')}" />`);
    lines.push('    </g>');
  }

  if (buckets.waterways && buckets.waterways.length > 0) {
    lines.push(
      `    <g id="waterways" fill="none" stroke="${palette.water}" stroke-width="${(1.4 * scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    lines.push(`      <path d="${buckets.waterways.join(' ')}" />`);
    lines.push('    </g>');
  }

  if (buckets.parks.length > 0) {
    lines.push(`    <g id="parks" fill="${palette.park}" fill-rule="evenodd" stroke="none">`);
    lines.push(`      <path d="${buckets.parks.join(' ')}" />`);
    lines.push('    </g>');
  }

  if (buckets.buildings.length > 0) {
    lines.push(
      `    <g id="buildings" fill="${palette.buildingFill}" fill-rule="evenodd" stroke="${palette.buildingStroke}" stroke-width="${(0.45 * scale).toFixed(2)}">`
    );
    lines.push(`      <path d="${buckets.buildings.join(' ')}" />`);
    lines.push('    </g>');
  }

  if (buckets.roadsMinor.length > 0) {
    lines.push(
      `    <g id="roads-minor" fill="none" stroke="${palette.roadMinor}" stroke-width="${(0.75 * rwScale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    lines.push(`      <path d="${buckets.roadsMinor.join(' ')}" />`);
    lines.push('    </g>');
  }

  if (buckets.roadsMajor.length > 0) {
    lines.push(
      `    <g id="roads-major" fill="none" stroke="${palette.roadMajor}" stroke-width="${(1.55 * rwScale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    lines.push(`      <path d="${buckets.roadsMajor.join(' ')}" />`);
    lines.push('    </g>');
  }

  if (buckets.roadsMotorway.length > 0) {
    if (neonGlow) {
      lines.push(
        `    <g id="roads-neon-glow" fill="none" stroke="${palette.roadMotorway}" stroke-width="${(6.4 * rwScale).toFixed(2)}" stroke-opacity="0.52" stroke-linecap="round" stroke-linejoin="round" filter="url(#neon-glow)">`
      );
      lines.push(`      <path d="${buckets.roadsMotorway.join(' ')}" />`);
      lines.push('    </g>');
    }
    lines.push(
      `    <g id="roads-motorway" fill="none" stroke="${palette.roadMotorway}" stroke-width="${(2.6 * rwScale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    lines.push(`      <path d="${buckets.roadsMotorway.join(' ')}" />`);
    if (neonGlow) {
      lines.push(
        `      <path d="${buckets.roadsMotorway.join(' ')}" stroke="#ffffff" stroke-opacity="0.72" stroke-width="${(0.95 * rwScale).toFixed(2)}" />`
      );
    }
    lines.push('    </g>');
  }

  if (buckets.route.length > 0) {
    lines.push(
      `    <g id="gpx-route" fill="none" stroke="${palette.routeColor}" stroke-width="${(3.2 * scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    lines.push(`      <path d="${buckets.route.join(' ')}" />`);
    lines.push('    </g>');
  }

  if (projectedPins.length > 0) {
    lines.push('    <g id="story-pins">');
    if (showJourneyLine && projectedPins.length >= 2) {
      const journeyD = pointsToSvgPolylinePath(
        projectedPins.map((p) => [p.x, p.y] as [number, number])
      );
      lines.push(
        `      <path id="story-journey-line" d="${journeyD}" fill="none" stroke="${projectedPins[0].pin.color}" stroke-width="${(2.4 * scale).toFixed(2)}" stroke-dasharray="${(7 * scale).toFixed(1)} ${(5 * scale).toFixed(1)}" stroke-linecap="round" />`
      );
    }
    const r = Number((10 * scale).toFixed(1));
    for (const item of projectedPins) {
      const glyph =
        item.pin.icon === 'pin'
          ? String(item.index + 1)
          : STORY_PIN_ICON_SYMBOLS[item.pin.icon];
      lines.push(
        `      <circle cx="${fmtCoord(item.x)}" cy="${fmtCoord(item.y)}" r="${r}" fill="${item.pin.color}" stroke="#ffffff" stroke-width="${(2.2 * scale).toFixed(1)}" />`
      );
      lines.push(
        `      <text x="${fmtCoord(item.x)}" y="${fmtCoord(item.y + 3.5 * scale)}" text-anchor="middle" font-family="${sansFamily}" font-size="${(10 * scale).toFixed(1)}" font-weight="700" fill="#ffffff">${escapeXml(glyph)}</text>`
      );
      const lbl = item.pin.title.trim();
      if (lbl) {
        lines.push(
          `      <text x="${fmtCoord(item.x)}" y="${fmtCoord(item.y - r - 6 * scale)}" text-anchor="middle" font-family="${sansFamily}" font-size="${(12 * scale).toFixed(1)}" font-weight="600" fill="${palette.ink}">${escapeXml(lbl)}</text>`
        );
      }
    }
    lines.push('    </g>');
  }

  lines.push('  </g>');

  if (applyEdgeFade) {
    const topFadeH = Math.round(mapH * 0.22);
    const botFadeH = Math.round(mapH * (posterStyle === 'poster' ? 0.28 : 0.22));
    lines.push('  <g id="edge-fade">');
    lines.push(`    <rect x="${padX}" y="${padTop}" width="${mapW}" height="${topFadeH}" fill="url(#edge-fade-top)" />`);
    lines.push(`    <rect x="${padX}" y="${padTop + mapH - botFadeH}" width="${mapW}" height="${botFadeH}" fill="url(#edge-fade-bottom)" />`);
    lines.push('  </g>');
  }

  // Style-specific frame border & editable vector typography block
  const pushTitleText = (
    x: number,
    y: number,
    anchor: 'middle' | 'start',
    fontSize: number,
    spacingEm?: number
  ) => {
    if (!showCityName || !title.trim()) return;
    const formatted = posterTitleText(title.trim(), spacingEm);
    const ls = formatted.letterSpacingEm > 0 ? ` letter-spacing="${formatted.letterSpacingEm}em"` : '';
    lines.push(
      `    <text x="${fmtCoord(x)}" y="${fmtCoord(y)}" text-anchor="${anchor}" font-family="${fontFamily}" font-size="${fontSize.toFixed(1)}" font-weight="700"${ls} fill="${palette.ink}">${escapeXml(formatted.text)}</text>`
    );
  };

  if (posterStyle === 'poster') {
    lines.push('  <g id="typography">');
    pushTitleText(width * 0.5, height * 0.858, 'middle', 54 * scale, POSTER_DISPLAY_SPACING_EM);
    lines.push(
      `    <line x1="${fmtCoord(width * 0.4)}" y1="${fmtCoord(height * 0.878)}" x2="${fmtCoord(width * 0.6)}" y2="${fmtCoord(height * 0.878)}" stroke="${palette.ruleInk}" stroke-width="${(1.5 * scale).toFixed(2)}" />`
    );
    if (subtitle.trim()) {
      lines.push(
        `    <text x="${fmtCoord(width * 0.5)}" y="${fmtCoord(height * 0.908)}" text-anchor="middle" font-family="${fontFamily}" font-size="${(20 * scale).toFixed(1)}" font-weight="400" fill="${palette.ink}">${escapeXml(subtitle.trim().toUpperCase())}</text>`
      );
    }
    if (showCoords && coordinatesText.trim()) {
      lines.push(
        `    <text x="${fmtCoord(width * 0.5)}" y="${fmtCoord(subtitle.trim() ? height * 0.936 : height * 0.912)}" text-anchor="middle" font-family="${monoFamily}" font-size="${(14 * scale).toFixed(1)}" fill="${palette.mutedInk}">${escapeXml(coordinatesText.trim())}</text>`
      );
    }
    lines.push(
      `    <text x="${fmtCoord(width - 24 * scale)}" y="${fmtCoord(height - 20 * scale)}" text-anchor="end" font-family="${sansFamily}" font-size="${(10.5 * scale).toFixed(1)}" fill="${palette.mutedInk}" opacity="0.6">© OpenStreetMap contributors</text>`
    );
    lines.push('  </g>');
  } else if (posterStyle === 'editorial') {
    const scrimTop = Math.round(height * 0.68);
    const left = 52 * scale;
    const bottom = height - 48 * scale;
    lines.push('  <g id="frame-border">');
    lines.push(`    <rect x="0" y="${scrimTop}" width="${width}" height="${height - scrimTop}" fill="url(#editorial-scrim)" />`);
    lines.push('  </g>');
    lines.push('  <g id="typography">');
    pushTitleText(left, bottom - 34 * scale, 'start', 48 * scale);
    const meta = [subtitle.trim(), showCoords ? coordinatesText.trim() : ''].filter(Boolean).join(' · ');
    if (meta) {
      lines.push(
        `    <text x="${fmtCoord(left)}" y="${fmtCoord(bottom - 6 * scale)}" text-anchor="start" font-family="${monoFamily}" font-size="${(15 * scale).toFixed(1)}" font-weight="500" fill="${palette.mutedInk}">${escapeXml(meta)}</text>`
      );
    }
    lines.push(
      `    <text x="${fmtCoord(width - left)}" y="${fmtCoord(bottom - 6 * scale)}" text-anchor="end" font-family="${sansFamily}" font-size="${(12 * scale).toFixed(1)}" fill="${palette.mutedInk}">EveryCityMap · © OpenStreetMap</text>`
    );
    lines.push('  </g>');
  } else if (posterStyle === 'swiss') {
    const barY = padTop + mapH;
    const barH = Math.max(72, height - barY);
    const margin = 44 * scale;
    const midY = barY + barH * 0.56;
    lines.push('  <g id="frame-border">');
    lines.push(`    <rect x="0" y="${barY}" width="${width}" height="${barH}" fill="${palette.matBackground}" />`);
    lines.push(`    <line x1="0" y1="${barY}" x2="${width}" y2="${barY}" stroke="${palette.ruleInk}" stroke-width="${(1.5 * scale).toFixed(2)}" />`);
    lines.push('  </g>');
    lines.push('  <g id="typography">');
    pushTitleText(margin, midY, 'start', 36 * scale);
    if (subtitle.trim()) {
      lines.push(
        `    <text x="${fmtCoord(margin)}" y="${fmtCoord(midY + 24 * scale)}" text-anchor="start" font-family="${sansFamily}" font-size="${(14 * scale).toFixed(1)}" font-weight="500" fill="${palette.mutedInk}">${escapeXml(subtitle.trim())}</text>`
      );
    }
    if (showCoords && coordinatesText.trim()) {
      lines.push(
        `    <text x="${fmtCoord(width - margin)}" y="${fmtCoord(midY - 4 * scale)}" text-anchor="end" font-family="${monoFamily}" font-size="${(14 * scale).toFixed(1)}" font-weight="500" fill="${palette.ink}">${escapeXml(coordinatesText.trim())}</text>`
      );
    }
    const swissCredit = [themeName, 'VECTOR', '© OpenStreetMap'].filter(Boolean).join(' · ');
    lines.push(
      `    <text x="${fmtCoord(width - margin)}" y="${fmtCoord(midY + 20 * scale)}" text-anchor="end" font-family="${sansFamily}" font-size="${(12 * scale).toFixed(1)}" fill="${palette.mutedInk}">${escapeXml(swissCredit)}</text>`
    );
    lines.push('  </g>');
  } else if (posterStyle === 'minimal') {
    lines.push('  <g id="typography">');
    lines.push(
      `    <text x="${fmtCoord(width - 24 * scale)}" y="${fmtCoord(height - 22 * scale)}" text-anchor="end" font-family="${sansFamily}" font-size="${(11 * scale).toFixed(1)}" fill="${palette.mutedInk}">© OpenStreetMap contributors</text>`
    );
    lines.push('  </g>');
  } else {
    // gallery (default classic framed mat)
    const footerTop = padTop + mapH;
    const footerH = Math.max(80, height - footerTop);
    const titleY = footerTop + footerH * 0.52;
    lines.push('  <g id="frame-border">');
    lines.push(
      `    <rect x="${padX}" y="${padTop}" width="${mapW}" height="${mapH}" fill="none" stroke="${palette.ruleInk}" stroke-width="${(1.3 * scale).toFixed(2)}" />`
    );
    lines.push(
      `    <line x1="${fmtCoord(width * 0.42)}" y1="${fmtCoord(footerTop + footerH * 0.22)}" x2="${fmtCoord(width * 0.58)}" y2="${fmtCoord(footerTop + footerH * 0.22)}" stroke="${palette.ruleInk}" stroke-width="${(1.2 * scale).toFixed(2)}" />`
    );
    lines.push('  </g>');
    lines.push('  <g id="typography">');
    pushTitleText(width * 0.5, titleY, 'middle', 42 * scale);
    if (subtitle.trim()) {
      lines.push(
        `    <text x="${fmtCoord(width * 0.5)}" y="${fmtCoord(titleY + 28 * scale)}" text-anchor="middle" font-family="${sansFamily}" font-size="${(15 * scale).toFixed(1)}" font-weight="600" fill="${palette.mutedInk}">${escapeXml(subtitle.trim())}</text>`
      );
    }
    if (showCoords && coordinatesText.trim()) {
      lines.push(
        `    <text x="${fmtCoord(width * 0.5)}" y="${fmtCoord(titleY + 52 * scale)}" text-anchor="middle" font-family="${monoFamily}" font-size="${(13 * scale).toFixed(1)}" fill="${palette.mutedInk}">${escapeXml(coordinatesText.trim())}</text>`
      );
    }
    lines.push('  </g>');
  }

  lines.push('</svg>');

  return `${lines.join('\n')}\n`;
}
