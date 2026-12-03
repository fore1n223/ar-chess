// Обёртка над движком в Web Worker: запросы возвращают Promise.
let worker = null;
let seq = 0;
const pending = new Map();

function spawn() {
  worker = new Worker(new URL('./engine.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = e => {
    const d = e.data, p = pending.get(d.id);
    if (!p) return;
    if (d.progress) { if (p.onProgress) p.onProgress(d); return; }
    pending.delete(d.id);
    if (d.error) p.reject(new Error(d.error)); else p.resolve(d);
  };
  worker.onerror = e => {
    e.preventDefault();
    for (const p of pending.values()) p.reject(new Error('engine'));
    pending.clear();
    worker.terminate();
    worker = null;
  };
}

function ask(msg, onProgress) {
  if (!worker) spawn();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...msg, id });
  });
}

// Прервать все расчёты (например, при начале новой партии)
export function reset() {
  if (worker) { worker.terminate(); worker = null; }
  for (const p of pending.values()) p.reject(new Error('reset'));
  pending.clear();
}

export const busy = () => pending.size > 0;

export const best = (fen, o) => ask({ type: 'best', fen, depth: o.depth, time: o.time, noise: o.noise || 0 });
export const evaluate = fen => ask({ type: 'eval', fen, depth: 4, time: 500, noise: 0 });
export const analyse = (fens, onProgress) => ask({ type: 'analyse', fens, depth: 3, time: 250 }, onProgress);
