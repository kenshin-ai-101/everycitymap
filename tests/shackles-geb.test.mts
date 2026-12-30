import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { MESSAGES } from '@/lib/i18n';
import { DATA_SOURCES, HISTORICAL_PLACES, getLicensedSource } from '@/lib/historicalPlaces';
import { SECTION_AXES } from '@/lib/sectionAxes';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const FIXED_PROTOCOL = '[PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md';

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

function parseL2Members(mdContent: string): string[] {
  const lines = mdContent.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === '成员清单');
  if (start === -1) return [];
  const members: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) break;
    if (line.startsWith('#') || line.startsWith('[')) break;
    const match = line.match(/^([^\s:：]+)\s*[:：]/);
    if (match) members.push(match[1]);
  }
  return members;
}

function collectLeafEntries(
  obj: unknown,
  prefix = '',
  out = new Map<string, string>()
): Map<string, string> {
  if (typeof obj === 'string') {
    out.set(prefix, obj);
    return out;
  }
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj)) {
      const next = prefix ? `${prefix}.${k}` : k;
      collectLeafEntries(v, next, out);
    }
  }
  return out;
}

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  return [...new Set(matches)].sort();
}

test('GEB L3: every src/**/*.ts(x) file carries INPUT/OUTPUT/POS/PROTOCOL contract', () => {
  const tsFiles = walkFiles(SRC_DIR).filter((f) => /\.(ts|tsx)$/.test(f));
  assert.ok(tsFiles.length > 0, 'Expected source files under src/');

  const violations: string[] = [];
  for (const file of tsFiles) {
    const head = fs.readFileSync(file, 'utf8').slice(0, 1600);
    const missing = ['[INPUT]', '[OUTPUT]', '[POS]', FIXED_PROTOCOL].filter(
      (marker) => !head.includes(marker)
    );
    if (missing.length > 0) {
      violations.push(`${path.relative(ROOT, file)} missing: ${missing.join(', ')}`);
    }
  }
  assert.deepEqual(violations, [], `L3 contract violations:\n${violations.join('\n')}`);
});

test('GEB L2: every module CLAUDE.md matches actual files with zero ghost entries', () => {
  const l2Files = walkFiles(SRC_DIR).filter((f) => path.basename(f) === 'CLAUDE.md');
  assert.ok(l2Files.length >= 4, 'Expected module L2 CLAUDE.md files');

  const violations: string[] = [];
  for (const l2Path of l2Files) {
    const dir = path.dirname(l2Path);
    const relDir = path.relative(ROOT, dir);
    const content = fs.readFileSync(l2Path, 'utf8');

    if (!content.includes(FIXED_PROTOCOL)) {
      violations.push(`${relDir}/CLAUDE.md missing fixed [PROTOCOL] marker`);
    }

    const parentMatch = content.match(/>\s*L2\s*\|\s*父级:\s*(\S+)/);
    if (!parentMatch) {
      violations.push(`${relDir}/CLAUDE.md missing parent L2 link`);
    } else {
      const parentRel = parentMatch[1].replace(/^\//, '');
      const parentAbs = path.join(ROOT, parentRel);
      if (!fs.existsSync(parentAbs)) {
        violations.push(`${relDir}/CLAUDE.md broken parent link: ${parentMatch[1]}`);
      }
    }

    const members = parseL2Members(content);
    const memberSet = new Set(members);

    for (const member of members) {
      const target = path.join(dir, member.replace(/\/$/, ''));
      if (!fs.existsSync(target)) {
        violations.push(`${relDir}/CLAUDE.md ghost member: ${member}`);
      }
    }

    if (relDir === 'src/app') {
      const appFiles = walkFiles(dir)
        .filter((f) => !['CLAUDE.md', 'favicon.ico'].includes(path.basename(f)))
        .map((f) => path.relative(dir, f).split(path.sep).join('/'));
      for (const rel of appFiles) {
        if (!memberSet.has(rel)) {
          violations.push(`src/app/CLAUDE.md omits file: ${rel}`);
        }
      }
    } else {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'CLAUDE.md' || entry.name.startsWith('.')) continue;
        const expected = entry.isDirectory() ? `${entry.name}/` : entry.name;
        if (!memberSet.has(expected) && !memberSet.has(entry.name)) {
          violations.push(`${relDir}/CLAUDE.md omits member: ${expected}`);
        }
      }
    }
  }
  assert.deepEqual(violations, [], `L2 isomorphism violations:\n${violations.join('\n')}`);
});

