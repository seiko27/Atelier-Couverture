'use strict';
/* Atelier Album. Unité interne : 4 par mm, comme l'outil de couvertures (40 par cm). */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const U = 4, PT = 25.4 / 72 * U, uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = v => Math.round(v * 10) / 10, fr = v => String(r1(v)).replace('.', ',');
const el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const FONTS = ['Playfair Display', 'Cormorant Garamond', 'Cormorant SC', 'Bodoni Moda', 'Cinzel', 'Italiana', 'Marcellus', 'DM Serif Display', 'Abril Fatface', 'Libre Baskerville', 'Lora', 'Montserrat', 'Raleway', 'Josefin Sans', 'Oswald', 'Great Vibes', 'Caveat', 'Londrina Solid'];
const PAL = ['#1D1B18', '#FFFFFF', '#F4EFE6', '#6B1E2B', '#1F3D2F', '#14213D', '#C9A24B', '#B87333', '#D9A7A0', '#C2633A', '#8A8A8A', '#9DB8D2'];
const loadF = f => Promise.all(['400', '700', 'italic 400', 'italic 700'].map(s => document.fonts.load(`${s} 48px "${f}"`))).catch(() => {});
let tt; const toast = (t, ms = 3800) => { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, ms); };

/* ================= Données ================= */
const newSpread = () => ({ objs: [], bgL: '#FFFFFF', bgR: '#FFFFFF', guides: [] });
function newDoc(o = {}) {
  const d = { app: 'atelier-album', v: 1, title: 'Mon album', w: 210, h: 280, bleed: 3, mo: 12, mi: 15, single: true, grid: { cols: 2, rows: 3, gut: 4, step: 10 }, folio: { on: false, pos: 'ext', size: 9, font: 'Montserrat', color: '#1D1B18' }, models: [], ...o };
  const n = Math.max(2, o.pages || 20); delete d.pages;
  d.spreads = Array.from({ length: d.single ? Math.ceil(n / 2) + 1 : Math.ceil(n / 2) }, newSpread); return d;
}
let doc = newDoc(), cur = 0, handle = null;
const A = new Map(), HI = new Map(); /* photos du projet ; versions pleine définition pendant l'export */
const PW = () => doc.w * U, PH = () => doc.h * U, BL = () => doc.bleed * U;
const kind = i => !doc.single ? 'D' : i === 0 ? 'R' : i === doc.spreads.length - 1 ? 'L' : 'D';
const ext = i => { const k = kind(i); return { x0: k === 'R' ? PW() : 0, x1: k === 'L' ? PW() : 2 * PW() }; };
const pageNo = (i, s) => doc.single ? 2 * i + (s === 'R' ? 1 : 0) : 2 * i + (s === 'R' ? 2 : 1);
const sides = i => ({ D: ['L', 'R'], L: ['L'], R: ['R'] })[kind(i)];
const pageCount = () => doc.spreads.reduce((n, _, i) => n + sides(i).length, 0);
const walk = (os, f) => os.forEach(o => { f(o); if (o.objects) walk(o.objects, f); });
const usedIds = () => { const s = new Set(); doc.spreads.forEach(p => walk(p.objs, o => o.asset && s.add(o.asset))); return s; };
const fontsOf = d => { const s = new Set([d.folio.font]); d.spreads.forEach(p => walk(p.objs, o => o.fontFamily && s.add(o.fontFamily))); return [...s]; };

/* ================= Fabric : cadre photo ================= */
fabric.Object.NUM_FRACTION_DIGITS = 5;
Object.assign(fabric.Object.prototype, { objectCaching: false, transparentCorners: false, cornerColor: '#fff', cornerStrokeColor: '#1f6fd0', borderColor: '#1f6fd0', cornerSize: 10, cornerStyle: 'circle', lockScalingFlip: true });
{ const r = fabric.Text.prototype._render; fabric.Text.prototype._render = function (c) { c.textRendering = 'geometricPrecision'; c.fontKerning = 'normal'; r.call(this, c); }; }
const ADJ0 = { b: 100, c: 100, s: 100, p: 0 };
fabric.Frame = fabric.util.createClass(fabric.Object, {
  type: 'frame', asset: null, z: 1, fx: .5, fy: .5, shape: 'rect', rad: 0, bw: 0, bc: '#FFFFFF', rp: 0, fp: false, adj: ADJ0, strokeWidth: 0, fill: '',
  dims() { return [this.width * this.scaleX, this.height * this.scaleY]; },
  /* Échelle et taille de la photo dans le cadre (elle le couvre toujours). */
  fit(w, h) { const a = A.get(this.asset); if (!a) return null; const q = this.rp % 180 !== 0, iw = q ? a.h : a.w, ih = q ? a.w : a.h, s = Math.max(w / iw, h / ih) * this.z; return { s, dw: iw * s, dh: ih * s, a }; },
  outline(c, w, h) {
    c.beginPath();
    if (this.shape === 'ellipse') c.ellipse(0, 0, w / 2, h / 2, 0, 0, 7);
    else if (this.rad) c.roundRect(-w / 2, -h / 2, w, h, Math.min(this.rad * U, w / 2, h / 2)); else c.rect(-w / 2, -h / 2, w, h);
  },
  drawPhoto(c, w, h) {
    const f = this.fit(w, h), im = f && (HI.get(this.asset) || f.a.img); if (!im) return;
    c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    const j = this.adj; if (j.b !== 100 || j.c !== 100 || j.s !== 100 || j.p) c.filter = `brightness(${j.b}%) contrast(${j.c}%) saturate(${j.s}%) sepia(${j.p}%)`;
    c.translate((f.dw - w) * (.5 - this.fx), (f.dh - h) * (.5 - this.fy)); c.rotate(this.rp * Math.PI / 180); if (this.fp) c.scale(-1, 1);
    const pw = f.a.w * f.s, ph = f.a.h * f.s; c.drawImage(im, -pw / 2, -ph / 2, pw, ph); c.restore();
  },
  _render(c) {
    const [w, h] = this.dims(), has = A.has(this.asset); if (!has && this.canvas && this.canvas._print) return;
    c.save(); c.scale(1 / this.scaleX, 1 / this.scaleY);
    if (this.shadow && has) { this.outline(c, w, h); c.fillStyle = this.bw ? this.bc : '#fff'; c.fill(); }
    c.shadowColor = 'transparent';
    c.save(); this.outline(c, w, h);
    if (has) { c.clip(); this.drawPhoto(c, w, h); c.restore(); } else {
      c.fillStyle = 'rgba(140,132,118,.22)'; c.fill(); c.strokeStyle = 'rgba(110,103,94,.7)'; c.lineWidth = 1.5; c.setLineDash([8, 6]); c.stroke(); c.setLineDash([]);
      const m = Math.min(w, h, 160) * .16; c.lineWidth = 3; c.beginPath(); c.moveTo(-m, 0); c.lineTo(m, 0); c.moveTo(0, -m); c.lineTo(0, m); c.stroke(); c.restore();
    }
    if (this.bw && has) { const b = this.bw * U; c.save(); this.outline(c, w, h); c.clip(); this.outline(c, w, h); c.lineWidth = b * 2; c.strokeStyle = this.bc; c.stroke(); c.restore(); }
    c.restore();
  },
  toObject(p) { return this.callSuper('toObject', ['asset', 'z', 'fx', 'fy', 'shape', 'rad', 'bw', 'bc', 'rp', 'fp', 'adj', ...(p || [])]); }
});
fabric.Frame.fromObject = (o, cb) => cb(new fabric.Frame({ ...o }));
const PROPS = ['lk', 'nm'];
const enliven = objs => new Promise(ok => fabric.util.enlivenObjects(JSON.parse(JSON.stringify(objs)), a => ok(a.filter(Boolean)), ''));
const mkFrame = (r, asset = null, x = {}) => new fabric.Frame({ left: r.x, top: r.y, width: Math.max(4, r.w), height: Math.max(4, r.h), asset, ...x });

/* ================= Canevas ================= */
const cv = new fabric.Canvas('c', { preserveObjectStacking: true, controlsAboveOverlay: true, stopContextMenu: true, selectionColor: 'rgba(31,111,208,.1)', selectionBorderColor: '#1f6fd0' });
const view = { bleed: true, margins: true, guides: true, cols: false, grid: false, rulers: true, snap: true, ...JSON.parse(localStorage.getItem('album-view') || '{}') };
let preview = false, autofit = true, crop = null, SN = [], mouse = null, side = 'L', deskC = '#e6e2da', loading = false;
const readDesk = () => { deskC = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); cv.requestRenderAll(); };
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', readDesk);
const Z = () => cv.getZoom(), act = () => cv.getActiveObject(), acts = () => cv.getActiveObjects(), isT = o => !!o && /text/.test(o.type), isF = o => !!o && o.type === 'frame';

function drawBg(c, s, i) {
  const k = kind(i), b = BL(), w = PW(), h = PH() + 2 * b;
  if (k !== 'R') { c.fillStyle = s.bgL; c.fillRect(-b, -b, w + b + (k === 'L' ? b : 0), h); }
  if (k !== 'L') { c.fillStyle = s.bgR; const x = k === 'R' ? w - b : w; c.fillRect(x, -b, 2 * w + b - x, h); }
}
function drawFolio(c, i) {
  const f = doc.folio; if (!f.on) return;
  c.save(); c.fillStyle = f.color; c.font = `${f.size * PT}px "${f.font}"`; c.textBaseline = 'middle';
  const y = PH() - Math.max(5, doc.mo / 2) * U, m = Math.max(5, doc.mo) * U;
  sides(i).forEach(s => { const x0 = s === 'L' ? 0 : PW(), mid = f.pos === 'mid'; c.textAlign = mid ? 'center' : s === 'L' ? 'left' : 'right'; c.fillText(pageNo(i, s), mid ? x0 + PW() / 2 : s === 'L' ? m : 2 * PW() - m, y); });
  c.restore();
}
const areas = i => sides(i).map(s => { const x = s === 'L' ? 0 : PW(), l = (s === 'L' ? doc.mo : doc.mi) * U, r = (s === 'L' ? doc.mi : doc.mo) * U; return { s, x: x + l, y: doc.mo * U, w: PW() - l - r, h: PH() - 2 * doc.mo * U }; });
function colLines(a) {
  const g = doc.grid, gu = g.gut * U, cw = (a.w - gu * (g.cols - 1)) / g.cols, rh = (a.h - gu * (g.rows - 1)) / g.rows, X = [], Y = [];
  for (let n = 0; n < g.cols; n++) X.push(a.x + n * (cw + gu), a.x + n * (cw + gu) + cw);
  for (let n = 0; n < g.rows; n++) Y.push(a.y + n * (rh + gu), a.y + n * (rh + gu) + rh);
  return { X, Y };
}
cv._renderBackground = c => { c.save(); c.transform(...cv.viewportTransform); drawBg(c, doc.spreads[cur], cur); c.restore(); };
cv._renderOverlay = c => {
  const v = cv.viewportTransform, z = v[0], e = ext(cur), w = e.x1 - e.x0, h = PH(), b = preview ? 0 : BL(), px = 1 / z;
  c.save(); c.transform(...v); drawFolio(c, cur);
  c.save(); c.globalAlpha = preview ? 1 : .8; c.fillStyle = deskC; c.beginPath(); c.rect(-v[4] / z, -v[5] / z, cv.width / z, cv.height / z); c.rect(e.x0 - b, -b, w + 2 * b, h + 2 * b); c.fill('evenodd'); c.restore();
  if (kind(cur) === 'D') { const g = c.createLinearGradient(PW() - 26, 0, PW() + 26, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,.13)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(PW() - 26, 0, 52, h); }
  const line = (o, p) => { c.beginPath(); o === 'v' ? (c.moveTo(p, -b), c.lineTo(p, h + b)) : (c.moveTo(e.x0 - b, p), c.lineTo(e.x1 + b, p)); c.stroke(); };
  c.lineWidth = px;
  if (!preview) {
    if (view.grid) { c.strokeStyle = 'rgba(90,110,140,.28)'; const st = doc.grid.step * U; for (let x = e.x0; x <= e.x1 + .1; x += st) line('v', x); for (let y = 0; y <= h + .1; y += st) line('h', y); }
    if (view.cols) { c.fillStyle = 'rgba(60,150,190,.13)'; areas(cur).forEach(a => { const { X, Y } = colLines(a); for (let i = 0; i < X.length; i += 2) for (let j = 0; j < Y.length; j += 2) c.fillRect(X[i], Y[j], X[i + 1] - X[i], Y[j + 1] - Y[j]); }); }
    if (view.margins) { c.strokeStyle = '#b04fc4'; areas(cur).forEach(a => c.strokeRect(a.x, a.y, a.w, a.h)); }
    c.strokeStyle = 'rgba(40,36,30,.55)'; c.strokeRect(e.x0, 0, w, h);
    if (view.bleed && b) { c.strokeStyle = '#d8402f'; c.strokeRect(e.x0 - b, -b, w + 2 * b, h + 2 * b); }
    if (view.guides) { c.strokeStyle = '#0092b8'; doc.spreads[cur].guides.forEach(g => line(g.o, g.p)); if (gd) line(gd.o, gd.p); }
    if (SN.length) { c.strokeStyle = '#ff2d87'; c.setLineDash([5 * px, 4 * px]); SN.forEach(s => line(...s)); c.setLineDash([]); }
  }
  if (crop) {
    const [fw, fh] = crop.dims(); c.save(); c.transform(...crop.calcTransformMatrix()); c.scale(1 / crop.scaleX, 1 / crop.scaleY);
    c.save(); c.beginPath(); c.rect(-1e5, -1e5, 2e5, 2e5); c.rect(-fw / 2, -fh / 2, fw, fh); c.clip('evenodd'); c.globalAlpha = .4; crop.drawPhoto(c, fw, fh); c.restore();
    c.strokeStyle = '#ff2d87'; c.lineWidth = 2 * px; c.strokeRect(-fw / 2, -fh / 2, fw, fh); c.lineWidth = px; c.strokeStyle = 'rgba(255,255,255,.7)'; c.beginPath();
    [1 / 3, 2 / 3].forEach(t => { c.moveTo(fw * (t - .5), -fh / 2); c.lineTo(fw * (t - .5), fh / 2); c.moveTo(-fw / 2, fh * (t - .5)); c.lineTo(fw / 2, fh * (t - .5)); }); c.stroke(); c.restore();
  }
  c.restore();
};

