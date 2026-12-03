// Ход партии: выбор фигур, ходы, компьютер, часы, конец партии.
import { Chess } from 'chess.js';
import { S, G, uci, replay, over, other, shown, bottomColor } from './state.js';
import { LEVELS, ruSan } from './config.js';
import { settings, store } from './store.js';
import { paint } from './board.js';
import { syncPieces, animateMove, setSource, finishAnims } from './pieces.js';
import { resetView, setRotation } from './scene.js';
import * as clock from './clock.js';
import * as engine from './engine/client.js';
import { sfx } from './sound.js';
import * as online from './online.js';
import { hud, clocks } from './hud.js';
import { toast } from './ui/toast.js';
import { $ } from './ui/dom.js';
import { showResult, closeDialogs } from './ui/dialogs.js';
import { recordGame } from './stats.js';
import { hideMenu } from './menu.js';

setSource(shown);

let botToken = 0, hintToken = 0, evalToken = 0, lowWarned = false;
const HINT_LEVEL = { depth: 5, time: 1500, noise: 0 };

export const pickColor = c => (c === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : c);

export function orient(instant) {
  setRotation(bottomColor() === 'b' ? Math.PI : 0, instant);
}

export function repaint() {
  paint(shown(), {
    sel: S.review ? null : S.sel,
    selMoves: S.selMoves,
    hint: S.review ? null : S.hint,
    dots: settings.moveHints,
  });
}

export function stateObj() {
  return { v: S.v, m: G.game.history({ verbose: true }).map(uci), r: S.result, tc: S.tc, ck: clock.snapshot() };
}

export function saveLocal() {
  if (S.mode === 'online' && S.code) {
    store.set('room:' + S.code, { my: S.my, s: stateObj() });
  } else if (S.mode === 'bot' || S.mode === 'local') {
    if (S.ended) store.del('game:' + S.mode);
    else {
      store.set('game:' + S.mode, { my: S.my, level: S.level, tc: S.tc, s: stateObj() });
      store.set('lastMode', S.mode);
    }
  }
}

// mode: 'bot' | 'local' | 'online'
// o: { my, level, tc, restore: { g, v, r, ck }, remember }
export function startGame(mode, o = {}) {
  if (mode !== 'online') { online.leaveRoom(); S.code = null; }
  engine.reset();
  botToken++; hintToken++; evalToken++;
  finishAnims();
  Object.assign(S, {
    mode,
    my: o.my === undefined ? 'w' : o.my,
    level: o.level || S.level || 2,
    tc: o.tc || 'none',
    flip: false, sel: null, selMoves: [], hint: null, busy: false, promoPending: false,
    review: null, evalScore: null, result: null, v: 0, ended: false,
  });
  if (o.remember) S.last = o.remember;
  const r = o.restore;
  G.game = r ? r.g : new Chess();
  if (r) { S.v = r.v | 0; S.result = r.r || null; }
  clock.init(S.tc, r ? r.ck : null, G.game.turn(), G.game.history().length);
  S.ended = over();
  if (S.ended) clock.stop();
  lowWarned = false;
  closeDialogs();
  $('#review').hidden = true;
  orient(true);
  syncPieces(G.game);
  resetView();
  hideMenu();
  repaint();
  hud();
  saveLocal();
  if (!r) sfx.start();
  maybeBot();
  requestEval();
}

export function restoreSaved(mode) {
  const sv = store.get('game:' + mode);
  const g = sv && sv.s && Array.isArray(sv.s.m) ? replay(sv.s.m) : null;
  if (!g || g.isGameOver()) return false;
  const remember = { mode, color: sv.my, level: sv.level, tc: sv.tc };
  startGame(mode, { my: sv.my, level: sv.level, tc: sv.tc, restore: { g, v: sv.s.v, r: null, ck: sv.s.ck }, remember });
  return true;
}

export function rematch() {
  closeDialogs();
  if (S.mode === 'online') {
    if (S.my === 's') return;
    G.game = new Chess();
    Object.assign(S, { result: null, ended: false, hint: null, sel: null, selMoves: [] });
    S.v++;
    clock.init(S.tc, null, 'w', 0);
    syncPieces(G.game);
    changed();
    return;
  }
  const l = S.last || { mode: S.mode, color: S.my, level: S.level, tc: S.tc };
  startGame(l.mode, { my: pickColor(l.color), level: l.level, tc: l.tc, remember: l });
}

export function canMove() {
  if (over() || S.busy || S.review) return false;
  if (S.mode === 'local') return true;
  return G.game.turn() === S.my;
}

