// Lógica de la partida (antes era el servidor Node). Ahora la ejecuta el navegador del anfitrión: quien crea la sala
// (o abre la sala pública de un modo). Los demás se conectan a él con PeerJS y reciben lo mismo que antes del servidor.
// Una conexión es cualquier objeto con send(texto), close(), readyState y on('message' | 'close' | 'error').
import {
  TICK, PLAYER_R, MAX_HP, RESPAWN_MS, BLASTER, CHARGE, MOVE, SPECIES, COLORS, DEFAULT_SETTINGS, MAPS,
  HEAD, BODY, streakBuff, rotate, buildMap, buildDebris, DEBRIS, pushOut, segSphere, segAsteroids, add, sub, scale, dot, len, dist, norm, quatLookDir,
  MODES, CTF, modeGoal, WEAPONS, ABILITIES, validLoadout, fitLoadout, nearestSurface, FLOOR_Y, FLOOR_R, HAZ, GEYSER, geyserOn, devilPos, spinRing, throughRing,
  XP, levelFromXp, UNLOCKS, colorLevel, CAPS, DIFFICULTY, ALIENS, WAVES, GUN_ORDER, QUICK_CHAT,
} from './shared.js';
import { every } from './ticker.js';   // reloj que sigue a su ritmo aunque la pestaña del anfitrión no se vea

const MAX_ROOMS = 20, MSG_PER_SEC = 120, MSG_BURST = 240, CHATTY_PER_SEC = 4;
// nombre visible: sin caracteres de control ni espacios de sobra
const cleanName = n => String(n || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Piloto';
const rooms = new Map();
const BOT_WEAPONS = ['blaster', 'sniper', 'shotgun', 'singularity', 'medusa', 'prism', 'eel'];
// hasta qué distancia dispara un bot con cada arma
const BOT_RANGE = { blaster: 70, sniper: 999, shotgun: 18, singularity: 34, medusa: 45, prism: 75, eel: 27 };
const BOT_DIST = { shotgun: [6, 12], eel: [9, 18], sniper: [32, 50] };   // dónde se coloca según su arma principal
// arma que lleva en la mano alguien ahora mismo; se avisa a todos para que la vean cambiar
function holdWeapon(room, p, w) { if (p.curW === w) return; p.curW = w; bcast(room, { t: 'wpn', id: p.id, w }); }
// el arma principal de un bot nuevo: la que menos bots lleven (así nunca van todos iguales)
function rareWeapon(room) {
  const n = Object.fromEntries(BOT_WEAPONS.map(w => [w, Math.random() * 0.5]));
  for (const p of room.players.values()) if (p.bot && p.loadout) n[p.loadout.weapon]++;
  return BOT_WEAPONS.reduce((a, b) => (n[b] < n[a] ? b : a));
}
let nextId = 1, nextShot = 1;
const ACCESSORIES = ['none', 'cape', 'hat', 'crown', 'goggles'];
const BOT_NAMES = ['Bigotes', 'Cometa', 'Pelusa', 'Turrón', 'Chispa', 'Nube', 'Garbanzo', 'Polvorón', 'Trufa', 'Canela', 'Mochi', 'Piñón'];

const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
const bcast = (room, m) => {
  const s = JSON.stringify(m);
  for (const p of room.players.values()) if (!p.bot && p.ws.readyState === 1) p.ws.send(s);
  if (room.watchers) for (const w of room.watchers) if (w.ws.readyState === 1) w.ws.send(s);   // espectadores: lo ven todo, no juegan
};
const r2 = v => Math.round(v * 100) / 100;
const now = () => Date.now();
const MAX_MOVE_SPEED = 75;
// experiencia ganada en la partida: se suma aquí y se avisa al jugador ("+100 Derribo")
function giveXp(p, n, why) {
  if (!p || p.bot || !n || p.noXp) return;
  p.mxp = (p.mxp || 0) + n;
  send(p.ws, { t: 'xpg', n, why });
}
// nivel de la cuenta y lo que tiene desbloqueado (los invitados sin cuenta, nivel 1)
const levelOf = p => p.level || 1;
const canSpecies = (p, s) => SPECIES.includes(s) && (UNLOCKS.species[s] || 1) <= levelOf(p);
const canAccessory = (p, a) => ACCESSORIES.includes(a) && (UNLOCKS.accessory[a] || 1) <= levelOf(p);
const canSkin = (p, s) => typeof s === 'string' && UNLOCKS.skin[s] !== undefined && UNLOCKS.skin[s] <= levelOf(p);
const canTrail = (p, s) => typeof s === 'string' && UNLOCKS.trail[s] !== undefined && UNLOCKS.trail[s] <= levelOf(p);
const canColor = (p, c) => COLORS.includes(c) && colorLevel(COLORS.indexOf(c)) <= levelOf(p);   // u/s: lanzadera 38, explosiones y empujones más; por encima, imposible

function newRoom(code) {
  return { code, players: new Map(), settings: { ...DEFAULT_SETTINGS }, state: 'lobby', adminId: null,
    map: buildMap(DEFAULT_SETTINGS.map), debris: [], shots: new Map(), endsAt: 0, results: null, timer: null,
    score: { red: 0, blue: 0 }, flags: null, winnerTeam: null };
}

// ---------- equipos ----------
const isTeamMode = room => !!(MODES[room.settings.mode] && MODES[room.settings.mode].team);
const teamCount = (room, t) => [...room.players.values()].filter(p => p.team === t).length;
const isGun = room => room.settings.mode === 'gun';
const EMOTES = ['wave', 'cheer', 'dance', 'laugh'];
const isCoop = room => !!(MODES[room.settings.mode] && MODES[room.settings.mode].coop);
const smallerTeam = room => isCoop(room) ? 'blue' :  (teamCount(room, 'red') <= teamCount(room, 'blue') ? 'red' : 'blue');
const enemiesOf = (room, a, b) => a !== b && (!isTeamMode(room) || !a.team || a.team !== b.team);
// reparte: cada persona conserva su equipo si lo tiene; los bots y los que no tienen equipo igualan los dos bandos
function balanceTeams(room) {
  if (!isTeamMode(room)) { for (const p of room.players.values()) p.team = null; return; }
  if (isCoop(room)) { for (const p of room.players.values()) p.team = p.al ? 'red' : 'blue'; return; }
  for (const p of room.players.values()) if (!p.bot && !p.team) p.team = smallerTeam(room);
  for (const p of room.players.values()) if (p.bot) p.team = null;
  for (const p of room.players.values()) if (p.bot) p.team = smallerTeam(room);
}
function resetModeState(room) {
  room.score = { red: 0, blue: 0 }; room.winnerTeam = null;
  room.flags = room.settings.mode === 'ctf' ? {
    red: { st: 'home', p: [...room.map.bases.red], carrier: null, droppedAt: 0 },
    blue: { st: 'home', p: [...room.map.bases.blue], carrier: null, droppedAt: 0 },
  } : null;
}

function humans(room) { return [...room.players.values()].filter(p => !p.bot); }

// ---------- partidas públicas: emparejamiento por modo, sin admin, empiezan solas ----------
const PUBLIC_WAIT = 8000;   // espera en la sala antes de empezar (para que entre más gente)
const MAP_IDS = Object.keys(MAPS);
function findPublicRoom(mode) {
  for (const r of rooms.values()) {
    if (r.public && r.settings.mode === mode && r.state !== 'ended' && humans(r).length < r.settings.maxPlayers) return r;
  }
  let code;
  do { code = 'P' + Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, '0'); } while (rooms.has(code));
  const room = newRoom(code);
  room.public = true;
  Object.assign(room.settings, { mode, bots: true, maxPlayers: mode === 'waves' ? 6 : 8, map: MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] });
  rooms.set(code, room);
  return room;
}
function schedulePublicStart(room) {
  if (!room.public || room.state !== 'lobby' || room.startTimer) return;
  room.startsAt = now() + PUBLIC_WAIT;
  room.startTimer = setTimeout(() => { room.startTimer = null; room.startsAt = 0; if (rooms.has(room.code) && room.state === 'lobby') startMatch(room); }, PUBLIC_WAIT);
}

function roomInfo(room) {
  return {
    t: 'room', code: room.code, state: room.state, settings: room.settings, adminId: room.adminId, endsAt: room.endsAt,
    results: room.results, score: room.score, winnerTeam: room.winnerTeam, wave: room.wave ? { n: room.wave.n, total: WAVES.list.length, won: room.wave.won } : null,
    public: !!room.public, training: !!room.training, hostId: room.hostId || null, watchers: (room.watchers || []).length, caps: (room.caps || []).map(c => (c.at ? [c.k] : [c.k, ...c.p.map(r2)])), startsIn: room.startsAt ? Math.max(0, room.startsAt - now()) : 0,
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, weapon: p.curW || (p.loadout || {}).weapon || 'blaster', species: p.species, color: p.color, accessory: p.accessory || 'none', skin: p.skin || 'none', trail: p.trail || 'none', bot: p.bot, kills: p.kills, deaths: p.deaths, assists: p.assists || 0, team: p.team || null, gl: p.gl || 0, ...(p.al ? { al: p.al, mh: p.mh, sc: p.sc } : {}) })),
  };
}

function makePlayer(o) {
  return { hp: MAX_HP, alive: false, kills: 0, deaths: 0, assists: 0, p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0],
    lastFire: 0, ammo: BLASTER.ammo, reloadUntil: 0, specialAt: 0, respawnAt: 0, thrust: 0, grab: 0,
    loadout: { weapon: 'blaster', ability: 'charge' }, ammoBy: {}, reloadBy: {}, lastFireBy: {}, bubble: 0, bubbleUntil: 0, ...o };
}

function addBot(room) {
  const used = new Set([...room.players.values()].map(p => p.name));
  const name = BOT_NAMES.find(n => !used.has(n)) || 'Bot ' + nextId;
  const usedC = new Set([...room.players.values()].map(p => p.color));
  const bot = makePlayer({
    id: nextId++, bot: true, name, species: SPECIES[Math.floor(Math.random() * SPECIES.length)],
    color: COLORS.find(c => !usedC.has(c)) || COLORS[0],
    accessory: ACCESSORIES[Math.floor(Math.random() * 4)],
    skin: Math.random() < 0.25 ? ['gold', 'neon', 'ice', 'lava'][Math.floor(Math.random() * 4)] : 'none',
    trail: Math.random() < 0.2 ? ['comet', 'fire'][Math.floor(Math.random() * 2)] : 'none',
    ai: { target: null, wander: null, strafe: Math.random() < 0.5 ? 1 : -1, think: 0, burst: 0, skill: 0.75 + Math.random() * 0.25 },
    loadout: { weapon: rareWeapon(room), ability: (r => (r < 0.45 ? 'charge' : r < 0.7 ? 'shield' : r < 0.88 ? 'mine' : 'dash'))(Math.random()) },
  });
  if (isTeamMode(room)) bot.team = smallerTeam(room);
  room.players.set(bot.id, bot);
  return bot;
}

function fillBots(room) {
  if (room.state !== 'playing') return;
  if (isCoop(room)) return fillAllies(room);
  const max = room.settings.maxPlayers;
  if (room.settings.bots) {
    while (room.players.size < max) spawn(room, addBot(room));
  }
  // si sobran (entra una persona), quita bots
  for (const p of [...room.players.values()]) {
    if (room.players.size <= max) break;
    if (p.bot) { room.players.delete(p.id); bcast(room, { t: 'left', id: p.id }); }
  }
}

