/* Internal shop page (/pro/): customer follow-up + quotes.
   - To do: quotes to send, to follow up, to order, unpaid balances, tasks, paper quotes being read.
   - Customers: one file per customer (contact, quotes, payments, tasks, notes, documents).
   - Quotes: build a quote by reference (or free lines), send it, split it into one purchase order per supplier, payments.
   - Paper quotes: a photo / PDF / screenshot is stored in the shop database and read by Claude on Raphael's PC
     (scripts/crm/agent.mjs): customer + clean quote created automatically, marked "to check".
   Signed in (Settings > Account): everything is shared through the shop database (shopdb.js, Supabase schema boutique).
   Not signed in: quotes and customers stay in this browser (localStorage); documents need the account.
   Texts: window.KIRproT (data/content-pro.json > pro). Documents: quote.js (window.KIRquote). */
(function () {
  'use strict';
  var K = window.KIR || {}, PT = window.KIRproT || {}, S = K.shop || {};
  var root = document.querySelector('[data-pro]');
  if (!root) return;
  function t(k) { return PT[k] != null ? PT[k] : k; }
  var Q = null, DATA = {}, LIST = [];
  // Aide repliée : une icône ⓘ qui montre le texte au toucher (Raphaël, 22/12 : « moins de phrases d'aide »).
  function tip(k, v) { var s = String(t(k)); Object.keys(v || {}).forEach(function (x) { s = s.replace('{' + x + '}', v[x]); }); return '<span class="pro-tip"><button type="button" class="pro-tip-b" data-tip aria-expanded="false" aria-label="' + esc(t('tipLbl')) + '">ⓘ</button><span class="pro-tip-t" hidden>' + esc(s) + '</span></span>'; }
  /* ---------- icons ----------
     Raphaël, 29/12 : « des petits logos […] modification, supprimer, dupliquer, entrée, sortie, à mettre de côté, TVA […] plus visible
     et agréable ». One set of line pictograms (drawn after Lucide, ISC licence), put once in the page as <symbol>s; ic('name') places
     one anywhere, in the colour of the text around it. The maps below give each status, payment state, payment method and tab its icon. */
  var ICO = {
    'pencil': '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
    'trash': '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    'copy': '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
    'archive': '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    'unarchive': '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h2"/><path d="M20 8v11a2 2 0 0 1-2 2h-2"/><path d="m9 15 3-3 3 3"/><path d="M12 12v9"/>',
    'eye': '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
    'eye-off': '<path d="M10.73 5.08a10.74 10.74 0 0 1 11.2 6.57 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.44 2.49"/><path d="M14.08 14.16a3 3 0 0 1-4.24-4.24"/><path d="M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14"/><path d="m2 2 20 20"/>',
    'open': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    'edit': '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.38 2.63a1 1 0 0 1 3 3l-9.02 9.01a2 2 0 0 1-.85.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z"/>',
    'phone': '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    'mail': '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    'chat': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/><path d="M8.5 10.5c.5 2 2.5 4 4.5 4.5l1.2-1.2 2.3 1-.5 1.7c-4 .5-8.5-4-8-8l1.7-.5 1 2.3z"/>',
    'send': '<path d="M14.54 21.69a.5.5 0 0 0 .94-.03l6.5-19a.5.5 0 0 0-.64-.64l-19 6.5a.5.5 0 0 0-.02.94l7.93 3.18a2 2 0 0 1 1.11 1.11z"/><path d="m21.85 2.15-10.94 10.94"/>',
    'plus': '<path d="M5 12h14"/><path d="M12 5v14"/>',
    'file-plus': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 15h6"/><path d="M12 18v-6"/>',
    'file-text': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    'camera': '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
    'image': '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    'user': '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
    'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    'dashboard': '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    'truck': '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    'sliders': '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
    'check': '<path d="M20 6 9 17l-5-5"/>',
    'check-circle': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    'x-circle': '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
    'bell': '<path d="M10.27 21a2 2 0 0 0 3.46 0"/><path d="M3.26 15.33A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.67C19.41 13.96 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.41 5.96-2.74 7.33"/>',
    'banknote': '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    'wallet': '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    'in': '<circle cx="12" cy="12" r="10"/><path d="M12 7v9"/><path d="m8 12 4 4 4-4"/>',
    'out': '<circle cx="12" cy="12" r="10"/><path d="M12 17V8"/><path d="m8 12 4-4 4 4"/>',
    'back': '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    'next': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    'rotate': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    'piggy': '<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/><path d="M16 11h.01"/>',
    'percent': '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    'trend': '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>',
    'hourglass': '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22"/><path d="M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>',
    'moon': '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
    'alert': '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    'coins': '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
    'clip': '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    'clipboard': '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
    'download': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    'upload': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    'refresh': '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    'eraser': '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
    'list-checks': '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    'list-plus': '<path d="M11 12H3"/><path d="M16 6H3"/><path d="M16 18H3"/><path d="M18 9v6"/><path d="M21 12h-6"/>',
    'note': '<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/>',
    'folder': '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
    'package': '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.7 4.73a2 2 0 0 0 2 0L20.7 7"/>',
    'receipt': '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
    'tag': '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r="1"/>',
    'save': '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
    'search': '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    'globe': '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    'bank': '<path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="m12 2 8 5H4z"/>',
    'card': '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
    'smartphone': '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
    'cheque': '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h5"/><path d="M6 14h12"/>',
    'dot': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="1"/>',
    'link': '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    'sparkles': '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0l1.58 6.14a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96l-6.14 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>'
  };
  if (!document.getElementById('pi-sprite')) document.body.insertAdjacentHTML('afterbegin', '<svg id="pi-sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">' +
    Object.keys(ICO).map(function (k) { return '<symbol id="pi-' + k + '" viewBox="0 0 24 24">' + ICO[k] + '</symbol>'; }).join('') + '</svg>');
  function ic(n, cls) { return '<svg class="pi' + (cls ? ' ' + cls : '') + '" aria-hidden="true" focusable="false"><use href="#pi-' + n + '"></use></svg>'; }
  var STI = { draft: 'pencil', quote: 'file-text', sent: 'send', check: 'globe', confirmed: 'check-circle', ordered: 'truck', delivered: 'package', cancelled: 'x-circle' };
  var PAYI = { none: 'alert', part: 'coins', full: 'check-circle' };
  var PMI = { transfer: 'bank', cash: 'banknote', bit: 'smartphone', check: 'cheque', card: 'card', other: 'dot' };
  var TABI = { todo: 'dashboard', clients: 'users', fourn: 'truck', hist: 'file-text', cfg: 'sliders', items: 'package', client: 'user', sup: 'truck', pay: 'banknote' };
  var LS = { draft: 'kir-pro-draft-v1', orders: 'kir-pro-orders-v1', cfg: 'kir-pro-cfg-v1', tab: 'kir-pro-tab', clients: 'kir-pro-clients-v1' };
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast(t('saveFail'), true); return false; } }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); };
  var toastEl = document.querySelector('[data-toast]'), toastTimer;
  function toast(msg, bad) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.toggle('bad', !!bad); toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, bad ? 5000 : 2400);
  }
  var LOC = K.lang === 'he' ? 'he-IL' : K.lang === 'fr' ? 'fr-FR' : 'en-GB';
  function nowIso() { return new Date().toISOString(); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function ts(x) { var v = Date.parse(x); return isNaN(v) ? 0 : v; }
  function fmtD(x) { var v = ts(x); return v ? new Date(v).toLocaleDateString(LOC) : ''; }
  function fmtDT(x) { var v = ts(x); return v ? new Date(v).toLocaleString(LOC, { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; }
  function ageDays(x) { var v = ts(x); return v ? Math.floor((Date.now() - v) / 864e5) : 0; }
  function round2(n) { return Math.round((+n || 0) * 100) / 100; }
  function rnd(n) { var A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', s = '', b = new Uint8Array(n); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach(function (x, i) { b[i] = Math.random() * 256; }); for (var i = 0; i < n; i++) s += A[b[i] % 36]; return s; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function typing() { var a = document.activeElement; return !!(a && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); }

  var cfg = load(LS.cfg, null) || {};
  cfg = { sups: cfg.sups || [{ code: (S.def || 'S1'), name: '', wa: '', contact: '', notes: '' }], def: cfg.def || S.def || 'S1', days: cfg.days != null ? +cfg.days : (S.days != null ? +S.days : 30),
    staff: cfg.staff || '', note: cfg.note || '', poLang: cfg.poLang || 'he', poPrice: !!cfg.poPrice, lastPm: cfg.lastPm || '', lastSupPm: cfg.lastSupPm || '', hideCost: !!cfg.hideCost, followDays: cfg.followDays != null ? +cfg.followDays : 3, sleepDays: cfg.sleepDays != null ? +cfg.sleepDays : 14, followMsg: cfg.followMsg || '' };
  function saveCfg() { save(LS.cfg, cfg); }
  var orders = load(LS.orders, []);
  function saveOrders() { save(LS.orders, orders.slice(0, 1500)); }
  var clients = load(LS.clients, []);
  function saveClients() { save(LS.clients, clients.slice(0, 5000)); }
  var docs = [], docCache = {};
  // purchase cost + name at the supplier, per catalogue picture id (boutique.costs, staff only: never in the public site)
  var COST = {};
  function isPhoto(img) { return !!(window.KIRquote && window.KIRquote.isPhoto(img)); }
  function costOf(p) { var c = p && COST[p.img]; return c && c.h != null ? +c.h : null; }   // purchase price before VAT (Sheet column L)
  function vatF() { return 1 + (window.KIRquote ? window.KIRquote.vatRate() : 18) / 100; }
  function exVat(n, nv) { return nv ? +n : round2(+n / vatF()); }   // a quote amount before VAT (amounts of a 'without VAT' quote already are)
  // site prices shown before VAT (data/site.json > priceBasis = "ht"): new quotes are typed before VAT and the VAT is added (o.ht)
  function htSite() { return !!(window.KIR && window.KIR.shop && window.KIR.shop.ht); }
  function netQ(o) { return !!(o && (o.noVat || o.ht)); }   // the amounts of this quote are before VAT
  function catP(p, o) { return p == null ? null : netQ(o) ? round2(p / vatF()) : p; }   // a catalogue price (VAT included) in this quote's terms

  /* ---------- shared database (shopdb.js, Supabase): on once a staff account is signed in ---------- */
  var DB = window.KIRdb || null;
  var cloud = { staff: false, me: null, sups: [], busy: false, err: '', at: '', checked: false, agent: null };
  var seen = load('kir-pro-seen-v1', {});
  function sups() { return cloud.staff ? cloud.sups : cfg.sups; }
  var LEGACY = { deposit: 'confirmed', paid: 'confirmed' };
  function normalize(o) {
    var b = blank(); o = o || {};
    o.c = Object.assign(b.c, o.c || {}); o.disc = o.disc || { v: 0, pct: false }; o.deliv = +o.deliv || 0; o.po = o.po || {};
    o.items = (o.items || []).map(function (x) {
      var it = { id: x.id, q: Math.max(1, +x.q || 1), r: x.r, s: x.s, img: x.img, nm: x.nm || { he: x.n || x.r || x.id } };
      if (x.p !== undefined) it.p = x.p;
      if (x.custom) { it.custom = true; it.u = x.u || ''; it.sup = x.sup || ''; it.img = isPhoto(x.img) ? x.img : ''; }
      if (x.cst != null && x.cst !== '') it.cst = +x.cst;   // purchase cost typed on the line (staff only)
      if (x.nf) it.nf = x.nf; if (x.chk) it.chk = x.chk;   // reference not found / matched from the description (paper quotes)
      return it;
    });
    o.payments = (o.payments || []).filter(function (p) { return p && +p.amount > 0; });
    o.lang = o.lang || 'he'; o.date = o.date || nowIso(); o.status = LEGACY[o.status] || o.status || 'quote'; o.saved = true;
    return o;
  }
  function cloudMsg(m, bad) { cloud.err = bad ? m : ''; var el = document.querySelector('[data-cloudst]'); if (el) { el.textContent = m; el.className = 'note' + (bad ? ' err' : ' ok'); } renderTopSafe(); }
  function renderTopSafe() { if (root.querySelector('[data-top]')) renderTop(); }
  function pushOrder(o) {
    if (!cloud.staff) return Promise.resolve(false);
    var p = clone(o); delete p.synced;
    return DB.rpc('boutique_order_save', { p: p }).then(function (r) {
      for (var i = 0; i < orders.length; i++) if (orders[i].id === o.id) { orders[i].synced = r.updated_at; orders[i].updated = r.updated_at; }
      if (draft.id === o.id) { draft.synced = r.updated_at; draft.updated = r.updated_at; save(LS.draft, draft); }
      saveOrders(); cloud.at = nowIso(); cloudMsg(t('syncOk')); return true;
    }, function (e) { cloudMsg(t('syncFail') + ' (' + e.message + ')', true); return false; });
  }
  function pushClient(c) {
    if (!cloud.staff) return Promise.resolve(false);
    var p = clone(c); delete p.synced;
    return DB.rpc('boutique_client_save', { p: p }).then(function (r) {
      var x = clientById(c.id); if (x) { x.synced = r.updated_at; x.updated = r.updated_at; }
      saveClients(); return true;
    }, function (e) { cloudMsg(t('syncFail') + ' (' + e.message + ')', true); return false; });
  }
  function pullOrders() {
    return DB.rpc('boutique_orders', { p_since: null, p_limit: 1500 }).then(function (list) {
      var remote = {}; (list || []).forEach(function (r) { remote[r.id] = r; });
      var byId = {}; orders.forEach(function (o) { byId[o.id] = o; });
      var push = [];
      Object.keys(remote).forEach(function (id) {
        var r = remote[id], l = byId[id];
        if (!l || l.synced || ts(l.updated) <= ts(r.updated_at)) {
          var o = normalize(r.data); o.id = id; o.status = LEGACY[r.status] || r.status; o.source = r.source; o.total = +r.total; o.updated = r.updated_at; o.synced = r.updated_at;
          byId[id] = o;
        }
      });
      Object.keys(byId).forEach(function (id) {
        if (remote[id]) return;
        if (byId[id].synced) delete byId[id];     // deleted on another device
        else push.push(byId[id]);                  // made here before signing in, or offline
      });
      orders = Object.keys(byId).map(function (k) { return byId[k]; }).sort(function (a, b) { return ts(b.updated || b.date) - ts(a.updated || a.date); });
      saveOrders();
      var mine = byId[draft.id];
      if (draft.saved && mine && mine.synced && mine.synced !== draft.synced && !typing()) { draft = clone(mine); syncC(draft); save(LS.draft, draft); }
      return Promise.all(push.map(pushOrder));
    });
  }
  function pullClients() {
    return DB.rpc('boutique_clients', { p_since: null, p_limit: 5000 }).then(function (list) {
      var remote = {}; (list || []).forEach(function (r) { remote[r.id] = r; });
      var byId = {}; clients.forEach(function (c) { byId[c.id] = c; });
      var push = [];
      Object.keys(remote).forEach(function (id) {
        var r = remote[id], l = byId[id];
        if (!l || l.synced || ts(l.updated) <= ts(r.updated_at)) { var c = normClient(r.data); c.id = id; c.updated = r.updated_at; c.synced = r.updated_at; byId[id] = c; }
      });
      Object.keys(byId).forEach(function (id) { if (remote[id]) return; if (byId[id].synced) delete byId[id]; else push.push(byId[id]); });
      clients = Object.keys(byId).map(function (k) { return byId[k]; }).sort(function (a, b) { return ts(b.updated) - ts(a.updated); });
      saveClients();
      return Promise.all(push.map(pushClient));
    });
  }
  function pullDocs() { return DB.rpc('boutique_docs', { p_since: null }).then(function (list) { docs = list || []; }); }
  function pullCosts() { return DB.rpc('boutique_costs', {}).then(function (list) { var m = {}; (list || []).forEach(function (r) { m[r.img] = r; }); COST = m; }, function () { }); }   // costs missing: quotes still work
  function pull() {
    if (!cloud.staff || cloud.busy) return Promise.resolve();
    cloud.busy = true;
    return Promise.all([pullOrders(), pullClients(), pullDocs(), pullCosts(), pullLedger()]).then(function () { cloud.at = nowIso(); cloudMsg(t('syncOk')); },
      function (e) { cloudMsg(t('syncFail') + ' (' + e.message + ')', true); })
      .then(function () { cloud.busy = false; refresh(); fastPoll(); });
  }
  function refresh() { if (typing()) { renderTopSafe(); return; } if (cur === 'edit') { drawHead(); drawPaper(); renderTop(); } else render(cur); }
  var fastTimer = null;
  function fastPoll() {   // while Claude reads a document: look again every 15 s
    clearTimeout(fastTimer);
    if (cloud.staff && docs.some(function (d) { return d.ai_state === 'pending' || d.ai_state === 'running'; })) fastTimer = setTimeout(function () { if (!document.hidden) pull(); else fastPoll(); }, 15000);
  }
  function connect() {
    if (!DB || !DB.session()) { cloud.staff = false; cloud.checked = true; return Promise.resolve(false); }
    return DB.rpc('boutique_bootstrap', {}).then(function (b) {
      cloud.checked = true; cloud.staff = !!(b && b.staff); cloud.me = b && b.me; cloud.sups = (b && b.suppliers) || []; cloud.agent = (b && b.agent) || null;
      if (!cloud.staff) { cloudMsg(t('notStaff'), true); return false; }
      return pull().then(function () { return true; });
    }, function (e) { cloud.checked = true; cloud.staff = false; cloudMsg(t('syncFail') + ' (' + e.message + ')', true); return false; });
  }
  function agentOnline() { return !!(cloud.agent && cloud.agent.last_seen && Date.now() - ts(cloud.agent.last_seen) < 5 * 60000); }
  function newRequests() { return orders.filter(function (o) { return o.source === 'site' && o.status === 'check' && !seen[o.id]; }).length; }
  function markSeen(id) { seen[id] = 1; save('kir-pro-seen-v1', seen); }
  function blank() {
    return { id: '', date: nowIso(), lang: K.lang || 'he', items: [], c: { name: '', phone: '', email: '', city: '', address: '', delivery: 'pickup', notes: '' },
      disc: { v: 0, pct: false }, deliv: 0, status: 'draft', po: {}, payments: [], client_id: '', saved: false, from: '', ht: htSite() };
  }
  var draft = load(LS.draft, null) || blank();
  if (!draft.payments) draft.payments = [];
  if (LEGACY[draft.status]) draft.status = LEGACY[draft.status];
  function touch() {
    if (!draft.id) draft.id = Q.newId();
    save(LS.draft, draft);
    if (draft.saved) upsert(false);
  }

  var ST = ['draft', 'quote', 'sent', 'check', 'confirmed', 'ordered', 'delivered', 'cancelled'];
  var PST = ['todo', 'sent', 'ok', 'paid', 'received', 'issue'];
  var PM = ['cash', 'transfer', 'check', 'card', 'bit', 'other'];
  var CF = ['name', 'phone', 'email', 'city', 'address'];   // contact fields: the customer file is the source, quotes keep a copy

  /* ---------- customers ---------- */
  function normClient(c) { c = c || {}; CF.forEach(function (k) { c[k] = c[k] || ''; }); c.notes = c.notes || ''; c.tasks = Array.isArray(c.tasks) ? c.tasks : []; return c; }
  function newClient() { return normClient({ id: 'CL-' + rnd(8), created: nowIso(), updated: nowIso(), source: 'pro' }); }
  function clientById(id) { if (!id) return null; for (var i = 0; i < clients.length; i++) if (clients[i].id === id) return clients[i]; return null; }
  function phoneKey(p) { return String(p || '').replace(/\D/g, '').slice(-9); }
  function clientByPhone(p, not) { var k = phoneKey(p); if (k.length < 9) return null; for (var i = 0; i < clients.length; i++) if (clients[i].id !== not && phoneKey(clients[i].phone) === k) return clients[i]; return null; }
  var clientTimers = {};
  function saveClient(c, now) {
    c.updated = nowIso(); c.synced = false;
    var at = -1; for (var i = 0; i < clients.length; i++) if (clients[i].id === c.id) at = i;
    if (at >= 0) clients[at] = c; else clients.unshift(c);
    saveClients();
    clearTimeout(clientTimers[c.id]);
    if (now) return pushClient(c);
    clientTimers[c.id] = setTimeout(function () { pushClient(c); }, 900);
    return Promise.resolve(true);
  }
  function syncC(o) { var c = clientById(o.client_id); if (c) CF.forEach(function (k) { o.c[k] = c[k] || ''; }); return o; }
  function oName(o) { var c = clientById(o.client_id); return (c && c.name) || (o.c && o.c.name) || ''; }
  function ordersOf(id) { return orders.filter(function (o) { return o.client_id === id; }); }
  function orderById(id) { for (var i = 0; i < orders.length; i++) if (orders[i].id === id) return orders[i]; return null; }
  function ensureClient() {
    if (draft.client_id && clientById(draft.client_id)) return;
    var c = draft.c; if (!c.name && !c.phone) { draft.client_id = ''; return; }
    var ex = clientByPhone(c.phone);
    if (ex) { CF.forEach(function (k) { if (!ex[k] && c[k]) ex[k] = c[k]; }); saveClient(ex); draft.client_id = ex.id; return; }
    var n = newClient(); CF.forEach(function (k) { n[k] = c[k] || ''; }); n.source = draft.source || 'pro'; saveClient(n); draft.client_id = n.id;
  }

  /* ---------- money ---------- */
  function paidOf(o) { return round2((o.payments || []).reduce(function (a, p) { return a + (+p.amount || 0); }, 0)); }
  function totalOf(o) { return o === draft ? Q.totals(full(draft)).total : (+o.total || 0); }
  function dueOf(o) { return Math.max(0, round2(totalOf(o) - paidOf(o))); }
  function payState(o) { var tot = totalOf(o), p = paidOf(o); if (!tot && !p) return ''; if (p <= 0) return 'none'; return p + 0.5 >= tot ? 'full' : 'part'; }
  function billable(o) { return o.status === 'confirmed' || o.status === 'ordered' || o.status === 'delivered'; }
  function payBadge(o) { var s = payState(o); if (!s) return ''; if (s === 'none' && !billable(o)) return ''; return '<span class="pro-pay pay-' + s + '">' + ic(PAYI[s]) + esc(t('pay_' + s)) + (s === 'part' ? ' ' + money(paidOf(o)) + ' · ' + esc(t('dueShort')) + ' ' + money(dueOf(o)) : '') + '</span>'; }
  function stBadge(s) { return '<span class="pro-st st-' + esc(s) + '">' + ic(STI[s] || 'tag') + esc(t('st_' + s)) + '</span>'; }

  /* ---------- catalogue ---------- */
  function norm(s) { return String(s || '').toLowerCase().replace(/[\s.\-\/_״׳"']+/g, ''); }
  function supOf(p) { return String((p && p.sup) || cfg.def || 'S1').trim().toUpperCase(); }
  function supInfo(code) { var l = sups(); for (var i = 0; i < l.length; i++) if (String(l[i].code).toUpperCase() === code) return l[i]; return null; }
  function pname(p, lang) { return p ? (p[lang || K.lang] || p.he || p.r) : ''; }
  function full(o) {
    var miss = 0;
    var items = o.items.map(function (x) {
      if (x.custom) return { id: x.id, custom: true, r: x.r || '', s: x.s || '', q: x.q, p: x.p, img: isPhoto(x.img) ? x.img : '', sup: x.sup || '', u: x.u || '', nm: x.nm || { he: '' }, nf: x.nf || '', cost: x.cst != null ? x.cst : null };
      var p = DATA[x.id], cp = p && p.p != null ? catP(p.p, o) : null;
      if (!p) { miss++; return { id: x.id, r: x.r || x.id, s: x.s || '', q: x.q, p: x.p, p0: x.p0, img: x.img || '', sup: x.sup || cfg.def, nm: x.nm || { he: x.id }, missing: true }; }
      return { id: p.id, f: p.f, r: p.r, s: p.s, q: x.q, p: x.p === undefined ? cp : x.p, p0: (p.lp != null ? catP(p.lp, o) : cp), img: p.img, sup: supOf(p), nm: { he: p.he, fr: p.fr, en: p.en }, chk: x.chk || '', cost: x.cst != null ? x.cst : costOf(p), c0: costOf(p) };
    });
    var f = clone(o); f.items = items; f.missing = miss;
    f.days = cfg.days; f.staff = cfg.staff; f.note = cfg.note;
    return f;
  }
  // the reference in every order of its groups: in a Hebrew line "035 20025" is often written "20025 035"
  function variants(q) {
    var g = String(q || '').trim().split(/[\s.\-\/_]+/).filter(Boolean), out = [norm(q)];
    if (g.length === 2) out.push(norm(g[1] + g[0]));
    if (g.length === 3) [[0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].forEach(function (o) { out.push(norm(g[o[0]] + g[o[1]] + g[o[2]])); });
    return out.filter(function (x, i) { return x && out.indexOf(x) === i; });
  }
  // words a product can be found by in /pro/ only: its supplier's name and the model name at the supplier (staff data)
  function privWords(p) {
    var c = COST[p.img], si = supInfo(supOf(p));
    return [c && c.n, si && si.name].filter(Boolean).join(' ');
  }
  function supLabel(p) { var c = supOf(p), si = supInfo(c), n = COST[p.img] && COST[p.img].n; return c + (si && si.name ? ' · ' + si.name : '') + (n ? ' · ' + n : ''); }
  function search(q, max) {
    var n = norm(q); if (!n) return [];
    var vs = variants(q), out = [], words = String(q).split(/\s+/).map(norm).filter(function (w) { return w.length > 1; });
    var need = words.length > 1 ? Math.max(2, Math.ceil(words.length / 2)) : 1;
    LIST.forEach(function (p) {
      if (p.hide) return;
      var r = norm(p.r), score = -1;
      vs.forEach(function (v, i) { var b = i ? 5 : 0; if (r === v) score = Math.max(score, 100 - b); else if (r.indexOf(v) === 0) score = Math.max(score, 80 - b); else if (r.indexOf(v) >= 0) score = Math.max(score, 60 - b); });
      if (score >= 0) { out.push({ p: p, s: score }); return; }
      var pub = norm([p.he, p.fr, p.en].join(' ')), priv = norm(privWords(p));
      if (pub.indexOf(n) >= 0) score = 40;
      else if (priv && priv.indexOf(n) >= 0) score = 38;
      else if (words.length > 1) {
        // several words (Hebrew, French, supplier names mixed): the more words found, the higher
        var hay = pub + ' ' + priv + ' ' + norm(p.s), hit = words.filter(function (w) { return hay.indexOf(w) >= 0; }).length;
        if (hit >= Math.min(need, words.length)) score = 10 + Math.round(25 * hit / words.length);
      }
      if (score >= 0) out.push({ p: p, s: score });
    });
    out.sort(function (a, b) { return b.s - a.s || String(a.p.r).localeCompare(String(b.p.r)); });
    return out.slice(0, max || 60).map(function (x) { return x.p; });
  }
  function searchClients(q, n) {
    var k = norm(q), d = String(q || '').replace(/\D/g, ''); if (!k) return [];
    return clients.filter(function (c) { return norm(c.name + ' ' + c.city).indexOf(k) >= 0 || (d.length >= 3 && String(c.phone).replace(/\D/g, '').indexOf(d) >= 0); }).slice(0, n || 6);
  }
  function addItem(id, q) {
    var p = DATA[id]; if (!p) return false;
    q = Math.max(1, Math.min(99999, parseInt(q, 10) || 1));
    for (var i = 0; i < draft.items.length; i++) if (draft.items[i].id === id) { draft.items[i].q += q; touch(); toast(t('qtyUpdated') + ' — ' + p.r); return true; }
    draft.items.push({ id: id, q: q, r: p.r, s: p.s, img: p.img, nm: { he: p.he, fr: p.fr, en: p.en } });
    touch(); toast(t('added') + ' — ' + p.r);
    return true;
  }
  var money = function (n) { return Q.money(n, K.lang).replace(/ (?=₪)/g, '\u00a0'); };   // the ₪ sign never goes alone to the next line

  /* ---------- shell ---------- */
  var TOP = ['todo', 'clients', 'fourn', 'hist', 'cfg', 'edit'];   // 'edit' = l'éditeur de devis en plein écran, sans onglet : « Retour » ramène d'où l'on vient
  var NAV = ['todo', 'clients', 'fourn', 'hist', 'cfg'];
  var back = { k: 'todo' };
  var STEPS = ['items', 'client', 'sup', 'pay'];
  var cur = 'todo', step = 'items', view = { client: null, cq: '', cf: 'all', fv: 'orders', fsup: null }, pendingLink = null;
  function paneEl(k) { return root.querySelector('.pro > [data-pane="' + k + '"]'); }
  // Devis déplié dans la fiche client : les fonctions de l'éditeur (produits, lignes, paiements) dessinent dans ce conteneur au lieu de l'onglet éditeur.
  var inl = null;
  function P(k) { return inl && cur === 'clients' && inl.isConnected ? $('[data-ip="' + k + '"]', inl) : $('[data-pane="' + k + '"]'); }
  function shell() {
    root.innerHTML =
      '<div class="pro">' +
      '<div class="pro-backbar" data-backbar hidden><button class="btn" type="button" data-back>' + ic('back', 'pi-dir') + esc(t('backTo')) + '</button></div>' +
      '<div class="pro-top"><p class="pro-no" data-top></p><div class="pro-top-act"><button class="btn" type="button" data-cap>' + ic('camera') + esc(t('capBtn')) + '</button><button class="btn btn-dark" type="button" data-new>' + ic('file-plus') + esc(t('newQuote')) + '</button></div></div>' +
      '<nav class="pro-tabs" role="tablist">' + NAV.map(function (k) { return '<button type="button" role="tab" data-tab="' + k + '" aria-selected="false">' + ic(TABI[k]) + esc(t('tab_' + k)) + '<span class="pro-badge" data-tbadge="' + k + '" hidden></span></button>'; }).join('') + '</nav>' +
      TOP.map(function (k) { return '<section class="pro-pane" data-pane="' + k + '" role="tabpanel" hidden></section>'; }).join('') +
      '</div>';
    $$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-tab'); if (k === 'clients') view.client = null; show(k); }); });
    $('[data-back]').addEventListener('click', function () { show(back.k === 'edit' ? 'todo' : back.k, true); });
    $('[data-new]').addEventListener('click', function () { newQuote(''); });
    root.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-tip]'); if (!b) return; var tt = b.nextElementSibling; if (tt) { tt.hidden = !tt.hidden; b.setAttribute('aria-expanded', String(!tt.hidden)); } });
    $('[data-cap]').addEventListener('click', function () { openCapture({}); });
  }
  function newQuote(clientId) {
    if (draft.items.length && !draft.saved && !confirm(t('confirmNew'))) return;
    draft = blank(); if (clientId) { draft.client_id = clientId; syncC(draft); }
    touch(); show('items'); toast(t('newDone'));
    var q = $('[data-q]'); if (q) q.focus();
  }
  function loadOrder(id) {   // met un devis enregistré dans le brouillon courant (celui que l'éditeur et la fiche client modifient)
    var o = orderById(id); if (!o) { toast(t('notFound'), true); return false; }
    if (draft.items.length && !draft.saved && draft.id !== id && !confirm(t('confirmReplace'))) return false;
    markSeen(id);
    if (draft.id === id && draft.saved) return true;
    draft = normalize(clone(o)); syncC(draft); if (draft.source === 'site' && !draft.from) draft.from = draft.c.name || draft.id;
    save(LS.draft, draft); return true;
  }
  function openOrder(id, st) { if (!loadOrder(id)) return false; show(st || 'items'); return true; }
  function openClient(id) { view.client = id; view.q = null; show('clients'); }
  function show(k, noScroll) {
    if (STEPS.indexOf(k) >= 0) { step = k; k = 'edit'; }
    if (k === 'edit' && cur !== 'edit') back = { k: cur };
    cur = k; try { sessionStorage.setItem(LS.tab, k === 'edit' ? step : k); } catch (e) { }
    $$('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === k)); });
    TOP.forEach(function (x) { paneEl(x).hidden = x !== k; });
    var pro = $('.pro'); if (pro) pro.classList.toggle('is-edit', k === 'edit'); var bb = $('[data-backbar]'); if (bb) bb.hidden = k !== 'edit';
    render(k);
    if (!noScroll) window.scrollTo({ top: Math.max(0, root.getBoundingClientRect().top + window.scrollY - 90), behavior: 'smooth' });
  }
  function render(k) {
    if (k === 'todo') renderTodo(); else if (k === 'clients') renderClients(); else if (k === 'hist') renderHist(); else if (k === 'fourn') renderFourn(); else if (k === 'edit') renderEdit(); else renderCfg();
    renderTop();
  }
  function renderTop() {
    // Le lecteur des devis papier tourne sur le PC : n'en parler que s'il marche ou si une photo l'attend (Raphaël, 16/12 : « superflu »).
    var wait = docs.some(function (d) { return d.ai_state === 'pending' || d.ai_state === 'running'; });
    var agent = cloud.staff && (agentOnline() || wait) ? ' · <span class="pro-cloud ' + (agentOnline() ? 'on' : 'off') + '">' + esc(agentOnline() ? t('agentOn') : t('agentOff')) + '</span>' : '';
    // Sans compte, les devis enregistrés en ligne n'apparaissent pas : le badge devient le chemin vers la connexion (Raphaël, 16/12).
    $('[data-top]').innerHTML = !DB ? agent : cloud.staff ? '<span class="pro-cloud ' + (cloud.err ? 'bad' : 'on') + '">' + esc(cloud.err ? t('cloudErr') : t('cloudOn')) + '</span>' + agent
      : '<button type="button" class="pro-cloud bad" data-login-go>' + esc(t('loginGo')) + '</button>';
    var lg = $('[data-login-go]'); if (lg) lg.onclick = function () { show('cfg'); };
    var L = todoLists(), n = L.read.length + L.review.length + L.check.length + L.send.length + L.follow.length + L.order.length + L.pay.length + L.tasks.filter(function (x) { return x.late; }).length;
    var bt = $('[data-tbadge="todo"]'); bt.textContent = n; bt.hidden = !n;
    var nf = fournRows().filter(function (r) { return r.po.st === 'todo'; }).length, bf = $('[data-tbadge="fourn"]'); bf.textContent = nf; bf.hidden = !nf;
    var nr = newRequests(), bh = $('[data-tbadge="hist"]'); bh.textContent = nr ? '+' + nr : orders.length; bh.hidden = !orders.length; bh.classList.toggle('new', !!nr);
    var bc = $('[data-tbadge="clients"]'); bc.textContent = clients.length; bc.hidden = !clients.length;
  }

  /* ---------- to do ---------- */
  function poPending(o) { var g = split(full(o)); return g.length && g.some(function (x) { var p = (o.po || {})[x.code]; return !p || p.st === 'todo'; }); }
  function todoLists() {
    var L = { read: [], review: [], check: [], send: [], follow: [], order: [], pay: [], tasks: [] };
    docs.forEach(function (d) { if (d.kind !== 'bill' && (d.ai_state === 'pending' || d.ai_state === 'running' || d.ai_state === 'error')) L.read.push(d); });
    var reading = {}; L.read.forEach(function (d) { if (d.order_id) reading[d.order_id] = 1; });
    orders.forEach(function (o) {
      if (o.status === 'cancelled' || reading[o.id]) return;
      if (o.ai && o.ai.review) { L.review.push(o); return; }
      if (o.status === 'check') L.check.push(o);
      else if ((o.status === 'quote' || o.status === 'draft') && o.items.length) L.send.push(o);
      if (o.status === 'sent' && ageDays(o.lastFollow || o.sentAt || o.updated) >= Math.max(0, cfg.followDays)) L.follow.push(o);
      if (o.status === 'confirmed' && poPending(o)) L.order.push(o);
      if (billable(o) && dueOf(o) > 0) L.pay.push(o);
    });
    var td = today();
    clients.forEach(function (c) { c.tasks.forEach(function (tk) { if (!tk.done) L.tasks.push({ c: c, tk: tk, late: !!tk.due && tk.due <= td }); }); });
    L.tasks.sort(function (a, b) { return (a.tk.due || '9999') < (b.tk.due || '9999') ? -1 : 1; });
    return L;
  }
  // Un devis tombe dans un ou plusieurs paniers ; le résumé du tableau et les filtres de « Devis » lisent cette seule règle.
  var OPENST = ['draft', 'quote', 'sent', 'check'];
  function lastNews(o) { return o.lastFollow || o.sentAt || o.updated || o.date; }
  function bucketsOf(o) {
    var b = {}, tot = totalOf(o), paid = paidOf(o);
    if (o.status === 'cancelled') { b.lost = 1; return b; }
    if (OPENST.indexOf(o.status) >= 0 && o.items.length) { b.open = 1; if (o.status === 'sent' || o.status === 'check') b[ageDays(lastNews(o)) >= cfg.sleepDays ? 'sleep' : 'wait'] = 1; }
    if (billable(o)) { b.won = 1; if (dueOf(o) > 0) b.due = 1; if (paid > 0 && paid + 0.5 < tot) b.part = 1; if (tot && paid + 0.5 >= tot) b.paid = 1; }
    return b;
  }
  var BK = ['open', 'wait', 'sleep', 'won', 'due', 'part', 'paid', 'lost'];
  // Marge d'un devis accepté (réservée au personnel connecté : les coûts ne sont chargés que pour lui, jamais dans un devis partagé) : costTotals sur les lignes dont le coût est connu.
  function marginOf(o) { var f = full(o), C = costTotals(f, Q.totals(f)); return { mg: C.any ? C.margin : 0, net: C.any ? C.margin + C.cost : 0, miss: C.miss, any: C.any }; }
  function summary() {
    var r = {}, m = today().slice(0, 7), cash = {}, g = { mm: 0, mt: 0, nm: 0, nt: 0, netm: 0, nett: 0, cm: 0, miss: 0, v: { out: 0, inn: 0, n: 0, miss: 0 } };
    BK.forEach(function (k) { r[k] = { n: 0, sum: 0 }; });
    orders.forEach(function (o) {
      var b = bucketsOf(o);
      Object.keys(b).forEach(function (k) { r[k].n++; r[k].sum += k === 'due' ? dueOf(o) : k === 'part' ? paidOf(o) : totalOf(o); });
      if (b.won && showCost()) { var x = marginOf(o); if (x.any) { g.mt += x.mg; g.nett += x.net; g.nt++; if (String(o.acceptedAt || o.date || '').slice(0, 7) === m) { g.mm += x.mg; g.netm += x.net; g.cm += x.net - x.mg; g.nm++; } } g.miss += x.miss;
        if (String(o.acceptedAt || o.date || '').slice(0, 7) === m) { var f = full(o), V = vatCalc(f, Q.totals(f)); g.v.out += V.out; g.v.inn += V.inn; g.v.n++; g.v.miss += V.miss; } }
      (o.payments || []).forEach(function (p) { if (String(p.date || '').slice(0, 7) === m) { var k = PM.indexOf(p.method) >= 0 ? p.method : 'other'; cash[k] = (cash[k] || 0) + (+p.amount || 0); } });
    });
    r.month = cash; r.mg = g; return r;
  }
  /* Résumé du tableau de bord (Raphaël, 29/12 : « les résumés […] c'est trop embrouillant ») : trois groupes titrés, une icône et une
     couleur par chiffre — devis (en cours, en attente, endormis), argent (à encaisser, acomptes, entré ce mois), marge et TVA (achats =
     ce qui sort, marge, TVA à mettre de côté). Sur un téléphone chaque carte devient une ligne : icône, libellé, montant. */
  function summaryHtml() {
    var r = summary(), c = r.month, mon = 0, g = r.mg;
    Object.keys(c).forEach(function (k) { mon += c[k]; });
    var card = function (k, icon, val, lab, sub, cls) {
      var go = BK.indexOf(k) >= 0 || k === 'month', tag = go ? 'button' : 'div';
      return '<' + tag + (go ? ' type="button" data-bucket="' + k + '"' : '') + ' class="pro-kpi pro-sum-' + k + (cls ? ' ' + cls : '') + '"><span class="pro-kpi-i">' + ic(icon) + '</span><b>' + val + '</b><span class="pro-kpi-l">' + esc(lab) + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</' + tag + '>';
    };
    var n = function (k) { return esc(t('nQuotes').replace('{n}', r[k].n)); };
    var grp = function (icon, title, cards) { return '<section class="pro-sumg"><h3 class="pro-sumh">' + ic(icon) + esc(t(title)) + '</h3><div class="pro-kgrid">' + cards + '</div></section>'; };
    var methods = PMO.filter(function (k) { return c[k]; }).map(function (k) { return esc(t('pm_' + k)) + ' ' + money(round2(c[k])); }).join(' · ');
    var pct = g.netm > 0 ? Math.round(g.mm / g.netm * 100) + '% · ' : '';
    return '<div class="pro-dash">' +
      grp('file-text', 'g_quotes', card('open', 'file-text', money(r.open.sum), t('b_open'), n('open')) + card('wait', 'hourglass', money(r.wait.sum), t('b_wait'), n('wait')) + card('sleep', 'moon', money(r.sleep.sum), t('b_sleep'), n('sleep'))) +
      grp('wallet', 'g_money', card('due', 'alert', money(r.due.sum), t('b_due'), n('due')) + card('part', 'coins', money(r.part.sum), t('b_part'), n('part')) + card('month', 'in', money(round2(mon)), t('b_month'), methods)) +
      (showCost() ? grp('trend', 'g_profit',
        card('buy', 'out', money(round2(g.cm)), t('b_buy'), esc(t('nQuotes').replace('{n}', g.nm))) +
        card('mg', 'trend', money(round2(g.mm)), t('mgMonth'), pct + esc(t('mgTotalS').replace('{x}', money(round2(g.mt)))) + (g.miss ? ' · ' + esc(t('mgMiss').replace('{n}', g.miss)) : ''), g.mm < 0 ? 'neg' : '') +
        card('vat', 'piggy', money(round2(g.v.out - g.v.inn)), t('vatMonth'), esc(fill(t('vatSub'), { out: money(round2(g.v.out)), 'in': money(round2(g.v.inn)) })) + (g.v.miss ? ' · ' + esc(t('vatMiss').replace('{n}', g.v.miss)) : ''))) : '') +
      '</div>';
  }
  function orderLine(o, extra, actions) {
    return '<li class="pro-todo-i" data-oid="' + esc(o.id) + '"><div class="pro-todo-t"><button type="button" class="link pro-todo-open" data-open="' + esc(o.id) + '">' + esc(oName(o) || t('noName')) + '</button>' +
      '<small><bdi>' + esc(o.id) + '</bdi> · ' + money(totalOf(o)) + (extra ? ' · ' + extra : '') + '</small></div><div class="pro-todo-a">' + (actions || '') + '</div></li>';
  }
  function renderTodo() {
    var pane = paneEl('todo'), L = todoLists();
    var h = summaryHtml();
    if (DB && !cloud.staff) h += '<p class="note pro-private">' + esc(t('todoLocal')) + ' <button class="link" type="button" data-go="cfg">' + esc(t('tab_cfg')) + '</button></p>';
    var SECI = { read: 'sparkles', review: 'eye', check: 'globe', send: 'send', follow: 'bell', order: 'truck', pay: 'banknote', tasks: 'list-checks' };
    var sec = function (id, title, items) { return items ? '<section class="pro-todo" id="todo-' + id + '"><h3>' + ic(SECI[id]) + esc(title) + '</h3><ul>' + items + '</ul></section>' : ''; };
    var stale = cloud.staff && !agentOnline();
    h += sec('read', t('tRead'), L.read.map(function (d) {
      var o = orderById(d.order_id), who = (o && oName(o)) || d.name || t('noName');
      var st = d.ai_state === 'error' ? '<em class="err">' + esc(t('aiFail')) + (d.ai_note ? ' : ' + esc(d.ai_note) : '') + '</em>' : esc(d.ai_state === 'running' ? t('aiRunning') : t('aiPending')) + ' · ' + esc(fmtDT(d.created_at));
      return '<li class="pro-todo-i"><div class="pro-todo-t"><b>' + esc(who) + '</b><small>' + st + (d.ai_state !== 'error' && stale ? ' · <em class="err">' + esc(t('agentStale')) + '</em>' : '') + '</small></div>' +
        '<div class="pro-todo-a"><button class="btn" type="button" data-doc="' + esc(d.id) + '">' + ic('eye') + esc(t('docSee')) + '</button>' +
        (d.ai_state === 'error' ? '<button class="btn" type="button" data-reread="' + esc(d.id) + '">' + ic('refresh') + esc(t('aiRetry')) + '</button>' : '') +
        (o ? '<button class="btn" type="button" data-open="' + esc(o.id) + '">' + ic('pencil') + esc(t('aiManual')) + '</button>' : '') + '</div></li>';
    }).join(''));
    h += sec('review', t('tReview'), L.review.map(function (o) { var u = o.items.filter(function (x) { return x.nf || x.chk; }).length; return orderLine(o, '<span class="pro-src">' + esc(t('srcPaper')) + '</span>' + (u ? ' <em class="err">' + esc(t('unresolvedShort').replace('{n}', u)) + '</em>' : ''), '<button class="btn btn-dark" type="button" data-open="' + esc(o.id) + '">' + ic('eye') + esc(t('aiCheckBtn')) + '</button>'); }).join(''));
    h += sec('check', t('tCheck'), L.check.map(function (o) { return orderLine(o, '<span class="pro-src' + (seen[o.id] ? '' : ' new') + '">' + esc(seen[o.id] ? t('srcSite') : t('isNew')) + '</span>', '<button class="btn" type="button" data-open="' + esc(o.id) + '">' + ic('edit') + esc(t('open')) + '</button>'); }).join(''));
    h += sec('send', t('tSend'), L.send.map(function (o) { return orderLine(o, esc(fmtD(o.updated || o.date)), '<button class="btn" type="button" data-open="' + esc(o.id) + '" data-st="client">' + ic('send') + esc(t('sendOpen')) + '</button>'); }).join(''));
    h += sec('follow', t('tFollow'), L.follow.map(function (o) {
      return orderLine(o, esc(t('sentAgo').replace('{n}', ageDays(o.sentAt || o.updated))) + (o.follows ? ' · ' + esc(t('followed').replace('{n}', o.follows)) : ''),
        '<button class="btn btn-wa" type="button" data-follow="' + esc(o.id) + '">' + ic('chat') + esc(t('followBtn')) + '</button><button class="btn" type="button" data-setst="confirmed" data-id="' + esc(o.id) + '">' + ic('check-circle') + esc(t('st_confirmed')) + '</button><button class="btn" type="button" data-setst="cancelled" data-id="' + esc(o.id) + '">' + ic('x-circle') + esc(t('lostBtn')) + '</button>');
    }).join(''));
    h += sec('order', t('tOrder'), L.order.map(function (o) { return orderLine(o, '', '<button class="btn" type="button" data-go="fourn">' + ic('truck') + esc(t('tab_fourn')) + '</button>'); }).join(''));
    h += sec('pay', t('tPay'), L.pay.map(function (o) { return orderLine(o, '<b class="err">' + esc(t('dueShort')) + ' ' + money(dueOf(o)) + '</b>', '<button class="btn" type="button" data-open="' + esc(o.id) + '" data-st="pay">' + ic('banknote') + esc(t('payAddBtn')) + '</button>'); }).join(''));
    h += sec('tasks', t('tTasks'), L.tasks.map(function (x) {
      return '<li class="pro-todo-i' + (x.late ? ' late' : '') + '"><label class="pro-task-chk"><input type="checkbox" data-tdone="' + esc(x.c.id) + '|' + esc(x.tk.id) + '"><span>' + esc(x.tk.text) + '</span></label>' +
        '<div class="pro-todo-a"><small>' + (x.tk.due ? esc(fmtD(x.tk.due + 'T12:00:00')) : '') + '</small><button type="button" class="link" data-client="' + esc(x.c.id) + '">' + esc(x.c.name || t('noName')) + '</button></div></li>';
    }).join(''));
    if (!L.read.length && !L.review.length && !L.check.length && !L.send.length && !L.follow.length && !L.order.length && !L.pay.length && !L.tasks.length)
      h += '<div class="pro-empty"><p class="lead">' + esc(orders.length || clients.length ? t('todoNone') : t('todoStart')) + '</p><div class="pro-send"><button class="btn" type="button" data-cap2>' + ic('camera') + esc(t('capBtn')) + '</button><button class="btn btn-dark" type="button" data-new2>' + ic('file-plus') + esc(t('newQuote')) + '</button></div></div>';
    pane.innerHTML = h;
    bindCommon(pane);
    $$('[data-bucket]', pane).forEach(function (b) { b.addEventListener('click', function () { view.bucket = b.getAttribute('data-bucket') === 'month' ? 'paid' : b.getAttribute('data-bucket'); show('hist'); }); });
    $$('[data-follow]', pane).forEach(function (b) { b.addEventListener('click', function () { followUp(b.getAttribute('data-follow')); }); });
    $$('[data-setst]', pane).forEach(function (b) { b.addEventListener('click', function () { setStatus(b.getAttribute('data-id'), b.getAttribute('data-setst')); renderTodo(); renderTop(); }); });
    $$('[data-tdone]', pane).forEach(function (b) { b.addEventListener('change', function () { var p = b.getAttribute('data-tdone').split('|'); taskDone(p[0], p[1], b.checked); setTimeout(function () { renderTodo(); renderTop(); }, 350); }); });
    var c2 = $('[data-cap2]', pane); if (c2) c2.addEventListener('click', function () { openCapture({}); });
    var n2 = $('[data-new2]', pane); if (n2) n2.addEventListener('click', function () { newQuote(''); });
  }
  function bindCommon(box) {
    $$('[data-open]', box).forEach(function (b) { b.addEventListener('click', function () { openOrder(b.getAttribute('data-open'), b.getAttribute('data-st')); }); });
    $$('[data-client]', box).forEach(function (b) { b.addEventListener('click', function () { openClient(b.getAttribute('data-client')); }); });
    $$('[data-doc]', box).forEach(function (b) { b.addEventListener('click', function () { openDoc(b.getAttribute('data-doc')); }); });
    $$('[data-reread]', box).forEach(function (b) { b.addEventListener('click', function () { reread(b.getAttribute('data-reread')); }); });
    $$('[data-go]', box).forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-go')); }); });
  }
  function setStatus(id, st) {
    var o = orderById(id); if (!o) return;
    o.status = st; o.updated = nowIso(); o.synced = false; if (st === 'sent' && !o.sentAt) o.sentAt = o.updated; if (billable(o) && !o.acceptedAt) o.acceptedAt = o.updated;
    saveOrders(); if (draft.id === id) { draft.status = st; draft.sentAt = o.sentAt; save(LS.draft, draft); }
    pushOrder(o); toast(t('savedOk') + ' · ' + t('st_' + st));
  }
  function fill(s, o) { return String(s || '').replace(/\{(\w+)\}/g, function (m, k) { return o[k] != null ? o[k] : ''; }); }
  function followText(o) {
    var f = full(syncC(normalize(clone(o)))), lang = o.lang || 'he';
    return fill(cfg.followMsg || (PT.followDef && PT.followDef[lang]) || t('followMsgDef'), { name: o.c.name || '', id: o.id, date: fmtD(o.sentAt || o.date), link: Q.linkFor(f) });
  }
  function followUp(id) {
    var o = orderById(id); if (!o) return;
    var msg = followText(o);
    o.lastFollow = nowIso(); o.follows = (o.follows || 0) + 1; o.updated = o.lastFollow; o.synced = false; saveOrders(); pushOrder(o);
    window.open(Q.wa(o.c.phone, msg), '_blank', 'noopener');
    renderTodo(); renderTop();
  }
  function taskDone(cid, tid, done) {
    var c = clientById(cid); if (!c) return;
    c.tasks.forEach(function (tk) { if (tk.id === tid) { tk.done = !!done; tk.doneAt = done ? nowIso() : ''; } });
    saveClient(c); toast(done ? t('taskDoneOk') : t('savedOk'));
  }

  /* ---------- customers list + customer file ---------- */
  function clientStats(c) {
    var os = ordersOf(c.id), due = 0, follow = false, last = ts(c.updated);
    os.forEach(function (o) { if (billable(o)) due += dueOf(o); if (o.status === 'sent' && ageDays(o.lastFollow || o.sentAt || o.updated) >= cfg.followDays) follow = true; last = Math.max(last, ts(o.updated || o.date)); });
    var open = os.filter(function (o) { return o.status !== 'cancelled' && o.status !== 'delivered'; }).length;
    var tasks = c.tasks.filter(function (x) { return !x.done; }).length;
    return { n: os.length, due: round2(due), follow: follow, last: last, open: open, tasks: tasks };
  }
  /* Tableau des clients sur le modèle du CRM de Melissa (Raphaël, 16/12 : « le même type de tableau que pour les clients
     de Mélissa ») : une ligne par client, pastille d'état, montants alignés, tri par colonne, total en pied ; un toucher
     déplie la fiche sous la ligne. L'état d'un client se lit sur ses devis par bucketsOf (même règle que le résumé). */
  var CST = ['due', 'wait', 'sleep', 'paid', 'none', 'arch'];   // 'arch' : clients archivés, cachés tant que cette pastille n'est pas choisie
  function clientRow(c) {
    var os = ordersOf(c.id), b = {}, amt = 0, pot = 0, paid = 0, due = 0, mg = 0, miss = 0, any = false, last = ts(c.updated), sc = showCost();
    os.forEach(function (o) { var k = bucketsOf(o); Object.keys(k).forEach(function (x) { b[x] = 1; }); if (billable(o)) { amt += totalOf(o); due += dueOf(o); if (sc) { var m = marginOf(o); mg += m.mg; miss += m.miss; any = any || m.any; } } else if (k.open) pot += totalOf(o); paid += paidOf(o); last = Math.max(last, ts(o.updated || o.date)); });
    var st = c.archived ? 'arch' : due > 0 ? 'due' : b.wait ? 'wait' : b.sleep ? 'sleep' : b.paid ? 'paid' : 'none';
    return { c: c, st: st, amt: round2(amt), pot: round2(pot), paid: round2(paid), due: round2(due), mg: round2(mg), mgMiss: miss, mgAny: any, last: last, n: os.length };
  }
  function renderClients() {
    var pane = paneEl('clients');
    if (view.client === 'new' || view.edit) return renderClientFile(pane);
    view.cs = view.cs || []; view.sort = view.sort || { k: 'last', d: -1 };
    pane.innerHTML = '<div class="pro-hbar pro-cbar"><input type="search" data-cq autocomplete="off" value="' + esc(view.cq) + '" placeholder="' + esc(t('cSearch')) + '" aria-label="' + esc(t('cSearch')) + '">' +
      '<button class="btn btn-dark" type="button" data-cnew>' + ic('user-plus') + esc(t('cNew')) + '</button></div>' +
      '<div class="pro-chips" role="group">' + CST.map(function (k) { return '<button type="button" class="pro-chip" data-cst="' + k + '" aria-pressed="' + (view.cs.indexOf(k) >= 0) + '"><span class="pro-dot d-' + k + '"></span>' + esc(t('cs_' + k)) + '</button>'; }).join('') + '</div>' +
      '<div class="pro-ctab" data-clist></div>';
    $('[data-cq]', pane).addEventListener('input', function (e) { view.cq = e.target.value; drawClients(); });
    $$('[data-cst]', pane).forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-cst'), i = view.cs.indexOf(k); if (i >= 0) view.cs.splice(i, 1); else view.cs.push(k); b.setAttribute('aria-pressed', String(i < 0)); drawClients(); }); });
    $('[data-cnew]', pane).addEventListener('click', function () { view.client = 'new'; renderClients(); });
    drawClients();
  }
  function crowInner(x, open) {
    var c = x.c;
    return '<span class="c-date">' + esc(x.last ? fmtD(new Date(x.last).toISOString()) : '') + '</span><span class="c-dot"><span class="pro-dot d-' + x.st + '" title="' + esc(t('cs_' + x.st)) + '"></span></span>' +
      '<span class="c-name">' + esc(c.name || c.phone || t('noName')) + (c.city ? ' <small>' + esc(c.city) + '</small>' : '') + '</span>' +
      '<span class="c-num">' + (x.amt ? money(x.amt) : x.pot ? '<small class="c-pot">' + money(x.pot) + '</small>' : '—') + '</span>' +
      '<span class="c-num c-paid">' + (x.paid ? money(x.paid) : '—') + '</span>' +
      '<span class="c-num ' + (x.due > 0 ? 'c-due' : 'c-ok') + '">' + money(x.due) + '</span>' + (showCost() ? '<span class="c-num c-mg' + (x.mg < 0 ? ' c-due' : '') + '">' + (x.mgAny ? money(x.mg) + (x.mgMiss ? '*' : '') : '—') + '</span>' : '') + '<span class="c-chev">' + (open ? '▾' : '▸') + '</span>';
  }
  var lastCl = [];
  function drawClients() {
    var pane = paneEl('clients'), box = $('[data-clist]', pane);
    if (!clients.length) {
      box.innerHTML = '<div class="pro-empty"><p class="lead">' + esc(t('cEmpty')) + '</p><div class="pro-send"><button class="btn" type="button" data-cap3>' + ic('camera') + esc(t('capBtn')) + '</button></div></div>';
      $('[data-cap3]', box).addEventListener('click', function () { openCapture({}); }); return;
    }
    var k = norm(view.cq), d = view.cq.replace(/\D/g, ''), so = view.sort, sc = showCost();
    box.classList.toggle('has-mg', sc);
    var list = clients.map(clientRow).filter(function (x) {
      if (k && !(norm(x.c.name + ' ' + x.c.city + ' ' + x.c.email).indexOf(k) >= 0 || (d.length >= 3 && String(x.c.phone).replace(/\D/g, '').indexOf(d) >= 0))) return false;
      return view.cs.length ? view.cs.indexOf(x.st) >= 0 : x.st !== 'arch';
    }).sort(function (a, b) {
      if (so.k === 'name') return String(a.c.name || '').localeCompare(String(b.c.name || '')) * so.d;
      if (so.k === 'st') return (CST.indexOf(a.st) - CST.indexOf(b.st)) * so.d;
      return ((a[so.k] || 0) - (b[so.k] || 0)) * so.d;
    });
    lastCl = list.map(function (x) { return x.c; });
    var th = function (key, label, cls) { return '<button type="button" class="' + (cls || '') + '" data-sort="' + key + '">' + esc(label) + (so.k === key ? (so.d > 0 ? ' ▲' : ' ▼') : '') + '</button>'; };
    var h = '<div class="pro-crow2 head">' + th('last', t('date'), 'c-date') + th('st', '', 'c-dot') + th('name', t('c_name')) + th('amt', t('total'), 'c-num') + th('paid', t('payPaid'), 'c-num c-paid') + th('due', t('payDue'), 'c-num') + (sc ? th('mg', t('mgCol'), 'c-num c-mg') : '') + '<span></span></div>';
    if (!list.length) h += '<p class="lead">' + esc(t('noMatch')) + '</p>';
    var sum = { amt: 0, paid: 0, due: 0, pot: 0, mg: 0 }, star = false;
    list.forEach(function (x) {
      var c = x.c, open = view.client === c.id;
      sum.amt += x.amt; sum.paid += x.paid; sum.due += x.due; sum.pot += x.pot; sum.mg += x.mg; star = star || !!x.mgMiss;
      h += '<div class="pro-cgroup' + (open ? ' open' : '') + '" data-cg="' + esc(c.id) + '"><button type="button" class="pro-crow2" data-crow="' + esc(c.id) + '" aria-expanded="' + open + '">' + crowInner(x, open) + '</button>' +
        (open ? '<div class="pro-cdetail" data-cdetail></div>' : '') + '</div>';
    });
    if (list.length) h += '<div class="pro-crow2 foot"><span class="c-date"></span><span class="c-dot"></span><span>' + esc(t('cTotal').replace('{n}', list.length)) + (sum.pot ? ' <small class="c-pot">' + esc(t('b_open')) + ' ' + money(sum.pot) + '</small>' : '') + '</span>' +
      '<span class="c-num" data-ft="amt">' + money(sum.amt) + '</span><span class="c-num c-paid" data-ft="paid">' + money(sum.paid) + '</span><span class="c-num ' + (sum.due > 0 ? 'c-due' : 'c-ok') + '" data-ft="due">' + money(sum.due) + '</span>' + (sc ? '<span class="c-num c-mg" data-ft="mg">' + money(sum.mg) + '</span>' : '') + '<span></span></div>' + (sc && star ? '<p class="pro-tipline">' + esc(t('mgStar')) + '</p>' : '');
    box.innerHTML = h;
    $$('[data-sort]', box).forEach(function (b) { b.addEventListener('click', function () { var key = b.getAttribute('data-sort'); view.sort = { k: key, d: view.sort.k === key ? -view.sort.d : (key === 'name' || key === 'st' ? 1 : -1) }; drawClients(); }); });
    $$('[data-crow]', box).forEach(function (b) { b.addEventListener('click', function () { var id = b.getAttribute('data-crow'); view.client = view.client === id ? null : id; view.q = null; view.edit = false; drawClients(); }); });
    var det = $('[data-cdetail]', box); if (det) renderClientFile(det);
  }
  function clientForm(c) {
    var f = function (k, type, extra) { return '<label class="fld"><span>' + esc(t('c_' + k)) + '</span><input name="' + k + '" type="' + type + '" value="' + esc(c[k] || '') + '"' + (extra || '') + '></label>'; };
    return '<form class="pro-client" data-clform novalidate><div class="pro-grid2">' + f('name', 'text', ' autocomplete="off" required') + f('phone', 'tel', ' inputmode="tel" dir="ltr" autocomplete="off"') +
      f('email', 'email', ' dir="ltr" autocomplete="off"') + f('city', 'text') + '</div>' + f('address', 'text') +
      '<div class="pro-send"><button class="btn btn-dark" type="submit">' + ic('save') + esc(t('cSave')) + '</button><button class="btn" type="button" data-clcancel>' + ic('x') + esc(t('cancel')) + '</button></div><p class="note" data-clmsg aria-live="polite"></p></form>';
  }
  function bindClientForm(pane, c, isNew) {
    var form = $('[data-clform]', pane), msg = $('[data-clmsg]', pane);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = {}; CF.forEach(function (k) { v[k] = (form[k].value || '').trim(); });
      if (!v.name && !v.phone) { msg.textContent = t('cNeedName'); msg.className = 'note err'; form.name.focus(); return; }
      var dup = clientByPhone(v.phone, c.id);
      if (dup && !confirm(t('cDupPhone').replace('{name}', dup.name || dup.phone))) { view.client = dup.id; renderClients(); return; }
      CF.forEach(function (k) { c[k] = v[k]; });
      saveClient(c, true); toast(t('savedOk'));
      if (draft.client_id === c.id) { syncC(draft); save(LS.draft, draft); }
      view.client = c.id; view.edit = false; renderClients(); renderTop();
    });
    $('[data-clcancel]', pane).addEventListener('click', function () { view.edit = false; if (isNew) view.client = null; renderClients(); });
    form.name.focus();
  }
  function docsOfClient(id) { var os = {}; ordersOf(id).forEach(function (o) { os[o.id] = 1; }); return docs.filter(function (d) { return d.client_id === id || (d.order_id && os[d.order_id]); }); }
  function docsOfOrder(id) { return id ? docs.filter(function (d) { return d.order_id === id; }) : []; }
  function proofIds(o) { var m = {}; ((o && o.payments) || []).forEach(function (p) { if (p.doc) m[p.doc] = 1; }); return m; }   // payment proofs are documents of the quote too
  function docRow(d) {
    var st = d.ai_state === 'pending' || d.ai_state === 'running' ? ' · ' + esc(t('aiPending')) : d.ai_state === 'error' ? ' · <em class="err">' + esc(t('aiFail')) + '</em>' : '';
    return '<li class="pro-drow" data-dr="' + esc(d.id) + '"><button type="button" class="pro-docrow" data-doc="' + esc(d.id) + '"><span class="pro-docico" aria-hidden="true">' + (d.mime === 'application/pdf' ? 'PDF' : 'IMG') + '</span><span>' + esc(d.name || d.id) + '<small>' + esc(fmtDT(d.created_at)) + st + '</small></span></button>' +
      '<span class="pro-hact"><button class="link" type="button" data-drn>' + ic('pencil') + esc(t('docRename')) + '</button><button class="link danger" type="button" data-drd>' + ic('trash') + esc(t('delete')) + '</button></span></li>';
  }
  function bindDocs(box) {
    $$('[data-dr]', box).forEach(function (li) {
      var id = li.getAttribute('data-dr'), d = docById(id); if (!d) return;
      $('[data-drd]', li).addEventListener('click', function () { deleteDoc(id, renderClients); });
      $('[data-drn]', li).addEventListener('click', function () {
        li.innerHTML = '<form class="pro-docren" novalidate><input type="text" name="n" value="' + esc(d.name || '') + '" maxlength="200" aria-label="' + esc(t('docRename')) + '"><button class="btn btn-dark" type="submit">' + ic('save') + esc(t('cSave')) + '</button><button class="btn" type="button" data-drc>' + ic('x') + esc(t('cancel')) + '</button></form>';
        var f = $('form', li); f.n.focus(); f.n.select();
        f.addEventListener('submit', function (e) { e.preventDefault(); renameDoc(id, f.n.value, renderClients); });
        $('[data-drc]', li).addEventListener('click', renderClients);
      });
    });
  }
  /* Devis déplié dans la fiche client (Raphaël, 16/12 : « dérouler les devis, voir la liste des éléments, composer, modifier, directement depuis cet espace »).
     Le devis ouvert devient le brouillon courant : l'éditeur de lignes (renderItems / drawLines), les paiements (renderPay) et l'enregistrement
     (touch → upsert → pushOrder) sont ceux de l'onglet éditeur, simplement dessinés dans ce bloc (voir P()). */
  function qSummary(o) {
    return '<span>' + esc(fmtD(o.date)) + '</span><b class="pro-qtot">' + money(totalOf(o)) + '</b>' + stBadge(o.status) + ' ' + payBadge(o) + (o.source === 'paper' ? ' <span class="pro-src">' + esc(t('srcPaper')) + '</span>' : '');
  }
  function qItem(o) {
    var open = view.q === o.id;
    return '<li class="pro-qi' + (open ? ' open' : '') + '" data-qi="' + esc(o.id) + '"><button type="button" class="pro-qhead" data-qtoggle="' + esc(o.id) + '" aria-expanded="' + open + '"><bdi>' + esc(o.id) + '</bdi><span class="pro-qsum" data-qsum>' + qSummary(o) + '</span><span class="c-chev" aria-hidden="true">' + (open ? '▾' : '▸') + '</span></button>' + poBarEl(o) + (open ? '<div class="pro-qbody" data-qbody></div>' : '') + '</li>';
  }
  function inlSync() {   // après chaque modification dans un devis déplié : l'en-tête, les chiffres de la fiche et la ligne du tableau suivent
    if (!inl || !inl.isConnected || cur !== 'clients') return;
    var o = orderById(draft.id), li = inl.closest('[data-qi]'), c = o && clientById(o.client_id); if (!o || !li) return;
    var sm = $('[data-qsum]', li); if (sm) sm.innerHTML = qSummary(o);
    var row = c && $('[data-crow="' + c.id + '"]'); if (row) row.innerHTML = crowInner(clientRow(c), true);
    var ft = $('.pro-crow2.foot'), sm2 = { amt: 0, paid: 0, due: 0, mg: 0 };
    if (ft) {   // le pied du tableau suit aussi
      lastCl.forEach(function (k) { var x = clientRow(k); sm2.amt += x.amt; sm2.paid += x.paid; sm2.due += x.due; sm2.mg += x.mg; });
      $$('[data-ft]', ft).forEach(function (e) { var k = e.getAttribute('data-ft'); e.textContent = money(sm2[k]); if (k === 'due') e.className = 'c-num ' + (sm2.due > 0 ? 'c-due' : 'c-ok'); });
    }
    syncPoBar(li, o);
  }
  function drawQBody(box, id) {
    if (!loadOrder(id)) { view.q = null; renderClients(); return; }
    inl = box;
    box.innerHTML = '<div data-ip="pay"></div><div class="pro-qact">' +
      (OPEN.indexOf(draft.status) >= 0 && draft.items.length ? '<button class="btn btn-ok" type="button" data-iq-ok>' + ic('check-circle') + esc(t('qAccept')) + '</button>' : '') +
      '<label class="pro-qst"><span>' + ic('tag') + esc(t('status')) + '</span><select data-iq-st>' + ST.map(function (x) { return '<option value="' + x + '"' + (draft.status === x ? ' selected' : '') + '>' + esc(t('st_' + x)) + '</option>'; }).join('') + '</select></label>' +
      '<button class="btn" type="button" data-iq-view>' + ic('eye') + esc(t('qView')) + '</button><button class="btn" type="button" data-iq-full>' + ic('edit') + esc(t('qFull')) + '</button><button class="btn" type="button" data-iq-dup>' + ic('copy') + esc(t('duplicate')) + '</button><button class="link danger" type="button" data-iq-del>' + ic('trash') + esc(t('delete')) + '</button></div>' +
      '<h5>' + ic('package') + esc(t('tab_items')) + '</h5><div data-ip="items"></div>';
    renderItems(); renderPay();
    $('[data-iq-ok]', box) && ($('[data-iq-ok]', box).onclick = function () { draft.status = 'confirmed'; saveQuick(t('st_confirmed')); drawQBody(box, id); inlSync(); });
    $('[data-iq-st]', box).onchange = function (e) { setStatus(id, e.target.value); renderTop(); drawQBody(box, id); inlSync(); };
    $('[data-iq-full]', box).onclick = function () { show('items'); };
    $('[data-iq-dup]', box).onclick = function () { dupOrder(id); };
    $('[data-iq-del]', box).onclick = function () { deleteOrder(id, function () { renderClients(); renderTop(); }); };
    $('[data-iq-view]', box).onclick = function () {
      var m = modal('<header class="pro-modal-head"><h3><bdi>' + esc(draft.id) + '</bdi></h3><button type="button" class="qremove" data-mclose aria-label="' + esc(t('close')) + '">✕</button></header><div class="pro-doc" data-doc-wrap><div data-doc></div>' + Q.actionsHtml(true) + '</div>');
      $('[data-doc]', m.el).innerHTML = Q.html(Q.quoteModel(full(draft), draft.lang));
      Q.actions($('[data-doc-actions]', m.el), function () { return Q.quoteModel(full(draft), draft.lang); }, 'devis-' + draft.id, function () { return Q.quoteText(full(draft), draft.lang, 'offer', Q.linkFor(full(draft))); });
    };
  }
  // Relance façon CRM de Melissa : texte prêt (modifiable), copier, WhatsApp. Devis envoyé sans réponse, sinon solde à payer.
  function relanceOf(c, os) {
    var sent = os.filter(function (o) { return o.status === 'sent' && ageDays(lastNews(o)) >= Math.max(0, cfg.followDays); }).sort(function (a, b) { return ts(lastNews(a)) - ts(lastNews(b)); })[0];
    if (sent) return { o: sent, text: followText(sent) };
    var due = os.filter(function (o) { return billable(o) && dueOf(o) > 0; })[0];
    if (!due) return null;
    var lang = due.lang || 'he';
    return { o: null, text: fill((PT.relPayDef && PT.relPayDef[lang]) || t('relPayDef'), { name: c.name || '', id: due.id, due: money(dueOf(due)) }) };
  }
  function relanceHtml(c, os) {
    var r = relanceOf(c, os); if (!r) return '';
    return '<section class="pro-relance"><h4>' + ic('bell') + esc(t('relTitle')) + '</h4><textarea class="pro-notes" data-rl rows="4" aria-label="' + esc(t('relTitle')) + '">' + esc(r.text) + '</textarea>' +
      '<div class="pro-send"><button class="btn btn-wa" type="button" data-rlwa' + (c.phone ? '' : ' disabled') + '>' + ic('chat') + 'WhatsApp</button><button class="btn" type="button" data-rlcopy>' + ic('clipboard') + esc(t('copyText')) + '</button></div></section>';
  }
  function bindRelance(pane, c, os) {
    var r = relanceOf(c, os), ta = $('[data-rl]', pane); if (!r || !ta) return;
    $('[data-rlcopy]', pane).addEventListener('click', function () { (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(function () { toast(t('copied')); }, function () { toast(t('copyFail'), true); }); });
    $('[data-rlwa]', pane).addEventListener('click', function () {
      if (r.o) { r.o.lastFollow = nowIso(); r.o.follows = (r.o.follows || 0) + 1; r.o.updated = r.o.lastFollow; r.o.synced = false; saveOrders(); pushOrder(r.o); }
      window.open(Q.wa(c.phone, ta.value), '_blank', 'noopener');
    });
  }
  function renderClientFile(pane) {
    var isNew = view.client === 'new', c = isNew ? newClient() : clientById(view.client);
    if (!c) { view.client = null; return renderClients(); }
    var inline = !isNew && !view.edit, back = inline ? '' : '<button type="button" class="link pro-back" data-cback>' + ic('back', 'pi-dir') + esc(t('tab_clients')) + '</button>';
    if (isNew || view.edit) { pane.innerHTML = back + '<h3>' + esc(isNew ? t('cNew') : t('cEdit')) + '</h3>' + clientForm(c); $('[data-cback]', pane).onclick = function () { view.client = null; view.edit = false; renderClients(); }; bindClientForm(pane, c, isNew); return; }
    inl = null;
    var os = ordersOf(c.id).sort(function (a, b) { return ts(b.updated || b.date) - ts(a.updated || a.date); });
    var wa = c.phone ? Q.wa(c.phone, '') : '', tel = c.phone ? 'tel:' + String(c.phone).replace(/[^\d+]/g, '') : '';
    var cdocs = docsOfClient(c.id);
    pane.innerHTML = back +
      '<article class="pro-cfile"><header class="pro-chead"><div><h3>' + esc(c.name || t('noName')) + '</h3><p>' + [c.phone ? '<bdi>' + esc(c.phone) + '</bdi>' : '', c.email ? '<bdi>' + esc(c.email) + '</bdi>' : '', esc([c.city, c.address].filter(Boolean).join(', '))].filter(Boolean).join(' · ') + '</p></div>' +
      '<div class="pro-send">' + (wa ? '<a class="btn btn-wa" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ic('chat') + 'WhatsApp</a>' : '') + (tel ? '<a class="btn" href="' + esc(tel) + '">' + ic('phone') + esc(t('call')) + '</a>' : '') +
      (c.email ? '<a class="btn" href="mailto:' + esc(c.email) + '">' + ic('mail') + esc(t('c_email')) + '</a>' : '') + '<button class="btn" type="button" data-cedit>' + ic('pencil') + esc(t('cEdit')) + '</button><button class="btn" type="button" data-carch>' + ic(c.archived ? 'unarchive' : 'archive') + esc(t(c.archived ? 'cUnarchive' : 'cArchive')) + '</button></div></header>' +
      relanceHtml(c, os) +
      '<section><div class="pro-sechead"><h4>' + ic('file-text') + esc(t('tab_hist')) + '</h4><button class="btn btn-dark" type="button" data-cq-new>' + ic('file-plus') + esc(t('cNewQuote')) + '</button></div>' +
      (os.length ? '<ul class="pro-qlist">' + os.map(qItem).join('') + '</ul>' : '<p class="note">' + esc(t('cNoQuote')) + '</p>') + '</section>' +
      '<section><h4>' + ic('list-checks') + esc(t('tTasks')) + '</h4><ul class="pro-tasks">' + c.tasks.map(function (tk) {
        return '<li data-tk="' + esc(tk.id) + '"' + (tk.done ? ' class="done"' : '') + '><input type="checkbox" data-tkdone aria-label="' + esc(t('taskDone')) + '"' + (tk.done ? ' checked' : '') + '><input type="text" data-tktext value="' + esc(tk.text) + '" aria-label="' + esc(t('taskText')) + '">' +
          '<input type="date" data-tkdue value="' + esc(tk.due || '') + '" aria-label="' + esc(t('taskDue')) + '"><button type="button" class="qremove pro-icobtn" data-tkdel aria-label="' + esc(t('delete')) + '" title="' + esc(t('delete')) + '">' + ic('trash') + '</button></li>';
      }).join('') + '</ul><form class="pro-taskadd" data-tkadd><input type="text" name="text" placeholder="' + esc(t('taskPh')) + '" aria-label="' + esc(t('taskText')) + '"><input type="date" name="due" aria-label="' + esc(t('taskDue')) + '"><button class="btn" type="submit">' + ic('plus') + esc(t('add')) + '</button></form></section>' +
      '<section><h4>' + ic('note') + esc(t('c_notes')) + '</h4><textarea class="pro-notes" data-cnotes rows="3" placeholder="' + esc(t('cNotesPh')) + '">' + esc(c.notes) + '</textarea></section>' +
      '<section><div class="pro-sechead"><h4>' + ic('folder') + esc(t('docsTitle')) + '</h4><button class="btn" type="button" data-cdoc>' + ic('plus') + esc(t('docAdd')) + '</button></div>' +
      (cdocs.length ? '<ul class="pro-docs">' + cdocs.map(docRow).join('') + '</ul>' : '<p class="note">' + esc(cloud.staff ? t('docNone') : t('docNeedAcct')) + '</p>') + '</section>' +
      '<section class="pro-danger"><button class="link danger" type="button" data-cdel>' + ic('trash') + esc(t('cDelete')) + '</button><div data-cdelask hidden></div></section></article>';
    $('[data-cedit]', pane).onclick = function () { view.edit = true; renderClients(); };
    $('[data-cq-new]', pane).onclick = function () { newQuote(c.id); };
    $('[data-cdoc]', pane).onclick = function () { openCapture({ client: c.id }); };
    $('[data-carch]', pane).onclick = function () { c.archived = !c.archived; saveClient(c, true); toast(t(c.archived ? 'cArchived' : 'cUnarchived')); if (c.archived) view.client = null; renderClients(); };
    bindCommon(pane); bindDocs(pane); bindRelance(pane, c, os); fillPoBars(pane);
    $$('[data-qtoggle]', pane).forEach(function (b) { b.addEventListener('click', function () { var id = b.getAttribute('data-qtoggle'); view.q = view.q === id ? null : id; drawClients(); }); });
    var qb = $('[data-qbody]', pane); if (qb && view.q) drawQBody(qb, view.q);
    $$('[data-tk]', pane).forEach(function (li) {
      var tk = c.tasks.filter(function (x) { return x.id === li.getAttribute('data-tk'); })[0]; if (!tk) return;
      $('[data-tkdone]', li).addEventListener('change', function (e) { tk.done = e.target.checked; tk.doneAt = tk.done ? nowIso() : ''; li.classList.toggle('done', tk.done); saveClient(c); toast(tk.done ? t('taskDoneOk') : t('savedOk')); renderTop(); });
      $('[data-tktext]', li).addEventListener('change', function (e) { var v = e.target.value.trim(); if (!v) { e.target.value = tk.text; return; } tk.text = v; saveClient(c); toast(t('savedOk')); });
      $('[data-tkdue]', li).addEventListener('change', function (e) { tk.due = e.target.value; saveClient(c); toast(t('savedOk')); renderTop(); });
      $('[data-tkdel]', li).addEventListener('click', function () { if (!confirm(t('taskDelAsk').replace('{t}', tk.text))) return; c.tasks = c.tasks.filter(function (x) { return x !== tk; }); saveClient(c); toast(t('deleted')); renderClients(); renderTop(); });
    });
    $('[data-tkadd]', pane).addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, v = f.text.value.trim();
      if (!v) { toast(t('taskEmpty'), true); f.text.focus(); return; }
      c.tasks.push({ id: 't-' + rnd(6).toLowerCase(), text: v, due: f.due.value || '', done: false, at: nowIso() });
      saveClient(c); toast(t('taskAdded')); renderClients(); renderTop();
      var nf = $('[data-tkadd] input[name="text"]', pane); if (nf) nf.focus();
    });
    $('[data-cnotes]', pane).addEventListener('change', function (e) { c.notes = e.target.value; saveClient(c); toast(t('savedOk')); });
    $('[data-cdel]', pane).addEventListener('click', function () {
      var ask = $('[data-cdelask]', pane); ask.hidden = false;
      ask.innerHTML = '<p>' + esc(t('cDelAsk').replace('{name}', c.name || c.phone || c.id)) + '</p><div class="pro-send">' +
        (os.length ? '<button class="btn" type="button" data-cdk="keep">' + ic('trash') + esc(t('cDelKeep').replace('{n}', os.length)) + '</button><button class="btn btn-danger" type="button" data-cdk="all">' + ic('trash') + esc(t('cDelAll').replace('{n}', os.length)) + '</button>'
          : '<button class="btn btn-danger" type="button" data-cdk="keep">' + ic('trash') + esc(t('delete')) + '</button>') + '<button class="btn" type="button" data-cdk="no">' + ic('x') + esc(t('cancel')) + '</button></div>';
      $$('[data-cdk]', ask).forEach(function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-cdk'); if (k === 'no') { ask.hidden = true; return; }
          if (k === 'all' && !confirm(t('cDelAllSure').replace('{n}', os.length))) return;
          deleteClient(c.id, k === 'all');
        });
      });
    });
  }
  function deleteClient(id, withOrders) {
    var done = function () {
      clients = clients.filter(function (c) { return c.id !== id; }); saveClients();
      if (withOrders) { orders = orders.filter(function (o) { return o.client_id !== id; }); docs = docs.filter(function (d) { return d.client_id !== id; }); }
      else orders.forEach(function (o) { if (o.client_id === id) { o.client_id = ''; } });
      saveOrders();
      if (draft.client_id === id) { if (withOrders) { draft = blank(); } else draft.client_id = ''; save(LS.draft, draft); }
      view.client = null; toast(t('deleted')); renderClients(); renderTop();
    };
    if (cloud.staff) DB.rpc('boutique_client_delete', { p_id: id, p_with_orders: !!withOrders }).then(done, function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); });
    else done();
  }

  /* ---------- quote editor: header, paper banner, steps ---------- */
  function renderEdit() {
    var pane = paneEl('edit');
    if (!pane.firstChild) {
      pane.innerHTML = '<div class="pro-edhead" data-edhead></div><div data-paper></div><nav class="pro-steps" role="tablist">' +
        STEPS.map(function (k, i) { return '<button type="button" role="tab" data-step="' + k + '" aria-selected="false"><span class="pro-stepn">' + (i + 1) + '</span>' + ic(TABI[k]) + esc(t('tab_' + k)) + '<span class="pro-badge" data-badge="' + k + '" hidden></span></button>'; }).join('') + '</nav>' +
        STEPS.map(function (k) { return '<section class="pro-step" data-pane="' + k + '" role="tabpanel" hidden></section>'; }).join('');
      $$('[data-step]', pane).forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-step'), true); }); });
    }
    $$('[data-step]', pane).forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-step') === step)); });
    $$('.pro-step', pane).forEach(function (s) { s.hidden = s.getAttribute('data-pane') !== step; });
    drawHead(); drawPaper();
    if (step === 'items') renderItems(); else if (step === 'client') renderClient(); else if (step === 'sup') renderSup(); else renderPay();
  }
  function drawHead() {
    var box = $('[data-edhead]'); if (!box) return;
    var f = full(draft), T = Q.totals(f), c = clientById(draft.client_id), groups = split(f);
    box.innerHTML = '<p class="pro-no">' + esc(t('quoteNo')) + ' <bdi>' + esc(draft.id || '—') + '</bdi> ' + stBadge(draft.status) + ' ' + payBadge(draft) +
      (draft.saved ? ' <span class="pro-saved">' + esc(t('savedHist')) + '</span>' : '') + '</p>' +
      '<p class="pro-edclient">' + (c ? '<button type="button" class="link" data-client="' + esc(c.id) + '">' + esc(c.name || c.phone || t('noName')) + '</button>' : esc(draft.c.name || t('noClient'))) + ' · <b>' + money(T.total) + '</b>' + (draft.noVat ? ' <small class="pro-nv">' + esc(t('exVat')) + '</small>' : '') + '</p>' + quickActs() + (draft.saved ? poBarEl(draft) : '');
    bindCommon(box); bindQuick(box); fillPoBars(box);
    var bi = $('[data-badge="items"]'); if (bi) { bi.textContent = T.n; bi.hidden = !T.n; }
    var bs = $('[data-badge="sup"]'); if (bs) { bs.textContent = groups.length; bs.hidden = !groups.length; }
    var bp = $('[data-badge="pay"]'); if (bp) { var ps = payState(draft); bp.textContent = ps === 'full' ? '✓' : (draft.payments || []).length; bp.hidden = !ps || ps === 'none'; }
  }
  // Deux gestes d'un toucher en tête du devis : accepté, tout payé (Raphaël, 16/12 : « je sais même pas comment valider un devis »).
  // Revenir en arrière : « Statut » (étape Client) et la liste des paiements (étape Paiements).
  var OPEN = ['draft', 'quote', 'sent', 'check'];
  function quickActs() {
    if (!draft.items.length) return '';
    var due = dueOf(draft), h = '';
    if (OPEN.indexOf(draft.status) >= 0) h += '<button class="btn btn-ok" type="button" data-qok>' + ic('check-circle') + esc(t('qAccept')) + '</button>';
    if (due > 0 && !(cur === 'edit' && step === 'pay')) h += '<button class="btn btn-ok" type="button" data-qpaid>' + ic('banknote') + esc(t('payAddBtn')) + '</button>';   // the payments step has its own button
    return h ? '<div class="pro-quick">' + h + '</div>' : '';
  }
  function saveQuick(msg) { if (!draft.saved) { if (!saveDraft()) return; } else touch(); drawHead(); renderTop(); if (cur === 'edit' && (step === 'pay' || step === 'client')) render('edit'); toast(msg); }
  function bindQuick(box) {
    var ok = $('[data-qok]', box); if (ok) ok.onclick = function () { draft.status = 'confirmed'; saveQuick(t('st_confirmed')); };
    var pd = $('[data-qpaid]', box); if (pd) pd.onclick = function () { openPayForm(null); };
  }
  function drawPaper() {
    var box = $('[data-paper]'); if (!box) return;
    var pf = proofIds(draft), ds = docsOfOrder(draft.id).filter(function (d) { return !pf[d.id]; }), ai = draft.ai;   // the paper quote, not the payment proofs
    if (!ds.length && !(ai && ai.review)) { box.innerHTML = ''; return; }
    var reading = ds.filter(function (d) { return d.ai_state === 'pending' || d.ai_state === 'running'; }), failed = ds.filter(function (d) { return d.ai_state === 'error'; });
    var unres = draft.items.filter(function (x) { return x.nf || x.chk; }).length;
    var h = '<div class="pro-paper"><div class="pro-paper-docs"><span class="pro-src">' + esc(t('srcPaper')) + '</span>' + ds.map(function (d) { return '<button type="button" class="btn" data-doc="' + esc(d.id) + '">' + ic('eye') + esc(t('docSee')) + (ds.length > 1 ? ' · ' + esc(d.name || '') : '') + '</button>'; }).join('') + '</div>';
    if (reading.length) h += '<p class="note">⏳ ' + esc(t('aiReadingLong')) + (cloud.staff && !agentOnline() ? ' <em class="err">' + esc(t('agentStale')) + '</em>' : '') + '</p>';
    failed.forEach(function (d) { h += '<p class="note err">' + esc(t('aiFail')) + (d.ai_note ? ' : ' + esc(d.ai_note) : '') + ' <button type="button" class="link" data-reread="' + esc(d.id) + '">' + esc(t('aiRetry')) + '</button></p>'; });
    if (ai && ai.review && !reading.length) {
      // Le détail de la lecture reste replié : il est écrit dans la langue de Claude, pas forcément celle de l'écran.
      h += '<div class="pro-review"><p><b>' + esc(t('aiCheck')) + '</b></p>' +
        (ai.summary || (ai.doubts && ai.doubts.length) ? '<details><summary>' + esc(t('aiDetails')) + '</summary>' + (ai.summary ? '<p>' + esc(ai.summary) + '</p>' : '') + (ai.doubts && ai.doubts.length ? '<ul>' + ai.doubts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</details>' : '') +
        (unres ? '<p class="note err">' + esc(t('unresolved').replace('{n}', unres)) + (step !== 'items' ? ' <button type="button" class="link" data-go="items">' + esc(t('tab_items')) + '</button>' : '') + '</p>' : '') +
        '<div class="pro-send"><button class="btn btn-dark" type="button" data-aiok>' + ic('check') + esc(t('aiOk')) + '</button>' + (ds[0] ? '<button class="btn" type="button" data-reread="' + esc(ds[0].id) + '">' + ic('refresh') + esc(t('aiReread')) + '</button>' : '') + '</div></div>';
    }
    box.innerHTML = h + '</div>';
    bindCommon(box);
    var ok = $('[data-aiok]', box); if (ok) ok.addEventListener('click', function () { draft.ai.review = false; draft.ai.checkedAt = nowIso(); touch(); drawPaper(); renderTop(); toast(t('aiOkDone')); });
  }

  /* ---------- step 1: items ---------- */
  function renderItems() {
    var pane = P('items'), sid = pane.hasAttribute('data-ip') ? 'pro-sugg-i' : 'pro-sugg';
    if (!pane.firstChild) {
      pane.innerHTML =
        '<div class="pro-bar"><input type="search" data-q autocomplete="off" spellcheck="false" enterkeyhint="go" placeholder="' + esc(t('searchPh')) + '" aria-label="' + esc(t('searchLbl')) + '" aria-controls="' + sid + '">' +
        '<input type="number" data-qn min="1" max="99999" value="1" inputmode="numeric" aria-label="' + esc(t('qty')) + '">' +
        '<button class="btn btn-dark" type="button" data-addq>' + ic('plus') + esc(t('add')) + '</button>' +
        '<button class="btn" type="button" data-free>' + ic('list-plus') + esc(t('freeAddS')) + '</button>' +
        '<button class="btn pro-more" type="button" data-barmore aria-haspopup="menu" aria-label="' + esc(t('moreAct')) + '">⋯</button></div>' +
        '<ul class="pro-sugg" id="' + sid + '" data-sugg role="listbox"></ul>' +
        '<p class="pro-cartimp" data-cartimp hidden></p>' +
        '<div class="pro-bulkp" data-bulkp hidden><label class="fld"><span>' + esc(t('bulkLbl')) + '</span><textarea data-bulk rows="4" dir="ltr" placeholder="082 20325  12&#10;035 20025  x4"></textarea></label>' +
        '<div class="pro-send"><button class="btn btn-dark" type="button" data-bulkgo>' + ic('plus') + esc(t('bulkGo')) + '</button><button class="btn" type="button" data-bulkx>' + ic('x') + esc(t('cancel')) + '</button></div><p class="note" data-bulkmsg aria-live="polite"></p></div>' +
        '<input type="file" accept="image/*" capture="environment" data-phnewin hidden>' +
        '<div data-lines></div><div data-sum></div>';
      var q = $('[data-q]', pane), qn = $('[data-qn]', pane), sugg = $('[data-sugg]', pane), hi = 0, res = [];
      var drawSugg = function () {
        res = search(q.value); hi = 0;
        if (!q.value.trim()) { sugg.innerHTML = ''; return; }
        sugg.innerHTML = res.length ? res.map(function (p, i) {
          return '<li role="option" data-pick="' + esc(p.id) + '"' + (i === 0 ? ' aria-selected="true"' : '') + '><img src="' + K.base + '/assets/img/thumb/' + esc(p.img) + '.jpg" alt="" width="40" height="50" loading="lazy"><span><b><bdi>' + esc(p.r) + '</bdi></b> ' + esc(pname(p)) +
            '<small><bdi>' + esc(p.s || '') + '</bdi> · ' + (p.p != null ? money(catP(p.p, draft)) : esc(t('onRequest'))) + ' · ' + esc(supLabel(p)) + (p.oos ? ' · ' + esc(t('oos')) : '') + '</small></span></li>';
        }).join('') : '<li class="pro-none">' + esc(t('noMatch')) + '</li>';
      };
      var pick = function (id) {
        if (addItem(id, qn.value)) { q.value = ''; qn.value = 1; sugg.innerHTML = ''; drawLines(); renderTop(); drawHead(); q.focus(); }
      };
      q.addEventListener('input', drawSugg);
      q.addEventListener('keydown', function (e) {
        var lis = $$('[data-pick]', sugg);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!lis.length) return; hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + lis.length) % lis.length; lis.forEach(function (l, i) { l.setAttribute('aria-selected', String(i === hi)); }); lis[hi].scrollIntoView({ block: 'nearest' }); }
        else if (e.key === 'Enter') { e.preventDefault(); if (res[hi]) pick(res[hi].id); else if (q.value.trim()) toast(t('noMatch'), true); }
        else if (e.key === 'Escape') { sugg.innerHTML = ''; }
      });
      qn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (res[hi]) pick(res[hi].id); } });
      sugg.addEventListener('click', function (e) { var li = e.target.closest('[data-pick]'); if (li) pick(li.getAttribute('data-pick')); });
      $('[data-addq]', pane).addEventListener('click', function () { if (res[hi]) pick(res[hi].id); else { toast(q.value.trim() ? t('noMatch') : t('typeRef'), true); q.focus(); } });
      $('[data-free]', pane).addEventListener('click', addFree);
      var bp = $('[data-bulkp]', pane), phin = $('[data-phnewin]', pane);
      $('[data-bulkx]', pane).addEventListener('click', function () { bp.hidden = true; });
      phin.addEventListener('change', function () { var file = phin.files && phin.files[0]; phin.value = ''; if (file) newPhotoLine(file); });
      $('[data-barmore]', pane).addEventListener('click', function (e) {
        openMenu(e.currentTarget, [
          { l: t('bulkSum'), i: 'list-plus', fn: function () { bp.hidden = false; $('[data-bulk]', pane).focus(); } },
          { l: t('photoProduct'), i: 'camera', fn: function () { if (!cloud.staff) { toast(t('photoNeedAcc'), true); return; } phin.click(); } }]);
      });
      $('[data-bulkgo]', pane).addEventListener('click', function () {
        var ok = 0, bad = [];
        $('[data-bulk]', pane).value.split(/\n+/).forEach(function (line) {
          line = line.trim(); if (!line) return;
          var m = line.match(/^(.*?)(?:\s*[x×*]\s*|\s+)(\d+)\s*$/i), ref = m ? m[1] : line, qty = m ? m[2] : 1;
          var n = norm(ref), hit = null;
          LIST.forEach(function (p) { if (!hit && !p.hide && norm(p.r) === n) hit = p; });
          if (!hit && m) { n = norm(line); LIST.forEach(function (p) { if (!hit && !p.hide && norm(p.r) === n) { hit = p; qty = 1; } }); }
          if (hit) { addItem(hit.id, qty); ok++; } else bad.push(ref);
        });
        $('[data-bulkmsg]', pane).textContent = t('bulkDone').replace('{n}', ok) + (bad.length ? ' ' + t('bulkBad') + ' ' + bad.join(', ') : '');
        $('[data-bulkmsg]', pane).className = 'note' + (bad.length ? ' err' : ' ok');
        if (!bad.length) $('[data-bulk]', pane).value = '';
        drawLines(); renderTop(); drawHead();
      });
    }
    // products added from the public site (cart) can be imported
    var cart = load('kir-list-v1', {}), ids = Object.keys(cart).filter(function (id) { return DATA[id]; });
    var ci = $('[data-cartimp]', pane);
    if (ids.length) {
      ci.hidden = false;
      ci.innerHTML = esc(t('cartHas').replace('{n}', ids.length)) + ' <button class="link" type="button" data-cartgo>' + esc(t('cartImport')) + '</button>';
      $('[data-cartgo]', ci).onclick = function () {
        ids.forEach(function (id) { addItem(id, cart[id] || 1); });
        if (confirm(t('cartClear'))) { try { localStorage.setItem('kir-list-v1', '{}'); } catch (e) { } }
        renderItems(); renderTop(); drawHead();
      };
    } else ci.hidden = true;
    drawLines();
  }
  function addFree() {
    draft.items.push({ id: 'x-' + rnd(6).toLowerCase(), custom: true, q: 1, r: '', s: '', nm: { he: '', fr: '', en: '' }, p: null });
    touch(); drawLines(); renderTop(); drawHead(); focusLastName();
  }
  function focusLastName() { var ins = $$('[data-n-i]', P('items')); if (ins.length) { var l = ins[ins.length - 1]; l.focus(); l.scrollIntoView({ block: 'nearest' }); } }
  // staff only: purchase cost of the line (from the Sheet, or typed here) and the margin it leaves
  function showCost() { return cloud.staff && !cfg.hideCost; }
  // Raphaël, 29/12 : « j'ai arrêté d'envoyer les commandes avec le prix (les fournisseurs font parfois des réductions) ; mais si je veux, je peux l'afficher ».
  // Le prix d'achat ne part sur un bon que si la case « afficher mes prix » est cochée (mémorisée, décochée par défaut).
  function poCost() { return showCost() && !!cfg.poPrice; }
  function poPriceOpt() { return showCost() ? '<label class="opt pro-poprice"><input type="checkbox" data-poprice' + (cfg.poPrice ? ' checked' : '') + '> ' + esc(t('poPriceOpt')) + '</label>' : '<p class="pro-tipline">' + esc(t('fnCostOff')) + '</p>'; }
  function bindPoPrice(box, after) { var c = $('[data-poprice]', box); if (c) c.addEventListener('change', function (e) { cfg.poPrice = e.target.checked; saveCfg(); after(); }); }
  // the unit price of a line is stored in the terms of its quote (x.p): VAT included on older quotes, before VAT when netQ(quote).
  // The two columns of the table show it both ways; typing one computes the other and stores the single value x.p.
  function r4(n) { return Math.round((+n || 0) * 10000) / 10000; }
  function pHT(p, f) { return netQ(f) ? round2(p) : round2(p / vatF()); }
  function pTTC(p, f) { return f.ht ? round2(p * vatF()) : round2(p); }   // only called when the quote has VAT (not noVat)
  function numStr(n) { return String(round2(n)); }
  function costTotals(f, T) {   // cost of all lines that have one, margin on the price after discount (delivery excluded)
    var cost = 0, miss = 0, base = 0;
    f.items.forEach(function (x) { if (x.p == null || x.p === '') return; if (x.cost == null || x.cost === '') { miss++; return; } cost += +x.cost * x.q; base += +x.p * x.q; });
    var share = T.sub > 0 ? base / T.sub : 0, net = exVat(base - T.disc * share, netQ(f));
    return { cost: round2(cost), margin: round2(net - cost), pct: net > 0 ? Math.round((net - cost) / net * 100) : 0, miss: miss, any: base > 0 };
  }
  // VAT to set aside (staff only): VAT collected from the customer minus VAT recoverable on the purchases (costs are stored before VAT).
  // One function for the quote summary and the dashboard card. A quote without VAT collects none. margin = the same margin as everywhere (after discount, delivery left out).
  function vatCalc(f, T) {
    var C = costTotals(f, T), out = f.noVat ? 0 : round2(T.vat), inn = round2(C.cost * (vatF() - 1));
    return { out: out, inn: inn, keep: round2(out - inn), margin: C.margin, pct: C.pct, miss: C.miss, any: C.any, nv: !!f.noVat, cost: C.cost };
  }
  function costRows(f, T) {   // rows of the summary (staff only), the show/hide button sits with the other buttons
    if (!showCost()) return '';
    var V = vatCalc(f, T), fr = function (l, v, c, i) { return '<div class="fr ' + c + '"><span>' + (i ? ic(i[0], i[1]) : '') + esc(l) + '</span><b>' + v + '</b></div>'; };
    if (!V.any && !T.sub) return '';
    return '<details class="pro-calcmore" data-calcmore' + (calcOpen ? ' open' : '') + '><summary><span>' + ic('percent') + esc(t('calcMore')) + '</span>' + (V.any ? '<b class="' + (V.margin < 0 ? 'neg' : '') + '">' + money(V.margin) + '</b>' : '') + '</summary>' +
      (V.any ? fr(t('costTotal'), money(V.cost), 'cost', ['out', 'c-out']) : '') +
      '<div class="fr vat-h"><span>' + ic('percent') + esc(t('vatTitle')) + '</span></div>' +
      fr(t('vatOut'), money(V.out) + (V.nv ? ' <small>(' + esc(t('vatNone')) + ')</small>' : ''), 'vat', ['in', 'c-in']) + fr(t('vatIn'), money(V.inn), 'vat', ['rotate', 'c-back']) + fr(t('vatKeep'), money(V.keep), 'vat vat-keep', ['piggy', 'c-keep']) +
      (V.any ? fr(t('mgReal'), money(V.margin) + ' · ' + V.pct + '%', 'cost' + (V.margin < 0 ? ' neg' : ''), ['trend', 'c-mg']) : '') +
      (V.miss || !V.any ? '<p class="fr note">' + esc(t('vatMiss').replace('{n}', V.any ? V.miss : f.items.filter(function (x) { return x.p != null && x.p !== ''; }).length)) + '</p>' : '') + '</details>';
  }
  var calcOpen = false;
  function phHtml(x) {
    var file = '<input type="file" accept="image/*" capture="environment" data-phcam hidden><input type="file" accept="image/*" data-phfile hidden>';
    if (!x.img) return '<button type="button" class="pro-ph pro-ph-add" data-ph aria-label="' + esc(t('photoAdd')) + '"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button>' + file;
    return '<button type="button" class="pro-ph" data-ph aria-label="' + esc(t('photoMenu')) + '"><img src="' + esc(x.img) + '" alt="" width="32" height="40" loading="lazy"></button>' + file;
  }
  // photo of a product that is not in the catalogue: made smaller on the phone, then stored in the shop photo space (public link)
  function shrink(file, max) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(u); cv.toBlob(function (b) { b ? res(b) : rej(new Error('encode')); }, 'image/jpeg', 0.84);
      };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('read')); };
      im.src = u;
    });
  }
  function uploadPhoto(file) {
    if (!cloud.staff || !DB || !DB.upload) return Promise.reject(new Error(t('photoNeedAcc')));
    if (!/^image\//.test(file.type || '')) return Promise.reject(new Error(t('photoType')));
    var path = 'q/' + today() + '/' + (draft.id || 'x').replace(/[^\w-]/g, '') + '-' + rnd(10).toLowerCase() + '.jpg';
    return shrink(file, 1400).then(function (b) { return DB.upload('boutique-photos', path, b); }).then(function () { return Q.photoBase() + path; });
  }
  function attachPhoto(it, file, li) {
    if (li) li.classList.add('busy'); toast(t('photoUp'));
    return uploadPhoto(file).then(function (url) { it.img = url; touch(); drawLines(); drawHead(); toast(t('photoOk')); return true; },
      function (e) { if (li) li.classList.remove('busy'); toast(t('photoFail') + (e && e.message ? ' (' + e.message + ')' : ''), true); return false; });
  }
  // in the shop: photograph a product that is not in the catalogue -> a free line with its photo, then type its name and price
  function newPhotoLine(file) {
    var it = { id: 'x-' + rnd(6).toLowerCase(), custom: true, q: 1, r: '', s: '', nm: { he: '', fr: '', en: '' }, p: null };
    draft.items.push(it); touch(); drawLines(); renderTop(); drawHead();
    var trs = $$('.pro-tr', P('items')), tr = trs[trs.length - 1];
    attachPhoto(it, file, tr).then(focusLastName);
  }
  /* one floating menu (⋯) shared by the add bar and the rows: a menu inside the scrolling table would be cut off */
  var menuEl = null;
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function openMenu(btn, items) {
    var again = menuEl && menuEl._b === btn; closeMenu(); if (again || !items.length) return;
    var m = document.createElement('div'); m.className = 'pro-menu'; m.setAttribute('role', 'menu'); m._b = btn; m._t = Date.now();
    m.innerHTML = items.map(function (a, k) { return '<button type="button" role="menuitem" data-mi="' + k + '"' + (a.cls ? ' class="' + a.cls + '"' : '') + '>' + (a.i ? ic(a.i) : '') + esc(a.l) + '</button>'; }).join('');
    document.body.appendChild(m); menuEl = m;
    var r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight, rtl = getComputedStyle(btn).direction === 'rtl';
    var left = Math.max(4, Math.min(rtl ? r.left : r.right - w, window.innerWidth - w - 4)), top = r.bottom + 2;
    if (top + h > window.innerHeight - 4) top = Math.max(4, r.top - h - 2);
    m.style.left = left + 'px'; m.style.top = top + 'px';
    m.addEventListener('click', function (e) { var b = e.target.closest('[data-mi]'); if (!b) return; var a = items[+b.getAttribute('data-mi')]; closeMenu(); a.fn(); });
  }
  document.addEventListener('click', function (e) { if (menuEl && !menuEl.contains(e.target) && !menuEl._b.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
  window.addEventListener('scroll', function (e) { if (menuEl && !menuEl.contains(e.target) && Date.now() - menuEl._t > 400) closeMenu(); }, true);

  // the read-only rows of the summary (sub-total, totals, costs) and the amount of a % discount: redrawn alone, so the typed fields keep the focus
  function calcFoot(f) {
    var sum = $('[data-sum]', P('items')), T = Q.totals(f), nv = !!f.noVat, fr = function (l, v, c) { return '<div class="fr' + (c ? ' ' + c : '') + '"><span>' + esc(l) + '</span><b>' + v + '</b></div>'; };
    $('[data-dsub]', sum).textContent = f.disc.pct && T.disc ? '− ' + money(T.disc) : '';
    $('[data-calc1]', sum).innerHTML = fr(t('subtotal'), money(T.sub)) +   // always there: a row that appears after typing would move the field under the next tap
      (nv ? '' : fr(t('totalNoVat'), money(T.net)) + fr(t('vatLine').replace('{vat}', Q.vatRate()), money(T.vat))) + fr(t(nv ? 'totalNoVat' : 'total'), money(T.total), 'tot');
    $('[data-calc2]', sum).innerHTML = (T.quote ? '<p class="fr note">+ ' + T.quote + ' ' + esc(t('quoteItems')) + '</p>' : '') + costRows(f, T);
    var dm = $('[data-calcmore]', sum); if (dm) dm.addEventListener('toggle', function () { calcOpen = dm.open; });
  }
  // refresh the cells of one row after a price / quantity / cost change (same rules as the markup of drawLines)
  function syncRow(li, x, f) {
    var nv = !!f.noVat, has = !(x.p == null || x.p === ''), ht = has ? pHT(x.p, f) : '', cost = x.cost == null || x.cost === '' ? '' : x.cost;
    var set = function (sel, v) { var el = $(sel, li); if (el) el.value = v === '' ? '' : numStr(v); };
    set('[data-ph-i]', ht); set('[data-pt-i]', has && !nv ? pTTC(x.p, f) : '');
    $('[data-q-i]', li).value = x.q;
    $$('td.c-p', li).forEach(function (td) { td.classList.toggle('nop', !has); });
    var tot = $('.c-t strong', li); if (tot) tot.textContent = has ? money(nv ? round2(x.p * x.q) : pTTC(x.p * x.q, f)) : '—';
    var m = $('.c-m', li); if (m) { var mg = cost !== '' && has ? round2(ht - +cost) : null; m.classList.toggle('neg', mg != null && mg < 0); m.innerHTML = mg != null ? '<span title="' + (ht > 0 ? Math.round(mg / ht * 100) + '%' : '') + '">' + money(mg) + '</span>' : '—'; }
  }
  function drawLines() {
    closeMenu();
    var pane = P('items'), box = $('[data-lines]', pane), sum = $('[data-sum]', pane);
    var f = full(draft);
    if (!f.items.length) {
      box.innerHTML = '<div class="pro-empty"><p class="lead">' + esc(t('emptyItems')) + '</p><div class="pro-send"><a class="btn" href="' + K.base + '/' + (K.prefix || '') + 'catalog/">' + ic('package') + esc(t('openCatalog')) + '</a></div></div>';
      sum.innerHTML = ''; return;
    }
    var nv = !!f.noVat, staffCost = showCost(), ncol = 6 + (nv ? 0 : 1) + (staffCost ? 2 : 0) + 1;
    var th = function (c, k) { return '<th class="' + c + '">' + esc(t(k)) + '</th>'; };
    var head = '<thead><tr><th class="c-img"><span class="sr">' + esc(t('photoAdd')) + '</span></th>' + th('c-ref', 'colRef') + th('c-des', 'colDes') + th('c-q', 'colQty') + th('c-p', 'colHT') + (nv ? '' : th('c-p', 'colTTC')) +
      (staffCost ? th('c-c', 'colCost') + th('c-m', 'colMargin') : '') + th('c-t', nv ? 'colTotHT' : 'colTotTTC') + '<th class="c-a"><span class="sr">' + esc(t('moreAct')) + '</span></th></tr></thead>';
    var lbl = function (k) { return ' data-l="' + esc(t(k)) + '"'; };
    box.innerHTML = '<div class="pro-tw"><table class="pro-tbl">' + head + '<tbody>' + f.items.map(function (x, i) {
      var has = !(x.p == null || x.p === ''), ht = has ? pHT(x.p, f) : '', tt = has && !nv ? pTTC(x.p, f) : '';
      var cost = x.cost == null || x.cost === '' ? '' : x.cost, mg = cost !== '' && has ? round2(ht - +cost) : null;
      var lineTot = has ? (nv ? round2(x.p * x.q) : pTTC(x.p * x.q, f)) : null;
      var flag = x.custom
        ? (x.nf ? '<span class="pro-flag">' + esc(t('refNotFound')).replace('{r}', '<bdi dir="ltr">' + esc(x.nf) + '</bdi>') + '</span>' : '') + (x.nf ? '<span class="pro-flagact"><button type="button" class="link" data-relink>' + esc(t('relink')) + '</button><button type="button" class="link" data-nfok>' + esc(t('nfOk')) + '</button></span>' : '')
        : (x.chk ? '<span class="pro-flag warn">' + esc(t('chkDesc')).replace('{r}', '<bdi>' + esc(x.chk) + '</bdi>') + '</span><span class="pro-flagact"><button type="button" class="link" data-chkok>' + esc(t('chkOk')) + '</button><button type="button" class="link" data-relink>' + esc(t('relinkOther')) + '</button></span>' : '');
      var cls = 'pro-tr' + (x.missing ? ' missing' : '') + (x.custom ? ' free' : '') + (x.nf ? ' nf' : '') + (x.chk ? ' chk' : '');
      var num = function (attr, v, lab) { return '<input type="number" min="0" step="0.01" inputmode="decimal" dir="ltr" value="' + esc(v === '' ? '' : numStr(v)) + '" placeholder="—" ' + attr + ' aria-label="' + esc(lab) + '">'; };
      return '<tr class="' + cls + '" data-i="' + i + '">' +
        '<td class="c-img">' + (x.custom ? phHtml(x) : x.img ? '<img src="' + K.base + '/assets/img/thumb/' + esc(x.img) + '.jpg" alt="" width="32" height="40" loading="lazy">' : '<span class="pro-noimg"></span>') + '</td>' +
        '<td class="c-ref">' + (x.custom ? '<input type="text" data-r-i dir="ltr" autocomplete="off" spellcheck="false" value="' + esc(x.r) + '" placeholder="' + esc(t('colRef')) + '" aria-label="' + esc(t('freeRef')) + '">' : '<bdi>' + esc(x.r) + '</bdi>') + '</td>' +
        '<td class="c-des">' + (x.custom ? '<input type="text" dir="auto" data-n-i value="' + esc(Q.nameOf(x, K.lang)) + '" placeholder="' + esc(t('freeName')) + '" aria-label="' + esc(t('freeName')) + '">'
          : '<span class="pro-dn">' + esc(Q.nameOf(x, K.lang)) + '</span><small><bdi>' + esc(x.s || '') + '</bdi> · <span class="pro-sup">' + esc(x.sup) + '</span> · <bdi>' + esc(Q.ourCode(x)) + '</bdi>' + (x.missing ? ' · <em class="oos">' + esc(t('missing')) + '</em>' : '') + '</small>') + '</td>' +
        '<td class="c-q"' + lbl('colQty') + '><div class="pro-qq"><button type="button" data-dq="-1" aria-label="−" tabindex="-1">−</button><input type="number" min="1" max="99999" inputmode="numeric" value="' + x.q + '" data-q-i aria-label="' + esc(t('qty')) + '"><button type="button" data-dq="1" aria-label="+" tabindex="-1">+</button></div></td>' +
        '<td class="c-p' + (has ? '' : ' nop') + '"' + lbl('colHT') + '>' + num('data-ph-i', ht, t('colHT')) + '</td>' +
        (nv ? '' : '<td class="c-p' + (has ? '' : ' nop') + '"' + lbl('colTTC') + '>' + num('data-pt-i', tt, t('colTTC')) + '</td>') +
        (staffCost ? '<td class="c-c"' + lbl('colCost') + '>' + num('data-c-i', cost, t('costLbl')) + '</td><td class="c-m' + (mg != null && mg < 0 ? ' neg' : '') + '"' + lbl('colMargin') + '>' + (mg != null ? '<span title="' + (ht > 0 ? Math.round(mg / ht * 100) + '%' : '') + '">' + money(mg) + '</span>' : '—') + '</td>' : '') +
        '<td class="c-t"' + lbl(nv ? 'colTotHT' : 'colTotTTC') + '><strong>' + (lineTot != null ? money(lineTot) : '—') + '</strong></td>' +
        '<td class="c-a"><button type="button" class="pro-more" data-more aria-haspopup="menu" aria-label="' + esc(t('moreAct')) + '">⋯</button></td></tr>' +
        '<tr class="pro-tr-sub" data-sub="' + i + '"' + (flag ? '' : ' hidden') + '><td colspan="' + ncol + '">' + flag +
        '<div class="pro-rlbox" data-rlbox hidden><input type="search" data-rlq dir="auto" autocomplete="off" spellcheck="false" placeholder="' + esc(t('relinkPh')) + '" aria-label="' + esc(t('relink')) + '"><ul class="pro-sugg" data-rls role="listbox"></ul></div></td></tr>';
    }).join('') + '</tbody></table></div>';
    sum.innerHTML = '<div class="pro-foot">' +
      '<label class="fr"><span>' + esc(t('discount')) + ' <small data-dsub></small></span><span class="pro-inline"><input type="number" min="0" step="0.01" inputmode="decimal" dir="ltr" value="' + (+draft.disc.v || '') + '" data-disc placeholder="0"><select data-discpct aria-label="' + esc(t('discount')) + '"><option value="0"' + (draft.disc.pct ? '' : ' selected') + '>₪</option><option value="1"' + (draft.disc.pct ? ' selected' : '') + '>%</option></select></span></label>' +
      '<label class="fr"><span>' + esc(t('deliveryFee')) + '</span><input type="number" min="0" step="1" inputmode="decimal" dir="ltr" value="' + (+draft.deliv || '') + '" data-deliv placeholder="0"></label>' +
      '<div class="pro-calc" data-calc1></div>' +
      '<label class="fr chk" title="' + esc(t('noVatHint')) + '"><span>' + esc(t('noVatLbl')) + '</span><input type="checkbox" data-novat' + (f.noVat ? ' checked' : '') + '></label>' +
      '<div class="pro-calc" data-calc2></div></div>' +
      '<div class="pro-next pro-next-c">' + (cloud.staff ? '<button type="button" class="btn" data-costtog>' + ic(cfg.hideCost ? 'eye' : 'eye-off') + esc(cfg.hideCost ? t('costShow') : t('costHide')) + '</button>' : '') +
      '<button class="btn" type="button" data-clear>' + ic('eraser') + esc(t('clear')) + '</button>' + (inl && P('items') !== $('[data-pane="items"]') ? '' : '<button class="btn btn-dark" type="button" data-go="client">' + esc(t('nextClient')) + ic('next', 'pi-dir') + '</button>') + '</div>';
    calcFoot(f);
    // a typed number only updates its row and the totals in place: rebuilding the table would swallow the next tap (the blur of the field fires before the click)
    var upd = function () { touch(); drawLines(); renderTop(); drawHead(); };
    var updRow = function (li, i) { touch(); var f2 = full(draft); syncRow(li, f2.items[i], f2); calcFoot(f2); renderTop(); drawHead(); inlSync(); };
    $$('.pro-tr', box).forEach(function (li) {
      var i = +li.getAttribute('data-i'), it = draft.items[i], x = f.items[i], sub = $('[data-sub="' + i + '"]', box);
      var qi = $('[data-q-i]', li), ph = $('[data-ph-i]', li), pt = $('[data-pt-i]', li), ni = $('[data-n-i]', li), flagged = !!(x.nf || x.chk);
      $$('[data-dq]', li).forEach(function (b) { b.addEventListener('click', function () { it.q = Math.max(1, it.q + +b.getAttribute('data-dq')); updRow(li, i); }); });
      qi.addEventListener('change', function () { it.q = Math.max(1, Math.min(99999, parseInt(qi.value, 10) || 1)); updRow(li, i); });
      // typing one price column computes the other: only x.p is stored, in the terms of the quote (see pHT / pTTC)
      var setP = function (v, fromTTC) {
        v = parseFloat(v); if (isNaN(v)) { it.p = null; return updRow(li, i); }
        v = Math.max(0, v);
        it.p = fromTTC ? (f.ht ? r4(v / vatF()) : round2(v)) : (netQ(f) ? round2(v) : r4(v * vatF()));
        updRow(li, i);
      };
      ph.addEventListener('change', function () { setP(ph.value, false); });
      if (pt) pt.addEventListener('change', function () { setP(pt.value, true); });
      if (ni) ni.addEventListener('change', function () { var v = ni.value.trim(); it.nm = { he: v, fr: v, en: v }; touch(); drawHead(); });
      var ri = $('[data-r-i]', li); if (ri) ri.addEventListener('change', function () { it.r = ri.value.trim().slice(0, 80); touch(); drawHead(); });
      var ci = $('[data-c-i]', li); if (ci) ci.addEventListener('change', function () { var v = ci.value.trim(); if (v === '' || isNaN(parseFloat(v))) delete it.cst; else it.cst = Math.max(0, Math.round(parseFloat(v) * 100) / 100); updRow(li, i); });
      var photoItems = [];
      var phb = $('[data-ph]', li);
      if (phb) {
        var phc = $('[data-phcam]', li), phf = $('[data-phfile]', li);
        [phc, phf].forEach(function (inp) { inp.addEventListener('change', function () { var file = inp.files && inp.files[0]; inp.value = ''; if (file) attachPhoto(it, file, li); }); });
        if (x.img) photoItems.push({ l: t('photoView'), i: 'eye', fn: function () { window.open(it.img, '_blank', 'noopener'); } });
        photoItems.push({ l: t(x.img ? 'photoNew' : 'photoCam'), i: 'camera', fn: function () { phc.click(); } }, { l: t('photoGallery'), i: 'image', fn: function () { phf.click(); } });
        if (x.img) photoItems.push({ l: t('photoRemove'), cls: 'danger', i: 'trash', fn: function () { if (!confirm(t('photoConfirmRm'))) return; it.img = ''; touch(); drawLines(); drawHead(); toast(t('photoRemoved')); } });
        phb.addEventListener('click', function () { if (!cloud.staff) { toast(t('photoNeedAcc'), true); return; } openMenu(phb, photoItems); });
      }
      // paper quotes: link a line to the right catalogue product (keeps quantity and the price written on the quote)
      var bx = $('[data-rlbox]', sub), rq = $('[data-rlq]', sub), rs = $('[data-rls]', sub);
      var drawRl = function () {
        var r = search(rq.value);
        rs.innerHTML = rq.value.trim() ? (r.length ? r.map(function (p) { return '<li role="option" data-rlpick="' + esc(p.id) + '"><img src="' + K.base + '/assets/img/thumb/' + esc(p.img) + '.jpg" alt="" width="40" height="50" loading="lazy"><span><b><bdi>' + esc(p.r) + '</bdi></b> ' + esc(pname(p)) + '<small><bdi>' + esc(p.s || '') + '</bdi> · ' + (p.p != null ? money(catP(p.p, draft)) : esc(t('onRequest'))) + ' · ' + esc(supLabel(p)) + '</small></span></li>'; }).join('') : '<li class="pro-none">' + esc(t('relinkNone')) + '</li>') : '';
      };
      var toggleRl = function (open) {
        bx.hidden = open === undefined ? !bx.hidden : !open; sub.hidden = bx.hidden && !flagged;
        if (!bx.hidden) { rq.value = it.nf || (it.custom ? Q.nameOf(it, K.lang) : it.chk || ''); drawRl(); rq.focus(); rq.select(); }
      };
      $$('[data-relink]', sub).forEach(function (b) { b.addEventListener('click', function () { toggleRl(); }); });
      rq.addEventListener('input', drawRl);
      rq.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggleRl(false); else if (e.key === 'Enter') { e.preventDefault(); var f1 = $('[data-rlpick]', rs); if (f1) f1.click(); } });
      rs.addEventListener('click', function (e) {
        var o = e.target.closest('[data-rlpick]'); if (!o) return;
        var p = DATA[o.getAttribute('data-rlpick')]; if (!p) return;
        var n = { id: p.id, q: it.q, r: p.r, s: p.s, img: p.img, nm: { he: p.he, fr: p.fr, en: p.en } };
        if (it.p != null && it.p !== '') n.p = it.p;
        draft.items[i] = n; touch(); drawLines(); renderTop(); drawHead(); drawPaper(); toast(t('relinked') + ' — ' + p.r);
      });
      var ck = $('[data-chkok]', sub); if (ck) ck.addEventListener('click', function () { delete it.chk; touch(); drawLines(); drawPaper(); toast(t('savedOk')); });
      var nk = $('[data-nfok]', sub); if (nk) nk.addEventListener('click', function () { delete it.nf; touch(); drawLines(); drawPaper(); toast(t('savedOk')); });
      // ⋯ : everything that is not a number to type
      $('[data-more]', li).addEventListener('click', function (e) {
        var x = full(draft).items[i], m = [{ l: t('relink'), i: 'search', fn: function () { toggleRl(true); } }];
        if (x.custom && cloud.staff) m = m.concat(photoItems);
        if (!x.custom && x.p0 != null && +x.p !== +x.p0) m.push({ l: t('catalogPrice') + ' ' + money(x.p0), i: 'tag', fn: function () { delete it.p; upd(); } });
        if (staffCost && !x.custom && x.c0 != null && x.cost != null && +x.cost !== +x.c0) m.push({ l: t('costSheet') + ' ' + money(x.c0), i: 'tag', fn: function () { delete it.cst; upd(); } });
        m.push({ l: t('remove'), cls: 'danger', i: 'trash', fn: function () { if (!confirm(t('confirmRmLine'))) return; draft.items.splice(i, 1); upd(); toast(t('removed')); } });
        openMenu(e.currentTarget, m);
      });
    });
    var footUpd = function () { touch(); calcFoot(full(draft)); renderTop(); drawHead(); inlSync(); };
    $('[data-disc]', sum).addEventListener('change', function (e) { draft.disc.v = Math.max(0, parseFloat(e.target.value) || 0); footUpd(); });
    $('[data-discpct]', sum).addEventListener('change', function (e) { draft.disc.pct = e.target.value === '1'; footUpd(); });
    $('[data-deliv]', sum).addEventListener('change', function (e) { draft.deliv = Math.max(0, parseFloat(e.target.value) || 0); footUpd(); });
    // switching a quote to / from 'without VAT' converts the amounts already typed, so the customer price stays the same before VAT
    $('[data-novat]', sum).addEventListener('change', function (e) {
      // a quote typed before VAT (o.ht) keeps its amounts: only the VAT line goes or comes back
      var nv = e.target.checked, k = draft.ht ? 1 : nv ? 1 / vatF() : vatF(), cv = function (n) { return round2(+n * k); };
      draft.items.forEach(function (it) { if (it.p != null && it.p !== '') it.p = cv(it.p); });
      if (+draft.deliv) draft.deliv = cv(draft.deliv);
      if (draft.disc && !draft.disc.pct && +draft.disc.v) draft.disc.v = cv(draft.disc.v);
      draft.noVat = nv; touch(); drawLines(); renderTop(); drawHead(); toast(t(nv ? 'noVatOn' : 'noVatOff'));
    });
    var ctg = $('[data-costtog]', sum); if (ctg) ctg.addEventListener('click', function () { cfg.hideCost = !cfg.hideCost; saveCfg(); drawLines(); });
    $('[data-clear]', sum).addEventListener('click', function () { if (!confirm(t('confirmClear'))) return; draft.items = []; touch(); drawLines(); renderTop(); drawHead(); toast(t('cleared')); });
    var gc = $('[data-go]', sum); if (gc) gc.addEventListener('click', function () { show('client'); });
    inlSync();
  }

  /* ---------- step 2: customer + quote ---------- */
  function upsert(announce) {
    var f = clone(draft); f.saved = true; f.updated = nowIso(); f.synced = false;
    f.total = Q.totals(full(draft)).total;
    if (billable(f) && !f.acceptedAt) { f.acceptedAt = nowIso(); draft.acceptedAt = f.acceptedAt; }   // le mois de la marge = celui de l'acceptation
    var at = -1; for (var i = 0; i < orders.length; i++) if (orders[i].id === draft.id) at = i;
    if (at >= 0) { f.source = orders[at].source || f.source; orders[at] = f; } else orders.unshift(f);
    f.source = f.source || 'pro'; draft.source = f.source;
    saveOrders();
    if (announce) toast(t('savedOk'));
    clearTimeout(upsert.timer); upsert.timer = setTimeout(function () { pushOrder(f); }, 1200);   // shared history (one write per pause)
  }
  function saveDraft() {
    if (!draft.items.length) { toast(t('emptyItems'), true); return false; }
    if (draft.status === 'draft') draft.status = 'quote';
    ensureClient();
    draft.saved = true; touch(); upsert(true); renderTop(); drawHead(); return true;
  }
  function markSent() { if (['draft', 'quote', 'check'].indexOf(draft.status) >= 0) { draft.status = 'sent'; draft.sentAt = nowIso(); touch(); toast(t('markedSent')); drawHead(); } }
  function renderClient() {
    var pane = $('[data-pane="client"]'), c = draft.c, f = full(draft), linked = clientById(draft.client_id);
    if (!f.items.length) { pane.innerHTML = '<div class="pro-empty"><p class="lead">' + esc(t('emptyItems')) + '</p><button class="btn" type="button" data-go="items">' + ic('package') + esc(t('tab_items')) + '</button></div>'; $('[data-go]', pane).onclick = function () { show('items'); }; return; }
    var fld = function (k, type, extra) { return '<label class="fld"><span>' + esc(t('c_' + k)) + '</span><input name="' + k + '" type="' + type + '" value="' + esc(c[k] || '') + '"' + (extra || '') + '></label>'; };
    var pickBox = linked
      ? '<div class="pro-linked"><span>' + esc(t('linkedTo')) + ' <b>' + esc(linked.name || linked.phone || linked.id) + '</b></span><button class="link" type="button" data-client="' + esc(linked.id) + '">' + ic('user') + esc(t('cOpenFile')) + '</button><button class="link" type="button" data-unlink>' + ic('users') + esc(t('cChange')) + '</button></div>'
      : '<div class="pro-cpick"><label class="fld"><span>' + esc(t('cPick')) + '</span><input type="search" data-cpq autocomplete="off" placeholder="' + esc(t('cPickPh')) + '"></label><ul class="pro-sugg" data-cps></ul><p class="pro-tipline">' + tip('cPickHelp') + '</p></div>';
    pane.innerHTML = pickBox + '<form class="pro-client" data-cform novalidate>' +
      (draft.from ? '<p class="note ok">' + esc(t('fromLink')) + ' ' + esc(draft.from) + '</p>' : '') +
      '<div class="pro-grid2">' + fld('name', 'text', ' autocomplete="off"') + fld('phone', 'tel', ' inputmode="tel" dir="ltr" autocomplete="off"') + fld('city', 'text') + fld('address', 'text') + '</div>' + fld('email', 'email', ' dir="ltr" autocomplete="off"') +
      '<fieldset class="pro-radios"><legend>' + esc(t('c_delivery')) + '</legend><label class="opt"><input type="radio" name="delivery" value="pickup"' + (c.delivery !== 'delivery' ? ' checked' : '') + '> ' + esc(t('pickup')) + '</label><label class="opt"><input type="radio" name="delivery" value="delivery"' + (c.delivery === 'delivery' ? ' checked' : '') + '> ' + esc(t('delivery')) + '</label></fieldset>' +
      '<label class="fld"><span>' + esc(t('c_qnotes')) + '</span><textarea name="notes" rows="2">' + esc(c.notes || '') + '</textarea></label>' +
      '<div class="pro-grid2"><label class="fld"><span>' + esc(t('docLang')) + '</span><select name="lang">' + ['he', 'fr', 'en'].map(function (l) { return '<option value="' + l + '"' + (draft.lang === l ? ' selected' : '') + '>' + esc(t('lang_' + l)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld"><span>' + esc(t('status')) + '</span><select name="status">' + ST.map(function (s) { return '<option value="' + s + '"' + (draft.status === s ? ' selected' : '') + '>' + esc(t('st_' + s)) + '</option>'; }).join('') + '</select></label></div>' +
      '</form>' +
      '<div class="pro-send"><button class="btn btn-dark" type="button" data-save>' + ic('save') + esc(draft.saved ? t('saveAgain') : t('saveHist')) + '</button>' +
      '<button class="btn btn-wa" type="button" data-wa-client>' + ic('chat') + esc(t('sendClient')) + '</button><button class="btn" type="button" data-copy>' + ic('clipboard') + esc(t('copyText')) + '</button></div>' +
      '<p class="note" data-cmsg aria-live="polite"></p>' +
      '<div class="pro-doc" data-doc-wrap><div data-doc></div>' + Q.actionsHtml(true) + '</div>';
    bindCommon(pane);
    var ul = $('[data-unlink]', pane); if (ul) ul.addEventListener('click', function () { draft.client_id = ''; CF.forEach(function (k) { draft.c[k] = ''; }); touch(); renderClient(); drawHead(); });
    var cpq = $('[data-cpq]', pane);
    if (cpq) {
      var cps = $('[data-cps]', pane);
      cpq.addEventListener('input', function () {
        var r = searchClients(cpq.value);
        cps.innerHTML = cpq.value.trim() ? (r.length ? r.map(function (x) { return '<li role="option" data-cpick="' + esc(x.id) + '"><span><b>' + esc(x.name || t('noName')) + '</b><small><bdi>' + esc(x.phone) + '</bdi> ' + esc(x.city) + '</small></span></li>'; }).join('') : '<li class="pro-none">' + esc(t('cNoneFound')) + '</li>') : '';
      });
      cps.addEventListener('click', function (e) { var li = e.target.closest('[data-cpick]'); if (!li) return; draft.client_id = li.getAttribute('data-cpick'); syncC(draft); touch(); toast(t('linkedOk')); renderClient(); drawHead(); });
    }
    var form = $('[data-cform]', pane), act = null;
    var drawDoc = function () { $('[data-doc]', pane).innerHTML = Q.html(Q.quoteModel(full(draft), draft.lang)); if (act) act.reset(); };
    drawDoc();
    act = Q.actions($('[data-doc-actions]', pane), function () { return Q.quoteModel(full(draft), draft.lang); }, 'devis-' + draft.id, function () { return Q.quoteText(full(draft), draft.lang, 'offer', Q.linkFor(full(draft))); });
    var timer;
    form.addEventListener('input', function (e) {
      var el = e.target; if (!el.name) return;
      if (el.name === 'lang') draft.lang = el.value;
      else if (el.name === 'status') { draft.status = el.value; if (el.value === 'sent' && !draft.sentAt) draft.sentAt = nowIso(); }
      else if (el.type !== 'radio') {
        draft.c[el.name] = el.value.trim();
        var lc = clientById(draft.client_id);
        if (lc && CF.indexOf(el.name) >= 0) { lc[el.name] = draft.c[el.name]; saveClient(lc); }
      }
      touch(); renderTop(); drawHead();
      clearTimeout(timer); timer = setTimeout(drawDoc, 400);
    });
    form.addEventListener('change', function (e) { if (e.target.name === 'delivery') { draft.c.delivery = form.delivery.value; touch(); drawDoc(); } });
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    $('[data-save]', pane).addEventListener('click', function () { if (saveDraft()) { $('[data-save]', pane).innerHTML = ic('save') + esc(t('saveAgain')); if (!linked && draft.client_id) renderClient(); } });
    var msg = $('[data-cmsg]', pane);
    $('[data-wa-client]', pane).addEventListener('click', function () {
      if (!draft.c.phone) { msg.textContent = t('noPhone'); msg.className = 'note err'; form.phone.focus(); }
      if (!saveDraft()) return; markSent();
      var f2 = full(draft);
      window.open(Q.wa(draft.c.phone, Q.quoteText(f2, draft.lang, 'offer', Q.linkFor(f2))), '_blank', 'noopener');
      if (!linked && draft.client_id) renderClient(); else form.status.value = draft.status;
    });
    $('[data-copy]', pane).addEventListener('click', function () {
      var f2 = full(draft), txt = Q.quoteText(f2, draft.lang, 'offer', Q.linkFor(f2));
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { toast(t('copied')); }, function () { msg.textContent = t('copyFail'); msg.className = 'note err'; });
    });
  }

  /* ---------- step 3: purchase orders, one per supplier ---------- */
  function split(f) {
    var g = {}, order = [];
    f.items.forEach(function (x) { if (x.custom) return; var k = String(x.sup || cfg.def).toUpperCase(); if (!g[k]) { g[k] = []; order.push(k); } g[k].push(x); });
    return order.map(function (k) { return { code: k, items: g[k] }; });
  }

  /* ---------- bons de commande fournisseur : un seul code pour la fiche client, l'onglet Fournisseurs et l'étape « Fournisseurs » ---------- */
  function poOf(o, code) { return (o.po && o.po[code]) || { st: 'todo', direct: false }; }
  function poOpenWa(o, code, items) {   // ouvre le bon dans WhatsApp et le passe à « envoyé » s'il était « à envoyer »
    var info = supInfo(code) || { code: code, name: '', wa: '' }, po = o.po[code] || (o.po[code] = { st: 'todo', direct: false });
    var wc = poCost(), miss = wc ? items.filter(function (x) { return x.cost == null || x.cost === ''; }).length : 0;
    if (miss && !confirm(t('poMissAsk').replace('{n}', miss))) return false;
    if (!info.wa) toast(t('noSupPhone'), true);
    if (po.st === 'todo') po.st = 'sent';
    window.open(Q.wa(info.wa, Q.poText(full(o), info, items, cfg.poLang, po.direct, wc)), '_blank', 'noopener');
    return true;
  }
  function poSave(o) {   // enregistre un devis qui n'est pas dans l'éditeur (comme setStatus) et garde le brouillon à jour
    o.updated = nowIso(); o.synced = false; o.po = o.po || {};
    if (draft.id === o.id) { draft.po = clone(o.po); save(LS.draft, draft); }
    saveOrders(); pushOrder(o);
  }
  function poSend(id, code) {
    var o = orderById(id), g = o && split(full(o)).filter(function (x) { return x.code === code; })[0]; if (!g) return;
    if (poOpenWa(o, code, g.items)) poSave(o);
  }
  function poSet(id, code, st) {
    var o = orderById(id); if (!o) return;
    o.po = o.po || {}; (o.po[code] = o.po[code] || { st: 'todo', direct: false }).st = st; poSave(o); toast(t('savedOk') + ' · ' + t('pst_' + st));
  }
  function poAfter() { renderTop(); if (cur === 'fourn') renderFourn(); else if (cur === 'edit' && step === 'sup') renderSup(); }
  // Une ligne par fournisseur d'un devis accepté : l'état du bon + « Envoyer au fournisseur » (fiche client, tête de devis, éditeur).
  function poBarOk(o) { return billable(o) && o.status !== 'delivered' && o.items.some(function (x) { return !x.custom; }); }
  function poBarEl(o) { return poBarOk(o) ? '<div class="pro-pobar" data-pobar="' + esc(o.id) + '"></div>' : ''; }
  function drawPoBar(bar) {
    var id = bar.getAttribute('data-pobar'), o = orderById(id); if (!o) { bar.innerHTML = ''; return; }
    bar.innerHTML = split(full(o)).map(function (g) {
      var info = supInfo(g.code), po = poOf(o, g.code);
      return '<div class="pro-po-row po-' + esc(po.st) + '" data-pcode="' + esc(g.code) + '"><span class="pro-po-n">' + ic('truck') + esc((info && info.name) || g.code) + '</span>' +
        '<select data-pset aria-label="' + esc(t('status')) + '">' + PST.map(function (x) { return '<option value="' + x + '"' + (po.st === x ? ' selected' : '') + '>' + esc(t('pst_' + x)) + '</option>'; }).join('') + '</select>' +
        '<button class="btn btn-wa" type="button" data-psend title="' + esc(t('sendSup')) + '">' + ic('chat') + esc(t('sendSupShort')) + '</button>' + poBillsHtml(o, g.code) + '</div>';
    }).join('');
    $$('[data-bdoc]', bar).forEach(function (b) { b.addEventListener('click', function () { openDoc(b.getAttribute('data-bdoc')); }); });
    $$('.pro-po-row', bar).forEach(function (row) {
      var code = row.getAttribute('data-pcode');
      $('[data-pset]', row).addEventListener('change', function (e) { poSet(id, code, e.target.value); drawPoBar(bar); poAfter(); });
      $('[data-psend]', row).addEventListener('click', function () { poSend(id, code); drawPoBar(bar); poAfter(); });
    });
  }
  // la facture du fournisseur qui couvre ce devis (comptes fournisseurs) : son état et son fichier, depuis la fiche client
  function poBillsHtml(o, code) {
    var bl = cloud.staff ? billsOfOrder(o.id, code) : []; if (!bl.length) return '';
    var a = acct(code);
    return '<div class="pro-po-bills">' + bl.map(function (b) {
      var s = billSt(a, b);
      return '<span class="pro-pay pay-' + s + '">' + ic('receipt') + esc(t('poBillLine').replace('{no}', b.no || ldDay(b.date))) + ' · ' + esc(t('bst_' + s)) + '</span>' +
        (b.doc ? '<button type="button" class="link" data-bdoc="' + esc(b.doc) + '">' + ic('clip') + esc(t('billFileView')) + '</button>' : '');
    }).join('') + '</div>';
  }
  function fillPoBars(box) { $$('[data-pobar]', box).forEach(drawPoBar); }
  function syncPoBar(li, o) {   // après un changement du devis déplié : la barre apparaît, se met à jour ou disparaît
    var bar = $('[data-pobar]', li);
    if (!poBarOk(o)) { if (bar) bar.remove(); return; }
    if (!bar) { var h = $('.pro-qhead', li); h.insertAdjacentHTML('afterend', poBarEl(o)); bar = $('[data-pobar]', li); }
    drawPoBar(bar);
  }
  /* ---------- onglet Fournisseurs : tous les bons, par fournisseur, à envoyer / envoyés / reçus ---------- */
  function fournRows() {
    var rows = [];
    orders.forEach(function (o) {
      if (!billable(o)) return;
      split(full(o)).forEach(function (g) { var po = poOf(o, g.code); if (po.st === 'todo' && o.status === 'delivered') return; rows.push({ o: o, code: g.code, items: g.items, po: po }); });
    });
    return rows;
  }
  // l'onglet Fournisseurs a deux vues : « Commandes » (les bons) et « Comptes » (factures, paiements, reste à payer)
  function fournSeg() {
    return '<div class="pro-seg" role="group">' + [['orders', 'truck'], ['acct', 'wallet']].map(function (x) { return '<button type="button" data-fv="' + x[0] + '" aria-pressed="' + (view.fv === x[0]) + '">' + ic(x[1]) + esc(t('fv_' + x[0])) + '</button>'; }).join('') + '</div>';
  }
  function bindSeg(pane) { $$('[data-fv]', pane).forEach(function (b) { b.addEventListener('click', function () { view.fv = b.getAttribute('data-fv'); view.fsup = null; renderFourn(); }); }); }
  function renderFourn() {
    var pane = paneEl('fourn');
    if (DB && !cloud.checked) { pane.innerHTML = '<p class="lead pro-loading">' + esc(t('loading')) + '</p>'; return; }
    if (view.fv === 'acct') { pane.innerHTML = fournSeg() + '<div class="pro-acct" data-acbox></div>'; renderAcct($('[data-acbox]', pane)); bindSeg(pane); bindCommon(pane); return; }
    var rows = fournRows();
    if (!rows.length) { pane.innerHTML = fournSeg() + '<div class="pro-empty"><p class="lead">' + esc(t('fnEmpty')) + '</p>' + (DB && !cloud.staff ? '<p><button class="link" type="button" data-go="cfg">' + esc(t('loginGo')) + '</button></p>' : '') + '</div>'; bindSeg(pane); bindCommon(pane); return; }
    var codes = []; sups().forEach(function (x) { var c = String(x.code).toUpperCase(); if (codes.indexOf(c) < 0) codes.push(c); });
    rows.forEach(function (r) { if (codes.indexOf(r.code) < 0) codes.push(r.code); });
    var selHtml = function (st) { return '<select data-pset aria-label="' + esc(t('status')) + '">' + PST.map(function (x) { return '<option value="' + x + '"' + (st === x ? ' selected' : '') + '>' + esc(t('pst_' + x)) + '</option>'; }).join('') + '</select>'; };
    var rowHtml = function (r) {
      var o = r.o, buy = '';
      if (showCost()) { var sum = 0, miss = 0; r.items.forEach(function (x) { if (x.cost == null || x.cost === '') miss++; else sum += +x.cost * x.q; }); buy = (sum ? ' · ' + ic('out', 'c-out') + esc(t('fnBuy').replace('{x}', money(round2(sum)))) : '') + (miss ? ' · <em class="err">' + esc(t('fnBuyMiss').replace('{n}', miss)) + '</em>' : ''); }
      return '<li class="pro-todo-i" data-fo="' + esc(o.id) + '|' + esc(r.code) + '"><div class="pro-todo-t"><button type="button" class="link pro-todo-open" data-open="' + esc(o.id) + '">' + esc(oName(o) || t('noName')) + '</button>' +
        '<small><bdi>' + esc(o.id) + '</bdi> · ' + esc(t('fnItems').replace('{n}', r.items.length)) + buy + (r.po.direct ? ' · ' + ic('truck') + esc(t('fnDirectShort')) : '') + '</small></div><div class="pro-todo-a">' + selHtml(r.po.st) +
        '<button class="btn btn-wa" type="button" data-psend title="' + esc(t('sendSup')) + '">' + ic('chat') + esc(t('sendSupShort')) + '</button><button class="btn" type="button" data-open="' + esc(o.id) + '">' + ic('edit') + esc(t('open')) + '</button></div></li>';
    };
    // « envoyés » : les commandes parties dans un même bon groupé restent ensemble, avec « tout reçu » / « revoir » / « remettre à envoyer »
    var waitHtml = function (list, code) {
      var seen = {}, h = '';
      list.forEach(function (r) {
        var bid = r.po.batch;
        if (!bid) { h += rowHtml(r); return; }
        if (seen[bid]) return; seen[bid] = 1;
        var mine = list.filter(function (x) { return x.po.batch === bid; }), q = 0; mine.forEach(function (x) { x.items.forEach(function (y) { q += +y.q || 0; }); });
        h += '<li class="pro-fbatch-i" data-batch-id="' + esc(bid) + '" data-bcode="' + esc(code) + '"><div class="pro-todo-t"><b>' + ic('send') + esc(t('fnBatchHead').replace('{d}', fmtDT(r.po.sentAt) || fmtD(r.o.updated))) + '</b><small>' + esc(t('fnBatchSum').replace('{n}', mine.length).replace('{q}', q)) + '</small></div>' +
          '<div class="pro-todo-a"><button class="btn btn-ok" type="button" data-brecv>' + ic('package') + esc(t('fnBatchRecv')) + '</button><button class="btn" type="button" data-bsee>' + ic('eye') + esc(t('fnBatchSee')) + '</button><button class="link danger" type="button" data-bundo>' + ic('rotate') + esc(t('fnBatchUndo')) + '</button></div></li>' +
          '<li class="pro-fbatch-list"><ul class="pro-todo-list">' + mine.map(rowHtml).join('') + '</ul></li>';
      });
      return h;
    };
    var sec = function (k, list, open, code) {
      if (!list.length) return '';
      return '<details class="pro-fsec fs-' + k + '"' + (open ? ' open' : '') + '><summary>' + ic({ send: 'send', wait: 'hourglass', recv: 'package' }[k]) + esc(t('fnSec_' + k)) + ' <small>' + list.length + '</small></summary><ul class="pro-todo-list">' + (k === 'wait' ? waitHtml(list, code) : list.map(rowHtml).join('')) + '</ul></details>';
    };
    pane.innerHTML = fournSeg() + poPriceOpt() + codes.map(function (c) {
      var mine = rows.filter(function (r) { return r.code === c; }); if (!mine.length) return '';
      var info = supInfo(c), by = function (f) { return mine.filter(f); }, nb = batchRows(c).length;
      return '<article class="pro-fcard"><h3>' + ic('truck') + esc((info && info.name) || t('supUnknown').replace('{code}', c)) + ' <small>' + esc(c) + '</small></h3>' +
        (nb ? '<div class="pro-fbatch"><button class="btn btn-ok" type="button" data-batch="' + esc(c) + '">' + ic('send') + esc(t('fnBatchBtn').replace('{n}', nb)) + '</button><small>' + esc(t('fnBatchHint')) + '</small></div>' : '') +
        sec('send', by(function (r) { return r.po.st === 'todo'; }), true, c) +
        sec('wait', by(function (r) { return r.po.st !== 'todo' && r.po.st !== 'received'; }), true, c) +
        sec('recv', by(function (r) { return r.po.st === 'received'; }), false, c) + '</article>';
    }).join('');
    bindSeg(pane); bindCommon(pane);
    bindPoPrice(pane, renderFourn);
    $$('[data-fo]', pane).forEach(function (li) {
      var p = li.getAttribute('data-fo').split('|');
      $('[data-pset]', li).addEventListener('change', function (e) { poSet(p[0], p[1], e.target.value); poAfter(); });
      $('[data-psend]', li).addEventListener('click', function () { poSend(p[0], p[1]); poAfter(); });
    });
    $$('[data-batch]', pane).forEach(function (b) { b.addEventListener('click', function () { openBatch(b.getAttribute('data-batch')); }); });
    $$('[data-batch-id]', pane).forEach(function (li) {
      var bid = li.getAttribute('data-batch-id'), code = li.getAttribute('data-bcode');
      $('[data-brecv]', li).addEventListener('click', function () { batchSet(code, bid, 'received'); });
      $('[data-bsee]', li).addEventListener('click', function () { openBatch(code, bid); });
      $('[data-bundo]', li).addEventListener('click', function () { batchSet(code, bid, 'todo'); });
    });
  }
  /* ---------- bon groupé : toutes les commandes « à envoyer » d'un fournisseur en un seul bon ----------
     Raphaël, 29/12 : les clients passent à des heures différentes, chacun avec sa petite commande ; plutôt qu'un bon par client,
     un bouton par fournisseur envoie un seul bon, mêmes produits additionnés, avec la photo de chaque modèle (« qu'on sache qu'ils
     prennent les bons modèles »). Chaque commande incluse passe à « envoyée » et garde le numéro du bon (po.batch, po.sentAt).
     Une livraison directe chez un client n'y entre pas : elle a sa propre adresse, elle part seule. */
  function batchRows(code) { return fournRows().filter(function (r) { return r.code === code && r.po.st === 'todo' && !r.po.direct; }); }
  function poMerge(rows) {
    var g = {}, keys = [];
    rows.forEach(function (r) {
      r.items.forEach(function (x) {
        var k = (Q.refKey(x.r) || x.img || Q.nameOf(x, 'he')) + '|' + String(x.s || '').trim().toLowerCase(), m = g[k], c = x.cost != null && x.cost !== '' && !isNaN(+x.cost) ? +x.cost : null;
        if (!m) { m = g[k] = Object.assign({}, x, { q: 0, sum: 0, miss: false }); keys.push(k); }
        m.q += +x.q || 0; if (c == null) m.miss = true; else m.sum += c * (+x.q || 0);
      });
    });
    return keys.map(function (k) { var m = g[k]; m.cost = m.miss || !m.q ? null : round2(m.sum / m.q); delete m.sum; delete m.miss; return m; });
  }
  function batchSet(code, bid, st) {   // « tout reçu » (received) ou « remettre à envoyer » (todo) pour toutes les commandes d'un bon groupé
    var n = 0;
    orders.forEach(function (o) {
      var po = o.po && o.po[code]; if (!po || po.batch !== bid) return;
      if (st === 'received' ? po.st === 'received' : po.st !== 'sent') return;   // « remettre à envoyer » ne touche qu'aux commandes encore « envoyée »
      po.st = st; if (st === 'todo') { delete po.batch; delete po.sentAt; } n++; poSave(o);
    });
    toast(t('fnBatchSet').replace('{n}', n).replace('{st}', t('pst_' + st))); poAfter();
  }
  function openBatch(code, bid) {   // bid : revoir un bon déjà envoyé (rien ne change d'état)
    var info = supInfo(code) || { code: code, name: '', wa: '' };
    var rows = bid ? fournRows().filter(function (r) { return r.code === code && r.po.batch === bid; }) : batchRows(code);
    if (!rows.length) { toast(t('fnBatchNone'), true); return; }
    var id = bid || Q.newId(), items = poMerge(rows), n = rows.length, sent = !!bid, ref = { id: id, c: {} };
    var q = items.reduce(function (a, x) { return a + (+x.q || 0); }, 0);
    var direct = bid ? 0 : fournRows().filter(function (r) { return r.code === code && r.po.st === 'todo' && r.po.direct; }).length;
    var model = function () { return Q.poModel(ref, info, items, cfg.poLang, false, poCost(), { n: n }); };
    var text = function () { return Q.poText(ref, info, items, cfg.poLang, false, poCost(), { n: n }); };
    var m = modal('<header class="pro-modal-head"><h3>' + ic('truck') + esc(t('fnBatchTitle').replace('{sup}', (info && info.name) || code)) + '</h3><button type="button" class="qremove" data-mclose aria-label="' + esc(t('close')) + '">✕</button></header>' +
      '<p class="pro-tipline">' + esc(t('fnBatchSum').replace('{n}', n).replace('{q}', q)) + '</p>' + poPriceOpt() + '<p class="note err" data-bmiss hidden></p>' +
      (direct ? '<p class="note">' + ic('truck') + esc(t('fnBatchDirect').replace('{n}', direct)) + '</p>' : '') +
      '<p class="note ok" data-bstate' + (sent ? '' : ' hidden') + '>' + ic('check-circle') + '<span>' + esc(sent ? t('fnBatchAlready') : '') + '</span></p>' +
      '<div class="pro-doc" data-doc-wrap>' + Q.actionsHtml(true) + '<div class="pro-send"><button class="btn btn-wa" type="button" data-bwa>' + ic('chat') + esc(t('fnBatchWaText')) + '</button><button class="btn" type="button" data-bcopy>' + ic('clipboard') + esc(t('copyText')) + '</button></div><div data-doc></div></div>');
    var box = m.el, act;
    var mark = function () {   // le bon est parti : ses commandes passent à « envoyée » (une seule fois)
      if (sent) return; sent = true;
      var at = nowIso();
      rows.forEach(function (r) { var po = r.o.po[code] || (r.o.po[code] = { st: 'todo', direct: false }); if (po.st === 'todo') { po.st = 'sent'; po.batch = id; po.sentAt = at; poSave(r.o); } });
      var s = $('[data-bstate]', box); s.hidden = false; $('span', s).textContent = t('fnBatchSent').replace('{n}', n);
      toast(t('fnBatchSent').replace('{n}', n)); poAfter();
    };
    var draw = function () {
      $('[data-doc]', box).innerHTML = Q.html(model());
      var miss = poCost() ? items.filter(function (x) { return x.cost == null; }).length : 0, w = $('[data-bmiss]', box);
      w.hidden = !miss; w.textContent = miss ? t('poMissWarn').replace('{n}', miss) : '';
    };
    draw();
    act = Q.actions($('[data-doc-actions]', box), model, 'commande-groupee-' + id + '-' + code, text, mark);
    bindPoPrice(box, function () { draw(); act.reset(); if (cur === 'fourn') renderFourn(); });
    $('[data-bwa]', box).addEventListener('click', function () {
      if (!info.wa) toast(t('noSupPhone'), true);
      window.open(Q.wa(info.wa, text()), '_blank', 'noopener'); mark();
    });
    $('[data-bcopy]', box).addEventListener('click', function () { (navigator.clipboard ? navigator.clipboard.writeText(text()) : Promise.reject()).then(function () { toast(t('copied')); }, function () { toast(t('copyFail'), true); }); });
  }
  /* ---------- comptes fournisseurs : factures, paiements (en plusieurs fois), reste à payer, ce qui reste à recevoir ----------
     Raphaël, 29/12 : « insérer la facture du fournisseur, noter si elle est payée ou pas, comment j'ai payé (virement, espèces)
     avec la preuve ; payer en plusieurs fois (je dois 10 000, j'en paie 5 000) ; un total par fournisseur, ce qui me reste à
     payer ; ce que je dois recevoir des commandes ouvertes ; un visuel simple, quadrillé, à la Excel, tout carré ».
     Données : boutique.ledger (scripts/crm/schema.sql), une ligne par facture (BIL-…) ou par paiement au fournisseur (SPY-…).
     Le fichier de la facture et la preuve du paiement sont des documents sans devis (boutique.docs), jamais lus par Claude.
     Un paiement rattaché à une facture la solde d'abord ; le reste, et les paiements « automatiques », couvrent les factures
     de la plus ancienne à la plus récente. Reste à payer = total des factures TTC − total des paiements (négatif = avance). */
  var ledger = [], ledgerErr = '';
  function pullLedger() {
    return DB.rpc('boutique_ledger', {}).then(function (list) {
      ledgerErr = ''; ledger = (list || []).map(function (r) { return Object.assign({}, r.data || {}, { id: r.id, kind: r.kind, sup: r.sup, updated: r.updated_at }); });
    }, function (e) { ledgerErr = (e && e.message) || 'error'; });
  }
  function byLdDate(a, b) { var x = String(a.date || '') + (a.created || ''), y = String(b.date || '') + (b.created || ''); return x < y ? -1 : x > y ? 1 : 0; }
  function acct(code) {
    var bills = ledger.filter(function (x) { return x.kind === 'bill' && x.sup === code; }).sort(byLdDate);
    var pays = ledger.filter(function (x) { return x.kind === 'pay' && x.sup === code; }).sort(byLdDate);
    var rest = {}, paid = {}, free = 0, billed = 0, out = 0;
    bills.forEach(function (b) { rest[b.id] = round2(+b.ttc || 0); paid[b.id] = 0; billed += +b.ttc || 0; });
    pays.forEach(function (p) {
      var a = +p.amount || 0; out += a;
      if (p.bill && rest[p.bill] > 0) { var u = Math.min(a, rest[p.bill]); rest[p.bill] = round2(rest[p.bill] - u); paid[p.bill] = round2(paid[p.bill] + u); a -= u; }
      free += a;
    });
    bills.forEach(function (b) { if (free <= 0.005) return; var u = Math.min(free, rest[b.id]); rest[b.id] = round2(rest[b.id] - u); paid[b.id] = round2(paid[b.id] + u); free -= u; });
    var rows = fournRows().filter(function (r) { return r.code === code; }), billedOrders = {};
    bills.forEach(function (b) { (b.orders || []).forEach(function (id) { billedOrders[id] = b; }); });
    var wait = rows.filter(function (r) { return r.po.st !== 'todo' && r.po.st !== 'received'; }), pcs = 0, est = 0;
    wait.forEach(function (r) { r.items.forEach(function (x) { pcs += +x.q || 0; if (x.cost != null && x.cost !== '') est += +x.cost * x.q; }); });
    return { bills: bills, pays: pays, rest: rest, paid: paid, billed: round2(billed), out: round2(out), due: round2(billed - out), wait: wait.length, pcs: pcs, est: round2(est),
      noBill: rows.filter(function (r) { return r.po.st !== 'todo' && !billedOrders[r.o.id]; }), billedOrders: billedOrders };
  }
  function billAi(b) { return b.ai === 'pending' || b.ai === 'check' || b.ai === 'error' ? b.ai : ''; }
  function billPill(a, b) {
    var ai = billAi(b), s = billSt(a, b);
    if (ai) return '<span class="pro-pay pay-ai-' + ai + '" title="' + esc(t('bai_' + ai)) + '">' + ic(ai === 'pending' ? 'hourglass' : 'alert') + '<span class="g-stt">' + esc(t('bai_' + ai)) + '</span></span>';
    return '<span class="pro-pay pay-' + s + '" title="' + esc(t('bst_' + s)) + '">' + ic(PAYI[s]) + '<span class="g-stt">' + esc(t('bst_' + s)) + '</span></span>';
  }
  function billSt(a, b) { return a.rest[b.id] <= 0.005 ? 'full' : a.paid[b.id] > 0 ? 'part' : 'none'; }
  function billsOfOrder(oid, code) { return ledger.filter(function (x) { return x.kind === 'bill' && x.sup === code && (x.orders || []).indexOf(oid) >= 0; }); }
  function supName(c) { var i = supInfo(c); return (i && i.name) || t('supUnknown').replace('{code}', c); }
  function acctCodes() {
    var codes = [], add = function (c) { c = String(c || '').toUpperCase(); if (c && codes.indexOf(c) < 0) codes.push(c); };
    sups().forEach(function (x) { add(x.code); }); fournRows().forEach(function (r) { add(r.code); }); ledger.forEach(function (x) { add(x.sup); });
    return codes;
  }
  function ldDay(d) { return d ? fmtD(d + 'T12:00:00') : ''; }
  function acctAfter() { renderTop(); if (cur === 'fourn') renderFourn(); }
  function rowGo(box, sel, fn) {   // a grid row opens on tap and on Enter / Space
    $$(sel, box).forEach(function (tr) {
      tr.addEventListener('click', function (e) { if (e.target.closest('a, button')) return; fn(tr); });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(tr); } });
    });
  }
  function renderAcct(box) {
    if (!cloud.staff) { box.innerHTML = '<div class="pro-empty"><p class="lead">' + esc(t('acNeedLogin')) + '</p><p><button class="link" type="button" data-go="cfg">' + esc(t('loginGo')) + '</button></p></div>'; return; }
    if (ledgerErr) { box.innerHTML = '<p class="note err">' + esc(t('acFail').replace('{e}', ledgerErr)) + '</p>'; return; }
    if (view.fsup) { renderSupAcct(box, view.fsup); return; }
    var codes = acctCodes();
    if (!codes.length) { box.innerHTML = '<div class="pro-empty"><p class="lead">' + esc(t('acNoSup')) + '</p><p><button class="link" type="button" data-go="cfg">' + esc(t('tab_cfg')) + '</button></p></div>'; return; }
    var T = { wait: 0, billed: 0, out: 0, due: 0 }, dueTd = function (v) { return '<td class="g-n ' + (v > 0.005 ? 'g-due' : 'g-ok') + '">' + money(v) + '</td>'; };
    var body = codes.map(function (c) {
      var a = acct(c); T.wait += a.wait; T.billed += a.billed; T.out += a.out; T.due += a.due;
      var nAi = a.bills.filter(function (b) { return billAi(b); }).length;
      return '<tr data-acsup="' + esc(c) + '" tabindex="0" role="button"><th scope="row">' + ic('truck') + '<span>' + esc(supName(c)) + '</span>' + (nAi ? '<small class="g-ai">' + esc(t('acToCheck').replace('{n}', nAi)) + '</small>' : '') + '</th>' +
        '<td class="g-n">' + (a.wait ? '<b>' + a.wait + '</b><small>' + esc(t('acPcs').replace('{q}', a.pcs)) + '</small>' : '<span class="g-0">—</span>') + '</td>' +
        '<td class="g-n">' + money(a.billed) + '</td><td class="g-n g-w">' + money(a.out) + '</td>' + dueTd(a.due) + '</tr>';
    }).join('');
    box.innerHTML = '<div class="pro-gridwrap"><table class="pro-grid pro-acgrid"><thead><tr><th scope="col">' + esc(t('acCol_sup')) + '</th><th scope="col" class="g-n">' + ic('hourglass') + esc(t('acCol_recv')) + '</th><th scope="col" class="g-n">' + ic('receipt') + esc(t('acCol_billed')) + '</th><th scope="col" class="g-n g-w">' + ic('out', 'c-out') + esc(t('acCol_paid')) + '</th><th scope="col" class="g-n">' + ic('wallet') + esc(t('acCol_due')) + '</th></tr></thead>' +
      '<tbody>' + body + '</tbody><tfoot><tr><th scope="row">' + esc(t('acTotal')) + '</th><td class="g-n">' + (T.wait || '—') + '</td><td class="g-n">' + money(round2(T.billed)) + '</td><td class="g-n g-w">' + money(round2(T.out)) + '</td>' + dueTd(round2(T.due)) + '</tr></tfoot></table></div>' +
      '<p class="pro-tipline">' + esc(t('acTapHint')) + '</p>';
    rowGo(box, '[data-acsup]', function (tr) { view.fsup = tr.getAttribute('data-acsup'); renderFourn(); });
  }
  function renderSupAcct(box, code) {
    var a = acct(code), bills = a.bills.slice().reverse(), pays = a.pays.slice().reverse(), sum = function (l, k) { return round2(l.reduce(function (s, x) { return s + (+x[k] || 0); }, 0)); };
    var billNo = function (id) { var b = a.bills.filter(function (x) { return x.id === id; })[0]; return b ? (b.no || ldDay(b.date)) : ''; };
    var h = '<div class="pro-acc-head"><button class="btn" type="button" data-acback>' + ic('back', 'pi-dir') + esc(t('acBack')) + '</button><h3>' + ic('truck') + esc(supName(code)) + ' <small>' + esc(code) + '</small></h3></div>' +
      '<dl class="pro-cnums pro-acnums"><div><dt>' + ic('hourglass') + esc(t('acRecv')) + '</dt><dd>' + esc(a.wait ? t('acRecvSub').replace('{n}', a.wait).replace('{q}', a.pcs) : t('acRecvNone')) + '</dd>' + (a.wait && a.est && showCost() ? '<small>' + esc(t('fnBuy').replace('{x}', money(a.est))) + '</small>' : '') + '</div>' +
      '<div><dt>' + ic('receipt') + esc(t('acBilled')) + '</dt><dd>' + money(a.billed) + '</dd></div>' +
      '<div><dt>' + ic('out', 'c-out') + esc(t('acPaid')) + '</dt><dd>' + money(a.out) + '</dd></div>' +
      '<div class="' + (a.due > 0.005 ? 'err' : 'ok') + '"><dt>' + ic('wallet') + esc(t('acDue')) + '</dt><dd>' + esc(a.due < -0.005 ? t('acCredit').replace('{x}', money(-a.due)) : money(a.due)) + '</dd></div></dl>' +
      '<div class="pro-send pro-acbtns"><button class="btn btn-dark" type="button" data-addbill>' + ic('plus') + esc(t('acAddBill')) + '</button><button class="btn btn-ok" type="button" data-addpay>' + ic('banknote') + esc(t('acAddPay')) + '</button></div>' +
      (a.noBill.length ? '<p class="note">' + ic('alert') + esc(t('acNoInv').replace('{n}', a.noBill.length)) + '</p>' : '');
    h += '<h4 class="pro-sumh">' + ic('receipt') + esc(t('acBills')) + ' <small>' + bills.length + '</small></h4>';
    h += bills.length ? '<div class="pro-gridwrap"><table class="pro-grid pro-billgrid"><thead><tr><th scope="col">' + esc(t('bCol_date')) + '</th><th scope="col">' + esc(t('bCol_no')) + '</th><th scope="col" class="g-n g-w">' + esc(t('bCol_ht')) + '</th><th scope="col" class="g-n g-w">' + esc(t('bCol_vat')) + '</th><th scope="col" class="g-n">' + esc(t('bCol_ttc')) + '</th><th scope="col" class="g-n g-w">' + esc(t('bCol_paid')) + '</th><th scope="col" class="g-n">' + esc(t('bCol_rest')) + '</th><th scope="col">' + esc(t('bCol_st')) + '</th></tr></thead><tbody>' +
      bills.map(function (b) {
        var wait = billAi(b) === 'pending' && !(+b.ttc > 0), m = function (v) { return wait ? '…' : money(v); };
        return '<tr data-bill="' + esc(b.id) + '" tabindex="0" role="button"><td>' + esc(ldDay(b.date)) + '</td><td><bdi>' + esc(b.no || '—') + '</bdi>' + (b.doc ? ic('clip', 'g-clip') : '') + '</td>' +
          '<td class="g-n g-w">' + m(b.ht) + '</td><td class="g-n g-w">' + m(b.vat) + '</td><td class="g-n">' + m(b.ttc) + '</td><td class="g-n g-w">' + m(a.paid[b.id]) + '</td>' +
          '<td class="g-n ' + (a.rest[b.id] > 0.005 ? 'g-due' : 'g-ok') + '">' + (wait ? '…' : money(a.rest[b.id])) + '</td><td>' + billPill(a, b) + '</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><th scope="row" colspan="2">' + esc(t('acTotal')) + '</th><td class="g-n g-w">' + money(sum(bills, 'ht')) + '</td><td class="g-n g-w">' + money(sum(bills, 'vat')) + '</td><td class="g-n">' + money(a.billed) + '</td><td class="g-n g-w">' + money(round2(a.billed - Object.keys(a.rest).reduce(function (s, k) { return s + a.rest[k]; }, 0))) + '</td><td class="g-n">' + money(round2(Object.keys(a.rest).reduce(function (s, k) { return s + a.rest[k]; }, 0))) + '</td><td></td></tr></tfoot></table></div>'
      : '<p class="pro-tipline">' + esc(t('acBillsEmpty')) + '</p>';
    h += '<h4 class="pro-sumh">' + ic('out', 'c-out') + esc(t('acPays')) + ' <small>' + pays.length + '</small></h4>';
    h += pays.length ? '<div class="pro-gridwrap"><table class="pro-grid pro-paygrid"><thead><tr><th scope="col">' + esc(t('bCol_date')) + '</th><th scope="col" class="g-n">' + esc(t('pCol_amount')) + '</th><th scope="col">' + esc(t('pCol_method')) + '</th><th scope="col">' + esc(t('pCol_bill')) + '</th></tr></thead><tbody>' +
      pays.map(function (p) {
        return '<tr data-spay="' + esc(p.id) + '" tabindex="0" role="button"><td>' + esc(ldDay(p.date)) + '</td><td class="g-n"><b>' + money(p.amount) + '</b>' + (p.doc ? ic('clip', 'g-clip') : '') + '</td><td>' + ic(PMI[p.method] || 'dot') + '<span class="g-pm">' + esc(t('pm_' + p.method)) + '</span></td><td><bdi>' + esc(p.bill ? billNo(p.bill) || '—' : t('spAutoShort')) + '</bdi>' + (p.note ? '<small>' + esc(p.note) + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><th scope="row">' + esc(t('acTotal')) + '</th><td class="g-n">' + money(a.out) + '</td><td colspan="2"></td></tr></tfoot></table></div>'
      : '<p class="pro-tipline">' + esc(t('acPaysEmpty')) + '</p>';
    box.innerHTML = h;
    $('[data-acback]', box).addEventListener('click', function () { view.fsup = null; renderFourn(); });
    $('[data-addbill]', box).addEventListener('click', function () { openBillForm(code); });
    $('[data-addpay]', box).addEventListener('click', function () { openSupPayForm(code); });
    rowGo(box, '[data-bill]', function (tr) { openBillForm(code, tr.getAttribute('data-bill')); });
    rowGo(box, '[data-spay]', function (tr) { openSupPayForm(code, tr.getAttribute('data-spay')); });
  }
  function ldSave(row) {
    var p = clone(row); delete p.updated;
    return DB.rpc('boutique_ledger_save', { p: p }).then(function (r) {
      row.updated = r && r.updated_at; ledger = ledger.filter(function (x) { return x.id !== row.id; }); ledger.push(row); return row;
    });
  }
  // le fichier de la facture / la preuve du paiement : un document sans devis ; read = la facture part au lecteur du PC (Claude)
  function ldDoc(file, name, note, read) {
    var did = 'DOC-' + rnd(10);
    return prepFile(file).then(function (f) {
      var nm = name + (f.mime === 'application/pdf' ? '.pdf' : '.jpg');
      return DB.rpc('boutique_doc_add', { p: { id: did, order_id: '', client_id: '', name: nm, mime: f.mime, b64: f.b64, note: note, analyze: !!read, kind: read ? 'bill' : 'quote' } }).then(function (r) {
        docs.unshift({ id: did, order_id: null, client_id: null, name: nm, mime: f.mime, size: r && r.size, note: note, ai_state: read ? 'pending' : 'none', ai_note: '', kind: read ? 'bill' : 'quote', created_at: nowIso(), updated_at: nowIso() });
        return did;
      });
    });
  }
  // enregistre une facture / un paiement avec son fichier ; le fichier remplacé ou retiré est supprimé, un fichier envoyé pour rien aussi
  function ldStore(row, ed, st, docName, msg, btn, done, read) {
    btn.disabled = true;
    if (st.file) { msg.textContent = t('payProofSending'); msg.className = 'note'; }
    (st.file ? ldDoc(st.file, docName, row.date, read) : Promise.resolve(st.keep)).then(function (did) {
      row.doc = did || '';
      return ldSave(row).then(function () { if (ed && ed.doc && ed.doc !== row.doc) dropDoc(ed.doc); done(); if (read) fastPoll(); }, function (er) { if (st.file && did) dropDoc(did); throw er; });
    }).catch(function (er) { btn.disabled = false; msg.textContent = t('acSaveFail').replace('{e}', er.message); msg.className = 'note err'; });
  }
  function ldDelete(row, ask, okMsg, m) {
    if (!confirm(ask)) return;
    DB.rpc('boutique_ledger_delete', { p_id: row.id }).then(function () {
      ledger = ledger.filter(function (x) { return x.id !== row.id; }); if (row.doc) dropDoc(row.doc);
      m.close(); toast(okMsg); acctAfter();
    }, function (e) { toast(t('acSaveFail').replace('{e}', e.message), true); });
  }
  function openBillForm(code, id) {
    var ed = id ? ledger.filter(function (x) { return x.id === id; })[0] : null; if (id && !ed) return;
    var a = acct(code), rate = Q.vatRate(), st = { file: null, keep: ed ? (ed.doc || '') : '', thumb: '' }, linked = ed ? (ed.orders || []) : [];
    var cand = fournRows().filter(function (r) { var b = a.billedOrders[r.o.id]; return r.code === code && r.po.st !== 'todo' && (!b || (ed && b.id === ed.id) || linked.indexOf(r.o.id) >= 0); });
    var pcs = function (r) { return r.items.reduce(function (s, x) { return s + (+x.q || 0); }, 0); };
    var num = function (v) { return v == null || v === '' ? '' : v; };
    var m = modal('<header class="pro-modal-head"><h3>' + ic('receipt') + esc((ed ? t('billEdit') : t('billNew')).replace('{sup}', supName(code))) + '</h3><button type="button" class="qremove" data-mclose aria-label="' + esc(t('close')) + '">✕</button></header>' +
      '<form class="pro-payform" data-bform novalidate>' +
      '<div class="pro-proof"><span class="pro-proof-l">' + esc(t('billFile')) + '</span><div class="pro-proof-b" data-proof></div></div>' +
      '<label class="opt pro-bai" data-bairow hidden><input type="checkbox" data-bai checked> ' + ic('sparkles') + esc(t('billAiOpt')) + '</label>' +
      '<p class="note" data-bainote hidden></p>' +
      (ed && ed.ai === 'check' ? '<p class="note pro-aicheck">' + ic('alert') + esc(t('billAiCheck')) + (ed.ai_note ? ' <small>' + esc(ed.ai_note) + '</small>' : '') + '</p>' : '') +
      (ed && ed.ai === 'error' ? '<p class="note err">' + ic('alert') + esc(t('billAiErr').replace('{e}', ed.ai_note || '')) + '</p>' : '') +
      (ed && ed.ai === 'pending' ? '<p class="note">' + ic('hourglass') + esc(t('bai_pending')) + '</p>' : '') +
      '<div class="pro-grid2"><label class="fld"><span>' + esc(t('billNo')) + '</span><input type="text" name="no" dir="ltr" autocomplete="off" value="' + esc(ed ? ed.no || '' : '') + '"></label>' +
      '<label class="fld"><span>' + esc(t('date')) + '</span><input type="date" name="date" value="' + esc(ed ? ed.date : today()) + '"></label></div>' +
      '<div class="pro-grid3"><label class="fld"><span>' + esc(t('billHt')) + '</span><input type="number" name="ht" min="0" step="0.01" inputmode="decimal" dir="ltr" value="' + esc(num(ed && ed.ht)) + '"></label>' +
      '<label class="fld"><span>' + esc(t('billVat')) + ' ' + rate + '%</span><input type="number" name="vat" min="0" step="0.01" inputmode="decimal" dir="ltr" value="' + esc(num(ed && ed.vat)) + '"></label>' +
      '<label class="fld"><span>' + esc(t('billTtc')) + '</span><input type="number" name="ttc" min="0" step="0.01" inputmode="decimal" dir="ltr" value="' + esc(num(ed && ed.ttc)) + '" required></label></div>' +
      '<details class="pro-billorders"' + (linked.length ? ' open' : '') + '><summary>' + ic('package') + esc(t('billOrders')) + ' <small data-bocount>' + linked.length + '</small></summary>' +
      (cand.length ? '<ul>' + cand.map(function (r) {
        return '<li><label class="opt"><input type="checkbox" name="ord" value="' + esc(r.o.id) + '"' + (linked.indexOf(r.o.id) >= 0 ? ' checked' : '') + '><span>' + esc(oName(r.o) || t('noName')) + '<small><bdi>' + esc(r.o.id) + '</bdi> · ' + esc(t('acPcs').replace('{q}', pcs(r))) + ' · ' + esc(t('pst_' + r.po.st)) + '</small></span></label></li>';
      }).join('') + '</ul>' : '<p class="note">' + esc(t('billOrdersNone')) + '</p>') + '</details>' +
      '<label class="fld"><span>' + esc(t('payNote')) + '</span><input type="text" name="note" value="' + esc(ed ? ed.note || '' : '') + '"></label>' +
      '<p class="note" data-bmsg aria-live="polite"></p>' +
      '<div class="pro-send"><button class="btn btn-ok" type="submit" data-bsave>' + ic('save') + esc(t('cSave')) + '</button>' +
      (ed ? '<button class="btn" type="button" data-bpay>' + ic('banknote') + esc(t('billPayBtn')) + '</button><button class="btn danger" type="button" data-bdel>' + ic('trash') + esc(t('delete')) + '</button>' : '') +
      '<button class="btn" type="button" data-mclose>' + ic('x') + esc(t('cancel')) + '</button></div></form>', function () { if (st.thumb) URL.revokeObjectURL(st.thumb); });
    var f = $('[data-bform]', m.el), msg = $('[data-bmsg]', m.el), val = function (el) { var v = parseFloat(el.value); return isNaN(v) ? null : v; }, dateTouched = !!ed;
    var aiRow = $('[data-bairow]', m.el), aiBox = $('[data-bai]', m.el), aiNote = $('[data-bainote]', m.el);
    var aiDraw = function () {   // only for a new file: the reader of the PC must be on (else it reads when it comes back)
      var typed = parseFloat(f.ttc.value) > 0;   // montant tapé : rien à lire
      aiRow.hidden = !st.file || typed;
      var off = !!st.file && !typed && aiBox.checked && !agentOnline();
      aiNote.hidden = !off; aiNote.textContent = off ? t('billAiOff') : '';
    };
    proofField($('[data-proof]', m.el), st, msg, { add: t('billFileAdd'), view: t('billFileView'), delAsk: t('billFileDelAsk'), onChange: aiDraw });
    aiBox.addEventListener('change', aiDraw); f.ht.addEventListener('input', aiDraw); f.ttc.addEventListener('input', aiDraw); f.vat.addEventListener('input', aiDraw);
    f.date.addEventListener('input', function () { dateTouched = true; });
    // HT → TVA et TTC ; TTC → HT et TVA ; TVA → TTC
    f.ht.addEventListener('input', function () { var h = val(f.ht); if (h == null) return; var v = round2(h * rate / 100); f.vat.value = v; f.ttc.value = round2(h + v); });
    f.ttc.addEventListener('input', function () { var c = val(f.ttc); if (c == null) return; var h = round2(c / (1 + rate / 100)); f.ht.value = h; f.vat.value = round2(c - h); });
    f.vat.addEventListener('input', function () { var h = val(f.ht), v = val(f.vat); if (h != null && v != null) f.ttc.value = round2(h + v); });
    f.addEventListener('change', function (e) { if (e.target.name === 'ord') $('[data-bocount]', m.el).textContent = $$('input[name="ord"]:checked', f).length; });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var ttc = val(f.ttc), ht = val(f.ht), vat = val(f.vat);
      // Claude lit : une nouvelle facture jointe avec la case cochée, ou une lecture encore en cours tant qu'aucun montant n'est tapé
      var read = !!(st.file && aiBox.checked && !(ttc > 0)), wait = read || (!st.file && ed && ed.ai === 'pending' && !(ttc > 0));
      if (!(ttc > 0) && !wait) { msg.textContent = t(st.file ? 'billBadTtcAi' : 'billBadTtc'); msg.className = 'note err'; f.ttc.focus(); return; }
      if (ttc > 0) { ttc = round2(ttc); if (ht == null) ht = round2(ttc / (1 + rate / 100)); if (vat == null) vat = round2(ttc - ht); } else { ttc = 0; ht = ht || 0; vat = vat || 0; }
      var row = { id: ed ? ed.id : 'BIL-' + rnd(10), kind: 'bill', sup: code, no: f.no.value.trim(), date: f.date.value || today(), ht: round2(ht), vat: round2(vat), ttc: ttc,
        orders: $$('input[name="ord"]:checked', f).map(function (x) { return x.value; }), note: f.note.value.trim(), created: ed ? ed.created || nowIso() : nowIso() };
      if (wait) {   // ce que Claude pourra remplir : seulement ce que Raphaël a laissé vide
        row.ai = 'pending'; row.aiFill = [];
        if (!row.no) row.aiFill.push('no');
        if (!dateTouched) row.aiFill.push('date');
        if (!(ttc > 0)) row.aiFill.push('ht', 'vat', 'ttc');
      } else row.ai = '';
      ldStore(row, ed, st, t('billFileName').replace('{sup}', supName(code)).replace('{no}', row.no || row.date), msg, $('[data-bsave]', m.el),
        function () { m.close(); toast(read ? t('billAiSent') : t('billSaved')); acctAfter(); }, read);
    });
    if (ed) {
      $('[data-bdel]', m.el).addEventListener('click', function () { ldDelete(ed, t('billDelAsk'), t('billDeleted'), m); });
      $('[data-bpay]', m.el).addEventListener('click', function () { m.close(); openSupPayForm(code, null, ed.id); });
    }
  }
  function openSupPayForm(code, id, billId) {
    var ed = id ? ledger.filter(function (x) { return x.id === id; })[0] : null; if (id && !ed) return;
    var a = acct(code), st = { file: null, keep: ed ? (ed.doc || '') : '', thumb: '' }, bill = billId || (ed ? ed.bill || '' : '');
    var amt = ed ? ed.amount : billId ? a.rest[billId] : Math.max(0, a.due), pm = ed ? ed.method : (PM.indexOf(cfg.lastSupPm) >= 0 ? cfg.lastSupPm : 'transfer');
    var m = modal('<header class="pro-modal-head"><h3>' + ic('banknote') + esc((ed ? t('spEdit') : t('spNew')).replace('{sup}', supName(code))) + '</h3><button type="button" class="qremove" data-mclose aria-label="' + esc(t('close')) + '">✕</button></header>' +
      '<form class="pro-payform" data-spform novalidate>' +
      '<label class="fld"><span>' + esc(t('payAmount')) + ' (₪)</span><input type="number" name="amount" min="0" step="0.01" inputmode="decimal" dir="ltr" value="' + esc(amt || '') + '" required></label>' +
      '<fieldset class="pro-pm"><legend>' + esc(t('payMethod')) + '</legend>' + PMO.map(function (k) { return '<label><input type="radio" name="method" value="' + k + '"' + (k === pm ? ' checked' : '') + '><span>' + ic(PMI[k]) + esc(t('pm_' + k)) + '</span></label>'; }).join('') + '</fieldset>' +
      (a.bills.length ? '<label class="fld"><span>' + esc(t('spBill')) + '</span><select name="bill"><option value="">' + esc(t('spAuto')) + '</option>' + a.bills.slice().reverse().map(function (b) {
        return '<option value="' + esc(b.id) + '"' + (b.id === bill ? ' selected' : '') + '>' + esc((b.no || '—') + ' · ' + ldDay(b.date) + ' · ' + t('dueShort') + ' ' + money(a.rest[b.id])) + '</option>';
      }).join('') + '</select></label>' : '') +
      '<div class="pro-proof"><span class="pro-proof-l">' + esc(t('payProof')) + '</span><div class="pro-proof-b" data-proof></div></div>' +
      '<div class="pro-grid2"><label class="fld"><span>' + esc(t('date')) + '</span><input type="date" name="date" value="' + esc(ed ? ed.date : today()) + '"></label>' +
      '<label class="fld"><span>' + esc(t('payNote')) + '</span><input type="text" name="note" value="' + esc(ed ? ed.note || '' : '') + '"></label></div>' +
      '<p class="note" data-pmsg aria-live="polite"></p>' +
      '<div class="pro-send"><button class="btn btn-ok" type="submit" data-spsave>' + ic(ed ? 'save' : 'banknote') + esc(ed ? t('cSave') : t('acAddPay')) + '</button>' +
      (ed ? '<button class="btn danger" type="button" data-spdel>' + ic('trash') + esc(t('delete')) + '</button>' : '') +
      '<button class="btn" type="button" data-mclose>' + ic('x') + esc(t('cancel')) + '</button></div></form>', function () { if (st.thumb) URL.revokeObjectURL(st.thumb); });
    var f = $('[data-spform]', m.el), msg = $('[data-pmsg]', m.el);
    proofField($('[data-proof]', m.el), st, msg, { add: t('payProofAdd'), view: t('payProofView'), delAsk: t('payProofDelAsk') });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = round2(parseFloat(f.amount.value));
      if (!(v > 0)) { msg.textContent = t('payBadAmount'); msg.className = 'note err'; f.amount.focus(); return; }
      var mk = f.querySelector('input[name="method"]:checked'), method = mk ? mk.value : 'other';
      var row = { id: ed ? ed.id : 'SPY-' + rnd(10), kind: 'pay', sup: code, amount: v, date: f.date.value || today(), method: method, bill: f.bill ? f.bill.value : '', note: f.note.value.trim(), created: ed ? ed.created || nowIso() : nowIso() };
      ldStore(row, ed, st, t('spProofName').replace('{sup}', supName(code)).replace('{a}', v.toFixed(2)), msg, $('[data-spsave]', m.el), function () { cfg.lastSupPm = method; saveCfg(); m.close(); toast(ed ? t('savedOk') : t('spSaved')); acctAfter(); });
    });
    if (ed) $('[data-spdel]', m.el).addEventListener('click', function () { ldDelete(ed, t('spDelAsk'), t('spDeleted'), m); });
  }
  function renderSup() {
    var pane = $('[data-pane="sup"]'), f = full(draft), groups = split(f), free = f.items.filter(function (x) { return x.custom; }).length;
    if (!groups.length) { pane.innerHTML = '<div class="pro-empty"><p class="lead">' + esc(free ? t('supOnlyFree') : t('emptyItems')) + '</p></div>'; return; }
    pane.innerHTML = '<p class="pro-tipline">' + tip('supIntro', { n: groups.length }) + '</p>' + poPriceOpt() + (free ? '<p class="note">' + esc(t('supFree').replace('{n}', free)) + '</p>' : '') + groups.map(function (g) {
      var info = supInfo(g.code), po = draft.po[g.code] || { st: 'todo', direct: false };
      return '<article class="pro-po" data-code="' + esc(g.code) + '"><header><h3>' + ic('truck') + (info && info.name ? esc(info.name) : esc(t('supUnknown').replace('{code}', g.code))) + ' <small>' + esc(g.code) + ' · ' + g.items.length + ' ' + esc(t('lines')) + '</small></h3>' +
        '<label class="pro-inline"><span>' + esc(t('status')) + '</span><select data-pst>' + PST.map(function (s) { return '<option value="' + s + '"' + (po.st === s ? ' selected' : '') + '>' + esc(t('pst_' + s)) + '</option>'; }).join('') + '</select></label></header>' +
        (poCost() && g.items.some(function (x) { return x.cost == null || x.cost === ''; }) ? '<p class="note err">' + esc(t('poMissWarn').replace('{n}', g.items.filter(function (x) { return x.cost == null || x.cost === ''; }).length)) + '</p>' : '') +
        (info && info.name ? '' : '<p class="note err">' + esc(t('supSetup')) + ' <button class="link" type="button" data-go="cfg">' + esc(t('tab_cfg')) + '</button></p>') +
        '<label class="opt"><input type="checkbox" data-direct' + (po.direct ? ' checked' : '') + '> ' + esc(t('directDelivery')) + '</label>' +
        '<div class="pro-send"><button class="btn btn-wa" type="button" data-wa-sup>' + ic('chat') + esc(t('sendSup')) + '</button><button class="btn" type="button" data-copy-sup>' + ic('clipboard') + esc(t('copyText')) + '</button></div>' +
        '<div class="pro-doc" data-doc-wrap><div data-doc></div>' + Q.actionsHtml(true) + '</div></article>';
    }).join('');
    $$('.pro-po', pane).forEach(function (card) {
      var code = card.getAttribute('data-code'), g = groups.filter(function (x) { return x.code === code; })[0];
      var info = supInfo(code) || { code: code, name: '', wa: '' };
      var po = function () { return draft.po[code] || (draft.po[code] = { st: 'todo', direct: false }); };
      var model = function () { return Q.poModel(full(draft), info, g.items, cfg.poLang, po().direct, poCost()); };
      var text = function () { return Q.poText(full(draft), info, g.items, cfg.poLang, po().direct, poCost()); };
      var draw = function () { $('[data-doc]', card).innerHTML = Q.html(model()); };
      draw();
      var act = Q.actions($('[data-doc-actions]', card), model, 'commande-' + draft.id + '-' + code, text);
      $('[data-pst]', card).addEventListener('change', function (e) { po().st = e.target.value; touch(); });
      $('[data-direct]', card).addEventListener('change', function (e) { po().direct = e.target.checked; touch(); draw(); act.reset(); });
      $('[data-wa-sup]', card).addEventListener('click', function () {
        saveDraft(); poOpenWa(draft, code, g.items); $('[data-pst]', card).value = po().st; touch(); draw();
      });
      $('[data-copy-sup]', card).addEventListener('click', function () { (navigator.clipboard ? navigator.clipboard.writeText(text()) : Promise.reject()).then(function () { toast(t('copied')); }, function () { toast(t('copyFail'), true); }); });
      var go = $('[data-go]', card); if (go) go.addEventListener('click', function () { show('cfg'); });
    });
    bindPoPrice(pane, renderSup);
  }

  /* ---------- step 4: payments ----------
     Raphaël, 28/12 : « je n'arrive pas à voir où mettre que c'est payé, par virement, avec la preuve en pièce jointe ; simplifier ».
     Un seul geste : le bouton « רישום תשלום » (en haut du devis déplié, dans l'éditeur et en tête du devis) ouvre une fenêtre :
     montant (le solde), mode en gros boutons, date, preuve (photo / PDF), remarque. La preuve est un document du devis
     (boutique_doc_add, comme les devis papier) ; le paiement garde son id (p.doc) et la ligne du paiement l'ouvre (📎). */
  var PMO = ['transfer', 'cash', 'bit', 'check', 'card', 'other'];   // order of the method buttons
  function renderPay() {
    var pane = P('pay'); if (!pane) return;
    var T = Q.totals(full(draft)), tot = T.total, pd = paidOf(draft), due = Math.max(0, round2(tot - pd)), pays = draft.payments || [], st = payState(draft);
    if (!draft.items.length && !pays.length) { pane.innerHTML = '<div class="pro-empty"><p class="lead">' + esc(t('payNeedItems')) + '</p><button class="btn" type="button" data-go="items">' + ic('package') + esc(t('tab_items')) + '</button></div>'; bindCommon(pane); return; }
    pane.innerHTML = '<div class="pro-paybox' + (st === 'full' ? ' ok' : '') + '"><dl class="pro-cnums pro-paynums"><div><dt>' + ic('receipt') + esc(t('total')) + '</dt><dd>' + money(tot) + '</dd></div><div class="ok"><dt>' + ic('check-circle') + esc(t('payPaid')) + '</dt><dd>' + money(pd) + '</dd></div><div' + (due > 0 ? ' class="err"' : '') + '><dt>' + ic('hourglass') + esc(t('payDue')) + '</dt><dd>' + money(due) + '</dd></div></dl>' +
      (st === 'full' ? '<p class="pro-payok">' + ic('check-circle') + esc(t('payFull')) + '</p>' : '<button class="btn btn-ok pro-paybtn" type="button" data-padd>' + ic('banknote') + esc(t('payAddBtn')) + '</button>') + '</div>' +
      (pays.length ? '<ul class="pro-pays">' + pays.map(function (p) {
        return '<li data-pid="' + esc(p.id) + '"><span>' + ic(PMI[p.method] || 'dot', 'pi-pm') + '<b>' + money(p.amount) + '</b> · ' + esc(t('pm_' + p.method)) + ' · ' + esc(fmtD(p.date + 'T12:00:00')) +
          (p.doc ? ' <button class="link pro-paydoc" type="button" data-pdoc>' + ic('clip') + esc(t('payProofView')) + '</button>' : '') + (p.note ? '<small>' + esc(p.note) + '</small>' : '') + '</span>' +
          '<span class="pro-hact"><button class="link" type="button" data-pedit>' + ic('pencil') + esc(t('edit')) + '</button><button class="link danger" type="button" data-pdel>' + ic('trash') + esc(t('delete')) + '</button></span></li>';
      }).join('') + '</ul>' : '') +
      (st === 'full' ? '<p><button class="link" type="button" data-padd>' + ic('plus') + esc(t('payAddMore')) + '</button></p>' : '');
    bindCommon(pane);
    $$('[data-padd]', pane).forEach(function (b) { b.addEventListener('click', function () { openPayForm(null); }); });
    $$('[data-pid]', pane).forEach(function (li) {
      var id = li.getAttribute('data-pid'), p = pays.filter(function (x) { return x.id === id; })[0];
      $('[data-pedit]', li).addEventListener('click', function () { openPayForm(id); });
      var dv = $('[data-pdoc]', li); if (dv) dv.addEventListener('click', function () { openDoc(p.doc); });
      $('[data-pdel]', li).addEventListener('click', function () {
        if (!p || !confirm(t('payDelAsk').replace('{a}', money(p.amount)) + (p.doc ? '\n' + t('payDelProof') : ''))) return;
        draft.payments = draft.payments.filter(function (x) { return x.id !== id; }); touch(); pushNow(); toast(t('deleted'));
        if (p.doc) dropDoc(p.doc);   // a proof left alone would look like a paper quote of this quote
        afterPay();
      });
    });
    inlSync();
  }
  function dropDoc(id) {
    if (!cloud.staff || !docById(id)) return;
    DB.rpc('boutique_doc_delete', { p_id: id }).then(function () { docs = docs.filter(function (x) { return x.id !== id; }); if (docCache[id]) { URL.revokeObjectURL(docCache[id].url); delete docCache[id]; } },
      function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); });
  }
  function pushNow() { var o = orderById(draft.id); if (o && draft.saved) { clearTimeout(upsert.timer); pushOrder(o); } }
  function afterPay() {   // everything that shows the payments or the status follows
    if (inl && inl.isConnected && cur === 'clients') { var box = inl; drawQBody(box, draft.id); inlSync(); renderTop(); return; }
    if (cur === 'edit') { render('edit'); renderTop(); return; }
    renderPay(); drawHead(); renderTop();
  }
  // the proof: shrunk like the paper quotes (prepFile), stored as a document of this quote, never read by Claude
  function sendProof(file, row) {
    var did = 'DOC-' + rnd(10);
    return prepFile(file).then(function (f) {
      var name = fill(t('payProofName'), { id: draft.id, a: row.amount.toFixed(2) }) + (f.mime === 'application/pdf' ? '.pdf' : '.jpg'), note = t('pm_' + row.method) + ' · ' + row.date;
      return DB.rpc('boutique_doc_add', { p: { id: did, order_id: draft.id, client_id: draft.client_id || '', name: name, mime: f.mime, b64: f.b64, note: note, analyze: false } }).then(function (r) {
        docs.unshift({ id: did, order_id: draft.id, client_id: draft.client_id || null, name: name, mime: f.mime, size: r && r.size, note: note, ai_state: 'none', ai_note: '', created_at: nowIso(), updated_at: nowIso() });
        return did;
      });
    });
  }
  // un champ photo / PDF : joindre, voir, retirer (st.file = nouveau fichier, st.keep = document déjà enregistré, retiré à l'enregistrement)
  function proofField(box, st, msg, L) {
    var draw = function () {
      if (!cloud.staff) { box.innerHTML = '<p class="note">' + esc(t('docNeedAcct')) + '</p>'; return; }
      if (st.file) box.innerHTML = (st.thumb ? '<img src="' + st.thumb + '" alt="" width="44" height="44">' : '<span class="pro-proof-pdf">PDF</span>') + '<span class="pro-proof-n">' + esc(st.file.name) + '</span><button type="button" class="link danger" data-prm>' + ic('trash') + esc(t('payProofRemove')) + '</button>';
      else if (st.keep) box.innerHTML = '<button type="button" class="link" data-pview>' + ic('clip') + esc(L.view) + '</button><button type="button" class="link danger" data-prm>' + ic('trash') + esc(t('payProofRemove')) + '</button>';
      else box.innerHTML = '<label class="btn pro-file pro-proof-add">' + ic('clip') + esc(L.add) + '<input type="file" accept="image/*,application/pdf" hidden data-pfile></label>';
      var inp = $('[data-pfile]', box); if (inp) inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        if (!/^image\//.test(f.type) && f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { msg.textContent = t('capBadImg'); msg.className = 'note err'; return; }
        st.file = f; if (st.thumb) URL.revokeObjectURL(st.thumb); st.thumb = /^image\//.test(f.type) ? URL.createObjectURL(f) : ''; msg.textContent = ''; draw();
      });
      var rm = $('[data-prm]', box); if (rm) rm.addEventListener('click', function () {
        if (st.file) { st.file = null; if (st.thumb) URL.revokeObjectURL(st.thumb); st.thumb = ''; }
        else { if (!confirm(L.delAsk)) return; st.keep = ''; }
        draw();
      });
      var vw = $('[data-pview]', box); if (vw) vw.addEventListener('click', function () { openDoc(st.keep); });
      if (L.onChange) L.onChange();
    };
    draw();
  }
  function openPayForm(id) {
    var pays = draft.payments || [], ed = id ? pays.filter(function (p) { return p.id === id; })[0] : null;
    if (id && !ed) return;
    if (!draft.items.length) { toast(t('payNeedItems'), true); return; }
    var due = Math.max(0, round2(Q.totals(full(draft)).total - paidOf(draft)));
    var pm = ed ? ed.method : (PM.indexOf(cfg.lastPm) >= 0 ? cfg.lastPm : 'transfer'), st = { file: null, keep: ed ? (ed.doc || '') : '', thumb: '' };
    var m = modal('<header class="pro-modal-head"><h3>' + esc(ed ? t('payEditTitle') : t('payAddTitle')) + ' · <bdi>' + esc(draft.id) + '</bdi></h3><button type="button" class="qremove" data-mclose aria-label="' + esc(t('close')) + '">✕</button></header>' +
      '<form class="pro-payform" data-pform novalidate>' +
      '<label class="fld"><span>' + esc(t('payAmount')) + ' (₪)</span><input type="number" name="amount" min="0" step="0.01" inputmode="decimal" dir="ltr" value="' + esc(ed ? ed.amount : (due || '')) + '" required></label>' +
      '<fieldset class="pro-pm"><legend>' + esc(t('payMethod')) + '</legend>' + PMO.map(function (k) { return '<label><input type="radio" name="method" value="' + k + '"' + (k === pm ? ' checked' : '') + '><span>' + ic(PMI[k]) + esc(t('pm_' + k)) + '</span></label>'; }).join('') + '</fieldset>' +
      '<div class="pro-proof"><span class="pro-proof-l">' + esc(t('payProof')) + '</span><div class="pro-proof-b" data-proof></div></div>' +
      '<div class="pro-grid2"><label class="fld"><span>' + esc(t('date')) + '</span><input type="date" name="date" value="' + esc(ed ? ed.date : today()) + '"></label>' +
      '<label class="fld"><span>' + esc(t('payNote')) + '</span><input type="text" name="note" value="' + esc(ed ? ed.note : '') + '"></label></div>' +
      '<p class="note" data-pmsg aria-live="polite"></p>' +
      '<div class="pro-send"><button class="btn btn-ok" type="submit" data-psave>' + ic(ed ? 'save' : 'banknote') + esc(ed ? t('cSave') : t('payAddBtn')) + '</button><button class="btn" type="button" data-mclose>' + ic('x') + esc(t('cancel')) + '</button></div></form>',
      function () { if (st.thumb) URL.revokeObjectURL(st.thumb); });
    var form = $('[data-pform]', m.el), msg = $('[data-pmsg]', m.el), save = $('[data-psave]', m.el);
    proofField($('[data-proof]', m.el), st, msg, { add: t('payProofAdd'), view: t('payProofView'), delAsk: t('payProofDelAsk') });
    if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) form.amount.select();   // on a phone the keyboard would hide the method buttons
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var a = round2(parseFloat(form.amount.value));
      if (!(a > 0)) { msg.textContent = t('payBadAmount'); msg.className = 'note err'; form.amount.focus(); return; }
      var mk = form.querySelector('input[name="method"]:checked'), method = mk ? mk.value : 'other';
      var row = { id: ed ? ed.id : 'p-' + rnd(6).toLowerCase(), amount: a, date: form.date.value || today(), method: method, note: form.note.value.trim() };
      if (!draft.saved && !saveDraft()) return;
      save.disabled = true;
      if (st.file) { msg.textContent = t('payProofSending'); msg.className = 'note'; }
      (st.file ? sendProof(st.file, row) : Promise.resolve(st.keep)).then(function (did) {
        if (did) row.doc = did;
        if (ed && ed.doc && ed.doc !== row.doc) dropDoc(ed.doc);   // proof removed or replaced
        // the quote may have been reloaded meanwhile (another device): put the row on the current copy
        if (ed) draft.payments = (draft.payments || []).map(function (p) { return p.id === ed.id ? row : p; }); else { draft.payments = draft.payments || []; draft.payments.push(row); }
        var conf = OPEN.indexOf(draft.status) >= 0; if (conf) draft.status = 'confirmed';
        cfg.lastPm = method; saveCfg();
        touch(); pushNow(); m.close(); toast(conf ? t('payConfirmed') : ed ? t('savedOk') : t('payAdded')); afterPay();
      }, function (er) { save.disabled = false; msg.textContent = t('payProofFail') + ' (' + er.message + ')'; msg.className = 'note err'; });
    });
  }

  /* ---------- quotes list ---------- */
  function renderHist() {
    var pane = paneEl('hist');
    if (!orders.length) { pane.innerHTML = '<div class="pro-empty"><p class="lead">' + esc(t('noHist')) + '</p><div class="pro-send"><button class="btn" type="button" data-cap4>' + ic('camera') + esc(t('capBtn')) + '</button><button class="btn btn-dark" type="button" data-new4>' + ic('file-plus') + esc(t('newQuote')) + '</button></div></div>'; $('[data-cap4]', pane).onclick = function () { openCapture({}); }; $('[data-new4]', pane).onclick = function () { newQuote(''); }; return; }
    if (!$('[data-hq]', pane)) {
      pane.innerHTML = '<div class="pro-hbar"><input type="search" data-hq autocomplete="off" placeholder="' + esc(t('histSearch')) + '" aria-label="' + esc(t('histSearch')) + '"></div>' +
        '<div class="pro-chips" data-chips role="group"></div><div data-hlist></div><p><button class="link" type="button" data-csv>' + ic('download') + esc(t('exportCsv')) + '</button></p>';
      $('[data-hq]', pane).addEventListener('input', drawHist);
      $('[data-csv]', pane).addEventListener('click', exportCsv);
      $('[data-chips]', pane).addEventListener('click', function (e) { var b = e.target.closest('[data-chip]'); if (!b) return; view.bucket = b.getAttribute('data-chip'); drawHist(); });
    }
    drawHist();
  }
  function drawHist() {
    var pane = paneEl('hist'), q = norm($('[data-hq]', pane).value), fb = view.bucket || '';
    var cnt = { '': orders.length }; BK.forEach(function (k) { cnt[k] = 0; }); orders.forEach(function (o) { Object.keys(bucketsOf(o)).forEach(function (k) { cnt[k]++; }); });
    $('[data-chips]', pane).innerHTML = [''].concat(BK).map(function (k) { return '<button type="button" class="pro-chip" data-chip="' + k + '" aria-pressed="' + (fb === k) + '">' + esc(k ? t('b_' + k) : t('allPay')) + ' <small>' + cnt[k] + '</small></button>'; }).join('');
    var list = orders.filter(function (o) { return (!fb || bucketsOf(o)[fb]) && (!q || norm(o.id + ' ' + oName(o) + ' ' + o.c.phone + ' ' + o.c.city).indexOf(q) >= 0); });
    var box = $('[data-hlist]', pane);
    if (!list.length) { box.innerHTML = '<p class="lead">' + esc(t('noMatch')) + '</p>'; return; }
    box.innerHTML = list.map(function (o) {
      var n = o.items.reduce(function (a, x) { return a + x.q; }, 0), pos = Object.keys(o.po || {}), cl = clientById(o.client_id);
      var src = o.source === 'site' ? '<span class="pro-src">' + esc(t('srcSite')) + '</span>' + (o.status === 'check' && !seen[o.id] ? '<span class="pro-src new">' + esc(t('isNew')) + '</span>' : '') : o.source === 'paper' ? '<span class="pro-src">' + esc(t('srcPaper')) + '</span>' : '';
      return '<article class="pro-h" data-id="' + esc(o.id) + '"><header><strong><bdi>' + esc(o.id) + '</bdi> ' + src + '</strong><span>' + esc(fmtDT(o.updated || o.date)) + '</span></header>' +
        '<p>' + (cl ? '<button type="button" class="link" data-client="' + esc(cl.id) + '">' + esc(cl.name || cl.phone || t('noName')) + '</button>' : esc(o.c.name || t('noName'))) + (o.c.phone ? ' · <bdi>' + esc(o.c.phone) + '</bdi>' : '') + ' · <b>' + money(o.total || 0) + '</b> ' + stBadge(o.status) + ' ' + payBadge(o) + '</p>' +
        (pos.length ? '<p class="note">' + ic('truck') + pos.map(function (k) { var s = supInfo(k); return esc((s && s.name) || k) + ' : ' + esc(t('pst_' + o.po[k].st)); }).join(' · ') + '</p>' : '') +
        '<div class="pro-hact"><select data-hset aria-label="' + esc(t('status')) + '">' + ST.map(function (s) { return '<option value="' + s + '"' + (o.status === s ? ' selected' : '') + '>' + esc(t('st_' + s)) + '</option>'; }).join('') + '</select>' +
        '<button class="btn" type="button" data-hopen>' + ic('edit') + esc(t('open')) + '</button><button class="btn" type="button" data-hdup>' + ic('copy') + esc(t('duplicate')) + '</button><button class="link danger" type="button" data-hdel>' + ic('trash') + esc(t('delete')) + '</button></div></article>';
    }).join('');
    bindCommon(box);
    $$('.pro-h', box).forEach(function (card) {
      var id = card.getAttribute('data-id');
      $('[data-hset]', card).addEventListener('change', function (e) { markSeen(id); setStatus(id, e.target.value); renderTop(); });
      $('[data-hopen]', card).addEventListener('click', function () { openOrder(id); });
      $('[data-hdup]', card).addEventListener('click', function () { dupOrder(id); });
      $('[data-hdel]', card).addEventListener('click', function () { deleteOrder(id, function () { renderHist(); renderTop(); }); });
    });
  }
  function dupOrder(id) {
    var src = orderById(id); if (!src) return;
    if (draft.items.length && !draft.saved && !confirm(t('confirmReplace'))) return;
    var o = clone(src); o.id = Q.newId(); o.date = nowIso(); o.status = 'draft'; o.saved = false; o.po = {}; o.from = ''; o.payments = []; delete o.sentAt; delete o.lastFollow; delete o.follows; delete o.ai; delete o.synced; if (o.source === 'paper') o.source = 'pro';
    draft = o; save(LS.draft, draft); show('items'); toast(t('duplicated'));
  }
  function deleteOrder(id, after) {   // confirmation, base partagée si connecté, puis rafraîchit l'écran appelant
    if (!confirm(t('confirmDelete').replace('{id}', id))) return;
    var drop = function () {
      for (var i = 0; i < orders.length; i++) if (orders[i].id === id) { orders.splice(i, 1); break; }
      saveOrders(); docs = docs.filter(function (d) { return d.order_id !== id; });
      if (draft.id === id) { draft.saved = false; save(LS.draft, draft); }
      if (view.q === id) view.q = null;
      toast(t('deleted')); if (after) after();
    };
    if (cloud.staff) DB.rpc('boutique_order_delete', { p_id: id }).then(drop, function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); });
    else drop();
  }
  function exportCsv() {
    var rows = [[t('quoteNo'), t('date'), t('c_name'), t('c_phone'), t('c_city'), t('total'), t('payPaid'), t('payDue'), t('status')]].concat(orders.map(function (o) {
      return [o.id, (o.updated || o.date).slice(0, 10), oName(o), o.c.phone, o.c.city, (o.total || 0).toFixed(2), paidOf(o).toFixed(2), dueOf(o).toFixed(2), t('st_' + o.status)];
    }));
    var csv = '﻿' + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n');
    Q.download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'devis-' + today() + '.csv');
  }

  /* ---------- documents: viewer, capture (photo / PDF / screenshot), Claude reading ---------- */
  function docById(id) { for (var i = 0; i < docs.length; i++) if (docs[i].id === id) return docs[i]; return null; }
  function modal(html, onClose) {
    var m = document.createElement('div'); m.className = 'pro-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="pro-modal-box">' + html + '</div>';
    document.body.appendChild(m); document.body.classList.add('pro-modal-open');
    var prev = document.activeElement;
    var close = function () { if (!m.parentNode) return; m.remove(); document.body.classList.remove('pro-modal-open'); document.removeEventListener('keydown', key); if (onClose) onClose(); if (prev && prev.focus) prev.focus(); };
    var key = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    m.addEventListener('click', function (e) { if (e.target === m) close(); });
    $$('[data-mclose]', m).forEach(function (b) { b.addEventListener('click', close); });
    var f = m.querySelector('button, input, select, textarea'); if (f) f.focus();
    return { el: m, close: close };
  }
  function b64Blob(b64, mime) { var bin = atob(b64), n = bin.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: mime }); }
  function getDoc(id) {
    if (docCache[id]) return Promise.resolve(docCache[id]);
    return DB.rpc('boutique_doc_get', { p_id: id }).then(function (r) {
      if (!r || !r.b64) throw new Error(t('docGone'));
      var blob = b64Blob(r.b64, r.mime); docCache[id] = { url: URL.createObjectURL(blob), mime: r.mime, name: r.name, blob: blob }; return docCache[id];
    });
  }
  function openDoc(id) {
    var d = docById(id); if (!d) { toast(t('docGone'), true); return; }
    if (!cloud.staff) { toast(t('docNeedAcct'), true); return; }
    var o = orderById(d.order_id), m = modal('<header class="pro-modal-head"><h3>' + esc(d.name || t('docsTitle')) + '</h3><button type="button" class="qremove" data-mclose aria-label="' + esc(t('close')) + '">✕</button></header>' +
      '<div class="pro-docview" data-dv><p class="note">' + esc(t('docLoading')) + '</p></div>' +
      '<p class="note">' + esc(fmtDT(d.created_at)) + (d.note ? ' · ' + esc(d.note) : '') + (d.ai_note ? '<br>' + esc(d.ai_note) : '') + '</p>' +
      '<div class="pro-send" data-dact hidden><a class="btn" data-dopen target="_blank" rel="noopener">' + ic('open') + esc(t('docOpen')) + '</a><a class="btn" data-ddl>' + ic('download') + esc(t('docDownload')) + '</a>' +
      (o ? '<button class="btn" type="button" data-dquote>' + ic('file-text') + esc(t('open')) + ' <bdi>' + esc(o.id) + '</bdi></button>' : '') +
      (d.ai_state !== 'pending' && d.ai_state !== 'running' && !(o && proofIds(o)[d.id]) ? '<button class="btn" type="button" data-dreread>' + ic('refresh') + esc(t('aiReread')) + '</button>' : '') +   // a payment proof is never read as a quote
      '<button class="link danger" type="button" data-ddel>' + ic('trash') + esc(t('delete')) + '</button></div>');
    var box = $('[data-dv]', m.el);
    getDoc(id).then(function (x) {
      box.innerHTML = /^image\//.test(x.mime) ? '<img src="' + x.url + '" alt="">' : '<iframe src="' + x.url + '" title="PDF"></iframe>';
      var act = $('[data-dact]', m.el); act.hidden = false;
      $('[data-dopen]', act).href = x.url; var dl = $('[data-ddl]', act); dl.href = x.url; dl.download = x.name || (id + (x.mime === 'application/pdf' ? '.pdf' : '.jpg'));
    }, function (e) { box.innerHTML = '<p class="note err">' + esc(t('docFail')) + ' (' + esc(e.message) + ')</p>'; });
    var q = $('[data-dquote]', m.el); if (q) q.addEventListener('click', function () { m.close(); openOrder(o.id); });
    var rr = $('[data-dreread]', m.el); if (rr) rr.addEventListener('click', function () { m.close(); reread(id); });
    $('[data-ddel]', m.el).addEventListener('click', function () { deleteDoc(id, function () { m.close(); }); });
  }
  function deleteDoc(id, after) {
    var d = docById(id); if (!d) return;
    if (!cloud.staff) { toast(t('docNeedAcct'), true); return; }
    if (!confirm(t('docDelAsk').replace('{name}', d.name || d.id))) return;
    DB.rpc('boutique_doc_delete', { p_id: id }).then(function () { docs = docs.filter(function (x) { return x.id !== id; }); if (docCache[id]) { URL.revokeObjectURL(docCache[id].url); delete docCache[id]; } unlinkProof(d.order_id, id); if (after) after(); toast(t('deleted')); refresh(); renderTop(); },
      function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); });
  }
  function unlinkProof(oid, id) {   // a payment proof deleted from the documents: its payment loses the paperclip
    var o = orderById(oid); if (!o || !proofIds(o)[id]) return;
    var drop = function (x) { (x.payments || []).forEach(function (p) { if (p.doc === id) delete p.doc; }); };
    if (draft.id === oid) { drop(draft); touch(); pushNow(); } else { drop(o); o.updated = nowIso(); o.synced = false; saveOrders(); pushOrder(o); }
  }
  function renameDoc(id, name, after) {
    var d = docById(id); name = String(name || '').trim().slice(0, 200);
    if (!d || !name) { toast(t('docNameEmpty'), true); return; }
    if (!cloud.staff) { toast(t('docNeedAcct'), true); return; }
    DB.rpc('boutique_doc_update', { p_id: id, p: { name: name } }).then(function () { d.name = name; toast(t('savedOk')); if (after) after(); },
      function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); });
  }
  function reread(id) {
    if (!cloud.staff) { toast(t('docNeedAcct'), true); return; }
    DB.rpc('boutique_doc_update', { p_id: id, p: { analyze: true } }).then(function () {
      var d = docById(id); if (d) { d.ai_state = 'pending'; d.ai_note = ''; }
      toast(agentOnline() ? t('aiSent') : t('aiSentOffline')); refresh(); renderTop(); fastPoll();
    }, function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); });
  }
  function readB64(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1] || ''); }; r.onerror = function () { rej(new Error('read')); }; r.readAsDataURL(blob); }); }
  function prepFile(file) {   // photos shrunk to 2000 px JPEG (enough to read handwriting), PDF kept as it is
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      if (file.size > 10 * 1024 * 1024) return Promise.reject(new Error(t('capTooBig')));
      return readB64(file).then(function (b) { return { name: file.name, mime: 'application/pdf', b64: b }; });
    }
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { if (!b) return rej(new Error(t('capBadImg'))); readB64(b).then(function (s) { res({ name: (file.name || 'photo').replace(/\.\w+$/, '') + '.jpg', mime: 'image/jpeg', b64: s }); }, rej); }, 'image/jpeg', 0.86);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error(t('capBadImg'))); };
      im.src = url;
    });
  }
  function openCapture(opts) {
    opts = opts || {};
    if (!cloud.staff) {
      var mm = modal('<header class="pro-modal-head"><h3>' + esc(t('capTitle')) + '</h3><button type="button" class="qremove" data-mclose aria-label="' + esc(t('close')) + '">✕</button></header><p>' + esc(t('capNeedAcct')) + '</p><div class="pro-send"><button class="btn btn-dark" type="button" data-capacct>' + ic('log-in') + esc(t('login')) + '</button></div>');
      $('[data-capacct]', mm.el).addEventListener('click', function () { mm.close(); show('cfg'); }); return;
    }
    var files = [], sorted = clients.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    var m = modal('<header class="pro-modal-head"><h3>' + esc(t('capTitle')) + '</h3><button type="button" class="qremove" data-mclose aria-label="' + esc(t('close')) + '">✕</button></header>' +
      '<p class="pro-tipline">' + tip('capHelp') + '</p>' +
      '<div class="pro-capbtns"><label class="btn btn-dark pro-file pro-capfile">' + ic('camera') + esc(t('capCam')) + '<input type="file" accept="image/*" capture="environment" hidden data-capcam></label>' +
      '<label class="btn pro-file pro-capfile">' + ic('image') + esc(t('capPick')) + '<input type="file" accept="image/*,application/pdf" multiple hidden data-capin></label></div>' +
      '<ul class="pro-capfiles" data-capfiles></ul>' +
      '<fieldset class="pro-radios"><legend>' + esc(t('capWhat')) + '</legend>' +
      '<label class="opt"><input type="radio" name="capmode" value="read" checked> ' + esc(t('capRead')) + '</label>' +
      '<label class="opt"><input type="radio" name="capmode" value="manual"> ' + esc(t('capManual')) + '</label>' +
      '<label class="opt"><input type="radio" name="capmode" value="file"' + (opts.client ? '' : ' disabled') + '> ' + esc(t('capFile')) + '</label></fieldset>' +
      '<label class="fld"><span>' + esc(t('capClient')) + '</span><select data-capcl><option value="">' + esc(t('capClientAuto')) + '</option>' + sorted.map(function (c) { return '<option value="' + esc(c.id) + '"' + (opts.client === c.id ? ' selected' : '') + '>' + esc((c.name || t('noName')) + (c.phone ? ' · ' + c.phone : '')) + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld"><span>' + esc(t('capNote')) + '</span><textarea rows="2" data-capnote placeholder="' + esc(t('capNotePh')) + '"></textarea></label>' +
      '<p class="note" data-capmsg aria-live="polite">' + esc(agentOnline() ? '' : t('agentStaleCap')) + '</p>' +
      '<div class="pro-send"><button class="btn btn-dark" type="button" data-capgo disabled>' + ic('send') + esc(t('capSend')) + '</button><button class="btn" type="button" data-mclose>' + ic('x') + esc(t('cancel')) + '</button></div>');
    var el = m.el, inp = $('[data-capin]', el), list = $('[data-capfiles]', el), go = $('[data-capgo]', el), msg = $('[data-capmsg]', el), sel = $('[data-capcl]', el);
    var fileRadio = el.querySelector('input[value="file"]');
    sel.addEventListener('change', function () { fileRadio.disabled = !sel.value; if (!sel.value && fileRadio.checked) el.querySelector('input[value="read"]').checked = true; });
    var draw = function () {
      list.innerHTML = files.map(function (f, i) { return '<li><span>' + esc(f.name) + ' <small>' + Math.round(f.size / 1024) + ' Ko</small></span><button type="button" class="qremove" data-capdel="' + i + '" aria-label="' + esc(t('remove')) + '">✕</button></li>'; }).join('');
      $$('[data-capdel]', list).forEach(function (b) { b.addEventListener('click', function () { files.splice(+b.getAttribute('data-capdel'), 1); draw(); }); });
      go.disabled = !files.length;
      if (files.length > 1) { msg.textContent = t('capMany').replace('{n}', files.length); msg.className = 'note'; }
    };
    [inp, $('[data-capcam]', el)].forEach(function (x) { x.addEventListener('change', function () { Array.prototype.forEach.call(x.files || [], function (f) { files.push(f); }); x.value = ''; draw(); }); });
    go.addEventListener('click', function () {
      var mode = el.querySelector('input[name="capmode"]:checked').value, cl = sel.value, note = $('[data-capnote]', el).value.trim();
      go.disabled = true; var made = [], i = 0;
      var next = function () {
        if (i >= files.length) return finish();
        msg.textContent = t('capSending').replace('{i}', i + 1).replace('{n}', files.length); msg.className = 'note';
        var file = files[i++];
        prepFile(file).then(function (f) {
          var did = 'DOC-' + rnd(10), o = null, chain = Promise.resolve();
          if (mode !== 'file') {
            o = blank(); o.id = Q.newId(); o.source = 'paper'; o.saved = true; o.client_id = cl || ''; if (cl) syncC(o);
            o.updated = nowIso(); o.total = 0; orders.unshift(o); saveOrders(); chain = pushOrder(o);
          }
          return chain.then(function () {
            return DB.rpc('boutique_doc_add', { p: { id: did, order_id: o ? o.id : '', client_id: cl || '', name: f.name, mime: f.mime, b64: f.b64, note: note, analyze: mode === 'read' } });
          }).then(function (r) {
            docs.unshift({ id: did, order_id: o ? o.id : null, client_id: cl || null, name: f.name, mime: f.mime, size: r.size, note: note, ai_state: mode === 'read' ? 'pending' : 'none', ai_note: '', created_at: nowIso(), updated_at: nowIso() });
            made.push(o ? o.id : did); next();
          });
        }).catch(function (e) { msg.textContent = t('capFail').replace('{name}', file.name) + ' (' + e.message + ')'; msg.className = 'note err'; go.disabled = false; files = files.slice(i - 1); draw(); });
      };
      var finish = function () {
        m.close();
        if (mode === 'read') { toast(agentOnline() ? t('capOkRead') : t('aiSentOffline')); show('todo'); fastPoll(); }
        else if (mode === 'manual') { toast(t('capOkManual')); if (made.length) openOrder(made[0], 'items'); }
        else { toast(t('capOkFile')); view.client = cl; show('clients'); }
        renderTop();
      };
      next();
    });
  }

  /* ---------- settings ---------- */
  function renderCfg() {
    var pane = paneEl('cfg'), s = DB && DB.session();
    var acct = !DB ? '' : '<section class="pro-acct"><h3>' + ic('user') + esc(t('acct')) + '</h3>' + (s ?
      '<p>' + esc(t('loggedAs')) + ' <b><bdi>' + esc(s.email || '') + '</bdi></b>' + (cloud.me && cloud.me.name ? ' (' + esc(cloud.me.name) + ')' : '') + '</p>' +
      '<p class="note" data-cloudst aria-live="polite">' + esc(cloud.err || (cloud.staff ? t('syncOk') + (cloud.at ? ' · ' + new Date(cloud.at).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }) : '') : (cloud.checked ? t('notStaff') : t('syncing')))) + '</p>' +
      '<div class="pro-send">' + (cloud.staff ? '<button class="btn" type="button" data-syncnow>' + ic('refresh') + esc(t('syncNow')) + '</button>' : '') + '<button class="btn" type="button" data-logout>' + ic('log-out') + esc(t('logout')) + '</button></div>'
      : '<p class="pro-tipline">' + tip('acctHelp') + '</p><form class="pro-login" data-login novalidate><div class="pro-grid2">' +
      '<label class="fld"><span>' + esc(t('email')) + '</span><input type="email" name="email" autocomplete="username" dir="ltr" required></label>' +
      '<label class="fld"><span>' + esc(t('password')) + '</span><input type="password" name="password" autocomplete="current-password" dir="ltr" required></label></div>' +
      '<button class="btn btn-dark" type="submit">' + ic('log-in') + esc(t('login')) + '</button><p class="note" data-loginmsg aria-live="polite"></p></form>') + '</section>';
    var agent = cloud.staff ? '<section class="pro-acct"><h3>' + ic('sparkles') + esc(t('agentTitle')) + '</h3><p>' + esc(agentOnline() ? t('agentOnLong') : t('agentOffLong')) +
      (cloud.agent && cloud.agent.last_seen ? ' (' + esc(t('agentSeen').replace('{d}', fmtDT(cloud.agent.last_seen))) + ')' : '') + '</p><p class="pro-tipline">' + tip('agentHelp') + '</p></section>' : '';
    pane.innerHTML = acct + agent + '<p class="pro-tipline">' + tip(cloud.staff ? 'privateNoteCloud' : 'privateNote') + '</p>' +
      '<h3>' + ic('bell') + esc(t('followTitle')) + '</h3><div class="pro-grid2"><label class="fld"><span>' + esc(t('followDays')) + '</span><input type="number" min="0" max="90" data-fdays value="' + esc(cfg.followDays) + '" inputmode="numeric"></label>' +
      '<label class="fld"><span>' + esc(t('sleepDays')) + '</span><input type="number" min="1" max="365" data-sdays value="' + esc(cfg.sleepDays) + '" inputmode="numeric"></label></div>' +
      '<label class="fld"><span>' + esc(t('followMsg')) + '</span><textarea rows="3" data-fmsg placeholder="' + esc((PT.followDef && PT.followDef[K.lang]) || t('followMsgDef')) + '">' + esc(cfg.followMsg) + '</textarea></label><p class="pro-tipline">' + tip('followHelp') + '</p>' +
      '<h3>' + ic('truck') + esc(t('suppliers')) + ' ' + tip(cloud.staff ? 'supHelpCloud' : 'supHelp') + '</h3><div data-sups></div>' +
      '<button class="btn" type="button" data-supadd>' + ic('plus') + esc(t('supAdd')) + '</button>' +
      '<div class="pro-grid2 pro-cfg2"><label class="fld"><span>' + esc(t('supDefault')) + '</span><select data-def></select></label>' +
      '<label class="fld"><span>' + esc(t('poLang')) + '</span><select data-polang>' + ['he', 'fr', 'en'].map(function (l) { return '<option value="' + l + '"' + (cfg.poLang === l ? ' selected' : '') + '>' + esc(t('lang_' + l)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="fld"><span>' + esc(t('validDays')) + '</span><input type="number" min="0" max="365" data-days value="' + esc(cfg.days) + '" inputmode="numeric"></label>' +
      '<label class="fld"><span>' + esc(t('staffName')) + '</span><input type="text" data-staff value="' + esc(cfg.staff) + '"></label></div>' +
      '<label class="fld"><span>' + esc(t('quoteNote')) + '</span><textarea rows="2" data-qnote>' + esc(cfg.note) + '</textarea></label>' +
      '<h3>' + ic('save') + esc(t('dataTitle')) + ' ' + tip('dataHelp') + '</h3>' +
      '<div class="pro-send"><button class="btn" type="button" data-exp>' + ic('download') + esc(t('exportAll')) + '</button><label class="btn pro-file">' + ic('upload') + esc(t('importAll')) + '<input type="file" accept="application/json,.json" data-imp hidden></label>' +
      '<button class="btn" type="button" data-cfglink>' + ic('link') + esc(t('cfgLink')) + '</button></div><p class="note" data-cfgmsg aria-live="polite"></p>';
    drawSups();
    var on = function (sel, ev, fn) { $(sel, pane).addEventListener(ev, fn); };
    var lf = $('[data-login]', pane);
    if (lf) lf.addEventListener('submit', function (e) {
      e.preventDefault();
      var lm = $('[data-loginmsg]', pane), b = lf.querySelector('button');
      if (!lf.email.value.trim() || !lf.password.value) { lm.textContent = t('loginMissing'); lm.className = 'note err'; return; }
      b.disabled = true; lm.textContent = t('syncing'); lm.className = 'note';
      DB.login(lf.email.value.trim(), lf.password.value).then(function () { return connect(); }).then(function (ok) {
        toast(ok ? t('loginOk') : t('notStaff'), !ok); renderCfg(); renderTop();
      }, function (err) { b.disabled = false; lm.textContent = t('loginFail') + ' (' + err.message + ')'; lm.className = 'note err'; });
    });
    if ($('[data-logout]', pane)) on('[data-logout]', 'click', function () { DB.logout(); cloud.staff = false; cloud.me = null; cloud.err = ''; docs = []; renderCfg(); renderTop(); toast(t('loggedOut')); });
    if ($('[data-syncnow]', pane)) on('[data-syncnow]', 'click', function () { connect().then(function () { renderCfg(); }); });
    on('[data-sdays]', 'change', function (e) { var v = parseInt(e.target.value, 10); cfg.sleepDays = isNaN(v) ? 14 : Math.max(1, Math.min(365, v)); e.target.value = cfg.sleepDays; saveCfg(); toast(t('savedOk')); });
    on('[data-fdays]', 'change', function (e) { var v = parseInt(e.target.value, 10); cfg.followDays = isNaN(v) ? 3 : Math.max(0, Math.min(90, v)); e.target.value = cfg.followDays; saveCfg(); toast(t('savedOk')); renderTop(); });
    on('[data-fmsg]', 'change', function (e) { cfg.followMsg = e.target.value.trim(); saveCfg(); toast(t('savedOk')); });
    on('[data-supadd]', 'click', function () {
      var list = sups(), n = list.length + 1, code = 'S' + n; while (supInfo(code)) code = 'S' + (++n);
      var row = { code: code, name: '', wa: '', contact: '', notes: '' };
      var focusLast = function () { var last = $$('[data-sup]', pane).pop(); if (last) $('[data-f="name"]', last).focus(); };
      if (cloud.staff) DB.rpc('boutique_supplier_save', { p: row }).then(function () { cloud.sups.push(row); drawSups(); focusLast(); }, function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); });
      else { cfg.sups.push(row); saveCfg(); drawSups(); focusLast(); }
    });
    on('[data-def]', 'change', function (e) { cfg.def = e.target.value; saveCfg(); toast(t('savedOk')); renderTop(); });
    on('[data-polang]', 'change', function (e) { cfg.poLang = e.target.value; saveCfg(); toast(t('savedOk')); });
    on('[data-days]', 'change', function (e) { var v = parseInt(e.target.value, 10); cfg.days = isNaN(v) ? 0 : Math.max(0, Math.min(365, v)); e.target.value = cfg.days; saveCfg(); toast(t('savedOk')); });
    on('[data-staff]', 'change', function (e) { cfg.staff = e.target.value.trim(); saveCfg(); toast(t('savedOk')); });
    on('[data-qnote]', 'change', function (e) { cfg.note = e.target.value.trim(); saveCfg(); toast(t('savedOk')); });
    var msg = $('[data-cfgmsg]', pane);
    on('[data-exp]', 'click', function () {
      Q.download(new Blob([JSON.stringify({ kind: 'kir-pro', v: 2, at: nowIso(), cfg: cfg, orders: orders, clients: clients }, null, 1)], { type: 'application/json' }), 'kir-pro-' + today() + '.json');
      msg.textContent = t('exported'); msg.className = 'note ok';
    });
    on('[data-imp]', 'change', function (e) {
      var file = e.target.files && e.target.files[0]; if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var j = JSON.parse(rd.result); if (!j || j.kind !== 'kir-pro') throw 0;
          if (!confirm(t('confirmImport').replace('{n}', (j.orders || []).length))) return;
          if (j.cfg) { cfg = Object.assign(cfg, j.cfg); saveCfg(); }
          var have = {}; orders.forEach(function (o) { have[o.id] = 1; });
          (j.orders || []).forEach(function (o) { if (o && o.id && !have[o.id]) { o.synced = false; orders.push(o); pushOrder(o); } });
          orders.sort(function (a, b) { return ts(b.updated || b.date) - ts(a.updated || a.date); });
          var hc = {}; clients.forEach(function (c) { hc[c.id] = 1; });
          (j.clients || []).forEach(function (c) { if (c && c.id && !hc[c.id]) { c = normClient(c); c.synced = false; clients.push(c); pushClient(c); } });
          saveOrders(); saveClients(); renderCfg(); renderTop(); toast(t('imported'));
        } catch (err) { msg.textContent = t('importBad'); msg.className = 'note err'; }
      };
      rd.readAsText(file);
    });
    on('[data-cfglink]', 'click', function () {
      var link = location.origin + location.pathname + '#cfg=' + Q.b64e(JSON.stringify(cfg));
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { msg.textContent = t('cfgLinkOk'); msg.className = 'note ok'; }, function () { msg.textContent = link; msg.className = 'note'; });
    });
  }
  function drawSups() {
    var pane = paneEl('cfg'), box = $('[data-sups]', pane), list = sups();
    // one place to write a supplier: the shared database when signed in, else this device
    var commit = function (i, oldCode, done) {
      if (!cloud.staff) { saveCfg(); toast(t('savedOk')); done(true); return; }
      DB.rpc('boutique_supplier_save', { p: list[i], p_old_code: oldCode }).then(function () { toast(t('savedOk')); done(true); }, function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); done(false); });
    };
    box.innerHTML = list.map(function (s, i) {
      var f = function (k, type, extra) { return '<label class="fld"><span>' + esc(t('sup_' + k)) + '</span><input type="' + type + '" data-f="' + k + '" value="' + esc(s[k] || '') + '"' + (extra || '') + '></label>'; };
      return '<fieldset class="pro-supcard" data-sup="' + i + '"><legend>' + esc(s.code) + (s.name ? ' · ' + esc(s.name) : '') + '</legend><div class="pro-grid2">' +
        f('code', 'text', ' maxlength="6" dir="ltr" autocapitalize="characters"') + f('name', 'text') + f('wa', 'tel', ' dir="ltr" inputmode="tel" placeholder="05x-xxx-xxxx"') + f('contact', 'text') + '</div>' + f('notes', 'text') +
        '<button class="link danger" type="button" data-supdel>' + ic('trash') + esc(t('delete')) + '</button></fieldset>';
    }).join('');
    $$('[data-sup]', box).forEach(function (fs) {
      var i = +fs.getAttribute('data-sup');
      $$('[data-f]', fs).forEach(function (inp) {
        inp.addEventListener('change', function () {
          var k = inp.getAttribute('data-f'), v = inp.value.trim(), oldCode = list[i].code, prev = list[i][k];
          if (k === 'code') {
            v = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
            var dup = list.some(function (s, j) { return j !== i && String(s.code).toUpperCase() === v; });
            if (!v || dup) { toast(t('codeBad'), true); inp.value = oldCode; return; }
            inp.value = v;
          }
          list[i][k] = v;
          commit(i, k === 'code' ? oldCode : null, function (ok) {
            if (!ok) { list[i][k] = prev; inp.value = prev; return; }
            if (k === 'code' && String(cfg.def).toUpperCase() === String(oldCode).toUpperCase()) { cfg.def = v; saveCfg(); }
            $('legend', fs).textContent = list[i].code + (list[i].name ? ' · ' + list[i].name : '');
            drawDef();
          });
        });
      });
      $('[data-supdel]', fs).addEventListener('click', function () {
        var s = list[i];
        if (!confirm(t('confirmSupDel').replace('{name}', s.name || s.code))) return;
        var after = function () {
          list.splice(i, 1);
          if (!cloud.staff && !list.length) list.push({ code: 'S1', name: '', wa: '', contact: '', notes: '' });
          if (list.length && !supInfo(String(cfg.def).toUpperCase())) cfg.def = list[0].code;
          saveCfg(); drawSups(); toast(t('deleted'));
        };
        if (cloud.staff) DB.rpc('boutique_supplier_delete', { p_code: s.code }).then(after, function (e) { toast(t('syncFail') + ' (' + e.message + ')', true); });
        else after();
      });
    });
    drawDef();
  }
  function drawDef() {
    var sel = $('[data-def]', paneEl('cfg')); if (!sel) return;
    sel.innerHTML = sups().map(function (s) { return '<option value="' + esc(s.code) + '"' + (String(cfg.def).toUpperCase() === String(s.code).toUpperCase() ? ' selected' : '') + '>' + esc(s.code + (s.name ? ' · ' + s.name : '')) + '</option>'; }).join('');
  }

  /* ---------- links: #q= (a customer request), #o= (a quote), #c= (a customer), #cfg= (settings from another device) ---------- */
  function readHash() {
    var h = location.hash || '';
    if (h.indexOf('#q=') === 0) {
      var o = Q.unpack(h.slice(3));
      history.replaceState(null, '', location.pathname);
      if (!o) { toast(t('badLink'), true); return; }
      var known = orders.filter(function (x) { return x.id === o.id; })[0];
      if (known) { draft = clone(known); save(LS.draft, draft); toast(t('alreadyHist')); pendingLink = { o: o.id }; return; }
      if (draft.items.length && !draft.saved && !confirm(t('confirmReplace'))) return;
      var d = blank(); d.id = o.id; d.date = o.date; d.lang = o.lang; d.c = Object.assign(d.c, o.c); d.disc = o.disc; d.deliv = o.deliv; d.noVat = !!o.noVat; d.ht = !!o.ht; d.status = 'check'; d.from = o.c.name || o.id;
      d.items = o.items.map(function (x) { if (x.custom) return { id: x.id, custom: true, q: x.q, p: x.p, r: x.r || '', s: x.s || '', img: x.img || '', nm: x.nm }; var p = DATA[x.id]; var it = { id: x.id, q: x.q, r: p ? p.r : x.id, s: p ? p.s : '', img: p ? p.img : '', nm: p ? { he: p.he, fr: p.fr, en: p.en } : { he: x.id } }; if (p && x.p != null && +x.p !== +catP(p.p, d)) it.p = x.p; return it; });
      draft = d; save(LS.draft, draft); toast(t('loadedReq').replace('{name}', d.from)); pendingLink = { step: 'items' };
    } else if (h.indexOf('#o=') === 0 || h.indexOf('#c=') === 0) {
      pendingLink = h.indexOf('#o=') === 0 ? { o: decodeURIComponent(h.slice(3)) } : { c: decodeURIComponent(h.slice(3)) };
      history.replaceState(null, '', location.pathname);
    } else if (h.indexOf('#cfg=') === 0) {
      var c = null; try { c = JSON.parse(Q.b64d(h.slice(5))); } catch (e) { }
      history.replaceState(null, '', location.pathname);
      if (!c || !c.sups) { toast(t('badLink'), true); return; }
      if (confirm(t('confirmCfg').replace('{n}', c.sups.length))) { cfg = Object.assign(cfg, c); saveCfg(); toast(t('imported')); }
    }
  }
  function followLink(final) {   // final: after the shared data arrived
    if (!pendingLink) return false;
    var L = pendingLink;
    if (L.step) { pendingLink = null; show(L.step); return true; }
    if (L.o && orderById(L.o)) { pendingLink = null; openOrder(L.o, 'items'); return true; }
    if (L.c && clientById(L.c)) { pendingLink = null; openClient(L.c); return true; }
    if (final) { pendingLink = null; toast(t('notFound'), true); }
    return false;
  }

  function boot() {
    Q = window.KIRquote;
    if (!Q || !window.KIRcatalog) { root.innerHTML = '<p class="lead err">' + esc(t('loadFail')) + '</p>'; return; }
    root.innerHTML = '<p class="lead pro-loading">' + esc(t('loading')) + '</p>';
    var timer = setTimeout(function () { root.innerHTML = '<p class="lead err">' + esc(t('loadFail')) + '</p><button class="btn" type="button" onclick="location.reload()">' + esc(t('retry')) + '</button>'; }, 15000);
    window.KIRcatalog(function (D) {
      clearTimeout(timer);
      DATA = D || {}; LIST = Object.keys(DATA).map(function (k) { return DATA[k]; });
      if (!LIST.length) { root.innerHTML = '<p class="lead err">' + esc(t('loadFail')) + '</p><button class="btn" type="button" onclick="location.reload()">' + esc(t('retry')) + '</button>'; return; }
      clients = clients.map(normClient);
      readHash();
      shell();
      var tab = null; try { tab = sessionStorage.getItem(LS.tab); } catch (e) { }
      if (!followLink(false)) show(TOP.indexOf(tab) >= 0 || STEPS.indexOf(tab) >= 0 ? tab : 'todo', true);
      if (draft.from && cur === 'edit') toast(t('loadedReq').replace('{name}', draft.from));
      // shared data: sign-in kept from last time, then a light refresh every minute while the page is visible
      connect().then(function (ok) { followLink(true); if (ok) { var nr = newRequests(); if (nr) toast(t('newReq').replace('{n}', nr)); } });
      setInterval(function () { if (cloud.staff && !document.hidden) { DB.rpc('boutique_bootstrap', {}).then(function (b) { if (b && b.staff) cloud.agent = b.agent || null; }, function () { }); pull(); } }, 60000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden && cloud.staff) pull(); });
    });
    document.addEventListener('kir:live', function () { if (Q && LIST.length && !typing()) render(cur); });
    window.addEventListener('hashchange', function () { if (location.hash.length > 3) { readHash(); if (!followLink(false)) render(cur); } });
  }
  // deferred scripts run before DOMContentLoaded: wait for it, so app.js (catalogue loader) is ready
  if (document.readyState === 'complete') boot(); else document.addEventListener('DOMContentLoaded', boot);
})();
