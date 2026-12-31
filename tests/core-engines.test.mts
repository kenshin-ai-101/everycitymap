import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DECONSTRUCT_THEME_ORDER,
  THEMES,
  THEME_COLOR_SWATCH_PRESETS,
  THEME_SHORT_NAMES,
  getTheme,
} from '@/lib/themes';
import {
  POSTER_DISPLAY_SPACING_EM,
  POSTER_FONT_SPECS,
  fitPosterTitleSize,
  getPosterFontFamily,
  isLatinScript,
  posterTitleText,
} from '@/lib/posterTypography';
import { buildFlightPath, sampleFlightPath } from '@/lib/flightPath';
import {
  buildSlabSkirtGeometry,
  getSlabReliefFactor,
  pickScaleBar,
  SLAB_PLATE_SCALE,
} from '@/lib/deconstructSlab';
import { buildDioramaPlinthGeometry } from '@/lib/deconstructStageAssets';
import { chooseSectionGrid } from '@/lib/sectionGeometry';
import { GHSL_COG_YEARS } from '@/lib/ghslCog';
import { buildWebgl2Profiles, extractWebglErrorDetail } from '@/lib/webglSupport';
import {
  buildThemeShareUrl,
  decodeThemeColorsParam,
  encodeThemeColorsParam,
  exportThemeToJson,
  parseCustomThemeJson,
} from '@/lib/customThemeJson';
import { getHistoricalPlace, projectGeoToPlateLocal } from '@/lib/historicalPlaces';
import {
  ADVANCED_EFFECT_IDS,
  BOOK_PAGE_SCALE,
  computePlateRestTransform,
  getDioramaAmplitude,
  getDioramaBaseOffsetY,
  getLayoutCameraPreset,
  getSpreadCameraExtra,
  isAdvancedEffect,
} from '@/lib/deconstructLayout';
import {
  CURATED_CITIES,
  CURATED_VIEWS,
  HERO_FEATURED_CITIES,
  getCityBySlug,
  getRandomCity,
} from '@/lib/cities';
import { formatCoordinates } from '@/lib/exportPackaging';
import { hexToRgba } from '@/lib/posterCanvasRenderer';
import {
  cleanCityName,
  cleanDistrictName,
  cleanRegionName,
  parseBigDataCloud,
  parseNominatim,
} from '@/lib/reverseGeocodeParser';
import {
  buildStoryPinsGeoJson,
  createCustomStoryPin,
  customPinsToSpatialStoryPins,
  extractPinYear,
  sanitizeStoryPin,
} from '@/lib/customStoryPins';
import { decodeArtworkz, encodeArtworkz } from '@/lib/artworkz';
import { computeMockupFrameRect, FRAME_STYLES } from '@/lib/posterMockupRenderer';
import {
  COMPARE_POSTER_TIERS,
  computeComparePosterGeometry,
} from '@/lib/comparePosterRenderer';
import {
  buildCustomPrintPreset,
  computeEquivalentZoom,
  computeZoomForRadiusKm,
  estimateViewportSpanKm,
  formatScaleSpan,
  panCoordsByScreenDelta,
  parseCoordinateQuery,
} from '@/lib/mapScale';
import {
  THEME_RIBBON_PRESETS,
  THEME_ZIP_QUALITY_SPECS,
  computeRibbonBandPolygon,
} from '@/lib/themeRibbonRenderer';
import { buildSinglePagePrintPdf } from '@/lib/pdfExport';
import {
  TRIPTYCH_PRESETS,
  TRIPTYCH_TIERS,
  computeTriptychGeometry,
  computeTriptychPanelCameras,
} from '@/lib/triptychPosterRenderer';
import { parseProjectFile, serializeProjectFile } from '@/lib/projectFile';
import {
  buildMapStyle,
  getRoadWeightFactor,
  isNeonGlowActive,
} from '@/lib/mapStyle';
import {
  buildVectorPosterSvg,
  computeSvgBleedGeometry,
  computeSvgPosterLayout,
  escapeXml,
  getSvgFontImportCss,
  pointsToSvgPolylinePath,
  ringsToSvgPolygonPath,
} from '@/lib/svgPosterBuilder';
import {
  buildCompareShareQuery,
  buildDeconstructShareQuery,
  buildOgImageUrl,
  buildRibbonShareQuery,
  buildTriptychShareQuery,
  generateDeterministicCityArt,
  resolveOgCardModel,
  SITE_URL,
} from '@/lib/ogCardModel';
import { parseExportFilenameTelemetry } from '@/lib/analytics';
import {
  buildCitiesDirectoryJsonLd,
  buildCityGuideJsonLd,
  buildHomeJsonLd,
  buildPrintCalculatorJsonLd,
  serializeJsonLd,
} from '@/lib/structuredData';
import {
  BoundedTtlCache,
  buildEdgeCacheHeaders,
  buildRateLimitHeaders,
  EDGE_CACHE_POLICIES,
  parseClampedIntParam,
  parseCoordinatesParam,
  parseMercatorBbox,
  resolveClientIp,
  SlidingWindowRateLimiter,
} from '@/lib/apiGuard';
import type { DemHeightmapData } from '@/lib/demHeightmap';
import type { DeconstructLayout } from '@/lib/types';

const HEX6 = /^#[0-9a-f]{6}$/i;

function makeMockDem(elevationFn: (u: number, v: number) => number, cols = 32, rows = 24): DemHeightmapData {
  const normalized = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      normalized[r * cols + c] = elevationFn(c / (cols - 1), r / (rows - 1));
    }
  }
  return {
    cols,
    rows,
    normalized,
    minMeters: 0,
    maxMeters: 1200,
    rangeMeters: 1200,
    groundWidthMeters: 12_000,
    suggestedReliefAmplitude: 0.65,
    terrainKind: 'mountain',
    texture: null as never,
  };
}

test('themes: all 22 themes are registered consistently with valid hex tokens', () => {
  assert.equal(THEMES.length, 22);
  const ids = THEMES.map((t) => t.id);
  assert.equal(new Set(ids).size, THEMES.length, 'Theme ids must be unique');
  assert.equal(DECONSTRUCT_THEME_ORDER.length, THEMES.length);
  assert.deepEqual([...DECONSTRUCT_THEME_ORDER].sort(), [...ids].sort());

  for (const theme of THEMES) {
    assert.equal(getTheme(theme.id).id, theme.id);
    assert.ok(THEME_SHORT_NAMES[theme.id], `Missing shortName for ${theme.id}`);
    assert.ok(THEME_COLOR_SWATCH_PRESETS[theme.id], `Missing swatch presets for ${theme.id}`);
    assert.match(theme.posterText, HEX6, `${theme.id}.posterText must be 6-digit hex`);
    for (const [k, v] of Object.entries(theme.palette)) {
      assert.match(v, HEX6, `${theme.id}.palette.${k} invalid hex: ${v}`);
    }
  }
});

test('posterTypography: script detection, custom spacing, font stack, and width fitting', () => {
  assert.equal(isLatinScript('Paris'), true);
  assert.equal(isLatinScript('San Francisco'), true);
  assert.equal(isLatinScript('München'), true);
  assert.equal(isLatinScript('東京'), false);
  assert.equal(isLatinScript('上海'), false);
  assert.equal(isLatinScript('서울'), false);
  assert.equal(isLatinScript('دبي'), false);

  const latinDisplay = posterTitleText('Paris', POSTER_DISPLAY_SPACING_EM);
  assert.equal(latinDisplay.text, 'PARIS');
  assert.equal(latinDisplay.letterSpacingEm, POSTER_DISPLAY_SPACING_EM);

  const cjkDisplay = posterTitleText('東京', POSTER_DISPLAY_SPACING_EM);
  assert.equal(cjkDisplay.text, '東京');
  assert.equal(cjkDisplay.letterSpacingEm, 0);

  assert.match(getPosterFontFamily('serif'), /Merriweather/);
  assert.match(getPosterFontFamily('sans'), /Open Sans/);
  assert.match(getPosterFontFamily('mono'), /Fira Mono/);
  assert.equal(POSTER_FONT_SPECS.length, 7);
  assert.match(getPosterFontFamily('didone'), /Playfair Display/);
  assert.match(getPosterFontFamily('architect'), /Cinzel/);
  assert.match(getPosterFontFamily('grotesk'), /Space Grotesk/);
  assert.match(getPosterFontFamily('cjkSerif'), /Noto Serif SC/);

  // 模拟 Canvas 2D 测量：每字符宽约 fontSize * (0.62 + spacingEm)
  const fakeCtxState = {
    font: '',
    letterSpacing: '0em',
    measureText(str: string) {
      const m = fakeCtxState.font.match(/(\d+(?:\.\d+)?)px/);
      const px = m ? Number(m[1]) : 16;
      const em = Number.parseFloat(fakeCtxState.letterSpacing) || 0;
      return { width: str.length * px * (0.62 + em) };
    },
  };
  const fakeCtx = fakeCtxState as unknown as CanvasRenderingContext2D;

  const shortSize = fitPosterTitleSize(fakeCtx, 'PARIS', {
    weight: 700,
    family: 'sans-serif',
    baseSize: 60,
    maxWidth: 600,
    latinSpacingEm: POSTER_DISPLAY_SPACING_EM,
  });
  const longSize = fitPosterTitleSize(fakeCtx, 'SAN FRANCISCO BAY AREA', {
    weight: 700,
    family: 'sans-serif',
    baseSize: 60,
    maxWidth: 600,
    minSize: 18,
    latinSpacingEm: POSTER_DISPLAY_SPACING_EM,
  });
  assert.equal(shortSize, 60);
  assert.ok(longSize < 60 && longSize >= 18, `Expected shrunk font size, got ${longSize}`);
});

