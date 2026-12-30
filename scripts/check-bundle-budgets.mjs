/**
 * Build-output Route JS Bundle Budget Gate (shackles_constitution).
 * Reads pre-rendered `.next/server/app/*.html` after `next build` and enforces
 * strict initial JS KB ceilings and forbidden vendor chunks per route.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const NEXT_DIR = path.join(ROOT, '.next');

const ROUTE_BUDGETS = [
  {
    route: '/',
    html: 'server/app/index.html',
    maxKb: 850,
    maxI18nKb: 80,
    forbiddenTags: ['maplibre', 'three', 'jszip', 'mp4-muxer'],
  },
  {
    route: '/cities',
    html: 'server/app/cities.html',
    maxKb: 800,
    maxI18nKb: 80,
    forbiddenTags: ['maplibre', 'three', 'jszip', 'mp4-muxer'],
  },
  {
    route: '/city/tokyo',
    html: 'server/app/city/tokyo.html',
    maxKb: 720,
    maxI18nKb: 80,
    forbiddenTags: ['maplibre', 'three', 'jszip', 'mp4-muxer'],
  },
  {
    route: '/tools/print-size-calculator',
    html: 'server/app/tools/print-size-calculator.html',
    maxKb: 700,
    maxI18nKb: 80,
    forbiddenTags: ['maplibre', 'three', 'jszip', 'mp4-muxer'],
  },
];

function detectTags(source) {
  const tags = [];
  if (source.includes('MapLibre') || source.includes('maplibregl')) tags.push('maplibre');
  if (source.includes('WebGLRenderer') || source.includes('ShaderMaterial')) tags.push('three');
  if (source.includes('JSZip') || source.includes('generateAsync')) tags.push('jszip');
  if (source.includes('mp4-muxer') || source.includes('ArrayBufferTarget')) tags.push('mp4-muxer');
  if (source.includes('citiesAcrossTimeLive') || source.includes('tryDeconstructShanghai')) tags.push('i18n');
  return tags;
}

if (!fs.existsSync(NEXT_DIR)) {
  console.error('[bundle-budget] Missing .next build output. Run `next build` first.');
  process.exit(1);
}

const failures = [];
console.log('Route JS Bundle Budget Report:');
console.log('------------------------------------------------------------------------');

for (const spec of ROUTE_BUDGETS) {
  const htmlPath = path.join(NEXT_DIR, spec.html);
  if (!fs.existsSync(htmlPath)) {
    failures.push(`${spec.route}: missing pre-rendered HTML ${spec.html}`);
    continue;
  }

  const html = fs.readFileSync(htmlPath, 'utf8');
  const scriptUrls = [
    ...new Set([...html.matchAll(/\/_next\/static\/chunks\/[^"']+\.js/g)].map((m) => m[0])),
  ];

  let totalBytes = 0;
  let i18nBytes = 0;
  const foundForbidden = new Set();

  for (const relUrl of scriptUrls) {
    const chunkPath = path.join(NEXT_DIR, relUrl.replace(/^\/_next\//, ''));
    if (!fs.existsSync(chunkPath)) continue;
    const buf = fs.readFileSync(chunkPath);
    totalBytes += buf.length;
    const tags = detectTags(buf.toString('utf8'));
    if (tags.includes('i18n')) i18nBytes += buf.length;
    for (const tag of tags) {
      if (spec.forbiddenTags.includes(tag)) foundForbidden.add(`${tag}(${path.basename(chunkPath)})`);
    }
  }

  const totalKb = +(totalBytes / 1024).toFixed(1);
  const i18nKb = +(i18nBytes / 1024).toFixed(1);
  const okSize = totalKb <= spec.maxKb;
  const okI18n = i18nKb <= spec.maxI18nKb;
  const okForbidden = foundForbidden.size === 0;
  const status = okSize && okI18n && okForbidden ? 'PASS' : 'FAIL';

  console.log(
    `  [${status}] ${spec.route.padEnd(28)} ${String(totalKb).padStart(7)} / ${String(spec.maxKb).padStart(4)} KB  ` +
      `(chunks=${String(scriptUrls.length).padStart(2)}, i18n=${String(i18nKb).padStart(4)}/${spec.maxI18nKb} KB)`
  );

  if (!okSize) {
    failures.push(`${spec.route}: initial JS ${totalKb} KB exceeds budget ${spec.maxKb} KB`);
  }
  if (!okI18n) {
    failures.push(`${spec.route}: initial i18n chunks ${i18nKb} KB exceeds budget ${spec.maxI18nKb} KB`);
  }
  if (!okForbidden) {
    failures.push(`${spec.route}: forbidden initial vendor chunks detected: ${[...foundForbidden].join(', ')}`);
  }
}

console.log('------------------------------------------------------------------------');

if (failures.length > 0) {
  console.error('\nBundle budget violations:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}

console.log('All route JS bundle budgets PASSED.');
