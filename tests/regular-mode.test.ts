import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';

interface TimingEntry {
  action: string;
  route: string;
  durationMs: number;
}

const timings: TimingEntry[] = [];
const PORT = Number(process.env.TEST_PORT || 3105);
const BASE_URL = process.env.BASE_URL || `http://127.0.0.1:${PORT}`;
const MAX_OPEN_MS = Number(process.env.MAX_OPEN_MS || 15000);

let serverProc: ChildProcess | null = null;
let browser: Browser | null = null;

function findBrowserExecutable(): string | undefined {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean) as string[];

  return candidates.find((p) => fs.existsSync(p));
}

async function waitForServer(url: string, timeoutMs = 60000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return;
    } catch {
      // Server not ready yet
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for Next.js server at ${url}`);
}

async function measureOpen(
  action: string,
  route: string,
  fn: () => Promise<void>
): Promise<number> {
  const start = performance.now();
  await fn();
  const durationMs = Math.round(performance.now() - start);
  timings.push({ action, route, durationMs });
  assert.ok(
    durationMs <= MAX_OPEN_MS,
    `"${action}" on ${route} took ${durationMs}ms (limit ${MAX_OPEN_MS}ms)`
  );
  return durationMs;
}

async function openRegularPage(viewport = { width: 1440, height: 900 }): Promise<Page> {
  assert.ok(browser, 'Browser must be initialized');
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  // Ensure regular mode (no admin cookies)
  await context.clearCookies();
  return page;
}

before(async () => {
  if (!process.env.BASE_URL) {
    const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
    const xdgDir = path.join(process.cwd(), '.wrangler', 'xdg');
    fs.mkdirSync(xdgDir, { recursive: true });

    let serverLogs = '';
    serverProc = spawn(process.execPath, [nextBin, 'dev', '-p', String(PORT), '-H', '127.0.0.1'], {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        NODE_ENV: 'development',
        XDG_CONFIG_HOME: xdgDir,
        WRANGLER_LOG: 'none',
      },
    });
    serverProc.stdout?.on('data', (chunk) => {
      serverLogs += chunk.toString();
    });
    serverProc.stderr?.on('data', (chunk) => {
      serverLogs += chunk.toString();
    });

    try {
      await waitForServer(BASE_URL);
    } catch (err) {
      throw new Error(`${(err as Error).message}\nServer logs:\n${serverLogs.slice(-2000)}`);
    }
  }

  const executablePath = findBrowserExecutable();
  assert.ok(
    executablePath,
    'No Chrome or Edge executable found. Set CHROME_PATH env var to run browser tests.'
  );

  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });
});

after(async () => {
  if (browser) {
    await browser.close();
    browser = null;
  }
  if (serverProc) {
    serverProc.kill('SIGTERM');
    serverProc = null;
  }

  if (timings.length > 0) {
    console.log('\n── Regular Mode Button Open Timings ────────────────────────────────────');
    for (const t of timings) {
      console.log(`  [${String(t.durationMs).padStart(5)} ms] ${t.action} (${t.route})`);
    }
    const total = timings.reduce((sum, t) => sum + t.durationMs, 0);
    const max = Math.max(...timings.map((t) => t.durationMs));
    console.log(
      `  Summary: ${timings.length} actions | avg ${Math.round(total / timings.length)} ms | max ${max} ms`
    );
    console.log('─────────────────────────────────────────────────────────────────────────\n');
  }
});

test('Desktop Navbar: clicking every regular-mode nav link & logo opens target and measures time', async () => {
  const page = await openRegularPage({ width: 1440, height: 900 });
  try {
    await measureOpen('Initial load Home /', '/', async () => {
      await page.goto(BASE_URL, { waitUntil: 'load' });
      await page.locator('nav.navbar').waitFor({ state: 'visible' });
    });

    const navTargets = [
      { label: 'Digital Art & Illustrations', path: '/digital-art' },
      { label: 'Traditional Art & Crafts', path: '/traditional-art' },
      { label: 'Graphic Design', path: '/graphic-design' },
      { label: 'Animation & Motion Graphics', path: '/animation' },
    ];

    for (const target of navTargets) {
      await measureOpen(`Navbar -> "${target.label}"`, target.path, async () => {
        await page.locator('ul.nav-links a.nav-link', { hasText: target.label }).click();
        await page.waitForURL(`**${target.path}`);
        await page.locator('h1').waitFor({ state: 'visible' });
      });
    }

    await measureOpen('Navbar -> Logo "Naya Al-Khoury" (Home)', '/', async () => {
      await page.locator('a.logo-container').click();
      await page.waitForURL(`${BASE_URL}/`);
      await page.locator('h1').waitFor({ state: 'visible' });
    });

    await measureOpen('Navbar -> "About me" (#about-me)', '/#about-me', async () => {
      await page.locator('ul.nav-links a.nav-link', { hasText: 'About me' }).click();
      await page.locator('#about-me').waitFor({ state: 'visible' });
      await page.waitForFunction(() => {
        const el = document.querySelector('#about-me');
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        return rect.top < window.innerHeight;
      });
    });

    // Verify Footer links are present in regular mode
    const emailHref = await page.locator('#about-me a[href^="mailto:"]').getAttribute('href');
    assert.ok(emailHref && emailHref.startsWith('mailto:'), 'Footer email link missing');
    const igHref = await page.locator('#about-me a[href*="instagram.com"]').getAttribute('href');
    assert.ok(igHref && igHref.includes('instagram.com'), 'Footer Instagram link missing');
  } finally {
    await page.context().close();
  }
});

test('Mobile Navbar: hamburger toggle button and mobile menu links open cleanly', async () => {
  const page = await openRegularPage({ width: 390, height: 844 });
  try {
    await page.goto(BASE_URL, { waitUntil: 'load' });
    const hamburger = page.locator('button.hamburger[aria-label="Toggle menu"]');
    await hamburger.waitFor({ state: 'visible' });

    await measureOpen('Mobile Hamburger -> Open menu', '/', async () => {
      await hamburger.click();
      await page.locator('ul.mobile-menu').waitFor({ state: 'visible' });
    });

    await measureOpen('Mobile Menu -> "Digital Art & Illustrations"', '/digital-art', async () => {
      await page.locator('ul.mobile-menu a.mobile-nav-link', { hasText: 'Digital Art & Illustrations' }).click();
      await page.waitForURL('**/digital-art');
      await page.locator('h1').waitFor({ state: 'visible' });
    });

    // Reopen hamburger and test "About me"
    await measureOpen('Mobile Hamburger -> Reopen menu', '/digital-art', async () => {
      await hamburger.click();
      await page.locator('ul.mobile-menu').waitFor({ state: 'visible' });
    });

    await measureOpen('Mobile Menu -> "About me"', '/digital-art#about-me', async () => {
      await page.locator('ul.mobile-menu a.mobile-nav-link', { hasText: 'About me' }).click();
      await page.locator('ul.mobile-menu').waitFor({ state: 'hidden' });
    });
  } finally {
    await page.context().close();
  }
});

test('Home Page: clicking every category card opens its gallery and Back button returns home', async () => {
  const page = await openRegularPage({ width: 1440, height: 900 });
  try {
    await page.goto(BASE_URL, { waitUntil: 'load' });
    // Unlock hero scroll so category cards are reachable
    await page.evaluate(() => window.dispatchEvent(new Event('skipHero')));

    const cardCount = await page.locator('a.group[href^="/"]').count();
    assert.ok(cardCount >= 4, `Expected at least 4 category cards on Home, found ${cardCount}`);

    for (let i = 0; i < cardCount; i++) {
      const card = page.locator('a.group[href^="/"]').nth(i);
      const href = await card.getAttribute('href');
      const title = (await card.locator('h2').innerText()).trim();
      assert.ok(href, `Card ${i} missing href`);

      await card.scrollIntoViewIfNeeded();
      await measureOpen(`Home Card "${title}"`, href, async () => {
        await card.click();
        await page.waitForURL(`**${href}`);
        await page.locator('button[aria-label="Back"]').first().waitFor({ state: 'visible' });
      });

      await measureOpen(`Gallery Back button -> Home (from ${href})`, '/', async () => {
        await page.locator('button[aria-label="Back"]').first().click();
        await page.waitForURL(`${BASE_URL}/`);
        await page.evaluate(() => window.dispatchEvent(new Event('skipHero')));
      });
    }
  } finally {
    await page.context().close();
  }
});

test('Category Galleries: clicking groups, items, lightbox controls, and back buttons in regular mode', async () => {
  const categories = ['/digital-art', '/traditional-art', '/graphic-design', '/animation'];
  const page = await openRegularPage({ width: 1440, height: 900 });

  try {
    for (const category of categories) {
      await measureOpen(`Load category ${category}`, category, async () => {
        await page.goto(`${BASE_URL}${category}`, { waitUntil: 'load' });
        await page.locator('button[aria-label="Back"]').first().waitFor({ state: 'visible' });
      });

      const groupCards = page.locator('div.group\\/card');
      const groupCount = await groupCards.count();

      for (let gIdx = 0; gIdx < groupCount; gIdx++) {
        const card = groupCards.nth(gIdx);
        const groupTitle = (await card.locator('h2').innerText()).trim();

        await card.scrollIntoViewIfNeeded();
        await measureOpen(`Open group "${groupTitle}"`, category, async () => {
          await card.click();
          await page.waitForFunction(
            (expected) =>
              document.querySelector('h1')?.textContent?.replace(/:+$/, '').trim() === expected,
            groupTitle
          );
          await page.locator('#gallery-item-0:visible').first().waitFor({ state: 'visible' });
        });

        // Click "Load More" if present
        const loadMoreBtn = page.locator('button', { hasText: 'Load More' });
        if ((await loadMoreBtn.count()) > 0 && (await loadMoreBtn.isVisible())) {
          const beforeItems = await page.locator('[id^="gallery-item-"]').count();
          await measureOpen(`Load More in "${groupTitle}"`, category, async () => {
            await loadMoreBtn.click();
            await page.waitForFunction(
              (prev) => document.querySelectorAll('[id^="gallery-item-"]').length > prev,
              beforeItems
            );
          });
        }

        // Open first visible item in Lightbox if items exist
        const firstTile = page.locator('#gallery-item-0:visible').first();
        if ((await firstTile.count()) > 0) {
          await firstTile.scrollIntoViewIfNeeded();
          await measureOpen(`Open Lightbox item #1 in "${groupTitle}"`, category, async () => {
            await firstTile.click();
            await page.locator('button[aria-label="Close"]').waitFor({ state: 'visible' });
          });

          // Ensure admin-only Download button is NOT rendered in regular mode
          const downloadBtnCount = await page.locator('button[aria-label="Download"]').count();
          assert.equal(downloadBtnCount, 0, 'Admin-only Download button must not appear in regular mode');

          // Ensure zoom controls pill is removed
          assert.equal(await page.locator('button[aria-label="Zoom in"]').count(), 0);

          // Video player controls if visible and toggle Play/Pause
          const playPauseBtn = page.locator('button[title="Play"], button[title="Pause"]').first();
          if ((await playPauseBtn.count()) > 0 && (await playPauseBtn.isVisible())) {
            await measureOpen(`Video Player Play/Pause (${groupTitle})`, category, async () => {
              await playPauseBtn.click({ force: true });
            });
          }

          // Test Next / Previous buttons if multiple items exist
          const indicatorText = await page.locator('div', { hasText: /^\d+ \/ \d+$/ }).last().innerText();
          const totalItems = Number(indicatorText.split('/')[1]?.trim() || '1');
          if (totalItems > 1) {
            await measureOpen(`Lightbox Next (${groupTitle})`, category, async () => {
              await page.locator('button[aria-label="Next"]').click();
              await page.locator(`text=2 / ${totalItems}`).waitFor({ state: 'visible' });
            });

            await measureOpen(`Lightbox Previous (${groupTitle})`, category, async () => {
              await page.locator('button[aria-label="Previous"]').click();
              await page.locator(`text=1 / ${totalItems}`).waitFor({ state: 'visible' });
            });
          }

          // Close Lightbox
          await measureOpen(`Close Lightbox (${groupTitle})`, category, async () => {
            await page.locator('button[aria-label="Close"]').click();
            await page.locator('button[aria-label="Close"]').waitFor({ state: 'hidden' });
          });
        }

        // Back from group detail to category group list
        await measureOpen(`Back from group "${groupTitle}"`, category, async () => {
          await page.locator('button[aria-label="Back"]').first().click();
          await page.waitForFunction(
            (expected) =>
              document.querySelector('h1')?.textContent?.replace(/:+$/, '').trim() !== expected,
            groupTitle
          );
        });
      }
    }
  } finally {
    await page.context().close();
  }
});

