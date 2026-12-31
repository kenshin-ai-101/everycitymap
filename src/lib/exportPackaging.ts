/**
 * [INPUT]: 按需动态加载 jszip，依赖 ./themes 的 getTheme、./sectionGeometry 的 chooseSectionGrid、./posterTypography 的 drawPosterTitle 与 ./types
 * [OUTPUT]: 对外提供 formatCoordinates、renderShareCardFromCanvas、renderUnfoldedSheetPng、downloadDeconstructZipPack、triggerDataUrlDownload 与 triggerBlobDownload
 * [POS]: lib 的导出打包与文件下载工具层，由 exportEngine 统一再导出，被 ShareModal、DeconstructView、ExportStudioOverlay 与录制器复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { trackPosterDownloadFromFilename } from './analytics';
import { getTheme } from './themes';
import { chooseSectionGrid } from './sectionGeometry';
import { drawPosterTitle } from './posterTypography';
import type { DeconstructPlate, ThemeId } from './types';

export function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir} · ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

/** Render a crisp 1200×900 social share card from the live map canvas */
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
    drawPosterTitle(ctx, options.cityName, 48, h - 78);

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

/** 展开图集 PNG：网格随层数自适应（见 chooseSectionGrid），画布高度随行数计算 */
export async function renderUnfoldedSheetPng(
  plates: DeconstructPlate[],
  cityName: string,
  themeId: ThemeId,
  lat: number,
  lng: number
): Promise<string> {
  const theme = getTheme(themeId);
  const w = 2400;
  const grid = chooseSectionGrid(plates.length, 2.2);
  const cols = grid.cols;
  const marginX = 96;
  const startY = 170;
  const gapX = 52;
  const gapY = 56;
  const cardW = (w - marginX * 2 - gapX * (cols - 1)) / cols;
  const cardH = Math.round(cardW * 0.75);
  const h = Math.round(startY + grid.rows * cardH + (grid.rows - 1) * gapY + 130);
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
  drawPosterTitle(ctx, `${cityName} · ${plates.length}-LAYER CITY SECTION`, 90, 108);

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

  for (let i = 0; i < plates.length; i++) {
    const col = grid.colOf(i);
    const row = grid.rowOf(i);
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
  ctx.fillText(
    `EveryCityMap · ${plates.length}-Layer City Section Sheet · © OpenStreetMap contributors (ODbL 1.0) · VersaTiles`,
    90,
    h - 38
  );

  return canvas.toDataURL('image/png');
}

function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(',');
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

/** 打包全部剖面分层 PNG（按 index-名称 命名，自下而上）+ 3D 堆叠快照 + 展开图集为 .ZIP */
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
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const layersDir = zip.folder('layers')!;
  const compositesDir = zip.folder('composites')!;

  const slug = citySlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const kebab = (t: string) => t.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  for (const plate of plates) {
    layersDir.file(`${plate.index}-${kebab(plate.name)}-${slug}-${themeId}.png`, dataUrlToBase64(plate.dataUrl), {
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

  const unfoldedDataUrl = await renderUnfoldedSheetPng(
    plates,
    cityName,
    themeId,
    lat,
    lng
  );
  compositesDir.file(
    `00-unfolded-sheet-atlas-${slug}-${themeId}.png`,
    dataUrlToBase64(unfoldedDataUrl),
    { base64: true }
  );

  // README 由分层元数据生成：分层增删后清单自动同步
  zip.file(
    'README.txt',
    [
      `EveryCityMap · ${plates.length}-Layer City Section Pack (underground → street level)`,
      `City: ${cityName} (${formatCoordinates(lat, lng)})`,
      `Theme: ${themeId}`,
      '',
      `All ${plates.length} PNG files in /layers share identical pixel dimensions (${plates[0]?.width ?? 1024}x${plates[0]?.height ?? 1024}px).`,
      'Drop them directly into Figma, Photoshop, or Illustrator at (0, 0) for pixel-perfect registration:',
      ...plates.map(
        (pl) =>
          `  ${pl.index} ${pl.name.padEnd(20)} — ${pl.opaque ? 'Opaque base' : 'Transparent PNG'} (${pl.description})`
      ),
      '',
      'Map data © OpenStreetMap contributors (ODbL 1.0) · VersaTiles · Mapterhorn.',
    ].join('\n')
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, `everycitymap-${slug}-${themeId}-${plates.length}-layers.zip`);
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  trackPosterDownloadFromFilename(filename);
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
  trackPosterDownloadFromFilename(filename);
}
