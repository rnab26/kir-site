// Permanent check of the wall studio, option B "tout sur la photo" (Raphael 30/12/2026, PR #65), in he / fr / en on a short
// phone (384x700) and a narrow one (360x640): the panel shows the wall's finish, round swatches, width and height, the price
// and "My quote"; a swatch lays a model; a new width changes the total; the menu (...) opens and holds the tools; "My quote"
// fills the cart; the composer opens from the menu. No page error.
// Usage (after build.ps1 -SiteUrl http://localhost:8765 and scripts/serve.ps1):
//   $env:PLAYWRIGHT='C:/Users/Raphael/claude-taches/Gestion-Airbnb-Booking/node_modules/playwright'; node scripts/test-studio-b.mjs
//   on the live site: $env:ORIGIN='https://hipui-israel.com'; node scripts/test-studio-b.mjs
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ORIGIN = process.env.ORIGIN || 'http://localhost:8765';
let ok = 0, bad = 0;
const check = (c, what) => { if (c) ok++; else { bad++; console.log('FAIL', what); } };
const b = await chromium.launch({ channel: process.env.CHANNEL || 'msedge', headless: true });
for (const lang of ['', 'fr/', 'en/']) for (const [w, h] of [[384, 700], [360, 640]]) {
  const tag = (lang || 'he/') + w + 'x' + h;
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(ORIGIN + '/' + lang + 'experience/#walls', { waitUntil: 'load' });
  await p.waitForSelector('#ed:not([hidden]) .ed-sw', { timeout: 30000 });
  await p.waitForTimeout(1500);
  const q = (s) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; }, s);
  check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), tag + ' no sideways scroll');
  check((await q('.ed-fin-t b')) && (await p.locator('.ed-sw').count()) >= 3, tag + ' finish + swatches');
  check(await p.locator('#edMeasW').isVisible() && await p.locator('#edMeasH').isVisible(), tag + ' width and height in view');
  const panelTop = await p.evaluate(() => document.querySelector('#edPanel').getBoundingClientRect().top);
  check(panelTop > h * 0.38, tag + ' photo keeps the top of the screen (panel at ' + Math.round(panelTop) + 'px)');
  const t0 = await q('#edTotal');
  await p.locator('.ed-sw[data-ed-sw]').first().click(); await p.waitForTimeout(600);
  check((await p.locator('.ed-sw[aria-pressed="true"]').count()) === 1, tag + ' swatch lays the model');
  await p.evaluate(() => { const i = document.querySelector('#edMeasW'); i.value = '9.5'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  check((await q('#edTotal')) !== t0, tag + ' new width changes the total');
  await p.click('#edMenuBtn');
  check(await p.locator('#edMenu').isVisible() && await p.locator('#edCompBtn').isVisible() && await p.locator('#edTools [data-ed-share]').isVisible(), tag + ' menu holds the tools');
  await p.click('#edMenuBtn');
  check(await p.locator('#edMenu').isHidden(), tag + ' menu closes');
  await p.click('#edCart'); await p.waitForTimeout(300);
  check(await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('kir-list-v1') || '{}')).length > 0), tag + ' my quote fills the cart');
  await p.click('#edMenuBtn'); await p.click('#edCompBtn'); await p.waitForTimeout(800);
  check(await p.locator('#cp').isVisible(), tag + ' composer opens from the menu');
  check(!errs.length, tag + ' no page error ' + errs.join(' | '));
  await p.close();
}
await b.close();
console.log(ok + ' ok, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
