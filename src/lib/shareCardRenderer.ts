/**
 * [INPUT]: 依赖 ./qrcode 的 drawQrCodeOnCanvas、./themes 的 DECONSTRUCT_LAYER_COUNT、./holidayFrames 的节日配色和装饰图元与 ./posterTypography 的 drawFittedPosterTitle
 * [OUTPUT]: 对外提供 EditorialShareCardOptions 与 renderEditorialShareCardCanvas 分享卡片 Canvas 渲染器
 * [POS]: lib 的编辑风格与节日分享卡片合成器，被 ShareModal 消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { drawQrCodeOnCanvas } from './qrcode';
import { drawFittedPosterTitle } from './posterTypography';
import { DECONSTRUCT_LAYER_COUNT } from './themes';
import {
  drawFourPointStar,
  drawSoftBokehField,
  drawTopRibbonBell,
  drawTopStringLights,
  HOLIDAY_THEMES,
  type ShareCardStyleId,
} from './holidayFrames';

export interface EditorialShareCardOptions {
  artworkSource: HTMLCanvasElement | HTMLImageElement;
  artworkFit?: 'cover' | 'contain';
  artworkBg?: string;
  cityName: string;
  country: string;
  coordinatesText: string;
  showCoordinates: boolean;
  shareUrl: string;
  cardStyle: ShareCardStyleId;
  holidayGreeting?: string;
  authorName?: string;
  authorAvatarImg?: HTMLImageElement | null;
}

export function renderEditorialShareCardCanvas(
  opts: EditorialShareCardOptions
): HTMLCanvasElement {
  const {
    artworkSource,
    artworkFit = 'cover',
    artworkBg = '#f5f7fa',
    cityName,
    country,
    coordinatesText,
    showCoordinates,
    shareUrl,
    cardStyle,
    holidayGreeting = 'Merry Christmas 2026',
    authorName = '',
    authorAvatarImg = null,
  } = opts;

  const w = 1600;
  const h = 1320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const isHoliday = cardStyle !== 'classic';
  const holidayMeta = isHoliday ? HOLIDAY_THEMES[cardStyle] : null;
  const scale = w / 1080;

  // 1. Card Outer Paper / Festive Background
  if (holidayMeta) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, holidayMeta.bgTop);
    grad.addColorStop(1, holidayMeta.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    drawSoftBokehField(ctx, w, h, scale * 0.8, holidayMeta.id);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Outer Card Frame & Editorial Crop Marks / Festive Borders
  const pad = 22;
  const innerX = 42;
  const headerTop = 36;
  const headerH = 196;
  const artTop = headerTop + headerH;
  const footerH = 54;
  const artH = h - artTop - footerH;
  const artW = w - innerX * 2;

  // 头部右侧品牌区与二维码几何：标题排版据此避让，避免长城市名压到分隔线
  const qrSize = 152;
  const qrX = w - innerX - qrSize;
  const qrY = headerTop + 18;
  const dividerX = qrX - 246;

  if (holidayMeta) {
    ctx.save();
    ctx.strokeStyle = holidayMeta.borderOuter;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.strokeStyle = holidayMeta.borderInner;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pad + 8, pad + 8, w - (pad + 8) * 2, h - (pad + 8) * 2);
    ctx.restore();

    // Subtle top festive ornaments along top border
    if (holidayMeta.id === 'pure-gold' || holidayMeta.id === 'ice-gold') {
      drawFourPointStar(ctx, w * 0.28, pad + 1, 9, holidayMeta.accent, false);
      drawFourPointStar(ctx, w * 0.50, pad + 1, 11, holidayMeta.accent, false);
      drawFourPointStar(ctx, w * 0.72, pad + 1, 9, holidayMeta.accent, false);
    } else if (holidayMeta.id === 'pine-snow') {
      drawTopStringLights(ctx, pad + 26, w - pad - 26, pad + 8, 12, 0.78);
    } else if (holidayMeta.id === 'berry-bell') {
      drawTopRibbonBell(ctx, w * 0.5, pad + 12, 16);
    }
  } else {
    ctx.strokeStyle = 'rgba(20, 24, 32, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    // Classic L-shaped editorial corner crop marks inside top-left and top-right
    ctx.strokeStyle = 'rgba(20, 24, 32, 0.26)';
    ctx.lineWidth = 1.5;
    const cm = 24;
    const cOff = pad + 14;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(cOff, cOff + cm);
    ctx.lineTo(cOff, cOff);
    ctx.lineTo(cOff + cm, cOff);
    // Top-right
    ctx.moveTo(w - cOff - cm, cOff);
    ctx.lineTo(w - cOff, cOff);
    ctx.lineTo(w - cOff, cOff + cm);
    ctx.stroke();
  }

  // 3. Top Header Bar — Left: City Name + Optional Holiday Greeting + Subtitle/Coords + Optional Author
  const titleColor = holidayMeta ? holidayMeta.titleColor : '#15181e';
  const mutedColor = holidayMeta ? holidayMeta.mutedColor : '#667085';
  const dividerColor = holidayMeta ? holidayMeta.borderInner : 'rgba(20, 24, 32, 0.16)';

  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = titleColor;
  drawFittedPosterTitle(ctx, cityName, innerX + 6, headerTop + 76, {
    weight: 700,
    family: 'Merriweather, Georgia, serif',
    baseSize: 66,
    maxWidth: dividerX - (innerX + 6) - 28,
    minSize: 30,
  });

  if (holidayMeta && holidayGreeting.trim()) {
    ctx.fillStyle = holidayMeta.greetingColor;
    ctx.font = 'italic 600 24px Merriweather, Georgia, serif';
    ctx.fillText(`✦ ${holidayGreeting.trim()}`, innerX + 8, headerTop + 116);
  }

  const subItems: string[] = [];
  if (cityName && country) subItems.push(`${cityName} · ${country}`);
  else if (country) subItems.push(country);
  if (showCoordinates && coordinatesText) subItems.push(coordinatesText);

  ctx.fillStyle = mutedColor;
  ctx.font = '500 21px "Open Sans", sans-serif';
  ctx.fillText(
    subItems.join('  ·  '),
    innerX + 8,
    headerTop + (holidayMeta ? 156 : 146)
  );

  // Optional Author Avatar + Name badge on top header right-of-title
  if (authorName.trim() || authorAvatarImg) {
    const badgeY = headerTop + (holidayMeta ? 172 : 168);
    let textStartX = innerX + 8;
    if (authorAvatarImg) {
      const avR = 14;
      ctx.save();
      ctx.beginPath();
      ctx.arc(innerX + 8 + avR, badgeY - 4, avR, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(authorAvatarImg, innerX + 8, badgeY - 4 - avR, avR * 2, avR * 2);
      ctx.restore();
      textStartX = innerX + 8 + avR * 2 + 10;
    } else if (authorName.trim()) {
      const avR = 13;
      const g = ctx.createLinearGradient(innerX + 8, badgeY - 17, innerX + 34, badgeY + 9);
      g.addColorStop(0, '#0ea5e9');
      g.addColorStop(1, '#10b981');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(innerX + 8 + avR, badgeY - 4, avR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px "Open Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(authorName.trim()[0].toUpperCase(), innerX + 8 + avR, badgeY);
      ctx.textAlign = 'left';
      textStartX = innerX + 8 + avR * 2 + 10;
    }
    if (authorName.trim()) {
      ctx.fillStyle = titleColor;
      ctx.font = '600 18px "Open Sans", sans-serif';
      ctx.fillText(`Shared by ${authorName.trim()}`, textStartX, badgeY + 2);
    }
  }
  ctx.restore();

  // 4. Top Header Bar — Right: Vertical Hairline Divider + EveryCityMap Brand Mark + Crisp Scannable QR Code
  ctx.save();
  ctx.strokeStyle = dividerColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(dividerX, headerTop + 26);
  ctx.lineTo(dividerX, headerTop + headerH - 22);
  ctx.stroke();

  // Geometric diamond logo icon + "EveryCityMap" wordmark
  const logoX = dividerX + 32;
  const logoY = headerTop + headerH * 0.5 - 2;
  ctx.fillStyle = titleColor;
  ctx.beginPath();
  ctx.moveTo(logoX, logoY - 13);
  ctx.lineTo(logoX + 11, logoY);
  ctx.lineTo(logoX, logoY + 13);
  ctx.lineTo(logoX - 11, logoY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = holidayMeta ? holidayMeta.bgTop : '#ffffff';
  ctx.beginPath();
  ctx.arc(logoX, logoY, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = titleColor;
  ctx.font = '700 24px "Open Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('EveryCityMap', logoX + 20, logoY + 1);
  ctx.restore();

  // Crisp scannable QR Code (white mat behind QR on Holiday styles for 100% camera contrast)
  ctx.save();
  if (holidayMeta) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12);
    ctx.strokeStyle = holidayMeta.borderInner;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12);
  }
  drawQrCodeOnCanvas(ctx, shareUrl, qrX, qrY, qrSize, '#181c24', '#ffffff');
  ctx.restore();

  // 5. Main Artwork Body (cover for live 3D viewport snapshots; contain for framed exported posters so borders never clip)
  ctx.save();
  ctx.beginPath();
  ctx.rect(innerX, artTop, artW, artH);
  ctx.clip();
  ctx.fillStyle = artworkBg;
  ctx.fillRect(innerX, artTop, artW, artH);

  const srcW =
    artworkSource instanceof HTMLCanvasElement
      ? artworkSource.width
      : artworkSource.naturalWidth || artworkSource.width;
  const srcH =
    artworkSource instanceof HTMLCanvasElement
      ? artworkSource.height
      : artworkSource.naturalHeight || artworkSource.height;

  const srcAspect = srcW / Math.max(1, srcH);
  const dstAspect = artW / Math.max(1, artH);
  let drawW = artW;
  let drawH = artH;
  let drawX = innerX;
  let drawY = artTop;

  if (artworkFit === 'contain') {
    const padInner = 16;
    const availW = artW - padInner * 2;
    const availH = artH - padInner * 2;
    const availAspect = availW / Math.max(1, availH);
    if (srcAspect > availAspect) {
      drawW = availW;
      drawH = availW / srcAspect;
    } else {
      drawH = availH;
      drawW = availH * srcAspect;
    }
    drawX = innerX + (artW - drawW) * 0.5;
    drawY = artTop + (artH - drawH) * 0.5;
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
  } else if (srcAspect > dstAspect) {
    drawH = artH;
    drawW = artH * srcAspect;
    drawX = innerX - (drawW - artW) * 0.5;
  } else {
    drawW = artW;
    drawH = artW / srcAspect;
    drawY = artTop - (drawH - artH) * 0.5;
  }
  ctx.drawImage(artworkSource, drawX, drawY, drawW, drawH);
  ctx.restore();

  // Crisp frame line around the artwork body
  ctx.strokeStyle = holidayMeta ? holidayMeta.borderOuter : 'rgba(20, 24, 32, 0.28)';
  ctx.lineWidth = holidayMeta ? 2 : 1.4;
  ctx.strokeRect(innerX, artTop, artW, artH);

  // 6. Subtle Editorial Attribution Footer
  ctx.save();
  ctx.fillStyle = mutedColor;
  ctx.font = '500 16px "Open Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`EveryCityMap · ${DECONSTRUCT_LAYER_COUNT}-Layer City Section`, innerX, h - 22);
  ctx.textAlign = 'right';
  ctx.fillText('© OpenStreetMap contributors · Free Local Export', w - innerX, h - 22);
  ctx.restore();

  return canvas;
}
