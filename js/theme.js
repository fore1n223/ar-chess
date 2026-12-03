// Применение темы оформления к доске и фигурам.
import { THEMES } from './config.js';
import { applyBoardTheme } from './board.js';
import { applyPieceTheme } from './pieces.js';

export function applyTheme(id) {
  const t = THEMES[id] || THEMES.wood;
  applyBoardTheme(t);
  applyPieceTheme(t);
}
