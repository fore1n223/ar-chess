// Работа с localStorage и настройки игрока.

const PREFIX = 'archess2:';

export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(PREFIX + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch { /* память переполнена или запрещена */ } },
  del(k) { try { localStorage.removeItem(PREFIX + k); } catch { /* ignore */ } },
};

const DEFAULTS = {
  theme: 'wood',
  sound: true,
  vibro: true,
  moveHints: true,
  evalBar: false,
  autoFlip: false,
  level: 2,
  tc: 'none',
  color: 'w',
};

export const settings = Object.assign({}, DEFAULTS, store.get('settings') || {});
export const saveSettings = () => store.set('settings', settings);
