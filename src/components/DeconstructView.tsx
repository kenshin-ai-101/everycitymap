/**
 * [INPUT]: 依赖 three 的 WebGL 渲染，依赖 @/lib/themes 的主题工具，依赖 @/lib/sectionAxes 的剖面切分轴，依赖 @/lib/sectionGeometry 的层数几何，
 *          依赖 @/lib/deconstructPoster 的海报合成与 @/lib/exportEngine 的展开图集/ZIP，依赖 @/lib/holidayFrames，依赖 ./I18nProvider 的 useI18n
 * [OUTPUT]: 对外提供 DeconstructView 组件
 * [POS]: components 的城市剖面视图（Stack/Cascade/Unfold，网格随层数自适应）与两步导出，由 StudioWorkspace 在拆解完成后挂载；
 *        地形高程按捕获区域缓存并绑定 Three.js 材质，导出标题随城市变化重置
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Crop,
  Download,
  FileArchive,
  Film,
  Frame,
  Gift,
  Globe,
  Lamp,
  Landmark,
  Layers,
  Loader2,
  Maximize2,
  Monitor,
  Mountain,
  Move,
  Pause,
  Play,
  RefreshCw,
  Rotate3d,
  RotateCcw,
  RotateCw,
  Scissors,
  Share2,
  SlidersHorizontal,
  Sparkles,
  TreePine,
  Video,
  Wand2,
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
} from '@/lib/themes';
import { EXPORT_PRESETS } from '@/lib/exportPresets';
import {
  downloadDeconstructZipPack,
  formatCoordinates,
  renderUnfoldedSheetPng,
  triggerBlobDownload,
  triggerDataUrlDownload,
} from '@/lib/exportEngine';
import {
  renderTiledDeconstructPosterBlob,
  renderTiledDeconstructPosterCanvas,
  renderUnfoldedDeconstructPosterBlob,
  renderUnfoldedDeconstructPosterCanvas,
} from '@/lib/deconstructPoster';
import {
  GIFT_MARK_OPTIONS,
  GIFT_NOTE_PRESETS,
  getGiftMarkSymbol,
  HOLIDAY_GREETING_PRESETS,
  HOLIDAY_THEME_LIST,
  HOLIDAY_THEMES,
  type GiftMarkId,
  type HolidayFrameId,
} from '@/lib/holidayFrames';
import { useI18n } from './I18nProvider';
import { computeTierDims, TIER_HAS_SIGNATURE, type ExportTier } from '@/lib/exportTiers';
import {
  chooseSectionGrid,
  sectionCenter,
  sectionGapScale,
  stackCameraDistance,
} from '@/lib/sectionGeometry';
import { ALL_SECTION_LAYERS, SECTION_AXIS_IDS } from '@/lib/sectionAxes';
import {
  ADVANCED_EFFECT_IDS,
  BOOK_PAGE_SCALE,
  BOOK_PIVOT_Y,
  BOOK_TILT_RX,
  DEM_COLS,
  DEM_ROWS,
  PLATE_H,
  PLATE_SEG_X,
  PLATE_SEG_Y,
  PLATE_W,
  computePlateRestTransform,
  createEnhancedPlateShaderMaterial,
  createStageEffectProps,
  getDioramaAmplitude,
  getLayoutCameraPreset,
  getSpreadCameraExtra,
  isAdvancedEffect,
  type AdvancedEffectId,
  type StageEffectPropsRig,
} from '@/lib/deconstructEffects';
import {
  createFallbackHeightmap,
  sampleElevationHeightmap,
  type DemHeightmapData,
  type TerrainKind,
} from '@/lib/demHeightmap';
import {
  recordDeconstructGif,
  recordDeconstructVideo,
} from '@/lib/deconstructRecorder';
import {
  exportDeconstructHdVideo,
  isWebCodecsVideoSupported,
} from '@/lib/videoExporter';
import { buildFlightPath, sampleFlightPath, type FlightSample } from '@/lib/flightPath';
import type { GrowthFilm } from '@/lib/growthFilm';
import { getSlabReliefAmp } from '@/lib/deconstructSlab';
import { createThreeRendererWithFallback } from '@/lib/webglSupport';
import { LanguageSwitcher } from './LanguageSwitcher';
import { renderProgressText } from '@/lib/i18n';
import { HolidayCardOverlay } from './HolidayCardOverlay';
import { LIGHTBOX_BRIGHTNESS_STEPS, LightboxGalleryRig } from './LightboxGalleryRig';
import { ShareModal } from './ShareModal';
import { FormatCompareModal } from './FormatCompareModal';
import type {
  BBox,
  CutawayStyle,
  DeconstructLayerId,
  SectionAxisId,
  DeconstructLayout,
  DeconstructPlate,
  ExportCategory,
  PlateMaskShape,
  ReelChoreography,
  ThemeColorOverrides,
  ThemeColorTriplet,
  ThemeId,
} from '@/lib/types';

interface DeconstructViewProps {
  citySlug: string;
  cityName: string;
  country?: string;
  themeId: ThemeId;
  themeColorOverrides: ThemeColorOverrides;
  lat: number;
  lng: number;
  shareUrl?: string;
  plates: DeconstructPlate[];
  /** 与图板同取景的 GHSL 建成区十年帧序列；缺失时沙盘不显示生长膜 */
  growthFilm?: GrowthFilm | null;
  reloading?: boolean;
  /** 当前剖面切分轴；切换时由 StudioWorkspace 重新截取图板 */
  sectionAxis?: SectionAxisId;
  onChangeSectionAxis?: (axis: SectionAxisId) => void;
  onChangeTheme?: (nextTheme: ThemeId) => void;
  onChangeThemeColors?: (tId: ThemeId, nextColors?: ThemeColorTriplet) => void;
  onOpenAreaPicker?: () => void;
  onSwitchToFlatExport?: (opts?: {
    holidayFrame?: HolidayFrameId;
    holidayGreeting?: string;
  }) => void;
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
 * 按当前图板遮罩形状裁切 GHSL 生长胶片帧，保证圆形与有机岛屿沙盘不露出矩形四角。
 */
