// Permanent check of the supplier accounts in /pro/ (onglet Fournisseurs > Comptes, src/assets/js/pro.js), in a real browser, on the built site:
//   powershell -ExecutionPolicy Bypass -File build.ps1 -SiteUrl http://localhost:8765
//   node scripts/crm/test-pro-acct.mjs      -> "ok (n checks)" or the failures (exit code 1)
// Same harness as test-pro-pay.mjs: pages from _site/, a stand-in shop database in the browser (staff signed in), no real data.
// ORIGIN=https://hipui-israel.com replays it on the live site (only the database is simulated). SHOTS=<folder> saves screenshots.
// Case reported by Raphael (29/12/2026), kept here: "inserer la facture du fournisseur, noter si elle est payee ou pas, comment
// j'ai paye (virement, especes) avec la preuve ; payer en plusieurs fois (je dois 10 000, j'en paie 5 000) ; un total par
// fournisseur, ce qui me reste a payer ; ce que je dois recevoir des commandes ouvertes ; quadrille, a la Excel, tout carre".
//   - one grid row per supplier: to receive (open orders), invoiced, paid, left to pay, with a total row;
//   - a supplier sheet: an invoice (file, number, before VAT -> VAT and with VAT worked out, the orders it covers),
//     paid in two goes (cash then bank transfer, each with its proof): unpaid -> partly paid -> paid;
//   - edit a payment (too much = an advance), delete with a question first, the file / proof goes with it;
//   - the invoice shows in the customer file, on the quote's supplier line.
// And "idealement que ca analyse les factures" : a photo of an invoice with "Claude reads it" waits for the PC reader (simulated
// here: the database is changed as boutique_agent_bill does), the amounts read come back "to check", saving clears it.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, extname } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const site = join(root, '_site');
const ORIGIN = process.env.ORIGIN || 'http://pro.test';
const LIVE = !!process.env.ORIGIN;
const SHOTS = process.env.SHOTS || '';
if (!LIVE && !existsSync(join(site, 'pro', 'index.html'))) { console.error('FAIL: build the site first (build.ps1)'); process.exit(1); }
const pw = process.env.PLAYWRIGHT ? await import(pathToFileURL(join(process.env.PLAYWRIGHT, 'index.mjs')).href) : await import('playwright');
const browsers = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].filter(Boolean);
const exe = browsers.find((b) => existsSync(b));
const proof = join(root, 'src', 'assets', 'img', 'thumb', '15fSxx__UAilcChvziov6lCTk38i9x99D.jpg');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

