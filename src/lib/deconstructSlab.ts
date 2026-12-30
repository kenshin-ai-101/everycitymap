/**
 * [INPUT]: 依赖 three，依赖 ./demHeightmap 的 DemHeightmapData，依赖 ./types 的 PlateMaskShape，依赖 ./posterTypography 的脚本感知标题排版
 * [OUTPUT]: 对外提供 SLAB_THICKNESS / SLAB_TOP_Y / SLAB_SHEET_LIFT / SLAB_PLATE_SCALE / getSlabReliefFactor / getSlabReliefAmp / pickScaleBar / buildSlabSkirtGeometry 与 createSlabStageProps（纸叠裙边、哑光摄影棚地面、博物馆标签卡、地面蚀刻比例尺）
 * [POS]: lib 的纸质沙盘（slab）特效舞台道具引擎，被 deconstructEffects 的 createStageEffectProps 装配；起伏振幅走 uniform，拖动 Spread 时零几何重建
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as THREE from 'three';
import type { DemHeightmapData } from './demHeightmap';
import type { PlateMaskShape } from './types';
import { drawPosterTitle, measurePosterTitle } from './posterTypography';

/** 纸叠裙边厚度（世界单位），对应 18 张档案纸的实体高度 */
export const SLAB_THICKNESS = 0.3;
/** 纸叠顶面在剖面组坐标系中的静止高度 */
export const SLAB_TOP_Y = 0;
/** 每张纸的微抬升，避免同面层 z-fighting */
export const SLAB_SHEET_LIFT = 0.0022;
/** 纸叠与地图图板保持统一的 0.98 缩放，消除裙边与顶面边缘缝隙 */
export const SLAB_PLATE_SCALE = 0.98;
/** 裙边可见纸张层数 */
const SLAB_SHEETS = 18;

const SLAB_PLATE_W = 4.6;
const SLAB_PLATE_H = 3.45;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** 纸质沙盘的雕刻夸张系数：在真实比例之上放大，让纸叠读作被抬起的雕塑而非平板 */
const SLAB_RELIEF_BOOST = 1.5;

/** Spread 0%→100% 映射为真实地形起伏系数（0 = 压平纸叠，1 = 完整雕刻） */
export function getSlabReliefFactor(spreadRatio: number): number {
  const s = clamp01(spreadRatio);
  return s * s * (3 - 2 * s);
}

/** 纸叠顶面与裙边共用的起伏振幅（世界单位） */
export function getSlabReliefAmp(reliefBaseAmp: number, spreadRatio: number): number {
  return reliefBaseAmp * SLAB_RELIEF_BOOST * getSlabReliefFactor(spreadRatio);
}

/** 取整到 50 m–50 km 的地面比例尺长度（世界单位，按 0.98 沙盘实际宽度换算） */
export function pickScaleBar(groundWidthMeters: number): { worldLen: number; label: string } {
  const plateWidth = SLAB_PLATE_W * SLAB_PLATE_SCALE;
  const worldPerMeter = plateWidth / Math.max(1, groundWidthMeters);
  const candidatesKm = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];
  let bestKm = candidatesKm[0];
  for (const km of candidatesKm) {
    if (km * 1000 * worldPerMeter <= 1.5) bestKm = km;
  }
  const label = bestKm < 1 ? `${Math.round(bestKm * 1000)} m` : `${bestKm} km`;
  const worldLen = Math.min(plateWidth * 0.42, bestKm * 1000 * worldPerMeter);
  return { worldLen, label };
}

/**
 * 纸叠裙边几何：顶缘贴合 DEM 归一化高程，底缘落在固定厚度。
 * 实际高度在顶点着色器里由 uAmp 决定，因此起伏变化无需重建几何。
 */
