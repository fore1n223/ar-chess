// Окно с итогом партии.
import { $, $$ } from './dom.js';
import { getRating } from '../stats.js';

export let lastRec = null;

// o: { winner, text }, mine: 'win'|'loss'|'draw'|null, rec: запись партии
export function showResult(o, mine, rec) {
  lastRec = rec;
  const t = $('#resTitle');
  t.textContent = mine === 'win' ? 'Победа!' : mine === 'loss' ? 'Поражение' : mine === 'draw' || !o.winner ? 'Ничья'
    : o.winner === 'w' ? 'Белые победили' : 'Чёрные победили';
  t.className = 'res-t ' + (mine || '');
  $('#resText').textContent = o.text;
  const rr = $('#resRating');
  if (rec && rec.delta != null) {
    rr.hidden = false;
    rr.textContent = `Рейтинг: ${getRating()} (${rec.delta >= 0 ? '+' : ''}${rec.delta})`;
  } else rr.hidden = true;
  $('#result').classList.add('on');
}

export function closeDialogs() {
  for (const d of $$('.dlg')) d.classList.remove('on');
}