function spawn(room, p) {
  // cada uno lleva una sola arma; los bots cambian de una vida a otra y las personas, en la Armería
  if (p.bot) { if (p.deaths && !p.ai.dummy && !p.al) p.loadout.weapon = rareWeapon(room); p.curW = p.loadout.weapon; } else if (!p.curW) p.curW = p.loadout.weapon;
  if (isGun(room)) { p.curW = GUN_ORDER[Math.min(p.gl || 0, GUN_ORDER.length - 1)]; p.loadout = { ...p.loadout, weapon: p.curW }; }   // carrera de armas: la que toque
  p.dmgUntil = 0; p.lastW = null; p.stunUntil = 0; p.ammoBy = {}; p.reloadBy = {}; p.lastFireBy = {}; p.bubble = 0; p.bubbleUntil = 0;
  if (room.settings.mode === 'ctf' && p.team) {
    // cerca de su base, a un lado al azar, fuera de las rocas
    const b = room.map.bases[p.team];
    const dir = norm([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]);
    let q = add(b, scale(dir, 6 + Math.random() * 5));   // a unos pasos de la bandera, sin taparla
    for (let k = 0; k < 20; k++) q = pushOut(room.map.asteroids, q, PLAYER_R + 2).p;
    p.p = q; p.v = [0, 0, 0]; p.q = quatLookDir(norm(scale(q, -1)));
    p.hp = MAX_HP; p.alive = true; p.ammo = BLASTER.ammo; p.reloadUntil = 0; p.grab = 0; p.shield = 0; p.streak = 0;
    if (p.hurtBy) p.hurtBy.clear();
    if (p.ai) { p.ai.mode = null; p.ai.modeT = 0; }
    p.spawnedAt = now();
    bcast(room, { t: 'spawn', id: p.id, p: p.p, q: p.q, w: p.curW });
    return;
  }
  const others = [...room.players.values()].filter(o => o !== p && o.alive && enemiesOf(room, o, p));
  let best = room.map.spawns[0], bestD = -1;
  for (const s of room.map.spawns) {
    const d = others.length ? Math.min(...others.map(o => dist(o.p, s))) : Math.random() * 100;
    if (d > bestD) { bestD = d; best = s; }
  }
  if (p.al) best = alienSpot(room, others);
  p.p = [...best]; p.v = [0, 0, 0];
  p.q = quatLookDir(norm(scale(best, -1)));   // mirando al centro del mapa
  p.hp = p.mh || MAX_HP; p.alive = true; p.ammo = BLASTER.ammo; p.reloadUntil = 0; p.grab = 0; p.shield = 0; p.streak = 0;
  if (p.hurtBy) p.hurtBy.clear();
  if (p.ai) { p.ai.mode = null; p.ai.modeT = 0; }
  p.spawnedAt = now();
  bcast(room, { t: 'spawn', id: p.id, p: p.p, q: p.q, w: p.curW });
}

function startMatch(room) {
  room.state = 'playing';
  if (room.settings.randMap && !room.public) {   // mapa aleatorio: uno distinto del de la partida anterior
    const pool = MAP_IDS.filter(id => id !== room.settings.map);
    room.settings.map = pool[Math.floor(Math.random() * pool.length)];
  }
  room.map = buildMap(room.settings.map);
  room.debris = buildDebris(room.map);
  room.shots.clear(); room.results = null; room.mines = []; room.rec = []; room.recShots = []; room.lastKill = null;
  room.endsAt = now() + (isCoop(room) ? WAVES.minutes : room.settings.minutes) * 60000;
  for (const p of room.players.values()) { p.kills = 0; p.deaths = 0; p.assists = 0; p.bestStreak = 0; p.mxp = 0; p.mheads = 0; p.gl = 0; }
  resetModeState(room);
  room.wave = isCoop(room) ? newWaves(room) : null;
  resetHazards(room);
  resetCaps(room);
  balanceTeams(room);
  bcast(room, roomInfo(room));
  for (const p of room.players.values()) spawn(room, p);
  fillBots(room);
  balanceTeams(room);
  bcast(room, roomInfo(room));
}

function endMatch(room) {
  if (room.state !== 'playing') return;
  room.state = 'ended';
  if (isTeamMode(room)) {
    if (room.wave) room.score = room.wave.won ? { red: 0, blue: 1 } : { red: 1, blue: 0 };
    const r = room.score.red, b = room.score.blue;
    room.winnerTeam = r > b ? 'red' : b > r ? 'blue' : 'draw';
  }
  // por equipos: primero el equipo ganador, y dentro de cada equipo por derribos
  const teamRank = t => (room.winnerTeam && room.winnerTeam !== 'draw' ? (t === room.winnerTeam ? 0 : 1) : 0);
  room.results = [...room.players.values()].filter(p => !p.al)   // en las oleadas, solo los pilotos
    .sort((a, b) => teamRank(a.team) - teamRank(b.team) || (b.gl || 0) - (a.gl || 0) || b.kills - a.kills || a.deaths - b.deaths)
    .map(p => ({ id: p.id, name: p.name, color: p.color, species: p.species, accessory: p.accessory || 'none', kills: p.kills, deaths: p.deaths, assists: p.assists || 0, bot: p.bot, gl: p.gl || 0, best: p.bestStreak || 0, team: room.wave ? null : p.team || null }));
  bcast(room, roomInfo(room));
  const replay = sendReplay(room);
  awardMatch(room);
  clearTimeout(room.timer);
  room.timer = setTimeout(() => {
    room.state = 'lobby'; room.shots.clear();
    for (const p of [...room.players.values()]) if (p.bot) room.players.delete(p.id);
    for (const p of room.players.values()) { p.alive = false; }
    if (room.public) {   // la siguiente partida pública cambia de mapa y vuelve a empezar sola
      room.settings.map = MAP_IDS[(MAP_IDS.indexOf(room.settings.map) + 1) % MAP_IDS.length];
      schedulePublicStart(room);
    }
    bcast(room, roomInfo(room));
  }, 10000 + (replay ? 6000 : 0));
}

// experiencia y estadísticas de la partida: el anfitrión se las manda a cada jugador, y cada uno las guarda en su cuenta
function awardMatch(room) {
  if (room.training) return;
  const team = isTeamMode(room), top = room.results && room.results[0];
  for (const p of room.players.values()) {
    if (p.bot) continue;
    const won = team ? room.winnerTeam === p.team : !!(top && top.id === p.id);
    const parts = [['Jugar la partida', XP.play], ['En partida', p.mxp || 0], won && ['Victoria', XP.win]].filter(x => x && x[1]);
    const gain = parts.reduce((a, x) => a + x[1], 0);
    send(p.ws, { t: 'xp', gain, parts, won, stats: { kills: p.kills, deaths: p.deaths, assists: p.assists || 0, best: p.bestStreak || 0, heads: p.mheads || 0, minutes: room.wave ? Math.round((now() - room.wave.t0) / 60000) : room.settings.minutes || 0 } });
  }
}

// ---------- daño ----------
function damage(room, target, amount, byId, weapon, head = false) {
  if (!target.alive || amount <= 0) return;
  if (now() - (target.spawnedAt || 0) < 1500) return;   // protección breve al reaparecer
  // potenciador de daño según la racha de quien dispara
  const shooter = room.players.get(byId);
  if (shooter && shooter !== target && !enemiesOf(room, shooter, target)) return;   // sin fuego amigo
  if (shooter && shooter !== target) amount *= streakBuff(shooter.streak || 0).dmg * (now() < (shooter.dmgUntil || 0) ? CAPS.dmg.mult : 1);
  if (shooter && shooter.bot && !target.bot) amount *= diffOf(room).dmg * (shooter.al ? ALIENS[shooter.al].dmg : 1);   // dificultad: solo cambia lo que los bots hacen a las personas
  if (shooter && shooter.bot && !shooter.al && target.al) amount *= 0.7;   // los bots aliados ayudan, pero no lo hacen todo
  // la burbuja de la habilidad de escudo absorbe primero
  if (target.bubble > 0 && now() < target.bubbleUntil) { const b = Math.min(target.bubble, amount); target.bubble -= b; amount -= b; if (amount <= 0) { bcast(room, { t: 'hit', id: target.id, by: byId, hp: Math.round(target.hp), sh: Math.round(target.shield || 0), dmg: 0, head: 0, bub: 1 }); return; } }
  // el escudo de racha se gasta antes que la vida
  const absorbed = Math.min(target.shield || 0, amount);
  target.shield = (target.shield || 0) - absorbed;
  target.hp = Math.max(0, target.hp - (amount - absorbed));
  // quién le ha hecho daño y cuándo (para las asistencias)
  if (byId && byId !== target.id) (target.hurtBy = target.hurtBy || new Map()).set(byId, now());
  bcast(room, { t: 'hit', id: target.id, by: byId, hp: Math.round(target.hp), sh: Math.round(target.shield), dmg: Math.round(amount), head: head ? 1 : 0 });
  // a veces el bot se gira contra quien le dispara, pero no si ya hay otros dos persiguiéndolo
  if (target.bot && byId && target.ai && target.ai.target !== byId && Math.random() < 0.35 && huntersOf(room, byId, target.id) < 2) {
    target.ai.target = byId; target.ai.react = 0.4 + Math.random() * 0.4;
  }
  if (target.hp <= 0) {
    target.alive = false; target.deaths++; target.respawnAt = now() + RESPAWN_MS;
    target.streak = 0; target.shield = 0;
    const down = room.wave ? waveDeath(room, target) : 0;   // oleadas: 1 = sin vidas, fuera hasta la siguiente
    const killer = room.players.get(byId);
    if (killer && killer !== target) room.lastKill = { t: now(), k: killer.id, v: target.id, at: [...target.p] };
    let ks = 0, mk = 0, buff = null;
    if (killer && killer !== target) {
      killer.kills++;
      // racha: derribos sin caer; multiderribo: derribos seguidos con menos de 4 s entre ellos
      killer.streak = (killer.streak || 0) + 1;
      killer.bestStreak = Math.max(killer.bestStreak || 0, killer.streak);
      killer.multi = now() < (killer.multiUntil || 0) ? (killer.multi || 1) + 1 : 1;
      killer.multiUntil = now() + 4000;
      ks = killer.streak; mk = killer.multi;
      giveXp(killer, target.al ? ALIENS[target.al].xp : XP.kill, target.al === 'reina' ? 'Reina derrotada' : 'Derribo');
      if (head) { giveXp(killer, XP.head, 'Tiro a la cabeza'); killer.mheads = (killer.mheads || 0) + 1; }
      if ([3, 5, 8].includes(ks)) giveXp(killer, XP.streak, `Racha de ${ks}`);
      // al subir de nivel de racha: más daño y escudo extra
      const b = streakBuff(ks);
      if (b.at === ks) {
        killer.shield = Math.max(killer.shield || 0, b.shield);
        buff = { dmg: b.dmg, shield: b.shield };
      }
    }
    // asistencia: haberle hecho daño en los últimos 8 s sin ser quien lo derriba
    const as = [];
    if (target.hurtBy) {
      for (const [id, t] of target.hurtBy) {
        const a = room.players.get(id);
        if (a && a !== killer && a !== target && now() - t < 8000) { a.assists = (a.assists || 0) + 1; as.push(id); giveXp(a, XP.assist, 'Asistencia'); }
      }
      target.hurtBy.clear();
    }
    bcast(room, { t: 'kill', k: killer && killer !== target ? killer.id : null, v: target.id, w: weapon, head: head ? 1 : 0, ks, mk, buff, sh: killer ? Math.round(killer.shield || 0) : 0, as, ...(down ? { dn: 1 } : {}) });
    bcast(room, roomInfo(room));
    if (room.flags) for (const t of ['red', 'blue']) {   // si llevaba una bandera, se le cae
      const f = room.flags[t];
      if (f.st === 'carried' && f.carrier === target.id) { f.st = 'dropped'; f.p = [...target.p]; f.carrier = null; f.droppedAt = now(); bcast(room, { t: 'flag', ev: 'drop', team: t, by: target.id }); }
    }
    if (room.settings.mode === 'tdm' && killer && killer !== target && killer.team) {
      room.score[killer.team]++;
      if (room.score[killer.team] >= modeGoal(room.settings).target) endMatch(room);
    } else if (room.settings.mode === 'ffa' && killer && killer.kills >= room.settings.killTarget) endMatch(room);
    else if (isGun(room) && killer && killer !== target) gunStep(room, killer, target, head);
    // a veces un bot lo celebra con un gesto
    if (killer && killer.bot && !killer.al && killer !== target && room.state === 'playing' && Math.random() < 0.3) bcast(room, { t: 'emote', id: killer.id, e: EMOTES[Math.floor(Math.random() * 4)] });
  }
}


// Carrera de armas: quien derriba pasa a la siguiente arma (con la última, gana); un tiro a la cabeza te baja una
function gunStep(room, killer, target, head) {
  if (head && (target.gl || 0) > 0) target.gl--;
  killer.gl = (killer.gl || 0) + 1;
  if (killer.gl >= GUN_ORDER.length) { killer.gl = GUN_ORDER.length; endMatch(room); return; }
  const w = GUN_ORDER[killer.gl];
  killer.loadout = { ...killer.loadout, weapon: w }; killer.ammoBy = {}; killer.reloadBy = {};
  holdWeapon(room, killer, w);
  bcast(room, roomInfo(room));
}