test('Zero uncaught page errors across public routes & admin login', async () => {
  const routes = ['/', '/digital-art', '/traditional-art', '/graphic-design', '/animation', '/admin/login'];
  const page = await openRegularPage({ width: 1280, height: 800 });
  const pageErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(`${page.url()} -> ${err.message}`);
  });

  try {
    for (const route of routes) {
      await measureOpen(`Health check ${route}`, route, async () => {
        const res = await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' });
        assert.ok(res && res.status() < 400, `${route} returned HTTP ${res?.status()}`);
        await page.waitForTimeout(300);
      });
    }
    assert.equal(pageErrors.length, 0, `Uncaught page errors:\n${pageErrors.join('\n')}`);
  } finally {
    await page.context().close();
  }
});

test('Mobile scroll-up shows both Navbar and Gallery header bar without overlap', async () => {
  const page = await openRegularPage({ width: 390, height: 844 });
  try {
    await page.goto(`${BASE_URL}/digital-art`, { waitUntil: 'load' });
    await page.locator('button[aria-label="Back"]').first().waitFor({ state: 'visible' });

    // Scroll down past threshold
    await page.evaluate(() => window.scrollTo({ top: 700, behavior: 'instant' }));
    await page.waitForTimeout(200);
    await page.evaluate(() => window.scrollTo({ top: 820, behavior: 'instant' }));
    await page.waitForTimeout(250);

    // Scroll back up to trigger floating navbar + header bar
    await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));
    await page.waitForTimeout(350);

    const layout = await page.evaluate(() => {
      const nav = document.querySelector('nav.navbar');
      const stickyBar = document.querySelector('div.fixed.left-0.right-0.z-\\[9500\\]');
      const navRect = nav?.getBoundingClientRect();
      const barRect = stickyBar?.getBoundingClientRect();
      return {
        navClasses: nav?.className || '',
        barClasses: stickyBar?.className || '',
        navBottom: navRect?.bottom ?? -1,
        barTop: barRect?.top ?? -1,
        barHeight: barRect?.height ?? 0,
      };
    });

    assert.ok(layout.navClasses.includes('dark-nav-sticky'), `Expected dark-nav-sticky on scroll up, got: ${layout.navClasses}`);
    assert.ok(!layout.navClasses.includes('dark-nav-hidden'), `Navbar should be visible on scroll up, got: ${layout.navClasses}`);
    assert.ok(layout.barClasses.includes('opacity-100'), `Gallery floating header should be visible on scroll up, got: ${layout.barClasses}`);
    assert.ok(layout.barTop >= layout.navBottom - 3, `Floating header (top=${layout.barTop}) overlaps navbar (bottom=${layout.navBottom})`);
  } finally {
    await page.context().close();
  }
});

