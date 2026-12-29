// Az asztal: előre megfestett hátterek, filmek, és fölöttük élő 3D réteg (pénzkötegek, betűk, boríték).
// A háttérképek és az élő réteg kameraállása pontosan egyezik, ezért a CAM értékeit csak a képekkel együtt szabad módosítani.
import { FOUNDERS, letters } from './engine.js';
import { h } from './ui.js';

const W = 1200, H = 1080, PI = Math.PI;
export const KC = ['#2f7de1', '#f2a71b', '#dc4038', '#2fa57a'];
const CAM = {
  box: [[.16, -1.5, .78], [0, -.02, .12], 37],
  play: [[0, -2.75, 3.05], [0, -.05, .65], 36],
  seat: [[0, -1.74, 1.5], [0, .2, .88], 20.5],
};
const SCENE_CAM = { closed: 'box', door: 'box', top: 'box', open: 'play', read: 'seat', meet: 'seat' };
const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = 'table/';
export const imgUrl = (name, n) => base + (name === 'closed' || name === 'door' ? name : `n${n}/${name}`) + '.jpg';

let threeP = null;
function loadThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  threeP ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = base + 'three.min.js'; s.onload = () => ok(window.THREE); s.onerror = no;
    document.head.append(s);
  });
  return threeP;
}
const images = new Map();
export function loadImage(name, n) {
  const url = imgUrl(name, n);
  if (!images.has(url)) {
    images.set(url, new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { images.delete(url); ok(n && n !== 5 ? loadImage(name, 5) : null); }; i.src = url; }));
  }
  return images.get(url);
}

// Millió forint alapítónként és szempontonként. Félig kiosztott pontokra is működik.
export function contrib(w, n) {
  const ls = letters(n), keys = ['cap', 'hours', 'rev'];
  const sums = keys.map(k => ls.reduce((a, l) => a + FOUNDERS[l][k], 0));
  return ls.map(l => [0, 1, 2, 3].map(k => n * 10 * (w[k] || 0) / 100 * (k < 3 ? FOUNDERS[l][keys[k]] / sums[k] : 1 / n)));
}
export const moneyM = (w, n) => contrib(w, n).map(r => r.reduce((a, b) => a + b, 0));

// Kötegek darabszáma cellánként (alapító × szempont), a legnagyobb maradék módszerével.
export function bundleCells(w, n) {
  const cells = [];
  contrib(w, n).forEach((r, f) => r.forEach((v, k) => cells.push({ f, k, v, n: Math.floor(v + 1e-6) })));
  let left = Math.round(n * 10 * w.reduce((a, b) => a + b, 0) / 100) - cells.reduce((a, c) => a + c.n, 0);
  cells.slice().sort((a, b) => (b.v - b.n) - (a.v - a.n)).slice(0, Math.max(0, left)).forEach(c => c.n++);
  return cells;
}

const LUI = {
  read: { 5: [[.73, .48, .9, .57], [.82, .5]] },
  meet: { 4: [[.65, .39, .75, .52], [.7, .4]], 5: [[.76, .39, .9, .63], [.82, .4]], 6: [[.62, .38, .72, .5], [.67, .38]] },
  door: [[.34, .44, .62, .95], [.47, .45]],
};

