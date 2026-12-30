/**
 * [INPUT]: 依赖 ./themes、./holidayFrames、./exportPackaging 的 formatCoordinates、./sectionGeometry 的 chooseSectionGrid、./posterTypography 的 drawPosterTitle 与 ./types
 * [OUTPUT]: 对外提供 UnfoldedPosterOptions、renderUnfoldedDeconstructPosterCanvas 与 renderUnfoldedDeconstructPosterBlob（展开图集海报渲染器）
 * [POS]: lib 的城市剖面展开网格海报合成层，无 Three.js 依赖，由 deconstructPoster 再导出供 3D 剖面展开视图导出消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { chooseSectionGrid } from './sectionGeometry';
import { getTheme } from './themes';
import { formatCoordinates } from './exportPackaging';
import { drawPosterTitle } from './posterTypography';
import {
  drawHolidayPosterBackdrop,
  drawHolidayPosterOrnamentsAndFooter,
  getGiftMarkSymbol,
  type GiftMarkId,
  type HolidayArtworkRect,
  type HolidayFrameId,
} from './holidayFrames';
import type {
  DeconstructLayerId,
  DeconstructPlate,
  PlateMaskShape,
  ThemeId,
} from './types';

export interface UnfoldedPosterOptions {
  plates: DeconstructPlate[];
  visibleLayers: Record<DeconstructLayerId, boolean>;
  mask: PlateMaskShape;
  themeId: ThemeId;
  cardBgHex: string;
  width: number;
  height: number;
  title: string;
  showCityName?: boolean;
  subtitle: string;
  lat: number;
  lng: number;
  showCoords: boolean;
  showCallouts: boolean;
  showBorder: boolean;
  giftMark?: GiftMarkId;
  holidayFrame?: HolidayFrameId;
  holidayGreeting?: string;
  includeSignature?: boolean;
  onProgress?: (pct: number, status: string) => void;
}

/**
 * Renders a museum-grade Unfold poster (grid adapts to layer count & aspect via chooseSectionGrid) matching everycitymap.com at ANY
 * resolution up to 8000 × 8000 px, preserving mask shape (Plate/Organic/Circle), visible layers,
 * Title & layout options, and optional Holiday Card Frame (Pure Gold/Pine Snow/Berry Bell/Ice Gold).
 */
