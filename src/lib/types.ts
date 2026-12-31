/**
 * [INPUT]: 无外部依赖（全局领域类型原点）
 * [OUTPUT]: 导出 ThemeId、LayerGroupId、DeconstructLayout、ReelChoreography、City、StudioState、SavedMap 等全仓共享类型
 * [POS]: lib 与所有上层模块的唯一领域语言契约，消除跨层类型漂移
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
export type ThemeId =
  | 'atlas'
  | 'paper'
  | 'ink'
  | 'contrast'
  | 'beige'
  | 'terracotta'
  | 'autumn'
  | 'cobalt'
  | 'noir'
  | 'watercolor'
  | 'wash'
  | 'sunset'
  | 'pastel'
  | 'ocean'
  | 'forest'
  | 'copper'
  | 'emerald'
  | 'metro'
  | 'blueprint'
  | 'night'
  | 'midnight'
  | 'cyberpunk';

/** Three customizable signature colors per theme: [Base/Land, Water, Accent/Zones] */
export type ThemeColorTriplet = [string, string, string];
export type ThemeColorOverrides = Partial<Record<ThemeId, ThemeColorTriplet>>;

export type ThemeCategory =
  | 'EDITORIAL & PRINT'
  | 'ARTISTIC'
  | 'TRANSIT & ARCHITECTURAL';

/** 城市剖面分层（自下而上）；'all' 表示不隔离 */
export type LayerGroupId =
  | 'all'
  | 'underground'
  | 'terrain'
  | 'water'
  | 'green'
  | 'publicSpace'
  | 'zones'
  | 'buildings'
  | 'streets';

/** 垂直剖面分层（与实时地图的单层隔离共用 id） */
export type VerticalLayerId = Exclude<LayerGroupId, 'all'>;

/** 路网等级剖面分层：自下（步行小径）而上（快速路） */
export type RoadTierId =
  | 'roadPaths'
  | 'roadLanes'
  | 'roadLocal'
  | 'roadCollector'
  | 'roadArterial'
  | 'roadExpress';

/** 建筑高度剖面分层：自下（低层）而上（超高层） */
export type HeightBandId =
  | 'heightLow'
  | 'heightMid'
  | 'heightHigh'
  | 'heightTower'
  | 'heightSky'
  | 'heightSuper';

/** 剖面切分轴：垂直位置（地下 → 地面）、路网等级（毛细 → 动脉）或建筑高度（低层 → 超高层） */
export type SectionAxisId = 'vertical' | 'roads' | 'heights';

export type DeconstructLayerId = VerticalLayerId | RoadTierId | HeightBandId;

export type WeatherType = 'clear' | 'rain' | 'fog' | 'snow';

export type StoryPinIconId = 'pin' | 'heart' | 'star' | 'flag' | 'camera';

export interface CustomStoryPin {
  id: string;
  lng: number;
  lat: number;
  title: string;
  date: string;
  note: string;
  icon: StoryPinIconId;
  color: string;
}

export type DeconstructLayout =
  | 'stack'
  | 'cascade'
  | 'unfold'
  | 'cutaway'
  | 'crystal'
  | 'fan'
  | 'helix'
  | 'blueprint'
  | 'diorama'
  | 'slab'
  | 'lightbox'
  | 'dome';

export type CutawayStyle = 'diagonal' | 'radial' | 'step';

export type ReelChoreography = 'growth' | 'turntable' | 'breathe' | 'flight';

export type PlateMaskShape = 'plate' | 'organic' | 'circle';

export type Continent =
  | 'Asia'
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Africa'
  | 'Oceania';

export type BBox = [number, number, number, number]; // [west, south, east, north]

export interface City {
  slug: string;
  name: string;
  nativeName: string;
  country: string;
  countryCode: string;
  continent: Continent;
  lat: number;
  lng: number;
  /** Metropolitan bounding box [west, south, east, north] for full-city Studio framing */
  bbox: BBox;
  timezone: string;
  defaultZoom: number;
  defaultBearing: number;
  defaultPitch: number;
  weight: 1 | 2 | 3 | 4 | 5;
  spotlight?: boolean;
  tagline: string;
  recommendedTheme: ThemeId;
  characteristics?: {
    primaryForm: [string, string];
    streetRhythm: [string, string];
    bestAnchor: [string, string];
  };
  editorialNote?: string;
}

export interface FeaturedHeroCity {
  slug: string;
  label: string;
  tagline: string;
  lat: number;
  lng: number;
  zoom: number;
  bearing: number;
  pitch: number;
  timezone: string;
  theme: ThemeId;
}

export interface CuratedView {
  id: string;
  title: string;
  citySlug: string;
  cityName: string;
  country: string;
  description: string;
  collection: 'water' | 'grid' | 'perspectives';
  theme: ThemeId;
  mode: '2d' | '3d';
  camera: CameraState;
  accentColor: string;
}

export interface CameraState {
  lng: number;
  lat: number;
  zoom: number;
  bearing: number;
  pitch: number;
}