function createMaskedFilmCanvas(
  source: HTMLCanvasElement,
  mask: PlateMaskShape
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (mask === 'organic') {
    ctx.drawImage(source, 0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.translate(w * 0.5, h * 0.5);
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
    return canvas;
  }

  if (mask === 'circle') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, h * 0.475, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(source, 0, 0, w, h);
    ctx.restore();
    return canvas;
  }

  const scale = w / 2400;
  const pad = 5 * scale;
  const radius = 16 * scale;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);
  ctx.clip();
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();
  return canvas;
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
  country = '',
  themeId,
  themeColorOverrides,
  lat,
  lng,
  shareUrl,
  plates,
  growthFilm = null,
  reloading = false,
  sectionAxis = 'vertical',
  onChangeSectionAxis,
  onChangeTheme,
  onChangeThemeColors,
  onOpenAreaPicker,
  onSwitchToFlatExport,
  onClose,
}: DeconstructViewProps) {
  const { m, fmt } = useI18n();
  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const activeColors = useMemo(
    () => getEffectiveThemeColors(themeId, themeColorOverrides[themeId]),
    [themeId, themeColorOverrides]
  );
  const [layout, setLayout] = useState<DeconstructLayout>('stack');
  const [cutawayStyle, setCutawayStyle] = useState<CutawayStyle>('diagonal');
  const [lightboxLit, setLightboxLit] = useState<boolean>(true);
  const [lightboxBrightness, setLightboxBrightness] = useState<number>(1.0);
  const [bookPageIdx, setBookPageIdx] = useState<number>(() => Math.max(0, plates.length - 5));
  const [bookAutoFlip, setBookAutoFlip] = useState<boolean>(false);
  const [effectsMenuOpen, setEffectsMenuOpen] = useState(false);
  const [reelMenuOpen, setReelMenuOpen] = useState(false);
  const [growthPlaying, setGrowthPlaying] = useState(false);
  const [reelChoreography, setReelChoreography] = useState<ReelChoreography>('growth');
  const [recordingKind, setRecordingKind] = useState<null | 'video' | 'gif' | 'hd'>(null);
  const [filmOn, setFilmOn] = useState(true);
  const [filmPlaying, setFilmPlaying] = useState(false);
  const [filmTimelineState, setFilmTimelineState] = useState<{
    film: GrowthFilm | null;
    progress: number;
  }>({ film: null, progress: 1 });
  const filmProgress =
    filmTimelineState.film === growthFilm ? filmTimelineState.progress : 1;
  const [recordingProgress, setRecordingProgress] = useState(0);
  const demRegionKey = `${plates[0]?.bbox?.join(',') ?? `${lng},${lat}`}`;
  const [demDataState, setDemDataState] = useState<{
    regionKey: string;
    data: DemHeightmapData;
  } | null>(null);
  const demData = demDataState?.regionKey === demRegionKey ? demDataState.data : null;
  const usesDem = layout === 'diorama' || layout === 'slab';
  const demLoading = usesDem && !demData;
  const [mask, setMask] = useState<PlateMaskShape>('plate');
  const [spinning, setSpinning] = useState(false);
  const [spread, setSpread] = useState<number>(78);
  const isUnfold = layout === 'unfold';
  const unfoldGrid = useMemo(() => chooseSectionGrid(plates.length, 1.6), [plates.length]);
  const [visibleLayers, setVisibleLayers] = useState<Record<DeconstructLayerId, boolean>>(
    () =>
      Object.fromEntries(ALL_SECTION_LAYERS.map((l) => [l.id, true])) as Record<DeconstructLayerId, boolean>
  );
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
  const [unfoldZoom, setUnfoldZoom] = useState(1);
  const [unfoldPan, setUnfoldPan] = useState({ x: 0, y: 0 });
  const unfoldDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [sizeDropdownOpen, setSizeDropdownOpen] = useState(false);
  const [titleEditorOpen, setTitleEditorOpen] = useState(false);
  const [holidayMenuOpen, setHolidayMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [exportCategory, setExportCategory] = useState<ExportCategory>('print');
  const [exportPresetId, setExportPresetId] = useState<string>('print-square-18');
  const [swapOrient, setSwapOrient] = useState(false);
  const [exportQuality, setExportQuality] = useState<ExportTier>('1080p');
  const [showCityName, setShowCityName] = useState(true);
  const [posterTitle, setPosterTitle] = useState(cityName);
  const [posterTitleCityName, setPosterTitleCityName] = useState(cityName);
  const [posterSubtitle, setPosterSubtitle] = useState('');
  const [showPosterCoords, setShowPosterCoords] = useState(true);
  const [showPosterCallouts, setShowPosterCallouts] = useState(true);
  const showPosterBorder = true;
  const [giftMark, setGiftMark] = useState<GiftMarkId>('none');
  const [holidayFrame, setHolidayFrame] = useState<HolidayFrameId>('none');
  const [holidayGreeting, setHolidayGreeting] = useState('Merry Christmas 2026');
  const [exportPreviewUrl, setExportPreviewUrl] = useState<string | null>(null);
  const [exportingHd, setExportingHd] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [downloadToast, setDownloadToast] = useState<string | null>(null);
  const [sharePosterDataUrl, setSharePosterDataUrl] = useState<string | null>(null);
  const [postDownloadBanner, setPostDownloadBanner] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showDownloadToast = useCallback((msg: string) => {
    setDownloadToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setDownloadToast(null);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const resolvedShareUrl = useMemo(() => {
    if (shareUrl) return shareUrl;
    if (typeof window !== 'undefined') return window.location.href;
    return `https://everycitymap.com/studio/${citySlug}`;
  }, [shareUrl, citySlug]);

  const coordinatesFormatted = useMemo(
    () => formatCoordinates(lat, lng),
    [lat, lng]
  );

  if (cityName !== posterTitleCityName) {
    setPosterTitleCityName(cityName);
    setPosterTitle(cityName);
  }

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
  const propsRigRef = useRef<StageEffectPropsRig | null>(null);
  const slabLabelRef = useRef({ title: cityName, subtitle: coordinatesFormatted });
  const demDataRef = useRef<DemHeightmapData | null>(null);
  const growthStartMsRef = useRef<number>(0);
  const poseAndRenderFrameRef = useRef<
    ((t: number, choreography: ReelChoreography) => HTMLCanvasElement | null) | null
  >(null);
  const setExportViewportRef = useRef<
    ((size: { width: number; height: number } | null) => void) | null
  >(null);
  const filmMeshRef = useRef<THREE.Mesh | null>(null);
  const filmTexturesRef = useRef<THREE.Texture[]>([]);
  const filmProgressRef = useRef(1);
  const frameBadgeRef = useRef<string | undefined>(undefined);
  const filmOnRef = useRef(filmOn);
  const filmPlayingRef = useRef(filmPlaying);
  const growthFilmRef = useRef<GrowthFilm | null>(growthFilm);
  const hoverSourceRef = useRef<'none' | 'pill' | 'canvas'>('none');
  const cameraOrbitRef = useRef({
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

  const activeAccentColorRef = useRef(activeColors[2]);
  const layoutRef = useRef(layout);
  const cutawayStyleRef = useRef(cutawayStyle);
  const lightboxLitRef = useRef(lightboxLit);
  const lightboxBrightnessRef = useRef(lightboxBrightness);
  const bookPageIdxRef = useRef(bookPageIdx);
  const bookAutoFlipRef = useRef(bookAutoFlip);
  const bookAutoStartMsRef = useRef<number>(0);
  const growthPlayingRef = useRef(growthPlaying);
  const maskRef = useRef(mask);
  const spinningRef = useRef(spinning);
  const spreadRef = useRef(spread);
  const visibleLayersRef = useRef(visibleLayers);
  const focusedLayerRef = useRef(focusedLayer);
  const hoveredLayerRef = useRef(hoveredLayer);
  const exportStepRef = useRef(exportStep);
  const frameToolRef = useRef(frameTool);
  useLayoutEffect(() => {
    activeAccentColorRef.current = activeColors[2];
    filmOnRef.current = filmOn;
    filmPlayingRef.current = filmPlaying;
    growthFilmRef.current = growthFilm;
    layoutRef.current = layout;
    cutawayStyleRef.current = cutawayStyle;
    lightboxLitRef.current = lightboxLit;
    lightboxBrightnessRef.current = lightboxBrightness;
    bookPageIdxRef.current = bookPageIdx;
    bookAutoFlipRef.current = bookAutoFlip;
    growthPlayingRef.current = growthPlaying;
    if (demData) demDataRef.current = demData;
    maskRef.current = mask;
    spinningRef.current = spinning;
    spreadRef.current = spread;
    visibleLayersRef.current = visibleLayers;
    focusedLayerRef.current = focusedLayer;
    hoveredLayerRef.current = hoveredLayer;
    exportStepRef.current = exportStep;
    frameToolRef.current = frameTool;
  }, [
    activeColors, layout, cutawayStyle, lightboxLit, lightboxBrightness, bookPageIdx,
    bookAutoFlip, growthPlaying, demData, mask, spinning, spread, visibleLayers,
    focusedLayer, hoveredLayer, exportStep, frameTool, filmOn, filmPlaying, growthFilm,
  ]);

  // 新生长胶片到达时重置时间轴到最新年份（仅依赖 growthFilm，切换遮罩不丢进度）
  useEffect(() => {
    filmProgressRef.current = 1;
  }, [growthFilm]);

  // 生长胶片帧序列 → 按当前遮罩裁切后的 Three.js 纹理（卸载与切换时释放全部 GPU 纹理）
  useEffect(() => {
    const nextTextures = (growthFilm?.frames ?? []).map((frame) => {
      const masked = createMaskedFilmCanvas(frame, mask);
      const tex = new THREE.CanvasTexture(masked);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      return tex;
    });
    filmTexturesRef.current = nextTextures;
    return () => {
      nextTextures.forEach((t) => t.dispose());
      if (filmTexturesRef.current === nextTextures) {
        filmTexturesRef.current = [];
      }
    };
  }, [growthFilm, mask]);

  // Dispose the previous regional DEM when the captured area changes or the view unmounts.
  useEffect(() => {
    return () => {
      demDataRef.current?.texture.dispose();
      demDataRef.current = null;
    };
  }, [demRegionKey]);

  // Lazily sample real 30m Mapterhorn DEM elevation grid when user opens 3D Relief Diorama!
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
        demDataRef.current = sampled;
        // Bind live 16-bit DEM texture onto all plate shaders immediately
        meshesRef.current.forEach((mesh) => {
          const mat = mesh.material as THREE.ShaderMaterial;
          if (mat.uniforms.uHeightMap) {
            mat.uniforms.uHeightMap.value = sampled.texture;
            mat.needsUpdate = true;
          }
        });
        const amp = getDioramaAmplitude(sampled.suggestedReliefAmplitude);
        propsRigRef.current?.rebuildDioramaPlinth(sampled, amp, maskRef.current);
        propsRigRef.current?.rebuildSlab(sampled, maskRef.current);
      });
    return () => {
      cancelled = true;
    };
  }, [usesDem, demData, demRegionKey, plates, lat, lng]);

  // Keep solid Diorama plinth & Paper Slab skirt synced whenever Mask shape changes
  useEffect(() => {
    if (!usesDem || !demData) return;
    const amp = getDioramaAmplitude(demData.suggestedReliefAmplitude);
    propsRigRef.current?.rebuildDioramaPlinth(demData, amp, mask);
    propsRigRef.current?.rebuildSlab(demData, mask);
  }, [usesDem, demData, mask]);

  // Museum placard on the Paper Slab carries the artwork title & coordinates (never UI language)
  useEffect(() => {
    slabLabelRef.current = { title: cityName, subtitle: coordinatesFormatted };
    propsRigRef.current?.setSlabLabel(cityName, coordinatesFormatted);
  }, [cityName, coordinatesFormatted]);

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

  const exportTierDims = useMemo(
    () => computeTierDims(activePreset, presetBaseW, presetBaseH, 'section'),
    [activePreset, presetBaseW, presetBaseH]
  );

  const exportTargetDims = exportTierDims[exportQuality];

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
    () => plates.filter((pl) => visibleLayers[pl.id]).length,
    [plates, visibleLayers]
  );

  // Initialize unified Three.js Scene for all 10 3D modes (zero teardown when morphing between 3D effects!)
  useEffect(() => {
    if (isUnfold) return;
    const container = mountRef.current;
    if (!container) return;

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
    if (!renderer) {
      queueMicrotask(() => setLayout('unfold'));
      return;
    }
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

    // 4:3 Subdivided Architectural Plate geometry (supports flat, real 3D DEM relief & spherical orbital dome!)
    const plateW = PLATE_W;
    const plateH = PLATE_H;
    const planeGeom = new THREE.PlaneGeometry(plateW, plateH, PLATE_SEG_X, PLATE_SEG_Y);
    const hitPlaneGeom = new THREE.PlaneGeometry(plateW, plateH);
    const fanHitPlaneGeom = new THREE.PlaneGeometry(plateW, plateH);
    fanHitPlaneGeom.translate(plateW * 0.5, 0, 0);
    const shadowGeom = new THREE.PlaneGeometry(plateW * 1.07, plateH * 1.07);
    const group = new THREE.Group();
    group.position.y = 0.50;
    scene.add(group);

    // Sculpted 3D stage props for Crystal Block, Book Fan, Helix Axis, Exploded Blueprint, Diorama Plinth, Lightbox & Orbital Dome
    const propsRig = createStageEffectProps(
      plates.length,
      theme.isDarkUi,
      activeAccentColorRef.current
    );
    group.add(propsRig.root);
    propsRigRef.current = propsRig;

    const meshMap = new Map<DeconstructLayerId, THREE.Mesh>();
    const shadowMap = new Map<DeconstructLayerId, THREE.Mesh>();
    const hitMeshMap = new Map<DeconstructLayerId, THREE.Mesh>();

    // 1×1 transparent placeholder texture until masked HD + blur canvases finish building
    const blankCanvas = document.createElement('canvas');
    blankCanvas.width = 1;
    blankCanvas.height = 1;
    const blankTex = new THREE.CanvasTexture(blankCanvas);
    blankTex.colorSpace = THREE.SRGBColorSpace;

    // Neutral flat 1×1 16-bit heightmap texture (B=128 -> zero neutral curvature) until real DEM loads
    const flatHeightData = new Uint8Array([0, 0, 128, 255]);
    const flatHeightTex = new THREE.DataTexture(flatHeightData, 1, 1, THREE.RGBAFormat);
    flatHeightTex.minFilter = THREE.NearestFilter;
    flatHeightTex.magFilter = THREE.NearestFilter;
    flatHeightTex.needsUpdate = true;
    const initHeightTex = demDataRef.current?.texture ?? flatHeightTex;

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
    const focusBackingMesh = new THREE.Mesh(hitPlaneGeom, focusBackingMat);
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
      sMesh.position.y = (idx - sectionCenter(plates.length)) * 0.34 * sectionGapScale(plates.length) - 0.04;
      sMesh.renderOrder = idx * 2;
      group.add(sMesh);
      shadowMap.set(plate.id, sMesh);

      const mat = createEnhancedPlateShaderMaterial(
        blankTex,
        initHeightTex,
        plate.opaque,
        theme.isDarkUi
      );
      const mesh = new THREE.Mesh(planeGeom, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = (idx - sectionCenter(plates.length)) * 0.34 * sectionGapScale(plates.length);
      mesh.renderOrder = idx * 2 + 1;
      mesh.userData.layerId = plate.id;
      group.add(mesh);
      meshMap.set(plate.id, mesh);

      // Static rest-position hit plane for 100% zero-flicker raycasting when a plate floats up!
      const hMesh = new THREE.Mesh(hitPlaneGeom, hitMat);
      hMesh.rotation.x = -Math.PI / 2;
      hMesh.position.y = (idx - sectionCenter(plates.length)) * 0.34 * sectionGapScale(plates.length);
      hMesh.userData.layerId = plate.id;
      group.add(hMesh);
      hitMeshMap.set(plate.id, hMesh);
    });
    meshesRef.current = meshMap;
    shadowMeshesRef.current = shadowMap;

    // If DEM already cached from prior toggle, rebuild plinth immediately
    if (demDataRef.current && (layoutRef.current === 'diorama' || layoutRef.current === 'slab')) {
      const amp = getDioramaAmplitude(demDataRef.current.suggestedReliefAmplitude);
      propsRig.rebuildDioramaPlinth(demDataRef.current, amp, maskRef.current);
      propsRig.rebuildSlab(demDataRef.current, maskRef.current);
    }
    propsRig.setSlabLabel(slabLabelRef.current.title, slabLabelRef.current.subtitle);

    // 生长膜：与顶层图板同几何同起伏，用年代交叉淡入表现 GHSL 建成区扩张
    const filmMat = createEnhancedPlateShaderMaterial(
      blankTex,
      initHeightTex,
      false,
      theme.isDarkUi
    );
    const filmMesh = new THREE.Mesh(planeGeom, filmMat);
    filmMesh.rotation.x = -Math.PI / 2;
    filmMesh.visible = false;
    filmMesh.renderOrder = 200;
    group.add(filmMesh);
    filmMeshRef.current = filmMesh;

    const updateGrowthFilm = (
      curLayout: Exclude<DeconstructLayout, 'unfold'>,
      spreadRatio: number,
      reliefBaseAmp: number
    ) => {
      const textures = filmTexturesRef.current;
      const film = growthFilmRef.current;
      const show =
        Boolean(film) &&
        textures.length > 1 &&
        filmOnRef.current &&
        (curLayout === 'slab' || curLayout === 'diorama');
      filmMesh.visible = show;
      if (!show || !film) {
        frameBadgeRef.current = undefined;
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

      const p = Math.max(0, Math.min(1, filmProgressRef.current)) * (textures.length - 1);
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
      frameBadgeRef.current = String(Math.round(y0 + (y1 - y0) * mix));
    };

    // Pointer orbit + zero-flicker 3D hover raycasting
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let dragging = false;
    let movedDuringDrag = false;
    let lastX = 0;
    let lastY = 0;

    const updateCanvasHover = (clientX: number, clientY: number) => {
      if (dragging || hoverSourceRef.current === 'pill' || exportStepRef.current !== 0) return;
      if (layoutRef.current === 'fan') {
        domEl.style.cursor = 'pointer';
        return;
      }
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
    const onPointerUp = (e: PointerEvent) => {
      const wasClick = dragging && !movedDuringDrag;
      dragging = false;
      domEl.style.cursor = hoveredLayerRef.current || layoutRef.current === 'fan' ? 'pointer' : 'grab';
      if (wasClick) {
        if (layoutRef.current === 'fan' && exportStepRef.current === 0) {
          // Click right half of open hardcover book -> flip forward 1 page; click left half -> flip backward 1 page!
          const rect = domEl.getBoundingClientRect();
          const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
          setBookAutoFlip(false);
          setBookPageIdx((cur) =>
            relX >= 0.5
              ? (cur - 1 + plates.length) % plates.length
              : (cur + 1) % plates.length
          );
          return;
        }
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

    // Animation loop (drives all 10 3D layouts, viewport-safe spread framing, Lightbox ON/OFF lantern, & opaque S-curve Art-Book!)
    let rafId = 0;
    let frameCount = 0;
    const startClockMs = performance.now();
    let lastFrameMs = startClockMs;
    const tempVec = new THREE.Vector3();
    const xAxisVec = new THREE.Vector3(1, 0, 0);
    let smoothLightPower = lightboxLitRef.current ? 1.0 : 0.0;
    let smoothSpreadCamExtra = getSpreadCameraExtra(
      layoutRef.current === 'unfold' ? 'stack' : layoutRef.current,
      Math.max(0, Math.min(1, spreadRef.current / 100))
    );
    const bookTurnProg = new Float32Array(plates.length);
    const bookTurnVel = new Float32Array(plates.length);

    const applyScenePose = (pose: {
      curLayout: Exclude<DeconstructLayout, 'unfold'>;
      spreadRatio: number;
      cutStyle: CutawayStyle;
      focus: DeconstructLayerId | null;
      growthCycleT: number | null;
      timeSec: number;
      dtSec: number;
      snap: boolean;
    }) => {
      const { curLayout, spreadRatio, cutStyle, focus, growthCycleT, timeSec, dtSec, snap } = pose;
      const curMask = maskRef.current;
      const visMap = visibleLayersRef.current;
      const lerpFactor = snap ? 1.0 : 1 - Math.exp(-12.5 * dtSec);
      const cutModeVal =
        curLayout !== 'cutaway'
          ? 0
          : cutStyle === 'radial'
            ? 2
            : cutStyle === 'step'
              ? 3
              : 1;
      const reliefBaseAmp = demDataRef.current?.suggestedReliefAmplitude ?? 0.24;

      // Smooth cinematic Lightbox ON/OFF + Apple Remote brightness dimmer transition!
      const targetLightPower =
        curLayout === 'lightbox'
          ? lightboxLitRef.current
            ? lightboxBrightnessRef.current
            : 0.0
          : 1.0;
      const lightSpeed = targetLightPower > smoothLightPower ? 5.6 : 4.4;
      smoothLightPower = snap
        ? targetLightPower
        : smoothLightPower + (targetLightPower - smoothLightPower) * (1 - Math.exp(-lightSpeed * dtSec));

      // Compute active opened page index in Art-Book ('fan') mode (hover preview -> auto-flip -> pinned spread)
      let activeBookIdx = bookPageIdxRef.current;
      if (curLayout === 'fan') {
        if (hoveredLayerRef.current) {
          const hIdx = plates.findIndex((p) => p.id === hoveredLayerRef.current);
          if (hIdx >= 0) activeBookIdx = hIdx;
        } else if (bookAutoFlipRef.current && exportStepRef.current === 0) {
          const step = Math.floor(((performance.now() - bookAutoStartMsRef.current) / 1350) % plates.length);
          activeBookIdx = plates.length - 1 - step;
        }
      }

      // First pass: advance flexible paper turn progress & velocities for all pages in Art-Book mode!
      // Spread (0%->100%) smoothly blooms BOTH right & left stacks from pressed-flat folio to sculptural 3D fanned book!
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
            // Staggered kinetic cascade: upper pages lead right->left; lower turned pages lead left->right!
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
        // Gently reset turn progress when not in Art-Book mode so entering 'fan' triggers a lush cascading opening wave!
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

        // Keep static rest hit-plane aligned with rest stack
        const wantHitGeom = curLayout === 'fan' ? fanHitPlaneGeom : hitPlaneGeom;
        if (hMesh.geometry !== wantHitGeom) hMesh.geometry = wantHitGeom;
        hMesh.position.set(rest.x, rest.y, rest.z);
        hMesh.rotation.set(rest.rx, rest.ry, rest.rz);
        hMesh.scale.set(rest.scale, rest.scale, 1);

        const isBookMode = curLayout === 'fan';
        const isFocused = !isBookMode && focus === plate.id;
        const isDimmed = !isBookMode && Boolean(focus) && !isFocused;

        // City Growth Animation sequential wave (0 -> 1 per stratum with smooth cubic-out emergence!)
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
        const targetRx = rest.rx;
        const targetRy = rest.ry;
        const targetRz = rest.rz;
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
        mesh.rotation.x += (targetRx - mesh.rotation.x) * lerpFactor;
        mesh.rotation.y += (targetRy - mesh.rotation.y) * lerpFactor;
        mesh.rotation.z += (targetRz - mesh.rotation.z) * lerpFactor;
        const s = mesh.scale.x + (targetScale - mesh.scale.x) * lerpFactor;
        mesh.scale.set(s, s, 1);

        platePositions.push({
          x: mesh.position.x,
          y: mesh.position.y,
          z: mesh.position.z,
          scale: s,
          visible: true,
        });

        // Render ordering & Z-buffer depth:
        //  - Art-Book ('fan') pages are 100% REAL OPAQUE cotton paper -> hardware depthTest + depthWrite gives exact S-curve occlusion!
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

        // Smooth 60fps shader uniform interpolation for all 10 3D modes!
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
          // Dramatic paper-stack deckle separation as Spread moves 0%->100%
          const spreadStackBoost = 0.65 + spreadRatio * 3.4;
          mat.uniforms.uTurnProgress.value = p;
          mat.uniforms.uTurnVelocity.value = bookTurnVel[idx];
          mat.uniforms.uPageStackZ.value = (zRight * (1 - smoothT) + zLeft * smoothT) * spreadStackBoost;

          // Cast soft moving shadow onto resting right page whenever upper pages arc overhead mid-turn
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

        // Soft drop shadow tracks each plate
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

      // Sync frosted HD backing sheet behind focused transparent plates (NOT needed in Art-Book mode since pages are 100% real opaque paper!)
      const backing = focusBackingRef.current;
      if (backing) {
        const bMat = backing.material as THREE.MeshBasicMaterial;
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
          backing.position.set(
            fm.position.x,
            fm.position.y - (curLayout === 'lightbox' ? 0 : 0.012),
            fm.position.z - (curLayout === 'lightbox' ? 0.012 : 0)
          );
          backing.rotation.copy(fm.rotation);
          backing.scale.set(fm.scale.x, fm.scale.y, 1);
        }
        const targetBackingOp = wantBacking ? 0.90 : 0;
        bMat.opacity += (targetBackingOp - bMat.opacity) * (snap ? 1 : 0.16);
        backing.visible = bMat.opacity > 0.01;
      }

      if (growthCycleT !== null) {
        filmProgressRef.current = growthCycleT;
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
      camera.position.addScaledVector(camRight, panX);
      camera.position.y += panY;
      camera.lookAt(lookTarget);
    };

    // Deterministic HD export viewport: switch WebGL buffer to target resolution, restore afterwards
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

    // Expose deterministic frame poser for 6s Video / 4s Animated GIF / WebCodecs HD studio recorder!
    let cachedFlightKey = '';
    let cachedFlightPath: FlightSample[] = [];
    poseAndRenderFrameRef.current = (t: number, choreography: ReelChoreography) => {
      const curLayout = layoutRef.current;
      if (curLayout === 'unfold') return null;
      const orb = cameraOrbitRef.current;
      const baseYaw = orb.yaw;
      const basePitch = orb.pitch;
      const baseDist = orb.distance;
      const baseLookY = orb.lookY;
      const baseSpread = Math.max(0, Math.min(1, spreadRef.current / 100));

      let yaw = baseYaw;
      let pitch = basePitch;
      let distance = baseDist;
      let lookY = baseLookY;
      let spreadRatio = baseSpread;
      let growthT: number | null = null;

      if (choreography === 'flight') {
        // 纪录片运镜：单调 Hermite 关键帧 + 高斯云台平滑 + 地形视线净空（整段录制只建一次路径）
        const reliefBaseAmp = demDataRef.current?.suggestedReliefAmplitude ?? 0.24;
        const flightKey = `${curLayout}:${baseYaw.toFixed(4)}:${basePitch.toFixed(4)}:${baseDist.toFixed(4)}:${baseLookY.toFixed(4)}:${baseSpread.toFixed(4)}:${reliefBaseAmp.toFixed(4)}:${demDataRef.current ? 'dem' : 'flat'}`;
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
              dem: demDataRef.current,
              amp: reliefAmp,
              surfaceY: group.position.y + topRest.y,
              plateW,
              plateH,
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
        spreadRatio = 0.16 + 0.80 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2));
        yaw = baseYaw + Math.sin(t * Math.PI * 2) * 0.55;
      } else {
        // 'growth': sequential city growth over first 78% + silky orbit throughout
        growthT = Math.min(1, t / 0.82);
        yaw = baseYaw + Math.sin(t * Math.PI * 2) * 0.42 + t * 0.65;
      }

      // 生长膜年代随时间推进：开场压平、收尾前长满
      filmProgressRef.current = Math.max(0, Math.min(1, (t - 0.06) / 0.8));

      const recExtra = getSpreadCameraExtra(curLayout, spreadRatio);
      applyCameraFromOrbit(yaw, pitch, distance + recExtra, lookY, orb.panX, orb.panY);
      applyScenePose({
        curLayout,
        spreadRatio,
        cutStyle: cutawayStyleRef.current,
        focus: null,
        growthCycleT: growthT,
        timeSec: t * 6.0,
        dtSec: 0.016,
        snap: true,
      });
      renderer.render(scene, camera);
      return renderer.domElement;
    };

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (exportingLockRef.current) return;
      frameCount++;

      const curLayout = layoutRef.current;
      if (curLayout === 'unfold') return;
      const curMask = maskRef.current;
      const visMap = visibleLayersRef.current;
      const focus = exportStepRef.current === 0 ? focusedLayerRef.current : null;
      const nowMs = performance.now();
      const dtSec = Math.max(0.004, Math.min(0.06, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      const timeSec = (nowMs - startClockMs) / 1000;

      const orb = cameraOrbitRef.current;
      if (
        (spinningRef.current || growthPlayingRef.current) &&
        !dragging &&
        exportStepRef.current === 0
      ) {
        orb.targetYaw += (growthPlayingRef.current ? 0.17 : 0.25) * dtSec;
      }
      const camLerp = 1 - Math.exp(-7.5 * dtSec);
      const panLerp = 1 - Math.exp(-9.5 * dtSec);
      orb.yaw += (orb.targetYaw - orb.yaw) * camLerp;
      orb.pitch += (orb.targetPitch - orb.pitch) * camLerp;
      orb.distance += (orb.targetDistance - orb.distance) * camLerp;
      orb.lookY += (orb.targetLookY - orb.lookY) * camLerp;
      orb.panX += (orb.targetPanX - orb.panX) * panLerp;
      orb.panY += (orb.targetPanY - orb.panY) * panLerp;

      const curSpreadRatio = Math.max(0, Math.min(1, spreadRef.current / 100));
      const targetSpreadExtra = getSpreadCameraExtra(curLayout, curSpreadRatio);
      smoothSpreadCamExtra += (targetSpreadExtra - smoothSpreadCamExtra) * camLerp;

      applyCameraFromOrbit(
        orb.yaw,
        orb.pitch,
        orb.distance + smoothSpreadCamExtra,
        orb.lookY,
        orb.panX,
        orb.panY
      );

      if (frameCount % 8 === 0 && exportStepRef.current === 1) {
        const baseD = getLayoutCameraPreset(curLayout, plates.length).distance;
        const pct = Math.round((baseD / Math.max(3.5, orb.distance)) * 100);
        setZoomPercent((prev) => (prev === pct ? prev : pct));
      }

      // Compute continuous live City Growth cycle (5.5s loop) when enabled
      let growthCycleT: number | null = null;
      if (growthPlayingRef.current && exportStepRef.current === 0) {
        const elapsed = ((performance.now() - growthStartMsRef.current) / 5500) % 1;
        growthCycleT = elapsed;
      } else if (
        filmPlayingRef.current &&
        filmOnRef.current &&
        growthFilmRef.current &&
        (curLayout === 'slab' || curLayout === 'diorama') &&
        exportStepRef.current === 0
      ) {
        filmProgressRef.current = (filmProgressRef.current + dtSec / 7.0) % 1;
        if (frameCount % 3 === 0) {
          const nextProg = filmProgressRef.current;
          const activeFilm = growthFilmRef.current;
          setFilmTimelineState((prev) =>
            prev.film === activeFilm && Math.abs(prev.progress - nextProg) < 0.003
              ? prev
              : { film: activeFilm, progress: nextProg }
          );
        }
      }

      applyScenePose({
        curLayout,
        spreadRatio: Math.max(0, Math.min(1, spreadRef.current / 100)),
        cutStyle: cutawayStyleRef.current,
        focus,
        growthCycleT,
        timeSec,
        dtSec,
        snap: false,
      });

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
          if (curLayout === 'cascade' || curLayout === 'blueprint') {
            tempVec
              .set(-plateW * 0.42 * hMesh.scale.x, -plateH * 0.38 * hMesh.scale.x, 0)
              .applyMatrix4(hMesh.matrixWorld);
          } else if (curLayout === 'lightbox') {
            tempVec
              .set(plateW * 0.48 * hMesh.scale.x + 0.18, ((plates.indexOf(plate) - sectionCenter(plates.length)) * 0.36), 0)
              .applyMatrix4(hMesh.matrixWorld);
          } else if (curLayout === 'fan') {
            // Evenly spaced Book Chapter Thumb-Index Tabs along the outer right fore-edge of the open hardcover book!
            const pIdx = plates.indexOf(plate);
            const norm = plates.length > 1 ? pIdx / (plates.length - 1) : 0.5;
            const bookPageW = plateW * BOOK_PAGE_SCALE;
            const bookPageH = plateH * BOOK_PAGE_SCALE;
            tempVec.set(bookPageW + 0.28, (norm - 0.5) * bookPageH * 0.88, 0.04);
            tempVec.applyAxisAngle(xAxisVec, BOOK_TILT_RX);
            tempVec.y += BOOK_PIVOT_Y + group.position.y;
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
            visible:
              tempVec.z < 1 &&
              curLayout !== 'cutaway' &&
              (curLayout !== 'diorama' || spreadRef.current > 15),
          });
        }
        setProjectedLabels(nextLabels);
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
      propsRig.dispose();
      propsRigRef.current = null;
      planeGeom.dispose();
      hitPlaneGeom.dispose();
      fanHitPlaneGeom.dispose();
      shadowGeom.dispose();
      groundShadowTex.dispose();
      plateShadowTex.dispose();
      blankTex.dispose();
      flatHeightTex.dispose();
      hitMat.dispose();
      const bMat = focusBackingMesh.material as THREE.MeshBasicMaterial;
      bMat.map?.dispose();
      bMat.dispose();
      filmMat.dispose();
      filmMeshRef.current = null;
      focusBackingRef.current = null;
      meshMap.forEach((mesh) => {
        const mat = mesh.material as THREE.ShaderMaterial;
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
  }, [isUnfold, plates, theme.isDarkUi]);

  // Rebuild crisp HD + optical blur textures & frosted backing whenever plates or mask shape changes
  useEffect(() => {
    if (isUnfold) return;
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
  }, [plates, mask, isUnfold, theme.isDarkUi]);

  // 层数变化即切换了剖面轴：相机回到当前布局在新层数下的预设距离；主题/遮罩变化不触发，保留用户缩放
  useEffect(() => {
    if (layoutRef.current === 'unfold') return;
    cameraOrbitRef.current.targetDistance = getLayoutCameraPreset(layoutRef.current, plates.length).distance;
  }, [plates.length]);

  const handleLayoutChange = (next: DeconstructLayout) => {
    setLayout(next);
    setHoveredLayer(null);
    setPinnedLayer(null);
    hoverSourceRef.current = 'none';
    if (next === 'fan') {
      setBookAutoFlip(false);
      setBookPageIdx(Math.max(0, plates.length - 5));
    } else {
      setBookAutoFlip(false);
    }
    if (next === 'lightbox') {
      setLightboxLit(true);
      setLightboxBrightness(1.0);
    }
    if (next !== 'unfold') {
      const preset = getLayoutCameraPreset(next, plates.length);
      cameraOrbitRef.current.targetYaw = preset.yaw;
      cameraOrbitRef.current.targetPitch = preset.pitch;
      cameraOrbitRef.current.targetDistance = preset.distance;
      cameraOrbitRef.current.targetLookY = preset.lookY;
      cameraOrbitRef.current.targetPanX = 0;
      cameraOrbitRef.current.targetPanY = 0;
    }
  };

  const resetOrbit = () => {
    if (layout === 'unfold') {
      setUnfoldZoom(1);
      setUnfoldPan({ x: 0, y: 0 });
      return;
    }
    const preset = getLayoutCameraPreset(layout, plates.length);
    cameraOrbitRef.current.targetYaw = preset.yaw;
    cameraOrbitRef.current.targetPitch = preset.pitch;
    cameraOrbitRef.current.targetDistance = preset.distance;
    cameraOrbitRef.current.targetLookY = preset.lookY;
    cameraOrbitRef.current.targetPanX = 0;
    cameraOrbitRef.current.targetPanY = 0;
    setZoomPercent(100);
    setHoveredLayer(null);
    setPinnedLayer(null);
    hoverSourceRef.current = 'none';
  };

  const handleToggleGrowthAnimation = () => {
    if (layout === 'unfold') {
      handleLayoutChange('stack');
    }
    setGrowthPlaying((prev) => {
      const next = !prev;
      if (next) {
        growthStartMsRef.current = performance.now();
      }
      return next;
    });
  };

  const handleRecordReel = async (kind: 'video' | 'gif') => {
    if (recordingKind) return;
    if (layout === 'unfold') {
      handleLayoutChange('stack');
      await new Promise((r) => setTimeout(r, 200));
    }
    const poser = poseAndRenderFrameRef.current;
    if (!poser) return;

    setRecordingKind(kind);
    setRecordingProgress(2);
    setHoveredLayer(null);
    setPinnedLayer(null);
    exportingLockRef.current = true;
    try {
      const opts = {
        renderStep: poser,
        choreography: reelChoreography,
        citySlug,
        cityName,
        themeId,
        layoutTag: layout,
        lat,
        lng,
        onProgress: (pct: number) => setRecordingProgress(pct),
        getBadge: () => frameBadgeRef.current,
      };
      if (kind === 'video') {
        const res = await recordDeconstructVideo(opts);
        showDownloadToast(fmt(m.deconstruct.recordedToast, { file: res.filename }));
      } else {
        const res = await recordDeconstructGif(opts);
        showDownloadToast(fmt(m.deconstruct.recordedToast, { file: res.filename }));
      }
      setReelMenuOpen(false);
    } catch {
      showDownloadToast(m.deconstruct.recordUnsupported);
    } finally {
      exportingLockRef.current = false;
      setRecordingKind(null);
      setRecordingProgress(0);
    }
  };

  const handleExportHdVideo = async () => {
    if (recordingKind) return;
    if (layout === 'unfold') {
      handleLayoutChange('stack');
      await new Promise((r) => setTimeout(r, 200));
    }
    const poser = poseAndRenderFrameRef.current;
    if (!poser) return;

    setRecordingKind('hd');
    setRecordingProgress(2);
    setHoveredLayer(null);
    setPinnedLayer(null);
    exportingLockRef.current = true;
    try {
      const base = {
        renderStep: poser,
        choreography: reelChoreography,
        citySlug,
        cityName,
        themeId,
        layoutTag: layout,
        lat,
        lng,
        onProgress: (pct: number) => setRecordingProgress(pct),
        getBadge: () => frameBadgeRef.current,
      };
      // 浏览器不支持 WebCodecs 时回退到实时 MediaRecorder 录制
      const res = isWebCodecsVideoSupported()
        ? await exportDeconstructHdVideo({
            ...base,
            beginViewport: (size) => setExportViewportRef.current?.(size),
            endViewport: () => setExportViewportRef.current?.(null),
          })
        : await recordDeconstructVideo(base);
      showDownloadToast(fmt(m.deconstruct.recordedToast, { file: res.filename }));
      setReelMenuOpen(false);
    } catch {
      showDownloadToast(m.deconstruct.recordUnsupported);
    } finally {
      exportingLockRef.current = false;
      setRecordingKind(null);
      setRecordingProgress(0);
    }
  };

  const zoomStack = (delta: number) => {
    if (layout === 'unfold') {
      setUnfoldZoom((z) =>
        Math.max(0.55, Math.min(1.85, Number((z - delta * 0.14).toFixed(2))))
      );
      return;
    }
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

  const generateDeconstructPosterPreview = useCallback(
    async (withSignature?: boolean) => {
      const includeSig =
        withSignature !== undefined ? withSignature : TIER_HAS_SIGNATURE[exportQuality];
      const previewMax = 1100;
      const scale = previewMax / Math.max(presetBaseW, presetBaseH);
      const pw = Math.round(presetBaseW * scale);
      const ph = Math.round(presetBaseH * scale);

      if (layout === 'unfold') {
        const canvas = await renderUnfoldedDeconstructPosterCanvas({
          plates,
          visibleLayers,
          mask,
          themeId,
          cardBgHex: activeColors[0],
          width: pw,
          height: ph,
          title: posterTitle,
          showCityName,
          subtitle: posterSubtitle,
          lat,
          lng,
          showCoords: showPosterCoords,
          showCallouts: showPosterCallouts,
          showBorder: showPosterBorder,
          giftMark,
          holidayFrame,
          holidayGreeting,
          includeSignature: includeSig,
        });
        setExportPreviewUrl(canvas.toDataURL('image/png'));
        return;
      }

      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return;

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
          layout,
          themeId,
          width: pw,
          height: ph,
          frameHeightRatio: getFrameHeightRatio(),
          title: posterTitle,
          showCityName,
          subtitle: posterSubtitle,
          lat,
          lng,
          showCoords: showPosterCoords,
          showCallouts: showPosterCallouts,
          showBorder: showPosterBorder,
          giftMark,
          holidayFrame,
          holidayGreeting,
          includeSignature: includeSig,
        });
        setExportPreviewUrl(canvas.toDataURL('image/png'));
      } finally {
        exportingLockRef.current = false;
      }
    },
    [
      exportQuality,
      presetBaseW,
      presetBaseH,
      plates,
      visibleLayers,
      mask,
      layout,
      themeId,
      activeColors,
      getFrameHeightRatio,
      posterTitle,
      showCityName,
      posterSubtitle,
      lat,
      lng,
      showPosterCoords,
      showPosterCallouts,
      showPosterBorder,
      giftMark,
      holidayFrame,
      holidayGreeting,
    ]
  );

  // Live update Step 2 left preview on open and when toggling 1080p (subtle signature) vs HD/8K (watermark-free)
  const is1080pSelected = TIER_HAS_SIGNATURE[exportQuality];
  useEffect(() => {
    if (exportStep !== 2) return;
    const t = setTimeout(() => {
      void generateDeconstructPosterPreview(is1080pSelected);
    }, 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [is1080pSelected, exportStep]);

  const handleOpenDownloadFraming = () => {
    setLayersMenuOpen(false);
    setThemeMenuOpen(false);
    setEffectsMenuOpen(false);
    setReelMenuOpen(false);
    setShareModalOpen(false);
    setSpinning(false);
    setGrowthPlaying(false);
    setHoveredLayer(null);
    setPinnedLayer(null);
    setFormatMenuOpen(false);
    setSizeDropdownOpen(false);
    setHolidayMenuOpen(false);
    setExportStep(1);
  };

  const handleToggleHolidayMenu = () => {
    setFormatMenuOpen(false);
    setSizeDropdownOpen(false);
    if (holidayFrame === 'none') {
      setHolidayFrame('pure-gold');
      // Match reference behavior: default to portrait A4 Paper greeting card proportions if currently square/landscape
      if (presetAspect >= 0.95) {
        setExportCategory('print');
        setExportPresetId('print-a4');
        setSwapOrient(false);
      }
      setHolidayMenuOpen(true);
    } else {
      setHolidayMenuOpen((v) => !v);
    }
  };

  const handleContinueToDownloadStep2 = () => {
    setFormatMenuOpen(false);
    setSizeDropdownOpen(false);
    setHolidayMenuOpen(false);
    setExportPreviewUrl(null);
    setExportStep(2);
  };

  const handleDownloadHighResPoster = async () => {
    setExportingHd(true);
    setExportProgress(5);
    setExportStatus(
      fmt(m.export.preparingMasterPng, { w: exportTargetDims.width, h: exportTargetDims.height })
    );
    exportingLockRef.current = true;
    try {
      let blob: Blob;
      if (layout === 'unfold') {
        blob = await renderUnfoldedDeconstructPosterBlob({
          plates,
          visibleLayers,
          mask,
          themeId,
          cardBgHex: activeColors[0],
          width: exportTargetDims.width,
          height: exportTargetDims.height,
          title: posterTitle,
          showCityName,
          subtitle: posterSubtitle,
          lat,
          lng,
          showCoords: showPosterCoords,
          showCallouts: showPosterCallouts,
          showBorder: showPosterBorder,
          giftMark,
          holidayFrame,
          holidayGreeting,
          includeSignature: TIER_HAS_SIGNATURE[exportQuality],
          onProgress: (pct) => {
            setExportProgress(pct);
            setExportStatus(renderProgressText(m, pct));
          },
        });
      } else {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return;

        blob = await renderTiledDeconstructPosterBlob({
          renderer,
          scene,
          camera,
          meshes: meshesRef.current,
          plates,
          visibleLayers,
          mask,
          layout,
          themeId,
          width: exportTargetDims.width,
          height: exportTargetDims.height,
          frameHeightRatio: getFrameHeightRatio(),
          title: posterTitle,
          showCityName,
          subtitle: posterSubtitle,
          lat,
          lng,
          showCoords: showPosterCoords,
          showCallouts: showPosterCallouts,
          showBorder: showPosterBorder,
          giftMark,
          holidayFrame,
          holidayGreeting,
          includeSignature: TIER_HAS_SIGNATURE[exportQuality],
          onProgress: (pct) => {
            setExportProgress(pct);
            setExportStatus(renderProgressText(m, pct));
          },
        });
      }
      const layoutTag =
        layout === 'unfold'
          ? 'unfold'
          : layout === 'stack'
            ? `${plates.length}-layers`
            : layout;
      const holidaySuffix = holidayFrame !== 'none' ? `-${holidayFrame}` : '';
      triggerBlobDownload(
        blob,
        `everycitymap-${citySlug}-${themeId}-${layoutTag}${holidaySuffix}-${exportTargetDims.width}x${exportTargetDims.height}.png`
      );

      // Align with everycitymap.com: show confirmation toast & automatically pop open Share this map!
      const tierLabel =
        exportQuality === '1080p'
          ? m.export.tierLabel1080p
          : exportQuality === 'print'
            ? m.export.tierLabelPrint
            : m.export.tierLabel8k;
      showDownloadToast(
        fmt(m.export.downloadedToast, { preset: activePreset.name, w: exportTargetDims.width, h: exportTargetDims.height })
      );
      setSharePosterDataUrl(holidayFrame === 'none' ? exportPreviewUrl : null);
      setPostDownloadBanner({
        message: fmt(m.export.postDownloadMsg, { tier: tierLabel, city: cityName }),
        actionLabel:
          exportQuality === '8k' ? m.export.exportAnotherSize : m.export.downloadFree8k,
        onAction: () => {
          setShareModalOpen(false);
          setPostDownloadBanner(null);
          setSharePosterDataUrl(null);
          if (exportQuality === '8k') {
            setExportStep(1);
          } else {
            setExportQuality('8k');
            setExportStep(2);
          }
        },
      });
      setExportStep(1);
      setShareModalOpen(true);
    } finally {
      exportingLockRef.current = false;
      setExportingHd(false);
    }
  };

  const captureShareArtworkSource = useCallback(async (): Promise<
    HTMLCanvasElement | HTMLImageElement | null
  > => {
    if (sharePosterDataUrl) {
      return await new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = sharePosterDataUrl;
      });
    }

    if (layout === 'unfold') {
      const sheetDataUrl = await renderUnfoldedSheetPng(
        plates,
        cityName,
        themeId,
        lat,
        lng
      );
      return await new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = sheetDataUrl;
      });
    }

    const r = rendererRef.current;
    const sc = sceneRef.current;
    const cam = cameraRef.current;
    if (!r || !sc || !cam) return null;

    // Render one clean crisp frame right before snapshotting
    r.render(sc, cam);
    const src = r.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d')!;
    const bg = ctx.createRadialGradient(
      out.width * 0.5,
      out.height * 0.46,
      20,
      out.width * 0.5,
      out.height * 0.5,
      Math.max(out.width, out.height) * 0.72
    );
    bg.addColorStop(0, theme.palette.deconstructBgInner);
    bg.addColorStop(1, theme.palette.deconstructBg);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    return out;
  }, [
    sharePosterDataUrl,
    layout,
    plates,
    cityName,
    themeId,
    lat,
    lng,
    theme.palette.deconstructBg,
    theme.palette.deconstructBgInner,
  ]);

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
      showDownloadToast(fmt(m.deconstruct.downloadedZipToast, { city: cityName, count: plates.length }));
      if (exportStep === 2) {
        setSharePosterDataUrl(exportPreviewUrl);
        setPostDownloadBanner({
          message: fmt(m.deconstruct.zipBannerMsg, { city: cityName, count: plates.length }),
          actionLabel: m.deconstruct.backToDownloads,
          onAction: () => {
            setShareModalOpen(false);
            setPostDownloadBanner(null);
            setSharePosterDataUrl(null);
            setExportStep(2);
          },
        });
        setExportStep(1);
        setShareModalOpen(true);
      }
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadUnfoldedPng = async () => {
    const url = await renderUnfoldedSheetPng(plates, cityName, themeId, lat, lng);
    triggerDataUrlDownload(
      url,
      `everycitymap-${citySlug}-${themeId}-unfolded-6.png`
    );
    showDownloadToast(fmt(m.deconstruct.downloadedUnfoldedToast, { city: cityName }));
  };

  const handleExportCategoryChange = (cat: ExportCategory) => {
    setExportCategory(cat);
    const first = EXPORT_PRESETS.find((p) => p.category === cat);
    if (first) {
      setExportPresetId(first.id);
      setSwapOrient(false);
    }
  };

  const getTerrainKindLabel = (kind: TerrainKind): string => {
    switch (kind) {
      case 'plain':
        return m.deconstruct.terrainPlain;
      case 'basin':
        return m.deconstruct.terrainBasin;
      case 'mountain':
        return m.deconstruct.terrainMountain;
      case 'hills':
      default:
        return m.deconstruct.terrainHills;
    }
  };

  const handleStepLightboxBrightness = (delta: -1 | 1) => {
    if (!lightboxLit) {
      if (delta > 0) {
        setLightboxLit(true);
        setLightboxBrightness(LIGHTBOX_BRIGHTNESS_STEPS[0]);
      }
      return;
    }
    const idx = LIGHTBOX_BRIGHTNESS_STEPS.findIndex(
      (v) => Math.abs(v - lightboxBrightness) < 0.06
    );
    const cur = idx >= 0 ? idx : LIGHTBOX_BRIGHTNESS_STEPS.length - 1;
    const nextIdx = cur + delta;
    if (nextIdx < 0) {
      setLightboxLit(false);
    } else {
      const clamped = Math.min(LIGHTBOX_BRIGHTNESS_STEPS.length - 1, nextIdx);
      setLightboxBrightness(LIGHTBOX_BRIGHTNESS_STEPS[clamped]);
    }
  };

  const glassPill = theme.isDarkUi
    ? 'border border-white/15 bg-[#151922]/85 text-white shadow-xl backdrop-blur-xl'
    : 'border border-black/8 bg-white/90 text-neutral-900 shadow-[0_6px_26px_rgba(15,23,42,0.10)] backdrop-blur-xl';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden select-none transition-[background] duration-700"
      style={{
        background:
          layout === 'lightbox' && lightboxLit
            ? 'radial-gradient(ellipse 68% 58% at 50% 18%, #2e241b 0%, #141110 48%, #070709 100%)'
            : `radial-gradient(circle at 50% 46%, ${theme.palette.deconstructBgInner} 0%, ${theme.palette.deconstructBg} 100%)`,
      }}
    >
      {/* Top Bar */}
      <div className="pointer-events-none relative z-30 flex items-center justify-between px-5 py-4">
        {/* City & inline 8-Theme Switcher with 3 Color Settings per Theme (aligned to everycitymap.com) */}
        <div className="pointer-events-auto flex items-center gap-2">
        <div className="relative">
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
            <span className="opacity-75">{m.themes[themeId].shortName}</span>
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
              className={`absolute left-0 top-11 z-40 max-h-[70vh] w-[238px] overflow-y-auto rounded-2xl p-1.5 shadow-2xl ${glassPill}`}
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
                        <span className="truncate">{m.themes[tId].shortName}</span>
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
                              {m.studio.threeColorSettings}
                            </span>
                            {hasOverride && (
                              <button
                                type="button"
                                onClick={() => onChangeThemeColors(tId, undefined)}
                                className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium opacity-70 hover:bg-current/10 hover:opacity-100"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                {m.common.reset}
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
                                  <span>{m.colorSlots[slot.key]}</span>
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
                                      title={`${m.colorSlots[THEME_COLOR_SLOTS[activeColorSlot].key]}: ${presetHex}`}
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
                              title={m.studio.pickCustomColor}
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
          {onChangeSectionAxis && (
            <div
              role="radiogroup"
              aria-label={m.deconstruct.sectionAxis}
              className={`inline-flex items-center gap-0.5 rounded-full p-0.5 text-xs ${glassPill}`}
            >
              {SECTION_AXIS_IDS.map((axisId) => (
                <button
                  key={axisId}
                  type="button"
                  role="radio"
                  aria-checked={sectionAxis === axisId}
                  data-section-axis={axisId}
                  disabled={reloading}
                  onClick={() => axisId !== sectionAxis && onChangeSectionAxis(axisId)}
                  className={`rounded-full px-3 py-1 font-medium transition disabled:opacity-60 ${
                    sectionAxis === axisId
                      ? theme.isDarkUi
                        ? 'bg-white text-neutral-950'
                        : 'bg-neutral-950 text-white'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {axisId === 'vertical'
                    ? m.deconstruct.axisVertical
                    : axisId === 'roads'
                      ? m.deconstruct.axisRoads
                      : m.deconstruct.axisHeights}
                </button>
              ))}
            </div>
          )}
        </div>

        {layout !== 'unfold' && layout !== 'lightbox' && exportStep === 0 && (
          <div
            className={`pointer-events-auto hidden md:inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs transition-all ${glassPill} ${
              focusedLayer || layout === 'fan' ? 'opacity-100' : 'opacity-85'
            }`}
          >
            {(() => {
              if (layout === 'fan') {
                const openPlate =
                  (hoveredLayer ? plates.find((p) => p.id === hoveredLayer) : null) ??
                  plates[Math.max(0, Math.min(plates.length - 1, bookPageIdx))];
                return (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="book-prev-page"
                      title={m.deconstruct.bookPrevPage}
                      onClick={() => {
                        setBookAutoFlip(false);
                        setBookPageIdx((cur) => (cur + 1) % plates.length);
                      }}
                      className="rounded-full p-1 opacity-75 transition hover:bg-current/10 hover:opacity-100"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    {openPlate && (
                      <span className="inline-flex items-center gap-1.5 px-1">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: openPlate.dotColor }}
                        />
                        <span className="font-mono text-[10px] opacity-55">
                          {openPlate.index}
                        </span>
                        <span className="font-semibold">{m.strata[openPlate.id].name}</span>
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid="book-next-page"
                      title={m.deconstruct.bookNextPage}
                      onClick={() => {
                        setBookAutoFlip(false);
                        setBookPageIdx((cur) => (cur - 1 + plates.length) % plates.length);
                      }}
                      className="rounded-full p-1 opacity-75 transition hover:bg-current/10 hover:opacity-100"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <span className="mx-0.5 h-3.5 w-px bg-current opacity-15" />
                    <button
                      type="button"
                      data-testid="book-auto-flip"
                      onClick={() => {
                        setBookAutoFlip((prev) => {
                          const next = !prev;
                          if (next) bookAutoStartMsRef.current = performance.now();
                          return next;
                        });
                      }}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        bookAutoFlip
                          ? 'bg-emerald-500 text-white'
                          : 'bg-current/8 hover:bg-current/15'
                      }`}
                    >
                      {bookAutoFlip ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      <span>
                        {bookAutoFlip ? m.deconstruct.bookStopFlip : m.deconstruct.bookAutoFlip}
                      </span>
                    </button>
                  </div>
                );
              }
              const activePlate = focusedLayer
                ? plates.find((p) => p.id === focusedLayer)
                : null;
              if (!activePlate) {
                if (layout === 'diorama' || layout === 'slab') {
                  return (
                    <>
                      {layout === 'slab' ? (
                        <Landmark className="h-3.5 w-3.5 opacity-75" />
                      ) : (
                        <Mountain className="h-3.5 w-3.5 opacity-75" />
                      )}
                      <span className="font-semibold" data-testid="diorama-terrain-pill">
                        {demLoading
                          ? m.deconstruct.dioramaLoadingDem
                          : demData
                            ? fmt(m.deconstruct.dioramaTerrainBadge, {
                                kind: getTerrainKindLabel(demData.terrainKind),
                                min: demData.minMeters,
                                max: demData.maxMeters,
                              })
                            : layout === 'slab'
                              ? m.deconstruct.effectSlabName
                              : m.deconstruct.effectDioramaName}
                      </span>
                    </>
                  );
                }
                return (
                  <span>
                    {m.deconstruct.hoverHint}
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
                  <span className="font-semibold">{m.strata[activePlate.id].name}</span>
                  <span className="opacity-45">·</span>
                  <span className="opacity-75">{m.strata[activePlate.id].description}</span>
                </>
              );
            })()}
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-2">
          <LanguageSwitcher variant="pill" dark={theme.isDarkUi} align="right" />
          <button
            type="button"
            onClick={onClose}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition hover:scale-[1.02] ${glassPill}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{m.deconstruct.mapView}</span>
          </button>
        </div>
      </div>

      {/* Page-Fixed Museum Ceiling Track Spotlight + Apple Minimalist Remote (strictly on Lightbox page, never orbits with 3D box!) */}
      {layout === 'lightbox' && (
        <LightboxGalleryRig
          lit={lightboxLit}
          brightness={lightboxBrightness}
          showRemote={exportStep === 0}
          onTogglePower={() => setLightboxLit((v) => !v)}
          onStepBrightness={handleStepLightboxBrightness}
          labels={{
            lampOn: m.deconstruct.lightboxLampOn,
            lampOff: m.deconstruct.lightboxLampOff,
            turnOn: m.deconstruct.lightboxTurnOn,
            turnOff: m.deconstruct.lightboxTurnOff,
            brightness: m.deconstruct.lightboxBrightness,
          }}
        />
      )}

      {/* Main Stage: 3D WebGL Stack/Cascade OR Gallery Unfold */}
      {layout !== 'unfold' ? (
        <div key="stage-3d" className="relative flex-1 overflow-hidden">
          <div ref={mountRef} className="h-full w-full" />

          {/* Floating 3D-projected Minimal Callout Tags (hidden during Export Framing and collapsed Paper Slab) */}
          {exportStep === 0 && layout !== 'slab' && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {projectedLabels.map((lbl) => {
              if (!lbl.visible) return null;
              const bookCurId =
                layout === 'fan'
                  ? hoveredLayer ?? plates[Math.max(0, Math.min(plates.length - 1, bookPageIdx))]?.id
                  : null;
              const isFocused = layout === 'fan' ? bookCurId === lbl.id : focusedLayer === lbl.id;
              const isOtherDimmed = layout !== 'fan' && Boolean(focusedLayer) && !isFocused;
              return (
                <button
                  key={lbl.id}
                  type="button"
                  data-layer-pill={lbl.id}
                  onMouseEnter={() => {
                    hoverSourceRef.current = 'pill';
                    hoveredLayerRef.current = lbl.id;
                    setHoveredLayer(lbl.id);
                    if (layout === 'fan') setBookAutoFlip(false);
                  }}
                  onMouseLeave={() => {
                    if (hoverSourceRef.current === 'pill') {
                      hoverSourceRef.current = 'none';
                      hoveredLayerRef.current = null;
                      setHoveredLayer(null);
                    }
                  }}
                  onClick={() => {
                    if (layout === 'fan') {
                      const pIdx = plates.findIndex((p) => p.id === lbl.id);
                      if (pIdx >= 0) {
                        setBookAutoFlip(false);
                        setBookPageIdx(pIdx);
                      }
                      return;
                    }
                    setPinnedLayer((cur) => (cur === lbl.id ? null : lbl.id));
                  }}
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
                  <span>{layout === 'cascade' ? m.strata[lbl.id].name : m.strata[lbl.id].shortName}</span>
                </button>
              );
            })}
          </div>
          )}
        </div>
      ) : (
        /* Unfold — gallery grid of floating section sheets (interactive pan/zoom in Framing, respects mask & visibleLayers!) */
        <div
          key="stage-unfold"
          onPointerDown={(e) => {
            if (exportStep !== 1) return;
            unfoldDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!unfoldDragRef.current.active) return;
            const dx = e.clientX - unfoldDragRef.current.lastX;
            const dy = e.clientY - unfoldDragRef.current.lastY;
            unfoldDragRef.current.lastX = e.clientX;
            unfoldDragRef.current.lastY = e.clientY;
            setUnfoldPan((prev) => ({
              x: Math.max(-360, Math.min(360, prev.x + dx)),
              y: Math.max(-280, Math.min(280, prev.y + dy)),
            }));
          }}
          onPointerUp={() => {
            unfoldDragRef.current.active = false;
          }}
          onWheel={(e) => {
            if (exportStep !== 1) return;
            setUnfoldZoom((z) =>
              Math.max(0.55, Math.min(1.85, Number((z - e.deltaY * 0.0008).toFixed(2))))
            );
          }}
          className={`flex flex-1 items-center justify-center overflow-hidden px-6 pb-24 pt-2 sm:px-12 ${
            exportStep === 1 ? 'cursor-grab active:cursor-grabbing' : 'overflow-y-auto'
          }`}
        >
          <div
            style={{
              transform: `translate3d(${unfoldPan.x}px, ${unfoldPan.y}px, 0) scale(${unfoldZoom})`,
              transformOrigin: 'center center',
              // 列数与卡宽由层数推导（与海报展开网格同一规则）
              ['--unfold-cols' as string]: unfoldGrid.cols,
              ['--unfold-max-w' as string]: `${unfoldGrid.cols * 300 + (unfoldGrid.cols - 1) * 20}px`,
            }}
            className="mx-auto grid w-full max-w-[var(--unfold-max-w)] grid-cols-1 gap-5 transition-transform duration-100 sm:grid-cols-2 lg:grid-cols-[repeat(var(--unfold-cols),minmax(0,1fr))]"
          >
            {plates
              .filter((pl) => visibleLayers[pl.id])
              .map((plate) => (
                <div
                  key={plate.id}
                  onClick={() => {
                    if (exportStep === 0) setLightboxPlate(plate);
                  }}
                  style={{
                    backgroundColor: activeColors[0],
                    ...(mask === 'organic'
                      ? {
                          WebkitMaskImage:
                            'radial-gradient(ellipse 56% 52% at 50% 50%, #000 58%, rgba(0,0,0,0.4) 84%, transparent 100%)',
                          maskImage:
                            'radial-gradient(ellipse 56% 52% at 50% 50%, #000 58%, rgba(0,0,0,0.4) 84%, transparent 100%)',
                        }
                      : {}),
                  }}
                  className={`group relative overflow-hidden transition-all duration-300 ${
                    exportStep === 0 ? 'cursor-pointer hover:-translate-y-1' : ''
                  } ${
                    mask === 'circle'
                      ? 'mx-auto aspect-square w-[78%] rounded-full'
                      : 'aspect-[4/3] rounded-xl'
                  } ${
                    theme.isDarkUi
                      ? 'ring-1 ring-white/12 shadow-[0_18px_46px_rgba(0,0,0,0.48)] hover:shadow-[0_24px_56px_rgba(0,0,0,0.65)]'
                      : 'ring-1 ring-black/6 shadow-[0_14px_38px_rgba(15,23,42,0.10)] hover:shadow-[0_22px_52px_rgba(15,23,42,0.16)]'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={plate.dataUrl}
                    alt={`${cityName} ${m.strata[plate.id].name}`}
                    draggable={false}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />

                  {/* Tucked Bottom-Left Glass Caption Pill */}
                  <div
                    className={`absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold backdrop-blur-md ${
                      mask === 'circle' ? 'left-1/2 -translate-x-1/2 bottom-3' : ''
                    } ${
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
                    <span>{m.strata[plate.id].name}</span>
                  </div>

                  {/* 当前尺度无数据的层（数据稀疏的城市或尺度）：明确告知而不是留一张空卡 */}
                  {plate.sparse && (
                    <div
                      className={`pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-[11px] font-medium ${
                        theme.isDarkUi ? 'text-white/70' : 'text-neutral-600'
                      }`}
                    >
                      {m.deconstruct.sparseHint}
                    </div>
                  )}

                  {/* Hover Quick Actions (only outside Framing mode) */}
                  {exportStep === 0 && (
                    <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 opacity-0 transition group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxPlate(plate);
                        }}
                        title={m.deconstruct.inspectFullScreen}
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
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* EXPORT STEP 1: Live Interactive Poster Framing Overlay (works identically for 3D Stack, Cascade, AND Unfold!) */}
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
            <div className="absolute -top-7 left-0 z-10 whitespace-nowrap text-xs font-medium text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]">
              {layout === 'unfold'
                ? m.deconstruct.unfoldFrameHint
                : m.deconstruct.stackFrameHint}
            </div>

            {/* Top-center Rotate/Move/Zoom/Reset floating camera pill */}
            <div className="pointer-events-auto absolute -top-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full border border-black/10 bg-white/95 px-2 py-1 text-xs text-neutral-900 shadow-lg backdrop-blur-xl">
              {layout !== 'unfold' ? (
                <>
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
                    <span>{m.deconstruct.rotate}</span>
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
                    <span>{m.deconstruct.move}</span>
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium text-neutral-900">
                  <Move className="h-3.5 w-3.5" />
                  <span>{m.deconstruct.move}</span>
                </span>
              )}
              <span className="mx-0.5 h-3.5 w-px bg-black/12" />
              <button
                type="button"
                onClick={() => zoomStack(0.8)}
                title={m.studio.zoomOut}
                className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[38px] text-center font-mono text-[11px] font-medium text-neutral-700">
                {layout === 'unfold' ? Math.round(unfoldZoom * 100) : zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => zoomStack(-0.8)}
                title={m.studio.zoomIn}
                className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={resetOrbit}
                title={m.deconstruct.resetAnglePos}
                className="rounded-full p-1 text-neutral-600 hover:bg-black/6 hover:text-neutral-950"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

                {/* Live Holiday Card Frame OR Classic Poster Title Preview inside cutout */}
                {holidayFrame !== 'none' ? (
                  <HolidayCardOverlay
                    frameId={holidayFrame}
                    cityName={posterTitle}
                    showCityName={showCityName}
                    greeting={holidayGreeting || posterSubtitle}
                    coordinatesText={coordinatesFormatted}
                    showCoordinates={showPosterCoords}
                    giftMark={giftMark}
                  />
                ) : (
                  (showCityName && posterTitle.trim()) ||
                  posterSubtitle.trim() ||
                  showPosterCoords ||
                  giftMark !== 'none' ? (
                    <div className="absolute bottom-4 left-0 right-0 text-center">
                      {giftMark !== 'none' && (
                        <div
                          className={`mb-0.5 text-xs ${
                            giftMark === 'heart'
                              ? 'text-rose-500'
                              : giftMark === 'star'
                                ? 'text-amber-500'
                                : 'text-sky-400'
                          }`}
                        >
                          {getGiftMarkSymbol(giftMark)}
                        </div>
                      )}
                      {showCityName && posterTitle.trim() && (
                        <div
                          className={`font-serif text-base font-bold tracking-[0.12em] uppercase ${
                            theme.isDarkUi ? 'text-white/90' : 'text-neutral-900/90'
                          }`}
                        >
                          {posterTitle}
                        </div>
                      )}
                      {(posterSubtitle.trim() || showPosterCoords) && (
                        <div
                          className={`font-mono text-[9px] tracking-wider ${
                            theme.isDarkUi ? 'text-white/60' : 'text-neutral-600'
                          }`}
                        >
                          {[
                            posterSubtitle.trim(),
                            showPosterCoords ? coordinatesFormatted : '',
                          ]
                            .filter(Boolean)
                            .join('  ·  ')}
                        </div>
                      )}
                    </div>
                  ) : null
                )}
              </div>

              {/* Bottom Floating Framing Controls Pill (1:1 aligned to everycitymap.com: Size | Holiday | Area | Continue -> | X) */}
              <div className="pointer-events-auto fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
                {/* POPOVER 1: Format, size & title */}
                {formatMenuOpen && (
                  <div className="mb-3 w-[368px] max-w-[calc(100vw-2rem)] rounded-2xl border border-black/10 bg-white/98 p-3.5 text-neutral-900 shadow-2xl backdrop-blur-xl">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <SlidersHorizontal className="h-3.5 w-3.5 opacity-70" />
                        {m.export.formatSizeTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFormatMenuOpen(false);
                          setSizeDropdownOpen(false);
                        }}
                        className="rounded-full bg-neutral-950 px-3 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800"
                      >
                        {m.common.done}
                      </button>
                    </div>

                    {/* Social / Print / Wallpaper category tabs */}
                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 text-xs">
                      {(
                        [
                          ['social', m.export.social, Share2],
                          ['print', m.export.print, Frame],
                          ['wallpaper', m.export.wallpaper, Monitor],
                        ] as const
                      ).map(([catId, catLabel, Icon]) => (
                        <button
                          key={catId}
                          type="button"
                          role="tab"
                          aria-selected={exportCategory === catId}
                          onClick={() => {
                            handleExportCategoryChange(catId);
                            setSizeDropdownOpen(false);
                          }}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-medium transition ${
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

                    {/* Custom Output Size Preset Combobox + Orientation Swap */}
                    <div className="relative mt-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={sizeDropdownOpen}
                        aria-controls="deconstruct-output-size-options"
                        aria-label={m.export.outputSizeAria}
                        onClick={() => setSizeDropdownOpen((v) => !v)}
                        className="flex flex-1 items-center justify-between gap-2 truncate rounded-xl border border-black/14 bg-white px-3 py-2 text-left text-xs font-medium text-neutral-900 transition hover:border-black/28"
                      >
                        <span className="truncate">
                          {activePreset.name} · {activePreset.subtitle}
                        </span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 shrink-0 opacity-55 transition-transform ${
                            sizeDropdownOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {activePreset.width !== activePreset.height && (
                        <button
                          type="button"
                          onClick={() => setSwapOrient((s) => !s)}
                          title={m.export.swapOrientation}
                          aria-label={m.export.swapOrientation}
                          className={`rounded-xl border p-2 transition ${
                            swapOrient
                              ? 'border-neutral-950 bg-neutral-950 text-white'
                              : 'border-black/14 text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {sizeDropdownOpen && (
                        <div
                          id="deconstruct-output-size-options"
                          role="listbox"
                          className="absolute bottom-full left-0 right-0 z-50 mb-1.5 max-h-[260px] overflow-y-auto rounded-xl border border-black/12 bg-white p-1 shadow-2xl"
                        >
                          {categoryPresets.map((p) => {
                            const isPicked = p.id === activePreset.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                role="option"
                                aria-selected={isPicked}
                                onClick={() => {
                                  setExportPresetId(p.id);
                                  setSwapOrient(false);
                                  setSizeDropdownOpen(false);
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                                  isPicked
                                    ? 'bg-neutral-100 font-semibold text-neutral-950'
                                    : 'text-neutral-700 hover:bg-neutral-50'
                                }`}
                              >
                                <span className="truncate">
                                  <span className="font-medium text-neutral-950">
                                    {p.name}
                                  </span>{' '}
                                  <span className="text-neutral-500">· {p.subtitle}</span>
                                </span>
                                {isPicked && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-neutral-950" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Title & layout row (1:1 aligned to everycitymap.com) */}
                    <div className="mt-3 border-t border-black/8 pt-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-neutral-600">
                          {m.export.titleAndLayout}
                        </span>
                        <button
                          type="button"
                          aria-label={m.export.titleAndLayout}
                          aria-expanded={titleEditorOpen}
                          onClick={() => setTitleEditorOpen((v) => !v)}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                            titleEditorOpen
                              ? 'border-neutral-950 bg-neutral-950 text-white'
                              : 'border-black/12 bg-white text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {titleEditorOpen && (
                        <div className="mt-2.5 space-y-2.5 rounded-xl border border-black/10 bg-neutral-50/90 p-3 text-xs">
                          {/* City name switch */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-neutral-800">{m.export.cityName}</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={showCityName}
                              onClick={() => setShowCityName((v) => !v)}
                              className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                                showCityName ? 'bg-neutral-950' : 'bg-neutral-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                                  showCityName ? 'translate-x-[15px]' : 'translate-x-[2px]'
                                }`}
                              />
                            </button>
                          </div>

                          {showCityName && (
                            <input
                              type="text"
                              value={posterTitle}
                              onChange={(e) => setPosterTitle(e.target.value)}
                              placeholder={m.export.cityName}
                              maxLength={40}
                              className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-neutral-950"
                            />
                          )}

                          {/* Coordinates switch */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-neutral-800">{m.export.coordinates}</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={showPosterCoords}
                              onClick={() => setShowPosterCoords((v) => !v)}
                              className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                                showPosterCoords ? 'bg-neutral-950' : 'bg-neutral-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                                  showPosterCoords ? 'translate-x-[15px]' : 'translate-x-[2px]'
                                }`}
                              />
                            </button>
                          </div>

                          {/* Layer callouts + Gallery border compact switches */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-neutral-800">{m.export.layerCallouts}</span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={showPosterCallouts}
                              onClick={() => setShowPosterCallouts((v) => !v)}
                              className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
                                showPosterCallouts ? 'bg-neutral-950' : 'bg-neutral-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                                  showPosterCallouts ? 'translate-x-[15px]' : 'translate-x-[2px]'
                                }`}
                              />
                            </button>
                          </div>

                          {/* Gift note / subtitle */}
                          <div className="space-y-1.5 border-t border-black/8 pt-2.5">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-900">
                              <Gift className="h-3 w-3 text-rose-600" />
                              <span>{m.export.giftNoteSubtitle}</span>
                            </span>
                            <input
                              type="text"
                              value={posterSubtitle}
                              onChange={(e) => setPosterSubtitle(e.target.value)}
                              aria-label={m.export.giftNoteSubtitle}
                              placeholder={m.export.giftNotePlaceholder}
                              maxLength={60}
                              className="w-full rounded-lg border border-black/12 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-neutral-950"
                            />
                            <div className="flex flex-wrap gap-1">
                              {GIFT_NOTE_PRESETS.map((presetText) => (
                                <button
                                  key={presetText}
                                  type="button"
                                  onClick={() => setPosterSubtitle(presetText)}
                                  className={`rounded-full border px-2 py-0.5 text-[10px] transition ${
                                    posterSubtitle === presetText
                                      ? 'border-neutral-950 bg-neutral-950 text-white'
                                      : 'border-black/12 bg-white text-neutral-700 hover:bg-neutral-100'
                                  }`}
                                >
                                  {presetText}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Holiday / gift mark */}
                          <div className="space-y-1 pt-0.5">
                            <span className="text-[11px] font-medium text-neutral-500">
                              {m.export.holidayGiftMark}
                            </span>
                            <div
                              className="grid grid-cols-4 gap-1"
                              role="group"
                              aria-label={m.export.holidayGiftMark}
                            >
                              {GIFT_MARK_OPTIONS.map((opt) => {
                                const pressed = giftMark === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={pressed}
                                    onClick={() => setGiftMark(opt.id)}
                                    className={`inline-flex h-7 items-center justify-center gap-1 rounded-md border px-1.5 text-[11px] font-medium transition ${
                                      pressed
                                        ? 'border-neutral-950 bg-neutral-950 text-white shadow-2xs'
                                        : 'border-black/12 bg-white text-neutral-700 hover:bg-neutral-100'
                                    }`}
                                  >
                                    <span aria-hidden="true">{opt.symbol}</span>
                                    <span>{m.giftMarks[opt.id]}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Live caption preview line */}
                          <p className="m-0 truncate border-t border-black/8 pt-2 font-mono text-[10px] text-neutral-500">
                            {[
                              giftMark !== 'none' ? getGiftMarkSymbol(giftMark) : '',
                              showCityName && posterTitle.trim()
                                ? posterTitle.trim().toUpperCase()
                                : '',
                              posterSubtitle.trim(),
                              showPosterCoords ? coordinatesFormatted : '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || m.export.noTitleOverlay}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="mt-2.5 text-[11px] text-neutral-500">
                      {fmt(m.export.formatFooterNote, { subtitle: activePreset.subtitle })}
                    </div>
                  </div>
                )}

                {/* POPOVER 2: Holiday Card Frame (1:1 aligned to 05_ref_holiday_popover.png!) */}
                {holidayMenuOpen && (
                  <div className="mb-3 w-[368px] max-w-[calc(100vw-2rem)] rounded-2xl border border-black/10 bg-white/98 p-3.5 text-neutral-900 shadow-2xl backdrop-blur-xl">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <TreePine className="h-4 w-4 text-emerald-700" />
                        <span className="text-xs font-bold text-neutral-950">
                          {m.export.holidayCardFrame}
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100/90 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Sparkles className="h-2.5 w-2.5" />
                          {m.export.winterBadge}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setHolidayFrame('none');
                            setHolidayMenuOpen(false);
                          }}
                          className="text-[11px] font-medium text-neutral-500 hover:text-neutral-950"
                        >
                          {m.common.turnOff}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHolidayMenuOpen(false)}
                          className="rounded-full bg-neutral-950 px-3 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800"
                        >
                          {m.common.done}
                        </button>
                      </div>
                    </div>

                    {/* 2×2 Holiday Theme Selector Grid */}
                    <div className="grid grid-cols-2 gap-1.5">
                      {HOLIDAY_THEME_LIST.map((ht) => {
                        const active = holidayFrame === ht.id;
                        return (
                          <button
                            key={ht.id}
                            type="button"
                            onClick={() => setHolidayFrame(ht.id)}
                            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                              active
                                ? 'border-emerald-600 bg-white font-semibold text-neutral-950 shadow-2xs ring-1 ring-emerald-600/20'
                                : 'border-black/10 bg-neutral-50/70 text-neutral-700 hover:border-black/25 hover:bg-white'
                            }`}
                          >
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-black/12 bg-white">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: ht.dotColor }}
                              />
                            </span>
                            <span className="truncate">{ht.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Holiday Greeting Input */}
                    <div className="mt-2.5">
                      <input
                        type="text"
                        value={holidayGreeting}
                        onChange={(e) => setHolidayGreeting(e.target.value)}
                        aria-label={m.export.holidayGreetingAria}
                        placeholder="Merry Christmas 2026"
                        maxLength={48}
                        className="w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-xs font-medium text-neutral-900 outline-none focus:border-emerald-600"
                      />
                    </div>

                    {/* 4 Quick Greeting Presets */}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {HOLIDAY_GREETING_PRESETS.map((msg) => (
                        <button
                          key={msg}
                          type="button"
                          onClick={() => setHolidayGreeting(msg)}
                          className={`rounded-full border px-2.5 py-1 text-[10px] transition ${
                            holidayGreeting === msg
                              ? 'border-neutral-950 bg-neutral-950 font-medium text-white'
                              : 'border-black/10 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          {msg}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Bottom Step 1 Framing Toolbar */}
                <div className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white/96 p-1.5 text-xs text-neutral-900 shadow-2xl backdrop-blur-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setHolidayMenuOpen(false);
                      setSizeDropdownOpen(false);
                      setFormatMenuOpen((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
                      formatMenuOpen
                        ? 'bg-neutral-100 text-neutral-950'
                        : 'hover:bg-black/6'
                    }`}
                  >
                    {exportCategory === 'social' ? (
                      <Share2 className="h-3.5 w-3.5 opacity-70" />
                    ) : exportCategory === 'wallpaper' ? (
                      <Monitor className="h-3.5 w-3.5 opacity-70" />
                    ) : (
                      <Frame className="h-3.5 w-3.5 opacity-70" />
                    )}
                    <span>{activePreset.name}</span>
                    <ChevronUp
                      className={`h-3.5 w-3.5 opacity-55 transition-transform ${
                        formatMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Holiday Card Frame Button (1:1 aligned to everycitymap.com!) */}
                  <button
                    type="button"
                    onClick={handleToggleHolidayMenu}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
                      holidayFrame !== 'none'
                        ? 'border border-emerald-500/40 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/80'
                        : 'text-neutral-700 hover:bg-black/6 hover:text-neutral-950'
                    }`}
                  >
                    <TreePine className="h-3.5 w-3.5 text-emerald-700" />
                    {holidayFrame !== 'none' && (
                      <span
                        className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
                        style={{
                          backgroundColor: HOLIDAY_THEMES[holidayFrame].dotColor,
                        }}
                      />
                    )}
                    <span>
                      {holidayFrame !== 'none'
                        ? m.holidayThemes[holidayFrame]
                        : m.export.holidayBtn}
                    </span>
                  </button>

                  {onOpenAreaPicker && (
                    <button
                      type="button"
                      onClick={() => {
                        setExportStep(0);
                        setFormatMenuOpen(false);
                        setHolidayMenuOpen(false);
                        onOpenAreaPicker();
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-3 py-1.5 font-medium text-neutral-800 hover:bg-neutral-200"
                    >
                      <Crop className="h-3.5 w-3.5" />
                      <span>{m.deconstruct.area}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleContinueToDownloadStep2}
                    className="inline-flex items-center gap-1 rounded-full bg-neutral-950 px-4 py-1.5 font-semibold text-white transition hover:bg-neutral-800"
                  >
                    <span>{m.common.continue}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setExportStep(0);
                      setFormatMenuOpen(false);
                      setSizeDropdownOpen(false);
                      setHolidayMenuOpen(false);
                    }}
                    title={m.export.exitFraming}
                    aria-label={m.export.exitFraming}
                    className="rounded-full p-1.5 text-neutral-500 hover:bg-black/6 hover:text-neutral-950"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* EXPORT STEP 2: High-Resolution 8000px Download Modal (1:1 aligned to reference Step 2 design, 100% Free!) */}
          {exportStep === 2 && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
              onClick={() => !exportingHd && setExportStep(0)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={`${cityName} · ${m.common.cityLayers} · ${m.common.download}`}
                className="flex max-h-[92vh] w-full max-w-[900px] flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-neutral-950 shadow-2xl"
              >
                {/* Borderless Breadcrumb Header */}
                <div className="flex items-center justify-between px-7 pt-5 pb-2">
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      disabled={exportingHd}
                      onClick={() => setExportStep(1)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-black/12 bg-white px-3 py-1 font-medium text-neutral-600 transition hover:border-black/25 hover:bg-neutral-50 hover:text-neutral-950"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{fmt(m.export.step1Frame, { preset: activePreset.name })}</span>
                    </button>
                    <span className="text-neutral-400">→</span>
                    <span className="rounded-full bg-neutral-950 px-3.5 py-1 font-semibold text-white">
                      {m.export.step2Download}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={exportingHd}
                    onClick={() => setExportStep(0)}
                    aria-label={m.common.close}
                    className="rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Title Row — Bold City Title + Clean "Free" */}
                <div className="flex items-baseline justify-between px-7 pt-2 pb-1">
                  <h2 className="text-[22px] font-bold tracking-tight text-neutral-950">
                    {cityName} · {m.common.cityLayers}
                  </h2>
                  <span className="text-xl font-bold tracking-tight text-neutral-950">
                    {m.common.free}
                  </span>
                </div>

                {/* Two-Column Body */}
                <div className="grid flex-1 grid-cols-1 gap-7 overflow-y-auto px-7 pt-3 pb-7 md:grid-cols-12">
                  {/* Left Column: Floating Framed Artwork Directly on Pure White Background */}
                  <div className="flex flex-col justify-between md:col-span-6">
                    <div className="relative flex min-h-[340px] flex-1 items-center justify-center py-2">
                      {exportPreviewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={exportPreviewUrl}
                          alt={fmt(m.export.previewAlt, { title: cityName })}
                          className="max-h-[54vh] max-w-full rounded-[3px] object-contain shadow-[0_12px_36px_rgba(15,23,42,0.14)] ring-1 ring-black/6"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-xs text-neutral-500">
                          <Loader2 className="h-5 w-5 animate-spin text-neutral-800" />
                          <span>{m.export.generatingPreview}</span>
                        </div>
                      )}
                      {exportingHd && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-white/85 p-4 text-center backdrop-blur-xs">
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
                          onSwitchToFlatExport({
                            holidayFrame:
                              holidayFrame !== 'none' ? holidayFrame : 'pure-gold',
                            holidayGreeting,
                          });
                        }}
                        className="mt-4 inline-flex w-fit items-center gap-1 text-xs font-medium text-neutral-600 transition hover:text-neutral-950"
                      >
                        <span>{m.deconstruct.switchToFlatExport}</span>
                      </button>
                    )}
                  </div>

                  {/* Right Column: Reference-Aligned Free Export Tiers + Primary Button + layered ZIP */}
                  <div className="flex flex-col justify-between gap-3 md:col-span-6">
                    <div className="space-y-3">
                      {/* Top Festive Mint Highlight Banner (aligned to reference top pill, 100% Free!) */}
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200/90 bg-gradient-to-r from-emerald-50/85 via-teal-50/55 to-emerald-50/70 px-3.5 py-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-950">
                          <TreePine className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                          <span className="truncate">
                            {m.export.holidayBannerText}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100/95 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                          <Sparkles className="h-3 w-3" />
                          <span>{m.export.free100Badge}</span>
                        </span>
                      </div>

                      {/* 3 Export Resolution Cards (1:1 aligned to reference Step 2 wording & native 300 DPI dims, 100% Free!) */}
                      <div className="space-y-2.5">
                        {/* Card 1: Social Preview · 1080p */}
                        <button
                          type="button"
                          disabled={exportingHd}
                          onClick={() => setExportQuality('1080p')}
                          className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
                            exportQuality === '1080p'
                              ? 'border-2 border-neutral-950 bg-white'
                              : 'border-black/12 bg-white hover:border-black/28'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[15px] font-bold tracking-tight text-neutral-950">
                              {m.export.tier1Title}
                            </span>
                            <span className="rounded-md bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-neutral-800">
                              {m.common.free}
                            </span>
                          </div>
                          <p className="m-0 text-xs leading-relaxed text-neutral-500">
                            {fmt(m.export.tier1Desc, { preset: activePreset.name, w: exportTierDims['1080p'].width, h: exportTierDims['1080p'].height })}
                          </p>
                        </button>

                        {/* Card 2: Single City · 300 DPI HD (Exact Native Print Resolution, Watermark-Free!) */}
                        <button
                          type="button"
                          disabled={exportingHd}
                          onClick={() => setExportQuality('print')}
                          className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
                            exportQuality === 'print'
                              ? 'border-2 border-neutral-950 bg-white'
                              : 'border-black/12 bg-white hover:border-black/28'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[15px] font-bold tracking-tight text-neutral-950">
                              {m.export.tier2Title}
                            </span>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="rounded-full border border-black/12 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600">
                                {m.export.noAccountNeeded}
                              </span>
                              <span className="text-sm font-bold text-neutral-950">
                                {m.common.free}
                              </span>
                            </div>
                          </div>
                          <p className="m-0 text-xs leading-relaxed text-neutral-500">
                            {fmt(m.export.tier2Desc3d, { city: cityName, preset: activePreset.name, w: exportTierDims.print.width, h: exportTierDims.print.height })}
                          </p>
                        </button>

                        {/* Card 3: City Pass · 8K Master (True Tiled 8000px Archival Render!) */}
                        <button
                          type="button"
                          disabled={exportingHd}
                          onClick={() => setExportQuality('8k')}
                          className={`flex w-full flex-col gap-1.5 rounded-2xl border p-4 text-left transition ${
                            exportQuality === '8k'
                              ? 'border-2 border-neutral-950 bg-white'
                              : 'border-black/12 bg-white hover:border-black/28'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[15px] font-bold tracking-tight text-neutral-950">
                              <Sparkles className="h-4 w-4 shrink-0 text-neutral-800" />
                              <span>{m.export.tier3Title}</span>
                            </span>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="rounded-full bg-neutral-950 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                {m.export.bestFor8k}
                              </span>
                              <span className="text-sm font-bold text-neutral-950">
                                {m.common.free}
                              </span>
                            </div>
                          </div>
                          <p className="m-0 text-xs leading-relaxed text-neutral-500">
                            {fmt(m.export.tier3Desc3d, { w: exportTierDims['8k'].width, h: exportTierDims['8k'].height })}
                          </p>
                        </button>
                      </div>
                    </div>

                    {/* Primary CTA + Helper Row + Full-Width transparent PNG layer pack (.ZIP) Card */}
                    <div className="space-y-3 pt-1">
                      <button
                        type="button"
                        disabled={exportingHd}
                        onClick={() => void handleDownloadHighResPoster()}
                        className="flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-neutral-800 disabled:opacity-65"
                      >
                        {exportingHd ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : exportQuality === '1080p' ? (
                          <Download className="h-4 w-4" />
                        ) : exportQuality === 'print' ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        <span>
                          {exportingHd
                            ? exportStatus
                            : exportQuality === '1080p'
                              ? m.export.btnDownload1080p
                              : exportQuality === 'print'
                                ? m.export.btnDownload300dpi
                                : m.export.btnDownload8k}
                        </span>
                      </button>

                      {/* Reference-aligned metadata & Compare all plans ↗ link row */}
                      <div className="flex items-center justify-between px-1 text-xs text-neutral-500">
                        <span>{m.export.noPaymentSub}</span>
                        <button
                          type="button"
                          disabled={exportingHd}
                          onClick={() => setCompareModalOpen(true)}
                          className="inline-flex items-center gap-1 font-medium text-neutral-600 transition hover:text-neutral-950 disabled:opacity-50"
                        >
                          <span>{m.export.compareAllPlans}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Full-Width Secondary Pack Card matching reference Image #1 */}
                      <button
                        type="button"
                        disabled={downloadingZip || exportingHd}
                        onClick={() => void handleDownloadZip()}
                        className="flex w-full items-center justify-between rounded-2xl border border-black/12 bg-white px-4 py-3 text-left transition hover:border-black/28 hover:bg-neutral-50/70 disabled:opacity-50"
                      >
                        <span className="inline-flex items-center gap-2.5 text-xs font-semibold text-neutral-900">
                          {downloadingZip ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <FileArchive className="h-4 w-4 text-neutral-700" />
                          )}
                          <span>{fmt(m.export.zipPackLabel, { count: plates.length })}</span>
                        </span>
                        <span className="rounded-full border border-black/12 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600">
                          {m.export.zipPackBadge}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

      {/* Fullscreen Layer Lightbox Modal (from Unfold click) */}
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
                <span>{m.strata[lightboxPlate.id].name}</span>
                <span className="text-xs font-normal opacity-60">
                  · {m.strata[lightboxPlate.id].description}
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
                  <span>{lightboxPlate.opaque ? m.deconstruct.downloadBasePng : m.deconstruct.downloadTransparentPng}</span>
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
                alt={m.strata[lightboxPlate.id].name}
                className="h-full w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* GHSL 1975–2020 Interactive Growth Timeline Scrubber (hidden while bottom popovers are open to prevent overlap) */}
      {exportStep === 0 &&
        !effectsMenuOpen &&
        !reelMenuOpen &&
        !layersMenuOpen &&
        growthFilm &&
        growthFilm.years.length > 1 &&
        filmOn &&
        (layout === 'slab' || layout === 'diorama') && (() => {
          const years = growthFilm.years;
          const firstYear = years[0];
          const lastYear = years[years.length - 1];
          const activeYear = Math.round(firstYear + (lastYear - firstYear) * filmProgress);
          return (
            <div className="pointer-events-none fixed bottom-[4.6rem] left-1/2 z-30 w-[min(360px,calc(100vw-2rem))] -translate-x-1/2">
              <div
                data-testid="growth-film-timeline"
                className={`pointer-events-auto flex items-center gap-2.5 rounded-full px-3 py-1.5 text-[11px] ${glassPill}`}
              >
                <button
                  type="button"
                  data-testid="growth-film-play"
                  aria-label={m.deconstruct.growthFilmToggle}
                  onClick={() => {
                    if (!filmPlaying && filmProgress >= 0.995) {
                      filmProgressRef.current = 0;
                      setFilmTimelineState({ film: growthFilm, progress: 0 });
                    }
                    setFilmPlaying((p) => !p);
                  }}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition ${
                    filmPlaying
                      ? 'bg-emerald-500 text-white'
                      : theme.isDarkUi
                        ? 'bg-white/14 text-white hover:bg-white/24'
                        : 'bg-neutral-950/10 text-neutral-950 hover:bg-neutral-950/18'
                  }`}
                >
                  {filmPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
                <span
                  data-testid="growth-film-year"
                  className="w-10 shrink-0 font-mono text-xs font-bold tabular-nums"
                >
                  {activeYear}
                </span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-50">
                  {firstYear}
                </span>
                <input
                  type="range"
                  data-testid="growth-film-scrubber"
                  aria-label={m.deconstruct.growthFilmToggle}
                  min={0}
                  max={1000}
                  step={1}
                  value={Math.round(filmProgress * 1000)}
                  onChange={(e) => {
                    const next = Number(e.target.value) / 1000;
                    setFilmPlaying(false);
                    filmProgressRef.current = next;
                    setFilmTimelineState({ film: growthFilm, progress: next });
                  }}
                  className={`h-1.5 flex-1 cursor-pointer appearance-none rounded-full ${
                    theme.isDarkUi
                      ? 'bg-white/20 accent-emerald-400'
                      : 'bg-black/15 accent-emerald-600'
                  }`}
                />
                <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-50">
                  {lastYear}
                </span>
              </div>
            </div>
          );
        })()}

      {/* Bottom Floating Studio Control Bar (hidden while in Framing / Download modal) */}
      {exportStep === 0 && (
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-30 max-w-[calc(100vw-1rem)] -translate-x-1/2">
        <div
          className={`pointer-events-auto relative flex flex-nowrap items-center gap-0.5 whitespace-nowrap rounded-full p-1 text-[11px] sm:gap-1 sm:p-1.5 sm:text-xs ${glassPill}`}
        >
          {/* Layout Switcher (Core 3 + Sleek 8-Effect Gallery Dropdown!) */}
          {(
            [
              ['stack', m.deconstruct.layoutStack],
              ['cascade', m.deconstruct.layoutCascade],
              ['unfold', fmt(m.deconstruct.layoutUnfold, { count: plates.length })],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setEffectsMenuOpen(false);
                setReelMenuOpen(false);
                handleLayoutChange(id);
              }}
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

          {/* 8 Advanced 3D Effects Popover Trigger */}
          <div className="relative">
            {(() => {
              const effectActive = isAdvancedEffect(layout);
              const effectMeta: Record<
                AdvancedEffectId,
                { name: string; desc: string; Icon: typeof Sparkles }
              > = {
                cutaway: {
                  name: m.deconstruct.effectCutawayName,
                  desc: m.deconstruct.effectCutawayDesc,
                  Icon: Scissors,
                },
                crystal: {
                  name: m.deconstruct.effectCrystalName,
                  desc: m.deconstruct.effectCrystalDesc,
                  Icon: Box,
                },
                fan: {
                  name: m.deconstruct.effectFanName,
                  desc: m.deconstruct.effectFanDesc,
                  Icon: BookOpen,
                },
                helix: {
                  name: m.deconstruct.effectHelixName,
                  desc: m.deconstruct.effectHelixDesc,
                  Icon: Sparkles,
                },
                blueprint: {
                  name: m.deconstruct.effectBlueprintName,
                  desc: m.deconstruct.effectBlueprintDesc,
                  Icon: Compass,
                },
                diorama: {
                  name: m.deconstruct.effectDioramaName,
                  desc: m.deconstruct.effectDioramaDesc,
                  Icon: Mountain,
                },
                slab: {
                  name: m.deconstruct.effectSlabName,
                  desc: m.deconstruct.effectSlabDesc,
                  Icon: Landmark,
                },
                lightbox: {
                  name: m.deconstruct.effectLightboxName,
                  desc: m.deconstruct.effectLightboxDesc,
                  Icon: Lamp,
                },
                dome: {
                  name: m.deconstruct.effectDomeName,
                  desc: m.deconstruct.effectDomeDesc,
                  Icon: Globe,
                },
              };
              const ActiveEffectIcon = effectActive ? effectMeta[layout].Icon : Wand2;
              return (
                <>
                  <button
                    type="button"
                    data-testid="effects-menu-trigger"
                    onClick={() => {
                      setLayersMenuOpen(false);
                      setThemeMenuOpen(false);
                      setReelMenuOpen(false);
                      setEffectsMenuOpen((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition ${
                      effectActive
                        ? theme.isDarkUi
                          ? 'bg-white text-neutral-950 font-semibold'
                          : 'bg-neutral-950 text-white font-semibold'
                        : 'opacity-85 hover:bg-current/8 hover:opacity-100'
                    }`}
                  >
                    <ActiveEffectIcon className="h-3.5 w-3.5" />
                    <span>
                      {effectActive ? effectMeta[layout].name : m.deconstruct.effectsBtn}
                    </span>
                    <ChevronDown
                      className={`h-3 w-3 opacity-60 transition-transform ${
                        effectsMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {effectsMenuOpen && (
                    <div
                      data-testid="effects-menu-popover"
                      className={`absolute bottom-12 left-0 w-[336px] max-w-[calc(100vw-2rem)] whitespace-normal rounded-2xl border p-3 shadow-2xl ${
                        theme.isDarkUi
                          ? 'border-white/15 bg-[#12161f] text-white'
                          : 'border-black/10 bg-white text-neutral-900'
                      }`}
                    >
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                          <Wand2 className="h-3.5 w-3.5 opacity-75" />
                          <span>{m.deconstruct.effectsTitle}</span>
                        </span>
                        {(layout === 'diorama' || layout === 'slab') && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {demLoading
                              ? m.deconstruct.dioramaLoadingDem
                              : demData
                                ? fmt(m.deconstruct.dioramaTerrainBadge, {
                                    kind: getTerrainKindLabel(demData.terrainKind),
                                    min: demData.minMeters,
                                    max: demData.maxMeters,
                                  })
                                : ''}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {ADVANCED_EFFECT_IDS.map((efId) => {
                          const meta = effectMeta[efId];
                          const Icon = meta.Icon;
                          const selected = layout === efId;
                          return (
                            <button
                              key={efId}
                              type="button"
                              data-effect-option={efId}
                              onClick={() => handleLayoutChange(efId)}
                              className={`flex items-start gap-2 rounded-xl border p-2 text-left transition ${
                                selected
                                  ? theme.isDarkUi
                                    ? 'border-white bg-white text-neutral-950 shadow-sm'
                                    : 'border-neutral-950 bg-neutral-950 text-white shadow-sm'
                                  : theme.isDarkUi
                                    ? 'border-white/10 bg-white/[0.04] hover:bg-white/10'
                                    : 'border-black/8 bg-black/[0.025] hover:bg-black/[0.06]'
                              }`}
                            >
                              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-85" />
                              <div className="min-w-0">
                                <div className="truncate text-[11px] font-semibold leading-tight">
                                  {meta.name}
                                </div>
                                <div
                                  className={`mt-0.5 truncate text-[10px] leading-tight ${
                                    selected ? 'opacity-75' : 'opacity-55'
                                  }`}
                                >
                                  {meta.desc}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Cutaway Sub-Style Selector (Diagonal / Radial / Step) */}
                      {layout === 'cutaway' && (
                        <div className="mt-2.5 flex items-center gap-1 rounded-xl bg-current/6 p-1">
                          {(
                            [
                              ['diagonal', m.deconstruct.cutawayDiagonal],
                              ['radial', m.deconstruct.cutawayRadial],
                              ['step', m.deconstruct.cutawayStep],
                            ] as const
                          ).map(([cId, cLbl]) => (
                            <button
                              key={cId}
                              type="button"
                              data-cutaway-style={cId}
                              onClick={() => setCutawayStyle(cId)}
                              className={`flex-1 rounded-lg py-1 text-[11px] font-medium transition ${
                                cutawayStyle === cId
                                  ? theme.isDarkUi
                                    ? 'bg-white text-neutral-950 font-semibold'
                                    : 'bg-white text-neutral-950 font-semibold shadow-2xs'
                                  : 'opacity-70 hover:opacity-100'
                              }`}
                            >
                              {cLbl}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Direct Spread (0-100%) quick slider inside Effects popover for instant Diorama/Stack/Lightbox expansion! */}
                      {layout !== 'unfold' && (
                        <div className="mt-2.5 flex items-center gap-2 border-t border-current/10 pt-2.5">
                          <span className="text-[11px] font-medium opacity-75">
                            {m.deconstruct.spread}
                          </span>
                          <input
                            type="range"
                            data-testid="effects-spread-slider"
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

                      {/* 生长膜开关：仅在捕获到 GHSL 胶片且当前为沙盘/立体模型时出现 */}
                      {growthFilm && (layout === 'slab' || layout === 'diorama') && (
                        <div className="mt-2.5 flex items-center gap-2 border-t border-current/10 pt-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium leading-tight">
                              {m.deconstruct.growthFilmToggle}
                            </div>
                            <div className="truncate text-[10px] leading-tight opacity-60">
                              {m.deconstruct.growthFilmHint}
                            </div>
                          </div>
                          <button
                            type="button"
                            data-testid="growth-film-toggle"
                            aria-pressed={filmOn}
                            aria-label={m.deconstruct.growthFilmToggle}
                            onClick={() => setFilmOn((v) => !v)}
                            className={`ml-auto h-4 w-7 shrink-0 rounded-full p-0.5 transition ${
                              filmOn
                                ? theme.isDarkUi
                                  ? 'bg-white/30'
                                  : 'bg-neutral-950/25'
                                : 'bg-current/12'
                            }`}
                          >
                            <span
                              className={`block h-3 w-3 rounded-full transition-transform ${
                                filmOn
                                  ? 'translate-x-3 bg-emerald-500'
                                  : 'translate-x-0 bg-current opacity-40'
                              }`}
                            />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          <span className="mx-0.5 h-4 w-px bg-current opacity-15" />

          <button
            type="button"
            onClick={() => {
              if (layout === 'unfold') {
                handleLayoutChange('stack');
                setSpinning(true);
              } else {
                setSpinning((s) => !s);
              }
            }}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium transition ${
              spinning && layout !== 'unfold'
                ? theme.isDarkUi
                  ? 'bg-white/20 text-white'
                  : 'bg-black/10 text-neutral-950'
                : 'opacity-75 hover:opacity-100'
            }`}
            title={m.deconstruct.autoSpin360}
          >
            <RotateCw
              className={`h-3.5 w-3.5 ${spinning && layout !== 'unfold' ? 'animate-spin' : ''}`}
            />
            <span className="hidden sm:inline">{m.deconstruct.spin}</span>
          </button>

          {/* Effect #9: City Growth Animation & Loop Video / GIF Recorder Popover */}
          <div className="relative">
            <button
              type="button"
              data-testid="reel-menu-trigger"
              onClick={() => {
                setLayersMenuOpen(false);
                setThemeMenuOpen(false);
                setEffectsMenuOpen(false);
                setReelMenuOpen((v) => !v);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium transition ${
                growthPlaying || recordingKind
                  ? theme.isDarkUi
                    ? 'bg-emerald-400 text-neutral-950 font-semibold'
                    : 'bg-emerald-600 text-white font-semibold'
                  : reelMenuOpen
                    ? theme.isDarkUi
                      ? 'bg-white/20 text-white'
                      : 'bg-black/10 text-neutral-950'
                    : 'opacity-80 hover:bg-current/8 hover:opacity-100'
              }`}
              title={m.deconstruct.reelTitle}
            >
              {recordingKind ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : growthPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Film className="h-3.5 w-3.5" />
              )}
              <span className="hidden lg:inline">
                {recordingKind
                  ? fmt(m.deconstruct.recordingProgress, { pct: recordingProgress })
                  : m.deconstruct.reelBtn}
              </span>
            </button>

            {reelMenuOpen && (
              <div
                data-testid="reel-menu-popover"
                className={`absolute bottom-12 left-1/2 w-[276px] -translate-x-1/2 whitespace-normal rounded-2xl border p-3.5 shadow-2xl ${
                  theme.isDarkUi
                    ? 'border-white/15 bg-[#12161f] text-white'
                    : 'border-black/10 bg-white text-neutral-900'
                }`}
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Film className="h-3.5 w-3.5 opacity-75" />
                    <span>{m.deconstruct.reelTitle}</span>
                  </span>
                </div>

                {/* Live City Growth Toggle */}
                <button
                  type="button"
                  data-testid="toggle-growth-btn"
                  disabled={Boolean(recordingKind)}
                  onClick={handleToggleGrowthAnimation}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition disabled:opacity-50 ${
                    growthPlaying
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : theme.isDarkUi
                        ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                        : 'bg-neutral-950 text-white hover:bg-neutral-800'
                  }`}
                >
                  {growthPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>{m.deconstruct.stopGrowth}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>{m.deconstruct.playGrowth}</span>
                    </>
                  )}
                </button>

                {/* Choreography Picker */}
                <div className="mt-2.5 space-y-1">
                  {(
                    [
                      ['growth', m.deconstruct.choreoGrowth],
                      ['turntable', m.deconstruct.choreoTurntable],
                      ['breathe', m.deconstruct.choreoBreathe],
                      ['flight', m.deconstruct.choreoFlight],
                    ] as const
                  ).map(([cId, cLbl]) => (
                    <button
                      key={cId}
                      type="button"
                      disabled={Boolean(recordingKind)}
                      onClick={() => setReelChoreography(cId)}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition ${
                        reelChoreography === cId
                          ? theme.isDarkUi
                            ? 'bg-white/16 text-white font-semibold'
                            : 'bg-black/8 text-neutral-950 font-semibold'
                          : 'opacity-70 hover:bg-current/5 hover:opacity-100'
                      }`}
                    >
                      <span>{cLbl}</span>
                      {reelChoreography === cId && <Check className="h-3 w-3" />}
                    </button>
                  ))}
                </div>

                {/* Export HD Video (frame-exact WebCodecs) + 6s Video + 4s Loop GIF */}
                <div className="mt-3 grid grid-cols-1 gap-1.5 border-t border-current/10 pt-2.5">
                  <button
                    type="button"
                    data-testid="export-hd-video-btn"
                    disabled={Boolean(recordingKind)}
                    onClick={() => void handleExportHdVideo()}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-semibold transition disabled:opacity-50 ${
                      theme.isDarkUi
                        ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                        : 'bg-neutral-950 text-white hover:bg-neutral-800'
                    }`}
                  >
                    {recordingKind === 'hd' ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>
                          {fmt(m.deconstruct.recordingProgress, { pct: recordingProgress })}
                        </span>
                      </>
                    ) : (
                      <>
                        <Monitor className="h-3.5 w-3.5" />
                        <span>{m.deconstruct.exportHdVideoBtn}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="record-video-btn"
                    disabled={Boolean(recordingKind)}
                    onClick={() => void handleRecordReel('video')}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-semibold transition disabled:opacity-50 ${
                      theme.isDarkUi
                        ? 'border-white/18 bg-white/8 hover:bg-white/15'
                        : 'border-black/12 bg-white hover:bg-neutral-50'
                    }`}
                  >
                    {recordingKind === 'video' ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>
                          {fmt(m.deconstruct.recordingProgress, { pct: recordingProgress })}
                        </span>
                      </>
                    ) : (
                      <>
                        <Video className="h-3.5 w-3.5" />
                        <span>{m.deconstruct.exportVideoBtn}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="record-gif-btn"
                    disabled={Boolean(recordingKind)}
                    onClick={() => void handleRecordReel('gif')}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-semibold transition disabled:opacity-50 ${
                      theme.isDarkUi
                        ? 'border-white/18 bg-white/8 hover:bg-white/15'
                        : 'border-black/12 bg-white hover:bg-neutral-50'
                    }`}
                  >
                    {recordingKind === 'gif' ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>
                          {fmt(m.deconstruct.recordingProgress, { pct: recordingProgress })}
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{m.deconstruct.exportGifBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => zoomStack(-0.9)}
            className="rounded-full p-1.5 opacity-75 hover:opacity-100"
            title={m.studio.zoomIn}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zoomStack(0.9)}
            className="rounded-full p-1.5 opacity-75 hover:opacity-100"
            title={m.studio.zoomOut}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetOrbit}
            className="rounded-full p-1.5 opacity-75 hover:opacity-100"
            title={m.deconstruct.resetAngle}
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
                setEffectsMenuOpen(false);
                setReelMenuOpen(false);
                onOpenAreaPicker();
              }}
              title={m.deconstruct.areaTooltip}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium opacity-80 hover:bg-current/8 hover:opacity-100"
            >
              {reloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Crop className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">{m.deconstruct.area}</span>
            </button>
          )}

          {/* Plate Mask Shape Selector */}
          <div className="flex items-center gap-0.5 rounded-full bg-current/6 p-0.5">
            {(
              [
                ['plate', m.deconstruct.maskPlate],
                ['organic', m.deconstruct.maskOrganic],
                ['circle', m.deconstruct.maskCircle],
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

          <span className="mx-0.5 h-4 w-px bg-current opacity-15" />

          {/* Layers Toggle Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setEffectsMenuOpen(false);
                setReelMenuOpen(false);
                setLayersMenuOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium opacity-85 hover:opacity-100"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{fmt(m.deconstruct.layersCount, { count: activeLayerCount })}</span>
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
                      {fmt(m.deconstruct.urbanStrata, { active: activeLayerCount, total: plates.length })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSpinning((s) => !s)}
                      title={m.deconstruct.autoSpin360}
                      aria-label={m.deconstruct.autoSpin360}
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
                      title={m.deconstruct.reset3dAngle}
                      aria-label={m.deconstruct.reset3dAngle}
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
                      <span>{m.deconstruct.autoSpin360}</span>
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
                      <span>{m.deconstruct.reset3dAngle}</span>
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
                      {m.deconstruct.spread}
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

                {/* 2-column section toggle grid, top stratum → 01 Underground */}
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
                        <span className="truncate">{m.strata[pl.id].shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Share Button — opens 3D Share this map modal (aligned to 01_ref_dec_share.png!) */}
          <button
            type="button"
            disabled={reloading}
            onClick={() => {
              setLayersMenuOpen(false);
              setThemeMenuOpen(false);
              setEffectsMenuOpen(false);
              setReelMenuOpen(false);
              setSpinning(false);
              setGrowthPlaying(false);
              setHoveredLayer(null);
              setPinnedLayer(null);
              setSharePosterDataUrl(null);
              setPostDownloadBanner(null);
              setShareModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium opacity-85 transition hover:bg-current/8 hover:opacity-100"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{m.common.share}</span>
          </button>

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
            <span>{m.common.download}</span>
          </button>
        </div>
      </div>
      )}

      {/* Floating Post-Download Confirmation Toast (aligned to everycitymap.com top-center pill!) */}
      {downloadToast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-[60] -translate-x-1/2">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-black/10 bg-white px-5 py-3 text-xs font-semibold text-neutral-950 shadow-[0_12px_36px_rgba(15,23,42,0.18)]">
            <CheckCircle2 className="h-4 w-4 shrink-0 fill-neutral-950 text-white" />
            <span>{downloadToast}</span>
          </div>
        </div>
      )}

      {/* Compare All Export Formats Modal (opened by "Compare all plans ↗") */}
      <FormatCompareModal
        open={compareModalOpen}
        onClose={() => setCompareModalOpen(false)}
        cityName={cityName}
        presetName={activePreset.name}
        dims1080={`${exportTierDims['1080p'].width} × ${exportTierDims['1080p'].height} px`}
        dimsPrint={`${exportTierDims.print.width} × ${exportTierDims.print.height} px`}
        dims8k={`${exportTierDims['8k'].width} × ${exportTierDims['8k'].height} px`}
        selectedQuality={exportQuality}
        onSelectQuality={(q) => setExportQuality(q)}
        onDownloadZip={() => void handleDownloadZip()}
        onDownloadUnfolded={() => void handleDownloadUnfoldedPng()}
      />

      {/* 3D Deconstruct Share Modal (1:1 aligned to everycitymap.com Share this map) */}
      <ShareModal
        open={shareModalOpen}
        onClose={() => {
          setShareModalOpen(false);
          setPostDownloadBanner(null);
          setSharePosterDataUrl(null);
        }}
        getArtworkSource={captureShareArtworkSource}
        artworkFit={sharePosterDataUrl ? 'contain' : 'cover'}
        artworkBg={theme.palette.deconstructBgInner}
        postDownloadBanner={postDownloadBanner}
        citySlug={citySlug}
        cityName={cityName}
        country={country}
        themeId={themeId}
        lat={lat}
        lng={lng}
        shareUrl={resolvedShareUrl}
        initialStyle={holidayFrame === 'none' ? 'classic' : holidayFrame}
        initialHolidayGreeting={holidayGreeting}
      />
    </div>
  );
}