test('flightPath: PCHIP interpolation is smooth and lifts pitch to clear steep terrain', () => {
  const base = { yaw: 0, pitch: 0.25, distance: 3.6, lookY: 0.1, spreadRatio: 0.8 };
  const flatPath = buildFlightPath(base);
  assert.equal(flatPath.length, 240);

  const start = sampleFlightPath(flatPath, 0);
  const mid = sampleFlightPath(flatPath, 0.5);
  const end = sampleFlightPath(flatPath, 1);
  assert.ok(end.yaw > mid.yaw && mid.yaw > start.yaw, 'Camera yaw should advance monotonically');

  // 造一座高耸山峰阻挡低俯仰视线，验证净空校正自动抬升 pitch
  const peakDem = makeMockDem(() => 1.0);
  const clearedPath = buildFlightPath(base, {
    dem: peakDem,
    amp: 2.2,
    surfaceY: 0.5,
    plateW: 4.6,
    plateH: 3.45,
    margin: 0.4,
  });
  const avgFlatPitch = flatPath.reduce((s, p) => s + p.pitch, 0) / flatPath.length;
  const avgClearedPitch = clearedPath.reduce((s, p) => s + p.pitch, 0) / clearedPath.length;
  assert.ok(
    avgClearedPitch > avgFlatPitch + 0.05,
    `Expected terrain clearance to lift pitch (${avgClearedPitch} vs ${avgFlatPitch})`
  );
});

test('deconstructSlab: circle bottom cap stays strictly within circle radius and scale bar never overflows', () => {
  assert.equal(getSlabReliefFactor(0), 0);
  assert.equal(getSlabReliefFactor(1), 1);
  assert.ok(getSlabReliefFactor(0.5) > 0 && getSlabReliefFactor(0.5) < 1);

  const dem = makeMockDem((u, v) => Math.sin(u * Math.PI) * Math.sin(v * Math.PI));
  const circleGeom = buildSlabSkirtGeometry(dem, 'circle');
  const pos = circleGeom.getAttribute('position');
  const maxAllowedRadius = 3.45 * 0.475 + 1e-4;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    assert.ok(
      r <= maxAllowedRadius,
      `Circle slab vertex ${i} protrudes past radius (${r.toFixed(4)} > ${maxAllowedRadius.toFixed(4)})`
    );
  }
  circleGeom.dispose();

  for (const meters of [200, 600, 2500, 12_000, 80_000, 250_000]) {
    const bar = pickScaleBar(meters);
    assert.ok(bar.worldLen > 0 && bar.worldLen <= 4.6 * SLAB_PLATE_SCALE * 0.42 + 1e-6);
    assert.ok(bar.label.endsWith('m') || bar.label.endsWith('km'));
  }
});

test('sectionGeometry & ghslCog: grid covers all layers and GHSL epochs span 1975-2020', () => {
  for (const n of [1, 4, 6, 8, 10]) {
    const grid = chooseSectionGrid(n, 1.5);
    assert.ok(grid.cols >= 1 && grid.rows >= 1);
    assert.ok(grid.cols * grid.rows >= n);
  }
  assert.equal(GHSL_COG_YEARS.length, 10);
  assert.equal(GHSL_COG_YEARS[0], 1975);
  assert.equal(GHSL_COG_YEARS[GHSL_COG_YEARS.length - 1], 2020);
});

test('webglSupport: progressive WebGL2 profiles always relax major performance caveat and extract statusMessage', () => {
  const profiles = buildWebgl2Profiles({ antialias: true, preserveDrawingBuffer: true });
  assert.equal(profiles.length, 3);
  assert.equal(profiles[0].antialias, true);
  assert.equal(profiles[0].failIfMajorPerformanceCaveat, false);
  assert.equal(profiles[1].antialias, false);
  assert.equal(profiles[1].preserveDrawingBuffer, true);
  assert.equal(profiles[1].failIfMajorPerformanceCaveat, false);
  assert.equal(profiles[2].antialias, false);
  assert.equal(profiles[2].preserveDrawingBuffer, false);
  assert.equal(profiles[2].failIfMajorPerformanceCaveat, false);

  assert.equal(
    extractWebglErrorDetail({ statusMessage: 'GPU process disabled', message: 'fallback' }),
    'GPU process disabled'
  );
  assert.equal(extractWebglErrorDetail(new Error('WebGL2 missing')), 'WebGL2 missing');
  assert.equal(extractWebglErrorDetail(null), null);
});

test('customThemeJson: round-trips EveryCityMap v1, parses maptoposter JSON, rejects invalid input, and encodes share URLs', () => {
  const exported = exportThemeToJson('midnight', ['#0f172a', '#1e3a5f', '#d4af37'], 'My Night');
  const parsedV1 = parseCustomThemeJson(exported);
  assert.equal(parsedV1.ok, true);
  if (parsedV1.ok) {
    assert.equal(parsedV1.format, 'everycitymap-v1');
    assert.equal(parsedV1.baseTheme, 'midnight');
    assert.equal(parsedV1.name, 'My Night');
    assert.deepEqual(parsedV1.colors, ['#0f172a', '#1e3a5f', '#d4af37']);
  }

  const maptoposterRaw = JSON.stringify({
    name: 'Autumn Ink',
    bg: '#F8F1E5',
    water: '#7CA3B8',
    road_motorway: '#9E3B2B',
  });
  const parsedMtp = parseCustomThemeJson(maptoposterRaw);
  assert.equal(parsedMtp.ok, true);
  if (parsedMtp.ok) {
    assert.equal(parsedMtp.format, 'maptoposter');
    assert.equal(parsedMtp.baseTheme, 'paper');
    assert.deepEqual(parsedMtp.colors, ['#f8f1e5', '#7ca3b8', '#9e3b2b']);
  }

  const invalid = parseCustomThemeJson('{"colors":["#fff","#000","not-hex"]}');
  assert.equal(invalid.ok, false);

  const param = encodeThemeColorsParam(['#0f172a', '#1e3a5f', '#d4af37']);
  assert.equal(param, '0f172a,1e3a5f,d4af37');
  assert.deepEqual(decodeThemeColorsParam(param), ['#0f172a', '#1e3a5f', '#d4af37']);
  assert.equal(decodeThemeColorsParam('bad,input'), null);

  const url = buildThemeShareUrl('https://everycitymap.com/studio/paris', 'midnight', [
    '#0f172a',
    '#1e3a5f',
    '#d4af37',
  ]);
  assert.ok(url.includes('theme=midnight') && url.includes('cc=0f172a%2C1e3a5f%2Cd4af37'));
});

test('historicalPlaces: resolves all 7 curated pilot cities and projects geo pins within plate and circle masks', () => {
  for (const slug of ['sanfrancisco', 'newyork', 'boston', 'chicago']) {
    const place = getHistoricalPlace(slug);
    assert.ok(place && place.pilotMode === 'usgs-htmc' && place.pins.length >= 6, slug);
  }
  const sh = getHistoricalPlace('shanghai');
  assert.ok(sh && sh.pilotMode === 'ghsl-global' && sh.pins.length >= 6);
  for (const slug of ['tokyo', 'paris']) {
    const place = getHistoricalPlace(slug);
    assert.ok(place && place.pilotMode === 'ohm-global' && place.pins.length >= 6, slug);
  }
  assert.equal(getHistoricalPlace('unknown-city-xyz'), null);

  const bbox: [number, number, number, number] = [-122.5, 37.7, -122.35, 37.85];
  const center = projectGeoToPlateLocal(-122.425, 37.775, bbox, 'plate');
  assert.ok(center && Math.abs(center.u) < 1e-6 && Math.abs(center.v) < 1e-6);

  const corner = projectGeoToPlateLocal(-122.49, 37.84, bbox, 'circle');
  assert.equal(corner, null, 'Corner pin outside circular slab must be clipped');

  const outside = projectGeoToPlateLocal(-120.0, 37.775, bbox, 'plate');
  assert.equal(outside, null);
});

