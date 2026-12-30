/**
 * [INPUT]: 依赖 ./customStoryPins 的 ProjectedPosterPin/STORY_PIN_ICON_SYMBOLS、./posterTypography 与 ./types
 * [OUTPUT]: 对外提供 SvgLayerBuckets、VectorPosterSvgOptions、escapeXml、pointsToSvgPolylinePath、ringsToSvgPolygonPath 与 buildVectorPosterSvg
 * [POS]: lib 的纯真矢量分层 SVG 海报文档构建器（零 MapLibre/DOM 依赖），输出适配 Illustrator/Figma/AxiDraw 绘图仪与激光雕刻的可编辑分层 SVG
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { STORY_PIN_ICON_SYMBOLS, type ProjectedPosterPin } from './customStoryPins';
import { getPosterFontFamily, posterTitleText } from './posterTypography';
import type { PosterFontStyle } from './types';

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

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${physicalWidthMm.toFixed(1)}mm" height="${physicalHeightMm.toFixed(1)}mm" viewBox="0 0 ${width} ${height}">`,
    '  <defs>',
    `    <clipPath id="map-frame"><rect x="${padX}" y="${padTop}" width="${mapW}" height="${mapH}" /></clipPath>`,
    ...(neonGlow
      ? [
          '    <filter id="neon-glow" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="3.2" /></filter>',
        ]
      : []),
    '  </defs>',
    '  <g id="background">',
    `    <rect x="0" y="0" width="${width}" height="${height}" fill="${palette.matBackground}" />`,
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

  // Gallery hairline border
  lines.push('  <g id="frame-border">');
  lines.push(
    `    <rect x="${padX}" y="${padTop}" width="${mapW}" height="${mapH}" fill="none" stroke="${palette.ruleInk}" stroke-width="${(1.2 * scale).toFixed(2)}" />`
  );
  lines.push('  </g>');

  // Editable vector typography block
  const footerTop = padTop + mapH;
  const footerH = Math.max(80, height - footerTop);
  const titleY = footerTop + footerH * 0.44;
  lines.push('  <g id="typography">');
  if (showCityName && title.trim()) {
    const formatted = posterTitleText(title.trim());
    const letterSpacing = formatted.letterSpacingEm > 0 ? ` letter-spacing="${formatted.letterSpacingEm}em"` : '';
    lines.push(
      `    <text x="${fmtCoord(width / 2)}" y="${fmtCoord(titleY)}" text-anchor="middle" font-family="${fontFamily}" font-size="${(42 * scale).toFixed(1)}" font-weight="700"${letterSpacing} fill="${palette.ink}">${escapeXml(formatted.text)}</text>`
    );
  }
  if (subtitle.trim()) {
    lines.push(
      `    <text x="${fmtCoord(width / 2)}" y="${fmtCoord(titleY + 28 * scale)}" text-anchor="middle" font-family="${sansFamily}" font-size="${(15 * scale).toFixed(1)}" font-weight="600" fill="${palette.mutedInk}">${escapeXml(subtitle.trim())}</text>`
    );
  }
  if (showCoords && coordinatesText.trim()) {
    lines.push(
      `    <text x="${fmtCoord(width / 2)}" y="${fmtCoord(titleY + 52 * scale)}" text-anchor="middle" font-family="${monoFamily}" font-size="${(13 * scale).toFixed(1)}" fill="${palette.mutedInk}">${escapeXml(coordinatesText.trim())}</text>`
    );
  }
  lines.push('  </g>');
  lines.push('</svg>');

  return `${lines.join('\n')}\n`;
}
