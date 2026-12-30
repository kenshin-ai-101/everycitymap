/**
 * [INPUT]: 依赖 ./deconstructLayout（布局数学与几何常量）、./deconstructPlateShader（统一图板 GLSL 着色器）与 ./deconstructStageProps（3D 舞台道具装配）
 * [OUTPUT]: 对外统一再导出全部 11 种 3D 展示特效的布局常量/相机预设/位姿计算、着色器材质工厂与舞台道具装配器
 * [POS]: lib 的 3D 城市剖面特效统一门面，保持 DeconstructView 与 deconstruct/* 子模块的稳定导入入口
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

export {
  ADVANCED_EFFECT_IDS,
  BOOK_PAGE_SCALE,
  BOOK_PIVOT_Y,
  BOOK_TILT_RX,
  computePlateRestTransform,
  DEM_COLS,
  DEM_ROWS,
  getDioramaAmplitude,
  getDioramaBaseOffsetY,
  getLayoutCameraPreset,
  getSpreadCameraExtra,
  isAdvancedEffect,
  PLATE_H,
  PLATE_SEG_X,
  PLATE_SEG_Y,
  PLATE_W,
  type AdvancedEffectId,
  type LayoutCameraPreset,
  type PlateRestTransform,
} from './deconstructLayout';

export { createEnhancedPlateShaderMaterial } from './deconstructPlateShader';

export {
  createStageEffectProps,
  type StageEffectPropsRig,
} from './deconstructStageProps';
