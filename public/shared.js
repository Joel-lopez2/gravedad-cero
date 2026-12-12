// Constantes, mapa y física compartidos por el servidor y el navegador (sin dependencias).

export const TICK = 1 / 30;               // paso del servidor
export const PLAYER_R = 0.9;              // radio de colisión de un jugador (centro del cuerpo)
export const MAX_HP = 200;
export const RESPAWN_MS = 3000;

// Bala rápida (casi no hay que adelantarse) y con buen daño: 8 disparos al cuerpo o 4 a la cabeza para derribar
// armas: el bláster lo lleva todo el mundo; el arma principal se elige en la Taquilla (se cambia con 1 y 2)
export const WEAPONS = {
  blaster: { id: 'blaster', name: 'Bláster', speed: 150, life: 1.0, damage: 26, interval: 0.12, ammo: 30, reload: 1.5, recoil: 0.25, pellets: 1, spread: 0, zoom: 0.6,
    desc: 'Ráfagas rápidas a media distancia.' },
  sniper: { id: 'sniper', name: 'Francotirador', speed: 420, life: 0.65, damage: 95, interval: 1.1, ammo: 5, reload: 2.2, recoil: 4, pellets: 1, spread: 0, zoom: 0.32,
    desc: 'Un disparo muy potente a larga distancia. Apuntando, la mira amplía mucho.' },
  shotgun: { id: 'shotgun', name: 'Escopeta', speed: 115, life: 0.32, damage: 15, interval: 0.75, ammo: 6, reload: 2.0, recoil: 3.2, pellets: 8, spread: 0.085, zoom: 0.75,
    desc: 'Ocho perdigones a la vez: devastadora de cerca, inútil de lejos.' },
  // armas alienígenas (modelos en alien-weapons.js)
  singularity: { id: 'singularity', name: 'Singularidad', speed: 34, life: 1.1, damage: 0, interval: 0.9, ammo: 3, reload: 2.8, recoil: 2.5, pellets: 1, spread: 0, zoom: 0.7,
    hole: { time: 1.6, pull: 14, force: 26, radius: 8, damage: 105, push: 14 },
    desc: 'Lanza un agujero negro que atrae a los rivales y acaba explotando.' },
  medusa: { id: 'medusa', name: 'Medusa', speed: 44, life: 1.7, damage: 15, interval: 0.6, ammo: 8, reload: 2.0, recoil: 0.8, pellets: 3, spread: 0.1, zoom: 0.7,
    homing: { turn: 0.9, range: 45, cone: 0.5 },
    desc: 'Suelta tres larvas que persiguen un poco al rival.' },
  prism: { id: 'prism', name: 'Prisma', speed: 120, life: 1.6, damage: 36, interval: 0.28, ammo: 14, reload: 1.8, recoil: 0.5, pellets: 1, spread: 0, zoom: 0.55,
    bounces: 2,
    desc: 'Esquirlas de cristal que rebotan hasta dos veces en rocas y paredes.' },
  eel: { id: 'eel', name: 'Anguila', speed: 400, life: 0.1, damage: 17, interval: 0.13, ammo: 40, reload: 1.9, recoil: 0.1, pellets: 1, spread: 0, zoom: 0.75,
    beam: { range: 26, radius: 1.35, jump: 11, jumps: 2, jumpK: 0.6 },
    desc: 'Rayo eléctrico de corto alcance que salta a otros rivales cercanos.' },
};
export const BLASTER = WEAPONS.blaster;
// habilidad (tecla V): la carga explosiva de siempre o un escudo temporal
export const ABILITIES = {
  charge: { id: 'charge', name: 'Carga explosiva', cooldown: 12, desc: 'Se pega a lo que toca y explota al segundo.' },
  shield: { id: 'shield', name: 'Escudo', cooldown: 16, amount: 90, dur: 5, desc: 'Burbuja que absorbe 90 de daño durante 5 segundos.' },
};
export const validLoadout = l => ({ weapon: WEAPONS[l && l.weapon] ? l.weapon : 'blaster', ability: ABILITIES[l && l.ability] ? l.ability : 'charge' });

// ---------- progresión: experiencia, niveles y desbloqueos (se guarda en cada navegador) ----------
// nivel n -> n+1 cuesta 400 + 200·(n-1) de experiencia
// cada nivel cuesta más que el anterior: 1000, 1500, 2000... (nivel 2 = 1000, nivel 5 = 7000, nivel 9 = 22000)
export const xpForLevel = n => (n <= 1 ? 0 : 1000 * (n - 1) + 250 * (n - 1) * (n - 2));
export function levelFromXp(xp) { let n = 1; while (xp >= xpForLevel(n + 1)) n++; return n; }
export const UNLOCKS = {
  species: { astro: 1, piloto: 1, gris: 1, droide: 1, ciclope: 2, pulpo: 3, insecto: 4, reptil: 5, gelatina: 6, dron: 7, mecha: 9 },
  accessory: { none: 1, cape: 2, hat: 4, crown: 8 },
};
// colores: los seis primeros desde el principio, uno más por nivel a partir del 2
export const colorLevel = i => (i < 6 ? 1 : i - 4);
// experiencia de una partida
// experiencia: lo que da cada cosa (en partida salen avisos con estas cantidades)
export const XP = { play: 150, kill: 100, assist: 40, head: 25, streak: 75, capture: 200, flagReturn: 50, zone: 15, zoneEvery: 5, win: 250, daily: 300 };
// Imán de balas: si disparas casi encima de un rival (dentro de este ángulo) la bala se corrige hacia él
export const AIM_MAGNET = { angle: 0.05, range: 90 };
// Disparo a la cabeza: esfera sobre el centro del cuerpo (según hacia dónde mira el personaje)
export const HEAD = { offset: 0.45, radius: 0.58, mult: 2 };
// Cuerpo para los impactos: una esfera más baja que no envuelve la cabeza
export const BODY = { offset: -0.3, radius: 0.98 };   // un poco más grandes que el dibujo: más fácil acertar
// Potenciadores por racha (derribos sin caer): más daño y un escudo extra que se gasta antes que la vida
export const STREAK_BUFFS = [
  { at: 2, dmg: 1.1, shield: 0 },
  { at: 3, dmg: 1.2, shield: 30 },
  { at: 5, dmg: 1.35, shield: 60 },
  { at: 8, dmg: 1.5, shield: 100 },
];
export function streakBuff(streak) {
  let b = { at: 0, dmg: 1, shield: 0 };
  for (const s of STREAK_BUFFS) if (streak >= s.at) b = s;
  return b;
}
// Gira el vector v con el cuaternión q [x, y, z, w]
export function rotate(v, q) {
  const [x, y, z] = v, [qx, qy, qz, qw] = q;
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx];
}
export const CHARGE = { speed: 42, life: 3, fuse: 1.0, radius: 9, damage: 130, push: 26, cooldown: 12, recoil: 7 };

// Moverse no gasta combustible; solo el sprint (Shift). Al soltar las teclas se frena en ~medio segundo.
export const MOVE = { accel: 34, maxSpeed: 15, sprintSpeed: 25, sprintAccel: 50, drag: 0.4, brake: 4.5,
  fuelUse: 0.3, fuelRegen: 0.35, regenDelay: 0.8, pushOff: 18, grabReach: 5 };

export const SPECIES = ['astro', 'piloto', 'gris', 'ciclope', 'pulpo', 'gelatina', 'insecto', 'reptil', 'droide', 'dron', 'mecha'];
export const SPECIES_NAMES = { astro: 'Astronauta', piloto: 'Piloto', gris: 'Gris', ciclope: 'Cíclope', pulpo: 'Pulpo', gelatina: 'Gelatina',
  insecto: 'Insecto', reptil: 'Reptil', droide: 'Droide', dron: 'Dron', mecha: 'Mecha' };
