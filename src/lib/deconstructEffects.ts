/**
 * [INPUT]: 依赖 three 与 ./types（DeconstructLayout/CutawayStyle/PlateMaskShape）、./sectionGeometry（按层数计算的相机距离与层叠缩放）、./demHeightmap、./deconstructSlab（纸质沙盘舞台道具）
 * [OUTPUT]: 对外提供全部 11 种 3D 展示特效的几何/材质/布局计算、安全视口层间距相机自适应、灯箱开关灯特效与真实实体纸张 S 曲线翻页画册引擎
 * [POS]: lib 的 3D 城市剖面特效核心引擎，被 DeconstructView 与 8K 分块海报渲染共享消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as THREE from 'three';
import { cascadeCameraDistance, cascadePlateScale, stackCameraDistance } from './sectionGeometry';
import {
  createSlabStageProps,
  getSlabReliefAmp,
  SLAB_SHEET_LIFT,
  SLAB_TOP_Y,
  type SlabStageProps,
} from './deconstructSlab';
import type { DemHeightmapData } from './demHeightmap';
import type { DeconstructLayout, PlateMaskShape } from './types';

export const PLATE_W = 4.6;
export const PLATE_H = 3.45;

/** 160×120 high-resolution DEM & flexible-paper grid (19,200 crisp vertices aligned 1:1 with 16-bit heightmap texels) */
export const DEM_COLS = 160;
export const DEM_ROWS = 120;
export const PLATE_SEG_X = DEM_COLS - 1;
export const PLATE_SEG_Y = DEM_ROWS - 1;

/** Hardcover Art-Book ('fan') layout geometry constants shared by stage props, hit planes & S-curve page-turn physics */
export const BOOK_TILT_RX = -Math.PI * 0.34;
export const BOOK_PAGE_SCALE = 0.66;
export const BOOK_PIVOT_Y = 0.24;

/** True-to-scale Diorama relief amplitude — always faithful to real horizontal/vertical DEM ratio regardless of Spread! */
export function getDioramaAmplitude(reliefBaseAmp: number): number {
  return reliefBaseAmp;
}

/** Vertical base offset for Diorama plinth so the stratified 3D terrain stack stays optically centered as Spread grows 0%→100% */
export function getDioramaBaseOffsetY(spreadRatio: number): number {
  return -0.22 - spreadRatio * 1.15;
}

/**
 * Late-onset viewport safety camera breathing:
 *  - From 0% -> 50% Spread, camera stays locked so EVERY pixel of layer expansion reads at 100% visual scale!
 *  - From 50% -> 100% Spread, camera eases back smoothly just enough so soaring 100% stacks NEVER clip outside the viewport!
 */
export function getSpreadCameraExtra(
  layout: Exclude<DeconstructLayout, 'unfold'>,
  spreadRatio: number
): number {
  const s = Math.max(0, Math.min(1, spreadRatio));
  const late = Math.max(0, (s - 0.45) / 0.55); // kicks in gently only for upper half of slider!
  const lateSmooth = late * late * (3 - 2 * late);
  switch (layout) {
    case 'stack':
      return -0.25 + lateSmooth * 2.15;
    case 'cascade':
      return -0.20 + lateSmooth * 2.45;
    case 'cutaway':
      return -0.15 + lateSmooth * 1.55;
    case 'crystal':
      return -0.20 + lateSmooth * 2.10;
    case 'fan':
      return lateSmooth * 0.55;
    case 'helix':
      return -0.20 + lateSmooth * 2.25;
    case 'blueprint':
      return -0.25 + lateSmooth * 2.75;
    case 'diorama':
      return -0.15 + lateSmooth * 2.35;
    case 'lightbox':
      return lateSmooth * 1.25;
    case 'dome':
      return -0.20 + lateSmooth * 2.10;
    case 'slab':
      // 纸叠沙盘不抬升层距，仅在起伏长高时把镜头轻轻推远
      return lateSmooth * 0.85;
    default:
      return 0;
  }
}

export interface LayoutCameraPreset {
  yaw: number;
  pitch: number;
  distance: number;
  lookY: number;
}

export function getLayoutCameraPreset(layout: DeconstructLayout, total: number): LayoutCameraPreset {
  switch (layout) {
    case 'cascade':
      return { yaw: Math.PI * 0.14, pitch: 0.56, distance: cascadeCameraDistance(total), lookY: 0.28 };
    case 'cutaway':
      return { yaw: Math.PI * 0.20, pitch: 0.56, distance: 8.6, lookY: 0.34 };
    case 'crystal':
      return { yaw: Math.PI * 0.22, pitch: 0.44, distance: 9.7, lookY: 0.38 };
    case 'fan':
      // Balanced museum lectern view framing both left & right hardcover spreads + full mid-air curling page arc!
      return { yaw: 0.03, pitch: 0.42, distance: 11.1, lookY: 0.44 };
    case 'helix':
      return { yaw: Math.PI * 0.24, pitch: 0.44, distance: 9.9, lookY: 0.36 };
    case 'blueprint':
      return { yaw: Math.PI * 0.20, pitch: 0.50, distance: 10.2, lookY: 0.34 };
    case 'diorama':
      // Low museum inspection angle highlighting real mountain silhouettes, basin bowls & stratified 3D relief layers!
      return { yaw: Math.PI * 0.20, pitch: 0.44, distance: 8.7, lookY: 0.26 };
    case 'lightbox':
      // Three-quarter museum showcase angle framed cleanly below the page-fixed ceiling spotlight!
      return { yaw: Math.PI * 0.11, pitch: 0.14, distance: 9.8, lookY: 0.46 };
    case 'dome':
      return { yaw: Math.PI * 0.20, pitch: 0.46, distance: 9.6, lookY: 0.36 };
    case 'slab':
      // 博物馆正面展台视角：对称构图，标签卡与比例尺落在前景
      return { yaw: 0.0, pitch: 0.72, distance: 9.4, lookY: 0.2 };
    case 'stack':
    default:
      return { yaw: Math.PI * 0.21, pitch: 0.52, distance: stackCameraDistance(total), lookY: 0.28 };
  }
}

export interface PlateRestTransform {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
  /** Cutaway shader progress threshold [0..1.25] (only active when layout === 'cutaway') */
  cutThreshold: number;
  /** Real DEM vertex displacement amplitude (world units) */
  reliefAmp: number;
  /** Spherical dome curvature [0..1] */
  domeCurvature: number;
  /** Art-Book mode flag [0..1] for opaque 200gsm paper + diagonal S-curve flexible page-turn */
  bookMode: number;
  /** Warm paper-cut lightbox rim glow [0..1] (stronger toward back diffuser) */
  lightboxGlow: number;
}

/**
 * Computes the target 3D transform and shader parameters for plate `idx` (0..total-1)
 * under any of the 10 Three.js 3D layout modes, reacting dramatically & smoothly across 0%..100% Spread
 * while staying safely bounded inside the viewport!
 */