test('deconstructLayout: all 11 3D layouts compute finite cameras, monotonic spread, and structural invariants', () => {
  const layouts3d: Exclude<DeconstructLayout, 'unfold'>[] = [
    'stack',
    'cascade',
    'cutaway',
    'crystal',
    'fan',
    'helix',
    'blueprint',
    'diorama',
    'slab',
    'lightbox',
    'dome',
  ];

  assert.equal(isAdvancedEffect('stack'), false);
  assert.equal(isAdvancedEffect('cascade'), false);
  assert.equal(isAdvancedEffect('unfold'), false);
  for (const adv of ADVANCED_EFFECT_IDS) {
    assert.equal(isAdvancedEffect(adv), true, adv);
  }

  for (const layout of layouts3d) {
    const cam = getLayoutCameraPreset(layout, 8);
    assert.ok(Number.isFinite(cam.yaw) && Number.isFinite(cam.pitch) && cam.distance > 0, layout);
    assert.ok(
      getSpreadCameraExtra(layout, 1) >= getSpreadCameraExtra(layout, 0),
      `${layout}: spread camera distance must not shrink at 100%`
    );

    const bot0 = computePlateRestTransform({ layout, idx: 0, total: 8, spreadRatio: 0, reliefBaseAmp: 0.4 });
    const top1 = computePlateRestTransform({ layout, idx: 7, total: 8, spreadRatio: 1, reliefBaseAmp: 0.4 });
    for (const val of [bot0.x, bot0.y, bot0.z, bot0.scale, top1.x, top1.y, top1.z, top1.scale]) {
      assert.ok(Number.isFinite(val), `${layout}: non-finite transform`);
    }
    assert.ok(bot0.scale > 0 && top1.scale > 0, `${layout}: positive scale required`);
  }

  // Stack vertical separation increases with spread
  const stackLow = computePlateRestTransform({ layout: 'stack', idx: 7, total: 8, spreadRatio: 0.2, reliefBaseAmp: 0.3 });
  const stackHigh = computePlateRestTransform({ layout: 'stack', idx: 7, total: 8, spreadRatio: 1.0, reliefBaseAmp: 0.3 });
  assert.ok(stackHigh.y > stackLow.y);

  // Cutaway base stays uncut (1.5) while upper layers peel monotonically
  const cutBase = computePlateRestTransform({ layout: 'cutaway', idx: 0, total: 8, spreadRatio: 0.8, reliefBaseAmp: 0.3 });
  const cutMid = computePlateRestTransform({ layout: 'cutaway', idx: 3, total: 8, spreadRatio: 0.8, reliefBaseAmp: 0.3 });
  const cutTop = computePlateRestTransform({ layout: 'cutaway', idx: 7, total: 8, spreadRatio: 0.8, reliefBaseAmp: 0.3 });
  assert.equal(cutBase.cutThreshold, 1.5);
  assert.ok(cutMid.cutThreshold > cutTop.cutThreshold && cutTop.cutThreshold >= 0.12);

  // Fan hardcover art-book constants
  const fan = computePlateRestTransform({ layout: 'fan', idx: 2, total: 8, spreadRatio: 0.5, reliefBaseAmp: 0.3 });
  assert.equal(fan.bookMode, 1.0);
  assert.equal(fan.scale, BOOK_PAGE_SCALE);

  // Helix counter-twists bottom and top plates
  const helixBot = computePlateRestTransform({ layout: 'helix', idx: 0, total: 8, spreadRatio: 1, reliefBaseAmp: 0.3 });
  const helixTop = computePlateRestTransform({ layout: 'helix', idx: 7, total: 8, spreadRatio: 1, reliefBaseAmp: 0.3 });
  assert.ok(helixBot.rz > 0 && helixTop.rz < 0);

  // Diorama relief preserves real amplitude and centers plinth
  const dio = computePlateRestTransform({ layout: 'diorama', idx: 0, total: 8, spreadRatio: 0.5, reliefBaseAmp: 0.42 });
  assert.equal(dio.reliefAmp, getDioramaAmplitude(0.42));
  assert.equal(dio.y, getDioramaBaseOffsetY(0.5));

  // Slab relief rises smoothly from 0% to 100% spread
  const slabFlat = computePlateRestTransform({ layout: 'slab', idx: 0, total: 8, spreadRatio: 0, reliefBaseAmp: 0.4 });
  const slabTall = computePlateRestTransform({ layout: 'slab', idx: 0, total: 8, spreadRatio: 1, reliefBaseAmp: 0.4 });
  assert.ok(slabTall.reliefAmp > slabFlat.reliefAmp);

  // Lightbox back diffuser glows brighter than front plate
  const lbBack = computePlateRestTransform({ layout: 'lightbox', idx: 0, total: 8, spreadRatio: 0.8, reliefBaseAmp: 0.3 });
  const lbFront = computePlateRestTransform({ layout: 'lightbox', idx: 7, total: 8, spreadRatio: 0.8, reliefBaseAmp: 0.3 });
  assert.ok(lbBack.lightboxGlow > lbFront.lightboxGlow && lbFront.z > lbBack.z);

  // Dome curvature increases with spread
  const domeLow = computePlateRestTransform({ layout: 'dome', idx: 4, total: 8, spreadRatio: 0.1, reliefBaseAmp: 0.3 });
  const domeHigh = computePlateRestTransform({ layout: 'dome', idx: 4, total: 8, spreadRatio: 0.9, reliefBaseAmp: 0.3 });
  assert.ok(domeHigh.domeCurvature > domeLow.domeCurvature);
});

test('cities: 65 unique curated cities, valid WGS84 bboxes, and all hero/view references resolve', () => {
  assert.equal(CURATED_CITIES.length, 65);
  const slugs = new Set<string>();
  const themeIds = new Set(THEMES.map((t) => t.id));

  for (const city of CURATED_CITIES) {
    assert.ok(!slugs.has(city.slug), `Duplicate city slug: ${city.slug}`);
    slugs.add(city.slug);
    assert.ok(city.name && city.nativeName && city.country && city.timezone, city.slug);
    assert.ok(themeIds.has(city.recommendedTheme), `${city.slug}: invalid theme ${city.recommendedTheme}`);
    const [w, s, e, n] = city.bbox;
    assert.ok(w < e && s < n, `${city.slug}: inverted bbox`);
    assert.ok(city.lng >= w && city.lng <= e && city.lat >= s && city.lat <= n, `${city.slug}: center outside bbox`);
  }

  for (const hero of HERO_FEATURED_CITIES) {
    assert.ok(getCityBySlug(hero.slug), `Missing hero city: ${hero.slug}`);
    assert.ok(themeIds.has(hero.theme), `Invalid hero theme: ${hero.theme}`);
  }

  assert.ok(CURATED_VIEWS.length >= 6);
  for (const view of CURATED_VIEWS) {
    assert.ok(getCityBySlug(view.citySlug), `Missing curated view city: ${view.citySlug}`);
    assert.ok(themeIds.has(view.theme), `Invalid curated view theme: ${view.theme}`);
  }

  assert.equal(getCityBySlug('  TOKYO ')?.slug, 'tokyo');
  assert.equal(getCityBySlug('nonexistent-city'), undefined);
  assert.ok(slugs.has(getRandomCity().slug));
});

test('exportPackaging & posterCanvasRenderer: formats 4-hemisphere coordinates and parses hex colors', () => {
  assert.equal(formatCoordinates(31.2304, 121.4737), '31.2304° N · 121.4737° E');
  assert.equal(formatCoordinates(40.7128, -74.006), '40.7128° N · 74.0060° W');
  assert.equal(formatCoordinates(-33.8688, 151.2093), '33.8688° S · 151.2093° E');
  assert.equal(formatCoordinates(-23.5505, -46.6333), '23.5505° S · 46.6333° W');
  assert.equal(formatCoordinates(0, 0), '0.0000° N · 0.0000° E');

  assert.equal(hexToRgba('#0f172a', 0.5), 'rgba(15,23,42,0.5)');
  assert.equal(hexToRgba('#abc', 0.25), 'rgba(170,187,204,0.25)');
  assert.equal(hexToRgba('  #ffffff  ', 1), 'rgba(255,255,255,1)');
  assert.equal(hexToRgba('invalid', 0.8), 'rgba(0,0,0,0.8)');
});

test('reverseGeocodeParser: cleans suffixes and resolves BigDataCloud / Nominatim city hierarchy', () => {
  assert.equal(cleanCityName('Hangzhou Shi'), 'Hangzhou');
  assert.equal(cleanRegionName('Zhejiang Sheng'), 'Zhejiang');
  assert.equal(cleanDistrictName('Xihu Qu'), 'Xihu District');

  // BigDataCloud: skips province match and selects prefecture-level city
  const bdc = parseBigDataCloud({
    city: 'Zhejiang',
    locality: 'Xihu Qu',
    principalSubdivision: 'Zhejiang Province',
    countryName: 'China',
    localityInfo: {
      administrative: [
        { name: 'Zhejiang', description: 'province of China', adminLevel: 4 },
        { name: 'Hangzhou', description: 'prefecture-level city in Zhejiang, China', adminLevel: 5 },
      ],
    },
  });
  assert.equal(bdc?.cityName, 'Hangzhou');
  assert.equal(bdc?.district, 'Xihu District');
  assert.equal(bdc?.region, 'Zhejiang');

  // Nominatim: lifts true prefecture city when address.city contains a sub-district
  const nom = parseNominatim({
    display_name: '拱墅区, 杭州市, 浙江省, 中国',
    address: {
      city: '拱墅区',
      state: '浙江省',
      country: '中国',
    },
  });
  assert.equal(nom?.cityName, '杭州市');
  assert.equal(nom?.district, '拱墅区');
  assert.equal(nom?.region, '浙江省');

  // Nominatim: direct municipality promotion
  const nomDirect = parseNominatim({
    address: {
      city: 'Chaoyang District',
      state: 'Beijing',
      country: 'China',
    },
  });
  assert.equal(nomDirect?.cityName, 'Beijing');
  assert.equal(nomDirect?.district, 'Chaoyang District');
  assert.equal(nomDirect?.region, '');
});