export const COLORS = ['#FFB347', '#FF5C7A', '#6FF3FF', '#9B8CFF', '#7BE08A', '#FFE066', '#FF8FD0', '#5BA8FF', '#F2F4F8', '#FF7A3C', '#3DDCB0', '#C9A0FF'];

export const DEFAULT_SETTINGS = { bots: true, maxPlayers: 8, killTarget: 15, minutes: 8, map: 'hielo', mode: 'ffa', difficulty: 'normal', caps: true };
// dificultad de los bots: cuánto fallan, cuánto tardan en reaccionar y en volver a disparar, y cuánto daño te hacen
export const DIFFICULTY = {
  easy: { name: 'Fácil', err: 2, react: 2, cool: 1.8, dmg: 0.55 },
  normal: { name: 'Normal', err: 1, react: 1, cool: 1, dmg: 1 },
  hard: { name: 'Difícil', err: 0.5, react: 0.45, cool: 0.5, dmg: 1.15 },
};
// cápsulas que flotan por el mapa: se cogen al tocarlas y al rato sale otra en otro sitio
export const CAPS = {
  radius: 2.6, list: ['hp', 'shield', 'dmg', 'hp', 'shield', 'hp'],
  hp: { name: 'Vida', amount: 100, back: 20000, color: '#7be08a' },
  shield: { name: 'Escudo', amount: 75, back: 25000, color: '#5ba8ff' },
  dmg: { name: 'Daño doble', mult: 2, ms: 12000, back: 40000, color: '#ffe066' },
};

// ---------- modos de juego y equipos ----------
export const MODES = {
  ffa: { name: 'Todos contra todos', team: false },
  tdm: { name: 'Por equipos', team: true },
  koth: { name: 'Rey de la colina', team: true },
  ctf: { name: 'Captura de bandera', team: true },
  waves: { name: 'Oleadas', team: true, coop: true },   // pilotos (azul) contra alienígenas (rojo)
};
export const TEAMS = { red: { name: 'Rojo', color: '#ff5d5d' }, blue: { name: 'Azul', color: '#4da3ff' } };
export const KOTH = { points: 100, perSecond: 1.4, moveEvery: 20 };   // la zona cambia de sitio cada 20 s
export const CTF = { captures: 3, touch: 2.6, returnMs: 20000, capRadius: 4 };
// Oleadas: qué alienígenas salen en cada una (para un piloto; con más pilotos salen más) y cómo es cada tipo.
// sc: tamaño · xp: experiencia por derribarlo · dmg: cuánto del daño de su arma hace
export const ALIENS = {
  larva: { name: 'Larva', species: 'insecto', color: '#7BE08A', hp: 70, sc: 0.8, speed: 18, weapon: 'shotgun', dist: [3, 8], dmg: 0.28, xp: 25, rush: true },
  gris: { name: 'Gris', species: 'gris', color: '#9B8CFF', hp: 110, sc: 1, speed: 13, weapon: 'blaster', dmg: 0.5, xp: 40 },
  bruto: { name: 'Bruto', species: 'reptil', color: '#FF7A3C', hp: 260, sc: 1.5, speed: 9, weapon: 'medusa', dmg: 0.6, xp: 80 },
  reina: { name: 'Reina abisal', species: 'pulpo', color: '#C9A0FF', hp: 2600, sc: 3, speed: 9, weapon: 'prism', dist: [16, 30], dmg: 0.6, xp: 400, boss: true, rush: true },
};
export const WAVES = {
  list: [{ larva: 4 }, { larva: 4, gris: 2 }, { gris: 4, bruto: 1 }, { larva: 5, gris: 3, bruto: 1 }, { gris: 4, bruto: 3 }, { reina: 1, larva: 2 }],
  rest: 8000, minutes: 15, maxAlive: 8, lives: 3, allies: 3,   // allies: los bots rellenan hasta este número de pilotos
  hp: { easy: 0.75, normal: 1, hard: 1.3 },
};
// qué hay que conseguir para ganar en cada modo
export function modeGoal(settings) {
  const m = settings.mode || 'ffa';
  if (m === 'tdm') return { kind: 'kills', target: settings.killTarget * 2, text: `Equipo a ${settings.killTarget * 2} derribos` };
  if (m === 'koth') return { kind: 'points', target: KOTH.points, text: `Zona: primero a ${KOTH.points}` };
  if (m === 'ctf') return { kind: 'captures', target: CTF.captures, text: `Primero a ${CTF.captures} capturas` };
  if (m === 'waves') return { kind: 'waves', target: WAVES.list.length, text: 'Derrotad a la Reina abisal' };
  return { kind: 'kills', target: settings.killTarget, text: `Primero a ${settings.killTarget}` };
}
export const MAPS = {
  hielo: { name: 'Asteroides helados', seed: 4242, radius: 95 },
  chatarra: { name: 'Chatarrería orbital', seed: 9090, radius: 95, scrap: true },
  luna: { name: 'Base lunar', seed: 1969, radius: 95, planet: 'luna' },
  marte: { name: 'Cañones de Marte', seed: 2033, radius: 95, planet: 'marte' },
  alien: { name: 'Planeta alienígena', seed: 5150, radius: 95, planet: 'alien' },
  anillo: { name: 'Anillo de gas', seed: 7272, radius: 95, ring: true },
};

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- vectores [x, y, z] ----------
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---------- mapa ----------
// Asteroides como esferas (la colisión es esférica; el dibujo añade relieve encima).
export function buildMap(mapId = 'hielo') {
  const M = MAPS[mapId] || MAPS.hielo;
  const build = M.scrap ? buildScrapMap : M.planet === 'luna' ? buildMoonMap : M.planet === 'marte' ? buildMarsMap
    : M.planet === 'alien' ? buildAlienMap : M.ring ? buildRingMap : buildIceMap;
  return addModeSpots(build(mapId, M));
}
// zona del rey de la colina y bases de las banderas de cada mapa
function addModeSpots(map) {
  const st = (map.pieces || []).find(p => p.type === 'station');
  if (st) {
    // la zona es el interior del núcleo de la estación; se entra por los atraques de arriba y de abajo
    map.koth = { c: [...st.c], r: 5.8, entries: [1, -1].map(s => add(st.c, scale(st.ay, s * (st.hub.H + 6)))) };
  } else if (!map.koth) {
    map.koth = { c: [0, 24, 0], r: 7, entries: [] };   // sobre la gran roca central
  }
  // en los planetas las bases están a ras de suelo, a los dos lados del centro
  const baseY = map.floorY !== undefined ? map.floorY + 4 : 4;
  const base = x => { let p = [x, baseY, 0]; for (let k = 0; k < 20; k++) p = pushOut(map.asteroids, p, 5).p; return p; };
  map.bases = map.floorY !== undefined ? { red: base(-62), blue: base(62) } : { red: base(-map.radius * 0.66), blue: base(map.radius * 0.66) };
  // sitios por los que va saltando la zona del rey de la colina: el principal y otros cinco en espacio abierto,
  // lejos de las bases y separados entre sí (siempre los mismos para cada mapa)
  const rnd = mulberry32(map.id.length * 7919 + 17), spots = [map.koth];
  for (let tries = 0; spots.length < 6 && tries < 3000; tries++) {
    const R = map.radius * 0.58;
    let c = [(rnd() * 2 - 1) * R, (rnd() * 2 - 1) * R * 0.6, (rnd() * 2 - 1) * R];
    if (map.floorY !== undefined) c[1] = map.floorY + 6 + rnd() * 18;
    else if (map.ring) {   // en el anillo, dentro de una de las dos divisiones vacías (las rocas giran y no pasan por ahí)
      const rr = rnd() < 0.5 ? 36 : 61, a = rnd() * Math.PI * 2;
      c = [Math.cos(a) * rr, (rnd() * 2 - 1) * 4, Math.sin(a) * rr];
    }
    if (len(c) > map.radius * 0.62) continue;
    if (nearestSurface(map.asteroids, c).d < 3.5) continue;                              // el centro, libre
    if (dist(c, map.bases.red) < 24 || dist(c, map.bases.blue) < 24) continue;
    if (spots.some(z => dist(z.c, c) < 26)) continue;
    spots.push({ c, r: 7.5, entries: [] });
  }
  map.kothSpots = spots;
  return map;
}
function buildIceMap(mapId, M) {
  const rnd = mulberry32(M.seed);
  const asteroids = [{ c: [0, 0, 0], r: 16, seed: 1 }];   // gran roca central
  let tries = 0;
  while (asteroids.length < 40 && tries++ < 4000) {
    const r = 2.5 + Math.pow(rnd(), 2.2) * 11;
    const c = randInBall(rnd, M.radius - r - 8);
    if (asteroids.some(a => dist(a.c, c) < a.r + r + 7)) continue;
    asteroids.push({ c, r, seed: Math.floor(rnd() * 1e9) });
  }
  // puntos de aparición repartidos por la esfera, en espacio abierto
  const spawns = [];
  const n = 16;
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), th = i * 2.399963;
    let p = scale([Math.cos(th) * rr, y * 0.7, Math.sin(th) * rr], M.radius * 0.7);
    for (let k = 0; k < 30; k++) { p = pushOut(asteroids, p, PLAYER_R + 4).p; }
    spawns.push(p);
  }
  return { id: mapId, name: M.name, radius: M.radius, asteroids, spawns };
}