// ---------- repetición del derribo final: el anfitrión guarda los últimos segundos (posiciones y disparos) ----------
const REC_MS = 4000;
function record(room, shot) {
  if (!room.recShots || room.training) return;
  const t = now(); room.recShots.push({ t, ...shot });
  while (room.recShots.length && t - room.recShots[0].t > REC_MS) room.recShots.shift();
}
function recordFrame(room) {
  if (!room.rec || room.training) return;
  const t = now();
  room.rec.push({ t, p: [...room.players.values()].map(p => [p.id, ...p.p.map(r2), ...p.q.map(v => Math.round(v * 1000) / 1000), p.alive ? 1 : 0]) });
  while (room.rec.length && t - room.rec[0].t > REC_MS) room.rec.shift();
}
// si la partida acaba justo con un derribo, se manda para verlo a cámara lenta antes del podio
function sendReplay(room) {
  const K = room.lastKill;
  if (!K || !room.rec || now() - K.t > 1500 || room.training) return false;
  const t0 = K.t - 2600, f = room.rec.filter(x => x.t >= t0).map(x => ({ t: x.t - t0, p: x.p }));
  if (f.length < 5) return false;
  bcast(room, { t: 'replay', f, s: room.recShots.filter(x => x.t >= t0).map(x => ({ ...x, t: x.t - t0 })), k: { t: K.t - t0, k: K.k, v: K.v, at: K.at.map(r2) } });
  return true;
}

const diffOf = room => DIFFICULTY[room.settings.difficulty] || DIFFICULTY.normal;

// ---------- cápsulas de vida, escudo y daño doble ----------
function capPoint(room) {   // sitio libre, lejos de las rocas y de las otras cápsulas
  const m = room.map; let p = [0, 20, 0];
  for (let k = 0; k < 120; k++) {
    p = scale(norm([Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5]), 14 + Math.random() * 50);
    if (m.floorY !== undefined && p[1] < m.floorY + 6) p[1] = m.floorY + 6 + Math.random() * 14;
    if (nearestSurface(m.asteroids, p).d > 3 && room.caps.every(c => c.at || dist(c.p, p) > 18)) return p;
  }
  return p;
}
function resetCaps(room) {
  room.caps = [];
  if (room.settings.caps && !room.training) for (const k of CAPS.list) room.caps.push({ k, p: capPoint(room), at: 0 });
}
function stepCaps(room) {
  const t = now();
  (room.caps || []).forEach((c, i) => {
    const C = CAPS[c.k];
    if (c.at) { if (t >= c.at) { c.p = capPoint(room); c.at = 0; bcast(room, { t: 'cap', i, k: c.k, p: c.p.map(r2) }); } return; }
    for (const p of room.players.values()) {
      if (!p.alive || p.al || dist(p.p, c.p) > CAPS.radius) continue;
      if (c.k === 'hp') { if (p.hp >= MAX_HP) continue; p.hp = Math.min(MAX_HP, p.hp + C.amount); }   // con la vida llena se queda para otro
      else if (c.k === 'shield') { if ((p.shield || 0) >= C.amount) continue; p.shield = C.amount; }
      else p.dmgUntil = t + C.ms;
      c.at = room.training ? Infinity : t + C.back;
      bcast(room, { t: 'cap', i, k: c.k, by: p.id });
      break;
    }
  });
}
// un bot herido va a por vida; y si hay otra cápsula muy cerca, la coge de paso
function capGoal(room, b) {
  if (b.al) return null;   // los alienígenas no las usan
  let best = null, bd = 45;
  for (const c of room.caps || []) {
    if (c.at || (c.k === 'hp' ? b.hp > MAX_HP * 0.6 : c.k === 'shield' && (b.shield || 0) > 30)) continue;
    const d = dist(c.p, b.p);
    if (d < (c.k === 'hp' ? bd : Math.min(bd, 18))) { bd = d; best = c.p; }
  }
  return best;
}

// ---------- rasgos propios de cada mapa ----------
// Luna: meteoritos y lanzaderas · Marte: tormenta, géiseres y remolinos · Alienígena: portales y setas que rebotan
// Anillo: el anillo gira y caen relámpagos. Los jugadores aplican en su pantalla los empujones de su propio cuerpo
// (géiseres, remolinos, lanzaderas, portales, rebotes); el servidor hace lo mismo con los bots y reparte el daño.
const randIn = (a, b) => a + Math.random() * (b - a);
function resetHazards(room) {
  const t = now(), m = room.map;
  room.hz = { t0: t, ang: 0, pending: [], stormOn: false,
    nextMeteor: m.meteors ? t + randIn(12000, 18000) : 0, nextBolt: m.bolts ? t + randIn(10000, 15000) : 0,
    stormAt: m.storm ? t + HAZ.stormFirst * 1000 : 0, stormEnd: 0 };
  if (m.spin) spinRing(m.asteroids, 0);
}
function floorPoint(m) {   // punto al azar sobre el suelo del planeta, dentro del campo
  for (;;) { const x = randIn(-72, 72), z = randIn(-72, 72); if (Math.hypot(x, z) < 75) return [x, FLOOR_Y - FLOOR_R + Math.sqrt(FLOOR_R * FLOOR_R - x * x - z * z), z]; }
}
function openPoint(m) {    // punto al azar en espacio abierto (para los relámpagos del anillo)
  for (let k = 0; k < 60; k++) {
    const p = [randIn(-70, 70), randIn(-14, 14), randIn(-70, 70)];
    if (len(p) < 78 && nearestSurface(m.asteroids, p).d > 1) return p;
  }
  return [0, 20, 0];
}
function hazardHit(room, h) {
  bcast(room, { t: 'hz', k: h.kind + 'Hit', p: h.p.map(r2), r: h.r });
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    const d = dist(p.p, h.p);
    if (d > h.r) continue;
    const k = 1 - d / h.r, dir = d > 0.01 ? norm(sub(p.p, h.p)) : [0, 1, 0];
    const push = scale(dir, h.push * (0.4 + 0.6 * k));
    if (p.bot) p.v = add(p.v, push); else send(p.ws, { t: 'push', v: push.map(r2) });
    // el relámpago deja paralizado unos segundos (más cuanto más cerca): ni moverse ni disparar
    if (h.kind === 'bolt') {
      const ms = Math.round(HAZ.stunMs * (0.6 + 0.4 * k));
      p.stunUntil = now() + ms;
      bcast(room, { t: 'hz', k: 'stun', id: p.id, ms });
    }
    damage(room, p, h.dmg * (0.35 + 0.65 * k), null, h.w);
  }
}
function stepHazards(room, dt) {
  const m = room.map, hz = room.hz, t = now();
  if (!hz) return;
  const ts = (t - hz.t0) / 1000;
  if (m.spin) { hz.ang = ts * m.spin; spinRing(m.asteroids, hz.ang); }
  if (m.meteors && t >= hz.nextMeteor) {
    hz.nextMeteor = t + randIn(25000, 35000);
    for (let i = 0; i < 3; i++) {
      const p = floorPoint(m), delay = HAZ.meteorWarn + i * 450;
      hz.pending.push({ at: t + delay, kind: 'meteor', p, r: HAZ.meteorR, dmg: HAZ.meteorDmg, push: HAZ.meteorPush, w: 'un meteorito' });
      bcast(room, { t: 'hz', k: 'meteor', p: p.map(r2), d: delay, r: HAZ.meteorR });
    }
  }
  if (m.bolts && t >= hz.nextBolt) {
    hz.nextBolt = t + randIn(16000, 24000);
    for (let i = 0; i < 2; i++) {
      const p = openPoint(m), delay = HAZ.boltWarn + i * 600;
      hz.pending.push({ at: t + delay, kind: 'bolt', p, r: HAZ.boltR, dmg: HAZ.boltDmg, push: HAZ.boltPush, w: 'un relámpago' });
      bcast(room, { t: 'hz', k: 'bolt', p: p.map(r2), d: delay, r: HAZ.boltR });
    }
  }
  if (hz.pending.length) {
    const due = hz.pending.filter(h => t >= h.at);
    if (due.length) { hz.pending = hz.pending.filter(h => t < h.at); for (const h of due) hazardHit(room, h); }
  }
  if (m.storm) {
    if (!hz.stormOn && t >= hz.stormAt) { hz.stormOn = true; hz.stormEnd = t + HAZ.stormLen * 1000; bcast(room, { t: 'hz', k: 'storm', on: 1 }); }
    else if (hz.stormOn && t >= hz.stormEnd) { hz.stormOn = false; hz.stormAt = t + HAZ.stormEvery * 1000; bcast(room, { t: 'hz', k: 'storm', on: 0 }); }
  }
  // los bots también sufren (y aprovechan) el mapa
  for (const b of room.players.values()) if (b.bot && b.alive) envForces(room, b, dt, ts);
}
// empujones del entorno sobre un cuerpo (bots en el servidor; el jugador hace lo mismo en su pantalla)
function envForces(room, b, dt, ts) {
  const m = room.map;
  if (m.geysers) m.geysers.forEach((g, i) => {
    if (!geyserOn(i, ts)) return;
    const dx = b.p[0] - g.p[0], dz = b.p[2] - g.p[2], up = b.p[1] - g.p[1];
    if (Math.hypot(dx, dz) < g.r && up > -1 && up < g.h) b.v[1] = Math.min(b.v[1] + GEYSER.lift * dt, 30);
  });
  if (m.devils) for (let i = 0; i < m.devils; i++) {
    const [x, z] = devilPos(i, ts), dx = b.p[0] - x, dz = b.p[2] - z, d = Math.hypot(dx, dz), up = b.p[1] - FLOOR_Y;
    if (d > HAZ.devilR || up > HAZ.devilH) continue;
    // dentro del remolino la arena frena muchísimo y te arrastra un poco en círculo
    const tx = -dz / (d || 1), tz = dx / (d || 1), k = 1 - d / HAZ.devilR;
    b.v = scale(b.v, Math.max(0, 1 - (1.5 + 3 * k) * dt));
    b.v = add(b.v, scale([tx * 9, 2.5, tz * 9], dt * k));
  }
  if (m.launchers) for (const L of m.launchers) {
    if (throughRing(L, b.p) && (b.launchAt || 0) < now() - 1500) { b.launchAt = now(); b.v = scale(L.dir, L.speed); }
  }
  if (m.portals) for (const P of m.portals) for (const [from, to] of [[P.a, P.b], [P.b, P.a]]) {
    if (dist(b.p, from.p) < P.r + 0.6 && (b.portalAt || 0) < now() - 1200) {
      b.portalAt = now(); b.p = add(to.p, scale(to.n, 3.2)); b.v = scale(to.n, Math.max(len(b.v), 10));
      bcast(room, { t: 'hz', k: 'portal', id: b.id, from: from.p.map(r2), to: to.p.map(r2) });
    }
  }
  if (m.bouncers) for (const c of m.bouncers) {
    const dh = Math.hypot(b.p[0] - c.c[0], b.p[2] - c.c[2]), dy = b.p[1] - c.c[1];
    if (dh < c.R + 0.3 && dy > 0 && dy < c.H + PLAYER_R + 0.5 && b.v[1] < 4) b.v[1] = 24;
    else if (dh < c.R + 0.3 && dy < 0 && dy > -(c.H + PLAYER_R + 0.5) && b.v[1] > -4) b.v[1] = -18;
  }
}
function hazardSnap(room) {
  const m = room.map, hz = room.hz;
  if (!hz) return null;
  const ts = (now() - hz.t0) / 1000;
  if (!m.spin && !m.storm && !m.geysers && !m.devils) return null;
  return { ts: Math.round(ts * 100) / 100, st: hz.stormOn ? 1 : 0 };
}