// supplier S1: two orders sent (A: 5 slats, B: 3 slats), one received (C: 2 slats)
const FAKE_DB = `(function () {
  var t = '2026-12-29T09:00:00.000Z', IMG = '15fSxx__UAilcChvziov6lCTk38i9x99D', db;
  function q(id, cl, n, st) { return { id: id, status: 'confirmed', source: 'pro', total: 100, updated_at: t, data: { id: id, date: t, lang: 'he', ht: true, status: 'confirmed', client_id: cl,
    items: [{ id: 'test-slat', q: n, p: 39, r: '108 16015', s: '16/2.90', img: IMG, nm: { he: 'slat' }, cst: 20 }],
    c: { name: 'Client ' + cl, phone: '0501234567', email: '', city: '', address: '', delivery: 'pickup', notes: '' }, disc: { v: 0, pct: false }, deliv: 0, po: { S1: { st: st, direct: false } }, payments: [], saved: true } }; }
  function cl(id) { return { id: id, updated_at: t, data: { id: id, name: 'Client ' + id, phone: '0501234567', email: '', city: '', address: '', notes: '', tasks: [], created: t, updated: t } }; }
  try { db = JSON.parse(localStorage.getItem('fakedb')); } catch (e) { }
  if (!db) db = { orders: [q('HI-261229-AAAA', 'CL-A', 5, 'sent'), q('HI-261229-BBBB', 'CL-B', 3, 'sent'), q('HI-261229-CCCC', 'CL-C', 2, 'received')],
    clients: [cl('CL-A'), cl('CL-B'), cl('CL-C')], docs: [], ledger: [] };
  function keep() { localStorage.setItem('fakedb', JSON.stringify(db)); } keep();
  function now() { return new Date().toISOString(); }
  var R = {
    boutique_bootstrap: function () { return { staff: true, me: { email: 'test' }, suppliers: [{ code: 'S1', name: 'Supplier one', wa: '972500000000' }], agent: { last_seen: now(), n: 1 } }; },
    boutique_orders: function () { return db.orders; }, boutique_clients: function () { return db.clients; }, boutique_costs: function () { return []; },
    boutique_docs: function () { return db.docs.map(function (d) { var x = Object.assign({}, d); delete x.b64; return x; }); },
    boutique_order_save: function (a) { var u = now(); db.orders = db.orders.filter(function (o) { return o.id !== a.p.id; }); db.orders.unshift({ id: a.p.id, status: a.p.status, source: a.p.source || 'pro', total: a.p.total || 0, updated_at: u, data: a.p }); keep(); return { updated_at: u }; },
    boutique_client_save: function (a) { var u = now(); db.clients = db.clients.filter(function (c) { return c.id !== a.p.id; }); db.clients.unshift({ id: a.p.id, updated_at: u, data: a.p }); keep(); return { updated_at: u }; },
    boutique_doc_add: function (a) { var p = a.p; if (!/^DOC-[0-9A-Z]{10}$/.test(p.id) || ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].indexOf(p.mime) < 0 || !p.b64) throw new Error('bad doc');
      db.docs.unshift({ id: p.id, order_id: p.order_id || null, client_id: p.client_id || null, name: p.name, mime: p.mime, size: p.b64.length, note: p.note || '', ai_state: p.analyze ? 'pending' : 'none', ai_note: '', kind: p.kind === 'bill' ? 'bill' : 'quote', created_at: now(), updated_at: now(), b64: p.b64 }); keep(); return { id: p.id, size: p.b64.length }; },
    boutique_doc_get: function (a) { var d = db.docs.filter(function (x) { return x.id === a.p_id; })[0]; return d ? { id: d.id, name: d.name, mime: d.mime, b64: d.b64 } : null; },
    boutique_doc_delete: function (a) { db.docs = db.docs.filter(function (d) { return d.id !== a.p_id; }); keep(); return true; },
    boutique_ledger: function () { return db.ledger; },
    boutique_ledger_save: function (a) { var p = a.p; if (!/^(BIL|SPY)-[0-9A-Z]{10}$/.test(p.id) || (p.kind === 'bill') !== /^BIL-/.test(p.id)) throw new Error('bad_id');
      var u = now(); db.ledger = db.ledger.filter(function (x) { return x.id !== p.id; }); db.ledger.push({ id: p.id, kind: p.kind, sup: String(p.sup).toUpperCase(), data: p, updated_at: u }); keep(); return { id: p.id, updated_at: u }; },
    boutique_ledger_delete: function (a) { db.ledger = db.ledger.filter(function (x) { return x.id !== a.p_id; }); keep(); return true; }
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
    if (LIVE) return /hipui-israel\.com$/.test(u.host) ? route.continue() : route.abort();
    if (u.origin !== ORIGIN && !/localhost|127\.0\.0\.1/.test(u.host)) return route.abort();
    let f = join(site, decodeURIComponent(u.pathname)); if (u.pathname.endsWith('/')) f = join(f, 'index.html');
    if (!existsSync(f)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: TYPES[extname(f)] || 'application/octet-stream', body: readFileSync(f) });
  });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.goto(ORIGIN + (lang === 'he' ? '' : '/' + lang) + '/pro/');
  await p.waitForSelector('[role="tab"]');
  const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('fakedb')));
  const L = async () => (await db()).ledger.map((x) => x.data);
  const shot = (name) => SHOTS ? p.screenshot({ path: join(SHOTS, `${lang}-${w}-${name}.png`), fullPage: !/^m-/.test(name) }) : null;
  const icons = () => p.evaluate(() => [...document.querySelectorAll('svg.pi use')].filter((x) => !document.getElementById(x.getAttribute('href').slice(1))).length);
  const over = () => p.evaluate(() => { const vw = document.documentElement.clientWidth; return [...document.querySelectorAll('.pro *, .pro-modal *')].filter((e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || (r.left > -1 && r.right < vw + 1)) return false; for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowX; if (o !== 'visible') return false; } return true; }).length; });
  const gridScroll = () => p.evaluate(() => [...document.querySelectorAll('.pro-gridwrap')].filter((g) => g.scrollWidth > g.clientWidth + 1).length);
  const txt = (sel) => p.innerText(sel);
  const num = (s) => parseFloat(String(s).replace(/[^\d.,-]/g, '').replace(/,/g, ''));
  const closeModal = () => p.waitForSelector('.pro-modal', { state: 'detached', timeout: 8000 });

  await p.click('[data-tab="fourn"]');
  await p.waitForSelector('[data-fv="acct"]');
  ok(await p.locator('[data-fv]').count() === 2, tag + 'two views: orders and accounts');
  await p.click('[data-fv="acct"]'); await p.waitForSelector('[data-acsup="S1"] td b', { timeout: 8000 }).catch(() => { });   // the orders arrive after the first drawing
  ok(/\b2\b/.test(await txt('[data-acsup="S1"] td:nth-of-type(1)')), tag + 'grid: 2 orders to receive');
  ok(await over() === 0 && await gridScroll() === 0 && await icons() === 0, tag + 'accounts grid fits the screen, no icon missing');
  await shot('1-grid');
  await p.click('[data-acsup="S1"]'); await p.waitForSelector('[data-addbill]');
  ok(await p.locator('.pro-acct .note', { hasText: /3/ }).count() === 1, tag + '3 orders sent or received without an invoice');

  // an invoice: before VAT 1000 -> VAT 180, with VAT 1180; file; covers order A
  await p.click('[data-addbill]'); await p.waitForSelector('.pro-modal [data-bform]');
  await p.click('.pro-modal [data-bsave]');
  ok((await txt('.pro-modal [data-bmsg]')).trim().length > 0, tag + 'an invoice with no amount is refused with a message');
  await p.fill('.pro-modal input[name="no"]', 'F-1001');
  await p.fill('.pro-modal input[name="ht"]', '1000');
  ok(await p.inputValue('.pro-modal input[name="vat"]') === '180' && await p.inputValue('.pro-modal input[name="ttc"]') === '1180', tag + 'VAT and amount with VAT worked out');
  await p.setInputFiles('.pro-modal [data-pfile]', proof); await p.waitForSelector('.pro-modal [data-prm]');
  if (!(await p.locator('.pro-modal .pro-billorders').evaluate((e) => e.open))) await p.click('.pro-modal .pro-billorders > summary');
  ok(await p.locator('.pro-modal input[name="ord"]').count() === 3, tag + 'the 3 orders of the supplier can be linked');
  await p.check('.pro-modal input[name="ord"][value="HI-261229-AAAA"]');
  ok(await over() === 0, tag + 'the invoice window fits the screen');
  await shot('m-bill');
  await p.click('.pro-modal [data-bsave]'); await closeModal(); await p.waitForTimeout(300);
  let l = await L(), bill = l.find((x) => x.kind === 'bill');
  ok(bill && bill.ttc === 1180 && bill.ht === 1000 && bill.vat === 180 && bill.no === 'F-1001' && /^DOC-/.test(bill.doc || '') && bill.orders.join() === 'HI-261229-AAAA', tag + 'invoice saved with its file and order');
  ok((await db()).docs.length === 1 && (await db()).docs[0].ai_state === 'none' && !(await db()).docs[0].order_id, tag + 'invoice file stored as a document, not read as a paper quote');
  ok(await p.locator('[data-bill] .pay-none').count() === 1 && num(await txt('.pro-acnums .err dd')) === 1180, tag + 'unpaid, 1 180 left to pay');

  // paid in two goes: 500 cash (proof), then 680 bank transfer on this invoice
  await p.click('[data-addpay]'); await p.waitForSelector('.pro-modal [data-spform]');
  ok(await p.inputValue('.pro-modal input[name="amount"]') === '1180', tag + 'the payment offers what is left to pay');
  ok(await p.locator('.pro-modal .pro-pm svg.pi').count() === 6, tag + 'each payment method has its icon');
  await p.fill('.pro-modal input[name="amount"]', '500'); await p.click('.pro-modal input[value="cash"]', { force: true });
  await p.setInputFiles('.pro-modal [data-pfile]', proof); await p.waitForSelector('.pro-modal [data-prm]');
  ok(await over() === 0, tag + 'the payment window fits the screen');
  await shot('m-pay');
  await p.click('.pro-modal [data-spsave]'); await closeModal(); await p.waitForTimeout(300);
  ok(await p.locator('[data-bill] .pay-part').count() === 1 && num(await txt('.pro-acnums .err dd')) === 680, tag + 'partly paid, 680 left');
  await p.click('[data-bill]'); await p.waitForSelector('.pro-modal [data-bpay]');
  await p.click('.pro-modal [data-bpay]'); await p.waitForSelector('.pro-modal [data-spform]');
  ok(await p.inputValue('.pro-modal input[name="amount"]') === '680' && await p.inputValue('.pro-modal select[name="bill"]') === bill.id, tag + '"pay this invoice" offers its balance, on it');
  await p.click('.pro-modal input[value="transfer"]', { force: true });
  await p.click('.pro-modal [data-spsave]'); await closeModal(); await p.waitForTimeout(300);
  l = await L();
  ok(l.filter((x) => x.kind === 'pay').length === 2 && (await db()).docs.length === 2, tag + 'two payments, the cash one with its proof');
  ok(await p.locator('[data-bill] .pay-full').count() === 1 && await p.locator('.pro-acnums .err').count() === 0, tag + 'paid, nothing left');
  ok(await p.locator('[data-spay]').count() === 2 && await over() === 0 && await gridScroll() === 0 && await icons() === 0, tag + 'supplier sheet fits the screen');
  await shot('2-sheet');

  // edit the cash payment: 600 -> an advance of 100 ; then delete it
  const cash = l.find((x) => x.kind === 'pay' && x.method === 'cash');
  await p.click(`[data-spay="${cash.id}"]`); await p.waitForSelector('.pro-modal [data-pview]');
  await p.fill('.pro-modal input[name="amount"]', '600'); await p.click('.pro-modal [data-spsave]'); await closeModal(); await p.waitForTimeout(300);
  l = await L();
  ok(l.find((x) => x.id === cash.id).amount === 600 && l.find((x) => x.id === cash.id).doc === cash.doc, tag + 'edit keeps the proof');
  ok(/100/.test(await txt('.pro-acnums .ok dd')), tag + 'paid too much shows an advance');
  await p.click(`[data-spay="${cash.id}"]`); await p.waitForSelector('.pro-modal [data-spdel]');
  await p.click('.pro-modal [data-spdel]'); await closeModal(); await p.waitForTimeout(400);
  l = await L(); const d = await db();
  ok(!l.find((x) => x.id === cash.id) && !d.docs.find((x) => x.id === cash.doc), tag + 'delete removes the payment and its proof');
  ok(await p.locator('[data-bill] .pay-part').count() === 1, tag + 'the invoice is partly paid again');

  if (full) {
    // the invoice in the customer file
    await p.click('[data-tab="clients"]'); await p.waitForTimeout(300);
    await p.locator('button:visible', { hasText: 'Client CL-A' }).first().click(); await p.waitForTimeout(300);
    const tg = p.locator('[data-qtoggle]').first(); if ((await tg.getAttribute('aria-expanded')) !== 'true') await tg.click();
    await p.waitForSelector('.pro-po-bills', { timeout: 8000 }).catch(() => { });
    ok(await p.locator('.pro-po-bills').count() === 1 && /F-1001/.test(await txt('.pro-po-bills')), tag + 'the supplier invoice shows on the quote in the customer file');
    await p.click('.pro-po-bills [data-bdoc]'); await p.waitForSelector('.pro-modal [data-dv] img', { timeout: 8000 }).catch(() => { });
    ok(await p.locator('.pro-modal [data-dv] img').count() === 1, tag + 'its file opens from the customer file');
    await p.click('.pro-modal [data-mclose]');
    // delete the invoice: the payment stays, as an advance
    await p.click('[data-tab="fourn"]'); await p.click('[data-fv="acct"]'); await p.click('[data-acsup="S1"]'); await p.waitForSelector('[data-bill]');
    await p.click('[data-bill]'); await p.waitForSelector('.pro-modal [data-bdel]');
    await p.click('.pro-modal [data-bdel]'); await closeModal(); await p.waitForTimeout(400);
    l = await L();
    ok(!l.find((x) => x.kind === 'bill') && l.filter((x) => x.kind === 'pay').length === 1 && (await db()).docs.length === 0, tag + 'delete removes the invoice and its file, the payment stays');
    ok(await p.locator('[data-bill]').count() === 0 && /680/.test(await txt('.pro-acnums .ok dd')), tag + 'the payment left becomes an advance');
    await p.click('[data-acback]'); await p.waitForSelector('[data-acsup="S1"]');
    ok(await p.locator('.pro-acgrid tfoot').count() === 1, tag + 'back to the grid with its total row');
  }
  // a photo of an invoice read by Claude
  if (await p.locator('[data-addbill]').count() === 0) { await p.click('[data-acsup="S1"]'); await p.waitForSelector('[data-addbill]'); }
  await p.click('[data-addbill]'); await p.waitForSelector('.pro-modal [data-bform]');
  ok(await p.locator('.pro-modal [data-bairow]').isHidden(), tag + '"Claude reads it" only once a file is attached');
  await p.setInputFiles('.pro-modal [data-pfile]', proof); await p.waitForSelector('.pro-modal [data-prm]');
  ok(await p.isChecked('.pro-modal [data-bai]') && await p.locator('.pro-modal [data-bainote]').isHidden(), tag + '"Claude reads the invoice" ticked by default, the reader is on');
  await p.uncheck('.pro-modal [data-bai]'); await p.click('.pro-modal [data-bsave]');
  ok((await txt('.pro-modal [data-bmsg]')).trim().length > 0, tag + 'no amount and no reading: refused with a message');
  await p.check('.pro-modal [data-bai]');
  ok(await over() === 0, tag + 'the invoice window with "Claude reads it" fits the screen');
  await p.click('.pro-modal [data-bsave]'); await closeModal(); await p.waitForTimeout(300);
  const d2 = await db(); let ab = d2.ledger.map((x) => x.data).find((x) => x.kind === 'bill' && x.ai);
  ok(ab && ab.ai === 'pending' && ab.ttc === 0 && ['no', 'date', 'ht', 'vat', 'ttc'].every((k) => (ab.aiFill || []).includes(k)), tag + 'invoice waiting for Claude, every empty field to fill');
  const adoc = ab && d2.docs.find((x) => x.id === ab.doc);
  ok(adoc && adoc.kind === 'bill' && adoc.ai_state === 'pending' && !adoc.order_id, tag + 'its file goes to the PC reader as an invoice, not as a paper quote');
  ok(ab && await p.locator(`[data-bill="${ab.id}"] .pay-ai-pending`).count() === 1, tag + 'the grid says Claude is reading');
  await shot('4-reading');
  if (ab) {
    // what the PC reader writes (boutique_agent_bill)
    await p.evaluate((id) => { const x = JSON.parse(localStorage.getItem('fakedb')), r = x.ledger.find((y) => y.id === id); Object.assign(r.data, { no: '40512', date: '2026-12-27', ht: 1020, vat: 183.6, ttc: 1203.6, ai: 'check', ai_note: 'test' }); delete r.data.aiFill; x.docs.find((y) => y.id === r.data.doc).ai_state = 'done'; localStorage.setItem('fakedb', JSON.stringify(x)); }, ab.id);
    await p.reload(); await p.waitForSelector('[data-tab="fourn"]'); await p.click('[data-tab="fourn"]'); await p.click('[data-fv="acct"]'); await p.waitForSelector('[data-acsup="S1"]');
    ok(await p.locator('[data-acsup="S1"] .g-ai').count() === 1, tag + 'the grid says an invoice is to check');
    await p.click('[data-acsup="S1"]'); await p.waitForSelector(`[data-bill="${ab.id}"]`);
    ok(await p.locator(`[data-bill="${ab.id}"] .pay-ai-check`).count() === 1 && /1[,.\s]?203/.test(await txt(`[data-bill="${ab.id}"]`)), tag + 'the amounts read are shown, to check');
    await p.click(`[data-bill="${ab.id}"]`); await p.waitForSelector('.pro-modal .pro-aicheck');
    ok(await p.inputValue('.pro-modal input[name="ttc"]') === '1203.6' && await p.inputValue('.pro-modal input[name="no"]') === '40512', tag + 'the form holds what Claude read');
    await p.click('.pro-modal [data-bsave]'); await closeModal(); await p.waitForTimeout(300);
    const nb = (await L()).find((x) => x.id === ab.id);
    ok(nb && nb.ai === '' && nb.ttc === 1203.6 && !nb.aiFill, tag + 'saved: checked by Raphael');
    ok(await p.locator(`[data-bill="${ab.id}"] .pay-ai-check`).count() === 0 && await over() === 0 && await gridScroll() === 0, tag + 'no more "to check", the sheet fits the screen');
  }
  ok(errs.length === 0, tag + 'no page error ' + JSON.stringify(errs));
  await ctx.close();
}
try {
  await run('he', 834, 1200, true);
  await run('he', 384, 700, true);
  await run('fr', 384, 700, false);
  await run('en', 360, 740, false);
} finally { await b.close(); }
if (fails.length) { console.error('FAIL (' + fails.length + '/' + n + '):\n  ' + fails.join('\n  ')); process.exit(1); }
console.log('ok (' + n + ' checks)');