// ---------- Chatarrería orbital ----------
// Desguace espacial: estación en ruinas en el centro, cascos de naves partidos, racimos de contenedores,
// vigas de celosía y tanques de combustible. La colisión sigue siendo con esferas: cada pieza alargada lleva
// una cadena de esferas por dentro (lo que se ve es lo que choca). pieces = lo que se dibuja; asteroids = esferas.
function perp(d) { const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; return norm(cross(d, a)); }
function randDir(rnd) { for (;;) { const p = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; const l = len(p); if (l > 0.2 && l <= 1) return scale(p, 1 / l); } }
function buildScrapMap(mapId, M) {
  const rnd = mulberry32(M.seed);
  const pieces = [], asteroids = [];
  let sid = 1;
  const fits = (sph, gap) => sph.every(s => len(s.c) + s.r < M.radius - 6 && asteroids.every(a => dist(a.c, s.c) > a.r + s.r + gap)
    && reserved.every(z => dist(z.c, s.c) > z.r + s.r));
  let reserved = [];
  const place = (piece, sph, gap = 6) => {
    if (!fits(sph, gap)) return false;
    piece.first = asteroids.length;
    for (const s of sph) asteroids.push({ c: s.c, r: s.r, seed: sid++, piece: pieces.length });
    piece.count = sph.length; pieces.push(piece);
    return true;
  };
  // 1. estación habitable en el centro: núcleo hueco con atraques arriba y abajo, anillo-pasillo con esclusas,
  //    cuatro pasillos radiales que los unen y mástiles con paneles solares. Todo con paredes huecas (shells).
  const shells = [];
  {
    const ay = norm([0.22, 1, 0.1]), ax = perp(ay), az = cross(ax, ay), c = [0, 0, 0];
    const frame = { c, ax, ay, az };
    const W = (x, y, z) => add(c, add(add(scale(ax, x), scale(ay, y)), scale(az, z)));   // local -> mundo
    const hub = { R: 8, H: 6, t: 0.6, capRho: 2.6 }, ring = { R: 27, r: 4.2, t: 0.5 };
    const spokeAng = [0, 1, 2, 3].map(k => k * Math.PI / 2 + 0.4), lockAng = spokeAng.map(a => a + Math.PI / 4);
    const spokeR = 2.5, spokeT = 0.4, lockRho = 2.2;
    shells.push({ type: 'cyl', ...frame, ...hub, holes: spokeAng.map(theta => ({ theta, rho: spokeR })) });
    shells.push({ type: 'torus', ...frame, ...ring, holes: [
      ...spokeAng.map(phi => ({ phi, psi: Math.PI, rho: spokeR })),   // donde entran los pasillos radiales
      ...lockAng.map(phi => ({ phi, psi: 0, rho: lockRho })),         // esclusas por fuera
    ] });
    for (const a of spokeAng) {
      const d = [Math.cos(a), 0, Math.sin(a)];
      shells.push({ type: 'tube', a: W(d[0] * (hub.R - 0.3), 0, d[2] * (hub.R - 0.3)), b: W(d[0] * (ring.R - ring.r + 0.3), 0, d[2] * (ring.R - ring.r + 0.3)), r: spokeR, t: spokeT });
    }
    // collares de las esclusas y de los atraques (tubos cortos que tapan el borde del agujero)
    for (const a of lockAng) {
      const d = [Math.cos(a), 0, Math.sin(a)], r0 = ring.R + ring.r - 0.3;
      shells.push({ type: 'tube', a: W(d[0] * r0, 0, d[2] * r0), b: W(d[0] * (r0 + 1.6), 0, d[2] * (r0 + 1.6)), r: lockRho + 0.25, t: 0.3 });
    }
    for (const sgn of [1, -1]) shells.push({ type: 'tube', a: W(0, sgn * (hub.H - 0.3), 0), b: W(0, sgn * (hub.H + 1.4), 0), r: hub.capRho + 0.25, t: 0.3 });
    // mástiles y alas solares (macizos), arriba y abajo del núcleo, apartados del atraque
    const solar = [];
    for (const sgn of [1, -1]) {
      const m0 = W(5, sgn * hub.H, 0), m1 = W(5, sgn * (hub.H + 12), 0);
      shells.push({ type: 'capsule', a: m0, b: m1, r: 0.4 });
      for (const side of [1, -1]) {
        // las alas van a lo largo de Z, a un lado del eje: no tapan la entrada del atraque
        const pc = W(5, sgn * (hub.H + 11), side * 9.5);
        shells.push({ type: 'box', c: pc, ax, ay, az, h: [2.6, 0.12, 8] });
        solar.push({ c: pc, sgn, side });
      }
    }
    // interior del núcleo: reactor en el centro y consolas contra la pared, entre los pasillos
    asteroids.push({ c: [0, 0, 0], r: 1.6, seed: sid++, piece: pieces.length });
    const consoles = lockAng.map(a => {
      const rr = hub.R - hub.t - 0.45;
      const cc = W(Math.cos(a) * rr, -1.2, Math.sin(a) * rr);
      // la consola mira al centro: su eje X local es la tangente
      const tx = norm(add(scale(ax, -Math.sin(a)), scale(az, Math.cos(a)))), tz = norm(add(scale(ax, Math.cos(a)), scale(az, Math.sin(a))));
      shells.push({ type: 'box', c: cc, ax: tx, ay, az: tz, h: [1.3, 1.1, 0.45] });
      return { c: cc, a };
    });
    pieces.push({ type: 'station', c, ax, ay, az, hub, ring, spokeAng, lockAng, spokeR, spokeT, lockRho, solar, consoles });
  }
  // las demás piezas no pueden invadir la estación ni sus paneles
  reserved = [{ c: [0, 0, 0], r: 36 }];
  const tryMany = (n, maker) => { let made = 0, tries = 0; while (made < n && tries++ < 600) if (maker()) made++; };
  // 2. cascos de naves partidos (cilindro con proa; la popa rota y abierta)
  tryMany(6, () => {
    const L = 20 + rnd() * 14, h = 3.4 + rnd() * 2.2, dir = randDir(rnd);
    const c = randInBall(rnd, M.radius - L / 2 - 8);
    const sph = [], n = Math.max(3, Math.ceil(L / h));
    for (let i = 0; i < n; i++) { const t = -L / 2 + h * 0.85 + (L - h * 1.7) * i / (n - 1); sph.push({ c: add(c, scale(dir, t)), r: h }); }
    return place({ type: 'hull', c, dir, L, h, roll: rnd() * 6.28, seed: Math.floor(rnd() * 1e9) }, sph);
  });
  // 3. racimos de contenedores de carga
  tryMany(9, () => {
    const c = randInBall(rnd, M.radius - 14), dir = randDir(rnd), side = perp(dir), up = cross(dir, side);
    const n = 3 + Math.floor(rnd() * 4), boxes = [], sph = [];
    for (let i = 0; i < n; i++) {
      const off = add(add(scale(side, (i % 3 - 1) * 2.9), scale(up, Math.floor(i / 3) * 2.9)), scale(dir, (rnd() - 0.5) * 3));
      const p = add(c, off);
      boxes.push({ p, color: Math.floor(rnd() * 5) });
      sph.push({ c: add(p, scale(dir, 1.6)), r: 1.75 }, { c: add(p, scale(dir, -1.6)), r: 1.75 });
    }
    return place({ type: 'containers', c, dir, side, boxes }, sph, 5);
  });
  // 4. vigas de celosía (andamios sueltos de la estación)
  tryMany(7, () => {
    const L = 16 + rnd() * 12, dir = randDir(rnd), c = randInBall(rnd, M.radius - L / 2 - 8), sph = [];
    for (let t = -L / 2 + 1; t <= L / 2 - 1; t += 2) sph.push({ c: add(c, scale(dir, t)), r: 1.2 });
    return place({ type: 'truss', c, dir, L, roll: rnd() * 6.28 }, sph, 5);
  });
  // 5. tanques de combustible esféricos
  tryMany(9, () => {
    const r = 2.4 + rnd() * 2.4, c = randInBall(rnd, M.radius - r - 8);
    return place({ type: 'tank', c, r, dir: randDir(rnd) }, [{ c, r }], 6);
  });
  // puntos de aparición, como en el otro mapa
  const spawns = [];
  for (let i = 0, n = 16; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), th = i * 2.399963;
    let p = scale([Math.cos(th) * rr, y * 0.7, Math.sin(th) * rr], M.radius * 0.7);
    for (let k = 0; k < 30; k++) p = pushOut(asteroids, p, PLAYER_R + 4).p;
    spawns.push(p);
  }
  asteroids.shells = shells;
  return { id: mapId, name: M.name, radius: M.radius, asteroids, spawns, pieces };
}