// ---------- oleadas: cooperativo contra alienígenas ----------
// El equipo comparte las vidas. Al acabar una oleada todos vuelven, se curan y ganan una vida. La última es la reina.
const pilots = room => [...room.players.values()].filter(p => !p.al);
const aliens = room => [...room.players.values()].filter(p => p.al);
function newWaves(room) {
  return { n: 0, lives: WAVES.lives + humans(room).length, queue: [], rest: now() + WAVES.rest, nextAt: 0, won: false, over: 0, t0: now() };
}
// bots aliados: rellenan hasta WAVES.allies pilotos, y se van si entran personas
function fillAllies(room) {
  const max = Math.min(WAVES.allies, room.settings.maxPlayers);
  if (room.settings.bots) while (pilots(room).length < max) spawn(room, addBot(room));
  for (const p of pilots(room)) {
    if (pilots(room).length <= max) break;
    if (p.bot) { room.players.delete(p.id); bcast(room, { t: 'left', id: p.id }); }
  }
}
// salen lejos de los pilotos, repartidos entre los puntos más alejados
function alienSpot(room, rivals) {
  const far = s => Math.min(60, ...rivals.map(o => dist(o.p, s)));
  const list = [...room.map.spawns].sort((a, b) => far(b) - far(a)).slice(0, 5);
  let p = add(list[Math.floor(Math.random() * list.length)], [randIn(-5, 5), randIn(-5, 5), randIn(-5, 5)]);
  for (let k = 0; k < 20; k++) p = pushOut(room.map.asteroids, p, PLAYER_R + 2.5).p;
  return p;
}
// un alienígena que lleva un rato sin ver a nadie (perdido dentro de la estación o tras una roca) salta cerca del equipo:
// así la oleada nunca se queda parada
function unstick(room, live, t) {
  const ps = pilots(room).filter(p => p.alive && !p.bot);
  if (!ps.length) return;
  for (const a of live) {
    if (!a.seenAt || ps.some(p => dist(p.p, a.p) < 75 && lineOfSight(room, a.p, p.p))) { a.seenAt = t; continue; }
    if (t - a.seenAt < 10000) continue;
    const p = ps[Math.floor(Math.random() * ps.length)];
    for (let k = 0; k < 80; k++) {
      const q = add(p.p, scale(norm([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]), 24 + Math.random() * 16));
      if (len(q) > room.map.radius - 8 || nearestSurface(room.map.asteroids, q).d < 2 + a.sc || !lineOfSight(room, p.p, q)) continue;
      if (room.map.floorY !== undefined && q[1] < room.map.floorY + 4) continue;
      a.p = q; a.v = [0, 0, 0]; a.ai.mode = null; a.ai.target = null; a.ai.think = 0; a.seenAt = t; a.spawnedAt = t;
      bcast(room, { t: 'spawn', id: a.id, p: a.p.map(r2), q: a.q, w: a.curW });
      break;
    }
  }
}
function addAlien(room, kind) {
  const A = ALIENS[kind], mh = Math.round(A.hp * WAVES.hp[room.settings.difficulty in WAVES.hp ? room.settings.difficulty : 'normal'] * (A.boss ? 0.5 + 0.5 * humans(room).length : 1));
  const b = makePlayer({
    id: nextId++, bot: true, name: A.name, species: A.species, color: A.color, accessory: A.boss ? 'crown' : 'none', al: kind, mh, hp: mh, sc: A.sc, team: 'red', curW: A.weapon,
    ai: { target: null, wander: null, strafe: Math.random() < 0.5 ? 1 : -1, think: 0, burst: 0, skill: 0.7 + Math.random() * 0.2, speed: A.speed, dist: A.dist, rush: A.rush },
    loadout: { weapon: A.weapon, ability: 'shield' },
  });
  b.specialAt = Infinity;   // sin carga ni escudo
  room.players.set(b.id, b);
  return b;
}
// saca a la vez los que quepan: primero la lista de jugadores (para que se creen los personajes) y luego dónde están
function alienSquad(room, kinds) {
  const list = kinds.map(k => addAlien(room, k));
  bcast(room, roomInfo(room));
  for (const b of list) spawn(room, b);
}
function startWave(room) {
  const W = room.wave; W.n++; W.rest = 0; W.nextAt = 0;
  const last = W.n === WAVES.list.length, k = 1 + 0.5 * (Math.max(1, humans(room).length) - 1);   // más personas, más alienígenas
  W.queue = [];
  for (const [kind, n] of Object.entries(WAVES.list[W.n - 1])) for (let i = 0; i < (ALIENS[kind].boss ? 1 : Math.round(n * k)); i++) W.queue.push(kind);
  bcast(room, { t: 'wave', ev: 'start', n: W.n, count: W.queue.length, boss: last ? 1 : 0 });
}
// alguien ha caído en las oleadas. Devuelve 1 si se queda fuera hasta que acabe la oleada
function waveDeath(room, p) {
  const W = room.wave;
  if (p.al) { p.respawnAt = 0; p.goneAt = now() + 900; return 0; }
  if (W.over) { p.respawnAt = 0; return 1; }
  if (p.bot) { p.respawnAt = now() + 9000; return 0; }
  if (W.lives > 0) { W.lives--; return 0; }
  p.respawnAt = 0;
  return 1;
}
function stepWaves(room) {
  const W = room.wave, t = now();
  for (const a of aliens(room)) if (!a.alive && a.goneAt && t >= a.goneAt) { room.players.delete(a.id); bcast(room, { t: 'left', id: a.id }); }
  if (W.over) { if (t >= W.over) endMatch(room); return; }
  // derrota: todas las personas fuera y sin vidas
  const hs = humans(room);
  if (hs.length && hs.every(p => !p.alive && !p.respawnAt)) { W.over = t + 2500; bcast(room, { t: 'wave', ev: 'lost' }); return; }
  if (W.rest) { if (t >= W.rest) startWave(room); return; }
  const live = aliens(room).filter(a => a.alive);
  unstick(room, live, t);
  if (W.queue.length && live.length < WAVES.maxAlive && t >= W.nextAt) {
    alienSquad(room, W.queue.splice(0, Math.min(2, WAVES.maxAlive - live.length)));
    W.nextAt = t + 1500;
    return;
  }
  const boss = aliens(room).find(a => ALIENS[a.al].boss);
  if (boss && !boss.alive) {   // sin reina se acaba la invasión
    W.won = true; W.over = t + 3500; W.queue = [];
    bcast(room, { t: 'wave', ev: 'won', id: boss.id });
    for (const a of live) { a.alive = false; a.goneAt = t + 900; bcast(room, { t: 'kill', k: null, v: a.id, w: 'la caída de la reina', head: 0, ks: 0, mk: 0, buff: null, sh: 0, as: [] }); }
    boss.goneAt = t + 10000;
    return;
  }
  if (boss) stepBoss(room, boss, t);
  if (!W.queue.length && !live.length) {
    W.lives++; W.rest = t + WAVES.rest;
    bcast(room, { t: 'wave', ev: 'clear', n: W.n });
    for (const p of pilots(room)) {
      if (p.alive) p.hp = MAX_HP;
      else { p.respawnAt = 0; spawn(room, p); }
    }
    bcast(room, roomInfo(room));
  }
}
// la reina cambia de arma, suelta ráfagas en todas direcciones (avisando antes) y pide larvas al 66 % y al 33 % de vida
function stepBoss(room, b, t) {
  const ai = b.ai;
  if (t - b.spawnedAt < 3000) return;
  if (t >= (ai.swapAt || 0)) { ai.swapAt = t + 7000; const L = ['prism', 'medusa', 'blaster']; b.loadout.weapon = L[(L.indexOf(b.loadout.weapon) + 1) % L.length]; holdWeapon(room, b, b.loadout.weapon); }
  if (!ai.volleyAt) ai.volleyAt = t + 5000;
  if (!ai.warned && t >= ai.volleyAt - 1000) { ai.warned = true; bcast(room, { t: 'wave', ev: 'charge', id: b.id }); }
  if (t >= ai.volleyAt) {
    ai.warned = false; ai.volleyAt = t + (b.hp < b.mh * 0.5 ? 6000 : 8500);
    const n = 22, tw = Math.random() * 6;
    for (let i = 0; i < n; i++) {   // esfera de balas repartidas por igual
      const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + tw, d = [Math.cos(a) * r, y, Math.sin(a) * r];
      const W = WEAPONS.blaster, o = add(b.p, scale(d, 2.5));
      const s = { id: nextShot++, kind: 'b', w: 'blaster', owner: b.id, p: o, d, born: t, life: W.life * 1000, stuck: null, stuckAt: 0, stuckTo: null };
      room.shots.set(s.id, s);
      bcast(room, { t: 'shot', id: s.id, k: 'b', w: 'blaster', by: b.id, o: o.map(r2), d: d.map(v => Math.round(v * 1000) / 1000) });
    }
  }
  for (const [k, at] of [['r1', 0.66], ['r2', 0.33]]) if (!ai[k] && b.hp < b.mh * at) {
    ai[k] = true; bcast(room, { t: 'wave', ev: 'rage' });
    alienSquad(room, Array(Math.min(5, 2 + humans(room).length)).fill('larva'));
  }
}
function waveSnap(room) {
  const W = room.wave, as = aliens(room), boss = as.find(a => ALIENS[a.al].boss);
  return { w: [W.n, WAVES.list.length, W.queue.length + as.filter(a => a.alive).length, W.lives, W.rest ? Math.max(1, Math.ceil((W.rest - now()) / 1000)) : 0, boss ? Math.max(0, Math.round(boss.hp)) : 0, boss && boss.alive ? boss.mh : 0] };
}

// ---------- captura de la bandera ----------
function stepMode(room, dt) {
  const mode = room.settings.mode;
  if (room.wave) { stepWaves(room); return; }
  if (mode === 'ctf' && room.flags) {
    for (const t of ['red', 'blue']) {
      const f = room.flags[t], enemy = t === 'red' ? 'blue' : 'red';
      if (f.st === 'carried') {
        const c = room.players.get(f.carrier);
        if (!c || !c.alive) { f.st = 'dropped'; f.carrier = null; f.droppedAt = now(); continue; }
        f.p = [...c.p];
        // captura: llevarla a su base mientras su propia bandera está en casa
        if (dist(c.p, room.map.bases[enemy]) < CTF.capRadius && room.flags[enemy].st === 'home') {
          room.score[enemy]++; f.st = 'home'; f.p = [...room.map.bases[t]]; f.carrier = null;
          bcast(room, { t: 'flag', ev: 'cap', team: t, by: c.id }); giveXp(c, XP.capture, 'Captura de bandera');
          bcast(room, roomInfo(room));
          if (room.score[enemy] >= CTF.captures) endMatch(room);
        }
        continue;
      }
      if (f.st === 'dropped' && now() - f.droppedAt > CTF.returnMs) { f.st = 'home'; f.p = [...room.map.bases[t]]; bcast(room, { t: 'flag', ev: 'return', team: t, by: 0 }); continue; }
      for (const p of room.players.values()) {
        if (!p.alive || !p.team || dist(p.p, f.p) > CTF.touch) continue;
        if (p.team === t) {   // tocar tu bandera caída la devuelve a casa
          if (f.st === 'dropped') { f.st = 'home'; f.p = [...room.map.bases[t]]; bcast(room, { t: 'flag', ev: 'return', team: t, by: p.id }); giveXp(p, XP.flagReturn, 'Bandera devuelta'); }
        } else if (now() - (p.spawnedAt || 0) > 1500) {
          f.st = 'carried'; f.carrier = p.id; bcast(room, { t: 'flag', ev: 'take', team: t, by: p.id }); break;
        }
      }
    }
  }
}
function modeSnap(room) {
  const m = room.settings.mode;
  if (m === 'ffa' || m === 'gun') return null;
  if (room.wave) return waveSnap(room);
  const o = { s: [Math.floor(room.score.red), Math.floor(room.score.blue)] };
  if (m === 'ctf' && room.flags) o.f = ['red', 'blue'].map(t => { const f = room.flags[t]; return [f.st === 'home' ? 0 : f.st === 'carried' ? 1 : 2, ...f.p.map(r2), f.carrier || 0]; });
  return o;
}

function explode(room, shot, at, C = CHARGE, why = 'carga') {
  bcast(room, { t: 'boom', at: at.map(r2), r: C.radius, id: shot.id, ...(C === CHARGE ? {} : { w: shot.w }) });
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    const d = Math.max(0, dist(p.p, at) - ((p.sc || 1) - 1));   // el jefe es más grande
    if (d > C.radius) continue;
    const k = 1 - d / C.radius;
    const dir = d > 0.01 ? norm(sub(p.p, at)) : [0, 1, 0];
    const push = scale(dir, C.push * (0.35 + 0.65 * k));
    if (p.bot) p.v = add(p.v, scale(push, 1 / (p.sc || 1))); else send(p.ws, { t: 'push', v: push.map(r2) });
    damage(room, p, C.damage * (0.25 + 0.75 * k), shot.owner, why);
  }
  for (const db of room.debris) {
    const d = dist(db.p, at);
    if (d > C.radius * 1.5) continue;
    const dir = d > 0.01 ? norm(sub(db.p, at)) : [0, 1, 0];
    db.v = add(db.v, scale(dir, C.push * DEBRIS.blastPush * (1 - d / (C.radius * 1.5)) / db.r));
  }
}