test('apiGuard: bounded LRU+TTL cache, sliding-window rate limiter, edge headers, and strict validators', () => {
  // 1. BoundedTtlCache LRU promotion + TTL expiry
  const cache = new BoundedTtlCache<string>(2, 1000);
  cache.set('a', '1', 100);
  cache.set('b', '2', 100);
  assert.equal(cache.get('a', 200), '1'); // promotes 'a' so 'b' is oldest
  cache.set('c', '3', 200);
  assert.equal(cache.get('b', 250), undefined);
  assert.equal(cache.get('a', 250), '1');
  assert.equal(cache.get('c', 250), '3');
  assert.equal(cache.get('a', 1200), undefined); // expired

  // 2. SlidingWindowRateLimiter blocks bursts, recovers after window, caps maxKeys
  const rl = new SlidingWindowRateLimiter(2, 10_000, 2);
  assert.equal(rl.check('ip1', 1000).allowed, true);
  const second = rl.check('ip1', 2000);
  assert.equal(second.allowed, true);
  assert.equal(second.remaining, 0);
  const blocked = rl.check('ip1', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.resetAfterSec >= 8);
  assert.equal(buildRateLimitHeaders(blocked)['Retry-After'], String(blocked.resetAfterSec));
  assert.equal(rl.check('ip1', 11_500).allowed, true);

  // 3. Strict coordinate, Mercator bbox, dimension & client IP validation
  assert.equal(parseCoordinatesParam(null, null), null);
  assert.equal(parseCoordinatesParam('', ''), null);
  assert.equal(parseCoordinatesParam('91', '0'), null);
  assert.deepEqual(parseCoordinatesParam('31.23', '121.47'), { lat: 31.23, lng: 121.47 });

  assert.equal(parseMercatorBbox('0,0,5,5', { minSpanMeters: 20 }), null);
  assert.equal(parseMercatorBbox('100,0,50,100'), null);
  assert.equal(parseMercatorBbox('0,0,2000000,2000000', { maxSpanMeters: 1_200_000 }), null);
  assert.deepEqual(parseMercatorBbox('-1000,-500,1000,500', { minSpanMeters: 50 }), [-1000, -500, 1000, 500]);

  assert.equal(parseClampedIntParam(null, 256, 64, 1024), 256);
  assert.equal(parseClampedIntParam('abc', 256, 64, 1024), null);
  assert.equal(parseClampedIntParam('-10', 256, 64, 1024), null);
  assert.equal(parseClampedIntParam('9999', 256, 64, 1024), 1024);

  const req = new Request('https://everycitymap.com/api/reverse-geocode', {
    headers: { 'x-forwarded-for': '203.0.113.5, 10.0.0.1' },
  });
  assert.equal(resolveClientIp(req), '203.0.113.5');

  const headers = buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.reverseGeocode);
  assert.ok(headers['Cache-Control'].includes('s-maxage=86400'));
  assert.ok(headers['CDN-Cache-Control'].includes('stale-while-revalidate=604800'));
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');

  const boundaryHeaders = buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.cityBoundary);
  assert.ok(boundaryHeaders['Cache-Control'].includes('s-maxage=604800'));
  const tideHeaders = buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.cityTide);
  assert.ok(tideHeaders['Cache-Control'].includes('s-maxage=900'));
  const ogHeaders = buildEdgeCacheHeaders(EDGE_CACHE_POLICIES.ogCard);
  assert.ok(ogHeaders['Cache-Control'].includes('s-maxage=604800'));

  // Dynamic /api/og card model & deterministic city map art
  assert.equal(buildOgImageUrl(), '/api/og');
  assert.equal(buildOgImageUrl({ city: 'Tokyo', theme: 'cyberpunk' }), '/api/og?city=tokyo&theme=cyberpunk');
  assert.equal(
    buildOgImageUrl({ mode: 'triptych', cities: ['tokyo', 'paris', 'newyork'], title: 'HOME · LIFE' }),
    '/api/og?mode=triptych&cities=tokyo%2Cparis%2Cnewyork&title=HOME+%C2%B7+LIFE'
  );
  assert.equal(
    buildTriptychShareQuery({ cities: ['tokyo', 'paris', 'newyork'], theme: 'midnight', title: 'HOME' }),
    '?mode=triptych&cities=tokyo%2Cparis%2Cnewyork&theme=midnight&title=HOME'
  );
  assert.equal(
    buildRibbonShareQuery({ themes: ['paper', 'sunset', 'noir'], angle: 'vertical', darkFrame: true }),
    '?mode=ribbon&themes=paper%2Csunset%2Cnoir&angle=vertical&mat=dark'
  );
  assert.equal(
    buildCompareShareQuery({
      compareMode: 'cities',
      leftTheme: 'midnight',
      rightCitySlug: 'paris',
      splitPct: 62,
    }),
    '?mode=compare&cm=cities&theme=midnight&rcity=paris&split=62'
  );
  assert.equal(buildOgImageUrl({ mode: 'calculator' }), '/api/og?mode=calculator');
  assert.ok(SITE_URL.startsWith('http'));

  const compareCard = resolveOgCardModel({
    mode: 'compare',
    city: 'tokyo',
    theme: 'midnight',
    cm: 'cities',
    rcity: 'paris',
    split: '62',
  });
  assert.equal(compareCard.variant, 'compare');
  assert.equal(compareCard.compare?.leftCity.slug, 'tokyo');
  assert.equal(compareCard.compare?.rightCity.slug, 'paris');
  assert.equal(compareCard.compare?.splitPct, 62);
  assert.equal(compareCard.compare?.mode, 'cities');

  const growthCard = resolveOgCardModel({ mode: 'compare', city: 'shanghai', cm: 'growth' });
  assert.equal(growthCard.compare?.leftBadge, '1975');
  assert.equal(growthCard.compare?.rightBadge, '2020');

  const calcCard = resolveOgCardModel({ mode: 'calculator' });
  assert.equal(calcCard.variant, 'calculator');
  assert.ok(calcCard.headline.includes('300 DPI'));

  assert.equal(
    buildDeconstructShareQuery({
      theme: 'midnight',
      layout: 'slab',
      axis: 'roads',
      mask: 'circle',
    }),
    '?mode=deconstruct&theme=midnight&layout=slab&axis=roads&mask=circle'
  );
  const decCard = resolveOgCardModel({
    mode: 'deconstruct',
    city: 'tokyo',
    theme: 'midnight',
    layout: 'slab',
    axis: 'roads',
    mask: 'circle',
  });
  assert.equal(decCard.variant, 'deconstruct');
  assert.equal(decCard.deconstruct?.layout, 'slab');
  assert.equal(decCard.deconstruct?.layerCount, 6);
  assert.equal(decCard.deconstruct?.mask, 'circle');

  const ribbonCard = resolveOgCardModel({
    city: 'tokyo',
    mode: 'ribbon',
    themes: 'paper,sunset,midnight,noir',
    mat: 'dark',
  });
  assert.equal(ribbonCard.variant, 'ribbon');
  assert.equal(ribbonCard.ribbonBands?.length, 4);
  assert.equal(ribbonCard.ribbonDarkFrame, true);

  // JSON-LD structured data & XSS-safe script serialization
  const homeLd = buildHomeJsonLd();
  assert.equal(homeLd['@context'], 'https://schema.org');
  assert.equal(homeLd['@graph'].length, 2);
  const tokyoCity = getCityBySlug('tokyo')!;
  const cityLd = buildCityGuideJsonLd(tokyoCity);
  assert.equal(cityLd['@graph'].length, 2);
  const citiesDirLd = buildCitiesDirectoryJsonLd();
  assert.equal(citiesDirLd['@graph'].length, 2);
  const itemList = (citiesDirLd['@graph'][1] as { mainEntity: { '@type': string; numberOfItems: number } }).mainEntity;
  assert.equal(itemList['@type'], 'ItemList');
  assert.equal(itemList.numberOfItems, CURATED_CITIES.length);
  const calcLd = buildPrintCalculatorJsonLd();
  assert.equal(calcLd['@graph'].length, 3);
  assert.equal((calcLd['@graph'][1] as { '@type': string })['@type'], 'HowTo');

  // Export filename telemetry classifier (zero-invasive funnel analytics)
  assert.deepEqual(
    parseExportFilenameTelemetry('everycitymap-tokyo-ribbon-paper-noir-4k-print-bleed.pdf'),
    { format: 'pdf', workshop: 'ribbon', bleed: true }
  );
  assert.deepEqual(
    parseExportFilenameTelemetry('everycitymap-triptych-tokyo-paris-newyork-8k.png'),
    { format: 'png', workshop: 'triptych', bleed: false }
  );
  assert.deepEqual(
    parseExportFilenameTelemetry('everycitymap-tokyo-paper-vector-print-bleed.svg'),
    { format: 'svg', workshop: 'flat', bleed: true }
  );
  assert.deepEqual(
    parseExportFilenameTelemetry('tokyo-midnight.everycitymap.json'),
    { format: 'json', workshop: 'project', bleed: false }
  );
  const serializedSafe = serializeJsonLd({ note: '</script><script>alert(1)</script>' });
  assert.ok(!serializedSafe.includes('</script>'), 'JSON-LD serializer must escape < characters');
  assert.ok(serializedSafe.includes('\\u003c/script>'));
  assert.equal(resolveOgCardModel({}).variant, 'brand');
  const tokyoCard = resolveOgCardModel({ city: 'tokyo', theme: 'cyberpunk' });
  assert.equal(tokyoCard.variant, 'city');
  assert.equal(tokyoCard.primaryCity.themeId, 'cyberpunk');
  assert.equal(tokyoCard.primaryCity.isDarkUi, true);
  const tripCard = resolveOgCardModel({
    mode: 'triptych',
    cities: 'venice,amsterdam,stockholm',
    title: 'WATER CITIES',
  });
  assert.equal(tripCard.variant, 'triptych');
  assert.equal(tripCard.headline, 'WATER CITIES');
  assert.equal(tripCard.triptychCities?.length, 3);
  const artA1 = generateDeterministicCityArt('tokyo');
  const artA2 = generateDeterministicCityArt('tokyo');
  const artB = generateDeterministicCityArt('paris');
  assert.deepEqual(artA1, artA2, 'City OG vector art must be deterministic for edge caching');
  assert.notEqual(artA1.motorwayPath, artB.motorwayPath, 'Different cities should yield distinct OG silhouettes');
});