/* ---------- Règles ---------- */
function rulers() {
  if (preview || !view.rulers) return;
  const v = cv.viewportTransform, z = v[0] * U, st = [1, 2, 5, 10, 20, 50, 100, 200].find(s => s * z >= 46) || 200, sub = st >= 10 ? st / 10 : st / 5, d = devicePixelRatio || 1, cs = getComputedStyle(document.body), o = act(), br = o && o.getBoundingRect(true, true), ox = ext(cur).x0;
  [[$('#rt'), cv.width, v[4] + ox * v[0], 0], [$('#rl'), cv.height, v[5], 1]].forEach(([c, len, off, vert]) => {
    const W = vert ? 22 : len, H = vert ? len : 22; if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); c.style.width = W + 'px'; c.style.height = H + 'px'; }
    const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H); if (vert) x.transform(0, 1, 1, 0, 0, 0);
    if (br) { x.fillStyle = 'rgba(31,111,208,.22)'; const p = vert ? br.top * v[3] + v[5] : br.left * v[0] + v[4]; x.fillRect(p, 0, (vert ? br.height : br.width) * v[0], 22); }
    x.strokeStyle = x.fillStyle = cs.color; x.globalAlpha = .75; x.lineWidth = 1; x.font = '9px Montserrat,sans-serif'; x.beginPath();
    for (let n = Math.floor(-off / z / sub); n * sub * z + off < len; n++) {
      const p = Math.round(n * sub * z + off) + .5, big = Math.abs(n * sub / st - Math.round(n * sub / st)) < 1e-6;
      x.moveTo(p, 22); x.lineTo(p, big ? 8 : 17);
      if (big) { const t = String(Math.round(n * sub)); if (vert) { x.save(); x.transform(0, 1, 1, 0, 0, 0); x.translate(9, p + 2); x.rotate(-Math.PI / 2); x.fillText(t, -x.measureText(t).width - 3, 0); x.restore(); } else x.fillText(t, p + 3, 10); }
    }
    x.stroke(); if (mouse) { x.globalAlpha = 1; x.strokeStyle = '#ff2d87'; x.beginPath(); const m = vert ? mouse.y : mouse.x; x.moveTo(m, 0); x.lineTo(m, 22); x.stroke(); }
  });
}
cv.on('after:render', rulers);

/* ---------- Vue ---------- */
function resize() { const s = $('#stage'); if (!s.clientWidth) return; cv.setDimensions({ width: s.clientWidth, height: s.clientHeight }); if (autofit) fitView(); else cv.requestRenderAll(); }
function fitView() {
  autofit = true; const e = ext(cur), b = BL(), w = e.x1 - e.x0 + 2 * b, h = PH() + 2 * b, z = Math.max(.02, Math.min((cv.width - 40) / w, (cv.height - 40) / h));
  cv.setViewportTransform([z, 0, 0, z, (cv.width - w * z) / 2 - (e.x0 - b) * z, (cv.height - h * z) / 2 + b * z]); zoomed();
}
function zoomed() { $('#zv').textContent = Math.round(Z() * U * 25.4 / 96 * 100) + ' %'; }
function zoomAt(k, x = cv.width / 2, y = cv.height / 2) { autofit = false; cv.zoomToPoint(new fabric.Point(x, y), clamp(Z() * k, .03, 12)); zoomed(); }
new ResizeObserver(resize).observe($('#stage'));

/* ================= Historique ================= */
let hist = [], hp = -1, dirty = false, asT = null, pend = null;
const serial = () => cv.toObject(PROPS).objects;
function setSpread(i, patch) { doc.spreads = doc.spreads.map((s, n) => n === i ? { ...s, ...patch } : s); }
function mark() {
  hist.length = hp + 1; hist.push({ d: { ...doc }, cur }); if (hist.length > 120) hist.shift(); hp = hist.length - 1; dirty = true; refresh();
}
function refresh() { autosave(); strip(); layers(); used(); buttons(); }
function commit() { clearTimeout(pend); pend = null; if (loading) return; setSpread(cur, { objs: serial() }); mark(); }
function later() { clearTimeout(pend); pend = setTimeout(commit, 350); }
function flush() { const o = act(); if (o && o.isEditing) o.exitEditing(); if (pend) commit(); }
function patchDoc(p) { flush(); doc = { ...doc, ...p }; mark(); cv.requestRenderAll(); }
function resetHist() { hist = [{ d: { ...doc }, cur }]; hp = 0; }
async function step(n) {
  flush(); endCrop(); if (!hist[hp + n]) return; const go = n < 0 ? hist[hp].cur : hist[hp + n].cur; hp += n; doc = { ...hist[hp].d }; dirty = true;
  await load(clamp(go, 0, doc.spreads.length - 1)); $('#title').value = doc.title; refresh(); guidesUI(); models(); if (autofit) fitView();
}
function buttons() { $('#undo').disabled = hp <= 0; $('#redo').disabled = hp >= hist.length - 1; $('#pdel').disabled = kind(cur) !== 'D' || doc.spreads.length < (doc.single ? 3 : 2); $('#pdup').disabled = kind(cur) !== 'D'; status(); }

function prep(o) {
  o.set({ selectable: !o.lk, evented: !o.lk, hasControls: !o.lk });
  if (o.type === 'group' || o.type === 'activeSelection') o.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false });
  else if (isT(o)) o.setControlsVisibility({ mt: false, mb: false });
  else if (o.type === 'line') o.setControlsVisibility({ mt: false, mb: false, tl: false, tr: false, bl: false, br: false });
}
let tok = 0;
async function load(i) {
  const t = ++tok, objs = await enliven(doc.spreads[i].objs); if (t !== tok) return;
  loading = true; cv.discardActiveObject(); cv.remove(...cv.getObjects()); cur = i; objs.forEach(o => { prep(o); cv.add(o); }); loading = false;
  const k = kind(i); if (k !== 'D') side = k; scopeUI(); panel(); buttons(); layers(); guidesUI(); cv.requestRenderAll();
  const s = sides(i).map(x => pageNo(i, x)); $('#pgname').textContent = (s.length > 1 ? `Pages ${s[0]} et ${s[1]}` : `Page ${s[0]}`) + ` sur ${pageCount()}`; $('#prev').disabled = !i; $('#next').disabled = i === doc.spreads.length - 1;
}
async function go(i) { if (i < 0 || i >= doc.spreads.length) return; flush(); endCrop(); const k = kind(cur); await load(i); if (autofit || k !== kind(i)) fitView(); strip(); }

/* ================= Rendu hors écran (vignettes, export) ================= */
async function render(i, r, scale, print) {
  const s = doc.spreads[i], c = document.createElement('canvas'), w = Math.round(r.w * scale), h = Math.round(r.h * scale);
  const sc = new fabric.StaticCanvas(c, { enableRetinaScaling: false, renderOnAddRemove: false, skipOffscreen: false, width: w, height: h }), v = [w / r.w, 0, 0, h / r.h, -r.x * w / r.w, -r.y * h / r.h];
  sc._print = print; sc.viewportTransform = v;
  sc._renderBackground = x => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.save(); x.transform(...v); drawBg(x, s, i); x.restore(); };
  sc._renderOverlay = x => { x.save(); x.transform(...v); drawFolio(x, i); x.restore(); };
  sc.add(...await enliven(s.objs)); sc.renderAll(); c.removeAttribute('style'); return c;
}
const TH = new WeakMap(); let thT = null, thTok = 0;
function strip() { clearTimeout(thT); thT = setTimeout(drawStrip, 60); }
async function drawStrip() {
  const t = ++thTok, box = $('#strip'), sl = box.scrollLeft, jobs = [];
  box.replaceChildren(...doc.spreads.map((s, i) => {
    const e = ext(i), hold = el('span', { className: 'z' }); hold.style.width = 68 * (e.x1 - e.x0) / PH() + 'px';
    const b = el('button', { className: 'pg' + (i === cur ? ' on' : ''), draggable: kind(i) === 'D', onclick: () => go(i) }, hold, sides(i).map(x => pageNo(i, x)).join(' – '));
    const key = [doc.w, doc.h, doc.bleed, kind(i), doc.folio.on && JSON.stringify(doc.folio) + i + doc.mo, A.size].join(), c = TH.get(s);
    if (c) hold.replaceWith(c.c); if (!c || c.key !== key) jobs.push([s, i, key, b]);
    b.ondragstart = v => v.dataTransfer.setData('text/x-page', i);
    b.ondragover = v => { if (v.dataTransfer.types.includes('text/x-page') && kind(i) === 'D') { v.preventDefault(); b.classList.add('over'); } }; b.ondragleave = () => b.classList.remove('over');
    b.ondrop = v => { v.preventDefault(); b.classList.remove('over'); const f = +v.dataTransfer.getData('text/x-page'); if (f !== i && kind(f) === 'D' && kind(i) === 'D') movePages(f, i); };
    return b;
  }));
  box.scrollLeft = sl; const on = box.querySelector('.on'); if (on && (on.offsetLeft - box.offsetLeft < box.scrollLeft || on.offsetLeft - box.offsetLeft + on.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollLeft = on.offsetLeft - box.offsetLeft - 60;
  for (const [s, i, key, b] of jobs) { const e = ext(i), c = await render(i, { x: e.x0, y: 0, w: e.x1 - e.x0, h: PH() }, 136 / PH(), false); if (t !== thTok) return; TH.set(s, { c, key }); b.firstChild.replaceWith(c); }
}
async function pagesChanged(i) { mark(); await load(i); strip(); if (autofit) fitView(); }
function movePages(f, t) { flush(); const s = [...doc.spreads], [x] = s.splice(f, 1); s.splice(t, 0, x); doc.spreads = s; pagesChanged(t); }
function insertSpread(s) { flush(); endCrop(); const at = kind(cur) === 'L' ? cur : cur + 1, a = [...doc.spreads]; a.splice(at, 0, s); doc.spreads = a; return pagesChanged(at); }
$('#padd').onclick = () => insertSpread(newSpread());
$('#pdup').onclick = () => { flush(); insertSpread({ ...doc.spreads[cur] }); };
$('#pdel').onclick = () => { flush(); endCrop(); doc.spreads = doc.spreads.filter((_, i) => i !== cur); pagesChanged(Math.min(cur, doc.spreads.length - 1)); toast('Pages supprimées. Ctrl+Z pour les récupérer.'); };
$('#prev').onclick = () => go(cur - 1); $('#next').onclick = () => go(cur + 1);

/* ================= Photos ================= */
const imgFrom = blob => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('image illisible')); i.src = URL.createObjectURL(blob); });
async function takenAt(f) { const s = new TextDecoder('latin1').decode(await f.slice(0, 131072).arrayBuffer()), m = s.match(/(?:19|20)\d\d:\d\d:\d\d \d\d:\d\d:\d\d/g); return m ? m.sort()[0].replace(':', '-').replace(':', '-') : new Date(f.lastModified || Date.now()).toISOString().slice(0, 19).replace('T', ' '); }
async function addAsset(f) {
  const svg = f.type === 'image/svg+xml' || /\.svg$/i.test(f.name), blob = new Blob([await f.arrayBuffer()], { type: svg ? 'image/svg+xml' : f.type || 'image/jpeg' }), im = await imgFrom(blob);
  const w = im.naturalWidth || 300, h = im.naturalHeight || 300, k = Math.min(1, 1600 / Math.max(w, h)), c = el('canvas', { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src);
  const pv = await new Promise(r => c.toBlob(r, 'image/webp', .86)), a = { id: uid(), name: f.name || 'photo', svg, w, h, date: await takenAt(f), n: A.size, blob, pv };
  a.img = await imgFrom(pv); A.set(a.id, a); DB.put('assets', a.id, bare(a)).catch(noDb); return a;
}
const bare = ({ img, ...a }) => a;
async function importFiles(files, at) {
  const L = [...files].filter(f => /^image\//.test(f.type) || /\.(svg|jpe?g|png|webp|gif|avif|bmp)$/i.test(f.name)), ok = [], bad = [];
  for (const [n, f] of L.entries()) { toast(`Import des photos : ${n + 1} sur ${L.length}`, 60000); try { ok.push(await addAsset(f)); } catch (e) { bad.push(f.name); } }
  if (at) for (const [n, a] of ok.entries()) await place(a, { x: at.x + n * 30, y: at.y + n * 30 }, n === 0);
  library(); if (ok.length) { dirty = true; autosave(); }
  toast(bad.length ? `Illisible : ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? '…' : ''}. Convertis ces fichiers en JPG (cas fréquent des HEIC d’iPhone).` : L.length ? `${ok.length} photo${ok.length > 1 ? 's importées' : ' importée'}.` : 'Aucune image dans cette sélection.', bad.length ? 9000 : 3000);
}
const photos = () => { const k = $('#sort').value, L = [...A.values()].filter(a => !a.hid); return L.sort((a, b) => k === 'name' ? a.name.localeCompare(b.name, 'fr', { numeric: true }) : k === 'date' ? a.date.localeCompare(b.date) || a.n - b.n : a.n - b.n); };
let dragId = null;
function library() {
  const us = usedIds(), L = photos().filter(a => !$('#unused').checked || !us.has(a.id)); $('#libhint').hidden = L.length > 0;
  $('#lib').replaceChildren(...L.map(a => {
    const d = el('div', { className: 'ph', draggable: true, title: `${a.name}\n${a.w} × ${a.h} px` }, el('img', { src: a.img.src, alt: a.name, draggable: false, loading: 'lazy' }), el('button', { textContent: '×', title: 'Retirer de la bibliothèque', onclick: e => { e.stopPropagation(); if (usedIds().has(a.id)) return toast('Cette photo est utilisée dans l’album. Retire-la d’abord des pages.'); a.hid = true; DB.put('assets', a.id, bare(a)).catch(noDb); library(); } }));
    d.dataset.id = a.id; d.ondragstart = e => { dragId = a.id; e.dataTransfer.setData('text/x-photo', a.id); e.dataTransfer.effectAllowed = 'copy'; }; d.ondragend = () => dragId = null;
    d.ondblclick = () => { const f = acts().find(isF) || cv.getObjects().find(o => isF(o) && !o.asset), e = ext(cur); f ? setPhoto(f, a) : place(a, { x: (side === 'R' ? 1.5 : .5) * PW(), y: PH() / 2 }); }; return d;
  })); used();
}
function used() { const us = usedIds(); if ($('#unused').checked && $$('#lib .ph').some(d => us.has(d.dataset.id))) return library(); $$('#lib .ph').forEach(d => { const u = us.has(d.dataset.id); d.classList.toggle('used', u); const b = d.querySelector('b'); if (u && !b) d.append(el('b', { textContent: '✓' })); if (!u && b) b.remove(); }); }
function setPhoto(f, a) { if (a.svg) return place(a, f.getCenterPoint()); f.set({ asset: a.id, z: 1, fx: .5, fy: .5, rp: 0, fp: false }); cv.requestRenderAll(); commit(); panel(); }
const frameAt = p => cv.getObjects().slice().reverse().find(o => isF(o) && o.visible && o.containsPoint(p, null, true));
async function place(a, p, fill) {
  if (a.svg) { const t = await a.blob.text(); return new Promise(ok => fabric.loadSVGFromString(t, (os, opt) => { if (!os || !os.length) { toast('Ce SVG est vide ou illisible.'); return ok(); } const g = fabric.util.groupSVGElements(os, opt), k = Math.min(PW() * .4 / g.width, PH() * .4 / g.height); g.set({ scaleX: k, scaleY: k, originX: 'left', originY: 'top', left: p.x - g.width * k / 2, top: p.y - g.height * k / 2, nm: a.name }); insert(g); ok(); })); }
  const f = fill && frameAt(new fabric.Point(p.x, p.y)); if (f) return setPhoto(f, a);
  const k = Math.min(PW() * .6 / a.w, PH() * .5 / a.h), w = a.w * k, h = a.h * k; insert(mkFrame({ x: p.x - w / 2, y: p.y - h / 2, w, h }, a.id));
}
function insert(o) { prep(o); cv.discardActiveObject(); cv.add(o).setActiveObject(o); cv.requestRenderAll(); commit(); }
$('#imp').onclick = () => $('#fimg').click(); $('#fimg').onchange = e => { const f = [...e.target.files]; e.target.value = ''; importFiles(f); };
$('#sort').onchange = $('#unused').onchange = library;
const stage = $('#stage'), hasFiles = e => e.dataTransfer.types.includes('Files');
addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); $('#dropv').hidden = false; } }); addEventListener('dragleave', e => { if (!e.relatedTarget) $('#dropv').hidden = true; });
addEventListener('drop', e => { $('#dropv').hidden = true; if (hasFiles(e)) { e.preventDefault(); importFiles(e.dataTransfer.files, stage.contains(e.target) ? cv.getPointer(e) : null); } });
stage.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('text/x-photo')) { e.preventDefault(); const f = frameAt(new fabric.Point(...Object.values(cv.getPointer(e)))); if (f && act() !== f && !f.lk) { cv.setActiveObject(f); cv.requestRenderAll(); } } });
stage.addEventListener('drop', e => { const a = A.get(e.dataTransfer.getData('text/x-photo')); if (a) { e.preventDefault(); place(a, cv.getPointer(e), true); } });