// ---------- chatarra flotante ----------
function stepDebris(room, dt) {
  for (const db of room.debris) {
    db.v = scale(db.v, Math.max(0, 1 - DEBRIS.drag * dt));
    db.p = add(db.p, scale(db.v, dt));
    // choque con rocas y piezas del mapa: varias pasadas (entre dos piezas una sola no basta) y siempre sale despedida.
    // Antes solo perdía la velocidad hacia dentro y, sin gravedad, se quedaba pegada a la superficie para siempre.
    for (let k = 0; k < 3; k++) {
      const po = pushOut(room.map.asteroids, db.p, db.r);
      if (!po.n) break;
      db.p = po.p;
      const vn = dot(db.v, po.n);
      if (vn < 0) db.v = sub(db.v, scale(po.n, vn * 1.6));
      const out = dot(db.v, po.n);
      if (out < DEBRIS.minBounce) db.v = add(db.v, scale(po.n, DEBRIS.minBounce - out));
    }
    // la chatarra nunca se queda quieta del todo: deriva despacio en una dirección al azar
    const sp = len(db.v);
    if (sp < DEBRIS.minDrift) {
      const r = norm([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]);
      db.v = add(db.v, scale(r, DEBRIS.minDrift - sp));
    }
    const l = len(db.p), R = room.map.radius - db.r;
    if (l > R) { const n = scale(db.p, 1 / l); db.p = scale(n, R); const vn = dot(db.v, n); if (vn > 0) db.v = sub(db.v, scale(n, vn * 1.6)); }
    // los jugadores la empujan al chocar
    for (const p of room.players.values()) {
      if (!p.alive) continue;
      const off = sub(db.p, p.p), d = len(off), min = db.r + PLAYER_R;
      if (d < min && d > 1e-4) {
        const n = scale(off, 1 / d);
        db.p = add(p.p, scale(n, min));
        const rel = dot(sub(p.v || [0, 0, 0], db.v), n);
        if (rel > 0) db.v = add(db.v, scale(n, rel * 1.2 / db.r));
      }
    }
  }
  // choques entre trozos
  for (let i = 0; i < room.debris.length; i++) for (let j = i + 1; j < room.debris.length; j++) {
    const a = room.debris[i], b = room.debris[j], off = sub(b.p, a.p), d = len(off), min = a.r + b.r;
    if (d < min && d > 1e-4) {
      const n = scale(off, 1 / d), push = (min - d) / 2;
      a.p = sub(a.p, scale(n, push)); b.p = add(b.p, scale(n, push));
      const rel = dot(sub(a.v, b.v), n);
      if (rel > 0) { a.v = sub(a.v, scale(n, rel)); b.v = add(b.v, scale(n, rel)); }
    }
  }
}

// ---------- proyectiles ----------
function fire(room, p, kind, o, d, wanted) {
  if (!p.alive || room.state !== 'playing') return false;
  const t = now();
  if (!Array.isArray(o) || !Array.isArray(d) || o.length !== 3 || d.length !== 3) return false;
  if (!d.every(Number.isFinite) || Math.hypot(...d) < 1e-6) return false;   // dirección rota (NaN, texto o cero)
  if (!o.every(Number.isFinite) || dist(o, p.p) > 3.5) o = [...p.p];   // el disparo sale de donde está el jugador
  d = norm(d);
  let w = 'blaster';
  if (kind === 'b') {
    w = WEAPONS[p.curW] ? p.curW : WEAPONS[wanted] ? wanted : 'blaster';   // solo dispara el arma que lleva
    const W = WEAPONS[w];
    if (p.lastW && p.lastW !== w && t - p.lastFire < 250) return false;   // cambiar de arma lleva un momento
    if (p.ammoBy[w] === undefined) p.ammoBy[w] = W.ammo;
    if (t < (p.reloadBy[w] || 0) || t - (p.lastFireBy[w] || 0) < W.interval * 1000 * 0.8) return false;
    p.lastFireBy[w] = t; p.lastFire = t; p.lastW = w; holdWeapon(room, p, w); p.ammoBy[w]--;
    if (p.ammoBy[w] <= 0) { p.ammoBy[w] = W.ammo; p.reloadBy[w] = t + W.reload * 1000; }
  } else {
    if (p.loadout.ability !== 'charge' || t < p.specialAt) return false;
    p.specialAt = t + CHARGE.cooldown * 1000;
  }
  record(room, { o: o.map(r2), d: d.map(r2), w: kind === 'b' ? w : 'charge', by: p.id });
  if (kind === 'b' && WEAPONS[w].beam) { zap(room, p, o, d, WEAPONS[w]); return true; }
  const W = kind === 'b' ? WEAPONS[w] : CHARGE, n = kind === 'b' ? W.pellets : 1;
  for (let i = 0; i < n; i++) {
    // la escopeta abre sus perdigones en un cono alrededor de donde apuntas
    const dd = n > 1 ? norm(add(d, [(Math.random() - 0.5) * 2 * W.spread, (Math.random() - 0.5) * 2 * W.spread, (Math.random() - 0.5) * 2 * W.spread])) : d;
    const shot = { id: nextShot++, kind, w, owner: p.id, p: [...o], d: dd, born: t, life: W.life * 1000, stuck: null, stuckAt: 0, stuckTo: null };
    room.shots.set(shot.id, shot);
    bcast(room, { t: 'shot', id: shot.id, k: kind, w, by: p.id, o: o.map(r2), d: dd.map(v => Math.round(v * 1000) / 1000) });
  }
  return true;
}
// Anguila: rayo instantáneo de corto alcance. Da al primer rival que encuentra y salta a los que tenga cerca
function zap(room, p, o, d, W) {
  const B = W.beam, end = add(o, scale(d, B.range));
  const rivals = [...room.players.values()].filter(x => x.alive && enemiesOf(room, p, x));
  const rock = segAsteroids(room.map.asteroids, o, end);
  let best = rock ? rock.t : 1, first = null;
  for (const x of rivals) { const t = segSphere(o, end, x.p, B.radius * Math.max(1, x.sc || 1)); if (t >= 0 && t < best) { best = t; first = x; } }
  const pts = [o], hits = [];
  if (!first) pts.push(add(o, scale(d, B.range * best)));
  else {
    let cur = first; const used = new Set();
    for (let k = 0; cur; k++) {
      pts.push([...cur.p]); hits.push(cur); used.add(cur);
      let next = null, nd = B.jump;
      if (k < B.jumps) for (const x of rivals) { const dd = dist(x.p, cur.p); if (!used.has(x) && dd < nd && lineOfSight(room, cur.p, x.p)) { nd = dd; next = x; } }
      cur = next;
    }
  }
  bcast(room, { t: 'zap', by: p.id, w: W.id, pts: pts.map(v => v.map(r2)), hit: hits.length });
  hits.forEach((x, i) => damage(room, x, W.damage * Math.pow(B.jumpK, i), p.id, W.name.toLowerCase()));
}
// Singularidad: el agujero negro se queda quieto, atrae a los rivales y a la chatarra, y al final explota
function openHole(room, s, at) {
  const H = WEAPONS[s.w].hole;
  s.hole = now(); s.p = at; s.pullAt = 0;
  bcast(room, { t: 'hole', id: s.id, at: at.map(r2), ms: H.time * 1000, r: H.pull });
}
function stepHole(room, s, t, dt) {
  const W = WEAPONS[s.w], H = W.hole, owner = room.players.get(s.owner);
  if (t - s.hole >= H.time * 1000) { room.shots.delete(s.id); explode(room, s, s.p, H, W.name.toLowerCase()); return; }
  const tick = t >= s.pullAt; if (tick) s.pullAt = t + 100;   // a los jugadores se les manda el tirón 10 veces por segundo
  for (const p of room.players.values()) {
    if (!p.alive || p.id === s.owner || (owner && !enemiesOf(room, owner, p))) continue;
    const to = sub(s.p, p.p), d = len(to);
    if (d > H.pull || d < 1.2) continue;
    const pull = scale(to, H.force * (1 - 0.5 * d / H.pull) / d);
    if (p.bot) p.v = add(p.v, scale(pull, dt / (p.sc || 1)));
    else if (tick) send(p.ws, { t: 'push', v: scale(pull, 0.1).map(r2) });
  }
  for (const db of room.debris) { const to = sub(s.p, db.p), d = len(to); if (d < H.pull && d > 1) db.v = add(db.v, scale(to, H.force * 0.6 * dt / d)); }
}
// Medusa: cada larva gira un poco hacia el rival más centrado que tenga delante y a la vista
function steerShot(room, s, H, dt) {
  const owner = room.players.get(s.owner); if (!owner) return;
  let best = null, bd = Math.cos(H.cone);
  for (const x of room.players.values()) {
    if (!x.alive || !enemiesOf(room, owner, x)) continue;
    const to = sub(x.p, s.p), d = len(to); if (d > H.range || d < 0.1) continue;
    const c = dot(to, s.d) / d;
    if (c > bd && lineOfSight(room, s.p, x.p)) { bd = c; best = scale(to, 1 / d); }
  }
  if (!best) return;
  const ang = Math.acos(Math.min(1, bd)), k = ang < 1e-3 ? 0 : Math.min(1, H.turn * dt / ang);
  s.d = norm(add(scale(s.d, 1 - k), scale(best, k)));
}

// habilidad de escudo: burbuja que absorbe daño unos segundos
function useShield(room, p) {
  const t = now(), A = ABILITIES.shield;
  if (!p.alive || p.loadout.ability !== 'shield' || t < p.specialAt) return;
  p.specialAt = t + A.cooldown * 1000; p.bubble = A.amount; p.bubbleUntil = t + A.dur * 1000;
  bcast(room, { t: 'abil', id: p.id, k: 'shield', ms: A.dur * 1000 });
}

// habilidades nuevas: gancho (el cable lo ven todos), salto corto (el anfitrión deja pasar el salto) y minas
function useAbility(room, p, m) {
  const t = now(), k = p.loadout.ability, A = ABILITIES[k];
  if (!p.alive || !A || t < p.specialAt) return;
  if (k === 'shield') { useShield(room, p); return; }
  if (k === 'hook') {
    const q = Array.isArray(m.p) && m.p.length === 3 && m.p.every(Number.isFinite) ? m.p : null;
    if (!q || dist(q, p.p) > A.range + 6) return;
    p.specialAt = t + A.cooldown * 1000;
    bcast(room, { t: 'abil', id: p.id, k: 'hook', p: q.map(r2), ms: 1600 });
  } else if (k === 'dash') {
    p.specialAt = t + A.cooldown * 1000; p.dashAt = t;
    bcast(room, { t: 'abil', id: p.id, k: 'dash', from: p.p.map(r2) });
  } else if (k === 'mine') placeMine(room, p);
}
function placeMine(room, p) {
  const t = now(), A = ABILITIES.mine;
  room.mines = room.mines || [];
  const mine = room.mines.filter(x => x.owner === p.id);
  if (mine.length >= A.max) dropMine(room, mine[0]);   // la más vieja desaparece
  const x = { id: nextShot++, owner: p.id, team: p.team || null, p: [...p.p], arm: t + A.arm * 1000, until: t + A.life * 1000 };
  room.mines.push(x);
  p.specialAt = t + A.cooldown * 1000;
  bcast(room, { t: 'mine', ev: 'add', id: x.id, p: x.p.map(r2), o: p.id });
}
function dropMine(room, x) { room.mines = room.mines.filter(m => m !== x); bcast(room, { t: 'mine', ev: 'gone', id: x.id }); }
function stepMines(room) {
  if (!room.mines || !room.mines.length) return;
  const t = now(), A = ABILITIES.mine;
  for (const x of [...room.mines]) {
    if (t > x.until) { dropMine(room, x); continue; }
    if (t < x.arm) continue;
    const owner = { team: x.team };
    const hit = [...room.players.values()].find(o => o.alive && o.id !== x.owner && enemiesOf(room, owner, o) && dist(o.p, x.p) < A.trigger + ((o.sc || 1) - 1));
    if (hit) { room.mines = room.mines.filter(m => m !== x); explode(room, { id: x.id, owner: x.owner }, x.p, A, 'mina'); }
  }
}
// bot con salto corto: esquiva de lado (si no hay roca en medio)
function botDash(room, b, target) {
  const away = norm(sub(b.p, target.p)), side = norm(crossV(away, [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]));
  const to = add(b.p, scale(side, 10));
  if (segAsteroids(room.map.asteroids, b.p, to) || len(to) > room.map.radius - 4) return;
  b.specialAt = now() + ABILITIES.dash.cooldown * 1000;
  bcast(room, { t: 'abil', id: b.id, k: 'dash', from: b.p.map(r2) });
  b.p = to;
}

