// Prueba de una partida entera con bots, sin navegador: se ejecuta host.js (la lógica del anfitrión) con un reloj
// simulado, así un par de minutos de juego pasan en un momento. Comprueba en cada modo que no falla nada,
// que llegan las posiciones, que hay derribos y que la partida termina y vuelve a la sala.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_700_000_000_000 });
const host = await import('../public/host.js');

// una conexión falsa: guarda lo que manda el anfitrión y deja enviarle mensajes
function fakeConn() {
  const h = {}, got = [];
  const ws = {
    readyState: 1, got,
    send: s => got.push(JSON.parse(s)),
    close: () => { ws.readyState = 3; (h.close || []).forEach(f => f()); },
    on: (ev, fn) => { (h[ev] = h[ev] || []).push(fn); return ws; },
    say: m => (h.message || []).forEach(f => f(JSON.stringify(m))),
  };
  return ws;
}
const advance = ms => { for (let t = 0; t < ms; t += 100) mock.timers.tick(100); };
const lastRoom = ws => [...ws.got].reverse().find(m => m.t === 'room');

for (const mode of ['ffa', 'tdm', 'ctf', 'gun', 'waves']) {
  test(`partida de ${mode} con bots: arranca, se juega y termina`, () => {
    host.startHostLoop();
    const ws = fakeConn();
    host.hostConnection(ws, { local: true });
    ws.say({ t: 'join', create: true, code: `T${mode.toUpperCase()}`.slice(0, 6), name: 'Prueba', level: 1, loadout: { weapon: 'blaster', ability: 'charge' } });
    assert.ok(ws.got.some(m => m.t === 'welcome'), 'el anfitrión da la bienvenida');
    ws.say({ t: 'settings', settings: { ...lastRoom(ws).settings, mode, bots: true, maxPlayers: 6, minutes: 2, killTarget: 5, difficulty: 'hard', map: 'random' } });
    ws.say({ t: 'start' });
    assert.equal(lastRoom(ws).state, 'playing', 'la partida empieza');
    const map = lastRoom(ws).settings.map;
    assert.ok(map && map !== 'random', 'con mapa aleatorio sale un mapa de verdad');

    advance(30_000);
    assert.ok(ws.got.filter(m => m.t === 'snap').length > 200, 'llegan posiciones unas 20 veces por segundo');
    assert.ok(ws.got.some(m => m.t === 'shot' || m.t === 'zap' || m.t === 'beam'), 'los bots disparan');

    // como mucho los 2 minutos de la partida (en oleadas puede durar más: basta con que no falle)
    if (mode !== 'waves') {
      advance(100_000);
      assert.ok(ws.got.some(m => m.t === 'kill'), 'hay derribos');
      const ended = ws.got.find(m => m.t === 'room' && m.state === 'ended');
      assert.ok(ended, 'la partida termina');
      assert.ok(Array.isArray(ended.results) && ended.results.length >= 2, 'hay resultados');
      advance(17_000);
      assert.equal(lastRoom(ws).state, 'lobby', 'se vuelve a la sala');
    } else {
      advance(60_000);
      assert.ok(ws.got.some(m => m.t === 'wave'), 'llegan avisos de oleada');
    }
    host.stopHostLoop();
  });
}

test('espectador: entra en una sala llena sin ocupar sitio', () => {
  host.startHostLoop();
  const a = fakeConn();
  host.hostConnection(a, { local: true });
  a.say({ t: 'join', create: true, code: 'LLENA', name: 'Admin', level: 1 });
  a.say({ t: 'settings', settings: { ...lastRoom(a).settings, maxPlayers: 2 } });
  const b = fakeConn(); host.hostConnection(b); b.say({ t: 'join', room: 'LLENA', mustExist: true, name: 'Dos', level: 1 });
  const c = fakeConn(); host.hostConnection(c); c.say({ t: 'join', room: 'LLENA', mustExist: true, name: 'Tres', level: 1 });
  assert.ok(c.got.some(m => m.t === 'error' && m.full), 'la sala llena lo avisa');
  const d = fakeConn(); host.hostConnection(d); d.say({ t: 'join', room: 'LLENA', watch: true, name: 'Profe', level: 1 });
  assert.ok(d.got.some(m => m.t === 'welcome' && m.watch), 'el espectador entra');
  assert.equal(lastRoom(a).players.length, 2, 'no ocupa sitio');
  assert.equal(lastRoom(a).watchers, 1);
  host.stopHostLoop();
});