test('i18n: all 8 locales share identical key tree and placeholder variables with en', () => {
  const base = collectLeafEntries(MESSAGES.en);
  assert.ok(base.size > 100, 'Expected full en dictionary');

  const violations: string[] = [];
  for (const [locale, dict] of Object.entries(MESSAGES)) {
    if (locale === 'en') continue;
    const leaves = collectLeafEntries(dict);
    for (const [key, enVal] of base) {
      const locVal = leaves.get(key);
      if (locVal === undefined) {
        violations.push(`${locale} missing key: ${key}`);
        continue;
      }
      const enVars = extractPlaceholders(enVal);
      const locVars = extractPlaceholders(locVal);
      if (JSON.stringify(enVars) !== JSON.stringify(locVars)) {
        violations.push(
          `${locale}.${key} placeholder mismatch: expected ${enVars.join(',')}, got ${locVars.join(',')}`
        );
      }
    }
    for (const key of leaves.keys()) {
      if (!base.has(key)) violations.push(`${locale} unexpected extra key: ${key}`);
    }
  }
  assert.deepEqual(violations, [], `i18n violations:\n${violations.join('\n')}`);
});

test('sectionAxes: layer prefixes are prefix-free within every axis', () => {
  for (const [axis, layers] of Object.entries(SECTION_AXES)) {
    const prefixes = layers.map((l) => l.prefix);
    assert.equal(new Set(prefixes).size, prefixes.length, `${axis} has duplicate prefixes`);
    for (let i = 0; i < prefixes.length; i++) {
      for (let j = 0; j < prefixes.length; j++) {
        if (i === j) continue;
        assert.ok(
          !prefixes[j].startsWith(prefixes[i]),
          `${axis}: prefix "${prefixes[i]}" shadows "${prefixes[j]}"`
        );
      }
    }
  }
});

test('dataSources & historicalPlaces: every curated source is commercially licensed and pins satisfy bbox + 50-year horizon', () => {
  assert.ok(DATA_SOURCES.length >= 6, 'Expected licensed data sources registry');
  for (const src of DATA_SOURCES) {
    assert.ok(src.id && src.license && src.attribution, `Incomplete source entry: ${src.id}`);
    assert.equal(
      src.commercialAllowed,
      true,
      `Non-commercial source forbidden in sources.json: ${src.id}`
    );
  }

  for (const place of HISTORICAL_PLACES) {
    const placeSrc = getLicensedSource(place.sourceId);
    assert.ok(
      placeSrc && placeSrc.commercialAllowed,
      `${place.citySlug}: unregistered or non-commercial source "${place.sourceId}"`
    );
    assert.ok(place.epochs.length >= 3, `${place.citySlug}: expected >=3 epochs`);
    const minEpochYear = Math.min(...place.epochs.map((e) => e.year));

    for (const ep of place.epochs) {
      const epSrc = getLicensedSource(ep.sourceId);
      assert.ok(
        epSrc && epSrc.commercialAllowed,
        `${place.citySlug} epoch ${ep.year}: invalid source "${ep.sourceId}"`
      );
    }

    const [west, south, east, north] = place.bbox;
    for (const pin of place.pins) {
      const pinSrc = getLicensedSource(pin.sourceId);
      assert.ok(
        pinSrc && pinSrc.commercialAllowed,
        `${place.citySlug} pin ${pin.id}: invalid source "${pin.sourceId}"`
      );
      assert.ok(
        pin.lng >= west && pin.lng <= east && pin.lat >= south && pin.lat <= north,
        `${place.citySlug} pin ${pin.id} (${pin.lng}, ${pin.lat}) outside place bbox`
      );
      assert.ok(
        pin.year >= minEpochYear - 50,
        `${place.citySlug} pin ${pin.id} (${pin.year}) violates 50-year horizon (${minEpochYear})`
      );
    }
  }
});

// 800 行红线硬门禁（shackles_constitution）：全仓 src/**/*.ts(x) 零例外硬锁 ≤ 800 行。
const LINE_LIMIT = 800;

