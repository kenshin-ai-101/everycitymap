/**
 * [INPUT]: 依赖 ./themes、./atmosphere 的 SolarInfo、./holidayFrames、./posterTypography、./exportPackaging 的 formatCoordinates、./customStoryPins、./thematic 的饮食与公共生活图例及 ./types
 * [OUTPUT]: 对外提供 hexToRgba、PosterCanvasDecorationOptions 与 decorateHighResPosterCanvas（高分辨率平面海报 Canvas 2D 排版、地标钉、渐隐、节日画框与专题图例合成器）
 * [POS]: lib 的纯 Canvas 2D 平面海报排版与装饰渲染层，与 MapLibre 离屏采样解耦，被 exportEngine 消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { SolarInfo } from './atmosphere';
import {
  drawCustomPinsOnPosterCanvas,
  type ProjectedPosterPin,
} from './customStoryPins';
import { formatCoordinates } from './exportPackaging';
import {
  drawHolidayPosterOrnamentsAndFooter,
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayArtworkRect,
  type HolidayFrameId,
} from './holidayFrames';
import {
  drawFittedPosterTitle,
  drawPosterTitle,
  getPosterFontFamily,
  POSTER_DISPLAY_SPACING_EM,
} from './posterTypography';
import {
  drawFoodLegend,
  type FoodLegendLabels,
} from './thematic/foodLegend';
import {
  drawPublicLifeLegend,
  type PublicLifeLegendLabels,
} from './thematic/publicLifeLegend';
import type { getTheme } from './themes';
import type {
  CameraState,
  PosterFontStyle,
  PosterOverlayStyle,
  ThemeColorTriplet,
} from './types';

type PosterTheme = ReturnType<typeof getTheme>;
type FoodLegendStats = Parameters<typeof drawFoodLegend>[1]['stats'];
type PublicLifeStats = Parameters<typeof drawPublicLifeLegend>[1]['stats'];

/** 边缘渐隐高度占地图区的比例：上下各四分之一淡出到画布底色 */
export const EDGE_FADE_RATIO = 0.25;

