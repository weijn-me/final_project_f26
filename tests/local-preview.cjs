/* Regression for opening the site directly with file://, without a server. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
let playwright;
try { playwright = require(process.env.DASHBOARD_PLAYWRIGHT || 'playwright'); }
catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..');
const dataset = JSON.parse(fs.readFileSync(path.join(root, 'data/countries.json'), 'utf8'));
const output = path.join(root, 'tmp/verification-local-preview');
fs.mkdirSync(output, { recursive:true });
const file = (name, query = '') => pathToFileURL(path.join(root, `${name}.html`)).href + query;

(async () => {
  const browser = await playwright.chromium.launch({ channel:process.env.DASHBOARD_BROWSER === 'chromium' ? undefined : process.env.DASHBOARD_BROWSER || 'msedge', headless:true });
  const page = await browser.newPage({ viewport:{ width:390, height:844 } });
  page.setDefaultTimeout(10000);
  const report = { pages:[], countryDetails:[], errors:[], jsonRequests:[] };
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('request', request => { if (/\.json(?:[?#]|$)/.test(request.url())) report.jsonRequests.push(request.url()); });
  async function ready(name, query = '') {
    await page.goto(file(name, query));
    await page.waitForFunction(() => document.body.dataset.dataState === 'ready');
    if (name === 'map') await page.waitForFunction(() => document.body.dataset.globeState === 'ready');
  }
  async function selected(id) {
    const country = dataset.countries.find(c => c.id === id);
    assert.equal(await page.locator('#country-title').textContent(), country.name);
    assert.equal(await page.locator('#country-year').textContent(), String(country.banYear));
    assert.equal(await page.locator('#country-source').getAttribute('href'), country.sourceUrl);
    assert.equal(await page.locator('#globe-host').getAttribute('data-selected-country'), country.id);
    assert.equal(await page.locator('#country-photo').isVisible(), country.id === 'SWE');
  }
  try {
    for (const name of ['index','map','chart','list','about']) {
      await ready(name);
      assert.equal(await page.locator('#data-feedback').isVisible(), false);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      report.pages.push(name);
    }
    for (const width of [390,1440]) {
      await page.setViewportSize({ width, height:900 });
      await ready('list');
      assert(await page.locator('#list-search').isEnabled());
      const links = await page.locator('#country-list a').evaluateAll(es => es.map(e => e.getAttribute('href')));
      assert.equal(links.length, 70); assert.equal(new Set(links).size, 70);
      for (const country of dataset.countries) assert(links.includes(`map.html?country=${country.id}#country-details`));
    }
    await page.locator('#list-search').fill('Finland');
    await page.locator('.country-row').click();
    await page.waitForFunction(() => document.body.dataset.globeState === 'ready');
    await selected('FIN');
    await page.locator('#map-search').fill('Laos'); await page.locator('#map-search').press('Enter');
    await selected('LAO');
    await page.goBack(); await selected('FIN');
    await page.goForward(); await selected('LAO');
    await page.locator('#map-search').fill('XKX'); await page.locator('#map-search').press('Enter'); await selected('XKX');
    await page.locator('[data-globe-action="reset"]').click();
    await page.locator('#interactive-globe').scrollIntoViewIfNeeded();
    const point = await page.locator('[data-country="NOR"]').evaluate(e => {
      const r = e.getBoundingClientRect();
      for (let y = r.top + 2; y < r.bottom; y += 3) for (let x = r.left + 2; x < r.right; x += 3) {
        if (document.elementFromPoint(x,y) === e) return { x,y };
      }
    });
    assert(point, 'Norway must have a visible clickable map area');
    await page.mouse.click(point.x, point.y); await selected('NOR');
    await ready('list');
    await page.locator('#list-search').fill('sw');
    await page.locator('[data-sort="name"]').click();
    assert.deepEqual(await page.locator('.country-row__name').allTextContents(), ['Sweden','Switzerland']);
    assert(new URL(page.url()).searchParams.get('q') === 'sw');
    await page.locator('#list-search').fill(''); await page.locator('[data-sort="region"]').click();
    assert((await page.locator('.country-row__meta').first().textContent()).endsWith('Africa'));
    await page.screenshot({ path:path.join(output, 'list-local-1440.png') });
    for (const country of dataset.countries) {
      await ready('map', `?country=${country.id}#country-details`);
      await selected(country.id);
      assert.equal(await page.locator('[data-country]').count(), 70);
      report.countryDetails.push(country.id);
    }
    console.log('PASS: all 70 direct-file country details, 70 unique list links, search/sort/history and a real globe click.');
    await ready('chart');
    assert.deepEqual(await page.locator('.decade-values dd').allTextContents(), ['1 country','3 countries','4 countries','20 countries','30 countries','12 countries']);
    await ready('map', '?country=unknown');
    assert(await page.locator('#country-not-found').isVisible());
    assert(await page.locator('#country-details').isHidden());
    assert.deepEqual(report.errors, []); assert.deepEqual(report.jsonRequests, []);
    report.result = 'passed';
  } catch (error) { report.result = 'failed'; report.failure = error.stack; throw error; }
  finally { fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify(report, null, 2)); await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
