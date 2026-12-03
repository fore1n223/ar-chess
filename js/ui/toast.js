import { $ } from './dom.js';

let timer = 0;

export function toast(text, ms = 2400) {
  const e = $('#toast');
  e.textContent = text;
  e.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => e.classList.remove('on'), ms);
}
