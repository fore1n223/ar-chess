// Протокол комнаты: кто каким цветом играет и как совместить состояния партии.
// Каждый игрок рассылает { c: свой цвет, s: состояние }. Состояние с большей версией v побеждает.
import * as net from './net.js';
import { S, G, replay, over } from './state.js';
import { store } from './store.js';
import { TIME_CONTROLS, cname } from './config.js';
import * as clock from './clock.js';
import { startGame, stateObj, changed, fxFor, orient, saveLocal } from './game.js';
import { syncPieces, animateMove } from './pieces.js';
import { hud } from './hud.js';
import { toast } from './ui/toast.js';

const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CID = Math.random().toString(36).slice(2, 10);
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

let others = [];
let ready = false;
let readyTimer = 0;

const myKey = () => net.net.myKey || CID;
const validTc = id => (TIME_CONTROLS.some(t => t.id === id) ? id : null);
const validR = r => (r && typeof r === 'object' && (r.t === 'resign' || r.t === 'time') && (r.by === 'w' || r.by === 'b') ? { t: r.t, by: r.by } : null);
const validCk = ck => (ck && typeof ck === 'object' && Number.isFinite(ck.w) && Number.isFinite(ck.b) && Math.abs(ck.w) < 1e8 && Math.abs(ck.b) < 1e8 ? { w: ck.w, b: ck.b } : null);
const msg = () => ({ c: S.my || null, s: stateObj() });

export function createRoom(color, tc) {
  const code = Array.from({ length: 4 }, () => ALPH[Math.random() * ALPH.length | 0]).join('');
  enter(code, color, tc);
  setTimeout(() => toast(`Комната ${code} создана. Нажмите на код вверху, чтобы отправить приглашение`, 4000), 300);
}

export function joinRoom(raw) {
  const code = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) { toast('Введите код из 4 символов'); return false; }
  enter(code, null, null);
  return true;
}

export function leaveRoom() {
  net.leave();
  clearTimeout(readyTimer);
  others = [];
  ready = false;
  S.opp = false;
  try { if (location.hash) history.replaceState(null, '', location.pathname); } catch { /* ignore */ }
}

export function sendState() {
  if (S.mode === 'online') net.send(msg());
}

export async function invite() {
  const url = `${location.origin}${location.pathname}#room-${S.code}`;
  const text = `Сыграем в AR Шахматы? Код комнаты: ${S.code}`;
  if (navigator.share) {
    try { await navigator.share({ title: 'AR Шахматы', text, url }); return; } catch { /* отменили */ }
  }
  try { await navigator.clipboard.writeText(url); toast('Ссылка на комнату скопирована'); } catch { toast('Код комнаты: ' + S.code); }
}

function enter(code, want, tc) {
  leaveRoom();
  const saved = store.get('room:' + code);
  const ss = saved && saved.s;
  const g = ss && Array.isArray(ss.m) && ss.m.every(u => typeof u === 'string' && UCI_RE.test(u)) ? replay(ss.m) : null;
  const savedTc = ss && validTc(ss.tc);
  S.code = code;
  S.want = want;
  S.tcLocked = !!tc || !!savedTc;
  startGame('online', {
    my: saved && /^[wbs]$/.test(saved.my) ? saved.my : want,
    tc: tc || savedTc || 'none',
    restore: g ? { g, v: ss.v | 0, r: validR(ss.r), ck: validCk(ss.ck) } : null,
  });
  try { history.replaceState(null, '', '#room-' + code); } catch { /* ignore */ }
  readyTimer = setTimeout(() => { ready = true; onPeers(others); }, 2500);
  net.connect(code, { getMsg: msg, onPeers, onStatus: hud });
}

// Принять состояние от другого игрока, если оно новее нашего
function adopt(st, key) {
  if (!st || typeof st !== 'object' || !Number.isInteger(st.v) || !Array.isArray(st.m) || st.m.length > 600
    || !st.m.every(u => typeof u === 'string' && UCI_RE.test(u))) return;
  const r = validR(st.r);
  const ck = validCk(st.ck);
  if (!S.tcLocked && validTc(st.tc)) {
    S.tc = st.tc;
    S.tcLocked = true;
    clock.init(S.tc, ck, G.game.turn(), G.game.history().length);
  }
  const mine = stateObj();
  const same = st.m.join() === mine.m.join() && JSON.stringify(r) === JSON.stringify(mine.r);
  if (st.v < S.v || same) { if (st.v > S.v) S.v = st.v; return; }
  if (st.v === S.v && !(key < myKey())) return; // одинаковые версии: побеждает меньший ключ
  const g = replay(st.m);
  if (!g) return;
  const oldLen = mine.m.length;
  const prefix = st.m.slice(0, oldLen).join() === mine.m.join();
  G.game = g;
  S.v = st.v;
  S.result = r;
  S.sel = null; S.selMoves = []; S.hint = null;
  if (!over()) S.ended = false;
  clock.fromState(ck, g.turn(), st.m.length, over());
  if (prefix && st.m.length === oldLen + 1) {
    const mv = g.history({ verbose: true }).pop();
    animateMove(mv);
    fxFor(mv);
  } else syncPieces(g);
  changed(true);
}

function onPeers(list) {
  others = list;
  for (const p of list) adopt(p.s, p.key);
  const players = list.filter(p => p.c === 'w' || p.c === 'b');
  if (!S.my && (ready || players.length)) {
    // выбираем цвет: желаемый, если свободен, иначе любой свободный, иначе наблюдаем
    const taken = new Set(players.map(p => p.c));
    S.my = S.want && !taken.has(S.want) ? S.want : !taken.has('w') ? 'w' : !taken.has('b') ? 'b' : 's';
    orient(true); saveLocal(); sendState();
    toast(S.my === 's' ? 'Оба цвета заняты, вы наблюдаете' : `Вы играете за ${cname(S.my)}`);
  } else if (S.my === 'w' || S.my === 'b') {
    const clash = players.find(p => p.c === S.my);
    if (clash && clash.key < myKey()) {
      const o = S.my === 'w' ? 'b' : 'w';
      S.my = players.some(p => p.c === o) ? 's' : o;
      orient(true); saveLocal(); sendState();
      toast(S.my === 's' ? 'Оба цвета заняты, вы наблюдаете' : `Вы играете за ${cname(S.my)}`);
    }
  }
  const hadOpp = S.opp;
  S.opp = S.my === 's' ? players.length > 0 : players.some(p => p.c && p.c !== S.my);
  if (S.opp && !hadOpp) toast('Соперник подключился');
  hud();
}