export function computePlateRestTransform(opts: {
  layout: Exclude<DeconstructLayout, 'unfold'>;
  idx: number;
  total: number;
  spreadRatio: number;
  reliefBaseAmp: number;
}): PlateRestTransform {
  const { layout, idx, total, spreadRatio, reliefBaseAmp } = opts;
  const s = Math.max(0, Math.min(1, spreadRatio));
  const center = (total - 1) / 2;
  const rel = idx - center;
  const norm = total > 1 ? idx / (total - 1) : 0; // 0 = bottom, 1 = top
  const gapScale = Math.sqrt(5 / Math.max(1, total - 1));

  const base: PlateRestTransform = {
    x: 0,
    y: 0,
    z: 0,
    rx: -Math.PI / 2,
    ry: 0,
    rz: 0,
    scale: 1,
    cutThreshold: 1.5,
    reliefAmp: 0,
    domeCurvature: 0,
    bookMode: 0,
    lightboxGlow: 0,
  };

  if (layout === 'stack') {
    // 0% = tightly compressed flat block -> 100% = dramatic soaring architectural tower
    const stackGap = (0.006 + s * 0.68) * gapScale;
    base.y = rel * stackGap;
    return base;
  }

  if (layout === 'cascade') {
    // 0% = compact tight card deck -> 100% = sweeping diagonal staircase
    const cXGap = (0.03 + s * 0.90) * gapScale;
    const cYGap = (0.006 + s * 0.46) * gapScale;
    const cZGap = (-0.02 - s * 0.76) * gapScale;
    base.x = rel * cXGap;
    base.y = rel * cYGap;
    base.z = rel * cZGap;
    base.scale = cascadePlateScale(total);
    return base;
  }

  if (layout === 'cutaway') {
    // 0% = flush flat cutaway -> 100% = dramatic towering architectural cutaway staircase!
    const stepGap = (0.008 + s * 0.44) * gapScale;
    base.y = rel * stepGap;
    if (idx === 0) {
      base.cutThreshold = 1.5;
    } else {
      const revealSpan = 0.16 + s * 0.74;
      const layerFrac = idx / Math.max(1, total - 1);
      base.cutThreshold = Math.max(0.12, 0.96 - layerFrac * revealSpan);
    }
    base.scale = 1.02;
    return base;
  }

  if (layout === 'crystal') {
    // 0% = thin acrylic tablet -> 100% = tall museum crystal monolith!
    const blockGap = (0.012 + s * 0.56) * gapScale;
    base.y = rel * blockGap;
    base.scale = 0.92;
    return base;
  }

  if (layout === 'fan') {
    // Hardcover Art-Book centered cleanly on spine x = 0!
    // Flexible S-curve page geometry is evaluated directly in vertex shader from uTurnProgress [0..1]
    base.x = 0;
    base.y = BOOK_PIVOT_Y;
    base.z = 0;
    base.rx = BOOK_TILT_RX;
    base.ry = 0;
    base.rz = 0;
    base.scale = BOOK_PAGE_SCALE;
    base.bookMode = 1.0;
    return base;
  }

  if (layout === 'helix') {
    // 0% = flat un-twisted deck -> 100% = soaring 210° DNA sculptural spiral tower!
    const helixGap = (0.010 + s * 0.58) * gapScale;
    const twistPerLayer = s * 0.54 * gapScale;
    base.y = rel * helixGap;
    base.rz = -rel * twistPerLayer;
    base.scale = 1.0 - norm * 0.14;
    return base;
  }

  if (layout === 'blueprint') {
    // 0% = compact assembled blueprint -> 100% = sweeping Swiss exploded axonometric!
    const exp = 0.02 + s * 1.30;
    const rowGap = 0.36 * exp * gapScale;
    const sideShift = idx === 0 ? 0 : (idx % 2 === 1 ? 1 : -1) * (0.64 + idx * 0.14) * exp;
    const depthShift = idx === 0 ? 0 : (idx % 2 === 1 ? -0.34 : 0.34) * exp;
    base.x = sideShift;
    base.y = rel * rowGap;
    base.z = depthShift;
    base.scale = 0.78;
    return base;
  }

  if (layout === 'diorama') {
    // True-to-Scale 3D Physical Museum Sand-Table WITH Dramatic 0%->100% Stratified Relief Expansion:
    //  - 0% Spread: razor-flush solid CNC museum sand-table
    //  - 100% Spread: dramatic soaring 3D topographic strata retaining real mountain/hill/basin shapes!
    const reliefAmp = getDioramaAmplitude(reliefBaseAmp);
    const plinthY = getDioramaBaseOffsetY(s);
    const liftGap = 0.0032 + s * 0.52 * gapScale;
    const layerLift = idx <= 1 ? idx * 0.0035 : 0.007 + (idx - 1) * liftGap;
    base.y = plinthY + layerLift;
    base.reliefAmp = reliefAmp;
    base.scale = 0.98;
    return base;
  }

  if (layout === 'lightbox') {
    // Museum Overhead-Spotlight Shadowbox Theater:
    // 0% = slim flat wall frame (0.08 depth) -> 100% = deep dramatic 3D multi-layer tunnel (2.35 depth)!
    const boxDepth = 0.08 + s * 2.28;
    base.x = 0;
    base.y = 0.34;
    base.z = (norm - 0.5) * boxDepth;
    base.rx = 0;
    base.ry = 0;
    base.rz = 0;
    base.scale = 0.86;
    base.lightboxGlow = 1.0 - norm * 0.78; // 1.0 = deepest back layer, 0.22 = front layer
    return base;
  }

  if (layout === 'slab') {
    // 纸质沙盘：所有纸张压成一块实体纸叠，Spread 0%→100% 把顶面从压平雕刻成真实地形起伏
    base.y = SLAB_TOP_Y + idx * SLAB_SHEET_LIFT;
    base.reliefAmp = getSlabReliefAmp(reliefBaseAmp, s);
    base.scale = 0.98;
    return base;
  }

  if (layout === 'dome') {
    // 0% = tightly nested gentle cap -> 100% = dramatic soaring concentric orbital shells!
    const shellGap = (0.012 + s * 0.56) * gapScale;
    base.y = rel * shellGap + 0.08;
    base.domeCurvature = 0.18 + s * 0.96;
    base.scale = 0.94 + norm * 0.05;
    return base;
  }

  return base;
}

/**
 * Unified high-performance Three.js GLSL ShaderMaterial supporting all 10 3D modes:
 *  - Smooth HD <-> Gaussian bokeh blur on hover
 *  - Cutaway peeling (diagonal / radial / step) with glowing cut rim
 *  - Lossless 16-bit DEM real-scale 3D elevation displacement + physical NW/SE lighting + basin AO + contour micro-lines (Diorama)
 *  - Hardcover Art-Book REAL 100% OPAQUE 200gsm archival cotton paper + flexible 19,200-vertex diagonal corner-peel S-curve page-turn + dynamic surface lighting & cast shadow (Fan)
 *  - Paper-cut Lightbox ON/OFF backlit golden lantern vs unlit matte shadowbox transition (Lightbox)
 *  - Spherical orbital curvature + horizon atmosphere glow (Dome)
 */