test('customStoryPins: sanitizes coordinates, builds GeoJSON with journey line, and converts to 3D spatial story pins', () => {
  assert.equal(sanitizeStoryPin({ lat: 99, lng: 120 }), null);
  assert.equal(sanitizeStoryPin(null), null);

  const p1 = createCustomStoryPin({ lat: 31.2304, lng: 121.4737, title: 'The Bund', index: 0 });
  p1.date = 'Oct 2019';
  p1.note = 'First autumn walk';
  const p2 = createCustomStoryPin({ lat: 31.2416, lng: 121.4997, title: 'Lujiazui', index: 1 });
  p2.date = '2024-05-01';
  p2.icon = 'heart';

  const withLine = buildStoryPinsGeoJson([p1, p2], true);
  assert.equal(withLine.points.features.length, 2);
  assert.equal(withLine.points.features[0].properties.symbol, '1');
  assert.equal(withLine.points.features[1].properties.symbol, '♥');
  assert.equal(withLine.journey.features.length, 1);
  assert.deepEqual(withLine.journey.features[0].geometry.coordinates, [
    [p1.lng, p1.lat],
    [p2.lng, p2.lat],
  ]);

  const withoutLine = buildStoryPinsGeoJson([p1, p2], false);
  assert.equal(withoutLine.journey.features.length, 0);

  assert.equal(extractPinYear('Summer 2018'), 2018);
  assert.equal(extractPinYear('forever', 2026), 2026);

  const spatial = customPinsToSpatialStoryPins([p1, p2], 2026);
  assert.equal(spatial.length, 2);
  assert.equal(spatial[0].year, 2019);
  assert.equal(spatial[0].title, 'The Bund');
  assert.ok(spatial[0].summary.includes('First autumn walk'));
  assert.equal(spatial[0].sourceId, 'osm-ofm');
  assert.equal(spatial[1].year, 2024);
});

test('artworkz & posterMockupRenderer: round-trips StoryPins in URL hash and computes bounded mockup frame rect', () => {
  const pin1 = createCustomStoryPin({ lat: 35.6586, lng: 139.7454, title: 'Tokyo Tower', index: 0 });
  pin1.date = '2023';
  pin1.note = 'Autumn twilight';
  pin1.icon = 'star';
  const pin2 = createCustomStoryPin({ lat: 35.6762, lng: 139.6503, title: 'Shibuya', index: 1 });
  pin2.date = '2024';

  const encoded = encodeArtworkz({
    citySlug: 'tokyo',
    cityName: 'Tokyo',
    country: 'Japan',
    timezone: 'Asia/Tokyo',
    theme: 'midnight',
    mode: '3d',
    camera: { lng: 139.74, lat: 35.66, zoom: 12.2, bearing: 15, pitch: 40 },
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: true,
      showRoadLabels: false,
      showBuildings: true,
      roadWeight: 'bold',
      neonGlow: false,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 780, month: 9, weather: 'clear' },
    storyPins: [pin1, pin2],
    showJourneyLine: false,
  });
  assert.ok(encoded.length > 20);
  const decoded = decodeArtworkz(`#artworkz=${encoded}`);
  assert.ok(decoded);
  assert.equal(decoded?.storyPins?.length, 2);
  assert.equal(decoded?.storyPins?.[0].title, 'Tokyo Tower');
  assert.equal(decoded?.storyPins?.[0].icon, 'star');
  assert.equal(decoded?.storyPins?.[1].title, 'Shibuya');
  assert.equal(decoded?.showJourneyLine, false);
  assert.equal(decoded?.layers?.roadWeight, 'bold');
  assert.equal(decoded?.layers?.neonGlow, false);

  const encodedDelicate = encodeArtworkz({
    citySlug: 'tokyo',
    cityName: 'Tokyo',
    country: 'Japan',
    timezone: 'Asia/Tokyo',
    theme: 'noir',
    mode: '2d',
    camera: { lng: 139.74, lat: 35.66, zoom: 12.2, bearing: 0, pitch: 0 },
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: true,
      showRoadLabels: false,
      showBuildings: true,
      roadWeight: 'delicate',
      neonGlow: true,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 780, month: 9, weather: 'clear' },
  });
  const decodedDelicate = decodeArtworkz(`#artworkz=${encodedDelicate}`);
  assert.equal(decodedDelicate?.layers?.roadWeight, 'delicate');
  assert.equal(decodedDelicate?.layers?.neonGlow, true);

  // 3-City Life Triptych #artworkz= round-trip (curated + worldwide custom coord + series heading)
  const encodedTriptych = encodeArtworkz({
    citySlug: 'tokyo',
    cityName: 'Tokyo',
    country: 'Japan',
    timezone: 'Asia/Tokyo',
    theme: 'paper',
    mode: '2d',
    camera: { lng: 139.6503, lat: 35.6762, zoom: 11.8, bearing: 0, pitch: 0 },
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: false,
      showRoadLabels: false,
      showBuildings: true,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 720, month: 5, weather: 'clear' },
    triptych: {
      slots: [
        { slug: 'tokyo' },
        { name: 'Kyoto Spot', country: 'Japan', lat: 35.0116, lng: 135.7681, defaultZoom: 12.2 },
        { slug: 'paris' },
      ],
      themes: ['paper', 'terracotta', 'midnight'],
      layout: 'panoramic',
      darkFrame: true,
      equalScale: true,
      seriesTitle: 'HOME · UNIVERSITY · LIFE',
      baseZoom: 11.8,
    },
  });
  const decodedTriptych = decodeArtworkz(`#artworkz=${encodedTriptych}`);
  assert.ok(decodedTriptych?.triptych, 'Expected decoded triptych snapshot');
  assert.equal(decodedTriptych?.triptych?.slots[0].slug, 'tokyo');
  assert.equal(decodedTriptych?.triptych?.slots[1].name, 'Kyoto Spot');
  assert.equal(decodedTriptych?.triptych?.slots[1].lat, 35.0116);
  assert.equal(decodedTriptych?.triptych?.slots[2].slug, 'paris');
  assert.deepEqual(decodedTriptych?.triptych?.themes, ['paper', 'terracotta', 'midnight']);
  assert.equal(decodedTriptych?.triptych?.layout, 'panoramic');
  assert.equal(decodedTriptych?.triptych?.darkFrame, true);
  assert.equal(decodedTriptych?.triptych?.seriesTitle, 'HOME · UNIVERSITY · LIFE');
  assert.equal(decodedTriptych?.triptych?.baseZoom, 11.8);

  // Multi-theme Ribbon Collage #artworkz= round-trip
  const encodedRibbon = encodeArtworkz({
    citySlug: 'tokyo',
    cityName: 'Tokyo',
    country: 'Japan',
    timezone: 'Asia/Tokyo',
    theme: 'paper',
    mode: '2d',
    camera: { lng: 139.6503, lat: 35.6762, zoom: 12, bearing: 0, pitch: 0 },
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: false,
      showRoadLabels: false,
      showBuildings: true,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 720, month: 5, weather: 'clear' },
    ribbon: {
      themes: ['contrast', 'ocean', 'cobalt', 'blueprint', 'midnight'],
      angle: 'vertical',
      darkFrame: true,
    },
  });
  const decodedRibbon = decodeArtworkz(`#artworkz=${encodedRibbon}`);
  assert.deepEqual(decodedRibbon?.ribbon, {
    themes: ['contrast', 'ocean', 'cobalt', 'blueprint', 'midnight'],
    angle: 'vertical',
    darkFrame: true,
  });

  // Split-Screen Compare #artworkz= round-trip (curated dual-city + custom panned right place)
  const encodedCompareCurated = encodeArtworkz({
    citySlug: 'tokyo',
    cityName: 'Tokyo',
    country: 'Japan',
    timezone: 'Asia/Tokyo',
    theme: 'midnight',
    mode: '2d',
    camera: { lng: 139.6503, lat: 35.6762, zoom: 12, bearing: 0, pitch: 0 },
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: false,
      showRoadLabels: false,
      showBuildings: true,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 720, month: 5, weather: 'clear' },
    compare: {
      mode: 'cities',
      rightPlace: { slug: 'paris' },
      splitPct: 62,
    },
  });
  assert.deepEqual(decodeArtworkz(`#artworkz=${encodedCompareCurated}`)?.compare, {
    mode: 'cities',
    rightPlace: { slug: 'paris' },
    splitPct: 62,
  });

  const encodedCompareCustom = encodeArtworkz({
    citySlug: 'tokyo',
    cityName: 'Tokyo',
    country: 'Japan',
    timezone: 'Asia/Tokyo',
    theme: 'paper',
    mode: '2d',
    camera: { lng: 139.6503, lat: 35.6762, zoom: 12, bearing: 0, pitch: 0 },
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: false,
      showRoadLabels: false,
      showBuildings: true,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 720, month: 5, weather: 'clear' },
    compare: {
      mode: 'theme',
      rightThemeId: 'cyberpunk',
      splitPct: 38,
    },
  });
  assert.deepEqual(decodeArtworkz(`#artworkz=${encodedCompareCustom}`)?.compare, {
    mode: 'theme',
    rightThemeId: 'cyberpunk',
    splitPct: 38,
  });

  // 3D Terrain Diorama / Deconstruct #artworkz= round-trip
  const encodedDeconstruct = encodeArtworkz({
    citySlug: 'sanfrancisco',
    cityName: 'San Francisco',
    country: 'United States',
    timezone: 'America/Los_Angeles',
    theme: 'paper',
    mode: '3d',
    camera: { lng: -122.4194, lat: 37.7749, zoom: 12, bearing: 0, pitch: 35 },
    layers: {
      hideAllLabels: false,
      showPoi: false,
      showPlaceLabels: false,
      showRoadLabels: false,
      showBuildings: true,
    },
    isolatedLayer: 'all',
    atmosphere: { live: false, minutes: 780, month: 5, weather: 'clear' },
    deconstruct: {
      layout: 'slab',
      axis: 'roads',
      mask: 'circle',
      filmSource: 'historical',
      filmOn: true,
    },
  });
  assert.deepEqual(decodeArtworkz(`#artworkz=${encodedDeconstruct}`)?.deconstruct, {
    layout: 'slab',
    axis: 'roads',
    mask: 'circle',
    filmSource: 'historical',
    filmOn: true,
  });

  assert.equal(Object.keys(FRAME_STYLES).length, 3);
  const portrait = computeMockupFrameRect(1000, 1500, {
    centerX: 1000,
    centerY: 700,
    maxW: 1120,
    maxH: 960,
    frameThickness: 32,
    matThickness: 36,
  });
  assert.ok(portrait.frameW <= 1120 && portrait.frameH <= 960);
  assert.ok(portrait.artW > 0 && portrait.artH > portrait.artW);
  const deskAnchored = computeMockupFrameRect(1600, 1000, {
    centerX: 1000,
    centerY: 700,
    maxW: 1120,
    maxH: 960,
    frameThickness: 32,
    matThickness: 36,
    anchorBottomY: 1246,
  });
  assert.equal(deskAnchored.frameY + deskAnchored.frameH, 1246);
});

