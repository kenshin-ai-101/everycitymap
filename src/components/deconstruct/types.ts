/**
 * [INPUT]: 依赖 three、@/lib/types 与 @/lib/demHeightmap / @/lib/deconstructEffects / @/lib/growthFilm
 * [OUTPUT]: 对外提供 ProjectedLabel、CameraOrbitState、SceneRenderHandles、SceneMutableRefs、FramePoserFn 与 DeconstructSceneControls 共享类型
 * [POS]: components/deconstruct 的内部领域契约，统一 useDeconstructScene、scenePose、useDeconstructExport 与各 UI 子组件的通信边界
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type * as THREE from 'three';
import type { StageEffectPropsRig } from '@/lib/deconstructEffects';
import type { DemHeightmapData } from '@/lib/demHeightmap';
import type { GrowthFilm } from '@/lib/growthFilm';
import type { HistoricalStoryPin } from '@/lib/historicalPlaces';
import type {
  CutawayStyle,
  DeconstructLayerId,
  DeconstructLayout,
  PlateMaskShape,
  ReelChoreography,
} from '@/lib/types';

export interface ProjectedLabel {
  id: DeconstructLayerId;
  index: string;
  name: string;
  shortName: string;
  dotColor: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface ProjectedStoryPin {
  pin: HistoricalStoryPin;
  anchorX: number;
  anchorY: number;
  tipX: number;
  tipY: number;
  visible: boolean;
}

export interface CameraOrbitState {
  yaw: number;
  pitch: number;
  distance: number;
  lookY: number;
  targetYaw: number;
  targetPitch: number;
  targetDistance: number;
  targetLookY: number;
  panX: number;
  panY: number;
  targetPanX: number;
  targetPanY: number;
}

export interface SceneRenderHandles {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  group: THREE.Group;
  groundShadow: THREE.Mesh;
  hitPlaneGeom: THREE.PlaneGeometry;
  fanHitPlaneGeom: THREE.PlaneGeometry;
  meshMap: Map<DeconstructLayerId, THREE.Mesh>;
  shadowMap: Map<DeconstructLayerId, THREE.Mesh>;
  hitMeshMap: Map<DeconstructLayerId, THREE.Mesh>;
  focusBackingMesh: THREE.Mesh;
  filmMesh: THREE.Mesh;
  filmMat: THREE.ShaderMaterial;
  propsRig: StageEffectPropsRig;
}

export interface SceneMutableRefs {
  layout: DeconstructLayout;
  cutawayStyle: CutawayStyle;
  lightboxLit: boolean;
  lightboxBrightness: number;
  bookPageIdx: number;
  bookAutoFlip: boolean;
  bookAutoStartMs: number;
  growthPlaying: boolean;
  growthStartMs: number;
  demData: DemHeightmapData | null;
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
  filmTextures: THREE.Texture[];
  filmProgress: number;
  frameBadge: string | undefined;
  exportingLock: boolean;
  hoverSource: 'none' | 'pill' | 'canvas';
  storyPins: HistoricalStoryPin[];
}

export type FramePoserFn = (
  t: number,
  choreography: ReelChoreography
) => HTMLCanvasElement | null;

export interface DeconstructSceneControls {
  applyOrbitPreset: (layout: Exclude<DeconstructLayout, 'unfold'>, plateCount: number) => void;
  zoomCamera: (delta: number) => void;
  setHoverPill: (id: DeconstructLayerId) => void;
  clearHoverPill: () => boolean;
  resetHoverSource: () => void;
  markGrowthStarted: () => void;
  markBookAutoStarted: () => void;
  setFilmProgress: (next: number) => void;
  setExportingLock: (locked: boolean) => void;
  getFrameBadge: () => string | undefined;
  getFramePoser: () => FramePoserFn | null;
  setExportViewport: (size: { width: number; height: number } | null) => void;
  getMountHeight: () => number;
  getRenderBundle: () => {
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    meshes: Map<DeconstructLayerId, THREE.Mesh>;
  } | null;
  captureCanvasSnapshot: (
    bgInner: string,
    bgOuter: string,
    renderFirst?: boolean
  ) => HTMLCanvasElement | null;
}
