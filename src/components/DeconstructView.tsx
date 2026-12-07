'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Crop,
  Download,
  FileArchive,
  Grid2x2,
  Layers,
  Loader2,
  Maximize2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getTheme, THEMES } from '@/lib/themes';
import {
  type DeconstructAreaSpan,
  downloadDeconstructZipPack,
  renderUnfoldedSixSheetPng,
  triggerDataUrlDownload,
} from '@/lib/exportEngine';
import { ThemeSwatch } from './ThemeSwatch';
import type {
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  PlateMaskShape,
  ThemeId,
} from '@/lib/types';

interface DeconstructViewProps {
  citySlug: string;
  cityName: string;
  themeId: ThemeId;
  lat: number;
  lng: number;
  plates: DeconstructPlate[];
  areaSpan: DeconstructAreaSpan;
  reloading?: boolean;
  onChangeTheme?: (nextTheme: ThemeId) => void;
  onChangeAreaSpan?: (nextSpan: DeconstructAreaSpan) => void;
  onClose: () => void;
}

/**
 * Builds both a razor-sharp 2400×1800 HD masked canvas AND a pre-blurred 512×384 optical
 * defocus canvas so Three.js can smoothly transition non-hovered layers into real bokeh blur
 * at 60fps while elevating the hovered layer to the very top in full HD.
 */
