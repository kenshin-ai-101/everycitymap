/**
 * [INPUT]: 依赖 ./sectionGeometry（按层数计算的相机距离与层叠缩放）、./deconstructSlab（纸质沙盘顶面高度与起伏映射）与 ./types（DeconstructLayout）
 * [OUTPUT]: 对外提供图板/DEM/画册几何常量、全部 11 种 3D 展示布局的相机预设、视口自适应层距偏移、静态位姿计算与高级特效判定函数
 * [POS]: lib 的 3D 城市剖面纯数学与布局计算层，无 WebGL/Three.js 对象创建，被 deconstructPlateShader、deconstructStageAssets、deconstructStageProps 与 deconstructEffects 共享消费
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { cascadeCameraDistance, cascadePlateScale, stackCameraDistance } from './sectionGeometry';
import { getSlabReliefAmp, SLAB_SHEET_LIFT, SLAB_TOP_Y } from './deconstructSlab';
import type { DeconstructLayout } from './types';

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
