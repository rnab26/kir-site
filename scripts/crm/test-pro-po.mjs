// Permanent check of the supplier purchase orders in /pro/ (src/assets/js/pro.js), in a real browser, on the built site:
//   powershell -ExecutionPolicy Bypass -File build.ps1 -SiteUrl http://localhost:8765
//   node scripts/crm/test-pro-po.mjs      -> "ok (n checks)" or the failures (exit code 1)
// Same harness as test-pro-pay.mjs: pages from _site/, a stand-in shop database in the browser (staff signed in), no real data.
// Case reported by Raphael (29/12/2026), kept here:
//   "j'ai arrete d'envoyer les commandes fournisseurs avec le prix (ils font parfois des reductions) ; mais si je veux, je peux l'afficher"
//   -> a purchase order goes WITHOUT our purchase prices unless "show my prices" is ticked (remembered, off by default);
//   "plusieurs clients passent a des heures differentes, chacun sa petite commande ; plutot que plein de bons, un seul bouton ?"
//   -> one "combined order" button per supplier: every order still "to send" in ONE order, the same products added up, with the
//      photo of each model ("qu'on sache qu'ils prennent bien les bons modeles"); the orders it holds go to "sent" together,
//      a direct delivery to a customer stays apart (other address); "all received" / "see again" / "back to to-send" per combined order.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, extname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = join(root, '_site');
if (!existsSync(join(site, 'pro', 'index.html'))) { console.error('FAIL: build the site first (build.ps1)'); process.exit(1); }
const pw = process.env.PLAYWRIGHT ? await import(pathToFileURL(join(process.env.PLAYWRIGHT, 'index.mjs')).href) : await import('playwright');
const browsers = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].filter(Boolean);
const exe = browsers.find((b) => existsSync(b));
const ORIGIN = process.env.ORIGIN || 'http://pro.test';   // ORIGIN=https://hipui-israel.com replays it on the live site
const LIVE = !!process.env.ORIGIN;
const SHOTS = process.env.SHOTS || '';   // SHOTS=<folder>: also save screenshots of each screen
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

// three accepted quotes of the day for supplier S1: A (5 slats + 1 mirror), B (3 slats), C (2 slats, direct delivery to the customer)
const FAKE_DB = `(function () {
  var t = '2026-12-29T09:00:00.000Z', IMG = '15fSxx__UAilcChvziov6lCTk38i9x99D', db;
  function q(id, cl, items, po) { return { id: id, status: 'confirmed', source: 'pro', total: 100, updated_at: t, data: { id: id, date: t, lang: 'he', ht: true, status: 'confirmed', client_id: cl, items: items,
    c: { name: 'Client ' + cl, phone: '0501234567', email: '', city: 'Netanya', address: 'Herzl 1', delivery: 'delivery', notes: '' }, disc: { v: 0, pct: false }, deliv: 0, po: po || {}, payments: [], saved: true } }; }
  function slat(n) { return { id: 'test-slat', q: n, p: 39, r: '108 16015', s: '16/2.90', img: IMG, nm: { he: 'slat' }, cst: 20 }; }
  function cl(id) { return { id: id, updated_at: t, data: { id: id, name: 'Client ' + id, phone: '0501234567', email: '', city: '', address: '', notes: '', tasks: [], created: t, updated: t } }; }
  try { db = JSON.parse(localStorage.getItem('fakedb')); } catch (e) { }
  if (!db) db = { orders: [
      q('HI-261229-AAAA', 'CL-A', [slat(5), { id: 'test-led', q: 1, p: 300, r: 'LED-10', s: '60x80', img: IMG, nm: { he: 'mirror' }, cst: 152 }]),
      q('HI-261229-BBBB', 'CL-B', [slat(3)]),
      q('HI-261229-CCCC', 'CL-C', [slat(2)], { S1: { st: 'todo', direct: true } })],
    clients: [cl('CL-A'), cl('CL-B'), cl('CL-C')], docs: [] };
  function keep() { localStorage.setItem('fakedb', JSON.stringify(db)); } keep();
  function now() { return new Date().toISOString(); }
  var R = {
    boutique_bootstrap: function () { return { staff: true, me: { email: 'test' }, suppliers: [{ code: 'S1', name: 'Supplier one', wa: '972500000000' }], agent: null }; },
    boutique_orders: function () { return db.orders; }, boutique_clients: function () { return db.clients; }, boutique_docs: function () { return []; }, boutique_costs: function () { return []; },
    boutique_order_save: function (a) { var u = now(); db.orders = db.orders.filter(function (o) { return o.id !== a.p.id; }); db.orders.unshift({ id: a.p.id, status: a.p.status, source: a.p.source || 'pro', total: a.p.total || 0, updated_at: u, data: a.p }); keep(); return { updated_at: u }; },
    boutique_client_save: function (a) { var u = now(); db.clients = db.clients.filter(function (c) { return c.id !== a.p.id; }); db.clients.unshift({ id: a.p.id, updated_at: u, data: a.p }); keep(); return { updated_at: u }; }
  };
  window.KIRdb = { session: function () { return { email: 'test', access_token: 'x' }; }, login: function () { }, logout: function () { },
    rpc: function (name, args) { return new Promise(function (res, rej) { setTimeout(function () { try { if (!R[name]) throw new Error('no rpc ' + name); res(JSON.parse(JSON.stringify(R[name](args || {})))); } catch (e) { rej(e); } }, 60); }); },
    upload: function () { return Promise.reject(new Error('no')); }, submitRequest: function () { return Promise.resolve(true); } };
})();`;

