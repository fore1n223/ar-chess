// Сетевой транспорт: PeerJS (WebRTC). Первый вошедший в комнату становится «хостом»
// с id archess2-<код>, остальные подключаются к нему. Если хост ушёл — гость сам становится хостом.
const PEER_SRC = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';

export const net = { status: '', myKey: '' };
let cur = null;

function loadScript(src) {
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = no;
    document.head.append(s);
  });
}

export function leave() {
  if (cur) {
    cur.alive = false;
    try { if (cur.peer) cur.peer.destroy(); } catch { /* ignore */ }
    cur = null;
  }
  net.status = '';
  net.myKey = '';
}

export function send(msg) {
  if (!cur) return;
  for (const c of cur.conns.values()) if (c.open) c.send(msg);
}

// h: { getMsg, onPeers, onStatus }
export async function connect(code, h) {
  leave();
  const me = cur = { alive: true, peer: null, role: null, conns: new Map(), remote: new Map() };
  const setStatus = s => { if (cur === me) { net.status = s; h.onStatus(); } };
  setStatus('подключение…');
  if (!window.Peer) { try { await loadScript(PEER_SRC); } catch { /* нет сети */ } }
  if (cur !== me) return;
  if (!window.Peer) return setStatus('нет связи с сервером');

  const hostId = 'archess2-' + code.toLowerCase();
  const refresh = () => { if (cur === me) h.onPeers([...me.remote.values()]); };

  const wire = c => {
    c.on('open', () => { me.conns.set(c.peer, c); c.send(h.getMsg()); });
    c.on('data', d => {
      if (d && typeof d === 'object') { me.remote.set(c.peer, { key: c.peer, c: d.c, s: d.s }); refresh(); }
    });
    c.on('close', () => {
      me.conns.delete(c.peer);
      me.remote.delete(c.peer);
      refresh();
      // хост пропал — пробуем занять его место
      if (me.alive && me.role === 'guest' && !me.conns.size) {
        try { me.peer.destroy(); } catch { /* ignore */ }
        setStatus('переподключение…');
        setTimeout(host, 600 + Math.random() * 900);
      }
    });
  };

  const host = () => {
    if (!me.alive) return;
    me.role = 'host';
    const p = me.peer = new window.Peer(hostId);
    p.on('open', id => { net.myKey = id; setStatus(''); });
    p.on('connection', wire);
    p.on('disconnected', () => { if (me.alive) { try { p.reconnect(); } catch { /* ignore */ } } });
    p.on('error', e => {
      if (e.type === 'unavailable-id') { p.destroy(); guest(); } else setStatus('ошибка сети');
    });
  };

  const guest = () => {
    if (!me.alive) return;
    me.role = 'guest';
    const p = me.peer = new window.Peer();
    p.on('open', id => { net.myKey = id; setStatus(''); wire(p.connect(hostId, { reliable: true })); });
    p.on('error', e => {
      if (e.type === 'peer-unavailable') { p.destroy(); setTimeout(host, 1200); } else setStatus('ошибка сети');
    });
  };

  host();
}
