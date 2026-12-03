// Дополненная реальность (WebXR): поиск стола, установка доски, ходы касанием.
import * as THREE from 'three';
import { renderer, scene, boardRoot, controls, setScale, resetView } from './scene.js';
import { ray, pick } from './input.js';
import { S } from './state.js';

let session = null, hitSrc = null, placed = false, cb = {};

const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x81b64c }),
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

const controller = renderer.xr.getController(0);
scene.add(controller);
const tmpM = new THREE.Matrix4();

export const isAR = () => !!session;
export const isPlaced = () => placed;

export function initAR(callbacks) {
  cb = callbacks;
  controller.addEventListener('select', () => {
    if (!placed) {
      if (!reticle.visible) return;
      const p = new THREE.Vector3().setFromMatrixPosition(reticle.matrix);
      const cp = new THREE.Vector3().setFromMatrixPosition(renderer.xr.getCamera().matrixWorld);
      boardRoot.position.copy(p);
      boardRoot.rotation.set(0, Math.atan2(cp.x - p.x, cp.z - p.z), 0); // доска лицом к игроку
      boardRoot.visible = true;
      placed = true;
      reticle.visible = false;
      cb.onChange();
      cb.toast('Доска на месте. Касайтесь фигур, чтобы ходить');
      return;
    }
    tmpM.identity().extractRotation(controller.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
    const sq = pick();
    if (sq) cb.onSquare(sq);
  });
  // касания по кнопкам интерфейса не должны ставить доску или делать ход
  document.getElementById('ui').addEventListener('beforexrselect', e => {
    if (e.target.closest('button, .plate, #hist, #status, .box:not(#arHelp)')) e.preventDefault();
  });
}

export async function arSupported() {
  try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch { return false; }
}

export async function startAR() {
  if (!(await arSupported())) return cb.onUnsupported();
  let s;
  try {
    s = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: document.getElementById('ui') },
    });
  } catch (e) {
    cb.toast('Не удалось запустить AR: ' + (e.message || e));
    return;
  }
  renderer.xr.setReferenceSpaceType('local');
  await renderer.xr.setSession(s);
  session = s;
  placed = false;
  boardRoot.visible = false;
  setScale(S.arScale);
  controls.enabled = false;
  document.body.classList.add('in-ar');
  cb.onChange();
  const viewer = await s.requestReferenceSpace('viewer');
  hitSrc = await s.requestHitTestSource({ space: viewer });
  s.addEventListener('end', () => {
    session = null; hitSrc = null; placed = false;
    reticle.visible = false;
    controls.enabled = true;
    boardRoot.position.set(0, 0, 0);
    boardRoot.rotation.set(0, 0, 0);
    boardRoot.visible = true;
    setScale(1);
    document.body.classList.remove('in-ar', 'placing');
    resetView();
    cb.onChange();
  });
}

export function endAR() { if (session) session.end(); }

export function replaceBoard() {
  placed = false;
  boardRoot.visible = false;
  cb.onChange();
}

export function rescale(k) {
  S.arScale = Math.min(0.12, Math.max(0.025, S.arScale * k));
  setScale(S.arScale);
  cb.toast(`Доска ${Math.round(S.arScale * 8 * 100)} см`);
}

// вызывается каждый кадр: ищем поверхность под центром экрана
export function arFrame(frame) {
  if (!frame || !hitSrc || placed) return;
  const res = frame.getHitTestResults(hitSrc);
  if (res.length) {
    const pose = res[0].getPose(renderer.xr.getReferenceSpace());
    reticle.visible = !!pose;
    if (pose) reticle.matrix.fromArray(pose.transform.matrix);
  } else reticle.visible = false;
}
