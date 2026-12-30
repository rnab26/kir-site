// Permanent checks of the quote document (src/assets/js/quote.js), without a browser:
//   node scripts/crm/test-quote.mjs        -> "ok (n checks)" or the first failure (exit code 1)
// Cases kept here because they were reported by Raphael (14/12/2026):
//   - a free line (product not in the catalogue, e.g. tiles) keeps its name, reference and photo in the customer's link;
//   - a quote "without VAT" says so and has no VAT line, also after the link is reopened;
//   - nothing private (purchase cost) reaches the customer's quote or WhatsApp text;
//   - only a lower price shows the catalogue price struck through.
// And since 16/12/2026 (Raphael: « tous les prix du site sont hors taxe ») the site shows prices before VAT:
//   - a catalogue price (VAT included in the Sheet) is shown before VAT (LED-17: 501 -> 424.58);
//   - a quote typed before VAT (o.ht) lists the lines before VAT, then total before VAT, VAT, total to pay; the link keeps it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const texts = JSON.parse(readFileSync(join(root, 'data', 'content-pro.json'), 'utf8'));
const DB = 'https://example.supabase.co';
const win = { KIR: { lang: 'he', base: '/kir-site', db: { url: DB, key: 'k' }, shop: { vat: 18, days: 30 } }, KIRdoc: { he: texts.he.doc, fr: texts.fr.doc, en: texts.en.doc } };
const ctx = { window: win, location: { origin: 'https://site.test' }, btoa: (s) => Buffer.from(s, 'binary').toString('base64'), atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  unescape, escape, encodeURIComponent, decodeURIComponent, Intl, Date, Math, JSON, Promise, String, Number, Array, Object, RegExp, isNaN, parseFloat };
vm.createContext(ctx);
vm.runInContext(readFileSync(join(root, 'src', 'assets', 'js', 'quote.js'), 'utf8'), ctx);
const Q = win.KIRquote;

let n = 0;
function ok(cond, what) { n++; if (!cond) { console.error('FAIL: ' + what); process.exit(1); } }

const photo = DB + '/storage/v1/object/public/boutique-photos/q/2026-12-14/HI-1-abc.jpg';
const quote = {
  id: 'HI-261214-TEST', date: '2026-12-14T10:00:00Z', lang: 'he', noVat: false,
  items: [
    { id: 'stone-kir-278', q: 2, p: 650, p0: 650, r: 'KIR-278', s: '120/2.80', img: 'h2706a936df105cf7a17035ff91879a02', nm: { he: 'חיפוי אבן' }, cost: 350 },
    { id: 'x-tile01', custom: true, q: 3, p: 180, r: 'FB-60', s: '60/60', img: photo, nm: { he: 'CARRELAGE TERRASSE FISHBONE' }, cost: 95 },
    { id: 'slat-1', q: 1, p: 60, p0: 49, r: '1', nm: { he: 'סרגל' } }
  ],
  c: { name: 'Test', phone: '0500000000', city: '', delivery: 'pickup', address: '', notes: '' }, disc: { v: 0, pct: false }, deliv: 0
};

// free line travels in the customer's link with name, reference, size and photo
const back = Q.unpack(Q.linkFor(quote).split('#q=')[1]);
const free = back.items[1];
ok(free.custom === true && free.r === 'FB-60' && free.s === '60/60' && free.img === photo && free.nm.he === 'CARRELAGE TERRASSE FISHBONE' && free.q === 3 && free.p === 180, 'free line kept in the link');
ok(!back.items[0].custom && back.items[0].id === 'stone-kir-278', 'catalogue line stays a catalogue line');
ok(back.noVat === false, 'quote with VAT stays with VAT');
// a photo from anywhere else is refused (a crafted link cannot show any picture under the shop's name)
const forged = Q.unpack(Q.b64e(JSON.stringify({ v: 1, i: 'X', t: [['x-1', 1, 10, ['n', 'r', 's', 'https://evil.example/a.jpg']]], c: [] })));
ok(forged.items[0].img === '', 'foreign photo refused');
ok(Q.isPhoto(photo) && !Q.isPhoto('https://evil.example/a.jpg') && !Q.isPhoto(DB + '/storage/v1/object/public/boutique-photos/../x'), 'photo address check');

