// Звуки синтезируются через Web Audio (без звуковых файлов) + вибрация на Android.
import { settings } from './store.js';

let ac = null;

function ctx() {
  if (!settings.sound) return null;
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ac = new A();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

export function unlockAudio() { ctx(); }

// короткий «стук» дерева: шум через полосовой фильтр
function knock(freq, dur, gain, delay = 0) {
  const a = ctx();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 1.3;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + delay);
}

function tone(freq, delay, dur, gain = 0.12, type = 'sine') {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function buzz(p) {
  const active = !navigator.userActivation || navigator.userActivation.hasBeenActive;
  if (settings.vibro && navigator.vibrate && active) { try { navigator.vibrate(p); } catch { /* ignore */ } }
}

export const sfx = {
  move() { knock(1700, 0.08, 1.4); buzz(12); },
  capture() { knock(850, 0.14, 2); knock(2300, 0.05, 0.8, 0.02); buzz([25, 30, 25]); },
  castle() { knock(1700, 0.07, 1.2); knock(1500, 0.07, 1.2, 0.12); buzz([12, 60, 12]); },
  check() { knock(1500, 0.07, 1.2); tone(880, 0.02, 0.12); tone(1175, 0.12, 0.2); buzz([40, 50, 40]); },
  start() { tone(523, 0, 0.12, 0.08); tone(784, 0.1, 0.2, 0.08); },
  low() { tone(1400, 0, 0.06, 0.07, 'square'); tone(1400, 0.15, 0.06, 0.07, 'square'); buzz([60, 60, 60]); },
  end(res) {
    if (res === 'win') { tone(523, 0, .15); tone(659, .12, .15); tone(784, .24, .35); buzz([80, 60, 160]); }
    else if (res === 'loss') { tone(392, 0, .2); tone(330, .16, .2); tone(262, .32, .4); buzz(300); }
    else { tone(523, 0, .2); tone(523, .2, .3); buzz(120); }
  },
};