/* ================= Modèles de mise en page (grille 12 × 12) ================= */
const MOD = [
  [[0, 0, 12, 12]], [[0, 0, 12, 10], [0, 10, 12, 2, 't']], [[0, 2, 12, 8]], [[2, 2, 8, 8]], [[0, 0, 7, 12], [7, 4, 5, 4, 't']],
  [[0, 0, 12, 6], [0, 6, 12, 6]], [[0, 0, 6, 12], [6, 0, 6, 12]], [[0, 0, 12, 8], [0, 8, 12, 4]], [[0, 0, 8, 12], [8, 0, 4, 12]], [[0, 0, 7, 6], [5, 6, 7, 6]], [[0, 0, 12, 5], [0, 5, 12, 5], [0, 10, 12, 2, 't']],
  [[0, 0, 12, 7], [0, 7, 6, 5], [6, 7, 6, 5]], [[0, 0, 6, 5], [6, 0, 6, 5], [0, 5, 12, 7]], [[0, 0, 7, 12], [7, 0, 5, 6], [7, 6, 5, 6]], [[0, 0, 12, 4], [0, 4, 12, 4], [0, 8, 12, 4]], [[0, 0, 4, 12], [4, 0, 4, 12], [8, 0, 4, 12]],
  [[0, 0, 6, 6], [6, 0, 6, 6], [0, 6, 6, 6], [6, 6, 6, 6]], [[0, 0, 7, 5], [7, 0, 5, 7], [0, 5, 5, 7], [5, 7, 7, 5]], [[0, 0, 12, 8], [0, 8, 4, 4], [4, 8, 4, 4], [8, 8, 4, 4]], [[0, 0, 8, 12], [8, 0, 4, 4], [8, 4, 4, 4], [8, 8, 4, 4]],
  [[0, 0, 6, 6], [6, 0, 6, 6], [0, 6, 4, 6], [4, 6, 4, 6], [8, 6, 4, 6]], [[0, 0, 6, 12], [6, 0, 3, 6], [9, 0, 3, 6], [6, 6, 3, 6], [9, 6, 3, 6]],
  [[0, 0, 6, 4], [6, 0, 6, 4], [0, 4, 6, 4], [6, 4, 6, 4], [0, 8, 6, 4], [6, 8, 6, 4]], [[0, 0, 8, 8], [8, 0, 4, 4], [8, 4, 4, 4], [0, 8, 4, 4], [4, 8, 4, 4], [8, 8, 4, 4]],
  [[0, 0, 12, 4], ...[0, 4, 8].flatMap(x => [[x, 4, 4, 4], [x, 8, 4, 4]])],
  [0, 3, 6, 9].flatMap(y => [[0, y, 6, 3], [6, y, 6, 3]]), [0, 4, 8].flatMap(y => [0, 4, 8].map(x => [x, y, 4, 4])), [0, 3, 6, 9].flatMap(y => [0, 4, 8].map(x => [x, y, 4, 3]))
];
const MOD2 = [
  [[0, 0, 12, 12]], [[0, 3, 12, 6]], [[0, 0, 12, 10], [3, 10, 6, 2, 't']], [[0, 0, 6, 12], [6, 0, 6, 12]], [[0, 0, 8, 12], [8, 0, 4, 12]],
  [[0, 0, 8, 12], [8, 0, 4, 6], [8, 6, 4, 6]], [[0, 0, 4, 6], [0, 6, 4, 6], [4, 0, 8, 12]], [[0, 0, 9, 12], [9, 0, 3, 4], [9, 4, 3, 4], [9, 8, 3, 4]],
  [[0, 0, 12, 8], [0, 8, 3, 4], [3, 8, 3, 4], [6, 8, 3, 4], [9, 8, 3, 4]], [[0, 0, 6, 12], [6, 0, 3, 6], [9, 0, 3, 6], [6, 6, 3, 6], [9, 6, 3, 6]], [[0, 0, 3, 6], [3, 0, 3, 6], [0, 6, 3, 6], [3, 6, 3, 6], [6, 0, 6, 12]],
  [0, 3, 6, 9].flatMap(x => [[x, 0, 3, 6], [x, 6, 3, 6]]), [0, 2, 4, 6, 8, 10].flatMap(x => [0, 4, 8].map(y => [x, y, 2, 4]))
];
function area(sc, full) {
  const b = BL(), w = PW(), h = PH();
  if (full) return sc === 'D' ? { x: -b, y: -b, w: 2 * w + 2 * b, h: h + 2 * b } : { x: sc === 'L' ? -b : w, y: -b, w: w + b, h: h + 2 * b };
  const m = doc.mo * U; if (sc === 'D') return { x: m, y: m, w: 2 * w - 2 * m, h: h - 2 * m };
  return { x: sc === 'L' ? m : w + doc.mi * U, y: m, w: w - m - doc.mi * U, h: h - 2 * m };
}
/* En page seule bord à bord, le cadre déborde aussi côté reliure. */
function areaFor(sc, full, i) { const a = area(sc, full); if (full && kind(i) === 'R') { a.x -= BL(); a.w += BL(); } if (full && kind(i) === 'L') a.w += BL(); return a; }
const slots = (m, a, g) => m.map(([x, y, w, h, t]) => { const x0 = a.x + x / 12 * a.w + (x > 0 ? g / 2 : 0), x1 = a.x + (x + w) / 12 * a.w - (x + w < 12 ? g / 2 : 0), y0 = a.y + y / 12 * a.h + (y > 0 ? g / 2 : 0), y1 = a.y + (y + h) / 12 * a.h - (y + h < 12 ? g / 2 : 0); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, t }; });
let scopeV = 'page';
const scope = () => kind(cur) === 'D' && scopeV === 'D' ? 'D' : side;
function scopeUI() { $$('#scope button').forEach(b => { b.classList.toggle('on', b.dataset.s === scope()); b.disabled = kind(cur) !== 'D' && b.dataset.s !== kind(cur); }); const d = scope() === 'D'; if ($('#models').classList.contains('dbl') !== d || !$('#models').children.length) models(); }
$$('#scope button').forEach(b => b.onclick = () => { if (b.dataset.s === 'D') scopeV = 'D'; else { scopeV = 'page'; side = b.dataset.s; } scopeUI(); });
function models() {
  const d = scope() === 'D', box = $('#models'); box.className = d ? 'dbl' : ''; box.replaceChildren();
  const W = (d ? 2 : 1) * doc.w, H = doc.h, k = 60 / Math.max(W, H), svg = m => { const w = W * k, h = H * k; return `<svg viewBox="0 0 ${w} ${h}">` + slots(m, { x: 3, y: 3, w: w - 6, h: h - 6 }, 2.4).map(r => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"${r.t ? ' class="t"' : ''}/>`).join('') + (d ? `<path d="M${w / 2} 0V${h}" stroke="currentColor" stroke-width=".5" stroke-dasharray="2"/>` : '') + '</svg>'; };
  const sec = (t, L, own) => { if (!L.length) return; box.append(el('h2', { textContent: t })); L.forEach(m => { const c = own ? m.c : m, n = c.filter(s => !s[4]).length, b = el('button', { title: `${n} photo${n > 1 ? 's' : ''}`, innerHTML: svg(c), onclick: () => applyModel(c, own) }); b.setAttribute('aria-label', b.title); if (own) b.append(el('i', { className: 'x', textContent: '×', title: 'Supprimer ce modèle', onclick: e => { e.stopPropagation(); patchDoc({ models: doc.models.filter(x => x !== m) }); models(); } })); box.append(b); }); };
  sec('Mes modèles', doc.models.filter(m => m.d === d), true);
  const by = {}; (d ? MOD2 : MOD).forEach(m => (by[m.filter(s => !s[4]).length] ||= []).push(m)); Object.entries(by).forEach(([n, L]) => sec(`${n} photo${n > 1 ? 's' : ''}`, L));
}
const mkText = (t, o = {}) => new fabric.Textbox(t, { fontFamily: 'Playfair Display', fontSize: 14 * PT, fill: '#1D1B18', textAlign: 'center', width: PW() * .6, lineHeight: 1.25, ...o });
async function applyModel(m, own) {
  flush(); endCrop(); const sc = scope(), inside = o => sc === 'D' || (o.getCenterPoint().x < PW()) === (sc === 'L'), a = own ? { ...area(sc, false), x: sc === 'R' ? PW() : 0, y: 0, w: PW() * (sc === 'D' ? 2 : 1), h: PH() } : areaFor(sc, $('#full').checked, cur);
  loading = true; cv.discardActiveObject(); const old = cv.getObjects().filter(o => isF(o) && !o.lk && inside(o)), ph = old.filter(o => A.has(o.asset)); cv.remove(...old); loading = false;
  await loadF('Playfair Display'); let n = 0;
  const base = own ? m.map(([x, y, w, h, t]) => ({ x: a.x + x / 12 * a.w, y: a.y + y / 12 * a.h, w: w / 12 * a.w, h: h / 12 * a.h, t })) : slots(m, a, +$('#gap').value * U);
  let at = 0; base.forEach(r => { let o; if (r.t) { if (cv.getObjects().some(x => isT(x) && inside(x))) return; o = mkText('Légende', { left: r.x, width: r.w, fontSize: 12 * PT }); o.top = r.y + (r.h - o.height) / 2; } else { const p = ph[n++]; o = mkFrame(r, p && p.asset, p ? { z: p.z, fx: p.fx, fy: p.fy, rp: p.rp, fp: p.fp, adj: p.adj, rad: p.rad, bw: p.bw, bc: p.bc, shadow: p.shadow } : {}); } prep(o); cv.insertAt(o, at++); });
  cv.requestRenderAll(); commit(); if (ph.length > n) toast(`${ph.length - n} photo${ph.length - n > 1 ? 's' : ''} sans cadre : à retrouver dans l’onglet Photos.`);
}
$('#savemodel').onclick = () => {
  const sc = scope(), x0 = sc === 'R' ? PW() : 0, w = PW() * (sc === 'D' ? 2 : 1), c = cv.getObjects().filter(o => isF(o) && (sc === 'D' || (o.getCenterPoint().x < PW()) === (sc === 'L'))).map(o => { const [fw, fh] = o.dims(); return [(o.left - x0) / w * 12, o.top / PH() * 12, fw / w * 12, fh / PH() * 12]; });
  if (!c.length) return toast('Place d’abord des cadres photo sur la page.'); patchDoc({ models: [...doc.models, { d: sc === 'D', c }] }); models(); toast('Modèle ajouté. Il est enregistré avec cet album.');
};

/* ---------- Remplissage automatique ---------- */
$('#auto').onclick = () => { const us = usedIds(), n = photos().filter(a => !a.svg && !us.has(a.id)).length; if (!n) return toast('Toutes les photos sont déjà placées. Importe-en d’autres.'); $('#ainfo').textContent = `${n} photo${n > 1 ? 's' : ''} pas encore placée${n > 1 ? 's' : ''}.`; $('#dauto').returnValue = ''; $('#dauto').showModal(); };
$('#amode').onchange = e => $('#anl').hidden = e.target.value !== 'new';
$('#dauto').onclose = async e => {
  if (e.target.returnValue !== 'ok') return; flush(); endCrop();
  const us = usedIds(), Q = photos().filter(a => !a.svg && !us.has(a.id)), S = doc.spreads.map(s => ({ ...s, objs: [...s.objs] })), tot = Q.length;
  if ($('#amode').value === 'frames') S.forEach(s => s.objs = s.objs.map(o => o.type === 'frame' && !A.has(o.asset) && Q.length ? { ...o, asset: Q.shift().id, z: 1, fx: .5, fy: .5 } : o));
  else {
    const per = +$('#an').value, vary = [1, 3, 2, 4, 1, 2], g = +$('#gap').value * U, full = $('#full').checked; let v = 0;
    const page = (i, sc) => {
      const n = Math.min(Q.length, per || vary[v++ % 6]); if (!n) return; const a = areaFor(sc, full, i); let best = null, P = Q.splice(0, n);
      MOD.filter(m => m.length === n && !m.some(s => s[4])).forEach(m => { const R = slots(m, a, g), left = [...P]; let sco = Math.random() * .25, pair = []; R.forEach(r => { const d = p => Math.abs(Math.log(r.w / r.h / (p.w / p.h))); left.sort((x, y) => d(x) - d(y)); const p = left.shift(); sco += d(p); pair.push([r, p]); }); if (!best || sco < best.sco) best = { sco, pair }; });
      if (!best) { P.forEach(p => Q.unshift(p)); return; } S[i].objs = [...best.pair.map(([r, p]) => mkFrame(r, p.id).toObject(PROPS)), ...S[i].objs];
    };
    const free = (s, sc) => !s.objs.some(o => sc === 'L' ? o.left < PW() - 1 : o.left + o.width * o.scaleX > PW() + 1);
    const fillAll = from => { doc.spreads = S; for (let i = from; i < S.length && Q.length; i++) sides(i).forEach(sc => free(S[i], sc) && page(i, sc)); };
    fillAll(0); for (let guard = 0; Q.length && guard < 400; guard++) { const at = doc.single ? S.length - 1 : S.length; S.splice(at, 0, newSpread()); doc.spreads = S; sides(at).forEach(sc => page(at, sc)); }
  }
  doc.spreads = S; mark(); await load(cur); toast(`${tot - Q.length} photo${tot - Q.length > 1 ? 's placées' : ' placée'}${Q.length ? `, ${Q.length} sans cadre libre` : ''}.`);
};

/* ================= Éléments ================= */
const mid = () => ({ x: (side === 'R' ? 1.5 : .5) * PW(), y: PH() / 2 });
const putC = o => { const p = mid(); o.set({ left: p.x - o.getScaledWidth() / 2, top: p.y - o.getScaledHeight() / 2 }); insert(o); };
const ink = '#1D1B18', q = () => PW() * .4, menuB = (box, L) => L.forEach(([n, f]) => $(box).append(el('button', { textContent: n, onclick: f })));
menuB('#frames', [['Rectangle', () => putC(mkFrame({ x: 0, y: 0, w: q() * 1.5, h: q() }))], ['Carré', () => putC(mkFrame({ x: 0, y: 0, w: q(), h: q() }))], ['Rond', () => putC(mkFrame({ x: 0, y: 0, w: q(), h: q() }, null, { shape: 'ellipse' }))], ['Coins arrondis', () => putC(mkFrame({ x: 0, y: 0, w: q(), h: q() }, null, { rad: 6 }))]]);
const addT = async (t, f, s, o) => { await loadF(f); putC(mkText(t, { fontFamily: f, fontSize: s * PT, ...o })); };
menuB('#texts', [['Titre', () => addT('Titre', 'Playfair Display', 42)], ['Sous-titre', () => addT('Sous-titre', 'Cormorant Garamond', 22, { fontStyle: 'italic' })], ['Paragraphe', () => addT('Écris ton texte ici.', 'Lora', 11, { textAlign: 'left', lineHeight: 1.4 })], ['Légende', () => addT('Lieu, date', 'Montserrat', 9)]]);
const line = (x = {}, v) => { const o = new fabric.Line([0, 0, PW() * .6, 0], { stroke: ink, strokeWidth: 2, strokeUniform: true, ...x }), p = mid(); if (v) { o.rotate(90); o.setPositionByOrigin(new fabric.Point(p.x, p.y), 'center', 'center'); insert(o); } else putC(o); };
menuB('#lines', [['Horizontale', () => line()], ['Verticale', () => line({}, true)], ['Tirets', () => line({ strokeDashArray: [12, 8] })], ['Pointillés', () => line({ strokeDashArray: [0, 10], strokeWidth: 4, strokeLineCap: 'round' })], ['Double filet', () => putC(new fabric.Group([new fabric.Line([0, 0, PW() * .6, 0], { stroke: ink, strokeWidth: 1 }), new fabric.Line([0, 8, PW() * .6, 8], { stroke: ink, strokeWidth: 4 })], { nm: 'Double filet' }))]]);
const st = { strokeUniform: true, strokeWidth: 0, stroke: ink }, poly = (n, r2) => Array.from({ length: n }, (_, k) => { const r = r2 && k % 2 ? r2 : 130, a = k * 2 * Math.PI / n - Math.PI / 2; return { x: r * Math.cos(a), y: r * Math.sin(a) }; });
menuB('#shapes', [['Rectangle', () => putC(new fabric.Rect({ width: 400, height: 260, fill: '#C9A24B', ...st }))], ['Cercle', () => putC(new fabric.Ellipse({ rx: 130, ry: 130, fill: '#C9A24B', ...st }))], ['Triangle', () => putC(new fabric.Triangle({ width: 260, height: 230, fill: '#C9A24B', ...st }))], ['Losange', () => putC(new fabric.Polygon(poly(4), { fill: '#C9A24B', ...st }))], ['Étoile', () => putC(new fabric.Polygon(poly(10, 55), { fill: '#C9A24B', ...st }))], ['Cadre vide', () => putC(new fabric.Rect({ width: PW() * .7, height: PH() * .7, fill: 'transparent', ...st, strokeWidth: 4 }))]]);

/* ---------- Import d'une couverture ---------- */
$('#impcover').onclick = () => $('#fcov').click();
$('#fcov').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); if (j.app !== 'atelier-couverture') throw 0;
    const fam = new Set(); walk(j.cv.objects, o => o.fontFamily && fam.add(o.fontFamily)); await Promise.all([...fam].map(loadF)); flush();
    const r = j.W / j.H, one = PW() / PH(), dbl = kind(cur) === 'D' && Math.abs(Math.log(r / (2 * one))) < Math.abs(Math.log(r / one)), w = PW() * (dbl ? 2 : 1), x0 = !dbl && side === 'R' ? PW() : 0, k = Math.min(w / j.W, PH() / j.H), ox = x0 + (w - j.W * k) / 2, oy = (PH() - j.H * k) / 2;
    const out = []; for (const o of await enliven(j.cv.objects)) {
      let n = o; if (o.type === 'image') { const s = o.getOriginalSize(), a = await addAsset(new File([await (await fetch(o.getSrc())).blob()], 'image-couverture')), W = o.width * o.scaleX, H = o.height * o.scaleY, base = Math.max(W / s.width, H / s.height); n = mkFrame({ x: 0, y: 0, w: W, h: H }, a.id, { angle: o.angle, opacity: o.opacity, z: Math.max(1, o.scaleX / base), fx: s.width - o.width > 1 ? o.cropX / (s.width - o.width) : .5, fy: s.height - o.height > 1 ? o.cropY / (s.height - o.height) : .5 }); }
      const c = o.getCenterPoint(); n.set({ originX: 'left', originY: 'top', scaleX: n.scaleX * k, scaleY: n.scaleY * k }); n.setPositionByOrigin(new fabric.Point(ox + c.x * k, oy + c.y * k), 'center', 'center'); if (isT(n)) bake(n); prep(n); out.push(n);
    }
    cv.add(...out); const bg = typeof j.cv.background === 'string' && /^#/.test(j.cv.background) ? j.cv.background.toUpperCase() : null; if (bg) setSpread(cur, dbl ? { bgL: bg, bgR: bg } : side === 'R' ? { bgR: bg } : { bgL: bg }); commit(); library(); panel(); toast('Couverture placée sur la page.');
  } catch (err) { toast('Ce fichier n’est pas un projet de l’outil de couvertures.'); }
};