test('comparePosterRenderer: tiers cover 1080p/4K/8K and geometry stays bounded across split/diagonal/diptych', () => {
  assert.deepEqual(
    COMPARE_POSTER_TIERS.map((t) => t.id),
    ['1080p', '4k', '8k']
  );
  assert.equal(COMPARE_POSTER_TIERS[2].width, 7680);

  const split = computeComparePosterGeometry(3840, 2560, 50, 'split');
  assert.equal(split.diptychGap, 0);
  assert.ok(split.splitX > split.padX && split.splitX < split.padX + split.artW);

  const diag = computeComparePosterGeometry(3840, 2560, 50, 'diagonal');
  assert.ok(diag.diagTopX > diag.diagBottomX);
  assert.ok(diag.diagBottomX >= diag.padX + 20 && diag.diagTopX <= diag.padX + diag.artW - 20);

  const diptych = computeComparePosterGeometry(3840, 2560, 50, 'diptych');
  assert.ok(diptych.diptychGap > 0);
  assert.ok(diptych.diptychPanelW * 2 + diptych.diptychGap <= diptych.artW);
});

test('mapScale & pdfExport: equal-scale latitude zoom compensation and valid 300 DPI single-page PDF 1.4', () => {
  const londonZoom = computeEquivalentZoom(12, 1.35, 51.5074);
  assert.ok(londonZoom < 12 && londonZoom > 11.1, `Expected ~11.31, got ${londonZoom}`);
  const backToSingapore = computeEquivalentZoom(londonZoom, 51.5074, 1.35);
  assert.ok(Math.abs(backToSingapore - 12) < 0.01);

  const z8 = computeZoomForRadiusKm(35.6762, 8, 1200);
  const span = estimateViewportSpanKm(35.6762, z8, 1200);
  assert.ok(Math.abs(span - 16) < 0.5, `Expected ~16km diameter for 8km radius, got ${span}`);
  assert.equal(formatScaleSpan(0.65), '650 m');
  assert.equal(formatScaleSpan(4.24), '4.2 km');
  assert.equal(formatScaleSpan(18.4), '18 km');

  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const pdf = buildSinglePagePrintPdf(fakeJpeg, 2480, 3508, 300);
  const text = new TextDecoder('latin1').decode(pdf);
  assert.ok(text.startsWith('%PDF-1.4\n'), 'PDF header must be %PDF-1.4');
  assert.ok(text.includes('/MediaBox [0 0 595.2 841.92]'), 'Expected exact A4 points MediaBox');
  assert.ok(text.includes('/Filter /DCTDecode'));
  assert.ok(text.includes('xref\n0 6\n'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));

  // Print-ready 3mm bleed PDF: emits /MediaBox, /BleedBox, /TrimBox & vector crop/registration marks
  const bleedPdf = buildSinglePagePrintPdf(fakeJpeg, 2550, 3578, 300, {
    includePrintMarks: true,
    bleedMm: 3,
    trimWidthPx: 2480,
    trimHeightPx: 3508,
  });
  const bleedText = new TextDecoder('latin1').decode(bleedPdf);
  assert.ok(bleedText.includes('/MediaBox [0 0 651.89 898.61]'), `Unexpected MediaBox in: ${bleedText}`);
  assert.ok(bleedText.includes('/BleedBox [19.84 19.84 632.05 878.77]'), 'Expected exact 3mm BleedBox');
  assert.ok(bleedText.includes('/TrimBox [28.35 28.35 623.54 870.26]'), 'Expected exact A4 TrimBox');
  assert.ok(bleedText.includes('0.35 w\n0 0 0 RG'), 'Expected vector crop/registration mark style');
  assert.ok(bleedText.includes(' c S\n'), 'Expected cubic Bezier registration circles');

  // City Triptych geometry, curated presets, and 1:1 equal-scale camera conversion
  assert.equal(TRIPTYCH_PRESETS.length, 4);
  assert.deepEqual(
    TRIPTYCH_TIERS.map((t) => t.id),
    ['1080p', '4k', '8k']
  );
  assert.equal(TRIPTYCH_TIERS[2].width, 7680);
  for (const preset of TRIPTYCH_PRESETS) {
    assert.equal(preset.slugs.length, 3);
    for (const s of preset.slugs) {
      assert.ok(getCityBySlug(s), `Missing curated triptych city slug: ${s}`);
    }
  }
  const galGeom = computeTriptychGeometry(4320, 2160, 'gallery');
  const galTitledGeom = computeTriptychGeometry(4320, 2160, 'gallery', true);
  const panoGeom = computeTriptychGeometry(4320, 2160, 'panoramic');
  assert.equal(galGeom.panels.length, 3);
  assert.ok(galGeom.gap > panoGeom.gap);
  assert.ok(
    galTitledGeom.padTop > galGeom.padTop && galTitledGeom.panels[0].h < galGeom.panels[0].h,
    'Series title must expand header clearance without overlapping map panels'
  );
  assert.equal(galGeom.panels[0].w, galGeom.panels[1].w);
  assert.equal(galGeom.panels[1].w, galGeom.panels[2].w);
  assert.ok(galGeom.panels[2].x + galGeom.panels[2].w < 4320);

  const tokyo = getCityBySlug('tokyo')!;
  const paris = getCityBySlug('paris')!;
  const singapore = getCityBySlug('singapore')!;
  const { cameras: eqCams, scaleSpanLabel } = computeTriptychPanelCameras(
    [
      { ...tokyo, themeId: 'paper' },
      { ...paris, themeId: 'terracotta' },
      { ...singapore, themeId: 'midnight' },
    ],
    12,
    true
  );
  assert.equal(eqCams[0].zoom, 12);
  assert.ok(eqCams[1].zoom < 12, 'Higher latitude Paris needs lower Mercator zoom for 1:1 scale');
  assert.ok(eqCams[2].zoom > 12, 'Equatorial Singapore needs higher Mercator zoom for 1:1 scale');
  assert.ok(scaleSpanLabel.endsWith('km') || scaleSpanLabel.endsWith('m'));

  const panned = panCoordsByScreenDelta(35.68, 139.75, 12, 0, 120, -60);
  assert.ok(panned.lng < 139.75 && panned.lat < 35.68, 'Right+up drag should pan map west+south');
});

test('projectFile: round-trips .everycitymap.json with custom colors, thematic, and StoryPins while rejecting invalid input', () => {
  const pin = createCustomStoryPin({ lat: 48.8566, lng: 2.3522, title: 'Louvre', index: 0 });
  pin.date = '2025';
  const json = serializeProjectFile({
    studio: {
      citySlug: 'paris',
      cityName: 'Paris',
      country: 'France',
      timezone: 'Europe/Paris',
      theme: 'ocean',
      customColors: ['#f0f8fa', '#b8d8e8', '#1a5f7a'],
      mode: '3d',
      camera: { lng: 2.3522, lat: 48.8566, zoom: 12.5, bearing: 10, pitch: 42 },
      layers: {
        hideAllLabels: false,
        showPoi: true,
        showPlaceLabels: true,
        showRoadLabels: false,
        showBuildings: true,
        roadWeight: 'bold',
        neonGlow: false,
      },
      isolatedLayer: 'all',
      atmosphere: { live: false, minutes: 960, month: 4, weather: 'clear' },
    },
    thematic: {
      id: 'cityGrowth',
      terrain: { tint: true, contours: false, seaLevel: 0 },
      cityGrowthYear: 1990,
      cityFunctionView: 'landuse',
      cityTidePeriod: 'weekday-am',
    },
    storyPins: [pin],
    showJourneyLine: false,
    workshops: {
      triptych: {
        slots: [{ slug: 'paris' }, { slug: 'tokyo' }, { name: 'Kyoto', lat: 35.0116, lng: 135.7681 }],
        themes: ['ocean', 'paper', 'midnight'],
        layout: 'panoramic',
        darkFrame: true,
        equalScale: true,
        seriesTitle: 'MY THREE CITIES',
        baseZoom: 11.6,
      },
      ribbon: {
        themes: ['paper', 'terracotta', 'midnight'],
        angle: 'vertical',
        darkFrame: true,
      },
      compare: {
        mode: 'cities',
        rightPlace: { slug: 'tokyo' },
        splitPct: 60,
      },
      deconstruct: {
        layout: 'slab',
        axis: 'roads',
        mask: 'circle',
        filmSource: 'historical',
        filmOn: true,
      },
    },
  });

  const parsed = parseProjectFile(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.studio.citySlug, 'paris');
    assert.equal(parsed.data.studio.theme, 'ocean');
    assert.deepEqual(parsed.data.studio.customColors, ['#f0f8fa', '#b8d8e8', '#1a5f7a']);
    assert.equal(parsed.data.studio.layers.roadWeight, 'bold');
    assert.equal(parsed.data.studio.layers.neonGlow, false);
    assert.equal(parsed.data.thematic.id, 'cityGrowth');
    assert.equal(parsed.data.thematic.cityGrowthYear, 1990);
    assert.equal(parsed.data.storyPins.length, 1);
    assert.equal(parsed.data.storyPins[0].title, 'Louvre');
    assert.equal(parsed.data.showJourneyLine, false);
    assert.equal(parsed.data.workshops?.triptych?.seriesTitle, 'MY THREE CITIES');
    assert.deepEqual(parsed.data.workshops?.ribbon?.themes, ['paper', 'terracotta', 'midnight']);
    assert.equal(parsed.data.workshops?.compare?.rightPlace?.slug, 'tokyo');
    assert.equal(parsed.data.workshops?.compare?.splitPct, 60);
    assert.equal(parsed.data.workshops?.deconstruct?.layout, 'slab');
    assert.equal(parsed.data.workshops?.deconstruct?.mask, 'circle');
    assert.equal(parsed.data.workshops?.deconstruct?.filmSource, 'historical');
  }

  // Invalid roadWeight in imported JSON is safely dropped instead of corrupting layers
  const mutatedJson = json.replace('"roadWeight": "bold"', '"roadWeight": "ultra-thick"');
  const parsedMutated = parseProjectFile(mutatedJson);
  assert.equal(parsedMutated.ok, true);
  if (parsedMutated.ok) {
    assert.equal(parsedMutated.data.studio.layers.roadWeight, undefined);
  }

  assert.equal(parseProjectFile('not-json').ok, false);
  assert.equal(parseProjectFile('{"format":"other","version":1}').ok, false);
});

