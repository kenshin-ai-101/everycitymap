/**
 * [INPUT]: 依赖 three、@/lib/deconstructEffects、@/lib/demHeightmap、@/lib/sectionGeometry、@/lib/webglThreeSupport，依赖同目录 plateTextures 与 types
 * [OUTPUT]: 对外提供 buildDeconstructStage，初始化 3D 城市剖面 Three.js 舞台、所有图板/阴影/碰撞体/生长膜网格与配套 GPU 资源释放器
 * [POS]: components/deconstruct 的舞台装配与资源生命周期模块，由 useDeconstructScene 在挂载时调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import * as THREE from 'three';
import {
  PLATE_H,
  PLATE_SEG_X,
  PLATE_SEG_Y,
  PLATE_W,
  createEnhancedPlateShaderMaterial,
  createStageEffectProps,
  getDioramaAmplitude,
} from '@/lib/deconstructEffects';
import type { DemHeightmapData } from '@/lib/demHeightmap';
import { sectionCenter, sectionGapScale } from '@/lib/sectionGeometry';
import { createThreeRendererWithFallback } from '@/lib/webglThreeSupport';
import type {
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  PlateMaskShape,
} from '@/lib/types';
import { createFocusBackingCanvas } from './plateTextures';
import type { SceneRenderHandles } from './types';

function makeStudioShadowTexture(isDarkUi: boolean, alpha: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const sctx = c.getContext('2d')!;
  sctx.save();
  sctx.translate(256, 192);
  sctx.scale(1.08, 0.85);
  const sg = sctx.createRadialGradient(0, 0, 50, 0, 0, 225);
  sg.addColorStop(
    0,
    isDarkUi ? `rgba(0,0,0,${alpha * 1.8})` : `rgba(25,38,60,${alpha})`
  );
  sg.addColorStop(
    0.68,
    isDarkUi ? `rgba(0,0,0,${alpha * 0.6})` : `rgba(25,38,60,${alpha * 0.35})`
  );
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(-300, -300, 600, 600);
  sctx.restore();
  return new THREE.CanvasTexture(c);
}

export interface BuildDeconstructStageOptions {
  container: HTMLDivElement;
  plates: DeconstructPlate[];
  isDarkUi: boolean;
  accentColor: string;
  initialMask: PlateMaskShape;
  initialDemData: DemHeightmapData | null;
  initialLayout: DeconstructLayout;
  initialSlabLabel: { title: string; subtitle: string };
}

export interface DeconstructStageBundle {
  handles: SceneRenderHandles;
  dispose: () => void;
}

export function buildDeconstructStage({
  container,
  plates,
  isDarkUi,
  accentColor,
  initialMask,
  initialDemData,
  initialLayout,
  initialSlabLabel,
}: BuildDeconstructStageOptions): DeconstructStageBundle | null {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    34,
    container.clientWidth / Math.max(1, container.clientHeight),
    0.1,
    100
  );

  const renderer = createThreeRendererWithFallback({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  if (!renderer) return null;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const groundShadowTex = makeStudioShadowTexture(isDarkUi, 0.18);
  const plateShadowTex = makeStudioShadowTexture(isDarkUi, 0.11);

  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 4.4),
    new THREE.MeshBasicMaterial({
      map: groundShadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  groundShadow.rotation.x = -Math.PI / 2;
  groundShadow.position.y = -0.68;
  scene.add(groundShadow);

  const planeGeom = new THREE.PlaneGeometry(PLATE_W, PLATE_H, PLATE_SEG_X, PLATE_SEG_Y);
  const hitPlaneGeom = new THREE.PlaneGeometry(PLATE_W, PLATE_H);
  const fanHitPlaneGeom = new THREE.PlaneGeometry(PLATE_W, PLATE_H);
  fanHitPlaneGeom.translate(PLATE_W * 0.5, 0, 0);
  const shadowGeom = new THREE.PlaneGeometry(PLATE_W * 1.07, PLATE_H * 1.07);
  const group = new THREE.Group();
  group.position.y = 0.5;
  scene.add(group);

  const propsRig = createStageEffectProps(plates.length, isDarkUi, accentColor);
  group.add(propsRig.root);

  const meshMap = new Map<DeconstructLayerId, THREE.Mesh>();
  const shadowMap = new Map<DeconstructLayerId, THREE.Mesh>();
  const hitMeshMap = new Map<DeconstructLayerId, THREE.Mesh>();

  const blankCanvas = document.createElement('canvas');
  blankCanvas.width = 1;
  blankCanvas.height = 1;
  const blankTex = new THREE.CanvasTexture(blankCanvas);
  blankTex.colorSpace = THREE.SRGBColorSpace;

  const flatHeightTex = new THREE.DataTexture(
    new Uint8Array([0, 0, 128, 255]),
    1,
    1,
    THREE.RGBAFormat
  );
  flatHeightTex.minFilter = THREE.NearestFilter;
  flatHeightTex.magFilter = THREE.NearestFilter;
  flatHeightTex.needsUpdate = true;
  const initHeightTex = initialDemData?.texture ?? flatHeightTex;

  const backingTex = new THREE.CanvasTexture(
    createFocusBackingCanvas(initialMask, isDarkUi)
  );
  backingTex.colorSpace = THREE.SRGBColorSpace;
  const focusBackingMesh = new THREE.Mesh(
    hitPlaneGeom,
    new THREE.MeshBasicMaterial({
      map: backingTex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      opacity: 0,
    })
  );
  focusBackingMesh.rotation.x = -Math.PI / 2;
  focusBackingMesh.renderOrder = 99;
  focusBackingMesh.visible = false;
  group.add(focusBackingMesh);

  const hitMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });

  plates.forEach((plate, idx) => {
    const baseY = (idx - sectionCenter(plates.length)) * 0.34 * sectionGapScale(plates.length);
    const sMesh = new THREE.Mesh(
      shadowGeom,
      new THREE.MeshBasicMaterial({
        map: plateShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: idx === 0 ? 0.65 : 0.25,
      })
    );
    sMesh.rotation.x = -Math.PI / 2;
    sMesh.position.y = baseY - 0.04;
    sMesh.renderOrder = idx * 2;
    group.add(sMesh);
    shadowMap.set(plate.id, sMesh);

    const mat = createEnhancedPlateShaderMaterial(blankTex, initHeightTex, plate.opaque, isDarkUi);
    const mesh = new THREE.Mesh(planeGeom, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = baseY;
    mesh.renderOrder = idx * 2 + 1;
    mesh.userData.layerId = plate.id;
    group.add(mesh);
    meshMap.set(plate.id, mesh);

    const hMesh = new THREE.Mesh(hitPlaneGeom, hitMat);
    hMesh.rotation.x = -Math.PI / 2;
    hMesh.position.y = baseY;
    hMesh.userData.layerId = plate.id;
    group.add(hMesh);
    hitMeshMap.set(plate.id, hMesh);
  });

  if (initialDemData && (initialLayout === 'diorama' || initialLayout === 'slab')) {
    const amp = getDioramaAmplitude(initialDemData.suggestedReliefAmplitude);
    propsRig.rebuildDioramaPlinth(initialDemData, amp, initialMask);
    propsRig.rebuildSlab(initialDemData, initialMask);
  }
  propsRig.setSlabLabel(initialSlabLabel.title, initialSlabLabel.subtitle);

  const filmMat = createEnhancedPlateShaderMaterial(blankTex, initHeightTex, false, isDarkUi);
  const filmMesh = new THREE.Mesh(planeGeom, filmMat);
  filmMesh.rotation.x = -Math.PI / 2;
  filmMesh.visible = false;
  filmMesh.renderOrder = 200;
  group.add(filmMesh);

  const dispose = () => {
    propsRig.dispose();
    planeGeom.dispose();
    hitPlaneGeom.dispose();
    fanHitPlaneGeom.dispose();
    shadowGeom.dispose();
    groundShadow.geometry.dispose();
    (groundShadow.material as THREE.MeshBasicMaterial).dispose();
    groundShadowTex.dispose();
    plateShadowTex.dispose();
    blankTex.dispose();
    flatHeightTex.dispose();
    hitMat.dispose();
    const bMat = focusBackingMesh.material as THREE.MeshBasicMaterial;
    bMat.map?.dispose();
    bMat.dispose();
    filmMat.dispose();
    meshMap.forEach((mesh) => {
      const mat = mesh.material as THREE.ShaderMaterial;
      const sTex = mat.uniforms.uSharpMap.value as THREE.Texture | null;
      const blTex = mat.uniforms.uBlurMap.value as THREE.Texture | null;
      if (sTex && sTex !== blankTex) sTex.dispose();
      if (blTex && blTex !== blankTex) blTex.dispose();
      mat.dispose();
    });
    shadowMap.forEach((sm) => (sm.material as THREE.MeshBasicMaterial).dispose());
    renderer.domElement.remove();
    renderer.dispose();
  };

  return {
    handles: {
      renderer,
      scene,
      camera,
      group,
      groundShadow,
      hitPlaneGeom,
      fanHitPlaneGeom,
      meshMap,
      shadowMap,
      hitMeshMap,
      focusBackingMesh,
      filmMesh,
      filmMat,
      propsRig,
    },
    dispose,
  };
}