/* ================= Aimantation et manipulation ================= */
let cand = null;
function candidates(o) {
  const X = [], Y = [], e = ext(cur), b = BL(), sel = o._objects || [];
  X.push(e.x0, e.x1, (e.x0 + e.x1) / 2, e.x0 - b, e.x1 + b); Y.push(0, PH() / 2, PH(), -b, PH() + b); sides(cur).forEach(s => X.push((s === 'L' ? .5 : 1.5) * PW()));
  if (view.margins) areas(cur).forEach(a => { X.push(a.x, a.x + a.w); Y.push(a.y, a.y + a.h); });
  if (view.cols) areas(cur).forEach(a => { const l = colLines(a); X.push(...l.X); Y.push(...l.Y); });
  if (view.grid) { const s = doc.grid.step * U; for (let x = e.x0; x <= e.x1; x += s) X.push(x); for (let y = 0; y <= PH(); y += s) Y.push(y); }
  if (view.guides) doc.spreads[cur].guides.forEach(g => (g.o === 'v' ? X : Y).push(g.p));
  cv.getObjects().forEach(x => { if (x === o || sel.includes(x) || !x.visible) return; const r = x.getBoundingRect(true, true); X.push(r.left, r.left + r.width / 2, r.left + r.width); Y.push(r.top, r.top + r.height / 2, r.top + r.height); });
  return { X, Y };
}
const best = (P, Q) => { const th = 7 / Z(); let b = null; P.forEach(p => Q.forEach(q => { const d = q - p; if (Math.abs(d) < th && (!b || Math.abs(d) < Math.abs(b.d))) b = { d, q }; })); return b; };
cv.on('before:transform', e => { const o = e.transform.target; cand = candidates(o); cv.uniScaleKey = /group|activeSelection/.test(o.type) ? 'aucune' : 'shiftKey'; });
function hud(o, t) { const h = $('#hud'), r = o.getBoundingRect(true, true), v = cv.viewportTransform, x0 = ext(cur).x0; h.hidden = false; h.textContent = t || `X ${fr((r.left - x0) / U)}   Y ${fr(r.top / U)}   ${fr(r.width / U)} × ${fr(r.height / U)} mm`; h.style.left = clamp(r.left * v[0] + v[4], 4, cv.width - 230) + 'px'; h.style.top = clamp((r.top + r.height) * v[0] + v[5] + 12, 4, cv.height - 26) + 'px'; }
cv.on('object:moving', e => {
  const o = e.target; SN = []; if (view.snap && !e.e.ctrlKey) {
    cand ||= candidates(o); const m = o.getBoundingRect(true, true), bx = best([m.left, m.left + m.width / 2, m.left + m.width], cand.X), by = best([m.top, m.top + m.height / 2, m.top + m.height], cand.Y);
    if (bx) { o.left += bx.d; SN.push(['v', bx.q]); } if (by) { o.top += by.d; SN.push(['h', by.q]); } o.setCoords();
  } hud(o); geo();
});
cv.on('object:scaling', e => {
  const o = e.target, k = e.transform.corner; SN = [];
  if (view.snap && !e.e.ctrlKey && !e.e.altKey && o.angle % 360 === 0 && cand) {
    const m = o.getBoundingRect(true, true), L = k.includes('l'), R = k.includes('r'), T = k.includes('t'), B = k === 'mb' || k[0] === 'b', free = k[0] === 'm' || (e.e.shiftKey && cv.uniScaleKey === 'shiftKey');
    let bx = L || R ? best([L ? m.left : m.left + m.width], cand.X) : null, by = T || B ? best([T ? m.top : m.top + m.height], cand.Y) : null;
    let fx = bx ? (m.width + (L ? -bx.d : bx.d)) / m.width : 1, fy = by ? (m.height + (T ? -by.d : by.d)) / m.height : 1;
    if (!free && (bx || by)) { if (bx && (!by || Math.abs(bx.d) <= Math.abs(by.d))) { fy = fx; by = null; } else { fx = fy; bx = null; } }
    const ax = L ? 'right' : R ? 'left' : 'center', ay = T ? 'bottom' : B ? 'top' : 'center', p = o.translateToOriginPoint(o.getCenterPoint(), ax, ay);
    o.set({ scaleX: o.scaleX * fx, scaleY: o.scaleY * fy }); o.setPositionByOrigin(p, ax, ay); o.setCoords(); if (bx) SN.push(['v', bx.q]); if (by) SN.push(['h', by.q]);
  } hud(o); geo();
});
cv.on('object:rotating', e => { const o = e.target; if (!e.e.ctrlKey) { const n = Math.round(o.angle / 45) * 45; if (Math.abs(o.angle - n) < 3) o.rotate(n % 360); } hud(o, fr(o.angle) + '°'); geo(); });
cv.on('object:resizing', e => { hud(e.target); geo(); });
cv.on('mouse:up', () => { cand = null; $('#hud').hidden = true; if (SN.length) { SN = []; cv.requestRenderAll(); } });
/* Un texte redimensionné garde une échelle de 1 : c'est sa taille en points qui change. */
function bake(o) { if (o.scaleX === 1 && o.scaleY === 1) return; const s = o.scaleY; o.set({ fontSize: o.fontSize * s, width: o.width * o.scaleX, scaleX: 1, scaleY: 1 }); if (o.initDimensions) o.initDimensions(); o.setCoords(); }
cv.on('object:modified', e => { if (isT(e.target)) bake(e.target); commit(); panel(); });
cv.on('text:editing:exited', e => { if (!e.target.text.trim()) { cv.remove(e.target); commit(); } });
cv.on('text:changed', later);
['created', 'updated', 'cleared'].forEach(k => cv.on('selection:' + k, () => { const o = act(); if (o && o.type === 'activeSelection') prep(o); if (!loading) { panel(); layers(); } }));
cv.on('mouse:dblclick', e => { if (isF(e.target)) A.has(e.target.asset) ? startCrop(e.target) : toast('Cadre vide : glisse une photo dessus depuis l’onglet Photos.'); });