export function clearSel() {
  S.sel = null;
  S.selMoves = [];
  repaint();
}

export function onSquare(sq) {
  if (!S.mode || S.promoPending) return;
  if (S.review) { toast('Сейчас идёт разбор. Нажмите «Готово», чтобы вернуться'); return; }
  if (S.sel) {
    const opts = S.selMoves.filter(m => m.to === sq);
    if (opts.length) {
      if (opts.some(m => m.promotion)) return askPromo(S.sel, sq);
      return doMove({ from: S.sel, to: sq });
    }
  }
  const p = G.game.get(sq);
  if (p && p.color === G.game.turn()) {
    if (!canMove()) {
      toast(over() ? 'Партия окончена' : S.my === 's' ? 'Вы наблюдаете за партией'
        : S.busy && S.mode === 'bot' ? 'Компьютер думает' : 'Сейчас ход соперника');
      return clearSel();
    }
    S.sel = sq;
    S.selMoves = G.game.moves({ square: sq, verbose: true });
    if (!S.selMoves.length) toast('У этой фигуры нет ходов');
  } else {
    S.sel = null;
    S.selMoves = [];
  }
  repaint();
}

function askPromo(from, to) {
  S.promoPending = true;
  const box = $('#promoBtns'), c = G.game.turn();
  const glyph = { w: { q: '♕', r: '♖', b: '♗', n: '♘' }, b: { q: '♛', r: '♜', b: '♝', n: '♞' } }[c];
  const names = { q: 'Ферзь', r: 'Ладья', b: 'Слон', n: 'Конь' };
  box.innerHTML = ['q', 'r', 'b', 'n'].map(t => `<button data-t="${t}" aria-label="${names[t]}">${glyph[t]}</button>`).join('');
  $('#promo').classList.add('on');
  box.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    $('#promo').classList.remove('on');
    S.promoPending = false;
    doMove({ from, to, promotion: b.dataset.t });
  };
}

function doMove(mv) {
  let m;
  try { m = G.game.move(mv); } catch { clearSel(); return; }
  S.sel = null; S.selMoves = []; S.hint = null;
  S.v++;
  clock.onMove(m.color);
  animateMove(m);
  fxFor(m);
  changed();
}

export function fxFor(m) {
  if (G.game.isCheckmate()) return; // звук конца партии сыграет отдельно
  if (G.game.inCheck()) sfx.check();
  else if (m.captured) sfx.capture();
  else if (m.flags.includes('k') || m.flags.includes('q')) sfx.castle();
  else sfx.move();
}

// Вызывается после любого изменения партии
export function changed(remote) {
  if (S.mode === 'local' && settings.autoFlip && !over()) {
    S.flip = G.game.turn() === 'b';
    orient(false);
  }
  repaint();
  if (!remote) online.sendState();
  checkEnd();
  saveLocal();
  hud();
  maybeBot();
  requestEval();
  if (!S.ended && G.game.inCheck()) toast('Шах!', 1200);
}

export function outcome() {
  const g = G.game, r = S.result;
  if (r && r.t === 'resign') return { winner: other(r.by), text: `${r.by === 'w' ? 'Белые' : 'Чёрные'} сдались` };
  if (r && r.t === 'time') {
    const w = other(r.by);
    // если у соперника остался один король, выиграть по времени нельзя — ничья
    const hasMaterial = g.board().some(row => row.some(c => c && c.color === w && c.type !== 'k'));
    return { winner: hasMaterial ? w : null, text: `У ${r.by === 'w' ? 'белых' : 'чёрных'} закончилось время` };
  }
  if (g.isCheckmate()) return { winner: other(g.turn()), text: 'Мат' };
  if (g.isStalemate()) return { winner: null, text: 'Пат' };
  if (g.isThreefoldRepetition()) return { winner: null, text: 'Троекратное повторение позиции' };
  if (g.isInsufficientMaterial()) return { winner: null, text: 'Недостаточно материала для мата' };
  if (g.isDraw()) return { winner: null, text: 'Правило 50 ходов' };
  return null;
}

function checkEnd() {
  if (S.ended || !over()) return;
  S.ended = true;
  S.busy = false;
  botToken++;
  clock.stop();
  const o = outcome();
  const mine = S.mode === 'local' || S.my === 's' || !S.my ? null : o.winner ? (o.winner === S.my ? 'win' : 'loss') : 'draw';
  const rec = recordGame({
    mode: S.mode, my: S.my, level: S.level, tc: S.tc,
    winner: o.winner, why: o.text, mine,
    moves: G.game.history({ verbose: true }).map(uci),
  });
  sfx.end(mine || (o.winner ? 'win' : 'draw'));
  setTimeout(() => { if (S.ended && !S.review) showResult(o, mine, rec); }, 800);
}