function stepShots(room, dt) {
  const t = now(), moved = [];   // moved: proyectiles que han cambiado de rumbo (los clientes no pueden adivinarlo)
  for (const s of [...room.shots.values()]) {
    if (s.hole) { stepHole(room, s, t, dt); continue; }
    if (s.kind === 'c' && s.stuck) {
      if (s.stuckTo) { const o = room.players.get(s.stuckTo); if (o && o.alive) s.p = add(o.p, s.stuck); }
      if (t - s.stuckAt >= CHARGE.fuse * 1000) { room.shots.delete(s.id); explode(room, s, s.p); }
      continue;
    }
    const W = s.kind === 'b' ? WEAPONS[s.w || 'blaster'] : CHARGE;
    if (s.kind === 'b' && W.homing) {
      steerShot(room, s, W.homing, dt);
      if (t >= (s.mvAt || 0)) { s.mvAt = t + 100; moved.push([s.id, ...s.p.map(r2), ...s.d.map(r2), 0]); }
    }
    const a = s.p, b = add(a, scale(s.d, W.speed * dt));
    let bestT = 2, hitP = null, hitD = null;
    const rock = segAsteroids(room.map.asteroids, a, b);
    if (rock) bestT = rock.t;
    for (const db of room.debris) {
      const tt = segSphere(a, b, db.p, db.r);
      if (tt >= 0 && tt < bestT) { bestT = tt; hitD = db; }
    }
    let headHit = false;
    for (const o of room.players.values()) {
      if (!o.alive || o.id === s.owner) continue;
      const k = o.sc || 1;   // los alienígenas pueden ser más grandes o más pequeños
      const tBody = segSphere(a, b, add(o.p, rotate([0, BODY.offset * k, 0], o.q)), BODY.radius * k);
      const tHead = segSphere(a, b, add(o.p, rotate([0, HEAD.offset * k, 0], o.q)), HEAD.radius * k);
      const isHead = tHead >= 0 && (tBody < 0 || tHead <= tBody);
      const tt = isHead ? tHead : tBody;
      if (tt >= 0 && tt < bestT) { bestT = tt; hitP = o; hitD = null; headHit = isHead; }
    }
    if (bestT <= 1) {
      const at = add(a, scale(sub(b, a), bestT));
      if (hitD && s.kind === 'b') hitD.v = add(hitD.v, scale(s.d, DEBRIS.boltPush / hitD.r));
      if (s.kind === 'b' && W.hole) { openHole(room, s, sub(at, scale(s.d, 0.6))); continue; }
      if (s.kind === 'b' && W.bounces && !hitP && !hitD && (s.bn || 0) < W.bounces) {   // Prisma: rebota en rocas y paredes
        const po = pushOut(room.map.asteroids, at, 0.25);
        if (po.n && dot(s.d, po.n) < 0) {
          s.bn = (s.bn || 0) + 1; s.p = po.p; s.d = norm(sub(s.d, scale(po.n, 2 * dot(s.d, po.n))));
          moved.push([s.id, ...s.p.map(r2), ...s.d.map(v => Math.round(v * 1000) / 1000), 1]);
          continue;
        }
      }
      if (s.kind === 'b') {
        room.shots.delete(s.id);
        bcast(room, { t: 'gone', id: s.id, at: at.map(r2), hit: hitP ? hitP.id : 0 });
        if (hitP) damage(room, hitP, W.damage * (headHit ? HEAD.mult : 1), s.owner, headHit ? 'a la cabeza' : W.name.toLowerCase(), headHit);
      } else {
        s.stuckAt = t; s.p = at;
        if (hitP) { s.stuckTo = hitP.id; s.stuck = sub(at, hitP.p); } else s.stuck = [0, 0, 0];
        bcast(room, { t: 'stick', id: s.id, at: at.map(r2), to: hitP ? hitP.id : 0 });
      }
      continue;
    }
    s.p = b;
    if (t - s.born > s.life || len(s.p) > room.map.radius + 30) {
      if (W.hole) { openHole(room, s, s.p); continue; }
      room.shots.delete(s.id);
      if (s.kind === 'c') explode(room, s, s.p); else bcast(room, { t: 'gone', id: s.id, at: s.p.map(r2), hit: 0 });
    }
  }
  if (moved.length) bcast(room, { t: 'mv', s: moved });
}

// ---------- bots ----------
// cuántos bots (sin contar a "except") persiguen ahora mismo a ese jugador
function huntersOf(room, id, except) {
  let n = 0;
  for (const p of room.players.values()) if (p.bot && p.id !== except && p.alive && p.ai.target === id) n++;
  return n;
}
function lineOfSight(room, a, b) { return !segAsteroids(room.map.asteroids, a, b); }

function stepBot(room, b, dt) {
  const ai = b.ai, t = now();
  if (!b.alive || ai.dummy) return;   // la diana del entrenamiento no hace nada
  if ((b.stunUntil || 0) > t) {   // paralizado por un relámpago: flota sin control
    b.thrust = 0; b.grab = 0; b.v = scale(b.v, Math.max(0, 1 - 1.5 * dt)); b.p = add(b.p, scale(b.v, dt));
    b.p = pushOut(room.map.asteroids, b.p, PLAYER_R).p;
    return;
  }
  ai.think -= dt;
  const enemies = [...room.players.values()].filter(o => o !== b && o.alive && enemiesOf(room, o, b));
  let target = room.players.get(ai.target);
  if (ai.think <= 0) {
    ai.think = 0.4 + Math.random() * 0.4;
    // objetivo: todos contra todos de verdad. Se puntúa a cada rival visible por distancia, se penaliza al que ya
    // persiguen otros bots (para no amontonarse sobre nadie, tampoco sobre las personas) y se mantiene un poco el actual.
    let best = null, bestScore = Infinity;
    for (const o of enemies) {
      const d = dist(o.p, b.p);
      if (d > (room.hz && room.hz.stormOn ? 26 : 75) || !lineOfSight(room, b.p, o.p)) continue;   // en la tormenta se ve poco
      const hunters = huntersOf(room, o.id, b.id);
      const score = d + hunters * 22 + (o.id === ai.target ? -12 : 0) + Math.random() * 14;
      if (score < bestScore) { bestScore = score; best = o; }
    }
    if (best && best.id !== ai.target) { ai.target = best.id; ai.react = (0.5 + Math.random() * 0.5) * diffOf(room).react; }
    else if (!best && (!target || !target.alive)) ai.target = null;
    if (!ai.wander || dist(ai.wander, b.p) < 8 || Math.random() < 0.1) {
      const s = room.map.spawns[Math.floor(Math.random() * room.map.spawns.length)];
      ai.wander = add(s, [(Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20]);
    }
    if (Math.random() < 0.15) ai.strafe *= -1;
  }
  target = room.players.get(ai.target);
  if (target && !target.alive) target = null;

  // --- tácticas: agarrarse a una roca para apuntar estable, o cubrirse tras chatarra/rocas con poca vida ---
  ai.modeT = Math.max(0, (ai.modeT || 0) - dt);
  if (ai.mode && ai.modeT <= 0) {
    if (ai.mode === 'grab' && ai.grabN) b.v = scale(ai.grabN, MOVE.pushOff * 0.7);   // se impulsa al soltarse
    ai.mode = null; b.grab = 0; ai.tacticCool = 2 + Math.random() * 3;
  }
  ai.tacticCool = Math.max(0, (ai.tacticCool || 0) - dt);
  if (!ai.mode && target && ai.tacticCool <= 0 && !ai.rush) {
    if (b.hp < (b.mh || MAX_HP) * 0.45 && Math.random() < dt * 1.5) {
      const spot = coverSpot(room, b, target);
      if (spot) { ai.mode = 'cover'; ai.cover = spot; ai.modeT = 2.5 + Math.random() * 2; }
    } else if (Math.random() < dt * 0.6) {
      // roca cerca y a la vista del objetivo: se agarra un rato para disparar con más puntería
      for (const a of room.map.asteroids) {
        const off = sub(b.p, a.c), d = len(off) - a.r - PLAYER_R;
        if (d < 4 && lineOfSight(room, b.p, target.p)) {
          const n = norm(off);
          ai.mode = 'grab'; ai.grabN = n; ai.grabAt = add(a.c, scale(n, a.r + PLAYER_R + 0.05)); ai.modeT = 2 + Math.random() * 2.5;
          break;
        }
      }
    }
  }
  if (ai.mode === 'grab') {
    // se acerca a la superficie y se queda quieto
    const to = sub(ai.grabAt, b.p), dl = len(to);
    b.p = dl < 0.6 ? ai.grabAt : add(b.p, scale(to, Math.min(1, 18 * dt / dl)));
    b.v = [0, 0, 0]; b.grab = dl < 0.6 ? 1 : 0; b.thrust = 0;
  }

  // objetivo del modo (zona, bandera, base): si lo hay, el bot se mueve hacia él aunque pelee por el camino
  const goal = botGoal(room, b) || capGoal(room, b);
  // movimiento: mantener distancia y orbitar al objetivo; si no, vagar
  let want;
  if (ai.mode === 'grab') want = null;
  else if (ai.mode === 'cover') {
    want = scale(norm(sub(ai.cover, b.p)), Math.min(14, dist(ai.cover, b.p) * 2));
  } else if (target) {
    const to = sub(target.p, b.p), d = len(to), dir = scale(to, 1 / (d || 1));
    const side = norm(crossV(dir, [0, 1, 0]));
    const [near, far] = ai.dist || BOT_DIST[b.loadout.weapon] || [14, 28];   // cada arma se pelea a su distancia
    const radial = d > far ? 1 : d < near ? -1 : 0;
    want = add(scale(dir, radial * 12), scale(side, ai.strafe * 9));
  } else if (ai.wander) {
    want = scale(norm(sub(ai.wander, b.p)), 11);
  }
  if (goal && ai.mode !== 'grab') {
    const toG = sub(goal, b.p), dG = len(toG);
    if (dG > 1.5) want = target && dG < 22 ? add(want || [0, 0, 0], scale(norm(toG), 7)) : scale(norm(toG), Math.min(13, 3 + dG));
    else want = scale(b.v, -2);   // ya ha llegado: se frena
    if (ai.mode === 'cover') ai.mode = null;
  }
  if (want && ai.speed) want = scale(want, ai.speed / 14);
  if (want) {
    // esquivar asteroides cercanos (menos cuando busca cobertura pegado a uno)
    if (ai.mode !== 'cover') for (const a of room.map.asteroids) {
      const off = sub(b.p, a.c), d = len(off) - a.r;
      if (d < 7) want = add(want, scale(norm(off), (7 - d) * 3));
    }
    // volver al centro si se aleja del límite
    if (len(b.p) > room.map.radius - 10) want = add(want, scale(norm(b.p), -10));
    const dv = sub(want, b.v), dl = len(dv), acc = MOVE.accel * 0.8 * dt;
    b.v = add(b.v, dl > acc ? scale(dv, acc / dl) : dv);
    b.thrust = dl > 1 ? 1 : 0;
    b.v = scale(b.v, Math.max(0, 1 - MOVE.drag * dt));
    const sp = len(b.v), top = ai.speed || 14; if (sp > top) b.v = scale(b.v, top / sp);
    b.p = add(b.p, scale(b.v, dt));
    const po = pushOut(room.map.asteroids, b.p, PLAYER_R * Math.max(1, b.sc || 1));
    if (po.n) { b.p = po.p; const vn = dot(b.v, po.n); if (vn < 0) b.v = sub(b.v, scale(po.n, vn * 1.3)); }
    const l = len(b.p); if (l > room.map.radius) { b.p = scale(b.p, room.map.radius / l); b.v = scale(b.v, 0.5); }
  }

  // apuntar y disparar
  const lookAt = target ? target.p : add(b.p, b.v);
  const aimDir = norm(sub(lookAt, b.p));
  b.q = quatLookDir(len(sub(lookAt, b.p)) > 0.1 ? aimDir : [0, 0, -1]);
  ai.react = Math.max(0, (ai.react || 0) - dt);
  ai.cool = Math.max(0, (ai.cool || 0) - dt);
  if (target && ai.react <= 0 && lineOfSight(room, b.p, target.p)) {
    const d = dist(target.p, b.p);
    const w = b.loadout.weapon, reach = d <= BOT_RANGE[w];
    const lead = add(target.p, scale(target.v || [0, 0, 0], d / WEAPONS[w].speed * 0.7));
    // fallan bastante, y más de lejos; agarrados a una roca apuntan algo mejor
    const err = (0.1 + (1 - ai.skill) * 0.3 + d * 0.003) * (b.grab ? 0.7 : 1) * diffOf(room).err;
    const dir = norm(add(norm(sub(lead, b.p)), [(Math.random() - 0.5) * err, (Math.random() - 0.5) * err, (Math.random() - 0.5) * err]));
    const muzzle = add(b.p, scale(dir, 1.2 * Math.min(2.6, b.sc || 1)));
    if (reach && (ai.burst > 0 || (ai.cool <= 0 && Math.random() < dt * 1.2))) {
      if (ai.burst <= 0) ai.burst = 3 + Math.floor(Math.random() * 5);
      if (fire(room, b, 'b', muzzle, dir, w)) {
        ai.burst--; b.v = sub(b.v, scale(dir, WEAPONS[w].recoil));
        if (ai.burst <= 0) ai.cool = (0.9 + Math.random() * 1.1) * diffOf(room).cool;   // pausa entre ráfagas
      }
    }
    if (d < 26 && t >= b.specialAt && Math.random() < dt * 0.35) {
      if (b.loadout.ability === 'shield') useShield(room, b);
      else if (b.loadout.ability === 'mine') { if (d < 20) placeMine(room, b); }
      else if (b.loadout.ability === 'dash') botDash(room, b, target);
      else if (fire(room, b, 'c', muzzle, norm(sub(target.p, b.p)))) b.v = sub(b.v, scale(dir, CHARGE.recoil));
    }
  }
}
// adónde tiene que ir un bot según el modo de juego (null = pelear y vagar como siempre)
function botGoal(room, b) {
  const mode = room.settings.mode, ai = b.ai;
  if (!b.team) return null;
  if (room.wave) {   // oleadas: sin nadie a la vista, va a por el rival más cercano
    if (room.players.get(ai.target)?.alive) return null;
    let best = null, bd = Infinity;
    for (const o of room.players.values()) if (o.alive && enemiesOf(room, o, b)) { const d = dist(o.p, b.p); if (d < bd) { bd = d; best = o.p; } }
    return best;
  }
  if (ai.role === undefined) ai.role = Math.random() < 0.6 ? 'attack' : 'defend';
  if (mode === 'ctf' && room.flags) {
    const enemy = b.team === 'red' ? 'blue' : 'red', mine = room.flags[b.team], theirs = room.flags[enemy];
    if (theirs.st === 'carried' && theirs.carrier === b.id) return room.map.bases[b.team];      // la lleva: a casa
    if (mine.st === 'dropped') return mine.p;                                                     // devolver la nuestra
    if (mine.st === 'carried') { const c = room.players.get(mine.carrier); if (c) return c.p; }  // perseguir al ladrón
    if (ai.role === 'attack') return theirs.st === 'carried' ? null : theirs.p;
    return dist(b.p, room.map.bases[b.team]) > 14 ? room.map.bases[b.team] : null;              // defender la base
  }
  return null;
}
// punto a cubierto: el lado de una roca o un trozo de chatarra cercano opuesto al rival
function coverSpot(room, b, target) {
  let best = null, bd = 30;
  const blocks = [...room.map.asteroids.map(a => ({ c: a.c, r: a.r })), ...room.debris.filter(d => d.r > 1.1).map(d => ({ c: d.p, r: d.r }))];
  for (const o of blocks) {
    const d = dist(o.c, b.p) - o.r;
    if (d > bd) continue;
    const away = norm(sub(o.c, target.p));
    bd = d; best = add(o.c, scale(away, o.r + PLAYER_R + 0.4));
  }
  return best;
}
const crossV = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];