test('shackles: every src/**/*.ts(x) stays strictly within 800 lines with zero legacy exemptions', () => {
  const tsFiles = walkFiles(SRC_DIR).filter((f) => /\.(ts|tsx)$/.test(f));
  const violations: string[] = [];

  for (const file of tsFiles) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    const lineCount = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    if (lineCount > LINE_LIMIT) {
      violations.push(`${rel}: ${lineCount} lines exceeds ${LINE_LIMIT}`);
    }
  }

  assert.deepEqual(violations, [], `800-line ceiling violations:\n${violations.join('\n')}`);
});

interface StaticImportGraph {
  internalAdj: Map<string, string[]>;
  externalDeps: Map<string, Set<string>>;
}

function isTypeOnlyImportStatement(stmt: string): boolean {
  if (/^\s*(?:import|export)\s+type\b/.test(stmt)) return true;
  const namedMatch = stmt.match(/^\s*(?:import|export)\s*\{([^}]*)\}\s*from\s*/);
  if (namedMatch) {
    const items = namedMatch[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length > 0 && items.every((item) => /^type\s+/.test(item))) {
      return true;
    }
  }
  return false;
}

function buildStaticRuntimeImportGraph(): StaticImportGraph {
  const tsFiles = walkFiles(SRC_DIR).filter((f) => /\.(ts|tsx)$/.test(f));
  const resolveImport = (fromFile: string, spec: string): string | null => {
    let base: string;
    if (spec.startsWith('@/')) base = path.join(SRC_DIR, spec.slice(2));
    else if (spec.startsWith('.')) base = path.join(path.dirname(fromFile), spec);
    else return null;
    const candidates = [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      path.join(base, 'index.ts'),
      path.join(base, 'index.tsx'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return path.normalize(candidate);
      }
    }
    return null;
  };

  const internalAdj = new Map<string, string[]>();
  const externalDeps = new Map<string, Set<string>>();
  // Match top-level static `import`/`export ... from` declarations (never dynamic `import(...)`).
  const stmtRe = /(?:^|\r?\n)[ \t]*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;

  for (const file of tsFiles) {
    const norm = path.normalize(file);
    const src = fs.readFileSync(file, 'utf8');
    const deps = new Set<string>();
    const ext = new Set<string>();
    for (const match of src.matchAll(stmtRe)) {
      const stmt = match[0];
      if (isTypeOnlyImportStatement(stmt)) continue;
      const spec = match[1];
      if (spec.startsWith('@/') || spec.startsWith('.')) {
        const target = resolveImport(norm, spec);
        if (target) deps.add(target);
      } else {
        ext.add(spec);
      }
    }
    internalAdj.set(norm, [...deps]);
    externalDeps.set(norm, ext);
  }

  return { internalAdj, externalDeps };
}

test('shackles: src/**/*.ts(x) runtime import graph has zero circular dependencies', () => {
  const { internalAdj } = buildStaticRuntimeImportGraph();

  const visitState = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const cycles: string[] = [];

  const dfs = (node: string) => {
    visitState.set(node, 1);
    stack.push(node);
    for (const next of internalAdj.get(node) ?? []) {
      if (visitState.get(next) === 1) {
        const start = stack.indexOf(next);
        const ring = [...stack.slice(start), next]
          .map((f) => path.relative(ROOT, f).split(path.sep).join('/'))
          .join(' -> ');
        cycles.push(ring);
      } else if (!visitState.has(next)) {
        dfs(next);
      }
    }
    stack.pop();
    visitState.set(node, 2);
  };

  for (const node of internalAdj.keys()) {
    if (!visitState.has(node)) dfs(node);
  }

  assert.deepEqual(cycles, [], `Runtime circular imports detected:\n${cycles.join('\n')}`);
});

