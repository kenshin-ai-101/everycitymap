'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Crop,
  Download,
  FileArchive,
  Grid2x2,
  Layers,
  Loader2,
  Maximize2,
  Monitor,
  Move,
  Printer,
  RefreshCw,
  Rotate3d,
  RotateCcw,
  RotateCw,
  Share2,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DECONSTRUCT_THEME_ORDER,
  getEffectiveThemeColors,
  getTheme,
  THEME_COLOR_SLOTS,
  THEME_COLOR_SWATCH_PRESETS,
  THEME_SHORT_NAMES,
} from '@/lib/themes';
import { EXPORT_PRESETS } from '@/lib/exportPresets';
import {
  downloadDeconstructZipPack,
  renderUnfoldedSixSheetPng,
  triggerBlobDownload,
  triggerDataUrlDownload,
} from '@/lib/exportEngine';
import {
  renderTiledDeconstructPosterBlob,
  renderTiledDeconstructPosterCanvas,
} from '@/lib/deconstructPoster';
import type {
  DeconstructLayerId,
  DeconstructLayout,
  DeconstructPlate,
  ExportCategory,
  PlateMaskShape,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';

interface DeconstructViewProps {
  citySlug: string;
  cityName: string;
  themeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  lat: number;
  lng: number;
  plates: DeconstructPlate[];
  reloading?: boolean;
  onChangeTheme?: (nextTheme: ThemeId) => void;
  onChangeThemeColors?: (tId: ThemeId, nextColors?: ThemeColorTriplet) => void;
  onOpenAreaPicker?: () => void;
  onSwitchToFlatExport?: () => void;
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
  themeColorOverrides,
  lat,
  lng,
  plates,
  reloading = false,
  onChangeTheme,
  onChangeThemeColors,
  onOpenAreaPicker,
  onSwitchToFlatExport,
  onClose,
}: DeconstructViewProps) {
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const activeColors = useMemo(
    () => getEffectiveThemeColors(themeId, themeColorOverrides[themeId]),
    [themeId, themeColorOverrides]
  );
  const [layout, setLayout] = useState<DeconstructLayout>('stack');
  const [mask, setMask] = useState<PlateMaskShape>('plate');
  const [spinning, setSpinning] = useState(false);
  const [spread, setSpread] = useState<number>(78);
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
  const [lightboxPlate, setLightboxPlate] = useState<DeconstructPlate | null>(null);
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [activeColorSlot, setActiveColorSlot] = useState<0 | 1 | 2>(0);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);

  // 2-Step High-Resolution Download & Framing Studio state (0 = off, 1 = Frame, 2 = Download Modal)
  const [exportStep, setExportStep] = useState<0 | 1 | 2>(0);
  const [frameTool, setFrameTool] = useState<'rotate' | 'move'>('rotate');
  const [zoomPercent, setZoomPercent] = useState(100);
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [titleEditorOpen, setTitleEditorOpen] = useState(false);
  const [exportCategory, setExportCategory] = useState<ExportCategory>('print');
  const [exportPresetId, setExportPresetId] = useState<string>('print-square-18');
  const [swapOrient, setSwapOrient] = useState(false);
  const [exportQuality, setExportQuality] = useState<'1080p' | 'print' | '8k'>('8k');
  const [posterTitle, setPosterTitle] = useState(cityName);
  const [posterSubtitle, setPosterSubtitle] = useState('6-Layer Urban Anatomy');
  const [showPosterCoords, setShowPosterCoords] = useState(true);
  const [showPosterCallouts, setShowPosterCallouts] = useState(true);
  const [showPosterBorder, setShowPosterBorder] = useState(true);
  const [exportPreviewUrl, setExportPreviewUrl] = useState<string | null>(null);
  const [exportingHd, setExportingHd] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');

  useEffect(() => {
    setPosterTitle(cityName);
  }, [cityName]);

  const focusedLayer = exportStep === 0 ? hoveredLayer ?? pinnedLayer : null;

  // Three.js refs
  const mountRef = useRef<HTMLDivElement | null>(null);
  const frameBoxRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const exportingLockRef = useRef(false);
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
    panX: 0,
    panY: 0,
    targetPanX: 0,
    targetPanY: 0,
  });

  const layoutRef = useRef(layout);
  const maskRef = useRef(mask);
  const spinningRef = useRef(spinning);
  const spreadRef = useRef(spread);
  const visibleLayersRef = useRef(visibleLayers);
  const focusedLayerRef = useRef(focusedLayer);
  const hoveredLayerRef = useRef(hoveredLayer);
  const exportStepRef = useRef(exportStep);
  const frameToolRef = useRef(frameTool);
  layoutRef.current = layout;
  maskRef.current = mask;
  spinningRef.current = spinning;
  spreadRef.current = spread;
  visibleLayersRef.current = visibleLayers;
  focusedLayerRef.current = focusedLayer;
  hoveredLayerRef.current = hoveredLayer;
  exportStepRef.current = exportStep;
  frameToolRef.current = frameTool;

  const categoryPresets = useMemo(
    () => EXPORT_PRESETS.filter((p) => p.category === exportCategory),
    [exportCategory]
  );
  const activePreset = useMemo(
    () => EXPORT_PRESETS.find((p) => p.id === exportPresetId) ?? categoryPresets[0],
    [exportPresetId, categoryPresets]
  );
  const presetBaseW = swapOrient ? activePreset.height : activePreset.width;
  const presetBaseH = swapOrient ? activePreset.width : activePreset.height;
  const presetAspect = presetBaseW / Math.max(1, presetBaseH);

  const exportTargetDims = useMemo(() => {
    const nativeMax = Math.max(presetBaseW, presetBaseH);
    const desiredLong =
      exportQuality === '1080p'
        ? 1600
        : exportQuality === 'print'
          ? Math.max(4000, Math.min(6000, nativeMax))
          : 8000;
    const scale = desiredLong / Math.max(1, nativeMax);
    return {
      width: Math.round(presetBaseW * scale),
      height: Math.round(presetBaseH * scale),
    };
  }, [presetBaseW, presetBaseH, exportQuality]);

  const frameBoxStyle = useMemo(() => {
    if (presetAspect >= 1) {
      return {
        width: `min(74vw, calc(74vh * ${presetAspect.toFixed(4)}))`,
        aspectRatio: `${presetBaseW} / ${presetBaseH}`,
      };
    }
    return {
      height: `min(74vh, calc(74vw / ${presetAspect.toFixed(4)}))`,
      aspectRatio: `${presetBaseW} / ${presetBaseH}`,
    };
  }, [presetAspect, presetBaseW, presetBaseH]);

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
    sceneRef.current = scene;
    cameraRef.current = camera;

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
      if (dragging || hoverSourceRef.current === 'pill' || exportStepRef.current !== 0) return;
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
      const shouldPan =
        exportStepRef.current === 1 && (frameToolRef.current === 'move' || e.shiftKey);
      if (shouldPan) {
        const panScale = cameraOrbitRef.current.distance * 0.0014;
        cameraOrbitRef.current.targetPanX = Math.max(
          -3.2,
          Math.min(3.2, cameraOrbitRef.current.targetPanX - dx * panScale)
        );
        cameraOrbitRef.current.targetPanY = Math.max(
          -2.4,
          Math.min(2.4, cameraOrbitRef.current.targetPanY + dy * panScale)
        );
      } else {
        cameraOrbitRef.current.targetYaw -= dx * 0.007;
        cameraOrbitRef.current.targetPitch = Math.max(
          0.18,
          Math.min(1.42, cameraOrbitRef.current.targetPitch + dy * 0.0065)
        );
      }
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
      if (exportingLockRef.current) return;
      frameCount++;

      const curLayout = layoutRef.current;
      const curMask = maskRef.current;
      const visMap = visibleLayersRef.current;
      const focus = exportStepRef.current === 0 ? focusedLayerRef.current : null;

      const orb = cameraOrbitRef.current;
      if (spinningRef.current && !dragging && exportStepRef.current === 0) {
        orb.targetYaw += 0.0042;
      }
      orb.yaw += (orb.targetYaw - orb.yaw) * 0.1;
      orb.pitch += (orb.targetPitch - orb.pitch) * 0.1;
      orb.distance += (orb.targetDistance - orb.distance) * 0.1;
      orb.panX += (orb.targetPanX - orb.panX) * 0.14;
      orb.panY += (orb.targetPanY - orb.panY) * 0.14;

      const rHoriz = Math.cos(orb.pitch) * orb.distance;
      camera.position.set(
        Math.sin(orb.yaw) * rHoriz,
        Math.sin(orb.pitch) * orb.distance,
        Math.cos(orb.yaw) * rHoriz
      );
      const camRight = new THREE.Vector3(Math.cos(orb.yaw), 0, -Math.sin(orb.yaw));
      const lookTarget = new THREE.Vector3(
        camRight.x * orb.panX,
        0.28 + orb.panY,
        camRight.z * orb.panX
      );
      camera.position.addScaledVector(camRight, orb.panX);
      camera.position.y += orb.panY;
      camera.lookAt(lookTarget);

      if (frameCount % 8 === 0 && exportStepRef.current === 1) {
        const baseD = curLayout === 'cascade' ? 8.9 : 8.65;
        const pct = Math.round((baseD / Math.max(3.5, orb.distance)) * 100);
        setZoomPercent((prev) => (prev === pct ? prev : pct));
      }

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

        // Compute rest transform driven dynamically by Spread (0–100%)
        const spreadRatio = Math.max(0, Math.min(1, spreadRef.current / 100));
        const stackGap = 0.008 + spreadRatio * 0.44; // 0% -> compact flat stack, 78% -> 0.351, 100% -> 0.448
        let restX = 0;
        let restY = (idx - 2.5) * stackGap;
        let restZ = 0;
        let restScale = 1;

        if (curLayout === 'cascade') {
          const cXGap = 0.24 + spreadRatio * 0.52;
          const cYGap = 0.015 + spreadRatio * 0.27;
          const cZGap = -0.18 - spreadRatio * 0.44;
          restX = (idx - 2.5) * cXGap;
          restY = (idx - 2.5) * cYGap;
          restZ = (idx - 2.5) * cZGap;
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
            targetY = Math.max(0.88, 2.5 * (0.015 + spreadRatio * 0.27) + 0.34);
            targetZ = restZ * 0.35;
            targetScale = 0.96;
          } else {
            // Always surface hovered layer cleanly to the VERY TOP above 06 Streets regardless of spread!
            targetY = Math.max(0.86, 2.5 * stackGap + 0.28);
            targetScale = 1.07;
          }
        } else if (isDimmed) {
          // Gently push other layers slightly downward to accentuate floating separation
          targetY = restY - (0.10 + spreadRatio * 0.08);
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
      sceneRef.current = null;
      cameraRef.current = null;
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
    cameraOrbitRef.current.targetPanX = 0;
    cameraOrbitRef.current.targetPanY = 0;
    setZoomPercent(100);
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

  const getFrameHeightRatio = useCallback(() => {
    const fEl = frameBoxRef.current;
    const mEl = mountRef.current;
    if (fEl && mEl && mEl.clientHeight > 0) {
      return fEl.clientHeight / mEl.clientHeight;
    }
    return 0.74;
  }, []);

  const generateDeconstructPosterPreview = useCallback(async () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;

    const previewMax = 1100;
    const scale = previewMax / Math.max(presetBaseW, presetBaseH);
    const pw = Math.round(presetBaseW * scale);
    const ph = Math.round(presetBaseH * scale);

    exportingLockRef.current = true;
    try {
      const canvas = await renderTiledDeconstructPosterCanvas({
        renderer,
        scene,
        camera,
        meshes: meshesRef.current,
        plates,
        visibleLayers,
        mask,
        layout: layout === 'cascade' ? 'cascade' : 'stack',
        themeId,
        width: pw,
        height: ph,
        frameHeightRatio: getFrameHeightRatio(),
        title: posterTitle,
        subtitle: posterSubtitle,
        lat,
        lng,
        showCoords: showPosterCoords,
        showCallouts: showPosterCallouts,
        showBorder: showPosterBorder,
      });
      setExportPreviewUrl(canvas.toDataURL('image/png'));
    } finally {
      exportingLockRef.current = false;
    }
  }, [
    presetBaseW,
    presetBaseH,
    plates,
    visibleLayers,
    mask,
    layout,
    themeId,
    getFrameHeightRatio,
    posterTitle,
    posterSubtitle,
    lat,
    lng,
    showPosterCoords,
    showPosterCallouts,
    showPosterBorder,
  ]);

  const handleOpenDownloadFraming = () => {
    setLayersMenuOpen(false);
    setThemeMenuOpen(false);
    setSpinning(false);
    setHoveredLayer(null);
    setPinnedLayer(null);
    if (layout === 'unfold') {
      setLayout('stack');
    }
    setFormatMenuOpen(false);
    setExportStep(1);
  };

  const handleContinueToDownloadStep2 = () => {
    setFormatMenuOpen(false);
    setExportPreviewUrl(null);
    setExportStep(2);
    setTimeout(() => {
      void generateDeconstructPosterPreview();
    }, 60);
  };

  const handleDownloadHighResPoster = async () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;

    setExportingHd(true);
    setExportProgress(5);
    setExportStatus(
      `Preparing ${exportTargetDims.width} × ${exportTargetDims.height}px master PNG…`
    );
    exportingLockRef.current = true;
    try {
      const blob = await renderTiledDeconstructPosterBlob({
        renderer,
        scene,
        camera,
        meshes: meshesRef.current,
        plates,
        visibleLayers,
        mask,
        layout: layout === 'cascade' ? 'cascade' : 'stack',
        themeId,
        width: exportTargetDims.width,
        height: exportTargetDims.height,
        frameHeightRatio: getFrameHeightRatio(),
        title: posterTitle,
        subtitle: posterSubtitle,
        lat,
        lng,
        showCoords: showPosterCoords,
        showCallouts: showPosterCallouts,
        showBorder: showPosterBorder,
        onProgress: (pct, msg) => {
          setExportProgress(pct);
          setExportStatus(msg);
        },
      });
      triggerBlobDownload(
        blob,
        `everycitymap-${citySlug}-${themeId}-6-layers-${exportTargetDims.width}x${exportTargetDims.height}.png`
      );
    } finally {
      exportingLockRef.current = false;
      setExportingHd(false);
    }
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
    bg.addColorStop(0, theme.palette.deconstructBgInner);
    bg.addColorStop(1, theme.palette.deconstructBg);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    return out.toDataURL('image/png');
  }, [theme.palette.deconstructBg, theme.palette.deconstructBgInner]);

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      const snap = exportPreviewUrl ?? captureStackSnapshot();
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

  const handleDownloadUnfoldedPng = async () => {
    const url = await renderUnfoldedSixSheetPng(plates, cityName, themeId, lat, lng);
    triggerDataUrlDownload(
      url,
      `everycitymap-${citySlug}-${themeId}-unfolded-6.png`
    );
  };

  const handleExportCategoryChange = (cat: ExportCategory) => {
    setExportCategory(cat);
    const first = EXPORT_PRESETS.find((p) => p.category === cat);
    if (first) {
      setExportPresetId(first.id);
      setSwapOrient(false);
    }
  };

  const glassPill = theme.isDarkUi
    ? 'border border-white/15 bg-[#151922]/85 text-white shadow-xl backdrop-blur-xl'
    : 'border border-black/8 bg-white/90 text-neutral-900 shadow-[0_6px_26px_rgba(15,23,42,0.10)] backdrop-blur-xl';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden select-none"
      style={{
        background: `radial-gradient(circle at 50% 46%, ${theme.palette.deconstructBgInner} 0%, ${theme.palette.deconstructBg} 100%)`,
      }}
    >
      {/* Top Bar */}
      <div className="pointer-events-none relative z-30 flex items-center justify-between px-5 py-4">
        {/* City & inline 8-Theme Switcher with 3 Color Settings per Theme (aligned to everycitymap.com) */}
        <div className="pointer-events-auto relative">
          <button
            type="button"
            onClick={() => setThemeMenuOpen((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition hover:scale-[1.01] ${glassPill}`}
          >
            <span className="flex items-center gap-0.5">
              {activeColors.map((c, idx) => (
                <span
                  key={idx}
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                  style={{ backgroundColor: c }}
                />
              ))}
            </span>
            <span className="font-semibold">{cityName}</span>
            <span className="opacity-40">·</span>
            <span className="opacity-75">{THEME_SHORT_NAMES[themeId]}</span>
            {reloading ? (
              <Loader2 className="h-3 w-3 animate-spin opacity-70" />
            ) : (
              onChangeTheme && (
                <ChevronDown
                  className={`h-3 w-3 opacity-55 transition-transform ${
                    themeMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              )
            )}
          </button>

          {themeMenuOpen && onChangeTheme && (
            <div
              className={`absolute left-0 top-11 z-40 w-[238px] rounded-2xl p-1.5 shadow-2xl ${glassPill}`}
            >
              <div className="space-y-0.5">
                {DECONSTRUCT_THEME_ORDER.map((tId) => {
                  const isActive = tId === themeId;
                  const dots = getEffectiveThemeColors(tId, themeColorOverrides[tId]);
                  const hasOverride = Boolean(themeColorOverrides[tId]);
                  return (
                    <div key={tId}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => {
                          if (tId !== themeId) onChangeTheme(tId);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                          isActive
                            ? theme.isDarkUi
                              ? 'bg-white/14 font-semibold'
                              : 'bg-black/7 font-semibold'
                            : 'hover:bg-current/6'
                        }`}
                      >
                        <span className="truncate">{THEME_SHORT_NAMES[tId]}</span>
                        <span className="flex items-center gap-1" aria-hidden="true">
                          {dots.map((hex, dotIdx) => (
                            <span
                              key={dotIdx}
                              className="h-2.5 w-2.5 rounded-full ring-1 ring-black/18"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                      </button>

                      {/* 3 Interactive Color Settings right beneath the active theme */}
                      {isActive && onChangeThemeColors && (
                        <div
                          className={`mx-1 my-1 rounded-xl border p-2 ${
                            theme.isDarkUi
                              ? 'border-white/10 bg-white/[0.04]'
                              : 'border-black/8 bg-black/[0.025]'
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-[10px] font-semibold tracking-wider uppercase opacity-55">
                              3 Color Settings
                            </span>
                            {hasOverride && (
                              <button
                                type="button"
                                onClick={() => onChangeThemeColors(tId, undefined)}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium opacity-70 hover:bg-current/10 hover:opacity-100"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                Reset
                              </button>
                            )}
                          </div>

                          {/* 3 Color Slot Tabs: Base / Water / Accent */}
                          <div className="grid grid-cols-3 gap-1">
                            {THEME_COLOR_SLOTS.map((slot) => {
                              const selected = activeColorSlot === slot.index;
                              const curHex = dots[slot.index];
                              return (
                                <button
                                  key={slot.key}
                                  type="button"
                                  onClick={() => setActiveColorSlot(slot.index)}
                                  className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-1.5 text-[10px] transition ${
                                    selected
                                      ? theme.isDarkUi
                                        ? 'bg-white/16 font-semibold text-white'
                                        : 'bg-white font-semibold text-neutral-950 shadow-xs ring-1 ring-black/10'
                                      : 'opacity-75 hover:bg-current/6 hover:opacity-100'
                                  }`}
                                >
                                  <span
                                    className="h-3.5 w-3.5 rounded-full ring-1 ring-black/20"
                                    style={{ backgroundColor: curHex }}
                                  />
                                  <span>{slot.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          {/* Curated Swatches + Native Color Picker for Selected Slot */}
                          <div className="mt-2 flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              {THEME_COLOR_SWATCH_PRESETS[tId][activeColorSlot].map(
                                (presetHex) => {
                                  const isPicked =
                                    dots[activeColorSlot].toLowerCase() ===
                                    presetHex.toLowerCase();
                                  return (
                                    <button
                                      key={presetHex}
                                      type="button"
                                      title={`${THEME_COLOR_SLOTS[activeColorSlot].label}: ${presetHex}`}
                                      onClick={() => {
                                        const next: ThemeColorTriplet = [
                                          dots[0],
                                          dots[1],
                                          dots[2],
                                        ];
                                        next[activeColorSlot] = presetHex;
                                        onChangeThemeColors(tId, next);
                                      }}
                                      className={`h-5 w-5 rounded-full transition hover:scale-110 ${
                                        isPicked
                                          ? 'ring-2 ring-blue-500 ring-offset-1'
                                          : 'ring-1 ring-black/20'
                                      }`}
                                      style={{ backgroundColor: presetHex }}
                                    />
                                  );
                                }
                              )}
                            </div>

                            <label
                              title="Pick custom color"
                              className={`relative flex h-5 cursor-pointer items-center gap-1 rounded-full border px-1.5 text-[9px] font-mono ${
                                theme.isDarkUi
                                  ? 'border-white/20 bg-white/10'
                                  : 'border-black/12 bg-white'
                              }`}
                            >
                              <span>{dots[activeColorSlot].toUpperCase()}</span>
                              <input
                                type="color"
                                value={dots[activeColorSlot]}
                                onChange={(e) => {
                                  const next: ThemeColorTriplet = [
                                    dots[0],
                                    dots[1],
                                    dots[2],
                                  ];
                                  next[activeColorSlot] = e.target.value;
                                  onChangeThemeColors(tId, next);
                                }}
                                className="absolute inset-0 cursor-pointer opacity-0"
                              />
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {layout !== 'unfold' && exportStep === 0 && (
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

          {/* Floating 3D-projected Minimal Callout Tags (hidden during Export Framing) */}
          {exportStep === 0 && (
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
          )}

          {/* EXPORT STEP 1: Live Interactive 3D Poster Framing Overlay (aligned to everycitymap.com) */}
          {exportStep === 1 && (
            <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
              {/* Bright Centered Aspect-Ratio Framing Cutout with Translucent Scrim */}
              <div
                ref={frameBoxRef}
                style={{
                  ...frameBoxStyle,
                  boxShadow: '0 0 0 9999px rgba(10, 12, 16, 0.44)',
                }}
                className="pointer-events-none relative rounded-[2px] border border-white/80 transition-all duration-200"
              >
                {/* Top-left subtle guide text right above cutout */}
                <div className="absolute -top-7 left-0 whitespace-nowrap text-xs font-medium text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]">
                  Drag to rotate · Switch to Move (or Shift+drag) to reposition · Scroll to zoom
                </div>

                {/* Top-center Rotate / Move / Zoom / Reset floating camera pill */}
                <div className="pointer-events-auto absolute -top-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-black/10 bg-white/95 px-2 py-1 text-xs text-neutral-900 shadow-lg backdrop-blur-xl">
                  <button
                    type="button"
                    onClick={() => setFrameTool('rotate')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                      frameTool === 'rotate'
                        ? 'bg-neutral-950 text-white'
                        : 'text-neutral-600 hover:bg-black/6 hover:text-neutral-950'
                    }`}
                  >
                    <Rotate3d className="h-3.5 w-3.5" />
                    <span>Rotate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFrameTool('move')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
                      frameTool === 'move'
                        ? 'bg-neutral-950 text-white'
                        : 'text-neutral-600 hover:bg-black/6 hover:text-neutral-950'
                    }`}
                  >
                    <Move className="h-3.5 w-3.5" />
                    <span>Move</span>
                  </button>
                  <span className="mx-0.5 h-3.5 w-px bg-black/12" />
                  <button
                    type="button"
                    onClick={() => zoomStack(0.8)}
                    title="Zoom out"
                    className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[38px] text-center font-mono text-[11px] font-medium text-neutral-700">
                    {zoomPercent}%
                  </span>
                  <button
                    type="button"
                    onClick={() => zoomStack(-0.8)}
                    title="Zoom in"
                    className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={resetOrbit}
                    title="Reset angle & position"
                    className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Live bottom serif poster title preview inside frame */}
                {posterTitle.trim() && (
                  <div className="absolute bottom-4 left-0 right-0 text-center">
                    <div
                      className={`font-serif text-base font-bold tracking-[0.12em] uppercase ${
                        theme.isDarkUi ? 'text-white/90' : 'text-neutral-900/90'
                      }`}
                    >
                      {posterTitle}
                    </div>
                    {posterSubtitle.trim() && (
                      <div
                        className={`font-mono text-[9px] tracking-wider uppercase ${
                          theme.isDarkUi ? 'text-white/55' : 'text-neutral-600'
                        }`}
                      >
                        {posterSubtitle}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Bottom Floating Framing Controls Pill (matches 05a & 05c reference!) */}
              <div className="pointer-events-auto fixed bottom-5 left-1/2 z-30 -translate-x-1/2">
                {formatMenuOpen && (
                  <div className="mb-3 w-[340px] rounded-2xl border border-black/10 bg-white/98 p-3.5 text-neutral-900 shadow-2xl backdrop-blur-xl">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <SlidersHorizontal className="h-3.5 w-3.5 opacity-70" />
                        Format, size &amp; title
                      </span>
                      <button
                        type="button"
                        onClick={() => setFormatMenuOpen(false)}
                        className="rounded-full bg-neutral-950 px-3 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800"
                      >
                        Done
                      </button>
                    </div>

                    {/* Social / Print / Wallpaper category tabs */}
                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 text-xs">
                      {(
                        [
                          ['social', 'Social', Share2],
                          ['print', 'Print', Printer],
                          ['wallpaper', 'Wallpaper', Monitor],
                        ] as const
                      ).map(([catId, catLabel, Icon]) => (
                        <button
                          key={catId}
                          type="button"
                          onClick={() => handleExportCategoryChange(catId)}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-medium transition ${
                            exportCategory === catId
                              ? 'bg-neutral-950 text-white shadow-xs'
                              : 'text-neutral-600 hover:text-neutral-950'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{catLabel}</span>
                        </button>
                      ))}
                    </div>

                    {/* Size preset selector + portrait/landscape swap */}
                    <div className="mt-2.5 flex items-center gap-1.5">
                      <select
                        value={activePreset.id}
                        onChange={(e) => {
                          setExportPresetId(e.target.value);
                          setSwapOrient(false);
                        }}
                        className="flex-1 rounded-xl border border-black/12 bg-white px-2.5 py-2 text-xs font-medium outline-none focus:border-neutral-950"
                      >
                        {categoryPresets.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} · {p.subtitle}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setSwapOrient((s) => !s)}
                        title="Swap Portrait / Landscape"
                        className="rounded-xl border border-black/12 p-2 text-neutral-700 hover:bg-neutral-100"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Expandable Title & Layout controls */}
                    <button
                      type="button"
                      onClick={() => setTitleEditorOpen((v) => !v)}
                      className="mt-2.5 flex w-full items-center justify-between rounded-xl border border-black/8 px-3 py-2 text-xs font-medium hover:bg-neutral-50"
                    >
                      <span>Title &amp; layout</span>
                      <SlidersHorizontal className="h-3.5 w-3.5 opacity-60" />
                    </button>

                    {titleEditorOpen && (
                      <div className="mt-2 space-y-2 rounded-xl bg-neutral-50 p-2.5 text-xs">
                        <input
                          type="text"
                          value={posterTitle}
                          onChange={(e) => setPosterTitle(e.target.value)}
                          placeholder="City Title"
                          className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-neutral-950"
                        />
                        <input
                          type="text"
                          value={posterSubtitle}
                          onChange={(e) => setPosterSubtitle(e.target.value)}
                          placeholder="Subtitle"
                          className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-neutral-950"
                        />
                        <div className="flex flex-wrap gap-3 pt-0.5 text-[11px]">
                          <label className="flex cursor-pointer items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={showPosterCallouts}
                              onChange={(e) => setShowPosterCallouts(e.target.checked)}
                              className="accent-neutral-950"
                            />
                            Layer callouts
                          </label>
                          <label className="flex cursor-pointer items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={showPosterCoords}
                              onChange={(e) => setShowPosterCoords(e.target.checked)}
                              className="accent-neutral-950"
                            />
                            Coordinates
                          </label>
                          <label className="flex cursor-pointer items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={showPosterBorder}
                              onChange={(e) => setShowPosterBorder(e.target.checked)}
                              className="accent-neutral-950"
                            />
                            Gallery border
                          </label>
                        </div>
                      </div>
                    )}

                    <div className="mt-2.5 text-[10px] text-neutral-500">
                      {presetBaseW.toLocaleString()} × {presetBaseH.toLocaleString()} px · Free 1080p, 300 DPI &amp; up to 8000px HD PNG
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white/96 p-1.5 text-xs text-neutral-900 shadow-2xl backdrop-blur-xl">
                  <button
                    type="button"
                    onClick={() => setFormatMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium hover:bg-black/6"
                  >
                    <Printer className="h-3.5 w-3.5 opacity-70" />
                    <span>{activePreset.name}</span>
                    <ChevronUp
                      className={`h-3.5 w-3.5 opacity-55 transition-transform ${
                        formatMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {onOpenAreaPicker && (
                    <button
                      type="button"
                      onClick={() => {
                        setExportStep(0);
                        setFormatMenuOpen(false);
                        onOpenAreaPicker();
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-3 py-1.5 font-medium text-neutral-800 hover:bg-neutral-200"
                    >
                      <Crop className="h-3.5 w-3.5" />
                      <span>Area</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleContinueToDownloadStep2}
                    className="inline-flex items-center gap-1 rounded-full bg-neutral-950 px-4 py-1.5 font-semibold text-white transition hover:bg-neutral-800"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExportStep(0);
                      setFormatMenuOpen(false);
                    }}
                    title="Exit framing mode"
                    className="rounded-full p-1.5 text-neutral-500 hover:bg-black/6 hover:text-neutral-950"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* EXPORT STEP 2: High-Resolution 8000px Download Modal (aligned to 05d reference, 100% free!) */}
          {exportStep === 2 && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
              onClick={() => !exportingHd && setExportStep(0)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
              >
                {/* Breadcrumb Header */}
                <div className="flex items-center justify-between border-b border-black/8 px-6 py-4">
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      disabled={exportingHd}
                      onClick={() => setExportStep(1)}
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>1. Frame ({activePreset.name})</span>
                    </button>
                    <span className="text-neutral-400">→</span>
                    <span className="rounded-full bg-neutral-950 px-2.5 py-1 font-semibold text-white">
                      2. Download
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={exportingHd}
                    onClick={() => setExportStep(0)}
                    aria-label="Close download modal"
                    className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Title row */}
                <div className="flex items-baseline justify-between px-6 pt-4">
                  <h2 className="text-lg font-bold tracking-tight">
                    {cityName} · 6 Layers
                  </h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    Free · Up to 8000 px
                  </span>
                </div>

                <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 pt-4 md:grid-cols-12">
                  {/* Left Live Framed Poster Preview */}
                  <div className="flex flex-col justify-between md:col-span-6">
                    <div className="relative flex aspect-square max-h-[48vh] w-full items-center justify-center overflow-hidden rounded-xl border border-black/8 bg-neutral-100/70 p-3">
                      {exportPreviewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={exportPreviewUrl}
                          alt={`${cityName} 6-layer poster preview`}
                          className="max-h-full max-w-full rounded-md object-contain shadow-md"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-xs text-neutral-500">
                          <Loader2 className="h-5 w-5 animate-spin text-neutral-800" />
                          <span>Generating framed preview…</span>
                        </div>
                      )}
                      {exportingHd && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 p-4 text-center backdrop-blur-xs">
                          <Loader2 className="h-6 w-6 animate-spin text-neutral-950" />
                          <div className="mt-2 text-xs font-semibold text-neutral-900">
                            {exportStatus}
                          </div>
                          <div className="mt-2 h-1.5 w-48 overflow-hidden rounded-full bg-neutral-200">
                            <div
                              className="h-full rounded-full bg-neutral-950 transition-all duration-200"
                              style={{ width: `${exportProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {onSwitchToFlatExport && (
                      <button
                        type="button"
                        onClick={() => {
                          setExportStep(0);
                          onSwitchToFlatExport();
                        }}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-neutral-950"
                      >
                        <span>Switch to flat map export →</span>
                      </button>
                    )}
                  </div>

                  {/* Right Resolution Tiers & Pack Downloads */}
                  <div className="flex flex-col justify-between gap-4 md:col-span-6">
                    <div className="space-y-2.5">
                      {(
                        [
                          {
                            id: '1080p' as const,
                            title: 'Social Preview · 1080p',
                            badge: 'Fast',
                            dims: `${Math.round(presetBaseW * (1600 / Math.max(presetBaseW, presetBaseH)))} × ${Math.round(presetBaseH * (1600 / Math.max(presetBaseW, presetBaseH)))} px`,
                            desc: 'Ready to share on X, Threads & decks · Instant render.',
                          },
                          {
                            id: 'print' as const,
                            title: `Print Studio · ${activePreset.name}`,
                            badge: '300 DPI',
                            dims: `${Math.round(presetBaseW * (Math.max(4000, Math.min(6000, Math.max(presetBaseW, presetBaseH))) / Math.max(presetBaseW, presetBaseH)))} × ${Math.round(presetBaseH * (Math.max(4000, Math.min(6000, Math.max(presetBaseW, presetBaseH))) / Math.max(presetBaseW, presetBaseH)))} px`,
                            desc: 'Museum wall print resolution with crisp vector callouts.',
                          },
                          {
                            id: '8k' as const,
                            title: 'Ultra HD Gallery · 8000px',
                            badge: '8K Master',
                            dims: `${Math.round(presetBaseW * (8000 / Math.max(presetBaseW, presetBaseH)))} × ${Math.round(presetBaseH * (8000 / Math.max(presetBaseW, presetBaseH)))} px`,
                            desc: 'True tiled 8000px WebGL render · Maximum archival detail.',
                          },
                        ]
                      ).map((tier) => {
                        const selected = exportQuality === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            disabled={exportingHd}
                            onClick={() => setExportQuality(tier.id)}
                            className={`flex w-full flex-col gap-1 rounded-xl border p-3.5 text-left transition ${
                              selected
                                ? 'border-neutral-950 bg-neutral-50/80 ring-1 ring-neutral-950'
                                : 'border-black/12 hover:border-black/30'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold">{tier.title}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  selected
                                    ? 'bg-neutral-950 text-white'
                                    : 'bg-neutral-100 text-neutral-700'
                                }`}
                              >
                                {tier.badge}
                              </span>
                            </div>
                            <div className="font-mono text-[11px] font-medium text-neutral-700">
                              {tier.dims}
                            </div>
                            <div className="text-[11px] text-neutral-500">{tier.desc}</div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={exportingHd}
                        onClick={() => void handleDownloadHighResPoster()}
                        className="flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-65"
                      >
                        {exportingHd ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        <span>
                          {exportingHd
                            ? exportStatus
                            : `Download HD PNG · ${exportTargetDims.width} × ${exportTargetDims.height}`}
                        </span>
                      </button>

                      {/* Bottom Secondary Pack Downloads (6 Transparent PNG Layers .ZIP + Unfolded Atlas) */}
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          disabled={downloadingZip || exportingHd}
                          onClick={() => void handleDownloadZip()}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-black/12 px-3 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-50 disabled:opacity-50"
                        >
                          {downloadingZip ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <FileArchive className="h-3.5 w-3.5 opacity-75" />
                          )}
                          <span>6 PNG Layers (.ZIP)</span>
                        </button>
                        <button
                          type="button"
                          disabled={exportingHd}
                          onClick={() => void handleDownloadUnfoldedPng()}
                          className="flex items-center justify-center gap-1.5 rounded-xl border border-black/12 px-3 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-50 disabled:opacity-50"
                        >
                          <Grid2x2 className="h-3.5 w-3.5 opacity-75" />
                          <span>Unfolded 2×3 PNG</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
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
                style={{ backgroundColor: activeColors[0] }}
                className={`group relative aspect-[4/3] cursor-pointer overflow-hidden rounded-xl transition-all duration-300 hover:-translate-y-1 ${
                  theme.isDarkUi
                    ? 'ring-1 ring-white/12 shadow-[0_18px_46px_rgba(0,0,0,0.48)] hover:shadow-[0_24px_56px_rgba(0,0,0,0.65)]'
                    : 'ring-1 ring-black/6 shadow-[0_14px_38px_rgba(15,23,42,0.10)] hover:shadow-[0_22px_52px_rgba(15,23,42,0.16)]'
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

      {/* Bottom Floating Studio Control Bar (hidden while in Framing / Download modal) */}
      {exportStep === 0 && (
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

              {/* Area Box Picker — opens live interactive map box-selection (aligned to everycitymap.com) */}
              {onOpenAreaPicker && (
                <button
                  type="button"
                  disabled={reloading}
                  onClick={() => {
                    setLayersMenuOpen(false);
                    setThemeMenuOpen(false);
                    onOpenAreaPicker();
                  }}
                  title="Select custom map area for 6 layers"
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium opacity-80 hover:bg-current/8 hover:opacity-100"
                >
                  {reloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Crop className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden md:inline">Area</span>
                </button>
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
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium opacity-85 hover:opacity-100"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Layers · {activeLayerCount}</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>

            {layersMenuOpen && (
              <div
                className={`absolute bottom-12 right-0 w-[290px] rounded-2xl p-3.5 shadow-2xl ${glassPill}`}
              >
                {/* Header: Urban Strata (6/6) + quick icon shortcuts */}
                <div className="mb-3 flex items-center justify-between">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Layers className="h-3.5 w-3.5 opacity-70" />
                    <span>
                      Urban Strata ({activeLayerCount}/{plates.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSpinning((s) => !s)}
                      title="360° Auto-spin"
                      aria-label="360° Auto-spin icon"
                      className={`rounded-lg p-1.5 transition ${
                        spinning
                          ? theme.isDarkUi
                            ? 'bg-white text-neutral-950'
                            : 'bg-neutral-950 text-white'
                          : 'opacity-65 hover:bg-current/10 hover:opacity-100'
                      }`}
                    >
                      <RotateCw className={`h-3.5 w-3.5 ${spinning ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={resetOrbit}
                      title="Reset 3D angle"
                      aria-label="Reset 3D angle icon"
                      className="rounded-lg p-1.5 opacity-65 transition hover:bg-current/10 hover:opacity-100"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 3D Motion & Angle Quick Controls: 360° Auto-spin + Reset 3D angle */}
                {layout !== 'unfold' && (
                  <div className="mb-3 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSpinning((s) => !s)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
                        spinning
                          ? theme.isDarkUi
                            ? 'border-white bg-white text-neutral-950'
                            : 'border-neutral-950 bg-neutral-950 text-white'
                          : theme.isDarkUi
                            ? 'border-white/14 bg-white/[0.04] hover:bg-white/10'
                            : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
                      }`}
                    >
                      <RotateCw className={`h-3 w-3 ${spinning ? 'animate-spin' : ''}`} />
                      <span>360° Auto-spin</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetOrbit}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition ${
                        theme.isDarkUi
                          ? 'border-white/14 bg-white/[0.04] hover:bg-white/10'
                          : 'border-black/10 bg-black/[0.03] hover:bg-black/[0.07]'
                      }`}
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset 3D angle</span>
                    </button>
                  </div>
                )}

                {/* Spread Slider (0–100%) controlling vertical separation between 3D layers */}
                {layout !== 'unfold' && (
                  <div className="mb-3.5 flex items-center gap-2.5">
                    <label
                      htmlFor="deconstruct-spread-slider"
                      className="text-[11px] font-medium opacity-70"
                    >
                      Spread
                    </label>
                    <input
                      id="deconstruct-spread-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={spread}
                      onChange={(e) => setSpread(Number(e.target.value))}
                      className={`h-1.5 flex-1 cursor-pointer appearance-none rounded-full ${
                        theme.isDarkUi
                          ? 'bg-white/20 accent-white'
                          : 'bg-black/15 accent-neutral-950'
                      }`}
                    />
                    <span className="w-8 text-right font-mono text-[11px] font-semibold opacity-80">
                      {spread}%
                    </span>
                  </div>
                )}

                {/* 2-Column 6-Layer Toggle Grid (06 Streets down to 01 Terrain, aligned to reference) */}
                <div className="grid grid-cols-2 gap-1.5">
                  {[...plates].reverse().map((pl) => {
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
                        className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-left text-[11px] transition ${
                          checked
                            ? theme.isDarkUi
                              ? 'bg-white/12 font-semibold text-white'
                              : 'bg-black/[0.06] font-semibold text-neutral-900'
                            : 'opacity-40 hover:bg-current/6 hover:opacity-75'
                        }`}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: pl.dotColor }}
                        />
                        <span className="font-mono text-[10px] opacity-55">
                          {pl.index}
                        </span>
                        <span className="truncate">{pl.shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Primary Download Button — opens 2-Step Framing & up-to-8000px HD Export Studio! */}
          <button
            type="button"
            disabled={downloadingZip || reloading}
            onClick={handleOpenDownloadFraming}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold transition ${
              theme.isDarkUi
                ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                : 'bg-neutral-950 text-white hover:bg-neutral-800'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>
      )}
    </div>
  );
}
