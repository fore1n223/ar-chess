// Статистика: история партий, счёт побед и рейтинг Эло против компьютера.
import { store } from './store.js';
import { LEVELS } from './config.js';

const K = 32; // коэффициент Эло

export const getRating = () => store.get('rating') ?? 1000;
export const listGames = () => store.get('games') || [];
export const totals = () => Object.assign({ n: 0, win: 0, draw: 0, loss: 0, lv: {} }, store.get('totals') || {});

export function clearStats() {
  store.del('games');
  store.del('rating');
  store.del('totals');
}

// o: { mode, my, level, tc, winner, why, moves, mine: 'win'|'loss'|'draw'|null }
export function recordGame(o) {
  const res = o.winner === 'w' ? '1-0' : o.winner === 'b' ? '0-1' : '1/2-1/2';
  let delta = null;
  if (o.mode === 'bot' && o.mine) {
    const r = getRating();
    const opp = LEVELS[o.level - 1].elo;
    const expected = 1 / (1 + 10 ** ((opp - r) / 400));
    const score = o.mine === 'win' ? 1 : o.mine === 'draw' ? 0.5 : 0;
    delta = Math.round(K * (score - expected));
    store.set('rating', Math.max(100, r + delta));
  }
  const rec = { d: Date.now(), mode: o.mode, my: o.my, level: o.level, tc: o.tc, res, why: o.why, mine: o.mine, m: o.moves, delta };
  const games = listGames();
  games.unshift(rec);
  store.set('games', games.slice(0, 40));

  const T = totals();
  T.n++;
  if (o.mine) {
    T[o.mine]++;
    if (o.mode === 'bot') {
      const L = T.lv[o.level] || (T.lv[o.level] = { win: 0, draw: 0, loss: 0 });
      L[o.mine]++;
    }
  }
  store.set('totals', T);
  return rec;
}
