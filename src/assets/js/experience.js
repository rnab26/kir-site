// Wall studio: a slat built from its real profile in live 3D, then the chosen product laid piece by piece
// on the three walls of a real room photo (measured walls, the photo's own light, objects kept in front).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const E = window.EXP, T = E.t;
const $ = (s) => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = () => innerWidth < 760;
// first visit straight to the studio: the isolation worker (coi-sw.js) controls the page only from its next load, so reload once,
// before the visitor has touched anything: the photo AI then gets several cores
if (!self.crossOriginIsolated && 'serviceWorker' in navigator && !/iPhone|iPad|iPod/.test(navigator.userAgent)) {
  let touched = false; for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { touched = true; }, { once: true, passive: true });
  let once = true; try { once = sessionStorage.getItem('kir-coi') === '1'; } catch (er) { /* no storage: never reload */ }
  if (!once) navigator.serviceWorker.ready.then(() => { if (!touched && !navigator.serviceWorker.controller) { try { sessionStorage.setItem('kir-coi', '1'); } catch (er) { /* fine */ } location.reload(); } });
}
// the AI runtime served by this site (same origin: its worker threads may start), only used on an isolated page
const ORT = new URL(E.assets.replace(/exp\/?$/, 'ort/3.8.1/'), location.href).href;
const SIDE = E.rtl ? 1 : -1;   // the object sits opposite the text
// data/experience.json > design, or try another one with the address: ?theme=light|warm|dark &anim=lift|drop|fade &speed=1.5
const QD = new URLSearchParams(location.search);
if (QD.get('theme')) document.documentElement.dataset.theme = QD.get('theme');
if (QD.get('speed')) document.documentElement.style.setProperty('--speed', QD.get('speed'));
const DZ = Object.assign({}, E.design, QD.get('theme') ? { theme: QD.get('theme') } : {}, QD.get('anim') ? { anim: QD.get('anim') } : {});
const THEME = DZ.theme || 'dark', ANIM = DZ.anim || 'lift';
const BGC = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#100e0b');   // page colour, linear
const fmt = (n, d = 0) => Number(n).toLocaleString(E.lang === 'he' ? 'he-IL' : E.lang, { minimumFractionDigits: d, maximumFractionDigits: d });
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : ''));
const ITEMS = E.items, BYID = {}; for (const it of ITEMS) BYID[it.id] = it;
// the visitor's selection (the shop list, kept in this browser): those models come first in the studio and the composer
// model families (Raphael 13/12/2026: "des categories comme 'sergel', 'plaques PVC de 1m20' [...] comme ca je peux facilement
// habiller un mur"): the catalogue grouped by kind and size, widths within 3 cm together (15, 16, 17 cm slats are one family);
// stone and 3D panels also by height. Built once from the items, so a new model in the Sheet lands in its family by itself.
const FAMS = (() => {
  const out = [], num = (v, d) => fmt(v, d);   // 1.20 m (1,20 m in French): the size people say, in the page's number format
  for (const c of E.cats || []) {
    const its = ITEMS.filter((it) => it.c === c.c).sort((a, b) => a.w - b.w || a.h - b.h), groups = [], byH = c.c === 'stone' || c.c === 'deco';
    for (const it of its) {
      let g = groups.find((x) => Math.abs(x.w0 - it.w) <= 3 && (!byH || Math.abs(x.h0 - it.h) <= 15));
      if (!g) groups.push(g = { w0: it.w, h0: it.h, ws: [], items: [] });
      g.items.push(it); g.ws.push(it.w);
    }
    const fams = groups.map((g) => {
      const a = Math.min(...g.ws), b = Math.max(...g.ws), big = a >= 90;
      let size = big ? num(a / 100, 2) + (byH ? ' × ' + num(g.h0 / 100, 2) : '') + ' ' + T.cpM : (a === b ? fmt(a) : fmt(a) + '–' + fmt(b)) + (byH ? ' × ' + fmt(g.h0) : '') + ' ' + T.cpCm;
      return { key: c.c + '-' + a + (byH ? 'x' + g.h0 : ''), c: c.c, label: (T['fam' + c.c[0].toUpperCase() + c.c.slice(1)] || c.n) + ' ' + size, items: g.items };
    }).sort((x, y) => y.items.length - x.items.length);
    out.push(...fams);
  }
  return out;
})();
// catalogue filters (Raphael 14/12/2026: "trier entre plaques, panneaux [...] toujours avoir des selections de mesures, toutes les
// mesures possibles [...] filtrer par couleur aussi"): within the kind, every exact size and every colour, each with its count
// (counted with the other filter on); one helper for the catalogue sheet and the composer palette. Colours: the shop's colour of
// each product (read from its photo by build.ps1), names and swatches in E.colors.
const COLS = E.colors || [];
const colsOf = (it) => [].concat(it.col || []);
const szKey = (it) => it.w + 'x' + it.h;
const szLabel = (it) => (it.w >= 90 ? fmt(it.w / 100, 2) + ' × ' + fmt(it.h / 100, 2) + ' ' + T.cpM : fmt(it.w) + ' × ' + fmt(it.h) + ' ' + T.cpCm);
function catFacets(base, f) {   // f = { z: size key, c: colour key }; a choice no longer offered by this list is dropped
  if (f.z && !base.some((it) => szKey(it) === f.z)) f.z = '';
  if (f.c && !base.some((it) => colsOf(it).includes(f.c))) f.c = '';
  const byC = f.c ? base.filter((it) => colsOf(it).includes(f.c)) : base, byZ = f.z ? base.filter((it) => szKey(it) === f.z) : base;
  const sizes = [...new Map(base.map((it) => [szKey(it), it])).values()].sort((a, b) => a.w - b.w || a.h - b.h).map((it) => ({ k: szKey(it), n: szLabel(it), c: byC.filter((x) => szKey(x) === szKey(it)).length }));
  const cols = COLS.filter((c) => base.some((it) => colsOf(it).includes(c.k))).map((c) => ({ k: c.k, n: c.n, sw: c.sw, c: byZ.filter((it) => colsOf(it).includes(c.k)).length }));
  return { sizes, cols, list: byC.filter((it) => !f.z || szKey(it) === f.z) };
}
// the two filter rows; cls = the chip class of the list (catalogue or composer), attributes data-fz / data-fc
function catRows(F, f, cls) {
  const chip = (attr, k, on, inner, n, off) => `<button type="button" class="${cls}" ${attr}="${k}" aria-pressed="${on}"${off ? ' disabled' : ''}>${inner}${n != null ? `<i>${fmt(n)}</i>` : ''}</button>`;
  const z = F.sizes.length > 1 ? `<b>${T.catSize}</b>` + chip('data-fz', '', !f.z, T.catSizeAll) + F.sizes.map((x) => chip('data-fz', x.k, x.k === f.z, x.n, x.c, !x.c && x.k !== f.z)).join('') : '';
  const c = F.cols.length > 1 ? `<b>${T.catColor}</b>` + chip('data-fc', '', !f.c, T.catColorAll) + F.cols.map((x) => chip('data-fc', x.k, x.k === f.c, `<span class="cdot" style="background:${x.sw}"></span>${x.n}`, x.c, !x.c && x.k !== f.c)).join('') : '';
  return { z, c };
}
const MYSEL = (() => { try { const c = JSON.parse(localStorage.getItem('kir-list-v1')) || {}; return ITEMS.filter((it) => it.s && c[it.s]); } catch (er) { return []; } })();
// my materials (Raphael 8/12/2026: "choisir les matériaux et ça les garde à part de toute la longue liste"): a short list kept in
// this browser (localStorage 'kir-mats-v1': w = wall model ids, f = floors set up in the studio), filled with the ☆ of a model
// in the long list or in the composer, and offered first everywhere in the studio: wall picker, composer palette, floor panel.
const MATS = (() => { try { const o = JSON.parse(localStorage.getItem('kir-mats-v1')) || {}; return { w: (Array.isArray(o.w) ? o.w : []).filter((id) => BYID[id]), f: Array.isArray(o.f) ? o.f : [] }; } catch (er) { return { w: [], f: [] }; } })();
const isMat = (id) => MATS.w.includes(id);
const matItems = () => MATS.w.map((id) => BYID[id]).filter(Boolean);
// the eye on every model: seen large (photo, the face as laid, size, price) without choosing it (Raphael 13/12); peekOpen below
const peekBtn = (id) => `<button type="button" class="mat-peek" data-peek="${id}" aria-label="${T.matPeek}" title="${T.matPeek}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button>`;
const starBtn = (id) => `<button type="button" class="mat-star" data-mat="${id}" aria-pressed="${isMat(id)}" aria-label="${T.matKeep}">${isMat(id) ? '★' : '☆'}</button>`;

// ---------------------------------------------------------------- renderer + post chain (scene, MSAA HDR, bloom, ACES, room composite, grain)
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
let maxDpr = mobile() ? 1.75 : 2;
renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.01, 80);
// backdrop gradient; lifted (warmer, lighter) behind a dark slat so the black one never melts into the page
const bgCanvas = document.createElement('canvas'); bgCanvas.width = 64; bgCanvas.height = 512;
function paintBg(lift) {
  const g = bgCanvas.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  // design.theme palettes; 'lift' = a slat that would melt into the backdrop (dark slat on dark, light slat on light)
  const P = { dark: [['#1d1913', '#15120e', '#0c0a08'], ['#4a4136', '#2c261f', '#141210']], warm: [['#3a2a1d', '#2a1f16', '#18110c'], ['#5a4330', '#3b2c1f', '#1e150e']], light: [['#f7f2ea', '#efe8dd', '#e2d9cb'], ['#cfc4b3', '#b9ad9b', '#9d917f']] };
  const stops = (P[THEME] || P.dark)[lift ? 1 : 0];
  gr.addColorStop(0, stops[0]); gr.addColorStop(0.55, stops[1]); gr.addColorStop(1, stops[2]);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 512);
  if (scene.background) scene.background.needsUpdate = true;
}
paintBg(false);
scene.background = new THREE.CanvasTexture(bgCanvas); scene.background.colorSpace = THREE.SRGBColorSpace;
// a small photo studio baked into the environment: one off-axis softbox, two strips, a warm bounce
{
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(30, 16, 30), new THREE.MeshBasicMaterial({ color: 0x14110d, side: THREE.BackSide })));
  const panel = (w, h, k, p, col = 0xfff2df) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...p); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(7, 4.5, 5.5, [-7, 6, 6]); panel(0.9, 9, 3.2, [8, 1, 3]); panel(0.9, 9, 1.6, [-6, 1, -7], 0xe9eefc); panel(12, 2, 1.0, [0, -6, 7], 0xffd2a3);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0.035).texture; pm.dispose();
  scene.environmentIntensity = 0.9;
}
const key = new THREE.DirectionalLight(0xfff0dc, 2.7);
key.position.set(-3.6 * SIDE, 3.0, 1.7);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 14 });
key.shadow.bias = -0.0003; key.shadow.normalBias = 0.012; key.shadow.camera.updateProjectionMatrix();
scene.add(key);
const rim = new THREE.DirectionalLight(0xd6e2ff, 0.85); rim.position.set(3.2 * SIDE, 2.0, -2.6); scene.add(rim);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.42 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -1.451; floor.receiveShadow = true; scene.add(floor);

// ---------------------------------------------------------------- the slat, from its real profile (metres): 200 mm wide, 4 rounded ribs, hollow core
const SL = { W: 0.2, L: 2.9, base: 0.012, sag: 0.012, ribs: 4, wall: 0.0026 };
function slatGeometry() {
  const { W, L, base, sag, ribs } = SL, half = W / 2, rw = W / ribs;
  const R = ((rw / 2) ** 2 + sag ** 2) / (2 * sag), cy = base + sag - R, a0 = Math.atan2(base - cy, rw / 2);
  const pos = [], nor = [], uv = [], idx = [], groups = [];
  let start = 0;
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  const vert = (x, y, z, nx, ny, nz, u, v) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, v); return pos.length / 3 - 1; };
  const y0 = -L / 2, y1 = L / 2, N = 30, front = [];
  for (let r = 0; r < ribs; r++) {
    const xc = -half + rw * (r + 0.5);
    for (let i = 0; i <= N; i++) {
      const a = Math.PI - a0 - (Math.PI - 2 * a0) * (i / N), x = xc + R * Math.cos(a), z = cy + R * Math.sin(a), u = (x + half) / W;
      const lo = vert(x, y0, z, Math.cos(a), 0, Math.sin(a), u, 0), hi = vert(x, y1, z, Math.cos(a), 0, Math.sin(a), u, 1);
      if (i > 0) quad(lo - 2, lo, hi, hi - 2);
      front.push([x, z]);
    }
  }
  for (const s of [-1, 1]) {
    const x = s * half, u = s < 0 ? 0.002 : 0.998;
    const a = vert(x, y0, 0, s, 0, 0, u, 0), b = vert(x, y0, base, s, 0, 0, u, 0), c = vert(x, y1, base, s, 0, 0, u, 1), d = vert(x, y1, 0, s, 0, 0, u, 1);
    if (s > 0) quad(a, d, c, b); else quad(a, b, c, d);
  }
  groups.push([start, idx.length - start, 0]); start = idx.length;
  { const a = vert(-half, y0, 0, 0, 0, -1, 0, 0), b = vert(half, y0, 0, 0, 0, -1, 1, 0), c = vert(half, y1, 0, 0, 0, -1, 1, 1), d = vert(-half, y1, 0, 0, 0, -1, 0, 1); quad(a, d, c, b); }
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0); shape.lineTo(half, 0); shape.lineTo(half, base);
  for (let i = front.length - 1; i >= 0; i--) shape.lineTo(front[i][0], front[i][1]);
  shape.lineTo(-half, base); shape.closePath();
  const holes = [];
  for (let r = 0; r < ribs; r++) {
    const xc = -half + rw * (r + 0.5), hw = rw / 2 - 0.006, ri = R - SL.wall, zb = SL.wall;
    const pts = [[xc - hw, zb], [xc + hw, zb]], zs = cy + Math.sqrt(Math.max(0, ri * ri - hw * hw)), as = Math.atan2(zs - cy, hw);
    for (let i = 0; i <= 18; i++) { const a = as + (Math.PI - 2 * as) * (i / 18); pts.push([xc + ri * Math.cos(a), cy + ri * Math.sin(a)]); }
    const h = new THREE.Path(); h.moveTo(pts[0][0], pts[0][1]);
    for (let i = pts.length - 1; i >= 1; i--) h.lineTo(pts[i][0], pts[i][1]);
    h.closePath(); shape.holes.push(h); holes.push(pts);
  }
  const cap = new THREE.ShapeGeometry(shape, 1), cp = cap.attributes.position, ci = cap.index;
  for (const [y, ny] of [[y1, 1], [y0, -1]]) {
    const off = pos.length / 3;
    for (let i = 0; i < cp.count; i++) vert(cp.getX(i), y, cp.getY(i), 0, ny, 0, 0, 0);
    for (let i = 0; i < ci.count; i += 3) { const a = ci.getX(i) + off, b = ci.getX(i + 1) + off, c = ci.getX(i + 2) + off; if (ny > 0) idx.push(a, c, b); else idx.push(a, b, c); }
  }
  groups.push([start, idx.length - start, 1]); start = idx.length;
  for (const pts of holes) {
    const n = pts.length;
    for (const [ya, yb] of [[y1 - 0.06, y1], [y0, y0 + 0.06]]) {
      for (let i = 0; i < n; i++) {
        const p = pts[i], q = pts[(i + 1) % n];
        quad(vert(p[0], ya, p[1], 0, 0, 1, 0, 0), vert(q[0], ya, q[1], 0, 0, 1, 0, 0), vert(q[0], yb, q[1], 0, 0, 1, 0, 0), vert(p[0], yb, p[1], 0, 0, 1, 0, 0));
      }
    }
  }
  groups.push([start, idx.length - start, 2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); for (const [s, c, m] of groups) g.addGroup(s, c, m);
  g.computeBoundingSphere(); return g;
}
const geo = slatGeometry();
const faceMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.52, clearcoat: 0.22, clearcoatRoughness: 0.38 });
const coreMat = new THREE.MeshStandardMaterial({ color: 0xc4b9a8, roughness: 0.86 });
const holeMat = new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 1, side: THREE.DoubleSide });
const slats = [];
for (let i = -3; i <= 3; i++) {
  const m = new THREE.Mesh(geo, [faceMat, coreMat, holeMat]);
  m.castShadow = m.receiveShadow = true; m.position.x = i * 0.2002; m.visible = i === 0;
  scene.add(m); slats.push({ i, m, locked: true });
}
const hero = slats[3].m;

// ---------------------------------------------------------------- textures
const loader = new THREE.TextureLoader().setCrossOrigin(undefined), maxAniso = renderer.capabilities.getMaxAnisotropy();
const load = (url, srgb = true) => new Promise((res, rej) => loader.load(url, (t) => {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, maxAniso); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; res(t);
}, undefined, rej));
const albedoCache = {}, faceCache = {}, faceTex = {};
function albedoOf(id) {
  if (!(id in albedoCache)) {
    const f = E.alb[id];
    albedoCache[id] = f ? load(E.assets + f).then((t) => { t.flipY = false; return t; }) : Promise.resolve(null);
  }
  return albedoCache[id];
}
function faceOf(id) { if (!faceCache[id]) faceCache[id] = load(E.img + 'face/' + id + '.jpg').then((t) => (faceTex[id] = t)); return faceCache[id]; }

