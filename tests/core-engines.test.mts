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
import type { DemHeightmapData } from '@/lib/demHeightmap';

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

test('themes: all 16 themes are registered consistently with valid hex tokens', () => {
  assert.equal(THEMES.length, 16);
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