export type RoadWeightStyle = 'delicate' | 'balanced' | 'bold';

export interface MapLayerVisibility {
  hideAllLabels: boolean;
  showPoi: boolean;
  showPlaceLabels: boolean;
  showRoadLabels: boolean;
  showBuildings: boolean;
  /** 三档路网线宽风格（默认 balanced） */
  roadWeight?: RoadWeightStyle;
  /** 暗黑主题 GPU 霓虹发光路网与亮芯（缺省时对 cyberpunk/midnight 自动开启） */
  neonGlow?: boolean;
}

export interface AtmosphereState {
  live: boolean;
  /** Minutes from midnight in city local time [0..1439] */
  minutes: number;
  /** Month index 0..11 */
  month: number;
  weather: WeatherType;
}

export interface TriptychShareSlot {
  /** 策展城市 slug；非策展全球自定义地点时省略 */
  slug?: string;
  name?: string;
  country?: string;
  lat?: number;
  lng?: number;
  defaultZoom?: number;
}

export interface TriptychShareSnapshot {
  slots: [TriptychShareSlot, TriptychShareSlot, TriptychShareSlot];
  themes: [ThemeId, ThemeId, ThemeId];
  layout: 'gallery' | 'panoramic';
  darkFrame: boolean;
  equalScale: boolean;
  seriesTitle: string;
  baseZoom: number;
}

export type CompareMode = 'theme' | 'daynight' | 'growth' | 'cities';

export interface CompareShareRightPlace {
  /** 策展城市 slug；非策展全球地点或手动微调中心点时携带 lat/lng */
  slug?: string;
  name?: string;
  lat?: number;
  lng?: number;
  timezone?: string;
}

export interface CompareShareSnapshot {
  mode: CompareMode;
  rightThemeId?: ThemeId;
  rightPlace?: CompareShareRightPlace;
  splitPct: number;
}

export interface RibbonShareSnapshot {
  themes: ThemeId[];
  angle: 'vertical' | 'diagonal';
  darkFrame: boolean;
}

export interface DeconstructShareSnapshot {
  layout: DeconstructLayout;
  axis: SectionAxisId;
  mask: PlateMaskShape;
  filmSource?: 'ghsl' | 'historical';
  filmOn?: boolean;
}

export interface StudioState {
  citySlug: string;
  cityName: string;
  country: string;
  timezone: string;
  theme: ThemeId;
  customColors?: ThemeColorTriplet;
  mode: '2d' | '3d';
  camera: CameraState;
  layers: MapLayerVisibility;
  isolatedLayer: LayerGroupId;
  atmosphere: AtmosphereState;
  storyPins?: CustomStoryPin[];
  showJourneyLine?: boolean;
  triptych?: TriptychShareSnapshot;
  ribbon?: RibbonShareSnapshot;
  compare?: CompareShareSnapshot;
  deconstruct?: DeconstructShareSnapshot;
}

export interface SavedMap {
  id: string;
  title: string;
  citySlug: string;
  cityName: string;
  country: string;
  theme: ThemeId;
  mode: '2d' | '3d';
  camera: CameraState;
  layers: MapLayerVisibility;
  atmosphere: AtmosphereState;
  thumbnail?: string;
  savedAt: string;
}

export interface GpxPoint {
  lat: number;
  lng: number;
  ele?: number;
}

export interface GpxRoute {
  id: string;
  name: string;
  citySlug?: string;
  points: GpxPoint[];
  distanceKm: number;
  elevationGainM: number;
  color: string;
  width: number;
}

export type ExportCategory = 'social' | 'print' | 'wallpaper';

export type PosterOverlayStyle = 'minimal' | 'editorial' | 'gallery' | 'swiss' | 'poster';

export type PosterFontStyle =
  | 'serif'
  | 'sans'
  | 'mono'
  | 'didone'
  | 'architect'
  | 'grotesk'
  | 'cjkSerif';

export interface ExportPreset {
  id: string;
  category: ExportCategory;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  printLabel?: string;
  dpi?: number;
}

export interface DeconstructPlate {
  id: DeconstructLayerId;
  index: string;
  name: string;
  shortName: string;
  description: string;
  dotColor: string;
  opaque: boolean;
  dataUrl: string;
  width: number;
  height: number;
  /** 该层在当前尺度几乎无数据（如小城市或数据稀疏地区），UI 据此提示放大 */
  sparse?: boolean;
  /** 离屏捕捉时的真实地理边界 [west, south, east, north]，用于 3D 地形沙盘精准采样 DEM 高程 */
  bbox?: BBox;
  /** 捕捉时的缩放级别 */
  zoom?: number;
}

export interface GeocoderResult {
  id: string;
  name: string;
  nativeName?: string;
  country: string;
  state?: string;
  lat: number;
  lng: number;
  bbox?: BBox;
  slug?: string;
  isCurated?: boolean;
  timezone?: string;
}
