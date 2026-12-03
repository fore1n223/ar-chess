// 3D-фигуры: геометрия строится из кода (тела вращения), анимация ходов.
import * as THREE from 'three';
import { side } from './scene.js';
import { sqPos } from './board.js';

const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 40);
// дуга для круглых верхушек
const arc = (cy, rx, ry, a0, n = 10) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + (90 - a0) * i / n) * Math.PI / 180;
  return [Math.max(0, rx * Math.cos(a)), cy + ry * Math.sin(a)];
});
const BASE = [[0, 0], [.36, 0], [.37, .04], [.35, .08], [.3, .1], [.3, .13], [.25, .16]];

const GEO = {
  p: lathe([...BASE, [.17, .22], [.13, .4], [.21, .44], [.21, .47], [.12, .5], ...arc(.62, .15, .15, -55)]),
  r: lathe([...BASE, [.24, .2], [.2, .62], [.27, .66], [.29, .7], [.29, .88], [.2, .88], [.2, .8], [0, .8]]),
  b: lathe([...BASE, [.2, .22], [.13, .56], [.22, .6], [.22, .63], [.12, .66], ...arc(.84, .17, .2, -60)]),
  q: lathe([...BASE, [.22, .22], [.14, .7], [.26, .75], [.26, .78], [.15, .82], [.17, .9], [.26, 1.04], [.22, 1.06], [.15, 1.02], [0, 1.02]]),
  k: lathe([...BASE, [.23, .22], [.15, .78], [.27, .83], [.27, .86], [.16, .9], [.18, .98], [.25, 1.12], [.21, 1.15], [0, 1.15]]),
  n: lathe([...BASE, [.27, .2], [.26, .28], [0, .28]]),
};

// голова коня — выдавленный силуэт
const horse = (() => {
  const s = new THREE.Shape();
  s.moveTo(-.22, 0); s.lineTo(.2, 0); s.quadraticCurveTo(.1, .18, .2, .3); s.lineTo(.34, .4);
  s.quadraticCurveTo(.39, .46, .33, .51); s.lineTo(.12, .6); s.lineTo(.08, .73); s.lineTo(.01, .64);
  s.quadraticCurveTo(-.18, .62, -.24, .36); s.quadraticCurveTo(-.27, .15, -.22, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: .18, bevelEnabled: true, bevelThickness: .04, bevelSize: .03, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, .26, -.09);
  return g;
})();
const sphere = new THREE.SphereGeometry(1, 20, 14);
const box = new THREE.BoxGeometry(1, 1, 1);

const MAT = {
  w: new THREE.MeshStandardMaterial({ color: 0xf1e7d0, roughness: 0.38 }),
  b: new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.3 }),
};
export function applyPieceTheme(t) {
  MAT.w.color.setHex(t.white);
  MAT.b.color.setHex(t.black);
}

function makePiece(type, color) {
  const g = new THREE.Group(), mat = MAT[color];
  const add = (geo, x = 0, y = 0, z = 0, s = 1, sy = s, sz = s) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(s, sy, sz);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(GEO[type]);
  if (type === 'n') { add(horse); g.rotation.y = color === 'w' ? Math.PI * 0.85 : -Math.PI * 0.15; }
  if (type === 'b') add(sphere, 0, 1.08, 0, .05);
  if (type === 'q') {
    add(sphere, 0, 1.1, 0, .07);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; add(sphere, Math.cos(a) * .23, 1.06, Math.sin(a) * .23, .035); }
  }
  if (type === 'k') { add(box, 0, 1.28, 0, .07, .28, .07); add(box, 0, 1.31, 0, .22, .07, .07); }
  if (type === 'r') {
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const m = add(box, Math.cos(a) * .245, .92, Math.sin(a) * .245, .12, .08, .1);
      m.rotation.y = -a;
    }
  }
  g.userData = { type, color, sq: null };
  return g;
}

export const pieces = {};
export const piecesGroup = new THREE.Group();
side.add(piecesGroup);

let source = null;
export const setSource = f => { source = f; };

function placeAt(mesh, sq) {
  const [x, z] = sqPos(sq);
  mesh.position.set(x, 0, z);
  mesh.userData.sq = sq;
}

// Привести фигуры на доске в соответствие с позицией g
export function syncPieces(g = source()) {
  finishAnims();
  const want = {};
  for (const row of g.board()) for (const c of row) if (c) want[c.square] = c;
  for (const sq of Object.keys(pieces)) {
    const m = pieces[sq], w = want[sq];
    if (!w || w.type !== m.userData.type || w.color !== m.userData.color) { piecesGroup.remove(m); delete pieces[sq]; }
  }
  for (const sq in want) {
    if (!pieces[sq]) {
      const m = makePiece(want[sq].type, want[sq].color);
      placeAt(m, sq);
      piecesGroup.add(m);
      pieces[sq] = m;
    }
  }
}

// ---- анимация ----
let anims = [];
let syncTimer = 0;

function tween(mesh, toSq, dur, lift) {
  const [x, z] = sqPos(toSq);
  anims.push({ mesh, from: mesh.position.clone(), to: new THREE.Vector3(x, 0, z), t0: performance.now(), dur, lift });
  mesh.userData.sq = toSq;
}

export function stepAnims(now) {
  anims = anims.filter(a => {
    const k = Math.max(0, Math.min(1, (now - a.t0) / a.dur));
    const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    a.mesh.position.lerpVectors(a.from, a.to, e);
    a.mesh.position.y += Math.sin(Math.PI * k) * a.lift;
    if (a.sink) a.mesh.position.y = -k * 1.4;
    if (k >= 1) { if (a.done) a.done(); return false; }
    return true;
  });
}

export function finishAnims() {
  const list = anims;
  anims = [];
  for (const a of list) { a.mesh.position.copy(a.to); if (a.done) a.done(); }
}

export function animateMove(m) {
  finishAnims();
  const mesh = pieces[m.from];
  if (!mesh) return syncPieces();
  const capSq = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to;
  if (m.captured && pieces[capSq]) {
    const cm = pieces[capSq];
    delete pieces[capSq];
    anims.push({ mesh: cm, from: cm.position.clone(), to: cm.position.clone(), t0: performance.now() + 200, dur: 350, lift: 0, sink: true, done: () => piecesGroup.remove(cm) });
  }
  delete pieces[m.from];
  pieces[m.to] = mesh;
  tween(mesh, m.to, 420, m.piece === 'n' ? 0.9 : 0.35);
  if (m.flags.includes('k') || m.flags.includes('q')) {
    const rank = m.from[1];
    const rf = (m.flags.includes('k') ? 'h' : 'a') + rank;
    const rt = (m.flags.includes('k') ? 'f' : 'd') + rank;
    const rm = pieces[rf];
    if (rm) { delete pieces[rf]; pieces[rt] = rm; tween(rm, rt, 420, 0.5); }
  }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncPieces(), 470); // превращение пешки и т. п.
}
