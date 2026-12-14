// ---------- red entre navegadores con PeerJS ----------
// No hay servidor de partidas: quien crea una sala (o abre la sala pública de un modo) es el ANFITRIÓN y su navegador
// ejecuta host.js, la misma lógica que antes tenía el servidor. Los demás se conectan a él con WebRTC usando PeerJS
// (su servidor público gratuito solo sirve para que los navegadores se encuentren; la partida va directa entre ellos).
// openSocket() devuelve un objeto con la forma de un WebSocket (onopen, onmessage, onclose, onerror, send, close),
// así el resto del juego no cambia.
import { ICE_SERVERS } from './config.js';
const PREFIX = 'gravedadcero-v1-';
const PEER_OPTS = { debug: 0, config: { iceServers: ICE_SERVERS } };
// solo por el servidor de reenvío (TURN): para redes que bloquean la conexión directa
const RELAY_OPTS = { debug: 0, config: { iceServers: ICE_SERVERS, iceTransportPolicy: 'relay' } };
const roomPeerId = code => `${PREFIX}sala-${code}`;
const publicPeerId = mode => `${PREFIX}pub-${mode}`;
let hostPeer = null, joinPeer = null, hostMod = null, peerId = null, joinConn = null, joinRelay = false;   // peerId: la sala en la que estás (para el relevo)

class Sock {
  constructor() { this.readyState = 0; this.onopen = this.onmessage = this.onclose = this.onerror = null; this._send = this._close = null; }
  send(s) { if (this.readyState === 1 && this._send) this._send(s); }
  close() { if (this.readyState >= 2) return; this.readyState = 3; if (this._close) this._close(); if (this.onclose) this.onclose(); }
  _open(send, close) { if (this.readyState >= 2) { if (close) close(); return; } this._send = send; this._close = close; this.readyState = 1; if (this.onopen) this.onopen(); }
  _msg(s) { if (this.readyState === 1 && this.onmessage) this.onmessage({ data: typeof s === 'string' ? s : String(s) }); }
  _ended() { if (this.readyState >= 2) return; this.readyState = 3; if (this.onclose) this.onclose(); }
  _fail(msg) { this.readyState = 3; if (this.onerror) this.onerror(msg); if (this.onclose) this.onclose(); }
}

// en el anfitrión, cada jugador conectado es una "conexión" para host.js
function hostSideConn(sendFn, closeFn) {
  const h = {};
  const emit = (ev, ...a) => (h[ev] || []).forEach(f => { try { f(...a); } catch (e) { console.error(e); } });
  const ws = {
    readyState: 1,
    send: s => { if (ws.readyState === 1) sendFn(s); },
    close: () => { if (ws.readyState !== 1) return; ws.readyState = 3; closeFn(); emit('close'); },
    on: (ev, fn) => { (h[ev] = h[ev] || []).push(fn); return ws; },
    emit,
  };
  return ws;
}

function newPeer(id, relay = false) {
  return new Promise((ok, ko) => {
    if (!window.Peer) { ko({ type: 'no-peerjs' }); return; }
    const o = relay ? RELAY_OPTS : PEER_OPTS;
    const p = id ? new window.Peer(id, o) : new window.Peer(o);
    const fail = e => { p.off('open', done); try { p.destroy(); } catch { /* ya cerrado */ } ko(e); };
    const done = () => { p.off('error', fail); ok(p); };
    p.once('open', done); p.once('error', fail);
  });
}

