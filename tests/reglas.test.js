// Pruebas de las reglas del juego (public/shared.js): no hace falta navegador.
// Se ejecutan con: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  xpForLevel, levelFromXp, UNLOCKS, SKINS, TRAILS, fitLoadout, validLoadout, WEAPONS, ABILITIES,
  MODES, MAPS, modeGoal, DEFAULT_SETTINGS, buildMap, segAsteroids, QUICK_CHAT, GUN_ORDER,
} from '../public/shared.js';

test('niveles: cada nivel cuesta más que el anterior y la experiencia se convierte bien en nivel', () => {
  assert.equal(xpForLevel(1), 0);
  assert.equal(xpForLevel(2), 1000);
  assert.equal(xpForLevel(5), 7000);
  for (let n = 2; n < 30; n++) assert.ok(xpForLevel(n + 1) - xpForLevel(n) > xpForLevel(n) - xpForLevel(n - 1), `nivel ${n}`);
  for (let n = 1; n <= 25; n++) {
    assert.equal(levelFromXp(xpForLevel(n)), n);
    if (n > 1) assert.equal(levelFromXp(xpForLevel(n) - 1), n - 1);
  }
});

test('desbloqueos: todo se consigue entre el nivel 1 y el 20, y cada aspecto y estela existe', () => {
  for (const [cat, list] of Object.entries(UNLOCKS)) for (const [k, lv] of Object.entries(list)) assert.ok(lv >= 1 && lv <= 20, `${cat}.${k} = ${lv}`);
  assert.equal(UNLOCKS.skin.galaxy, 20, 'Galaxia es la recompensa del nivel 20');
  for (const s of Object.keys(UNLOCKS.skin)) assert.ok(s in SKINS, `aspecto ${s}`);
  for (const t of Object.keys(UNLOCKS.trail)) assert.ok(t in TRAILS, `estela ${t}`);
  for (const a of Object.keys(UNLOCKS.ability)) assert.ok(ABILITIES[a], `habilidad ${a}`);
});

test('equipamiento: no se puede llevar una habilidad por encima de tu nivel', () => {
  assert.deepEqual(validLoadout(null), { weapon: 'blaster', ability: 'charge' });
  assert.deepEqual(validLoadout({ weapon: 'trampa', ability: 'volar' }), { weapon: 'blaster', ability: 'charge' });
  assert.equal(fitLoadout({ weapon: 'sniper', ability: 'mine' }, 1).ability, 'charge');
  assert.equal(fitLoadout({ weapon: 'sniper', ability: 'mine' }, 7).ability, 'mine');
  assert.equal(fitLoadout({ weapon: 'sniper', ability: 'hook' }, 3).ability, 'hook');
  assert.equal(validLoadout({ weapon: 'sniper', ability: 'dash' }).ability, 'charge', 'el salto corto se quitó: quien lo llevaba pasa a la carga');
});

test('modos: cada modo tiene su objetivo y la Carrera de armas usa armas que existen', () => {
  for (const mode of Object.keys(MODES)) {
    const g = modeGoal({ ...DEFAULT_SETTINGS, mode });
    assert.ok(g && typeof g.text === 'string' && g.text.length > 3, mode);
  }
  for (const w of GUN_ORDER) assert.ok(WEAPONS[w], `arma ${w}`);
  assert.equal(QUICK_CHAT.length, 6);
});

test('mapas: cada mapa se construye, tiene rocas dentro del límite y puntos de salida', () => {
  for (const id of Object.keys(MAPS)) {
    const m = buildMap(id);
    assert.equal(m.id, id);
    assert.ok(m.radius > 30, `${id}: radio`);
    assert.ok(m.spawns && m.spawns.length >= 4, `${id}: puntos de salida`);
    for (const r of m.asteroids) assert.ok(Math.hypot(...r.c) < m.radius + r.r + 1, `${id}: roca fuera del mapa`);
  }
});

test('disparos: un rayo que atraviesa una roca la detecta, y uno que no pasa cerca no', () => {
  const rock = [{ c: [0, 0, 0], r: 5 }];
  assert.ok(segAsteroids(rock, [-20, 0, 0], [20, 0, 0]), 'debería chocar');
  assert.equal(segAsteroids(rock, [-20, 30, 0], [20, 30, 0]), null);
});
