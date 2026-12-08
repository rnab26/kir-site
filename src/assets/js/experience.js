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
const loader = new THREE.TextureLoader(), maxAniso = renderer.capabilities.getMaxAnisotropy();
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
let cur = BYID[params.get('m')] || byRef(params.get('ref')) || BYID[E.start] || BYID[E.story];   // ?m=<image id> or ?ref=108, else data/experience.json
let walls = 3;
const swatchHTML = () => E.quick.map((m) => `<button type="button" class="sw" data-id="${m.id}" aria-pressed="${m.id === cur.id}" style="--c:${m.c}"><i></i>${m.n}</button>`).join('');
$('#asmSwatches').innerHTML = swatchHTML();
$('#dots').innerHTML = E.quick.map((m) => `<button type="button" class="dot" data-id="${m.id}" aria-pressed="${m.id === cur.id}" style="--c:${m.c}" title="${m.n}" aria-label="${m.n}"></button>`).join('');
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (b && BYID[b.dataset.id]) { if (ED.open && cmWall()) { CM.active = BYID[b.dataset.id]; cmAdd(CM.active); } else if (ED.open) edApply(BYID[b.dataset.id]); else choose(BYID[b.dataset.id]); if (b.classList.contains('pick')) closeSheet(); }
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
  $('#tabs').innerHTML = E.cats.map((c) => `<button type="button" data-tab="${c.c}" aria-pressed="${c.c === tab}">${c.n}</button>`).join('');
  $('#grid').innerHTML = ITEMS.filter((it) => it.c === tab).map((it) => `<button type="button" class="pick" data-id="${it.id}" aria-pressed="${it.id === pid}"><img src="${it.th}" alt="" loading="lazy" width="130" height="163"><b>${it.n}</b><small>${priceText(it)}</small></button>`).join('');
}
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; renderTabs(); } });
let lastFocus = null;
function openSheet() { lastFocus = document.activeElement; tab = (ED.open && edPressedItem() || cur).c; renderTabs(); sheet.hidden = false; $('#sheetClose').focus(); }
function closeSheet() { sheet.hidden = true; if (lastFocus) lastFocus.focus(); }
$('#cur').addEventListener('click', openSheet); $('#moreBtn').addEventListener('click', openSheet);
$('#sheetClose').addEventListener('click', closeSheet);
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (!sheet.hidden) closeSheet(); else if (ED.open) edClose(); });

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
const FLOORS = feat('floor') ? E.floors || [] : [], FBYID = {}; for (const f of FLOORS) FBYID[f.id] = f;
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
    mk: maskSmall({ data: r.mask, width: r.MW, height: r.MH }), thumb: cv.toDataURL('image/jpeg', 0.6), maskRaw: { data: r.mask, width: r.MW, height: r.MH }, src: img,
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
    uHas: { value: new THREE.Vector4() }, uSel: { value: new THREE.Vector4() }, uN: { value: 3 }, uTime: { value: 0 }, uScan: { value: -1 }, uFocus: { value: 0 },
    uGold: { value: new THREE.Vector3(gold.r, gold.g, gold.b) },
    // floor: mask (R), its own light, homography photo px -> (s, t), size in metres, plank texture, planks (width, length, stagger, direction)
    uFOn: { value: 0 }, uFHas: { value: 0 }, uFSel: { value: 0 }, uFM: { value: blank }, uFL: { value: blank }, uFT: { value: blank },
    uFH: { value: new THREE.Matrix3() }, uFSz: { value: new THREE.Vector2(1, 1) }, uFRef: { value: new THREE.Vector3(1, 1, 1) },
    uFP: { value: new THREE.Vector4(0.19, 1.5, -1, 0) }, uFTs: { value: new THREE.Vector2(0.6, 2.4) },
    // presentation: per-wall reveal (slats appear one by one), before/after split (screen x, 2 = off), light mood (0 day, 1 evening, 2 bright)
    uRev: { value: new THREE.Vector4(1, 1, 1, 1) }, uSplit: { value: 2 }, uMood: { value: 0 }, uBg: { value: BGC.clone() }
  },
  vertexShader: VS,
  fragmentShader: `
    uniform sampler2D uPhoto, uMask, uClean, uAmb, uF0, uF1, uF2, uF3, uFM, uFL, uFT;
    uniform vec4 uWin, uHas, uSel, uFP; uniform vec3 uRef, uGold, uFRef; uniform vec2 uImg, uPx, uFSz, uFTs;
    uniform mat3 uH[4], uFH; uniform vec2 uSz[4]; uniform vec4 uPc[4];
    uniform float uN, uTime, uScan, uFocus, uFOn, uFHas, uFSel, uSplit, uMood;
    uniform vec4 uRev; uniform vec3 uBg;
    varying vec2 vUv;
    float hash(float n){ return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
    float fmAt(vec2 p){ return texture2D(uFM, p).r * uFOn; }
    // planks in perspective: rows across, staggered ends, one random window of the wood texture and one tint per plank, joints
    vec3 planks(vec2 P){
      vec3 q = uFH * vec3(P, 1.0); vec2 uv = q.xy / q.z * uFSz;
      vec2 a = uFP.w > 0.5 ? uv.yx : uv;   // a.x across the planks, a.y along them (default: away from the camera)
      float pw = uFP.x, pl = uFP.y;
      float row = floor(a.x / pw);
      float sh = uFP.z < 0.0 ? hash(row * 7.31 + 2.0) * pl : fract(row * uFP.z) * pl;
      float al = a.y + sh, k = floor(al / pl), id = hash(row * 131.7 + k * 17.31 + 0.5);
      vec2 loc = vec2(a.x - row * pw, al - k * pl);
      float fl = step(0.5, hash(id * 5.1 + 0.3));
      vec2 tl = vec2(loc.x, mix(loc.y, pl - loc.y, fl));
      vec2 off = vec2(hash(id * 3.7 + 1.0), hash(id * 9.3 + 2.0)) * uFTs;
      vec2 tuv = (tl + off) / uFTs, cg = vec2(a.x, a.y) / uFTs;
      vec3 tex = textureGrad(uFT, tuv, dFdx(cg), dFdy(cg)).rgb;
      float v = hash(id * 2.3 + 7.0) - 0.5;
      tex *= (1.0 + v * 0.18) * vec3(1.0 + v * 0.05, 1.0, 1.0 - v * 0.06);
      // joints: a thin dark line on each side, faded with distance instead of shimmering
      vec2 fw = fwidth(a) + 1e-5;
      float dx = min(loc.x, pw - loc.x), dy = min(loc.y, pl - loc.y);
      float jx = (1.0 - smoothstep(0.0009, 0.0009 + fw.x, dx)) * clamp(0.003 / fw.x, 0.0, 1.0);
      float jy = (1.0 - smoothstep(0.0007, 0.0007 + fw.y, dy)) * clamp(0.0025 / fw.y, 0.0, 1.0);
      float bev = (1.0 - smoothstep(0.0, 0.004 + fw.x, dx)) * 0.08;
      return tex * (1.0 - bev) * (1.0 - 0.55 * max(jx, jy));
    }
    vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    vec4 maskAt(vec2 p){ return texture2D(uMask, p) * vec4(1.0, step(1.5, uN), step(2.5, uN), step(3.5, uN)); }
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
      if (cov > 0.002 && has > 0.5 && !before && pc.x < 0.0) {
        // free layout: the wall's own picture of the pieces (true scale, drawn in metres), transparent where nothing is laid
        vec3 q = H * vec3(P, 1.0); vec2 st = q.xy / q.z;
        vec4 c4;
        if (w == 0) c4 = texture2D(uF0, st); else if (w == 1) c4 = texture2D(uF1, st); else if (w == 2) c4 = texture2D(uF2, st); else c4 = texture2D(uF3, st);
        float inside = step(0.0, st.x) * step(st.x, 1.0) * step(0.0, st.y) * step(st.y, 1.0);
        col = mix(photo, c4.rgb * texture2D(uClean, puv).rgb / uRef, cov * c4.a * inside);
      } else if (cov > 0.002 && has > 0.5 && !before) {
        vec3 q = H * vec3(P, 1.0); vec2 uv = q.xy / q.z * sz;
        float k = floor(uv.x / pc.x), s = fract(uv.x / pc.x);
        float row = clamp(floor(uv.y / pc.y), 0.0, pc.z - 1.0);
        float g = (pc.w + k) * pc.z + row, t = (uv.y - row * pc.y) / pc.y;
        if (hash(g + 3.7) > 0.5) t = 0.98 - t;
        if (pc.z < 1.5) t += (hash(g * 1.7 + 1.1) - 0.5) * 0.05;
        vec2 st = vec2(clamp(s, 0.004, 0.996), clamp(t, 0.002, 0.998));
        vec3 tex;
        if (w == 0) tex = texture2D(uF0, st).rgb; else if (w == 1) tex = texture2D(uF1, st).rgb; else if (w == 2) tex = texture2D(uF2, st).rgb; else tex = texture2D(uF3, st).rgb;
        // a new finish goes up column by column, each one fading in with a short glow
        float pk = (k + 0.5) * pc.x / max(sz.x, 0.01), al = clamp((rev * 1.3 - pk) / 0.3, 0.0, 1.0);
        tex *= 1.0 + 0.5 * al * (1.0 - al);
        col = mix(photo, tex * texture2D(uClean, puv).rgb / uRef, cov * al);
      }
      float fm = fmAt(puv);
      if (fm > 0.002 && uFHas > 0.5 && !before) col = mix(col, planks(P) * texture2D(uFL, puv).rgb / uFRef, fm);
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

const ED = { rev: [1, 1, 1, 1], split: 2, mood: 0, open: false, room: null, def: null, fix: -1, zoom: 1, zoomGoal: 1, rooms: {}, sel: new Set(), applied: false, dirty: false, c: [0, 0], sc: 1, win: new THREE.Vector4(), goal: new THREE.Vector4(), scan: 2, recent: [], dragging: false, boot: false };
const edEl = $('#ed'), edStage = $('#edStage'), edPinsEl = $('#edPins'), edPanel = $('#edPanel');
// quantities: the wall's real width when the visitor typed it (wl.mw), else the width seen on the photo; the height is the
// room's height (typed or estimated, it also sets the drawing scale). Slats and panels stand up: one column per piece
// width, ceil(height / piece length) pieces per column, plus the cutting margin (data/experience.json > waste, % ).
const dimsOf = (wl) => ({ w: wl.mw || wl.w, h: wl.h, exact: !!(wl.mw && ED.room && ED.room.mh) });
const wasteOf = () => (ED.room && ED.room.waste != null ? ED.room.waste : (E.waste != null ? +E.waste : 5));
const wasteFree = () => (ED.room && ED.room.wasteFree != null ? ED.room.wasteFree : 0);   // free layout: the cuts are counted exactly, a margin only if chosen
const piecesOf = (wl, it) => { const d = dimsOf(wl); return Math.ceil(Math.ceil(d.w / (it.w / 100) - 1e-6) * Math.max(1, Math.ceil(d.h / (it.h / 100) - 1e-6)) * (1 + wasteOf() / 100) - 1e-6); };
const tOf = (r, i) => (i === FL ? r.floor : r.walls[i]);   // a selection index -> wall or floor
const hasFloor = (r) => !!(r && r.floor && FLOORS.length);
const wallSel = () => [...ED.sel].filter((i) => i !== FL);
if (DEMO) { const b = document.createElement('span'); b.textContent = T.edDemo; b.style.cssText = 'position:absolute;top:8px;inset-inline-end:10px;font:700 .62rem/1 system-ui;letter-spacing:.12em;text-transform:uppercase;padding:4px 7px;border-radius:99px;background:#cda56b;color:#100e0b;pointer-events:none;z-index:2'; edPanel.appendChild(b); }
// floor textures: tex is a file in assets/exp/floor/ (or a full URL later, for floors from the Sheet), repeated, with mipmaps
const floorTexCache = {}, floorTex = {};
function floorTexOf(f) {
  if (!floorTexCache[f.id]) floorTexCache[f.id] = load(/^(https?:)?\//.test(f.tex) ? f.tex : E.assets + 'floor/' + f.tex).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(16, maxAniso); t.needsUpdate = true; return (floorTex[f.id] = t); });
  return floorTexCache[f.id];
}
function edPressedItem() {
  const r = ED.room; if (!r || !ED.sel.size || ED.sel.has(FL)) return null;
  const ids = [...ED.sel].map((i) => (r.walls[i].item ? r.walls[i].item.id : ''));
  return ids.every((x) => x && x === ids[0]) ? BYID[ids[0]] : null;
}
function edPressedId() {
  if (ED.room && ED.sel.has(FL)) return ED.room.floor && ED.room.floor.item ? ED.room.floor.item.id : '';
  const it = edPressedItem(); return it ? it.id : '';
}
function edUniforms() {
  const r = ED.room, order = r.walls.map((_, i) => i).sort((a, b) => r.walls[a].ord - r.walls[b].ord), offs = [];
  let off = 0;
  for (const i of order) { offs[i] = off; const it = r.walls[i].item; if (it) off += Math.ceil(dimsOf(r.walls[i]).w / (it.w / 100) - 1e-6); }
  const has = [0, 0, 0, 0], sel = [0, 0, 0, 0];
  r.walls.forEach((wl, i) => {
    const it = wl.item, SW = it ? it.w / 100 : 1, SLn = it ? it.h / 100 : 1, dw = dimsOf(wl).w;   // drawn at the real width when it was typed
    EU.uH.value[i].copy(wl.Hinv); EU.uSz.value[i].set(dw, wl.h);
    sel[i] = ED.sel.has(i) ? 1 : 0;
    if (wl.mode === 'free') {   // free layout: the wall's composition picture, sampled with (s, t)
      const ct = compTex(wl);
      EU.uPc.value[i].set(-1, 1, 1, 0); EU['uF' + i].value = ct || blank; has[i] = ct ? 1 : 0;
      return;
    }
    EU.uPc.value[i].set(SW, SLn, Math.max(1, Math.ceil(wl.h / SLn - 1e-6)), offs[i]);
    const tx = it && faceTex[it.id];
    EU['uF' + i].value = tx || blank; has[i] = tx ? 1 : 0;
  });
  EU.uHas.value.set(...has); EU.uSel.value.set(...sel); EU.uN.value = r.walls.length;
  const fl = hasFloor(r) ? r.floor : null, f = fl && fl.item, ftx = f && floorTex[f.id];
  EU.uFOn.value = fl ? 1 : 0; EU.uFHas.value = ftx ? 1 : 0; EU.uFSel.value = fl && ED.sel.has(FL) ? 1 : 0;
  if (fl) { EU.uFM.value = fl.mask; EU.uFL.value = fl.clean; EU.uFRef.value.copy(fl.ref); EU.uFH.value.copy(fl.Hinv); EU.uFSz.value.set(fl.w, fl.d); }
  if (ftx) { EU.uFT.value = ftx; EU.uFP.value.set(f.pw / 100, f.pl / 100, f.stag, f.dir ? 1 : 0); EU.uFTs.value.set(f.tw / 100, f.th / 100); }
  if (!r.amb && r.photo.image) r.amb = ambOf(r.photo.image, r.W, r.H);
  EU.uAmb.value = r.amb || r.photo; EU.uPhoto.value = r.photo; EU.uMask.value = r.mask; EU.uClean.value = r.clean; EU.uRef.value.copy(r.ref); EU.uImg.value.set(r.W, r.H);
}
const thumb = (it) => (it ? (it.th ? ` style="--c:url('${it.th}')"` : ` style="--c:${it.c}"`) : '');   // a wall product shows its photo, a floor its colour
// a tiny, blurred copy of the photo: the glow beside it (downscaled in steps so it averages instead of aliasing)
function ambOf(img, W, H) {
  let src = img;
  for (const w of [256, 64, 24]) { const c = document.createElement('canvas'); c.width = w; c.height = Math.max(2, Math.round(w * H / W)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); src = c; }
  const t = new THREE.CanvasTexture(src); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t;
}
function edUI() {
  const r = ED.room, fl = hasFloor(r) ? r.floor : null, ws = wallSel(), all = ws.length === r.walls.length, onFloor = ED.sel.has(FL);
  const pin = (t, i) => (t.anchor ? `<button type="button" class="pin${ED.touched ? '' : ' ping'}" data-wall="${i}" aria-pressed="${ED.sel.has(i)}"><i${thumb(t.item)}>${t.item ? '' : '+'}</i>${t.name}</button>` : '');
  const chip = (t, i) => `<button type="button" class="chip" data-wall="${i}" aria-pressed="${ED.sel.has(i)}"><i${thumb(t.item)}>${t.item ? '' : '+'}</i>${t.name}</button>`;
  edPinsEl.innerHTML = r.walls.map(pin).join('') + (fl ? pin(fl, FL) : '');
  $('#edWalls').innerHTML = (ED.mode === 'free' ? '' : `<button type="button" class="chip plain" data-wall="all" aria-pressed="${all}">${T.edAll}</button>`) + r.walls.map(chip).join('') + (fl ? chip(fl, FL) : '');
  const pid = edPressedId();
  if (onFloor) {   // the floor gets floors: the demo floors now, floor products of the Sheet later
    $('#edMats').innerHTML = FLOORS.map((f) => `<button type="button" class="sw" data-floor="${f.id}" aria-pressed="${f.id === pid}"><i style="--c:${f.c}"></i>${f.n}</button>`).join('') +
      `<button type="button" class="chip plain" data-ed-none aria-pressed="${!fl.item}">${T.edFloorNone}</button>`;
  } else {
    const quick = E.quick.map((q) => BYID[q.id]).filter(Boolean), list = [...quick, ...ED.recent.filter((it) => !quick.includes(it))];
    $('#edMats').innerHTML = list.map((it) => {
      const q = E.quick.find((x) => x.id === it.id);
      return `<button type="button" class="sw" data-id="${it.id}" aria-pressed="${it.id === pid}"><i style="${q ? '--c:' + q.c : `background:url('${it.th}') center/cover`}"></i>${q ? q.n : it.n.split(',')[0]}</button>`;
    }).join('') + `<button type="button" class="chip plain" data-ed-more>${T.allModels}</button><button type="button" class="chip plain" data-ed-none aria-pressed="${ws.length > 0 && ws.every((i) => !r.walls[i].item)}">${T.edNone}</button>`;
  }
  const hint = $('#edHint');
  const one = ED.sel.size === 1 && !onFloor ? r.walls[[...ED.sel][0]] : null;
  const od = one ? dimsOf(one) : null;
  const dims = one ? ' · ' + fill(T.edDims, { w: fmt(od.w, od.exact || one.mw ? 2 : 1), h: fmt(od.h, 2) }) : onFloor ? ' · ' + fill(T.edFloorDims, { w: fmt(fl.w, 1), d: fmt(fl.d, 1) }) : '';
  const free = ED.mode === 'free', cw = cmWall();
  hint.textContent = ED.cut ? (CUT.tool === 'obj' ? T.edCutHint : CUT.tool === 'erase' ? T.edEraseHint : T.edPaintHint) : ED.fix >= 0 ? T.edFixHint + dims : cw ? cmInfo(cw) : onFloor ? fill(T.edFloorPick, { w: T.edFloor }) + dims : ED.sel.size ? fill(T.edPick, { w: [...ED.sel].sort().map((i) => r.walls[i].name).join(', ') }) + dims : T.edHint;
  edPanel.classList.toggle('free', free);
  for (const b of document.querySelectorAll('[data-ed-mode]')) b.setAttribute('aria-pressed', String(b.dataset.edMode === (free ? 'free' : 'tile')));
  cmUI(); cutUI();
  $('#edFixBtn').hidden = !one || ED.fix >= 0;
  $('#edFixBar').hidden = ED.fix < 0;
  edPanel.classList.toggle('fixing', ED.fix >= 0);
  $('#edH').textContent = fmt(r.walls[0].h, 2) + ' ' + (T.edDims.split('{h}')[1] || 'm').trim();
  hint.classList.toggle('wait', ED.sel.size > 0 && !ED.applied);
  // total, size and the WhatsApp message with one line per wall (and one for the floor)
  let total = 0, pieces = 0, area = 0, req = false, slatsOnly = true, exact = true;
  const lines = [];
  let freeAny = false;
  for (const wl of r.walls) {
    if (wl.mode === 'free') {   // free wall: exact plates per model from the layout, then the chosen margin
      const d = dimsOf(wl), fw = wasteFree();
      if (!d.exact) exact = false;
      for (const e of compCount(wl).values()) {
        const it = e.it, n = Math.ceil(e.plates * (1 + fw / 100) - 1e-6), u = it.k === 'slats' ? T.unitsSlat : T.units;
        freeAny = true; pieces += n; area += e.area; if (it.k !== 'slats') slatsOnly = false;
        if (it.p != null) total += n * it.p; else req = true;
        lines.push(fill(T.edLine, { w: wl.name, n: it.n, r: it.r, q: fmt(n), u }) + ' · ' + fmt(it.w) + ' ' + T.edCm + (e.cut ? ' · ' + fill(T.edCutN, { n: fmt(e.cut) }) : ''));
      }
      continue;
    }
    const it = wl.item; if (!it) continue;
    const n = piecesOf(wl, it), u = it.k === 'slats' ? T.unitsSlat : T.units, d = dimsOf(wl);
    pieces += n; area += d.w * d.h; if (it.k !== 'slats') slatsOnly = false; if (!d.exact) exact = false;
    if (it.p != null) total += n * it.p; else req = true;
    lines.push(fill(T.edLine, { w: wl.name, n: it.n, r: it.r, q: fmt(n), u }) + ' · ' + fill(T.edDims, { w: fmt(d.w, 2), h: fmt(d.h, 2) }) + ' (' + (d.exact ? T.edExactS : T.edEstS) + ')');
  }
  edMeasUI(exact);
  if (fl && fl.item) {   // floor area: the visible floor's extent, an estimate to confirm on site
    const f = fl.item, a = fl.w * fl.d;
    area += a; if (f.p != null) total += a * f.p; else req = true;
    lines.push(fill(T.edLine, { w: T.edFloor, n: f.n, r: f.r, q: fmt(a, 1), u: T.edFloorUnit }));
  }
  $('#edTotal').textContent = lines.length ? (total ? fmt(total) + ' ₪' : T.onRequest) : '–';
  $('#edMeta').textContent = lines.length ? (pieces ? fill(T.edMeta, { q: fmt(pieces), u: slatsOnly ? T.unitsSlat : T.units, a: fmt(area, 1) }) : fmt(area, 1) + ' ' + T.edFloorUnit) + (req && total ? ' ' + T.edReq : '') : '';
  const wallsDims = r.walls.filter((wl) => wl.mode === 'free' || wl.item).map((wl) => { const d = dimsOf(wl); return wl.name + ' ' + fill(T.edDims, { w: fmt(d.w, 2), h: fmt(d.h, 2) }) + ' (' + (d.exact ? T.edExactS : T.edEstS) + ')'; });
  const tileAny = r.walls.some((wl) => wl.mode !== 'free' && wl.item);
  const msg = [T.edMsg, ...lines, lines.length ? wallsDims.join(' · ') : '',
    freeAny ? T.edExactFree + (wasteFree() ? ' · ' + fill(T.edMsgWaste, { p: wasteFree() }) : '') : '',
    tileAny ? fill(T.edMsgWaste, { p: wasteOf() }) : '', lines.length && !exact ? T.edMsgEst : '',
    total ? fill(T.edMsgTotal, { t: fmt(total) + ' ₪' }) : ''].filter(Boolean).join('\n');
  if (free && cw) {   // free wall: what to buy, model by model, under the total
    const parts = [...compCount(cw).values()].map((e) => fmt(Math.ceil(e.plates * (1 + wasteFree() / 100) - 1e-6)) + ' × ' + fmt(e.it.w) + ' ' + T.edCm);
    $('#edMeta').textContent = parts.length ? parts.join(' · ') : '';
  }
  if (lines.length) $('#edMeta').textContent += ' · ' + ((free && cw ? dimsOf(cw).exact : exact) ? T.edExactS : T.edEstS);
  $('#edWa').href = 'https://wa.me/' + E.wa + '?text=' + encodeURIComponent(msg);
  ED.msg = msg;
  // presentation tools: before / after line, light mood, share the picture
  $('#edTools').innerHTML = `<button type="button" class="chip plain" data-ed-meas aria-pressed="${!!ED.meas}" aria-controls="edMeas">${T.edMeas}</button>` +
    `<button type="button" class="chip plain" data-ed-cut>${T.edCut}</button>` +
    `<button type="button" class="chip plain" data-ed-compare aria-pressed="${ED.split < 1.5}">${T.edCompare}</button>` +
    [T.edDay, T.edEve, T.edBright].map((n, i) => `<button type="button" class="chip plain" data-ed-mood="${i}" aria-pressed="${ED.mood === i}">${n}</button>`).join('') +
    `<button type="button" class="chip plain" data-ed-share>${T.edShare}</button>`;
}
// measures: room height (all walls, also the drawing scale), real width of the selected wall, cutting margin
const measEls = () => ({ el: $('#edMeas'), h: $('#edMeasH'), w: $('#edMeasW'), wl: $('#edMeasWL'), wt: $('#edMeasWT'), waste: $('#edWaste'), note: $('#edMeasNote') });
function edMeasUI(exact) {
  const { el: measEl, h: measH, w: measW, wl: measWL, wt: measWT, waste: measWaste, note: measNote } = measEls();
  if (!measEl) return;
  const r = ED.room; measEl.hidden = !ED.meas || !r;
  if (measEl.hidden) return;
  if (document.activeElement !== measH) measH.value = r.mh ? r.mh : '';
  measH.placeholder = fmt(r.walls[0].h, 2);
  const ws = wallSel(), one = ws.length === 1 ? r.walls[ws[0]] : null;
  measWL.hidden = !one;
  if (one) {
    measWT.textContent = fill(T.edMeasW, { w: one.name });
    if (document.activeElement !== measW) measW.value = one.mw ? one.mw : '';
    measW.placeholder = fmt(one.w, 2);
  }
  measWaste.value = String(ED.mode === 'free' ? wasteFree() : wasteOf());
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
    for (const wl of r.walls) { const a = wl.w / wl.h; wl.h = r.mh; wl.w = a * r.mh; wl._dirty = true; }   // the drawing follows the real height
    edUniforms(); edUI(); toast(T.edSaved);
  });
  measW.addEventListener('change', () => {
    const r = ED.room, ws = wallSel(); if (!r || ws.length !== 1) return;
    const wl = r.walls[ws[0]], v = num(measW.value);
    if (measW.value.trim() === '') { wl.mw = null; wl._dirty = true; edUniforms(); edUI(); return; }
    if (!(v >= 0.3 && v <= 40)) { toast(T.edMeasBad); measW.value = wl.mw || ''; return; }
    wl.mw = Math.round(v * 100) / 100; wl._dirty = true; edUniforms(); edUI(); toast(T.edSaved);
  });
  measWaste.addEventListener('change', () => { if (ED.room) { if (ED.mode === 'free') ED.room.wasteFree = +measWaste.value; else ED.room.waste = +measWaste.value; edUI(); } });
  }
}
// ---------------------------------------------------------------- free layout ("pose libre"): pieces laid one by one on a wall, like a game
// Raphael (8/12/2026): "melanger des modeles, donner des mesures precises d'un mur [...] je veux poser cette plaque la a tel
// endroit, je veux en poser 4 comme ca [...] combien il va falloir de plaques". A wall in free mode has wl.mode = 'free' and
// wl.comp = [{id, x, y, rot}]: each piece is its product at true size (it.w x it.h cm, rot = laid on its side), x / y in metres
// from the wall's bottom-left corner, cut by the wall's edges. The wall is drawn into a canvas in metres and the shader maps it
// with the wall's homography, so any mix of widths stands at its real size and place on the photo.
const CM = { sel: -1, active: null, pal: [], hist: [], redo: [], drag: null, need: false, kerf: 0.003 };
const pieceDims = (p) => { const it = BYID[p.id], w = it ? it.w / 100 : 0.2, h = it ? it.h / 100 : 2.9; return p.rot ? [h, w] : [w, h]; };
const wallWH = (wl) => { const d = dimsOf(wl); return [d.w, d.h]; };
const cmOn = () => ED.open && ED.mode === 'free' && !!cmWall();
function cmWall() { const r = ED.room; if (!r || ED.mode !== 'free') return null; const i = wallSel()[0]; return i != null && r.walls[i] && r.walls[i].mode === 'free' ? r.walls[i] : null; }
const round2 = (v) => Math.round(v * 1000) / 1000;
function compDraw(wl) {
  const [W, H] = wallWH(wl), S = Math.min(360, 2048 / Math.max(W, H)), cw = Math.max(2, Math.round(W * S)), ch = Math.max(2, Math.round(H * S));
  let cv = wl._cv; if (!cv) cv = wl._cv = document.createElement('canvas');
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; if (wl._ct) { wl._ct.dispose(); wl._ct = null; } }
  const g = cv.getContext('2d'); g.clearRect(0, 0, cw, ch);
  for (const p of wl.comp) {
    const [pw, ph] = pieceDims(p), x = p.x * S, y = (H - p.y - ph) * S, w = pw * S, h = ph * S, t = faceTex[p.id], img = t && t.image;
    if (img) {
      g.save();
      if (p.rot) { g.translate(x + w / 2, y + h / 2); g.rotate(Math.PI / 2); g.drawImage(img, -h / 2, -w / 2, h, w); } else g.drawImage(img, x, y, w, h);
      g.restore();
    } else {   // the face is still loading: its colour for now, redrawn when it arrives
      g.fillStyle = (E.quick.find((q) => q.id === p.id) || { c: '#b9a58a' }).c; g.fillRect(x, y, w, h);
      faceOf(p.id).then(() => { wl._dirty = true; CM.need = true; }).catch(() => {});
    }
    g.strokeStyle = 'rgba(0,0,0,.32)'; g.lineWidth = Math.max(1, S * 0.0025); g.strokeRect(x, y, w, h);   // the joint between two pieces
  }
}
function compTex(wl) {
  if (!wl.comp || !wl.comp.length) return null;
  if (!wl._ct || wl._dirty) {
    compDraw(wl);
    if (!wl._ct) { const t = new THREE.CanvasTexture(wl._cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso); wl._ct = t; }
    wl._ct.needsUpdate = true; wl._dirty = false;
  }
  return wl._ct;
}
// exact plates per model: every piece cut by the wall's edges; what is cut off a piece's length is re-used for a shorter piece of
// the same model (first fit decreasing, 3 mm per saw cut). A piece cut in width still takes a whole plate.
function compCount(wl) {
  const [W, H] = wallWH(wl), by = new Map();
  for (const p of wl.comp) {
    const it = BYID[p.id]; if (!it) continue;
    const [pw, ph] = pieceDims(p), uw = Math.min(p.x + pw, W) - Math.max(p.x, 0), uh = Math.min(p.y + ph, H) - Math.max(p.y, 0);
    if (uw <= 0.002 || uh <= 0.002) continue;   // outside the wall
    let e = by.get(p.id); if (!e) by.set(p.id, (e = { it, need: [], laid: 0, area: 0, cut: 0 }));
    const L = it.h / 100, need = Math.min(L, p.rot ? uw : uh);
    e.need.push(need); e.laid++; e.area += uw * uh; if (need < L - 0.002) e.cut++;
  }
  for (const e of by.values()) {
    const L = e.it.h / 100, bins = [];
    for (const n of e.need.slice().sort((a, b) => b - a)) { const b = bins.findIndex((rest) => rest >= n - 1e-6); if (b >= 0) bins[b] -= n + CM.kerf; else bins.push(L - n - CM.kerf); }
    e.plates = bins.length;
  }
  return by;
}
function compCover(wl) {   // share of the wall covered (2 cm cells), uncovered width at the floor, overlaps
  const [W, H] = wallWH(wl), c = 0.02, nx = Math.max(1, Math.round(W / c)), ny = Math.max(1, Math.round(H / c)), grid = new Uint8Array(nx * ny);
  for (const p of wl.comp) {
    const [pw, ph] = pieceDims(p), x0 = Math.max(0, Math.round(p.x / c)), x1 = Math.min(nx, Math.round((p.x + pw) / c)), y0 = Math.max(0, Math.round(p.y / c)), y1 = Math.min(ny, Math.round((p.y + ph) / c));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = y * nx + x; if (grid[k] < 2) grid[k]++; }
  }
  let cov = 0, over = 0, gap = 0;
  for (let k = 0; k < grid.length; k++) { if (grid[k]) cov++; if (grid[k] > 1) over++; }
  for (let x = 0; x < nx; x++) { let any = 0; for (let y = 0; y < ny; y++) if (grid[y * nx + x]) { any = 1; break; } if (!any) gap++; }
  return { cov: cov / grid.length, over: over > 3, gap: gap * c };
}
function cmHist() { const wl = cmWall(); if (!wl) return; CM.hist.push({ wl, comp: JSON.stringify(wl.comp) }); if (CM.hist.length > 80) CM.hist.shift(); CM.redo = []; }
function cmChanged(wl) { wl._dirty = true; ED.dirty = true; CM.need = true; edUniforms(); edUI(); }
function cmUndo(redo) {
  const from = redo ? CM.redo : CM.hist, to = redo ? CM.hist : CM.redo, s = from.pop(); if (!s) return;
  to.push({ wl: s.wl, comp: JSON.stringify(s.wl.comp) }); s.wl.comp = JSON.parse(s.comp); CM.sel = -1; tap(0.3); cmChanged(s.wl);
}
const rowOf = (wl, y, h) => wl.comp.filter((o) => { const oh = pieceDims(o)[1]; return o.y < y + h - 0.005 && o.y + oh > y + 0.005; });
function nextX(wl, y = 0, h = 0.01) { let e = 0; for (const o of rowOf(wl, y, h)) e = Math.max(e, o.x + pieceDims(o)[0]); return round2(e); }
function snapPos(wl, idx, x, y, pw, ph, thr) {   // edges stick to the wall's edges and to the other pieces' edges
  const [W, H] = wallWH(wl); let bx = x, by = y, dx = thr, dy = thr;
  const tx = (v) => { const d = Math.abs(v - x); if (d < dx) { dx = d; bx = v; } }, ty = (v) => { const d = Math.abs(v - y); if (d < dy) { dy = d; by = v; } };
  tx(0); tx(W - pw); ty(0); ty(H - ph);
  wl.comp.forEach((o, j) => { if (j === idx) return; const [ow, oh] = pieceDims(o); tx(o.x + ow); tx(o.x - pw); tx(o.x); tx(o.x + ow - pw); ty(o.y + oh); ty(o.y - ph); ty(o.y); });
  return [round2(Math.round(bx * 1000) / 1000), round2(Math.max(0, by))];
}
function placeAt(wl, id, at) {   // where a piece dropped at a wall point lands: x stuck to the nearest edge, standing on the floor or on what is below
  const H = wallWH(wl)[1], [pw, ph] = pieceDims({ id }), x = snapPos(wl, -1, at[0] - pw / 2, 0, pw, ph, 0.05)[0];
  const below = wl.comp.filter((o) => { const [ow, oh] = pieceDims(o); return o.x < x + pw - 0.005 && o.x + ow > x + 0.005 && o.y + oh <= at[1] + 0.005; });
  let y = below.length ? round2(Math.max(...below.map((o) => o.y + pieceDims(o)[1]))) : 0;
  if (y >= H - 0.01) y = 0;
  return [x, y, pw, ph];
}
function cmAdd(it, at) {   // a piece of it: at a spot (snapped), else next in line at the floor
  const wl = cmWall(); if (!wl || !it) return;
  const W = wallWH(wl)[0];
  let x, y = 0;
  if (at) [x, y] = placeAt(wl, it.id, at);
  else { x = nextX(wl); if (x >= W - 0.005) { toast(T.edFull); return; } }
  cmHist(); wl.comp.push({ id: it.id, x, y, rot: 0 }); CM.sel = wl.comp.length - 1; CM.active = it;
  cmPal(it); tap(0.45); cmChanged(wl);
}
function cmInsert(n) {   // n copies right after the selected piece; the pieces after it in its row move along
  const wl = cmWall(), p = wl && wl.comp[CM.sel]; if (!p) return;
  const [pw, ph] = pieceDims(p), W = wallWH(wl)[0];
  cmHist();
  for (const o of rowOf(wl, p.y, ph)) if (o !== p && o.x >= p.x + pw - 0.005) o.x = round2(o.x + n * pw);
  for (let k = 1; k <= n; k++) wl.comp.push({ id: p.id, x: round2(p.x + k * pw), y: p.y, rot: p.rot });
  CM.sel = wl.comp.length - 1; tap(0.45); cmChanged(wl);
  if (p.x + (n + 1) * pw > W + 0.005) toast(T.edFull);
}
function cmFillWith(wl, it, x0) {   // columns of it from x0 to the wall's end, stacked up to the ceiling when the piece is short
  const [W, H] = wallWH(wl), [pw, ph] = pieceDims({ id: it.id });
  for (let x = x0; x < W - 0.005; x = round2(x + pw)) for (let y = 0; y < H - 0.005; y = round2(y + ph)) wl.comp.push({ id: it.id, x: round2(x), y: round2(y), rot: 0 });
}
function cmRepeat() {   // the pieces laid so far are the pattern: repeated along the wall to its end
  const wl = cmWall(); if (!wl || !wl.comp.length) { toast(T.edFreeHint); return; }
  const W = wallWH(wl)[0], x0 = Math.min(...wl.comp.map((o) => o.x)), x1 = Math.max(...wl.comp.map((o) => o.x + pieceDims(o)[0])), span = x1 - x0;
  if (span < 0.01 || x1 >= W - 0.005) { toast(T.edFull); return; }
  cmHist();
  const pat = wl.comp.slice();
  for (let k = 1; x0 + k * span < W - 0.005; k++) for (const o of pat) { const x = round2(o.x + k * span); if (x < W - 0.005) wl.comp.push({ id: o.id, x, y: o.y, rot: o.rot }); }
  CM.sel = -1; tap(0.5); cmChanged(wl);
}
function cmPal(it) { if (it && !CM.pal.includes(it.id)) CM.pal.unshift(it.id); if (CM.pal.length > 10) CM.pal.length = 10; }
function cmEnter() {   // the selected wall (or the facing one) becomes a free wall; it starts from what was on it
  const r = ED.room; if (!r) return;
  let i = wallSel()[0];
  if (i == null) i = r.walls.map((_, k) => k).sort((a, b) => (r.walls[a].ord || 0) - (r.walls[b].ord || 0))[0];
  ED.sel = new Set([i]); ED.applied = false;
  const wl = r.walls[i];
  if (wl.mode !== 'free') {
    wl.mode = 'free';
    if (!wl.comp) { wl.comp = []; if (wl.item) cmFillWith(wl, wl.item, 0); }
    wl._dirty = true;
  }
  if (!CM.pal.length) { for (const q of E.quick) cmPal(BYID[q.id]); for (const it of ED.recent) cmPal(it); }
  for (const p of wl.comp) cmPal(BYID[p.id]);
  if (wl.item) cmPal(wl.item);
  CM.active = CM.active || wl.item || BYID[CM.pal[0]]; CM.sel = -1;
  for (const id of CM.pal) faceOf(id).then(() => { wl._dirty = true; CM.need = true; }).catch(() => {});
}
function homPt(wl, s, t) { const M = homFwd(wl.q), z = M[6] * s + M[7] * t + M[8]; return [(M[0] * s + M[1] * t + M[2]) / z, (M[3] * s + M[4] * t + M[5]) / z]; }   // (s, t) -> photo px
function cmToWall(X, Y, wl) {   // screen point -> metres on the wall plane (x along it, y up from the floor)
  const [px, py] = toPhoto(X, Y), v = new THREE.Vector3(px, py, 1).applyMatrix3(wl.Hinv), [W, H] = wallWH(wl);
  return [v.x / v.z * W, v.y / v.z * H];
}
function cmHit(wl, m) { for (let j = wl.comp.length - 1; j >= 0; j--) { const p = wl.comp[j], [pw, ph] = pieceDims(p); if (m[0] >= p.x && m[0] <= p.x + pw && m[1] >= p.y && m[1] <= p.y + ph) return j; } return -1; }
// overlay: the wall's outline, every piece's outline, the selected one in gold with its width, the piece being dragged in
const cmSvg = $('#edCompSvg');
function cmOverlay() {
  if (!cmSvg) return;
  const wl = cmWall(); cmSvg.parentNode.hidden = !wl; if (!wl) return;
  const [W, H] = wallWH(wl), M = homFwd(wl.q);
  const P = (x, y) => { const s = x / W, t = y / H, z = M[6] * s + M[7] * t + M[8]; return toScreen((M[0] * s + M[1] * t + M[2]) / z, (M[3] * s + M[4] * t + M[5]) / z); };
  const poly = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)].map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ');
  let s = `<polygon class="cw" points="${poly(0, 0, W, H)}"/>`;
  wl.comp.forEach((p, j) => { if (j === CM.sel) return; const [pw, ph] = pieceDims(p); s += `<polygon class="cp" points="${poly(p.x, p.y, pw, ph)}"/>`; });
  const sp = wl.comp[CM.sel];
  if (sp) {
    const [pw, ph] = pieceDims(sp), c = P(sp.x + pw / 2, Math.min(sp.y + ph, H) - Math.min(ph, H - sp.y) * 0.08);
    s += `<polygon class="cs" points="${poly(sp.x, sp.y, pw, Math.min(ph, H - sp.y))}"/><text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" class="ct">${fmt(Math.round((sp.rot ? BYID[sp.id].h : BYID[sp.id].w)))} ${T.edCm}</text>`;
  }
  const dg = CM.drag && CM.drag.ghost;
  if (dg) s += `<polygon class="cg" points="${poly(dg[0], dg[1], dg[2], Math.min(dg[3], H - dg[1]))}"/>`;
  cmSvg.innerHTML = s;
}
// the panel of the free mode: models (tap = next in line, drag = where you drop it), actions, live info
function cmUI() {
  const wl = cmWall(), ui = $('#edCompUI'); if (!ui) return;
  ui.hidden = !wl; if (!wl) return;
  $('#edPal').innerHTML = CM.pal.map((id) => BYID[id]).filter(Boolean).map((it) => `<button type="button" class="sw cpal" data-cid="${it.id}" aria-pressed="${CM.active && CM.active.id === it.id}" title="${it.n}"><i style="background:${(E.quick.find((q) => q.id === it.id) || { c: '#8a7a66' }).c} url('${it.th}') center/cover"></i><span>${String(it.r).split(' ')[0]}<b>${fmt(it.w)} ${T.edCm}</b></span></button>`).join('') +
    `<button type="button" class="chip plain" data-ed-more>${T.edMore}</button>`;
  const p = wl.comp[CM.sel], [W, H] = wallWH(wl), b = (k, label, extra = '') => `<button type="button" class="chip plain" data-cm="${k}"${extra}>${label}</button>`;
  let a = b('undo', '↶', ` aria-label="${T.edUndo}" title="${T.edUndo}"${CM.hist.length ? '' : ' disabled'}`) + b('redo', '↷', ` aria-label="${T.edRedo}" title="${T.edRedo}"${CM.redo.length ? '' : ' disabled'}`);
  if (p) {
    const act = CM.active && CM.active.id !== p.id ? b('swap', fill(T.edSwap, { n: fmt(CM.active.w) + ' ' + T.edCm })) : '';
    a += b('dup', T.edDup) + b('x4', '×4') + b('left', '◀', ` aria-label="${T.edNudgeL}"`) + b('right', '▶', ` aria-label="${T.edNudgeR}"`) + act + b('rot', T.edRot) + b('del', T.edDel);
  } else {
    a += `<button type="button" class="chip plain" data-ed-meas aria-pressed="${!!ED.meas}">${fill(T.edDims, { w: fmt(W, 2), h: fmt(H, 2) })} ✎</button>` + b('repeat', T.edRepeat) + b('fill', T.edFill) + b('clear', T.edClear) + `<button type="button" class="chip plain" data-ed-cut>${T.edCut}</button>` + `<button type="button" class="chip plain" data-ed-share>${T.edShare}</button>`;
  }
  $('#edAct').innerHTML = a;
}
function cmInfo(wl) {
  if (!wl.comp.length) return T.edFreeHint;
  const p = wl.comp[CM.sel];
  if (p) { const it = BYID[p.id]; return fill(T.edFreeSel, { n: it.n.split(',')[0], cm: fmt(p.rot ? it.h : it.w), x: fmt(Math.round(p.x * 100)) }); }
  const [W, H] = wallWH(wl), c = compCover(wl);
  return fill(T.edFreeInfo, { w: fmt(W, 2), h: fmt(H, 2), c: fmt(Math.min(100, Math.round(c.cov * 100))) }) + (c.gap >= 0.01 ? ' · ' + fill(T.edFreeGap, { g: fmt(Math.round(c.gap * 100)) }) : '') + (c.over ? ' · ' + T.edFreeOver : '');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cm]'); if (!b || !ED.open) return;
  const wl = cmWall(); if (!wl) return;
  const k = b.dataset.cm, p = wl.comp[CM.sel];
  if (k === 'undo') return cmUndo(false);
  if (k === 'redo') return cmUndo(true);
  if (k === 'repeat') return cmRepeat();
  if (k === 'fill') { const it = CM.active; if (!it) return; const x0 = nextX(wl); if (x0 >= wallWH(wl)[0] - 0.005) { toast(T.edFull); return; } cmHist(); cmFillWith(wl, it, x0); CM.sel = -1; tap(0.5); return cmChanged(wl); }
  if (k === 'clear') { if (!wl.comp.length || !confirm(T.edClearQ)) return; cmHist(); wl.comp = []; CM.sel = -1; toast(T.edCleared); return cmChanged(wl); }
  if (!p) return;
  if (k === 'dup') return cmInsert(1);
  if (k === 'x4') return cmInsert(4);
  cmHist();
  if (k === 'del') { wl.comp.splice(CM.sel, 1); CM.sel = -1; }
  else if (k === 'left' || k === 'right') p.x = round2(p.x + (k === 'left' ? -0.01 : 0.01));
  else if (k === 'rot') { p.rot = p.rot ? 0 : 1; const [, ph] = pieceDims(p); if (p.y + ph > wallWH(wl)[1]) p.y = round2(Math.max(0, wallWH(wl)[1] - ph)); }
  else if (k === 'swap' && CM.active) p.id = CM.active.id;
  tap(0.35); cmChanged(wl);
});
// palette: a tap adds the model next in line, a drag lays it where it is dropped on the wall
{
  let pd = null;
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-cid]'); if (!b || !ED.open) return;
    pd = { id: b.dataset.cid, x: e.clientX, y: e.clientY, moved: false, el: b };
    try { b.setPointerCapture(e.pointerId); } catch (er) { /* fine */ }
  });
  document.addEventListener('pointermove', (e) => {
    if (!pd) return;
    const wl = cmWall(); if (!wl) return;
    if (!pd.moved && Math.abs(e.clientY - pd.y) > 12 && Math.abs(e.clientY - pd.y) > Math.abs(e.clientX - pd.x)) pd.moved = true;
    if (!pd.moved) return;
    const m = cmToWall(e.clientX, e.clientY, wl), [W, H] = wallWH(wl), pr = edPanel.getBoundingClientRect();
    const overPanel = e.clientX >= pr.left && e.clientX <= pr.right && e.clientY >= pr.top && e.clientY <= pr.bottom;
    if (overPanel || !(m[0] > -0.2 && m[0] < W + 0.2 && m[1] > -0.2 && m[1] < H + 0.2)) { CM.drag = null; return; }
    CM.drag = { ghost: placeAt(wl, pd.id, m), at: m };
  });
  const end = () => {
    if (!pd) return;
    const it = BYID[pd.id], d = CM.drag;
    if (!pd.moved) { CM.active = it; cmAdd(it); }
    else if (d) { CM.active = it; cmAdd(it, d.at); }
    pd = null; CM.drag = null;
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', () => { pd = null; CM.drag = null; });
}
// ---------------------------------------------------------------- "Detourer": fix the outline of what stands in front of the walls, by hand
// Raphael (8/12/2026): "mieux detecter les bords des objets". The automatic outline misses low-contrast things (white letters
// on a pale wall, a chrome leg, a sheer curtain), so: tap an object = Segment Anything cuts it out of the walls (tap it again to
// put it back); finger brush = erase (stays in front) or paint (wall again). Every change can be undone. The edits are replayed
// on the room's original mask, so undo is exact.
const CUT = { tool: 'obj', size: 1, hist: [], busy: false };
function cutBase(r) {   // the room's original mask as RGBA pixels (top row first), kept once
  if (r.mbase) return r.mbase;
  let w, h, d;
  if (r.maskRaw) ({ data: d, width: w, height: h } = r.maskRaw);
  else {
    const img = r.mask.image; w = img.naturalWidth || img.width; h = img.naturalHeight || img.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); d = g.getImageData(0, 0, w, h).data;
  }
  r.mbase = { w, h, d: new Uint8Array(d) }; r.edits = r.edits || []; return r.mbase;
}
function cutApply(r) {   // original mask + every edit, in order -> the mask the shader and the wall picking use
  const b = cutBase(r), d = new Uint8Array(b.d), W = b.w, H = b.h, n = r.walls.length;
  for (const e of r.edits) {
    if (e.t === 'obj') { for (let i = 0; i < W * H; i++) { const k = e.f[i]; if (k) { const keep = 1 - k / 255; for (let c = 0; c < n; c++) d[i * 4 + c] = Math.round(d[i * 4 + c] * keep); } } }
    else for (const [x, y] of e.pts) {
      const R = e.r, x0 = Math.max(0, Math.floor(x - R - 1)), x1 = Math.min(W - 1, Math.ceil(x + R + 1)), y0 = Math.max(0, Math.floor(y - R - 1)), y1 = Math.min(H - 1, Math.ceil(y + R + 1));
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const a = clamp(R + 0.5 - Math.hypot(xx + 0.5 - x, yy + 0.5 - y), 0, 1); if (a <= 0) continue;
        const i = (yy * W + xx) * 4;
        if (e.t === 'erase') { for (let c = 0; c < n; c++) d[i + c] = Math.round(d[i + c] * (1 - a)); }
        else if (e.wall >= 0) { d[i + e.wall] = Math.max(d[i + e.wall], Math.round(255 * a)); for (let c = 0; c < n; c++) if (c !== e.wall) d[i + c] = Math.round(d[i + c] * (1 - a)); }
      }
    }
  }
  if (r.mask && r.mask.isDataTexture && r.mask.image.width === W) { r.mask.image.data.set(flipRows(d, W, H)); r.mask.needsUpdate = true; }
  else { const t = dataTex(d, W, H, false); r.mask = t; }
  r.mk = maskSmall({ data: d, width: W, height: H });
  if (r === SR) RU.uMask.value = r.mask;
  edUniforms();
}
const cutPx = (r, px, py) => { const b = cutBase(r); return [px / r.W * b.w, py / r.H * b.h]; };   // photo px -> mask px
async function cutObject(X, Y) {
  const r = ED.room; if (!r || CUT.busy) return;
  const [px, py] = toPhoto(X, Y), b = cutBase(r), [mx, my] = cutPx(r, px, py), mi = Math.floor(my) * b.w + Math.floor(mx);
  if (mx < 0 || my < 0 || mx >= b.w || my >= b.h) return;
  const rr = Math.max(3, Math.round(12 / ED.sc * (b.w / r.W))), on = (e) => { for (let dy = -rr; dy <= rr; dy += 2) for (let dx = -rr; dx <= rr; dx += 2) { const x = Math.floor(mx) + dx, y = Math.floor(my) + dy; if (x >= 0 && y >= 0 && x < b.w && y < b.h && e.f[y * b.w + x] > 127) return true; } return false; };
  const hit = r.edits.map((e, k) => (e.t === 'obj' && on(e) ? k : -1)).filter((k) => k >= 0).pop();   // tapped again (within a finger's width): put back
  if (hit != null) { CUT.hist.push(r.edits.slice()); r.edits.splice(hit, 1); cutApply(r); tap(0.35); toast(T.edCutBack); return; }   // tapped again: put back
  CUT.busy = true;
  try {
    if (!detector) detector = await import(E.detect);
    busy(fill(T.edCutLoad, { p: 0 }), 0.05);
    await detector.loadSam((p) => busy(fill(T.edCutLoad, { p: Math.round(p * 100) }), 0.05 + p * 0.6));
    busy(T.edCutWork, 0.8);
    const src = r.src || r.photo.image, sw = src.naturalWidth || src.width;
    const res = await detector.samPoint(src, px / r.W * sw, py / r.H * (src.naturalHeight || src.height));
    busy(null);
    if (!res) { toast(T.edCutNone); return; }
    const f = new Uint8Array(b.w * b.h), raw = new Float32Array(b.w * b.h);
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) raw[y * b.w + x] = res.mask[Math.min(res.h - 1, Math.floor((y + 0.5) / b.h * res.h)) * res.w + Math.min(res.w - 1, Math.floor((x + 0.5) / b.w * res.w))];
    // 1 px feather so the cut edge stays anti-aliased
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < b.w && yy < b.h) { s += raw[yy * b.w + xx]; n++; } } f[y * b.w + x] = Math.round(s / n * 255); }
    CUT.hist.push(r.edits.slice()); r.edits.push({ t: 'obj', f }); cutApply(r); tap(0.5); toast(T.edCutDone);
  } catch (er) { console.error(er); busy(T.edFail, 1); setTimeout(() => busy(null), 3000); }
  finally { CUT.busy = false; }
}
function cutWallAt(r, px, py) {   // the wall whose outline contains the point (for the paint brush)
  for (let i = 0; i < r.walls.length; i++) { const v = new THREE.Vector3(px, py, 1).applyMatrix3(r.walls[i].Hinv), s = v.x / v.z, t = v.y / v.z; if (s >= -0.01 && s <= 1.01 && t >= -0.01 && t <= 1.01) return i; }
  return -1;
}
let stroke = null;
function cutStroke(X, Y, start) {
  const r = ED.room, [px, py] = toPhoto(X, Y), [mx, my] = cutPx(r, px, py), b = cutBase(r);
  if (start) {
    const R = [10, 20, 36][CUT.size] / ED.sc * (b.w / r.W);
    stroke = { t: CUT.tool, r: R, pts: [], wall: CUT.tool === 'paint' ? cutWallAt(r, px, py) : -1 };
    CUT.hist.push(r.edits.slice()); r.edits.push(stroke);
  }
  if (!stroke) return;
  const last = stroke.pts[stroke.pts.length - 1];
  if (last) { const dd = Math.hypot(mx - last[0], my - last[1]), st = Math.max(1, stroke.r * 0.4); for (let k = 1; k * st < dd; k++) stroke.pts.push([last[0] + (mx - last[0]) * k * st / dd, last[1] + (my - last[1]) * k * st / dd]); }
  stroke.pts.push([mx, my]); CUT.need = true;
}
function cutUI() {
  const on = ED.cut, bar = $('#edCutBar'); if (!bar) return;
  bar.hidden = !on; edPanel.classList.toggle('cutting', !!on); if (!on) return;
  const b = (k, v, label) => `<button type="button" class="chip plain" data-cut-${k}="${v}" aria-pressed="${(k === 'tool' ? CUT.tool : CUT.size) == v}">${label}</button>`;
  bar.innerHTML = b('tool', 'obj', T.edCutObj) + b('tool', 'erase', T.edErase) + b('tool', 'paint', T.edPaint) +
    (CUT.tool === 'obj' ? '' : b('size', 0, 'S') + b('size', 1, 'M') + b('size', 2, 'L')) +
    `<button type="button" class="chip plain" data-cut-undo aria-label="${T.edUndo}"${CUT.hist.length ? '' : ' disabled'}>↶</button><button class="go" type="button" data-cut-end>${T.edDone}</button>`;
}
document.addEventListener('click', (e) => {
  if (!ED.open) return;
  if (e.target.closest('[data-ed-cut]')) { ED.cut = true; CM.sel = -1; cutBase(ED.room); tap(0.3); edUI(); return; }
  const t = e.target.closest('[data-cut-tool]'); if (t) { CUT.tool = t.dataset.cutTool; edUI(); return; }
  const z = e.target.closest('[data-cut-size]'); if (z) { CUT.size = +z.dataset.cutSize; edUI(); return; }
  if (e.target.closest('[data-cut-undo]')) { const s = CUT.hist.pop(); if (s && ED.room) { ED.room.edits = s; cutApply(ED.room); tap(0.3); edUI(); } return; }
  if (e.target.closest('[data-cut-end]')) { ED.cut = false; edUI(); }
});