export async function renderUnfoldedDeconstructPosterCanvas(
  opts: UnfoldedPosterOptions
): Promise<HTMLCanvasElement> {
  const {
    plates,
    visibleLayers,
    mask,
    themeId,
    cardBgHex,
    width,
    height,
    title,
    showCityName = true,
    subtitle,
    lat,
    lng,
    showCoords,
    showCallouts,
    showBorder,
    giftMark = 'none',
    holidayFrame = 'none',
    holidayGreeting = 'Merry Christmas 2026',
    includeSignature = false,
    onProgress,
  } = opts;

  const theme = getTheme(themeId);
  const dark = theme.isDarkUi;
  const isHoliday = holidayFrame !== 'none';
  const baseScale = Math.min(width, height) / 1080;

  onProgress?.(15, `Composing Unfold poster (${width}×${height}px)…`);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let artX = 0;
  let artY = 0;
  let artW = width;
  let artH = height;
  let holidayRect: HolidayArtworkRect | null = null;

  if (isHoliday) {
    holidayRect = drawHolidayPosterBackdrop(ctx, width, height, holidayFrame);
    artX = holidayRect.artX;
    artY = holidayRect.artY;
    artW = holidayRect.artW;
    artH = holidayRect.artH;
  } else {
    const padX = showBorder ? Math.round(width * 0.042) : 0;
    const padY = showBorder ? Math.round(height * 0.042) : 0;
    artX = padX;
    artY = padY;
    artW = width - padX * 2;
    artH = height - padY * 2;
  }

  ctx.save();
  if (isHoliday) {
    ctx.beginPath();
    ctx.rect(artX, artY, artW, artH);
    ctx.clip();
  }
  const bgCx = isHoliday ? artX + artW * 0.5 : width * 0.5;
  const bgCy = isHoliday ? artY + artH * 0.48 : height * 0.46;
  const bgGrad = ctx.createRadialGradient(
    bgCx,
    bgCy,
    artW * 0.04,
    bgCx,
    bgCy,
    Math.max(artW, artH) * 0.75
  );
  bgGrad.addColorStop(0, theme.palette.deconstructBgInner);
  bgGrad.addColorStop(1, theme.palette.deconstructBg);
  ctx.fillStyle = bgGrad;
  if (isHoliday) ctx.fillRect(artX, artY, artW, artH);
  else ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const ink = dark ? '#f3f6fb' : '#181c24';
  const mutedInk = dark ? 'rgba(243,246,251,0.62)' : 'rgba(24,28,36,0.56)';
  const ruleInk = dark ? 'rgba(255,255,255,0.16)' : 'rgba(24,28,36,0.12)';
  const coordsStr = formatCoordinates(lat, lng);

  if (!isHoliday && showBorder) {
    ctx.strokeStyle = ruleInk;
    ctx.lineWidth = Math.max(1.5, 1.4 * baseScale);
    ctx.strokeRect(artX, artY, artW, artH);
  }

  let gridTop = artY + Math.round(artH * 0.06);
  let gridBottom = artY + artH - Math.round(artH * 0.06);
  const gridMarginX = Math.round(artW * 0.055);

  if (!isHoliday) {
    const hasTitle = showCityName && Boolean(title.trim());
    const hasSub = Boolean(subtitle.trim()) || showCoords;
    const markSym = getGiftMarkSymbol(giftMark);
    if (hasTitle || hasSub || markSym) {
      const headerY = artY + Math.round(52 * baseScale);
      const headerX = artX + gridMarginX;
      ctx.save();
      ctx.textAlign = 'left';
      if (hasTitle || markSym) {
        ctx.fillStyle = ink;
        ctx.font = `700 ${Math.round(30 * baseScale)}px Merriweather, Georgia, serif`;
        const prefix = markSym ? `${markSym} ` : '';
        if (hasTitle) drawPosterTitle(ctx, `${prefix}${title}`.trim(), headerX, headerY);
      }
      const subParts: string[] = [];
      subParts.push(subtitle.trim() || 'DECONSTRUCTED CITY ATLAS');
      subParts.push(`${plates.filter((p) => visibleLayers[p.id]).length} LAYERS`);
      if (showCoords) subParts.push(coordsStr);
      ctx.fillStyle = mutedInk;
      ctx.font = `500 ${Math.round(10.5 * baseScale)}px "Fira Mono", monospace`;
      ctx.fillText(subParts.join('  ·  '), headerX, headerY + Math.round(20 * baseScale));
      ctx.restore();
      gridTop = headerY + Math.round(48 * baseScale);
    }
    gridBottom = artY + artH - Math.round(36 * baseScale);
  }

  const activePlates = plates.filter((p) => visibleLayers[p.id]);
  const images = await Promise.all(
    activePlates.map(
      (pl) =>
        new Promise<HTMLImageElement>((resolve) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.src = pl.dataUrl;
        })
    )
  );
  onProgress?.(60, `Drawing ${activePlates.length} architectural sheets…`);

  const grid = chooseSectionGrid(activePlates.length, artW / Math.max(1, artH));
  const { cols, rows } = grid;

  const availW = artW - gridMarginX * 2;
  const availH = Math.max(120, gridBottom - gridTop);
  const gapX = Math.round(Math.min(availW, availH) * 0.042);
  const captionH = showCallouts ? Math.round(24 * baseScale) : 0;
  const gapY = Math.round(Math.min(availW, availH) * 0.048) + captionH;

  const maxCardW = (availW - gapX * (cols - 1)) / cols;
  const maxCardH = (availH - gapY * (rows - 1) - captionH) / rows;
  let cardW = maxCardW;
  let cardH = cardW * 0.75;
  if (cardH > maxCardH) {
    cardH = maxCardH;
    cardW = cardH / 0.75;
  }

  const totalGridW = cols * cardW + (cols - 1) * gapX;
  const totalGridH = rows * (cardH + captionH) + (rows - 1) * (gapY - captionH);
  const startX = artX + (artW - totalGridW) * 0.5;
  const startY = gridTop + (availH - totalGridH) * 0.5;
  const radius = Math.round(8 * baseScale);

  for (let i = 0; i < activePlates.length; i++) {
    const pl = activePlates[i];
    const col = grid.colOf(i);
    const row = grid.rowOf(i);
    const x = startX + col * (cardW + gapX);
    const y = startY + row * (cardH + gapY);

    ctx.save();
    if (mask === 'circle') {
      const cx = x + cardW * 0.5;
      const cy = y + cardH * 0.5;
      const rad = Math.min(cardW, cardH) * 0.48;
      ctx.shadowColor = dark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.12)';
      ctx.shadowBlur = 18 * baseScale;
      ctx.shadowOffsetY = 6 * baseScale;
      ctx.fillStyle = cardBgHex;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = 'transparent';

      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(images[i], x, y, cardW, cardH);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = ruleInk;
      ctx.lineWidth = Math.max(1, 1.2 * baseScale);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (mask === 'organic') {
      ctx.fillStyle = cardBgHex;
      ctx.beginPath();
      ctx.ellipse(
        x + cardW * 0.5,
        y + cardH * 0.5,
        cardW * 0.48,
        cardH * 0.46,
        0,
        0,
        Math.PI * 2
      );
      ctx.clip();
      ctx.fillRect(x, y, cardW, cardH);
      ctx.drawImage(images[i], x, y, cardW, cardH);
      ctx.restore();
    } else {
      ctx.shadowColor = dark ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.12)';
      ctx.shadowBlur = 20 * baseScale;
      ctx.shadowOffsetY = 8 * baseScale;
      ctx.fillStyle = cardBgHex;
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, radius);
      ctx.fill();
      ctx.shadowColor = 'transparent';

      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, radius);
      ctx.clip();
      ctx.fillStyle = cardBgHex;
      ctx.fillRect(x, y, cardW, cardH);
      ctx.drawImage(images[i], x, y, cardW, cardH);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = ruleInk;
      ctx.lineWidth = Math.max(1, 1.2 * baseScale);
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, radius);
      ctx.stroke();
      ctx.restore();
    }

    if (showCallouts) {
      const capY = y + cardH + Math.round(16 * baseScale);
      const label = `${pl.index} ${pl.name.toUpperCase()}`;
      ctx.save();
      ctx.font = `600 ${Math.round(9.5 * baseScale)}px "Fira Mono", monospace`;
      const tw = ctx.measureText(label).width;
      const dotR = Math.max(2.2, 2.8 * baseScale);
      const totalW = dotR * 2 + 6 * baseScale + tw;
      const cx0 = x + (cardW - totalW) * 0.5;
      ctx.fillStyle = pl.dotColor;
      ctx.beginPath();
      ctx.arc(cx0 + dotR, capY - 3 * baseScale, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = mutedInk;
      ctx.textAlign = 'left';
      ctx.fillText(label, cx0 + dotR * 2 + 6 * baseScale, capY);
      ctx.restore();
    }
  }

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
  } else if (includeSignature) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = mutedInk;
    ctx.globalAlpha = 0.6;
    ctx.font = `500 ${Math.round(10.5 * baseScale)}px "Open Sans", sans-serif`;
    ctx.fillText('everycitymap.com', width / 2, artY + artH - Math.round(12 * baseScale));
    ctx.restore();
  }

  onProgress?.(98, 'Encoding PNG…');
  return outCanvas;
}

export async function renderUnfoldedDeconstructPosterBlob(
  opts: UnfoldedPosterOptions
): Promise<Blob> {
  const canvas = await renderUnfoldedDeconstructPosterCanvas(opts);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to encode unfolded poster PNG'));
    }, 'image/png');
  });
  opts.onProgress?.(100, 'Ready!');
  return blob;
}