test('shackles: bundle boundaries block static jszip/mp4-muxer, full i18n barrel, and first-load three leakage', () => {
  const { internalAdj, externalDeps } = buildStaticRuntimeImportGraph();
  const relOf = (abs: string) => path.relative(ROOT, abs).split(path.sep).join('/');
  const violations: string[] = [];

  const THREE_ALLOWED_RE =
    /^(?:src\/components\/deconstruct\/|src\/lib\/deconstruct[A-Za-z]+\.ts$|src\/lib\/demHeightmap\.ts$|src\/lib\/webglThreeSupport\.ts$)/;
  const FULL_I18N_BARREL = path.normalize(path.join(SRC_DIR, 'lib/i18n/index.ts'));

  // 1. Direct static boundary rules across all src/**/*.ts(x)
  for (const [abs, ext] of externalDeps.entries()) {
    const rel = relOf(abs);
    if (ext.has('jszip')) {
      violations.push(`${rel}: static import of "jszip" is forbidden (use dynamic import('jszip'))`);
    }
    if (ext.has('mp4-muxer')) {
      violations.push(`${rel}: static import of "mp4-muxer" is forbidden (use dynamic import('mp4-muxer'))`);
    }
    if (ext.has('three') && !THREE_ALLOWED_RE.test(rel)) {
      violations.push(`${rel}: static import of "three" outside 3D deconstruct domain is forbidden`);
    }
  }

  for (const [abs, deps] of internalAdj.entries()) {
    const rel = relOf(abs);
    if (deps.includes(FULL_I18N_BARREL)) {
      violations.push(`${rel}: static import of full 8-locale barrel "@/lib/i18n" is forbidden (use "@/lib/i18n/runtime")`);
    }
  }

  // 2. Transitive static reachability guard from first-load shells (Homepage, static routes & Studio shell)
  const NON_MAP_FIRST_LOAD_ENTRIES = [
    'src/app/layout.tsx',
    'src/app/page.tsx',
    'src/app/cities/page.tsx',
    'src/app/city/[slug]/page.tsx',
    'src/app/tools/print-size-calculator/page.tsx',
  ];
  const STUDIO_FIRST_LOAD_ENTRIES = ['src/components/StudioWorkspace.tsx'];
  const FORBIDDEN_ALL_FIRST_LOAD_PACKAGES = new Set(['three', 'jszip', 'mp4-muxer']);
  const FORBIDDEN_NON_MAP_PACKAGES = new Set(['maplibre-gl', 'three', 'jszip', 'mp4-muxer']);
  const FORBIDDEN_FIRST_LOAD_FILES = new Set([
    FULL_I18N_BARREL,
    ...['zh-CN', 'zh-TW', 'ja', 'ko', 'es', 'de', 'fr'].flatMap((code) => [
      path.normalize(path.join(SRC_DIR, `lib/i18n/${code}.ts`)),
      path.normalize(path.join(SRC_DIR, `lib/i18n/locales/${code}.core.ts`)),
      path.normalize(path.join(SRC_DIR, `lib/i18n/locales/${code}.catalog.ts`)),
    ]),
  ]);

  const entryChecks: Array<{ entryRel: string; forbiddenPkgs: Set<string> }> = [
    ...NON_MAP_FIRST_LOAD_ENTRIES.map((entryRel) => ({
      entryRel,
      forbiddenPkgs: FORBIDDEN_NON_MAP_PACKAGES,
    })),
    ...STUDIO_FIRST_LOAD_ENTRIES.map((entryRel) => ({
      entryRel,
      forbiddenPkgs: FORBIDDEN_ALL_FIRST_LOAD_PACKAGES,
    })),
  ];

  for (const { entryRel, forbiddenPkgs } of entryChecks) {
    const entryAbs = path.normalize(path.join(ROOT, entryRel));
    assert.ok(internalAdj.has(entryAbs), `Missing first-load entry: ${entryRel}`);

    const parent = new Map<string, string | null>([[entryAbs, null]]);
    const queue: string[] = [entryAbs];
    const tracePath = (node: string): string => {
      const chain: string[] = [];
      let cur: string | null = node;
      while (cur) {
        chain.push(relOf(cur));
        cur = parent.get(cur) ?? null;
      }
      return chain.reverse().join(' -> ');
    };

    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const pkg of externalDeps.get(cur) ?? []) {
        if (forbiddenPkgs.has(pkg)) {
          violations.push(`First-load leak [${entryRel}] reaches "${pkg}": ${tracePath(cur)} -> ${pkg}`);
        }
      }
      for (const next of internalAdj.get(cur) ?? []) {
        if (FORBIDDEN_FIRST_LOAD_FILES.has(next)) {
          violations.push(`First-load leak [${entryRel}] reaches ${relOf(next)}: ${tracePath(cur)} -> ${relOf(next)}`);
        }
        if (!parent.has(next)) {
          parent.set(next, cur);
          queue.push(next);
        }
      }
    }
  }

  assert.deepEqual(violations, [], `Bundle boundary violations:\n${violations.join('\n')}`);
});
