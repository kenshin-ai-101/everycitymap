/**
 * Production E2E Smoke Test (CI + Local).
 * Verifies Homepage progressive MapLibre mount, dynamic i18n locale switching,
 * static routes (/cities, /city/tokyo, /tools/print-size-calculator),
 * and Studio panels + OHM historical pilot + lazy-loaded Export overlay.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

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
    const launchOpts = {
      headless: true,
      args: ['--enable-webgl', '--ignore-gpu-blocklist'],
    };
    if (process.env.E2E_CHANNEL) launchOpts.channel = process.env.E2E_CHANNEL;
    browser = await chromium.launch(launchOpts);

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
      console.log(`[e2e-smoke] PASS ${route} (${heading})`);
    }

    // 3. Studio shell + OHM historical pilot + lazy Export Step 1
    await page.goto(`${baseUrl}/studio/tokyo?theme=midnight`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await page.waitForSelector('[data-testid="thematic-dock-button"]', { timeout: 20000 });
    for (const aria of ['Theme', 'Layers', 'Atmosphere', 'Saved maps', 'Routes & GPX']) {
      await page.locator(`button[aria-label="${aria}"]`).first().click();
    }
    await page.locator('[data-testid="thematic-dock-button"]').click();
    await page.waitForSelector('[data-testid="historical-pilot-card"]', { timeout: 10000 });
    await page.locator('button[aria-label="Download"]').first().click();
    await page.waitForSelector('button:has-text("Continue")', { timeout: 15000 });
    console.log('[e2e-smoke] PASS /studio/tokyo (panels, OHM pilot card, lazy Export Step 1)');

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
