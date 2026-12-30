/**
 * [INPUT]: 依赖 react、three、@/lib/deconstructEffects、@/lib/demHeightmap、@/lib/sectionGeometry，依赖同目录 plateTextures、scenePose、sceneSetup 与 types
 * [OUTPUT]: 对外提供 useDeconstructScene Hook，管理 3D WebGL 舞台生命周期、轨道交互、DEM/生长膜/图板纹理同步并暴露渲染与相机句柄
 * [POS]: components/deconstruct 的 Three.js 场景宿主 Hook，由 DeconstructView 挂载并委托 sceneSetup 与 scenePose 完成装配与姿态驱动
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  DEM_COLS,
  DEM_ROWS,
  getDioramaAmplitude,
  getLayoutCameraPreset,
  getSpreadCameraExtra,
  type StageEffectPropsRig,
} from '@/lib/deconstructEffects';
import {
  createFallbackHeightmap,
  sampleElevationHeightmap,
  type DemHeightmapData,
} from '@/lib/demHeightmap';
import type { GrowthFilm } from '@/lib/growthFilm';
import type { HistoricalStoryPin } from '@/lib/historicalPlaces';
import { stackCameraDistance } from '@/lib/sectionGeometry';
import type {
  BBox,
  CutawayStyle,
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  PlateMaskShape,
} from '@/lib/types';
import {
  createFocusBackingCanvas,
  createMaskedFilmCanvas,
  createMaskedPlateCanvases,
} from './plateTextures';
import { createScenePoseController } from './scenePose';
import { buildDeconstructStage } from './sceneSetup';
import type {
  CameraOrbitState,
  DeconstructSceneControls,
  FramePoserFn,
  ProjectedLabel,
  ProjectedStoryPin,
  SceneMutableRefs,
} from './types';

export interface UseDeconstructSceneOptions {
  plates: DeconstructPlate[];
  cityName: string;
  coordinatesFormatted: string;
  lat: number;
  lng: number;
  isDarkUi: boolean;
  accentColor: string;
  layout: DeconstructLayout;
  cutawayStyle: CutawayStyle;
  lightboxLit: boolean;
  lightboxBrightness: number;
  bookPageIdx: number;
  bookAutoFlip: boolean;
  growthPlaying: boolean;
  mask: PlateMaskShape;
  spinning: boolean;
  spread: number;
  visibleLayers: Record<DeconstructLayerId, boolean>;
  focusedLayer: DeconstructLayerId | null;
  hoveredLayer: DeconstructLayerId | null;
  exportStep: 0 | 1 | 2;
  frameTool: 'rotate' | 'move';
  filmOn: boolean;
  filmPlaying: boolean;
  growthFilm: GrowthFilm | null;
  storyPins?: HistoricalStoryPin[];
  onWebglFallbackToUnfold: () => void;
  onHoverLayerChange: (id: DeconstructLayerId | null) => void;
  onTogglePinLayer: (id: DeconstructLayerId | null) => void;
  onBookFlipClick: (forward: boolean) => void;
  onZoomPercentChange: (pct: number) => void;
  onFilmTimelineSync: (film: GrowthFilm, progress: number) => void;
}

export function useDeconstructScene(opts: UseDeconstructSceneOptions) {
  const {
    plates,
    cityName,
    coordinatesFormatted,
    lat,
    lng,
    isDarkUi,
    accentColor,
    layout,
    cutawayStyle,
    lightboxLit,
    lightboxBrightness,
    bookPageIdx,
    bookAutoFlip,
    growthPlaying,
    mask,
    spinning,
    spread,
    visibleLayers,
    focusedLayer,
    hoveredLayer,
    exportStep,
    frameTool,
    filmOn,
    filmPlaying,
    growthFilm,
    storyPins = [],
    onWebglFallbackToUnfold,
    onHoverLayerChange,
    onTogglePinLayer,
    onBookFlipClick,
    onZoomPercentChange,
    onFilmTimelineSync,
  } = opts;

  const isUnfold = layout === 'unfold';
  const usesDem = layout === 'diorama' || layout === 'slab';
  const demRegionKey = `${plates[0]?.bbox?.join(',') ?? `${lng},${lat}`}`;

  const [demDataState, setDemDataState] = useState<{
    regionKey: string;
    data: DemHeightmapData;
  } | null>(null);
  const demData = demDataState?.regionKey === demRegionKey ? demDataState.data : null;
  const demLoading = usesDem && !demData;
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);
  const [projectedStoryPins, setProjectedStoryPins] = useState<ProjectedStoryPin[]>([]);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const meshesRef = useRef<Map<DeconstructLayerId, THREE.Mesh>>(new Map());
  const focusBackingRef = useRef<THREE.Mesh | null>(null);
  const propsRigRef = useRef<StageEffectPropsRig | null>(null);
  const slabLabelRef = useRef({ title: cityName, subtitle: coordinatesFormatted });
  const activeAccentRef = useRef(accentColor);
  const poseAndRenderFrameRef = useRef<FramePoserFn | null>(null);
  const setExportViewportRef = useRef<
    ((size: { width: number; height: number } | null) => void) | null
  >(null);

  const callbacksRef = useRef({
    onWebglFallbackToUnfold,
    onHoverLayerChange,
    onTogglePinLayer,
    onBookFlipClick,
    onZoomPercentChange,
    onFilmTimelineSync,
  });

  const orbitRef = useRef<CameraOrbitState>({
    yaw: Math.PI * 0.21,
    pitch: 0.52,
    distance: stackCameraDistance(plates.length),
    lookY: 0.28,
    targetYaw: Math.PI * 0.21,
    targetPitch: 0.52,
    targetDistance: stackCameraDistance(plates.length),
    targetLookY: 0.28,
    panX: 0,
    panY: 0,
    targetPanX: 0,
    targetPanY: 0,
  });

  const stateRef = useRef<SceneMutableRefs>({
    layout,
    cutawayStyle,
    lightboxLit,
    lightboxBrightness,
    bookPageIdx,
    bookAutoFlip,
    bookAutoStartMs: 0,
    growthPlaying,
    growthStartMs: 0,
    demData: null,
    mask,
    spinning,
    spread,
    visibleLayers,
    focusedLayer,
    hoveredLayer,
    exportStep,
    frameTool,
    filmOn,
    filmPlaying,
    growthFilm,
    filmTextures: [],
    filmProgress: 1,
    frameBadge: undefined,
    exportingLock: false,
    hoverSource: 'none',
    storyPins,
  });

  useLayoutEffect(() => {
    activeAccentRef.current = accentColor;
    callbacksRef.current = {
      onWebglFallbackToUnfold,
      onHoverLayerChange,
      onTogglePinLayer,
      onBookFlipClick,
      onZoomPercentChange,
      onFilmTimelineSync,
    };
    const st = stateRef.current;
    st.layout = layout;
    st.cutawayStyle = cutawayStyle;
    st.lightboxLit = lightboxLit;
    st.lightboxBrightness = lightboxBrightness;
    st.bookPageIdx = bookPageIdx;
    st.bookAutoFlip = bookAutoFlip;
    st.growthPlaying = growthPlaying;
    if (demData) st.demData = demData;
    st.mask = mask;
    st.spinning = spinning;
    st.spread = spread;
    st.visibleLayers = visibleLayers;
    st.focusedLayer = focusedLayer;
    st.hoveredLayer = hoveredLayer;
    st.exportStep = exportStep;
    st.frameTool = frameTool;
    st.filmOn = filmOn;
    st.filmPlaying = filmPlaying;
    st.growthFilm = growthFilm;
    st.storyPins = storyPins;
  });

  // 新生长胶片到达时重置时间轴到最新年份（换遮罩保留进度）
  useEffect(() => {
    stateRef.current.filmProgress = 1;
  }, [growthFilm]);

  // 生长胶片帧序列 → 按当前遮罩裁切的 Three.js 纹理（卸载与切换时释放全部 GPU 纹理）
  useEffect(() => {
    const st = stateRef.current;
    const nextTextures = (growthFilm?.frames ?? []).map((frame) => {
      const masked = createMaskedFilmCanvas(frame, mask);
      const tex = new THREE.CanvasTexture(masked);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    });
    st.filmTextures = nextTextures;
    return () => {
      nextTextures.forEach((t) => t.dispose());
      if (st.filmTextures === nextTextures) {
        st.filmTextures = [];
      }
    };
  }, [growthFilm, mask]);

  // 区域切换或卸载时释放上一份区域 DEM 纹理
  useEffect(() => {
    const st = stateRef.current;
    return () => {
      st.demData?.texture.dispose();
      st.demData = null;
    };
  }, [demRegionKey]);

  // 按需采样 30m Mapterhorn DEM（进入地形沙盘或纸质沙盘时触发）
  useEffect(() => {
    if (!usesDem || demData) return;
    let cancelled = false;
    const bbox: BBox = plates[0]?.bbox ?? [
      lng - 0.08,
      lat - 0.06,
      lng + 0.08,
      lat + 0.06,
    ];
    void sampleElevationHeightmap(bbox, DEM_COLS, DEM_ROWS)
      .catch(() => createFallbackHeightmap(DEM_COLS, DEM_ROWS))
      .then((sampled) => {
        if (cancelled) {
          sampled.texture.dispose();
          return;
        }
        setDemDataState({ regionKey: demRegionKey, data: sampled });
        stateRef.current.demData = sampled;
        meshesRef.current.forEach((mesh) => {
          const mat = mesh.material as THREE.ShaderMaterial;
          if (mat.uniforms.uHeightMap) {
            mat.uniforms.uHeightMap.value = sampled.texture;
            mat.needsUpdate = true;
          }
        });
        const amp = getDioramaAmplitude(sampled.suggestedReliefAmplitude);
        propsRigRef.current?.rebuildDioramaPlinth(sampled, amp, stateRef.current.mask);
        propsRigRef.current?.rebuildSlab(sampled, stateRef.current.mask);
      });
    return () => {
      cancelled = true;
    };
  }, [usesDem, demData, demRegionKey, plates, lat, lng]);

  // 遮罩切换时同步重建地形底座与纸质沙盘裙边
  useEffect(() => {
    if (!usesDem || !demData) return;
    const amp = getDioramaAmplitude(demData.suggestedReliefAmplitude);
    propsRigRef.current?.rebuildDioramaPlinth(demData, amp, mask);
    propsRigRef.current?.rebuildSlab(demData, mask);
  }, [usesDem, demData, mask]);

  // 博物馆标签卡承载作品标题与坐标（不随界面语言改变）
  useEffect(() => {
    slabLabelRef.current = { title: cityName, subtitle: coordinatesFormatted };
    propsRigRef.current?.setSlabLabel(cityName, coordinatesFormatted);
  }, [cityName, coordinatesFormatted]);

  // 核心 3D 场景初始化与 RAF 动画循环
  useEffect(() => {
    if (isUnfold) return;
    const container = mountRef.current;
    if (!container) return;

    const stage = buildDeconstructStage({
      container,
      plates,
      isDarkUi,
      accentColor: activeAccentRef.current,
      initialMask: stateRef.current.mask,
      initialDemData: stateRef.current.demData,
      initialLayout: stateRef.current.layout,
      initialSlabLabel: slabLabelRef.current,
    });
    if (!stage) {
      queueMicrotask(() => callbacksRef.current.onWebglFallbackToUnfold());
      return;
    }

    const { handles } = stage;
    const { renderer, scene, camera, meshMap, hitMeshMap, focusBackingMesh, propsRig } = handles;
    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    propsRigRef.current = propsRig;
    focusBackingRef.current = focusBackingMesh;
    meshesRef.current = meshMap;

    const poseController = createScenePoseController({
      handles,
      plates,
      stateRef,
      orbitRef,
    });

    // Pointer orbit + zero-flicker 3D hover raycasting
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

    let exportViewportPrev: { w: number; h: number; pr: number } | null = null;
    setExportViewportRef.current = (size) => {
      if (size) {
        if (!exportViewportPrev) {
          const prev = new THREE.Vector2();
          renderer.getSize(prev);
          exportViewportPrev = { w: prev.x, h: prev.y, pr: renderer.getPixelRatio() };
        }
        renderer.setPixelRatio(1);
        renderer.setSize(size.width, size.height, false);
        camera.aspect = size.width / Math.max(1, size.height);
        camera.updateProjectionMatrix();
      } else if (exportViewportPrev) {
        renderer.setPixelRatio(exportViewportPrev.pr);
        renderer.setSize(exportViewportPrev.w, exportViewportPrev.h);
        camera.aspect = exportViewportPrev.w / Math.max(1, exportViewportPrev.h);
        camera.updateProjectionMatrix();
        exportViewportPrev = null;
      }
    };
    poseAndRenderFrameRef.current = poseController.poseAndRenderFrame;

    let rafId = 0;
    let frameCount = 0;
    const startClockMs = performance.now();
    let lastFrameMs = startClockMs;
    let smoothSpreadCamExtra = getSpreadCameraExtra(
      stateRef.current.layout === 'unfold' ? 'stack' : stateRef.current.layout,
      Math.max(0, Math.min(1, stateRef.current.spread / 100))
    );

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const st = stateRef.current;
      if (st.exportingLock) return;
      frameCount++;

      const curLayout = st.layout;
      if (curLayout === 'unfold') return;
      const focus = st.exportStep === 0 ? st.focusedLayer : null;
      const nowMs = performance.now();
      const dtSec = Math.max(0.004, Math.min(0.06, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      const timeSec = (nowMs - startClockMs) / 1000;

      const orb = orbitRef.current;
      if ((st.spinning || st.growthPlaying) && !dragging && st.exportStep === 0) {
        orb.targetYaw += (st.growthPlaying ? 0.17 : 0.25) * dtSec;
      }
      const camLerp = 1 - Math.exp(-7.5 * dtSec);
      const panLerp = 1 - Math.exp(-9.5 * dtSec);
      orb.yaw += (orb.targetYaw - orb.yaw) * camLerp;
      orb.pitch += (orb.targetPitch - orb.pitch) * camLerp;
      orb.distance += (orb.targetDistance - orb.distance) * camLerp;
      orb.lookY += (orb.targetLookY - orb.lookY) * camLerp;
      orb.panX += (orb.targetPanX - orb.panX) * panLerp;
      orb.panY += (orb.targetPanY - orb.panY) * panLerp;

      const curSpreadRatio = Math.max(0, Math.min(1, st.spread / 100));
      const targetSpreadExtra = getSpreadCameraExtra(curLayout, curSpreadRatio);
      smoothSpreadCamExtra += (targetSpreadExtra - smoothSpreadCamExtra) * camLerp;

      poseController.applyCameraFromOrbit(
        orb.yaw,
        orb.pitch,
        orb.distance + smoothSpreadCamExtra,
        orb.lookY,
        orb.panX,
        orb.panY
      );

      if (frameCount % 8 === 0 && st.exportStep === 1) {
        const baseD = getLayoutCameraPreset(curLayout, plates.length).distance;
        callbacksRef.current.onZoomPercentChange(
          Math.round((baseD / Math.max(3.5, orb.distance)) * 100)
        );
      }

      let growthCycleT: number | null = null;
      if (st.growthPlaying && st.exportStep === 0) {
        growthCycleT = ((performance.now() - st.growthStartMs) / 5500) % 1;
      } else if (
        st.filmPlaying &&
        st.filmOn &&
        st.growthFilm &&
        (curLayout === 'slab' || curLayout === 'diorama') &&
        st.exportStep === 0
      ) {
        st.filmProgress = (st.filmProgress + dtSec / 7.0) % 1;
        if (frameCount % 3 === 0) {
          callbacksRef.current.onFilmTimelineSync(st.growthFilm, st.filmProgress);
        }
      }

      poseController.applyScenePose({
        curLayout,
        spreadRatio: curSpreadRatio,
        cutStyle: st.cutawayStyle,
        focus,
        growthCycleT,
        timeSec,
        dtSec,
        snap: false,
      });

      renderer.render(scene, camera);

      if (frameCount % 2 === 0 && container) {
        setProjectedLabels(
          poseController.projectLayerCallouts(curLayout, container.clientWidth, container.clientHeight)
        );
        setProjectedStoryPins(
          st.storyPins.length > 0
            ? poseController.projectStoryPins(
                st.storyPins,
                curLayout,
                container.clientWidth,
                container.clientHeight
              )
            : []
        );
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      poseAndRenderFrameRef.current = null;
      setExportViewportRef.current = null;
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onCanvasPointerMove);
      domEl.removeEventListener('pointerleave', onCanvasPointerLeave);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      stage.dispose();
      propsRigRef.current = null;
      focusBackingRef.current = null;
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
    };
  }, [isUnfold, plates, isDarkUi]);

  // 图板清晰 + 光学散焦纹理与磨砂底衬同步
  useEffect(() => {
    if (isUnfold) return;
    let cancelled = false;

    const backing = focusBackingRef.current;
    if (backing) {
      const bMat = backing.material as THREE.MeshBasicMaterial;
      const nextBackingTex = new THREE.CanvasTexture(createFocusBackingCanvas(mask, isDarkUi));
      nextBackingTex.colorSpace = THREE.SRGBColorSpace;
      bMat.map?.dispose();
      bMat.map = nextBackingTex;
      bMat.needsUpdate = true;
    }

    (async () => {
      const maxAniso = Math.min(16, rendererRef.current?.capabilities.getMaxAnisotropy() ?? 8);
      for (const plate of plates) {
        const { sharpCanvas, blurCanvas } = await createMaskedPlateCanvases(
          plate.dataUrl,
          mask,
          plate.opaque,
          isDarkUi
        );
        if (cancelled) return;
        const mesh = meshesRef.current.get(plate.id);
        if (!mesh) continue;

        const sharpTex = new THREE.CanvasTexture(sharpCanvas);
        sharpTex.colorSpace = THREE.SRGBColorSpace;
        sharpTex.generateMipmaps = true;
        sharpTex.minFilter = THREE.LinearMipmapLinearFilter;
        sharpTex.magFilter = THREE.LinearFilter;
        sharpTex.anisotropy = maxAniso;
        sharpTex.needsUpdate = true;

        const blurTex = new THREE.CanvasTexture(blurCanvas);
        blurTex.colorSpace = THREE.SRGBColorSpace;
        blurTex.minFilter = THREE.LinearFilter;
        blurTex.magFilter = THREE.LinearFilter;
        blurTex.needsUpdate = true;

        const mat = mesh.material as THREE.ShaderMaterial;
        const prevSharp = mat.uniforms.uSharpMap.value as THREE.Texture | null;
        const prevBlur = mat.uniforms.uBlurMap.value as THREE.Texture | null;
        const prevSharpW = (prevSharp?.image as { width?: number } | undefined)?.width ?? 0;
        const prevBlurW = (prevBlur?.image as { width?: number } | undefined)?.width ?? 0;
        if (prevSharp && prevSharpW > 1) prevSharp.dispose();
        if (prevBlur && prevBlurW > 1) prevBlur.dispose();
        mat.uniforms.uSharpMap.value = sharpTex;
        mat.uniforms.uBlurMap.value = blurTex;
        mat.needsUpdate = true;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [plates, mask, isUnfold, isDarkUi]);

  // 切换剖面轴导致层数变化时，更新当前布局的相机预设距离
  useEffect(() => {
    if (stateRef.current.layout === 'unfold') return;
    orbitRef.current.targetDistance = getLayoutCameraPreset(
      stateRef.current.layout,
      plates.length
    ).distance;
  }, [plates.length]);

  const controls = useMemo<DeconstructSceneControls>(
    () => ({
      applyOrbitPreset: (nextLayout, plateCount) => {
        const preset = getLayoutCameraPreset(nextLayout, plateCount);
        const orb = orbitRef.current;
        orb.targetYaw = preset.yaw;
        orb.targetPitch = preset.pitch;
        orb.targetDistance = preset.distance;
        orb.targetLookY = preset.lookY;
        orb.targetPanX = 0;
        orb.targetPanY = 0;
      },
      zoomCamera: (delta) => {
        orbitRef.current.targetDistance = Math.max(
          4.4,
          Math.min(13.5, orbitRef.current.targetDistance + delta)
        );
      },
      setHoverPill: (id) => {
        stateRef.current.hoverSource = 'pill';
        stateRef.current.hoveredLayer = id;
      },
      clearHoverPill: () => {
        if (stateRef.current.hoverSource !== 'pill') return false;
        stateRef.current.hoverSource = 'none';
        stateRef.current.hoveredLayer = null;
        return true;
      },
      resetHoverSource: () => {
        stateRef.current.hoverSource = 'none';
      },
      markGrowthStarted: () => {
        stateRef.current.growthStartMs = performance.now();
      },
      markBookAutoStarted: () => {
        stateRef.current.bookAutoStartMs = performance.now();
      },
      setFilmProgress: (next) => {
        stateRef.current.filmProgress = next;
      },
      setExportingLock: (locked) => {
        stateRef.current.exportingLock = locked;
      },
      getFrameBadge: () => stateRef.current.frameBadge,
      getFramePoser: () => poseAndRenderFrameRef.current,
      setExportViewport: (size) => setExportViewportRef.current?.(size),
      getMountHeight: () => mountRef.current?.clientHeight ?? 0,
      getRenderBundle: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        return { renderer, scene, camera, meshes: meshesRef.current };
      },
      captureCanvasSnapshot: (bgInner, bgOuter, renderFirst = false) => {
        const r = rendererRef.current;
        const sc = sceneRef.current;
        const cam = cameraRef.current;
        if (!r || !sc || !cam) return null;
        if (renderFirst) r.render(sc, cam);
        const src = r.domElement;
        const out = document.createElement('canvas');
        out.width = src.width;
        out.height = src.height;
        const ctx = out.getContext('2d')!;
        const bg = ctx.createRadialGradient(
          out.width * 0.5,
          out.height * (renderFirst ? 0.46 : 0.48),
          20,
          out.width * 0.5,
          out.height * 0.5,
          (renderFirst ? Math.max(out.width, out.height) : out.width) * 0.72
        );
        bg.addColorStop(0, bgInner);
        bg.addColorStop(1, bgOuter);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(src, 0, 0);
        return out;
      },
    }),
    []
  );

  return {
    mountRef,
    controls,
    demData,
    demLoading,
    projectedLabels,
    projectedStoryPins,
  };
}
