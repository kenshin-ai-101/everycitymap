/**
 * [INPUT]: 依赖 three、@/lib/types 与同目录 types 的 CameraOrbitState/SceneMutableRefs
 * [OUTPUT]: 对外提供 attachDeconstructInteractions，绑定 3D 画布指针拖拽轨道、滚轮缩放、零闪烁射线悬停、翻书点击与窗口缩放监听
 * [POS]: components/deconstruct 的交互输入子模块，由 useDeconstructScene 在舞台创建后挂载并在卸载时解绑
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import * as THREE from 'three';
import type { DeconstructLayerId, DeconstructPlate } from '@/lib/types';
import type { CameraOrbitState, SceneMutableRefs } from './types';

export interface SceneInteractionCallbacks {
  onHoverLayerChange: (id: DeconstructLayerId | null) => void;
  onTogglePinLayer: (id: DeconstructLayerId | null) => void;
  onBookFlipClick: (forward: boolean) => void;
}

export interface AttachDeconstructInteractionsOptions {
  container: HTMLDivElement;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  plates: DeconstructPlate[];
  meshMap: Map<DeconstructLayerId, THREE.Mesh>;
  hitMeshMap: Map<DeconstructLayerId, THREE.Mesh>;
  stateRef: { current: SceneMutableRefs };
  orbitRef: { current: CameraOrbitState };
  callbacksRef: { current: SceneInteractionCallbacks };
}

export interface DeconstructInteractionsHandle {
  isDragging: () => boolean;
  detach: () => void;
}

export function attachDeconstructInteractions({
  container,
  renderer,
  camera,
  plates,
  meshMap,
  hitMeshMap,
  stateRef,
  orbitRef,
  callbacksRef,
}: AttachDeconstructInteractionsOptions): DeconstructInteractionsHandle {
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let dragging = false;
  let movedDuringDrag = false;
  let lastX = 0;
  let lastY = 0;

  const domEl = renderer.domElement;
  domEl.style.cursor = 'grab';

  const updateCanvasHover = (clientX: number, clientY: number) => {
    const st = stateRef.current;
    if (st.exportStep !== 0 || st.layout === 'fan' || st.layout === 'slab') {
      if (st.hoverSource === 'canvas') {
        st.hoverSource = 'none';
        st.hoveredLayer = null;
        callbacksRef.current.onHoverLayerChange(null);
      }
      domEl.style.cursor = st.layout === 'fan' && st.exportStep === 0 ? 'pointer' : 'grab';
      return;
    }
    const rect = domEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const restHitTargets: THREE.Object3D[] = [];
    for (const pl of plates) {
      if (!st.visibleLayers[pl.id]) continue;
      const hm = hitMeshMap.get(pl.id);
      if (hm) {
        hm.updateMatrixWorld();
        restHitTargets.push(hm);
      }
    }

    const restHits = raycaster.intersectObjects(restHitTargets, false);
    let nextHover: DeconstructLayerId | null = null;
    if (restHits.length > 0) {
      nextHover = restHits[0].object.userData.layerId as DeconstructLayerId;
    } else if (st.hoveredLayer) {
      const liveFocused = meshMap.get(st.hoveredLayer);
      if (liveFocused && liveFocused.visible) {
        liveFocused.updateMatrixWorld();
        if (raycaster.intersectObject(liveFocused, false).length > 0) {
          nextHover = st.hoveredLayer;
        }
      }
    }

    if (nextHover !== st.hoveredLayer) {
      st.hoverSource = nextHover ? 'canvas' : 'none';
      st.hoveredLayer = nextHover;
      callbacksRef.current.onHoverLayerChange(nextHover);
    }
    domEl.style.cursor = nextHover ? 'pointer' : 'grab';
  };

  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    movedDuringDrag = false;
    lastX = e.clientX;
    lastY = e.clientY;
    domEl.style.cursor = 'grabbing';
    (e.target as HTMLElement)?.setPointerCapture?.(e.pointerId);
  };

  const onWindowPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) movedDuringDrag = true;
    lastX = e.clientX;
    lastY = e.clientY;
    const st = stateRef.current;
    const shouldPan = st.exportStep === 1 && (st.frameTool === 'move' || e.shiftKey);
    if (shouldPan) {
      const panScale = orbitRef.current.distance * 0.0014;
      orbitRef.current.targetPanX = Math.max(-3.2, Math.min(3.2, orbitRef.current.targetPanX - dx * panScale));
      orbitRef.current.targetPanY = Math.max(-2.4, Math.min(2.4, orbitRef.current.targetPanY + dy * panScale));
    } else {
      orbitRef.current.targetYaw -= dx * 0.007;
      orbitRef.current.targetPitch = Math.max(0.18, Math.min(1.42, orbitRef.current.targetPitch + dy * 0.0065));
    }
  };

  const onCanvasPointerMove = (e: PointerEvent) => {
    if (!dragging) updateCanvasHover(e.clientX, e.clientY);
  };

  const onCanvasPointerLeave = () => {
    const st = stateRef.current;
    if (st.hoverSource === 'canvas') {
      st.hoverSource = 'none';
      st.hoveredLayer = null;
      callbacksRef.current.onHoverLayerChange(null);
    }
    if (!dragging) domEl.style.cursor = 'grab';
  };

  const onPointerUp = (e: PointerEvent) => {
    const wasClick = dragging && !movedDuringDrag;
    dragging = false;
    const st = stateRef.current;
    domEl.style.cursor = st.hoveredLayer || st.layout === 'fan' ? 'pointer' : 'grab';
    if (wasClick) {
      if (st.layout === 'fan' && st.exportStep === 0) {
        const rect = domEl.getBoundingClientRect();
        const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
        callbacksRef.current.onBookFlipClick(relX >= 0.5);
        return;
      }
      callbacksRef.current.onTogglePinLayer(st.hoveredLayer);
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    orbitRef.current.targetDistance = Math.max(
      4.4,
      Math.min(13.5, orbitRef.current.targetDistance + e.deltaY * 0.004)
    );
  };

  const onResize = () => {
    if (!container) return;
    camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  };

  domEl.addEventListener('pointerdown', onPointerDown);
  domEl.addEventListener('pointermove', onCanvasPointerMove);
  domEl.addEventListener('pointerleave', onCanvasPointerLeave);
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  domEl.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('resize', onResize);

  return {
    isDragging: () => dragging,
    detach: () => {
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onCanvasPointerMove);
      domEl.removeEventListener('pointerleave', onCanvasPointerLeave);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
    },
  };
}
