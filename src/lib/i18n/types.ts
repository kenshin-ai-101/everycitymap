/**
 * [INPUT]: 依赖 @/lib/types 的 ThemeId/DeconstructLayerId/ThemeCategory/Continent，依赖 @/lib/holidayFrames 的 HolidayFrameId/GiftMarkId
 * [OUTPUT]: 对外提供 Locale、LocaleOption、LOCALE_OPTIONS、Messages
 * [POS]: i18n 的类型契约中心，以领域 ID 为键约束所有字典，领域模型变更即触发编译期同步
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

export type Locale =
  | 'zh-CN'
  | 'zh-TW'
  | 'en'
  | 'ja'
  | 'ko'
  | 'es'
  | 'de'
  | 'fr';

export interface LocaleOption {
  code: Locale;
  label: string;
  shortLabel: string;
  htmlLang: string;
  /** BigDataCloud localityLanguage code */
  bdcLang: string;
  /** Nominatim accept-language header */
  nominatimLang: string;
  /** Wikipedia subdomain */
  wikiLang: string;
}

export const LOCALE_OPTIONS: LocaleOption[] = [
  {
    code: 'zh-CN',
    label: '简体中文',
    shortLabel: '简',
    htmlLang: 'zh-CN',
    bdcLang: 'zh',
    nominatimLang: 'zh-CN,zh',
    wikiLang: 'zh',
  },
  {
    code: 'zh-TW',
    label: '繁體中文',
    shortLabel: '繁',
    htmlLang: 'zh-TW',
    bdcLang: 'zh-Hant',
    nominatimLang: 'zh-TW,zh-Hant',
    wikiLang: 'zh',
  },
  {
    code: 'en',
    label: 'English',
    shortLabel: 'EN',
    htmlLang: 'en',
    bdcLang: 'en',
    nominatimLang: 'en',
    wikiLang: 'en',
  },
  {
    code: 'ja',
    label: '日本語',
    shortLabel: 'JA',
    htmlLang: 'ja',
    bdcLang: 'ja',
    nominatimLang: 'ja',
    wikiLang: 'ja',
  },
  {
    code: 'ko',
    label: '한국어',
    shortLabel: 'KO',
    htmlLang: 'ko',
    bdcLang: 'ko',
    nominatimLang: 'ko',
    wikiLang: 'ko',
  },
  {
    code: 'es',
    label: 'Español',
    shortLabel: 'ES',
    htmlLang: 'es',
    bdcLang: 'es',
    nominatimLang: 'es',
    wikiLang: 'es',
  },
  {
    code: 'de',
    label: 'Deutsch',
    shortLabel: 'DE',
    htmlLang: 'de',
    bdcLang: 'de',
    nominatimLang: 'de',
    wikiLang: 'de',
  },
  {
    code: 'fr',
    label: 'Français',
    shortLabel: 'FR',
    htmlLang: 'fr',
    bdcLang: 'fr',
    nominatimLang: 'fr',
    wikiLang: 'fr',
  },
];

