/**
 * [INPUT]: 依赖 three、./deconstructLayout（PLATE_W/PLATE_H）、./demHeightmap 与 ./types（PlateMaskShape）
 * [OUTPUT]: 对外提供程序化舞台资产构建器（buildDioramaPlinthGeometry、createArtBookEndpaperTexture、createPageEdgeTexture、createCrystalBlockProps、createOrbitalDomeGroup）
 * [POS]: lib 的 3D 剖面特效几何与纹理资产工厂，被 deconstructStageProps 消费以构建晶块、沙盘底座、画册扉页与近地穹顶
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as THREE from 'three';
import { PLATE_H, PLATE_W } from './deconstructLayout';
import type { DemHeightmapData } from './demHeightmap';
import type { PlateMaskShape } from './types';

export interface StageDisposable {
  dispose: () => void;
}

/**
 * Builds a CNC-milled architectural museum sand-table cross-section skirt whose top rim
 * hugs all 160×120 real DEM perimeter elevations with subtle 4-band geological strata shading!
 */
export function buildDioramaPlinthGeometry(
  dem: DemHeightmapData,
  amp: number,
  mask: PlateMaskShape,
  baseThickness = 0.34
): THREE.BufferGeometry {
  const { cols, rows, normalized } = dem;
  const halfW = PLATE_W * 0.5;
  const halfH = PLATE_H * 0.5;
  const bottomY = -baseThickness;

  const positions: number[] = [];
  const colors: number[] = [];

  const bandFracs = [0.0, 0.22, 0.52, 0.80, 1.0];
  const bandTones = [1.0, 0.90, 0.95, 0.81, 0.70];

  const pushStratifiedColumn = (
    p0: [number, number, number],
    p1: [number, number, number],
    wallLight: number
  ) => {
    for (let b = 0; b < bandFracs.length - 1; b++) {
      const fTop = bandFracs[b];
      const fBot = bandFracs[b + 1];
      const y0Top = p0[1] + (bottomY - p0[1]) * fTop;
      const y1Top = p1[1] + (bottomY - p1[1]) * fTop;
      const y0Bot = p0[1] + (bottomY - p0[1]) * fBot;
      const y1Bot = p1[1] + (bottomY - p1[1]) * fBot;
      const cTop = wallLight * bandTones[b];
      const cBot = wallLight * bandTones[b + 1];

      positions.push(
        p0[0], y0Top, p0[2],
        p1[0], y1Top, p1[2],
        p1[0], y1Bot, p1[2],
        p0[0], y0Top, p0[2],
        p1[0], y1Bot, p1[2],
        p0[0], y0Bot, p0[2]
      );
      colors.push(
        cTop, cTop, cTop,
        cTop, cTop, cTop,
        cBot, cBot, cBot,
        cTop, cTop, cTop,
        cBot, cBot, cBot,
        cBot, cBot, cBot
      );
    }
  };

  if (mask === 'circle') {
    const segs = 128;
    const rad = PLATE_H * 0.475;
    const sampleDemAtXZ = (x: number, z: number): number => {
      const u = Math.max(0, Math.min(1, (x + halfW) / PLATE_W));
      const v = Math.max(0, Math.min(1, (z + halfH) / PLATE_H));
      const c = Math.round(u * (cols - 1));
      const r = Math.round(v * (rows - 1));
      return normalized[r * cols + c] * amp;
    };
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const x0 = Math.cos(a0) * rad;
      const z0 = Math.sin(a0) * rad;
      const x1 = Math.cos(a1) * rad;
      const z1 = Math.sin(a1) * rad;
      const y0 = sampleDemAtXZ(x0, z0);
      const y1 = sampleDemAtXZ(x1, z1);
      const midA = (a0 + a1) * 0.5;
      const wallLight = 0.72 + 0.24 * Math.sin(midA + 0.6);
      pushStratifiedColumn([x0, y0, z0], [x1, y1, z1], wallLight);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    return geom;
  }

  const pt = (c: number, r: number): [number, number, number] => {
    const u = c / Math.max(1, cols - 1);
    const v = r / Math.max(1, rows - 1);
    const x = -halfW + u * (halfW * 2);
    const z = -halfH + v * (halfH * 2);
    const y = normalized[r * cols + c] * amp;
    return [x, y, z];
  };

  for (let c = 0; c < cols - 1; c++) pushStratifiedColumn(pt(c, rows - 1), pt(c + 1, rows - 1), 0.96);
  for (let c = cols - 1; c > 0; c--) pushStratifiedColumn(pt(c, 0), pt(c - 1, 0), 0.68);
  for (let r = rows - 1; r > 0; r--) pushStratifiedColumn(pt(cols - 1, r), pt(cols - 1, r - 1), 0.78);
  for (let r = 0; r < rows - 1; r++) pushStratifiedColumn(pt(0, r), pt(0, r + 1), 0.88);

  positions.push(
    -halfW, bottomY, -halfH,
    halfW, bottomY, -halfH,
    halfW, bottomY, halfH,
    -halfW, bottomY, -halfH,
    halfW, bottomY, halfH,
    -halfW, bottomY, halfH
  );
  for (let k = 0; k < 6; k++) colors.push(0.42, 0.42, 0.42);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/** Creates an archival gallery monograph endpaper texture for the left spread of the open Art Book */
export function createArtBookEndpaperTexture(
  isDarkTheme: boolean,
  accentHex: string
): THREE.CanvasTexture {
  const w = 768;
  const h = 576;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, w, 0);
  if (isDarkTheme) {
    bgGrad.addColorStop(0, '#161d2b');
    bgGrad.addColorStop(0.84, '#1b2232');
    bgGrad.addColorStop(1, '#0e131e');
  } else {
    bgGrad.addColorStop(0, '#f8f4ec');
    bgGrad.addColorStop(0.84, '#f3eee3');
    bgGrad.addColorStop(1, '#dfd8ca');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const lineCol = isDarkTheme ? 'rgba(226,232,240,0.16)' : 'rgba(30,41,59,0.15)';
  const faintCol = isDarkTheme ? 'rgba(226,232,240,0.08)' : 'rgba(30,41,59,0.08)';
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, w - 84, h - 84);
  ctx.strokeStyle = faintCol;
  ctx.lineWidth = 1;
  ctx.strokeRect(52, 52, w - 104, h - 104);

  ctx.fillStyle = accentHex;
  ctx.globalAlpha = isDarkTheme ? 0.65 : 0.55;
  ctx.fillRect(72, 80, 38, 3.5);
  ctx.globalAlpha = 1;

  ctx.fillStyle = isDarkTheme ? 'rgba(226,232,240,0.42)' : 'rgba(30,41,59,0.42)';
  ctx.font = '600 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('URBAN STRATA MONOGRAPH', 72, 110);

  ctx.fillStyle = isDarkTheme ? 'rgba(226,232,240,0.22)' : 'rgba(30,41,59,0.22)';
  ctx.font = '400 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('ARCHITECTURAL FOLIO EDITION · PLATES 01—08', 72, 130);

  ctx.strokeStyle = faintCol;
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const y = 204 + i * 34;
    ctx.beginPath();
    ctx.moveTo(72, y);
    ctx.lineTo(w - 92, y);
    ctx.stroke();
    ctx.fillStyle = isDarkTheme ? 'rgba(226,232,240,0.26)' : 'rgba(30,41,59,0.26)';
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`PLATE 0${8 - i}`, 74, y - 8);
  }

  ctx.strokeStyle = lineCol;
  ctx.beginPath();
  ctx.arc(96, h - 80, 14, 0, Math.PI * 2);
  ctx.moveTo(96, h - 100);
  ctx.lineTo(96, h - 60);
  ctx.moveTo(76, h - 80);
  ctx.lineTo(116, h - 80);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPageEdgeTexture(isDarkTheme: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isDarkTheme ? '#222b3d' : '#ebe4d6';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = isDarkTheme ? 'rgba(255,255,255,0.09)' : 'rgba(60,48,32,0.12)';
  for (let x = 0; x < 64; x += 6) {
    ctx.fillRect(x, 0, 2, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createCrystalBlockProps(
  isDarkTheme: boolean,
  disposables: StageDisposable[]
): {
  crystalGroup: THREE.Group;
  crystalBox: THREE.Mesh;
  crystalEdges: THREE.LineSegments;
  crystalGlassMat: THREE.ShaderMaterial;
} {
  const crystalGroup = new THREE.Group();
  crystalGroup.visible = false;
  const crystalGeom = new THREE.BoxGeometry(PLATE_W * 0.985, 1.0, PLATE_H * 0.985);
  disposables.push(crystalGeom);
  const crystalGlassMat = new THREE.ShaderMaterial({
    uniforms: {
      uTint: { value: new THREE.Color(isDarkTheme ? '#60a5fa' : '#e2ecf8') },
      uRimColor: { value: new THREE.Color(isDarkTheme ? '#bae6fd' : '#ffffff') },
      uTime: { value: 0 },
      uIsDark: { value: isDarkTheme ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTint;
      uniform vec3 uRimColor;
      uniform float uTime;
      uniform float uIsDark;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndv, 2.35);
        float sheenCoord = vLocalPos.x * 0.35 + vLocalPos.z * 0.25 + sin(uTime * 0.6) * 0.35;
        float sheen = smoothstep(0.58, 0.84, sin(sheenCoord * 2.2) * 0.5 + 0.5) * 0.28;
        vec3 col = mix(uTint, uRimColor, fresnel * 0.82 + sheen);
        float baseAlpha = uIsDark > 0.5 ? 0.08 : 0.095;
        float alpha = clamp(baseAlpha + fresnel * (uIsDark > 0.5 ? 0.42 : 0.36) + sheen * 0.52, 0.0, 0.62);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  disposables.push(crystalGlassMat);
  const crystalBox = new THREE.Mesh(crystalGeom, crystalGlassMat);
  crystalBox.renderOrder = 60;
  crystalGroup.add(crystalBox);

  const crystalEdgesGeom = new THREE.EdgesGeometry(crystalGeom);
  disposables.push(crystalEdgesGeom);
  const crystalEdgesMat = new THREE.LineBasicMaterial({
    color: isDarkTheme ? 0xbae6fd : 0x475569,
    transparent: true,
    opacity: isDarkTheme ? 0.72 : 0.48,
  });
  disposables.push(crystalEdgesMat);
  const crystalEdges = new THREE.LineSegments(crystalEdgesGeom, crystalEdgesMat);
  crystalEdges.renderOrder = 61;
  crystalGroup.add(crystalEdges);

  return { crystalGroup, crystalBox, crystalEdges, crystalGlassMat };
}

export function createOrbitalDomeGroup(
  isDarkTheme: boolean,
  disposables: StageDisposable[]
): THREE.Group {
  const domeGroup = new THREE.Group();
  domeGroup.visible = false;

  const orbitRingMat = new THREE.LineBasicMaterial({
    color: isDarkTheme ? 0x38bdf8 : 0x475569,
    transparent: true,
    opacity: isDarkTheme ? 0.34 : 0.24,
  });
  disposables.push(orbitRingMat);

  [2.65, 2.95].forEach((rad, i) => {
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 96; s++) {
      const a = (s / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rad, -0.35 + i * 0.14, Math.sin(a) * rad));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    disposables.push(g);
    domeGroup.add(new THREE.Line(g, orbitRingMat));
  });

  [0, Math.PI / 2].forEach((rotY) => {
    const pts: THREE.Vector3[] = [];
    for (let s = -28; s <= 28; s++) {
      const a = (s / 28) * 0.68;
      pts.push(new THREE.Vector3(Math.sin(a) * 3.15, Math.cos(a) * 3.15 - 2.35, 0));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    disposables.push(g);
    const arc = new THREE.Line(g, orbitRingMat);
    arc.rotation.y = rotY;
    domeGroup.add(arc);
  });

  const haloGeom = new THREE.SphereGeometry(2.92, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.42);
  disposables.push(haloGeom);
  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(isDarkTheme ? '#38bdf8' : '#60a5fa') },
      uIsDark: { value: isDarkTheme ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIsDark;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6);
        float a = fres * (uIsDark > 0.5 ? 0.34 : 0.22);
        if (a < 0.005) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  disposables.push(haloMat);
  const haloMesh = new THREE.Mesh(haloGeom, haloMat);
  haloMesh.position.y = -2.18;
  haloMesh.renderOrder = 58;
  domeGroup.add(haloMesh);

  return domeGroup;
}