// ---------- mapas de planeta: Luna, Marte y planeta alienígena ----------
// Se sigue flotando en gravedad cero, pero cerca del suelo del planeta. El suelo es una esfera enorme
// (radio 1000) cuya superficie queda en y = FLOOR_Y: la colisión, los bots y el servidor no cambian.
// Las estructuras son esferas, cápsulas, cajas y discos macizos; todo se coloca en simetría espejo (x -> -x)
// para que en Captura de bandera los dos equipos tengan el mismo terreno.
export const FLOOR_Y = -30, FLOOR_R = 1000;
function planetCtx(M) {
  const ctx = { rnd: mulberry32(M.seed), asteroids: [], shells: [], pieces: [], foot: [], craters: [], sid: 1, avoid: [] };
  ctx.asteroids.push({ c: [0, FLOOR_Y - FLOOR_R, 0], r: FLOOR_R, seed: ctx.sid++, kind: 'floor' });
  // huecos que no se pueden ocupar: zona central, bases de las banderas y el sitio del podio
  ctx.reserved = [{ x: 62, z: 0, r: 11 }, { x: -62, z: 0, r: 11 }, { x: 0, z: 40, r: 9 }];
  ctx.free = (x, z, r, gap = 3) => Math.hypot(x, z) + r < M.radius - 12
    && ctx.reserved.every(q => Math.hypot(q.x - x, q.z - z) > q.r + r)
    && ctx.foot.every(q => Math.hypot(q.x - x, q.z - z) > q.r + r + gap)
    && (x === 0 || Math.abs(x) > r + 1);   // lo que va en espejo no puede tocar su copia
  ctx.mark = (x, z, r) => ctx.foot.push({ x, z, r });
  ctx.sphere = (c, r, kind, extra = {}) => { const a = { c, r, seed: ctx.sid++, kind, ...extra }; ctx.asteroids.push(a); return a; };
  return ctx;
}
// marco local con el eje Y hacia arriba y giro "yaw" alrededor de él
const yawFrame = yaw => ({ ax: [Math.cos(yaw), 0, -Math.sin(yaw)], ay: [0, 1, 0], az: [Math.sin(yaw), 0, Math.cos(yaw)] });
// coloca algo en sus dos lados (x y -x); el giro también se refleja
function mirrored(ctx, n, r, maker, gap = 3, minX = 0) {
  let made = 0, tries = 0;
  while (made < n && tries++ < 500) {
    const x = minX + ctx.rnd() * (85 - minX), z = (ctx.rnd() * 2 - 1) * 80;
    if (!ctx.free(x, z, r, gap) || !ctx.free(-x, z, r, gap)) continue;
    const seed = ctx.rnd(), yaw = ctx.rnd() * Math.PI * 2;
    for (const s of [1, -1]) { maker(s * x, z, s > 0 ? yaw : Math.PI - yaw, mulberry32(Math.floor(seed * 1e9))); ctx.mark(s * x, z, r); }
    made++;
  }
}
// rocas flotando sobre el suelo (en espejo)
function floatingRocks(ctx, n, kind = 'float') {
  let made = 0, tries = 0;
  while (made < n && tries++ < 800) {
    const r = 1.4 + Math.pow(ctx.rnd(), 2) * 4.5, x = 6 + ctx.rnd() * 75, z = (ctx.rnd() * 2 - 1) * 78, y = FLOOR_Y + 10 + ctx.rnd() * 48;
    const c = [x, y, z];
    if (len(c) + r > 85) continue;
    if (ctx.asteroids.some(a => dist(a.c, c) < a.r + r + 5) || ctx.asteroids.some(a => dist(a.c, [-x, y, z]) < a.r + r + 5)) continue;
    if (ctx.avoid.some(q => dist(q.c, c) < q.r + r || dist(q.c, [-x, y, z]) < q.r + r)) continue;   // aire libre (aros)
    if (ctx.shells.some(s => shellDist(s, c, true)[0] < r + 4 || shellDist(s, [-x, y, z], true)[0] < r + 4)) continue;
    ctx.sphere(c, r, kind); ctx.sphere([-x, y, z], r, kind);
    made++;
  }
}
// cráteres (solo dibujo: el suelo de choque sigue liso, y en gravedad cero se flota por encima)
function addCraters(ctx, n, rMin, rMax) {
  let tries = 0;
  while (ctx.craters.length < n * 2 && tries++ < 400) {
    const r = rMin + ctx.rnd() * (rMax - rMin), x = ctx.rnd() * 85, z = (ctx.rnd() * 2 - 1) * 85;
    if (ctx.reserved.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r) || ctx.foot.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r * 0.6)) continue;
    if (ctx.craters.some(q => Math.hypot(q.x - x, q.z - z) < q.r + r)) continue;
    const depth = r * (0.12 + ctx.rnd() * 0.08);
    ctx.craters.push({ x, z, r, depth }, { x: -x, z, r, depth });
  }
}
function planetSpawns(ctx, M) {
  const spawns = [];
  for (let i = 0, n = 16; i < n; i++) {
    const th = i * 2.399963, rr = 22 + (i % 4) * 15;
    let p = [Math.cos(th) * rr, FLOOR_Y + 8 + (i * 7) % 30, Math.sin(th) * rr];
    for (let k = 0; k < 30; k++) p = pushOut(ctx.asteroids, p, PLAYER_R + 4).p;
    spawns.push(p);
  }
  return spawns;
}
// El suelo es una esfera gigante: lejos del centro queda más bajo. Las piezas apoyadas se colocan pensando en un suelo
// plano (FLOOR_Y) y lejos del centro flotaban hasta 3,7 m. Aquí se asientan en el suelo real: las altas crecen hacia
// abajo (su cima no se mueve) y las pequeñas bajan enteras. Colisión y dibujo usan los mismos datos, así que encajan.
const floorHeight = (x, z) => FLOOR_Y - FLOOR_R + Math.sqrt(Math.max(0, FLOOR_R * FLOOR_R - x * x - z * z));
function settleOnFloor(ctx) {
  const done = new Set(), GROUND = FLOOR_Y + 2;   // hasta 2 m: los módulos de aterrizaje se apoyan con patas
  const dropAt = pts => Math.max(0, FLOOR_Y - Math.min(...pts.map(([x, z]) => floorHeight(x, z))));
  for (const p of ctx.pieces) {
    if (p.h && p.c && p.ax) {   // caja con su marco
      if (done.has(p.c) || p.c[1] - p.h[1] > GROUND) continue;
      const corners = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        corners.push([p.c[0] + p.ax[0] * p.h[0] * sx + p.az[0] * p.h[2] * sz, p.c[2] + p.ax[2] * p.h[0] * sx + p.az[2] * p.h[2] * sz]);
      const d = dropAt(corners); if (d < 0.05) continue;
      done.add(p.c);
      if (p.h[1] * 2 > 6 && !done.has(p.h)) { p.h[1] += d / 2; p.c[1] -= d / 2; done.add(p.h); } else p.c[1] -= d;
    } else if (p.a && p.b && p.r) {   // cápsula: chimeneas, agujas, tallos de seta, módulos tumbados
      if (done.has(p.a)) continue;
      const lo = p.a[1] <= p.b[1] ? p.a : p.b, hi = lo === p.a ? p.b : p.a;
      if (lo[1] - p.r > GROUND) continue;
      const d = dropAt([[lo[0], lo[2]], [hi[0], hi[2]]]); if (d < 0.05) continue;
      done.add(p.a); done.add(p.b);
      lo[1] -= d; if (hi[1] - lo[1] < 3 + d) hi[1] -= d;
    }
  }
  for (const a of ctx.asteroids) {   // rocas y cúpulas apoyadas
    if ((a.kind !== 'boulder' && a.kind !== 'dome') || done.has(a.c) || a.c[1] - a.r > GROUND) continue;
    const d = dropAt([[a.c[0], a.c[2]]]); if (d > 0.05) { a.c[1] -= d; done.add(a.c); }
  }
}
function finishPlanet(mapId, M, ctx, koth) {
  settleOnFloor(ctx);
  ctx.asteroids.shells = ctx.shells;
  return { id: mapId, name: M.name, radius: M.radius, asteroids: ctx.asteroids, spawns: planetSpawns(ctx, M), pieces: ctx.pieces,
    floorY: FLOOR_Y, craters: ctx.craters, planet: M.planet, koth, podium: [0, FLOOR_Y, 40] };
}