export interface Messages {
  common: {
    language: string;
    free: string;
    done: string;
    close: string;
    cancel: string;
    reset: string;
    clear: string;
    remove: string;
    all: string;
    live: string;
    studio: string;
    download: string;
    share: string;
    continue: string;
    turnOff: string;
    selected: string;
    cityLayers: string;
    searchWorldwide: string;
    openInStudio: string;
    pickingCity: string;
    webglUnavailableTitle: string;
    webglUnavailableDesc: string;
    webglRetry: string;
  };
  nav: {
    explore: string;
    howItWorks: string;
    surpriseMe: string;
    printCalculator: string;
    openStudio: string;
  };
  home: {
    yourMapOf: string;
    changeCity: string;
    citiesAcrossTimeLive: string;
    routes: string;
    enterCity: string;
    chooseCityTitle: string;
    chooseCitySubtitle: string;
    searchAllCities: string;
    browseCityGuides: string;
    nextPerspectiveTitle: string;
    nextPerspectiveSubtitle: string;
    openThisView: string;
    exploreAllCollections: string;
    howItWorksKicker: string;
    howItWorksTitle: string;
    howItWorksSubtitle: string;
    step1Kicker: string;
    step1Title: string;
    step1Desc: string;
    step1Bullet1: string;
    step1Bullet2: string;
    step2Kicker: string;
    step2Title: string;
    step2Desc: string;
    step2Bullet1: string;
    step2Bullet2: string;
    step3Kicker: string;
    step3Title: string;
    step3Desc: string;
    step3Bullet1: string;
    step3Bullet2: string;
    anatomyKicker: string;
    anatomyTitle: string;
    tryDeconstructShanghai: string;
    baseBadge: string;
    jumpInto3dStack: string;
    footerTagline: string;
    footerExplore: string;
    footerSelectedMaps: string;
    footerCityCloud: string;
    footerCreate: string;
    footerMapStudio: string;
    footerDeconstruct: string;
    footerMapData: string;
    footerEdition: string;
  };
  search: {
    title: string;
    placeholder: string;
    curatedCities: string;
    worldwideResults: string;
    searchingOsm: string;
    noMatches: string;
    footerHint: string;
  };
  studio: {
    toolsAria: string;
    homeTooltip: string;
    searchTooltip: string;
    routesTooltip: string;
    locateTooltip: string;
    themeTooltip: string;
    layersTooltip: string;
    atmosphereTooltip: string;
    savedTooltip: string;
    shareTooltip: string;
    holidayTooltip: string;
    downloadTooltip: string;
    cityPillTooltip: string;
    selectedLocationAria: string;
    selectedPoint: string;
    selectedLocation: string;
    findingLocation: string;
    clearPinAria: string;
    addToSaved: string;
    themeTitle: string;
    shuffleTheme: string;
    compareThemes: string;
    themeJson: string;
    contactSheetTitle: string;
    contactSheetSubtitle: string;
    contactSheetRendering: string;
    contactSheetDownload: string;
    contactSheetDownloaded: string;
    themeJsonTitle: string;
    themeJsonExportTab: string;
    themeJsonImportTab: string;
    themeJsonCopy: string;
    themeJsonCopied: string;
    themeJsonDownload: string;
    themeJsonCopyLink: string;
    themeJsonLinkCopied: string;
    themeJsonPastePlaceholder: string;
    themeJsonUploadFile: string;
    themeJsonApply: string;
    themeJsonInvalid: string;
    themeJsonApplied: string;
    themeJsonFormatHint: string;
    threeColorSettings: string;
    pickCustomColor: string;
    layersTitle: string;
    hideAllLabels: string;
    pointsOfInterest: string;
    placeNames: string;
    roadNames: string;
    buildings3d: string;
    atmosphereTitle: string;
    seasonMonth: string;
    weather: string;
    daylight: string;
    resetAtmosphereTooltip: string;
    savedMapsTitle: string;
    addCurrentMap: string;
    noSavedMaps: string;
    routesTitle: string;
    importGpx: string;
    clearRoute: string;
    pauseJourney: string;
    replayRoute: string;
    featuredRuns: string;
    elevUnit: string;
    cameraControlsAria: string;
    switchTo2d: string;
    switchTo3d: string;
    explodedStackTooltip: string;
    changeAngleTooltip: string;
    returnToCityTooltip: string;
    rotateLeft: string;
    rotateRight: string;
    zoomIn: string;
    zoomOut: string;
    deconstructBtn: string;
    toastLocationUnsupported: string;
    toastLocating: string;
    toastLocationDenied: string;
    toastUpdatedSaved: string;
    toastSaved: string;
    toastInvalidGpx: string;
    toastLoadedRoute: string;
    toastCenteredPin: string;
    toastCenteredArea: string;
    splittingLayers: string;
    splittingLayer: string;
    streamingGeometry: string;
    toastSplitFailed: string;
    growthFilmUnavailable: string;
    toastAreaFailed: string;
    toastExploring: string;
    yourLocation: string;
    currentGps: string;
    pinsTitle: string;
    pinsTooltip: string;
    pinsDropMode: string;
    pinsDropCenter: string;
    pinsJourneyLine: string;
    pinsEmpty: string;
    pinsTitlePlaceholder: string;
    pinsDatePlaceholder: string;
    pinsNotePlaceholder: string;
    pinsOpen3d: string;
    compareTitle: string;
    compareTooltip: string;
    compareDualTheme: string;
    compareDayNight: string;
    compareGrowth: string;
    compareRightTheme: string;
    compareSwap: string;
    compareDragHint: string;
  };
  deconstruct: {
    mapView: string;
    hoverHint: string;
    unfoldFrameHint: string;
    stackFrameHint: string;
    rotate: string;
    move: string;
    resetAnglePos: string;
    layoutStack: string;
    layoutCascade: string;
    layoutUnfold: string;
    spin: string;
    autoSpin360: string;
    reset3dAngle: string;
    resetAngle: string;
    area: string;
    areaTooltip: string;
    maskPlate: string;
    maskOrganic: string;
    maskCircle: string;
    layersCount: string;
    urbanStrata: string;
    spread: string;
    inspectFullScreen: string;
    downloadBasePng: string;
    downloadTransparentPng: string;
    switchToFlatExport: string;
    downloadedZipToast: string;
    downloadedUnfoldedToast: string;
    zipBannerMsg: string;
    backToDownloads: string;
    sparseHint: string;
    effectsBtn: string;
    effectsTitle: string;
    effectCutawayName: string;
    effectCutawayDesc: string;
    effectCrystalName: string;
    effectCrystalDesc: string;
    effectFanName: string;
    effectFanDesc: string;
    effectHelixName: string;
    effectHelixDesc: string;
    effectBlueprintName: string;
    effectBlueprintDesc: string;
    effectDioramaName: string;
    effectDioramaDesc: string;
    effectSlabName: string;
    effectSlabDesc: string;
    growthFilmToggle: string;
    growthFilmHint: string;
    storyPinsToggle: string;
    storyPrev: string;
    storyNext: string;
    storySourcePrefix: string;
    historicalFilmToggle: string;
    ghslFilmLabel: string;
    historicalLoading: string;
    historicalPilotBadge: string;
    openHistoricalSlab: string;
    effectLightboxName: string;
    effectLightboxDesc: string;
    effectDomeName: string;
    effectDomeDesc: string;
    cutawayDiagonal: string;
    cutawayRadial: string;
    cutawayStep: string;
    dioramaLoadingDem: string;
    dioramaReliefBadge: string;
    dioramaTerrainBadge: string;
    terrainPlain: string;
    terrainHills: string;
    terrainBasin: string;
    terrainMountain: string;
    fanHoverHint: string;
    lightboxLampOn: string;
    lightboxLampOff: string;
    lightboxTurnOn: string;
    lightboxTurnOff: string;
    lightboxBrightness: string;
    bookPrevPage: string;
    bookNextPage: string;
    bookAutoFlip: string;
    bookStopFlip: string;
    reelBtn: string;
    reelTitle: string;
    playGrowth: string;
    stopGrowth: string;
    choreoGrowth: string;
    choreoTurntable: string;
    choreoBreathe: string;
    choreoFlight: string;
    exportVideoBtn: string;
    exportHdVideoBtn: string;
    exportGifBtn: string;
    recordingProgress: string;
    recordedToast: string;
    recordUnsupported: string;
    sectionAxis: string;
    axisVertical: string;
    axisRoads: string;
    axisHeights: string;
    axisHeightsHint: string;
  };
  export: {
    dragZoomHint: string;
    formatSizeTitle: string;
    social: string;
    print: string;
    wallpaper: string;
    outputSizeAria: string;
    swapOrientation: string;
    titleAndLayout: string;
    cityName: string;
    coordinates: string;
    layerCallouts: string;
    giftNoteSubtitle: string;
    giftNotePlaceholder: string;
    holidayGiftMark: string;
    noTitleOverlay: string;
    formatFooterNote: string;
    holidayCardFrame: string;
    winterBadge: string;
    holidayGreetingAria: string;
    holidayBtn: string;
    exitFraming: string;
    step1Frame: string;
    step2Download: string;
    generatingPreview: string;
    preparingPreview: string;
    renderingPng: string;
    preparingMasterPng: string;
    posterStyleEditorial: string;
    posterStyleGallery: string;
    posterStyleSwiss: string;
    posterStyleClean: string;
    posterStylePoster: string;
    edgeFade: string;
    posterFont: string;
    fontSerif: string;
    fontSans: string;
    fontMono: string;
    switchToLayeredExport: string;
    holidayBannerText: string;
    free100Badge: string;
    tier1Title: string;
    tier1Desc: string;
    tier2Title: string;
    noAccountNeeded: string;
    tier2DescFlat: string;
    tier2Desc3d: string;
    tier3Title: string;
    bestFor8k: string;
    tier3DescFlat: string;
    tier3Desc3d: string;
    btnDownload1080p: string;
    btnDownload300dpi: string;
    btnDownload8k: string;
    noPaymentSub: string;
    compareAllPlans: string;
    zipPackLabel: string;
    zipPackBadge: string;
    downloadedToast: string;
    postDownloadMsg: string;
    exportAnotherSize: string;
    downloadFree8k: string;
    tierLabel1080p: string;
    tierLabelPrint: string;
    tierLabel8k: string;
    downloadDialogAria: string;
    previewAlt: string;
    progressPreparing: string;
    progressStreaming: string;
    progressRenderingHd: string;
    progressCompositing: string;
    progressEncoding: string;
    progressReady: string;
    mockupFlat: string;
    mockupLiving: string;
    mockupGallery: string;
    mockupDesk: string;
    frameBlack: string;
    frameOak: string;
    frameWalnut: string;
  };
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
