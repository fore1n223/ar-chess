// Шахматные часы. Время хранится в миллисекундах; идут часы той стороны, чья очередь ходить.
import { TIME_CONTROLS } from './config.js';

const C = { on: false, inc: 0, w: 0, b: 0, run: null, t0: 0, paused: null };
const now = () => performance.now();
const okCk = ck => !!ck && Number.isFinite(ck.w) && Number.isFinite(ck.b);

export const tcById = id => TIME_CONTROLS.find(t => t.id === id) || TIME_CONTROLS[0];

// Часы запускаются после первого хода белых
export function init(tcId, ck, turn, plies) {
  const t = tcById(tcId);
  C.on = t.base > 0;
  C.inc = t.inc;
  C.paused = null;
  C.w = okCk(ck) ? ck.w : t.base;
  C.b = okCk(ck) ? ck.b : t.base;
  C.run = C.on && plies > 0 ? turn : null;
  C.t0 = now();
}

export const enabled = () => C.on;
export const running = () => C.run;

export function left(c) {
  if (!C.on) return null;
  return c === C.run ? C[c] - (now() - C.t0) : C[c];
}

export function onMove(color) {
  if (!C.on) return;
  const t = now();
  if (C.run === color) C[color] -= t - C.t0;
  C[color] += C.inc;
  C.run = color === 'w' ? 'b' : 'w';
  C.t0 = t;
  C.paused = null;
}

export function stop() {
  if (C.run) { C[C.run] -= now() - C.t0; C.run = null; }
  C.paused = null;
}

export function pause() {
  if (C.run) { C[C.run] -= now() - C.t0; C.paused = C.run; C.run = null; }
}

export function resume() {
  if (C.paused) { C.run = C.paused; C.paused = null; C.t0 = now(); }
}

export function snapshot() {
  return C.on ? { w: Math.round(left('w')), b: Math.round(left('b')) } : null;
}

// Время, пришедшее от соперника по сети
export function fromState(ck, turn, plies, ended) {
  if (!C.on || !okCk(ck)) return;
  C.w = ck.w;
  C.b = ck.b;
  C.run = ended || !plies ? null : turn;
  C.t0 = now();
  C.paused = null;
}

export function flagged() {
  return C.run && left(C.run) <= 0 ? C.run : null;
}

export function fmt(ms) {
  if (ms == null) return '';
  if (ms < 0) ms = 0;
  if (ms < 10000) return (Math.floor(ms / 100) / 10).toFixed(1);
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
