// Экспорт партии в PGN — стандартный формат, который открывают Lichess, Chess.com и др.
import { replay } from './state.js';
import { LEVELS } from './config.js';

const pad = n => String(n).padStart(2, '0');

export function playerNames(rec) {
  if (rec.mode === 'bot') {
    const bot = `Компьютер (${LEVELS[rec.level - 1].name})`;
    return rec.my === 'w' ? ['Игрок', bot] : [bot, 'Игрок'];
  }
  if (rec.mode === 'online') {
    if (rec.my === 'w') return ['Игрок', 'Соперник'];
    if (rec.my === 'b') return ['Соперник', 'Игрок'];
  }
  return ['Белые', 'Чёрные'];
}

export function toPgn(rec) {
  const g = replay(rec.m);
  const h = g ? g.history() : [];
  const d = new Date(rec.d);
  const [w, b] = playerNames(rec);
  const tags = [
    ['Event', 'AR Шахматы'],
    ['Site', location.origin + location.pathname],
    ['Date', `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`],
    ['White', w],
    ['Black', b],
    ['Result', rec.res],
    ['Termination', rec.why || ''],
  ];
  const head = tags.map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '')}"]`).join('\n');
  const words = [];
  h.forEach((s, i) => { if (i % 2 === 0) words.push(`${i / 2 + 1}.`); words.push(s); });
  words.push(rec.res);
  // строки не длиннее 80 символов
  const lines = [];
  let line = '';
  for (const wd of words) {
    if (line && line.length + wd.length + 1 > 80) { lines.push(line); line = wd; } else line = line ? line + ' ' + wd : wd;
  }
  if (line) lines.push(line);
  return `${head}\n\n${lines.join('\n')}\n`;
}

// На телефоне открываем системное меню «Поделиться», иначе копируем в буфер
export async function sharePgn(rec) {
  const text = toPgn(rec);
  if (navigator.share) {
    try { await navigator.share({ title: 'Партия в шахматы (PGN)', text }); return 'shared'; } catch { /* отменили */ }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'failed'; }
}
