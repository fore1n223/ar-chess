// Касания и клики по доске: луч из камеры ищет клетку или фигуру.
import * as THREE from 'three';
import { canvas, camera, renderer } from './scene.js';
import { squares } from './board.js';
import { piecesGroup } from './pieces.js';

export const ray = new THREE.Raycaster();

export function pick() {
  const hits = ray.intersectObjects([piecesGroup, ...squares], true);
  for (const h of hits) {
    let o = h.object;
    while (o && !o.userData.sq) o = o.parent;
    if (o && o.userData.sq) return o.userData.sq;
  }
  return null;
}

export function initPointer(onSquare, onMiss) {
  let down = null;
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => {
    if (!down || renderer.xr.isPresenting) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 8) return; // это был поворот камеры, а не касание
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
    const sq = pick();
    if (sq) onSquare(sq); else onMiss();
  });
}
