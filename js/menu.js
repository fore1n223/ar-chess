// Главное меню: экраны, выбор режима, статистика, настройки.
import { S, G } from './state.js';
import { settings, saveSettings, store } from './store.js';
import { LEVELS, TIME_CONTROLS, THEMES } from './config.js';
import * as game from './game.js';
import * as online from './online.js';
import { getRating, totals, listGames, clearStats } from './stats.js';
import { openReview } from './review.js';
import { sharePgn } from './pgn.js';
import { applyTheme } from './theme.js';
import { controls } from './scene.js';
import { hud } from './hud.js';
import { toast } from './ui/toast.js';
import { $, $$, el } from './ui/dom.js';

const menu = $('#menu');
const MODE_NAME = { bot: 'против компьютера', local: 'вдвоём', online: 'по сети' };
const hex = n => '#' + n.toString(16).padStart(6, '0');

export function showMenu(screen = 'home') {
  menu.hidden = false;
  controls.autoRotate = !S.mode;
  game.pauseClock(true);
  go(screen);
}

export function hideMenu() {
  menu.hidden = true;
  controls.autoRotate = false;
  game.pauseClock(false);
}

export const menuOpen = () => !menu.hidden;

function go(name) {
  for (const s of $$('#menu .screen')) s.hidden = s.dataset.screen !== name;
  if (name === 'home') updateResume();
  if (name === 'stats') renderStats();
  if (name === 'settings') renderSettings();
  if (name === 'bot') renderLevels();
  syncSegs();
  menu.scrollTop = 0;
}

// ---- переключатели цвета и часов (общие для нескольких экранов) ----
const OPTS = {
  color: [['w', 'Белые'], ['b', 'Чёрные'], ['r', 'Случайно']],
  tc: TIME_CONTROLS.map(t => [t.id, t.name]),
};

function initSegs() {
  for (const seg of $$('.seg[data-opt]')) {
    const k = seg.dataset.opt;
    for (const [v, n] of OPTS[k]) { const b = el('button', '', n); b.dataset.v = v; seg.append(b); }
    seg.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      settings[k] = b.dataset.v;
      saveSettings();
      syncSegs();
    });
  }
}

function syncSegs() {
  for (const seg of $$('.seg[data-opt]')) {
    for (const b of seg.children) b.setAttribute('aria-pressed', String(settings[seg.dataset.opt] === b.dataset.v));
  }
}

function renderLevels() {
  const box = $('#levels');
  box.textContent = '';
  for (const l of LEVELS) {
    const b = el('button', 'lvl');
    b.append(el('b', '', l.name), el('small', '', `≈${l.elo} · ${l.desc}`));
    b.setAttribute('aria-pressed', String(settings.level === l.id));
    b.onclick = () => { settings.level = l.id; saveSettings(); renderLevels(); };
    box.append(b);
  }
}

// ---- «Продолжить» ----
function updateResume() {
  const b = $('#bResume');
  if (S.mode) {
    b.hidden = false;
    b.dataset.act = 'back';
    $('#resumeTitle').textContent = 'Вернуться к партии';
    const n = Math.ceil(S.review ? 0 : historyLen() / 2);
    $('#resumeInfo').textContent = MODE_NAME[S.mode] + (S.code ? ` · комната ${S.code}` : '') + (n ? ` · ход ${n}` : '');
    return;
  }
  const lm = store.get('lastMode');
  const sv = lm && store.get('game:' + lm);
  if (sv && sv.s && Array.isArray(sv.s.m) && sv.s.m.length) {
    b.hidden = false;
    b.dataset.act = 'restore';
    b.dataset.mode = lm;
    $('#resumeTitle').textContent = 'Продолжить партию';
    $('#resumeInfo').textContent = `${MODE_NAME[lm]} · ход ${Math.ceil(sv.s.m.length / 2)}`;
  } else b.hidden = true;
}
let historyLen = () => 0;

