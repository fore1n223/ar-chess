// Отрисовка интерфейса поверх доски: плашки игроков, часы, статус, история, кнопки.
import { S, G, shown, over, other, bottomColor } from './state.js';
import { LEVELS, GLYPH, VAL, ruSan } from './config.js';
import { settings } from './store.js';
import * as clock from './clock.js';
import { net } from './net.js';
import { isAR, isPlaced } from './ar.js';
import { outcome } from './game.js';
import { invite } from './online.js';
import { $, el } from './ui/dom.js';

const plates = { top: $('#plateTop'), bot: $('#plateBot') };
const ORDER = 'qrbnp';

function nameOf(c) {
  const M = S.review ? S.review.meta : S;
  if (M.mode === 'bot') return c === M.my ? 'Вы' : `Компьютер · ${LEVELS[M.level - 1].name}`;
  if (M.mode === 'online' && (M.my === 'w' || M.my === 'b')) return c === M.my ? 'Вы' : 'Соперник';
  return c === 'w' ? 'Белые' : 'Чёрные';
}

function capturedBy(g) {
  const lost = { w: [], b: [] };
  for (const m of g.history({ verbose: true })) if (m.captured) lost[other(m.color)].push(m.captured);
  return lost;
}

function fillPlate(p, c, lost, active) {
  p.dataset.color = c;
  const pc = p.querySelector('.pc');
  pc.className = 'pc ' + c;
  pc.textContent = GLYPH.b.k;
  const nm = p.querySelector('.pname');
  nm.textContent = nameOf(c);
  if (!S.review && S.mode === 'online' && (S.my === 'w' || S.my === 'b') && c !== S.my) nm.prepend(el('i', 'dot' + (S.opp ? ' on' : '')));
  const taken = lost[other(c)].slice().sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const sum = a => a.reduce((s, t) => s + VAL[t], 0);
  const diff = Math.round((sum(lost[other(c)]) - sum(lost[c])) / 100);
  const caps = p.querySelector('.pcaps');
  caps.textContent = taken.map(t => GLYPH[other(c)][t]).join('');
  if (diff > 0) caps.append(el('em', '', '+' + diff));
  p.classList.toggle('active', active);
}

export function hud() {
  const g = shown();
  const bc = bottomColor(), tc = other(bc);
  const lost = capturedBy(g);
  const live = !S.review && !over() && !!S.mode;
  const turn = G.game.turn();
  fillPlate(plates.bot, bc, lost, live && turn === bc);
  fillPlate(plates.top, tc, lost, live && turn === tc);
  clocks();
  status();
  history(g);
  buttons();
  evalBar();
  document.body.classList.toggle('placing', isAR() && !isPlaced());
  document.body.classList.toggle('has-game', !!S.mode);
}

export function clocks() {
  const on = clock.enabled() && !!S.mode && !S.review;
  for (const p of [plates.top, plates.bot]) {
    const ck = p.querySelector('.clock');
    ck.hidden = !on;
    if (!on) continue;
    const ms = clock.left(p.dataset.color);
    const txt = clock.fmt(ms);
    if (ck.textContent !== txt) ck.textContent = txt;
    ck.classList.toggle('low', ms < 20000);
  }
}

function status() {
  const st = $('#status');
  st.textContent = '';
  if (!S.mode) { st.hidden = true; return; }
  st.hidden = false;
  let txt;
  if (S.review) {
    const r = S.review;
    txt = r.idx ? `Разбор · ход ${Math.ceil(r.idx / 2)} из ${Math.ceil(r.moves.length / 2)}` : 'Разбор · начальная позиция';
  } else if (over()) {
    const o = outcome();
    txt = o.text + (o.winner ? ` · победили ${o.winner === 'w' ? 'белые' : 'чёрные'}` : ' · ничья');
  } else if (S.busy && S.mode === 'bot' && G.game.turn() !== S.my) {
    txt = 'Компьютер думает…';
  } else {
    const t = G.game.turn();
    txt = S.mode !== 'local' && S.my === t ? 'Ваш ход' : `Ход ${t === 'w' ? 'белых' : 'чёрных'}`;
    if (G.game.inCheck()) txt += ' · шах';
    if (S.mode === 'online' && !S.my) txt = 'Выбираем цвет…';
    if (S.my === 's') txt += ' · вы наблюдаете';
  }
  st.append(el('span', '', txt));
  if (S.mode === 'online' && !S.review) {
    const b = el('button', 'chip', S.code);
    b.title = 'Пригласить друга';
    b.onclick = invite;
    st.append(b);
    if (net.status) st.append(el('span', '', net.status));
    else if (!S.opp) st.append(el('span', '', 'ждём соперника'));
  }
}

function history(g) {
  const h = g.history(), box = $('#hist');
  box.textContent = '';
  box.hidden = !h.length || !!S.review;
  if (box.hidden) return;
  const start = Math.max(0, h.length - 16 - (h.length % 2));
  for (let i = start; i < h.length; i += 2) {
    const s = el('span');
    s.append(el('b', '', i / 2 + 1 + '.'), ' ' + ruSan(h[i]) + (h[i + 1] ? ' ' + ruSan(h[i + 1]) : ''));
    box.append(s);
  }
  box.scrollLeft = box.scrollWidth;
}

function buttons() {
  const ended = over();
  const ar = isAR();
  $('#bar').hidden = !!S.review || !S.mode;
  $('#bHint').hidden = ended;
  $('#bHint').disabled = S.busy;
  $('#bAnalyse').hidden = !ended || !G.game.history().length;
  const u = $('#bUndo');
  u.hidden = S.mode === 'online' || clock.enabled() || ar;
  u.disabled = S.busy || ended || !G.game.history().length;
  const rs = $('#bResign');
  rs.hidden = S.my === 's' || (S.mode === 'online' && !S.my);
  if (rs.dataset.arm !== '1') rs.querySelector('.lb').textContent = ended ? 'Новая' : 'Сдаться';
  $('#bFlip').hidden = ar;
}

function evalBar() {
  const bar = $('#evalbar');
  const on = settings.evalBar && !!S.mode && !isAR();
  bar.hidden = !on;
  if (!on) return;
  const s = S.review ? S.review.evals[S.review.idx] : S.evalScore;
  const bc = bottomColor();
  bar.classList.toggle('flip', bc === 'b');
  if (s == null) return;
  const white = 50 + 50 * Math.tanh(s / 700); // доля белых в процентах
  $('#evalfill').style.height = (bc === 'w' ? white : 100 - white) + '%';
  $('#evaltxt').textContent = Math.abs(s) > 90000 ? 'мат' : (s > 0 ? '+' : '') + (s / 100).toFixed(1);
}