// ---- Luna: base lunar en el centro (cúpula, módulos y antena), módulos de aterrizaje, rocas y cráteres ----
function buildMoonMap(mapId, M) {
  const ctx = planetCtx(M), { shells, pieces } = ctx;
  // lanzaderas magnéticas: aros flotando en el aire, uno a cada lado; al atravesarlos te disparan a la otra mitad
  // tres aros a distintas alturas y en distintas direcciones (uno bajo, uno a media altura y uno alto que cae en picado)
  const launchers = [
    [[32, FLOOR_Y + 12, -36], [-50, FLOOR_Y + 26, 22]],
    [[-34, FLOOR_Y + 24, -28], [55, FLOOR_Y + 10, 34]],
    [[0, FLOOR_Y + 36, 34], [6, FLOOR_Y + 12, -62]],
  ].map(([p, to]) => {
    ctx.avoid.push({ c: p, r: 7 });
    return { p, dir: norm(sub(to, p)), speed: 38, r: 3 };
  });
  // base: cúpula central, cuatro módulos en diagonal con cúpulas pequeñas al final y una antena encima
  ctx.sphere([0, FLOOR_Y - 2, 0], 8, 'dome', { tone: 0 });
  for (const ang of [45, 135, 225, 315].map(d => d * Math.PI / 180)) {
    const d = [Math.cos(ang), 0, Math.sin(ang)], y = FLOOR_Y + 2.1;
    const a = [d[0] * 7, y, d[2] * 7], b = [d[0] * 19, y, d[2] * 19];
    shells.push({ type: 'capsule', a, b, r: 2.4 }); pieces.push({ type: 'module', a, b, r: 2.4 });
    ctx.sphere([d[0] * 22, FLOOR_Y - 0.6, d[2] * 22], 3.6, 'dome', { tone: 1 });
  }
  const m0 = [0, FLOOR_Y + 5.5, 0], m1 = [0, FLOOR_Y + 17, 0];
  shells.push({ type: 'capsule', a: m0, b: m1, r: 0.35 }); pieces.push({ type: 'antenna', a: m0, b: m1 });
  ctx.mark(0, 0, 25);
  // en cada lado: módulo de aterrizaje (caja sobre patas) y una pequeña avanzadilla junto a la base de la bandera
  for (const s of [1, -1]) {
    const c = [s * 72, FLOOR_Y + 2.2, 12], f = yawFrame(s * 0.4);
    shells.push({ type: 'box', c, ...f, h: [3, 2.2, 3] }); pieces.push({ type: 'crate', c, ...f, h: [3, 2.2, 3] });
    ctx.mark(c[0], c[2], 5);
  }
  mirrored(ctx, 3, 6, (x, z, yaw) => {
    const c = [x, FLOOR_Y + 3.8, z], f = yawFrame(yaw);
    shells.push({ type: 'box', c, ...f, h: [2.6, 2.2, 2.6] }); pieces.push({ type: 'lander', c, ...f, h: [2.6, 2.2, 2.6] });
  }, 6, 18);
  // rocas medio enterradas, sueltas y en grupos
  mirrored(ctx, 14, 4, (x, z, yaw, r) => { const rr = 1.2 + r() * 3.4; ctx.sphere([x, FLOOR_Y - rr * 0.35, z], rr, 'boulder'); }, 2, 8);
  addCraters(ctx, 9, 5, 15);
  floatingRocks(ctx, 6);
  return Object.assign(finishPlanet(mapId, M, ctx, { c: [0, FLOOR_Y + 11, 0], r: 7.5, entries: [] }), { launchers, meteors: true });
}