if (QD.has('debug')) window.__ed = { ED, CM, CUT, toScreen, toPhoto, compCount };   // automated checks (?debug)
// leaving the page with laid pieces: the browser asks first (nothing is saved on the server)
addEventListener('beforeunload', (e) => { const r = ED.room; if (r && r.walls.some((w) => w.mode === 'free' && w.comp && w.comp.length)) { e.preventDefault(); e.returnValue = ''; } });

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
  if (ED.mode === 'free') {   // free layout: one wall at a time, a tap elsewhere only changes the wall
    if (typeof i !== 'number' || i < 0 || i === FL) return;
    ED.sel = new Set([i]); cmEnter(); CM.hist = []; CM.redo = []; ED.touched = true; tap(0.3); edUniforms(); edUI(); edFocusWall(i); return;
  }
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
  for (const i of targets) { r.walls[i].item = it; r.walls[i].mode = 'tile'; if (it) ED.rev[i] = 0; }
  if (it && !E.quick.some((q) => q.id === it.id)) ED.recent = [it, ...ED.recent.filter((x) => x.id !== it.id)].slice(0, 4);
  ED.applied = true; ED.dirty = true; ED.touched = true; tap(0.45);
  edUniforms(); edUI();
  if (it && !faceTex[it.id]) { try { await faceOf(it.id); } catch (e) { /* keep the photo */ } for (const i of targets) ED.rev[i] = 0; if (ED.open) edUniforms(); }
}
async function edApplyFloor(f) {
  const r = ED.room; if (!hasFloor(r)) return;
  r.floor.item = f; ED.sel = new Set([FL]); ED.applied = true; ED.dirty = true; ED.touched = true; tap(0.45);
  edUniforms(); edUI();
  if (f && !floorTex[f.id]) { try { await floorTexOf(f); } catch (e) { /* keep the photo */ } if (ED.open) edUniforms(); }
}
function edOpen(push = true) {
  if (ED.open || !ED.def) return;
  if (!ED.room) ED.room = ED.def;
  if (ED.room === ED.def && !ED.dirty) ED.def.walls.forEach((wl, i) => { wl.item = walls === 3 || i === ED.def.order[0] ? cur : null; });
  for (const wl of ED.room.walls) if (wl.item) faceOf(wl.item.id).then(() => ED.open && edUniforms()).catch(() => {});
  const fromStory = roomPass.enabled && RU.uMix.value > 0.5;
  ED.open = true; edEl.hidden = false; document.documentElement.classList.add('ed-on');
  ED.sel = new Set(); ED.applied = false; ED.t0 = clock.elapsedTime;
  if (!ED.c[0]) ED.c = [ED.room.W / 2, ED.room.H / 2];
  edUniforms(); edUI(); edView();
  ED.win.copy(fromStory ? RU.uWin.value : ED.goal);
  renderPass.enabled = bloom.enabled = outPass.enabled = roomPass.enabled = false; editPass.enabled = true;
  if (push && history.pushState) history.pushState({ ed: 1 }, '', location.pathname + location.search + '#walls');
  $('#edBack').focus({ preventScroll: true });
}
function edClose(fromPop) {
  if (!ED.open) return;
  if (!fromPop && history.state && history.state.ed) { history.back(); return; }
  if (ED.fix >= 0) fixEnd();
  ED.cut = false; roomsOpen(false); busy(null);
  ED.open = false; edEl.hidden = true; editPass.enabled = false; document.documentElement.classList.remove('ed-on');
  if (!sheet.hidden) closeSheet();
  if (location.hash === '#walls' && history.replaceState) history.replaceState(null, '', location.pathname + location.search + '#room');
  if (ED.boot) { ED.boot = false; measure(); scrollTo(0, roomTop + roomLen * 0.97); }
}
addEventListener('popstate', () => { if (ED.open) edClose(true); });
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-ed-open]')) { edOpen(); return; }
  if (e.target.closest('[data-ed-photo]')) { if (!ED.def) return; edOpen(); document.getElementById('edFile').click(); return; }   // straight to the photo picker (same tap)
  if (!ED.open) return;
  const w = e.target.closest('[data-wall]');
  if (w) { edSelect(w.dataset.wall === 'all' ? 'all' : +w.dataset.wall); return; }
  const fb = e.target.closest('[data-floor]');
  if (fb) { edApplyFloor(FBYID[fb.dataset.floor] || null); return; }
  if (e.target.closest('[data-ed-none]')) { if (ED.sel.has(FL)) edApplyFloor(null); else edApply(null); return; }
  if (e.target.closest('[data-ed-more]')) openSheet();
  const mb = e.target.closest('[data-ed-mode]');
  if (mb) { ED.mode = mb.dataset.edMode === 'free' ? 'free' : 'tile'; if (ED.mode === 'free') cmEnter(); else { CM.sel = -1; ED.sel = new Set(); } CM.hist = []; CM.redo = []; tap(0.35); edUniforms(); edUI(); return; }
  if (e.target.closest('[data-ed-meas]')) { ED.meas = !ED.meas; tap(0.3); edUI(); return; }
  if (e.target.closest('[data-ed-compare]')) { ED.split = ED.split < 1.5 ? 2 : 0.5; tap(0.3); edUI(); return; }
  const md = e.target.closest('[data-ed-mood]'); if (md) { ED.mood = +md.dataset.edMood; tap(0.3); edUI(); return; }
  if (e.target.closest('[data-ed-share]')) edShare();
});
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
$('#edBack').addEventListener('click', () => edClose());
let drag = null;
edStage.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, c: [...ED.c], moved: false };
  if (ED.cut && CUT.tool !== 'obj') { drag.brush = true; cutStroke(e.clientX, e.clientY, true); try { edStage.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } return; }
  const wl = ED.cut ? null : cmWall();
  if (wl && ED.fix < 0) {   // free layout: a press on a piece picks it up (it follows the finger, its edges stick to the others)
    const m = cmToWall(e.clientX, e.clientY, wl), j = cmHit(wl, m);
    if (j >= 0) { const p = wl.comp[j]; drag.piece = { j, m, x: p.x, y: p.y, hist: false }; if (CM.sel !== j) { CM.sel = j; tap(0.25); edUI(); } }
  }
  try { edStage.setPointerCapture(e.pointerId); } catch (er) { /* fine */ }
});
edStage.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
  if (drag.brush) { cutStroke(e.clientX, e.clientY, false); return; }
  if (!drag.moved) return;
  const wl = ED.cut ? null : cmWall();
  if (drag.piece && wl) {
    const pc = drag.piece, p = wl.comp[pc.j]; if (!p) return;
    if (!pc.hist) { pc.hist = true; cmHist(); }
    const m = cmToWall(e.clientX, e.clientY, wl), [pw, ph] = pieceDims(p), [W, H] = wallWH(wl);
    const thr = 14 / Math.max(1e-3, Math.abs(toScreen(...homPt(wl, 1, 0))[0] - toScreen(...homPt(wl, 0, 0))[0]) / W);   // 14 px on screen, in metres
    const [x, y] = snapPos(wl, pc.j, clamp(pc.x + m[0] - pc.m[0], -pw + 0.02, W - 0.02), clamp(pc.y + m[1] - pc.m[1], 0, Math.max(0, H - 0.02)), pw, ph, thr);
    if (x !== p.x || y !== p.y) { p.x = x; p.y = y; wl._dirty = true; CM.need = true; }
    return;
  }
  ED.c = [drag.c[0] - dx / ED.sc, drag.c[1] - dy / ED.sc]; ED.dragging = true;
});
edStage.addEventListener('pointerup', (e) => {
  const d = drag; drag = null; ED.dragging = false;
  if (!d || ED.fix >= 0) return;
  if (d.brush) { stroke = null; CUT.need = true; tap(0.3); edUI(); return; }
  if (ED.cut) { if (!d.moved) cutObject(e.clientX, e.clientY); return; }
  const wl = cmWall();
  if (wl) {
    if (d.piece) { if (d.moved) { tap(0.4); ED.dirty = true; } edUI(); return; }
    if (d.moved) return;
    const m = cmToWall(e.clientX, e.clientY, wl), [W, H] = wallWH(wl);
    if (m[0] < -0.05 || m[0] > W + 0.05 || m[1] < -0.05 || m[1] > H + 0.05) {   // outside this wall: maybe another wall
      const [px, py] = toPhoto(e.clientX, e.clientY), k = wallAt(px, py);
      if (k >= 0 && k !== FL && ED.room.walls[k] !== wl) edSelect(k); else if (CM.sel >= 0) { CM.sel = -1; edUI(); }
      return;
    }
    if (CM.sel >= 0) { CM.sel = -1; edUI(); return; }   // a tap beside the selected piece lets it go
    if (CM.active) cmAdd(CM.active, m);
    return;
  }
  if (!d.moved) { const [px, py] = toPhoto(e.clientX, e.clientY); edSelect(wallAt(px, py)); }
});
edStage.addEventListener('pointercancel', () => { drag = null; ED.dragging = false; });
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
    const vis = ED.fix < 0 && ED.mode !== 'free' && !ED.cut && X > 8 && X < innerWidth - 8 && Y > 64 && Y < lim - 24 && ED.scan > (X / innerWidth) * 1.1;
    const bw = b.offsetWidth, bx = clamp(X - bw / 2, 8, innerWidth - bw - 8);
    b.style.transform = `translate(${bx.toFixed(1)}px, ${(Y - b.offsetHeight / 2).toFixed(1)}px)`;
    b.style.opacity = vis ? '1' : '0'; b.style.pointerEvents = vis ? 'auto' : 'none';
  }
  if (ED.fix >= 0) fixFrame();
  if (CM.need) { CM.need = false; edUniforms(); }
  if (CUT.need) { CUT.need = false; cutApply(ED.room); }
  cmOverlay();
}

