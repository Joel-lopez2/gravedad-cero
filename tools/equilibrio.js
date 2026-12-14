// Mide el equilibrio de las armas: juega muchas partidas de «Todos contra todos» solo con bots (sin navegador,
// con un reloj simulado) y cuenta los derribos y las muertes de quien lleva cada arma.
// Uso: npm run equilibrio            (por defecto 40 partidas de 5 minutos)
//      npm run equilibrio -- 80      (otro número de partidas)
import { mock } from 'node:test';
mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_700_000_000_000 });
const host = await import('../public/host.js');
const { WEAPONS, MAPS } = await import('../public/shared.js');

const GAMES = +process.argv[2] || 40, MINUTES = 5;
function fakeConn() {
  const h = {}, got = [];
  const ws = { readyState: 1, got, send: s => got.push(JSON.parse(s)), close() {}, on: (ev, fn) => { (h[ev] = h[ev] || []).push(fn); return ws; },
    say: m => (h.message || []).forEach(f => f(JSON.stringify(m))) };
  return ws;
}
const stat = {};   // por arma: derribos, muertes, partidas jugadas por un bot con ella, puntos
const row = w => (stat[w] = stat[w] || { kills: 0, deaths: 0, games: 0, wins: 0 });
const maps = Object.keys(MAPS);
for (let g = 0; g < GAMES; g++) {
  host.startHostLoop();
  const ws = fakeConn();
  host.hostConnection(ws, { local: true });
  ws.say({ t: 'join', create: true, code: 'EQ' + g, name: 'Mirón', level: 1 });
  const room = () => [...ws.got].reverse().find(m => m.t === 'room');
  ws.say({ t: 'settings', settings: { ...room().settings, mode: 'ffa', bots: true, maxPlayers: 8, minutes: MINUTES, killTarget: 999, difficulty: 'hard', map: maps[g % maps.length] } });
  ws.say({ t: 'start' });
  const meId = ws.got.find(m => m.t === 'welcome').id;
  const t0 = ws.got.length;
  for (let t = 0; t < (MINUTES * 60 + 2) * 1000; t += 100) mock.timers.tick(100);
  const ended = ws.got.find(m => m.t === 'room' && m.state === 'ended');
  const players = (ended || room()).players;
  // arma principal de cada bot: la que más veces ha llevado en la mano durante la partida
  const seen = new Map();
  for (const m of ws.got.slice(t0)) {
    const add = (id, w) => { const c = seen.get(id) || {}; c[w] = (c[w] || 0) + 1; seen.set(id, c); };
    if (m.t === 'wpn') add(m.id, m.w);
    if (m.t === 'room') for (const p of m.players) if (p.bot) add(p.id, p.weapon);
  }
  const gun = new Map(players.filter(p => p.bot).map(p => { const c = seen.get(p.id) || { blaster: 1 }; return [p.id, Object.keys(c).sort((x, y) => c[y] - c[x])[0]]; }));
  for (const w of gun.values()) row(w).games++;
  for (const m of ws.got.slice(t0)) {
    if (m.t !== 'kill' || m.v === meId || m.k === meId) continue;
    if (m.k && gun.has(m.k)) row(gun.get(m.k)).kills++;
    if (gun.has(m.v)) row(gun.get(m.v)).deaths++;
  }
  const best = (ended?.results || []).filter(r => r.id !== meId)[0];
  if (best && gun.has(best.id)) row(gun.get(best.id)).wins++;
  host.stopHostLoop();
  process.stdout.write(`\rPartida ${g + 1} de ${GAMES}`);
}
console.log('\n');
const list = Object.entries(stat).map(([w, s]) => ({ w, ...s, kpg: s.kills / s.games, kd: s.kills / Math.max(1, s.deaths), wr: s.wins / s.games }));
const avg = list.reduce((a, r) => a + r.kpg, 0) / list.length;
list.sort((a, b) => b.kpg - a.kpg);
console.log('| Arma | Partidas | Derribos por partida | Derribos / muertes | Victorias | Respecto a la media |');
console.log('|---|---|---|---|---|---|');
for (const r of list) console.log(`| ${WEAPONS[r.w]?.name || r.w} | ${r.games} | ${r.kpg.toFixed(1)} | ${r.kd.toFixed(2)} | ${(r.wr * 100).toFixed(0)} % | ${r.kpg >= avg ? '+' : ''}${((r.kpg / avg - 1) * 100).toFixed(0)} % |`);