// ---- Marte: hábitat de cúpulas en el centro, mesetas, cañón con dos paredes, chimeneas de roca y rovers ----
function buildMarsMap(mapId, M) {
  const ctx = planetCtx(M), { shells, pieces } = ctx;
  // géiseres: chorros de gas que salen del suelo cada pocos segundos (en espejo)
  const geysers = [];
  for (const [x, z] of [[22, -30], [55, 30], [28, 52], [64, -40]]) for (const s of [1, -1]) {
    geysers.push({ p: [s * x, FLOOR_Y, z], r: 3.2, h: 18 });
    ctx.reserved.push({ x: s * x, z, r: 4 });
  }
  ctx.sphere([0, FLOOR_Y - 2.5, 0], 8, 'dome', { tone: 0 });
  for (const s of [1, -1]) {
    ctx.sphere([0, FLOOR_Y - 1, s * 17], 4.5, 'dome', { tone: 1 });
    const a = [0, FLOOR_Y + 1.4, s * 6.5], b = [0, FLOOR_Y + 1.4, s * 13];
    shells.push({ type: 'capsule', a, b, r: 1.5 }); pieces.push({ type: 'module', a, b, r: 1.5 });
  }
  ctx.mark(0, 0, 14); ctx.mark(0, 17, 6); ctx.mark(0, -17, 6);
  // paredes del cañón a los dos lados del centro, con un paso en medio hacia cada base
  for (const s of [1, -1]) for (const zs of [1, -1]) {
    const c = [s * 42, FLOOR_Y + 5, zs * 30], f = yawFrame(0), h = [3.2, 7, 15];
    shells.push({ type: 'box', c, ...f, h }); pieces.push({ type: 'mesa', c, ...f, h });
    ctx.mark(c[0], c[2] - 8, 5); ctx.mark(c[0], c[2] + 8, 5); ctx.mark(c[0], c[2], 5);
  }
  // mesetas (cajas anchas de techo plano) y chimeneas de roca
  mirrored(ctx, 3, 9, (x, z, yaw, r) => {
    const h = [5 + r() * 3, 3 + r() * 4, 4 + r() * 3], c = [x, FLOOR_Y + h[1] - 1, z], f = yawFrame(yaw);
    shells.push({ type: 'box', c, ...f, h }); pieces.push({ type: 'mesa', c, ...f, h });
  }, 6, 14);
  mirrored(ctx, 5, 3, (x, z, yaw, r) => {
    const rr = 1.4 + r() * 1.2, hh = 8 + r() * 14, a = [x, FLOOR_Y - 1, z], b = [x, FLOOR_Y + hh, z];
    shells.push({ type: 'capsule', a, b, r: rr }); pieces.push({ type: 'hoodoo', a, b, r: rr });
  }, 4, 10);
  mirrored(ctx, 1, 4, (x, z, yaw) => {
    const c = [x, FLOOR_Y + 1.6, z], f = yawFrame(yaw);
    shells.push({ type: 'box', c, ...f, h: [1.6, 1.0, 2.6] }); pieces.push({ type: 'rover', c, ...f, h: [1.6, 1.0, 2.6] });
  }, 4, 16);
  mirrored(ctx, 10, 4, (x, z, yaw, r) => { const rr = 1 + r() * 2.8; ctx.sphere([x, FLOOR_Y - rr * 0.3, z], rr, 'boulder'); }, 2, 8);
  addCraters(ctx, 5, 6, 13);
  floatingRocks(ctx, 5);
  return Object.assign(finishPlanet(mapId, M, ctx, { c: [0, FLOOR_Y + 11, 0], r: 7.5, entries: [] }), { geysers, storm: true, devils: 3 });
}

// ---- Planeta alienígena: círculo de monolitos con altar, setas gigantes, agujas de cristal y arcos de roca ----
function buildAlienMap(mapId, M) {
  const ctx = planetCtx(M), { shells, pieces } = ctx;
  // dos parejas de portales que cruzan de un lado al otro del mapa; cada uno mira hacia el centro
  const portals = [];
  // flotando en el aire, cada pareja a una altura distinta
  for (const [z, h] of [[38, 16], [-38, 28]]) {
    const end = s => { const p = [s * 50, FLOOR_Y + h, z]; return { p, n: norm([-p[0], 0, -p[2]]) }; };
    portals.push({ a: end(-1), b: end(1), r: 2.8 });
    ctx.avoid.push({ c: [-50, FLOOR_Y + h, z], r: 7 }, { c: [50, FLOOR_Y + h, z], r: 7 });
  }
  // altar: plataforma redonda y seis monolitos alrededor (simétricos respecto a x)
  const plat = { type: 'disc', c: [0, FLOOR_Y + 0.5, 0], ...yawFrame(0), R: 10, H: 0.8 };
  shells.push(plat); pieces.push({ ...plat, type: 'altar' });
  for (let k = 0; k < 6; k++) {
    const ang = (30 + k * 60) * Math.PI / 180, c = [Math.cos(ang) * 13.5, FLOOR_Y + 4.5, Math.sin(ang) * 13.5], f = yawFrame(-ang), h = [0.8, 5, 1.6];
    shells.push({ type: 'box', c, ...f, h }); pieces.push({ type: 'monolith', c, ...f, h });
  }
  ctx.mark(0, 0, 17);
  // arcos de roca: una cadena de esferas en semicírculo (lo que se dibuja es un tubo por encima)
  for (const s of [1, -1]) {
    const cx = s * 40, R = 9, r = 1.9, pts = [];
    for (let i = 0; i <= 10; i++) { const t = Math.PI * i / 10; pts.push([cx, FLOOR_Y - 1 + Math.sin(t) * R, Math.cos(t) * R]); }
    for (const p of pts) ctx.sphere(p, r, 'archPart');
    pieces.push({ type: 'arch', c: [cx, FLOOR_Y - 1, 0], R, r });
    ctx.mark(cx, 9, 3); ctx.mark(cx, -9, 3); ctx.mark(cx, 0, 4);
  }
  // setas gigantes: pie (cápsula) y sombrero (disco macizo)
  mirrored(ctx, 5, 6, (x, z, yaw, r) => {
    const hh = 9 + r() * 12, rr = 0.9 + r() * 0.7, R = 3.8 + r() * 3, a = [x, FLOOR_Y - 1, z], b = [x, FLOOR_Y + hh, z];
    shells.push({ type: 'capsule', a, b, r: rr });
    const cap = { type: 'disc', c: [x, FLOOR_Y + hh + 0.4, z], ...yawFrame(0), R, H: 0.7 };
    shells.push(cap);
    pieces.push({ type: 'mushroom', a, b, r: rr, R, cap: cap.c, hue: r() });
  }, 4, 10);
  // agujas de cristal inclinadas
  mirrored(ctx, 6, 3, (x, z, yaw, r) => {
    const L = 7 + r() * 10, rr = 0.7 + r() * 0.7, tilt = 0.15 + r() * 0.35;
    const dir = norm([Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw)]);
    const a = [x, FLOOR_Y - 1, z], b = add(a, scale(dir, L));
    shells.push({ type: 'capsule', a, b, r: rr }); pieces.push({ type: 'spire', a, b, r: rr, hue: r() });
  }, 3, 8);
  mirrored(ctx, 8, 3, (x, z, yaw, r) => { const rr = 1 + r() * 2.4; ctx.sphere([x, FLOOR_Y - rr * 0.3, z], rr, 'boulder'); }, 2, 8);
  addCraters(ctx, 3, 6, 10);
  floatingRocks(ctx, 7);
  const bouncers = pieces.filter(p => p.type === 'mushroom').map(p => ({ c: p.cap, R: p.R, H: 0.7 }));
  return Object.assign(finishPlanet(mapId, M, ctx, { c: [0, FLOOR_Y + 7.5, 0], r: 8, entries: [] }), { portals, bouncers });
}

