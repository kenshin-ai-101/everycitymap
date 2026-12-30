/**
 * [INPUT]: 依赖 three 的离屏渲染，依赖 ./themes、./holidayFrames、./exportEngine 的 formatCoordinates，依赖 ./sectionGeometry 的 chooseSectionGrid，依赖 ./posterTypography 的脚本感知标题排版
 * [OUTPUT]: 对外提供 renderTiledDeconstructPosterBlob（3D 堆叠/层叠海报）、renderUnfoldedDeconstructPosterBlob（展开海报）
 * [POS]: lib 的城市剖面海报合成器，被 DeconstructView 导出流程调用；堆叠侧标注按层自动去重叠，展开网格随层数与画幅自适应
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { chooseSectionGrid } from './sectionGeometry';
import * as THREE from 'three';
import { getTheme } from './themes';
import { formatCoordinates } from './exportEngine';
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
  DeconstructLayout,
  DeconstructPlate,
  PlateMaskShape,
  ThemeId,
} from './types';

export interface DeconstructPosterOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  meshes: Map<DeconstructLayerId, THREE.Mesh>;
  plates: DeconstructPlate[];
  visibleLayers: Record<DeconstructLayerId, boolean>;
  mask: PlateMaskShape;
  layout: Exclude<DeconstructLayout, 'unfold'>;
  themeId: ThemeId;
  /** Target output image dimensions (up to 8000 × 8000 px) */
  width: number;
  height: number;
  /** Ratio of the framing box height to the live WebGL viewport height for 1:1 framing fidelity */
  frameHeightRatio: number;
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
 * Renders a museum-grade 3D multi-layer city-section poster at ANY resolution up to 8000 × 8000 px
 * using tiled `camera.setViewOffset` passes on the existing Three.js WebGL context (staying safely
 * within GPU 2048px tile bounds), then composites crisp vector callout leaders, gift marks,
 * serif typography, or full Holiday Card Frames (Pure Gold / Pine Snow / Berry Bell / Ice Gold).
 */