/* ---------- Souris : déplacement de la vue, repères, recadrage ---------- */
let gd = null, space = false, dragging = null;
const local = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const toDoc = p => fabric.util.transformPoint(new fabric.Point(p.x, p.y), fabric.util.invertTransform(cv.viewportTransform));
const cropLocal = d => { const m = crop.calcTransformMatrix(); return fabric.util.transformPoint(d, fabric.util.invertTransform(m), true); };
stage.addEventListener('mousedown', e => {
  if (e.target.closest('#cropbar')) return; const p = local(e), d = toDoc(p), stop = () => { e.preventDefault(); e.stopPropagation(); };
  if (document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName)) document.activeElement.blur();
  if (space || e.button === 1) { stop(); autofit = false; dragging = { t: 'pan', x: e.clientX, y: e.clientY }; stage.style.cursor = 'grabbing'; return; }
  if (e.button) return;
  if (kind(cur) === 'D') { const s = d.x < PW() ? 'L' : 'R'; if (s !== side) { side = s; scopeUI(); } }
  if (crop) { if (crop.containsPoint(d, null, true)) { stop(); dragging = { t: 'crop', x: d.x, y: d.y }; return; } endCrop(); }
  const o = act(); if (preview || !view.guides || (o && (o.isEditing || o._findTargetCorner(p, false)))) return;
  const gs = doc.spreads[cur].guides, i = gs.findIndex(g => Math.abs((g.o === 'v' ? d.x : d.y) - g.p) < 3.5 / Z()); if (i < 0) return;
  stop(); gd = { ...gs[i], i }; dragging = { t: 'guide' };
}, true);
$('#rt').onmousedown = e => { e.preventDefault(); gd = { o: 'h', p: -1e4, i: -1 }; dragging = { t: 'guide' }; };
$('#rl').onmousedown = e => { e.preventDefault(); gd = { o: 'v', p: -1e4, i: -1 }; dragging = { t: 'guide' }; };
addEventListener('mousemove', e => {
  const p = local(e), inS = stage.contains(e.target); if (inS || dragging) { mouse = p; if (!dragging) rulers(); } else if (mouse) { mouse = null; rulers(); }
  if (!dragging) return; e.stopPropagation();
  if (dragging.t === 'pan') { cv.relativePan(new fabric.Point(e.clientX - dragging.x, e.clientY - dragging.y)); dragging.x = e.clientX; dragging.y = e.clientY; }
  if (dragging.t === 'crop') { const d = toDoc(p), v = cropLocal(new fabric.Point(d.x - dragging.x, d.y - dragging.y)); dragging.x = d.x; dragging.y = d.y; panCrop(v.x * crop.scaleX, v.y * crop.scaleY); }
  if (dragging.t === 'guide') { const d = toDoc(p), x0 = ext(cur).x0; let v = gd.o === 'v' ? d.x : d.y; const st = e.shiftKey ? 5 * U : U / 2, o = gd.o === 'v' ? x0 : 0; gd.p = o + Math.round((v - o) / st) * st; const h = $('#hud'); h.hidden = false; h.textContent = fr((gd.p - o) / U) + ' mm'; h.style.left = p.x + 12 + 'px'; h.style.top = p.y + 12 + 'px'; if (gd.i >= 0) hideGuide(gd.i); cv.requestRenderAll(); }
}, true);
let ghost = null; function hideGuide(i) { if (ghost) return; ghost = doc.spreads[cur].guides; doc.spreads = doc.spreads.map((s, n) => n === cur ? { ...s, guides: ghost.filter((_, k) => k !== i) } : s); }
addEventListener('mouseup', e => {
  if (!dragging) return; const t = dragging.t; dragging = null; stage.style.cursor = '';
  if (t === 'crop') { commit(); panel(); }
  if (t === 'guide') { const p = local(e), g = gd, keep = p.x > 0 && p.y > 0 && g.p > -9999, moved = ghost; gd = null; ghost = null; $('#hud').hidden = true; if (g.i >= 0 && !moved) return; if (moved || keep) { const base = doc.spreads[cur].guides; flush(); setSpread(cur, { guides: keep ? [...base, { o: g.o, p: g.p }] : base }); mark(); guidesUI(); } cv.requestRenderAll(); }
}, true);
stage.addEventListener('wheel', e => {
  e.preventDefault(); e.stopPropagation(); const p = local(e);
  if (crop) { zoomCrop(crop.z * Math.exp(-e.deltaY * .0012)); return; }
  if (e.ctrlKey || e.metaKey) return zoomAt(Math.exp(-e.deltaY * .0015), p.x, p.y);
  autofit = false; cv.relativePan(new fabric.Point(-(e.shiftKey ? e.deltaY : e.deltaX), e.shiftKey ? 0 : -e.deltaY));
}, { capture: true, passive: false });
function startCrop(o) { cv.setActiveObject(o); crop = o; $('#cropbar').hidden = false; cv.requestRenderAll(); }
function endCrop() { if (!crop) return; crop = null; $('#cropbar').hidden = true; cv.requestRenderAll(); }
function panCrop(dx, dy) { const [w, h] = crop.dims(), f = crop.fit(w, h); if (f.dw - w > .5) crop.fx = clamp(crop.fx - dx / (f.dw - w), 0, 1); if (f.dh - h > .5) crop.fy = clamp(crop.fy - dy / (f.dh - h), 0, 1); cv.requestRenderAll(); }
function zoomCrop(z) { crop.z = clamp(z, 1, 5); cv.requestRenderAll(); later(); panel(); }
$('#cropok').onclick = endCrop;