export function createStage() {
  const ia = h('img', { alt: '' }), ib = h('img', { alt: '' }), video = h('video', { muted: true, playsinline: true, preload: 'auto' });
  video.muted = true;
  const canvas = h('canvas', { class: 'gl' }), dark = h('div', { class: 'dark' });
  const box = h('div', { class: 'tbox' }, ia, ib, video, canvas, dark);
  const lui = h('button', { class: 'tap hide', 'aria-label': 'Lui megsimogatása' }), bub = h('div', { class: 'bub' });
  const skip = h('button', { class: 'skip hide' }, 'Átugrom');
  const el = h('div', { class: 'stage' }, box, lui, bub, skip);

  let n = 5, me = 0, scene = '', view = 'box', envOn = false, envOpen = false, moneyOn = false, idle = 0, dirty = 2, last = 0, dead = false, bt = 0;
  let T = null, R, S, cam, env, money, letterM = [], ghosts, envl, stick, stickers = [];
  let pendingW = null, pendingNames = [], ghostOn = false;
  const ang = k => (-90 + 360 / n * k) * PI / 180;
  const seatOf = f => (view === 'seat' ? (f - me + n) % n : f);
  const V = (x, y, z) => new T.Vector3(x, z, -y);
  const ez = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

  const ready = loadThree().then(t => { if (!dead) { T = t; init(); } }).catch(e => { console.warn('3D réteg nélkül', e); T = null; });

  function tex(w, hh, f) {
    const c = document.createElement('canvas'); c.width = w; c.height = hh; f(c.getContext('2d'), w, hh);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  function setCam(v) {
    view = v; if (!T) return;
    const [p, t, l] = CAM[v];
    cam.fov = 2 * Math.atan(18 / l * H / W) * 180 / PI; cam.aspect = W / H; cam.near = .02;
    cam.position.copy(V(...p)); cam.lookAt(V(...t)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); dirty = 2;
  }
  function slot(s, i, o) {
    const a = ang(s), col = i % 3, lay = Math.floor(i / 3), r = .66 + (col - 1) * .083;
    o.position.copy(V(Math.cos(a) * r - Math.sin(a) * .12, Math.sin(a) * r + Math.cos(a) * .12, .7765 + lay * .0275));
    o.rotation.set(0, a + PI / 2 + (((i * 7 + s * 3) % 5) - 2) * .02, 0);
  }
  function mid(i, o) {
    const seat = view === 'seat', c = seat ? 2 : 3, p = c * c, j = i % p, l = Math.floor(i / p);
    o.position.copy(V(((j % c) - (c - 1) / 2) * .168, (seat ? -.21 : .02) + (Math.floor(j / c) - (c - 1) / 2) * .084, .7765 + l * .0275));
    o.rotation.set(0, ((i * 5) % 7 - 3) * .018, 0);
  }

  function makeMoney() {
    const top = tex(512, 240, (g, w, hh) => {
      g.fillStyle = '#b9d6ae'; g.fillRect(0, 0, w, hh); g.strokeStyle = '#467a5b'; g.lineWidth = 1.6;
      for (let k = 0; k < 20; k++) { g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 45 * PI, r = (84 - k * 2.4) * (1 + .22 * Math.sin(9 * a + k * .24)); g[i ? 'lineTo' : 'moveTo'](128 + r * Math.cos(a), 120 + r * Math.sin(a)); } g.stroke(); }
      g.strokeStyle = '#86b088';
      for (let k = 0; k < 16; k++) { g.beginPath(); for (let x = 0; x < 240; x += 5) g.lineTo(240 + x, 42 + k * 10 + 10 * Math.sin(x / 20 + k * .5)); g.stroke(); }
      g.strokeStyle = '#3f7355'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, hh - 18);
    });
    const edge = tex(64, 64, g => { g.fillStyle = '#cfdcc4'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#9fb596'; for (let y = 2; y < 64; y += 6) g.fillRect(0, y, 64, 2); });
    const m = map => new T.MeshStandardMaterial({ map, roughness: .8, envMap: env, envMapIntensity: .45 }), e = m(edge), t = m(top);
    const a = new T.InstancedMesh(new T.BoxGeometry(.158, .026, .074), [e, e, t, e, e, e], 60);
    const b = new T.InstancedMesh(new T.BoxGeometry(.034, .029, .077), new T.MeshStandardMaterial({ roughness: .5, envMap: env, envMapIntensity: .5 }), 60);
    [a, b].forEach(x => { x.castShadow = x.receiveShadow = true; x.frustumCulled = false; S.add(x); });
    const col = KC.map(c => new T.Color(c)), grey = new T.Color('#fff3dc'), o = new T.Object3D(), g = new T.Object3D();
    let u = [];
    const colorOf = x => (x.f < 0 ? grey : col[x.k]);
    const api = {
      a, b,
      reset() {
        const tot = n * 10;
        u = Array.from({ length: tot }, (_, i) => { const p = V((i % 5 - 2) * .2, ((i * 3) % 7 - 3) * .1, 2.6 + i * .03); return { f: -1, k: i % 4, i, s: 0, pos: p.clone(), from: p.clone(), q: new T.Quaternion(), fq: new T.Quaternion(), t: 1, key: '', d: 0, c: grey.clone() }; });
        a.count = b.count = tot; dirty = 2;
      },
      deal(w) {
        const cells = bundleCells(w, n), need = cells.map(c => c.n), free = [];
        u.forEach(x => { const j = x.f < 0 ? -1 : x.f * 4 + x.k; if (j >= 0 && need[j] > 0) need[j]--; else free.push(x); });
        need.forEach((c, j) => { while (c-- > 0 && free.length) { const x = free.pop(); x.f = j >> 2; x.k = j & 3; } });
        free.forEach(x => { x.f = -1; });
        let ci = 0; const cnt = Array(n).fill(0);
        u.slice().sort((x, y) => x.f - y.f || x.k - y.k || x.i - y.i).forEach(x => {
          x.s = x.f < 0 ? ci++ : cnt[x.f]++;
          const key = (x.f < 0 ? 'c' + view : seatOf(x.f)) + ':' + x.s;
          if (key !== x.key) { x.key = key; x.from.copy(x.pos); x.fq.copy(x.q); x.t = calm ? 1 : 0; x.d = x.i / u.length * .35; }
        });
        dirty = 2;
      },
      step(dt) {
        let mv = false;
        for (const x of u) {
          if (x.f < 0) mid(x.s, o); else slot(seatOf(x.f), x.s, o);
          if (x.t < 1) { mv = true; if (x.d > 0) x.d -= dt; else x.t = Math.min(1, x.t + dt / .6); }
          const e2 = ez(x.t);
          x.pos.lerpVectors(x.from, o.position, e2); x.pos.y += x.t < 1 ? Math.sin(PI * e2) * .22 : 0;
          x.q.slerpQuaternions(x.fq, o.quaternion, e2);
          g.position.copy(x.pos); g.quaternion.copy(x.q); g.updateMatrix(); a.setMatrixAt(x.i, g.matrix);
          g.translateX(.012); g.updateMatrix(); b.setMatrixAt(x.i, g.matrix);
          x.c.lerp(colorOf(x), Math.min(1, dt * 8)); b.setColorAt(x.i, x.c);
        }
        a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
        if (b.instanceColor) b.instanceColor.needsUpdate = true;
        return mv;
      },
      finish() { u.forEach(x => { x.t = 1; x.c.copy(colorOf(x)); }); api.step(0); },
    };
    api.reset();
    return api;
  }

  function letterGeo(i) {
    const s = new T.Shape(), P = (o, a) => a.forEach((q, j) => o[j ? 'lineTo' : 'moveTo'](q[0], q[1])), hole = () => { const p = new T.Path(); s.holes.push(p); return p; }, q = PI / 2;
    if (i === 0) { P(s, [[0, 0], [.36, 1], [.64, 1], [1, 0], [.74, 0], [.67, .2], [.33, .2], [.26, 0]]); P(hole(), [[.4, .4], [.6, .4], [.5, .72]]); }
    if (i === 1) { P(s, [[0, 0], [0, 1], [.55, 1]]); s.absarc(.55, .75, .25, q, -q, true); s.lineTo(.6, .52); s.absarc(.6, .26, .26, q, -q, true); P(hole(), [[.24, .61], [.55, .61], [.55, .8], [.24, .8]]); P(hole(), [[.24, .2], [.6, .2], [.6, .4], [.24, .4]]); }
    if (i === 2) { s.absarc(.5, .5, .5, q / 2, 3.5 * q, false); s.absarc(.5, .5, .25, 3.5 * q, q / 2, true); }
    if (i === 3) { P(s, [[0, 0], [0, 1], [.48, 1]]); s.absarc(.48, .5, .5, q, -q, true); const p = hole(); p.moveTo(.24, .23); p.lineTo(.48, .23); p.absarc(.48, .5, .27, -q, q, false); p.lineTo(.24, .77); }
    if (i === 4) P(s, [[0, 0], [0, 1], [.78, 1], [.78, .79], [.25, .79], [.25, .61], [.68, .61], [.68, .41], [.25, .41], [.25, .21], [.8, .21], [.8, 0]]);
    if (i === 5) P(s, [[0, 0], [0, 1], [.78, 1], [.78, .79], [.25, .79], [.25, .6], [.68, .6], [.68, .39], [.25, .39], [.25, 0]]);
    const g = new T.ExtrudeGeometry(s, { depth: .28, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3, curveSegments: 22 });
    g.computeBoundingBox(); g.translate(-g.boundingBox.max.x / 2, 0, -.14); return g;
  }

  let lm;
  function init() {
    R = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.setPixelRatio(1);
    S = new T.Scene(); cam = new T.PerspectiveCamera(40, W / H, .02, 30);
    const es = new T.Scene(), bx = (x, y, z) => new T.BoxGeometry(x, y, z);
    es.add(new T.Mesh(bx(20, 10, 20), new T.MeshBasicMaterial({ color: '#8f7f6c', side: 1 })));
    [[0, 4.8, 0, 5, .1, 5, 9, 7.4, 5], [0, 1.5, -9.8, 9, 4, .1, 3, 2.2, 3]].forEach(a => { const m = new T.Mesh(bx(a[3], a[4], a[5]), new T.MeshBasicMaterial({ color: new T.Color(a[6], a[7], a[8]) })); m.position.set(a[0], a[1], a[2]); es.add(m); });
    env = new T.PMREMGenerator(R).fromScene(es, .04).texture;
    S.add(new T.HemisphereLight('#fff0dc', '#8a5a34', .75));
    const sp = new T.SpotLight('#ffdcae', 17, 7, 1.1, .7, 1.6);
    sp.position.set(0, 2.5, .25); sp.castShadow = true; sp.shadow.mapSize.set(2048, 2048); sp.shadow.radius = 6; sp.shadow.bias = -.0004; sp.shadow.normalBias = .004; sp.shadow.camera.near = .5; sp.target.position.set(0, .76, 0);
    S.add(sp, sp.target);
    const tb = new T.Mesh(new T.CircleGeometry(1, 72), new T.ShadowMaterial({ color: '#2a1206', opacity: .42 }));
    tb.rotation.x = -PI / 2; tb.position.y = .7628; tb.receiveShadow = true; S.add(tb);
    money = makeMoney();
    lm = new T.MeshStandardMaterial({ color: '#d13a2b', roughness: .32, envMap: env, envMapIntensity: .7 });
    letterM = [0, 1, 2, 3, 4, 5].map(i => { const m = new T.Mesh(letterGeo(i), lm); m.castShadow = true; S.add(m); return m; });
    ghosts = new T.Group(); S.add(ghosts);
    envl = new T.Group();
    const pa = new T.MeshStandardMaterial({ color: '#f6ecd8', roughness: .85, envMap: env, envMapIntensity: .4, side: 2 }), b = new T.Mesh(bx(.27, .004, .18), pa);
    b.castShadow = true; envl.add(b);
    const fs = new T.Shape(); fs.moveTo(-.135, 0); fs.lineTo(.135, 0); fs.lineTo(0, -.1);
    envl.flap = new T.Group(); envl.flap.position.set(0, .0035, -.09);
    const fm = new T.Mesh(new T.ShapeGeometry(fs), pa); fm.rotation.x = -PI / 2; envl.flap.add(fm); envl.add(envl.flap);
    const seal = new T.Mesh(new T.CylinderGeometry(.017, .017, .004, 32), lm); seal.position.set(0, .002, .095); envl.flap.add(seal);
    envl.card = new T.Mesh(bx(.19, .003, .16), Array(6).fill(lm)); envl.card.castShadow = true; envl.add(envl.card);
    envl.position.copy(V(-.17, -.84, .767)); envl.rotation.y = .12; envl.k = envOpen ? 1 : 0; S.add(envl);
    stick = new T.Group(); S.add(stick);
    setCam(view); cardFace(); place(); names(pendingNames);
    if (pendingW) money.deal(pendingW);
    requestAnimationFrame(loop);
  }
  function cardFace() {
    if (!T) return;
    const t = tex(380, 320, (g, w, hh) => { g.fillStyle = '#d13a2b'; g.fillRect(0, 0, w, hh); g.strokeStyle = '#fff4df'; g.lineWidth = 8; g.strokeRect(18, 18, w - 36, hh - 36); g.fillStyle = '#fff4df'; g.font = "800 250px 'Baloo 2',Arial,sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ABCDEF'[me], w / 2, hh / 2 + 18); });
    const m = Array(6).fill(lm); m[2] = new T.MeshStandardMaterial({ map: t, roughness: .6, envMap: env, envMapIntensity: .4 }); envl.card.material = m;
  }
  function names(list) {
    pendingNames = list.slice(0, 6); if (!T) return;
    if (!pendingNames.every((x, i) => stickers[i] === x) || stickers.length > pendingNames.length) { stick.clear(); stickers = []; }
    pendingNames.slice(stickers.length).forEach((name, off) => {
      const i = stickers.length, C = ['#ec5c4a', '#f7b52a', '#4696c8', '#5aaa6e', '#f08caa', '#7a6ec8'][i];
      const t = tex(360, 150, g => { g.fillStyle = '#fcfaf4'; g.fillRect(0, 0, 360, 150); g.fillStyle = C; g.fillRect(0, 0, 360, 34); g.fillStyle = '#28302c'; let z = 64; do g.font = `800 ${z}px 'Baloo 2',Arial,sans-serif`; while (g.measureText(name).width > 330 && (z -= 3) > 20); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 180, 98); });
      const m = new T.Mesh(new T.PlaneGeometry(.17, .071), new T.MeshBasicMaterial({ map: t, toneMapped: false, color: '#e2cdb2' }));
      const P = [[0, .17], [-.23, .215], [.23, .225], [-.22, .105], [.235, .115], [.01, .075]][i];
      m.position.copy(V(P[0], -.3955, P[1])); m.rotation.z = [.05, -.09, .08, .07, -.06, -.03][i]; m.k = calm ? 1 : -off * .8;
      stick.add(m); stickers.push(name);
    });
    dirty = 2;
  }
  function ghost(w) {
    ghosts.clear();
    const m = new T.LineBasicMaterial({ color: '#ffffff', depthTest: false }), f = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .34, depthWrite: false });
    moneyM(w, n).forEach((v, i) => {
      const c = Math.round(v); if (!c) return;
      const o = new T.Object3D(); slot(seatOf(i), 1, o);
      const lay = Math.ceil(c / 3), g = new T.BoxGeometry(.164, lay * .0275, .246), b = new T.Mesh(g, f);
      b.position.copy(o.position); b.position.y = .764 + lay * .01375; b.rotation.y = ang(seatOf(i)) + PI / 2; b.add(new T.LineSegments(new T.EdgesGeometry(g), m)); ghosts.add(b);
    });
  }
  function draw(dt) {
    let mv = false; const seat = view === 'seat', tab = view !== 'box';
    money.a.visible = money.b.visible = !!(tab && moneyOn); if (moneyOn) mv = money.step(dt);
    letterM.forEach((m, f) => { m.visible = !!(tab && moneyOn && f < n); const a = ang(seatOf(f)); m.position.copy(V(Math.cos(a) * .41, Math.sin(a) * .41, .765)); m.scale.setScalar(f === me && seat ? .15 : .125); });
    envl.visible = seat && envOn;
    if (envl.visible) {
      const g = envOpen ? 1 : 0; if (Math.abs(envl.k - g) > .002) { envl.k = calm ? g : envl.k + (g - envl.k) * Math.min(1, dt * 3.2); mv = true; }
      const k = envl.k; envl.flap.rotation.x = -k * 2.7; const c = envl.card, up = Math.sin(PI * Math.min(1, k * 1.02));
      c.visible = k > .05; c.position.set(0, .004 + up * .2, -.02 * k - up * .02); c.rotation.x = up * .75;
    }
    stick.children.forEach(m => { if (m.k < 1) { m.k = Math.min(1, m.k + dt * 3); mv = true; } const k = Math.max(0, m.k); m.scale.setScalar(Math.max(.01, k + Math.sin(k * PI) * .5 * (1 - k))); });
    stick.visible = view === 'box' && scene === 'closed'; ghosts.visible = ghostOn;
    if (mv) dirty = 2;
    if (dirty > 0) { dirty--; R.render(S, cam); }
  }
  function loop(t) { if (dead) return; const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (!document.hidden) draw(dt); requestAnimationFrame(loop); }

  function geo() { const w = el.clientWidth, hh = el.clientHeight, k = Math.max(w / W, hh / H); return { w, hh, k, x0: (w - W * k) / 2, y0: (hh - H * k) / 2 }; }
  const luiPos = () => { const l = LUI[scene]; return l && !Array.isArray(l) ? l[n] : l; };
  function place() {
    const { w, k, x0, y0 } = geo(); if (!w) return;
    box.style.width = W * k + 'px'; box.style.height = H * k + 'px';
    if (R) { const pr = Math.min(devicePixelRatio || 1, 2); R.setSize(Math.round(W * k * pr), Math.round(H * k * pr), false); dirty = 2; }
    const l = luiPos(); lui.classList.toggle('hide', !l || !video.classList.contains('off'));
    if (l) { const r = l[0], e = lui.style; e.left = x0 + r[0] * W * k + 'px'; e.top = y0 + r[1] * H * k + 'px'; e.width = (r[2] - r[0]) * W * k + 'px'; e.height = (r[3] - r[1]) * H * k + 'px'; }
  }
  video.classList.add('off');
  function say(t, x, y, ms = 1800) {
    const { w, hh, k, x0, y0 } = geo(); bub.textContent = t; bub.className = 'bub show';
    const half = bub.offsetWidth / 2; bub.style.left = Math.max(half + 8, Math.min(w - half - 8, x0 + x * W * k)) + 'px'; bub.style.top = Math.max(bub.offsetHeight + 8, Math.min(hh, y0 + y * H * k)) + 'px';
    clearTimeout(bt); bt = setTimeout(() => { bub.className = 'bub'; }, ms);
  }
  lui.onclick = e => { e.stopPropagation(); const l = luiPos(); if (l) say(scene === 'read' ? 'Zzz…' : 'Vau!', ...l[1]); };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null; ro?.observe(el);

  async function plate(name) {
    if (scene === name) { place(); return; }
    scene = name; clearInterval(idle);
    const v = SCENE_CAM[name], pair = name === 'read' || name === 'meet';
    if (view !== v) { setCam(v); if (money && moneyOn && pendingW) money.deal(pendingW); }
    const [a, b] = await Promise.all([loadImage(name, n), pair ? loadImage(name + '_b', n) : null]);
    if (scene !== name) return;
    if (a) ia.src = a.src; ia.className = 'on'; ib.className = '';
    if (b) { ib.src = b.src; if (!calm) idle = setInterval(() => ib.classList.toggle('on'), name === 'meet' ? 2600 : 4300); }
    place();
  }
  // Film lejátszása. Ha nem indul el, a játék egyszerűen továbblép.
  function film(name) {
    return new Promise(res => {
      let done = false;
      const fin = () => { if (done) return; done = true; video.pause(); skip.classList.add('hide'); document.body.classList.remove('film'); res(); requestAnimationFrame(place); setTimeout(() => { video.className = 'off'; place(); }, 120); };
      if (calm) { done = true; res(); return; }
      document.body.classList.add('film'); lui.classList.add('hide'); video.src = `${base}n${n}/${name}.mp4`; video.className = 'on'; place();
      skip.classList.remove('hide'); skip.onclick = e => { e.stopPropagation(); fin(); };
      video.onended = fin; video.onerror = fin; video.play().catch(fin);
      setTimeout(() => { if (!done && video.currentTime < .05) fin(); }, 7000);
    });
  }
  // Kimerevített kép egy vászonra: ugyanaz az asztal adott elosztással, opcionális fehér körvonallal.
  async function snap(cv, name, w, { as = 0, ghostW = null } = {}) {
    await ready; const img = await loadImage(name, n); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    if (img) g.drawImage(img, 0, 0, W, H);
    if (!T || !w || dead) return;
    const keep = { view, me, moneyOn, envOn, ghostOn };
    me = as; moneyOn = true; envOn = false; setCam(SCENE_CAM[name]); money.deal(w); money.finish(); ghostOn = !!ghostW; ghosts.clear(); if (ghostW) ghost(ghostW);
    dirty = 1; draw(0); dirty = 1; draw(0); g.drawImage(canvas, 0, 0, W, H);
    ({ me, moneyOn, envOn, ghostOn } = keep); setCam(keep.view); if (pendingW) money.deal(pendingW); money.finish(); dirty = 2;
  }

  return {
    el, ready, plate, film, snap, names, say, place,
    get scene() { return scene; },
    setN(x) { if (x === n || !(x >= 4 && x <= 6)) return; n = x; scene = ''; if (money) { money.reset(); if (pendingW) money.deal(pendingW); } },
    setMe(l) { const i = 'ABCDEF'.indexOf(l || 'A'); if (i === me) return; me = Math.max(0, i); cardFace(); if (money && pendingW) money.deal(pendingW); },
    deal(w) { pendingW = w ? w.slice() : null; const was = moneyOn; moneyOn = !!w; if (money && w) { if (!was) money.reset(); money.deal(w); } dirty = 2; },
    envelope(on, open) { envOn = on; envOpen = open; if (envl && !on) envl.k = 0; dirty = 2; },
    dark(x) { dark.style.opacity = x; },
    preload() { ['open', 'read', 'read_b', 'meet', 'meet_b', 'top', 'door'].forEach(x => loadImage(x, n)); if (!calm) ['box', 'sit'].forEach(f => fetch(`${base}n${n}/${f}.mp4`).catch(() => {})); },
    destroy() { dead = true; clearInterval(idle); ro?.disconnect(); if (R) { R.dispose(); R.forceContextLoss?.(); } el.remove(); },
  };
}