// ---------------------------------------------------------------- the room of the scroll story: a real photo prepared like the editor's rooms
// (walls as quads = homographies, one mask channel per wall, light map). Pieces go up wall after wall, each one lifted off the wall
// (its plane moved towards the camera, from the wall pose) and slid down into place with its shadow.
let SR = null;   // the story room (data/experience.json > storyRoom), loaded at boot
const lay = { SW: 0.2, SL: 2.9, R: 1, total: 1, walls: 3, cum: [0, 1], weights: [1], per: [], area: 1 };
function wallPose(r, wl) {   // camera-space pose of a wall from its quad and the focal length
  const M = homFwd(wl.q), f = r.fpx, cx = r.W / 2, cy = r.H / 2;
  const kin = (x, y, z) => new THREE.Vector3((x - cx * z) / f, (y - cy * z) / f, z);
  const a1 = kin(M[0], M[3], M[6]), a2 = kin(M[1], M[4], M[7]), a3 = kin(M[2], M[5], M[8]);
  const lam = a2.length() / wl.h, n = new THREE.Vector3().crossVectors(a1, a2).normalize();
  if (n.dot(a3) > 0) n.negate();   // towards the camera
  return { a1, a2, a3, lam, n, f, cx, cy };
}
const liftM = new THREE.Matrix3();
function liftedInv(p, d) {   // photo px -> (s, t) on the wall plane moved d metres towards the camera
  const c = p.a3.clone().addScaledVector(p.n, p.lam * d), K = (v) => [p.f * v.x + p.cx * v.z, p.f * v.y + p.cy * v.z, v.z];
  const A = K(p.a1), B = K(p.a2), C = K(c);
  return liftM.set(A[0], B[0], C[0], A[1], B[1], C[1], A[2], B[2], C[2]).invert();
}
function quadPoint(wl, s, t) { const M = wl.M, z = M[6] * s + M[7] * t + M[8]; return [(M[0] * s + M[1] * t + M[2]) / z, (M[3] * s + M[4] * t + M[5]) / z]; }
function pieceVisible(r, wi, s0, ds, t0, dt) {   // share of a piece that is visible in the photo (hidden pieces go by faster)
  const wl = r.walls[wi], mk = r.mk; let v = 0;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 5; b++) {
    const [x, y] = quadPoint(wl, s0 + (a - 1) * ds * 0.3, clamp(t0 + (b - 2) * dt * 0.2, 0.01, 0.99));
    const ix = Math.floor(x / r.W * mk.w), iy = Math.floor(y / r.H * mk.h);
    if (ix >= 0 && iy >= 0 && ix < mk.w && iy < mk.h && mk.d[(iy * mk.w + ix) * 4 + wi] > 127) v++;
  }
  return v / 15;
}
function layout(it, walls) {
  const r = SR, SW = it.w / 100, SLn = it.h / 100, R = Math.max(1, Math.ceil(r.walls[0].h / SLn - 1e-6)), per = [], weights = [];
  let off = 0, area = 0;
  for (const wi of r.order) {
    const wl = r.walls[wi], on = walls === 3 || wi === r.order[0], cols = on ? Math.ceil(wl.w / SW - 1e-6) : 0;
    per[wi] = { off, cols };
    for (let k = 0; k < cols; k++) for (let row = 0; row < R; row++) weights.push(0.12 + 0.88 * pieceVisible(r, wi, (k + 0.5) * SW / wl.w, SW / wl.w, (row + 0.5) * SLn / wl.h, SLn / wl.h));
    off += cols; if (on) area += wl.w * wl.h;
  }
  const cum = [0]; for (const w of weights) cum.push(cum[cum.length - 1] + w);
  Object.assign(lay, { SW, SL: SLn, R, total: off * R, walls, cum, weights, per, area });
}
const countAt = (p) => {
  const x = p * lay.cum[lay.total]; let g = 0;
  while (g < lay.total && lay.cum[g + 1] < x) g++;
  return g >= lay.total ? lay.total : g + (x - lay.cum[g]) / lay.weights[g];
};
function pieceAt(g) {   // global piece index -> wall, column on that wall, row
  const col = Math.floor(g / lay.R), row = g - col * lay.R;
  for (const wi of SR.order) { const p = lay.per[wi]; if (col < p.off + p.cols) return { wi, k: col - p.off, row }; }
  return null;
}
function pieceImageX(g) { const p = pieceAt(g); if (!p) return 0.5; const wl = SR.walls[p.wi]; return quadPoint(wl, (p.k + 0.5) * lay.SW / wl.w, 0.45)[0] / SR.W; }

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const RoomShader = {
  uniforms: {
    tDiffuse: { value: null }, uPhoto: { value: null }, uMask: { value: null }, uClean: { value: null }, uFace: { value: null },
    uMix: { value: 0 }, uCount: { value: 0 }, uN: { value: 1 }, uGc: { value: 0 }, uR: { value: 1 }, uBand: { value: 0 }, uBg: { value: BGC.clone() },
    uWin: { value: new THREE.Vector4(0, 0, 1, 1) }, uRef: { value: new THREE.Vector3(1, 1, 1) }, uImg: { value: new THREE.Vector2(1, 1) }, uSzC: { value: new THREE.Vector2(1, 1) },
    uHas: { value: new THREE.Vector4() }, uCols: { value: new THREE.Vector4() }, uPiece: { value: new THREE.Vector4() }, uAnim: { value: new THREE.Vector4() },
    uH: { value: [0, 1, 2, 3].map(() => new THREE.Matrix3()) }, uHL: { value: new THREE.Matrix3() }, uSz: { value: [0, 1, 2, 3].map(() => new THREE.Vector2(1, 1)) }, uPc: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0.2, 2.9, 1, 0)) }
  },
  vertexShader: VS,
  fragmentShader: `
    uniform sampler2D tDiffuse, uPhoto, uMask, uClean, uFace;
    uniform float uMix, uCount, uN, uGc, uR, uBand; uniform vec3 uBg;
    uniform vec4 uWin, uHas, uCols, uPiece, uAnim; uniform vec3 uRef; uniform vec2 uImg, uSzC;
    uniform mat3 uH[4], uHL; uniform vec2 uSz[4]; uniform vec4 uPc[4];
    varying vec2 vUv;
    float hash(float n){ return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
    vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    vec3 pieceTex(float g, float s, float t){
      if (hash(g + 3.7) > 0.5) t = 0.98 - t;
      if (uR < 1.5) t += (hash(g * 1.7 + 1.1) - 0.5) * 0.05;
      return texture2D(uFace, vec2(clamp(s, 0.004, 0.996), clamp(t, 0.002, 0.998))).rgb;
    }
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      vec2 puv = uWin.xy + vUv * uWin.zw;
      if (puv.y < 0.0 || puv.y > 1.0) { gl_FragColor = vec4(mix(base.rgb, toSRGB(uBg), uMix), 1.0); return; }
      vec2 P = vec2(puv.x * uImg.x, (1.0 - puv.y) * uImg.y);
      vec3 photo = texture2D(uPhoto, puv).rgb, col = photo;
      vec4 m = texture2D(uMask, puv) * vec4(1.0, step(1.5, uN), step(2.5, uN), step(3.5, uN));
      float cov = max(max(m.r, m.g), max(m.b, m.a));
      if (cov > 0.002) {
        int w = 0; float best = m.r;
        if (m.g > best) { w = 1; best = m.g; }
        if (m.b > best) { w = 2; best = m.b; }
        if (m.a > best) { w = 3; best = m.a; }
        mat3 H = uH[0]; vec2 sz = uSz[0]; vec4 pc = uPc[0]; float has = uHas.x, cols = uCols.x;
        if (w == 1) { H = uH[1]; sz = uSz[1]; pc = uPc[1]; has = uHas.y; cols = uCols.y; }
        else if (w == 2) { H = uH[2]; sz = uSz[2]; pc = uPc[2]; has = uHas.z; cols = uCols.z; }
        else if (w == 3) { H = uH[3]; sz = uSz[3]; pc = uPc[3]; has = uHas.w; cols = uCols.w; }
        vec3 shade = texture2D(uClean, puv).rgb / uRef;
        vec3 q = H * vec3(P, 1.0); vec2 uv = q.xy / q.z * sz;
        float k = floor(uv.x / pc.x), s = fract(uv.x / pc.x), row = clamp(floor(uv.y / pc.y), 0.0, pc.z - 1.0);
        float g = (pc.w + clamp(k, 0.0, max(cols - 1.0, 0.0))) * pc.z + row;
        float placed = has * step(g + 1.0, uCount);
        vec3 wall = mix(photo, pieceTex(g, s, (uv.y - row * pc.y) / pc.y) * shade, placed);
        // the piece being laid: lifted off its wall, sliding down into place, with its shadow on the wall
        if (uAnim.z > 0.001) {
          float e = uAnim.y, a = uAnim.z, lift = uAnim.w;
          if (abs(float(w) - uAnim.x) < 0.5) {
            vec2 su = uv - vec2(0.5, -0.8) * (lift + 0.012); float b = 0.012 + lift * 0.22;
            float inS = (smoothstep(uPiece.x - b, uPiece.x + b, su.x) - smoothstep(uPiece.y - b, uPiece.y + b, su.x)) * (smoothstep(uPiece.z - b, uPiece.z + b, su.y) - smoothstep(uPiece.w - b, uPiece.w + b, su.y));
            wall *= 1.0 - inS * a * (0.5 - 0.25 * e);
          }
          vec3 ql = uHL * vec3(P, 1.0); vec2 ul = ql.xy / ql.z * uSzC;
          float aa = 0.003;
          float inX = smoothstep(uPiece.x - aa, uPiece.x + aa, ul.x) * (1.0 - smoothstep(uPiece.y - aa, uPiece.y + aa, ul.x));
          float inY = smoothstep(uPiece.z - aa, uPiece.z + aa, ul.y) * (1.0 - smoothstep(uPiece.w - aa, uPiece.w + aa, ul.y));
          vec3 lc = pieceTex(uGc, (ul.x - uPiece.x) / (uPiece.y - uPiece.x), (ul.y - uPiece.z) / (uPiece.w - uPiece.z)) * shade * (1.0 + 0.18 * e);
          wall = mix(wall, lc, inX * inY * a);
        }
        col = mix(photo, wall, cov);
      }
      col = mix(uBg, col, mix(1.0, smoothstep(0.0, 0.03, puv.y) * smoothstep(1.0, 0.97, puv.y), uBand));   // soft top and bottom edges of a shorter photo
      gl_FragColor = vec4(mix(base.rgb, toSRGB(col), uMix), 1.0);
    }`
};
const GrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmt: { value: reduced ? 0.0 : 0.035 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: VS,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uAmt; uniform vec2 uRes; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      c.rgb += (rnd(floor(vUv * uRes) + fract(uTime * 7.13) * 97.0) - 0.5) * uAmt;
      vec2 q = vUv - 0.5; c.rgb *= mix(0.8, 1.0, smoothstep(0.82, 0.22, length(q * vec2(1.0, 1.2))));
      gl_FragColor = c;
    }`
};
const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
const renderPass = new RenderPass(scene, camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.2, 0.5, 0.92);
const outPass = new OutputPass(), roomPass = new ShaderPass(RoomShader), grainPass = new ShaderPass(GrainShader);
for (const p of [renderPass, bloom, outPass, roomPass, grainPass]) composer.addPass(p);
const RU = roomPass.uniforms;

// ---------------------------------------------------------------- scroll story: camera cues pinned to sections
const CUES = [
  { at: 0.00, t: [0, 0.12, 0], az: 28, po: 5, fh: 2.45, fw: 1.0, ox: -0.2, oy: 0, ex: 1, show: 0, rz: 0.27 },
  { at: 0.30, t: [0, 0.93, 0.014], az: 34, po: 8, fh: 0.36, fw: 0.46, ox: -0.17, oy: 0, ex: 1, show: 0, rz: 0 },
  { at: 0.55, t: [0, 1.43, 0.012], az: 22, po: 56, fh: 0.26, fw: 0.34, ox: -0.15, oy: 0, ex: 1, show: 0, rz: 0 },
  { at: 0.74, t: [0, 0.2, 0], az: 30, po: 9, fh: 3.7, fw: 2.9, ox: -0.13, oy: 0, ex: 1, show: 1, rz: 0 },
  { at: 1.00, t: [0, 0.0, 0], az: 0, po: 1.5, fh: 3.05, fw: 1.55, ox: 0, oy: 0, ex: 0, show: 1, rz: 0 }
];
const KEYS = ['az', 'po', 'fh', 'fw', 'ox', 'oy', 'ex', 'show', 'rz'];
function shotAt(q) {
  let i = 0; while (i < CUES.length - 2 && q > CUES[i + 1].at) i++;
  const a = CUES[i], b = CUES[i + 1], k = smooth(clamp((q - a.at) / (b.at - a.at)));
  const s = { t: a.t.map((v, j) => lerp(v, b.t[j], k)) };
  for (const key of KEYS) s[key] = lerp(a[key], b[key], k);
  s.ox *= SIDE; s.az *= SIDE; s.rz *= SIDE;
  if (mobile()) { const early = smooth(clamp((0.8 - q) / 0.1)); s.ox = 0; s.oy = lerp(0.04, 0.17, early); s.fh *= lerp(1.12, 1.5, early); s.fw *= 1.1; }
  return s;
}
let anchors = [], roomTop = 0, roomLen = 1;
function measure() {
  const vh = innerHeight; anchors = [];
  for (const el of document.querySelectorAll('[data-q]')) {
    const top = el.getBoundingClientRect().top + scrollY, h = el.offsetHeight;
    if (el.dataset.q2) { anchors.push([top - vh * 0.1, +el.dataset.q]); anchors.push([top + h - vh, +el.dataset.q2]); }
    else anchors.push([el.dataset.q === '0' ? 0 : top + h * 0.5 - vh * 0.5, +el.dataset.q]);
  }
  anchors.sort((a, b) => a[0] - b[0]);
  const room = $('#room'); roomTop = room.getBoundingClientRect().top + scrollY; roomLen = room.offsetHeight - vh;
}
function qAt(y) {
  if (y <= anchors[0][0]) return anchors[0][1];
  for (let i = 0; i < anchors.length - 1; i++) { const [y0, q0] = anchors[i], [y1, q1] = anchors[i + 1]; if (y <= y1) return lerp(q0, q1, clamp((y - y0) / Math.max(1, y1 - y0))); }
  return anchors[anchors.length - 1][1];
}
const state = { ex: 1, show: 0, rz: 0.27 * SIDE, t: new THREE.Vector3(), az: 28 * SIDE, po: 5, fh: 2.45, fw: 1, ox: -0.2 * SIDE, oy: 0, count: 0, pan: 0.5 };
let first = true;
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });
function placeCamera(s) {
  const asp = innerWidth / innerHeight, tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d = Math.max(s.fh / (2 * tanH), s.fw / (2 * tanH * asp));
  const az = THREE.MathUtils.degToRad(s.az + mouse.x * 5), po = THREE.MathUtils.degToRad(s.po - mouse.y * 3);
  camera.position.set(s.t.x + Math.sin(az) * Math.cos(po) * d, s.t.y + Math.sin(po) * d, s.t.z + Math.cos(az) * Math.cos(po) * d);
  camera.lookAt(s.t);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const visH = 2 * d * tanH;
  camera.position.addScaledVector(right, -s.ox * visH * asp).addScaledVector(up, -s.oy * visH);
  camera.updateMatrixWorld();
}

// ---------------------------------------------------------------- sound: synthesised taps, no audio files
let audio = null, soundOn = false;
function tap(gain = 0.5) {
  if (!soundOn || !audio) return;
  const t = audio.currentTime, len = 0.09, buf = audio.createBuffer(1, Math.ceil(audio.sampleRate * len), audio.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
  const src = audio.createBufferSource(); src.buffer = buf;
  const bp = audio.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900 + Math.random() * 500; bp.Q.value = 1.4;
  const g = audio.createGain(); g.gain.value = gain * 0.6;
  const o = audio.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.08);
  const og = audio.createGain(); og.gain.setValueAtTime(gain * 0.5, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  src.connect(bp).connect(g).connect(audio.destination); o.connect(og).connect(audio.destination);
  src.start(t); o.start(t); o.stop(t + 0.12);
}
$('#sound').addEventListener('click', (e) => {
  soundOn = !soundOn;
  if (soundOn && !audio) audio = new (window.AudioContext || window.webkitAudioContext)();
  if (audio && audio.state === 'suspended') audio.resume();
  e.currentTarget.setAttribute('aria-pressed', String(soundOn));
  e.currentTarget.textContent = soundOn ? T.soundOn : T.soundOff;
  tap(0.6);
});

// ---------------------------------------------------------------- callouts: 3D points projected to the screen
const CALL = [
  { cue: 0, kind: 'dim', a: [0.16, -1.45, 0], b: [0.16, 1.45, 0], html: T.c290 },
  { cue: 1, kind: 'dim', a: [-0.1, 1.07, 0.03], b: [0.1, 1.07, 0.03], html: T.c20 },
  { cue: 1, kind: 'pt', a: [0.075, 0.86, 0.024], dy: 30, html: T.c4 },
  { cue: 2, kind: 'pt', a: [0.025, 1.45, 0.013], dy: -40, html: T.cHollow },
  { cue: 2, kind: 'pt', a: [-0.075, 1.45, 0.024], dy: 46, html: T.cRound }
];
const svgNS = 'http://www.w3.org/2000/svg';
for (const c of CALL) {
  c.el = document.createElement('div'); c.el.className = 'callout'; c.el.innerHTML = c.html; $('#labels').appendChild(c.el);
  c.g = document.createElementNS(svgNS, 'g'); $('#lines').appendChild(c.g);
  c.line = document.createElementNS(svgNS, 'path'); c.line.setAttribute('fill', 'none'); c.line.setAttribute('stroke', 'rgba(242,234,221,.7)'); c.line.setAttribute('stroke-width', '1'); c.g.appendChild(c.line);
  c.dot = document.createElementNS(svgNS, 'circle'); c.dot.setAttribute('r', '3.5'); c.dot.setAttribute('fill', '#cda56b'); c.g.appendChild(c.dot);
}
const v3 = new THREE.Vector3();
function project(p) { v3.set(p[0], p[1], p[2]).applyMatrix4(hero.matrixWorld).project(camera); return [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight]; }
function drawCallouts(q, room) {
  for (const c of CALL) {
    const o = smooth(clamp(1 - Math.abs(q - CUES[c.cue].at) / 0.09)) * (room < 0.02 ? 1 : 0);
    c.el.style.opacity = o.toFixed(3); c.g.style.opacity = o.toFixed(3);
    if (o < 0.01) continue;
    const A = project(c.a), r = c.el.getBoundingClientRect();
    if (c.kind === 'dim') {
      const B = project(c.b), dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len * 7, ny = dx / len * 7;
      c.line.setAttribute('d', `M${A[0] + nx} ${A[1] + ny}L${A[0] - nx} ${A[1] - ny}M${A[0]} ${A[1]}L${B[0]} ${B[1]}M${B[0] + nx} ${B[1] + ny}L${B[0] - nx} ${B[1] - ny}`);
      c.dot.setAttribute('r', '0');
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, vertical = Math.abs(dy) > Math.abs(dx);
      const lx = vertical ? (SIDE > 0 ? mx + 14 : mx - 14 - r.width) : mx - r.width / 2;
      c.el.style.transform = `translate(${lx.toFixed(1)}px, ${(vertical ? my - r.height / 2 : my - r.height - 12).toFixed(1)}px)`;
    } else {
      const gap = mobile() ? 70 : 150, ly = A[1] + c.dy;
      const x0 = clamp(SIDE > 0 ? A[0] - gap - r.width : A[0] + gap, 12, innerWidth - r.width - 12);
      c.el.style.transform = `translate(${x0.toFixed(1)}px, ${(ly - r.height / 2).toFixed(1)}px)`;
      const ex = SIDE > 0 ? x0 + r.width : x0;
      c.line.setAttribute('d', `M${ex} ${ly}L${ex + (A[0] - ex) * 0.6} ${ly}L${A[0]} ${A[1]}`);
      c.dot.setAttribute('cx', A[0]); c.dot.setAttribute('cy', A[1]); c.dot.setAttribute('r', '3.5');
    }
  }
}

// ---------------------------------------------------------------- product choice
const params = new URLSearchParams(location.search);
const byRef = (ref) => { ref = (ref || '').trim(); return ref ? ITEMS.find((it) => it.r === ref) || ITEMS.find((it) => it.r.startsWith(ref + ' ')) || ITEMS.find((it) => it.r.includes(ref)) : null; };
// a different room and model at each visit (Raphael 13/12/2026: "changer les images de fonds et les 3D a chaque passage [...] pour
// ne pas voir toujours la meme chose"), unless the link asks for one (?room=, ?m=, ?ref=): the next one of a shuffled cycle kept in
// this browser, never the same twice in a row
function rotatePick(key, list) {
  list = (list || []).filter(Boolean); if (list.length < 2) return list[0];
  let st = {}; try { st = JSON.parse(localStorage.getItem(key) || '{}'); } catch (er) { st = {}; }
  const mix = () => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let o = Array.isArray(st.o) && st.o.length === list.length && list.every((x) => st.o.includes(x)) ? st.o : null, k = o ? (st.k || 0) + 1 : 0;
  if (!o || k >= o.length) { o = mix(); if (o[0] === st.last) o.push(o.shift()); k = 0; }
  try { localStorage.setItem(key, JSON.stringify({ o, k, last: o[k] })); } catch (er) { /* no storage: random each time */ }
  return o[k];
}
let cur = BYID[params.get('m')] || byRef(params.get('ref')) || (params.has('m') || params.has('ref') ? null : BYID[rotatePick('kir-rot-model', E.quick.map((q) => q.id).filter((id) => BYID[id] && E.alb[id] !== undefined))]) || BYID[E.start] || BYID[E.story];   // ?m=<image id> or ?ref=108, else data/experience.json
let walls = 3;
const swatchHTML = () => E.quick.map((m) => `<button type="button" class="sw" data-id="${m.id}" aria-pressed="${m.id === cur.id}" style="--c:${m.c}"><i></i>${m.n}</button>`).join('');
$('#asmSwatches').innerHTML = swatchHTML();
$('#dots').innerHTML = E.quick.map((m) => `<button type="button" class="dot" data-id="${m.id}" aria-pressed="${m.id === cur.id}" style="--c:${m.c}" title="${m.n}" aria-label="${m.n}"><span>${m.n}</span></button>`).join('');
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (b && BYID[b.dataset.id]) { if (ED.open) edApply(BYID[b.dataset.id]); else choose(BYID[b.dataset.id]); if (b.classList.contains('pick')) closeSheet(); }
});
for (const b of document.querySelectorAll('[data-walls]')) b.addEventListener('click', () => {
  walls = +b.dataset.walls;
  for (const x of document.querySelectorAll('[data-walls]')) x.setAttribute('aria-pressed', String(x === b));
  applyLayout();
});
const priceText = (it) => (it.p != null ? fmt(it.p) + ' ₪' : T.onRequest);
function applyLayout() {
  if (!SR) return;
  layout(cur, walls);
  const has = [0, 0, 0, 0], cols = [0, 0, 0, 0];
  SR.walls.forEach((wl, i) => { const p = lay.per[i]; cols[i] = p.cols; has[i] = p.cols > 0 ? 1 : 0; RU.uPc.value[i].set(lay.SW, lay.SL, lay.R, p.off); });
  RU.uHas.value.set(...has); RU.uCols.value.set(...cols); RU.uR.value = lay.R;
  lastCount = -1;
}
let threeId = E.alb[cur.id] !== undefined ? cur.id : E.story;
async function choose(it) {
  cur = it;
  for (const b of document.querySelectorAll('.sw, .dot, .pick')) b.setAttribute('aria-pressed', String(b.dataset.id === it.id));
  $('#curImg').src = it.th; $('#curName').textContent = it.n; $('#curPrice').textContent = priceText(it);
  $('#siteLink').href = it.u;
  applyLayout(); updateLinks();
  const face = await faceOf(it.id);
  if (cur !== it) return;
  RU.uFace.value = face;
  if (E.alb[it.id] !== undefined && threeId !== it.id) {
    threeId = it.id;
    const alb = await albedoOf(it.id);
    if (threeId !== it.id) return;
    faceMat.map = alb; faceMat.color.set(E.plain[it.id] || 0xffffff); faceMat.roughness = E.plain[it.id] ? 0.6 : 0.52; faceMat.needsUpdate = true;
    storyLook(it.id);
  }
  // a choice is not remembered: once the visitor picks something else, a refresh starts again from the default model
  if (params.get('m') !== it.id && (params.has('m') || params.has('ref')) && history.replaceState) { params.delete('m'); params.delete('ref'); const q = params.toString(); history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); }
  tap(0.4);
}
// the 3D story follows the slat shown in 3D: its reference, colour and price in the hero, and a brighter studio for a dark slat
const eye = $('#heroEye'), eyeParts = eye ? eye.textContent.split(' · ') : [];
function storyLook(id) {
  const q = E.quick.find((m) => m.id === id), it = BYID[id];
  if (!q) return;
  if (eye && eyeParts.length === 3 && it) eye.textContent = [eyeParts[0], String(it.r).split(' ')[0], q.n].join(' · ');
  if (it && it.p != null) $('#heroPrice').textContent = fmt(it.p) + ' ₪';
  const h = parseInt(q.c.slice(1), 16), lum = (0.299 * (h >> 16) + 0.587 * ((h >> 8) & 255) + 0.114 * (h & 255)) / 255;
  const dark = lum < 0.3;
  paintBg(THEME === 'light' ? lum > 0.72 : dark);
  key.intensity = dark ? 3.4 : 2.7; rim.intensity = dark ? 2.6 : 0.85; scene.environmentIntensity = dark ? 1.6 : 0.9;
  faceMat.clearcoat = dark ? 0.45 : 0.22;
}
function updateLinks() {
  const href = 'https://wa.me/' + E.wa + '?text=' + encodeURIComponent(fill(T.msg, { n: cur.n, r: cur.r }));
  $('#waCta').href = href; $('#waTop').href = href;
}
// picker sheet: every wall product that has a true-scale face
const sheet = $('#sheet');
let tab = cur.c;
function renderTabs() {
  const pid = ED.open ? edPressedId() : cur.id;
  // first tab: my materials (★), with the count; every model has its ☆ to keep it there
  const mine = matItems();
  $('#tabs').innerHTML = `<button type="button" data-tab="mine" aria-pressed="${tab === 'mine'}">★ ${T.matMine} ${mine.length ? '(' + fmt(mine.length) + ')' : ''}</button>` + E.cats.map((c) => `<button type="button" data-tab="${c.c}" aria-pressed="${c.c === tab}">${c.n}</button>`).join('');
  const q = CF.q.trim().toLowerCase();
  const base = (tab === 'mine' ? mine : ITEMS.filter((it) => it.c === tab)).filter((it) => !q || (it.r + ' ' + it.n).toLowerCase().includes(q));
  const F = catFacets(base, CF), list = F.list, rows = catRows(F, CF, 'cat-chip'), on = !!(CF.z || CF.c || q);
  $('#catZ').innerHTML = rows.z; $('#catC').innerHTML = rows.c;
  $('#catN').innerHTML = fill(T.catCount, { n: fmt(list.length) }) + (on ? ` · <button type="button" class="cat-chip" data-cat-reset>${T.catReset}</button>` : '');
  $('#grid').innerHTML = list.map((it) => `<div class="pickw"><button type="button" class="pick" data-id="${it.id}" aria-pressed="${it.id === pid}"><img src="${it.th}" alt="" loading="lazy" width="130" height="163"><b>${it.n}</b><small>${priceText(it)} <i>· ${szLabel(it)}</i></small></button>${peekBtn(it.id)}${starBtn(it.id)}</div>`).join('') +
    (list.length ? '' : tab === 'mine' && !mine.length ? '' : `<div class="cat-empty"><span>${T.catNone}</span>${on ? `<button type="button" class="chip plain" data-cat-reset>${T.catReset}</button>` : ''}</div>`) +
    (tab !== 'mine' ? '' : mine.length ? `<p class="mat-note"><button type="button" class="chip plain" data-mat-clear>${T.matClear}</button></p>` : `<p class="mat-note">${T.matEmpty}</p>`);
}
// the filters of the catalogue: kept while the page is open, a kind change keeps the size / colour when that kind has it
const CF = { z: '', c: '', q: '' };
$('#catQ').addEventListener('input', (e) => { CF.q = e.target.value; renderTabs(); });
$('#catF').addEventListener('click', (e) => {
  const z = e.target.closest('[data-fz]'), c = e.target.closest('[data-fc]');
  if (z) { CF.z = z.dataset.fz === CF.z ? '' : z.dataset.fz; }
  else if (c) { CF.c = c.dataset.fc === CF.c ? '' : c.dataset.fc; }
  else if (e.target.closest('[data-cat-reset]')) { CF.z = CF.c = CF.q = ''; $('#catQ').value = ''; }
  else return;
  renderTabs(); $('#grid').scrollTop = 0;
});
$('#grid').addEventListener('click', (e) => { if (e.target.closest('[data-cat-reset]')) { CF.z = CF.c = CF.q = ''; $('#catQ').value = ''; renderTabs(); } });
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; renderTabs(); $('#grid').scrollTop = 0; } });
let lastFocus = null;
function openSheet() { lastFocus = document.activeElement; tab = (ED.open && edPressedItem() || cur).c; renderTabs(); sheet.hidden = false; $('#sheetClose').focus(); }
function closeSheet() { sheet.hidden = true; if (lastFocus) lastFocus.focus(); }
$('#cur').addEventListener('click', openSheet); $('#moreBtn').addEventListener('click', openSheet);
$('#sheetClose').addEventListener('click', closeSheet);
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
addEventListener('keydown', (e) => { if (e.key !== 'Escape' || CP.open) return; if (ED.cut >= 0) { cutEnd(); return; } if (!sheet.hidden) closeSheet(); else if (ED.open) edClose(); });

// ---------------------------------------------------------------- wall by wall: each wall of the photo is a tap target with its own product
// A room = photo + wall mask (one channel per wall, RGBA) + clean wall light + per wall a quad (floor start, floor end, top end, top start)
// in photo pixels and its real size in metres. The quad gives a homography, so any product is tiled at true scale in perspective.
function homFwd(q) {   // unit square (s along the wall, t up) -> quad (floor start, floor end, top end, top start), row-major
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, d, e, g = 0, h = 0;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) { a = x1 - x0; b = x3 - x0; d = y1 - y0; e = y3 - y0; }
  else {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den; h = (dx1 * dy3 - dx3 * dy1) / den;
    a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; d = y1 - y0 + g * y1; e = y3 - y0 + h * y3;
  }
  return [a, b, x0, d, e, y0, g, h, 1];
}
const homInv = (q) => new THREE.Matrix3().set(...homFwd(q)).invert();   // photo px -> (s, t)
function aspectOf(q, fpx, W, H) {   // width / height of the real rectangle behind a quad, for a camera of focal fpx (Zhang)
  const M = homFwd(q), k = (x, y, z) => Math.hypot((x - W / 2 * z) / fpx, (y - H / 2 * z) / fpx, z);
  return k(M[0], M[3], M[6]) / k(M[1], M[4], M[7]);
}
function maskSmall(src) {   // small top-down RGBA copy of a wall mask (image, or raw {data, width, height})
  const w = 480, h = Math.max(1, Math.round(480 * src.height / src.width));
  let d;
  if (src.data) {
    d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = Math.min(src.width - 1, Math.floor((x + 0.5) / w * src.width)), sy = Math.min(src.height - 1, Math.floor((y + 0.5) / h * src.height)), o = (sy * src.width + sx) * 4, t = (y * w + x) * 4; for (let c = 0; c < 4; c++) d[t + c] = src.data[o + c]; }
  } else {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, w, h); d = g.getImageData(0, 0, w, h).data;
  }
  return { w, h, d };
}
function anchorsOf(mk, n) {   // one label anchor per wall: the inner wall point closest to the (raised) centroid
  const { w, h, d } = mk, r = 5, out = [];
  for (let i = 0; i < n; i++) {
    const S = new Float32Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += d[(y * w + x) * 4 + i] > 127 ? 1 : 0; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; } }
    const full = (2 * r + 1) ** 2 * 0.97, pts = []; let sx = 0, sy = 0;
    for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) {
      const s = S[(y + r + 1) * (w + 1) + x + r + 1] - S[(y - r) * (w + 1) + x + r + 1] - S[(y + r + 1) * (w + 1) + x - r] + S[(y - r) * (w + 1) + x - r];
      if (s >= full) { pts.push(x, y); sx += x; sy += y; }
    }
    if (!pts.length) { out.push(null); continue; }
    const cx = sx / (pts.length / 2), cy = sy / (pts.length / 2) * 0.85; let bi = 0, bd = Infinity;
    for (let j = 0; j < pts.length; j += 2) { const dd = (pts[j] - cx) ** 2 + (pts[j + 1] - cy) ** 2; if (dd < bd) { bd = dd; bi = j; } }
    out.push([(pts[bi] + 0.5) / w, (pts[bi + 1] + 0.5) / h]);
  }
  return out;
}
function makeRoom(o) {
  const mk = o.mk || maskSmall(o.mask.image), an = anchorsOf(mk, o.walls.length);
  o.walls.forEach((wl, i) => { wl.Hinv = homInv(wl.q); wl.item = wl.item || null; wl.anchor = an[i] ? [an[i][0] * o.W, an[i][1] * o.H] : null; if (wl.ord == null) wl.ord = i; });
  o.mk = mk;
  if (o.floor) {   // the floor: one more target, its quad maps (s across the room, t away from the camera) to w x d metres
    const fl = o.floor, fk = fl.mk || maskSmall(fl.mask.image), fa = anchorsOf(fk, 1)[0];
    Object.assign(fl, { mk: fk, Hinv: homInv(fl.q), item: fl.item || null, name: T.edFloor, anchor: fa ? [fa[0] * o.W, fa[1] * o.H] : null });
  }
  return o;
}
// demo mode: ?demo=1 keeps the showroom mode on this device (localStorage 'hipui-demo'), ?demo=0 leaves it.
// data/experience.json > features lists what the public site shows; demo mode shows everything. HTML can use data-feature="name".
const DEMO = (() => {
  const d = new URLSearchParams(location.search).get('demo');
  try { if (d === '1') localStorage.setItem('hipui-demo', '1'); else if (d === '0') localStorage.removeItem('hipui-demo'); return localStorage.getItem('hipui-demo') === '1'; } catch (e) { return d === '1'; }
})();
const feat = (k) => DEMO || !!(E.features && E.features[k]);
for (const el of document.querySelectorAll('[data-feature]')) el.hidden = !feat(el.dataset.feature);
if (DEMO) document.documentElement.classList.add('demo');
// test floors (data/experience.json > floorKit, Raphael 8/12/2026): parquet in four patterns with a tint laid over the wood,
// marble tiles with a grout colour. A floor set up in the studio is { fk: 'wood', pat, size, tint, dir } or
// { fk: 'tile', m, size, grout, stag, dir } (size = index in the sizes of the pattern / of the tiles, dir = turned 90 degrees).
const FK = feat('floor') && E.floorKit && E.floorKit.wood && E.floorKit.tile ? E.floorKit : null;
const FPAT = {}, FTINT = {}, FMARB = {}, FGROUT = {}, PMODE = { straight: 0, herring: 1, chevron: 2, double: 3 };
if (FK) { for (const x of FK.wood.pats) FPAT[x.id] = x; for (const x of FK.wood.tints) FTINT[x.id] = x; for (const x of FK.tile.marbles) FMARB[x.id] = x; for (const x of FK.tile.grouts) FGROUT[x.id] = x; }
const flDef = (k) => (k === 'tile' ? { fk: 'tile', m: FK.tile.marbles[0].id, size: 1, grout: FK.tile.grouts[0].id, stag: 0, dir: 0 } : { fk: 'wood', pat: 'straight', size: 1, tint: FK.wood.tints[0].id, dir: 0 });
const flOk = (c) => !!(FK && c && (c.fk === 'tile' ? FMARB[c.m] && FGROUT[c.grout] : c.fk === 'wood' && FPAT[c.pat] && FTINT[c.tint]));
const flSizes = (c) => (c.fk === 'tile' ? FK.tile.sizes : FPAT[c.pat].sizes);
const flSize = (c) => { const l = flSizes(c); return l[Math.max(0, Math.min(l.length - 1, c.size | 0))]; };
const flWaste = (c) => (c.fk === 'tile' ? FK.tile.waste : FPAT[c.pat].waste) || 0;
const flKey = (c) => (!c ? '' : (c.fk === 'tile' ? ['t', c.m, c.size, c.grout, c.stag ? 1 : 0, c.dir ? 1 : 0] : ['w', c.pat, c.size, c.tint, c.dir ? 1 : 0]).join(':'));
const flColor = (c) => (c.fk === 'tile' ? FMARB[c.m].base : FTINT[c.tint].c || '#c39a6b');
const flSwatch = (c) => (c.fk === 'tile' ? `background:linear-gradient(135deg,${FMARB[c.m].base} 0 40%,${FMARB[c.m].vein} 47%,${FMARB[c.m].base} 55%)` : '--c:' + flColor(c));
function flName(c) {
  const z = flSize(c), sz = fmt(z[0], 0) + '×' + fmt(z[1], 0) + ' ' + T.cpCm;
  return c.fk === 'tile' ? [FMARB[c.m].n, sz, T.flGrout + ' ' + FGROUT[c.grout].n].join(' · ') : [FPAT[c.pat].n, FTINT[c.tint].n, sz].join(' · ');
}
const lin3 = (hex) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };   // sRGB colour -> linear
const FL = 9;   // selection index of the floor (walls are 0..3)
const wallNames = (n) => (n === 1 ? [T.wallBack] : n === 2 ? [T.wallLeft, T.wallRight] : n === 3 ? [T.wallLeft, T.wallBack, T.wallRight] : [...Array(n)].map((_, i) => fill(T.wallN, { n: i + 1 })));
// real rooms prepared offline with the same detector (assets/exp/rooms/<id>/): photo.jpg, mask.png (walls in R, G, B), light.png, room.json
async function preparedRoom(id) {
  const base = E.assets + 'rooms/' + id + '/';
  const [meta, photo, mask, clean] = await Promise.all([fetch(base + 'room.json').then((r) => r.json()), load(base + 'photo.jpg'), load(base + 'mask.png', false), load(base + 'light.png')]);
  for (const t of [photo, mask, clean]) { t.anisotropy = 1; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  const names = wallNames(meta.walls.length);
  let floor = null;   // floor-mask.png (R) + floor-light.png + room.json > floor, only when the floor feature is on
  if (meta.floor && feat('floor')) {
    try {
      const [fm, fc] = await Promise.all([load(base + 'floor-mask.png', false), load(base + 'floor-light.png')]);
      for (const t of [fm, fc]) { t.anisotropy = 1; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
      floor = { q: meta.floor.q, w: meta.floor.w, d: meta.floor.d, mask: fm, clean: fc, ref: new THREE.Vector3(...meta.floor.ref) };
    } catch (e) { floor = null; }
  }
  return makeRoom({ id, photo, mask, clean, ref: new THREE.Vector3(...meta.ref), W: meta.W, H: meta.H, fpx: meta.fpx, walls: meta.walls.map((w, i) => ({ name: names[i], w: w.w, h: w.h, q: w.q })), floor });
}
// a visitor's photo: analysed in the browser by experience-detect.js
function flipRows(src, w, h) { const out = new Uint8Array(w * h * 4), row = w * 4; for (let y = 0; y < h; y++) out.set(src.subarray((h - 1 - y) * row, (h - y) * row), y * row); return out; }
function dataTex(data, w, h, srgb) {
  const t = new THREE.DataTexture(flipRows(data, w, h), w, h, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function photoRoom(img, r) {
  const sc = Math.min(1, 2048 / Math.max(r.W, r.H)), cv = document.createElement('canvas');
  cv.width = Math.round(r.W * sc); cv.height = Math.round(r.H * sc); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  const photo = new THREE.CanvasTexture(cv); photo.colorSpace = THREE.SRGBColorSpace; photo.generateMipmaps = false; photo.minFilter = THREE.LinearFilter;
  const names = wallNames(r.walls.length);
  return makeRoom({
    id: 'mine', photo, mask: dataTex(r.mask, r.MW, r.MH, false), clean: dataTex(r.light, r.AW, r.AH, true), ref: new THREE.Vector3(...r.ref), W: r.W, H: r.H, fpx: r.fpx,
    mk: maskSmall({ data: r.mask, width: r.MW, height: r.MH }), thumb: cv.toDataURL('image/jpeg', 0.6), src: img,
    walls: r.walls.map((w, i) => ({ name: names[i], w: w.w, h: w.h, q: w.q })),
    floor: r.floor && feat('floor') ? { q: r.floor.q, w: r.floor.w, d: r.floor.d, mask: dataTex(r.floorMask, r.MW, r.MH, false), clean: dataTex(r.floorLight, r.AW, r.AH, true), ref: new THREE.Vector3(...r.floorRef), mk: maskSmall({ data: r.floorMask, width: r.MW, height: r.MH }) } : null
  });
}

const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;
const gold = new THREE.Color('#cda56b');
const EditShader = {
  uniforms: {
    uPhoto: { value: null }, uMask: { value: null }, uClean: { value: null }, uAmb: { value: null },
    uF0: { value: blank }, uF1: { value: blank }, uF2: { value: blank }, uF3: { value: blank },
    uWin: { value: new THREE.Vector4(0, 0, 1, 1) }, uRef: { value: new THREE.Vector3(1, 1, 1) }, uImg: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2(0.001, 0.001) },
    uH: { value: [0, 1, 2, 3].map(() => new THREE.Matrix3()) }, uSz: { value: [0, 1, 2, 3].map(() => new THREE.Vector2(1, 1)) }, uPc: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0.2, 2.9, 1, 0)) },
    uHas: { value: new THREE.Vector4() }, uComp: { value: new THREE.Vector4() }, uReal: { value: new THREE.Vector4(0.6, 0.6, 0.6, 0.6) }, uSel: { value: new THREE.Vector4() }, uN: { value: 3 }, uTime: { value: 0 }, uScan: { value: -1 }, uFocus: { value: 0 },
    uGold: { value: new THREE.Vector3(gold.r, gold.g, gold.b) },
    // floor: mask (R), its own light, homography photo px -> (s, t), size in metres, plank texture, planks (width, length, stagger, direction)
    uFOn: { value: 0 }, uFHas: { value: 0 }, uFSel: { value: 0 }, uFM: { value: blank }, uFL: { value: blank }, uFT: { value: blank },
    uFH: { value: new THREE.Matrix3() }, uFSz: { value: new THREE.Vector2(1, 1) }, uFRef: { value: new THREE.Vector3(1, 1, 1) },
    uFP: { value: new THREE.Vector4(0.19, 1.5, -1, 0) }, uFTs: { value: new THREE.Vector2(0.6, 2.4) },
    uFK: { value: new THREE.Vector4() }, uFTint: { value: new THREE.Vector3(1, 1, 1) }, uFAvg: { value: new THREE.Vector3(1, 1, 1) }, uFGr: { value: new THREE.Vector3(0.7, 0.7, 0.7) },
    // presentation: per-wall reveal (slats appear one by one), before/after split (screen x, 2 = off), light mood (0 day, 1 evening, 2 bright)
    uRev: { value: new THREE.Vector4(1, 1, 1, 1) }, uSplit: { value: 2 }, uMood: { value: 0 }, uBg: { value: BGC.clone() }
  },
  vertexShader: VS,
  fragmentShader: `
    uniform sampler2D uPhoto, uMask, uClean, uAmb, uF0, uF1, uF2, uF3, uFM, uFL, uFT;
    uniform vec4 uWin, uHas, uComp, uReal, uSel, uFP, uFK; uniform vec3 uRef, uGold, uFRef, uFTint, uFAvg, uFGr; uniform vec2 uImg, uPx, uFSz, uFTs;
    uniform mat3 uH[4], uFH; uniform vec2 uSz[4]; uniform vec4 uPc[4];
    uniform float uN, uTime, uScan, uFocus, uFOn, uFHas, uFSel, uSplit, uMood;
    uniform vec4 uRev; uniform vec3 uBg;
    varying vec2 vUv;
    float hash(float n){ return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
    float fmAt(vec2 p){ return texture2D(uFM, p).r * uFOn; }
    // floor in perspective, metres on the floor plane. uFK.x = pattern: 0 straight planks, 1 herringbone, 2 chevron, 3 double
    // herringbone, 4 tiles. Wood: one random window of the wood texture per plank, a tint laid over the wood (uFK.y), joints.
    // Tiles: one random window of the marble per tile, turned half the time, grout lines of width uFK.z in the grout colour.
    vec3 woodAt(vec2 tl, vec2 gx, vec2 gy, float id){
      vec2 off = vec2(hash(id * 3.7 + 1.0), hash(id * 9.3 + 2.0)) * uFTs;
      vec3 tex = textureGrad(uFT, (tl + off) / uFTs, gx / uFTs, gy / uFTs).rgb;
      float v = hash(id * 2.3 + 7.0) - 0.5;
      tex *= (1.0 + v * 0.18) * vec3(1.0 + v * 0.05, 1.0, 1.0 - v * 0.06);
      if (uFK.y > 0.5) tex = uFTint * mix(vec3(1.0), tex / max(uFAvg, vec3(0.01)), 0.85);
      return tex;
    }
    // a thin dark line on each side of a plank, faded with distance instead of shimmering (dx across, dy along, f = pixel size)
    vec3 joints(vec3 c, float dx, float dy, float f){
      float jx = (1.0 - smoothstep(0.0009, 0.0009 + f, dx)) * clamp(0.003 / f, 0.0, 1.0);
      float jy = (1.0 - smoothstep(0.0007, 0.0007 + f, dy)) * clamp(0.0025 / f, 0.0, 1.0);
      float bev = (1.0 - smoothstep(0.0, 0.004 + f, min(dx, dy))) * 0.08;
      return c * (1.0 - bev) * (1.0 - 0.55 * max(jx, jy));
    }
    vec3 floorCol(vec2 P){
      vec3 q = uFH * vec3(P, 1.0); vec2 uv = q.xy / q.z * uFSz;
      vec2 a = uFP.w > 0.5 ? uv.yx : uv;   // a.x across, a.y along (default: away from the camera)
      vec2 dx = dFdx(a), dy = dFdy(a); float f = max(max(abs(dx.x), abs(dx.y)), max(abs(dy.x), abs(dy.y))) + 1e-5;
      float pw = uFP.x, pl = uFP.y, mode = uFK.x;
      if (mode > 3.5) {   // tiles: rows of uFP.x x uFP.y, every other row shifted by uFP.z of a tile
        float row = floor(a.y / pl), xs = a.x + fract(row * uFP.z) * pw, col = floor(xs / pw), id = hash(row * 91.3 + col * 17.7 + 0.3);
        vec2 loc = vec2(xs - col * pw, a.y - row * pl);
        vec2 tl = hash(id * 4.1 + 0.7) > 0.5 ? vec2(pw, pl) - loc : loc;
        vec2 off = vec2(hash(id * 3.7 + 1.0), hash(id * 9.3 + 2.0)) * uFTs;
        vec3 tex = textureGrad(uFT, (tl + off) / uFTs, dx / uFTs, dy / uFTs).rgb * (1.0 + (hash(id * 2.3 + 7.0) - 0.5) * 0.05);
        float d = min(min(loc.x, pw - loc.x), min(loc.y, pl - loc.y)), g = uFK.z * 0.5;
        float gm = (1.0 - smoothstep(g, g + f, d)) * clamp(uFK.z * 2.5 / f, 0.35, 1.0);
        float lip = (1.0 - smoothstep(g, g + 0.003 + f, d)) * 0.1;
        return mix(tex * (1.0 - lip), uFGr, gm);
      }
      if (mode > 2.5 || (mode > 0.5 && mode < 1.5)) {   // herringbone (n:1 planks, n = length / width), double: two planks side by side
        float dbl = mode > 2.5 ? 2.0 : 1.0, uw = pw * dbl, n = max(2.0, floor(pl / uw + 0.5));
        const float R = 0.70710678;
        vec2 p = vec2(a.x + a.y, a.y - a.x) * R / uw, rx = vec2(dx.x + dx.y, dx.y - dx.x) * R, ry = vec2(dy.x + dy.y, dy.y - dy.x) * R;
        vec2 c = floor(p); float m = floor((c.x - c.y + n) / (2.0 * n));
        vec2 qq = p - vec2(m * n, -m * n), cq = c - vec2(m * n, -m * n);
        bool hz = cq.x - cq.y >= 0.0; float k = hz ? cq.y : cq.x;
        float al = hz ? qq.x - k : qq.y - k - 1.0, ac = hz ? qq.y - k : qq.x - k;
        float sub = floor(ac * dbl); ac = ac * dbl - sub;
        float id = hash(m * 57.31 + k * 13.17 + (hz ? 0.0 : 0.5) + sub * 0.25);
        vec2 tl = vec2(ac * pw, al * uw), gx = hz ? rx.yx : rx, gy = hz ? ry.yx : ry;
        float L = n * uw;
        return joints(woodAt(tl, gx, gy, id), min(tl.x, pw - tl.x), min(tl.y, L - tl.y), f);
      }
      if (mode > 1.5) {   // chevron (point de Hongrie): columns of planks at 45 degrees, ends cut along the column line
        const float R = 0.70710678;
        float cw = pl * R, col = floor(a.x / cw), lx = a.x - col * cw, odd = mod(col, 2.0), sg = odd < 0.5 ? 1.0 : -1.0;
        float t = odd < 0.5 ? lx : cw - lx, v = (a.y + t) * R, sI = floor(v / pw), ac = v - sI * pw, al = (t - a.y) * R;
        float id = hash(col * 31.7 + sI * 7.13 + 0.9);
        vec2 gx = vec2(dx.y + sg * dx.x, sg * dx.x - dx.y) * R, gy = vec2(dy.y + sg * dy.x, sg * dy.x - dy.y) * R;
        return joints(woodAt(vec2(ac, al), gx, gy, id), min(ac, pw - ac), min(lx, cw - lx), f);
      }
      // straight planks: rows across, staggered ends (uFP.z: share of a plank, < 0 random), half of them turned
      float row = floor(a.x / pw);
      float sh = uFP.z < 0.0 ? hash(row * 7.31 + 2.0) * pl : fract(row * uFP.z) * pl;
      float al = a.y + sh, k = floor(al / pl), id = hash(row * 131.7 + k * 17.31 + 0.5);
      vec2 loc = vec2(a.x - row * pw, al - k * pl);
      float fl = step(0.5, hash(id * 5.1 + 0.3));
      vec2 tl = vec2(loc.x, mix(loc.y, pl - loc.y, fl));
      return joints(woodAt(tl, dx, dy, id), min(loc.x, pw - loc.x), min(loc.y, pl - loc.y), f);
    }
    vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    vec4 maskAt(vec2 p){ return texture2D(uMask, p) * vec4(1.0, step(1.5, uN), step(2.5, uN), step(3.5, uN)); }
    // the photo's own light on the new finish (Raphael 13/12/2026: "trop 3D, pas assez realiste"): the smooth light map gives the
    // broad light; the ratio photo / smooth light adds what makes it a photo (shadows of the furniture, darker corners, light
    // falling off, the camera's grain), as much as the wall allows (uReal: strong on a plain wall, weak on a textured one)
    vec3 lit(vec3 tex, vec3 photo, vec2 puv, float real){
      vec3 cl = texture2D(uClean, puv).rgb;
      float lp = dot(photo, vec3(0.2126, 0.7152, 0.0722)), lc = dot(cl, vec3(0.2126, 0.7152, 0.0722)) + 0.002;
      float det = pow(clamp(lp / lc, 0.45, 1.45), real);
      return tex * cl / uRef * det;
    }
    void main(){
      vec2 puv = uWin.xy + vUv * uWin.zw;
      if (puv.x < 0.0 || puv.x > 1.0 || puv.y < 0.0 || puv.y > 1.0) {   // beside the photo: a soft glow of its colours, fading into the page
        vec2 cp = clamp(puv, 0.0, 1.0); vec3 a = vec3(0.0);
        for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) a += texture2D(uAmb, clamp(cp + (vec2(float(i), float(j)) - 1.0) * 0.04, 0.0, 1.0)).rgb;
        float dd = length((puv - cp) * vec2(uImg.x / uImg.y, 1.0));
        gl_FragColor = vec4(toSRGB(mix(uBg, mix(uBg, a / 9.0, 0.4), exp(-dd * 3.0))), 1.0); return;
      }
      vec2 P = vec2(puv.x * uImg.x, (1.0 - puv.y) * uImg.y);
      vec3 photo = texture2D(uPhoto, puv).rgb, col = photo;
      vec4 m = maskAt(puv);
      float cov = max(max(m.r, m.g), max(m.b, m.a));
      int w = 0; float best = m.r;
      if (m.g > best) { w = 1; best = m.g; }
      if (m.b > best) { w = 2; best = m.b; }
      if (m.a > best) { w = 3; best = m.a; }
      mat3 H = uH[0]; vec2 sz = uSz[0]; vec4 pc = uPc[0]; float has = uHas.x, rev = uRev.x;
      if (w == 1) { H = uH[1]; sz = uSz[1]; pc = uPc[1]; has = uHas.y; rev = uRev.y; }
      else if (w == 2) { H = uH[2]; sz = uSz[2]; pc = uPc[2]; has = uHas.z; rev = uRev.z; }
      else if (w == 3) { H = uH[3]; sz = uSz[3]; pc = uPc[3]; has = uHas.w; rev = uRev.w; }
      bool before = vUv.x > uSplit;   // right of the compare line: the room as it is
      float cmp = uComp.x; if (w == 1) cmp = uComp.y; else if (w == 2) cmp = uComp.z; else if (w == 3) cmp = uComp.w;
      if (cov > 0.002 && cmp > 0.5 && !before) {   // free composition: the wall's own picture at real scale (metres), empty = the photo
        vec3 q = H * vec3(P, 1.0); vec2 st = (q.xy / q.z * sz) / max(sz, vec2(0.01));
        vec4 tx; if (w == 0) tx = texture2D(uF0, st, 0.6); else if (w == 1) tx = texture2D(uF1, st, 0.6); else if (w == 2) tx = texture2D(uF2, st, 0.6); else tx = texture2D(uF3, st, 0.6);
        float ins = step(0.0, st.x) * step(st.x, 1.0) * step(0.0, st.y) * step(st.y, 1.0);
        float rl = uReal.x; if (w == 1) rl = uReal.y; else if (w == 2) rl = uReal.z; else if (w == 3) rl = uReal.w;
        col = mix(photo, lit(tx.rgb, photo, puv, rl), cov * tx.a * ins);
      } else if (cov > 0.002 && has > 0.5 && !before) {
        vec3 q = H * vec3(P, 1.0); vec2 uv = q.xy / q.z * sz;
        float k = floor(uv.x / pc.x), s = fract(uv.x / pc.x);
        float row = clamp(floor(uv.y / pc.y), 0.0, pc.z - 1.0);
        float g = (pc.w + k) * pc.z + row, t = (uv.y - row * pc.y) / pc.y;
        if (hash(g + 3.7) > 0.5) t = 0.98 - t;
        if (pc.z < 1.5) t += (hash(g * 1.7 + 1.1) - 0.5) * 0.05;
        vec2 st = vec2(clamp(s, 0.004, 0.996), clamp(t, 0.002, 0.998));
        vec3 tex;
        // a little softer than the product photo (bias 0.6): the camera never sees edges as crisp as a studio shot, crisp edges read as 3D
        if (w == 0) tex = texture2D(uF0, st, 0.6).rgb; else if (w == 1) tex = texture2D(uF1, st, 0.6).rgb; else if (w == 2) tex = texture2D(uF2, st, 0.6).rgb; else tex = texture2D(uF3, st, 0.6).rgb;
        // a new finish goes up column by column, each one fading in with a short glow
        float pk = (k + 0.5) * pc.x / max(sz.x, 0.01), al = clamp((rev * 1.3 - pk) / 0.3, 0.0, 1.0);
        tex *= 1.0 + 0.5 * al * (1.0 - al);
        tex *= 1.0 + (hash(g * 3.13 + 0.7) - 0.5) * 0.07;   // no two boards quite alike, as on a real wall
        float rl = uReal.x; if (w == 1) rl = uReal.y; else if (w == 2) rl = uReal.z; else if (w == 3) rl = uReal.w;
        col = mix(photo, lit(tex, photo, puv, rl), cov * al);
      }
      float fm = fmAt(puv);
      if (fm > 0.002 && uFHas > 0.5 && !before) col = mix(col, floorCol(P) * texture2D(uFL, puv).rgb / uFRef, fm);
      // focus: what is not selected steps back, the selected walls breathe and get a gold edge traced from the mask
      vec4 ax = maskAt(puv + vec2(uPx.x, 0.0)) - maskAt(puv - vec2(uPx.x, 0.0)), ay = maskAt(puv + vec2(0.0, uPx.y)) - maskAt(puv - vec2(0.0, uPx.y));
      float fx = fmAt(puv + vec2(uPx.x, 0.0)) - fmAt(puv - vec2(uPx.x, 0.0)), fy = fmAt(puv + vec2(0.0, uPx.y)) - fmAt(puv - vec2(0.0, uPx.y));
      float sc = dot(m, uSel) + fm * uFSel, anySel = step(0.5, dot(uSel, vec4(1.0)) + uFSel) * uFocus;
      col *= mix(1.0, mix(0.58, 1.0, sc), anySel);
      col += uGold * 0.06 * sc * anySel * (0.55 + 0.45 * sin(uTime * 2.8));
      float es = length(vec2(dot(ax, uSel) + fx * uFSel, dot(ay, uSel) + fy * uFSel));
      col = mix(col, uGold * 1.2, smoothstep(0.15, 0.55, es) * anySel);
      // detection sweep when the editor opens: every wall edge lights up as the line passes
      float band = exp(-pow((puv.x - uScan) * 7.0, 2.0));
      float ea = max(max(max(length(vec2(ax.r, ay.r)), length(vec2(ax.g, ay.g))), max(length(vec2(ax.b, ay.b)), length(vec2(ax.a, ay.a)))), length(vec2(fx, fy)));
      col = mix(col, uGold * 1.3, smoothstep(0.15, 0.55, ea) * band);
      col += uGold * 0.16 * max(cov, fm) * band;
      // light mood: evening = warm and lower, lamps keep their glow; bright = a lifted, airy day
      if (uMood > 0.5 && uMood < 1.5) {
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec2 vq = vUv - 0.5;
        col = col * vec3(1.05, 0.9, 0.72) * (0.62 + 0.5 * smoothstep(0.35, 0.9, l)) * mix(1.0, 0.72, smoothstep(0.2, 0.75, length(vq * vec2(1.0, 1.3))));
      } else if (uMood > 1.5) {
        col = pow(col * 1.12 + 0.012, vec3(0.94)) * vec3(1.0, 1.0, 1.03);
      }
      // before / after line
      float lw = uPx.x * 1.2 / max(uWin.z, 1e-4), dl = abs(vUv.x - uSplit);
      if (uSplit < 1.5) col = mix(col, vec3(1.0), 1.0 - smoothstep(lw * 0.5, lw * 1.5, dl));
      gl_FragColor = vec4(toSRGB(col), 1.0);
    }`
};
const editPass = new ShaderPass(EditShader); editPass.enabled = false;
composer.insertPass(editPass, composer.passes.indexOf(grainPass));
const EU = editPass.uniforms;

const ED = { rev: [1, 1, 1, 1], split: 2, mood: 0, open: false, room: null, def: null, fix: -1, cut: -1, zoom: 1, zoomGoal: 1, rooms: {}, sel: new Set(), applied: false, dirty: false, c: [0, 0], sc: 1, win: new THREE.Vector4(), goal: new THREE.Vector4(), scan: 2, recent: MYSEL.slice(0, 4), dragging: false, boot: false, fk: 'wood', fc: {}, flTab: '' };
const edEl = $('#ed'), edStage = $('#edStage'), edPinsEl = $('#edPins'), edPanel = $('#edPanel');
// quantities: the wall's real width when the visitor typed it (wl.mw), else the width seen on the photo; the height is the
// room's height (typed or estimated, it also sets the drawing scale). Slats and panels stand up: one column per piece
// width, ceil(height / piece length) pieces per column, plus the cutting margin (data/experience.json > waste, % ).
const dimsOf = (wl) => ({ w: wl.mw || wl.w, h: wl.h, exact: !!(wl.mw && ED.room && ED.room.mh) });
const wasteOf = () => (ED.room && ED.room.waste != null ? ED.room.waste : (E.waste != null ? +E.waste : 5));
const piecesOf = (wl, it) => { const d = dimsOf(wl); return Math.ceil(Math.ceil(d.w / (it.w / 100) - 1e-6) * Math.max(1, Math.ceil(d.h / (it.h / 100) - 1e-6)) * (1 + wasteOf() / 100) - 1e-6); };
const tOf = (r, i) => (i === FL ? r.floor : r.walls[i]);   // a selection index -> wall or floor
const hasFloor = (r) => !!(r && r.floor && FK);
const wallSel = () => [...ED.sel].filter((i) => i !== FL);
if (DEMO) { const b = document.createElement('span'); b.textContent = T.edDemo; b.style.cssText = 'position:absolute;top:8px;inset-inline-end:10px;font:700 .62rem/1 system-ui;letter-spacing:.12em;text-transform:uppercase;padding:4px 7px;border-radius:99px;background:#cda56b;color:#100e0b;pointer-events:none;z-index:2'; edPanel.appendChild(b); }
// floor textures: tex is a file in assets/exp/floor/ (or a full URL later, for floors from the Sheet), repeated, with mipmaps
const floorTexCache = {}, floorTex = {};
const flTexKey = (c) => (c.fk === 'tile' ? 'm:' + c.m : 'wood');
function flTexOf(c) {   // wood: the wood picture and its mean colour (the tint replaces it); tiles: the marble drawn here
  const key = flTexKey(c);
  if (!floorTexCache[key]) floorTexCache[key] = (c.fk === 'tile' ? new Promise((res) => setTimeout(() => res(marbleTex(FMARB[c.m])), 40)) : load(/^(https?:)?\//.test(FK.wood.tex) ? FK.wood.tex : E.assets + 'floor/' + FK.wood.tex).then((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(16, maxAniso); t.needsUpdate = true;
    const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.drawImage(t.image, 0, 0, 8, 8);
    const d = x.getImageData(0, 0, 8, 8).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k] / 255 / 64;
    const avg = new THREE.Color().setRGB(m[0], m[1], m[2], THREE.SRGBColorSpace);
    return { t, avg: new THREE.Vector3(avg.r, avg.g, avg.b) };
  })).then((o) => (floorTex[key] = o));
  return floorTexCache[key];
}
// marble drawn in the browser (no picture to download): periodic value noise, so the slab repeats without a seam; long veins
// bent by the noise, thin secondary veins, a soft mottling. One canvas per marble, kept.
function marbleTex(m) {
  const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const x = cv.getContext('2d'), img = x.createImageData(N, N), d = img.data;
  let seed = 7; for (const ch of m.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const oct = (P) => { const v = new Float32Array(P * P); for (let i = 0; i < v.length; i++) v[i] = rnd(); return { P, v }; };
  const L1 = [2, 4, 8, 16, 32].map(oct), L2 = [3, 6, 12, 24, 48].map(oct);
  const noise = (o, u, v) => { const P = o.P, fx = u * P, fy = v * P, i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const i0 = ((i % P) + P) % P, j0 = ((j % P) + P) % P, i1 = (i0 + 1) % P, j1 = (j0 + 1) % P, a = o.v[j0 * P + i0], b = o.v[j0 * P + i1], c = o.v[j1 * P + i0], e = o.v[j1 * P + i1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + e) * sx * sy; };
  const fbm = (L, u, v) => { let s = 0, w = 0.5; for (const o of L) { s += w * noise(o, u, v); w *= 0.5; } return s / 0.97; };
  const base = new THREE.Color(m.base), vein = new THREE.Color(m.vein), bold = m.bold != null ? m.bold : 0.5, turb = m.turb != null ? m.turb : 2;
  const B = [base.r, base.g, base.b].map((c) => Math.pow(c, 1 / 2.2)), V = [vein.r, vein.g, vein.b].map((c) => Math.pow(c, 1 / 2.2));
  const TAU = Math.PI * 2;
  for (let y = 0; y < N; y++) for (let xx = 0; xx < N; xx++) {
    const u = xx / N, v = y / N, n1 = fbm(L1, u, v), n2 = fbm(L2, u, v);
    const ph = 1 - Math.abs(Math.sin(TAU * (u + v) + turb * 3 * (n1 - 0.5))), ph2 = 1 - Math.abs(Math.sin(TAU * (2 * u - v) + 5 * (n2 - 0.5)));
    const core = Math.pow(ph, 22 + 40 * (1 - bold)), halo = Math.pow(ph, 5) * 0.22 * bold, thin = Math.pow(ph2, 120) * (0.2 + 0.35 * bold);
    const t = Math.min(1, core * (0.55 + 0.45 * bold) + halo + thin), mot = 1 + (n2 - 0.5) * 0.16 + (n1 - 0.5) * 0.08;
    const o = (y * N + xx) * 4;
    for (let k = 0; k < 3; k++) d[o + k] = Math.max(0, Math.min(255, (B[k] * mot * (1 - t) + V[k] * t) * 255));
    d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(16, maxAniso); t.needsUpdate = true;
  return { t, avg: new THREE.Vector3(1, 1, 1) };
}
function edPressedItem() {
  const r = ED.room; if (!r || !ED.sel.size || ED.sel.has(FL)) return null;
  const ids = [...ED.sel].map((i) => (r.walls[i].item ? r.walls[i].item.id : ''));
  return ids.every((x) => x && x === ids[0]) ? BYID[ids[0]] : null;
}
function edPressedId() {
  if (ED.room && ED.sel.has(FL)) return ED.room.floor ? flKey(ED.room.floor.item) : '';
  const it = edPressedItem(); return it ? it.id : '';
}
// how much of the photo's own light each wall can pass to the new finish: on a plain painted wall the fine light (shadows, grain)
// is all light, so most of it is kept; on a wall that already has a texture (slats, bricks, wallpaper) the fine variations are
// the old texture, so little is kept. Measured once per room: spread of the photo's brightness around its blurred version, on
// the wall's pixels (480 px copy).
function wallReal(r) {
  if (r.real) return r.real;
  if (params.get('real') === '0') return (r.real = [0, 0, 0, 0]);   // ?real=0: the former flat light, to compare
  r.real = [0.6, 0.6, 0.6, 0.6];
  try {
    const mk = r.mk, img = r.src || r.photo && r.photo.image; if (!mk || !img) return r.real;
    const W = mk.w, H = mk.h, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, L = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) L[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) + 1;
    const B = new Float32Array(W * H), R = 6;   // box blur, radius 6 px (about 1/80 of the photo)
    const tmp = new Float32Array(W * H);
    for (let y = 0; y < H; y++) { let a = 0; for (let x = -R; x <= R; x++) a += L[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { tmp[y * W + x] = a / (2 * R + 1); a += L[y * W + Math.min(W - 1, x + R + 1)] - L[y * W + Math.max(0, x - R)]; } }
    for (let x = 0; x < W; x++) { let a = 0; for (let y = -R; y <= R; y++) a += tmp[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { B[y * W + x] = a / (2 * R + 1); a += tmp[Math.min(H - 1, y + R + 1) * W + x] - tmp[Math.max(0, y - R) * W + x]; } }
    r.walls.forEach((wl, k) => {
      if (k > 3) return; let n = 0, s2 = 0;
      for (let i = 0; i < W * H; i += 3) if (mk.d[i * 4 + k] > 220) { const v = Math.log(L[i] / B[i]); s2 += v * v; n++; }
      const sd = n > 50 ? Math.sqrt(s2 / n) : 0.1;
      r.real[k] = Math.max(0.15, Math.min(0.85, 0.85 - (sd - 0.035) * 6));   // plain ~0.03 -> 0.85, textured 0.12+ -> 0.3 or less
    });
  } catch (er) { /* default */ }
  return r.real;
}
function edUniforms() {
  const r = ED.room, order = r.walls.map((_, i) => i).sort((a, b) => r.walls[a].ord - r.walls[b].ord), offs = [];
  let off = 0;
  for (const i of order) { offs[i] = off; const it = r.walls[i].item; if (it) off += Math.ceil(r.walls[i].w / (it.w / 100) - 1e-6); }
  const has = [0, 0, 0, 0], sel = [0, 0, 0, 0], comp = [0, 0, 0, 0];
  r.walls.forEach((wl, i) => {
    const it = wl.item, SW = it ? it.w / 100 : 1, SLn = it ? it.h / 100 : 1;
    EU.uH.value[i].copy(wl.Hinv); EU.uSz.value[i].set(wl.w, wl.h);
    EU.uPc.value[i].set(SW, SLn, Math.max(1, Math.ceil(wl.h / SLn - 1e-6)), offs[i]);
    const tx = it && faceTex[it.id];
    EU['uF' + i].value = tx || blank; has[i] = tx ? 1 : 0; sel[i] = ED.sel.has(i) ? 1 : 0;
    if (wl.compOn && wl.compTex) { EU['uF' + i].value = wl.compTex; comp[i] = 1; has[i] = 0; }
  });
  EU.uComp.value.set(...comp); EU.uHas.value.set(...has); EU.uSel.value.set(...sel); EU.uN.value = r.walls.length;
  EU.uReal.value.set(...wallReal(r));
  const fl = hasFloor(r) ? r.floor : null, f = fl && flOk(fl.item) ? fl.item : null, ftx = f && floorTex[flTexKey(f)];
  EU.uFOn.value = fl ? 1 : 0; EU.uFHas.value = ftx ? 1 : 0; EU.uFSel.value = fl && ED.sel.has(FL) ? 1 : 0;
  if (fl) { EU.uFM.value = fl.mask; EU.uFL.value = fl.clean; EU.uFRef.value.copy(fl.ref); EU.uFH.value.copy(fl.Hinv); EU.uFSz.value.set(fl.w, fl.d); }
  if (ftx) {
    const z = flSize(f); EU.uFT.value = ftx.t;
    if (f.fk === 'tile') { EU.uFP.value.set(z[0] / 100, z[1] / 100, f.stag ? 0.5 : 0, f.dir ? 1 : 0); EU.uFTs.value.set(FK.tile.mt / 100, FK.tile.mt / 100); EU.uFK.value.set(4, 0, 0.0025, 0); EU.uFGr.value.copy(lin3(FGROUT[f.grout].c)); }
    else {
      const pt = FPAT[f.pat], tc = FTINT[f.tint].c;
      EU.uFP.value.set(z[0] / 100, z[1] / 100, pt.stag != null ? pt.stag : 0.5, f.dir ? 1 : 0); EU.uFTs.value.set(FK.wood.tw / 100, FK.wood.th / 100);
      EU.uFK.value.set(PMODE[f.pat] || 0, tc ? 1 : 0, 0, 0); if (tc) { EU.uFTint.value.copy(lin3(tc)); EU.uFAvg.value.copy(ftx.avg); }
    }
  }
  if (!r.amb && r.photo.image) r.amb = ambOf(r.photo.image, r.W, r.H);
  EU.uAmb.value = r.amb || r.photo; EU.uPhoto.value = r.photo; EU.uMask.value = r.mask; EU.uClean.value = r.clean; EU.uRef.value.copy(r.ref); EU.uImg.value.set(r.W, r.H);
}
const thumb = (it) => (it ? (it.fk ? ` style="${flSwatch(it)}"` : it.th ? ` style="--c:url('${it.th}')"` : ` style="--c:${it.c}"`) : '');   // a wall product shows its photo, a floor its colour
// a tiny, blurred copy of the photo: the glow beside it (downscaled in steps so it averages instead of aliasing)
function ambOf(img, W, H) {
  let src = img;
  for (const w of [256, 64, 24]) { const c = document.createElement('canvas'); c.width = w; c.height = Math.max(2, Math.round(w * H / W)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); src = c; }
  const t = new THREE.CanvasTexture(src); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t;
}
// prices of the studio: before VAT (data/experience.json > priceBasis = "ht") or VAT included; one place for the label
const HT = E.priceBasis === 'ht';
const priceTag = () => ' ' + (HT ? T.edHT : T.edTTC);
// the quote of one room: one line per wall (or per model on a composed wall) and the floor; rows keep the numbers for the send
// package (model, quantity, unit price, line total, wall size)
function roomQuote(r) {
  let total = 0, pieces = 0, area = 0, req = false, slatsOnly = true, exact = true;
  const lines = [], rows = [];
  for (const wl of r.walls) {
    if (wl.compOn && wl.comp && wl.comp.length) {   // composed wall: exact count of the pieces laid, per model
      const d = dimsOf(wl); area += d.w * d.h; if (!d.exact) exact = false;
      for (const c of compCount(wl)) {
        const u = c.it.k === 'slats' ? T.unitsSlat : T.units;
        pieces += c.plates; if (c.it.k !== 'slats') slatsOnly = false;
        if (c.it.p != null) total += c.plates * c.it.p; else req = true;
        lines.push(fill(T.edLine, { w: wl.name, n: c.it.n, r: c.it.r, q: fmt(c.plates), u }) + ' · ' + fmt(c.it.w, 0) + ' cm' + (c.plates < c.n ? ' · ' + fill(T.cpReuse, { n: fmt(c.n) }) : '') + (c.cut ? ' · ' + fill(T.cpCut, { c: fmt(c.cut) }) : '') + ' · ' + fill(T.edDims, { w: fmt(d.w, 2), h: fmt(d.h, 2) }) + ' (' + (d.exact ? T.edExactS : T.edEstS) + ')');
        rows.push({ wall: wl.name, it: c.it, q: c.plates, u, d, sum: c.it.p != null ? c.plates * c.it.p : null });
      }
      continue;
    }
    const it = wl.item; if (!it) continue;
    const n = piecesOf(wl, it), u = it.k === 'slats' ? T.unitsSlat : T.units, d = dimsOf(wl);
    pieces += n; area += d.w * d.h; if (it.k !== 'slats') slatsOnly = false; if (!d.exact) exact = false;
    if (it.p != null) total += n * it.p; else req = true;
    lines.push(fill(T.edLine, { w: wl.name, n: it.n, r: it.r, q: fmt(n), u }) + ' · ' + fill(T.edDims, { w: fmt(d.w, 2), h: fmt(d.h, 2) }) + ' (' + (d.exact ? T.edExactS : T.edEstS) + ')');
    rows.push({ wall: wl.name, it, q: n, u, d, sum: it.p != null ? n * it.p : null });
  }
  const fl = hasFloor(r) ? r.floor : null;
  if (fl && flOk(fl.item)) {   // floor: the area typed by the visitor, else the visible floor's extent (an estimate); + the pattern's cutting margin
    const f = fl.item, a = fl.ma || fl.w * fl.d, wst = flWaste(f), buy = a * (1 + wst / 100), z = flSize(f), n = Math.ceil(buy / (z[0] * z[1] / 10000) - 1e-6);
    const pm = (f.fk === 'tile' ? FK.tile.p : FK.wood.p);
    area += a; if (!fl.ma) exact = false; if (pm != null) total += buy * pm; else req = true;
    lines.push(fill(T.edLine, { w: T.edFloor, n: flName(f), r: T.flTestR, q: fmt(buy, 1), u: T.edFloorUnit }) + ' · ' + fmt(n) + ' ' + (f.fk === 'tile' ? T.flTiles : T.flPlanks) + ' · ' + fill(T.flMargin, { p: wst }) + ' · ' + fmt(a, 1) + ' ' + T.edFloorUnit + ' (' + (fl.ma ? T.edExactS : T.edEstS) + ')');
    rows.push({ wall: T.edFloor, it: { n: flName(f), r: T.flTestR, p: pm, u: '' }, q: +buy.toFixed(1), u: T.edFloorUnit, d: null, sum: pm != null ? buy * pm : null });
  }
  return { lines, rows, total, pieces, area, req, slatsOnly, exact };
}
function edUI() {
  const r = ED.room, fl = hasFloor(r) ? r.floor : null, ws = wallSel(), all = ws.length === r.walls.length, onFloor = ED.sel.has(FL);
  const pin = (t, i) => (t.anchor ? `<button type="button" class="pin${ED.touched ? '' : ' ping'}" data-wall="${i}" aria-pressed="${ED.sel.has(i)}"><i${thumb(t.item)}>${t.item ? '' : '+'}</i>${t.name}</button>` : '');
  const chip = (t, i) => `<button type="button" class="chip" data-wall="${i}" aria-pressed="${ED.sel.has(i)}"><i${thumb(t.item)}>${t.item ? '' : '+'}</i>${t.name}</button>`;
  edPinsEl.innerHTML = r.walls.map(pin).join('') + (fl ? pin(fl, FL) : '');
  // walls are chosen on the photo (the pins), models in the catalogue (Raphael 14/12/2026: "c'est trop le bordel"): the panel
  // shows the finish of the chosen wall(s) and opens the catalogue; the floor keeps its own panel
  const pid = edPressedId();
  $('#edMats').hidden = !onFloor;
  $('#edMats').classList.toggle('ed-fl', onFloor);
  if (onFloor) $('#edMats').innerHTML = flPanel(fl);   // the floor: parquet (pattern, tint, size) or marble tiles (marble, size, laying, grout)
  $('#edFin').hidden = onFloor;
  if (!onFloor) {
    const tw = ws.length ? ws : r.walls.map((_, k) => k), its = tw.map((k) => r.walls[k].item), it = its.every((x) => x && x === its[0]) ? its[0] : null;
    const mixed = !it && its.some(Boolean);
    // option B: "Mur 1 : Chêne fumé" over its reference and size, then a few round swatches (the finish laid, the last ones
    // chosen, the quick picks), "All" opens the catalogue; "same on every wall" and "original wall" end the row
    const wn = ws.length ? ws.map((k) => r.walls[k].name).join(', ') : T.edAll;
    const sep = document.documentElement.lang === 'fr' ? ' : ' : ': ';   // the French space before the colon only in French
    const txt = it ? `<b>${wn}${sep}${it.n}</b><small><bdi dir="ltr">${it.r}</bdi> · ${szLabel(it)}${it.p != null ? ` · <em>${fmt(it.p)} ₪</em>` : ''}</small>` : `<b>${wn}${sep}${mixed ? T.edFinMix : T.edFinNone}</b><small>${T.edFinTip}</small>`;
    const allSame = r.walls.every((w) => w.item === it);
    const seen = new Set(), sws = [];
    for (const x of [it, ...ED.recent, ...E.quick.map((q) => BYID[q.id])]) { if (x && !seen.has(x.id) && sws.length < 6) { seen.add(x.id); sws.push(x); } }
    const sw = (x) => { const q = E.quick.find((m) => m.id === x.id), on = !!it && x.id === it.id;
      return `<button type="button" class="ed-sw" ${on ? `data-peek="${x.id}"` : `data-ed-sw="${x.id}"`} aria-pressed="${on}" title="${on ? T.matPeek : x.n}"><i${thumb(x)}></i><span>${q ? q.n : x.n}</span></button>`; };
    $('#edFin').innerHTML = `<div class="ed-fin-t">${txt}</div><div class="ed-sws" role="group" aria-label="${T.edSwL}">` + sws.map(sw).join('') +
      `<button type="button" class="ed-sw ed-sw-x" data-ed-more><i aria-hidden="true">+</i><span>${T.edSwAll}</span></button>` +
      (it && r.walls.length > 1 && !allSame ? `<button type="button" class="ed-sw ed-sw-x" data-ed-allw><i aria-hidden="true">⇄</i><span>${T.edAllW}</span></button>` : '') +
      (its.some(Boolean) ? `<button type="button" class="ed-sw ed-sw-x" data-ed-none><i aria-hidden="true">⌀</i><span>${T.edNone}</span></button>` : '') + '</div>';
  }
  const hint = $('#edHint');
  const one = ED.sel.size === 1 && !onFloor ? r.walls[[...ED.sel][0]] : null;
  const od = one ? dimsOf(one) : null;
  const dims = one ? ' · ' + fill(T.edDims, { w: fmt(od.w, od.exact || one.mw ? 2 : 1), h: fmt(od.h, 2) }) : onFloor ? ' · ' + fill(T.edFloorDims, { w: fmt(fl.w, 1), d: fmt(fl.d, 1) }) : '';
  // option B: the bubble on the photo always says what to do there (the panel already names the wall, its finish and size)
  hint.textContent = ED.cut >= 0 ? (RT.mode === 'tap' ? T.edTapHint : T.edCutHint) : ED.fix >= 0 ? T.edFixHint + dims : T.edHint;
  const busyMode = ED.fix >= 0 || ED.cut >= 0;
  // the one-wall tools stay in view (Raphael 13/12: "Composer n'apparait pas tout le temps"); with no wall or several walls
  // selected, the tool takes the main one of them (toolWall)
  const noTool = onFloor || busyMode || !r.walls.length;
  $('#edFixBtn').hidden = noTool;
  $('#edCompBtn').hidden = noTool;
  $('#edCutBtn').hidden = noTool;
  $('#edMeasBtn').hidden = busyMode; $('#edMeasBtn').setAttribute('aria-pressed', String(!!ED.meas));
  $('#edFixBar').hidden = ED.fix < 0;
  $('#edCutBar').hidden = ED.cut < 0;
  edPanel.classList.toggle('fixing', busyMode);
  $('#edH').textContent = fmt(r.walls[0].h, 2) + ' ' + (T.edDims.split('{h}')[1] || 'm').trim();
  hint.classList.toggle('wait', ED.sel.size > 0 && !ED.applied);
  // total, size and the WhatsApp message with one line per wall (and one for the floor): roomQuote, shared with the send package
  const Q = roomQuote(r), { lines, total, pieces, area, req, slatsOnly, exact } = Q;
  edMeasUI(exact);
  $('#edTotal').textContent = lines.length ? (total ? fmt(total) + ' ₪' + priceTag() : T.onRequest) : '–';
  $('#edMeta').textContent = lines.length ? (pieces ? fill(T.edMeta, { q: fmt(pieces), u: slatsOnly ? T.unitsSlat : T.units, a: fmt(area, 1) }) : fmt(area, 1) + ' ' + T.edFloorUnit) + (req && total ? ' ' + T.edReq : '') : '';
  const msg = [T.edMsg, ...lines, lines.length ? fill(T.edMsgWaste, { p: wasteOf() }) + (exact ? '' : ' · ' + T.edMsgEst) : '', total ? fill(T.edMsgTotal, { t: fmt(total) + ' ₪' + priceTag() }) : '', total && HT ? fill(T.edHTNote, { v: fmt(E.vat || 18) }) : ''].filter(Boolean).join('\n');
  if (lines.length) $('#edMeta').textContent += ' · ' + (exact ? T.edExactS : T.edEstS);
  $('#edWa').href = 'https://wa.me/' + E.wa + '?text=' + encodeURIComponent(msg);
  edCartUI();
  ED.msg = msg;
  compSave();
  // presentation tools: before / after line, light mood, share the picture
  // the light of the picture is one choice of three (one group), the other tools are actions with an icon
  $('#edTools').innerHTML = `<span class="ed-seg" role="group" aria-label="${T.edLight}">` + [['☀', T.edDay], ['☾', T.edEve], ['✦', T.edBright]].map(([ic, n], i) => `<button type="button" data-ed-mood="${i}" aria-pressed="${ED.mood === i}"><i aria-hidden="true">${ic}</i>${n}</button>`).join('') + '</span>' +
    `<button type="button" class="chip plain" data-ed-compare aria-pressed="${ED.split < 1.5}"><i aria-hidden="true">◐</i> ${T.edCompare}</button>` +
    `<button type="button" class="chip plain" data-ed-share><i aria-hidden="true">↗</i> ${T.edShare}</button>`;
}
// ---------------------------------------------------------------- composer: one wall seen from the front at real scale, pieces of any
// model laid freely (tap to lay, drag to move, edges snap together), mixed models, exact count per model. The composition is drawn
// into a canvas (metres -> pixels) that the edit shader lays on the wall in perspective; empty parts show the photo.
const CP = { open: false, wall: -1, tool: null, sel: -1, ms: new Set(), selMode: false, zoom: 1, pan: [0, 0], undo: [], redo: [], drag: null, q: '', cat: MATS.w.length ? 'mine' : 'all', f: { z: '', c: '' }, tab: 'models', alpha: 1, min: false };
// selection (Raphael 8/12/2026: "faire une selection des plaques pour les supprimer [...] ou alors je les deplace"): CP.ms holds
// every selected piece, CP.sel the last one touched (its size is shown)
const selIdx = () => (CP.ms.size ? [...CP.ms].filter((i) => cpWall() && cpWall().comp[i]) : []);
function selSet(list) { CP.ms = new Set(list); CP.sel = list.length ? list[list.length - 1] : -1; }
const CPV = (() => { try { return JSON.parse(localStorage.getItem('kir-cp-view') || '{}'); } catch (e) { return {}; } })();   // the view settings are kept on this device
const cpEl = $('#cp'), cpCv = $('#cpCv'), cpG = cpCv.getContext('2d');
const SNAP = 0.03;   // metres: edges closer than 3 cm stick together
const KERF = 0.003;   // metres lost per saw cut when an offcut is re-used
const pieceSize = (p) => { const it = BYID[p.id]; const w = it.w / 100, h = it.h / 100; return p.rot ? [h, w] : [w, h]; };
// layers (Raphael 8/12/2026: "une sorte de calque"): each wall holds layers, bottom first, and every piece belongs to one (p.l).
// Pieces only collide with pieces of their own layer, so slats can go over a background panel; a locked layer cannot be touched;
// a hidden layer is neither on the photo nor in the quote, so two layers make two variants of the same wall.
function cpLayers(wl) {
  if (!wl.layers || !wl.layers.length) { wl.layers = [{ id: 1, name: fill(T.cpLayerN, { n: 1 }), on: true, lock: false }]; wl.layer = 1; }
  if (!wl.layers.some((L) => L.id === wl.layer)) wl.layer = wl.layers[wl.layers.length - 1].id;
  return wl.layers;
}
const lid = (p) => p.l || 1;
const layOf = (wl, p) => (wl.layers || []).find((L) => L.id === lid(p));
const lyOn = (wl, p) => { const L = layOf(wl, p); return !L || L.on; };
const lyFree = (wl, p) => { const L = layOf(wl, p); return !L || (L.on && !L.lock); };   // visible and not locked: can be picked
const lyRank = (wl, p) => { const k = (wl.layers || []).findIndex((L) => L.id === lid(p)); return k < 0 ? 0 : k; };
const inAct = (wl, p) => lid(p) === (wl.layer || 1);
const gapOf = (wl) => wl.gap || 0;   // spacing between pieces of a row, metres (Wall tab): spaced slats show the wall between them   // the active layer: new pieces go there and only collide with its pieces
const actLock = (wl) => { const L = (wl.layers || []).find((x) => x.id === (wl.layer || 1)); return !!(L && (L.lock || !L.on)); };
function drawOrder(wl) { return wl.comp.map((p, i) => i).filter((i) => lyOn(wl, wl.comp[i])).sort((a, b) => lyRank(wl, wl.comp[a]) - lyRank(wl, wl.comp[b]) || a - b); }
// undo snapshots carry the layers too; old snapshots (a bare list of pieces) still restore
const cpState = (wl) => JSON.stringify({ c: wl.comp, L: wl.layers || null, a: wl.layer || 1 });
function cpRestore(wl, js) { const o = JSON.parse(js); if (Array.isArray(o)) { wl.comp = o; return; } wl.comp = o.c; if (o.L) wl.layers = o.L; wl.layer = o.a; }
function compCount(wl) {
  const d = dimsOf(wl), out = {};
  for (const p of wl.comp) {
    const it = BYID[p.id]; if (!it || !lyOn(wl, p)) continue;   // a hidden layer is not ordered
    const [w, h] = pieceSize(p);
    if (p.x >= d.w || p.x + w <= 0 || p.y >= d.h) continue;   // entirely off the wall: not ordered
    const cut = p.x < -1e-3 || p.x + w > d.w + 1e-3 || p.y + h > d.h + 1e-3;
    const o = out[p.id] || (out[p.id] = { it, n: 0, cut: 0, need: [] }); o.n++; if (cut) o.cut++;
    // length used along the plate: what is cut off a plate's length (an offcut) can still make a shorter piece of the same model
    const L = it.h / 100, uw = Math.min(p.x + w, d.w) - Math.max(p.x, 0), uh = Math.min(p.y + h, d.h) - Math.max(p.y, 0);
    o.need.push(Math.min(L, p.rot ? uw : uh));
  }
  // plates to order per model (Raphael 8/12/2026: "combien il va falloir de plaques"): first fit decreasing on the lengths,
  // 3 mm per saw cut; a piece cut in width still takes a whole plate
  for (const o of Object.values(out)) {
    const L = o.it.h / 100, bins = [];
    for (const nd of o.need.slice().sort((a, b) => b - a)) { const k = bins.findIndex((rest) => rest >= nd - 1e-6); if (k >= 0) bins[k] -= nd + KERF; else bins.push(L - nd - KERF); }
    o.plates = bins.length;
  }
  return Object.values(out);
}
function compTexOf(wl) {   // repaint the wall's composition picture (transparent where nothing is laid)
  const d = dimsOf(wl), sc = Math.max(40, Math.min(400, 3072 / Math.max(d.w, d.h)));
  const c = wl.compCv || (wl.compCv = document.createElement('canvas'));
  c.width = Math.max(2, Math.round(d.w * sc)); c.height = Math.max(2, Math.round(d.h * sc));
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  g.save(); g.beginPath(); g.rect(0, 0, c.width, c.height); g.clip();
  for (const i of drawOrder(wl)) {
    const p = wl.comp[i], tx = faceTex[p.id], img = tx && tx.image; if (!img) continue;
    const [w, h] = pieceSize(p), X = p.x * sc, Y = c.height - (p.y + h) * sc;
    if (!p.rot) g.drawImage(img, X, Y, w * sc, h * sc);
    else { g.save(); g.translate(X + w * sc / 2, Y + h * sc / 2); g.rotate(Math.PI / 2); g.drawImage(img, -h * sc / 2, -w * sc / 2, h * sc, w * sc); g.restore(); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(X, Y, 1, h * sc); g.fillRect(X, Y, w * sc, 1);   // a hairline joint between pieces
  }
  g.restore();
  if (!wl.compTex) { wl.compTex = new THREE.CanvasTexture(c); wl.compTex.colorSpace = THREE.SRGBColorSpace; wl.compTex.anisotropy = Math.min(8, maxAniso); }
  else { wl.compTex.image = c; }
  wl.compTex.needsUpdate = true;
}
const cpWall = () => (ED.room && CP.wall >= 0 ? ED.room.walls[CP.wall] : null);
function cpPush() { const wl = cpWall(); CP.undo.push(cpState(wl)); if (CP.undo.length > 80) CP.undo.shift(); CP.redo = []; }
function cpCommit() { const wl = cpWall(); if (ED.room) ED.room.touched = true; wl.compOn = wl.comp.length > 0; compTexOf(wl); edUniforms(); edUI(); cpDraw(); cpUI(); compSave(); }
async function cpLoadFaces(ids) { await Promise.all([...new Set(ids)].map((id) => faceOf(id).catch(() => null))); }
// geometry of the drawing: wall rectangle fitted in the stage with a margin, y up
function cpView() {   // the wall fills the stage (small margin for the metre marks), then the visitor's zoom and pan
  const wl = cpWall(), d = dimsOf(wl), r = cpCv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  cpCv.width = Math.round(r.width * dpr); cpCv.height = Math.round(r.height * dpr);
  const m = 14 * dpr, mb = 26 * dpr, s0 = Math.min((cpCv.width - 2 * m) / d.w, (cpCv.height - m - mb) / d.h), s = s0 * CP.zoom;
  return { d, s, s0, ox: (cpCv.width - d.w * s) / 2 + CP.pan[0] * dpr, oy: (cpCv.height - mb + m) / 2 + d.h * s / 2 + CP.pan[1] * dpr, dpr };
}
// the real wall behind the drawing: the photo straightened through the wall's homography (window, frames, sockets where they really
// are), with a margin around the wall; what stands in front of the wall (sofa, plants) is kept apart to be drawn over the pieces,
// faded, like on the final picture. Rebuilt when the wall's corners, its size or the cut-out change.
const CPM = 0.12;   // margin around the wall, share of its size
function cpBack(wl) {
  const r = ED.room, d = dimsOf(wl), key = JSON.stringify(wl.q) + d.w + 'x' + d.h + (r.mk && r.mk.v || 0);
  if (wl.cpBg && wl.cpBg.key === key) return wl.cpBg;
  const img = r.src || r.photo.image; if (!img) return null;
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(1, 1600 / Math.max(iw, ih));
  const pc = document.createElement('canvas'); pc.width = Math.round(iw * k); pc.height = Math.round(ih * k);
  const pg = pc.getContext('2d', { willReadFrequently: true }); pg.drawImage(img, 0, 0, pc.width, pc.height);
  const P = pg.getImageData(0, 0, pc.width, pc.height).data, PW = pc.width, PH = pc.height;
  const ew = d.w * (1 + 2 * CPM), eh = d.h * (1 + 2 * CPM), res = Math.min(900 / ew, 900 / eh), BW = Math.max(2, Math.round(ew * res)), BH = Math.max(2, Math.round(eh * res));
  const bg = document.createElement('canvas'); bg.width = BW; bg.height = BH; const fg = document.createElement('canvas'); fg.width = BW; fg.height = BH;
  const bi = bg.getContext('2d').createImageData(BW, BH), fi = fg.getContext('2d').createImageData(BW, BH), M = homFwd(wl.q), mk = r.mk, wi = r.walls.indexOf(wl);
  const GW = 40, GH = Math.max(2, Math.round(40 * BH / BW)), gs = new Float32Array(GW * GH), gn = new Float32Array(GW * GH);   // the wall's own light, coarse
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    const s = ((x + 0.5) / BW * ew - d.w * CPM) / d.w, t = (eh - (y + 0.5) / BH * eh - d.h * CPM) / d.h, z = M[6] * s + M[7] * t + M[8];
    const X = (M[0] * s + M[1] * t + M[2]) / z / r.W, Y = (M[3] * s + M[4] * t + M[5]) / z / r.H, o = (y * BW + x) * 4;
    if (!(X >= 0 && X < 1 && Y >= 0 && Y < 1) || z <= 0) { bi.data[o + 3] = 0; continue; }
    const pi = ((Y * PH | 0) * PW + (X * PW | 0)) * 4;
    for (let c = 0; c < 3; c++) bi.data[o + c] = P[pi + c]; bi.data[o + 3] = 255;
    const inWall = s >= 0 && s <= 1 && t >= 0 && t <= 1, mv = mk ? mk.d[((Y * mk.h | 0) * mk.w + (X * mk.w | 0)) * 4 + wi] : 255;
    if (inWall && mv < 110) { for (let c = 0; c < 3; c++) fi.data[o + c] = P[pi + c]; fi.data[o + 3] = 255; }   // in front of the wall
    else if (inWall) { const gk = (y * GH / BH | 0) * GW + (x * GW / BW | 0); gs[gk] += 0.299 * P[pi] + 0.587 * P[pi + 1] + 0.114 * P[pi + 2]; gn[gk]++; }
  }
  bg.getContext('2d').putImageData(bi, 0, 0); fg.getContext('2d').putImageData(fi, 0, 0);
  // shading for the render preview: the wall's light divided by its average (1 = average light, darker in the corners and shadows);
  // cells hidden by furniture take their neighbours' light
  let tot = 0, cnt = 0; for (let k = 0; k < gs.length; k++) if (gn[k]) { gs[k] /= gn[k]; tot += gs[k]; cnt++; }
  const mean = cnt ? tot / cnt : 128;
  for (let pass = 0; pass < 12; pass++) for (let k = 0; k < gs.length; k++) if (!gn[k]) { let a = 0, n = 0; for (const j of [k - 1, k + 1, k - GW, k + GW]) if (j >= 0 && j < gs.length && gn[j]) { a += gs[j]; n++; } if (n) { gs[k] = a / n; gn[k] = 0.5; } }
  const sh = document.createElement('canvas'); sh.width = GW; sh.height = GH; const si = sh.getContext('2d').createImageData(GW, GH);
  for (let k = 0; k < gs.length; k++) { const v = Math.round(255 * clamp((gn[k] ? gs[k] : mean) / mean, 0.25, 1)); si.data[k * 4] = si.data[k * 4 + 1] = si.data[k * 4 + 2] = v; si.data[k * 4 + 3] = 255; }
  sh.getContext('2d').putImageData(si, 0, 0);
  wl.cpBg = { key, bg, fg, sh, ew, eh };
  return wl.cpBg;
}
// empty widths along the wall (no piece at all at that x): shown on the drawing so a gap never goes unseen
function cpGaps(wl) {
  const d = dimsOf(wl), iv = wl.comp.filter((o) => lyOn(wl, o)).map((o) => { const [w] = pieceSize(o); return [Math.max(0, o.x), Math.min(d.w, o.x + w)]; }).filter((v) => v[1] > v[0]).sort((a, b) => a[0] - b[0]);
  if (!iv.length) return [];
  const out = []; let x = 0;
  const tol = 0.005 + gapOf(wl);   // the chosen spacing between pieces is not a hole
  for (const [a, b] of iv) { if (a > x + tol) out.push([x, a]); x = Math.max(x, b); }
  if (d.w > x + 0.005 + (x > 0 ? gapOf(wl) : 0)) out.push([x, d.w]);
  return out;
}
let CV = null;
const toWall = (cx, cy) => { const r = cpCv.getBoundingClientRect(); const X = (cx - r.left) * CV.dpr, Y = (cy - r.top) * CV.dpr; return [(X - CV.ox) / CV.s, (CV.oy - Y) / CV.s]; };
function cpDraw() {
  const wl = cpWall(); if (!wl || !CP.open) return;
  CV = cpView(); const { d, s, ox, oy, dpr } = CV, g = cpG;
  g.clearRect(0, 0, cpCv.width, cpCv.height);
  // the real wall (straightened photo) with its surroundings dimmed, so the wall's limits are obvious
  const bk = cpBack(wl), WX = ox, WY = oy - d.h * s, WW = d.w * s, WH = d.h * s;
  if (bk) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(bk.bg, ox - d.w * CPM * s, oy - (d.h + d.h * CPM) * s, bk.ew * s, bk.eh * s);
    g.fillStyle = 'rgba(12,10,8,.62)'; g.beginPath(); g.rect(0, 0, cpCv.width, cpCv.height); g.rect(WX, WY, WW, WH); g.fill('evenodd');
  } else { g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(WX, WY, WW, WH); }
  g.fillStyle = 'rgba(242,234,221,.7)'; g.font = `${11 * dpr}px system-ui`; g.textAlign = 'center';
  for (let x = 0; x <= d.w + 1e-6; x += 0.5) { g.fillRect(ox + x * s - 0.5, oy, 1, 6 * dpr); if (Math.abs(x % 1) < 1e-6 || s > 160 * dpr) g.fillText(fmt(x, x % 1 ? 1 : 0) + ' ' + T.cpM, ox + x * s, oy + 18 * dpr); }
  const sel = new Set(selIdx());
  g.save(); g.beginPath(); g.rect(WX, WY, WW, WH); g.clip();
  g.globalAlpha = CP.alpha;   // "see the wall through" (layers tab): the real wall shows under the pieces while laying them
  drawOrder(wl).forEach((i) => {
    const p = wl.comp[i], [w, h] = pieceSize(p), X = ox + p.x * s, Y = oy - (p.y + h) * s, img = faceTex[p.id] && faceTex[p.id].image;
    if (img) { if (!p.rot) g.drawImage(img, X, Y, w * s, h * s); else { g.save(); g.translate(X + w * s / 2, Y + h * s / 2); g.rotate(Math.PI / 2); g.drawImage(img, -h * s / 2, -w * s / 2, h * s, w * s); g.restore(); } }
    else { g.fillStyle = '#6b5a45'; g.fillRect(X, Y, w * s, h * s); }
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.strokeRect(X + 0.5, Y + 0.5, w * s - 1, h * s - 1);
  });
  g.globalAlpha = 1;
  const bx = ox - d.w * CPM * s, by = oy - (d.h + d.h * CPM) * s;
  if (bk && CP.preview) { g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true; g.drawImage(bk.sh, bx, by, bk.ew * s, bk.eh * s); g.globalCompositeOperation = 'source-over'; }   // the photo's light on the pieces
  // photo layer (Raphael 8/12: "un leger calque de la photo par-dessus"): the original wall over the pieces, as faint as chosen
  if (bk && CP.photo > 0) { g.globalAlpha = CP.photo; g.drawImage(bk.bg, bx, by, bk.ew * s, bk.eh * s); g.globalAlpha = 1; }
  if (bk) { g.globalAlpha = CP.preview ? 1 : 0.55; g.drawImage(bk.fg, bx, by, bk.ew * s, bk.eh * s); g.globalAlpha = 1; }   // furniture in front: solid in the preview, faded while laying
  // empty widths: hatched, with their size
  if (wl.comp.length && !CP.preview) for (const [a, b] of cpGaps(wl)) {
    const X = ox + a * s, Wd = (b - a) * s;
    g.fillStyle = 'rgba(232,120,96,.1)'; g.fillRect(X, WY, Wd, WH);
    g.strokeStyle = 'rgba(232,120,96,.9)'; g.lineWidth = 1.5 * dpr; g.setLineDash([5 * dpr, 4 * dpr]); g.strokeRect(X + 0.5, WY + 0.5, Wd - 1, WH - 1); g.setLineDash([]);
    if (Wd > 26 * dpr) { g.fillStyle = '#ffd9cf'; g.font = `700 ${12 * dpr}px system-ui`; g.fillText(fill(T.cpGap, { c: fmt(Math.round((b - a) * 100)) }), X + Wd / 2, WY + WH / 2); }
  }
  // selection on top
  wl.comp.forEach((p, i) => { if (!sel.has(i)) return; const [w, h] = pieceSize(p), X = ox + p.x * s, Y = oy - (p.y + h) * s; g.fillStyle = 'rgba(205,165,107,.22)'; g.fillRect(X, Y, w * s, h * s); g.strokeStyle = '#cda56b'; g.lineWidth = 3 * dpr; g.strokeRect(X + 1.5 * dpr, Y + 1.5 * dpr, w * s - 3 * dpr, h * s - 3 * dpr); });
  g.restore();
  const rb = CP.drag && CP.drag.box;   // selection frame being drawn
  if (rb) { const [x0, y0, x1, y1] = rb; g.fillStyle = 'rgba(205,165,107,.15)'; g.strokeStyle = '#cda56b'; g.lineWidth = 1.5 * dpr; g.setLineDash([6 * dpr, 4 * dpr]); g.fillRect(ox + Math.min(x0, x1) * s, oy - Math.max(y0, y1) * s, Math.abs(x1 - x0) * s, Math.abs(y1 - y0) * s); g.strokeRect(ox + Math.min(x0, x1) * s, oy - Math.max(y0, y1) * s, Math.abs(x1 - x0) * s, Math.abs(y1 - y0) * s); g.setLineDash([]); }
  // parts outside the wall (will be cut): drawn faded
  g.save(); g.beginPath(); g.rect(0, 0, cpCv.width, cpCv.height); g.rect(ox, oy - d.h * s, d.w * s, d.h * s); g.clip('evenodd');
  wl.comp.forEach((p) => {
    const [w, h] = pieceSize(p); if (!lyOn(wl, p) || !(p.x < 0 || p.x + w > d.w || p.y + h > d.h)) return;
    const X = ox + p.x * s, Y = oy - (p.y + h) * s, img = faceTex[p.id] && faceTex[p.id].image;
    g.globalAlpha = 0.22; if (img && !p.rot) g.drawImage(img, X, Y, w * s, h * s); else { g.fillStyle = '#8a7a66'; g.fillRect(X, Y, w * s, h * s); }
    g.globalAlpha = 0.7; g.setLineDash([4 * dpr, 4 * dpr]); g.strokeStyle = '#e8a090'; g.lineWidth = 1; g.strokeRect(X + 0.5, Y + 0.5, w * s - 1, h * s - 1); g.setLineDash([]);
  });
  g.restore(); g.globalAlpha = 1;
  // the wall's outline, bright, with its width and height written on it
  g.strokeStyle = '#cda56b'; g.lineWidth = 2.5 * dpr; g.strokeRect(ox, oy - d.h * s, d.w * s, d.h * s);
  g.font = `700 ${12 * dpr}px system-ui`; g.fillStyle = '#cda56b';
  const lw = fmt(d.w, 2) + ' ' + T.cpM, lh = fmt(d.h, 2) + ' ' + T.cpM;
  if (WY > 16 * dpr) g.fillText(lw, ox + WW / 2, WY - 6 * dpr);
  g.save(); g.translate(Math.max(12 * dpr, WX - 8 * dpr), WY + WH / 2); g.rotate(-Math.PI / 2); g.fillText(lh, 0, 0); g.restore();
  // selected piece: its size and distance from the left of the wall
  if (CP.sel >= 0 && wl.comp[CP.sel] && CP.ms.size <= 1) {
    const p = wl.comp[CP.sel], [w, h] = pieceSize(p);
    g.fillStyle = '#cda56b'; g.font = `600 ${12 * dpr}px system-ui`;
    g.fillText(fmt(w * 100, 0) + ' × ' + fmt(h * 100, 0) + ' ' + T.cpCm + ' · ' + fill(T.cpFrom, { x: fmt(Math.max(0, p.x) * 100, 0) }), ox + (p.x + w / 2) * s, Math.max(14 * dpr, oy - (p.y + h) * s - 8 * dpr));
  }
}
// snapping: x to wall edges and to the left / right edges of the other pieces; y to the floor and to the tops of the pieces below
function cpSnap(i, x, y, skip) {   // skip: the other pieces moving with it (a dragged selection)
  const wl = cpWall(), d = dimsOf(wl), p = wl.comp[i], [w, h] = pieceSize(p);
  let bx = x, by = y, dx = SNAP, dy = SNAP;
  const xs = [0, d.w], ys = [0];
  wl.comp.forEach((o, j) => { if (j === i || (skip && skip.has(j)) || !lyOn(wl, o)) return; const [ow, oh] = pieceSize(o); xs.push(o.x, o.x + ow); if (x + w > o.x + 0.01 && x < o.x + ow - 0.01) ys.push(o.y + oh); });
  for (const e of xs) { for (const v of [e, e - w]) if (Math.abs(x - v) < dx) { dx = Math.abs(x - v); bx = v; } }
  for (const e of ys) if (Math.abs(y - e) < dy) { dy = Math.abs(y - e); by = e; }
  return [bx, Math.max(0, by)];
}
// a new piece lands at the tap, on the floor or on top of what is already under it, then snaps
function cpRest(i) {
  const wl = cpWall(), p = wl.comp[i], [w] = pieceSize(p);
  let top = 0; wl.comp.forEach((o, j) => { if (j === i) return; const [ow, oh] = pieceSize(o); if (p.x + w > o.x + 0.005 && p.x < o.x + ow - 0.005 && o.y + oh > top) top = o.y + oh; });
  p.y = top;
}
function cpAdd(id, x, y) {
  const wl = cpWall(), it = BYID[id]; if (!it) return;
  cpPush();
  const d = dimsOf(wl), w = it.w / 100;
  const p = { id, x: Math.max(0, Math.min(d.w - w, x - w / 2)), y: 0, rot: 0, l: wl.layer || 1 }; wl.comp.push(p);   // lands inside the wall
  const i = wl.comp.length - 1;
  [p.x] = cpSnap(i, p.x, 0); cpRest(i); selSet([i]);
  cpLoadFaces([id]).then(cpCommit); cpCommit(); tap(0.35);
}
// copies go right after the selection and push what follows in the same rows (Raphael: the copies used to jump to the next free
// place, far away). Whatever is pushed entirely past the wall is taken off (one toast, undo brings it back), so nothing off the
// wall is ever counted.
const r3 = (v) => Math.round(v * 1000) / 1000;
function cpDropOut(wl) {
  const d = dimsOf(wl), n0 = wl.comp.length;
  wl.comp = wl.comp.filter((o) => o.x < d.w - 0.005 && o.x + pieceSize(o)[0] > 0.005 && o.y < d.h - 0.005);
  return n0 - wl.comp.length;
}
function cpInsert(idxs, times) {
  const wl = cpWall(); if (!idxs.length) return;
  cpPush();
  const grp = idxs.map((i) => wl.comp[i]), x0 = Math.min(...grp.map((o) => o.x)), x1 = Math.max(...grp.map((o) => o.x + pieceSize(o)[0])), span = x1 - x0 + gapOf(wl);
  const y0 = Math.min(...grp.map((o) => o.y)), y1 = Math.max(...grp.map((o) => o.y + pieceSize(o)[1])), gs = new Set(grp);
  const gl = new Set(grp.map(lid));
  for (const o of wl.comp) if (!gs.has(o) && gl.has(lid(o)) && o.x >= x1 - 0.005 && o.y < y1 - 0.005 && o.y + pieceSize(o)[1] > y0 + 0.005) o.x = r3(o.x + span * times);
  const fresh = [];
  for (let k = 1; k <= times; k++) for (const o of grp) { const c = { id: o.id, x: r3(o.x + span * k), y: o.y, rot: o.rot, l: lid(o) }; wl.comp.push(c); fresh.push(c); }
  const out = cpDropOut(wl);
  selSet(fresh.map((c) => wl.comp.indexOf(c)).filter((i) => i >= 0));
  if (out) toast(fill(T.cpOut, { n: fmt(out) }));
  cpCommit(); tap(0.35);
}
function cpAddN(id, n) {   // n pieces of the model in hand, next in line along the floor (after the last piece on the floor)
  const wl = cpWall(), d = dimsOf(wl), it = BYID[id]; if (!it || n < 1) return;
  const w = it.w / 100; let x = 0;
  for (const o of rowAt(wl, 0, 0.05)) x = Math.max(x, o.x + pieceSize(o)[0] + gapOf(wl));
  if (x >= d.w - 0.005) { toast(T.cpNoRoom); return; }
  cpPush(); const fresh = [];
  for (let k = 0; k < n && x < d.w - 0.005; k++, x = r3(x + w + gapOf(wl))) { const c = { id, x: r3(x), y: 0, rot: 0, l: wl.layer || 1 }; wl.comp.push(c); fresh.push(c); }
  selSet(fresh.map((c) => wl.comp.indexOf(c)));
  if (fresh.length < n) toast(fill(T.cpOnly, { n: fmt(fresh.length) }));
  cpLoadFaces([id]).then(cpCommit); cpCommit(); tap(0.4);
}
function cpRespace(wl) {   // every row of the active layer laid again from its first piece with the current spacing, order kept
  const rows = {};
  for (const o of wl.comp) if (inAct(wl, o)) (rows[Math.round(o.y * 1000)] = rows[Math.round(o.y * 1000)] || []).push(o);
  for (const r of Object.values(rows)) { r.sort((a, b) => a.x - b.x); for (let k = 1; k < r.length; k++) r[k].x = r3(r[k - 1].x + pieceSize(r[k - 1])[0] + gapOf(wl)); }
  return cpDropOut(wl);
}
function cpMoveSel(dx) {   // the whole selection along the wall
  const wl = cpWall(), idx = selIdx(); if (!idx.length) return;
  cpPush(); for (const i of idx) wl.comp[i].x = r3(wl.comp[i].x + dx); cpCommit();
}
function cpRepeat() {   // the pieces laid so far are the pattern (e.g. 120 + 40 + 20): repeated side by side to the end of the wall
  const wl = cpWall(), d = dimsOf(wl), pat = wl.comp.filter((o) => inAct(wl, o)); if (!pat.length) return;
  const x0 = Math.min(...pat.map((o) => o.x)), x1 = Math.max(...pat.map((o) => o.x + pieceSize(o)[0])), span = x1 - x0;
  if (span < 0.01 || x1 >= d.w - 0.005) { toast(T.cpNoRoom); return; }
  cpPush();
  const st = span + gapOf(wl);
  for (let k = 1; x0 + k * st < d.w - 0.005; k++) for (const o of pat) { const x = Math.round((o.x + k * st) * 1000) / 1000; if (x < d.w - 0.005) wl.comp.push({ id: o.id, x, y: o.y, rot: o.rot, l: lid(o) }); }
  selSet([]); cpCommit(); tap(0.45);
}
// composition ideas (Raphael 13/12/2026: "une analyse intelligente [...] des propositions de composition de mur selon les materiaux
// choisis"): from the model in hand and the visitor's materials (this wall, starred, cart), a partner of the same size and the
// opposite tone (light / dark from the model's name), then six classic layouts fitted to this wall's real size. A preview of each
// on the real wall; one tap lays it on the active layer (undo brings the wall back).
const toneOf = (it) => { const n = (it.n + ' ' + it.r).toLowerCase(); if (/noir|black|שחור|anthra|graphit|weng|noyer|walnut|אגוז|ונגה|foncé|dark|כהה|brun|brown|חום|chocolat|espresso/.test(n)) return -1; if (/blanc|white|לבן|beige|ivoire|ivory|cr[eè]me|cream|clair|light|בהיר|natur|sable|sand|חול/.test(n)) return 1; return 0; };
function ideaPartner(a, pool) {
  const same = (x) => x && x.id !== a.id && x.c === a.c && Math.abs(x.w - a.w) <= 3;
  const cand = [...pool.filter(same), ...ITEMS.filter(same)], ta = toneOf(a);
  return cand.find((x) => toneOf(x) && toneOf(x) !== ta) || cand.find((x) => toneOf(x) !== ta) || cand[0] || null;
}
function ideaAccent(a, pool) {   // a contrasting kind for a feature band: a big panel if the visitor has one, else the partner
  return pool.find((x) => x.c !== a.c && x.w >= 40) || FAMS.filter((f) => f.c !== a.c && f.items[0].w >= 90).map((f) => f.items.find((x) => toneOf(x) !== toneOf(a)) || f.items[0])[0] || null;
}
function ideaComps(wl) {
  const d = dimsOf(wl), a = BYID[CP.tool]; if (!a) return [];
  const pool = [...wl.comp.map((p) => BYID[p.id]), ...matItems(), ...MYSEL].filter(Boolean);
  const b = ideaPartner(a, pool) || a, acc = ideaAccent(a, pool), L = wl.layer || 1, out = [];
  const lay = (seq, g = 0, x0 = 0, x1 = d.w) => {   // pieces side by side from x0 to x1 (the last one is cut), stacked to the top for short ones
    const res = []; let x = x0, k = 0;
    while (x < x1 - 0.005) { const it = seq(k, x), w = it.w / 100, h = it.h / 100; for (let y = 0; y < d.h - 0.005; y += h) res.push({ id: it.id, x: r3(x), y: r3(y), rot: 0, l: L }); x += w + g; k++; }
    return res;
  };
  out.push({ k: 'plain', name: T.ideaPlain, comp: lay(() => a), its: [a] });
  if (b !== a) out.push({ k: 'alt', name: T.ideaAlt, comp: lay((k) => (k % 2 ? b : a)), its: [a, b] });
  if (b !== a) out.push({ k: 'rhythm', name: T.ideaRhythm, comp: lay((k) => (k % 4 === 3 ? b : a)), its: [a, b] });
  out.push({ k: 'spaced', name: T.ideaSpaced, comp: lay(() => a, 0.03), its: [a], gap: 0.03 });
  const c = acc || b;
  if (c && c !== a) {   // a feature band in the middle (about a third of the wall, whole pieces), the main model on both sides
    const cw = c.w / 100, n = Math.max(1, Math.round(d.w / 3 / cw)), bw = n * cw, m0 = r3((d.w - bw) / 2);
    const mid = lay(() => c, 0, m0, m0 + bw), aw = a.w / 100;
    const left = []; for (let x = m0 - aw; x > -aw + 0.005; x -= aw) for (let y = 0; y < d.h - 0.005; y += a.h / 100) left.push({ id: a.id, x: r3(x), y: r3(y), rot: 0, l: L });
    out.push({ k: 'center', name: T.ideaCenter, comp: [...left, ...mid, ...lay(() => a, 0, m0 + bw, d.w)], its: [a, c] });
  }
  if (a.k === 'slats') {   // horizontal wainscot: the slats lying down from the floor to about 1.10 m
    const res = [], len = a.h / 100, th = a.w / 100;
    for (let y = 0; y < 1.1 - 0.005 && y < d.h; y += th) for (let x = 0; x < d.w - 0.005; x += len) res.push({ id: a.id, x: r3(x), y: r3(y), rot: 1, l: L });
    out.push({ k: 'wainscot', name: T.ideaWainscot, comp: res, its: [a] });
  }
  if (b !== a) out.push({ k: 'duo', name: T.ideaDuo, comp: [...lay(() => a, 0, 0, d.w / 2), ...lay(() => b, 0, Math.ceil((d.w / 2) / (a.w / 100)) * (a.w / 100), d.w)], its: [a, b] });
  return out.slice(0, 6);
}
function ideaThumb(wl, comp) {   // the idea drawn on the real wall, small
  const d = dimsOf(wl), W = 240, H = Math.round(W * d.h / d.w), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), s = W / d.w, bk = cpBack(wl);
  if (bk) g.drawImage(bk.bg, -d.w * CPM * s, -d.h * CPM * s, bk.ew * s, bk.eh * s); else { g.fillStyle = '#3a342c'; g.fillRect(0, 0, W, H); }
  for (const p of comp) {
    const it = BYID[p.id], img = faceTex[p.id] && faceTex[p.id].image, w = (p.rot ? it.h : it.w) / 100, h = (p.rot ? it.w : it.h) / 100, X = p.x * s, Y = H - (p.y + h) * s;
    if (!img) { g.fillStyle = '#7a6a55'; g.fillRect(X, Y, w * s, h * s); continue; }
    if (!p.rot) g.drawImage(img, X, Y, w * s, h * s); else { g.save(); g.translate(X + w * s / 2, Y + h * s / 2); g.rotate(Math.PI / 2); g.drawImage(img, -h * s / 2, -w * s / 2, h * s, w * s); g.restore(); }
  }
  if (bk) { g.globalAlpha = 0.6; g.drawImage(bk.fg, -d.w * CPM * s, -d.h * CPM * s, bk.ew * s, bk.eh * s); g.globalAlpha = 1; }
  return c.toDataURL('image/jpeg', 0.8);
}
let CPI = [];
async function cpIdeas() {
  const wl = cpWall(); if (!wl) return;
  const box = $('#cpIdeas'); box.hidden = false; $('#cpIdeasGrid').innerHTML = `<p class="cp-none">${T.ideaWait}</p>`;
  CPI = ideaComps(wl);
  const ids = new Set(); for (const i of CPI) for (const p of i.comp) ids.add(p.id);
  await cpLoadFaces([...ids]);
  const a = BYID[CP.tool], from = [...new Set(CPI.flatMap((i) => i.its))].map((it) => it.r).join(' + ');
  $('#cpIdeasFrom').textContent = fill(T.ideaFrom, { m: from || (a ? a.r : '') });
  $('#cpIdeasGrid').innerHTML = CPI.length ? CPI.map((i, k) => {
    const pr = compCount(Object.assign({}, wl, { comp: i.comp, layers: null })), t = pr.reduce((x, c) => x + (c.it.p != null ? c.plates * c.it.p : 0), 0);
    return `<button type="button" class="cp-idea" data-idea="${k}"><img src="${ideaThumb(wl, i.comp)}" alt=""><b>${i.name}</b><small>${pr.map((c) => fmt(c.plates) + ' × ' + c.it.r).join(' · ')}${t ? ' · ' + fmt(Math.round(t)) + ' ₪' + priceTag() : ''}</small></button>`;
  }).join('') : `<p class="cp-none">${T.cpPick}</p>`;
}
function cpIdeaApply(k) {
  const wl = cpWall(), i = CPI[k]; if (!wl || !i) return;
  cpPush();
  wl.comp = [...wl.comp.filter((p) => !inAct(wl, p)), ...i.comp.map((p) => Object.assign({}, p))];
  if (i.gap != null) wl.gap = i.gap; else if (i.k !== 'spaced') wl.gap = 0;
  $('#cpIdeas').hidden = true; selSet([]); cpCommit(); tap(0.45); toast(fill(T.ideaDone, { n: i.name }));
}
function cpFill(id) {   // fill the free width along the floor with this model, stacked to the top of the wall
  const wl = cpWall(), d = dimsOf(wl), it = BYID[id]; if (!it) return; cpPush();
  const w = it.w / 100, h = it.h / 100, busy = wl.comp.filter((o) => inAct(wl, o)).map((o) => { const [ow] = pieceSize(o); return [o.x, o.x + ow]; }).sort((a, b) => a[0] - b[0]);
  let x = 0;
  const free = (a, b) => !busy.some(([l, r]) => a < r - 0.005 && b > l + 0.005);
  while (x < d.w - 0.005) {
    if (free(x, x + Math.min(w, d.w - x))) { for (let y = 0; y < d.h - 0.005; y += h) wl.comp.push({ id, x: r3(x), y, rot: 0, l: wl.layer || 1 }); x += w + gapOf(wl); }
    else { const blk = busy.find(([l, r]) => x < r - 0.005 && x + w > l + 0.005); x = blk ? Math.max(x + 0.01, blk[1]) : x + 0.01; }
  }
  selSet([]); cpLoadFaces([id]).then(cpCommit); cpCommit(); tap(0.45);
}
function cpPieceAt(x, y) {
  const wl = cpWall(), ord = drawOrder(wl);
  for (let k = ord.length - 1; k >= 0; k--) { const i = ord[k], p = wl.comp[i], [w, h] = pieceSize(p); if (inAct(wl, p) && lyFree(wl, p) && x >= p.x && x <= p.x + w && y >= p.y && y <= p.y + h) return i; }   // only the active layer answers the finger
  return -1;
}
// laying with the finger: a tap lays one piece glued to its neighbour; dragging along the wall keeps laying pieces edge to
// edge up to the finger (sideways, or upwards for short pieces); holding the finger still keeps adding them one by one.
// No gaps: the first piece lines up on the nearest piece (or wall edge) on the left, the others follow it.
function rowAt(wl, y0, h, skip) {   // pieces that share the height band [y0, y0 + h]
  return wl.comp.filter((o, j) => { if ((skip && skip.has(j)) || !inAct(wl, o)) return false; const [, oh] = pieceSize(o); return o.y < y0 + h - 0.005 && o.y + oh > y0 + 0.005; });
}
function cpAnchor(id, fx, fy) {   // where a new piece lands for a tap at (fx, fy)
  const wl = cpWall(), d = dimsOf(wl), it = BYID[id], w = it.w / 100, h = it.h / 100;
  if (fx < -0.4 || fx > d.w + 0.4 || fy < -0.4 || fy > d.h + 0.4) return null;   // well outside the wall: nothing
  fx = clamp(fx, 0, d.w - 0.001); fy = clamp(fy, 0, d.h - 0.001);   // just outside an edge: lays at that edge
  // height: on the floor or on top of the pieces under the finger column
  let y = 0, under = -1; wl.comp.forEach((o, j) => { if (!inAct(wl, o)) return; const [ow, oh] = pieceSize(o); if (fx >= o.x - 0.001 && fx <= o.x + ow + 0.001 && o.y + oh <= fy + 0.02 && o.y + oh > y) { y = o.y + oh; under = j; } });
  // stacking only where a real piece fits: a thin strip left under the ceiling is a tap on the piece below (Raphael: "ca met les
  // lattes en haut")
  if (y > 0 && d.h - y < Math.max(0.3, h * 0.5)) return { pick: under };
  const row = rowAt(wl, y, h);
  let L = 0, R = d.w, hasL = false, hasR = false;
  for (const o of row) { const ow = pieceSize(o)[0]; if (o.x + ow <= fx + 0.001 && o.x + ow >= L) { L = o.x + ow; hasL = true; } if (o.x >= fx - 0.001 && o.x <= R) { R = o.x; hasR = true; } }
  if (row.some((o) => fx > o.x + 0.001 && fx < o.x + pieceSize(o)[0] - 0.001)) return null;
  const g = gapOf(wl);
  if (R - L < 0.01 || (hasL && hasR && R - L < w + (hasL ? g : 0) - 0.005)) return { gap: Math.max(0, R - L), w };   // too narrow: say by how much
  // never a gap: glued to the piece on the left (else the one on the right); on an empty row, on the 20 cm grid under the finger
  let x = hasL ? L + g : hasR ? R - w - g : Math.floor(fx / (w + g)) * (w + g);
  if (!hasL && hasR && x < 0) x = 0;
  return { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, w, h };
}
function cpFree(wl, x, y, w, h, skip) { return x < dimsOf(wl).w - 0.005 && x + w > 0.005 && y < dimsOf(wl).h - 0.005 && !wl.comp.some((o, j) => { if (skip.has(j) || !inAct(wl, o)) return false; const [ow, oh] = pieceSize(o); return x < o.x + ow - 0.005 && x + w > o.x + 0.005 && y < o.y + oh - 0.005 && y + h > o.y + 0.005; }); }
function cpStrokeTo(st, n, axis, dir) {   // the stroke holds its anchor + n more pieces along axis / dir
  const wl = cpWall(), a = st.a;
  wl.comp.length = st.base + 1;   // keep the anchor, rebuild the rest
  const own = new Set([st.base]); let k = 0, x = a.x, y = a.y;
  while (k < n) {
    if (axis === 'x') x += dir * (a.w + gapOf(wl)); else y += a.h;
    if (!cpFree(wl, x, y, a.w, a.h, own)) break;
    wl.comp.push({ id: st.id, x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, rot: 0, l: wl.layer || 1 }); own.add(wl.comp.length - 1); k++;
  }
  if (k > st.n) { tap(0.25); if (navigator.vibrate) try { navigator.vibrate(6); } catch (er) { /* fine */ } }
  st.n = k; st.axis = axis; st.dir = dir;
  return k === n;
}
function cpHold(st) {   // finger held still: one more piece every 220 ms, toward the free side
  st.timer = setTimeout(function step() {
    if (CP.drag !== st) return;
    let dir = st.dir || 1;
    if (!cpStrokeTo(st, st.n + 1, st.axis || 'x', dir) && !st.n) { dir = -dir; cpStrokeTo(st, 1, 'x', dir); }
    cpDraw(); cpUI();
    st.timer = setTimeout(step, 220);
  }, 420);
}
// fingers on the drawing. One finger: on a piece = pick it (and drag it, with the rest of the selection); on the wall = lay pieces
// (tap, slide, hold); in "Selection" mode a tap adds or removes a piece and a slide draws a frame. Two fingers: zoom and move the
// drawing. Mouse wheel: zoom.
const cpPts = new Map();
function cpZoomAt(wp, cx, cy) {   // keep the wall point wp under the screen point (cx, cy) at the current zoom
  const r = cpCv.getBoundingClientRect(), V = cpView0(), s = V.s0 * CP.zoom, W = cpCv.width, Hh = cpCv.height;
  CP.pan = [((cx - r.left) * V.dpr - (W - V.d.w * s) / 2 - wp[0] * s) / V.dpr, ((cy - r.top) * V.dpr - ((Hh - V.mb + V.m) / 2 + V.d.h * s / 2) + wp[1] * s) / V.dpr];
}
function cpView0() { const z = CP.zoom, p = CP.pan; CP.zoom = 1; CP.pan = [0, 0]; const v = cpView(); CP.zoom = z; CP.pan = p; v.m = 14 * v.dpr; v.mb = 26 * v.dpr; return v; }
function cpZoom(f, cx, cy) {
  CV = CV || cpView(); const r = cpCv.getBoundingClientRect();
  if (cx == null) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
  const wp = toWall(cx, cy); CP.zoom = clamp(CP.zoom * f, 1, 8);
  if (CP.zoom <= 1.001) CP.pan = [0, 0]; else cpZoomAt(wp, cx, cy);
  cpDraw();
}
cpCv.addEventListener('wheel', (e) => { if (!CP.open) return; e.preventDefault(); cpZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
cpCv.addEventListener('pointerdown', (e) => {
  if (!CP.open) return; CV = CV || cpView();
  cpPts.set(e.pointerId, [e.clientX, e.clientY]);
  try { cpCv.setPointerCapture(e.pointerId); } catch (er) { /* fine */ }
  if (cpPts.size === 2) {   // second finger: zoom / move, whatever the first one was doing is cancelled
    if (CP.drag) cpUp(e, true);
    const v = [...cpPts.values()], mx = (v[0][0] + v[1][0]) / 2, my = (v[0][1] + v[1][1]) / 2;
    CP.pinch = { d0: Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) || 1, z0: CP.zoom, wp: toWall(mx, my) }; return;
  }
  if (cpPts.size > 2) return;
  const [x, y] = toWall(e.clientX, e.clientY), i = cpPieceAt(x, y), wl = cpWall();
  if (CP.selMode) {
    CP.drag = { i: -4, box: null, b0: [x, y], base: new Set(CP.ms), hit: i, sx: e.clientX, sy: e.clientY, moved: false }; return;   // a tap toggles a piece, a slide draws a frame
  }
  if (i >= 0) {
    if (!CP.ms.has(i)) selSet([i]); else CP.sel = i;
    const grp = selIdx(), p = wl.comp[i];
    CP.drag = { i, grp, start: grp.map((j) => [wl.comp[j].x, wl.comp[j].y]), x0: p.x, y0: p.y, dx: x - p.x, dy: y - p.y, moved: false, sx: e.clientX, sy: e.clientY, snap: cpState(wl) };
    const dr0 = CP.drag; dr0.timer = setTimeout(() => { if (CP.drag === dr0 && !dr0.moved) { CP.tool = p.id; tap(0.3); if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) { /* fine */ } toast(fill(T.cpPicked, { r: BYID[p.id].r })); cpUI(); } }, 550);   // long press = pipette
    cpDraw(); cpUI(); return;
  }
  if (CP.ms.size) selSet([]);   // a tap on the empty wall lets the selection go and lays there
  if (actLock(wl)) { toast(T.cpLayLocked); cpDraw(); cpUI(); return; }
  if (!CP.tool || !BYID[CP.tool]) { toast(T.cpPick); cpDraw(); cpUI(); return; }
  const a = cpAnchor(CP.tool, x, y);
  if (a && a.pick != null) { if (a.pick >= 0) selSet([a.pick]); cpDraw(); cpUI(); return; }
  if (a && a.gap != null) { toast(fill(T.cpNarrow, { g: fmt(Math.round(a.gap * 100)), w: fmt(Math.round(a.w * 100)) })); cpDraw(); cpUI(); return; }
  if (!a) { toast(T.cpNoRoom); cpDraw(); cpUI(); return; }
  const snap = cpState(wl);
  wl.comp.push({ id: CP.tool, x: a.x, y: a.y, rot: 0, l: wl.layer || 1 });
  const st = { i: -2, id: CP.tool, a, base: wl.comp.length - 1, n: 0, axis: null, dir: 0, sx: e.clientX, sy: e.clientY, fx: x, snap, moved: false };
  CP.drag = st; cpLoadFaces([CP.tool]).then(() => { if (CP.drag !== st) cpCommit(); else cpDraw(); });
  tap(0.3); cpHold(st); cpDraw(); cpUI();
});
cpCv.addEventListener('pointermove', (e) => {
  if (cpPts.has(e.pointerId)) cpPts.set(e.pointerId, [e.clientX, e.clientY]);
  if (CP.pinch && cpPts.size >= 2) {
    const v = [...cpPts.values()], mx = (v[0][0] + v[1][0]) / 2, my = (v[0][1] + v[1][1]) / 2, dd = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]);
    CP.zoom = clamp(CP.pinch.z0 * dd / CP.pinch.d0, 1, 8); cpZoomAt(CP.pinch.wp, mx, my); cpDraw(); return;
  }
  const dr = CP.drag; if (!dr || dr.i === -1 || dr.i === -3) return;
  if (!dr.moved && dr.sx != null && Math.hypot(e.clientX - dr.sx, e.clientY - dr.sy) < 6) return;
  dr.moved = true;
  const [x, y] = toWall(e.clientX, e.clientY), wl = cpWall();
  if (dr.i === -4) {   // selection frame
    if (!dr.box) dr.box = [dr.b0[0], dr.b0[1], x, y];
    dr.box[2] = x; dr.box[3] = y;
    const [x0, x1] = [Math.min(dr.box[0], x), Math.max(dr.box[0], x)], [y0, y1] = [Math.min(dr.box[1], y), Math.max(dr.box[1], y)], s = new Set(dr.base);
    wl.comp.forEach((o, j) => { const [w, h] = pieceSize(o); if (inAct(wl, o) && lyFree(wl, o) && o.x < x1 && o.x + w > x0 && o.y < y1 && o.y + h > y0) s.add(j); });
    selSet([...s]); cpDraw(); return;
  }
  if (dr.i === -2) {   // laying stroke: as many pieces as it takes to reach the finger
    clearTimeout(dr.timer); dr.timer = null;
    const a = dr.a, dx = x - (a.x + a.w / 2), dy = y - (a.y + a.h / 2), d = dimsOf(wl);
    const vert = a.h < d.h - 0.01 && Math.abs(dy) * a.w > Math.abs(dx) * a.h * 1.4 && dy > 0;
    if (vert) cpStrokeTo(dr, Math.max(0, Math.round(dy / a.h)), 'y', 1);
    else cpStrokeTo(dr, Math.max(0, Math.round(Math.abs(dx) / (a.w + gapOf(wl)))), 'x', dx < 0 ? -1 : 1);
    cpDraw(); cpUI(); return;
  }
  // moving the picked piece and the rest of the selection with it; the picked one sticks to edges
  const skip = new Set(dr.grp), [sx, sy] = cpSnap(dr.i, x - dr.dx, y - dr.dy, skip), ddx = sx - dr.x0;
  let ddy = sy - dr.y0; for (const [, py] of dr.start) ddy = Math.max(ddy, -py);
  dr.grp.forEach((j, k) => { const o = wl.comp[j]; o.x = r3(dr.start[k][0] + ddx); o.y = r3(dr.start[k][1] + ddy); });
  cpDraw();
});
function cpUp(e, cancel) {
  if (e && e.pointerId != null) cpPts.delete(e.pointerId);
  if (CP.pinch) { if (cpPts.size < 2) CP.pinch = null; return; }
  const dr = CP.drag; CP.drag = null; if (!dr) return;
  clearTimeout(dr.timer);
  if (dr.i === -4) {
    if (!dr.moved && dr.hit >= 0 && !cancel) { const s = new Set(CP.ms); if (s.has(dr.hit)) s.delete(dr.hit); else s.add(dr.hit); selSet([...s]); tap(0.2); }
    cpDraw(); cpUI(); return;
  }
  if (dr.i === -2) {
    if (cancel) { cpRestore(cpWall(), dr.snap); cpCommit(); return; }
    CP.undo.push(dr.snap); if (CP.undo.length > 80) CP.undo.shift(); CP.redo = []; selSet([]); cpCommit(); return;
  }
  if (dr.i >= 0) {
    if (dr.moved && cancel) { cpRestore(cpWall(), dr.snap); cpCommit(); return; }
    if (dr.moved) { CP.undo.push(dr.snap); CP.redo = []; const out = cpDropOut(cpWall()); if (out) { selSet([]); toast(fill(T.cpOut, { n: fmt(out) })); } cpCommit(); tap(0.3); }
  }
}
cpCv.addEventListener('pointerup', (e) => cpUp(e, false));
cpCv.addEventListener('pointercancel', (e) => cpUp(e, true));
// the models: search, then groups (all, my selection, used on this wall, each category) and widths (Raphael 8/12/2026: "pas
// oblige de defiler un par un tous les modeles [...] des categories"); a grid of pictures with reference, size and price
function cpPalette() {
  const q = CP.q.trim().toLowerCase(), wl = cpWall();
  const used = [...new Set(wl.comp.map((p) => p.id))].map((id) => BYID[id]).filter(Boolean);
  const quick = E.quick.map((x) => BYID[x.id]).filter(Boolean);
  const groups = [['all', T.cpCatAll, [...new Set([...quick, ...ITEMS])]]];
  groups.unshift(['mine', T.matMine, matItems()]);
  if (!CP.catSet) CP.cat = MATS.w.length ? 'mine' : 'all';   // my materials open first until the visitor picks a group
  if (MYSEL.length) groups.push(['sel', T.cpCatSel, MYSEL]);
  if (used.length) groups.push(['used', T.cpCatUsed, used]);
  for (const c of E.cats) groups.push(['c:' + c.c, c.n, ITEMS.filter((it) => it.c === c.c)]);   // the kinds, then their sizes and colours (catFacets, as in the catalogue)
  if (!groups.some((g) => g[0] === CP.cat)) CP.cat = 'all';
  const F = catFacets(q ? ITEMS.filter((it) => (it.r + ' ' + it.n).toLowerCase().includes(q)) : groups.find((g) => g[0] === CP.cat)[2], CP.f), list = F.list, rows = catRows(F, CP.f, 'cp-chip');
  $('#cpCats').innerHTML = `<button type="button" class="cp-chip cp-qchip" data-cp="q" aria-label="${T.cpSearch}">⌕</button>` + (q ? '' : groups.map(([k, n, l]) => `<button type="button" class="cp-chip" data-cp-cat="${k}" aria-pressed="${k === CP.cat}">${k === 'mine' ? '★ ' : k === 'sel' ? '🛒 ' : ''}${n}<i>${fmt(l.length)}</i></button>`).join(''));
  $('#cpWidths').innerHTML = (rows.z ? `<div class="cp-frow">${rows.z}</div>` : '') + (rows.c ? `<div class="cp-frow">${rows.c}</div>` : '');
  $('#cpPal').innerHTML = list.length ? list.map((it) => `<div class="cp-itw"><button type="button" class="cp-it" data-cp-tool="${it.id}" aria-pressed="${CP.tool === it.id}" title="${it.n.replace(/"/g, '&quot;')}"><img src="${it.th}" alt="" loading="lazy"><b>${it.r}</b><small>${szLabel(it)}</small><small class="cp-pr">${it.p != null ? fmt(it.p) + ' ₪' : T.cpOnReq}</small></button>${peekBtn(it.id)}${starBtn(it.id)}</div>`).join('') : `<p class="cp-none">${!q && CP.cat === 'mine' && !matItems().length ? T.matEmpty : T.cpNone}${CP.f.z || CP.f.c ? ` <button type="button" class="cp-chip" data-cp-freset>${T.catReset}</button>` : ''}</p>`;
}
// layers list, top layer first like in drawing apps: pick (where new pieces go), name, count, show, lock, up, down, delete
const icoEye = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const icoLock = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
function cpLayersUI() {
  const wl = cpWall(), Ls = cpLayers(wl), esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  $('#cpLays').innerHTML = Ls.slice().reverse().map((L) => {
    const n = wl.comp.filter((p) => lid(p) === L.id).length, k = Ls.indexOf(L);
    return `<div class="cp-lay${L.id === wl.layer ? ' on' : ''}${L.on ? '' : ' off'}"><button type="button" class="cp-lpick" data-lay="pick" data-id="${L.id}" aria-pressed="${L.id === wl.layer}" aria-label="${T.cpLayAct}"></button>` +
      `<input class="cp-lname" data-lay-name="${L.id}" value="${esc(L.name)}" aria-label="${T.cpLayName}" maxlength="30"><span class="cp-lnum">${fmt(n)}</span>` +
      `<button type="button" class="cp-lb" data-lay="on" data-id="${L.id}" aria-pressed="${L.on}" aria-label="${T.cpLayShow}">${icoEye}</button>` +
      `<button type="button" class="cp-lb" data-lay="lock" data-id="${L.id}" aria-pressed="${!!L.lock}" aria-label="${T.cpLayLock}">${icoLock}</button>` +
      `<button type="button" class="cp-lb" data-lay="up" data-id="${L.id}" aria-label="${T.cpLayUp}"${k === Ls.length - 1 ? ' disabled' : ''}>↑</button>` +
      `<button type="button" class="cp-lb" data-lay="down" data-id="${L.id}" aria-label="${T.cpLayDown}"${k === 0 ? ' disabled' : ''}>↓</button>` +
      `<button type="button" class="cp-lb" data-lay="del" data-id="${L.id}" aria-label="${T.cpLayDel}"${Ls.length < 2 ? ' disabled' : ''}>✕</button></div>`;
  }).join('');
  $('#cpLayN').textContent = Ls.length > 1 ? fmt(Ls.length) : '';
}
function cpTabs() {
  for (const b of cpEl.querySelectorAll('[data-cp-tab]')) b.setAttribute('aria-selected', String(b.dataset.cpTab === CP.tab));
  for (const pn of cpEl.querySelectorAll('[data-pane]')) pn.hidden = pn.dataset.pane !== CP.tab;
  cpEl.classList.toggle('cp-min', CP.min);
}
// the studio is kept in this browser (Raphael 13/12/2026: "si je vais en arriere les murs modifies ne sont pas conserves"): every
// room's finishes and compositions, the room open last, and the visitor's own photo (picture + its analysis, in IndexedDB), so
// going back, reloading or coming back later finds everything as it was. The old composition key is still read.
const CKEY = 'kir-comp-v1', SKEY = 'kir-studio-v2';
const stLoad = () => { try { return JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch (er) { return {}; } };
let compSaveT = 0;
function compSave() {
  clearTimeout(compSaveT);
  compSaveT = setTimeout(() => {
    const r = ED.room; if (!r || !r.walls) return;
    try {
      const st = stLoad(); st.rooms = st.rooms || {}; st.last = r.id;
      if (r.touched || r.walls.some((wl) => wl.compOn)) st.rooms[r.id] = { w: r.walls.map((wl) => ({ it: wl.item ? wl.item.id : null, on: !!wl.compOn, c: wl.comp && wl.comp.length ? wl.comp : null, L: wl.layers || null, a: wl.layer || 1, mw: wl.mw || null, g: wl.gap || 0 })), mh: r.mh || null, t: Date.now() };
      localStorage.setItem(SKEY, JSON.stringify(st));
    } catch (er) { /* storage full or off: the studio simply lasts the visit */ }
  }, 400);
}
function compRestore(r) {
  if (!r || r.compRestored) return;
  r.compRestored = true;
  const st = stLoad(); let sv = st.rooms && st.rooms[r.id];
  if (!sv && r.id !== 'mine') { try { const old = (JSON.parse(localStorage.getItem(CKEY) || '{}'))[r.id]; if (old) sv = { w: old.map((o) => (o ? Object.assign({ on: true }, o) : null)) }; } catch (er) { sv = null; } }
  if (!sv || !sv.w) return;
  if (sv.mh) { r.mh = sv.mh; for (const wl of r.walls) { const k = wl.w / wl.h; wl.h = sv.mh; wl.w = k * sv.mh; } }
  const ids = []; let any = false;
  r.walls.forEach((wl, i) => {
    const o = sv.w[i]; if (!o) return;
    if (o.it !== undefined) { wl.item = o.it && BYID[o.it] ? BYID[o.it] : null; any = true; if (wl.item) ids.push(wl.item.id); }
    if (o.c && !(wl.comp && wl.comp.length)) { wl.comp = o.c.filter((p) => BYID[p.id]); wl.layers = o.L || null; wl.layer = o.a || 1; if (o.g) wl.gap = o.g; ids.push(...wl.comp.map((p) => p.id)); }
    if (o.mw) wl.mw = o.mw;
    wl.compOn = !!(o.on && wl.comp && wl.comp.length); if (wl.compOn) any = true;
  });
  if (!any) return;
  r.inited = true; r.touched = true; if (r === ED.def) ED.dirty = true;
  cpLoadFaces(ids).then(() => { for (const wl of r.walls) if (wl.compOn) compTexOf(wl); if (ED.room === r && ED.open) { edUniforms(); edUI(); } });
  if (ED.open) toast(T.edResumed);
}
// the visitor's photo, kept in IndexedDB: the picture as sent (or improved) and its analysis (typed arrays clone as they are)
let idbP = null;
function idb() { return idbP || (idbP = new Promise((res, rej) => { const q = indexedDB.open('kir-studio', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); })); }
async function idbDo(mode, fn) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); }
function mineSave(blob, r) {
  const keep = Object.assign({}, r); delete keep.debug; delete keep.refine;
  idbDo('readwrite', (os) => os.put({ blob, r: keep, t: Date.now() }, 'mine')).then(() => { ED.mineSaved = true; }).catch((er) => console.warn('photo not kept', er));
}
async function mineLoad() {
  try {
    const v = await idbDo('readonly', (os) => os.get('mine')); if (!v || !v.blob || !v.r) return null;
    const img = new Image(); img.src = URL.createObjectURL(v.blob); await img.decode();
    ED.rooms.mine = photoRoom(img, v.r); ED.rooms.mine.blob = v.blob; return ED.rooms.mine;
  } catch (er) { console.warn('photo not restored', er); return null; }
}
try { idbDo('readonly', (os) => os.count('mine')).then((n) => { ED.mineSaved = n > 0; }).catch(() => {}); } catch (er) { /* no IndexedDB */ }
// coming back to the studio: the room open last opens again (once per visit)
async function resumeLast() {
  if (ED.resumed) return; ED.resumed = true;
  const last = stLoad().last; if (!last || !ED.def || last === ED.def.id) return;
  try {
    let r = ED.rooms[last];
    if (!r && last === 'mine') { busy(T.edResuming, 0.5); r = await mineLoad(); busy(null); }
    else if (!r && (E.rooms || []).includes(last)) r = ED.rooms[last] = await preparedRoom(last);
    if (r && ED.open) edSetRoom(r);
  } catch (er) { busy(null); }
}
function cpUI() {
  const wl = cpWall(); if (!wl) return;
  cpWallsUI();
  const d = dimsOf(wl), idx = selIdx(), p = idx.length ? wl.comp[CP.sel] || wl.comp[idx[0]] : null;
  $('#cpTitle').textContent = fill(T.cpTitle, { w: wl.name });
  cpLayers(wl);
  if (document.activeElement !== $('#cpW')) $('#cpW').value = (wl.mw || Math.round(wl.w * 100) / 100).toFixed(2);
  if (document.activeElement !== $('#cpH')) $('#cpH').value = (ED.room.mh || Math.round(wl.h * 100) / 100).toFixed(2);
  $('#cpWT').textContent = wl.mw ? T.cpExact : T.cpEst; $('#cpWT').classList.toggle('ok', !!wl.mw);
  $('#cpHT').textContent = ED.room.mh ? T.cpExact : T.cpEst; $('#cpHT').classList.toggle('ok', !!ED.room.mh);
  $('#cpSel').hidden = !idx.length; $('#cpSelN').textContent = fill(T.cpSelN, { n: fmt(idx.length) });
  $('#cpSelMode').setAttribute('aria-pressed', String(CP.selMode)); $('#cpAll').disabled = !wl.comp.length; $('#cpAddN').disabled = !CP.tool;
  $('#cpUndo').disabled = !CP.undo.length; $('#cpRedo').disabled = !CP.redo.length; $('#cpClear').disabled = !wl.comp.length; $('#cpFill').disabled = !CP.tool; $('#cpRepeat').disabled = !wl.comp.length;
  const tl = BYID[CP.tool]; $('#cpTool').innerHTML = tl ? `<img src="${tl.th}" alt=""><span><b>${tl.r}</b> ${fmt(tl.w, 0)} × ${fmt(tl.h, 0)} ${T.cpCm}</span>` : '';
  const cnt = compCount(wl);
  const gaps = wl.comp.length ? cpGaps(wl) : [], gw = gaps.reduce((t, g) => t + g[1] - g[0], 0);
  $('#cpHint').textContent = CP.selMode ? T.cpSelModeHint : idx.length > 1 ? T.cpGrpHint : p ? T.cpSelHint : gw >= 0.005 ? fill(T.cpGapHint, { c: fmt(Math.round(gw * 100)) }) : T.cpTapWall;
  $('#cpSum').innerHTML = cnt.length ? cnt.map((c) => `<span><b>${fmt(c.plates)}</b> × ${c.it.r} · ${fmt(c.it.w, 0)} ${T.cpCm}${c.plates < c.n ? ' <small>' + fill(T.cpReuse, { n: fmt(c.n) }) + '</small>' : ''}${c.cut ? ' <small>' + fill(T.cpCut, { c: fmt(c.cut) }) + '</small>' : ''}</span>`).join('') + `<span class="cp-dim">${fill(T.edDims, { w: fmt(d.w, 2), h: fmt(d.h, 2) })} · ${d.exact ? T.edExactS : T.edEstS}</span>` : '';
  let tot = 0, ask = false; for (const c of cnt) { if (c.it.p != null) tot += c.plates * c.it.p; else ask = true; }
  $('#cpTotal').innerHTML = cnt.length ? fmt(Math.round(tot)) + ' ₪<small>' + priceTag().trim() + (ask ? ' ' + T.cpTotalQ : '') + '</small>' : '';   // the price basis under the number: the bar keeps room on a phone
  $('#cpGaps').innerHTML = [0, 1, 2, 3, 5].map((c) => `<button type="button" class="cp-chip" data-cp-gap="${c}" aria-pressed="${Math.round(gapOf(wl) * 100) === c}">${c ? fmt(c) + ' ' + T.cpCm : T.cpGapNone}</button>`).join('');
  cpPalette(); cpLayersUI(); cpTabs();
}
// the laying plan as a picture to send (client, installer): the whole wall, its size, the count per model and the total
async function cpPlan() {
  const wl = cpWall(); if (!wl || !wl.comp.length) { toast(T.cpEmpty); return; }
  const keep = [CP.zoom, CP.pan, CP.ms, CP.sel]; CP.zoom = 1; CP.pan = [0, 0]; CP.ms = new Set(); CP.sel = -1; cpDraw();
  const src = cpCv, d = dimsOf(wl), cnt = compCount(wl), W = 1600, pad = 48, k = (W - 2 * pad) / src.width, dh = Math.round(src.height * k);
  const out = document.createElement('canvas'), lh = 40; out.width = W; out.height = 150 + dh + 40 + cnt.length * lh + 110;
  const g = out.getContext('2d'), rtl = !!E.rtl, X = (x) => (rtl ? W - x : x);
  g.fillStyle = '#17140f'; g.fillRect(0, 0, out.width, out.height); g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = 'left';
  g.fillStyle = '#f2eadd'; g.font = '600 46px Georgia, serif'; g.textAlign = rtl ? 'right' : 'left'; g.fillText(fill(T.cpPlanTitle, { w: wl.name }), X(pad), 78);
  g.fillStyle = '#cda56b'; g.font = '600 28px system-ui, sans-serif'; g.fillText(fill(T.edDims, { w: fmt(d.w, 2), h: fmt(d.h, 2) }) + ' · ' + (d.exact ? T.edExactS : T.edEstS), X(pad), 122);
  g.drawImage(src, pad, 150, W - 2 * pad, dh);
  let y = 150 + dh + 58, tot = 0, ask = false;
  g.font = '500 28px system-ui, sans-serif';
  for (const c of cnt) {
    if (c.it.p != null) tot += c.plates * c.it.p; else ask = true;
    g.fillStyle = '#f2eadd'; g.fillText(`${fmt(c.plates)} × ${c.it.r} · ${fmt(c.it.w, 0)} × ${fmt(c.it.h, 0)} ${T.cpCm}${c.cut ? ' · ' + fill(T.cpCut, { c: fmt(c.cut) }) : ''}`, X(pad), y);
    g.fillStyle = '#b9ac98'; g.textAlign = rtl ? 'left' : 'right'; g.fillText(c.it.p != null ? fmt(c.plates * c.it.p) + ' ₪' : T.cpOnReq, X(W - pad), y); g.textAlign = rtl ? 'right' : 'left';
    y += lh;
  }
  g.fillStyle = '#cda56b'; g.font = '700 34px system-ui, sans-serif'; g.fillText(T.cpPlanTotal + ' : ' + fmt(Math.round(tot)) + ' ₪' + priceTag() + (ask ? ' ' + T.cpTotalQ : ''), X(pad), y + 24);
  if (HT) { g.fillStyle = '#b9ac98'; g.font = '500 24px system-ui, sans-serif'; g.fillText(fill(T.edHTNote, { v: fmt(E.vat || 18) }), X(pad), y + 62); }
  g.fillStyle = '#8c826f'; g.font = '400 22px system-ui, sans-serif'; g.fillText(T.cpPlanFoot, X(pad), out.height - 30);
  [CP.zoom, CP.pan, CP.ms, CP.sel] = keep; cpDraw();
  const blob = await new Promise((r) => out.toBlob(r, 'image/png'));
  if (!blob) { toast(T.error); return; }
  const name = 'plan-' + String(wl.name).toLowerCase().replace(/[^a-z0-9\u0590-\u05ff]+/gi, '-') + '.png', file = new File([blob], name, { type: 'image/png' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: fill(T.cpPlanTitle, { w: wl.name }) }); return; } }
  catch (er) { if (er && er.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast(T.cpPlanDone);
}
async function cpOpen() {
  const w0 = toolWall(); if (w0 == null) return;
  CP.open = true; cpEl.hidden = false;
  if (history.pushState) history.pushState({ ed: 1, cp: 1 }, '', location.pathname + location.search + '#compose');
  await cpLoadWall(w0);
}
async function cpLoadWall(i) {
  CP.wall = i; const wl = cpWall();
  if (!wl.comp) wl.comp = [];
  // always a model in hand (no blank taps): the wall's model, the last one used, else the first quick model
  if (wl.item) CP.tool = wl.item.id;
  else if (!CP.tool || !BYID[CP.tool]) CP.tool = (wl.comp[wl.comp.length - 1] || {}).id || (MYSEL[0] && MYSEL[0].id) || (ED.recent[0] && ED.recent[0].id) || (E.quick[0] && E.quick[0].id) || ITEMS[0].id;
  cpLayers(wl);
  selSet([]); CP.selMode = false; CP.zoom = 1; CP.pan = [0, 0]; CP.undo = []; CP.redo = [];
  cpUI(); requestAnimationFrame(cpDraw);
  await cpLoadFaces(wl.comp.map((p) => p.id).concat(CP.tool ? [CP.tool] : [])); cpDraw();
}
// the walls of the room above the drawing (Raphael 13/12: "je ne vois pas la possibilite de toucher a l'autre mur, et des fois
// je veux laisser un mur vide"): one tap composes another wall, the current one is kept as it is
function cpWallsUI() {
  const r = ED.room, el = $('#cpWalls'); if (!r || !el) return;
  const look = (w) => (w.compOn && w.comp && w.comp.length ? BYID[w.comp[w.comp.length - 1].id] : w.item) || null;
  const cur = cpWall(), bare = !cur || (!(cur.comp && cur.comp.length) && !cur.item);
  el.innerHTML = r.walls.map((w, i) => {
    const it = look(w), st = w.compOn && w.comp && w.comp.length ? T.cpWallComp : it ? it.r : T.cpWallEmpty, th = wallThumb(r, w);
    return `<button type="button" class="chip plain cp-wl" data-cp-wall="${i}" aria-pressed="${i === CP.wall}">${th ? `<i class="cp-wlp" style="background-image:url('${th}')"></i>` : '<i class="cp-wl0"></i>'}<span><b>${w.name}</b><small>${st}</small></span></button>`;
  }).join('') + `<button type="button" class="chip plain cp-wl-empty" data-cp="wallempty"${bare ? ' disabled' : ''}>${T.cpWallLeave}</button>`;
}
// the wall itself in the room photo (Raphael 13/12: "un apercu du mur, pas l'apercu du panneau"): its part of the photo, the rest
// dimmed, the wall outlined; kept until its corners move
function wallThumb(r, w) {
  const key = JSON.stringify(w.q); if (w.thumb && w.thumbK === key) return w.thumb;
  const img = r.src || (r.photo && r.photo.image); if (!img || !r.W) return '';
  const TW = 120, TH = 76, xs = w.q.map((p) => p[0]), ys = w.q.map((p) => p[1]);
  let x0 = clamp(Math.min(...xs), 0, r.W), x1 = clamp(Math.max(...xs), 0, r.W), y0 = clamp(Math.min(...ys), 0, r.H), y1 = clamp(Math.max(...ys), 0, r.H);
  // widen the box to the thumbnail's shape, inside the photo
  const bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
  if (bw / bh < TW / TH) { const nw = Math.min(r.W, bh * TW / TH), cx = (x0 + x1) / 2; x0 = clamp(cx - nw / 2, 0, r.W - nw); x1 = x0 + nw; }
  else { const nh = Math.min(r.H, bw * TH / TW), cy = (y0 + y1) / 2; y0 = clamp(cy - nh / 2, 0, r.H - nh); y1 = y0 + nh; }
  try {
    const c = document.createElement('canvas'); c.width = TW; c.height = TH; const g = c.getContext('2d'), k = (img.naturalWidth || img.width) / r.W;
    g.drawImage(img, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, 0, 0, TW, TH);
    const P = w.q.map(([x, y]) => [(x - x0) * TW / (x1 - x0), (y - y0) * TH / (y1 - y0)]), path = () => { g.beginPath(); P.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    g.save(); g.beginPath(); g.rect(0, 0, TW, TH); P.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = 'rgba(10,8,6,.62)'; g.fill('evenodd'); g.restore();
    path(); g.strokeStyle = '#cda56b'; g.lineWidth = 2.5; g.stroke();
    w.thumb = c.toDataURL('image/jpeg', 0.82); w.thumbK = key; return w.thumb;
  } catch (e) { return ''; }
}
async function cpSwitch(i) {
  if (i === CP.wall || !ED.room || !ED.room.walls[i]) return;
  const cur = cpWall(); if (cur) { cur.compOn = cur.comp.length > 0; compTexOf(cur); }
  ED.sel = new Set([i]); ED.applied = false; tap(0.3);
  await cpLoadWall(i); edUniforms(); edUI(); compSave();
}
function cpClose(fromPop) {
  if (!CP.open) return;
  if (fromPop !== true && history.state && history.state.cp) { history.back(); return; }   // the popstate comes back here
  CP.open = false; cpEl.hidden = true; CP.drag = null; const wl = cpWall(); if (wl) { wl.compOn = wl.comp.length > 0; compTexOf(wl); } edUniforms(); edUI(); compSave(); }
$('#edCompBtn').addEventListener('click', cpOpen);
$('#cpBack').addEventListener('click', () => cpClose());
$('#cpQ').addEventListener('input', (e) => { CP.q = e.target.value; cpPalette(); });
$('#cpLays').addEventListener('change', (e) => { const el = e.target.closest('[data-lay-name]'); if (!el) return; const wl = cpWall(), L = cpLayers(wl).find((x) => x.id === +el.dataset.layName); if (!L) return; const v = el.value.trim().slice(0, 30); if (v && v !== L.name) { cpPush(); L.name = v; cpCommit(); } else el.value = L.name; });
$('#cpAlpha').addEventListener('input', (e) => { CP.alpha = clamp(+e.target.value / 100, 0.2, 1); cpDraw(); });
// view over the drawing: the photo layer's strength and the render preview (light of the photo, furniture solid), kept on the device
CP.photo = clamp(+CPV.photo || 0, 0, 1); CP.preview = !!CPV.preview;
const cpViewSave = () => { try { localStorage.setItem('kir-cp-view', JSON.stringify({ photo: CP.photo, preview: CP.preview })); } catch (e) { /* private mode */ } };
const cpViewUI = () => { $('#cpPhoto').value = String(Math.round(CP.photo * 100)); $('#cpPhotoV').textContent = Math.round(CP.photo * 100) + ' %'; $('#cpPrev').setAttribute('aria-pressed', String(CP.preview)); };
$('#cpPhoto').addEventListener('input', (e) => { CP.photo = clamp(+e.target.value / 100, 0, 1); cpViewUI(); cpDraw(); });
$('#cpPhoto').addEventListener('change', cpViewSave);
$('#cpPrev').addEventListener('click', () => { CP.preview = !CP.preview; cpViewSave(); cpViewUI(); tap(0.25); cpDraw(); });
cpViewUI();
addEventListener('resize', () => { if (CP.open) cpDraw(); });
cpEl.addEventListener('click', (e) => {
  const idea = e.target.closest('[data-idea]'); if (idea) { cpIdeaApply(+idea.dataset.idea); return; }
  const swl = e.target.closest('[data-cp-wall]'); if (swl) { cpSwitch(+swl.dataset.cpWall); return; }
  const cat = e.target.closest('[data-cp-cat]'); if (cat) { CP.cat = cat.dataset.cpCat; CP.catSet = true; cpPalette(); $('#cpPal').scrollTop = 0; return; }
  const fz = e.target.closest('[data-fz]'); if (fz) { CP.f.z = fz.dataset.fz === CP.f.z ? '' : fz.dataset.fz; cpPalette(); $('#cpPal').scrollTop = 0; return; }
  const fc = e.target.closest('[data-fc]'); if (fc) { CP.f.c = fc.dataset.fc === CP.f.c ? '' : fc.dataset.fc; cpPalette(); $('#cpPal').scrollTop = 0; return; }
  if (e.target.closest('[data-cp-freset]')) { CP.f = { z: '', c: '' }; cpPalette(); return; }
  const gp = e.target.closest('[data-cp-gap]');
  if (gp) { const wl = cpWall(), v = +gp.dataset.cpGap / 100; if (v === gapOf(wl)) return; cpPush(); wl.gap = v; const out = cpRespace(wl); cpCommit(); toast(fill(T.cpGapDone, { c: fmt(v * 100) }) + (out ? ' · ' + fill(T.cpOut, { n: fmt(out) }) : '')); return; }
  const tb = e.target.closest('[data-cp-tab]');
  if (tb) { const k = tb.dataset.cpTab; if (k === CP.tab) CP.min = !CP.min; else { CP.tab = k; CP.min = false; } cpTabs(); requestAnimationFrame(cpDraw); return; }   // the open tab again folds the panel (bigger wall)
  const ly = e.target.closest('[data-lay]');
  if (ly && !ly.disabled) {
    const wl = cpWall(), Ls = cpLayers(wl), id = +ly.dataset.id, L = Ls.find((x) => x.id === id), k = Ls.indexOf(L), op = ly.dataset.lay; if (!L) return;
    if (op === 'pick') { wl.layer = id; selSet([]); cpUI(); cpDraw(); toast(fill(T.cpLayNow, { n: L.name })); return; }
    if (op === 'del') { const n = wl.comp.filter((p) => lid(p) === id).length; if (n && !confirm(fill(T.cpLayDelQ, { n: L.name, c: fmt(n) }))) return; }
    cpPush();
    if (op === 'on') { L.on = !L.on; selSet([]); }
    else if (op === 'lock') { L.lock = !L.lock; selSet([]); }
    else if (op === 'up' && k < Ls.length - 1) { Ls.splice(k, 1); Ls.splice(k + 1, 0, L); }
    else if (op === 'down' && k > 0) { Ls.splice(k, 1); Ls.splice(k - 1, 0, L); }
    else if (op === 'del') { Ls.splice(k, 1); wl.comp = wl.comp.filter((p) => lid(p) !== id); selSet([]); if (wl.layer === id) wl.layer = Ls[Ls.length - 1].id; toast(fill(T.cpLayGone, { n: L.name })); }
    cpCommit(); return;
  }
  const t = e.target.closest('[data-cp-tool]');
  if (t) {   // a model: in hand; with a selection, every selected piece takes it
    const id = t.dataset.cpTool, wl0 = cpWall(), idx = selIdx().filter((i) => wl0.comp[i].id !== id);
    CP.tool = id; cpLoadFaces([id]).then(() => { if (idx.length) cpCommit(); else cpDraw(); });
    if (idx.length) { cpPush(); for (const i of idx) wl0.comp[i].id = id; cpCommit(); toast(fill(T.cpChanged, { r: BYID[id].r })); } else cpUI();
    return;
  }
  const b = e.target.closest('[data-cp]'); if (!b || b.disabled) return;
  const wl = cpWall(), a = b.dataset.cp, idx = selIdx();
  if (a === 'undo' && CP.undo.length) { CP.redo.push(cpState(wl)); cpRestore(wl, CP.undo.pop()); selSet([]); cpCommit(); }
  else if (a === 'redo' && CP.redo.length) { CP.undo.push(cpState(wl)); cpRestore(wl, CP.redo.pop()); selSet([]); cpCommit(); }
  else if (a === 'wallempty') { if (!wl.comp.length && !wl.item) return; if (!confirm(T.cpWallLeaveQ)) return; cpPush(); wl.comp = []; wl.item = null; selSet([]); cpCommit(); toast(T.cpWallLeft); }
  else if (a === 'clear' && wl.comp.length) { if (!confirm(T.cpConfirmClear)) return; cpPush(); wl.comp = []; selSet([]); cpCommit(); toast(T.cpCleared); }
  else if (a === 'fill' && CP.tool) cpFill(CP.tool);
  else if (a === 'repeat') cpRepeat();
  else if (a === 'addn') cpAddN(CP.tool, clamp(parseInt($('#cpN').value, 10) || 1, 1, 200));
  else if (a === 'selmode') { CP.selMode = !CP.selMode; tap(0.25); cpUI(); }
  else if (a === 'all') { selSet(wl.comp.map((_, i) => i).filter((i) => inAct(wl, wl.comp[i]) && lyFree(wl, wl.comp[i]))); cpDraw(); cpUI(); }
  else if (a === 'none') { selSet([]); CP.selMode = false; cpDraw(); cpUI(); }
  else if (a === 'q') { cpEl.classList.toggle('q-on'); if (cpEl.classList.contains('q-on')) $('#cpQ').focus(); else { $('#cpQ').value = ''; CP.q = ''; cpPalette(); } }
  else if (a === 'zin') cpZoom(1.4);
  else if (a === 'zout') cpZoom(1 / 1.4);
  else if (a === 'zfit') { CP.zoom = 1; CP.pan = [0, 0]; cpDraw(); }
  else if (a === 'plan') cpPlan();
  else if (a === 'ideas') cpIdeas();
  else if (a === 'ideasx') $('#cpIdeas').hidden = true;
  else if (a === 'laynew' || a === 'laydup') {   // a new empty layer on top, or a copy of the active one (a variant to compare)
    const Ls = cpLayers(wl), id = Math.max(...Ls.map((x) => x.id)) + 1, src = Ls.find((x) => x.id === wl.layer);
    cpPush();
    const L = { id, name: a === 'laydup' ? fill(T.cpLayCopy, { n: src.name }) : fill(T.cpLayerN, { n: Ls.length + 1 }), on: true, lock: false };
    Ls.push(L);
    if (a === 'laydup') { for (const p of wl.comp.filter((o) => lid(o) === src.id)) wl.comp.push(Object.assign({}, p, { l: id })); src.on = false; toast(T.cpLayDupDone); }
    wl.layer = id; selSet([]); cpCommit();
  }
  else if (!idx.length) return;
  else if (a === 'dup') cpInsert(idx, 1);
  else if (a === 'x4') cpInsert(idx, 4);
  else if (a === 'center') {   // the selection centred along the wall
    const d = dimsOf(wl), x0 = Math.min(...idx.map((i) => wl.comp[i].x)), x1 = Math.max(...idx.map((i) => wl.comp[i].x + pieceSize(wl.comp[i])[0]));
    cpMoveSel(r3((d.w - (x1 - x0)) / 2 - x0)); toast(T.cpCentered);
  }
  else if (a === 'take') { const p = wl.comp[CP.sel] || wl.comp[idx[0]]; CP.tool = p.id; toast(fill(T.cpPicked, { r: BYID[p.id].r })); cpUI(); }
  else if (a === 'rot') { cpPush(); for (const i of idx) wl.comp[i].rot = wl.comp[i].rot ? 0 : 1; cpCommit(); }
  else if (a === 'del') {
    if (idx.length > 3 && !confirm(fill(T.cpDelQ, { n: fmt(idx.length) }))) return;
    cpPush(); const s = new Set(idx); wl.comp = wl.comp.filter((_, i) => !s.has(i)); selSet([]); CP.selMode = false; cpCommit(); toast(fill(T.cpDeletedN, { n: fmt(idx.length) }));
  }
  else if (a === 'left' || a === 'right') cpMoveSel(a === 'left' ? -0.01 : 0.01);
  else if (a === 'left10' || a === 'right10') cpMoveSel(a === 'left10' ? -0.1 : 0.1);
});
for (const [id, set] of [['cpW', (wl, v) => { wl.mw = v; }], ['cpH', (wl, v) => { const r = ED.room; r.mh = v; if (v) for (const w of r.walls) { const a = w.w / w.h; w.h = v; w.w = a * v; } }]]) {
  $('#' + id).addEventListener('change', (e) => {
    const wl = cpWall(), raw = e.target.value.trim(), v = parseFloat(raw.replace(',', '.'));
    if (raw === '') set(wl, null); else if (!(v >= (id === 'cpH' ? 1.8 : 0.3) && v <= (id === 'cpH' ? 8 : 40))) { toast(T.edMeasBad); cpUI(); return; } else set(wl, Math.round(v * 100) / 100);
    cpCommit();
  });
}
addEventListener('keydown', (e) => {
  if (!CP.open || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); cpEl.querySelector(e.shiftKey ? '[data-cp=redo]' : '[data-cp=undo]').click(); }
  else if ((k === 'delete' || k === 'backspace') && selIdx().length) { e.preventDefault(); cpEl.querySelector('[data-cp=del]').click(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'a') { e.preventDefault(); cpEl.querySelector('[data-cp=all]').click(); }
  else if (k === 'arrowleft' || k === 'arrowright') { if (selIdx().length) { e.preventDefault(); cpMoveSel((k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 0.1 : 0.01)); } }
  else if (k === 'escape') { if (selIdx().length || CP.selMode) { selSet([]); CP.selMode = false; cpDraw(); cpUI(); } else cpClose(); }
});
// measures: room height (all walls, also the drawing scale), real width of the selected wall, cutting margin
const measEls = () => ({ el: $('#edMeas'), h: $('#edMeasH'), w: $('#edMeasW'), wl: $('#edMeasWL'), wt: $('#edMeasWT'), waste: $('#edWaste'), note: $('#edMeasNote'), fa: $('#edMeasF'), fal: $('#edMeasFL') });
function edMeasUI(exact) {
  const { el: measEl, h: measH, w: measW, wl: measWL, wt: measWT, waste: measWaste, note: measNote } = measEls();
  if (!measEl) return;
  // option B: the width of the chosen wall and the height stay in view under the swatches (the floor: its area); the cutting
  // margin and the advice open from the menu (Measures and margin)
  const r = ED.room; measEl.hidden = !ED.meas || !r;
  if (!r) return;
  if (document.activeElement !== measH) measH.value = r.mh ? r.mh : '';
  measH.placeholder = fmt(r.walls[0].h, 2);
  const ws = wallSel(), one = ws.length === 1 && !ED.sel.has(FL) ? r.walls[ws[0]] : null, fls = measEls(), onF = ED.sel.has(FL) && hasFloor(r);
  measWL.hidden = !one;
  $('#edMeasHL').hidden = onF;
  if (fls.fal) { fls.fal.hidden = !onF; if (onF) { if (document.activeElement !== fls.fa) fls.fa.value = r.floor.ma || ''; fls.fa.placeholder = fmt(r.floor.w * r.floor.d, 1); } }
  if (one) {
    measWT.textContent = T.edDimW;
    if (document.activeElement !== measW) measW.value = one.mw ? one.mw : '';
    measW.placeholder = fmt(one.w, 2);
  }
  measWaste.value = String(wasteOf());
  measNote.textContent = (exact ? T.edMeasOk : T.edMeasTip) + (r.walls.some((w) => w.mw) || one ? '' : ' ' + T.edMeasPick);
}
const num = (v) => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : NaN; };
{
  const { el: measEl, h: measH, w: measW, waste: measWaste } = measEls();
  if (measEl) {
  measH.addEventListener('change', () => {
    const r = ED.room, v = num(measH.value);
    if (!r) return;
    if (measH.value.trim() === '') { r.mh = null; edUI(); return; }
    if (!(v >= 1.8 && v <= 8)) { toast(T.edMeasBad); measH.value = r.mh || ''; return; }
    r.mh = Math.round(v * 100) / 100;
    for (const wl of r.walls) { const a = wl.w / wl.h; wl.h = r.mh; wl.w = a * r.mh; }   // the drawing follows the real height
    edUniforms(); edUI(); toast(T.edSaved);
  });
  measW.addEventListener('change', () => {
    const r = ED.room, ws = wallSel(); if (!r || ws.length !== 1) return;
    const wl = r.walls[ws[0]], v = num(measW.value);
    if (measW.value.trim() === '') { wl.mw = null; edUI(); return; }
    if (!(v >= 0.3 && v <= 40)) { toast(T.edMeasBad); measW.value = wl.mw || ''; return; }
    wl.mw = Math.round(v * 100) / 100; edUI(); toast(T.edSaved);
  });
  measWaste.addEventListener('change', () => { if (ED.room) { ED.room.waste = +measWaste.value; edUI(); } });
  const fa = $('#edMeasF');
  if (fa) fa.addEventListener('change', () => {   // the floor's real area (m²): exact quantities instead of the visible extent
    const r = ED.room; if (!hasFloor(r)) return;
    const v = num(fa.value);
    if (fa.value.trim() === '') { r.floor.ma = null; edUI(); return; }
    if (!(v >= 1 && v <= 2000)) { toast(T.edMeasBad); fa.value = r.floor.ma || ''; return; }
    r.floor.ma = Math.round(v * 10) / 10; edUI(); toast(T.edSaved);
  });
  }
}
// the room as a cart (Raphael 8/12/2026: "remplir directement un panier avec tout ca"): every model laid, with the quantity the
// quote shows (composed walls: plates to order; plain walls: pieces with the cutting margin). The cart (kir-list-v1, slug ->
// quantity, shared with the shop pages) takes these quantities; then the cart page turns it into a quote request.
function roomCart() {
  const r = ED.room, out = new Map(); if (!r) return out;
  const add = (it, q) => { if (!it || !it.s || !(q > 0)) return; const e = out.get(it.s) || { it, q: 0 }; e.q += q; out.set(it.s, e); };
  for (const wl of r.walls) {
    if (wl.compOn && wl.comp && wl.comp.length) { for (const c of compCount(wl)) add(c.it, c.plates); }
    else if (wl.item) add(wl.item, piecesOf(wl, wl.item));
  }
  return out;
}
const cartUrl = () => new URL('../cart/', location.href).href;
function edToCart() {
  const lines = roomCart(); if (!lines.size) { toast(T.edCartNone); return; }
  let cart = {}; try { cart = JSON.parse(localStorage.getItem('kir-list-v1')) || {}; } catch (e) { cart = {}; }
  for (const [slug, e] of lines) cart[slug] = e.q;   // the room's quantity replaces the old one: a second tap never doubles it
  try { localStorage.setItem('kir-list-v1', JSON.stringify(cart)); } catch (e) { toast(T.error); return; }
  ED.inCart = JSON.stringify([...lines].map(([k, e]) => [k, e.q]));
  toast(fill(T.edCartDone, { n: fmt(lines.size) })); tap(0.5); edCartUI();
}
function edCartUI() {   // the button turns into "see the cart" while the cart holds exactly this room
  const b = $('#edCart'); if (!b) return;
  const lines = roomCart(), now = JSON.stringify([...lines].map(([k, e]) => [k, e.q])), done = ED.inCart === now && lines.size > 0;
  b.textContent = done ? T.edQuoteSee : T.edQuote; b.dataset.go = done ? '1' : '';
  b.disabled = !lines.size;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('#edCart, [data-cp="cart"]'); if (!b) return;
  if (b.id === 'edCart' && b.dataset.go) { location.href = cartUrl(); return; }
  edToCart();
});
let toastT = 0;
function toast(s) { const el = $('#edToast'); el.textContent = s; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 1800); }
// view: the photo covers the stage (the screen above the panel on a phone, beside it on a wide screen); drag pans it
function edView() {
  const W = innerWidth, H = innerHeight, r = ED.room, p = edPanel.getBoundingClientRect();
  let sx0 = 0, sw = W, sh = H;
  if (W >= 900) { if (p.left > W / 2) sw = p.left - 12; else { sx0 = p.right + 12; sw = W - sx0; } }
  else sh = Math.max(120, p.top);
  let cover = Math.max(sw / r.W, sh / r.H);
  if (sw / (cover * r.W) < 0.86) cover = sw / (0.86 * r.W);   // on a phone keep most of the photo width in view
  const sc = cover * ED.zoom, hw = sw / 2 / sc, hh = sh / 2 / sc;
  ED.cover = cover;
  if (ED.fix < 0) {
    ED.c[0] = r.W > 2 * hw ? clamp(ED.c[0], hw, r.W - hw) : r.W / 2;
    ED.c[1] = r.H > 2 * hh ? clamp(ED.c[1], hh, r.H - hh) : r.H / 2;
  }
  const scx = sx0 + sw / 2, scy = sh / 2;
  ED.sc = sc; ED.stage = { sx0, sw, sh };
  ED.goal.set((ED.c[0] - scx / sc) / r.W, 1 - (ED.c[1] + (H - scy) / sc) / r.H, W / (sc * r.W), H / (sc * r.H));
}
function toPhoto(X, Y) { const r = ED.room, w = ED.win; return [(w.x + X / innerWidth * w.z) * r.W, (1 - (w.y + (1 - Y / innerHeight) * w.w)) * r.H]; }
function toScreen(px, py) { const r = ED.room, w = ED.win; return [(px / r.W - w.x) / w.z * innerWidth, (1 - (1 - py / r.H - w.y) / w.w) * innerHeight]; }
function wallAt(px, py) {
  const r = ED.room, mk = r.mk, x = Math.floor(px / r.W * mk.w);
  if (x < 0 || x >= mk.w) return -1;
  if (hasFloor(r)) {   // a tap on the floor itself picks the floor
    const fk = r.floor.mk, fx = Math.floor(px / r.W * fk.w), fy = Math.floor(py / r.H * fk.h), y0 = Math.floor(py / r.H * mk.h);
    if (fx >= 0 && fx < fk.w && fy >= 0 && fy < fk.h && y0 >= 0 && y0 < mk.h) {
      let wv = 0; for (let i = 0; i < r.walls.length; i++) wv = Math.max(wv, mk.d[(y0 * mk.w + x) * 4 + i]);
      const fv = fk.d[(fy * fk.w + fx) * 4]; if (fv > 110 && fv >= wv) return FL;
    }
  }
  // a tap on furniture standing against a wall picks that wall: look straight up for the first wall pixel
  for (let y = Math.floor(py / r.H * mk.h), stop = y - mk.h * 0.35; y >= 0 && y >= stop; y--) {
    if (y >= mk.h) continue;
    let best = -1, bv = 110;
    for (let i = 0; i < r.walls.length; i++) { const v = mk.d[(y * mk.w + x) * 4 + i]; if (v > bv) { bv = v; best = i; } }
    if (best >= 0) return best;
  }
  return -1;
}
function edFocusWall(i) {
  const t = tOf(ED.room, i), a = t && t.anchor; if (!a) return;
  const [X] = toScreen(a[0], a[1]), s = ED.stage;
  if (X < s.sx0 + 60 || X > s.sx0 + s.sw - 60) ED.c[0] = a[0];
}
function edSelect(i) {
  const r = ED.room;
  if (i === FL && !hasFloor(r)) return;
  if (i === 'all') { ED.sel = wallSel().length === r.walls.length ? new Set() : new Set(r.walls.map((_, k) => k)); ED.applied = false; }
  else if (i < 0) ED.sel.clear();
  else if (i === FL || ED.sel.has(FL)) { ED.sel = ED.sel.has(i) && !ED.applied ? new Set() : new Set([i]); ED.applied = false; }   // the floor is chosen on its own
  else if (ED.applied) { ED.sel = new Set([i]); ED.applied = false; }
  else if (ED.sel.has(i)) ED.sel.delete(i);
  else ED.sel.add(i);
  ED.touched = true; tap(0.3);
  edUniforms(); edUI();
  if (typeof i === 'number' && i >= 0 && ED.sel.has(i)) edFocusWall(i);
}
async function edApply(it) {
  const r = ED.room; let targets = wallSel();
  if (!targets.length) { targets = r.walls.map((_, i) => i); toast(T.edAllApplied); if (ED.sel.has(FL)) ED.sel = new Set(targets); }
  for (const i of targets) { r.walls[i].item = it; r.walls[i].compOn = false; if (it) ED.rev[i] = 0; }
  r.touched = true;   // a plain finish replaces the composition (kept for later)
  if (it && !E.quick.some((q) => q.id === it.id)) ED.recent = [it, ...ED.recent.filter((x) => x.id !== it.id)].slice(0, 4);
  ED.applied = true; ED.dirty = true; ED.touched = true; tap(0.45);
  edUniforms(); edUI();
  if (it && !faceTex[it.id]) { try { await faceOf(it.id); } catch (e) { /* keep the photo */ } for (const i of targets) ED.rev[i] = 0; if (ED.open) edUniforms(); }
}
async function edApplyFloor(f) {
  const r = ED.room; if (!hasFloor(r)) return;
  if (f) { ED.fc[f.fk] = f; ED.fk = f.fk; }
  r.floor.item = f; ED.sel = new Set([FL]); ED.applied = true; ED.dirty = true; ED.touched = true; tap(0.45);
  edUniforms(); edUI();
  if (f && !floorTex[flTexKey(f)]) {
    if (f.fk === 'tile') busy(T.flDrawing);
    try { await flTexOf(f); } catch (e) { toast(T.error); }
    busy(null); if (ED.open) edUniforms();
  }
}
// the floor panel, one step at a time (small screens too): the kind (parquet / tiles), then one group of choices shown under its
// tab (my floors, pattern, tint, size / marble, size, laying and grout). The kind shown is the floor laid, else the last one looked at.
function flPanel(fl) {
  const c = flOk(fl.item) ? fl.item : null, k = c ? c.fk : ED.fk, cur = c && c.fk === k ? c : null, v = cur || ED.fc[k] || flDef(k);
  const b = (key, val, on, inner, cls = 'chip plain') => `<button type="button" class="${cls}" data-fl="${key}" data-v="${val}" aria-pressed="${!!on}">${inner}</button>`;
  const saved = MATS.f.filter(flOk), key = flKey(c), kept = !!c && saved.some((x) => flKey(x) === key);
  const tabs = [...(saved.length ? [['mine', '★ ' + T.flMine + ' (' + fmt(saved.length) + ')']] : []), ...(k === 'wood' ? [['pat', T.flPat], ['tint', T.flTint], ['size', T.flSize]] : [['m', T.flMarble], ['size', T.flSize], ['lay', T.flLay]])];
  if (!tabs.some((t) => t[0] === ED.flTab)) ED.flTab = tabs[saved.length && !c ? 0 : saved.length ? 1 : 0][0];
  const on = (f, x) => cur && cur[f] === x;
  let row = '';
  if (ED.flTab === 'mine') row = saved.map((x) => b('saved', MATS.f.indexOf(x), flKey(x) === key, `<i style="${flSwatch(x)}"></i>${flName(x)}`, 'sw')).join('') + b('unkeep', '', false, T.matClear);
  else if (ED.flTab === 'pat') row = FK.wood.pats.map((x) => b('pat', x.id, on('pat', x.id), `<svg class="ed-pat" viewBox="0 0 24 24" aria-hidden="true">${PATICO[x.id] || ''}</svg>${x.n}`)).join('');
  else if (ED.flTab === 'tint') row = FK.wood.tints.map((x) => b('tint', x.id, on('tint', x.id), `<i style="--c:${x.c || '#c39a6b'}"></i>${x.n}`, 'sw')).join('');
  else if (ED.flTab === 'm') row = FK.tile.marbles.map((x) => b('m', x.id, on('m', x.id), `<i style="${flSwatch({ fk: 'tile', m: x.id })}"></i>${x.n}`, 'sw')).join('');
  else if (ED.flTab === 'size') row = flSizes(v).map((z, i) => b('size', i, cur && (cur.size | 0) === i, fmt(z[0], 0) + '×' + fmt(z[1], 0))).join('') + b('dir', '', cur && cur.dir, '⟳ ' + T.flTurn);
  else row = `<span class="ed-seg">${b('stag', 0, cur && !cur.stag, T.flStraight, '')}${b('stag', 1, cur && cur.stag, T.flOffset, '')}</span>` + FK.tile.grouts.map((x) => b('grout', x.id, on('grout', x.id), `<i style="--c:${x.c}"></i>${T.flGrout} ${x.n}`, 'sw')).join('');
  return `<div class="ed-row"><span class="ed-seg">${b('k', 'wood', cur && k === 'wood', T.flWood, '')}${b('k', 'tile', cur && k === 'tile', T.flTile, '')}</span>` +
    `<button type="button" class="chip plain" data-ed-none aria-pressed="${!c}">${T.edFloorNone}</button>` +
    (c ? b('keep', '', kept, kept ? '★ ' + T.flKept : '☆ ' + T.flKeep) : '') + '</div>' +
    `<div class="ed-fltabs" role="tablist">${tabs.map(([id, n]) => `<button type="button" role="tab" data-fl="tab" data-v="${id}" aria-selected="${id === ED.flTab}">${n}</button>`).join('')}</div>` +
    `<div class="ed-row ed-flrow">${row}</div><p class="ed-fln">${T.flTest}</p>`;
}
// tiny pictures of the four patterns
const PATICO = {
  straight: '<path d="M2 5h12M16 5h6M2 10h5M9 10h13M2 15h14M18 15h4M2 20h8M12 20h10"/>',
  herring: '<path d="M2 14l5-5 5 5 5-5 5 5M2 19l5-5 5 5 5-5 5 5M2 9l5-5 5 5 5-5 5 5"/>',
  chevron: '<path d="M2 8l10 6 10-6M2 13l10 6 10-6M2 3l10 6 10-6"/>',
  double: '<path d="M2 12l5-5 5 5 5-5 5 5M2 15l5-5 5 5 5-5 5 5M2 20l5-5 5 5 5-5 5 5"/>'
};
// one choice of the floor panel: the floor laid changes at once (a first tap lays the floor with the last settings of that kind)
function flSet(key, v) {
  const r = ED.room; if (!hasFloor(r)) return;
  if (key === 'tab') { ED.flTab = v; tap(0.2); edUI(); return; }
  if (key === 'saved') { const x = MATS.f[+v]; if (flOk(x)) edApplyFloor({ ...x }); return; }
  if (key === 'unkeep') { if (!MATS.f.length || !confirm(T.matClearQ)) return; MATS.f = []; if (matsSave()) toast(T.matRemoved); ED.flTab = ''; edUI(); return; }
  if (key === 'keep') {
    const c = r.floor.item; if (!flOk(c)) return;
    const k = flKey(c), had = MATS.f.some((x) => flKey(x) === k);
    MATS.f = had ? MATS.f.filter((x) => flKey(x) !== k) : [...MATS.f, { ...c }];
    if (matsSave()) toast(had ? T.matRemoved : T.matAdded); edUI(); return;
  }
  const kind = key === 'k' ? v : key === 'pat' || key === 'tint' ? 'wood' : key === 'm' || key === 'grout' || key === 'stag' ? 'tile' : ED.fk;
  const now = r.floor.item && r.floor.item.fk === kind ? r.floor.item : null;
  const c = { ...(now || ED.fc[kind] || flDef(kind)) };
  if (key === 'dir') c.dir = now && now.dir ? 0 : now ? 1 : c.dir;
  else if (key === 'size' || key === 'stag') c[key] = +v;
  else if (key !== 'k') c[key] = v;
  if (key === 'pat') c.size = Math.min(c.size | 0, FPAT[v].sizes.length - 1);
  edApplyFloor(c);
}
function matsSave() { try { localStorage.setItem('kir-mats-v1', JSON.stringify(MATS)); return true; } catch (e) { toast(T.error); return false; } }
// ☆ on a wall model: keep it in my materials / take it out; every open list follows
function matToggle(id) {
  if (!BYID[id]) return;
  const on = !isMat(id); MATS.w = on ? [...MATS.w, id] : MATS.w.filter((x) => x !== id);
  if (!matsSave()) return;
  toast(on ? T.matAdded : T.matRemoved); tap(0.3);
  if (!sheet.hidden) renderTabs();
  if (CP.open) cpPalette();
  if (ED.open) edUI();
}
function matClear() {
  if (!MATS.w.length || !confirm(T.matClearQ)) return;
  MATS.w = []; if (!matsSave()) return; toast(T.matRemoved);
  if (!sheet.hidden) renderTabs(); if (CP.open) cpPalette(); if (ED.open) edUI();
}
document.addEventListener('click', (e) => {   // capture: a star never also picks the model under it
  const st = e.target.closest('[data-mat]'); if (st) { e.preventDefault(); e.stopImmediatePropagation(); matToggle(st.dataset.mat); return; }
  if (e.target.closest('[data-mat-clear]')) { e.preventDefault(); e.stopImmediatePropagation(); matClear(); }
}, true);
function edOpen(push = true) {
  if (ED.open || !ED.def) return;
  if (!ED.room) ED.room = ED.def;
  if (ED.room === ED.def && !ED.dirty) ED.def.walls.forEach((wl, i) => { wl.item = walls === 3 || i === ED.def.order[0] ? cur : null; });
  for (const wl of ED.room.walls) if (wl.item) faceOf(wl.item.id).then(() => ED.open && edUniforms()).catch(() => {});
  const fromStory = roomPass.enabled && RU.uMix.value > 0.5;
  ED.open = true; edEl.hidden = false; document.documentElement.classList.add('ed-on');
  ED.sel = new Set([mainWall(ED.room)]); ED.applied = false; ED.t0 = clock.elapsedTime; compRestore(ED.room);
  if (!ED.c[0]) ED.c = [ED.room.W / 2, ED.room.H / 2];
  edUniforms(); edUI(); edView();
  ED.win.copy(fromStory ? RU.uWin.value : ED.goal);
  renderPass.enabled = bloom.enabled = outPass.enabled = roomPass.enabled = false; editPass.enabled = true;
  if (push && history.pushState) history.pushState({ ed: 1 }, '', location.pathname + location.search + '#walls');
  $('#edBack').focus({ preventScroll: true });
  resumeLast();
}
function edClose(fromPop) {
  if (!ED.open) return;
  if (!fromPop && history.state && history.state.ed) { history.back(); return; }
  if (ED.fix >= 0) fixEnd();
  cutEnd();
  roomsOpen(false); edMenu(false); busy(null);
  ED.open = false; edEl.hidden = true; editPass.enabled = false; document.documentElement.classList.remove('ed-on');
  if (!sheet.hidden) closeSheet();
  if (location.hash === '#walls' && history.replaceState) history.replaceState(null, '', location.pathname + location.search + '#room');
  if (ED.boot) { ED.boot = false; measure(); scrollTo(0, roomTop + roomLen * 0.97); }
}
addEventListener('popstate', () => { if (CP.open) { cpClose(true); return; } if (ED.open) edClose(true); });
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-ed-open]')) { edOpen(); return; }
  if (e.target.closest('[data-ed-comp]')) { edOpen(); if (ED.open && !CP.open) cpOpen(); return; }   // straight into the composer of the main wall
  if (e.target.closest('[data-ed-photo]')) { if (!ED.def) return; edOpen(); document.getElementById('edFile').click(); return; }   // straight to the photo picker (same tap)
  if (!ED.open) return;
  const sw = e.target.closest('[data-ed-sw]');
  if (sw) { const it = BYID[sw.dataset.edSw]; if (it) edApply(it); return; }
  const w = e.target.closest('[data-wall]');
  if (w) { edSelect(w.dataset.wall === 'all' ? 'all' : +w.dataset.wall); return; }
  const fb = e.target.closest('[data-fl]');
  if (fb) { flSet(fb.dataset.fl, fb.dataset.v); return; }
  if (e.target.closest('[data-ed-allw]')) { const it = edPressedItem(); if (it) { ED.sel = new Set(ED.room.walls.map((_, k) => k)); edApply(it); toast(T.edAllApplied); } return; }
  if (e.target.closest('[data-ed-none]')) { if (ED.sel.has(FL)) edApplyFloor(null); else edApply(null); return; }
  if (e.target.closest('[data-ed-more]')) openSheet();
  if (e.target.closest('[data-ed-meas]')) { ED.meas = !ED.meas; tap(0.3); edUI(); return; }
  if (e.target.closest('[data-ed-compare]')) { ED.split = ED.split < 1.5 ? 2 : 0.5; tap(0.3); edUI(); return; }
  const md = e.target.closest('[data-ed-mood]'); if (md) { ED.mood = +md.dataset.edMood; tap(0.3); edUI(); return; }
  if (e.target.closest('[data-ed-share]')) edShare();
});
// the menu (...) of option B: every tool that is not on the main screen; any choice in it, a tap outside or Escape closes it
function edMenu(on) { const m = $('#edMenu'); if (!m || m.hidden === !on) return; m.hidden = !on; $('#edMenuBtn').setAttribute('aria-expanded', String(on)); if (on) { roomsOpen(false); tap(0.2); } }
document.addEventListener('click', (e) => {
  if (!ED.open) return;
  if (e.target.closest('#edMenuBtn')) { edMenu($('#edMenu').hidden); return; }
  const m = $('#edMenu'); if (m.hidden) return;
  const inMenu = m.contains(e.target);
  if (!inMenu || e.target.closest('button')) edMenu(false);
}, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && ED.open && !$('#edMenu').hidden) { edMenu(false); $('#edMenuBtn').focus(); } });
// before / after: drag the line
{
  const sp = $('#edSplit'); let on = false;
  const move = (e) => { if (on) ED.split = clamp(e.clientX / innerWidth, 0.02, 0.98); };
  sp.addEventListener('pointerdown', (e) => { on = true; try { sp.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } move(e); e.stopPropagation(); });
  sp.addEventListener('pointermove', move);
  sp.addEventListener('pointerup', () => { on = false; }); sp.addEventListener('pointercancel', () => { on = false; });
}
// share the picture: the current composition without the selection glow (phone share sheet, else a download)
async function edShare() {
  const keep = [EU.uFocus.value, EU.uScan.value, EU.uSplit.value];
  EU.uFocus.value = 0; EU.uScan.value = 3; EU.uSplit.value = 2;
  composer.render(0);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
  [EU.uFocus.value, EU.uScan.value, EU.uSplit.value] = keep;
  if (!blob) return;
  const file = new File([blob], 'hipui-israel.jpg', { type: 'image/jpeg' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: ED.msg || '' }); return; } }
  catch (er) { if (er && er.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'hipui-israel.jpg'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// the client package (Raphael 13/12/2026: "envoyer la/les photos des pieces modifiees avec les informations des materiaux, prix,
// quantites, references [...] pour bien chauffer un client"): one picture per dressed room, framed on the whole photo, and a
// message with each wall, model, reference, quantity, unit price, line and room totals, the price basis, the product links and
// how to go on. Phones share pictures + text in one go (WhatsApp); elsewhere the pictures download and WhatsApp opens with the text.
const roomHas = (r) => r && r.walls && (r.touched || r !== ED.def) && (r.walls.some((wl) => wl.item || (wl.compOn && wl.comp && wl.comp.length)) || (hasFloor(r) && flOk(r.floor.item)));
const nextFrame = () => new Promise((res) => requestAnimationFrame(() => res()));
async function roomPicture(r) {   // the whole photo of the room, dressed, without the selection glow, as a JPEG blob
  await Promise.all(r.walls.filter((wl) => wl.item).map((wl) => faceOf(wl.item.id).catch(() => null)));
  const ids = []; for (const wl of r.walls) if (wl.compOn) ids.push(...wl.comp.map((p) => p.id));
  await cpLoadFaces(ids); for (const wl of r.walls) if (wl.compOn) compTexOf(wl);
  edUniforms(); await nextFrame();
  const keep = [EU.uFocus.value, EU.uScan.value, EU.uSplit.value, EU.uWin.value.clone(), EU.uRev.value.clone()];
  const cw = canvas.width, ch = canvas.height, sc = Math.min(cw / r.W, ch / r.H), z = cw / (sc * r.W), w = ch / (sc * r.H);
  EU.uFocus.value = 0; EU.uScan.value = 3; EU.uSplit.value = 2; EU.uRev.value.set(1, 1, 1, 1);
  EU.uWin.value.set(-(z - 1) / 2, -(w - 1) / 2, z, w);
  composer.render(0);
  const pw = Math.round(sc * r.W), ph = Math.round(sc * r.H), out = document.createElement('canvas'); out.width = pw; out.height = ph;
  out.getContext('2d').drawImage(canvas, Math.round((cw - pw) / 2), Math.round((ch - ph) / 2), pw, ph, 0, 0, pw, ph);
  [EU.uFocus.value, EU.uScan.value, EU.uSplit.value] = keep; EU.uWin.value.copy(keep[3]); EU.uRev.value.copy(keep[4]);
  return new Promise((res) => out.toBlob(res, 'image/jpeg', 0.9));
}
function roomTitle(r, k) { return r.id === 'mine' ? T.edRoomMine : fill(T.edRoomN, { n: k + 1 }); }
async function edSend() {
  const rooms = [ED.room, ED.def, ...Object.values(ED.rooms)].filter((r, i, a) => r && a.indexOf(r) === i && roomHas(r));
  if (!rooms.length) { toast(T.edSendNone); return; }
  const cur = ED.room, sel = new Set(ED.sel), files = [], parts = [], site = location.origin + location.pathname;
  let grand = 0, ask = false, est = false;
  busy(T.edSending, 0.08);
  try {
    for (let k = 0; k < rooms.length; k++) {
      const r = rooms[k];
      if (r !== ED.room) { edSetRoom(r); edView(); ED.win.copy(ED.goal); }
      const blob = await roomPicture(r);
      if (blob) files.push(new File([blob], `hipui-israel-${k + 1}.jpg`, { type: 'image/jpeg' }));
      const Q = roomQuote(r); grand += Q.total; if (Q.req) ask = true; if (!Q.exact) est = true;
      const head = '🏠 ' + roomTitle(r, (E.rooms || []).indexOf(r.id)) + (rooms.length > 1 ? ` (${fill(T.edSendPic, { n: k + 1 })})` : '');
      const rows = Q.rows.map((x) => '• ' + x.wall + (x.d ? ` (${fmt(x.d.w, 2)} × ${fmt(x.d.h, 2)} m)` : '') + ' : ' + x.it.n + (x.it.r ? ` [${x.it.r}]` : '') + ' – ' + fmt(x.q) + ' ' + x.u +
        (x.it.p != null ? ` × ${fmt(x.it.p)} ₪ = ${fmt(Math.round(x.sum))} ₪` + priceTag() : ' – ' + T.onRequest) + (x.it.u ? '\n   ' + location.origin + x.it.u : ''));
      parts.push([head, ...rows, Q.total ? fill(T.edSendSub, { t: fmt(Math.round(Q.total)) + ' ₪' + priceTag() }) : ''].filter(Boolean).join('\n'));
      busy(T.edSending, 0.1 + 0.8 * (k + 1) / rooms.length);
    }
  } finally { if (ED.room !== cur) { edSetRoom(cur); } ED.sel = sel; edUniforms(); edUI(); busy(null); }
  const text = [T.edSendHead, '', parts.join('\n\n'), '',
    grand ? '💰 ' + fill(T.edSendTotal, { t: fmt(Math.round(grand)) + ' ₪' + priceTag() }) + (ask ? ' ' + T.edReq : '') : '',
    HT ? fill(T.edHTNote, { v: fmt(E.vat || 18) }) : T.edTTCNote,
    fill(T.edMsgWaste, { p: wasteOf() }) + (est ? ' · ' + T.edMsgEst : ''),
    '', fill(T.edSendCta, { l: 'https://wa.me/' + E.wa }), fill(T.edSendSite, { l: site })].filter((x, i, a) => x !== '' || (a[i - 1] !== '' && i > 0)).join('\n');
  try {
    if (files.length && navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, text }); return; }
  } catch (er) { if (er && er.name === 'AbortError') return; }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  if (files.length) toast(T.edSendDl);
  window.open('https://wa.me/' + E.wa + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
$('#edWa').addEventListener('click', (e) => { if ([ED.room, ED.def, ...Object.values(ED.rooms)].some((r) => roomHas(r))) { e.preventDefault(); edSend(); } });
$('#edBack').addEventListener('click', () => edClose());
let drag = null;
edStage.addEventListener('pointerdown', (e) => {
  if (ED.cut >= 0) {   // retouch: one finger paints, two fingers move the photo
    RT.pts.set(e.pointerId, [e.clientX, e.clientY]); try { edStage.setPointerCapture(e.pointerId); } catch (er) { /* fine */ }
    if (RT.mode === 'tap') { RT.tap = RT.pts.size === 1 ? [e.clientX, e.clientY] : null; if (RT.pts.size === 2) { const v = [...RT.pts.values()]; RT.pan = { x: (v[0][0] + v[1][0]) / 2, y: (v[0][1] + v[1][1]) / 2, c: [...ED.c] }; } return; }
    if (RT.pts.size === 1) rtDown(e); else { rtUp(true); const v = [...RT.pts.values()]; RT.pan = { x: (v[0][0] + v[1][0]) / 2, y: (v[0][1] + v[1][1]) / 2, c: [...ED.c] }; }
    brushAt(e); return;
  }
  drag = { x: e.clientX, y: e.clientY, c: [...ED.c], moved: false }; try { edStage.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } });
edStage.addEventListener('pointermove', (e) => {
  if (ED.cut >= 0) {
    brushAt(e); if (!RT.pts.has(e.pointerId)) return; RT.pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (RT.pan && RT.pts.size >= 2) { const v = [...RT.pts.values()], mx = (v[0][0] + v[1][0]) / 2, my = (v[0][1] + v[1][1]) / 2; ED.c = [RT.pan.c[0] - (mx - RT.pan.x) / ED.sc, RT.pan.c[1] - (my - RT.pan.y) / ED.sc]; ED.dragging = true; }
    else rtMove(e);
    return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
  if (drag.moved) { ED.c = [drag.c[0] - dx / ED.sc, drag.c[1] - dy / ED.sc]; ED.dragging = true; }
});
edStage.addEventListener('pointerup', (e) => { if (ED.cut >= 0 && RT.mode === 'tap') { RT.pts.delete(e.pointerId); const t0 = RT.tap; RT.tap = null; if (!RT.pts.size) { RT.pan = null; ED.dragging = false; } if (t0 && Math.hypot(e.clientX - t0[0], e.clientY - t0[1]) < 10) rtTap(e); return; }
  if (ED.cut >= 0) { RT.pts.delete(e.pointerId); if (!RT.pts.size) { if (!RT.pan) rtUp(false); RT.pan = null; ED.dragging = false; } brushAt(e); return; } if (drag && !drag.moved && ED.fix < 0) { const [px, py] = toPhoto(e.clientX, e.clientY); edSelect(wallAt(px, py)); } drag = null; ED.dragging = false; });
edStage.addEventListener('pointercancel', (e) => { if (ED.cut >= 0) { RT.pts.delete(e.pointerId); rtUp(true); RT.pan = null; } drag = null; ED.dragging = false; });
function edFrame(dt, time) {
  ED.zoom = lerp(ED.zoom, ED.zoomGoal, 1 - Math.exp(-dt * 8));
  edView();
  ED.win.lerp(ED.goal, ED.dragging ? 1 : 1 - Math.exp(-dt * 7));
  EU.uWin.value.copy(ED.win);
  EU.uPx.value.set(ED.win.z / innerWidth * 1.6, ED.win.w / innerHeight * 1.6);
  EU.uTime.value = time;
  ED.scan = reduced ? 2 : Math.min(2, (time - ED.t0) * 0.95 - 0.3);
  EU.uScan.value = ED.scan;
  EU.uFocus.value = lerp(EU.uFocus.value, ED.sel.size ? 1 : 0, 1 - Math.exp(-dt * 9));
  for (let i = 0; i < 4; i++) ED.rev[i] = reduced ? 1 : Math.min(1, ED.rev[i] + dt / 0.9);
  EU.uRev.value.set(ED.rev[0], ED.rev[1], ED.rev[2], ED.rev[3]);
  EU.uSplit.value = ED.split; EU.uMood.value = ED.mood;
  const sp = $('#edSplit'); if (sp) { sp.hidden = ED.split > 1.5; sp.style.left = (ED.split * 100).toFixed(2) + '%'; }
  const lim = innerWidth >= 900 ? innerHeight : ED.stage.sh;
  for (const b of edPinsEl.children) {
    const wl = tOf(ED.room, +b.dataset.wall), [X, Y] = toScreen(wl.anchor[0], wl.anchor[1]);
    const vis = ED.fix < 0 && ED.cut < 0 && X > 8 && X < innerWidth - 8 && Y > 64 && Y < lim - 24 && ED.scan > (X / innerWidth) * 1.1;
    const bw = b.offsetWidth, bx = clamp(X - bw / 2, 8, innerWidth - bw - 8);
    b.style.transform = `translate(${bx.toFixed(1)}px, ${(Y - b.offsetHeight / 2).toFixed(1)}px)`;
    b.style.opacity = vis ? '1' : '0'; b.style.pointerEvents = vis ? 'auto' : 'none';
  }
  if (ED.fix >= 0) fixFrame();
}

// rooms: the studio photo, real rooms prepared offline, and the visitor's own photo (analysed on the device)
function roomTiles() {
  const tile = (id, img, label, extra = '') => `<button type="button" class="room${extra}" data-room="${id}" aria-pressed="${ED.room && ED.room.id === id}">${img}<span>${label}</span></button>`;
  let h = tile('upload', '<i>+</i>', ED.rooms.mine ? '+' : T.edUpload, ' up');   // the visitor's photo first: it is the point
  if (ED.rooms.mine) h += tile('mine', `<img src="${ED.rooms.mine.thumb}" alt="">`, T.edUpload);
  else if (ED.mineSaved) h += tile('mine', '<i>⟲</i>', T.edMinePrev);
  (E.rooms || []).forEach((id, i) => { h += tile(id, `<img src="${E.assets}rooms/${id}/thumb.jpg" alt="" loading="lazy">`, fill(T.edRoomN, { n: i + 1 })); });
  $('#edRoomList').innerHTML = h;
}
function roomsOpen(on) { $('#edRooms').hidden = !on; $('#edRoomsBtn').setAttribute('aria-expanded', String(on)); if (on) roomTiles(); }
$('#edRoomsBtn').addEventListener('click', () => roomsOpen($('#edRooms').hidden));
// the wall chosen when a room opens: the one that takes the most of the photo (the wall the visitor faces)
// a one-wall tool (compose, corners, cut-out) works on the selected wall; with none or several selected, on the main one of
// them, which becomes the selection
function toolWall() {
  const r = ED.room, ws = wallSel(); if (!r || !r.walls.length) return null; if (ws.length === 1) return ws[0];
  const m = mainWall(r), pool = ws.length ? ws : r.walls.map((_, k) => k);
  const i = pool.includes(m) ? m : pool[0];
  ED.sel = new Set([i]); ED.applied = false; edUniforms(); edUI(); return i;
}
function mainWall(room) {
  if (room.order && room.order.length) return room.order[0];
  let bi = 0, ba = -1; room.walls.forEach((wl, i) => { const q = wl.q; let a = 0; for (let k = 0; k < 4; k++) { const [x1, y1] = q[k], [x2, y2] = q[(k + 1) % 4]; a += x1 * y2 - x2 * y1; } a = Math.abs(a); if (a > ba) { ba = a; bi = i; } });
  return bi;
}
function edSetRoom(room) {
  if (ED.fix >= 0) fixEnd();
  cutEnd();
  ED.room = room; ED.sel = new Set([mainWall(room)]); ED.applied = false; compRestore(room); ED.t0 = clock.elapsedTime; ED.c = [room.W / 2, room.H / 2];
  if (!room.inited) { room.inited = true; if (room !== ED.def) room.walls.forEach((wl) => { wl.item = cur; }); }
  for (const wl of room.walls) if (wl.item) faceOf(wl.item.id).then(() => ED.open && edUniforms()).catch(() => {});
  edUniforms(); edUI(); roomsOpen(false);
}
$('#edRoomList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-room]'); if (!b) return;
  const id = b.dataset.room;
  if (id === 'upload') { $('#edFile').click(); return; }
  if (ED.def && id === ED.def.id) { edSetRoom(ED.def); return; }
  if (id === 'mine') { if (!ED.rooms.mine) { busy(T.edResuming, 0.5); await mineLoad(); busy(null); } if (ED.rooms.mine) edSetRoom(ED.rooms.mine); else toast(T.error); return; }
  try { if (!ED.rooms[id]) ED.rooms[id] = await preparedRoom(id); edSetRoom(ED.rooms[id]); } catch (er) { toast(T.error); }
});
// progress of the photo analysis (Raphael: "la barre reste bloquee vers la fin"). The AI blocks the page while it computes (a
// worker would free it but measured 7-13x slower), so a JavaScript animation cannot move the bar. Each step instead starts a
// CSS transition of the bar toward the end of its slice, over the step's expected time: the browser's compositor runs it even
// while the page is busy, the bar never goes back, and the step's name tells what is going on.
const PB = { k: '', p: 0 };
const PBPLAN = { download: [0.02, 0.45, 40], init: [0.45, 0.55, 10], seg: [0.55, 0.69, 6], depth: [0.69, 0.77, 4], walls: [0.77, 0.82, 2], mask: [0.82, 0.87, 3], cut: [0.87, 0.98, 10], done: [0.98, 1, 0.3] };
function pbStep(k, real) {
  const pl = PBPLAN[k]; if (!pl) return;
  const bar = $('#edBusyBar'), m = new DOMMatrixReadOnly(getComputedStyle(bar).transform === 'none' ? undefined : getComputedStyle(bar).transform), now = Math.max(PB.p, m.a || 0);
  $('#edBusy').hidden = false;
  $('#edBusyT').textContent = k === 'download' ? fill(T.edLoadAI, { p: Math.round((real || 0) * 100) }) : T['edStep' + k[0].toUpperCase() + k.slice(1)] || T.edAnalyze;
  if (k === 'download') { PB.k = k; PB.p = Math.max(now, pl[0] + (pl[1] - pl[0]) * (real || 0)); bar.style.transition = 'transform .35s ease-out'; bar.style.transform = `scaleX(${PB.p})`; return; }
  if (PB.k === k) return;
  PB.k = k;
  bar.style.transition = 'none'; bar.style.transform = `scaleX(${Math.max(now, pl[0])})`; void bar.offsetWidth;
  bar.style.transition = `transform ${pl[2] * 1.6}s cubic-bezier(.15,.6,.35,1)`; bar.style.transform = `scaleX(${pl[1] - 0.004})`;
  PB.p = Math.max(now, pl[0]);
}
function pbEnd() { PB.k = ''; PB.p = 0; const bar = $('#edBusyBar'); bar.style.transition = ''; }
const busy = (txt, p) => { if (PB.k) pbEnd(); $('#edBusy').hidden = txt == null; if (txt != null) { $('#edBusyT').textContent = txt; $('#edBusyBar').style.transform = `scaleX(${p || 0})`; } };
let detector = null;
// the "improve the photo" step: before / after side by side, what was corrected, two buttons (improved first). Resolves true
// (improved), false (original) or null (closed)
function enhAsk(orig, enh) {
  const el = $('#edEnh'), small = (src) => { const c = document.createElement('canvas'), w = 720, h = Math.round(720 * (src.naturalHeight || src.height) / (src.naturalWidth || src.width)); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.8); };
  $('#edEnhA').src = small(orig); $('#edEnhB').src = small(enh.canvas);
  const i = enh.info, bits = [];
  if (i.deg || i.keystone) bits.push(fill(T.edEnhAngle, { d: fmt(Math.abs(i.deg), 1) }));
  if (Math.abs(i.gain) >= 3) bits.push(i.gain > 0 ? fill(T.edEnhLight, { p: fmt(i.gain) }) : T.edEnhDark);
  if (i.wb) bits.push(T.edEnhColor);
  if (i.up) bits.push(T.edEnhUp);
  bits.push(T.edEnhSharp);
  $('#edEnhInfo').textContent = bits.join(' · ');
  el.hidden = false; $('#edEnhYes').focus({ preventScroll: true });
  return new Promise((res) => {
    const done = (v) => { el.hidden = true; for (const [b, f] of hs) b.removeEventListener('click', f); res(v); };
    const hs = [[$('#edEnhYes'), () => done(true)], [$('#edEnhNo'), () => done(false)], [$('#edEnhX'), () => done(null)]];
    for (const [b, f] of hs) b.addEventListener('click', f);
  });
}
$('#edFile').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0]; e.target.value = '';
  if (!file) return;
  roomsOpen(false);
  let img = null, keepBlob = file;
  try {
    const im0 = new Image(); im0.src = URL.createObjectURL(file); await im0.decode();
    if (!detector) detector = await import(E.detect);
    img = im0;
    // "improve the photo": before / after, the visitor chooses (the improved one is offered first)
    busy(T.edStepEnhance, 0.3); await nextFrame();
    let enh = null; try { enh = detector.enhancePhoto(im0); } catch (er) { console.warn('photo not improved', er); }
    busy(null);
    if (enh) {
      const pick = await enhAsk(im0, enh);
      if (pick === null) return;   // closed: nothing imported
      if (pick) { img = enh.canvas; keepBlob = await new Promise((res) => enh.canvas.toBlob(res, 'image/jpeg', 0.92)) || file; }
    }
    pbStep('download', 0);
    const device = 'wasm';   // CPU everywhere: about 60 MB once (segmentation b2, depth, SAM), same result on every phone (WebGPU builds were heavier or less stable)
    const prog = (k, p) => { if (k === 'download') { if (p >= 0.999) pbStep('init'); else pbStep('download', p); } };   // after the files: the AI starting up
    const dopt = Object.assign({ ort: ORT }, E.detectOpt || {});   // data/experience.json > detect (segmentation model, test-time flip, cut what stands in front of the wall)
    await detector.loadModels(prog, Object.assign({ device }, dopt));
    pbStep('init');
    const r = await detector.analyze(img, (k) => pbStep(k), dopt);
    if (!r.walls.length) { pbEnd(); busy(T.edNoWall, 1); setTimeout(() => busy(null), 3600); return; }
    pbStep('done');
    ED.rooms.mine = photoRoom(img, r); ED.rooms.mine.blob = keepBlob;
    try { const st = stLoad(); if (st.rooms) delete st.rooms.mine; st.last = 'mine'; localStorage.setItem(SKEY, JSON.stringify(st)); } catch (er) { /* fine */ }
    mineSave(keepBlob, r);   // a new photo: its walls start fresh, and it is kept for the next visit
    pbEnd(); busy(null); edSetRoom(ED.rooms.mine); tap(0.5);
  } catch (er) { console.error(er); pbEnd(); busy(T.edFail, 1); setTimeout(() => busy(null), 3600); }
});