// ---- статистика ----
function renderStats() {
  const box = $('#statsBox');
  box.textContent = '';
  const T = totals();
  const rating = el('div', 'rating');
  rating.append(el('span', '', 'Рейтинг против компьютера'), el('b', '', String(getRating())));
  const grid = el('div', 'stat-grid');
  for (const [k, n] of [['win', 'побед'], ['draw', 'ничьих'], ['loss', 'поражений']]) {
    const s = el('div', 'stat ' + k);
    s.append(el('b', '', String(T[k])), el('span', '', n));
    grid.append(s);
  }
  box.append(rating, grid);

  if (Object.keys(T.lv).length) {
    box.append(el('div', 'lbl', 'По уровням'));
    const tbl = el('table', 'tbl');
    tbl.innerHTML = '<tr><th>Уровень</th><th>+</th><th>=</th><th>−</th></tr>';
    for (const l of LEVELS) {
      const r = T.lv[l.id];
      if (!r) continue;
      const tr = el('tr');
      for (const v of [l.name, r.win, r.draw, r.loss]) tr.append(el('td', '', String(v)));
      tbl.append(tr);
    }
    box.append(tbl);
  }

  box.append(el('div', 'lbl', 'Последние партии'));
  const games = listGames();
  if (!games.length) { box.append(el('div', 'empty', 'Сыгранные партии появятся здесь')); return; }
  const list = el('div', 'glist');
  games.forEach(g => {
    const row = el('div', 'g');
    const sign = g.mine === 'win' ? '+' : g.mine === 'loss' ? '−' : g.mine === 'draw' ? '=' : g.res === '1/2-1/2' ? '½' : g.res;
    const badge = el('span', 'res ' + (g.mine || ''), sign);
    if (sign.length > 1) badge.style.fontSize = '10px';
    const info = el('div', 'gi');
    const d = new Date(g.d);
    const who = g.mode === 'bot' ? `Компьютер, ${LEVELS[g.level - 1].name}` : g.mode === 'online' ? 'Игра по сети' : 'Вдвоём';
    const delta = g.delta != null ? ` · ${g.delta >= 0 ? '+' : ''}${g.delta}` : '';
    info.append(el('b', '', who), el('small', '', `${d.toLocaleDateString('ru-RU')} · ${Math.ceil(g.m.length / 2)} ход. · ${g.why}${delta}`));
    const rv = el('button', '', 'Разбор');
    rv.onclick = () => { if (!g.m.length) return toast('В партии нет ходов'); openReview(g.m, g); };
    const pg = el('button', '', 'PGN');
    pg.onclick = async () => {
      const r = await sharePgn(g);
      if (r === 'copied') toast('PGN скопирован в буфер обмена');
      else if (r === 'failed') toast('Не удалось скопировать');
    };
    row.append(badge, info, rv, pg);
    list.append(row);
  });
  box.append(list);
}

// ---- настройки ----
function renderSettings() {
  const box = $('#themes');
  box.textContent = '';
  for (const [id, t] of Object.entries(THEMES)) {
    const b = el('button', 'th');
    const sw = el('i');
    const L = hex(t.light), D = hex(t.dark);
    sw.style.background = `conic-gradient(${L} 0 25%, ${D} 0 50%, ${L} 0 75%, ${D} 0) 0 0 / 50% 50%`;
    b.append(sw, el('span', '', t.name));
    b.setAttribute('aria-pressed', String(settings.theme === id));
    b.onclick = () => { settings.theme = id; saveSettings(); applyTheme(id); renderSettings(); };
    box.append(b);
  }
  for (const cb of $$('[data-set]')) cb.checked = !!settings[cb.dataset.set];
}

function initSettings() {
  for (const cb of $$('[data-set]')) {
    cb.addEventListener('change', () => {
      settings[cb.dataset.set] = cb.checked;
      saveSettings();
      if (cb.dataset.set === 'evalBar') game.requestEval();
      if (cb.dataset.set === 'autoFlip' && S.mode === 'local') { S.flip = cb.checked && G.game.turn() === 'b'; game.orient(false); }
      game.repaint();
      hud();
    });
  }
  const rs = $('#bResetStats');
  rs.onclick = () => {
    if (rs.dataset.arm !== '1') {
      rs.dataset.arm = '1';
      rs.textContent = 'Нажмите ещё раз для подтверждения';
      setTimeout(() => { delete rs.dataset.arm; rs.textContent = 'Сбросить статистику'; }, 3000);
      return;
    }
    delete rs.dataset.arm;
    rs.textContent = 'Сбросить статистику';
    clearStats();
    toast('Статистика сброшена');
  };
}

export function initMenu({ getHistoryLen }) {
  historyLen = getHistoryLen;
  initSegs();
  initSettings();
  menu.addEventListener('click', e => {
    const b = e.target.closest('[data-go]');
    if (b) go(b.dataset.go);
  });
  $('#bResume').onclick = e => {
    const b = e.currentTarget;
    if (b.dataset.act === 'back') hideMenu();
    else if (!game.restoreSaved(b.dataset.mode)) { toast('Партию не удалось восстановить'); updateResume(); }
  };
  $('#bStartBot').onclick = () => {
    const remember = { mode: 'bot', color: settings.color, level: settings.level, tc: settings.tc };
    game.startGame('bot', { my: game.pickColor(settings.color), level: settings.level, tc: settings.tc, remember });
  };
  $('#bStartLocal').onclick = () => {
    game.startGame('local', { my: 'w', tc: settings.tc, remember: { mode: 'local', color: 'w', tc: settings.tc } });
  };
  $('#bCreate').onclick = () => online.createRoom(game.pickColor(settings.color), settings.tc);
  $('#bJoin').onclick = () => online.joinRoom($('#codeIn').value);
  $('#codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('#bJoin').click(); });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden && S.mode && !S.review) hideMenu();
  });
}