const fails = []; let n = 0;
function ok(c, what) { n++; if (!c) fails.push(what); }
const b = await pw.chromium.launch(exe ? { executablePath: exe, headless: true } : { headless: true });
async function run(lang, w, h) {
  const tag = `${lang} ${w}px: `;
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (/\/shopdb\.js$/.test(u.pathname)) return route.fulfill({ contentType: 'application/javascript', body: FAKE_DB });
    if (LIVE) return /hipui-israel\.com$/.test(u.host) ? route.continue() : route.abort();
    if (u.origin !== ORIGIN && !/localhost|127\.0\.0\.1/.test(u.host)) return route.abort();
    let f = join(site, decodeURIComponent(u.pathname)); if (u.pathname.endsWith('/')) f = join(f, 'index.html');
    if (!existsSync(f)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
  });
  // WhatsApp links and the phone share sheet are recorded instead of opened
  await ctx.addInitScript(() => {
    window.__wa = []; window.open = (u) => { window.__wa.push(String(u)); return null; };
    window.__shared = []; navigator.canShare = () => true; navigator.share = (d) => { window.__shared.push((d.files || []).map((f) => ({ name: f.name, size: f.size, type: f.type }))); return Promise.resolve(); };
  });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(ORIGIN + (lang === 'he' ? '' : '/' + lang) + '/pro/');
  await p.waitForSelector('[role="tab"]');
  const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('fakedb')));
  const po = async () => { const d = await db(), m = {}; d.orders.forEach((o) => { m[o.id.slice(-4)] = (o.data.po || {}).S1 || {}; }); return m; };
  const lastWa = () => p.evaluate(() => decodeURIComponent((window.__wa[window.__wa.length - 1] || '').split('text=')[1] || ''));
  const shot = (name) => SHOTS ? p.screenshot({ path: join(SHOTS, `${lang}-${w}-${name}.png`), fullPage: name !== 'modal' }) : null;
  const icons = () => p.evaluate(() => [...document.querySelectorAll('svg.pi use')].filter((x) => !document.getElementById(x.getAttribute('href').slice(1))).length);
  const over = () => p.evaluate(() => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll('.pro *, .pro-modal *')].filter((e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || (r.left > -1 && r.right < vw + 1)) return false; for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowX; if (o !== 'visible') return false; } return true; }).length; });
  await p.click('[data-tab="fourn"]');
  await p.waitForSelector('[data-batch]', { timeout: 8000 }).catch(() => { });

  // the price switch: there, off by default
  ok(await p.locator('[data-poprice]').count() === 1 && !(await p.isChecked('[data-poprice]')), tag + 'purchase prices off by default, one switch');
  ok(/\b2\b/.test(await p.innerText('[data-batch]')), tag + 'combined order counts 2 orders (the direct delivery stays apart)');
  ok(await over() === 0 && await icons() === 0, tag + 'suppliers tab fits the screen, no icon missing');
  await shot('1-fourn');

  // the combined order
  await p.click('[data-batch]'); await p.waitForSelector('.pro-modal .qdoc');
  const rows = () => p.locator('.pro-modal .qdoc tbody tr');
  ok(await rows().count() === 2, tag + 'same products added up: 2 lines for 3 product lines');
  ok((await p.locator('.pro-modal .qdoc tbody tr').first().locator('.c-q').innerText()).trim() === '8', tag + 'slats 5 + 3 = 8');
  ok(await p.locator('.pro-modal .qdoc tbody img').count() === 2, tag + 'the photo of each model is on the order');
  ok(await p.locator('.pro-modal .qdoc th.c-u').count() === 0, tag + 'no price column by default');
  ok(!(await p.innerText('.pro-modal .qdoc')).includes('HI-261229-AAAA'), tag + 'no customer reference on the combined order');
  ok(await p.locator('.pro-modal .note', { hasText: /1/ }).count() >= 1, tag + 'the direct delivery left apart is said');
  ok(await over() === 0, tag + 'the combined order window fits the screen');
  await p.waitForTimeout(600); await shot('modal');
  await p.check('.pro-modal [data-poprice]'); await p.waitForTimeout(200);
  ok(await p.locator('.pro-modal .qdoc th.c-u').count() === 1, tag + 'ticking "show my prices" adds them');
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('kir-pro-cfg-v1')).poPrice === true), tag + 'the choice is remembered');
  await p.uncheck('.pro-modal [data-poprice]'); await p.waitForTimeout(200);
  await p.click('.pro-modal [data-bwa]'); await p.waitForTimeout(500);
  let txt = await lastWa();
  ok(/\b8\b/.test(txt) && !txt.includes('₪') && !txt.includes('AAAA'), tag + 'WhatsApp text: added-up quantities, no price, no customer reference');
  let s = await po();
  ok(s.AAAA.st === 'sent' && s.BBBB.st === 'sent' && s.AAAA.batch && s.AAAA.batch === s.BBBB.batch, tag + 'both orders sent together under one number');
  ok(s.CCCC.st === 'todo' && !s.CCCC.batch, tag + 'the direct delivery is not in the combined order');
  await p.click('.pro-modal [data-mclose]'); await p.waitForTimeout(300);

  // a single order without prices: the direct delivery C, with its address
  await p.locator('[data-fo^="HI-261229-CCCC"] [data-psend]').click(); await p.waitForTimeout(300);
  txt = await lastWa();
  ok(txt.includes('Herzl') && !txt.includes('₪'), tag + 'a single order goes without prices, the direct delivery with its address');

  // sent: grouped, see again, back to "to send", send again as a picture, all received
  ok(await p.locator('[data-batch-id]').count() === 1 && await p.locator('[data-batch]').count() === 0, tag + 'the combined order shows once under "sent", nothing left to send');
  ok(await over() === 0 && await icons() === 0, tag + 'sent section fits the screen');
  await shot('3-sent');
  await p.click('[data-bsee]'); await p.waitForSelector('.pro-modal .qdoc');
  ok(await rows().count() === 2 && await p.locator('.pro-modal [data-bstate]:not([hidden])').count() === 1, tag + 'see again: same order, says it already left');
  await p.click('.pro-modal [data-mclose]'); await p.waitForTimeout(200);
  await p.click('[data-bundo]'); await p.waitForTimeout(400);
  s = await po();
  ok(s.AAAA.st === 'todo' && s.BBBB.st === 'todo' && !s.AAAA.batch, tag + 'back to "to send" undoes it');
  await p.click('[data-batch]'); await p.waitForSelector('.pro-modal [data-act="share"]');
  for (let i = 0; i < 20 && !(await p.evaluate(() => window.__shared.length)); i++) { await p.click('.pro-modal [data-act="share"]'); await p.waitForTimeout(700); }   // the first tap may only prepare the picture
  const sh = await p.evaluate(() => window.__shared[0] || []);
  ok(sh.length === 1 && /^commande-groupee-.*\.jpg$/.test(sh[0].name) && sh[0].type === 'image/jpeg' && sh[0].size > 20000, tag + 'the order picture (with the photos) goes to the share sheet ' + JSON.stringify(sh));
  await p.waitForTimeout(400); s = await po();
  ok(s.AAAA.st === 'sent' && s.BBBB.st === 'sent' && s.AAAA.batch === s.BBBB.batch, tag + 'sending the picture marks the orders sent');
  await p.click('.pro-modal [data-mclose]'); await p.waitForTimeout(200);
  await p.click('[data-brecv]'); await p.waitForTimeout(400);
  s = await po();
  ok(s.AAAA.st === 'received' && s.BBBB.st === 'received', tag + '"all received" marks every order of it');
  ok(errs.length === 0, tag + 'no page error ' + JSON.stringify(errs));
  await ctx.close();
}
try {
  await run('he', 834, 1200);
  await run('he', 384, 700);
  await run('fr', 384, 700);
  await run('en', 360, 740);
} finally { await b.close(); }
if (fails.length) { console.error('FAIL (' + fails.length + '/' + n + '):\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('ok (' + n + ' checks)');