/** 把 3/6 位十六进制底色转成带透明度的 rgba，用于渐隐渐变 */
export function hexToRgba(hex: string, alpha: number): string {
  const raw = hex.trim().replace(/^#/, '');
  const normalized =
    raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return `rgba(0,0,0,${alpha})`;
  }
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export interface PosterCanvasDecorationOptions {
  width: number;
  height: number;
  padX: number;
  padTop: number;
  padBottom: number;
  mapDestW: number;
  mapDestH: number;
  camera: CameraState;
  theme: PosterTheme;
  customColors?: ThemeColorTriplet;
  solar: SolarInfo;
  mode: '2d' | '3d';
  posterStyle: PosterOverlayStyle;
  posterFont?: PosterFontStyle;
  title: string;
  showCityName: boolean;
  subtitle: string;
  showCoords: boolean;
  giftMark: GiftMarkId;
  holidayFrame: HolidayFrameId;
  holidayRect: HolidayArtworkRect | null;
  holidayGreeting: string;
  includeSignature: boolean;
  edgeFade: boolean;
  foodLegend?: FoodLegendLabels;
  foodStats?: FoodLegendStats | null;
  publicLifeLegend?: PublicLifeLegendLabels;
  publicLifeStats?: PublicLifeStats | null;
  projectedPins?: ProjectedPosterPin[];
  showJourneyLine?: boolean;
}

/**
 * Composites atmosphere tint, edge fade, typography/framing (Holiday/Poster/Editorial/Gallery/Swiss/Minimal),
 * free-tier signature, and thematic legends onto the rendered map canvas.
 */
export function decorateHighResPosterCanvas(
  ctx: CanvasRenderingContext2D,
  opts: PosterCanvasDecorationOptions
): void {
  const {
    width,
    height,
    padX,
    padTop,
    padBottom,
    mapDestW,
    mapDestH,
    camera,
    theme,
    customColors,
    solar,
    mode,
    posterStyle,
    posterFont,
    title,
    showCityName,
    subtitle,
    showCoords,
    giftMark,
    holidayFrame,
    holidayRect,
    holidayGreeting,
    includeSignature,
    edgeFade,
    foodLegend,
    foodStats,
    publicLifeLegend,
    publicLifeStats,
    projectedPins = [],
    showJourneyLine = true,
  } = opts;

  const isHoliday = holidayFrame !== 'none';
  const isGallery = !isHoliday && posterStyle === 'gallery';
  const isSwiss = !isHoliday && posterStyle === 'swiss';
  const isMinimalPoster = !isHoliday && posterStyle === 'poster';

  const themeBaseBg = customColors?.[0] || theme.palette.background;
  const matBg = isMinimalPoster
    ? themeBaseBg
    : theme.isDarkUi
      ? '#0d1016'
      : '#fbfaf7';
  const posterAccentInk = theme.posterText || (theme.isDarkUi ? '#f4f6fa' : '#14171c');
  const textInk = isMinimalPoster
    ? posterAccentInk
    : theme.isDarkUi
      ? '#f4f6fa'
      : '#14171c';
  const mutedInk = isMinimalPoster
    ? hexToRgba(posterAccentInk, 0.72)
    : theme.isDarkUi
      ? 'rgba(244,246,250,0.62)'
      : 'rgba(20,23,28,0.56)';
  const ruleInk = isMinimalPoster
    ? hexToRgba(posterAccentInk, 0.65)
    : theme.isDarkUi
      ? 'rgba(255,255,255,0.16)'
      : 'rgba(20,23,28,0.16)';
  const titleFontFamily = getPosterFontFamily(
    posterStyle === 'poster' && posterFont === undefined ? 'sans' : (posterFont ?? 'serif')
  );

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

  // 边缘渐隐：地图上下各四分之一淡出到主题真实底色（poster 渐隐画报模式始终启用，其余模式由 edgeFade 控制）
  const applyEdgeFade = edgeFade || isMinimalPoster;
  if (applyEdgeFade) {
    const fadeColor = isGallery ? matBg : themeBaseBg;
    const fadeHeight = mapDestH * EDGE_FADE_RATIO;
    const topFade = ctx.createLinearGradient(0, padTop, 0, padTop + fadeHeight);
    topFade.addColorStop(0, hexToRgba(fadeColor, 1));
    topFade.addColorStop(1, hexToRgba(fadeColor, 0));
    ctx.fillStyle = topFade;
    ctx.fillRect(padX, padTop, mapDestW, fadeHeight);

    const bottomFadeHeight = isMinimalPoster ? mapDestH * 0.28 : fadeHeight;
    const bottomTop = padTop + mapDestH - bottomFadeHeight;
    const bottomFade = ctx.createLinearGradient(0, bottomTop, 0, padTop + mapDestH);
    bottomFade.addColorStop(0, hexToRgba(fadeColor, 0));
    bottomFade.addColorStop(0.72, hexToRgba(fadeColor, 0.92));
    bottomFade.addColorStop(1, hexToRgba(fadeColor, 1));
    ctx.fillStyle = bottomFade;
    ctx.fillRect(padX, bottomTop, mapDestW, bottomFadeHeight);
  }

  const baseScale = Math.min(width, height) / 1080;

  if (projectedPins.length > 0) {
    drawCustomPinsOnPosterCanvas(ctx, projectedPins, {
      mapLeft: padX,
      mapTop: padTop,
      mapWidth: mapDestW,
      mapHeight: mapDestH,
      scale: baseScale,
      isDark: theme.isDarkUi,
      showJourneyLine,
    });
  }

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
  } else if (posterStyle === 'poster') {
    // 渐隐画报版式（致敬 maptoposter）：全幅主题色上下渐隐 + 底部对称宽字距题签、装饰细线、副标题与坐标
    const cx = width * 0.5;
    const titleY = Math.round(height * 0.858);
    const ruleY = Math.round(height * 0.878);
    const subY = Math.round(height * 0.908);
    const coordY = Math.round(height * 0.936);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    if (showCityName && title.trim()) {
      ctx.fillStyle = textInk;
      const prefix = markSym ? `${markSym} ` : '';
      drawFittedPosterTitle(ctx, `${prefix}${title}`, cx, titleY, {
        weight: 700,
        family: titleFontFamily,
        baseSize: Math.round(62 * baseScale),
        maxWidth: width * 0.84,
        minSize: Math.round(22 * baseScale),
        latinSpacingEm: POSTER_DISPLAY_SPACING_EM,
      });
    }

    // 居中装饰细线（画幅 20% 宽）
    ctx.strokeStyle = ruleInk;
    ctx.lineWidth = Math.max(1.25, 1.6 * baseScale);
    ctx.beginPath();
    ctx.moveTo(width * 0.4, ruleY);
    ctx.lineTo(width * 0.6, ruleY);
    ctx.stroke();

    if (subtitle.trim()) {
      ctx.fillStyle = textInk;
      drawFittedPosterTitle(ctx, subtitle, cx, subY, {
        weight: 400,
        family: titleFontFamily,
        baseSize: Math.round(22 * baseScale),
        maxWidth: width * 0.72,
        minSize: Math.round(13 * baseScale),
        latinSpacingEm: 0.16,
      });
    }

    if (showCoords) {
      ctx.fillStyle = mutedInk;
      ctx.font = `400 ${Math.round(15 * baseScale)}px "Fira Mono", ui-monospace, monospace`;
      ctx.fillText(coordsStr, cx, subtitle.trim() ? coordY : subY + Math.round(4 * baseScale));
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = hexToRgba(posterAccentInk, 0.45);
    ctx.font = `400 ${Math.round(11 * baseScale)}px "Open Sans", sans-serif`;
    ctx.fillText(
      '© OpenStreetMap contributors',
      width - Math.round(24 * baseScale),
      height - Math.round(20 * baseScale)
    );
  } else if (posterStyle === 'editorial') {
    const vGrad = ctx.createLinearGradient(0, height * 0.68, 0, height);
    vGrad.addColorStop(0, hexToRgba(themeBaseBg, 0));
    vGrad.addColorStop(1, hexToRgba(themeBaseBg, theme.isDarkUi ? 0.78 : 0.85));
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, height * 0.68, width, height * 0.32);

    const left = Math.round(52 * baseScale);
    const bottom = height - Math.round(48 * baseScale);

    ctx.textAlign = 'left';
    if (showCityName && title.trim()) {
      ctx.fillStyle = textInk;
      const prefix = markSym ? `${markSym} ` : '';
      drawFittedPosterTitle(ctx, `${prefix}${title}`, left, bottom - Math.round(34 * baseScale), {
        weight: 700,
        family: titleFontFamily,
        baseSize: Math.round(54 * baseScale),
        maxWidth: width - left * 2,
        minSize: Math.round(24 * baseScale),
      });
    }

    ctx.fillStyle = mutedInk;
    ctx.font = `500 ${Math.round(17 * baseScale)}px "Fira Mono", monospace`;
    const metaLine = [subtitle, showCoords ? coordsStr : ''].filter(Boolean).join(' · ');
    if (metaLine) {
      ctx.fillText(metaLine, left, bottom - Math.round(6 * baseScale));
    }

    ctx.textAlign = 'right';
    ctx.font = `400 ${Math.round(13 * baseScale)}px "Open Sans", sans-serif`;
    ctx.fillText('EveryCityMap · © OpenStreetMap', width - left, bottom - Math.round(6 * baseScale));
  } else if (posterStyle === 'gallery') {
    ctx.strokeStyle = ruleInk;
    ctx.lineWidth = Math.max(1.5, 1.5 * baseScale);
    ctx.strokeRect(padX, padTop, mapDestW, mapDestH);

    const footerCenterY = padTop + mapDestH + padBottom * 0.52;
    ctx.textAlign = 'center';

    ctx.strokeStyle = ruleInk;
    ctx.beginPath();
    ctx.moveTo(width * 0.42, padTop + mapDestH + padBottom * 0.22);
    ctx.lineTo(width * 0.58, padTop + mapDestH + padBottom * 0.22);
    ctx.stroke();

    ctx.fillStyle = textInk;
    drawFittedPosterTitle(ctx, title, width / 2, footerCenterY, {
      weight: 700,
      family: titleFontFamily,
      baseSize: Math.round(46 * baseScale),
      maxWidth: width * 0.82,
      minSize: Math.round(20 * baseScale),
    });

    ctx.fillStyle = mutedInk;
    ctx.font = `600 ${Math.round(16 * baseScale)}px "Open Sans", sans-serif`;
    if (subtitle) {
      drawPosterTitle(ctx, subtitle, width / 2, footerCenterY + Math.round(28 * baseScale));
    }

    if (showCoords) {
      ctx.font = `400 ${Math.round(14 * baseScale)}px "Fira Mono", monospace`;
      ctx.fillText(coordsStr, width / 2, footerCenterY + Math.round(52 * baseScale));
    }
  } else if (posterStyle === 'swiss') {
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
    drawFittedPosterTitle(ctx, title, margin, midY, {
      weight: 700,
      family: titleFontFamily,
      baseSize: Math.round(38 * baseScale),
      maxWidth: width * 0.52,
      minSize: Math.round(18 * baseScale),
    });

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
    const margin = Math.round(24 * baseScale);
    ctx.textAlign = 'right';
    ctx.fillStyle = mutedInk;
    ctx.font = `400 ${Math.round(12 * baseScale)}px "Open Sans", sans-serif`;
    ctx.fillText('© OpenStreetMap contributors', width - margin, height - margin);
  }

  // 免费社交预览档的 everycitymap.com 轻量署名（柔和 58% 不透明度，视觉层级退居标题与坐标之下）
  if (includeSignature && !isHoliday) {
    const fontPx = Math.max(10, Math.round(0.0135 * width));
    const x = Math.round(0.028 * width);
    const y = isSwiss ? padTop + mapDestH - Math.round(0.02 * height) : Math.round(0.974 * height);
    ctx.save();
    ctx.globalAlpha = 0.58;
    ctx.font = `500 ${fontPx}px "Open Sans", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.5, fontPx * 0.22);
    ctx.strokeStyle = hexToRgba(themeBaseBg, 0.72);
    ctx.strokeText('everycitymap.com', x, y);
    ctx.fillStyle = textInk;
    ctx.fillText('everycitymap.com', x, y);
    ctx.restore();
  }

  if (foodStats && foodLegend) {
    const inset = Math.round(24 * baseScale);
    drawFoodLegend(ctx, {
      stats: foodStats,
      labels: foodLegend,
      right: padX + mapDestW - inset,
      top: padTop + inset,
      scale: baseScale,
      isDark: theme.isDarkUi,
    });
  }

  if (publicLifeStats && publicLifeLegend) {
    const inset = Math.round(24 * baseScale);
    drawPublicLifeLegend(ctx, {
      stats: publicLifeStats,
      labels: publicLifeLegend,
      right: padX + mapDestW - inset,
      top: padTop + inset,
      scale: baseScale,
      isDark: theme.isDarkUi,
    });
  }
}
