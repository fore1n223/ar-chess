// Доска: клетки, рамка с координатами, подсветка ходов.
import * as THREE from 'three';
import { FILES } from './config.js';
import { side } from './scene.js';

export const sqPos = sq => [FILES.indexOf(sq[0]) - 3.5, 3.5 - (+sq[1] - 1)];

const mLight = new THREE.MeshStandardMaterial({ color: 0xe8cfa0, roughness: 0.55 });
const mDark = new THREE.MeshStandardMaterial({ color: 0x8c5a33, roughness: 0.5 });
const mFrame = new THREE.MeshStandardMaterial({ color: 0x3a2314, roughness: 0.4 });

// клетки
export const squares = [];
const sqGeo = new THREE.BoxGeometry(1, 0.12, 1);
for (let r = 0; r < 8; r++) {
  for (let f = 0; f < 8; f++) {
    const sq = FILES[f] + (r + 1);
    const [x, z] = sqPos(sq);
    const m = new THREE.Mesh(sqGeo, (f + r) % 2 ? mLight : mDark);
    m.position.set(x, -0.06, z);
    m.receiveShadow = true;
    m.userData.sq = sq;
    side.add(m);
    squares.push(m);
  }
}

// рамка
const frame = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.2, 9.1), mFrame);
frame.position.y = -0.12;
frame.castShadow = frame.receiveShadow = true;
side.add(frame);

// координаты a-h и 1-8 рисуем на canvas и кладём текстурой на рамку
const labelCanvas = document.createElement('canvas');
labelCanvas.width = labelCanvas.height = 1024;
const labelTex = new THREE.CanvasTexture(labelCanvas);
labelTex.colorSpace = THREE.SRGBColorSpace;
const labels = new THREE.Mesh(
  new THREE.PlaneGeometry(9.1, 9.1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }),
);
labels.position.y = -0.018;
side.add(labels);

function drawLabels(color) {
  const g = labelCanvas.getContext('2d');
  const u = 1024 / 9.1, off = 0.55 * u;
  g.clearRect(0, 0, 1024, 1024);
  g.fillStyle = color;
  g.font = 'bold 34px Rubik, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    const p = off + (i + 0.5) * u;
    g.fillText(FILES[i], p, 1024 - off / 2);
    g.fillText(String(8 - i), off / 2, p);
    g.save(); g.translate(p, off / 2); g.rotate(Math.PI); g.fillText(FILES[i], 0, 0); g.restore();
    g.save(); g.translate(1024 - off / 2, p); g.rotate(Math.PI); g.fillText(String(8 - i), 0, 0); g.restore();
  }
  labelTex.needsUpdate = true;
}

export function applyBoardTheme(t) {
  mLight.color.setHex(t.light);
  mDark.color.setHex(t.dark);
  mFrame.color.setHex(t.frame);
  drawLabels(t.label);
}

// подсветка: квадрат на клетке, точка (тихий ход) и кольцо (взятие)
const hlGeo = new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2);
const dotGeo = new THREE.CircleGeometry(0.15, 28).rotateX(-Math.PI / 2);
const ringGeo = new THREE.RingGeometry(0.36, 0.46, 36).rotateX(-Math.PI / 2);
const mDot = new THREE.MeshBasicMaterial({ color: 0x81b64c, transparent: true, opacity: 0.9, depthWrite: false });
const HL = {};
for (const s of squares) {
  const sq = s.userData.sq, [x, z] = sqPos(sq);
  const h = new THREE.Mesh(hlGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }));
  const d = new THREE.Mesh(dotGeo, mDot);
  const rg = new THREE.Mesh(ringGeo, mDot);
  h.position.set(x, 0.003, z);
  d.position.set(x, 0.006, z);
  rg.position.set(x, 0.006, z);
  h.visible = d.visible = rg.visible = false;
  side.add(h, d, rg);
  HL[sq] = { h, d, rg };
}

const HLC = { last: 0xd8c35a, sel: 0x81b64c, check: 0xe0483e, hint: 0x48a8d5 };

// o: { sel, selMoves, hint, dots }
export function paint(g, o) {
  for (const sq in HL) { const x = HL[sq]; x.h.visible = x.d.visible = x.rg.visible = false; }
  const mark = (sq, c, op) => { const h = HL[sq].h; h.material.color.setHex(c); h.material.opacity = op; h.visible = true; };
  const hist = g.history({ verbose: true }), last = hist[hist.length - 1];
  if (last) { mark(last.from, HLC.last, 0.35); mark(last.to, HLC.last, 0.45); }
  if (g.inCheck()) {
    for (const row of g.board()) for (const c of row) {
      if (c && c.type === 'k' && c.color === g.turn()) mark(c.square, HLC.check, 0.6);
    }
  }
  if (o.hint) { mark(o.hint.from, HLC.hint, 0.55); mark(o.hint.to, HLC.hint, 0.7); }
  if (o.sel) {
    mark(o.sel, HLC.sel, 0.6);
    if (o.dots) for (const m of o.selMoves) (m.captured ? HL[m.to].rg : HL[m.to].d).visible = true;
  }
}

export function pulseHint(hint, t) {
  if (hint) HL[hint.to].h.material.opacity = 0.45 + 0.3 * Math.sin(t / 220);
}
