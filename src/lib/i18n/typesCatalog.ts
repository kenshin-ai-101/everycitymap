/**
 * [INPUT]: 依赖 @/lib/types 的 ThemeId/DeconstructLayerId/ThemeCategory/Continent，依赖 @/lib/holidayFrames 与 @/lib/thematic 类型
 * [OUTPUT]: 对外提供 MessagesCatalog（分享、规格对比、框选、城市目录与指南、计算器、专题、菜系、主题、分层与节气元数据字典契约）
 * [POS]: i18n 的目录与专题域类型契约分片，由 types.ts 聚合为完整 Messages
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type {
  Continent,
  DeconstructLayerId,
  ThemeCategory,
  ThemeId,
} from '@/lib/types';
import type { GiftMarkId, HolidayFrameId } from '@/lib/holidayFrames';
import type { CuisineGroupId } from '@/lib/thematic/types';
import type { LabeledCuisine } from '@/lib/thematic/food';

type HolidayThemeId = Exclude<HolidayFrameId, 'none'>;

export interface MessagesCatalog {
  share: {
    title: string;
    renderingCard: string;
    showCoordinates: string;
    signedAs: string;
    addAvatarAndName: string;
    optionalNoSignIn: string;
    namePlaceholder: string;
    changeAvatar: string;
    uploadAvatar: string;
    postcardArtwork: string;
    postcardMapView: string;
    holidayCardStyle: string;
    classic: string;
    shareImage: string;
    saveShareCard: string;
    feedbackSaved: string;
    feedbackShared: string;
    feedbackCopiedImg: string;
    feedbackReadyPng: string;
    feedbackInstagram: string;
    shareTextTemplate: string;
    copyLink: string;
    copied: string;
    shareOnX: string;
    shareOnThreads: string;
    shareOnInstagram: string;
    shareOnReddit: string;
    shareOnPinterest: string;
    shareOnLinkedIn: string;
    shareOnFacebook: string;
  };
  compare: {
    title: string;
    subtitle: string;
    subtleSignature: string;
    watermarkFree: string;
    bestDetail: string;
    t1f1: string;
    t1f2: string;
    t1f3: string;
    t2f1: string;
    t2f2: string;
    t2f3: string;
    t3f1: string;
    t3f2: string;
    t3f3: string;
    useThisFormat: string;
    designerPacksLabel: string;
    unfoldedPng: string;
  };
  areaCrop: {
    title: string;
    subtitle: string;
    hint: string;
    rebuilding: string;
    apply: string;
  };
  citiesPage: {
    kicker: string;
    title: string;
    subtitle: string;
    selectedPerspectives: string;
    colAll: string;
    colWater: string;
    colGrid: string;
    colPerspectives: string;
    directoryTitle: string;
    directorySubtitle: string;
    filterPlaceholder: string;
  };
  cityGuide: {
    createCustomMap: string;
    defaultDescription: string;
    customizeInStudio: string;
    deconstructLayers: string;
    themesKicker: string;
    openIn8Styles: string;
    recommendedStart: string;
    clickAnyTheme: string;
    characteristicsKicker: string;
    characteristicsTitle: string;
    primaryForm: string;
    streetRhythm: string;
    bestAnchor: string;
    deconstructKicker: string;
    deconstructTitle: string;
    deconstructDesc: string;
    openInDeconstruct: string;
    workshopsKicker: string;
    workshopsTitle: string;
    workshopCompareTitle: string;
    workshopCompareDesc: string;
    workshopRibbonTitle: string;
    workshopRibbonDesc: string;
    workshopTriptychTitle: string;
    workshopTriptychDesc: string;
    workshop3dTitle: string;
    workshop3dDesc: string;
  };
  calculator: {
    kicker: string;
    title: string;
    subtitle: string;
    modeImageToPrint: string;
    modePrintToPixels: string;
    imageDimensions: string;
    inspectLocalFile: string;
    targetPrintSize: string;
    qualityExcellent: string;
    qualityExcellentDesc: string;
    qualityGood: string;
    qualityGoodDesc: string;
    qualityLow: string;
    qualityLowDesc: string;
    gaugeLow: string;
    gaugeGood: string;
    gaugeExcellent: string;
    printDimensions: string;
    targetPrintPpi: string;
    requiredPixelsAt: string;
    fitsIn8000px: string;
    largeWallHint: string;
    quickRefKicker: string;
    quickRefTitle: string;
    colSize: string;
    colPrintDimensions: string;
    colRequiredPixels: string;
    ctaTitle: string;
    ctaSubtitle: string;
  };
  thematic: {
    title: string;
    tooltip: string;
    subtitle: string;
    none: string;
    foodName: string;
    foodDesc: string;
    compassName: string;
    compassDesc: string;
    terrainName: string;
    terrainDesc: string;
    foodZoomHint: string;
    foodLoading: string;
    foodZoomButton: string;
    foodAutoZoomToast: string;
    foodVenues: string;
    foodSignature: string;
    foodSource: string;
    publicLifeName: string;
    publicLifeDesc: string;
    publicLifeParks: string;
    publicLifeSports: string;
    publicLifeCulture: string;
    publicLifeLoading: string;
    publicLifeZoomHint: string;
    publicLifeZoomButton: string;
    publicLifeAutoZoomToast: string;
    publicLifeCount: string;
    publicLifeSource: string;
    cityMemoryName: string;
    cityMemoryDesc: string;
    natureShapeName: string;
    natureShapeDesc: string;
    cityGrowthName: string;
    cityGrowthDesc: string;
    cityGrowthYear: string;
    cityGrowthBoundaryLoading: string;
    cityGrowthBoundaryUnavailable: string;
    cityMovementName: string;
    cityMovementDesc: string;
    cityTidePeriodLabel: string;
    cityTideWeekdayAm: string;
    cityTideWeekdayPm: string;
    cityTideWeekend: string;
    cityTideLow: string;
    cityTideHigh: string;
    cityTideSource: string;
    cityFunctionName: string;
    cityFunctionDesc: string;
    cityFunctionViewLabel: string;
    cityFunctionLandUse: string;
    cityFunctionPopulation: string;
    cityFunctionResidential: string;
    cityFunctionCommercial: string;
    cityFunctionPublic: string;
    cityFunctionIndustrial: string;
    populationProxyLow: string;
    populationProxyHigh: string;
    dayNightName: string;
    dayNightDesc: string;
    dayNightEducation: string;
    dayNightMarkets: string;
    dayNightMalls: string;
    dayNightNightlife: string;
    dayNightCinema: string;
    dayNightDayPlaces: string;
    dayNightFoodStay: string;
    compassOrder: string;
    compassDominant: string;
    compassStats: string;
    compassGrid: string;
    compassMixed: string;
    compassOrganic: string;
    compassEmpty: string;
    compassMajorOnly: string;
    compassDownload: string;
    compassDownloaded: string;
    terrainTint: string;
    terrainContours: string;
    terrainInterval: string;
    terrainSeaLevel: string;
    terrainSeaLevelValue: string;
    terrainDsmNote: string;
    terrainSource: string;
    terrainFloodNote: string;
  };
  cuisineGroups: Record<CuisineGroupId, string>;
  cuisines: Record<LabeledCuisine, string>;
  themes: Record<ThemeId, { name: string; shortName: string; subtitle: string }>;
  themeCategories: Record<ThemeCategory, string>;
  colorSlots: {
    base: string;
    water: string;
    accent: string;
  };
  strata: Record<
    DeconstructLayerId,
    { name: string; shortName: string; description: string }
  >;
  holidayThemes: Record<HolidayThemeId, string>;
  giftMarks: Record<GiftMarkId, string>;
  continents: Record<Continent, string>;
  months: [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  seasons: {
    spring: string;
    summer: string;
    autumn: string;
    winter: string;
  };
  weather: {
    clear: string;
    rain: string;
    fog: string;
    snow: string;
  };
}
