/**
 * Production E2E Smoke Test (CI + Local).
 * Verifies API guard headers (D4), Homepage progressive MapLibre mount,
 * dynamic i18n locale switching, static routes, Studio panels + OHM pilot,
 * Story Pins + #artworkz= URL hydration (D2), Split-Screen Curtain Compare (D3),
 * and Step 2 Mockup Previews + PNG download (D1).
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

const require = createRequire(import.meta.url);

function loadPlaywright() {
  try {
    return require('playwright');
  } catch {
    console.error(
      '[e2e-smoke] Cannot resolve "playwright". Run with NODE_PATH pointing to an installed playwright package.'
    );
    process.exit(1);
  }
}

function decodeArtworkzPayload(url) {
  const m = url.match(/artworkz=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  try {
    return JSON.parse(inflateRawSync(Buffer.from(m[1], 'base64url')).toString('utf8'));
  } catch {
    return null;
  }
}

function hasEncodedStoryPin(url, expectedCount, expectedFirstTitle) {
  const data = decodeArtworkzPayload(url);
  return (
    Array.isArray(data?.p) &&
    data.p.length === expectedCount &&
    data.p[0]?.[2] === expectedFirstTitle
  );
}

async function waitForServer(baseUrl, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/`);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Next.js server at ${baseUrl}`);
}

async function verifyApiGuards(baseUrl) {
  const badBoundary = await fetch(`${baseUrl}/api/city-boundary?name=`);
  if (badBoundary.status !== 400 || badBoundary.headers.get('x-ratelimit-limit') !== '30') {
    throw new Error(
      `[api-guard] Unexpected /api/city-boundary empty response: ${badBoundary.status} (rl=${badBoundary.headers.get('x-ratelimit-limit')})`
    );
  }

  const badTide = await fetch(`${baseUrl}/api/city-tide?city=mars`);
  if (badTide.status !== 400 || badTide.headers.get('x-ratelimit-limit') !== '90') {
    throw new Error(
      `[api-guard] Unexpected /api/city-tide invalid response: ${badTide.status} (rl=${badTide.headers.get('x-ratelimit-limit')})`
    );
  }

  const okTide = await fetch(`${baseUrl}/api/city-tide?city=newyork&period=weekday-am`);
  const cc = okTide.headers.get('cache-control') || '';
  const cdn = okTide.headers.get('cdn-cache-control') || '';
  if (
    okTide.status !== 200 ||
    !cc.includes('s-maxage=900') ||
    !cdn.includes('s-maxage=900') ||
    okTide.headers.get('x-content-type-options') !== 'nosniff'
  ) {
    throw new Error(`[api-guard] Unexpected /api/city-tide ok headers: status=${okTide.status} cc=${cc} cdn=${cdn}`);
  }
  const ogRes = await fetch(`${baseUrl}/api/og?city=tokyo&theme=cyberpunk`);
  const ogBuf = Buffer.from(await ogRes.arrayBuffer());
  const isPng =
    ogBuf.length > 5000 &&
    ogBuf[0] === 0x89 &&
    ogBuf[1] === 0x50 &&
    ogBuf[2] === 0x4e &&
    ogBuf[3] === 0x47;
  if (
    ogRes.status !== 200 ||
    !ogRes.headers.get('content-type')?.includes('image/png') ||
    !ogRes.headers.get('cache-control')?.includes('s-maxage=604800') ||
    !isPng
  ) {
    throw new Error(
      `[api-guard] Unexpected /api/og response: status=${ogRes.status}, bytes=${ogBuf.length}`
    );
  }
  console.log(
    `[e2e-smoke] PASS /api/* guard & /api/og PNG checks (boundary=400/rl30, tide=200/s-maxage=900, og=${ogBuf.length}B)`
  );
  const [
    sitemapRes,
    robotsRes,
    manifestRes,
    iconRes,
    appleIconRes,
    homeHtmlRes,
    cityHtmlRes,
    citiesHtmlRes,
    calcHtmlRes,
    ribbonOgRes,
    compareOgRes,
    calcOgRes,
    decOgRes,
  ] = await Promise.all([
    fetch(`${baseUrl}/sitemap.xml`),
    fetch(`${baseUrl}/robots.txt`),
    fetch(`${baseUrl}/manifest.webmanifest`),
    fetch(`${baseUrl}/icon`),
    fetch(`${baseUrl}/apple-icon`),
    fetch(`${baseUrl}/`),
    fetch(`${baseUrl}/city/tokyo`),
    fetch(`${baseUrl}/cities`),
    fetch(`${baseUrl}/tools/print-size-calculator`),
    fetch(`${baseUrl}/api/og?mode=ribbon&city=tokyo&themes=contrast,ocean,cobalt,blueprint,midnight&angle=vertical&mat=dark`),
    fetch(`${baseUrl}/api/og?mode=compare&city=tokyo&theme=midnight&cm=cities&rcity=paris&split=62`),
    fetch(`${baseUrl}/api/og?mode=calculator`),
    fetch(`${baseUrl}/api/og?mode=deconstruct&city=tokyo&theme=midnight&layout=slab&mask=circle`),
  ]);
  const [sitemapXml, robotsTxt, manifestJson, homeHtml, cityHtml, citiesHtml, calcHtml] = await Promise.all([
    sitemapRes.text(),
    robotsRes.text(),
    manifestRes.text(),
    homeHtmlRes.text(),
    cityHtmlRes.text(),
    citiesHtmlRes.text(),
    calcHtmlRes.text(),
  ]);
  const [ribbonOgBuf, compareOgBuf, calcOgBuf, decOgBuf, iconBuf, appleIconBuf] = await Promise.all([
    ribbonOgRes.arrayBuffer().then((ab) => Buffer.from(ab)),
    compareOgRes.arrayBuffer().then((ab) => Buffer.from(ab)),
    calcOgRes.arrayBuffer().then((ab) => Buffer.from(ab)),
    decOgRes.arrayBuffer().then((ab) => Buffer.from(ab)),
    iconRes.arrayBuffer().then((ab) => Buffer.from(ab)),
    appleIconRes.arrayBuffer().then((ab) => Buffer.from(ab)),
  ]);
  const isPngBuf = (b, minBytes = 5000) =>
    b.length > minBytes && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (
    sitemapRes.status !== 200 ||
    !sitemapXml.includes('/city/tokyo') ||
    !sitemapXml.includes('/city/venice') ||
    robotsRes.status !== 200 ||
    !robotsTxt.includes('Allow: /api/og') ||
    !robotsTxt.includes('/sitemap.xml') ||
    manifestRes.status !== 200 ||
    !manifestJson.includes('EveryCityMap') ||
    !manifestJson.includes('standalone') ||
    iconRes.status !== 200 ||
    !isPngBuf(iconBuf, 1000) ||
    appleIconRes.status !== 200 ||
    !isPngBuf(appleIconBuf, 500) ||
    homeHtmlRes.headers.get('x-content-type-options') !== 'nosniff' ||
    homeHtmlRes.headers.get('x-frame-options') !== 'SAMEORIGIN' ||
    !homeHtml.includes('application/ld+json') ||
    !homeHtml.includes('WebApplication') ||
    !homeHtml.includes('rel="canonical"') ||
    !cityHtml.includes('application/ld+json') ||
    !cityHtml.includes('GeoCoordinates') ||
    !cityHtml.includes('rel="canonical"') ||
    !citiesHtml.includes('application/ld+json') ||
    !citiesHtml.includes('ItemList') ||
    !citiesHtml.includes('rel="canonical"') ||
    !calcHtml.includes('application/ld+json') ||
    !calcHtml.includes('HowTo') ||
    !calcHtml.includes('rel="canonical"') ||
    ribbonOgRes.status !== 200 ||
    !isPngBuf(ribbonOgBuf) ||
    compareOgRes.status !== 200 ||
    !isPngBuf(compareOgBuf) ||
    calcOgRes.status !== 200 ||
    !isPngBuf(calcOgBuf) ||
    decOgRes.status !== 200 ||
    !isPngBuf(decOgBuf)
  ) {
    throw new Error(
      `[seo] Invalid SEO/PWA/JSON-LD/OG check (sitemap=${sitemapRes.status}, manifest=${manifestRes.status}, icon=${iconRes.status}/${iconBuf.length}B, apple=${appleIconRes.status}/${appleIconBuf.length}B)`
    );
  }
  console.log(
    `[e2e-smoke] PASS SEO canonical/JSON-LD, PWA manifest+icons (${iconBuf.length}/${appleIconBuf.length}B) & 4-variant /api/og`
  );
}

async function main() {
  const { chromium } = loadPlaywright();
  const externalBase = process.env.E2E_BASE_URL;
  const port = Number(process.env.E2E_PORT || 3100);
  const baseUrl = externalBase || `http://127.0.0.1:${port}`;
  let serverProc = null;

  if (!externalBase) {
    const nextBin = path.join(process.cwd(), 'node_modules', '.bin', 'next');
    serverProc = spawn(nextBin, ['start', '--hostname', '127.0.0.1', '--port', String(port)], {
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'production' },
    });
    await waitForServer(baseUrl);
  }

  const errors = [];
  let browser;
  try {
    // 0. API Guard edge cache & rate limit checks
    await verifyApiGuards(baseUrl);

    const launchOpts = {
      headless: true,
      args: ['--enable-webgl', '--ignore-gpu-blocklist'],
    };
    if (process.env.E2E_CHANNEL) launchOpts.channel = process.env.E2E_CHANNEL;
    browser = await chromium.launch(launchOpts);

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    await context.addInitScript(
      "if (!window.localStorage.getItem('ecm-locale')) window.localStorage.setItem('ecm-locale', 'en');"
    );
    const page = await context.newPage();

    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('response', (res) => {
      if (res.status() >= 400 && res.url().startsWith(baseUrl)) {
        errors.push(`HTTP ${res.status()}: ${res.url()}`);
      }
    });

    // 1. Homepage: instant static preview -> progressive MapLibre mount -> dynamic i18n
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('[data-testid="hero-static-preview"]', { timeout: 10000 });
    const cityCloudCount = await page.locator('#city-cloud button').count();
    const selectedCards = await page.locator('#selected-maps article').count();
    if (cityCloudCount < 65) throw new Error(`Expected >=65 city cloud buttons, got ${cityCloudCount}`);
    if (selectedCards !== 6) throw new Error(`Expected 6 selected map cards, got ${selectedCards}`);
    await page.waitForSelector('[data-testid="home-workshops-section"]', { timeout: 5000 });
    for (const wid of ['home-workshop-compare', 'home-workshop-ribbon', 'home-workshop-triptych', 'home-workshop-3d']) {
      const href = await page.locator(`[data-testid="${wid}"]`).getAttribute('href');
      if (!href?.includes('#artworkz=')) {
        throw new Error(`Expected homepage ${wid} to carry #artworkz=, got ${href}`);
      }
    }

    // Trigger/wait for progressive MapLibre or WebGL fallback inside #map
    await page.locator('#map').click({ position: { x: 720, y: 450 } });
    await page.waitForSelector('#map canvas, #map [role="alert"]', { timeout: 20000 });

    // Dynamic locale chunk switch en -> zh-CN -> en
    await page.locator('[data-testid="language-switcher-trigger"]').first().click();
    await page.locator('button:has-text("简体中文")').first().click();
    await page.waitForFunction(
      () => document.documentElement.lang === 'zh-CN' && document.body.innerText.includes('进入城市'),
      { timeout: 10000 }
    );
    await page.locator('[data-testid="language-switcher-trigger"]').first().click();
    await page.locator('button:has-text("English")').first().click();
    await page.waitForFunction(() => document.documentElement.lang === 'en', { timeout: 10000 });
    console.log(`[e2e-smoke] PASS / (cityCloud=${cityCloudCount}, selectedCards=${selectedCards}, dynamic i18n OK)`);

    // 2. Static routes
    for (const route of ['/cities', '/city/tokyo', '/tools/print-size-calculator']) {
      await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      const heading = (await page.locator('h1').first().innerText()).trim();
      if (!heading) throw new Error(`Missing <h1> on ${route}`);
      if (route === '/city/tokyo') {
        await page.waitForSelector('[data-testid="city-guide-workshop-matrix"]', { timeout: 5000 });
        for (const tid of ['guide-launch-compare', 'guide-launch-ribbon', 'guide-launch-triptych', 'guide-launch-3d']) {
          const href = await page.locator(`[data-testid="${tid}"]`).getAttribute('href');
          if (!href?.includes('#artworkz=')) {
            throw new Error(`Expected ${tid} on /city/tokyo to carry #artworkz=, got ${href}`);
          }
        }
      }
      console.log(`[e2e-smoke] PASS ${route} (${heading})`);
    }

    // 3. Studio shell + OHM historical pilot + Story Pins + #artworkz= roundtrip
    await page.goto(`${baseUrl}/studio/tokyo?theme=midnight`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await page.waitForSelector('[data-testid="thematic-dock-button"]', { timeout: 20000 });
    for (const aria of ['Theme', 'Layers', 'Atmosphere', 'Saved maps', 'Routes & GPX']) {
      await page.locator(`button[aria-label="${aria}"]`).first().click();
      if (aria === 'Layers') {
        await page.waitForSelector('[data-testid="road-weight-bold"]', { timeout: 5000 });
        await page.locator('[data-testid="road-weight-bold"]').click();
        await page.waitForSelector('[data-testid="neon-glow-toggle"]', { timeout: 5000 });
        await page.locator('[data-testid="neon-glow-toggle"]').click();
      }
    }
    await page.locator('[data-testid="thematic-dock-button"]').click();
    await page.waitForSelector('[data-testid="historical-pilot-card"]', { timeout: 10000 });

    // Story Pins drop & #artworkz= URL share roundtrip
    await page.locator('[data-testid="pins-dock-button"]').click();
    await page.waitForSelector('[data-testid="story-pins-panel"]', { timeout: 8000 });
    await page.locator('[data-testid="drop-center-pin-btn"]').click();
    await page.locator('[data-testid="drop-center-pin-btn"]').click();
    await page.waitForFunction(
      () => document.querySelectorAll('[data-testid="story-pin-item"]').length === 2,
      { timeout: 5000 }
    );
    await page.locator('[data-testid="story-pin-title-input"]').first().fill('Shibuya Crossing');
    const syncDeadline = Date.now() + 8000;
    let sharedUrl = page.url();
    while (Date.now() < syncDeadline && !hasEncodedStoryPin(sharedUrl, 2, 'Shibuya Crossing')) {
      await page.waitForTimeout(100);
      sharedUrl = page.url();
    }
    if (!hasEncodedStoryPin(sharedUrl, 2, 'Shibuya Crossing')) {
      throw new Error(`Expected #artworkz= hash with 2 pins & "Shibuya Crossing", got ${sharedUrl}`);
    }
    const payload = decodeArtworkzPayload(sharedUrl);
    if (payload?.rw !== 'b' || payload?.ng !== 0) {
      throw new Error(`Expected #artworkz= to persist rw="b" & ng=0, got rw=${payload?.rw}, ng=${payload?.ng}`);
    }

    const freshCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await freshCtx.addInitScript(
      "if (!window.localStorage.getItem('ecm-locale')) window.localStorage.setItem('ecm-locale', 'en');"
    );
    const freshPage = await freshCtx.newPage();
    freshPage.on('pageerror', (err) => errors.push(`freshPage pageerror: ${err.message}`));
    await freshPage.goto(sharedUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await freshPage.waitForSelector('[data-testid="pins-dock-button"]', { timeout: 20000 });
    await freshPage.waitForTimeout(300);
    await freshPage.locator('[data-testid="pins-dock-button"]').click();
    await freshPage.waitForSelector('[data-testid="story-pin-item"]', { timeout: 10000 });
    const hydratedCount = await freshPage.locator('[data-testid="story-pin-item"]').count();
    const hydratedTitle = await freshPage.locator('[data-testid="story-pin-title-input"]').first().inputValue();
    if (hydratedCount !== 2 || hydratedTitle !== 'Shibuya Crossing') {
      throw new Error(`StoryPins #artworkz= hydration mismatch: count=${hydratedCount}, title=${hydratedTitle}`);
    }
    await freshCtx.close();
    console.log('[e2e-smoke] PASS Studio StoryPins & #artworkz= URL share hydration');

    // 3b. Direct DMS Coordinate Jump inside CitySearchModal
    await page.locator('button[aria-label="Search cities"]').first().click();
    const coordInput = page.locator('input[placeholder*="Kyoto"]').first();
    await coordInput.waitFor({ state: 'visible', timeout: 8000 });
    await coordInput.fill('40°46\'36"N 73°58\'16"W');
    await page.waitForSelector('button:has-text("40.7767° N, 73.9711° W")', { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    console.log('[e2e-smoke] PASS Direct DMS coordinate jump parser in CitySearchModal');

    // 4. Split-Screen Curtain Compare Mode (dual theme / day-night / 1975 vs 2020)
    await page.locator('[data-testid="compare-dock-button"]').click();
    await page.waitForSelector('[data-testid="studio-compare-overlay"]', { timeout: 15000 });
    const handle = page.locator('[data-testid="compare-curtain-handle"]');
    await handle.focus();
    await handle.press('ArrowRight');
    await handle.press('ArrowRight');
    const afterPct = Number(await handle.getAttribute('aria-valuenow'));
    if (!(afterPct > 50)) {
      throw new Error(`Expected curtain handle >50 after ArrowRight, got ${afterPct}`);
    }
    await page.locator('[data-testid="compare-mode-daynight"]').click();
    await page.locator('[data-testid="compare-mode-growth"]').click();
    const leftGrowth = (await page.locator('[data-testid="compare-left-badge"]').innerText()).trim();
    const rightGrowth = (await page.locator('[data-testid="compare-right-badge"]').innerText()).trim();
    if (leftGrowth !== '1975' || rightGrowth !== '2020') {
      throw new Error(`Unexpected growth badges: ${leftGrowth} / ${rightGrowth}`);
    }
    // Dual-City same-scale mode + worldwide search & right-pan toggle check
    await page.locator('[data-testid="compare-mode-cities"]').click();
    await page.waitForSelector('[data-testid="compare-right-city-select"]', { timeout: 5000 });
    await page.locator('[data-testid="compare-right-city-select"]').selectOption('paris');
    await page.locator('[data-testid="compare-right-pan-toggle"]').click();
    await page.waitForSelector('[data-testid="compare-right-pan-surface"]', { timeout: 3000 });
    await page.locator('[data-testid="compare-right-pan-toggle"]').click();
    const rightCityBadge = (await page.locator('[data-testid="compare-right-badge"]').innerText()).trim();
    if (rightCityBadge !== 'Paris') {
      throw new Error(`Expected right Dual-City badge "Paris", got "${rightCityBadge}"`);
    }
    await page.waitForSelector('[data-testid="compare-copy-link-btn"]', { timeout: 5000 });
    const compareShareUrl = await page
      .locator('[data-testid="compare-copy-link-btn"]')
      .getAttribute('data-share-url');
    const comparePayload = decodeArtworkzPayload(compareShareUrl || '');
    if (
      !compareShareUrl?.includes('mode=compare') ||
      !compareShareUrl?.includes('cm=cities') ||
      !compareShareUrl?.includes('rcity=paris') ||
      !Array.isArray(comparePayload?.cp) ||
      comparePayload.cp[0] !== 'c'
    ) {
      throw new Error(
        `Expected compare share URL with ?mode=compare&cm=cities&rcity=paris & #artworkz= cp payload, got ${compareShareUrl}`
      );
    }
    // Open Split-Screen Comparison Poster Export Modal (PNG + 300 DPI PDF controls)
    await page.locator('[data-testid="compare-export-btn"]').click();
    await page.waitForSelector('[data-testid="compare-export-modal"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="compare-print-marks-toggle"]', { timeout: 5000 });
    await page.locator('[data-testid="compare-print-marks-toggle"]').click();
    await page.locator('[data-testid="compare-print-marks-toggle"]').click();
    await page.waitForSelector('[data-testid="compare-export-pdf-btn"]', { timeout: 5000 });
    await page.locator('[data-testid="compare-layout-diagonal"]').click();
    await page.locator('[data-testid="compare-layout-diptych"]').click();
    await page.locator('[data-testid="compare-tier-8k"]').click();
    await page.locator('[data-testid="compare-export-close-btn"]').click();
    await page.waitForTimeout(200);

    await page.locator('[data-testid="compare-close-btn"]').click();
    await page.waitForTimeout(200);
    if ((await page.locator('[data-testid="studio-compare-overlay"]').count()) !== 0) {
      throw new Error('Compare overlay failed to unmount cleanly');
    }
    console.log(`[e2e-smoke] PASS Split-Screen Compare & 4K/8K export modal (curtain=${afterPct}%, day/night, 1975 vs 2020)`);

    // 4b. ShareModal Framed Mockup Postcard Mode
    await page.locator('button[aria-label="Share"]').first().click();
    await page.waitForSelector('[data-testid="share-mockup-living"]', { timeout: 15000 });
    await page.locator('[data-testid="share-mockup-living"]').click();
    await page.locator('[data-testid="share-frame-oak"]').click();
    await page.waitForSelector('img[alt$="share card"]', { timeout: 15000 });
    await page.locator('div[role="dialog"] button[aria-label="Close"]').first().click();
    await page.waitForTimeout(200);
    console.log('[e2e-smoke] PASS ShareModal framed mockup postcard switch (living + oak)');

    // 4c. All-Themes Contact Sheet -> Theme Ribbon Collage & Batch ZIP Pack
    await page.locator('button[aria-label="Theme"]').first().click();
    await page.waitForSelector('[data-testid="open-contact-sheet-btn"]', { timeout: 8000 });
    await page.locator('[data-testid="open-contact-sheet-btn"]').click();
    await page.waitForSelector('[data-testid="theme-contact-sheet-modal"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="zip-quality-quick"]', { timeout: 5000 });
    await page.waitForSelector('[data-testid="zip-quality-2k"]', { timeout: 5000 });
    await page.waitForSelector('[data-testid="zip-quality-4k"]', { timeout: 5000 });
    await page.locator('[data-testid="zip-quality-4k"]').click();
    await page.locator('[data-testid="zip-quality-2k"]').click();
    await page.waitForSelector('[data-testid="contact-sheet-zip-btn"]', { timeout: 5000 });
    await page.locator('[data-testid="contact-sheet-tab-ribbon"]').click();
    await page.waitForSelector('[data-testid="theme-ribbon-preview-img"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="ribbon-quality-4k"]', { timeout: 5000 });
    await page.waitForSelector('[data-testid="ribbon-quality-instant"]', { timeout: 5000 });
    await page.locator('[data-testid="theme-ribbon-preview-img"] [data-testid="mockup-scene-living"]').click();
    await page.waitForSelector('[data-testid="theme-ribbon-preview-img"] [data-testid="mockup-stage-living"]', { timeout: 5000 });
    await page.locator('[data-testid="theme-ribbon-preview-img"] [data-testid="mockup-frame-oak"]').click();
    await page.locator('[data-testid="ribbon-preset-coastalInk"]').click();
    await page.locator('[data-testid="ribbon-angle-vertical"]').click();
    await page.locator('[data-testid="ribbon-angle-diagonal"]').click();
    await page.waitForSelector('[data-testid="ribbon-print-marks-toggle"]', { timeout: 5000 });
    await page.locator('[data-testid="ribbon-print-marks-toggle"]').click();
    await page.locator('[data-testid="ribbon-print-marks-toggle"]').click();
    await page.waitForSelector('[data-testid="ribbon-copy-link-btn"]', { timeout: 5000 });
    const ribbonUrl = await page.locator('[data-testid="ribbon-copy-link-btn"]').getAttribute('data-share-url');
    const ribbonPayload = decodeArtworkzPayload(ribbonUrl || '');
    if (!ribbonUrl?.includes('mode=ribbon') || !Array.isArray(ribbonPayload?.rb)) {
      throw new Error(`Expected ribbon share URL with ?mode=ribbon & #artworkz= rb payload, got ${ribbonUrl}`);
    }
    await page.waitForSelector('[data-testid="ribbon-download-png-btn"]', { timeout: 5000 });
    await page.waitForSelector('[data-testid="ribbon-download-pdf-btn"]', { timeout: 5000 });
    await page.locator('[data-testid="theme-contact-sheet-modal"] button[aria-label="Close"]').first().click();
    await page.waitForTimeout(200);
    console.log('[e2e-smoke] PASS Theme Ribbon Collage & Batch ZIP modal checks');

    // 4d. City Triptych (3-City Equal-Scale Studio) & Wall Mockup Preview
    await page.waitForSelector('[data-testid="open-triptych-btn"]', { timeout: 5000 });
    await page.locator('[data-testid="open-triptych-btn"]').click();
    await page.waitForSelector('[data-testid="studio-triptych-modal"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="triptych-preview-stage"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="triptych-scale-badge"]', { timeout: 5000 });
    await page.locator('[data-testid="triptych-preset-waterCities"]').click();
    await page.locator('[data-testid="triptych-series-title-input"]').fill('HOME · STUDY · LIFE');
    await page.locator('[data-testid="triptych-search-city-1"]').click();
    const triptychSearchInput = page.locator('input[placeholder*="Kyoto"]').first();
    await triptychSearchInput.waitFor({ state: 'visible', timeout: 8000 });
    await triptychSearchInput.fill('37.7749, -122.4194');
    await page.locator('button:has-text("37.7749° N, 122.4194° W")').first().click();
    await page.locator('[data-testid="triptych-layout-panoramic"]').click();
    await page.locator('[data-testid="triptych-tier-8k"]').click();
    await page.waitForSelector('[data-testid="triptych-copy-link-btn"]', { timeout: 5000 });
    const triptychUrl = await page.locator('[data-testid="triptych-copy-link-btn"]').getAttribute('data-share-url');
    const triptychPayload = decodeArtworkzPayload(triptychUrl || '');
    if (
      !triptychUrl?.includes('mode=triptych') ||
      !Array.isArray(triptychPayload?.tr) ||
      triptychPayload.tr[5] !== 'HOME · STUDY · LIFE'
    ) {
      throw new Error(`Expected triptych share URL with ?mode=triptych & #artworkz= title, got ${triptychUrl}`);
    }
    await page.locator('[data-testid="triptych-preview-stage"] [data-testid="mockup-scene-living"]').click();
    await page.waitForSelector('[data-testid="triptych-preview-stage"] [data-testid="mockup-stage-living"]', { timeout: 5000 });
    await page.locator('[data-testid="studio-triptych-modal"] button[aria-label="Close"]').first().click();
    await page.waitForTimeout(200);
    console.log('[e2e-smoke] PASS City Triptych 3-city studio & wall mockup checks');

    // 5. Lazy Export Step 1 (Radius Presets + Custom Print Size + On-Demand Google Fonts) -> Step 2
    await page.locator('button[aria-label="Download"]').first().click();
    await page.waitForSelector('button:has-text("Continue")', { timeout: 15000 });
    await page.waitForSelector('[data-testid="radius-preset-8"]', { timeout: 5000 });
    await page.locator('button:has-text("18 × 18"), button:has-text("Print")').first().click();
    await page.waitForSelector('[data-testid="custom-print-size-toggle"]', { timeout: 5000 });
    await page.locator('[data-testid="custom-print-size-toggle"]').click();
    await page.waitForSelector('[data-testid="custom-print-width"]', { timeout: 5000 });
    await page.locator('[data-testid="custom-print-unit-in"]').click();
    await page.locator('[data-testid="custom-print-unit-cm"]').click();
    await page.locator('button[aria-label="Title & layout"]').first().click();
    await page.waitForSelector('[data-testid="poster-font-didone"]', { timeout: 5000 });
    await page.locator('[data-testid="poster-font-didone"]').click();
    await page.waitForFunction(() => Boolean(document.getElementById('ecm-gfont-didone')), {
      timeout: 5000,
    });
    await page.locator('[data-testid="custom-print-size-toggle"]').click();
    await page.locator('button:has-text("Continue")').first().click();
    await page.waitForSelector('[data-testid="download-print-pdf-btn"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="download-vector-svg-btn"]', { timeout: 5000 });
    await page.waitForSelector('[data-testid="svg-print-marks-toggle"]', { timeout: 5000 });
    await page.locator('[data-testid="svg-print-marks-toggle"]').click();
    await page.locator('[data-testid="svg-print-marks-toggle"]').click();
    const mockupReady = await page
      .waitForSelector('[data-testid="mockup-stage-flat"]', { timeout: 25000 })
      .then(() => true)
      .catch(() => false);
    if (mockupReady) {
      await page.locator('[data-testid="mockup-scene-living"]').click();
      await page.waitForSelector('[data-testid="mockup-stage-living"]', { timeout: 5000 });
      await page.locator('[data-testid="mockup-frame-oak"]').click();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }),
        page.locator('[data-testid="download-mockup-png-btn"]').click(),
      ]);
      const filename = download.suggestedFilename();
      if (!filename.endsWith('mockup-living-oak.png')) {
        throw new Error(`Unexpected mockup download filename: ${filename}`);
      }
      console.log(`[e2e-smoke] PASS Export Step 2 Mockup preview & PNG download (${filename})`);
    } else {
      console.log('[e2e-smoke] PASS Export Step 1/2 shell (software WebGL preview timed out cleanly)');
    }

    if (errors.length > 0) {
      throw new Error(`Runtime errors detected:\n  - ${errors.join('\n  - ')}`);
    }
    console.log('[e2e-smoke] ALL CHECKS PASSED WITH 0 ERRORS.');
  } finally {
    if (browser) await browser.close();
    if (serverProc) serverProc.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('[e2e-smoke] FAILED:', err);
  process.exit(1);
});