export function buildSlabSkirtGeometry(
  dem: DemHeightmapData,
  mask: PlateMaskShape
): THREE.BufferGeometry {
  const { cols, rows, normalized } = dem;
  const halfW = SLAB_PLATE_W * 0.5;
  const halfH = SLAB_PLATE_H * 0.5;

  const positions: number[] = [];
  const elevs: number[] = [];
  const depths: number[] = [];
  const lights: number[] = [];

  const pushColumn = (
    x0: number,
    z0: number,
    e0: number,
    x1: number,
    z1: number,
    e1: number,
    wallLight: number
  ) => {
    // 两个三角形：顶缘(aDepth=0) → 底缘(aDepth=1)
    positions.push(x0, 0, z0, x1, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x0, 0, z0);
    elevs.push(e0, e1, e1, e0, e1, e0);
    depths.push(0, 0, 1, 0, 1, 1);
    for (let k = 0; k < 6; k++) lights.push(wallLight);
  };

  if (mask === 'circle') {
    const segs = 128;
    const rad = SLAB_PLATE_H * 0.475;
    const sampleAt = (x: number, z: number): number => {
      const u = clamp01((x + halfW) / SLAB_PLATE_W);
      const v = clamp01((z + halfH) / SLAB_PLATE_H);
      const c = Math.round(u * (cols - 1));
      const r = Math.round(v * (rows - 1));
      return normalized[r * cols + c];
    };
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const x0 = Math.cos(a0) * rad;
      const z0 = Math.sin(a0) * rad;
      const x1 = Math.cos(a1) * rad;
      const z1 = Math.sin(a1) * rad;
      const wallLight = 0.8 + 0.18 * Math.sin((a0 + a1) * 0.5 + 0.6);
      pushColumn(x0, z0, sampleAt(x0, z0), x1, z1, sampleAt(x1, z1), wallLight);
    }
  } else {
    const pt = (c: number, r: number): [number, number, number] => {
      const u = c / Math.max(1, cols - 1);
      const v = r / Math.max(1, rows - 1);
      return [-halfW + u * halfW * 2, -halfH + v * halfH * 2, normalized[r * cols + c]];
    };
    for (let c = 0; c < cols - 1; c++) {
      const [x0, z0, e0] = pt(c, rows - 1);
      const [x1, z1, e1] = pt(c + 1, rows - 1);
      pushColumn(x0, z0, e0, x1, z1, e1, 0.96);
    }
    for (let c = cols - 1; c > 0; c--) {
      const [x0, z0, e0] = pt(c, 0);
      const [x1, z1, e1] = pt(c - 1, 0);
      pushColumn(x0, z0, e0, x1, z1, e1, 0.72);
    }
    for (let r = rows - 1; r > 0; r--) {
      const [x0, z0, e0] = pt(cols - 1, r);
      const [x1, z1, e1] = pt(cols - 1, r - 1);
      pushColumn(x0, z0, e0, x1, z1, e1, 0.84);
    }
    for (let r = 0; r < rows - 1; r++) {
      const [x0, z0, e0] = pt(0, r);
      const [x1, z1, e1] = pt(0, r + 1);
      pushColumn(x0, z0, e0, x1, z1, e1, 0.9);
    }
  }

  // 底面封盖（aDepth=1 → 着色器落到 uBottom）：圆形用圆盘扇面，杜绝正方形底盖四角穿模
  if (mask === 'circle') {
    const segs = 128;
    const rad = SLAB_PLATE_H * 0.475;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      positions.push(0, 0, 0, Math.cos(a1) * rad, 0, Math.sin(a1) * rad, Math.cos(a0) * rad, 0, Math.sin(a0) * rad);
      elevs.push(0, 0, 0);
      depths.push(1, 1, 1);
      lights.push(0.42, 0.42, 0.42);
    }
  } else {
    positions.push(-halfW, 0, -halfH, halfW, 0, -halfH, halfW, 0, halfH, -halfW, 0, -halfH, halfW, 0, halfH, -halfW, 0, halfH);
    for (let k = 0; k < 6; k++) {
      elevs.push(0);
      depths.push(1);
      lights.push(0.42);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('aElev', new THREE.Float32BufferAttribute(elevs, 1));
  geom.setAttribute('aDepth', new THREE.Float32BufferAttribute(depths, 1));
  geom.setAttribute('aLight', new THREE.Float32BufferAttribute(lights, 1));
  geom.computeBoundingSphere();
  return geom;
}

function createPlacardTexture(title: string, subtitle: string, isDarkTheme: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isDarkTheme ? '#1b1f27' : '#fbf9f4';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = isDarkTheme ? 'rgba(255,255,255,0.14)' : 'rgba(24,28,36,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = isDarkTheme ? '#f3f6fb' : '#181c24';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  let fontSize = 46;
  ctx.font = `700 ${fontSize}px "Open Sans", system-ui, sans-serif`;
  while (fontSize > 22 && measurePosterTitle(ctx, title) > w - 64) {
    fontSize -= 2;
    ctx.font = `700 ${fontSize}px "Open Sans", system-ui, sans-serif`;
  }
  drawPosterTitle(ctx, title, 32, 92);

  ctx.fillStyle = isDarkTheme ? 'rgba(243,246,251,0.62)' : 'rgba(24,28,36,0.58)';
  ctx.font = '500 22px "Fira Mono", ui-monospace, monospace';
  ctx.fillText(subtitle, 32, 140);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createScaleBarTexture(label: string, isDarkTheme: boolean): THREE.CanvasTexture {
  const w = 512;
  const h = 112;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const ink = isDarkTheme ? 'rgba(243,246,251,0.82)' : 'rgba(24,28,36,0.78)';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(16, 78);
  ctx.lineTo(w - 16, 78);
  ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const x = 16 + ((w - 32) * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x, 78);
    ctx.lineTo(x, 56);
    ctx.stroke();
  }
  ctx.font = '700 40px "Fira Mono", ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, w - 16, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface SlabStageProps {
  group: THREE.Group;
  /** 起伏振幅（世界单位），走 uniform，零几何重建 */
  setAmp: (amp: number) => void;
  /** 按 DEM 与遮罩形状重建裙边与地面接触阴影 */
  rebuild: (dem: DemHeightmapData, mask: PlateMaskShape) => void;
  /** 博物馆标签卡文案（城市名与副标题属于作品内容，不随界面语言变化） */
  setLabel: (title: string, subtitle: string) => void;
  dispose: () => void;
}

export function createSlabStageProps(opts: {
  isDarkTheme: boolean;
  accentHex: string;
}): SlabStageProps {
  const { isDarkTheme } = opts;
  const group = new THREE.Group();
  group.visible = false;
  const disposables: Array<{ dispose: () => void }> = [];

  const paperColor = new THREE.Color(isDarkTheme ? '#e7e1d6' : '#f6f2ea');
  const seamColor = new THREE.Color(isDarkTheme ? '#8f8778' : '#b9b0a0');

  /* 1. 纸叠裙边 */
  const skirtMat = new THREE.ShaderMaterial({
    uniforms: {
      uAmp: { value: 0 },
      uBottom: { value: -SLAB_THICKNESS },
      uSheets: { value: SLAB_SHEETS },
      uPaper: { value: paperColor },
      uSeam: { value: seamColor },
    },
    vertexShader: `
      attribute float aElev;
      attribute float aDepth;
      attribute float aLight;
      uniform float uAmp;
      uniform float uBottom;
      varying float vDepth;
      varying float vLight;
      void main() {
        vDepth = aDepth;
        vLight = aLight;
        vec3 pos = position;
        pos.y = mix(aElev * uAmp, uBottom, aDepth);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uSheets;
      uniform vec3 uPaper;
      uniform vec3 uSeam;
      varying float vDepth;
      varying float vLight;
      void main() {
        float sheetCoord = vDepth * uSheets;
        float idx = floor(sheetCoord);
        float f = fract(sheetCoord);
        float tone = 1.0 - 0.06 * fract(sin(idx * 91.7) * 43758.5453);
        float aa = max(fwidth(sheetCoord) * 1.8, 0.03);
        float seam = (1.0 - smoothstep(0.0, 0.12 + aa, f)) * (1.0 - smoothstep(0.4, 1.4, aa));
        vec3 col = uPaper * tone * vLight;
        col = mix(col, uSeam, seam * 0.55);
        float rim = 1.0 - smoothstep(0.0, 0.014, vDepth);
        col = mix(col, uPaper * 1.07, rim * 0.55);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
  });
  disposables.push(skirtMat);

  const skirtMesh = new THREE.Mesh(new THREE.BufferGeometry(), skirtMat);
  skirtMesh.scale.set(SLAB_PLATE_SCALE, 1, SLAB_PLATE_SCALE);
  skirtMesh.renderOrder = 4;
  skirtMesh.frustumCulled = false;
  group.add(skirtMesh);

  /* 2. 哑光摄影棚地面（含接触阴影，边缘渐隐以融入页面与海报底色） */
  const floorMat = new THREE.ShaderMaterial({
    uniforms: {
      uHalf: {
        value: new THREE.Vector2(
          SLAB_PLATE_W * 0.5 * SLAB_PLATE_SCALE,
          SLAB_PLATE_H * 0.5 * SLAB_PLATE_SCALE
        ),
      },
      uCircle: { value: 0 },
      uInner: { value: new THREE.Color(isDarkTheme ? '#2a2f38' : '#d8d5cf') },
      uOuter: { value: new THREE.Color(isDarkTheme ? '#171a20' : '#c7c4be') },
      uShadow: { value: new THREE.Color(isDarkTheme ? '#05070a' : '#3b3a37') },
    },
    vertexShader: `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec2 uHalf;
      uniform float uCircle;
      uniform vec3 uInner;
      uniform vec3 uOuter;
      uniform vec3 uShadow;
      varying vec2 vPos;
      float shapeSdf(vec2 p) {
        vec2 q = abs(p) - uHalf;
        float boxD = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float circleD = length(p) - uHalf.x;
        return mix(boxD, circleD, uCircle);
      }
      void main() {
        float d = shapeSdf(vPos);
        float dCast = shapeSdf(vPos - vec2(0.11, -0.09));
        // 紧贴底座的接触 AO + 柔和偏移方向影，彻底消除大范围浑浊灰雾
        float contact = 1.0 - smoothstep(-0.02, 0.16, d);
        float castSoft = 1.0 - smoothstep(0.0, 0.48, dCast);
        float shadeAlpha = clamp(contact * 0.34 + castSoft * 0.14, 0.0, 0.44);
        if (shadeAlpha < 0.004) discard;
        gl_FragColor = vec4(uShadow, shadeAlpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  disposables.push(floorMat);
  const floorGeom = new THREE.PlaneGeometry(13, 11);
  disposables.push(floorGeom);
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -SLAB_THICKNESS - 0.002;
  floorMesh.renderOrder = 1;
  group.add(floorMesh);

  /* 3. 博物馆标签卡（立于沙盘正前方） */
  const placardGeom = new THREE.PlaneGeometry(1.08, 0.405);
  disposables.push(placardGeom);
  // 单面渲染：绕到沙盘背面时标签卡自然隐去，避免出现镜像文字
  const placardMat = new THREE.MeshBasicMaterial({
    transparent: true,
    side: THREE.FrontSide,
  });
  disposables.push(placardMat);
  const placardMesh = new THREE.Mesh(placardGeom, placardMat);
  placardMesh.position.set(0, -SLAB_THICKNESS + 0.2, SLAB_PLATE_H * 0.5 + 0.52);
  placardMesh.rotation.x = -0.42;
  placardMesh.renderOrder = 6;
  group.add(placardMesh);

  /* 4. 地面蚀刻比例尺 */
  const scaleGeom = new THREE.PlaneGeometry(1, 0.24);
  disposables.push(scaleGeom);
  const scaleMat = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
  });
  disposables.push(scaleMat);
  const scaleMesh = new THREE.Mesh(scaleGeom, scaleMat);
  scaleMesh.rotation.x = -Math.PI / 2;
  scaleMesh.position.set(SLAB_PLATE_W * 0.5 - 0.9, -SLAB_THICKNESS + 0.004, SLAB_PLATE_H * 0.5 + 0.34);
  scaleMesh.renderOrder = 5;
  group.add(scaleMesh);

  const setAmp = (amp: number) => {
    skirtMat.uniforms.uAmp.value = amp;
  };

  const rebuild = (dem: DemHeightmapData, mask: PlateMaskShape) => {
    const circle = mask === 'circle';
    const organic = mask === 'organic';
    skirtMesh.visible = !organic;
    skirtMesh.geometry.dispose();
    skirtMesh.geometry = organic ? new THREE.BufferGeometry() : buildSlabSkirtGeometry(dem, mask);

    const halfW = (circle ? SLAB_PLATE_H * 0.475 : SLAB_PLATE_W * 0.5) * SLAB_PLATE_SCALE;
    const halfH = (circle ? SLAB_PLATE_H * 0.475 : SLAB_PLATE_H * 0.5) * SLAB_PLATE_SCALE;
    floorMat.uniforms.uHalf.value.set(halfW, halfH);
    floorMat.uniforms.uCircle.value = circle || organic ? 1 : 0;

    const { worldLen, label } = pickScaleBar(dem.groundWidthMeters);
    scaleMat.map?.dispose();
    scaleMat.map = createScaleBarTexture(label, isDarkTheme);
    scaleMat.needsUpdate = true;
    scaleMesh.scale.set(worldLen, 1, 1);
    scaleMesh.position.x = halfW - worldLen * 0.5;
    scaleMesh.position.z = halfH + 0.34;
    placardMesh.position.z = halfH + 0.52;
  };

  const setLabel = (title: string, subtitle: string) => {
    placardMat.map?.dispose();
    placardMat.map = createPlacardTexture(title, subtitle, isDarkTheme);
    placardMat.needsUpdate = true;
  };

  const dispose = () => {
    skirtMesh.geometry.dispose();
    placardMat.map?.dispose();
    scaleMat.map?.dispose();
    disposables.forEach((d) => d.dispose());
  };

  return { group, setAmp, rebuild, setLabel, dispose };
}