/* ================= Panneau de droite ================= */
$('#pal').append(...PAL.map(c => el('option', { value: c.toLowerCase() })));
const norm = h => { h = String(h).trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{3}$/i.test(h)) h = '#' + [...h.slice(1)].map(c => c + c).join(''); return /^#[0-9a-f]{6}$/i.test(h) ? h.toUpperCase() : null; };
const toHex = c => { if (typeof c !== 'string' || !c || c === 'none' || c === 'transparent') return null; try { return '#' + new fabric.Color(c).toHex().toUpperCase(); } catch (e) { return null; } };
function colorField(box, get, set, done) {
  const p = el('input', { type: 'color' }), t = el('input', { type: 'text', maxLength: 7 }); p.setAttribute('list', 'pal'); p.setAttribute('aria-label', 'Couleur'); t.setAttribute('aria-label', 'Code couleur');
  box.sync = () => { const h = toHex(get()) || '#000000'; p.value = h.toLowerCase(); t.value = h; };
  p.oninput = () => { set(p.value.toUpperCase()); t.value = p.value; cv.requestRenderAll(); }; p.onchange = () => done(); t.onchange = () => { const h = norm(t.value); if (h) { set(h); done(); cv.requestRenderAll(); } box.sync(); }; box.append(p, t); box.sync(); return box;
}
const each = f => { acts().forEach(f); cv.requestRenderAll(); };
const isL = o => o.type === 'line';
const CF = {
  bgL: [() => doc.spreads[cur].bgL, h => setSpread(cur, { bgL: h }), mark], bgR: [() => doc.spreads[cur].bgR, h => setSpread(cur, { bgR: h }), mark],
  folio: [() => doc.folio.color, h => doc.folio = { ...doc.folio, color: h }, mark],
  fill: [() => act() && act().fill, h => { $('#nof').checked = false; each(o => !isF(o) && !isL(o) && o.type !== 'group' && o.set('fill', h)); }, commit],
  stroke: [() => { const o = act(); return o && (isF(o) ? o.bc : o.stroke); }, h => each(o => { if (isF(o)) { o.bc = h; if (!o.bw) o.bw = 1; } else if (o.type !== 'group') { o.set('stroke', h); if (!o.strokeWidth) o.set('strokeWidth', U * .5); } $('#swi').value = r1(isF(o) ? o.bw : o.strokeWidth / U); }), commit]
};
$$('.col[data-c]').forEach(b => colorField(b, ...CF[b.dataset.c]));
$('#bgall').onclick = () => { const s = doc.spreads[cur], c = kind(cur) === 'R' ? s.bgR : s.bgL, d = kind(cur) === 'L' ? s.bgL : s.bgR; flush(); doc.spreads = doc.spreads.map(x => ({ ...x, bgL: c, bgR: d })); mark(); toast('Fond appliqué à toutes les pages.'); };
const NAMES = { frame: 'Cadre photo', textbox: 'Texte', 'i-text': 'Texte', line: 'Ligne', rect: 'Rectangle', ellipse: 'Cercle', circle: 'Cercle', triangle: 'Triangle', polygon: 'Forme', group: 'Groupe', path: 'Dessin' };
const nameOf = o => o.nm || (isT(o) ? o.text.slice(0, 26) || 'Texte' : isF(o) && A.has(o.asset) ? A.get(o.asset).name : NAMES[o.type] || 'Élément');
const wOf = o => isL(o) ? o.width * o.scaleX : o.getScaledWidth();
function geo() {
  const o = act(); if (!o) return; const v = { x: (o.left - ext(cur).x0) / U, y: o.top / U, w: wOf(o) / U, h: o.getScaledHeight() / U, a: o.angle, o: (o.opacity ?? 1) * 100 };
  $$('[data-geo]').forEach(i => { if (i !== document.activeElement) i.value = r1(v[i.dataset.geo]); i.disabled = !!o.lk || (i.dataset.geo === 'h' && (isT(o) || isL(o))); }); dpiInfo();
}
const dpiOf = o => { const f = isF(o) && o.fit(...o.dims()); return f ? Math.round(U * 25.4 / f.s) : null; };
function dpiInfo() { const o = act(), d = o && dpiOf(o), p = $('#dpi'); if (!d) { p.textContent = isF(o) ? 'Cadre vide. Glisse une photo dessus.' : ''; p.className = ''; return; } p.className = d < 150 ? 'bad' : d < 220 ? 'warn' : 'good'; p.textContent = `${d} dpi à cette taille : ` + (d < 150 ? 'trop faible, la photo sera floue.' : d < 220 ? 'acceptable, évite d’agrandir.' : 'bonne qualité d’impression.'); }
function panel() {
  const o = act(), L = acts(); $('#pdoc').hidden = !!o; $('#pobj').hidden = !o;
  if (!o) {
    const k = kind(cur); $('#bgl').hidden = k === 'R'; $('#bgr').hidden = k === 'L'; $$('#pdoc .col').forEach(c => c.sync()); $('#fmtinfo').textContent = `${fr(doc.w)} × ${fr(doc.h)} mm, ${pageCount()} pages, fond perdu ${fr(doc.bleed)} mm`;
    const f = doc.folio; $('#fon').checked = f.on; $('#fopt').hidden = !f.on; $('#fpos').value = f.pos; $('#fsize').value = f.size; $('#ffont').value = f.font; return;
  }
  const f = L.find(isF), t = L.find(isT), s = L.find(x => !isF(x) && !isT(x) && x.type !== 'group'), fillable = L.some(x => !isF(x) && !isL(x) && x.type !== 'group');
  $('#oname').textContent = L.length > 1 ? `${L.length} éléments` : nameOf(o); geo();
  $('[data-do=group]').textContent = o.type === 'group' ? 'Dégrouper' : 'Grouper'; $('[data-do=group]').disabled = L.length < 2 && o.type !== 'group'; $('[data-do=lock]').textContent = L[0].lk ? 'Déverrouiller' : 'Verrouiller';
  $('#pphoto').hidden = !f; $('#ptext').hidden = !t; $('#pstyle').hidden = !fillable; $('#pstroke').hidden = !(f || s || t); $('#rdash').hidden = !s; $('#pshadow').hidden = !(f || s || t); $('#lstroke').textContent = f ? 'Bordure' : s && isL(s) ? 'Trait' : 'Contour';
  $$('#pobj .col').forEach(c => c.sync()); const w = f || s || t; if (w) { $('#swi').value = isF(w) ? w.bw : isT(w) && !w.stroke ? 0 : r1(w.strokeWidth / U); $('#shad').checked = !!w.shadow; }
  if (s) { const d = s.strokeDashArray; $('#dash').value = d ? ([...$('#dash').options].find(x => x.value && Math.abs(+x.value.split(',')[0] - d[0] / U * (.5 / Math.max(.1, s.strokeWidth / U))) < 2) || { value: '6,4' }).value : ''; }
  $('#nofill').hidden = !s; if (s) $('#nof').checked = s.fill === 'transparent' || !s.fill; $('#lfill').textContent = t && !s ? 'Texte' : 'Remplissage';
  if (f) { $$('[data-ph]').forEach(i => i.value = f[i.dataset.ph]); $$('[data-adj]').forEach(i => i.value = f.adj[i.dataset.adj]); $('[data-do=swap]').disabled = L.filter(isF).length !== 2; $('[data-do=crop]').disabled = L.length > 1 || !A.has(f.asset); $$('[data-fit]').forEach(b => { const x = b.dataset.fit.slice(-1); b.disabled = x === 'D' ? kind(cur) !== 'D' : !sides(cur).includes(x); }); }
  if (t) { $('#tfont').value = t.fontFamily; $('#tsize').value = r1(t.fontSize / PT); $('#tlh').value = t.lineHeight; $('#tcs').value = t.charSpacing; $('[data-do=bold]').classList.toggle('on', t.fontWeight === 'bold'); $('[data-do=ital]').classList.toggle('on', t.fontStyle === 'italic'); $('[data-do=under]').classList.toggle('on', !!t.underline); $$('#talign button').forEach(b => b.classList.toggle('on', b.dataset.a === t.textAlign)); }
  svgColors(L.length === 1 && /group|path/.test(o.type) ? o : null);
}
const leaves = o => o.type === 'group' ? o.getObjects().flatMap(leaves) : [o];
function svgColors(o) {
  const L = o ? leaves(o).filter(x => !isF(x)) : [], cs = [...new Set(L.flatMap(l => [toHex(l.fill), l.strokeWidth ? toHex(l.stroke) : null]).filter(Boolean))].slice(0, 16); $('#psvg').hidden = !cs.length;
  $('#sc').replaceChildren(...cs.map(c0 => { let c = c0; const r = el('div', { className: 'row' }), b = el('span', { className: 'col' }); const hit = L.flatMap(l => ['fill', 'stroke'].filter(k => toHex(l[k]) === c0).map(k => [l, k])); colorField(b, () => c, h => { hit.forEach(([l, k]) => l.set(k, h)); c = h; }, commit); r.append(b); return r; }));
}
$$('[data-geo]').forEach(i => i.onchange = () => {
  const o = act(), v = parseFloat(i.value), k = i.dataset.geo; if (!o || !isFinite(v)) return geo();
  if (k === 'x') o.set('left', v * U + ext(cur).x0); if (k === 'y') o.set('top', v * U); if (k === 'o') each(x => x.set('opacity', clamp(v / 100, 0, 1)));
  if (k === 'a') { const c = o.getCenterPoint(); o.rotate(v); o.setPositionByOrigin(c, 'center', 'center'); }
  if ((k === 'w' || k === 'h') && v > 0) { if (isT(o)) { o.set('width', v * U); o.initDimensions && o.initDimensions(); } else { const f = v * U / (k === 'w' ? wOf(o) : o.getScaledHeight()), both = /group|activeSelection/.test(o.type); if (k === 'w' || both) o.scaleX *= f; if (k === 'h' || both) o.scaleY *= f; } }
  o.setCoords(); cv.requestRenderAll(); commit(); geo();
});
const live = (sel, fn) => $$(sel).forEach(i => { i.oninput = () => { fn(i, +i.value); cv.requestRenderAll(); dpiInfo(); }; i.onchange = commit; });
live('[data-ph]', (i, v) => acts().filter(isF).forEach(o => o[i.dataset.ph] = v)); live('[data-adj]', (i, v) => acts().filter(isF).forEach(o => o.adj = { ...o.adj, [i.dataset.adj]: v }));
const txt = f => { acts().filter(isT).forEach(o => { f(o); o.initDimensions(); o.setCoords(); }); cv.requestRenderAll(); };
live('#tlh', (i, v) => txt(o => o.set('lineHeight', v))); live('#tcs', (i, v) => txt(o => o.set('charSpacing', v))); live('#tsize', (i, v) => v >= 4 && txt(o => o.set('fontSize', v * PT)));
[$('#tfont'), $('#ffont')].forEach(s => s.append(...FONTS.map(f => { const o = el('option', { value: f, textContent: f }); o.style.fontFamily = `"${f}"`; return o; })));
$('#tfont').onchange = async e => { const f = e.target.value; await loadF(f); fabric.util.clearFabricFontCache(f); txt(o => o.set('fontFamily', f)); commit(); };
live('#swi', (i, v) => each(o => isF(o) ? o.bw = v : o.type !== 'group' && o.set({ strokeWidth: v * U, stroke: v ? o.stroke || ink : isT(o) ? null : o.stroke, strokeUniform: true })));
$('#nof').onchange = e => { each(o => !isF(o) && !isT(o) && !isL(o) && o.type !== 'group' && o.set('fill', e.target.checked ? 'transparent' : norm($('#rfill input[type=text]').value) || '#C9A24B')); commit(); };
$('#dash').onchange = e => { const v = e.target.value; each(o => { if (isF(o) || isT(o) || o.type === 'group') return; const k = Math.max(.1, o.strokeWidth / U) / .5; o.set({ strokeDashArray: v ? v.split(',').map(n => +n * k * U * .5) : null, strokeLineCap: v.includes('0') ? 'round' : 'butt' }); }); commit(); };
$('#shad').onchange = e => { each(o => o.type !== 'group' && o.set('shadow', e.target.checked ? new fabric.Shadow({ color: 'rgba(0,0,0,.4)', blur: 4 * U, offsetX: U, offsetY: 1.5 * U, nonScaling: true }) : null)); commit(); };
const setFolio = p => { doc.folio = { ...doc.folio, ...p }; mark(); panel(); cv.requestRenderAll(); };
$('#fon').onchange = async e => { const v = e.target.checked; await loadF(doc.folio.font); setFolio({ on: v }); }; $('#fpos').onchange = e => setFolio({ pos: e.target.value }); $('#fsize').onchange = e => setFolio({ size: clamp(+e.target.value || 9, 5, 40) }); $('#ffont').onchange = async e => { const f = e.target.value; await loadF(f); setFolio({ font: f }); };

/* ---------- Alignement ---------- */
const ico = (...r) => '<svg viewBox="0 0 18 18">' + r.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('') + '</svg>';
const ibtn = (box, L, k) => $(box).append(...L.map(([v, t, i]) => { const b = el('button', { title: t, innerHTML: i }); b.setAttribute('aria-label', t); b.dataset[k] = v; return b; }));
ibtn('#aligns', [['l', 'Aligner à gauche', ico([1, 1, 1.5, 16], [4, 4, 12, 4], [4, 10, 7, 4])], ['c', 'Centrer horizontalement', ico([8.2, 1, 1.5, 16], [3, 4, 12, 4], [5.5, 10, 7, 4])], ['r', 'Aligner à droite', ico([15.5, 1, 1.5, 16], [2, 4, 12, 4], [7, 10, 7, 4])], ['t', 'Aligner en haut', ico([1, 1, 16, 1.5], [4, 4, 4, 12], [10, 4, 4, 7])], ['m', 'Centrer verticalement', ico([1, 8.2, 16, 1.5], [4, 3, 4, 12], [10, 5.5, 4, 7])], ['b', 'Aligner en bas', ico([1, 15.5, 16, 1.5], [4, 2, 4, 12], [10, 7, 4, 7])], ['dh', 'Répartir horizontalement', ico([1, 3, 3, 12], [7.5, 3, 3, 12], [14, 3, 3, 12])], ['dv', 'Répartir verticalement', ico([3, 1, 12, 3], [3, 7.5, 12, 3], [3, 14, 12, 3])]], 'al');
const bars = w => ico(...w.map(([x, l], i) => [x, 3 + i * 3.4, l, 1.6]));
ibtn('#talign', [['left', 'Texte à gauche', bars([[2, 14], [2, 9], [2, 14], [2, 7]])], ['center', 'Texte centré', bars([[2, 14], [4.5, 9], [2, 14], [5.5, 7]])], ['right', 'Texte à droite', bars([[2, 14], [7, 9], [2, 14], [9, 7]])], ['justify', 'Texte justifié', bars([[2, 14], [2, 14], [2, 14], [2, 14]])]], 'a');
$$('#talign button').forEach(b => b.onclick = () => { txt(o => o.set('textAlign', b.dataset.a)); commit(); panel(); });
$('#zord').append(...[['Premier plan', 'bringToFront', '⤒'], ['Avancer', 'bringForward', '↑'], ['Reculer', 'sendBackwards', '↓'], ['Arrière-plan', 'sendToBack', '⤓']].map(([t, f, i]) => { const b = el('button', { title: t, textContent: i, onclick: () => { const o = act(); if (o) { cv[f](o); cv.requestRenderAll(); commit(); } } }); b.setAttribute('aria-label', t); return b; }));
function arr(fn) { const a = acts().filter(o => !o.lk); if (!a.length) return; cv.discardActiveObject(); fn(a, a.map(o => o.getBoundingRect(true, true))); a.forEach(o => o.setCoords()); cv.setActiveObject(a.length > 1 ? new fabric.ActiveSelection(a, { canvas: cv }) : a[0]); cv.requestRenderAll(); commit(); geo(); }
const mv = (o, x, y) => o.set({ left: o.left + x, top: o.top + y });
function distribute(v, gap) { arr((a, R) => { if (a.length < 2) return; const k = v ? 'top' : 'left', s = v ? 'height' : 'width', ix = a.map((_, i) => i).sort((i, j) => R[i][k] - R[j][k]), p0 = R[ix[0]][k]; let g = gap; if (g == null) { if (a.length < 3) return toast('Sélectionne au moins trois éléments à répartir.'); g = (Math.max(...R.map(r => r[k] + r[s])) - p0 - R.reduce((x, r) => x + r[s], 0)) / (a.length - 1); } let p = p0; ix.forEach(i => { const d = p - R[i][k]; mv(a[i], v ? 0 : d, v ? d : 0); p += R[i][s] + g; }); }); }
$$('#aligns button').forEach(b => b.onclick = () => {
  const m = b.dataset.al; if (m === 'dh' || m === 'dv') return distribute(m === 'dv');
  arr((a, R) => { let ref = $('#alref').value; if (ref === 'auto' && a.length < 2) ref = 'page'; const l = Math.min(...R.map(r => r.left)), t = Math.min(...R.map(r => r.top)), W = Math.max(...R.map(r => r.left + r.width)) - l, H = Math.max(...R.map(r => r.top + r.height)) - t, sd = kind(cur) !== 'D' ? kind(cur) : l + W / 2 < PW() ? 'L' : 'R', e = ext(cur);
    const B = ref === 'auto' ? { x: l, y: t, w: W, h: H } : ref === 'spread' ? { x: e.x0, y: 0, w: e.x1 - e.x0, h: PH() } : ref === 'margin' ? areas(cur).find(x => x.s === sd) : { x: sd === 'L' ? 0 : PW(), y: 0, w: PW(), h: PH() };
    a.forEach((o, i) => { const r = R[i]; mv(o, m === 'l' ? B.x - r.left : m === 'c' ? B.x + B.w / 2 - r.left - r.width / 2 : m === 'r' ? B.x + B.w - r.left - r.width : 0, m === 't' ? B.y - r.top : m === 'm' ? B.y + B.h / 2 - r.top - r.height / 2 : m === 'b' ? B.y + B.h - r.top - r.height : 0); }); });
});
const same = k => arr((a, R) => { const w = R[0][k]; a.forEach((o, i) => { if (!i) return; const f = w / R[i][k]; if (isT(o)) return; if (/group/.test(o.type)) { o.scaleX *= f; o.scaleY *= f; } else o[k === 'width' ? 'scaleX' : 'scaleY'] *= f; }); });
$$('[data-fit]').forEach(b => b.onclick = () => { const v = b.dataset.fit, r = v[0] === 'M' ? areas(cur).find(a => a.s === v[1]) : areaFor(v, true, cur), o = acts().find(isF); if (!o || !r) return; cv.discardActiveObject(); o.set({ angle: 0, left: r.x, top: r.y, width: r.w, height: r.h, scaleX: 1, scaleY: 1 }); o.setCoords(); cv.setActiveObject(o); commit(); panel(); });