test('Animation video lightbox loads without error overlay and ignores swipe navigation', async () => {
  const page = await openRegularPage({ width: 390, height: 844 });
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  try {
    await page.goto(`${BASE_URL}/animation`, { waitUntil: 'load' });
    const firstGroup = page.locator('div.group\\/card').first();
    if ((await firstGroup.count()) === 0) return;

    await firstGroup.click();
    await page.locator('[id^="gallery-item-"]:visible').first().waitFor({ state: 'visible' });

    const firstItem = page.locator('[id^="gallery-item-"]:visible').first();
    await firstItem.click();
    await page.locator('button[aria-label="Close"]').waitFor({ state: 'visible' });
    await page.waitForTimeout(1000);

    const errorVisible = await page.locator('text=Video not available or failed to load').isVisible().catch(() => false);
    assert.equal(errorVisible, false, 'Video lightbox must not show "Video not available or failed to load"');

    const indicator = page.locator('div', { hasText: /^\d+ \/ \d+$/ }).last();
    const beforeText = (await indicator.innerText()).trim();

    // Check if this slide is a video player
    const hasVideoPlayer = (await page.locator('.cvp-player-container').count()) > 0;
    if (hasVideoPlayer) {
      await page.evaluate(() => {
        const target = document.querySelector('.cvp-player-container');
        if (!target) return;
        const makeTouch = (x: number, y: number) =>
          new Touch({ identifier: 1, target, clientX: x, clientY: y, pageX: x, pageY: y });
        target.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [makeTouch(250, 400)], targetTouches: [makeTouch(250, 400)], changedTouches: [makeTouch(250, 400)] }));
        target.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [makeTouch(80, 400)], targetTouches: [makeTouch(80, 400)], changedTouches: [makeTouch(80, 400)] }));
        target.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [makeTouch(80, 400)] }));
      });
      await page.waitForTimeout(300);
      const afterText = (await indicator.innerText()).trim();
      assert.equal(afterText, beforeText, `Swiping on video changed slide from "${beforeText}" to "${afterText}"`);

      // Verify timeline bar stays present & receives continuous touchmove without changing slide
      const timeline = page.locator('[data-cvp-timeline="true"]');
      if ((await timeline.count()) > 0) {
        const box = await timeline.boundingBox();
        if (box) {
          await page.evaluate(({ x0, x1, y }) => {
            const tl = document.querySelector('[data-cvp-timeline="true"]');
            if (!tl) return;
            const t = (x: number) => new Touch({ identifier: 2, target: tl, clientX: x, clientY: y, pageX: x, pageY: y });
            tl.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t(x0)], targetTouches: [t(x0)], changedTouches: [t(x0)] }));
            tl.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t((x0 + x1) / 2)], targetTouches: [t((x0 + x1) / 2)], changedTouches: [t((x0 + x1) / 2)] }));
            tl.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t(x1)], targetTouches: [t(x1)], changedTouches: [t(x1)] }));
            tl.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t(x1)] }));
          }, { x0: box.x + 10, x1: box.x + box.width - 10, y: box.y + box.height / 2 });
          const afterDragText = (await indicator.innerText()).trim();
          assert.equal(afterDragText, beforeText, `Dragging timeline changed slide from "${beforeText}" to "${afterDragText}"`);
        }
      }
    }

    assert.equal(pageErrors.length, 0, `Page errors on video lightbox:\n${pageErrors.join('\n')}`);
  } finally {
    await page.context().close();
  }
});

