// Общее состояние партии. Все модули читают и меняют его через S и G.
import { Chess } from 'chess.js';

export const S = {
  mode: null,        // 'bot' | 'local' | 'online' | null
  my: 'w',           // мой цвет: 'w' | 'b' | 's' (зритель) | null (ещё не выбран в сети)
  want: null,        // желаемый цвет при входе в комнату
  code: null,        // код комнаты
  level: 2,          // уровень компьютера
  tc: 'none',        // контроль времени
  tcLocked: false,   // контроль времени уже согласован в комнате
  last: null,        // параметры последнего запуска (для «Ещё раз»)
  flip: false,       // доска повёрнута вручную
  sel: null,         // выбранная клетка
  selMoves: [],      // ходы выбранной фигуры
  hint: null,        // подсказка движка
  v: 0,              // версия состояния (для синхронизации по сети)
  result: null,      // { t: 'resign' | 'time', by: 'w' | 'b' }
  ended: false,      // окончание партии уже обработано
  busy: false,       // движок думает
  promoPending: false,
  review: null,      // режим разбора партии
  evalScore: null,   // оценка позиции (сантипешки, с точки зрения белых)
  opp: false,        // соперник в сети подключён
  arScale: 0.05,     // размер доски в AR (метров на клетку)
};

export const G = { game: new Chess() };

export const other = c => (c === 'w' ? 'b' : 'w');
export const uci = m => m.from + m.to + (m.promotion || '');

export function replay(list) {
  const g = new Chess();
  for (const u of list) {
    try { g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
  }
  return g;
}

export const over = () => !!S.result || G.game.isGameOver();

// Позиция, которая сейчас показана на доске: партия или разбор
export const shown = () => (S.review ? S.review.g : G.game);

// Каким цветом доска повёрнута к игроку
export const bottomColor = () => {
  const my = S.review ? S.review.meta.my : S.my;
  return ((my === 'b') !== S.flip) ? 'b' : 'w';
};
