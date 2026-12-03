// Шахматный движок. Работает в отдельном потоке (Web Worker), чтобы интерфейс не зависал.
// Алгоритм: негамакс с альфа-бета отсечением, итеративное углубление с лимитом времени,
// форсированный перебор взятий (quiescence), сортировка ходов MVV-LVA,
// оценка = материал + таблицы позиций фигур (piece-square tables).
import { Chess } from 'https://cdn.jsdelivr.net/npm/chess.js@1.4.0/dist/esm/chess.js';

const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100000;
const INF = 1e9;

// Таблицы для белых; индекс 0 = a8, 63 = h1. Для чёрных доска зеркалится.
const PST = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20],
  k: [ // король в миттельшпиле: прячется
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20],
  ke: [ // король в эндшпиле: идёт в центр
    -50, -40, -30, -20, -20, -30, -40, -50,
    -30, -20, -10, 0, 0, -10, -20, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30,
    -50, -30, -30, -30, -30, -30, -30, -50],
};

// Оценка с точки зрения стороны, которая ходит
function evaluate(g) {
  const b = g.board();
  let score = 0, npm = 0, wk = -1, bk = -1, wb = 0, bb = 0;
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const c = b[i][j];
      if (!c) continue;
      const idx = c.color === 'w' ? i * 8 + j : (7 - i) * 8 + j;
      if (c.type === 'k') { if (c.color === 'w') wk = idx; else bk = idx; continue; }
      if (c.type !== 'p') npm += VAL[c.type];
      if (c.type === 'b') { if (c.color === 'w') wb++; else bb++; }
      const v = VAL[c.type] + PST[c.type][idx];
      score += c.color === 'w' ? v : -v;
    }
  }
  const kt = npm <= 2600 ? PST.ke : PST.k;
  if (wk >= 0) score += kt[wk];
  if (bk >= 0) score -= kt[bk];
  if (wb >= 2) score += 30; // пара слонов
  if (bb >= 2) score -= 30;
  return g.turn() === 'w' ? score : -score;
}

const STOP = { stop: true };
let nodes = 0, deadline = Infinity;
function tick() {
  if ((++nodes & 255) === 0 && performance.now() > deadline) throw STOP;
}

const prio = m => (m.captured ? 10000 + VAL[m.captured] * 10 - VAL[m.piece] : 0) + (m.promotion ? 9000 : 0);
function order(ms, first) {
  ms.sort((a, b) => prio(b) - prio(a));
  if (first) {
    const i = ms.findIndex(m => m.from === first.from && m.to === first.to && m.promotion === first.promotion);
    if (i > 0) ms.unshift(ms.splice(i, 1)[0]);
  }
  return ms;
}
const play = (g, m) => g.move({ from: m.from, to: m.to, promotion: m.promotion });

// Перебор только взятий, чтобы не останавливаться посреди размена
function quiesce(g, alpha, beta, qd) {
  tick();
  const stand = evaluate(g);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (qd === 0) return alpha;
  const ms = order(g.moves({ verbose: true }).filter(m => m.captured || m.promotion));
  for (const m of ms) {
    play(g, m);
    const sc = -quiesce(g, -beta, -alpha, qd - 1);
    g.undo();
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}

function search(g, depth, alpha, beta, ply) {
  tick();
  if (depth <= 0) return quiesce(g, alpha, beta, 4);
  const ms = g.moves({ verbose: true });
  if (!ms.length) return g.inCheck() ? -MATE + ply : 0;
  if (g.isInsufficientMaterial()) return 0;
  order(ms);
  let best = -INF;
  for (const m of ms) {
    play(g, m);
    const sc = -search(g, depth - 1, -beta, -alpha, ply + 1);
    g.undo();
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break; // отсечение
  }
  return best;
}

// Итеративное углубление: считаем на 1, 2, 3... хода, пока не кончится время
function think(fen, maxDepth, time, noise) {
  const g = new Chess(fen);
  const root = g.moves({ verbose: true });
  if (!root.length) return { move: null, san: null, score: g.inCheck() ? -MATE : 0, depth: 0 };
  nodes = 0;
  const t0 = performance.now();
  let best = root[0], bestScore = 0, reached = 0, prev = null;
  for (let d = 1; d <= maxDepth; d++) {
    deadline = d === 1 ? Infinity : t0 + time; // первую глубину досчитываем всегда
    try {
      order(root, prev);
      let bm = null, bs = -INF;
      for (const m of root) {
        play(g, m);
        // окно (bs - noise) оставляет ходы «почти не хуже лучшего» для случайного выбора
        const sc = -search(g, d - 1, -INF, -(bs - noise), 1);
        g.undo();
        const r = sc + Math.random() * noise;
        if (r > bs) { bs = r; bm = m; }
      }
      best = bm; bestScore = bs; reached = d; prev = bm;
      if (Math.abs(bs) > MATE - 1000) break; // найден мат
      if (performance.now() - t0 > time * 0.6) break; // следующая глубина не успеет
    } catch (e) {
      if (e !== STOP) throw e;
      break;
    }
  }
  return { move: { from: best.from, to: best.to, promotion: best.promotion }, san: best.san, score: Math.round(bestScore), depth: reached, nodes };
}

const whitePov = (fen, s) => (fen.split(' ')[1] === 'w' ? s : -s);

self.onmessage = e => {
  const d = e.data;
  try {
    if (d.type === 'best' || d.type === 'eval') {
      const r = think(d.fen, d.depth, d.time, d.noise || 0);
      self.postMessage({ id: d.id, ...r, score: whitePov(d.fen, r.score) });
    } else if (d.type === 'analyse') {
      d.fens.forEach((fen, i) => {
        const r = think(fen, d.depth, d.time, 0);
        self.postMessage({ id: d.id, progress: true, i, score: whitePov(fen, r.score) });
      });
      self.postMessage({ id: d.id, done: true });
    }
  } catch (err) {
    self.postMessage({ id: d.id, error: String(err && err.message || err) });
  }
};
