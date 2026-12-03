// Разбор партии: перемотка ходов, график оценки движка, поиск ошибок и зевков.
import { S, G, replay } from './state.js';
import { ruSan } from './config.js';
import { syncPieces, animateMove, finishAnims } from './pieces.js';
import * as engine from './engine/client.js';
import { repaint, orient, pauseClock, requestEval, changed } from './game.js';
import { hud } from './hud.js';
import { hideMenu, showMenu } from './menu.js';
import { closeDialogs } from './ui/dialogs.js';
import { $, el } from './ui/dom.js';
import { Chess } from 'chess.js';

const W = 300, H = 64, CAP = 1000;
const clamp = s => Math.max(-CAP, Math.min(CAP, s));
const MARKS = [
  { min: 300, sym: '??', cls: 'q2', name: 'зевок' },
  { min: 150, sym: '?', cls: 'q1', name: 'ошибка' },
  { min: 70, sym: '?!', cls: 'q0', name: 'неточность' },
];

// meta: { mode, my, level } — чтобы подписать игроков
export function openReview(moves, meta) {
  const g = replay(moves);
  if (!g) return;
  finishAnims();
  const sans = g.history();
  S.review = { moves, sans, idx: moves.length, g, evals: new Array(moves.length + 1).fill(null), meta, done: false };
  S.sel = null; S.selMoves = [];
  hideMenu();
  pauseClock(true);
  closeDialogs();
  $('#review').hidden = false;
  orient(true);
  syncPieces(g);
  repaint();
  hud();
  render();
  analyse(S.review);
}

export function closeReview() {
  const r = S.review;
  if (!r) return;
  if (!r.done) engine.reset(); // остановить недосчитанный анализ
  S.review = null;
  $('#review').hidden = true;
  finishAnims();
  orient(true);
  syncPieces(G.game);
  pauseClock(false);
  if (S.mode) { changed(true); requestEval(); } else { repaint(); hud(); showMenu('stats'); }
}

function analyse(r) {
  const c = new Chess();
  const fens = [c.fen()];
  for (const u of r.moves) { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); fens.push(c.fen()); }
  engine.analyse(fens, p => {
    if (S.review !== r) return;
    r.evals[p.i] = p.score;
    if (p.i % 4 === 0 || p.i === fens.length - 1) render();
  }).then(() => {
    if (S.review !== r) return;
    r.done = true;
    render();
    hud();
  }).catch(() => {});
}

function judge(r, i) {
  const a = r.evals[i], b = r.evals[i + 1];
  if (a == null || b == null) return null;
  const drop = (clamp(a) - clamp(b)) * (i % 2 === 0 ? 1 : -1); // потеря для того, кто ходил
  return MARKS.find(m => drop >= m.min) || null;
}

export function goTo(i) {
  const r = S.review;
  if (!r) return;
  i = Math.max(0, Math.min(r.moves.length, i));
  if (i === r.idx) return;
  if (i === r.idx + 1) {
    const u = r.moves[r.idx];
    const mv = r.g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    r.idx = i;
    animateMove(mv);
  } else {
    r.g = replay(r.moves.slice(0, i));
    r.idx = i;
    syncPieces(r.g);
  }
  repaint();
  hud();
  render();
}

function render() {
  const r = S.review;
  if (!r) return;
  drawGraph(r);
  const info = $('#revInfo');
  info.textContent = '';
  if (r.idx === 0) info.append(el('span', '', 'Начальная позиция'));
  else {
    const i = r.idx - 1;
    const num = Math.floor(i / 2) + 1 + (i % 2 ? '…' : '.');
    info.append(el('b', '', `${num} ${ruSan(r.sans[i])}`));
    const j = judge(r, i);
    if (j) info.append(el('span', 'mk ' + j.cls, `${j.sym} ${j.name}`));
  }
  const e = r.evals[r.idx];
  if (e != null) info.append(el('small', '', Math.abs(e) > 90000 ? 'мат' : `оценка ${(e > 0 ? '+' : '') + (e / 100).toFixed(1)}`));
  if (r.done) {
    const cnt = { w: [0, 0], b: [0, 0] };
    for (let i = 0; i < r.moves.length; i++) {
      const j = judge(r, i);
      if (j && j.cls === 'q2') cnt[i % 2 ? 'b' : 'w'][0]++;
      else if (j && j.cls === 'q1') cnt[i % 2 ? 'b' : 'w'][1]++;
    }
    info.append(el('small', '', `зевки/ошибки: белые ${cnt.w[0]}/${cnt.w[1]}, чёрные ${cnt.b[0]}/${cnt.b[1]}`));
  } else info.append(el('small', '', 'анализ…'));
  $('#rvPrev').disabled = $('#rvFirst').disabled = r.idx === 0;
  $('#rvNext').disabled = $('#rvLast').disabled = r.idx === r.moves.length;
}

function drawGraph(r) {
  const n = Math.max(1, r.moves.length);
  const x = i => (i / n) * W;
  const y = s => H / 2 - (clamp(s) / CAP) * (H / 2 - 2);
  let pts = '', last = 0;
  for (let i = 0; i <= r.moves.length; i++) {
    const s = r.evals[i] ?? last;
    last = s;
    pts += `${x(i).toFixed(1)},${y(s).toFixed(1)} `;
  }
  let dots = '';
  for (let i = 0; i < r.moves.length; i++) {
    const j = judge(r, i);
    if (j && j.cls !== 'q0') dots += `<circle cx="${x(i + 1).toFixed(1)}" cy="${y(r.evals[i + 1]).toFixed(1)}" r="2.6" fill="${j.cls === 'q2' ? '#d9503b' : '#e8873f'}"/>`;
  }
  $('#graph').innerHTML =
    `<rect width="${W}" height="${H}" fill="#3a3734"/>` +
    `<polygon points="0,${H} ${pts}${W},${H}" fill="#efe9dc"/>` +
    `<line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#81b64c" stroke-width=".6" opacity=".6"/>` +
    `<line x1="${x(r.idx)}" x2="${x(r.idx)}" y1="0" y2="${H}" stroke="#e8b23f" stroke-width="1.5"/>` + dots;
}

export function initReview() {
  $('#rvFirst').onclick = () => goTo(0);
  $('#rvPrev').onclick = () => goTo(S.review.idx - 1);
  $('#rvNext').onclick = () => goTo(S.review.idx + 1);
  $('#rvLast').onclick = () => goTo(S.review.moves.length);
  $('#rvClose').onclick = closeReview;
  $('#graph').addEventListener('click', e => {
    if (!S.review) return;
    const b = e.currentTarget.getBoundingClientRect();
    goTo(Math.round((e.clientX - b.left) / b.width * S.review.moves.length));
  });
  addEventListener('keydown', e => {
    if (!S.review) return;
    if (e.key === 'ArrowLeft') goTo(S.review.idx - 1);
    else if (e.key === 'ArrowRight') goTo(S.review.idx + 1);
    else if (e.key === 'Home') goTo(0);
    else if (e.key === 'End') goTo(S.review.moves.length);
    else if (e.key === 'Escape') closeReview();
  });
}