// customer's quote: photo + reference shown, no purchase cost, VAT line present
const m = Q.quoteModel(quote, 'he'), html = Q.html(m), text = Q.quoteText(quote, 'he', 'https://site.test/order/#q=x');
ok(html.includes(photo) && html.includes('FB-60'), 'photo and reference on the quote');
ok(!/350|95\b/.test(m.rows.map((r) => r.unit + r.total).join(' ')) && !html.includes('cost'), 'no purchase cost on the quote');
ok(!/\b350\b|\b95\b/.test(text), 'no purchase cost in the WhatsApp text');
ok(m.totals.some((r) => r[0] === texts.he.doc.qTotal) && m.totals.some((r) => String(r[0]).startsWith(texts.he.doc.qVatIncl.split('{')[0])), 'VAT line on a normal quote');
ok(m.rows[2].was === '' && m.rows[0].was === '', 'a raised price does not show the catalogue price struck through');
const lower = Q.quoteModel(Object.assign({}, quote, { items: [{ id: 'a', q: 1, p: 40, p0: 49, r: 'a', nm: { he: 'a' } }] }), 'he');
ok(lower.rows[0].was !== '', 'a lower price shows the catalogue price struck through');
const ten = Q.quoteModel(Object.assign({}, quote, { items: [{ id: 'a', q: 1, p: 90, p0: 100, r: 'a', nm: { he: 'a' } }] }), 'he');
ok(ten.rows[0].pct === 10 && lower.rows[0].pct === 18 && m.rows[0].pct === 0, 'the discount percent is computed on reduced lines only');
ok(Q.html(ten).includes('class="qd-off"><bdi dir="ltr">-10%</bdi></em>') && !Q.html(m).includes('qd-off">-0'), 'a reduced line shows -10% under the struck price');

// quote without VAT: said on the quote, no VAT line, kept by the link
const nv = Object.assign({}, quote, { noVat: true }), mn = Q.quoteModel(nv, 'he');
ok(mn.totals.length === 1 && mn.totals[0][0] === texts.he.doc.qTotalNoVat && Q.totals(nv).vat === 0, 'no VAT line on a quote without VAT');
ok(mn.notes.includes(texts.he.doc.qNoVatNote), 'quote without VAT says so');
ok(Q.quoteText(nv, 'he', 'x').includes(texts.he.doc.qTotalNoVat), 'WhatsApp text says without VAT');
ok(Q.unpack(Q.linkFor(nv).split('#q=')[1]).noVat === true, 'link keeps "without VAT"');
// prices before VAT (data/site.json > priceBasis = "ht")
win.KIR.shop.ht = true;
ok(Q.htBasis() && Q.shown(501) === 424.58 && Q.shown(44) === 37.29 && Q.shown(null) == null, 'catalogue price shown before VAT');
const ht = Object.assign({}, quote, { ht: true, items: [{ id: 'led-17', q: 1, p: 424.58, r: 'LED-17', nm: { he: 'מראה' } }, { id: 's', q: 3, p: 37.29, r: '082 20325', nm: { he: 'סרגל' } }] });
const TH = Q.totals(ht), mh = Q.quoteModel(ht, 'he');
ok(TH.net === 536.45 && TH.vat === 96.56 && TH.total === 633.01, 'before VAT: net + VAT = total to pay (' + JSON.stringify(TH) + ')');
ok(mh.totals.map((r) => r[0]).join('|') === [texts.he.doc.qNet, texts.he.doc.qVatAdd.replace('{vat}', 18), texts.he.doc.qGross].join('|') && mh.totals[2][2] === true, 'before VAT: three total lines, the amount to pay in bold');
ok(mh.cols.unit === texts.he.doc.qUnitNet && mh.notes.some((x) => x.indexOf(texts.he.doc.qHtNote.split('(')[0]) === 0), 'before VAT: said on the quote');
ok(mh.rows[0].unit.indexOf('424.58') >= 0 || mh.rows[0].unit.indexOf('424,58') >= 0, 'before VAT: line price as typed');
const th = Q.quoteText(ht, 'he', 'offer', 'x');
ok(th.includes(texts.he.doc.qNet) && th.includes(texts.he.doc.qGross) && th.includes('633'), 'before VAT: WhatsApp text has total before VAT and total to pay');
ok(Q.unpack(Q.linkFor(ht).split('#q=')[1]).ht === true && Q.unpack(Q.linkFor(quote).split('#q=')[1]).ht === false, 'link keeps "before VAT"');
const hn = Object.assign({}, ht, { noVat: true });
ok(Q.totals(hn).vat === 0 && Q.totals(hn).total === 536.45 && Q.quoteModel(hn, 'he').totals.length === 1, 'before VAT + without VAT: no VAT at all');
ok(Q.totals(quote).total === 1900 && Math.abs(Q.totals(quote).vat - 1900 * 18 / 118) < 1e-9, 'older quotes (VAT included) unchanged');
win.KIR.shop.ht = false;
const shopT = JSON.parse(readFileSync(join(root, 'data', 'content-shop.json'), 'utf8')), siteT = JSON.parse(readFileSync(join(root, 'data', 'content.json'), 'utf8'));
siteT.en = JSON.parse(readFileSync(join(root, 'data', 'content-en.json'), 'utf8'));
for (const L of ['he', 'fr', 'en']) ok(texts[L].doc.qNet && texts[L].doc.qVatAdd && texts[L].doc.qGross && texts[L].doc.qUnitNet && texts[L].doc.qHtNote && texts[L].pro.vatLine && shopT[L].ui.netTotal && shopT[L].ui.vatAdd && siteT[L].ui.priceExVat, 'before-VAT texts in ' + L);
for (const L of ['he', 'fr', 'en']) ok(texts[L].doc.qTotalNoVat && texts[L].doc.qNoVatNote && texts[L].pro.noVatLbl && texts[L].pro.costLbl && texts[L].pro.photoAdd, 'texts in ' + L);

console.log('ok (' + n + ' checks)');