// ser anfitrión: se reserva el identificador de la sala y se aceptan jugadores
async function becomeHost(id) {
  const p = await newPeer(id);
  hostMod = hostMod || await import('./host.js');
  hostMod.startHostLoop();
  p.on('connection', conn => {
    conn.on('open', () => {
      const ws = hostSideConn(s => conn.send(s), () => conn.close());
      conn.on('data', d => ws.emit('message', typeof d === 'string' ? d : String(d)));
      conn.on('close', () => { if (ws.readyState === 1) { ws.readyState = 3; ws.emit('close'); } });
      conn.on('error', () => {});
      hostMod.hostConnection(ws);
    });
  });
  // si se corta la conexión con el servidor de emparejamiento, se reconecta para que puedan entrar más jugadores
  p.on('disconnected', () => { if (!p.destroyed) try { p.reconnect(); } catch { /* sigue sin red */ } });
  p.on('error', () => {});
  hostPeer = p;
}
// el anfitrión también juega en su propia sala: conexión directa en memoria
function playLocally(sock) {
  const ws = hostSideConn(s => queueMicrotask(() => sock._msg(s)), () => sock._ended());
  hostMod.hostConnection(ws, { local: true });
  sock._open(s => queueMicrotask(() => ws.emit('message', s)), () => { if (ws.readyState === 1) { ws.readyState = 3; ws.emit('close'); } });
}
// unirse a la sala de otro
async function joinHost(id, sock, wait = 15000, relay = false) {
  if (joinPeer && joinRelay !== relay) { try { joinPeer.destroy(); } catch { /* nada */ } joinPeer = null; }
  joinPeer = joinPeer && !joinPeer.destroyed ? joinPeer : await newPeer(null, relay);
  joinRelay = relay;
  await new Promise((ok, ko) => {
    const conn = joinPeer.connect(id, { reliable: true, serialization: 'raw' });
    const end = e => { clearTimeout(t); joinPeer.off('error', onErr); if (e) ko(e); };
    const t = setTimeout(() => { end({ type: 'timeout' }); try { conn.close(); } catch { /* nada */ } }, wait);
    const onErr = e => { if (e.type === 'peer-unavailable') end(e); };
    joinPeer.on('error', onErr);
    conn.on('open', () => {
      end(null); joinConn = conn;
      conn.on('data', d => sock._msg(d));
      conn.on('close', () => sock._ended());
      conn.on('error', () => {});
      sock._open(s => conn.send(s), () => conn.close());
      ok();
    });
  });
}

function errorText(e, kind) {
  const code = kind.code || kind.room || '';
  switch (e && e.type) {
    case 'unavailable-id': return `El código ${code} ya lo está usando otra sala. Elige otro o genera uno al azar.`;
    case 'peer-unavailable': return `No hay ninguna sala con el código ${code}. Revisa el código o crea una sala.`;
    case 'timeout': return 'No se pudo conectar con la sala: la sala existe, pero vuestras redes no dejan conectar directamente (pasa en redes de colegio, empresa o datos móviles). Prueba otra red o que cree la sala otro jugador.';
    case 'browser-incompatible': return 'Este navegador no permite partidas en red (WebRTC). Prueba con Chrome, Edge o Firefox actualizados.';
    case 'no-peerjs': return 'No se ha podido cargar el sistema de partidas en red. Recarga la página.';
    case 'invalid-id': return 'Ese código de sala no es válido. Usa solo letras y números.';
    default: return 'No se pudo conectar con el sistema de partidas en red (PeerJS). Comprueba tu conexión a internet.';
  }
}

// primero se intenta la conexión directa; si la red no la deja (colegio, empresa...), se repite solo por el reenvío
async function joinOrRelay(id, sock) {
  try { await joinHost(id, sock, 9000); }
  catch (e) {
    if (e.type !== 'timeout' || sock.readyState !== 0) throw e;
    if (sock.onnote) sock.onnote('Tu red no deja conectar directo: probando por el servidor de reenvío…');
    await joinHost(id, sock, 16000, true);
  }
}