// rooms: the studio photo, real rooms prepared offline, and the visitor's own photo (analysed on the device)
function roomTiles() {
  const tile = (id, img, label, extra = '') => `<button type="button" class="room${extra}" data-room="${id}" aria-pressed="${ED.room && ED.room.id === id}">${img}<span>${label}</span></button>`;
  let h = tile('upload', '<i>+</i>', ED.rooms.mine ? '+' : T.edUpload, ' up');   // the visitor's photo first: it is the point
  if (ED.rooms.mine) h += tile('mine', `<img src="${ED.rooms.mine.thumb}" alt="">`, T.edUpload);
  (E.rooms || []).forEach((id, i) => { h += tile(id, `<img src="${E.assets}rooms/${id}/thumb.jpg" alt="" loading="lazy">`, fill(T.edRoomN, { n: i + 1 })); });
  $('#edRoomList').innerHTML = h;
}
function roomsOpen(on) { $('#edRooms').hidden = !on; $('#edRoomsBtn').setAttribute('aria-expanded', String(on)); if (on) roomTiles(); }
$('#edRoomsBtn').addEventListener('click', () => roomsOpen($('#edRooms').hidden));
function edSetRoom(room) {
  if (ED.fix >= 0) fixEnd();
  ED.room = room; ED.sel = new Set(); ED.applied = false; ED.t0 = clock.elapsedTime; ED.c = [room.W / 2, room.H / 2];
  CM.sel = -1; CM.hist = []; CM.redo = []; ED.cut = false; CUT.hist = [];
  if (!room.inited) { room.inited = true; if (room !== ED.def) room.walls.forEach((wl) => { wl.item = cur; }); }
  for (const wl of room.walls) if (wl.item) faceOf(wl.item.id).then(() => ED.open && edUniforms()).catch(() => {});
  if (ED.mode === 'free') cmEnter();
  edUniforms(); edUI(); roomsOpen(false);
}
$('#edRoomList').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-room]'); if (!b) return;
  const id = b.dataset.room;
  if (id === 'upload') { $('#edFile').click(); return; }
  if (ED.def && id === ED.def.id) { edSetRoom(ED.def); return; }
  if (id === 'mine') { edSetRoom(ED.rooms.mine); return; }
  try { if (!ED.rooms[id]) ED.rooms[id] = await preparedRoom(id); edSetRoom(ED.rooms[id]); } catch (er) { toast(T.error); }
});
const busy = (txt, p) => { $('#edBusy').hidden = txt == null; if (txt != null) { $('#edBusyT').textContent = txt; $('#edBusyBar').style.transform = `scaleX(${p || 0})`; } };
let detector = null;
$('#edFile').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0]; e.target.value = '';
  if (!file) return;
  roomsOpen(false);
  busy(fill(T.edLoadAI, { p: 0 }), 0.02);
  try {
    const img = new Image(); img.src = URL.createObjectURL(file); await img.decode();
    if (!detector) detector = await import(E.detect);
    const device = 'wasm';   // CPU everywhere: about 60 MB once (segmentation b2, depth, SAM), same result on every phone (WebGPU builds were heavier or less stable)
    const prog = (k, p) => { if (k === 'download') busy(fill(T.edLoadAI, { p: Math.round(p * 100) }), 0.05 + p * 0.6); };
    const dopt = E.detectOpt || {};   // data/experience.json > detect (segmentation model, test-time flip, cut what stands in front of the wall)
    await detector.loadModels(prog, Object.assign({ device }, dopt));
    busy(T.edAnalyze, 0.7);
    const steps = { seg: 0.75, depth: 0.82, walls: 0.92, mask: 0.96 };
    const r = await detector.analyze(img, (k) => busy(T.edAnalyze, steps[k] || 0.8), dopt);
    if (!r.walls.length) { busy(T.edNoWall, 1); setTimeout(() => busy(null), 3600); return; }
    ED.rooms.mine = photoRoom(img, r);
    busy(null); edSetRoom(ED.rooms.mine); tap(0.5);
  } catch (er) { console.error(er); busy(T.edFail, 1); setTimeout(() => busy(null), 3600); }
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
  const i = [...ED.sel][0]; if (i == null) return;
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