function maybeBot() {
  if (S.mode !== 'bot' || over() || S.review || S.busy || G.game.turn() === S.my) return;
  S.busy = true;
  hud();
  const tok = ++botToken, fen = G.game.fen(), t0 = performance.now();
  engine.best(fen, LEVELS[S.level - 1]).then(r => {
    if (tok !== botToken || G.game.fen() !== fen) return;
    const wait = Math.max(0, 400 - (performance.now() - t0)); // чтобы ход не был мгновенным
    setTimeout(() => {
      if (tok !== botToken || G.game.fen() !== fen) return;
      S.busy = false;
      if (r.move) doMove(r.move); else hud();
    }, wait);
  }).catch(e => {
    if (tok !== botToken) return;
    S.busy = false;
    if (e.message === 'reset') return maybeBot();
    hud();
    toast('Движок не загрузился. Проверьте интернет');
  });
}

export function hint() {
  if (over()) return toast('Партия окончена');
  if (!canMove()) return toast('Совет доступен в ваш ход');
  S.busy = true;
  hud();
  toast('Думаю…', 1600);
  const tok = ++hintToken, fen = G.game.fen();
  engine.best(fen, HINT_LEVEL).then(r => {
    if (tok !== hintToken || G.game.fen() !== fen) return;
    S.busy = false;
    if (r.move) { S.hint = r.move; toast('Совет: ' + ruSan(r.san)); }
    repaint(); hud();
  }).catch(() => { if (tok === hintToken) { S.busy = false; hud(); } });
}

export function requestEval() {
  if (!settings.evalBar || S.review || !S.mode) return;
  const tok = ++evalToken, g = G.game;
  if (g.isGameOver()) {
    S.evalScore = g.isCheckmate() ? (g.turn() === 'w' ? -100000 : 100000) : 0;
    hud();
    return;
  }
  const fen = g.fen();
  engine.evaluate(fen).then(r => {
    if (tok !== evalToken) return;
    S.evalScore = r.score;
    hud();
  }).catch(() => {});
}

export function undo() {
  if (S.mode === 'online' || S.busy || S.review || over() || clock.enabled()) return;
  if (!G.game.history().length) return;
  G.game.undo();
  // против компьютера отменяем и его ответ, чтобы снова был ваш ход
  if (S.mode === 'bot' && G.game.turn() !== S.my && G.game.history().length) G.game.undo();
  Object.assign(S, { hint: null, sel: null, selMoves: [] });
  S.v++;
  syncPieces(G.game);
  changed();
}

export function resignOrNew() {
  if (over()) return rematch();
  if (S.my === 's' || S.review || !S.my) return;
  const btn = $('#bResign');
  if (btn.dataset.arm !== '1') {
    btn.dataset.arm = '1';
    btn.querySelector('.lb').textContent = 'Точно?';
    setTimeout(() => { delete btn.dataset.arm; hud(); }, 3000);
    return;
  }
  delete btn.dataset.arm;
  const by = S.mode === 'local' ? G.game.turn() : S.my;
  S.result = { t: 'resign', by };
  S.v++;
  changed();
}

export function flip() {
  S.flip = !S.flip;
  orient(false);
  hud();
}

// Часы: проверка флажка и обновление цифр. Вызывается каждый кадр.
export function tick() {
  if (!S.mode || S.ended || !clock.enabled()) return;
  const f = clock.flagged();
  if (f) {
    // в сети флажок фиксирует тот, у кого упало время; соперник — с запасом 3 с на задержку
    if (S.mode === 'online' && (S.my === 's' || (S.my !== f && clock.left(f) > -3000))) { clocks(); return; }
    S.result = { t: 'time', by: f };
    S.v++;
    changed();
    return;
  }
  const mine = S.mode === 'local' ? G.game.turn() : S.my;
  if (!lowWarned && clock.running() === mine && clock.left(mine) < 10000) { lowWarned = true; sfx.low(); }
  clocks();
}

// В одиночных режимах часы стоят, пока открыто меню или свёрнута вкладка
export function pauseClock(p) {
  if (!S.mode || S.mode === 'online') return;
  if (p) clock.pause();
  else if (!S.ended && !S.review) clock.resume();
}