async function createMaskedPlateCanvases(
  dataUrl: string,
  mask: PlateMaskShape,
  isBaseOpaque: boolean,
  isDarkTheme: boolean
): Promise<{ sharpCanvas: HTMLCanvasElement; blurCanvas: HTMLCanvasElement }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });

  const w = 2400;
  const h = 1800;
  const sharpCanvas = document.createElement('canvas');
  sharpCanvas.width = w;
  sharpCanvas.height = h;
  const ctx = sharpCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (mask === 'organic') {
    ctx.drawImage(img, 0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.translate(cx, cy);
    ctx.scale(1.16, 0.94);
    const r = h * 0.48;
    const grad = ctx.createRadialGradient(0, 0, r * 0.44, 0, 0, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.62, 'rgba(0,0,0,0.96)');
    grad.addColorStop(0.84, 'rgba(0,0,0,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.restore();
  } else if (mask === 'circle') {
    const cx = w / 2;
    const cy = h / 2;
    const rad = h * 0.475;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.clip();

    if (!isBaseOpaque) {
      ctx.fillStyle = isDarkTheme
        ? 'rgba(255, 255, 255, 0.015)'
        : 'rgba(255, 255, 255, 0.03)';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad - 1, 0, Math.PI * 2);
    ctx.strokeStyle = isDarkTheme
      ? 'rgba(255, 255, 255, 0.22)'
      : 'rgba(20, 30, 48, 0.14)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  } else {
    // Default: 'plate' — crisp 4:3 optical glass sheet with razor-thin bevel border
    const pad = 5;
    const radius = 16;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);
    ctx.clip();

    if (!isBaseOpaque) {
      ctx.fillStyle = isDarkTheme
        ? 'rgba(255, 255, 255, 0.018)'
        : 'rgba(255, 255, 255, 0.035)';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad + 0.5, pad + 0.5, w - pad * 2 - 1, h - pad * 2 - 1, radius);
    ctx.strokeStyle = isDarkTheme
      ? 'rgba(255, 255, 255, 0.20)'
      : 'rgba(18, 28, 45, 0.11)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  // Generate Gaussian-blurred optical defocus companion texture (512×384)
  const bw = 512;
  const bh = 384;
  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = bw;
  blurCanvas.height = bh;
  const bctx = blurCanvas.getContext('2d')!;
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.filter = 'blur(8.5px)';
  bctx.drawImage(sharpCanvas, 0, 0, bw, bh);
  bctx.filter = 'none';

  return { sharpCanvas, blurCanvas };
}

/**
 * Clean frosted architectural glass backing placed directly behind a hovered transparent
 * layer (02–06) as it floats to the top, giving HD contrast over the blurred stack below.
 */
function createFocusBackingCanvas(
  mask: PlateMaskShape,
  isDarkTheme: boolean
): HTMLCanvasElement {
  const w = 1024;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const fillCol = isDarkTheme
    ? 'rgba(13, 19, 29, 0.90)'
    : 'rgba(255, 255, 255, 0.90)';
  const strokeCol = isDarkTheme
    ? 'rgba(255, 255, 255, 0.30)'
    : 'rgba(15, 23, 42, 0.16)';

  if (mask === 'organic') {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(1.16, 0.94);
    const r = h * 0.48;
    const grad = ctx.createRadialGradient(0, 0, r * 0.40, 0, 0, r);
    grad.addColorStop(0, fillCol);
    grad.addColorStop(0.65, isDarkTheme ? 'rgba(13, 19, 29, 0.84)' : 'rgba(255, 255, 255, 0.84)');
    grad.addColorStop(0.86, isDarkTheme ? 'rgba(13, 19, 29, 0.30)' : 'rgba(255, 255, 255, 0.30)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-w, -h, w * 2, h * 2);
    ctx.restore();
    return canvas;
  }

  if (mask === 'circle') {
    const cx = w / 2;
    const cy = h / 2;
    const rad = h * 0.475;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2;
    ctx.stroke();
    return canvas;
  }

  const pad = 2;
  const radius = 8;
  ctx.beginPath();
  ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 2;
  ctx.stroke();
  return canvas;
}

function createPlateShaderMaterial(
  blankTex: THREE.Texture,
  isBaseOpaque: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSharpMap: { value: blankTex },
      uBlurMap: { value: blankTex },
      uBlurAmount: { value: 0 },
      uOpacity: { value: 1 },
      uDesaturate: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uSharpMap;
      uniform sampler2D uBlurMap;
      uniform float uBlurAmount;
      uniform float uOpacity;
      uniform float uDesaturate;
      varying vec2 vUv;
      void main() {
        vec4 sharpCol = texture2D(uSharpMap, vUv);
        vec4 blurCol = texture2D(uBlurMap, vUv);
        vec4 col = mix(sharpCol, blurCol, uBlurAmount);
        float luma = dot(col.rgb, vec3(0.299, 0.587, 0.114));
        col.rgb = mix(col.rgb, vec3(luma), uDesaturate);
        float a = col.a * uOpacity;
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

interface ProjectedLabel {
  id: DeconstructLayerId;
  index: string;
  name: string;
  shortName: string;
  dotColor: string;
  x: number;
  y: number;
  visible: boolean;
}

export function DeconstructView({
  citySlug,
  cityName,
  themeId,
  lat,
  lng,
  plates,
  areaSpan,
  reloading = false,
  onChangeTheme,
  onChangeAreaSpan,
  onClose,
}: DeconstructViewProps) {
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const [layout, setLayout] = useState<DeconstructLayout>('stack');
  const [mask, setMask] = useState<PlateMaskShape>('plate');
  const [spinning, setSpinning] = useState(false);
  const [visibleLayers, setVisibleLayers] = useState<Record<DeconstructLayerId, boolean>>({
    terrain: true,
    water: true,
    green: true,
    zones: true,
    buildings: true,
    streets: true,
  });
  const [hoveredLayer, setHoveredLayer] = useState<DeconstructLayerId | null>(null);
  const [pinnedLayer, setPinnedLayer] = useState<DeconstructLayerId | null>(null);
  const focusedLayer = hoveredLayer ?? pinnedLayer;
  const [lightboxPlate, setLightboxPlate] = useState<DeconstructPlate | null>(null);
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [areaMenuOpen, setAreaMenuOpen] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);

  // Three.js refs
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const meshesRef = useRef<Map<DeconstructLayerId, THREE.Mesh>>(new Map());
  const shadowMeshesRef = useRef<Map<DeconstructLayerId, THREE.Mesh>>(new Map());
  const focusBackingRef = useRef<THREE.Mesh | null>(null);
  const hoverSourceRef = useRef<'none' | 'pill' | 'canvas'>('none');
  const cameraOrbitRef = useRef({
    yaw: Math.PI * 0.21,
    pitch: 0.52,
    distance: 8.65,
    targetYaw: Math.PI * 0.21,
    targetPitch: 0.52,
    targetDistance: 8.65,
    lookAtY: 0.22,
  });

  const layoutRef = useRef(layout);
  const maskRef = useRef(mask);
  const spinningRef = useRef(spinning);
  const visibleLayersRef = useRef(visibleLayers);
  const focusedLayerRef = useRef(focusedLayer);
  const hoveredLayerRef = useRef(hoveredLayer);
  layoutRef.current = layout;
  maskRef.current = mask;
  spinningRef.current = spinning;
  visibleLayersRef.current = visibleLayers;
  focusedLayerRef.current = focusedLayer;
  hoveredLayerRef.current = hoveredLayer;

  const activeLayerCount = useMemo(
    () => Object.values(visibleLayers).filter(Boolean).length,
    [visibleLayers]
  );

  // Initialize Three.js Scene when layout is 'stack' or 'cascade'
  useEffect(() => {
    if (layout === 'unfold') return;
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      34,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      100
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Soft studio ambient ground shadow texture (4:3 oval matching plate footprint)
    const makeShadowTex = (alpha: number) => {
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
        theme.isDarkUi ? `rgba(0,0,0,${alpha * 1.8})` : `rgba(25,38,60,${alpha})`
      );
      sg.addColorStop(
        0.68,
        theme.isDarkUi ? `rgba(0,0,0,${alpha * 0.6})` : `rgba(25,38,60,${alpha * 0.35})`
      );
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.fillStyle = sg;
      sctx.fillRect(-300, -300, 600, 600);
      sctx.restore();
      return new THREE.CanvasTexture(c);
    };

    const groundShadowTex = makeShadowTex(0.18);
    const plateShadowTex = makeShadowTex(0.11);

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

    // 4:3 Architectural Plate geometry (4.6 x 3.45) lifted cleanly above bottom toolbar
    const plateW = 4.6;
    const plateH = 3.45;
    const planeGeom = new THREE.PlaneGeometry(plateW, plateH);
    const shadowGeom = new THREE.PlaneGeometry(plateW * 1.07, plateH * 1.07);
    const group = new THREE.Group();
    group.position.y = 0.50;
    scene.add(group);

    const meshMap = new Map<DeconstructLayerId, THREE.Mesh>();
    const shadowMap = new Map<DeconstructLayerId, THREE.Mesh>();
    const hitMeshMap = new Map<DeconstructLayerId, THREE.Mesh>();

    // 1×1 transparent placeholder texture until masked HD + blur canvases finish building
    const blankCanvas = document.createElement('canvas');
    blankCanvas.width = 1;
    blankCanvas.height = 1;
    const blankTex = new THREE.CanvasTexture(blankCanvas);
    blankTex.colorSpace = THREE.SRGBColorSpace;

    // Frosted glass backing that glides cleanly behind whichever transparent layer floats to top
    const backingTex = new THREE.CanvasTexture(
      createFocusBackingCanvas(maskRef.current, theme.isDarkUi)
    );
    backingTex.colorSpace = THREE.SRGBColorSpace;
    const focusBackingMat = new THREE.MeshBasicMaterial({
      map: backingTex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      opacity: 0,
    });
    const focusBackingMesh = new THREE.Mesh(planeGeom, focusBackingMat);
    focusBackingMesh.rotation.x = -Math.PI / 2;
    focusBackingMesh.renderOrder = 99;
    focusBackingMesh.visible = false;
    group.add(focusBackingMesh);
    focusBackingRef.current = focusBackingMesh;

    const hitMat = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide,
    });

    plates.forEach((plate, idx) => {
      // Subtle soft shadow under each layer (especially visible on base plate & Cascade cards)
      const sMat = new THREE.MeshBasicMaterial({
        map: plateShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: idx === 0 ? 0.65 : 0.25,
      });
      const sMesh = new THREE.Mesh(shadowGeom, sMat);
      sMesh.rotation.x = -Math.PI / 2;
      sMesh.position.y = (idx - 2.5) * 0.34 - 0.04;
      sMesh.renderOrder = idx * 2;
      group.add(sMesh);
      shadowMap.set(plate.id, sMesh);

      const mat = createPlateShaderMaterial(blankTex, plate.opaque);
      const mesh = new THREE.Mesh(planeGeom, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = (idx - 2.5) * 0.34;
      mesh.renderOrder = idx * 2 + 1;
      mesh.userData.layerId = plate.id;
      group.add(mesh);
      meshMap.set(plate.id, mesh);

      // Static rest-position hit plane for 100% zero-flicker raycasting when a plate floats up!
      const hMesh = new THREE.Mesh(planeGeom, hitMat);
      hMesh.rotation.x = -Math.PI / 2;
      hMesh.position.y = (idx - 2.5) * 0.34;
      hMesh.userData.layerId = plate.id;
      group.add(hMesh);
      hitMeshMap.set(plate.id, hMesh);
    });
    meshesRef.current = meshMap;
    shadowMeshesRef.current = shadowMap;

    // Pointer orbit + zero-flicker 3D hover raycasting
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let dragging = false;
    let movedDuringDrag = false;
    let lastX = 0;
    let lastY = 0;

    const updateCanvasHover = (clientX: number, clientY: number) => {
      if (dragging || hoverSourceRef.current === 'pill') return;
      const rect = domEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const visMap = visibleLayersRef.current;
      const restHitTargets: THREE.Object3D[] = [];
      for (const pl of plates) {
        if (!visMap[pl.id]) continue;
        const hm = hitMeshMap.get(pl.id);
        if (hm) {
          hm.updateMatrixWorld();
          restHitTargets.push(hm);
        }
      }

      // First test static rest-stack planes so hovering a lower layer never flickers once it rises!
      const restHits = raycaster.intersectObjects(restHitTargets, false);
      let nextHover: DeconstructLayerId | null = null;
      if (restHits.length > 0) {
        nextHover = restHits[0].object.userData.layerId as DeconstructLayerId;
      } else if (hoveredLayerRef.current) {
        // Keep focus locked while pointer explores the elevated HD plate above the rest stack
        const liveFocused = meshMap.get(hoveredLayerRef.current);
        if (liveFocused && liveFocused.visible) {
          liveFocused.updateMatrixWorld();
          const liveHits = raycaster.intersectObject(liveFocused, false);
          if (liveHits.length > 0) {
            nextHover = hoveredLayerRef.current;
          }
        }
      }

      if (nextHover !== hoveredLayerRef.current) {
        hoverSourceRef.current = nextHover ? 'canvas' : 'none';
        hoveredLayerRef.current = nextHover;
        setHoveredLayer(nextHover);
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
      cameraOrbitRef.current.targetYaw -= dx * 0.007;
      cameraOrbitRef.current.targetPitch = Math.max(
        0.18,
        Math.min(1.42, cameraOrbitRef.current.targetPitch + dy * 0.0065)
      );
    };
    const onCanvasPointerMove = (e: PointerEvent) => {
      if (dragging) return;
      updateCanvasHover(e.clientX, e.clientY);
    };
    const onCanvasPointerLeave = () => {
      if (hoverSourceRef.current === 'canvas') {
        hoverSourceRef.current = 'none';
        hoveredLayerRef.current = null;
        setHoveredLayer(null);
      }
      if (!dragging) domEl.style.cursor = 'grab';
    };
    const onPointerUp = () => {
      const wasClick = dragging && !movedDuringDrag;
      dragging = false;
      domEl.style.cursor = hoveredLayerRef.current ? 'pointer' : 'grab';
      if (wasClick) {
        if (hoveredLayerRef.current) {
          const id = hoveredLayerRef.current;
          setPinnedLayer((cur) => (cur === id ? null : id));
        } else {
          setPinnedLayer(null);
        }
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraOrbitRef.current.targetDistance = Math.max(
        4.4,
        Math.min(13.5, cameraOrbitRef.current.targetDistance + e.deltaY * 0.004)
      );
    };

    const domEl = renderer.domElement;
    domEl.style.cursor = 'grab';
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onCanvasPointerMove);
    domEl.addEventListener('pointerleave', onCanvasPointerLeave);
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    // Animation loop
    let rafId = 0;
    let frameCount = 0;
    const tempVec = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      frameCount++;

      const curLayout = layoutRef.current;
      const curMask = maskRef.current;
      const visMap = visibleLayersRef.current;
      const focus = focusedLayerRef.current;

      const orb = cameraOrbitRef.current;
      if (spinningRef.current && !dragging) {
        orb.targetYaw += 0.0042;
      }
      orb.yaw += (orb.targetYaw - orb.yaw) * 0.1;
      orb.pitch += (orb.targetPitch - orb.pitch) * 0.1;
      orb.distance += (orb.targetDistance - orb.distance) * 0.1;

      const rHoriz = Math.cos(orb.pitch) * orb.distance;
      camera.position.set(
        Math.sin(orb.yaw) * rHoriz,
        Math.sin(orb.pitch) * orb.distance,
        Math.cos(orb.yaw) * rHoriz
      );
      camera.lookAt(0, 0.28, 0);

      groundShadow.visible = curLayout === 'stack';

      let focusedPlateRef: DeconstructPlate | null = null;
      let focusedMeshRef: THREE.Mesh | null = null;

      plates.forEach((plate, idx) => {
        const mesh = meshMap.get(plate.id);
        const sMesh = shadowMap.get(plate.id);
        const hMesh = hitMeshMap.get(plate.id);
        if (!mesh || !sMesh || !hMesh) return;
        const isVis = visMap[plate.id];
        mesh.visible = isVis;
        sMesh.visible = isVis && curMask !== 'organic';
        hMesh.visible = false;
        if (!isVis) return;

        // Compute rest transform (used both for un-hovered rest & static hit plane)
        let restX = 0;
        let restY = (idx - 2.5) * 0.34;
        let restZ = 0;
        let restScale = 1;

        if (curLayout === 'cascade') {
          restX = (idx - 2.5) * 0.64;
          restY = (idx - 2.5) * 0.22;
          restZ = (idx - 2.5) * -0.52;
          restScale = 0.78;
        }

        // Keep static rest hit-plane aligned with rest stack (zero-flicker hover!)
        hMesh.position.set(restX, restY, restZ);
        hMesh.scale.set(restScale, restScale, 1);

        const isFocused = focus === plate.id;
        const isDimmed = Boolean(focus) && !isFocused;

        let targetX = restX;
        let targetY = restY;
        let targetZ = restZ;
        let targetScale = restScale;

        if (isFocused) {
          focusedPlateRef = plate;
          focusedMeshRef = mesh;
          if (curLayout === 'cascade') {
            targetX = restX * 0.35;
            targetY = 1.02;
            targetZ = restZ * 0.35;
            targetScale = 0.96;
          } else {
            // Smoothly surface hovered layer cleanly to the VERY TOP above 06 Streets!
            targetY = 1.10;
            targetScale = 1.07;
          }
        } else if (isDimmed) {
          // Gently push other layers slightly downward to accentuate floating separation
          targetY = restY - 0.16;
          targetScale = restScale * 0.965;
        }

        mesh.position.x += (targetX - mesh.position.x) * 0.14;
        mesh.position.y += (targetY - mesh.position.y) * 0.14;
        mesh.position.z += (targetZ - mesh.position.z) * 0.14;
        const s = mesh.scale.x + (targetScale - mesh.scale.x) * 0.14;
        mesh.scale.set(s, s, 1);

        // Render ordering & depth: focused layer always surfaces cleanly on top with zero clipping
        const mat = mesh.material as THREE.ShaderMaterial;
        mesh.renderOrder = isFocused ? 100 : idx * 2 + 1;
        mat.depthTest = !isFocused;
        mat.depthWrite = !focus && plate.opaque;

        // Smooth 60fps HD <-> optical Gaussian blur transition + subtle desaturation
        const targetBlur = isDimmed ? 1.0 : 0.0;
        const targetOpacity = isDimmed ? 0.28 : 1.0;
        const targetDesat = isDimmed ? 0.38 : 0.0;
        mat.uniforms.uBlurAmount.value +=
          (targetBlur - mat.uniforms.uBlurAmount.value) * 0.15;
        mat.uniforms.uOpacity.value +=
          (targetOpacity - mat.uniforms.uOpacity.value) * 0.15;
        mat.uniforms.uDesaturate.value +=
          (targetDesat - mat.uniforms.uDesaturate.value) * 0.15;

        // Soft drop shadow tracks each plate (elevated shadow beneath hero floated layer)
        sMesh.position.set(
          mesh.position.x,
          mesh.position.y - (isFocused ? 0.07 : 0.04),
          mesh.position.z
        );
        sMesh.scale.set(s, s, 1);
        sMesh.renderOrder = isFocused ? 98 : idx * 2;
        const sMat = sMesh.material as THREE.MeshBasicMaterial;
        sMat.depthTest = !isFocused;
        const targetShadowOp = isFocused
          ? 0.44
          : isDimmed
            ? 0.05
            : curLayout === 'cascade'
              ? 0.55
              : idx === 0
                ? 0.75
                : 0.14;
        sMat.opacity += (targetShadowOp - sMat.opacity) * 0.14;
      });

      // Sync frosted HD backing sheet right behind focused transparent plates (02–06)
      const backing = focusBackingRef.current;
      if (backing) {
        const bMat = backing.material as THREE.MeshBasicMaterial;
        const wantBacking =
          focusedMeshRef !== null &&
          focusedPlateRef !== null &&
          !(focusedPlateRef as DeconstructPlate).opaque;
        if (focusedMeshRef) {
          const fm = focusedMeshRef as THREE.Mesh;
          backing.position.set(fm.position.x, fm.position.y - 0.012, fm.position.z);
          backing.scale.set(fm.scale.x, fm.scale.y, 1);
        }
        const targetBackingOp = wantBacking ? 0.90 : 0;
        bMat.opacity += (targetBackingOp - bMat.opacity) * 0.16;
        backing.visible = bMat.opacity > 0.01;
      }

      renderer.render(scene, camera);

      // Project callout pills from stable REST positions so hovering a pill never causes it to jump!
      if (frameCount % 2 === 0 && container) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        const nextLabels: ProjectedLabel[] = [];
        for (const plate of plates) {
          const hMesh = hitMeshMap.get(plate.id);
          if (!hMesh || !visMap[plate.id]) continue;
          hMesh.updateMatrixWorld();
          if (curLayout === 'cascade') {
            tempVec
              .set(-plateW * 0.42 * hMesh.scale.x, -plateH * 0.38 * hMesh.scale.x, 0)
              .applyMatrix4(hMesh.matrixWorld);
          } else {
            const xEdge =
              curMask === 'circle'
                ? plateH * 0.5 * hMesh.scale.x
                : plateW * 0.5 * hMesh.scale.x;
            tempVec
              .set(xEdge + 0.16, plateH * 0.22 * hMesh.scale.x, 0)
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
            visible: tempVec.z < 1,
          });
        }
        setProjectedLabels(nextLabels);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onCanvasPointerMove);
      domEl.removeEventListener('pointerleave', onCanvasPointerLeave);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      planeGeom.dispose();
      shadowGeom.dispose();
      groundShadowTex.dispose();
      plateShadowTex.dispose();
      blankTex.dispose();
      hitMat.dispose();
      const bMat = focusBackingMesh.material as THREE.MeshBasicMaterial;
      bMat.map?.dispose();
      bMat.dispose();
      focusBackingRef.current = null;
      meshMap.forEach((m) => {
        const mat = m.material as THREE.ShaderMaterial;
        const sTex = mat.uniforms.uSharpMap.value as THREE.Texture | null;
        const blTex = mat.uniforms.uBlurMap.value as THREE.Texture | null;
        if (sTex && sTex !== blankTex) sTex.dispose();
        if (blTex && blTex !== blankTex) blTex.dispose();
        mat.dispose();
      });
      shadowMap.forEach((sm) => {
        (sm.material as THREE.MeshBasicMaterial).dispose();
      });
      renderer.domElement.remove();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [layout, plates, theme.isDarkUi]);

  // Rebuild crisp HD + optical blur textures & frosted backing whenever plates or mask shape changes
  useEffect(() => {
    if (layout === 'unfold') return;
    let cancelled = false;

    const backing = focusBackingRef.current;
    if (backing) {
      const bMat = backing.material as THREE.MeshBasicMaterial;
      const nextBackingTex = new THREE.CanvasTexture(
        createFocusBackingCanvas(mask, theme.isDarkUi)
      );
      nextBackingTex.colorSpace = THREE.SRGBColorSpace;
      bMat.map?.dispose();
      bMat.map = nextBackingTex;
      bMat.needsUpdate = true;
    }

    (async () => {
      const maxAniso = Math.min(
        16,
        rendererRef.current?.capabilities.getMaxAnisotropy() ?? 8
      );
      for (const plate of plates) {
        const { sharpCanvas, blurCanvas } = await createMaskedPlateCanvases(
          plate.dataUrl,
          mask,
          plate.opaque,
          theme.isDarkUi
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
  }, [plates, mask, layout, theme.isDarkUi]);

  const handleLayoutChange = (next: DeconstructLayout) => {
    setLayout(next);
    setHoveredLayer(null);
    setPinnedLayer(null);
    hoverSourceRef.current = 'none';
    if (next === 'cascade') {
      cameraOrbitRef.current.targetYaw = Math.PI * 0.14;
      cameraOrbitRef.current.targetPitch = 0.56;
      cameraOrbitRef.current.targetDistance = 8.9;
    } else if (next === 'stack') {
      cameraOrbitRef.current.targetYaw = Math.PI * 0.21;
      cameraOrbitRef.current.targetPitch = 0.52;
      cameraOrbitRef.current.targetDistance = 8.65;
    }
  };

  const resetOrbit = () => {
    cameraOrbitRef.current.targetYaw = layout === 'cascade' ? Math.PI * 0.14 : Math.PI * 0.21;
    cameraOrbitRef.current.targetPitch = layout === 'cascade' ? 0.56 : 0.52;
    cameraOrbitRef.current.targetDistance = layout === 'cascade' ? 8.9 : 8.65;
    setHoveredLayer(null);
    setPinnedLayer(null);
    hoverSourceRef.current = 'none';
  };

  const zoomStack = (delta: number) => {
    cameraOrbitRef.current.targetDistance = Math.max(
      4.4,
      Math.min(13.5, cameraOrbitRef.current.targetDistance + delta)
    );
  };

  const captureStackSnapshot = useCallback((): string | undefined => {
    const r = rendererRef.current;
    if (!r) return undefined;
    const src = r.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d')!;
    const bg = ctx.createRadialGradient(
      out.width * 0.5,
      out.height * 0.48,
      20,
      out.width * 0.5,
      out.height * 0.5,
      out.width * 0.72
    );
    if (theme.isDarkUi) {
      bg.addColorStop(0, '#141c28');
      bg.addColorStop(1, '#080b10');
    } else {
      bg.addColorStop(0, '#f7f9fc');
      bg.addColorStop(1, '#e6ecf5');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    return out.toDataURL('image/png');
  }, [theme.isDarkUi]);

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    setDownloadMenuOpen(false);
    try {
      const snap = captureStackSnapshot();
      await downloadDeconstructZipPack({
        plates,
        citySlug,
        cityName,
        themeId,
        lat,
        lng,
        stackSnapshotDataUrl: snap,
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadStackPng = () => {
    setDownloadMenuOpen(false);
    const snap = captureStackSnapshot();
    if (snap) {
      triggerDataUrlDownload(
        snap,
        `everycitymap-${citySlug}-${themeId}-3d-stack.png`
      );
    }
  };

  const handleDownloadUnfoldedPng = async () => {
    setDownloadMenuOpen(false);
    const url = await renderUnfoldedSixSheetPng(plates, cityName, themeId, lat, lng);
    triggerDataUrlDownload(
      url,
      `everycitymap-${citySlug}-${themeId}-unfolded-6.png`
    );
  };

  const glassPill = theme.isDarkUi
    ? 'border border-white/15 bg-[#151922]/85 text-white shadow-xl backdrop-blur-xl'
    : 'border border-black/8 bg-white/90 text-neutral-900 shadow-[0_6px_26px_rgba(15,23,42,0.10)] backdrop-blur-xl';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden select-none"
      style={{
        background: theme.isDarkUi
          ? 'radial-gradient(circle at 50% 45%, #162030 0%, #090c12 100%)'
          : 'radial-gradient(circle at 50% 46%, #f8fafd 0%, #e7edf6 100%)',
      }}
    >
      {/* Top Bar */}
      <div className="pointer-events-none relative z-20 flex items-center justify-between px-5 py-4">
        {/* City & inline Theme switcher */}
        <div className="pointer-events-auto relative">
          <button
            type="button"
            onClick={() => setThemeMenuOpen((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition hover:scale-[1.01] ${glassPill}`}
          >
            <span className="flex -space-x-1">
              {theme.swatchColors.map((c, idx) => (
                <span
                  key={idx}
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                  style={{ backgroundColor: c }}
                />
              ))}
            </span>
            <span className="font-semibold">{cityName}</span>
            <span className="opacity-40">·</span>
            <span className="opacity-75">{theme.name}</span>
            {reloading ? (
              <Loader2 className="h-3 w-3 animate-spin opacity-70" />
            ) : (
              onChangeTheme && <ChevronDown className="h-3 w-3 opacity-55" />
            )}
          </button>

          {themeMenuOpen && onChangeTheme && (
            <div
              className={`absolute left-0 top-11 z-30 w-56 rounded-2xl p-1.5 shadow-2xl ${glassPill}`}
            >
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setThemeMenuOpen(false);
                    if (t.id !== themeId) onChangeTheme(t.id);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                    t.id === themeId ? 'bg-current/10 font-semibold' : 'hover:bg-current/6'
                  }`}
                >
                  <ThemeSwatch themeId={t.id} size="sm" />
                  <span className="flex-1 truncate">{t.name}</span>
                  {t.id === themeId && <Check className="h-3.5 w-3.5 opacity-70" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {layout !== 'unfold' && (
          <div
            className={`hidden md:inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs transition-all ${glassPill} ${
              focusedLayer ? 'opacity-100' : 'opacity-85'
            }`}
          >
            {(() => {
              const activePlate = focusedLayer
                ? plates.find((p) => p.id === focusedLayer)
                : null;
              if (!activePlate) {
                return (
                  <span>
                    Hover any layer to inspect HD · Drag to orbit · Scroll to zoom
                  </span>
                );
              }
              return (
                <>
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activePlate.dotColor }}
                  />
                  <span className="font-mono text-[10px] opacity-55">
                    {activePlate.index}
                  </span>
                  <span className="font-semibold">{activePlate.name}</span>
                  <span className="opacity-45">·</span>
                  <span className="opacity-75">{activePlate.description}</span>
                </>
              );
            })()}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition hover:scale-[1.02] ${glassPill}`}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Map View</span>
        </button>
      </div>

      {/* Main Stage: 3D WebGL Stack/Cascade OR Gallery Unfold 6 */}
      {layout !== 'unfold' ? (
        <div key="stage-3d" className="relative flex-1 overflow-hidden">
          <div ref={mountRef} className="h-full w-full" />

          {/* Floating 3D-projected Minimal Callout Tags */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {projectedLabels.map((lbl) => {
              if (!lbl.visible) return null;
              const isFocused = focusedLayer === lbl.id;
              const isOtherDimmed = Boolean(focusedLayer) && !isFocused;
              return (
                <button
                  key={lbl.id}
                  type="button"
                  onMouseEnter={() => {
                    hoverSourceRef.current = 'pill';
                    hoveredLayerRef.current = lbl.id;
                    setHoveredLayer(lbl.id);
                  }}
                  onMouseLeave={() => {
                    if (hoverSourceRef.current === 'pill') {
                      hoverSourceRef.current = 'none';
                      hoveredLayerRef.current = null;
                      setHoveredLayer(null);
                    }
                  }}
                  onClick={() =>
                    setPinnedLayer((cur) => (cur === lbl.id ? null : lbl.id))
                  }
                  style={{
                    transform: `translate3d(${Math.round(lbl.x)}px, ${Math.round(lbl.y - 11)}px, 0) scale(${isFocused ? 1.07 : 1})`,
                  }}
                  className={`pointer-events-auto absolute left-0 top-0 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-all duration-200 ${
                    isFocused
                      ? theme.isDarkUi
                        ? 'bg-white text-neutral-950 shadow-lg ring-2 ring-white/40'
                        : 'bg-neutral-950 text-white shadow-lg ring-2 ring-black/15'
                      : theme.isDarkUi
                        ? `border border-white/15 bg-[#121720]/75 text-white/90 hover:bg-black/90 backdrop-blur-md ${isOtherDimmed ? (layout === 'cascade' ? 'opacity-20 hover:opacity-100' : 'opacity-40 hover:opacity-100') : ''}`
                        : `border border-black/8 bg-white/88 text-neutral-800 hover:bg-white shadow-xs backdrop-blur-md ${isOtherDimmed ? (layout === 'cascade' ? 'opacity-20 hover:opacity-100' : 'opacity-40 hover:opacity-100') : ''}`
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: lbl.dotColor }}
                  />
                  <span className="font-mono text-[9px] opacity-55">
                    {lbl.index}
                  </span>
                  <span>{layout === 'cascade' ? lbl.name : lbl.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Unfold 6 — Clean Gallery 2x3 Floating Architectural Sheets */
        <div
          key="stage-unfold"
          className="flex flex-1 items-center justify-center overflow-y-auto px-6 pb-24 pt-2 sm:px-12"
        >
          <div className="mx-auto grid w-full max-w-[1120px] grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {plates.map((plate) => (
              <div
                key={plate.id}
                onClick={() => setLightboxPlate(plate)}
                className={`group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-xl transition-all duration-300 hover:-translate-y-1 ${
                  theme.isDarkUi
                    ? 'bg-[#101620] ring-1 ring-white/12 shadow-[0_18px_46px_rgba(0,0,0,0.48)] hover:shadow-[0_24px_56px_rgba(0,0,0,0.65)]'
                    : 'bg-white ring-1 ring-black/6 shadow-[0_14px_38px_rgba(15,23,42,0.10)] hover:shadow-[0_22px_52px_rgba(15,23,42,0.16)]'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={plate.dataUrl}
                  alt={`${cityName} ${plate.name}`}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />

                {/* Tucked Bottom-Left Glass Caption Pill */}
                <div
                  className={`absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold backdrop-blur-md ${
                    theme.isDarkUi
                      ? 'border border-white/15 bg-[#10151e]/80 text-white'
                      : 'border border-black/8 bg-white/88 text-neutral-900 shadow-xs'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: plate.dotColor }}
                  />
                  <span className="font-mono text-[9px] opacity-55">
                    {plate.index}
                  </span>
                  <span>{plate.name}</span>
                </div>

                {/* Hover Quick Actions (Inspect / Download Transparent PNG) */}
                <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 opacity-0 transition group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxPlate(plate);
                    }}
                    title="Inspect layer full screen"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-950/78 text-white backdrop-blur-md hover:bg-neutral-950"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerDataUrlDownload(
                        plate.dataUrl,
                        `everycitymap-${citySlug}-${themeId}-${plate.index}-${plate.id}.png`
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-neutral-950/82 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md hover:bg-neutral-950"
                  >
                    <Download className="h-3 w-3" />
                    PNG
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fullscreen Layer Lightbox Modal (from Unfold 6 click) */}
      {lightboxPlate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm"
          onClick={() => setLightboxPlate(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-4xl overflow-hidden rounded-2xl border shadow-2xl ${
              theme.isDarkUi
                ? 'border-white/15 bg-[#121720] text-white'
                : 'border-black/10 bg-white text-neutral-950'
            }`}
          >
            <div className="flex items-center justify-between border-b border-current/10 px-5 py-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: lightboxPlate.dotColor }}
                />
                <span className="font-mono text-xs opacity-55">
                  {lightboxPlate.index}
                </span>
                <span>{lightboxPlate.name}</span>
                <span className="text-xs font-normal opacity-60">
                  · {lightboxPlate.description}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerDataUrlDownload(
                      lightboxPlate.dataUrl,
                      `everycitymap-${citySlug}-${themeId}-${lightboxPlate.index}-${lightboxPlate.id}.png`
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    theme.isDarkUi
                      ? 'bg-white text-neutral-950'
                      : 'bg-neutral-950 text-white'
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download {lightboxPlate.opaque ? 'Base PNG' : 'Transparent PNG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxPlate(null)}
                  className="rounded-lg p-1.5 opacity-60 hover:bg-current/10 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div
              className="relative flex aspect-[4/3] w-full items-center justify-center p-4"
              style={{
                backgroundColor: theme.isDarkUi ? '#0a0e14' : '#f8f9fb',
                backgroundImage: !lightboxPlate.opaque
                  ? theme.isDarkUi
                    ? 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 0)'
                    : 'radial-gradient(rgba(0,0,0,0.10) 1px, transparent 0)'
                  : undefined,
                backgroundSize: '16px 16px',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPlate.dataUrl}
                alt={lightboxPlate.name}
                className="h-full w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Bottom Floating Studio Control Bar */}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-30 max-w-[calc(100vw-1.5rem)] -translate-x-1/2">
        <div
          className={`pointer-events-auto relative flex flex-nowrap items-center gap-1 whitespace-nowrap rounded-full p-1.5 text-xs ${glassPill}`}
        >
          {/* Layout Switcher */}
          {(
            [
              ['stack', '3D Stack'],
              ['cascade', 'Cascade'],
              ['unfold', 'Unfold 6'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => handleLayoutChange(id)}
              className={`rounded-full px-3 py-1.5 font-medium transition ${
                layout === id
                  ? theme.isDarkUi
                    ? 'bg-white text-neutral-950'
                    : 'bg-neutral-950 text-white'
                  : 'opacity-75 hover:bg-current/8 hover:opacity-100'
              }`}
            >
              {label}
            </button>
          ))}

          {layout !== 'unfold' && (
            <>
              <span className="mx-0.5 h-4 w-px bg-current opacity-15" />

              <button
                type="button"
                onClick={() => setSpinning((s) => !s)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium transition ${
                  spinning
                    ? theme.isDarkUi
                      ? 'bg-white/20 text-white'
                      : 'bg-black/10 text-neutral-950'
                    : 'opacity-75 hover:opacity-100'
                }`}
                title="Auto-spin 360°"
              >
                <RotateCw className={`h-3.5 w-3.5 ${spinning ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Spin</span>
              </button>

              <button
                type="button"
                onClick={() => zoomStack(-0.9)}
                className="rounded-full p-1.5 opacity-75 hover:opacity-100"
                title="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => zoomStack(0.9)}
                className="rounded-full p-1.5 opacity-75 hover:opacity-100"
                title="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={resetOrbit}
                className="rounded-full p-1.5 opacity-75 hover:opacity-100"
                title="Reset angle"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              <span className="mx-0.5 h-4 w-px bg-current opacity-15" />

              {/* Area Span Selector (Wide Metro / Current View / Close Detail) */}
              {onChangeAreaSpan && (
                <div className="relative">
                  <button
                    type="button"
                    disabled={reloading}
                    onClick={() => {
                      setAreaMenuOpen((v) => !v);
                      setLayersMenuOpen(false);
                      setDownloadMenuOpen(false);
                    }}
                    title="Change capture area span"
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium opacity-80 hover:bg-current/8 hover:opacity-100"
                  >
                    {reloading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Crop className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden md:inline">Area</span>
                  </button>

                  {areaMenuOpen && (
                    <div
                      className={`absolute bottom-12 left-0 w-52 rounded-2xl p-1.5 shadow-2xl ${glassPill}`}
                    >
                      {(
                        [
                          ['metro', 'Full City', 'Fit full metropolitan boundary'],
                          ['current', 'Current View', 'Exact live 3D/2D viewport'],
                          ['detail', 'Close Detail', 'Zoom in on buildings & blocks'],
                        ] as const
                      ).map(([sId, sTitle, sDesc]) => (
                        <button
                          key={sId}
                          type="button"
                          onClick={() => {
                            setAreaMenuOpen(false);
                            if (sId !== areaSpan) onChangeAreaSpan(sId);
                          }}
                          className={`flex w-full items-start justify-between rounded-xl px-2.5 py-2 text-left transition ${
                            areaSpan === sId ? 'bg-current/10' : 'hover:bg-current/6'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold">{sTitle}</div>
                            <div className="text-[10px] opacity-60">{sDesc}</div>
                          </div>
                          {areaSpan === sId && (
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-75" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Plate Mask Shape Selector */}
              <div className="flex items-center gap-0.5 rounded-full bg-current/6 p-0.5">
                {(
                  [
                    ['plate', 'Plate'],
                    ['organic', 'Organic'],
                    ['circle', 'Circle'],
                  ] as const
                ).map(([mId, mLabel]) => (
                  <button
                    key={mId}
                    type="button"
                    onClick={() => setMask(mId)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      mask === mId
                        ? theme.isDarkUi
                          ? 'bg-white/22 text-white'
                          : 'bg-white text-neutral-950 shadow-xs'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    {mLabel}
                  </button>
                ))}
              </div>
            </>
          )}

          <span className="mx-0.5 h-4 w-px bg-current opacity-15" />

          {/* Layers Toggle Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setLayersMenuOpen((v) => !v);
                setDownloadMenuOpen(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium opacity-85 hover:opacity-100"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Layers · {activeLayerCount}</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>

            {layersMenuOpen && (
              <div
                className={`absolute bottom-12 right-0 w-56 rounded-2xl p-2 shadow-2xl ${glassPill}`}
              >
                {plates.map((pl) => {
                  const checked = visibleLayers[pl.id];
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() =>
                        setVisibleLayers((prev) => ({
                          ...prev,
                          [pl.id]: !prev[pl.id],
                        }))
                      }
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition hover:bg-current/8"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: pl.dotColor }}
                        />
                        <span className="font-mono text-[10px] opacity-55">
                          {pl.index}
                        </span>
                        <span className="font-medium">{pl.name}</span>
                      </span>
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded ${
                          checked
                            ? theme.isDarkUi
                              ? 'bg-white text-black'
                              : 'bg-neutral-950 text-white'
                            : 'border border-current/25'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Download Dropdown (ZIP Pack + Stack PNG + Unfold PNG) */}
          <div className="relative">
            <button
              type="button"
              disabled={downloadingZip}
              onClick={() => {
                setDownloadMenuOpen((v) => !v);
                setLayersMenuOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition ${
                theme.isDarkUi
                  ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                  : 'bg-neutral-950 text-white hover:bg-neutral-800'
              }`}
            >
              {downloadingZip ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{downloadingZip ? 'Packing ZIP…' : 'Download'}</span>
            </button>

            {downloadMenuOpen && (
              <div
                className={`absolute bottom-12 right-0 w-64 rounded-2xl p-2 shadow-2xl ${glassPill}`}
              >
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-current/8"
                >
                  <FileArchive className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">
                      6-Layer PNG .ZIP Pack
                    </div>
                    <div className="text-[11px] opacity-60">
                      6 registered PNGs + 3D Stack + Unfold 6
                    </div>
                  </div>
                </button>
                {layout !== 'unfold' && (
                  <button
                    type="button"
                    onClick={handleDownloadStackPng}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-current/8"
                  >
                    <Layers className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold">
                        Exploded 3D Stack PNG
                      </div>
                      <div className="text-[11px] opacity-60">
                        Current camera angle &amp; mask shape
                      </div>
                    </div>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadUnfoldedPng}
                  className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-current/8"
                >
                  <Grid2x2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">
                      Unfolded 2×3 Atlas PNG
                    </div>
                    <div className="text-[11px] opacity-60">
                      2400 × 1760 architectural print sheet
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
