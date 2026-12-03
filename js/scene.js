// 3D-сцена: рендерер, камера, свет, управление камерой.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const canvas = document.getElementById('c');

export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.xr.enabled = true;

export const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

export const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 200);
export const controls = new OrbitControls(camera, canvas);
Object.assign(controls, {
  enableDamping: true,
  enablePan: false,
  minDistance: 6,
  maxDistance: 34,
  maxPolarAngle: 1.32,
  autoRotateSpeed: 0.6,
});

// boardRoot двигается в AR, side поворачивается к игроку
export const boardRoot = new THREE.Group();
scene.add(boardRoot);
export const side = new THREE.Group();
boardRoot.add(side);

scene.add(new THREE.HemisphereLight(0xfff1dc, 0x2a2620, 0.9));
const sun = new THREE.DirectionalLight(0xffe2b8, 2.0);
sun.position.set(4, 10, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
const sunTarget = new THREE.Object3D();
boardRoot.add(sun, sunTarget);
sun.target = sunTarget;

// невидимая плоскость, на которую падает тень доски (важно в AR)
const catcher = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
  new THREE.ShadowMaterial({ opacity: 0.32 }),
);
catcher.position.y = -0.225;
catcher.receiveShadow = true;
boardRoot.add(catcher);

export function setScale(s) {
  boardRoot.scale.setScalar(s);
  const c = sun.shadow.camera;
  c.left = c.bottom = -7 * s;
  c.right = c.top = 7 * s;
  c.near = 0.5 * s;
  c.far = 30 * s;
  c.updateProjectionMatrix();
}
setScale(1);

export function resize() {
  if (renderer.xr.isPresenting) return;
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

export function resetView() {
  resize();
  const a = camera.aspect;
  const d = a < 1 ? 10.4 / Math.pow(a, 0.9) : 11.5;
  camera.position.set(0, d * 0.8, d * 0.6);
  controls.target.set(0, -0.4, 0.4);
  controls.update();
}
addEventListener('resize', resize);

// плавный поворот доски к нужному игроку
let targetRot = 0;
export function setRotation(rad, instant) {
  targetRot = rad;
  if (instant) side.rotation.y = rad;
}
export function stepView() {
  const d = targetRot - side.rotation.y;
  side.rotation.y = Math.abs(d) > 1e-3 ? side.rotation.y + d * 0.12 : targetRot;
}