// adjust corners: four handles on the selected wall's quad, the height of the walls with - / +
const fixEl = $('#edFix'), fixPoly = $('#edFixPoly'), handles = [];
for (let k = 0; k < 4; k++) {
  const h = document.createElement('button'); h.type = 'button'; h.className = 'hdl'; h.setAttribute('aria-label', T.edFix + ' ' + (k + 1));
  fixEl.appendChild(h); handles.push(h);
  let start = null;
  h.addEventListener('pointerdown', (e) => { e.stopPropagation(); const wl = ED.room.walls[ED.fix]; start = { x: e.clientX, y: e.clientY, p: [...wl.q[k]] }; try { h.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } });
  h.addEventListener('pointermove', (e) => {
    if (!start) return;
    const r = ED.room, wl = r.walls[ED.fix];
    wl.q[k] = [start.p[0] + (e.clientX - start.x) / ED.sc, start.p[1] + (e.clientY - start.y) / ED.sc];
    wl.Hinv = homInv(wl.q);
    if (r.fpx) wl.w = clamp(wl.h * aspectOf(wl.q, r.fpx, r.W, r.H), 0.3, 15);
    edUniforms();
  });
  const end = () => { if (start) { start = null; edUI(); } };
  h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
}
function fixFrame() {
  const wl = ED.room.walls[ED.fix], W = innerWidth, H = innerHeight, pts = [];
  wl.q.forEach((p, k) => {
    const [X, Y] = toScreen(p[0], p[1]), cx = clamp(X, 16, W - 16), cy = clamp(Y, 70, H - 16);
    handles[k].style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`; handles[k].classList.toggle('off', cx !== X || cy !== Y);
    pts.push(X.toFixed(1) + ',' + Y.toFixed(1));
  });
  fixPoly.setAttribute('points', pts.join(' '));
}
function fixStart() {
  const i = toolWall(); if (i == null) return;
  const r = ED.room, wl = r.walls[i];
  ED.fix = i; fixEl.hidden = false;
  // zoom out so the whole quad (or most of it) is on screen
  const xs = wl.q.map((p) => clamp(p[0], -r.W * 0.4, r.W * 1.4)), ys = wl.q.map((p) => clamp(p[1], -r.H * 0.4, r.H * 1.4));
  const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys), s = ED.stage || { sw: innerWidth, sh: innerHeight };
  const fit = Math.min((s.sw - 90) / bw, (s.sh - 140) / bh);
  ED.zoomGoal = clamp(fit / (ED.cover || 1), 0.3, 1);
  ED.c = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
  edUI();
}
function fixEnd() { ED.fix = -1; fixEl.hidden = true; ED.zoomGoal = 1; if (ED.room) edUI(); }
$('#edFixBtn').addEventListener('click', fixStart);
$('#edDone').addEventListener('click', fixEnd);
for (const b of document.querySelectorAll('[data-h]')) b.addEventListener('click', () => {
  for (const wl of ED.room.walls) { const a = wl.w / wl.h; wl.h = clamp(Math.round((wl.h + 0.05 * +b.dataset.h) * 100) / 100, 2.2, 4.5); wl.w = a * wl.h; }
  if (ED.room.mh) ED.room.mh = ED.room.walls[0].h;   // a typed height follows the - / + buttons
  edUniforms(); edUI();
});

// ---------------------------------------------------------------- retouch the cut-out by hand: a brush that keeps an object in
// front of the walls ("obj") or gives a zone back to the selected wall ("wall"). With "follow the edges" on, the brush only takes
// the pixels that look like the spot where the stroke started (colour distance), so a rough stroke stops at the object's outline.
// The mask lives on the CPU as the texture's own bottom-up buffer; each stroke keeps the rectangle it changed for undo.
const RT = { mode: 'tap', size: 26, smart: true, tol: 0.16, st: null, pts: new Map(), pan: null };
function rtInit(r) {
  if (r.rt) return r.rt;
  const im = r.mask.image, MW = im.width, MH = im.height;
  let F;
  if (im.data) F = new Uint8Array(im.data);   // a visitor's photo: already bottom-up (dataTex)
  else {   // a prepared room: the PNG drawn top-down, flipped once
    const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); F = flipRows(g.getImageData(0, 0, MW, MH).data, MW, MH);
  }
  const pc = document.createElement('canvas'); pc.width = MW; pc.height = MH;
  const pg = pc.getContext('2d', { willReadFrequently: true }); pg.drawImage(r.photo.image, 0, 0, MW, MH);
  const P = pg.getImageData(0, 0, MW, MH).data;   // photo at mask size, top-down
  const tex = new THREE.DataTexture(F, MW, MH, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  r.mask = tex; if (ED.room === r) EU.uMask.value = tex;
  r.rt = { MW, MH, F, P, orig: F.slice(), pre: null, undo: [] };
  return r.rt;
}
function rtSmall(r) {   // refresh the small top-down copy used to pick a wall by tapping
  const t = r.rt, mk = r.mk, { MW, MH, F } = t; mk.v = (mk.v || 0) + 1;   // the composer redraws what stands in front of the wall
  for (let y = 0; y < mk.h; y++) for (let x = 0; x < mk.w; x++) {
    const sx = Math.min(MW - 1, Math.floor((x + 0.5) / mk.w * MW)), sy = MH - 1 - Math.min(MH - 1, Math.floor((y + 0.5) / mk.h * MH)), o = (sy * MW + sx) * 4, d = (y * mk.w + x) * 4;
    for (let c = 0; c < 4; c++) mk.d[d + c] = F[o + c];
  }
}
function rtStamp(mx, my) {   // one dab of the brush at mask pixel (mx, my), top-down
  const r = ED.room, t = r.rt, s = RT.st, { MW, MH, F, P } = t, R = s.R, n = r.walls.length, wi = ED.cut;
  const x0 = Math.max(0, Math.floor(mx - R)), x1 = Math.min(MW - 1, Math.ceil(mx + R)), y0 = Math.max(0, Math.floor(my - R)), y1 = Math.min(MH - 1, Math.ceil(my + R));
  if (x0 > x1 || y0 > y1) return;
  s.bb[0] = Math.min(s.bb[0], x0); s.bb[1] = Math.min(s.bb[1], y0); s.bb[2] = Math.max(s.bb[2], x1); s.bb[3] = Math.max(s.bb[3], y1);
  const tol = RT.tol * 441, [rr, rg, rb] = s.ref;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dd = Math.hypot(x + 0.5 - mx, y + 0.5 - my); if (dd > R) continue;
    let a = clamp(R - dd, 0, 1);   // 1 px soft rim
    if (RT.smart) { const p = (y * MW + x) * 4, cd = Math.hypot(P[p] - rr, P[p + 1] - rg, P[p + 2] - rb); a *= clamp((tol - cd) / (tol * 0.4), 0, 1); }
    if (a <= 0) continue;
    const o = ((MH - 1 - y) * MW + x) * 4;
    for (let c = 0; c < n; c++) {
      if (RT.mode === 'wall' && c === wi) F[o + c] = Math.max(F[o + c], Math.round(a * 255));
      else F[o + c] = Math.round(F[o + c] * (1 - a));
    }
  }
  r.mask.needsUpdate = true;
}
function rtPoint(e) { const r = ED.room, t = r.rt, [px, py] = toPhoto(e.clientX, e.clientY); return [px / r.W * t.MW, py / r.H * t.MH]; }
function rtDown(e) {
  const r = ED.room, t = rtInit(r), [mx, my] = rtPoint(e);
  t.pre = t.pre || new Uint8Array(t.F.length); t.pre.set(t.F);
  // reference colour: the mean of a small disc where the stroke starts
  let sr = 0, sg = 0, sb = 0, k = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = clamp(Math.round(mx) + dx, 0, t.MW - 1), y = clamp(Math.round(my) + dy, 0, t.MH - 1), p = (y * t.MW + x) * 4; sr += t.P[p]; sg += t.P[p + 1]; sb += t.P[p + 2]; k++; }
  RT.st = { R: Math.max(1.5, RT.size / ED.sc * t.MW / r.W), ref: [sr / k, sg / k, sb / k], bb: [1e9, 1e9, -1, -1], last: [mx, my] };
  rtStamp(mx, my);
}
function rtMove(e) {
  const s = RT.st; if (!s) return;
  const [mx, my] = rtPoint(e), [lx, ly] = s.last, d = Math.hypot(mx - lx, my - ly), step = Math.max(1, s.R / 3), n = Math.ceil(d / step);
  for (let i = 1; i <= n; i++) rtStamp(lx + (mx - lx) * i / n, ly + (my - ly) * i / n);
  s.last = [mx, my];
}
function rtUp(cancel) {
  const s = RT.st; RT.st = null; if (!s) return;
  const r = ED.room, t = r.rt, [x0, y0, x1, y1] = s.bb; if (x1 < 0) return;
  // the changed rectangle, bottom-up rows, as it was before the stroke
  const w = x1 - x0 + 1, h = y1 - y0 + 1, buf = new Uint8Array(w * h * 4), gy0 = t.MH - 1 - y1;
  for (let j = 0; j < h; j++) buf.set(t.pre.subarray(((gy0 + j) * t.MW + x0) * 4, ((gy0 + j) * t.MW + x0 + w) * 4), j * w * 4);
  if (cancel) { rtPut(t, { x0, gy0, w, h, buf }); r.mask.needsUpdate = true; return; }
  t.undo.push({ x0, gy0, w, h, buf }); if (t.undo.length > 30) t.undo.shift();
  rtSmall(r); cutUI();
}
// one tap on an object: Segment Anything finds its outline and it is cut out of the walls (one undo step). It reuses the photo
// analysis of a visitor's photo; on a gallery room it downloads the small model once (about 10 MB).
async function rtTap(e) {
  const r = ED.room; if (!r || RT.busy) return;
  const t = rtInit(r), [px, py] = toPhoto(e.clientX, e.clientY);
  if (px < 0 || py < 0 || px >= r.W || py >= r.H) return;
  RT.busy = true;
  try {
    if (!detector) detector = await import(E.detect);
    busy(fill(T.edTapLoad, { p: 0 }), 0.05);
    await detector.loadSam((p) => busy(fill(T.edTapLoad, { p: Math.round(p * 100) }), 0.05 + p * 0.6), { ort: ORT });
    busy(T.edTapWork, 0.8);
    const src = r.src || r.photo.image, sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
    const res = await detector.samPoint(src, px / r.W * sw, py / r.H * sh);
    busy(null);
    if (!res) { toast(T.edTapNone); return; }
    const { MW, MH, F } = t, a = new Float32Array(MW * MH);
    let x0 = MW, y0 = MH, x1 = -1, y1 = -1;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (res.mask[Math.min(res.h - 1, Math.floor((y + 0.5) / MH * res.h)) * res.w + Math.min(res.w - 1, Math.floor((x + 0.5) / MW * res.w))]) { a[y * MW + x] = 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { toast(T.edTapNone); return; }
    x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(MW - 1, x1 + 2); y1 = Math.min(MH - 1, y1 + 2);
    const w = x1 - x0 + 1, h = y1 - y0 + 1, gy0 = MH - 1 - y1, buf = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) buf.set(F.subarray(((gy0 + j) * MW + x0) * 4, ((gy0 + j) * MW + x0 + w) * 4), j * w * 4);
    const n = r.walls.length;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {   // 1 px feather: the cut edge stays anti-aliased
      let s = 0, k = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < MW && yy < MH) { s += a[yy * MW + xx]; k++; } }
      const v = s / k; if (v <= 0) continue;
      const o = ((MH - 1 - y) * MW + x) * 4; for (let c = 0; c < n; c++) F[o + c] = Math.round(F[o + c] * (1 - v));
    }
    t.undo.push({ x0, gy0, w, h, buf }); if (t.undo.length > 30) t.undo.shift();
    r.mask.needsUpdate = true; rtSmall(r); cutUI(); tap(0.5); toast(T.edTapDone);
  } catch (er) { console.error(er); busy(T.edFail, 1); setTimeout(() => busy(null), 3000); }
  finally { RT.busy = false; }
}
if (QD.has('debug')) window.__ed = { ED, RT, toScreen };   // automated checks (?debug)
function rtPut(t, u) { for (let j = 0; j < u.h; j++) t.F.set(u.buf.subarray(j * u.w * 4, (j + 1) * u.w * 4), ((u.gy0 + j) * t.MW + u.x0) * 4); }
function cutUI() {
  const t = ED.room && ED.room.rt;
  for (const b of document.querySelectorAll('[data-rt-mode]')) b.setAttribute('aria-pressed', String(b.dataset.rtMode === RT.mode));
  $('#rtSmart').setAttribute('aria-pressed', String(RT.smart)); $('#rtSmart').hidden = RT.mode === 'tap'; $('#rtSizeL').hidden = RT.mode === 'tap';
  $('#rtUndo').disabled = !t || !t.undo.length;
}
const brushEl = $('#edBrush');
function brushAt(e) { if (!brushEl) return; brushEl.hidden = ED.cut < 0 || RT.mode === 'tap' || e.pointerType === 'touch' && !RT.st; brushEl.style.width = brushEl.style.height = RT.size * 2 + 'px'; brushEl.style.transform = `translate(${e.clientX - RT.size}px, ${e.clientY - RT.size}px)`; }
function cutStart() {
  const i = toolWall(); if (i == null) return;
  try { rtInit(ED.room); } catch (er) { console.error(er); toast(T.error); return; }
  ED.cut = i; RT.pts.clear(); cutUI(); edUI();
}
function cutEnd() { if (ED.cut < 0) return; rtUp(true); ED.cut = -1; RT.pts.clear(); RT.pan = null; if (brushEl) brushEl.hidden = true; ED.zoomGoal = 1; if (ED.room) edUI(); }
$('#edCutBtn').addEventListener('click', cutStart);
$('#rtDone').addEventListener('click', cutEnd);
for (const b of document.querySelectorAll('[data-rt-mode]')) b.addEventListener('click', () => { RT.mode = b.dataset.rtMode; cutUI(); edUI(); });
$('#rtSmart').addEventListener('click', () => { RT.smart = !RT.smart; cutUI(); });
$('#rtSize').addEventListener('input', (e) => { RT.size = +e.target.value; });
for (const b of document.querySelectorAll('[data-rt-zoom]')) b.addEventListener('click', () => { ED.zoomGoal = clamp(ED.zoomGoal * (+b.dataset.rtZoom > 0 ? 1.6 : 1 / 1.6), 1, 6); });
$('#rtUndo').addEventListener('click', () => { const r = ED.room, t = r && r.rt; if (!t || !t.undo.length) return; rtPut(t, t.undo.pop()); r.mask.needsUpdate = true; rtSmall(r); cutUI(); });
$('#rtReset').addEventListener('click', () => {
  const r = ED.room, t = r && r.rt; if (!t || !confirm(T.edCutConfirm)) return;
  t.F.set(t.orig); t.undo = []; r.mask.needsUpdate = true; rtSmall(r); cutUI(); toast(T.edCutReset);
});

// ---------------------------------------------------------------- frame loop: one clock, eased toward the scroll target
const clock = new THREE.Clock();
let fpsT = 0, fpsN = 0, lastCount = -1;
const tgt = new THREE.Vector3();
// tall screens (tablet or phone upright): the photo of the story is a band with dark space under it, so the bar and the
// facts card go right under the photo instead of the bottom of the screen (Raphael 13/12: "afficher ici"); pb = photo bottom
let dockPb = -2, dockSz = null;
addEventListener('resize', () => { dockSz = null; dockPb = -2; });
function dockUp(pb) {
  pb = Math.round(pb); if (pb === dockPb) return; dockPb = pb;
  const root = document.documentElement, hud = $('#room .hud'), din = $('#dock .dock-in');
  // measured in the raised layout (the quick models get their own row there)
  if (!dockSz) { const was = root.classList.contains('dock-up'); root.classList.add('dock-up'); dockSz = [din ? din.offsetHeight : 56, hud ? hud.offsetHeight : 0]; root.classList.toggle('dock-up', was); }
  const [dh, hh] = dockSz, up = pb > 0 && innerHeight - pb >= dh + hh + 48;
  root.classList.toggle('dock-up', up);
  if (up) { root.style.setProperty('--dock-y', (pb + 14) + 'px'); root.style.setProperty('--hud-y', (pb + 14 + dh + 12) + 'px'); }
}
// a studio tab left open for hours (a tablet keeps it) still runs the old site: coming back to the front after 5 minutes or
// more, it asks the site's version and reloads when a newer one is online. The rooms, walls and the visitor's photo are
// kept on the device (compSave, mineSave), so nothing is lost; never while a photo is being read or the composer is open.
let hiddenAt = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (!E.verUrl || !hiddenAt || Date.now() - hiddenAt < 5 * 60e3 || CP.open || ED.fix >= 0 || ED.cut >= 0 || !$('#edBusy').hidden) return;
  try {
    const v = (await (await fetch(E.verUrl + '?t=' + Date.now(), { cache: 'no-store' })).text()).trim();
    if (/^\d{12}$/.test(v) && v > String(E.ver)) { try { compSave(); } catch (er) { /* fine */ } location.reload(); }
  } catch (er) { /* offline: keep this one */ }
});
// peek: the eye of a model; Choose = the tap on the model's own tile (same effect as choosing it there)
let peekTile = null;
function peekOpen(id, tile) {
  const it = BYID[id]; if (!it) return; peekTile = tile;
  $('#peekImg').src = it.th; $('#peekImg').alt = it.n; $('#peekFace').src = E.img + 'face/' + id + '.jpg';
  $('#peekName').textContent = it.n;
  $('#peekRef').textContent = it.r + ' · ' + szLabel(it);
  $('#peekPrice').textContent = it.p != null ? fmt(it.p) + ' ₪' + priceTag() : T.onRequest;
  $('#peekLink').href = it.u; $('#peekPick').hidden = !tile;
  $('#peek').hidden = false; $('#peekX').focus();
}
function peekClose() { $('#peek').hidden = true; peekTile = null; }
document.addEventListener('click', (e) => {   // capture: the eye never also chooses the model under it
  const b = e.target.closest('[data-peek]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); tap(0.2);
  peekOpen(b.dataset.peek, b.parentElement.querySelector('[data-id], [data-cp-tool]'));
}, true);
$('#peekX').addEventListener('click', peekClose);
$('#peek').addEventListener('click', (e) => { if (e.target.id === 'peek') peekClose(); });
$('#peekPick').addEventListener('click', () => { const t = peekTile; peekClose(); if (t && t.isConnected) t.click(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#peek').hidden) { e.stopPropagation(); peekClose(); } }, true);
function frame() {
  const dt = Math.min(0.05, clock.getDelta()), time = clock.elapsedTime, y = scrollY;
  if (ED.open) { edFrame(dt, time); grainPass.uniforms.uTime.value = time; composer.render(dt); requestAnimationFrame(frame); return; }
  const q = qAt(y), target = shotAt(q), k = reduced || first ? 1 : 1 - Math.exp(-dt * 6);
  first = false;
  state.t.lerp(tgt.set(...target.t), k);
  for (const key of KEYS) state[key] = lerp(state[key], target[key], k);
  mouse.x = lerp(mouse.x, reduced ? 0 : mouse.tx, 1 - Math.exp(-dt * 3)); mouse.y = lerp(mouse.y, reduced ? 0 : mouse.ty, 1 - Math.exp(-dt * 3));
  placeCamera(state);
  const a = 1 - state.ex;
  for (const s of slats) {
    if (s.i === 0) continue;
    const o = (Math.abs(s.i) - 1) / 2, t = easeOut(clamp((a - o * 0.42) / 0.58)), e = 1 - t, sg = Math.sign(s.i);
    s.m.visible = state.show > 0.02;
    s.m.position.set(s.i * 0.2002 + sg * (0.55 + Math.abs(s.i) * 0.5) * e, (Math.abs(s.i) % 2 ? 0.35 : -0.25) * e, 0.15 * e * Math.abs(s.i));
    s.m.rotation.set(0, -sg * 0.85 * e, sg * 0.06 * e);
    if (t > 0.985 && !s.locked) { s.locked = true; tap(0.5); }
    if (t < 0.9) s.locked = false;
  }
  hero.rotation.set(0, state.show < 0.5 && !reduced ? Math.sin(time * 0.35) * 0.04 : 0, state.rz);
  hero.position.y = Math.abs(state.rz) * 0.35; hero.updateMatrixWorld();

  // room
  const r = clamp((y - roomTop) / roomLen), mix = smooth(clamp(r / 0.07));
  const goal = r <= 0.07 ? 0 : countAt(clamp((r - 0.07) / 0.86));
  state.count = reduced ? goal : lerp(state.count, goal, 1 - Math.exp(-dt * 8));
  if (Math.abs(state.count - goal) < 0.002) state.count = goal;
  RU.uMix.value = mix; RU.uCount.value = state.count;
  const gc = Math.floor(state.count), tc = state.count - gc, pcur = tc > 0.0001 && gc < lay.total ? pieceAt(gc) : null;
  if (pcur) {
    // design.anim: lift (off the wall and down), drop (falls into place), fade (appears in place)
    const e = Math.pow(1 - tc, 2.2), lift = ANIM === 'fade' ? 0 : ANIM === 'drop' ? 0.05 * e : 0.28 * e, dv = ANIM === 'fade' ? 0 : ANIM === 'drop' ? 1.7 * e : 0.85 * e, wl = SR.walls[pcur.wi], x0 = pcur.k * lay.SW, y0 = pcur.row * lay.SL + dv;
    RU.uPiece.value.set(x0, x0 + lay.SW, y0, y0 + lay.SL); RU.uAnim.value.set(pcur.wi, e, ANIM === 'fade' ? smooth(tc) : smooth(clamp(tc / 0.12)), lift); RU.uGc.value = gc;
    RU.uHL.value.copy(liftedInv(wl.pose, lift + 0.02)); RU.uSzC.value.set(wl.w, wl.h);
  } else RU.uAnim.value.z = 0;
  roomPass.enabled = mix > 0.001;
  renderPass.enabled = bloom.enabled = outPass.enabled = mix < 0.999;
  // framing: cover the screen, but on a phone keep at least 86 % of the photo's width in view (the photo is then shorter than the
  // screen and sits a little above the middle, the rest stays dark), and follow the piece being laid only gently
  const asp = innerWidth / innerHeight, pa = SR.W / SR.H, zoom = 1 + 0.03 * (1 - mix);
  let ww = 1, wh = 1; if (asp < pa) ww = asp / pa; else wh = pa / asp;
  if (ww < 0.86) { wh = 0.86 / ww; ww = 0.86; }
  ww /= zoom; wh /= zoom;
  const follow = ww < 0.98 && state.count < lay.total - 0.01 ? pieceImageX(Math.min(lay.total - 1, Math.floor(state.count))) : 0.5;
  state.pan = lerp(state.pan, lerp(0.5, follow, 0.7), 1 - Math.exp(-dt * 1.6));
  RU.uBand.value = wh > 1 ? 1 : 0;
  RU.uWin.value.set(clamp(state.pan, ww / 2, 1 - ww / 2) - ww / 2, wh <= 1 ? 0.5 - wh / 2 : 0.5 - wh * 0.56, ww, wh);
  dockUp(wh > 1 ? innerHeight * (0.44 + 0.5 / wh) : 0);
  const placed = Math.floor(state.count + 1e-4);
  if (placed !== lastCount) {
    if (placed > lastCount && lastCount >= 0 && mix > 0.5) tap(0.35);
    lastCount = placed;
    $('#nSlats').textContent = fmt(placed);
    $('#nUnits').textContent = cur.k === 'slats' ? T.unitsSlat : T.units;
    $('#nArea').textContent = fmt(Math.min(lay.area, placed * lay.SW * Math.min(lay.SL, SR.walls[0].h)), 1);
    $('#priceFact').hidden = cur.p == null;
    if (cur.p != null) { $('#nPrice').textContent = fmt(placed * cur.p) + ' ₪'; $('#nPriceL').textContent = fill(cur.k === 'slats' ? T.priceSlat : T.priceUnit, { p: fmt(cur.p) }) + (E.priceBasis === 'ht' ? ' ' + T.edHT : ''); }
    $('#meterFill').style.transform = `scaleX(${placed / lay.total})`;
  }
  $('#dock').classList.toggle('on', mix > 0.5 && r < 0.995);
  $('#barFill').style.transform = `scaleX(${clamp(y / (document.documentElement.scrollHeight - innerHeight))})`;
  drawCallouts(q, mix);
  grainPass.uniforms.uTime.value = time;
  composer.render(dt);
  fpsT += dt; fpsN++;
  if (fpsT > 2) {
    const fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
    if (fps < 40 && renderer.getPixelRatio() > 1) { maxDpr = Math.max(1, renderer.getPixelRatio() - 0.25); resize(); }
    else if (fps < 34) bloom.strength = 0;
  }
  requestAnimationFrame(frame);
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, maxDpr));
  renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  grainPass.uniforms.uRes.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
  $('#lines').setAttribute('viewBox', `0 0 ${w} ${h}`);
  measure();
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- boot: load, compile every shader behind the loader, then fade in
async function boot() {
  resize();
  const sid = (E.rooms || []).includes(params.get('room')) ? params.get('room') : rotatePick('kir-rot-room', (E.storyRooms || []).filter((id) => (E.rooms || []).includes(id))) || E.storyRoom;   // ?room=<id> shows another prepared room
  const [sr, alb] = await Promise.all([preparedRoom(sid), albedoOf(threeId)]);
  // laying order: the wall facing the camera (closest to the middle of the photo) first, then the others
  const mid = (i) => Math.abs((sr.walls[i].anchor || [1e9])[0] - sr.W / 2);
  sr.order = sr.walls.map((_, i) => i).sort((a, b) => mid(a) - mid(b));
  sr.walls.forEach((wl, i) => { wl.M = homFwd(wl.q); wl.pose = wallPose(sr, wl); wl.ord = sr.order.indexOf(i); RU.uH.value[i].copy(wl.Hinv); RU.uSz.value[i].set(wl.w, wl.h); });
  RU.uPhoto.value = sr.photo; RU.uMask.value = sr.mask; RU.uClean.value = sr.clean; RU.uRef.value.copy(sr.ref); RU.uImg.value.set(sr.W, sr.H); RU.uN.value = sr.walls.length;
  SR = sr; ED.def = sr; ED.rooms[sr.id] = sr;
  faceMat.map = alb; faceMat.color.set(E.plain[threeId] || 0xffffff); faceMat.needsUpdate = true;
  storyLook(threeId);
  await choose(cur);
  try { await renderer.compileAsync(scene, camera); } catch (e) { /* compile on the first frame */ }
  canvas.classList.add('on'); $('#loading').classList.add('done');
  measure();
  requestAnimationFrame(frame);
  if (location.hash === '#room') requestAnimationFrame(() => { measure(); scrollTo(0, roomTop + roomLen * 0.08); });
  const at = parseFloat(params.get('at'));   // ?at=0.6: open the room part with 60 % of the pieces laid (screens, demos)
  if (at >= 0 && at <= 1) requestAnimationFrame(() => { measure(); scrollTo(0, roomTop + roomLen * (0.07 + 0.86 * at)); });
  if (location.hash === '#walls' || location.hash === '#photo') { ED.boot = true; edOpen(false); if (location.hash === '#photo') roomsOpen(true); }
  // the other quick colours are fetched ahead only on a good connection, once the page is idle, and not with "save data" (they
  // weigh up to 0.6 MB each; on a phone the first tap on a colour loads it instead)
  const cn = navigator.connection || {}, slow = cn.saveData || /(^|-)2g|3g/.test(cn.effectiveType || '');
  if (!slow) setTimeout(() => (window.requestIdleCallback || setTimeout)(() => E.quick.forEach((m) => { faceOf(m.id).catch(() => {}); albedoOf(m.id).catch(() => {}); }), { timeout: 8000 }), 2500);
}
boot().catch((e) => { $('#loading').textContent = T.error; console.error(e); });
