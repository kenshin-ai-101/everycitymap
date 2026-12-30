/**
 * [INPUT]: 依赖 three、./deconstructLayout（尺寸/画册常量/沙盘偏移）、./deconstructStageAssets（晶块/穹顶/画册扉页/地形底座）、./deconstructSlab（纸质沙盘道具）、./demHeightmap 与 ./types
 * [OUTPUT]: 对外提供 StageEffectPropsRig 类型与 createStageEffectProps（装配全部 3D 展示舞台道具、动态更新与资源释放）
 * [POS]: lib 的 3D 剖面舞台道具装配层，由 deconstructEffects 再导出并被 sceneSetup 挂载到主场景
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import * as THREE from 'three';
import {
  BOOK_PAGE_SCALE,
  BOOK_PIVOT_Y,
  BOOK_TILT_RX,
  getDioramaBaseOffsetY,
  PLATE_H,
  PLATE_W,
} from './deconstructLayout';
import {
  buildDioramaPlinthGeometry,
  createArtBookEndpaperTexture,
  createCrystalBlockProps,
  createOrbitalDomeGroup,
  createPageEdgeTexture,
  type StageDisposable,
} from './deconstructStageAssets';
import {
  createSlabStageProps,
  getSlabReliefAmp,
  SLAB_TOP_Y,
  type SlabStageProps,
} from './deconstructSlab';
import type { DemHeightmapData } from './demHeightmap';
import type { DeconstructLayout, PlateMaskShape } from './types';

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

export function createStageEffectProps(
  layerCount: number,
  isDarkTheme: boolean,
  accentHex: string
): StageEffectPropsRig {
  const root = new THREE.Group();
  const disposables: StageDisposable[] = [];
  const accentColor = new THREE.Color(accentHex || (isDarkTheme ? '#38bdf8' : '#2563eb'));

  /* ------------------------------------------------------------------------
   * 1. CRYSTAL ACRYLIC BLOCK
   * ------------------------------------------------------------------------ */
  const { crystalGroup, crystalBox, crystalEdges, crystalGlassMat } = createCrystalBlockProps(
    isDarkTheme,
    disposables
  );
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
  const baseTopMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0xf1efe9 : 0xfaf8f4,
  });
  const baseFrontMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0xe3dfd6 : 0xf0ede6,
  });
  const baseLeftMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0xdcd8cf : 0xeae6de,
  });
  const baseRightMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0xd2cec4 : 0xe2ddd4,
  });
  const baseBackMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0xcac5bb : 0xdbd6cc,
  });
  const baseBottomMat = new THREE.MeshBasicMaterial({
    color: isDarkTheme ? 0xbfb9ae : 0xd4cec3,
  });
  const baseTrimMat = new THREE.LineBasicMaterial({
    color: isDarkTheme ? 0xa8a29e : 0xc4bbb0,
    transparent: true,
    opacity: isDarkTheme ? 0.50 : 0.62,
  });
  disposables.push(
    plinthMat,
    baseTopMat,
    baseFrontMat,
    baseLeftMat,
    baseRightMat,
    baseBackMat,
    baseBottomMat,
    baseTrimMat
  );

  const rectBaseGeom = new THREE.BoxGeometry(PLATE_W * 1.015, 0.13, PLATE_H * 1.015);
  const rectBaseEdgesGeom = new THREE.EdgesGeometry(rectBaseGeom);
  const cylBaseGeom = new THREE.CylinderGeometry(PLATE_H * 0.49, PLATE_H * 0.49, 0.13, 72);
  disposables.push(rectBaseGeom, rectBaseEdgesGeom, cylBaseGeom);

  const rectBaseMesh = new THREE.Mesh(rectBaseGeom, [
    baseRightMat,
    baseLeftMat,
    baseTopMat,
    baseBottomMat,
    baseFrontMat,
    baseBackMat,
  ]);
  rectBaseMesh.position.set(0, -0.34 - 0.065, 0);
  rectBaseMesh.renderOrder = -2;
  rectBaseMesh.add(new THREE.LineSegments(rectBaseEdgesGeom, baseTrimMat));

  const cylBaseMesh = new THREE.Mesh(cylBaseGeom, [baseLeftMat, baseTopMat, baseBottomMat]);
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
  const domeGroup = createOrbitalDomeGroup(isDarkTheme, disposables);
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