/* ---------- Actions ---------- */
let clip = null;
const picked = () => { const all = cv.getObjects(), S = serial(); return acts().map(o => all.indexOf(o)).sort((a, b) => a - b).map(i => S[i]); };
async function paste(L, d = 5 * U) { if (!L || !L.length) return; const os = await enliven(L); cv.discardActiveObject(); os.forEach(o => { o.lk = false; o.left += d; o.top += d; prep(o); o.setCoords(); cv.add(o); }); cv.setActiveObject(os.length > 1 ? new fabric.ActiveSelection(os, { canvas: cv }) : os[0]); cv.requestRenderAll(); commit(); }
const fr1 = f => () => { acts().filter(isF).forEach(f); cv.requestRenderAll(); commit(); panel(); }, tg = (k, a, b) => () => { const v = acts().find(isT)[k] === a; txt(o => o.set(k, v ? b : a)); commit(); panel(); };
const DO = {
  dup: () => paste(picked()), del() { const a = acts(); if (!a.length) return; endCrop(); loading = true; cv.discardActiveObject(); cv.remove(...a); loading = false; commit(); panel(); cv.requestRenderAll(); },
  lock() { const a = acts(), v = !a[0].lk; cv.discardActiveObject(); a.forEach(o => { o.lk = v; prep(o); }); cv.requestRenderAll(); commit(); },
  group() { const o = act(); if (!o) return; const g = o.type === 'group' ? o.toActiveSelection() : o.type === 'activeSelection' ? o.toGroup() : null; if (!g) return; prep(g); cv.requestRenderAll(); commit(); panel(); },
  crop: () => { const o = act(); if (isF(o)) crop ? endCrop() : startCrop(o); }, rot: fr1(o => o.rp = (o.rp + 90) % 360), flip: fr1(o => o.fp = !o.fp), empty: fr1(o => o.asset = null), noadj: fr1(o => o.adj = ADJ0), bw: fr1(o => o.adj = { ...o.adj, s: o.adj.s ? 0 : 100 }),
  ratio: fr1(o => { const a = A.get(o.asset); if (!a) return; const [w, h] = o.dims(), q = o.rp % 180 !== 0, r = q ? a.h / a.w : a.w / a.h, W = Math.sqrt(w * h * r); o.set({ width: W, height: W / r, scaleX: 1, scaleY: 1, z: 1 }); o.setCoords(); }),
  swap() { const [a, b] = acts().filter(isF); if (!b) return; const K = ['asset', 'z', 'fx', 'fy', 'rp', 'fp', 'adj'], t = K.map(k => a[k]); K.forEach((k, i) => { a[k] = b[k]; b[k] = t[i]; }); cv.requestRenderAll(); commit(); },
  bold: tg('fontWeight', 'bold', 'normal'), ital: tg('fontStyle', 'italic', 'normal'), under: tg('underline', true, false), gaph: () => distribute(false, +$('#gapd').value * U), gapv: () => distribute(true, +$('#gapd').value * U), samew: () => same('width'), sameh: () => same('height')
};
$$('[data-do]').forEach(b => b.onclick = () => DO[b.dataset.do]());

/* ---------- Calques, repères, affichage ---------- */
function layers() {
  if ($('[data-pane=layers]').hidden) return; const sel = acts();
  $('#layers').replaceChildren(...cv.getObjects().slice().reverse().map(o => el('div', { className: 'ly' + (sel.includes(o) ? ' on' : '') }, el('button', { className: 'n', textContent: nameOf(o), onclick: () => { cv.setActiveObject(o); cv.requestRenderAll(); } }),
    el('button', { textContent: '↑', title: 'Avancer', onclick: () => { cv.bringForward(o); commit(); } }), el('button', { textContent: '↓', title: 'Reculer', onclick: () => { cv.sendBackwards(o); commit(); } }),
    el('button', { textContent: o.visible ? 'Masquer' : 'Montrer', onclick: () => { o.set('visible', !o.visible); if (sel.includes(o)) cv.discardActiveObject(); cv.requestRenderAll(); commit(); } }), el('button', { textContent: o.lk ? 'Libérer' : 'Bloquer', onclick: () => { o.lk = !o.lk; cv.discardActiveObject(); prep(o); cv.requestRenderAll(); commit(); } }))));
  if (!cv.getObjects().length) $('#layers').append(el('p', { className: 'hint', textContent: 'Ces pages sont vides.' }));
}
function guidesUI() {
  const G = doc.spreads[cur].guides, x0 = ext(cur).x0; $('#glist').replaceChildren(...G.map((g, i) => el('div', { className: 'gl' }, `${g.o === 'v' ? 'Vertical' : 'Horizontal'} à ${fr((g.p - (g.o === 'v' ? x0 : 0)) / U)} mm`, el('button', { textContent: '×', title: 'Supprimer ce repère', onclick: () => { flush(); setSpread(cur, { guides: G.filter((_, k) => k !== i) }); mark(); guidesUI(); cv.requestRenderAll(); } }))));
  $$('[data-grid]').forEach(i => i.value = doc.grid[i.dataset.grid]);
}
$('#gadd').onclick = () => { const o = $('#gdir').value, p = (parseFloat($('#gpos').value) || 0) * U + (o === 'v' ? ext(cur).x0 : 0); flush(); setSpread(cur, { guides: [...doc.spreads[cur].guides, { o, p }] }); mark(); setView('guides', true); guidesUI(); cv.requestRenderAll(); };
$('#gall').onclick = () => { flush(); const g = doc.spreads[cur].guides; doc.spreads = doc.spreads.map(s => ({ ...s, guides: g })); mark(); toast('Repères copiés sur toutes les pages.'); };
$('#gclr').onclick = () => { flush(); setSpread(cur, { guides: [] }); mark(); guidesUI(); cv.requestRenderAll(); };
$$('[data-grid]').forEach(i => i.onchange = () => { const v = clamp(parseFloat(i.value) || +i.min, +i.min, +i.max); patchDoc({ grid: { ...doc.grid, [i.dataset.grid]: v } }); setView(i.dataset.grid === 'step' ? 'grid' : 'cols', true); guidesUI(); });
function setView(k, v) { view[k] = v; localStorage.setItem('album-view', JSON.stringify(view)); $$('#views input').forEach(i => i.checked = view[i.dataset.v]); $('#stagewrap').classList.toggle('norul', preview || !view.rulers); cv.requestRenderAll(); }
Object.entries({ rulers: 'Règles', guides: 'Repères', margins: 'Marges', bleed: 'Fond perdu', cols: 'Colonnes', grid: 'Quadrillage', snap: 'Aimantation (Ctrl pour l’ignorer)' }).forEach(([k, t]) => { const i = el('input', { type: 'checkbox', checked: view[k], onchange: e => setView(k, e.target.checked) }); i.dataset.v = k; $('#views').append(el('label', {}, i, ' ' + t)); });
$('#preview').onchange = e => { preview = e.target.checked; if (preview) cv.discardActiveObject(); setView('snap', view.snap); };
$('#zi').onclick = () => zoomAt(1.25); $('#zo').onclick = () => zoomAt(.8); $('#zf').onclick = fitView;
function tab(n) { $$('nav button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === n)); $$('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== n); layers(); }
$$('nav button').forEach(b => { b.setAttribute('role', 'tab'); b.onclick = () => tab(b.dataset.tab); });

/* ---------- Clavier ---------- */
$('#undo').onclick = () => step(-1); $('#redo').onclick = () => step(1);
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey; if (document.querySelector('dialog[open]')) return;
  if (c && k === 's') { e.preventDefault(); return save(e.shiftKey); }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !['checkbox', 'range', 'color'].includes(document.activeElement.type)) return;
  const map = { z: () => step(e.shiftKey ? 1 : -1), y: () => step(1), c: () => clip = picked(), x: () => { clip = picked(); DO.del(); }, v: () => paste(clip), d: DO.dup, g: DO.group, 0: fitView, '+': () => zoomAt(1.25), '=': () => zoomAt(1.25), '-': () => zoomAt(.8), a: () => { const a = cv.getObjects().filter(o => !o.lk && o.visible); cv.discardActiveObject(); if (a.length) cv.setActiveObject(a.length > 1 ? new fabric.ActiveSelection(a, { canvas: cv }) : a[0]); cv.requestRenderAll(); } };
  if (c) { if (map[k]) { e.preventDefault(); map[k](); } return; }
  if (k === ' ' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); space = true; stage.style.cursor = 'grab'; cv.skipTargetFind = true; return; }
  if (k === 'pageup' || k === 'pagedown') { e.preventDefault(); return go(cur + (k === 'pageup' ? -1 : 1)); }
  if (k === 'escape') { if (crop) endCrop(); else { cv.discardActiveObject(); cv.requestRenderAll(); } return; } if (k === 'enter' && crop) return endCrop();
  const o = act(); if (!o) return; if (k === 'delete' || k === 'backspace') { e.preventDefault(); return DO.del(); }
  const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (d && !o.lk && document.activeElement.type !== 'range') { e.preventDefault(); const s = (e.shiftKey ? 5 : e.altKey ? .1 : .5) * U; if (crop) panCrop(d[0] * s, d[1] * s); else { mv(o, d[0] * s, d[1] * s); o.setCoords(); } cv.requestRenderAll(); geo(); later(); }
});
addEventListener('keyup', e => { if (e.key === ' ') { space = false; cv.skipTargetFind = false; if (!dragging) stage.style.cursor = ''; } });

/* ================= Projet : nouveau, ouvrir, enregistrer ================= */
let saving = false, dbBad = false;
function noDb() { if (!dbBad) toast('La copie de secours automatique ne fonctionne pas ici. Enregistre souvent ton projet.', 8000); dbBad = true; }
function status(t) { $('#status').textContent = t || (dirty ? 'Modifications non enregistrées' : handle ? `Enregistré dans ${handle.name}` : ''); }
const docJSON = () => JSON.stringify({ ...doc, assets: [...A.values()].filter(a => !a.hid || usedIds().has(a.id)).map(({ img, blob, pv, ...a }) => ({ ...a, type: blob.type })) });
function autosave() { status(); clearTimeout(asT); asT = setTimeout(async () => { try { await DB.put('kv', 'doc', JSON.stringify({ ...doc, dirty })); await DB.put('kv', 'handle', handle); } catch (e) { noDb(); } asT = null; }, 900); }
addEventListener('beforeunload', e => { if (asT || saving || (dirty && dbBad)) e.preventDefault(); });
const fname = x => (doc.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'album') + x;
async function save(as) {
  if (saving) return; flush(); let sink;
  try {
    sink = handle && !as ? await HandleSink.open(handle) : await openSink(fname('.album'), 'application/octet-stream', '.album', 'Projet Atelier Album'); if (!sink) return;
    saving = true; status('Enregistrement…'); const z = new ZipWriter(sink), us = usedIds(); await z.add('projet.json', new Blob([docJSON()]));
    for (const a of A.values()) if (!a.hid || us.has(a.id)) { await z.add('photos/' + a.id, a.blob); await z.add('apercus/' + a.id, a.pv); }
    await z.end(); await sink.close(); if (sink.handle) handle = sink.handle; dirty = false; autosave(); toast(sink.handle ? `Projet enregistré dans ${sink.name}.` : 'Projet enregistré dans tes téléchargements.');
  } catch (e) { if (sink) await sink.abort(); toast(`Enregistrement impossible : ${e.message}`, 8000); } finally { saving = false; status(); }
}
async function start(d, assets, h, isDirty) {
  endCrop(); clearTimeout(pend); pend = null; A.clear(); for (const a of assets) { try { a.img = await imgFrom(a.pv); A.set(a.id, a); } catch (e) { /* aperçu illisible */ } }
  const { assets: _, dirty: __, ...rest } = d; doc = { ...newDoc({ pages: 2 }), ...rest }; handle = h; dirty = isDirty; autofit = true; await Promise.all(fontsOf(doc).map(loadF)); fabric.util.clearFabricFontCache();
  cur = 0; await load(0); resetHist(); $('#title').value = doc.title; models(); library(); fitView(); refresh();
}
async function openProject(f, h) {
  try {
    toast('Ouverture du projet…', 60000); const z = await readZip(f), d = JSON.parse(await z.get('projet.json').text()); if (d.app !== 'atelier-album') throw new Error('Ce fichier n’est pas un projet d’album.');
    const L = []; for (const m of d.assets) { const g = async p => new Blob([await z.get(p + m.id).arrayBuffer()], { type: p === 'photos/' ? m.type : 'image/webp' }); L.push({ ...m, blob: await g('photos/'), pv: await g('apercus/') }); }
    await start(d, L, h || null, false); storeAssets(); toast(`« ${doc.title} » est ouvert.`);
  } catch (e) { toast(`Ouverture impossible : ${e.message}`, 8000); }
}
async function storeAssets() { try { await DB.clear('assets'); for (const a of A.values()) await DB.put('assets', a.id, bare(a)); } catch (e) { noDb(); } }
const leaveOk = () => !dirty || confirm('Les dernières modifications de cet album ne sont pas enregistrées dans un fichier. Continuer et les perdre ?');
$('#save').onclick = () => save(); $('#saveas').onclick = () => save(true);
$('#open').onclick = async () => { flush(); if (!leaveOk()) return; if (window.showOpenFilePicker) try { const [h] = await showOpenFilePicker({ types: [{ description: 'Projet Atelier Album', accept: { 'application/octet-stream': ['.album'] } }] }); return openProject(await h.getFile(), h); } catch (e) { if (e.name === 'AbortError') return; } $('#fprj').click(); };
$('#fprj').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openProject(f); };
$('#title').onchange = e => patchDoc({ title: e.target.value.trim() || 'Mon album' });