export async function renderTiledDeconstructPosterCanvas(
  opts: DeconstructPosterOptions
): Promise<HTMLCanvasElement> {
  const {
    renderer,
    scene,
    camera,
    meshes,
    plates,
    visibleLayers,
    mask,
    layout,
    themeId,
    width,
    height,
    frameHeightRatio,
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
    // 1. Render Holiday Card outer festive backdrop + borders + white window mat
    holidayRect = drawHolidayPosterBackdrop(ctx, width, height, holidayFrame);
    artX = holidayRect.artX;
    artY = holidayRect.artY;
    artW = holidayRect.artW;
    artH = holidayRect.artH;
  } else {
    const padX = showBorder ? Math.round(width * 0.042) : 0;
    const padTop = showBorder ? Math.round(height * 0.042) : 0;
    const padBottom = showBorder ? Math.round(height * 0.042) : 0;
    artX = padX;
    artY = padTop;
    artW = width - padX * 2;
    artH = height - padTop - padBottom;
  }

  // Studio gallery backdrop gradient (full canvas for classic, or clipped to inner art window for Holiday)
  ctx.save();
  if (isHoliday) {
    ctx.beginPath();
    ctx.rect(artX, artY, artW, artH);
    ctx.clip();
  }
  const bgCx = isHoliday ? artX + artW * 0.5 : width * 0.5;
  const bgCy = isHoliday ? artY + artH * 0.46 : height * 0.45;
  const bgGrad = ctx.createRadialGradient(
    bgCx,
    bgCy,
    artW * 0.04,
    bgCx,
    bgCy,
    Math.max(artW, artH) * 0.76
  );
  bgGrad.addColorStop(0, theme.palette.deconstructBgInner);
  bgGrad.addColorStop(1, theme.palette.deconstructBg);
  ctx.fillStyle = bgGrad;
  if (isHoliday) {
    ctx.fillRect(artX, artY, artW, artH);
  } else {
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();

  // Save current live renderer state so we restore seamlessly after tiled capture
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();

  // Clone live camera and match vertical framing of the crop box
  const exportCam = camera.clone();
  exportCam.aspect = artW / Math.max(1, artH);
  const marginBoost = isHoliday
    ? 1.06
    : showCallouts && (layout === 'stack' || layout === 'crystal' || layout === 'helix' || layout === 'dome')
      ? 1.12
      : 1.02;
  const clampedRatio = Math.max(0.35, Math.min(1.24, frameHeightRatio * marginBoost));
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * clampedRatio;
  exportCam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfTan));
  exportCam.updateProjectionMatrix();

  // Compute tile grid (max 2000px per tile -> 4×4 = true 8000 × 8000 WebGL pixels safely on any GPU!)
  const maxTile = 2000;
  const cols = Math.max(1, Math.ceil(artW / maxTile));
  const rows = Math.max(1, Math.ceil(artH / maxTile));
  const tileW = Math.ceil(artW / cols);
  const tileH = Math.ceil(artH / rows);
  const totalTiles = cols * rows;

  try {
    renderer.setPixelRatio(1);

    let doneTiles = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const xOff = c * tileW;
        const yOff = r * tileH;
        const curW = Math.min(tileW, artW - xOff);
        const curH = Math.min(tileH, artH - yOff);
        if (curW <= 0 || curH <= 0) continue;

        onProgress?.(
          Math.round((doneTiles / totalTiles) * 84) + 5,
          totalTiles > 1
            ? `Rendering HD tile ${doneTiles + 1}/${totalTiles} (${width}×${height}px)…`
            : `Rendering ${width}×${height}px 3D composition…`
        );

        renderer.setSize(curW, curH, false);
        exportCam.setViewOffset(artW, artH, xOff, yOff, curW, curH);
        exportCam.updateProjectionMatrix();
        renderer.render(scene, exportCam);

        ctx.drawImage(
          renderer.domElement,
          0,
          0,
          curW,
          curH,
          artX + xOff,
          artY + yOff,
          curW,
          curH
        );

        doneTiles++;
        if (totalTiles > 1) {
          await new Promise((res) => setTimeout(res, 12));
        }
      }
    }

    exportCam.clearViewOffset();
    exportCam.updateProjectionMatrix();
  } finally {
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);
  }

  onProgress?.(91, 'Compositing crisp vector callouts & typography…');

  const baseScale = Math.min(width, height) / 1080;
  const ink = dark ? '#f3f6fb' : '#181c24';
  const mutedInk = dark ? 'rgba(243,246,251,0.60)' : 'rgba(24,28,36,0.56)';
  const ruleInk = dark ? 'rgba(255,255,255,0.16)' : 'rgba(24,28,36,0.12)';

  // Subtle architectural frame border (non-holiday mode)
  if (!isHoliday && showBorder) {
    ctx.strokeStyle = ruleInk;
    ctx.lineWidth = Math.max(1.5, 1.4 * baseScale);
    ctx.strokeRect(artX, artY, artW, artH);
  }

  // Crisp vector callout labels with dotted leaders along right margin (skip inside Holiday Cards unless toggled)
  if (
    showCallouts &&
    !isHoliday &&
    (layout === 'stack' || layout === 'crystal' || layout === 'helix' || layout === 'dome')
  ) {
    const plateW = 4.6;
    const plateH = 3.45;
    const tempVec = new THREE.Vector3();
    const calloutItems: Array<{
      plate: DeconstructPlate;
      edgeX: number;
      edgeY: number;
      /** 去重叠后的标签纵坐标 */
      labelY: number;
    }> = [];

    for (const plate of plates) {
      if (!visibleLayers[plate.id]) continue;
      const mesh = meshes.get(plate.id);
      if (!mesh) continue;
      mesh.updateMatrixWorld();
      const xEdge =
        mask === 'circle' ? plateH * 0.5 * mesh.scale.x : plateW * 0.5 * mesh.scale.x;
      tempVec
        .set(xEdge + 0.08, plateH * 0.16 * mesh.scale.x, 0)
        .applyMatrix4(mesh.matrixWorld);
      tempVec.project(exportCam);
      if (tempVec.z >= 1) continue;
      const sx = artX + (tempVec.x * 0.5 + 0.5) * artW;
      const sy = artY + (-tempVec.y * 0.5 + 0.5) * artH;
      calloutItems.push({ plate, edgeX: sx, edgeY: sy, labelY: sy });
    }

    const labelX = Math.min(
      artX + artW - Math.round(188 * baseScale),
      Math.max(artX + artW * 0.72, ...calloutItems.map((c) => c.edgeX + 26 * baseScale))
    );
    const fontSize = Math.round(13 * baseScale);
    const dotR = Math.max(3, 3.6 * baseScale);

    // 剖面层数多时层距更紧：自上而下保证最小行距，越界则整体上移
    const minGap = fontSize * 1.45;
    calloutItems.sort((a, b) => a.edgeY - b.edgeY);
    for (let i = 1; i < calloutItems.length; i++) {
      calloutItems[i].labelY = Math.max(calloutItems[i].edgeY, calloutItems[i - 1].labelY + minGap);
    }
    const bottomLimit = artY + artH - fontSize * 2;
    const overflow = (calloutItems.at(-1)?.labelY ?? 0) - bottomLimit;
    if (overflow > 0) {
      for (const item of calloutItems) item.labelY -= overflow;
      for (let i = calloutItems.length - 2; i >= 0; i--) {
        calloutItems[i].labelY = Math.min(calloutItems[i].labelY, calloutItems[i + 1].labelY - minGap);
      }
    }

    ctx.save();
    ctx.textBaseline = 'middle';
    for (const item of calloutItems) {
      if (labelX - item.edgeX > 16 * baseScale) {
        ctx.beginPath();
        ctx.setLineDash([2 * baseScale, 4 * baseScale]);
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(24,28,36,0.22)';
        ctx.lineWidth = Math.max(1, 1.1 * baseScale);
        ctx.moveTo(item.edgeX, item.edgeY);
        ctx.lineTo(labelX - 10 * baseScale, item.labelY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = item.plate.dotColor;
      ctx.beginPath();
      ctx.arc(labelX, item.labelY, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineJoin = 'round';
      ctx.strokeStyle = dark ? 'rgba(11,15,24,0.82)' : 'rgba(245,248,252,0.88)';
      ctx.lineWidth = Math.max(3, 4.2 * baseScale);

      ctx.font = `500 ${Math.round(fontSize * 0.9)}px "Fira Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.strokeText(item.plate.index, labelX + 10 * baseScale, item.labelY);
      ctx.fillStyle = mutedInk;
      ctx.fillText(item.plate.index, labelX + 10 * baseScale, item.labelY);

      ctx.font = `700 ${fontSize}px "Open Sans", sans-serif`;
      ctx.strokeText(
        item.plate.name.toUpperCase(),
        labelX + 32 * baseScale,
        item.labelY
      );
      ctx.fillStyle = ink;
      ctx.fillText(
        item.plate.name.toUpperCase(),
        labelX + 32 * baseScale,
        item.labelY
      );
    }
    ctx.restore();
  }

  // Footer Typography: Holiday Card Frame vs Classic Editorial Title & Layout
  const coordsStr = formatCoordinates(lat, lng);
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
  } else {
    const hasTitle = showCityName && Boolean(title.trim());
    const hasSub = Boolean(subtitle.trim()) || showCoords;
    const markSym = getGiftMarkSymbol(giftMark);

    if (hasTitle || hasSub || markSym) {
      const titleY = artY + artH - Math.round((hasSub ? 56 : 36) * baseScale);
      ctx.save();
      ctx.textAlign = 'center';

      if (markSym) {
        ctx.fillStyle =
          giftMark === 'heart'
            ? '#e11d48'
            : giftMark === 'star'
              ? '#d4a63a'
              : '#60a5fa';
        ctx.font = `600 ${Math.round(18 * baseScale)}px Georgia, serif`;
        ctx.fillText(markSym, width / 2, titleY - Math.round(36 * baseScale));
      }

      if (hasTitle) {
        ctx.fillStyle = ink;
        ctx.font = `700 ${Math.round(34 * baseScale)}px Merriweather, Georgia, serif`;
        drawPosterTitle(ctx, title, width / 2, titleY);
      }

      const subParts: string[] = [];
      if (subtitle.trim()) subParts.push(subtitle.trim());
      else if (hasTitle) subParts.push(`${plates.length}-LAYER CITY SECTION`);
      if (showCoords) subParts.push(coordsStr);
      if (subParts.length > 0) {
        ctx.fillStyle = mutedInk;
        ctx.font = `500 ${Math.round(12.5 * baseScale)}px "Fira Mono", monospace`;
        ctx.fillText(
          subParts.join('  ·  '),
          width / 2,
          hasTitle ? titleY + Math.round(24 * baseScale) : titleY
        );
      }
      ctx.restore();
    }

    if (includeSignature) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = mutedInk;
      ctx.globalAlpha = 0.6;
      ctx.font = `500 ${Math.round(10.5 * baseScale)}px "Open Sans", sans-serif`;
      ctx.fillText('everycitymap.com', width / 2, artY + artH - Math.round(10 * baseScale));
      ctx.restore();
    }
  }

  onProgress?.(98, 'Encoding PNG…');
  return outCanvas;
}

export async function renderTiledDeconstructPosterBlob(
  opts: DeconstructPosterOptions
): Promise<Blob> {
  const canvas = await renderTiledDeconstructPosterCanvas(opts);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to encode poster PNG'));
    }, 'image/png');
  });
  opts.onProgress?.(100, 'Ready!');
  return blob;
}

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

  // Studio backdrop inside art area (or full canvas)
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

  // Top editorial atlas header inside non-holiday posters (matching 03_ref_unfold6_dl_step2.png!)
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
        ctx.fillText(
          `${prefix}${hasTitle ? title.trim().toUpperCase() : ''}`.trim(),
          headerX,
          headerY
        );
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

  // 展开网格随画幅与层数自适应（见 sectionGeometry.chooseSectionGrid）
  const grid = chooseSectionGrid(activePlates.length, artW / Math.max(1, artH));
  const { cols, rows } = grid;

  const availW = artW - gridMarginX * 2;
  const availH = Math.max(120, gridBottom - gridTop);
  const gapX = Math.round(Math.min(availW, availH) * 0.042);
  const captionH = showCallouts ? Math.round(24 * baseScale) : 0;
  const gapY = Math.round(Math.min(availW, availH) * 0.048) + captionH;

  // Compute max card size maintaining crisp 4:3 plate aspect ratio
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
      // Crisp 4:3 Museum Plate card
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

    // Crisp caption centered underneath each plate (matching 03_ref_unfold6_dl_step2.png!)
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

  // Holiday Card Frame ornaments & footer if active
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
