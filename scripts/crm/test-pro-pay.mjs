// Permanent check of the customer payment in /pro/ (src/assets/js/pro.js), in a real browser, on the built site:
//   powershell -ExecutionPolicy Bypass -File build.ps1 -SiteUrl http://localhost:8765
//   node scripts/crm/test-pro-pay.mjs      -> "ok (n checks)" or the failures (exit code 1)
// Needs Playwright (env PLAYWRIGHT = path of a playwright package if it is not installed here) and a Chromium browser
// (env BROWSER = its path; by default Edge or Chrome of Windows). Nothing to serve: pages come from _site/, and the shop
// database is a stand-in kept in the browser (a staff account signed in), so no real data is read or written.
// Case reported by Raphael (28/12/2026), kept here: "je n'arrive pas a completer le paiement des clients : un client m'a paye
// par virement, je ne vois pas ou mettre que c'est paye, par virement, avec la preuve en piece jointe ; trop complexe".
//   - a quote opened in a customer file fits a tablet (834 px) and phones (384 / 360 px): nothing past the edge
//     (the product table needed 780 px and slid off the left side);
//   - one "record a payment" button at the top of the quote; the window offers the balance, bank transfer, the date,
//     a proof (photo / PDF) that becomes a document of the quote (never read as a paper quote), a note;
//   - the payment and its proof are saved in the shop database right away; the quote says paid;
//   - edit keeps the proof, delete asks first and removes the proof too; cost / VAT / margin details are folded.
// Case of 29/12/2026, kept here too: "illustrer avec des petits logos […] modification, supprimer, dupliquer, entrée, sortie, à mettre de
// côté, TVA […] les résumés, c'est trop embrouillant": every action has its pictogram (none missing), the dashboard summary is three
// titled groups with one icon per figure, and a quote line says its balance once.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, extname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = join(root, '_site');
if (!existsSync(join(site, 'pro', 'index.html'))) { console.error('FAIL: build the site first (build.ps1)'); process.exit(1); }
const pw = process.env.PLAYWRIGHT ? await import(pathToFileURL(join(process.env.PLAYWRIGHT, 'index.mjs')).href) : await import('playwright');
const browsers = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].filter(Boolean);
const exe = browsers.find((b) => existsSync(b));
const ORIGIN = 'http://pro.test';
const proof = join(root, 'src', 'assets', 'img', 'thumb', '15fSxx__UAilcChvziov6lCTk38i9x99D.jpg');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

// stand-in for shopdb.js: a test quote of 18/12 (13 slats at 39 before VAT = 598.26 with VAT), unpaid
const FAKE_DB = `(function () {
  var t = '2026-12-18T10:00:00.000Z', db;
  try { db = JSON.parse(localStorage.getItem('fakedb')); } catch (e) { }
  if (!db) db = { orders: [{ id: 'HI-261218-TEST', status: 'confirmed', source: 'pro', total: 598.26, updated_at: t, data: { id: 'HI-261218-TEST', date: t, lang: 'he', ht: true, status: 'confirmed', client_id: 'CL-TEST0001',
      items: [{ id: 'slat-108-16015', q: 13, p: 39, r: '108 16015', s: '16/2.90', img: '15fSxx__UAilcChvziov6lCTk38i9x99D', nm: { he: 'slat' }, cst: 20 }],
      c: { name: 'Client test', phone: '0501234567', email: '', city: 'Tel Aviv', address: '', delivery: 'pickup', notes: '' }, disc: { v: 0, pct: false }, deliv: 0, po: {}, payments: [], saved: true } }],
    clients: [{ id: 'CL-TEST0001', updated_at: t, data: { id: 'CL-TEST0001', name: 'Client test', phone: '0501234567', email: '', city: 'Tel Aviv', address: '', notes: '', tasks: [], created: t, updated: t } }], docs: [] };
  function keep() { localStorage.setItem('fakedb', JSON.stringify(db)); } keep();
  function now() { return new Date().toISOString(); }
  var R = {
    boutique_bootstrap: function () { return { staff: true, me: { email: 'test' }, suppliers: [{ code: 'S1', name: 'S1' }], agent: null }; },
    boutique_orders: function () { return db.orders; }, boutique_clients: function () { return db.clients; },
    boutique_docs: function () { return db.docs.map(function (d) { var x = Object.assign({}, d); delete x.b64; return x; }); },
    boutique_costs: function () { return [{ img: '15fSxx__UAilcChvziov6lCTk38i9x99D', h: 20, n: 'x' }]; },
    boutique_order_save: function (a) { var u = now(); db.orders = db.orders.filter(function (o) { return o.id !== a.p.id; }); db.orders.unshift({ id: a.p.id, status: a.p.status, source: a.p.source || 'pro', total: a.p.total || 0, updated_at: u, data: a.p }); keep(); return { updated_at: u }; },
    boutique_client_save: function (a) { var u = now(); db.clients = db.clients.filter(function (c) { return c.id !== a.p.id; }); db.clients.unshift({ id: a.p.id, updated_at: u, data: a.p }); keep(); return { updated_at: u }; },
    boutique_doc_add: function (a) { var p = a.p; if (!/^DOC-[0-9A-Z]{10}$/.test(p.id) || ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].indexOf(p.mime) < 0 || !p.b64) throw new Error('bad doc');
      db.docs.unshift({ id: p.id, order_id: p.order_id || null, client_id: p.client_id || null, name: p.name, mime: p.mime, size: p.b64.length, note: p.note || '', ai_state: p.analyze ? 'pending' : 'none', ai_note: '', created_at: now(), updated_at: now(), b64: p.b64 }); keep(); return { id: p.id, size: p.b64.length }; },
    boutique_doc_get: function (a) { var d = db.docs.filter(function (x) { return x.id === a.p_id; })[0]; return d ? { id: d.id, name: d.name, mime: d.mime, b64: d.b64 } : null; },
    boutique_doc_delete: function (a) { db.docs = db.docs.filter(function (d) { return d.id !== a.p_id; }); keep(); return true; }
  };
  window.KIRdb = { session: function () { return { email: 'test', access_token: 'x' }; }, login: function () { }, logout: function () { },
    rpc: function (name, args) { return new Promise(function (res, rej) { setTimeout(function () { try { if (!R[name]) throw new Error('no rpc ' + name); res(JSON.parse(JSON.stringify(R[name](args || {})))); } catch (e) { rej(e); } }, 60); }); },
    upload: function () { return Promise.reject(new Error('no')); }, submitRequest: function () { return Promise.resolve(true); } };
})();`;

