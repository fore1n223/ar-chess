// Константы игры: фигуры, уровни компьютера, контроль времени, темы доски.

export const FILES = 'abcdefgh';
export const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
export const GLYPH = {
  w: { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕', k: '♔' },
  b: { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' },
};

// Русская нотация: Кр, Ф, Л, С, К
const RU = { K: 'Кр', Q: 'Ф', R: 'Л', B: 'С', N: 'К' };
export const ruSan = s => s.replace(/[KQRBN]/g, c => RU[c]);
export const cname = c => (c === 'w' ? 'белые' : 'чёрные');

// depth: глубина перебора, time: лимит на ход (мс), noise: случайность (сантипешки)
export const LEVELS = [
  { id: 1, name: 'Новичок', elo: 600, desc: 'часто ошибается', depth: 1, time: 250, noise: 160 },
  { id: 2, name: 'Любитель', elo: 1000, desc: 'видит 2 хода', depth: 2, time: 600, noise: 60 },
  { id: 3, name: 'Клубный', elo: 1400, desc: 'видит 3 хода', depth: 3, time: 1400, noise: 15 },
  { id: 4, name: 'Мастер', elo: 1800, desc: 'думает до 3 сек', depth: 6, time: 3000, noise: 0 },
];

export const TIME_CONTROLS = [
  { id: 'none', name: 'Без часов', base: 0, inc: 0 },
  { id: '3+2', name: '3+2', base: 180000, inc: 2000 },
  { id: '5+0', name: '5 мин', base: 300000, inc: 0 },
  { id: '10+5', name: '10+5', base: 600000, inc: 5000 },
];

export const THEMES = {
  wood:   { name: 'Дерево', light: 0xe8cfa0, dark: 0x8c5a33, frame: 0x3a2314, label: '#e2c189', white: 0xf1e7d0, black: 0x2b2420 },
  green:  { name: 'Турнир', light: 0xeeeed2, dark: 0x769656, frame: 0x312e2b, label: '#d7dcc0', white: 0xf6f1e4, black: 0x2a2623 },
  marble: { name: 'Мрамор', light: 0xdedcd5, dark: 0x7b8489, frame: 0x2b3034, label: '#cfd6d9', white: 0xf7f5ef, black: 0x23262a },
  night:  { name: 'Ночь',   light: 0x6b7894, dark: 0x343d57, frame: 0x161a24, label: '#a9b6d3', white: 0xe9e4d6, black: 0xa3322b },
};