// ---------------------------------------------------------------- frame loop: one clock, eased toward the scroll target
const clock = new THREE.Clock();
let fpsT = 0, fpsN = 0, lastCount = -1;
const tgt = new THREE.Vector3();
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
  const placed = Math.floor(state.count + 1e-4);
  if (placed !== lastCount) {
    if (placed > lastCount && lastCount >= 0 && mix > 0.5) tap(0.35);
    lastCount = placed;
    $('#nSlats').textContent = fmt(placed);
    $('#nUnits').textContent = cur.k === 'slats' ? T.unitsSlat : T.units;
    $('#nArea').textContent = fmt(Math.min(lay.area, placed * lay.SW * Math.min(lay.SL, SR.walls[0].h)), 1);
    $('#priceFact').hidden = cur.p == null;
    if (cur.p != null) { $('#nPrice').textContent = fmt(placed * cur.p) + ' ₪'; $('#nPriceL').textContent = fill(cur.k === 'slats' ? T.priceSlat : T.priceUnit, { p: fmt(cur.p) }); }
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
  const sid = (E.rooms || []).includes(params.get('room')) ? params.get('room') : E.storyRoom;   // ?room=<id> shows another prepared room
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
  (window.requestIdleCallback || setTimeout)(() => E.quick.forEach((m) => { faceOf(m.id).catch(() => {}); albedoOf(m.id).catch(() => {}); }));
}
boot().catch((e) => { $('#loading').textContent = T.error; console.error(e); });