const fails = []; let n = 0;
function ok(c, what) { n++; if (!c) fails.push(what); }
const b = await pw.chromium.launch(exe ? { executablePath: exe, headless: true } : { headless: true });
async function run(lang, w, h, full) {
  const tag = `${lang} ${w}px: `;
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (/\/shopdb\.js$/.test(u.pathname)) return route.fulfill({ contentType: 'application/javascript', body: FAKE_DB });
    if (u.origin !== ORIGIN && !/localhost|127\.0\.0\.1/.test(u.host)) return route.abort();   // fonts, live prices: not needed
    let f = join(site, decodeURIComponent(u.pathname)); if (u.pathname.endsWith('/')) f = join(f, 'index.html');
    if (!existsSync(f)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
  });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(ORIGIN + (lang === 'he' ? '' : '/' + lang) + '/pro/');
  await p.waitForSelector('[role="tab"]');
  const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('fakedb')));
  const icons = () => p.evaluate(() => { const u = [...document.querySelectorAll('svg.pi use')]; return { n: u.length, broken: u.filter((x) => !document.getElementById(x.getAttribute('href').slice(1))).length }; });
  const over = () => p.evaluate(() => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll('.pro *')].filter((e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || (r.left > -1 && r.right < vw + 1)) return false; for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowX; if (o !== 'visible') return false; } return true; }).length; });
  await p.waitForSelector('.pro-dash');
  await p.waitForFunction(() => document.querySelectorAll('.pro-dash .pro-sumg').length === 3, null, { timeout: 8000 }).catch(() => { });   // margin and VAT once the staff data is in
  let ic = await icons();
  ok(ic.n > 10 && ic.broken === 0, tag + 'icons drawn, none missing ' + JSON.stringify(ic));
  ok(await p.locator('.pro-dash .pro-sumg').count() === 3 && await p.locator('.pro-dash .pro-kpi-i svg.pi').count() === 9, tag + 'dashboard summary: 3 groups, one icon per figure');
  ok(await over() === 0, tag + 'the dashboard fits the screen');
  await p.click('[role="tab"]:nth-of-type(2)'); await p.waitForTimeout(300);
  await p.locator('button', { hasText: /18[./]12[./]2026/ }).first().click(); await p.waitForTimeout(300);
  const tg = p.locator('[data-qtoggle]').first(); if ((await tg.getAttribute('aria-expanded')) !== 'true') await tg.click();
  await p.waitForSelector('[data-ip="pay"] [data-padd]');
  ok(await over() === 0, tag + 'the open quote fits the screen');
  ok(await p.locator('[data-calcmore]').evaluate((e) => !e.open), tag + 'cost / VAT / margin details folded');
  ok(await p.locator('[data-iq-view] svg.pi, [data-iq-full] svg.pi, [data-iq-dup] svg.pi, [data-iq-del] svg.pi, [data-ip="pay"] [data-padd] svg.pi').count() === 5, tag + 'view / edit / duplicate / delete / pay buttons have their icon');
  await p.click('[data-ip="pay"] [data-padd]');
  ok(await p.inputValue('.pro-modal input[name="amount"]') === '598.26', tag + 'the window offers the balance');
  ok(await p.isChecked('.pro-modal input[value="transfer"]'), tag + 'bank transfer chosen by default');
  ok(await p.locator('.pro-modal .pro-pm svg.pi').count() === 6, tag + 'each payment method has its icon');
  await p.setInputFiles('.pro-modal [data-pfile]', proof);
  await p.waitForSelector('.pro-modal [data-prm]');
  ok(await over() === 0, tag + 'the payment window fits the screen');
  await p.click('.pro-modal [data-psave]'); await p.waitForSelector('.pro-modal', { state: 'detached' }); await p.waitForTimeout(400);
  let d = await db(), pay = d.orders[0].data.payments;
  ok(pay.length === 1 && pay[0].amount === 598.26 && pay[0].method === 'transfer' && /^DOC-/.test(pay[0].doc || ''), tag + 'payment saved with its proof');
  ok(d.docs.length === 1 && d.docs[0].order_id === 'HI-261218-TEST' && d.docs[0].ai_state === 'none', tag + 'proof stored as a document of the quote, not sent to Claude');
  ok(await p.locator('.pro-qhead .pay-full').count() === 1 && await p.locator('[data-ip="pay"] .pro-payok').count() === 1, tag + 'the quote says paid');
  await p.click('[data-ip="pay"] [data-pdoc]'); await p.waitForSelector('.pro-modal [data-dv] img');
  ok(await p.locator('.pro-modal [data-dreread]').count() === 0, tag + 'the proof opens, without "read by Claude"');
  await p.click('.pro-modal [data-mclose]');
  await p.click('[data-ip="pay"] [data-pedit]'); await p.waitForSelector('.pro-modal [data-pview]');
  await p.fill('.pro-modal input[name="amount"]', '300'); await p.click('.pro-modal input[value="cash"]', { force: true });
  await p.click('.pro-modal [data-psave]'); await p.waitForSelector('.pro-modal', { state: 'detached' }); await p.waitForTimeout(400);
  d = await db(); pay = d.orders[0].data.payments;
  ok(pay.length === 1 && pay[0].amount === 300 && pay[0].method === 'cash' && pay[0].doc === d.docs[0].id, tag + 'edit keeps the proof');
  ok(await p.locator('[data-ip="pay"] .pro-paybtn').count() === 1, tag + 'a balance left brings the button back');
  ok((await p.innerText('.pro-qhead')).split(/298[.,]26/).length === 2, tag + 'the quote line says its balance once');
  ic = await icons(); ok(ic.broken === 0, tag + 'no icon missing in the customer file');
  await p.click('[data-ip="pay"] [data-padd]'); await p.fill('.pro-modal input[name="amount"]', '0'); await p.click('.pro-modal [data-psave]');
  ok((await p.innerText('.pro-modal [data-pmsg]')).trim().length > 0, tag + 'an empty amount is refused with a message');
  await p.click('.pro-modal [data-mclose]');
  await p.click('[data-ip="pay"] [data-pdel]'); await p.waitForTimeout(500);
  d = await db();
  ok(d.orders[0].data.payments.length === 0 && d.docs.length === 0, tag + 'delete removes the payment and its proof');
  if (full) {
    await p.click('[data-iq-full]'); await p.waitForSelector('[data-qpaid]');
    await p.click('[data-qpaid]'); await p.waitForSelector('.pro-modal [data-pform]');
    await p.click('.pro-modal input[value="bit"]', { force: true }); await p.click('.pro-modal [data-psave]');
    await p.waitForSelector('.pro-modal', { state: 'detached' }); await p.waitForTimeout(400);
    d = await db();
    ok(d.orders[0].data.payments.length === 1 && d.orders[0].data.payments[0].method === 'bit', tag + 'the full editor records a payment through the same window');
    ok(await over() === 0, tag + 'the full editor fits the screen');
    await p.click('[data-step="pay"]'); await p.waitForTimeout(300);
    ok(await p.locator('[data-padd]:visible, [data-qpaid]:visible').count() === 1, tag + 'one payment button on the payments step');
  }
  ok(errs.length === 0, tag + 'no page error ' + JSON.stringify(errs));
  await ctx.close();
}
try {
  await run('he', 834, 1200, true);
  await run('he', 384, 700, true);
  await run('fr', 384, 700, false);
  await run('en', 360, 740, false);
  await run('he', 1366, 900, true);
} catch (e) { fails.push('run stopped: ' + e.message); }
await b.close();
if (fails.length) { fails.forEach((f) => console.error('FAIL: ' + f)); process.exit(1); }
console.log('ok (' + n + ' checks)');