export function createEnhancedPlateShaderMaterial(
  blankTex: THREE.Texture,
  heightTex: THREE.Texture,
  isBaseOpaque: boolean,
  isDarkTheme: boolean
): THREE.ShaderMaterial {
  const cutEdgeColor = isDarkTheme
    ? new THREE.Color('#38bdf8')
    : new THREE.Color('#0f172a');
  const backlightColor = isDarkTheme
    ? new THREE.Color('#fbbf24')
    : new THREE.Color('#f59e0b');
  const atmosphereColor = isDarkTheme
    ? new THREE.Color('#38bdf8')
    : new THREE.Color('#60a5fa');
  const paperColor = isDarkTheme
    ? new THREE.Color('#19202e')
    : new THREE.Color('#faf6ee');
  const paperBackColor = isDarkTheme
    ? new THREE.Color('#141a26')
    : new THREE.Color('#f2ece0');

  return new THREE.ShaderMaterial({
    uniforms: {
      uSharpMap: { value: blankTex },
      uBlurMap: { value: blankTex },
      uHeightMap: { value: heightTex },
      uDemSize: { value: new THREE.Vector2(DEM_COLS, DEM_ROWS) },
      uBlurAmount: { value: 0 },
      uOpacity: { value: 1 },
      uDesaturate: { value: 0 },
      uCutMode: { value: 0 },
      uCutThreshold: { value: 1.5 },
      uCutEdgeColor: { value: cutEdgeColor },
      uReliefAmp: { value: 0 },
      uIsBaseLayer: { value: isBaseOpaque ? 1.0 : 0.0 },
      uDomeCurvature: { value: 0 },
      uBookMode: { value: 0 },
      uTurnProgress: { value: 0 },
      uTurnVelocity: { value: 0 },
      uPageStackZ: { value: 0 },
      uPageCastShadow: { value: 0 },
      uPaperColor: { value: paperColor },
      uPaperBackColor: { value: paperBackColor },
      uLightboxGlow: { value: 0 },
      uLightPower: { value: 1.0 },
      uBacklightColor: { value: backlightColor },
      uAtmosphereColor: { value: atmosphereColor },
      uPlateSize: { value: new THREE.Vector2(PLATE_W, PLATE_H) },
      uIsDark: { value: isDarkTheme ? 1.0 : 0.0 },
    },
    vertexShader: `
      uniform sampler2D uHeightMap;
      uniform vec2 uDemSize;
      uniform float uReliefAmp;
      uniform float uDomeCurvature;
      uniform float uBookMode;
      uniform float uTurnProgress;
      uniform float uTurnVelocity;
      uniform float uPageStackZ;
      uniform vec2 uPlateSize;

      varying vec2 vUv;
      varying float vSunLight;
      varying float vSkyFill;
      varying float vElev;
      varying float vCurvature;
      varying float vDomeEdge;
      varying float vBookLight;
      varying float vBookCrest;

      // Exact texel-center lossless 16-bit RG elevation decoder (65,535 smooth height levels!)
      float sampleDemHeight(vec2 uvCoord) {
        vec2 tc = (clamp(uvCoord, 0.0, 1.0) * (uDemSize - 1.0) + 0.5) / uDemSize;
        vec4 s = texture2D(uHeightMap, tc);
        return (s.r * 65280.0 + s.g * 255.0) / 65535.0;
      }

      float sampleDemCurvature(vec2 uvCoord) {
        vec2 tc = (clamp(uvCoord, 0.0, 1.0) * (uDemSize - 1.0) + 0.5) / uDemSize;
        return (texture2D(uHeightMap, tc).b - 0.5) * 2.0;
      }

      // True flexible 200gsm paper S-curve diagonal corner-peel deformation for Hardcover Art-Book!
      vec3 evalBookPagePos(vec2 uvc) {
        float u = clamp(uvc.x, 0.0, 1.0); // 0 = spine binding, 1 = outer fore-edge
        float v = clamp(uvc.y, 0.0, 1.0); // 0 = bottom, 1 = top
        float p = clamp(uTurnProgress, 0.0, 1.0);
        float mid = sin(p * 3.14159265);

        // Organic open-book convex page swell (tucked into spine at u=0, gentle arch around u=0.28, flush at fore-edge)
        float spineArch = sin(pow(u, 0.62) * 3.14159265) * 0.115 * (1.0 - mid * 0.42);

        // Bottom-right corner leads the turn by a sweeping diagonal phase + air-resistance outer whip-curl!
        float cornerPeel = (0.58 - v) * 0.42 * mid * pow(u, 0.82);
        float whipLag = clamp(-uTurnVelocity * 0.28, -0.46, 0.46) * (u * u) * mid;

        // Glued spine binding bend near u=0 before sweeping smoothly from right (0 rad) to left (~178 deg)
        float spineFlex = 1.0 - exp(-u * 6.8);
        float baseAngle = p * 3.105;
        float theta = clamp(baseAngle * (0.14 + 0.86 * spineFlex) + cornerPeel + whipLag, 0.0, 3.118);

        // Inextensible radial arc preserves exact physical page width (no rubber stretching!)
        float radius = u * uPlateSize.x;
        float px = radius * cos(theta);
        float pz = radius * sin(theta) + uPageStackZ;

        // Dramatic mid-air paper arch lifting cleanly over both page stacks
        pz += sin(u * 3.14159265) * mid * 0.42;
        pz += spineArch * (1.0 - mid * 0.35);

        // Subtle diagonal perspective shear so peeling lower corner pulls organically inward during flip
        float py = (v - 0.5) * uPlateSize.y + sin(u * 3.14159265) * mid * (0.5 - v) * 0.11;
        return vec3(px, py, pz);
      }

      void main() {
        vUv = uv;
        vec3 pos = position;

        // Hardcover Art-Book flexible 3D paper bending + exact analytical curved-paper lighting normal!
        vBookLight = 0.85;
        vBookCrest = 0.0;
        if (uBookMode > 0.005) {
          vec3 bp = evalBookPagePos(uv);
          vec3 bpU = evalBookPagePos(uv + vec2(0.012, 0.0));
          vec3 bpV = evalBookPagePos(uv + vec2(0.0, 0.012));
          vec3 bNrm = normalize(cross(bpU - bp, bpV - bp));
          vec3 keyLight = normalize(vec3(-0.32, 0.38, 0.87));
          vBookLight = dot(bNrm, keyLight);
          vBookCrest = sin(clamp(uTurnProgress, 0.0, 1.0) * 3.14159265) * sin(uv.x * 3.14159265);
          pos = mix(pos, bp, uBookMode);
        }

        // True-to-Scale 3D DEM Relief displacement along local +Z (world +Y when horizontal)
        vSunLight = 0.0;
        vSkyFill = 0.0;
        vElev = 0.0;
        vCurvature = 0.0;
        if (uReliefAmp > 0.001) {
          float h = sampleDemHeight(uv);
          vElev = h;
          vCurvature = sampleDemCurvature(uv);
          pos.z += h * uReliefAmp;

          vec2 stepUv = 1.0 / max(vec2(1.0), uDemSize - 1.0);
          float hL = sampleDemHeight(uv - vec2(stepUv.x, 0.0));
          float hR = sampleDemHeight(uv + vec2(stepUv.x, 0.0));
          float hD = sampleDemHeight(uv - vec2(0.0, stepUv.y));
          float hU = sampleDemHeight(uv + vec2(0.0, stepUv.y));

          float dxW = 2.0 * uPlateSize.x * stepUv.x;
          float dyW = 2.0 * uPlateSize.y * stepUv.y;
          float dhdx = ((hR - hL) * uReliefAmp) / max(0.0001, dxW);
          float dhdy = ((hU - hD) * uReliefAmp) / max(0.0001, dyW);
          vec3 nrm = normalize(vec3(-dhdx, -dhdy, 1.0));

          vec3 keyDir = normalize(vec3(-0.52, 0.58, 0.63));
          vec3 fillDir = normalize(vec3(0.55, -0.45, 0.70));
          float keyBase = dot(vec3(0.0, 0.0, 1.0), keyDir);
          float fillBase = dot(vec3(0.0, 0.0, 1.0), fillDir);
          vSunLight = clamp((dot(nrm, keyDir) - keyBase) * 1.45, -0.55, 0.55);
          vSkyFill = clamp((dot(nrm, fillDir) - fillBase) * 0.65, -0.25, 0.25);
        }

        // Orbital Spherical-Cap Dome bending
        vDomeEdge = 0.0;
        if (uDomeCurvature > 0.001) {
          vec2 normP = vec2(pos.x / (uPlateSize.x * 0.5), pos.y / (uPlateSize.y * 0.5));
          float r2 = dot(normP, normP);
          float drop = r2 * 0.48 * uDomeCurvature;
          pos.z += (0.34 * uDomeCurvature) - drop;
          vDomeEdge = clamp(r2 * 0.65, 0.0, 1.0);
        }

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uSharpMap;
      uniform sampler2D uBlurMap;
      uniform float uBlurAmount;
      uniform float uOpacity;
      uniform float uDesaturate;
      uniform float uCutMode;
      uniform float uCutThreshold;
      uniform vec3 uCutEdgeColor;
      uniform float uReliefAmp;
      uniform float uIsBaseLayer;
      uniform float uDomeCurvature;
      uniform float uBookMode;
      uniform float uPageCastShadow;
      uniform vec3 uPaperColor;
      uniform vec3 uPaperBackColor;
      uniform float uLightboxGlow;
      uniform float uLightPower;
      uniform vec3 uBacklightColor;
      uniform vec3 uAtmosphereColor;
      uniform float uIsDark;

      varying vec2 vUv;
      varying float vSunLight;
      varying float vSkyFill;
      varying float vElev;
      varying float vCurvature;
      varying float vDomeEdge;
      varying float vBookLight;
      varying float vBookCrest;

      void main() {
        vec4 sharpCol = texture2D(uSharpMap, vUv);
        vec4 blurCol = texture2D(uBlurMap, vUv);
        vec4 col = mix(sharpCol, blurCol, uBlurAmount);

        float luma = dot(col.rgb, vec3(0.299, 0.587, 0.114));
        col.rgb = mix(col.rgb, vec3(luma), uDesaturate);

        // 1. Cutaway Peel Masking + Crisp Laser-Cut Edge Bevel
        float cutAlpha = 1.0;
        if (uCutMode > 0.5 && uCutThreshold < 1.2) {
          float coord = 0.0;
          if (uCutMode < 1.5) {
            coord = (vUv.x * 0.52 + (1.0 - vUv.y) * 0.48);
          } else if (uCutMode < 2.5) {
            coord = length((vUv - vec2(0.5)) * vec2(1.48, 1.22));
          } else {
            coord = vUv.x;
          }
          float edgeDist = uCutThreshold - coord;
          if (edgeDist < -0.004) discard;
          cutAlpha = smoothstep(-0.004, 0.006, edgeDist);

          float seam = 1.0 - smoothstep(0.0, 0.016, abs(edgeDist));
          float shadowBand = (1.0 - smoothstep(0.010, 0.048, edgeDist)) * smoothstep(0.0, 0.014, edgeDist);
          col.rgb = mix(col.rgb, col.rgb * (uIsDark > 0.5 ? 0.64 : 0.80), shadowBand * 0.85);
          col.rgb = mix(col.rgb, uCutEdgeColor, seam * (uIsDark > 0.5 ? 0.92 : 0.72));
        }

        // 2. True-to-Scale 3D Sand-Table Lighting, Valley/Basin AO, Ridge Highlights & Contour Lines
        if (uReliefAmp > 0.001) {
          if (uIsBaseLayer < 0.5 && (vUv.x < 0.006 || vUv.x > 0.994 || vUv.y < 0.006 || vUv.y > 0.994)) {
            discard;
          }
          float reliefVis = clamp(uReliefAmp * 2.1, 0.0, 1.0);
          vec3 keyTint = vSunLight > 0.0 ? vec3(1.04, 1.01, 0.95) : vec3(0.84, 0.90, 1.02);
          col.rgb += keyTint * vSunLight * (uIsDark > 0.5 ? 0.36 : 0.28);
          col.rgb += vec3(0.88, 0.94, 1.05) * vSkyFill * 0.10;

          float valleyAo = clamp(-vCurvature, 0.0, 1.0) * reliefVis;
          float ridgeCrest = clamp(vCurvature, 0.0, 1.0) * reliefVis;
          col.rgb *= (1.0 - valleyAo * (uIsDark > 0.5 ? 0.18 : 0.13));
          col.rgb += vec3(0.06, 0.055, 0.045) * ridgeCrest * (uIsDark > 0.5 ? 1.1 : 0.8);
          col.rgb = mix(col.rgb, col.rgb * 1.08 + vec3(0.025), vElev * reliefVis * 0.26);

          if (uIsBaseLayer > 0.5 && uReliefAmp > 0.075) {
            float band = abs(fract(vElev * 14.0 + 0.5) - 0.5);
            float contourLine = (1.0 - smoothstep(0.0, 0.036, band)) * reliefVis * 0.11;
            vec3 contourCol = uIsDark > 0.5 ? vec3(0.75, 0.85, 1.0) : vec3(0.28, 0.24, 0.18);
            col.rgb = mix(col.rgb, contourCol, contourLine);
          }
        }

        // 3. Hardcover Art-Book REAL 100% OPAQUE 200gsm Cotton Art Paper (ZERO Ghost Transparency!)
        float finalAlpha = col.a;
        if (uBookMode > 0.5) {
          // Fine cotton rag paper fiber texture
          float grain = (fract(sin(dot(floor(vUv * vec2(440.0, 330.0)), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.020;
          float bx = min(vUv.x, 1.0 - vUv.x);
          float by = min(vUv.y, 1.0 - vUv.y);
          float innerArea = step(0.028, bx) * step(0.034, by);
          float marginRule = (1.0 - step(0.030, bx) * step(0.036, by)) * step(0.026, bx) * step(0.032, by);
          vec3 ruleCol = uIsDark > 0.5 ? vec3(0.32, 0.38, 0.48) : vec3(0.74, 0.70, 0.63);
          float gutterShade = 1.0 - smoothstep(0.0, 0.14, vUv.x);
          float edgeRim = 1.0 - smoothstep(0.0, 0.008, min(bx, by));

          if (gl_FrontFacing) {
            // Front gallery plate: solid archival cream/obsidian paper + crisp map ink composited directly on paper!
            vec3 paperBase = uPaperColor + vec3(grain);
            vec3 inked = mix(paperBase, col.rgb, clamp(col.a * (innerArea > 0.5 ? 1.0 : 0.18), 0.0, 1.0));
            inked = mix(inked, ruleCol, marginRule * 0.65);

            // Real curved-paper directional studio light + sunlit crest sheen during page-turn!
            float nDotL = clamp(vBookLight, -1.0, 1.0);
            float paperLit = clamp(0.76 + abs(nDotL) * 0.28 + vBookCrest * 0.12, 0.54, 1.12);
            inked *= paperLit * (1.0 - gutterShade * (uIsDark > 0.5 ? 0.36 : 0.22));
            // Subtle moving shadow cast onto the open right page when upper sheets arc overhead
            float castDark = uPageCastShadow * smoothstep(0.0, 0.62, 1.0 - vUv.x);
            inked *= (1.0 - castDark * 0.26);
            inked = mix(inked, uPaperColor * (uIsDark > 0.5 ? 1.48 : 0.84), edgeRim * 0.6);

            col.rgb = inked;
            finalAlpha = 1.0; // 100% REAL OPAQUE PAPER!
          } else {
            // Back verso of turned page resting on LEFT hardcover:
            // 100% OPAQUE thick verso museum paper with refined architectural duotone plate imprint!
            vec3 versoBase = uPaperBackColor + vec3(grain);
            float mono = dot(col.rgb, vec3(0.299, 0.587, 0.114));
            vec3 duoInk = uIsDark > 0.5
              ? mix(vec3(0.24, 0.30, 0.40), vec3(0.46, 0.56, 0.72), mono)
              : mix(vec3(0.50, 0.46, 0.40), vec3(0.78, 0.74, 0.68), mono);
            vec3 verso = mix(versoBase, duoInk, col.a * innerArea * 0.36);
            verso = mix(verso, ruleCol, marginRule * 0.52);

            float backLit = clamp(0.72 + abs(vBookLight) * 0.30 + vBookCrest * 0.10, 0.50, 1.10);
            verso *= backLit * (1.0 - gutterShade * (uIsDark > 0.5 ? 0.36 : 0.24));
            verso = mix(verso, uPaperBackColor * (uIsDark > 0.5 ? 1.42 : 0.84), edgeRim * 0.55);

            col.rgb = verso;
            finalAlpha = 1.0; // 100% REAL OPAQUE PAPER!
          }
        }

        // 4. Museum Overhead Gallery Spotlight (ZERO Center Glare / Blowout, Crisp CRI-97 Exhibition Lighting!)
        if (uLightboxGlow > 0.001) {
          float pwr = clamp(uLightPower, 0.0, 1.0);

          // Top-down museum track spotlight beam pouring from ABOVE onto the framed shadowbox!
          float beamHalfW = mix(0.74, 0.42, vUv.y);
          float xDist = abs(vUv.x - 0.5) / beamHalfW;
          float beamPool = smoothstep(1.22, 0.12, xDist) * smoothstep(-0.14, 0.72, vUv.y);
          // Subtle top wooden frame overhang shadow on deeper recessed layers (authentic 3D shadowbox parallax!)
          float topLipShadow = mix(1.0, smoothstep(0.995, 0.86, vUv.y), uLightboxGlow * 0.65);
          // Front layers catch slightly brighter overhead light; deep interior layers recede naturally
          float layerAtten = mix(1.05, 0.76, uLightboxGlow);

          // LIT state (pwr = 1): Crisp museum exhibition spotlight — NO additive white glare, 100% legible streets & map details!
          vec3 crispMap = clamp((col.rgb - vec3(0.5)) * 1.08 + vec3(0.5), 0.0, 1.0);
          vec3 museumCRI = mix(vec3(0.92, 0.86, 0.78), vec3(1.04, 0.99, 0.91), beamPool);
          float litGain = mix(0.42, 1.04, beamPool) * topLipShadow * layerAtten;
          vec3 litCol = crispMap * museumCRI * litGain;
          // Gentle tone-mapped highlight shoulder guarantees zero clipped glare on light themes!
          litCol = litCol / (vec3(1.0) + max(vec3(0.0), litCol - vec3(0.86)) * 0.55);

          // UNLIT state (pwr = 0): Quiet dark unlit gallery cabinet under soft cool ambient room light
          float unlitDepth = mix(0.84, 0.36, uLightboxGlow);
          float unlitVig = smoothstep(0.25, 1.15, length((vUv - vec2(0.5)) * vec2(1.3, 1.2)));
          vec3 unlitCol = mix(col.rgb, vec3(luma * 0.90), 0.38) * unlitDepth * (1.0 - unlitVig * 0.34);
          unlitCol *= vec3(0.90, 0.94, 1.03);

          col.rgb = mix(unlitCol, litCol, pwr);
        }

        // 5. Orbital Dome Horizon Rim Halo
        if (uDomeCurvature > 0.001) {
          float rim = pow(vDomeEdge, 2.2) * uDomeCurvature;
          col.rgb = mix(col.rgb, uAtmosphereColor, rim * (uIsDark > 0.5 ? 0.35 : 0.16));
        }

        float a = finalAlpha * uOpacity * cutAlpha;
        if (a < 0.002) discard;
        gl_FragColor = vec4(col.rgb, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: isBaseOpaque,
    depthTest: true,
  });
}

/* ============================================================================
 * STAGE EFFECT PROPS — Sculpted 3D architectural frames, crystal blocks,
 * hardcover art-book monograph, museum sand-table geological plinth,
 * backlit shadowbox theater with live ON/OFF lamp physics, orbital dome!
 * ============================================================================ */

export interface StageEffectPropsRig {
  root: THREE.Group;
  crystalGroup: THREE.Group;
  crystalBox: THREE.Mesh;
  crystalEdges: THREE.LineSegments;
  fanGroup: THREE.Group;
  helixGroup: THREE.Group;
  helixRings: THREE.Mesh[];
  blueprintGroup: THREE.Group;
  blueprintLines: THREE.LineSegments;
  blueprintNodes: THREE.InstancedMesh;
  dioramaGroup: THREE.Group;
  dioramaPlinthMesh: THREE.Mesh | null;
  slabGroup: THREE.Group;
  lightboxGroup: THREE.Group;
  domeGroup: THREE.Group;
  rebuildDioramaPlinth: (dem: DemHeightmapData, amp: number, mask: PlateMaskShape) => void;
  rebuildSlab: (dem: DemHeightmapData, mask: PlateMaskShape) => void;
  setSlabLabel: (title: string, subtitle: string) => void;
  updateDynamic: (params: {
    layout: Exclude<DeconstructLayout, 'unfold'>;
    spreadRatio: number;
    timeSec: number;
    platePositions: Array<{ x: number; y: number; z: number; scale: number; visible: boolean }>;
    reliefBaseAmp: number;
    lightPower: number;
  }) => void;
  dispose: () => void;
}

/**
 * Builds a CNC-milled architectural museum sand-table cross-section skirt whose top rim
 * hugs all 160×120 real DEM perimeter elevations with subtle 4-band geological strata shading!
 */
function buildDioramaPlinthGeometry(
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
function createArtBookEndpaperTexture(isDarkTheme: boolean, accentHex: string): THREE.CanvasTexture {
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

function createPageEdgeTexture(isDarkTheme: boolean): THREE.CanvasTexture {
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

export function createStageEffectProps(
  layerCount: number,
  isDarkTheme: boolean,
  accentHex: string
): StageEffectPropsRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const accentColor = new THREE.Color(accentHex || (isDarkTheme ? '#38bdf8' : '#2563eb'));

  /* ------------------------------------------------------------------------
   * 1. CRYSTAL ACRYLIC BLOCK
   * ------------------------------------------------------------------------ */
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
  root.add(crystalGroup);

  /* ------------------------------------------------------------------------
   * 2. HARDCOVER ART-BOOK / ARCHITECTURAL MONOGRAPH ('fan' mode!)
   * ------------------------------------------------------------------------ */
  const fanGroup = new THREE.Group();
  fanGroup.visible = false;

  const bookPivot = new THREE.Group();
  bookPivot.position.set(0, BOOK_PIVOT_Y, 0);
  bookPivot.rotation.x = BOOK_TILT_RX;
  fanGroup.add(bookPivot);

  const pageW = PLATE_W * BOOK_PAGE_SCALE;
  const pageH = PLATE_H * BOOK_PAGE_SCALE;
  const coverW = pageW + 0.20;
  const coverH = pageH + 0.28;

  const coverMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0x1e2636 : 0x26221e,
  });
  const spineClothMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0x263146 : 0x1a1714,
  });
  const foilEdgeMat = new THREE.LineBasicMaterial({
    color: isDarkTheme ? 0x94a3b8 : 0xc8a97e,
    transparent: true,
    opacity: isDarkTheme ? 0.45 : 0.58,
  });
  const pageEdgeTex = createPageEdgeTexture(isDarkTheme);
  const pageBlockSideMat = new THREE.MeshBasicMaterial({ map: pageEdgeTex });
  const rightPaperTopMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0x181f2d : 0xf6f2e9,
  });
  const endpaperTex = createArtBookEndpaperTexture(isDarkTheme, accentHex || '#38bdf8');
  const leftEndpaperMat = new THREE.MeshBasicMaterial({ map: endpaperTex });

  disposables.push(
    coverMat,
    spineClothMat,
    foilEdgeMat,
    pageEdgeTex,
    pageBlockSideMat,
    rightPaperTopMat,
    endpaperTex,
    leftEndpaperMat
  );

  // Soft studio desk shadow right underneath the entire open hardcover spread
  const bookShadowCanvas = document.createElement('canvas');
  bookShadowCanvas.width = 512;
  bookShadowCanvas.height = 256;
  const bsCtx = bookShadowCanvas.getContext('2d')!;
  const bsGrad = bsCtx.createRadialGradient(256, 128, 30, 256, 128, 240);
  bsGrad.addColorStop(0, isDarkTheme ? 'rgba(0,0,0,0.52)' : 'rgba(20,25,38,0.28)');
  bsGrad.addColorStop(0.7, isDarkTheme ? 'rgba(0,0,0,0.22)' : 'rgba(20,25,38,0.11)');
  bsGrad.addColorStop(1, 'rgba(0,0,0,0)');
  bsCtx.fillStyle = bsGrad;
  bsCtx.fillRect(0, 0, 512, 256);
  const bookShadowTex = new THREE.CanvasTexture(bookShadowCanvas);
  const bookShadowGeom = new THREE.PlaneGeometry(coverW * 2.28, coverH * 1.32);
  const bookShadowMat = new THREE.MeshBasicMaterial({
    map: bookShadowTex,
    transparent: true,
    depthWrite: false,
  });
  disposables.push(bookShadowTex, bookShadowGeom, bookShadowMat);
  const bookShadowMesh = new THREE.Mesh(bookShadowGeom, bookShadowMat);
  bookShadowMesh.position.set(0, -0.06, -0.18);
  bookShadowMesh.renderOrder = -10;
  bookPivot.add(bookShadowMesh);

  const boardGeom = new THREE.BoxGeometry(coverW, coverH, 0.058);
  const boardEdgesGeom = new THREE.EdgesGeometry(boardGeom);
  disposables.push(boardGeom, boardEdgesGeom);

  const leftBoard = new THREE.Mesh(boardGeom, coverMat);
  leftBoard.position.set(-coverW * 0.5 - 0.05, 0, -0.125);
  leftBoard.renderOrder = -6;
  leftBoard.add(new THREE.LineSegments(boardEdgesGeom, foilEdgeMat));
  bookPivot.add(leftBoard);

  const rightBoard = new THREE.Mesh(boardGeom, coverMat);
  rightBoard.position.set(coverW * 0.5 + 0.05, 0, -0.125);
  rightBoard.renderOrder = -6;
  rightBoard.add(new THREE.LineSegments(boardEdgesGeom, foilEdgeMat));
  bookPivot.add(rightBoard);

  const spineBridgeGeom = new THREE.BoxGeometry(0.24, coverH, 0.064);
  const spineCreaseCylGeom = new THREE.CylinderGeometry(0.032, 0.032, pageH + 0.06, 16);
  const headbandGeom = new THREE.BoxGeometry(0.20, 0.032, 0.055);
  const headbandMat = new THREE.MeshBasicMaterial({ color: accentColor });
  disposables.push(spineBridgeGeom, spineCreaseCylGeom, headbandGeom, headbandMat);

  const spineBridge = new THREE.Mesh(spineBridgeGeom, spineClothMat);
  spineBridge.position.set(0, 0, -0.128);
  spineBridge.renderOrder = -7;
  bookPivot.add(spineBridge);

  const spineCylinder = new THREE.Mesh(spineCreaseCylGeom, spineClothMat);
  spineCylinder.position.set(0, 0, -0.068);
  spineCylinder.renderOrder = -4;
  bookPivot.add(spineCylinder);

  [-pageH * 0.5 - 0.045, pageH * 0.5 + 0.045].forEach((hy) => {
    const hb = new THREE.Mesh(headbandGeom, headbandMat);
    hb.position.set(0, hy, -0.084);
    hb.renderOrder = -3;
    bookPivot.add(hb);
  });

  // Left & Right thick page-block bases sitting strictly below z = -0.032 so opaque arched sheets NEVER clip!
  const pageBlockGeom = new THREE.BoxGeometry(pageW + 0.05, pageH + 0.05, 0.064);
  disposables.push(pageBlockGeom);
  const leftBlockMats = [
    pageBlockSideMat,
    pageBlockSideMat,
    pageBlockSideMat,
    pageBlockSideMat,
    leftEndpaperMat,
    coverMat,
  ];
  const rightBlockMats = [
    pageBlockSideMat,
    pageBlockSideMat,
    pageBlockSideMat,
    pageBlockSideMat,
    rightPaperTopMat,
    coverMat,
  ];

  const leftPageBlock = new THREE.Mesh(pageBlockGeom, leftBlockMats);
  leftPageBlock.position.set(-(pageW + 0.05) * 0.5 - 0.015, 0, -0.064);
  leftPageBlock.renderOrder = -2;
  bookPivot.add(leftPageBlock);

  const rightPageBlock = new THREE.Mesh(pageBlockGeom, rightBlockMats);
  rightPageBlock.position.set((pageW + 0.05) * 0.5 + 0.015, 0, -0.064);
  rightPageBlock.renderOrder = -2;
  bookPivot.add(rightPageBlock);

  const ribbonGeom = new THREE.PlaneGeometry(0.055, 0.44);
  const ribbonMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
  });
  disposables.push(ribbonGeom, ribbonMat);
  const ribbonMesh = new THREE.Mesh(ribbonGeom, ribbonMat);
  ribbonMesh.position.set(0.04, -coverH * 0.5 - 0.15, -0.080);
  ribbonMesh.rotation.z = 0.09;
  ribbonMesh.renderOrder = -1;
  bookPivot.add(ribbonMesh);

  root.add(fanGroup);

  /* ------------------------------------------------------------------------
   * 3. HELIX CENTRAL COORDINATE AXIS & LAYER COLLARS
   * ------------------------------------------------------------------------ */
  const helixGroup = new THREE.Group();
  helixGroup.visible = false;
  const axisGeom = new THREE.CylinderGeometry(0.014, 0.014, 1.0, 16);
  disposables.push(axisGeom);
  const axisMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0x94a3b8 : 0x334155,
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(axisMat);
  const axisMesh = new THREE.Mesh(axisGeom, axisMat);
  axisMesh.scale.y = 4.2;
  helixGroup.add(axisMesh);

  const finialGeom = new THREE.OctahedronGeometry(0.065);
  disposables.push(finialGeom);
  const finialMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.85,
  });
  disposables.push(finialMat);
  const topFinial = new THREE.Mesh(finialGeom, finialMat);
  const botFinial = new THREE.Mesh(finialGeom, finialMat);
  helixGroup.add(topFinial, botFinial);

  const helixRingGeom = new THREE.TorusGeometry(0.11, 0.012, 10, 28);
  disposables.push(helixRingGeom);
  const helixRingMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.72,
  });
  disposables.push(helixRingMat);
  const helixRings: THREE.Mesh[] = [];
  for (let i = 0; i < layerCount; i++) {
    const r = new THREE.Mesh(helixRingGeom, helixRingMat);
    r.rotation.x = Math.PI / 2;
    helixGroup.add(r);
    helixRings.push(r);
  }
  root.add(helixGroup);

  /* ------------------------------------------------------------------------
   * 4. EXPLODED BLUEPRINT DRAFTING RIG
   * ------------------------------------------------------------------------ */
  const blueprintGroup = new THREE.Group();
  blueprintGroup.visible = false;
  const bpGrid = new THREE.GridHelper(
    9.6,
    24,
    isDarkTheme ? 0x38bdf8 : 0x64748b,
    isDarkTheme ? 0x1e293b : 0xcbd5e1
  );
  bpGrid.position.y = -1.75;
  const gridMats = Array.isArray(bpGrid.material) ? bpGrid.material : [bpGrid.material];
  gridMats.forEach((gm) => {
    gm.transparent = true;
    gm.opacity = isDarkTheme ? 0.28 : 0.34;
    disposables.push(gm);
  });
  disposables.push(bpGrid.geometry);
  blueprintGroup.add(bpGrid);

  const maxLineVerts = Math.max(4, layerCount * 4);
  const bpLinePositions = new Float32Array(maxLineVerts * 3);
  const bpLineGeom = new THREE.BufferGeometry();
  bpLineGeom.setAttribute('position', new THREE.BufferAttribute(bpLinePositions, 3));
  disposables.push(bpLineGeom);
  const bpLineMat = new THREE.LineDashedMaterial({
    color: isDarkTheme ? 0x38bdf8 : 0x1e293b,
    dashSize: 0.09,
    gapSize: 0.055,
    transparent: true,
    opacity: isDarkTheme ? 0.78 : 0.64,
  });
  disposables.push(bpLineMat);
  const blueprintLines = new THREE.LineSegments(bpLineGeom, bpLineMat);
  blueprintLines.renderOrder = 55;
  blueprintGroup.add(blueprintLines);

  const nodeGeom = new THREE.SphereGeometry(0.048, 12, 12);
  disposables.push(nodeGeom);
  const nodeMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.9,
  });
  disposables.push(nodeMat);
  const blueprintNodes = new THREE.InstancedMesh(nodeGeom, nodeMat, layerCount * 2);
  blueprintNodes.renderOrder = 56;
  blueprintGroup.add(blueprintNodes);
  root.add(blueprintGroup);

  /* ------------------------------------------------------------------------
   * 5. 3D RELIEF DIORAMA SOLID MUSEUM SAND-TABLE PEDESTAL & DISPLAY BASE
   * ------------------------------------------------------------------------ */
  const dioramaGroup = new THREE.Group();
  dioramaGroup.visible = false;
  const plinthMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0x2e3b4e : 0xd5cbb8,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const baseSlabMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0x141b27 : 0x26221e,
  });
  const baseTrimMat = new THREE.LineBasicMaterial({
    color: isDarkTheme ? 0x475569 : 0xb59c77,
    transparent: true,
    opacity: isDarkTheme ? 0.55 : 0.60,
  });
  disposables.push(plinthMat, baseSlabMat, baseTrimMat);

  const rectBaseGeom = new THREE.BoxGeometry(PLATE_W * 1.015, 0.13, PLATE_H * 1.015);
  const rectBaseEdgesGeom = new THREE.EdgesGeometry(rectBaseGeom);
  const cylBaseGeom = new THREE.CylinderGeometry(PLATE_H * 0.49, PLATE_H * 0.49, 0.13, 72);
  disposables.push(rectBaseGeom, rectBaseEdgesGeom, cylBaseGeom);

  const rectBaseMesh = new THREE.Mesh(rectBaseGeom, baseSlabMat);
  rectBaseMesh.position.set(0, -0.34 - 0.065, 0);
  rectBaseMesh.renderOrder = -2;
  rectBaseMesh.add(new THREE.LineSegments(rectBaseEdgesGeom, baseTrimMat));

  const cylBaseMesh = new THREE.Mesh(cylBaseGeom, baseSlabMat);
  cylBaseMesh.position.set(0, -0.34 - 0.065, 0);
  cylBaseMesh.renderOrder = -2;
  cylBaseMesh.visible = false;

  dioramaGroup.add(rectBaseMesh, cylBaseMesh);

  let dioramaPlinthMesh: THREE.Mesh | null = null;
  root.add(dioramaGroup);

  /* ------------------------------------------------------------------------
   * PAPER SLAB — 纸质沙盘：纸叠裙边 + 哑光摄影棚地面 + 博物馆标签卡 + 地面比例尺
   * ------------------------------------------------------------------------ */
  const slabProps: SlabStageProps = createSlabStageProps({ isDarkTheme, accentHex });
  const slabGroup = slabProps.group;
  root.add(slabGroup);

  const rebuildSlab = (dem: DemHeightmapData, mask: PlateMaskShape) => {
    slabProps.rebuild(dem, mask);
  };

  const setSlabLabel = (title: string, subtitle: string) => {
    slabProps.setLabel(title, subtitle);
  };

  const rebuildDioramaPlinth = (dem: DemHeightmapData, amp: number, mask: PlateMaskShape) => {
    if (dioramaPlinthMesh) {
      dioramaGroup.remove(dioramaPlinthMesh);
      dioramaPlinthMesh.geometry.dispose();
      dioramaPlinthMesh = null;
    }
    if (mask === 'organic') {
      rectBaseMesh.visible = false;
      cylBaseMesh.visible = false;
      return;
    }
    rectBaseMesh.visible = mask === 'plate';
    cylBaseMesh.visible = mask === 'circle';
    const geom = buildDioramaPlinthGeometry(dem, amp, mask, 0.34);
    const mesh = new THREE.Mesh(geom, plinthMat);
    mesh.position.y = 0;
    mesh.scale.set(0.98, 1, 0.98);
    mesh.renderOrder = -1;
    dioramaGroup.add(mesh);
    dioramaPlinthMesh = mesh;
  };

  /* ------------------------------------------------------------------------
   * 6. PAPER-CUT SHADOWBOX CABINET (Wooden Walls & Back Panel ONLY — overhead
   *    spotlight fixture & volumetric beam stay 100% page-fixed in LightboxGalleryRig!)
   * ------------------------------------------------------------------------ */
  const lightboxGroup = new THREE.Group();
  lightboxGroup.visible = false;
  const lbW = PLATE_W * 0.89;
  const lbH = PLATE_H * 0.89;
  const lbWallThick = 0.15;
  const lbDepth = 1.24;

  const frameOffColor = new THREE.Color(isDarkTheme ? '#131722' : '#26211c');
  const frameOnColor = new THREE.Color(isDarkTheme ? '#2c241d' : '#3a2e23');
  const innerOffColor = new THREE.Color(isDarkTheme ? '#1c2333' : '#3d3730');
  const innerOnColor = new THREE.Color(isDarkTheme ? '#785738' : '#8a6440');

  const frameMat = new THREE.MeshBasicMaterial({ color: frameOnColor.clone() });
  const innerRimMat = new THREE.MeshBasicMaterial({ color: innerOnColor.clone() });
  disposables.push(frameMat, innerRimMat);

  const topWallG = new THREE.BoxGeometry(lbW + lbWallThick * 2, lbWallThick, lbDepth);
  const sideWallG = new THREE.BoxGeometry(lbWallThick, lbH, lbDepth);
  disposables.push(topWallG, sideWallG);

  const topWall = new THREE.Mesh(topWallG, frameMat);
  topWall.position.set(0, 0.34 + lbH / 2 + lbWallThick / 2, 0);
  const botWall = new THREE.Mesh(topWallG, frameMat);
  botWall.position.set(0, 0.34 - lbH / 2 - lbWallThick / 2, 0);
  const leftWall = new THREE.Mesh(sideWallG, innerRimMat);
  leftWall.position.set(-lbW / 2 - lbWallThick / 2, 0.34, 0);
  const rightWall = new THREE.Mesh(sideWallG, innerRimMat);
  rightWall.position.set(lbW / 2 + lbWallThick / 2, 0.34, 0);

  // Subtle top-down museum wall-lit interior back panel (soft warm gallery gradient when ON, cool dark matte when OFF!)
  const backPanelG = new THREE.PlaneGeometry(lbW, lbH);
  disposables.push(backPanelG);
  const backPanelMat = new THREE.ShaderMaterial({
    uniforms: {
      uLightPower: { value: 1.0 },
      uTime: { value: 0 },
      uIsDark: { value: isDarkTheme ? 1.0 : 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uLightPower;
      uniform float uTime;
      uniform float uIsDark;
      varying vec2 vUv;
      void main() {
        float topWash = smoothstep(-0.15, 0.95, vUv.y) * smoothstep(1.15, 0.05, abs(vUv.x - 0.5) * 1.9);
        vec3 litTop = uIsDark > 0.5 ? vec3(0.42, 0.33, 0.22) : vec3(0.92, 0.87, 0.78);
        vec3 litBot = uIsDark > 0.5 ? vec3(0.11, 0.10, 0.09) : vec3(0.45, 0.40, 0.35);
        vec3 lit = mix(litBot, litTop, topWash);

        vec3 unlitCenter = uIsDark > 0.5 ? vec3(0.10, 0.13, 0.19) : vec3(0.62, 0.60, 0.57);
        vec3 unlitRim = uIsDark > 0.5 ? vec3(0.05, 0.07, 0.11) : vec3(0.38, 0.36, 0.34);
        vec3 unlit = mix(unlitRim, unlitCenter, smoothstep(1.1, 0.1, length((vUv - vec2(0.5)) * 1.3)));

        gl_FragColor = vec4(mix(unlit, lit, clamp(uLightPower, 0.0, 1.0)), 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
  });
  disposables.push(backPanelMat);
  const backPanel = new THREE.Mesh(backPanelG, backPanelMat);
  backPanel.position.set(0, 0.34, -lbDepth / 2 + 0.04);

  lightboxGroup.add(topWall, botWall, leftWall, rightWall, backPanel);
  root.add(lightboxGroup);

  /* ------------------------------------------------------------------------
   * 7. ORBITAL DOME MERIDIAN RINGS & ATMOSPHERIC RIM HALO
   * ------------------------------------------------------------------------ */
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
  root.add(domeGroup);

  const tempMat4 = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempScale = new THREE.Vector3(1, 1, 1);

  const updateDynamic: StageEffectPropsRig['updateDynamic'] = ({
    layout,
    spreadRatio,
    timeSec,
    platePositions,
    reliefBaseAmp,
    lightPower,
  }) => {
    crystalGroup.visible = layout === 'crystal';
    fanGroup.visible = layout === 'fan';
    helixGroup.visible = layout === 'helix';
    blueprintGroup.visible = layout === 'blueprint';
    dioramaGroup.visible = layout === 'diorama';
    slabGroup.visible = layout === 'slab';
    lightboxGroup.visible = layout === 'lightbox';
    domeGroup.visible = layout === 'dome';

    if (layout === 'slab') {
      slabProps.setAmp(getSlabReliefAmp(reliefBaseAmp, spreadRatio));
    }

    if (layout === 'crystal') {
      const gapScale = Math.sqrt(5 / Math.max(1, layerCount - 1));
      const blockGap = (0.012 + spreadRatio * 0.56) * gapScale;
      const totalSpan = Math.max(0.28, (layerCount - 1) * blockGap + 0.52);
      crystalBox.scale.y = totalSpan;
      crystalEdges.scale.y = totalSpan;
      crystalGlassMat.uniforms.uTime.value = timeSec;
    }

    if (layout === 'helix') {
      const gapScale = Math.sqrt(5 / Math.max(1, layerCount - 1));
      const helixGap = (0.010 + spreadRatio * 0.58) * gapScale;
      const axisH = Math.max(1.0, (layerCount - 1) * helixGap + 1.15);
      axisMesh.scale.y = axisH;
      topFinial.position.y = axisH * 0.5 + 0.08;
      botFinial.position.y = -axisH * 0.5 - 0.08;
      helixRings.forEach((ring, i) => {
        const p = platePositions[i];
        if (!p || !p.visible) {
          ring.visible = false;
          return;
        }
        ring.visible = true;
        ring.position.set(0, p.y, 0);
      });
    }

    if (layout === 'diorama') {
      // Lock geological plinth & display slab directly to base strata vertical offset as Spread expands 0%->100%!
      dioramaGroup.position.y = getDioramaBaseOffsetY(spreadRatio);
    }

    if (layout === 'slab') {
      slabGroup.position.y = SLAB_TOP_Y;
    }

    if (layout === 'blueprint') {
      const attr = bpLineGeom.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      arr.fill(0);
      const base = platePositions[0] ?? { x: 0, y: -0.6, z: 0, scale: 0.78, visible: true };
      let vi = 0;
      let ni = 0;
      for (let i = 1; i < platePositions.length; i++) {
        const p = platePositions[i];
        if (!p || !p.visible) continue;
        const halfX = PLATE_W * 0.36 * p.scale;
        const baseHalfX = PLATE_W * 0.36 * base.scale;
        const sideSign = i % 2 === 1 ? -1 : 1;

        const ax = base.x + sideSign * baseHalfX;
        const ay = base.y;
        const az = base.z;
        const bx = p.x + sideSign * halfX;
        const by = p.y;
        const bz = p.z;

        if (vi + 5 < arr.length) {
          arr[vi++] = ax;
          arr[vi++] = ay;
          arr[vi++] = az;
          arr[vi++] = bx;
          arr[vi++] = by;
          arr[vi++] = bz;
        }
        if (ni < layerCount * 2) {
          tempPos.set(bx, by, bz);
          tempMat4.compose(tempPos, tempQuat, tempScale);
          blueprintNodes.setMatrixAt(ni++, tempMat4);
        }
        if (ni < layerCount * 2) {
          tempPos.set(ax, ay, az);
          tempMat4.compose(tempPos, tempQuat, tempScale);
          blueprintNodes.setMatrixAt(ni++, tempMat4);
        }
      }
      const zeroScale = new THREE.Vector3(0, 0, 0);
      for (let k = ni; k < layerCount * 2; k++) {
        tempMat4.compose(tempPos, tempQuat, zeroScale);
        blueprintNodes.setMatrixAt(k, tempMat4);
      }
      attr.needsUpdate = true;
      blueprintLines.computeLineDistances();
      blueprintNodes.instanceMatrix.needsUpdate = true;
    }

    if (layout === 'lightbox') {
      const boxDepth = Math.max(0.24, 0.22 + spreadRatio * 2.38);
      const scaleZ = boxDepth / lbDepth;
      topWall.scale.z = scaleZ;
      botWall.scale.z = scaleZ;
      leftWall.scale.z = scaleZ;
      rightWall.scale.z = scaleZ;
      backPanel.position.z = -boxDepth / 2 + 0.04;

      const pwr = Math.max(0, Math.min(1, lightPower));
      backPanelMat.uniforms.uLightPower.value = pwr;
      backPanelMat.uniforms.uTime.value = timeSec;
      frameMat.color.copy(frameOffColor).lerp(frameOnColor, pwr);
      innerRimMat.color.copy(innerOffColor).lerp(innerOnColor, pwr);
    }

    if (layout === 'dome') {
      domeGroup.rotation.y = timeSec * 0.045;
    }
  };

  const dispose = () => {
    if (dioramaPlinthMesh) {
      dioramaPlinthMesh.geometry.dispose();
    }
    slabProps.dispose();
    disposables.forEach((d) => d.dispose());
  };

  return {
    root,
    crystalGroup,
    crystalBox,
    crystalEdges,
    fanGroup,
    helixGroup,
    helixRings,
    blueprintGroup,
    blueprintLines,
    blueprintNodes,
    dioramaGroup,
    dioramaPlinthMesh,
    slabGroup,
    lightboxGroup,
    domeGroup,
    rebuildDioramaPlinth,
    rebuildSlab,
    setSlabLabel,
    updateDynamic,
    dispose,
  };
}

export const ADVANCED_EFFECT_IDS = [
  'cutaway',
  'crystal',
  'fan',
  'helix',
  'blueprint',
  'diorama',
  'slab',
  'lightbox',
  'dome',
] as const;

export type AdvancedEffectId = (typeof ADVANCED_EFFECT_IDS)[number];

export function isAdvancedEffect(layout: DeconstructLayout): layout is AdvancedEffectId {
  return (ADVANCED_EFFECT_IDS as readonly string[]).includes(layout);
}
