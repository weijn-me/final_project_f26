/* Optional browser audit. The website itself has no npm/build dependency.
 * Test-only dependencies: Playwright + axe-core; see docs/PHASE-6.md.
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const assert = require('node:assert/strict');
let playwright;
try { playwright = require(process.env.DASHBOARD_PLAYWRIGHT || 'playwright'); }
catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'tmp/verification-phase6');
fs.mkdirSync(output, { recursive:true });
let axePath = process.env.DASHBOARD_AXE;
if (!axePath) { try { axePath = require.resolve('axe-core/axe.min.js'); } catch { axePath = path.join(root, 'tmp/axe.min.js'); } }
const axeSource = fs.readFileSync(axePath, 'utf8');
const pages = ['index', 'map', 'chart', 'list', 'about'];
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.ttf':'font/ttf' };
const report = { layouts:[], accessibility:[], targets:[], svgContrast:[], assertions:[], pageErrors:[], externalRequests:[] };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  let target;
  try { target = path.resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)); }
  catch { res.writeHead(400); res.end(); return; }
  if (!target.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(target, (error, bytes) => { res.writeHead(error ? 404 : 200, { 'Content-Type':types[path.extname(target)] || 'application/octet-stream' }); res.end(error ? 'Missing' : bytes); });
});

function contrast(first, second) {
  function luminance(color) {
    const rgb = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  }
  const a = luminance(first), b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await playwright.chromium.launch({ channel:process.env.DASHBOARD_BROWSER === 'chromium' ? undefined : process.env.DASHBOARD_BROWSER || 'msedge', headless:true });
  report.browser = browser.version();
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => report.pageErrors.push(error.message));
  page.on('request', request => { if (!request.url().startsWith(origin)) report.externalRequests.push(request.url()); });
  function passed(name) { report.assertions.push(name); }
  async function ready(name, query = '') {
    await page.goto(`${origin}/${name}.html${query}`);
    await page.waitForFunction(() => document.body.dataset.dataState === 'ready');
    if (name === 'map') await page.waitForFunction(() => document.body.dataset.globeState === 'ready');
    await page.evaluate(() => document.fonts.ready);
  }
  async function layout(name, profile) {
    const result = await page.evaluate(() => ({
      overflow:document.documentElement.scrollWidth > innerWidth,
      clipped:[...document.querySelectorAll('h1,h2,h3,p,dt,dd,button')].filter(e => {
        const r = e.getBoundingClientRect();
        return r.width > 2 && r.height > 2 && e.scrollWidth > e.clientWidth + 2;
      }).map(e => e.id || e.className || e.tagName),
      nav:getComputedStyle(document.querySelector('.primary-nav')).position,
      duplicates:[...document.querySelectorAll('[id]')].map(e => e.id).filter((id, i, ids) => ids.indexOf(id) !== i)
    }));
    report.layouts.push({ name, ...profile, ...result });
    assert(!result.overflow, `${name}: horizontal overflow ${JSON.stringify(profile)}`);
    assert.deepEqual(result.clipped, [], `${name}: clipped text ${JSON.stringify(profile)}`);
    assert.deepEqual(result.duplicates, []);
    await page.evaluate(() => window.scrollTo(0, Math.min(400, document.documentElement.scrollHeight - innerHeight)));
    const topBar = await page.locator('.site-header').evaluate(e => {
      const r = e.getBoundingClientRect(), nav = e.querySelector('.primary-nav').getBoundingClientRect(), home = e.querySelector('.home-link').getBoundingClientRect();
      return { top:r.top, bottom:r.bottom, background:getComputedStyle(e).backgroundColor, pageBackground:getComputedStyle(document.body).backgroundColor, controlsInside:nav.top >= r.top && nav.bottom <= r.bottom && home.top >= r.top && home.bottom <= r.bottom };
    });
    assert(Math.abs(topBar.top) < 1 && topBar.controlsInside, `${name}: navigation scrolled away`);
    if (!profile.media) assert.equal(topBar.background, topBar.pageBackground);
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  async function audit(name, state) {
    await page.evaluate(axeSource);
    const result = await page.evaluate(async () => {
      const r = await axe.run(document, { runOnly:{ type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] } });
      return { version:axe.version, violations:r.violations.map(v => ({ id:v.id, nodes:v.nodes.map(n => ({ target:n.target, summary:n.failureSummary })) })), incomplete:r.incomplete.map(v => ({ id:v.id, targets:v.nodes.map(n => n.target) })) };
    });
    report.accessibility.push({ name, state, ...result });
    assert.deepEqual(result.violations, [], `${name} ${state}: axe violations`);
  }
  try {
    for (const [width, height] of [[320,568],[390,844],[767,900],[768,1024],[1023,768],[1024,768],[1440,900],[1920,1080],[844,390],[320,256]]) {
      await page.setViewportSize({ width, height });
      for (const name of pages) {
        await ready(name); await layout(name, { width, height });
        assert.equal(await page.locator('h1').count(), 1);
        assert.deepEqual(await page.locator('[aria-current="page"]').evaluateAll(es => es.map(e => e.getAttribute('href'))), [`${name}.html`]);
        assert.equal(await page.locator('main').count(), 1);
        assert.equal(await page.locator('[aria-pressed]').evaluateAll(es => es.filter(e => !e.matches('button,[role="button"]')).length), 0);
        if (height <= 480) assert.equal(await page.locator('.primary-nav').evaluate(e => getComputedStyle(e).position), 'static');
        if (width === 390 || width === 1440) {
          await audit(name, `${width}px`);
          await page.screenshot({ path:path.join(output, `${name}-${width}.png`), fullPage:true });
          if (name === 'map') fs.writeFileSync(path.join(output, 'map-dom.html'), await page.content());
          if (name === 'list') fs.writeFileSync(path.join(output, 'list-dom.html'), await page.content());
          if (name === 'chart') fs.writeFileSync(path.join(output, 'chart-dom.html'), await page.content());
        }
        if (width === 390) {
          const targets = await page.locator('.primary-nav a,.sort-bar button,.globe-controls button,input').evaluateAll(es => es.filter(e => e.getClientRects().length && !e.disabled).map(e => ({ name:e.getAttribute('aria-label') || e.textContent || e.id, width:e.getBoundingClientRect().width, height:e.getBoundingClientRect().height })));
          report.targets.push({ name, targets });
          assert(targets.every(t => t.width >= 44 && t.height >= 44), `${name}: main control under 44px`);
          // Native SVG text is not reliably covered by axe's contrast scan.
          const textColors = await page.locator('.arc-label text').evaluateAll(es => es.map(e => {
            const bubble = e.closest('.bubble,.chart-bubble,.fact-bubble');
            return { text:e.textContent, foreground:getComputedStyle(e).fill, background:getComputedStyle(bubble).backgroundColor };
          }));
          for (const colors of textColors) {
            const ratio = contrast(colors.foreground, colors.background);
            report.svgContrast.push({ name, ...colors, ratio });
            assert(ratio >= 4.5, `${name}: small SVG label contrast ${colors.text}`);
          }
        }
      }
    }
    passed('50 viewport layouts, landmarks, current page, local DOM and primary target sizes');
    for (const width of [320,390,768,1440]) {
      await page.setViewportSize({ width, height:900 });
      for (const name of pages) {
        await ready(name); await page.evaluate(() => document.documentElement.style.fontSize = '200%');
        await layout(name, { width, text:'200%' });
        if (width === 320 && name === 'chart') await page.screenshot({ path:path.join(output, 'chart-320-text-200.png'), fullPage:true });
      }
    }
    await page.setViewportSize({ width:390, height:844 });
    for (const name of pages) {
      await ready(name);
      await page.addStyleTag({ content:'* {letter-spacing:.12em !important;word-spacing:.16em !important;line-height:1.5 !important} p{margin-bottom:2em !important}' });
      await layout(name, { width:390, spacing:'WCAG text spacing' });
    }
    passed('20 text enlargement layouts and five text spacing layouts');
    // Tab through every visible control, including the globe's SVG buttons.
    for (const name of pages) {
      await ready(name);
      const count = await page.evaluate(() => [...document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),summary,[tabindex="0"]')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').length);
      await page.locator('.skip-link').focus();
      for (let i = 0; i < count; i++) {
        if (i) await page.keyboard.press('Tab');
        const focused = await page.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return { name:e.id || e.getAttribute('aria-label') || e.textContent.trim().slice(0,40), visible:!!r.width && !!r.height && !e.closest('[hidden],[aria-hidden="true"]') && r.bottom > 0 && r.top < innerHeight }; });
        assert(focused.visible, `${name}: invisible Tab focus ${focused.name}`);
      }
      await page.locator('.skip-link').focus(); await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'main-content');
    }
    passed('five complete keyboard Tab routes and skip links');
    await ready('map');
    await page.locator('#map-search').fill('sw');
    await audit('map', 'search results');
    const target = await page.locator('#country-search-results button').first().boundingBox();
    assert(target.width >= 44 && target.height >= 44);
    await page.locator('#country-search-results button').first().focus(); await page.keyboard.press('Escape');
    assert(await page.locator('#country-search-results').isHidden());
    assert.equal(await page.evaluate(() => document.activeElement.id), 'map-search');
    await page.locator('#map-search').fill('NZL'); await page.locator('#map-search').press('Enter');
    assert.equal(await page.locator('#country-title').textContent(), 'New Zealand');
    assert.equal(await page.locator('#globe-host').getAttribute('data-selected-country'), 'NZL');
    assert.equal(await page.locator('[data-country="NZL"]').getAttribute('tabindex'), '0');
    await page.goBack(); assert.equal(await page.locator('#country-title').textContent(), 'Sweden');
    await page.goForward(); assert.equal(await page.locator('#country-title').textContent(), 'New Zealand');
    await ready('map', '?country=unknown'); await audit('map', 'unknown country');
    assert(await page.locator('#country-details').isHidden());
    assert.equal(await page.locator('.globe-country.is-selected').count(), 0);
    await page.locator('#map-search').fill('Japan'); await page.locator('#map-search').press('Enter');
    await page.goBack(); assert.equal(await page.evaluate(() => document.activeElement.id), 'not-found-title');
    passed('search dismissal, details focus, far-side country, history and unknown-country recovery');
    await ready('list');
    await page.locator('#list-search').fill('sw');
    assert.deepEqual(await page.locator('.country-row__name').allTextContents(), ['Sweden','Switzerland']);
    await page.getByRole('button', { name:'A - Z', exact:true }).click();
    assert.equal(await page.locator('[data-sort="name"]').getAttribute('aria-pressed'), 'true');
    await page.locator('#list-search').fill('Laos'); assert.deepEqual(await page.locator('.country-row__name').allTextContents(), ['Lao PDR']);
    await page.locator('#list-search').fill('not-a-country'); await audit('list', 'empty search');
    await page.locator('#clear-list-search').click(); assert.equal(await page.locator('#country-list>li').count(), 70);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'list-search');
    await page.getByRole('button', { name:'Region', exact:true }).click();
    assert((await page.locator('.country-row__meta').first().textContent()).endsWith('Africa'));
    await page.locator('#list-search').fill('Bulgaria'); await page.locator('.country-row').click();
    await page.waitForFunction(() => document.body.dataset.globeState === 'ready');
    assert.equal(await page.locator('#country-year').textContent(), '2000');
    await ready('chart'); assert.deepEqual(await page.locator('.decade-values dd').allTextContents(), ['1 country','3 countries','4 countries','20 countries','30 countries','12 countries']);
    passed('list aliases, all sorting modes, empty state, details link and data-derived chart');
    // Recover from failed requests and preserve a keyboard user's place.
    let fail = true;
    await page.route('**/data/countries.json', route => fail ? route.fulfill({ status:503, body:'unavailable' }) : route.continue());
    await page.goto(`${origin}/list.html`); await page.waitForFunction(() => document.body.dataset.dataState === 'error');
    await audit('list', 'data failure'); assert(await page.locator('#list-search').isDisabled());
    fail = false; await page.locator('#retry-data').click(); await page.waitForFunction(() => document.body.dataset.dataState === 'ready');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'list-search');
    await page.unroute('**/data/countries.json');
    let mapFail = true;
    await page.route('**/data/world-countries-50m.json', route => mapFail ? route.fulfill({ status:503, body:'unavailable' }) : route.continue());
    await page.goto(`${origin}/map.html`); await page.waitForFunction(() => document.body.dataset.globeState === 'error');
    assert(await page.locator('#map-search').isEnabled()); await audit('map', 'map failure');
    mapFail = false; await page.locator('#retry-globe').click(); await page.waitForFunction(() => document.body.dataset.globeState === 'ready');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'interactive-globe');
    await page.unroute('**/data/world-countries-50m.json');
    passed('data/map failures, independent search, retry and focus recovery');
    await page.emulateMedia({ reducedMotion:'reduce', forcedColors:'active' });
    for (const name of pages) { await ready(name); await layout(name, { media:'reduced motion + forced colors' }); assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0); }
    await page.emulateMedia({ reducedMotion:'no-preference', forcedColors:'none' });
    passed('emulated reduced-motion and forced-colors layouts (not a real OS theme or screen reader test)');
    const noJS = await browser.newContext({ javaScriptEnabled:false, viewport:{width:390,height:844} });
    const staticPage = await noJS.newPage();
    for (const name of pages) { await staticPage.goto(`${origin}/${name}.html`); assert.equal(await staticPage.locator('h1').count(), 1); assert(await staticPage.locator('noscript').isVisible()); }
    await noJS.close(); passed('five no-JavaScript previews');
    await ready('map');
    const controlColors = await page.locator('#map-search').evaluate(e => ({ border:getComputedStyle(e).borderTopColor, background:getComputedStyle(document.body).backgroundColor }));
    report.controlContrast = { ...controlColors, ratio:contrast(controlColors.border, controlColors.background) };
    assert(report.controlContrast.ratio >= 3);
    assert.deepEqual(report.pageErrors, []); assert.deepEqual(report.externalRequests, []);
    report.result = 'passed';
    console.log(`PASS: ${report.layouts.length} layouts, ${report.accessibility.length} axe scans, ${report.assertions.length} interaction/quality groups.`);
  } catch (error) { report.result = 'failed'; report.failure = error.stack; throw error; }
  finally { fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2)); await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