// ---------- conexiones ----------
export function hostConnection(ws, opts = {}) {
  let room = null, me = null;
  ws.on('error', () => {});   // un paquete roto de un jugador no debe tumbar la partida
  let tokens = MSG_BURST, lastT = now(), chatty = 0, chattyT = 0;
  function join(m) {
    if (m.training) {   // entrenamiento: una sala solo para ti, sin bots ni experiencia
      room = newRoom('ENTRENO'); room.training = true; rooms.set(room.code, room);
      Object.assign(room.settings, { bots: false, maxPlayers: 4, killTarget: 50, minutes: 20, caps: false });
    } else if (m.resume && rooms.has(String(m.resume))) room = rooms.get(String(m.resume));   // vuelve a su sala (relevo o corte)
    else if (MODES[m.public]) room = findPublicRoom(m.public);   // partida pública del modo elegido
    else if (m.create) {   // sala privada nueva: con el código que haya escrito quien la crea, o uno al azar que no use nadie
      let code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (code && code.length < 3) { send(ws, { t: 'error', msg: 'El código de la sala tiene que tener entre 3 y 6 letras o números.' }); return; }
      if (code && rooms.has(code)) { send(ws, { t: 'error', msg: `El código ${code} ya lo está usando otra sala. Elige otro o genera uno al azar.` }); return; }
      if (!code) do { code = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNQRSTUVWXYZ23456789'[Math.floor(Math.random() * 30)]).join(''); } while (rooms.has(code));
      if (rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', msg: 'El servidor está lleno ahora mismo. Prueba en un rato.' }); return; }
      room = newRoom(code); rooms.set(code, room);
    } else {
      const code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'HIELO';
      room = rooms.get(code);
      if (!room && m.mustExist) { send(ws, { t: 'error', msg: `No hay ninguna sala con el código ${code}. Revisa el código o crea una sala.` }); return; }
      if (!room && rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', msg: 'El servidor está lleno ahora mismo. Prueba en un rato.' }); return; }
      if (!room) { room = newRoom(code); rooms.set(code, room); }
    }
    const code = room.code;
    if (m.watch && !room.training) {   // espectador: recibe la partida pero no ocupa sitio ni cuenta para los puntos
      room.watchers = room.watchers || [];
      if (room.watchers.length >= 8) { send(ws, { t: 'error', msg: 'Ya hay demasiada gente mirando esta sala.' }); room = null; return; }
      me = { id: nextId++, ws, watch: true, heard: now() };
      room.watchers.push(me);
      send(ws, { t: 'welcome', id: me.id, watch: true });
      bcast(room, roomInfo(room));
      return;
    }
    if (humans(room).length >= room.settings.maxPlayers) { send(ws, { t: 'error', full: true, msg: `La sala ${code} está llena (${room.settings.maxPlayers} jugadores). Puedes mirar la partida o probar con otro código.` }); room = null; return; }
    me = makePlayer({
      level: Math.max(1, Math.min(99, Math.floor(Number(m.level) || 1))),
      id: nextId++, ws, bot: false, name: cleanName(m.name),
      species: 'astro', color: COLORS[0], accessory: 'none',
      loadout: validLoadout(m.loadout),
    });
    me.loadout = fitLoadout(m.loadout, me.level);
    // aspecto: solo lo que tiene desbloqueado en su cuenta
    if (canSpecies(me, m.species)) me.species = m.species;
    if (canColor(me, m.color)) me.color = m.color;
    if (canAccessory(me, m.accessory)) me.accessory = m.accessory;
    if (canSkin(me, m.skin)) me.skin = m.skin;
    if (canTrail(me, m.trail)) me.trail = m.trail;
    if (isTeamMode(room)) me.team = smallerTeam(room);
    if (typeof m.key === 'string' && /^[a-z0-9]{8,24}$/.test(m.key)) me.key = m.key;
    if (opts.local) { me.local = true; }
    // vuelve alguien que se había ido hace poco (o la sala viene de un relevo): recupera su sitio y sus puntos
    const g = me.key && room.ghosts && room.ghosts.get(me.key);
    let back = false;
    if (g && g.until > now() && !room.players.has(g.id)) {
      room.ghosts.delete(me.key);
      me.id = g.id; back = true;
      for (const k of KEEP) if (g[k] !== undefined) me[k] = g[k];
      if (me.loadout) me.loadout = validLoadout(me.loadout);
      if (!WEAPONS[me.curW]) me.curW = me.loadout.weapon;
      if (room.state === 'playing') {
        me.p = vec(g.p, 3, me.p); me.q = vec(g.q, 4, me.q); me.alive = !!g.alive; me.hp = num(g.hp, MAX_HP); me.down = !!g.down; me.spawnedAt = now();
        me.respawnAt = me.alive || me.down ? 0 : now() + (g.respIn == null ? 1500 : g.respIn);
      }
    }
    room.players.set(me.id, me);
    if (me.local) room.hostId = me.id;
    if (room.adminKey && me.key === room.adminKey && !room.public) { room.adminId = me.id; room.adminKey = null; }
    if (!room.adminId && !room.public) room.adminId = me.id;
    send(ws, { t: 'welcome', id: me.id, back });
    if (room.training) { me.noXp = true; startMatch(room); return; }
    schedulePublicStart(room);
    if (room.state === 'playing') {
      if (!back) spawn(room, me);
      fillBots(room);
    }
    bcast(room, roomInfo(room));
    if (back && me.alive) {   // los demás lo vuelven a ver donde estaba
      const s = JSON.stringify({ t: 'spawn', id: me.id, p: me.p.map(r2), q: me.q, w: me.curW });
      for (const p of room.players.values()) if (!p.bot && p !== me && p.ws.readyState === 1) p.ws.send(s);
    }
    return;
  }

  ws.on('message', raw => {
    // límite de mensajes: se reponen MSG_PER_SEC por segundo; quien inunda de verdad se desconecta
    const t0 = now(); tokens = Math.min(MSG_BURST, tokens + (t0 - lastT) / 1000 * MSG_PER_SEC); lastT = t0;
    if (tokens < 1) { if (tokens < -MSG_BURST) ws.close(1008, 'Demasiados mensajes'); tokens -= 1; return; }
    tokens -= 1;
    if (me) me.heard = t0;   // latido: sigue conectado
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    // cambios que se reenvían a toda la sala (aspecto, equipo, ajustes): como mucho unos pocos por segundo
    if (m.t === 'look' || m.t === 'team' || m.t === 'settings' || m.t === 'emote' || m.t === 'qc') { if (t0 - chattyT > 1000) { chattyT = t0; chatty = 0; } if (++chatty > CHATTY_PER_SEC) return; }
    if (m.t === 'join' && !me) {
      join(m);
      return;
    }
    if (!me || !room) return;
    if (me.watch) return;   // quien mira no manda nada más que el latido
    switch (m.t) {
      case 'settings': {
        if (room.adminId !== me.id || room.state !== 'lobby') break;
        const s = m.settings || {};
        const S = room.settings;
        if (typeof s.bots === 'boolean') S.bots = s.bots;
        if (typeof s.caps === 'boolean') S.caps = s.caps;
        if (Object.hasOwn(DIFFICULTY, s.difficulty)) S.difficulty = s.difficulty;
        if (Number.isFinite(s.maxPlayers)) S.maxPlayers = Math.max(2, Math.min(12, Math.round(s.maxPlayers)));
        if (Number.isFinite(s.killTarget)) S.killTarget = Math.max(5, Math.min(50, Math.round(s.killTarget)));
        if (Number.isFinite(s.minutes)) S.minutes = Math.max(2, Math.min(20, Math.round(s.minutes)));
        if (s.map === 'random') S.randMap = true;   // mapa aleatorio: se sortea al empezar cada partida
        else if (MAPS[s.map]) { S.map = s.map; S.randMap = false; }
        if (MODES[s.mode] && s.mode !== S.mode) { S.mode = s.mode; for (const p of room.players.values()) p.team = null; balanceTeams(room); }
        bcast(room, roomInfo(room));
        break;
      }
      case 'team':   // cambiarse de equipo en el lobby
        if (room.state !== 'lobby' || !isTeamMode(room) || isCoop(room) || !['red', 'blue'].includes(m.team)) break;
        me.team = m.team;
        bcast(room, roomInfo(room));
        break;
      case 'start':
        if (room.adminId === me.id && room.state === 'lobby') startMatch(room);
        break;
      case 'look': // cambiar personaje en la sala
        if (canSpecies(me, m.species)) me.species = m.species;
        if (canColor(me, m.color)) me.color = m.color;
        if (canAccessory(me, m.accessory)) me.accessory = m.accessory;
        if (canSkin(me, m.skin)) me.skin = m.skin;
        if (canTrail(me, m.trail)) me.trail = m.trail;
        if (m.loadout && room.state !== 'playing') { me.loadout = fitLoadout(m.loadout, me.level); me.curW = me.loadout.weapon; }   // el equipamiento se cambia fuera de la partida
        bcast(room, roomInfo(room));
        break;
      case 's':
        if (!me.alive) break;
        if (Array.isArray(m.p) && m.p.length === 3 && m.p.every(Number.isFinite)) {
          // movimiento imposible (más rápido que una lanzadera o una explosión): se ignora y se le devuelve a su sitio.
          // Los portales sí teletransportan: se permite si salía de la boca de un portal.
          const t = now(), dt = Math.min(1, (t - (me.lastS || t)) / 1000) || 0.05, d = dist(m.p, me.p);
          const viaPortal = (room.map.portals || []).some(P => [P.a, P.b].some(e => dist(me.p, e.p) < P.r + 3 && dist(m.p, (e === P.a ? P.b : P.a).p) < P.r + 6));
          const dashing = t - (me.dashAt || 0) < 800;   // salto corto: deja pasar el salto
          if (d > MAX_MOVE_SPEED * dt + 4 + (dashing ? ABILITIES.dash.dist + 4 : 0) && !viaPortal && me.alive && t - (me.spawnedAt || 0) > 500) {
            me.cheatHits = (me.cheatHits || 0) + 1;
            send(ws, { t: 'pos', p: me.p.map(r2) });
          } else me.p = m.p;
          me.lastS = t;
        }
        if (Array.isArray(m.q) && m.q.length === 4 && m.q.every(Number.isFinite)) me.q = m.q;
        if (Array.isArray(m.v) && m.v.length === 3 && m.v.every(Number.isFinite)) me.v = m.v;
        me.thrust = m.th ? 1 : 0; me.grab = m.g ? 1 : 0;
        break;
      case 'fire': if ((me.stunUntil || 0) <= now()) fire(room, me, m.k === 'c' ? 'c' : 'b', m.o, m.d, WEAPONS[m.w] ? m.w : 'blaster'); break;
      case 'ability': if ((me.stunUntil || 0) <= now()) useAbility(room, me, m); break;
      case 'qc': if (Number.isInteger(m.i) && m.i >= 0 && m.i < QUICK_CHAT.length && room.state !== 'lobby') bcast(room, { t: 'qc', id: me.id, i: m.i }); break;   // chat rápido
      case 'emote': if (EMOTES.includes(m.e) && room.state !== 'lobby') bcast(room, { t: 'emote', id: me.id, e: m.e }); break;   // gestos
      case 'wpn': if (isGun(room)) break; if (Object.hasOwn(WEAPONS, m.w)) { me.loadout = { ...me.loadout, weapon: m.w }; holdWeapon(room, me, m.w); } break;   // ha cambiado de arma en la Armería
      case 'dummy': case 'trainCap': {   // entrenamiento: poner la diana o una cápsula
        if (!room.training || !Array.isArray(m.p) || m.p.length !== 3 || !m.p.every(Number.isFinite)) break;
        if (m.t === 'trainCap') { room.caps = [{ k: 'shield', p: m.p, at: 0 }]; me.shield = 0; bcast(room, { t: 'cap', i: 0, k: 'shield', p: m.p }); break; }
        for (const p of [...room.players.values()]) if (p.bot) { room.players.delete(p.id); bcast(room, { t: 'left', id: p.id }); }
        const b = makePlayer({ id: nextId++, bot: true, name: 'Diana', species: 'droide', color: '#FF5C7A', accessory: 'none', ai: { dummy: true }, alive: true, p: m.p, q: quatLookDir(norm(sub(me.p, m.p))) });
        room.players.set(b.id, b);
        bcast(room, roomInfo(room)); bcast(room, { t: 'spawn', id: b.id, p: b.p, q: b.q, w: 'blaster' });
        break;
      }
      case 'reload': {   // recarga manual: el servidor también llena el cargador (tras su tiempo)
        const w = WEAPONS[m.w] ? m.w : null;
        if (w && me.alive && now() >= (me.reloadBy[w] || 0)) { me.ammoBy[w] = WEAPONS[w].ammo; me.reloadBy[w] = now() + WEAPONS[w].reload * 1000 * 0.9; }
        break;
      }   // paralizado no se dispara
    }
  });

  ws.on('close', () => {
    if (!room || !me) return;
    if (me.watch) { room.watchers = (room.watchers || []).filter(w => w !== me); bcast(room, roomInfo(room)); return; }
    if (me.key && !room.training) (room.ghosts = room.ghosts || new Map()).set(me.key, ghostOf(room, me));   // por si vuelve enseguida
    room.players.delete(me.id);
    bcast(room, { t: 'left', id: me.id });
    if (!humans(room).length) { clearTimeout(room.timer); clearTimeout(room.startTimer); rooms.delete(room.code); return; }
    if (room.adminId === me.id && !room.public) { room.adminId = humans(room)[0].id; room.adminKey = me.key || null; }
    fillBots(room);
    bcast(room, roomInfo(room));
  });
}

// ---------- relevo de anfitrión ----------
// Cada segundo el anfitrión manda a todos una copia pequeña de la sala. Si se va, el siguiente jugador de la lista
// abre la sala con el mismo código en su navegador y la rehace con esa copia; los demás se vuelven a conectar solos.
// Quien vuelve (con su clave de jugador) recupera sus puntos durante GHOST_MS.
const GHOST_MS = 30000;
const KEEP = ['kills', 'deaths', 'assists', 'bestStreak', 'gl', 'mxp', 'mheads', 'team', 'curW', 'loadout', 'noXp'];
function ghostOf(room, p) {
  const g = { id: p.id, until: now() + GHOST_MS, alive: !!p.alive, p: [...p.p], q: [...p.q], hp: p.hp, down: !p.alive && !p.respawnAt && !!room.wave,
    respIn: p.respawnAt ? Math.max(0, p.respawnAt - now()) : null };
  for (const k of KEEP) if (p[k] !== undefined) g[k] = p[k];
  return g;
}
function backupOf(room) {
  const t = now(), W = room.wave;
  const order = humans(room).filter(p => !p.local && p.key).map(p => p.key);
  const admin = room.players.get(room.adminId);
  return {
    code: room.code, public: !!room.public, settings: room.settings, state: room.state, endsIn: Math.max(0, room.endsAt - t),
    score: room.score, adminKey: admin && admin.key || null, order,
    wave: W ? { n: W.n, lives: W.lives, queue: W.queue, restIn: W.rest ? Math.max(0, W.rest - t) : 0, won: W.won, overIn: W.over ? Math.max(0, W.over - t) : 0, ago: t - W.t0 } : null,
    players: [...room.players.values()].map(p => {
      const o = { id: p.id, name: p.name, species: p.species, color: p.color, accessory: p.accessory, skin: p.skin, trail: p.trail, level: p.level, bot: !!p.bot, ...ghostOf(room, p) };
      delete o.until;
      if (p.key) o.key = p.key;
      if (p.al) o.al = p.al;
      if (p.bot && p.ai && !p.al) o.skill = p.ai.skill;
      return o;
    }),
  };
}
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const vec = (v, n, d) => (Array.isArray(v) && v.length === n && v.every(Number.isFinite) ? v.map(Number) : d);
// el nuevo anfitrión rehace la sala con la copia que le llegó
export function restoreRoom(b) {
  if (!b || typeof b !== 'object' || !b.code) return;
  const code = String(b.code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const room = newRoom(code);
  room.public = !!b.public;
  const S = b.settings || {};
  Object.assign(room.settings, {
    mode: MODES[S.mode] ? S.mode : room.settings.mode, map: MAPS[S.map] ? S.map : room.settings.map,
    difficulty: Object.hasOwn(DIFFICULTY, S.difficulty) ? S.difficulty : room.settings.difficulty,
    bots: S.bots !== false, caps: S.caps !== false, randMap: !!S.randMap,
    maxPlayers: Math.max(2, Math.min(12, num(S.maxPlayers, room.settings.maxPlayers))),
    killTarget: Math.max(5, Math.min(50, num(S.killTarget, room.settings.killTarget))),
    minutes: Math.max(2, Math.min(20, num(S.minutes, room.settings.minutes))),
  });
  room.adminKey = b.adminKey || null;
  room.ghosts = new Map();
  const playing = b.state === 'playing';
  if (playing) {
    room.state = 'playing';
    room.map = buildMap(room.settings.map); room.debris = buildDebris(room.map);
    room.endsAt = now() + Math.max(5000, num(b.endsIn, 60000));
    resetModeState(room);   // las banderas vuelven a su base
    if (b.score) room.score = { red: num(b.score.red), blue: num(b.score.blue) };
    if (isCoop(room)) {
      const w = b.wave || {}, t = now();
      room.wave = { n: num(w.n), lives: num(w.lives, WAVES.lives), queue: Array.isArray(w.queue) ? w.queue.filter(k => ALIENS[k]) : [],
        rest: w.restIn ? t + w.restIn : 0, nextAt: 0, won: !!w.won, over: w.overIn ? t + w.overIn : 0, t0: t - num(w.ago) };
    }
    resetHazards(room); resetCaps(room);
  } else room.map = buildMap(room.settings.map);
  let maxId = 0;
  for (const o of Array.isArray(b.players) ? b.players : []) {
    const id = Math.floor(num(o.id)); if (!id) continue;
    maxId = Math.max(maxId, id);
    const keep = {}; for (const k of KEEP) if (o[k] !== undefined) keep[k] = o[k];
    if (keep.loadout) keep.loadout = validLoadout(keep.loadout);
    if (keep.curW && !WEAPONS[keep.curW]) delete keep.curW;
    if (!o.bot) {   // personas: esperan a que vuelvan a conectarse
      if (o.key) room.ghosts.set(String(o.key), { ...o, ...keep, until: now() + GHOST_MS });
      continue;
    }
    if (!playing) continue;   // en la sala de espera no hay bots
    let p;
    if (o.al && ALIENS[o.al]) { const save = nextId; nextId = id; p = addAlien(room, o.al); nextId = save; }
    else {
      p = makePlayer({ id, bot: true, name: cleanName(o.name), species: SPECIES.includes(o.species) ? o.species : 'astro', color: COLORS.includes(o.color) ? o.color : COLORS[0],
        accessory: ACCESSORIES.includes(o.accessory) ? o.accessory : 'none',
        skin: UNLOCKS.skin[o.skin] ? o.skin : 'none', trail: UNLOCKS.trail[o.trail] ? o.trail : 'none',
        ai: { target: null, wander: null, strafe: Math.random() < 0.5 ? 1 : -1, think: 0, burst: 0, skill: num(o.skill, 0.85) } });
      room.players.set(id, p);
    }
    Object.assign(p, keep);
    p.p = vec(o.p, 3, [0, 0, 0]); p.q = vec(o.q, 4, [0, 0, 0, 1]); p.alive = !!o.alive; p.hp = num(o.hp, p.mh || MAX_HP); p.spawnedAt = now();
    p.respawnAt = o.alive ? 0 : now() + (o.respIn == null ? 2500 : o.respIn);
    if (p.al && !p.alive) p.goneAt = now() + 500;
  }
  nextId = Math.max(nextId, maxId + 1);
  rooms.set(code, room);
}

// ---------- bucle ----------
let snapAcc = 0, loop = null, bkAcc = 0;
export function startHostLoop() {
  if (loop) return;
  loop = every(() => {
  const t = now();
  snapAcc += TICK;
  const doSnap = snapAcc >= 0.05; if (doSnap) snapAcc = 0;
  bkAcc += TICK;
  if (bkAcc >= 1) {   // copia de la sala para el relevo
    bkAcc = 0;
    for (const room of rooms.values()) if (!room.training && humans(room).length > 1) bcast(room, { t: 'bk', b: backupOf(room) });
  }
  for (const room of rooms.values()) {
    // quien lleva 8 s sin dar señales (pestaña cerrada de golpe, sin red) se da por ido: así se guarda su sitio por si vuelve
    for (const p of [...room.players.values(), ...(room.watchers || [])]) if (!p.bot && !p.local && p.heard && t - p.heard > 8000 && p.ws.readyState === 1) p.ws.close();
    if (room.state !== 'playing') continue;
    for (const p of room.players.values()) {
      if (!p.alive && p.respawnAt && !(p.ai && p.ai.dummy) && t >= p.respawnAt) { p.respawnAt = 0; spawn(room, p); }
      if (p.bot) stepBot(room, p, TICK);
    }
    stepShots(room, TICK);
    stepMines(room);
    stepDebris(room, TICK);
    if (room.state === 'playing') stepCaps(room);
    if (room.state === 'playing') stepMode(room, TICK);
    if (room.state === 'playing') stepHazards(room, TICK);
    if (room.state === 'playing' && t >= room.endsAt) endMatch(room);
    if (doSnap && (room.recTick = !room.recTick)) recordFrame(room);   // 10 veces por segundo
    if (doSnap) {
      bcast(room, {
        t: 'snap',
        p: [...room.players.values()].map(p => [p.id, ...p.p.map(r2), ...p.q.map(v => Math.round(v * 1000) / 1000), Math.round(p.hp), p.alive ? 1 : 0, p.thrust, p.grab, Math.round(p.shield || 0)]),
        d: room.debris.flatMap(db => db.p.map(v => Math.round(v * 10) / 10)),   // posiciones de la chatarra
        m: modeSnap(room),                                                        // marcador, zona y banderas
        h: hazardSnap(room),                                                      // reloj de la partida y tormenta (rasgos del mapa)
      });
    }
  }
}, TICK * 1000);
}
export function stopHostLoop() { if (loop) loop(); loop = null; rooms.clear(); }
