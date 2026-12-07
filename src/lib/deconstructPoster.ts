'use client';

import * as THREE from 'three';
import { getTheme } from './themes';
import { formatCoordinates } from './exportEngine';
import type { DeconstructLayerId, DeconstructPlate, PlateMaskShape, ThemeId } from './types';

export interface DeconstructPosterOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  meshes: Map<DeconstructLayerId, THREE.Mesh>;
  plates: DeconstructPlate[];
  visibleLayers: Record<DeconstructLayerId, boolean>;
  mask: PlateMaskShape;
  layout: 'stack' | 'cascade';
  themeId: ThemeId;
  /** Target output image dimensions (up to 8000 × 8000 px) */
  width: number;
  height: number;
  /** Ratio of the framing box height to the live WebGL viewport height for 1:1 framing fidelity */
  frameHeightRatio: number;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  showCoords: boolean;
  showCallouts: boolean;
  showBorder: boolean;
  onProgress?: (pct: number, status: string) => void;
}

/**
 * Renders a museum-grade 3D 6-Layer Deconstruct poster at ANY resolution up to 8000 × 8000 px
 * using tiled `camera.setViewOffset` passes on the existing Three.js WebGL context (staying safely
 * within GPU 2048px tile bounds), then composites crisp vector callout leaders & serif typography.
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
    subtitle,
    lat,
    lng,
    showCoords,
    showCallouts,
    showBorder,
    onProgress,
  } = opts;

  const theme = getTheme(themeId);
  const dark = theme.isDarkUi;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Studio gallery backdrop gradient matching the active theme's authentic studio tone
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    width * 0.04,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72
  );
  bgGrad.addColorStop(0, theme.palette.deconstructBgInner);
  bgGrad.addColorStop(1, theme.palette.deconstructBg);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle museum framing mat margins
  const padX = showBorder ? Math.round(width * 0.042) : 0;
  const padTop = showBorder ? Math.round(height * 0.042) : 0;
  const padBottom = showBorder ? Math.round(height * 0.042) : 0;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  // Save current live renderer state so we restore seamlessly after tiled capture
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();

  // Clone live camera and match vertical framing of the crop box (with subtle gallery margin for callouts)
  const exportCam = camera.clone();
  exportCam.aspect = innerW / Math.max(1, innerH);
  const marginBoost = showCallouts && layout === 'stack' ? 1.12 : 1.02;
  const clampedRatio = Math.max(0.35, Math.min(1.22, frameHeightRatio * marginBoost));
  const halfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * clampedRatio;
  exportCam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfTan));
  exportCam.updateProjectionMatrix();

  // Compute tile grid (max 2000px per tile -> 4×4 = true 8000 × 8000 WebGL pixels safely on any GPU!)
  const maxTile = 2000;
  const cols = Math.max(1, Math.ceil(innerW / maxTile));
  const rows = Math.max(1, Math.ceil(innerH / maxTile));
  const tileW = Math.ceil(innerW / cols);
  const tileH = Math.ceil(innerH / rows);
  const totalTiles = cols * rows;

  try {
    renderer.setPixelRatio(1);

    let doneTiles = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const xOff = c * tileW;
        const yOff = r * tileH;
        const curW = Math.min(tileW, innerW - xOff);
        const curH = Math.min(tileH, innerH - yOff);
        if (curW <= 0 || curH <= 0) continue;

        onProgress?.(
          Math.round((doneTiles / totalTiles) * 84) + 5,
          totalTiles > 1
            ? `Rendering HD tile ${doneTiles + 1}/${totalTiles} (${width}×${height}px)…`
            : `Rendering ${width}×${height}px 3D composition…`
        );

        renderer.setSize(curW, curH, false);
        exportCam.setViewOffset(innerW, innerH, xOff, yOff, curW, curH);
        exportCam.updateProjectionMatrix();
        renderer.render(scene, exportCam);

        ctx.drawImage(
          renderer.domElement,
          0,
          0,
          curW,
          curH,
          padX + xOff,
          padTop + yOff,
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

  // Subtle architectural frame border matching reference Step 2 preview
  if (showBorder) {
    ctx.strokeStyle = ruleInk;
    ctx.lineWidth = Math.max(1.5, 1.4 * baseScale);
    ctx.strokeRect(padX, padTop, innerW, innerH);
  }

  // Crisp vector callout labels with dotted leaders along right margin (matching everycitymap.com 6-layer print!)
  if (showCallouts && layout === 'stack') {
    const plateW = 4.6;
    const plateH = 3.45;
    const tempVec = new THREE.Vector3();
    const calloutItems: Array<{
      plate: DeconstructPlate;
      edgeX: number;
      edgeY: number;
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
      const sx = padX + (tempVec.x * 0.5 + 0.5) * innerW;
      const sy = padTop + (-tempVec.y * 0.5 + 0.5) * innerH;
      calloutItems.push({ plate, edgeX: sx, edgeY: sy });
    }

    const labelX = Math.min(
      padX + innerW - Math.round(188 * baseScale),
      Math.max(padX + innerW * 0.72, ...calloutItems.map((c) => c.edgeX + 26 * baseScale))
    );
    const fontSize = Math.round(13 * baseScale);
    const dotR = Math.max(3, 3.6 * baseScale);

    ctx.save();
    ctx.textBaseline = 'middle';
    for (const item of calloutItems) {
      // Hairline dotted horizontal leader from plate edge to dot
      if (labelX - item.edgeX > 16 * baseScale) {
        ctx.beginPath();
        ctx.setLineDash([2 * baseScale, 4 * baseScale]);
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(24,28,36,0.22)';
        ctx.lineWidth = Math.max(1, 1.1 * baseScale);
        ctx.moveTo(item.edgeX, item.edgeY);
        ctx.lineTo(labelX - 10 * baseScale, item.edgeY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Colored layer dot
      ctx.fillStyle = item.plate.dotColor;
      ctx.beginPath();
      ctx.arc(labelX, item.edgeY, dotR, 0, Math.PI * 2);
      ctx.fill();

      // Index + Uppercase Layer Name with crisp subtle studio halo for guaranteed legibility
      ctx.lineJoin = 'round';
      ctx.strokeStyle = dark ? 'rgba(11,15,24,0.82)' : 'rgba(245,248,252,0.88)';
      ctx.lineWidth = Math.max(3, 4.2 * baseScale);

      ctx.font = `500 ${Math.round(fontSize * 0.9)}px "Fira Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.strokeText(item.plate.index, labelX + 10 * baseScale, item.edgeY);
      ctx.fillStyle = mutedInk;
      ctx.fillText(item.plate.index, labelX + 10 * baseScale, item.edgeY);

      ctx.font = `700 ${fontSize}px "Open Sans", sans-serif`;
      ctx.strokeText(
        item.plate.name.toUpperCase(),
        labelX + 32 * baseScale,
        item.edgeY
      );
      ctx.fillStyle = ink;
      ctx.fillText(
        item.plate.name.toUpperCase(),
        labelX + 32 * baseScale,
        item.edgeY
      );
    }
    ctx.restore();
  }

  // Bottom editorial serif city title + subtitle + coordinates
  if (title.trim()) {
    const titleY = padTop + innerH - Math.round(58 * baseScale);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = ink;
    ctx.font = `700 ${Math.round(34 * baseScale)}px Merriweather, Georgia, serif`;
    ctx.fillText(title.trim().toUpperCase(), width / 2, titleY);

    const subParts: string[] = [];
    if (subtitle.trim()) subParts.push(subtitle.trim().toUpperCase());
    if (showCoords) subParts.push(formatCoordinates(lat, lng));
    if (subParts.length > 0) {
      ctx.fillStyle = mutedInk;
      ctx.font = `500 ${Math.round(12.5 * baseScale)}px "Fira Mono", monospace`;
      ctx.fillText(subParts.join('  ·  '), width / 2, titleY + Math.round(24 * baseScale));
    }
    ctx.restore();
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
