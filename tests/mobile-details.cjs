/* Regression for the mobile-only country-card handle. Uses test-only Playwright. */
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
let playwright;
try { playwright = require(process.env.DASHBOARD_PLAYWRIGHT || 'playwright'); }
catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const url = pathToFileURL(path.resolve(__dirname, '../map.html')).href;

(async () => {
  const browser = await playwright.chromium.launch({ channel:process.env.DASHBOARD_BROWSER === 'chromium' ? undefined : process.env.DASHBOARD_BROWSER || 'msedge', headless:true });
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  async function ready(query = '?country=SWE#country-details') {
    await page.goto(url + query);
    await page.waitForFunction(() => document.body.dataset.globeState === 'ready');
  }
  async function choose(id) { await page.locator('#map-search').fill(id); await page.locator('#map-search').press('Enter'); }
  try {
    await ready();
    const handle = page.getByRole('button', { name:'Close country details', exact:true });
    assert(await handle.isVisible());
    assert((await handle.boundingBox()).height >= 44);
    await handle.click();
    assert(await page.locator('#country-details').isHidden());
    assert.equal(await page.evaluate(() => document.activeElement.id), 'interactive-globe');
    assert.equal(new URL(page.url()).hash, '#globe-host');
    await page.reload(); await page.waitForFunction(() => document.body.dataset.globeState === 'ready');
    assert(await page.locator('#country-details').isHidden());
    await choose('FIN');
    assert(await page.locator('#country-details').isVisible());
    assert.equal(await page.locator('#country-title').textContent(), 'Finland');
    await handle.focus(); await page.keyboard.press('Enter');
    assert(await page.locator('#country-details').isHidden());
    await choose('NZL');
    await page.goBack(); assert(await page.locator('#country-details').isHidden());
    await page.goForward(); assert(await page.locator('#country-details').isVisible());
    assert.equal(await page.locator('#country-title').textContent(), 'New Zealand');
    await page.keyboard.press('Escape'); assert(await page.locator('#country-details').isHidden());
    await page.setViewportSize({ width:1440, height:900 });
    await page.waitForFunction(() => !document.querySelector('#country-details').hidden);
    assert(await handle.isHidden());
    await page.setViewportSize({ width:768, height:900 }); assert(await handle.isHidden());
    await page.setViewportSize({ width:390, height:844 });
    await page.waitForFunction(() => document.querySelector('#country-details').hidden);
    await choose('SWE');
    const cdp = await context.newCDPSession(page);
    async function swipe(dy) {
      await handle.scrollIntoViewIfNeeded();
      const r = await handle.boundingBox();
      const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
      await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x, y }] });
      for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x, y:y + dy * i / 5 }] });
      await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
    }
    await swipe(-60); assert(await page.locator('#country-details').isVisible(), 'An upward swipe must not dismiss the card');
    await swipe(70); assert(await page.locator('#country-details').isHidden(), 'A downward handle swipe dismisses the card');
    await ready('?country=unknown');
    await page.setViewportSize({ width:1440, height:900 });
    assert(await page.locator('#country-details').isHidden()); assert(await page.locator('#country-not-found').isVisible());
    assert.deepEqual(errors, []);
    console.log('PASS: mobile tap, keyboard, swipe, reopen, history, resize and desktop/tablet handle visibility.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
