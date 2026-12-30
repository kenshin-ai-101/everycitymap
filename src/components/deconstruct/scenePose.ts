/**
 * [INPUT]: 依赖 three、@/lib/deconstructEffects、@/lib/deconstructSlab、@/lib/flightPath、@/lib/sectionGeometry 与 ./types
 * [OUTPUT]: 对外提供 createScenePoseController（封装 applyScenePose、applyCameraFromOrbit、poseAndRenderFrame 与 projectLayerCallouts）
 * [POS]: components/deconstruct 的纯 Three.js 场景姿态与运镜编排引擎，与 React 生命周期解耦，被 useDeconstructScene 驱动
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as THREE from 'three';
import {
  BOOK_PAGE_SCALE,
  BOOK_PIVOT_Y,
  BOOK_TILT_RX,
  PLATE_H,
  PLATE_W,
  computePlateRestTransform,
  getDioramaAmplitude,
  getDioramaBaseOffsetY,
  getSpreadCameraExtra,
} from '@/lib/deconstructEffects';
import { getSlabReliefAmp } from '@/lib/deconstructSlab';
import { buildFlightPath, sampleFlightPath, type FlightSample } from '@/lib/flightPath';
import { projectGeoToPlateLocal, type HistoricalStoryPin } from '@/lib/historicalPlaces';
import { sectionCenter } from '@/lib/sectionGeometry';
import type {
  CutawayStyle,
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  ReelChoreography,
} from '@/lib/types';
import type {
  CameraOrbitState,
  ProjectedLabel,
  ProjectedStoryPin,
  SceneMutableRefs,
  SceneRenderHandles,
} from './types';

export interface ScenePoseStep {
  curLayout: Exclude<DeconstructLayout, 'unfold'>;
  spreadRatio: number;
  cutStyle: CutawayStyle;
  focus: DeconstructLayerId | null;
  growthCycleT: number | null;
  timeSec: number;
  dtSec: number;
  snap: boolean;
}

export interface ScenePoseController {
  applyCameraFromOrbit: (
    yaw: number,
    pitch: number,
    distance: number,
    lookY: number,
    panX: number,
    panY: number
  ) => void;
  applyScenePose: (pose: ScenePoseStep) => void;
  poseAndRenderFrame: (
    t: number,
    choreography: ReelChoreography
  ) => HTMLCanvasElement | null;
  projectLayerCallouts: (
    curLayout: Exclude<DeconstructLayout, 'unfold'>,
    cw: number,
    ch: number
  ) => ProjectedLabel[];
  projectStoryPins: (
    pins: HistoricalStoryPin[],
    curLayout: Exclude<DeconstructLayout, 'unfold'>,
    cw: number,
    ch: number
  ) => ProjectedStoryPin[];
}

export function createScenePoseController(opts: {
  handles: SceneRenderHandles;
  plates: DeconstructPlate[];
  stateRef: { current: SceneMutableRefs };
  orbitRef: { current: CameraOrbitState };
}): ScenePoseController {
  const { handles, plates, stateRef, orbitRef } = opts;
  const {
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
  } = handles;

  const tempVec = new THREE.Vector3();
  const xAxisVec = new THREE.Vector3(1, 0, 0);
  const bookTurnProg = new Float32Array(plates.length);
  const bookTurnVel = new Float32Array(plates.length);
  let smoothLightPower = stateRef.current.lightboxLit ? 1.0 : 0.0;
  let cachedFlightKey = '';
  let cachedFlightPath: FlightSample[] = [];

  const updateGrowthFilm = (
    curLayout: Exclude<DeconstructLayout, 'unfold'>,
    spreadRatio: number,
    reliefBaseAmp: number
  ) => {
    const st = stateRef.current;
    const textures = st.filmTextures;
    const film = st.growthFilm;
    const show =
      Boolean(film) &&
      textures.length > 1 &&
      st.filmOn &&
      (curLayout === 'slab' || curLayout === 'diorama');
    filmMesh.visible = show;
    if (!show || !film) {
      st.frameBadge = undefined;
      return;
    }

    const topRest = computePlateRestTransform({
      layout: curLayout,
      idx: plates.length - 1,
      total: plates.length,
      spreadRatio,
      reliefBaseAmp,
    });
    filmMesh.position.set(topRest.x, topRest.y + 0.006, topRest.z);
    filmMesh.rotation.set(topRest.rx, topRest.ry, topRest.rz);
    filmMesh.scale.set(topRest.scale, topRest.scale, 1);

    const topPlate = meshMap.get(plates[plates.length - 1].id);
    const topMat = topPlate?.material as THREE.ShaderMaterial | undefined;
    filmMat.uniforms.uReliefAmp.value = topRest.reliefAmp;
    if (topMat) {
      filmMat.uniforms.uHeightMap.value = topMat.uniforms.uHeightMap.value;
    }

    const p = Math.max(0, Math.min(1, st.filmProgress)) * (textures.length - 1);
    const i = Math.min(textures.length - 2, Math.floor(p));
    const mix = p - i;
    filmMat.uniforms.uSharpMap.value = textures[i];
    filmMat.uniforms.uBlurMap.value = textures[i + 1];
    filmMat.uniforms.uBlurAmount.value = mix;
    filmMat.uniforms.uOpacity.value = 1;
    filmMat.uniforms.uDesaturate.value = 0;
    filmMat.uniforms.uCutMode.value = 0;
    filmMat.uniforms.uCutThreshold.value = 1.5;
    filmMat.uniforms.uBookMode.value = 0;
    filmMat.uniforms.uDomeCurvature.value = 0;
    filmMat.uniforms.uLightboxGlow.value = 0;

    const y0 = film.years[i];
    const y1 = film.years[i + 1];
    st.frameBadge = String(Math.round(y0 + (y1 - y0) * mix));
  };

  const applyCameraFromOrbit = (
    yaw: number,
    pitch: number,
    distance: number,
    lookY: number,
    panX: number,
    panY: number
  ) => {
    const rHoriz = Math.cos(pitch) * distance;
    camera.position.set(
      Math.sin(yaw) * rHoriz,
      Math.sin(pitch) * distance,
      Math.cos(yaw) * rHoriz
    );
    const camRight = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const lookTarget = new THREE.Vector3(
      camRight.x * panX,
      lookY + panY,
      camRight.z * panX
    );
    camera.position.x += camRight.x * panX;
    camera.position.y += panY;
    camera.position.z += camRight.z * panX;
    camera.lookAt(lookTarget);
  };

  const applyScenePose = (pose: ScenePoseStep) => {
    const { curLayout, spreadRatio, cutStyle, focus, growthCycleT, timeSec, dtSec, snap } = pose;
    const st = stateRef.current;
    const curMask = st.mask;
    const visMap = st.visibleLayers;
    const lerpFactor = snap ? 1.0 : 1 - Math.exp(-12.5 * dtSec);
    const cutModeVal =
      curLayout !== 'cutaway'
        ? 0
        : cutStyle === 'radial'
          ? 2
          : cutStyle === 'step'
            ? 3
            : 1;
    const reliefBaseAmp = st.demData?.suggestedReliefAmplitude ?? 0.24;

    const targetLightPower =
      curLayout === 'lightbox' ? (st.lightboxLit ? st.lightboxBrightness : 0.0) : 1.0;
    const lightSpeed = targetLightPower > smoothLightPower ? 5.6 : 4.4;
    smoothLightPower = snap
      ? targetLightPower
      : smoothLightPower +
        (targetLightPower - smoothLightPower) * (1 - Math.exp(-lightSpeed * dtSec));

    let activeBookIdx = st.bookPageIdx;
    if (curLayout === 'fan') {
      if (st.hoveredLayer) {
        const hIdx = plates.findIndex((p) => p.id === st.hoveredLayer);
        if (hIdx >= 0) activeBookIdx = hIdx;
      } else if (st.bookAutoFlip && st.exportStep === 0) {
        const step = Math.floor(((performance.now() - st.bookAutoStartMs) / 1350) % plates.length);
        activeBookIdx = plates.length - 1 - step;
      }
    }

    if (curLayout === 'fan') {
      const totalP = Math.max(1, plates.length);
      const maxIdx = Math.max(1, plates.length - 1);
      for (let i = 0; i < plates.length; i++) {
        const fanStep = spreadRatio * 0.24;
        const targetP =
          i > activeBookIdx
            ? 1.0 - ((maxIdx - i) / maxIdx) * fanStep
            : (i / maxIdx) * fanStep;
        const prevP = bookTurnProg[i];
        if (snap) {
          bookTurnProg[i] = targetP;
          bookTurnVel[i] = 0;
        } else {
          const cascadeSpeed =
            targetP > prevP
              ? 4.2 + (i / totalP) * 4.8
              : 4.2 + (1 - i / totalP) * 4.8;
          const alpha = 1 - Math.exp(-cascadeSpeed * dtSec);
          const nextP = prevP + (targetP - prevP) * alpha;
          const rawVel = dtSec > 0.001 ? (nextP - prevP) / dtSec : 0;
          bookTurnProg[i] = nextP;
          bookTurnVel[i] += (rawVel - bookTurnVel[i]) * (1 - Math.exp(-14 * dtSec));
        }
      }
    } else {
      for (let i = 0; i < plates.length; i++) {
        bookTurnProg[i] = 0;
        bookTurnVel[i] = 0;
      }
    }

    groundShadow.visible =
      curLayout === 'stack' ||
      curLayout === 'cutaway' ||
      curLayout === 'crystal' ||
      curLayout === 'helix' ||
      curLayout === 'diorama' ||
      curLayout === 'dome';
    groundShadow.position.y =
      curLayout === 'diorama'
        ? group.position.y + getDioramaBaseOffsetY(spreadRatio) - 0.50
        : -0.68;

    let focusedPlateRef: DeconstructPlate | null = null;
    let focusedMeshRef: THREE.Mesh | null = null;
    const platePositions: Array<{
      x: number;
      y: number;
      z: number;
      scale: number;
      visible: boolean;
    }> = [];

    plates.forEach((plate, idx) => {
      const mesh = meshMap.get(plate.id);
      const sMesh = shadowMap.get(plate.id);
      const hMesh = hitMeshMap.get(plate.id);
      if (!mesh || !sMesh || !hMesh) {
        platePositions.push({ x: 0, y: 0, z: 0, scale: 1, visible: false });
        return;
      }
      const isVis = visMap[plate.id];
      mesh.visible = isVis;
      const allowPlateShadow =
        isVis &&
        curMask !== 'organic' &&
        curLayout !== 'diorama' &&
        curLayout !== 'slab' &&
        curLayout !== 'dome' &&
        curLayout !== 'fan' &&
        curLayout !== 'cutaway';
      sMesh.visible = allowPlateShadow;
      hMesh.visible = false;
      if (!isVis) {
        platePositions.push({ x: 0, y: 0, z: 0, scale: 1, visible: false });
        return;
      }

      const rest = computePlateRestTransform({
        layout: curLayout,
        idx,
        total: plates.length,
        spreadRatio,
        reliefBaseAmp,
      });

      const wantHitGeom = curLayout === 'fan' ? fanHitPlaneGeom : hitPlaneGeom;
      if (hMesh.geometry !== wantHitGeom) hMesh.geometry = wantHitGeom;
      hMesh.position.set(rest.x, rest.y, rest.z);
      hMesh.rotation.set(rest.rx, rest.ry, rest.rz);
      hMesh.scale.set(rest.scale, rest.scale, 1);

      const isBookMode = curLayout === 'fan';
      const isFocused = !isBookMode && focus === plate.id;
      const isDimmed = !isBookMode && Boolean(focus) && !isFocused;

      let growthEase = 1.0;
      let growthDropY = 0;
      if (growthCycleT !== null) {
        const delay = (idx / Math.max(1, plates.length)) * 0.56;
        const dur = 0.24;
        const raw = Math.max(0, Math.min(1, (growthCycleT - delay) / dur));
        growthEase = 1 - Math.pow(1 - raw, 3);
        growthDropY = (1 - growthEase) * -0.58;
      }

      let targetX = rest.x;
      let targetY = rest.y + growthDropY;
      let targetZ = rest.z;
      let targetScale = rest.scale * (0.76 + 0.24 * growthEase);

      if (isFocused) {
        focusedPlateRef = plate;
        focusedMeshRef = mesh;
        if (curLayout === 'cascade' || curLayout === 'blueprint') {
          targetX = rest.x * 0.35;
          targetY = Math.max(0.92, rest.y + 0.42);
          targetZ = rest.z * 0.35;
          targetScale = 0.96;
        } else if (curLayout === 'lightbox') {
          targetZ = 0.85;
          targetScale = 0.95;
        } else {
          const topY = computePlateRestTransform({
            layout: curLayout,
            idx: plates.length - 1,
            total: plates.length,
            spreadRatio,
            reliefBaseAmp,
          }).y;
          targetY = Math.max(0.86, topY + 0.32);
          targetScale = rest.scale * 1.07;
        }
      } else if (isDimmed) {
        targetY = rest.y - (0.08 + spreadRatio * 0.06);
        targetScale = rest.scale * 0.965;
      }

      mesh.position.x += (targetX - mesh.position.x) * lerpFactor;
      mesh.position.y += (targetY - mesh.position.y) * lerpFactor;
      mesh.position.z += (targetZ - mesh.position.z) * lerpFactor;
      mesh.rotation.x += (rest.rx - mesh.rotation.x) * lerpFactor;
      mesh.rotation.y += (rest.ry - mesh.rotation.y) * lerpFactor;
      mesh.rotation.z += (rest.rz - mesh.rotation.z) * lerpFactor;
      const s = mesh.scale.x + (targetScale - mesh.scale.x) * lerpFactor;
      mesh.scale.set(s, s, 1);

      platePositions.push({
        x: mesh.position.x,
        y: mesh.position.y,
        z: mesh.position.z,
        scale: s,
        visible: true,
      });

      const mat = mesh.material as THREE.ShaderMaterial;
      mesh.renderOrder = isBookMode ? 10 + idx : isFocused ? 100 : idx * 2 + 1;
      mat.depthTest = isBookMode ? true : !isFocused;
      mat.depthWrite = isBookMode
        ? true
        : !focus &&
          plate.opaque &&
          curLayout !== 'cutaway' &&
          curLayout !== 'crystal' &&
          growthEase > 0.96;

      const targetBlur = isDimmed ? 1.0 : 0.0;
      const targetOpacity = (isDimmed ? 0.28 : 1.0) * growthEase;
      const targetDesat = isDimmed ? 0.38 : 0.0;
      mat.uniforms.uBlurAmount.value +=
        (targetBlur - mat.uniforms.uBlurAmount.value) * (snap ? 1 : 0.15);
      mat.uniforms.uOpacity.value +=
        (targetOpacity - mat.uniforms.uOpacity.value) * (snap ? 1 : 0.18);
      mat.uniforms.uDesaturate.value +=
        (targetDesat - mat.uniforms.uDesaturate.value) * (snap ? 1 : 0.15);

      mat.uniforms.uCutMode.value = cutModeVal;
      const targetCut = isFocused ? 1.5 : rest.cutThreshold;
      mat.uniforms.uCutThreshold.value +=
        (targetCut - mat.uniforms.uCutThreshold.value) * lerpFactor;
      mat.uniforms.uReliefAmp.value +=
        (rest.reliefAmp - mat.uniforms.uReliefAmp.value) * lerpFactor;
      mat.uniforms.uDomeCurvature.value +=
        (rest.domeCurvature - mat.uniforms.uDomeCurvature.value) * lerpFactor;
      mat.uniforms.uBookMode.value +=
        (rest.bookMode - mat.uniforms.uBookMode.value) * lerpFactor;

      if (isBookMode) {
        const p = bookTurnProg[idx];
        const zRight = idx * 0.011;
        const zLeft = (plates.length - 1 - idx) * 0.011;
        const smoothT = p * p * (3 - 2 * p);
        const spreadStackBoost = 0.65 + spreadRatio * 3.4;
        mat.uniforms.uTurnProgress.value = p;
        mat.uniforms.uTurnVelocity.value = bookTurnVel[idx];
        mat.uniforms.uPageStackZ.value =
          (zRight * (1 - smoothT) + zLeft * smoothT) * spreadStackBoost;

        let overheadArc = 0;
        if (p < 0.12) {
          for (let k = idx + 1; k < plates.length; k++) {
            const pk = bookTurnProg[k];
            if (pk > 0.04 && pk < 0.96) {
              overheadArc = Math.max(overheadArc, Math.sin(pk * Math.PI));
            }
          }
        }
        mat.uniforms.uPageCastShadow.value = overheadArc;
      } else {
        mat.uniforms.uTurnProgress.value = 0;
        mat.uniforms.uTurnVelocity.value = 0;
        mat.uniforms.uPageStackZ.value = 0;
        mat.uniforms.uPageCastShadow.value = 0;
      }

      mat.uniforms.uLightboxGlow.value +=
        (rest.lightboxGlow - mat.uniforms.uLightboxGlow.value) * lerpFactor;
      mat.uniforms.uLightPower.value = smoothLightPower;

      sMesh.position.set(
        mesh.position.x,
        mesh.position.y - (curLayout === 'lightbox' ? 0 : isFocused ? 0.07 : 0.04),
        mesh.position.z - (curLayout === 'lightbox' ? 0.04 : 0)
      );
      sMesh.rotation.copy(mesh.rotation);
      sMesh.scale.set(s, s, 1);
      sMesh.renderOrder = isFocused ? 98 : idx * 2;
      const sMat = sMesh.material as THREE.MeshBasicMaterial;
      sMat.depthTest = !isFocused;
      const targetShadowOp =
        (isFocused
          ? 0.44
          : isDimmed
            ? 0.05
            : curLayout === 'cascade' || curLayout === 'lightbox'
              ? 0.52
              : idx === 0
                ? 0.72
                : 0.14) * growthEase;
      sMat.opacity += (targetShadowOp - sMat.opacity) * lerpFactor;
    });

    const bMat = focusBackingMesh.material as THREE.MeshBasicMaterial;
    const wantBacking =
      focusedMeshRef !== null &&
      focusedPlateRef !== null &&
      !(focusedPlateRef as DeconstructPlate).opaque &&
      curLayout !== 'diorama' &&
      curLayout !== 'slab' &&
      curLayout !== 'dome' &&
      curLayout !== 'fan';
    if (focusedMeshRef && curLayout !== 'fan') {
      const fm = focusedMeshRef as THREE.Mesh;
      focusBackingMesh.position.set(
        fm.position.x,
        fm.position.y - (curLayout === 'lightbox' ? 0 : 0.012),
        fm.position.z - (curLayout === 'lightbox' ? 0.012 : 0)
      );
      focusBackingMesh.rotation.copy(fm.rotation);
      focusBackingMesh.scale.set(fm.scale.x, fm.scale.y, 1);
    }
    const targetBackingOp = wantBacking ? 0.9 : 0;
    bMat.opacity += (targetBackingOp - bMat.opacity) * (snap ? 1 : 0.16);
    focusBackingMesh.visible = bMat.opacity > 0.01;

    if (growthCycleT !== null) {
      st.filmProgress = growthCycleT;
    }
    updateGrowthFilm(curLayout, spreadRatio, reliefBaseAmp);

    propsRig.updateDynamic({
      layout: curLayout,
      spreadRatio,
      timeSec,
      platePositions,
      reliefBaseAmp,
      lightPower: smoothLightPower,
    });
  };

  const poseAndRenderFrame = (t: number, choreography: ReelChoreography) => {
    const st = stateRef.current;
    const curLayout = st.layout;
    if (curLayout === 'unfold') return null;
    const orb = orbitRef.current;
    const baseYaw = orb.yaw;
    const basePitch = orb.pitch;
    const baseDist = orb.distance;
    const baseLookY = orb.lookY;
    const baseSpread = Math.max(0, Math.min(1, st.spread / 100));

    let yaw = baseYaw;
    let pitch = basePitch;
    let distance = baseDist;
    let lookY = baseLookY;
    let spreadRatio = baseSpread;
    let growthT: number | null = null;

    if (choreography === 'flight') {
      const reliefBaseAmp = st.demData?.suggestedReliefAmplitude ?? 0.24;
      const flightKey = `${curLayout}:${baseYaw.toFixed(4)}:${basePitch.toFixed(4)}:${baseDist.toFixed(4)}:${baseLookY.toFixed(4)}:${baseSpread.toFixed(4)}:${reliefBaseAmp.toFixed(4)}:${st.demData ? 'dem' : 'flat'}`;
      if (flightKey !== cachedFlightKey || cachedFlightPath.length === 0) {
        const topRest = computePlateRestTransform({
          layout: curLayout,
          idx: plates.length - 1,
          total: plates.length,
          spreadRatio: baseSpread,
          reliefBaseAmp,
        });
        const reliefAmp =
          curLayout === 'slab'
            ? getSlabReliefAmp(reliefBaseAmp, baseSpread)
            : curLayout === 'diorama'
              ? reliefBaseAmp
              : 0;
        cachedFlightPath = buildFlightPath(
          {
            yaw: baseYaw,
            pitch: basePitch,
            distance: baseDist,
            lookY: baseLookY,
            spreadRatio: baseSpread,
          },
          {
            dem: st.demData,
            amp: reliefAmp,
            surfaceY: group.position.y + topRest.y,
            plateW: PLATE_W,
            plateH: PLATE_H,
          }
        );
        cachedFlightKey = flightKey;
      }
      const s = sampleFlightPath(cachedFlightPath, t);
      yaw = s.yaw;
      pitch = s.pitch;
      distance = s.distance;
      lookY = s.lookY;
      spreadRatio = s.spreadRatio;
    } else if (choreography === 'turntable') {
      yaw = baseYaw + t * Math.PI * 2;
    } else if (choreography === 'breathe') {
      spreadRatio = 0.16 + 0.8 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2));
      yaw = baseYaw + Math.sin(t * Math.PI * 2) * 0.55;
    } else {
      growthT = Math.min(1, t / 0.82);
      yaw = baseYaw + Math.sin(t * Math.PI * 2) * 0.42 + t * 0.65;
    }

    st.filmProgress = Math.max(0, Math.min(1, (t - 0.06) / 0.8));

    const recExtra = getSpreadCameraExtra(curLayout, spreadRatio);
    applyCameraFromOrbit(yaw, pitch, distance + recExtra, lookY, orb.panX, orb.panY);
    applyScenePose({
      curLayout,
      spreadRatio,
      cutStyle: st.cutawayStyle,
      focus: null,
      growthCycleT: growthT,
      timeSec: t * 6.0,
      dtSec: 0.016,
      snap: true,
    });
    renderer.render(scene, camera);
    return renderer.domElement;
  };

  const projectLayerCallouts = (
    curLayout: Exclude<DeconstructLayout, 'unfold'>,
    cw: number,
    ch: number
  ): ProjectedLabel[] => {
    const st = stateRef.current;
    const visMap = st.visibleLayers;
    const curMask = st.mask;
    const nextLabels: ProjectedLabel[] = [];
    for (const plate of plates) {
      const hMesh = hitMeshMap.get(plate.id);
      if (!hMesh || !visMap[plate.id]) continue;
      hMesh.updateMatrixWorld();
      if (curLayout === 'cascade' || curLayout === 'blueprint') {
        tempVec
          .set(-PLATE_W * 0.42 * hMesh.scale.x, -PLATE_H * 0.38 * hMesh.scale.x, 0)
          .applyMatrix4(hMesh.matrixWorld);
      } else if (curLayout === 'lightbox') {
        tempVec
          .set(
            PLATE_W * 0.48 * hMesh.scale.x + 0.18,
            (plates.indexOf(plate) - sectionCenter(plates.length)) * 0.36,
            0
          )
          .applyMatrix4(hMesh.matrixWorld);
      } else if (curLayout === 'fan') {
        const pIdx = plates.indexOf(plate);
        const norm = plates.length > 1 ? pIdx / (plates.length - 1) : 0.5;
        const bookPageW = PLATE_W * BOOK_PAGE_SCALE;
        const bookPageH = PLATE_H * BOOK_PAGE_SCALE;
        tempVec.set(bookPageW + 0.28, (norm - 0.5) * bookPageH * 0.88, 0.04);
        tempVec.applyAxisAngle(xAxisVec, BOOK_TILT_RX);
        tempVec.y += BOOK_PIVOT_Y + group.position.y;
      } else {
        const xEdge =
          curMask === 'circle'
            ? PLATE_H * 0.5 * hMesh.scale.x
            : PLATE_W * 0.5 * hMesh.scale.x;
        tempVec
          .set(xEdge + 0.16, PLATE_H * 0.22 * hMesh.scale.x, 0)
          .applyMatrix4(hMesh.matrixWorld);
      }
      tempVec.project(camera);
      const sx = (tempVec.x * 0.5 + 0.5) * cw;
      const sy = (-tempVec.y * 0.5 + 0.5) * ch;
      nextLabels.push({
        id: plate.id,
        index: plate.index,
        name: plate.name,
        shortName: plate.shortName,
        dotColor: plate.dotColor,
        x: sx,
        y: sy,
        visible:
          tempVec.z < 1 &&
          curLayout !== 'cutaway' &&
          curLayout !== 'slab' &&
          (curLayout !== 'diorama' || st.spread > 15),
      });
    }
    return nextLabels;
  };

  const tipVec = new THREE.Vector3();

  const projectStoryPins = (
    pins: HistoricalStoryPin[],
    curLayout: Exclude<DeconstructLayout, 'unfold'>,
    cw: number,
    ch: number
  ): ProjectedStoryPin[] => {
    if (pins.length === 0 || (curLayout !== 'slab' && curLayout !== 'diorama')) return [];
    const bbox = plates[0]?.bbox;
    if (!bbox) return [];
    const topPlate = plates[plates.length - 1];
    const topMesh = topPlate ? meshMap.get(topPlate.id) : undefined;
    if (!topMesh) return [];

    topMesh.updateMatrixWorld();
    const st = stateRef.current;
    const spreadRatio = Math.max(0, Math.min(1, st.spread / 100));
    const dem = st.demData;
    const reliefAmp = dem
      ? curLayout === 'slab'
        ? getSlabReliefAmp(dem.suggestedReliefAmplitude, spreadRatio)
        : getDioramaAmplitude(dem.suggestedReliefAmplitude)
      : 0;

    const out: ProjectedStoryPin[] = [];
    for (const pin of pins) {
      const local = projectGeoToPlateLocal(pin.lng, pin.lat, bbox, st.mask);
      if (!local) continue;

      let elev = 0;
      if (dem && reliefAmp > 0) {
        const cx = Math.max(0, Math.min(dem.cols - 1, Math.round(local.normU * (dem.cols - 1))));
        const cy = Math.max(0, Math.min(dem.rows - 1, Math.round((1 - local.normV) * (dem.rows - 1))));
        elev = (dem.normalized[cy * dem.cols + cx] ?? 0) * reliefAmp;
      }

      const lx = local.u * PLATE_W;
      const ly = local.v * PLATE_H;
      tempVec.set(lx, ly, elev + 0.03).applyMatrix4(topMesh.matrixWorld);
      tipVec.set(lx, ly, elev + 0.62).applyMatrix4(topMesh.matrixWorld);

      tempVec.project(camera);
      tipVec.project(camera);
      const anchorX = (tempVec.x * 0.5 + 0.5) * cw;
      const anchorY = (-tempVec.y * 0.5 + 0.5) * ch;
      const tipX = (tipVec.x * 0.5 + 0.5) * cw;
      const tipY = (-tipVec.y * 0.5 + 0.5) * ch;
      out.push({
        pin,
        anchorX,
        anchorY,
        tipX,
        tipY,
        visible: tempVec.z < 1 && anchorX > 24 && anchorX < cw - 24 && anchorY > 40 && anchorY < ch - 40,
      });
    }
    return out;
  };

  return {
    applyCameraFromOrbit,
    applyScenePose,
    poseAndRenderFrame,
    projectLayerCallouts,
    projectStoryPins,
  };
}