/* ---------- Format ---------- */
const PRE = [['Portrait 21 × 28 cm', 210, 280], ['Grand portrait 24 × 32 cm', 240, 320], ['A4 portrait', 210, 297], ['A5 portrait', 148, 210], ['Paysage 28 × 21 cm', 280, 210], ['Paysage 30 × 20 cm', 300, 200], ['A4 paysage', 297, 210], ['Carré 20 × 20 cm', 200, 200], ['Carré 30 × 30 cm', 300, 300]];
$('#dpre').append(...PRE.map(([n, w, h]) => el('option', { textContent: n, value: w + ',' + h })), el('option', { textContent: 'Personnalisé', value: '' }));
$('#dpre').onchange = e => { if (e.target.value) [$('#dw').value, $('#dh').value] = e.target.value.split(','); }; $('#dw').oninput = $('#dh').oninput = () => preSel(); const preSel = () => { const v = +$('#dw').value + ',' + +$('#dh').value; $('#dpre').value = PRE.some(p => p[1] + ',' + p[2] === v) ? v : ''; };
let isNew = false;
function setup(n) { isNew = n; const d = n ? { ...newDoc({ pages: 2 }), title: '' } : doc; $('#dst').textContent = n ? 'Nouvel album' : 'Format de l’album'; $('#dok').textContent = n ? 'Créer l’album' : 'Appliquer'; [['dw', 'w'], ['dh', 'h'], ['db', 'bleed'], ['dmo', 'mo'], ['dmi', 'mi']].forEach(([i, k]) => $('#' + i).value = d[k]); $('#ds').checked = d.single; $('#dn').value = 20; $('#dnl').hidden = !n; preSel(); $('#dsetup').returnValue = ''; $('#dsetup').showModal(); }
$('#new').onclick = () => { flush(); if (leaveOk()) setup(true); }; $('#setup').onclick = () => { flush(); setup(false); };
$('#dsetup').onclose = async e => {
  if (e.target.returnValue !== 'ok') return; const v = { w: +$('#dw').value, h: +$('#dh').value, bleed: +$('#db').value, mo: +$('#dmo').value, mi: +$('#dmi').value, single: $('#ds').checked };
  if (isNew) { await start(newDoc({ ...v, pages: +$('#dn').value }), [], null, false); storeAssets(); return; }
  const o = doc, sx = v.w / o.w, sy = v.h / o.h, m = Math.min(sx, sy), fx = (x, W, k, nb) => { const e = x < 0 ? x : x > W ? x - W : 0; const b = o.bleed * U, out = e && b && Math.abs(Math.abs(e) - b) < 1 ? Math.sign(e) * nb * U : e; return e ? (x < 0 ? out : W * k + out) : x * k; };
  const conv = j => { if (sx === 1 && sy === 1 && o.bleed === v.bleed) return j; const W = 2 * o.w * U, H = o.h * U, n = { ...j }; n.left = fx(j.left, W, sx, v.bleed); n.top = fx(j.top, H, sy, v.bleed); if (j.type === 'frame' && !j.angle) { n.width = Math.max(4, fx(j.left + j.width * j.scaleX, W, sx, v.bleed) - n.left); n.height = Math.max(4, fx(j.top + j.height * j.scaleY, H, sy, v.bleed) - n.top); n.scaleX = n.scaleY = 1; } else if (/text/.test(j.type)) { n.width *= sx; n.fontSize *= m; } else { n.scaleX *= m; n.scaleY *= m; } return n; };
  let S = doc.spreads.map(s => ({ ...s, objs: s.objs.map(conv), guides: s.guides.map(g => ({ ...g, p: g.p * (g.o === 'v' ? sx : sy) })) }));
  if (v.single && !o.single) S = [newSpread(), ...S, newSpread()]; if (!v.single && o.single) { if (!S[S.length - 1].objs.length && S.length > 1) S.pop(); if (!S[0].objs.length && S.length > 1) S.shift(); }
  doc = { ...doc, ...v, spreads: S }; mark(); await load(clamp(cur, 0, S.length - 1)); models(); fitView();
};

/* ================= Export ================= */
function parseRange(t) { const n = pageCount(), s = new Set(); if (!t.trim()) return null; for (const p of t.split(',')) { const m = p.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/); if (!m) return undefined; for (let i = +m[1]; i <= Math.min(n, +(m[2] || m[1])); i++) i && s.add(i); } return s.size ? s : undefined; }
function plan() {
  const f = $('#xf').value, R = parseRange($('#xr').value), b = $('#xb').checked ? BL() : 0, out = []; if (R === undefined) return null;
  doc.spreads.forEach((_, i) => { const sd = sides(i).filter(s => !R || R.has(pageNo(i, s))); if (!sd.length) return; const e = ext(i); if (f === 'spreads') out.push({ i, no: sides(i).map(s => pageNo(i, s)).join('-'), r: { x: e.x0 - b, y: -b, w: e.x1 - e.x0 + 2 * b, h: PH() + 2 * b }, fold: sides(i).length > 1 }); else sd.forEach(s => out.push({ i, no: pageNo(i, s), r: { x: (s === 'L' ? 0 : PW()) - b, y: -b, w: PW() + 2 * b, h: PH() + 2 * b } })); });
  return out;
}
function xinfo() {
  const p = plan(), d = +$('#xd').value; $('#xml').hidden = $('#xf').value === 'jpg'; $('#xgo').disabled = !p; if (!p) { $('#xinfo').textContent = 'Pages non reconnues. Exemple : 1-4, 7'; return; }
  const m = p.reduce((a, x) => x.r.w > a.r.w ? x : a, p[0]), w = Math.round(m.r.w / U / 25.4 * d), h = Math.round(m.r.h / U / 25.4 * d), big = Math.max(w, h) > 16000 || w * h > 2.6e8; $('#xgo').disabled = big;
  $('#xinfo').textContent = big ? 'Trop grand pour le navigateur : baisse la résolution ou choisis une page par feuille.' : `${p.length} ${$('#xf').value === 'spreads' ? 'feuille' : 'page'}${p.length > 1 ? 's' : ''} de ${fr(m.r.w / U)} × ${fr(m.r.h / U)} mm, soit ${w} × ${h} pixels. Couleurs RVB.`;
}
['#xf', '#xd', '#xb', '#xq'].forEach(s => $(s).onchange = xinfo); $('#xr').oninput = xinfo;
async function check() {
  const out = [], b = BL(), tol = 1;
  for (let i = 0; i < doc.spreads.length; i++) {
    const e = ext(i), add = (c, t) => out.push([i, c, t]); const os = (await enliven(doc.spreads[i].objs)).filter(o => o.visible);
    for (const o of os) {
      const r = o.getBoundingRect(true, true), L = r.left, R = r.left + r.width, T = r.top, B = r.top + r.height; if (R <= e.x0 || L >= e.x1 || B <= 0 || T >= PH()) { add('warn', `« ${nameOf(o)} » est hors de la page`); continue; }
      if (isF(o)) { const d = dpiOf(o); if (!d) add('warn', 'cadre vide, il ne sera pas imprimé'); else if (d < 200) add(d < 150 ? 'bad' : 'warn', `« ${nameOf(o)} » : ${d} dpi${d < 150 ? ', trop faible' : ''}`);
        if (d && b && !(o.angle % 90)) { const near = (v, edge, s) => (v - edge) * s >= -tol && (v - edge) * s < b - tol; if (near(L, e.x0, -1) || near(R, e.x1, 1) || near(T, 0, -1) || near(B, PH(), 1)) add('warn', `« ${nameOf(o)} » touche le bord sans couvrir le fond perdu : risque de liseré blanc`); } }
      if (isT(o)) { if (L < e.x0 + 3 * U || R > e.x1 - 3 * U || T < 3 * U || B > PH() - 3 * U) add('warn', `texte « ${nameOf(o)} » trop près de la coupe`); if (kind(i) === 'D' && L < PW() - 1 && R > PW() + 1) add('warn', `texte « ${nameOf(o)} » traverse la reliure`); }
    }
  } return out;
}
let cancel = false, busy = false;
$('#export').onclick = async () => { flush(); endCrop(); $('#xprog').hidden = true; $('#xno').textContent = 'Fermer'; xinfo(); $('#check').replaceChildren(el('p', { textContent: 'Vérification…' })); $('#dexp').showModal(); const L = await check(); $('#check').replaceChildren(...(L.length ? L.map(([i, c, t]) => el('button', { className: c, textContent: `Page ${sides(i).map(s => pageNo(i, s)).join('–')} : ${t}`, onclick: () => { if (busy) return; $('#dexp').close(); go(i); } })) : [el('p', { className: 'good', textContent: 'Aucun problème détecté.' })])); };
$('#xno').onclick = () => { if (busy) cancel = true; else $('#dexp').close(); }; $('#dexp').oncancel = e => { if (busy) { e.preventDefault(); cancel = true; } };
$('#xgo').onclick = async () => {
  const P = plan(), jpg = $('#xf').value === 'jpg', dpi = +$('#xd').value, ql = +$('#xq').value, marks = !jpg && $('#xm').checked, bl = $('#xb').checked ? doc.bleed : 0; let sink; if (!P || busy) return;
  try {
    sink = await (jpg ? openSink(fname('.zip'), 'application/zip', '.zip', 'Archive ZIP') : openSink(fname('.pdf'), 'application/pdf', '.pdf', 'Document PDF')); if (!sink) return;
    busy = true; cancel = false; $('#xgo').disabled = true; $('#xno').textContent = 'Arrêter'; $('#xprog').hidden = false; $('#xp').max = P.length;
    await Promise.all(fontsOf(doc).map(loadF)); fabric.util.clearFabricFontCache(); const W = jpg ? new ZipWriter(sink) : new PdfWriter(sink); if (!jpg) await W.begin();
    for (const [n, p] of P.entries()) {
      if (cancel) throw new DOMException('arrêt', 'AbortError'); $('#xp').value = n; $('#xt').textContent = `Page ${p.no}`;
      const ids = new Set(); walk(doc.spreads[p.i].objs, o => A.has(o.asset) && ids.add(o.asset)); for (const [k, v] of HI) if (!ids.has(k)) { v.close(); HI.delete(k); }
      for (const id of ids) if (!HI.has(id)) HI.set(id, await createImageBitmap(A.get(id).blob));
      const c = await render(p.i, p.r, dpi / 25.4 / U, true), pw = c.width, ph = c.height; let blob = await new Promise(r => c.toBlob(r, 'image/jpeg', ql)); c.width = c.height = 0; if (!blob) throw new Error('mémoire insuffisante, baisse la résolution'); blob = await jpegDpi(blob, dpi);
      const w = p.r.w / U, h = p.r.h / U;
      if (jpg) await W.add(`page-${String(p.no).split('-').map(x => x.padStart(3, '0')).join('-')}.jpg`, blob);
      else {
        const s = marks ? 8 : 0, x0 = s + bl, y0 = s + bl, x1 = s + w - bl, y1 = s + h - bl, K = []; if (marks) { [x0, x1].forEach(x => K.push([x, 0, x, 6], [x, h + 2 * s - 6, x, h + 2 * s])); [y0, y1].forEach(y => K.push([0, y, 6, y], [w + 2 * s - 6, y, w + 2 * s, y])); if (p.fold) { const x = (x0 + x1) / 2; K.push([x, 0, x, 4], [x, h + 2 * s - 4, x, h + 2 * s]); } }
        await W.page({ w: w + 2 * s, h: h + 2 * s, trim: [x0, y0, x1 - x0, y1 - y0], bleed: [s, s, w, h], img: [s, s, w, h], blob, pw, ph, marks: K });
      }
    }
    await W.end(doc.title); await sink.close(); $('#dexp').close(); toast(`Export terminé : ${sink.name} (${fr(sink.size / 1048576)} Mo).`, 8000);
  } catch (e) { if (sink) await sink.abort(); toast(e.name === 'AbortError' ? 'Export arrêté.' : `Export impossible : ${e.message}`, 8000); }
  finally { busy = false; HI.forEach(v => v.close()); HI.clear(); $('#xprog').hidden = true; $('#xno').textContent = 'Fermer'; xinfo(); }
};

/* ================= Démarrage ================= */
(async () => {
  tab('photos'); readDesk(); setView('snap', view.snap); resize();
  let d = null, L = [], h = null; try { const j = await DB.get('kv', 'doc'); if (j) { d = JSON.parse(j); L = await DB.all('assets'); h = await DB.get('kv', 'handle') || null; } } catch (e) { noDb(); }
  await start(d || newDoc(), L, h, !!(d && d.dirty)); if (!d) setup(true);
})();