test('svgPosterBuilder: emits valid physical-mm layered vector SVG with XML escaping and StoryPins', () => {
  assert.equal(escapeXml('A & B <"C">'), 'A &amp; B &lt;&quot;C&quot;&gt;');
  assert.equal(pointsToSvgPolylinePath([[10, 20], [30.25, 40.5]]), 'M10.0,20.0L30.3,40.5');
  assert.equal(pointsToSvgPolylinePath([[10, 20]]), '');
  assert.equal(
    ringsToSvgPolygonPath([[[0, 0], [10, 0], [10, 10]]]),
    'M0.0,0.0L10.0,0.0L10.0,10.0Z'
  );

  const pin = createCustomStoryPin({ lat: 35.68, lng: 139.75, title: 'A & B <Tower>', index: 0 });
  const pin2 = createCustomStoryPin({ lat: 35.69, lng: 139.76, title: 'Harbor', index: 1 });
  const svg = buildVectorPosterSvg(
    {
      water: ['M10.0,10.0L50.0,10.0L50.0,50.0Z'],
      waterways: ['M12.0,20.0L48.0,25.0'],
      parks: ['M60.0,60.0L90.0,60.0L90.0,90.0Z'],
      buildings: ['M100.0,100.0L110.0,100.0L110.0,110.0Z'],
      roadsMinor: ['M20.0,20.0L80.0,20.0'],
      roadsMajor: ['M20.0,40.0L80.0,40.0'],
      roadsMotorway: ['M20.0,60.0L80.0,60.0'],
      route: ['M25.0,25.0L75.0,75.0'],
    },
    {
      width: 900,
      height: 1200,
      physicalWidthMm: 210,
      physicalHeightMm: 297,
      padX: 56,
      padTop: 62,
      mapW: 788,
      mapH: 952,
      palette: {
        background: '#f7f4ee',
        matBackground: '#fbfaf7',
        water: '#8eb2c9',
        park: '#b8d1b0',
        buildingFill: '#ded9ce',
        buildingStroke: '#cbc4b7',
        roadMinor: '#999287',
        roadMajor: '#4a4640',
        roadMotorway: '#1e1b18',
        routeColor: '#e11d48',
        ink: '#14171c',
        mutedInk: '#58606d',
        ruleInk: '#d5d2ca',
        isDarkUi: false,
      },
      title: 'Tokyo & Bay',
      showCityName: true,
      subtitle: 'Autumn <2026>',
      coordinatesText: '35.6762° N / 139.6503° E',
      showCoords: true,
      posterFont: 'serif',
      projectedPins: [
        { x: 200, y: 300, index: 0, pin },
        { x: 400, y: 500, index: 1, pin: pin2 },
      ],
      showJourneyLine: true,
    }
  );

  assert.ok(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(svg.includes('width="210.0mm" height="297.0mm"'));
  for (const id of [
    'id="background"',
    'id="water"',
    'id="waterways"',
    'id="parks"',
    'id="buildings"',
    'id="roads-minor"',
    'id="roads-major"',
    'id="roads-motorway"',
    'id="gpx-route"',
    'id="story-pins"',
    'id="story-journey-line"',
    'id="frame-border"',
    'id="typography"',
  ]) {
    assert.ok(svg.includes(id), `Missing SVG layer ${id}`);
  }
  assert.ok(svg.includes('TOKYO &amp; BAY'), 'Title must be XML-escaped');
  assert.ok(svg.includes('Autumn &lt;2026&gt;'), 'Subtitle must be XML-escaped');
  assert.ok(svg.includes('A &amp; B &lt;Tower&gt;'), 'Pin label must be XML-escaped');
  assert.ok(svg.trimEnd().endsWith('</svg>'));

  // Neon glow + bold road weight SVG variant
  const neonSvg = buildVectorPosterSvg(
    {
      water: [],
      parks: [],
      buildings: [],
      roadsMinor: ['M20.0,20.0L80.0,20.0'],
      roadsMajor: [],
      roadsMotorway: ['M20.0,60.0L80.0,60.0'],
      route: [],
    },
    {
      width: 900,
      height: 1200,
      physicalWidthMm: 210,
      physicalHeightMm: 297,
      padX: 56,
      padTop: 62,
      mapW: 788,
      mapH: 952,
      palette: {
        background: '#080b12',
        matBackground: '#0d1016',
        water: '#0c1c2e',
        park: '#0d2022',
        buildingFill: '#141926',
        buildingStroke: '#1e273a',
        roadMinor: '#334155',
        roadMajor: '#06b6d4',
        roadMotorway: '#f43f5e',
        routeColor: '#e11d48',
        ink: '#f4f6fa',
        mutedInk: '#a8b0bf',
        ruleInk: '#303642',
        isDarkUi: true,
      },
      title: 'Tokyo',
      showCityName: true,
      subtitle: '',
      coordinatesText: '',
      showCoords: false,
      posterFont: 'grotesk',
      projectedPins: [],
      showJourneyLine: false,
      roadWeightFactor: 1.42,
      neonGlow: true,
    }
  );
  assert.ok(neonSvg.includes('<filter id="neon-glow"'), 'Neon SVG must emit feGaussianBlur filter');
  assert.ok(neonSvg.includes('id="roads-neon-glow"'), 'Neon SVG must emit glow road group');

  // All 5 poster overlay styles: layout geometry + style-specific SVG structure
  const styles = ['poster', 'editorial', 'gallery', 'swiss', 'minimal'] as const;
  for (const styleId of styles) {
    const rect = computeSvgPosterLayout(900, 1200, styleId);
    if (styleId === 'gallery') {
      assert.ok(rect.padX > 0 && rect.padTop > 0 && rect.mapW < 900 && rect.mapH < 1200);
    } else if (styleId === 'swiss') {
      assert.equal(rect.padX, 0);
      assert.equal(rect.padTop, 0);
      assert.equal(rect.mapW, 900);
      assert.ok(rect.mapH < 1200);
    } else {
      assert.deepEqual(rect, { padX: 0, padTop: 0, padBottom: 0, mapW: 900, mapH: 1200 });
    }

    const styleSvg = buildVectorPosterSvg(
      {
        water: ['M10.0,10.0L50.0,10.0L50.0,50.0Z'],
        parks: [],
        buildings: [],
        roadsMinor: ['M20.0,20.0L80.0,20.0'],
        roadsMajor: [],
        roadsMotorway: ['M20.0,60.0L80.0,60.0'],
        route: [],
      },
      {
        width: 900,
        height: 1200,
        physicalWidthMm: 210,
        physicalHeightMm: 297,
        ...rect,
        palette: {
          background: '#f7f4ee',
          matBackground: '#fbfaf7',
          water: '#8eb2c9',
          park: '#b8d1b0',
          buildingFill: '#ded9ce',
          buildingStroke: '#cbc4b7',
          roadMinor: '#999287',
          roadMajor: '#4a4640',
          roadMotorway: '#1e1b18',
          routeColor: '#e11d48',
          ink: '#14171c',
          mutedInk: '#58606d',
          ruleInk: '#d5d2ca',
          isDarkUi: false,
        },
        title: 'Tokyo',
        showCityName: true,
        subtitle: 'Japan',
        coordinatesText: '35.6762° N / 139.6503° E',
        showCoords: true,
        posterFont: 'serif',
        posterStyle: styleId,
        themeName: 'Paper',
        projectedPins: [],
        showJourneyLine: false,
      }
    );

    assert.ok(styleSvg.includes(`data-poster-style="${styleId}"`), `${styleId}: missing style attr`);
    if (styleId === 'poster') {
      assert.ok(styleSvg.includes('id="edge-fade-top"') && styleSvg.includes('id="edge-fade-bottom"'));
    } else if (styleId === 'editorial') {
      assert.ok(styleSvg.includes('id="editorial-scrim"'));
    } else if (styleId === 'swiss') {
      assert.ok(styleSvg.includes('Paper · VECTOR · © OpenStreetMap'));
    } else if (styleId === 'minimal') {
      assert.ok(!styleSvg.includes('id="frame-border"'));
    } else {
      assert.ok(styleSvg.includes('id="frame-border"'));
    }
  }

  // Google Fonts CSS embedding & print-ready 3mm bleed + crop/registration marks
  assert.ok(getSvgFontImportCss('didone').includes('Playfair+Display:wght@600;700'));
  assert.ok(getSvgFontImportCss('cjkSerif').includes('Noto+Serif+SC:wght@600;700'));
  assert.ok(getSvgFontImportCss('grotesk').includes('Space+Grotesk:wght@600;700'));

  const bleedGeom = computeSvgBleedGeometry(900, 1200, 210, 297, 3, true);
  assert.equal(bleedGeom.effectiveBleedMm, 3);
  assert.equal(bleedGeom.outerMarginMm, 10);
  assert.equal(bleedGeom.totalWidthMm, 230);
  assert.equal(bleedGeom.totalHeightMm, 317);

  const printSvg = buildVectorPosterSvg(
    {
      water: ['M0,0L100,0L100,100Z'],
      parks: [],
      buildings: [],
      roadsMinor: ['M10,10L90,10'],
      roadsMajor: [],
      roadsMotorway: ['M10,50L90,50'],
      route: [],
    },
    {
      width: 900,
      height: 1200,
      physicalWidthMm: 210,
      physicalHeightMm: 297,
      ...computeSvgPosterLayout(900, 1200, 'poster'),
      palette: {
        background: '#f7f4ee',
        matBackground: '#fbfaf7',
        water: '#8eb2c9',
        park: '#b8d1b0',
        buildingFill: '#ded9ce',
        buildingStroke: '#cbc4b7',
        roadMinor: '#999287',
        roadMajor: '#4a4640',
        roadMotorway: '#1e1b18',
        routeColor: '#e11d48',
        ink: '#14171c',
        mutedInk: '#58606d',
        ruleInk: '#d5d2ca',
        isDarkUi: false,
      },
      title: 'Kyoto',
      showCityName: true,
      subtitle: 'Japan',
      coordinatesText: '35.0116° N / 135.7681° E',
      showCoords: true,
      posterFont: 'didone',
      posterStyle: 'poster',
      themeName: 'Terracotta',
      projectedPins: [],
      showJourneyLine: false,
      includePrintMarks: true,
    }
  );
  assert.ok(printSvg.includes('width="230.0mm" height="317.0mm"'));
  assert.ok(printSvg.includes('data-bleed-mm="3.0" data-print-marks="true"'));
  assert.ok(printSvg.includes('<style type="text/css"><![CDATA[@import url(\'https://fonts.googleapis.com/css2?family=Playfair+Display'));
  assert.ok(printSvg.includes('id="artwork-trim"'));
  assert.ok(printSvg.includes('id="print-marks"'));
  assert.ok(printSvg.includes('id="bleed-box"'));
  assert.ok(printSvg.includes('id="crop-marks"'));
  assert.ok(printSvg.includes('id="registration-marks"'));
  assert.ok(printSvg.includes('TRIM 210.0×297.0 mm · BLEED 3.0 mm'));
  assert.equal(THEME_ZIP_QUALITY_SPECS['2k'].outWidth, 2048);
  assert.equal(THEME_ZIP_QUALITY_SPECS['4k'].outWidth, 3840);
});

test('mapStyle: road weight scaling and dark-theme GPU neon glow + luminous core layers', () => {
  assert.equal(getRoadWeightFactor('delicate'), 0.68);
  assert.equal(getRoadWeightFactor('balanced'), 1.0);
  assert.equal(getRoadWeightFactor('bold'), 1.42);
  assert.equal(isNeonGlowActive('cyberpunk', true, undefined), true);
  assert.equal(isNeonGlowActive('midnight', true, undefined), true);
  assert.equal(isNeonGlowActive('noir', true, undefined), false);
  assert.equal(isNeonGlowActive('noir', true, true), true);
  assert.equal(isNeonGlowActive('paper', false, true), false);

  const baseLayers = {
    hideAllLabels: false,
    showPoi: true,
    showPlaceLabels: true,
    showRoadLabels: true,
    showBuildings: true,
  };
  const cyberStyle = buildMapStyle('cyberpunk', { mode: '2d', layers: { ...baseLayers, roadWeight: 'bold' } });
  const cyberIds = new Set(cyberStyle.layers.map((l) => l.id));
  assert.ok(cyberIds.has('streets-primary-glow'), 'Cyberpunk default must include primary neon glow');
  assert.ok(cyberIds.has('streets-motorway-glow'), 'Cyberpunk default must include motorway neon glow');
  assert.ok(cyberIds.has('streets-motorway-core'), 'Cyberpunk default must include motorway luminous core');

  const delicateStyle = buildMapStyle('paper', { mode: '2d', layers: { ...baseLayers, roadWeight: 'delicate' } });
  const paperIds = new Set(delicateStyle.layers.map((l) => l.id));
  assert.equal(paperIds.has('streets-motorway-glow'), false, 'Light theme must never emit neon glow layers');

  const cyberMotorway = cyberStyle.layers.find((l) => l.id === 'streets-motorway') as { paint?: Record<string, unknown> };
  const delicateMotorway = delicateStyle.layers.find((l) => l.id === 'streets-motorway') as { paint?: Record<string, unknown> };
  const boldZoom7 = (cyberMotorway.paint?.['line-width'] as unknown[])[4] as number;
  const delZoom7 = (delicateMotorway.paint?.['line-width'] as unknown[])[4] as number;
  assert.ok(boldZoom7 > delZoom7 * 1.8, `Expected bold width (${boldZoom7}) > 1.8x delicate (${delZoom7})`);
});

test('deconstructStageAssets: diorama plinth emits zero coplanar bottom-cap triangles at baseThickness (no z-fighting with display slab)', () => {
  const dem = makeMockDem((u, v) => Math.sin(u * Math.PI) * Math.sin(v * Math.PI));
  const baseThickness = 0.34;
  for (const mask of ['plate', 'circle'] as const) {
    const geom = buildDioramaPlinthGeometry(dem, 0.35, mask, baseThickness);
    const pos = geom.getAttribute('position');
    assert.ok(pos.count > 0 && pos.count % 3 === 0, `${mask}: valid triangle mesh expected`);
    let coplanarBottomTris = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const y0 = pos.getY(i);
      const y1 = pos.getY(i + 1);
      const y2 = pos.getY(i + 2);
      if (
        Math.abs(y0 + baseThickness) < 1e-4 &&
        Math.abs(y1 + baseThickness) < 1e-4 &&
        Math.abs(y2 + baseThickness) < 1e-4
      ) {
        coplanarBottomTris++;
      }
    }
    assert.equal(
      coplanarBottomTris,
      0,
      `${mask}: found ${coplanarBottomTris} coplanar bottom-cap triangles at y=-${baseThickness} that would z-fight rectBaseMesh/cylBaseMesh`
    );
    geom.dispose();
  }
});