// kind: { public: modo } | { create: true, code } | { room: código }
export function openSocket(kind) {
  const sock = new Sock();
  (async () => {
    try {
      if (kind.training) {   // entrenamiento: sala propia, sin conexión con nadie
        hostMod = hostMod || await import('./host.js'); hostMod.startHostLoop(); playLocally(sock);
      } else if (kind.public) {
        const id = peerId = publicPeerId(kind.public);
        try { await joinOrRelay(id, sock); }
        catch (e) {
          if (e.type !== 'peer-unavailable') throw e;
          // nadie ha abierto todavía la sala pública de este modo: la abre este navegador
          try { await becomeHost(id); playLocally(sock); }
          catch (e2) { if (e2.type === 'unavailable-id') await joinHost(id, sock); else throw e2; }   // otro la abrió a la vez
        }
      } else if (kind.create) {
        await becomeHost(peerId = roomPeerId(kind.code)); playLocally(sock);
      } else {
        await joinOrRelay(peerId = roomPeerId(kind.room), sock);
      }
    } catch (e) { closeNet(); sock._fail(errorText(e, kind)); }
  })();
  return sock;
}
export const isHosting = () => !!hostPeer;
export const roomPeer = () => peerId;
const nap = ms => new Promise(r => setTimeout(r, ms));
// relevo: se intenta volver a la misma sala; si nadie la tiene y te toca (pasado hostAfter ms), la abres tú con la copia
export function resumeSocket(id, backup, hostAfter, deadline = 60000) {
  const sock = new Sock(), t0 = Date.now();
  closeNet(); peerId = id;
  (async () => {
    while (Date.now() - t0 < deadline && sock.readyState === 0) {
      try { await joinHost(id, sock, 6000); return; }
      catch (e) { if (joinPeer && !joinPeer.destroyed && e.type !== 'peer-unavailable' && e.type !== 'timeout') { try { joinPeer.destroy(); } catch { /* nada */ } joinPeer = null; } }
      if (sock.readyState !== 0) return;
      if (backup && Date.now() - t0 >= hostAfter) {
        try {
          await becomeHost(id);
          if (sock.readyState !== 0) { closeNet(); return; }   // ya se había salido
          hostMod.restoreRoom(backup);
          if (joinPeer && !joinPeer.destroyed) try { joinPeer.destroy(); } catch { /* nada */ }
          joinPeer = null;
          playLocally(sock);
          return;
        } catch { /* la sala ya la ha abierto otro (o el servidor aún guarda la del anfitrión anterior) */ }
      }
      await nap(1200);
    }
    if (sock.readyState === 0) { closeNet(); sock._fail('No se pudo seguir la partida: nadie ha podido hacer de anfitrión.'); }
  })();
  return sock;
}
// salir: se cierra todo (si eras el anfitrión, la sala se acaba para los demás)
export function closeNet() {
  for (const p of [hostPeer, joinPeer]) if (p && !p.destroyed) try { p.destroy(); } catch { /* ya cerrado */ }
  hostPeer = joinPeer = null; joinConn = null; joinRelay = false;
  if (hostMod) hostMod.stopHostLoop();
}

// ---------- estado de la conexión en partida: ping y si va directa o por el reenvío ----------
// { kind: 'host' } si eres el anfitrión; si no, { kind: 'direct' | 'relay', rtt } leyendo las estadísticas de WebRTC
export async function connStats() {
  if (hostPeer && (!joinConn || !joinConn.open)) return { kind: 'host' };
  const pc = joinConn && joinConn.peerConnection;
  if (!pc || !joinConn.open) return null;
  try {
    const st = await pc.getStats(); let pair = null;
    st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
    if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded' && !pair) pair = r; });
    if (!pair) return null;
    const local = st.get(pair.localCandidateId), remote = st.get(pair.remoteCandidateId);
    const relay = (local && local.candidateType === 'relay') || (remote && remote.candidateType === 'relay');
    return { kind: relay ? 'relay' : 'direct', rtt: pair.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null };
  } catch { return null; }
}

// ---------- prueba de conexión (Ajustes > Red) ----------
// 1) ¿llega al servidor que empareja las salas (PeerJS)?  2) ¿qué caminos ofrece esta red?
// host = red local, srflx = salida a internet por UDP (conexión directa posible), relay = servidor de reenvío
export async function testConnection() {
  const out = { signal: false, host: false, srflx: false, relay: false, relayTcp: false };
  const sig = (async () => {
    try { const p = await Promise.race([newPeer(), nap(8000).then(() => { throw new Error('t'); })]); out.signal = true; try { p.destroy(); } catch { /* nada */ } }
    catch { out.signal = false; }
  })();
  const ice = (async () => {
    if (!window.RTCPeerConnection) return;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.createDataChannel('prueba');
    await new Promise(async done => {
      const t = setTimeout(done, 7000);
      pc.onicecandidate = e => {
        if (!e.candidate) { clearTimeout(t); done(); return; }
        const c = e.candidate.candidate || '', type = (c.match(/ typ (\w+)/) || [])[1];
        if (type === 'host') out.host = true;
        if (type === 'srflx' || type === 'prflx') out.srflx = true;
        if (type === 'relay') { out.relay = true; if (/ tcp /i.test(c) || /tcp|tls/i.test(e.candidate.relayProtocol || '')) out.relayTcp = true; }
      };
      try { await pc.setLocalDescription(await pc.createOffer()); } catch { clearTimeout(t); done(); }
    });
    try { pc.close(); } catch { /* nada */ }
  })();
  await Promise.all([sig, ice]);
  return out;
}