// ---- Anillo de gas: dentro de los anillos de un gigante gaseoso; rocas y hielo repartidos en una capa plana ----
function buildRingMap(mapId, M) {
  const rnd = mulberry32(M.seed);
  const asteroids = [{ c: [0, 0, 0], r: 12, seed: 1 }];   // gran trozo central
  let tries = 0;
  // capa fina (|y| pequeño) con dos franjas casi vacías, como las divisiones de los anillos; en espejo (x -> -x)
  while (asteroids.length < 56 && tries++ < 6000) {
    const r = 1.6 + Math.pow(rnd(), 2.4) * 7.5;
    const rad = 16 + rnd() * 70, th = rnd() * Math.PI * 2;
    if (rad + r > 28 && rad - r < 44) continue;   // divisiones del anillo vacías del todo (anchas como la zona): ahí van la zona y las bases
    if (rad + r > 53 && rad - r < 69) continue;
    const y = (rnd() + rnd() + rnd() - 1.5) * 9;
    const c = [Math.cos(th) * rad, y, Math.sin(th) * rad];
    if (Math.abs(c[0]) < r + 2 || len(c) + r > M.radius - 8) continue;
    const m = [-c[0], c[1], c[2]];
    if ([c, m].some(p => asteroids.some(a => dist(a.c, p) < a.r + r + 6))) continue;
    if ([c, m].some(p => Math.abs(Math.abs(p[0]) - 62) < 9 && Math.abs(p[2]) < 9 && Math.abs(p[1]) < 9)) continue;   // bases libres
    asteroids.push({ c, r, seed: Math.floor(rnd() * 1e9) }, { c: m, r, seed: Math.floor(rnd() * 1e9) });
  }
  const spawns = [];
  for (let i = 0, n = 16; i < n; i++) {
    const th = i * 2.399963, rr = 25 + (i % 4) * 14;
    let p = [Math.cos(th) * rr, ((i * 5) % 22) - 11, Math.sin(th) * rr];
    for (let k = 0; k < 30; k++) p = pushOut(asteroids, p, PLAYER_R + 4).p;
    spawns.push(p);
  }
  for (const a of asteroids) a.c0 = [...a.c];   // posición de partida: el anillo gira alrededor del eje Y
  return { id: mapId, name: M.name, radius: M.radius, asteroids, spawns, ring: true, koth: { c: [0, 20, 0], r: 7.5, entries: [] },
    spin: Math.PI * 2 / 240, bolts: true };   // una vuelta cada 4 minutos
}
// gira un punto alrededor del eje Y (igual que rotation.y de three.js)
export function throughRing(L, p) {
  const rel = sub(p, L.p), along = dot(rel, L.dir), radial = len(sub(rel, scale(L.dir, along)));
  return Math.abs(along) < 1.6 && radial < L.r;
}
export function rotY(p, a) { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; }
// ajusta las rocas del anillo al ángulo de giro actual
export function spinRing(asteroids, ang) { for (const a of asteroids) if (a.c0) a.c = rotY(a.c0, ang); }
// remolinos de polvo de Marte: su posición depende solo del tiempo de partida (servidor y jugadores coinciden)
export function devilPos(i, t) {
  const ph = i * 2.1;
  return [Math.sin(t * 0.045 + ph) * 55 + Math.sin(t * 0.11 + ph * 2) * 10, Math.cos(t * 0.037 + ph * 1.3) * 55 + Math.cos(t * 0.09 + ph) * 10];
}
// horario de los géiseres: cada uno sale 1,6 s de cada 7 s, escalonados
export const GEYSER = { every: 7, on: 1.6, step: 1.2, lift: 75 };
export const geyserOn = (i, t) => ((t + i * GEYSER.step) % GEYSER.every) < GEYSER.on;
export const HAZ = { meteorR: 7, meteorDmg: 70, meteorPush: 22, meteorWarn: 2000, boltR: 6, boltDmg: 75, boltPush: 14, boltWarn: 2500, stunMs: 3000,
  stormFirst: 40, stormEvery: 60, stormLen: 15, devilR: 7, devilH: 24 };

// Chatarra de hielo flotante: bloques que se mueven al dispararles o chocar con ellos (el servidor los simula).
export const DEBRIS = { count: 30, drag: 0.25, boltPush: 1.6, blastPush: 1.3, minBounce: 0.9, minDrift: 0.25 };
export function buildDebris(map, seed = 777) {
  const rnd = mulberry32(seed), out = [];
  let tries = 0;
  while (out.length < DEBRIS.count && tries++ < 3000) {
    const r = 0.7 + rnd() * 1.4;
    const p = randInBall(rnd, map.radius - 12);
    if (map.asteroids.some(a => dist(a.c, p) < a.r + r + 3)) continue;
    if (pushOut(map.asteroids, p, r + 2).n) continue;   // tampoco dentro ni pegada a piezas (rovers, estación, mesetas…)
    if (out.some(d => dist(d.p, p) < d.r + r + 2)) continue;
    // en la chatarrería casi todo son restos metálicos; entre los asteroides, sobre todo hielo
    const iceShare = { chatarra: 0.15, luna: 0.25, marte: 0.05, alien: 0.35, anillo: 0.85 }[map.id] ?? 0.7;
    out.push({ id: out.length, p, v: [(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6], r, kind: rnd() < iceShare ? 'hielo' : 'resto', seed: Math.floor(rnd() * 1e9) });
  }
  return out;
}

function randInBall(rnd, R) {
  for (;;) {
    const p = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1];
    if (len(p) <= 1) return scale(p, R);
  }
}