test('maptoposter migrations: coordinate query parser, custom physical print presets, and theme ribbon band polygons', () => {
  // Decimal, cardinal, reversed E/W+N/S, and DMS coordinate queries
  const dec = parseCoordinateQuery('35.6762, 139.6503');
  assert.deepEqual(dec, { lat: 35.6762, lng: 139.6503 });
  const cardinal = parseCoordinateQuery('40.7767° N, 73.9713° W');
  assert.deepEqual(cardinal, { lat: 40.7767, lng: -73.9713 });
  const dms = parseCoordinateQuery('40°46\'36"N 73°58\'16"W');
  assert.ok(dms && Math.abs(dms.lat - 40.776667) < 0.001 && Math.abs(dms.lng + 73.971111) < 0.001);
  assert.equal(parseCoordinateQuery('Tokyo'), null);
  assert.equal(parseCoordinateQuery('95, 10'), null);

  // Custom physical print dimensions (IKEA 50×70 cm & 16×20 in)
  const ikea = buildCustomPrintPreset(50, 70, 'cm');
  assert.equal(ikea.id, 'print-custom');
  assert.equal(ikea.printLabel, '50 × 70 cm');
  assert.ok(ikea.height <= 8000 && ikea.width < ikea.height);
  const inch = buildCustomPrintPreset(16, 20, 'in');
  assert.equal(inch.width, 4800);
  assert.equal(inch.height, 6000);
  assert.equal(inch.dpi, 300);

  // Multi-theme ribbon band polygon continuity & exact boundary sealing
  assert.equal(THEME_RIBBON_PRESETS.length, 4);
  for (const preset of THEME_RIBBON_PRESETS) {
    assert.ok(preset.themes.length >= 4);
    for (const id of preset.themes) assert.equal(getTheme(id).id, id);
  }
  for (const angle of ['vertical', 'diagonal'] as const) {
    const first = computeRibbonBandPolygon(100, 80, 1000, 750, 0, 5, angle);
    const last = computeRibbonBandPolygon(100, 80, 1000, 750, 4, 5, angle);
    assert.equal(first[0][0], 100);
    assert.equal(first[3][0], 100);
    assert.equal(last[1][0], 1100);
    assert.equal(last[2][0], 1100);
    // Adjacent bands share exact seam coordinates
    const b1 = computeRibbonBandPolygon(100, 80, 1000, 750, 1, 5, angle);
    const b2 = computeRibbonBandPolygon(100, 80, 1000, 750, 2, 5, angle);
    assert.equal(b1[1][0], b2[0][0]);
    assert.equal(b1[2][0], b2[3][0]);
  }
});