// ---------- paredes huecas (estación por dentro) ----------
// Además de las esferas macizas, un mapa puede tener "carcasas": paredes con grosor (anillo, núcleo, pasillos),
// con agujeros (puertas, esclusas, atraques), y piezas macizas con forma (cajas, cápsulas). Se guardan en
// asteroids.shells para que todas las funciones de choque las tengan en cuenta sin cambiar quién las llama.
// Cada carcasa usa su propio marco local (c, ax, ay, az): ay es el eje de la estación.
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
function toLocal(s, p) { const d = sub(p, s.c); return [dot(d, s.ax), dot(d, s.ay), dot(d, s.az)]; }
const sdBox2 = (kx, ky) => Math.hypot(Math.max(kx, 0), Math.max(ky, 0)) + Math.min(Math.max(kx, ky), 0);
// distancia a la pared (negativa dentro del material) y si el punto cae en un agujero (ahí no hay pared)
// raw: distancia "geométrica" sin extremos abiertos ni agujeros (siempre finita): para calcular la dirección de empuje
export function shellDist(s, p, raw = false) {
  if (s.type === 'tube' || s.type === 'capsule') {
    const ab = sub(s.b, s.a), L = len(ab), d = scale(ab, 1 / L), h = dot(sub(p, s.a), d);
    if (s.type === 'tube' && !raw && (h < 0 || h > L)) return [Infinity, true];   // pasillo abierto por los extremos
    const q = add(s.a, scale(d, Math.max(0, Math.min(L, h)))), r = dist(p, q);
    return s.type === 'capsule' ? [r - s.r, false] : [Math.abs(r - (s.r - s.t / 2)) - s.t / 2, false];
  }
  const [x, y, z] = toLocal(s, p);
  if (s.type === 'disc') {   // cilindro macizo (plataformas, sombreros de las setas)
    return [sdBox2(Math.hypot(x, z) - s.R, Math.abs(y) - s.H), false];
  }
  if (s.type === 'box') {
    const qx = Math.abs(x) - s.h[0], qy = Math.abs(y) - s.h[1], qz = Math.abs(z) - s.h[2];
    return [Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0), false];
  }
  if (s.type === 'torus') {
    const q = Math.hypot(x, z), rm = s.r - s.t / 2, dt = Math.hypot(q - s.R, y);
    const d = Math.abs(dt - rm) - s.t / 2;
    if (!raw && d < 2) {
      const phi = Math.atan2(z, x), psi = Math.atan2(y, q - s.R);
      for (const h of s.holes) if (Math.hypot(angDiff(phi, h.phi) * (s.R + rm * Math.cos(psi)), angDiff(psi, h.psi) * rm) < h.rho) return [d, true];
    }
    return [d, false];
  }
  if (s.type === 'cyl') {   // cilindro hueco con tapas (el núcleo)
    // material = pared lateral (radio R-t..R) + dos tapas (anillos de capRho..R en |y| de H-t..H).
    // El atraque es simplemente que las tapas empiezan en capRho: ahí no hay material.
    const rad = Math.hypot(x, z), ay = Math.abs(y);
    const side = sdBox2(Math.abs(rad - (s.R - s.t / 2)) - s.t / 2, Math.abs(ay - s.H / 2) - s.H / 2);
    const cap = sdBox2(Math.abs(rad - (s.capRho + s.R) / 2) - (s.R - s.capRho) / 2, Math.abs(ay - (s.H - s.t / 2)) - s.t / 2);
    if (!raw && side < cap && side < 2) {   // lo más cercano es la pared lateral: ¿cae en el agujero de un pasillo?
      const th = Math.atan2(z, x);
      for (const h of s.holes) if (Math.hypot(angDiff(th, h.theta) * s.R, y) < h.rho) return [cap, false];
    }
    return [Math.min(side, cap), false];
  }
  return [Infinity, true];
}
// dirección para salir de la pared (gradiente numérico de la distancia, sin contar los agujeros)
function shellGrad(s, p) {
  const e = 0.03, g = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const a = [...p], b = [...p]; a[k] += e; b[k] -= e;
    g[k] = shellDist(s, a, true)[0] - shellDist(s, b, true)[0];
  }
  // con una muestra a cada lado del extremo de un tubo la resta salía infinita y el jugador acababa en NaN (pantalla azul)
  if (!g.every(Number.isFinite) || len(g) < 1e-9) return [0, 0, 0];
  return norm(g);
}
// esfera que envuelve cada carcasa: para descartar rápido las que están lejos
function shellBound(s) {
  if (!s._b) {
    if (s.type === 'tube' || s.type === 'capsule') s._b = { c: scale(add(s.a, s.b), 0.5), r: dist(s.a, s.b) / 2 + s.r + 0.5 };
    else if (s.type === 'box') s._b = { c: s.c, r: len(s.h) + 0.5 };
    else if (s.type === 'torus') s._b = { c: s.c, r: s.R + s.r + 0.5 };
    else if (s.type === 'disc') s._b = { c: s.c, r: Math.hypot(s.R, s.H) + 0.5 };
    else s._b = { c: s.c, r: Math.hypot(s.R, s.H) + 0.5 };
  }
  return s._b;
}
function shellsPush(shells, p, radius, out) {
  for (let pass = 0; pass < 2; pass++) {
    for (const s of shells) {
      const b = shellBound(s); if (dist(b.c, p) > b.r + radius) continue;
      const [d, open] = shellDist(s, p);
      if (open || d >= radius) continue;
      const n = shellGrad(s, p);
      if (!n[0] && !n[1] && !n[2]) continue;
      const np = add(p, scale(n, radius - d));
      if (!np.every(Number.isFinite)) continue;   // nunca devolver una posición inválida
      p = np; out.n = n; out.hit = -2;
    }
  }
  return p;
}
function shellsSeg(shells, a, b) {
  const L = dist(a, b); if (L < 1e-6) return -1;
  const dir = scale(sub(b, a), 1 / L);
  let best = -1;
  for (const s of shells) {
    const bd = shellBound(s), f = sub(a, bd.c), proj = dot(f, dir);
    const closest = Math.sqrt(Math.max(0, dot(f, f) - proj * proj));
    if (closest > bd.r || (proj > bd.r && dot(f, f) > bd.r * bd.r)) continue;   // el segmento ni pasa cerca
    let t = 0;
    while (t <= L) {
      const p = add(a, scale(dir, t)), [d, open] = shellDist(s, p);
      if (!open && d < 0.03) { if (best < 0 || t / L < best) best = t / L; break; }
      t += open ? 0.35 : Math.max(d, 0.08);
    }
  }
  return best;
}

// Saca un punto de dentro de los asteroides. Devuelve { p, n (normal o null), hit (índice) }.
export function pushOut(asteroids, p, radius) {
  let n = null, hit = -1;
  for (let i = 0; i < asteroids.length; i++) {
    const a = asteroids[i];
    const d = sub(p, a.c), l = len(d), min = a.r + radius;
    if (l < min) {
      const dir = l > 1e-6 ? scale(d, 1 / l) : [0, 1, 0];
      p = add(a.c, scale(dir, min)); n = dir; hit = i;
    }
  }
  if (asteroids.shells) { const out = { n, hit }; p = shellsPush(asteroids.shells, p, radius, out); n = out.n; hit = out.hit; }
  return { p, n, hit };
}

// Distancia de un punto a la superficie del asteroide más cercano.
export function nearestSurface(asteroids, p) {
  let best = Infinity, idx = -1, normal = null;
  for (let i = 0; i < asteroids.length; i++) {
    const a = asteroids[i], d = sub(p, a.c), l = len(d), s = l - a.r;
    if (s < best) { best = s; idx = i; normal = scale(d, 1 / (l || 1)); }
  }
  let point = idx >= 0 ? add(asteroids[idx].c, scale(normal, asteroids[idx].r)) : null;
  for (const sh of asteroids.shells || []) {   // paredes huecas: la más cercana que no esté en un agujero
    const b = shellBound(sh); if (dist(b.c, p) - b.r > best) continue;
    const [d, open] = shellDist(sh, p);
    if (open || d >= best) continue;
    best = d; idx = -2; normal = shellGrad(sh, p); point = sub(p, scale(normal, d));
  }
  return { d: best, i: idx, n: normal, point };
}

// Primer impacto del segmento a->b con una esfera (centro c, radio r). Devuelve t en [0,1] o -1.
export function segSphere(a, b, c, r) {
  const d = sub(b, a), f = sub(a, c);
  const A = dot(d, d), B = 2 * dot(f, d), C = dot(f, f) - r * r;
  if (C < 0) return 0;
  const disc = B * B - 4 * A * C;
  if (disc < 0 || A < 1e-9) return -1;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  return t >= 0 && t <= 1 ? t : -1;
}

// Primer asteroide que corta el segmento. Devuelve { t, i } o null.
export function segAsteroids(asteroids, a, b) {
  let best = null;
  for (let i = 0; i < asteroids.length; i++) {
    const t = segSphere(a, b, asteroids[i].c, asteroids[i].r);
    if (t >= 0 && (!best || t < best.t)) best = { t, i };
  }
  if (asteroids.shells) { const t = shellsSeg(asteroids.shells, a, b); if (t >= 0 && (!best || t < best.t)) best = { t, i: -2 }; }
  return best;
}

// ---------- cuaterniones [x, y, z, w] (para los bots del servidor) ----------
// Orientación que mira hacia dir (adelante = -Z), con "arriba" aproximado.
export function quatLookDir(dir, up = [0, 1, 0]) {
  const z = norm(scale(dir, -1));
  let x = cross(up, z);
  if (len(x) < 1e-4) x = cross([1, 0, 0], z);
  x = norm(x);
  const y = cross(z, x);
  const m00 = x[0], m01 = y[0], m02 = z[0], m10 = x[1], m11 = y[1], m12 = z[1], m20 = x[2], m21 = y[2], m22 = z[2];
  const tr = m00 + m11 + m22;
  let qx, qy, qz, qw;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); qw = 0.25 / s; qx = (m21 - m12) * s; qy = (m02 - m20) * s; qz = (m10 - m01) * s; }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); qw = (m21 - m12) / s; qx = 0.25 * s; qy = (m01 + m10) / s; qz = (m02 + m20) / s; }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); qw = (m02 - m20) / s; qx = (m01 + m10) / s; qy = 0.25 * s; qz = (m12 + m21) / s; }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); qw = (m10 - m01) / s; qx = (m02 + m20) / s; qy = (m12 + m21) / s; qz = 0.25 * s; }
  return [qx, qy, qz, qw];
}
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
