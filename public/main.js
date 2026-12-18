import * as K from 'kit';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  PLAYER_R, MAX_HP, RESPAWN_MS, BLASTER, CHARGE, MOVE, WEAPONS, ABILITIES, validLoadout, UNLOCKS, SKINS, TRAILS, colorLevel, levelFromXp, xpForLevel, SPECIES, SPECIES_NAMES, COLORS, MAPS, MODES, TEAMS, WAVES, GUN_ORDER, QUICK_CHAT, modeGoal,
  buildMap, buildDebris, FLOOR_Y, FLOOR_R, HAZ, GEYSER, geyserOn, devilPos, spinRing, throughRing, pushOut, nearestSurface, segSphere, segAsteroids, mulberry32, streakBuff, HEAD, BODY, AIM_MAGNET, XP, CAPS, DIFFICULTY,
} from './shared.js';
import * as S from './sfx.js';
import { every } from './ticker.js';
import { openSocket, closeNet, resumeSocket, roomPeer, connStats, testConnection } from './net.js';
import { SUPABASE } from './config.js';
import { buildSpace, rockyPlanet } from './space.js';
import { buildCharacter, buildBlaster, buildSniper, buildShotgun, buildArmFor, cloneCharMat, applyDetail, SPECIES_GROUPS, CHAR_MODELS } from './characters.js';
import { buildAlien, animateAlien, isAlien } from './alien-weapons.js';

const $ = id => document.getElementById(id);
const ACC_OK = ['none', 'cape', 'hat', 'crown', 'goggles'];
const ACC_NAMES = { none: 'Ninguno', cape: 'Capa', hat: 'Chistera', crown: 'Corona', goggles: 'Gafas de piloto' };
const ACC_WITH = { none: 'Sin accesorio', cape: 'Con capa', hat: 'Con chistera', crown: 'Con corona', goggles: 'Con gafas' };
const COLOR_NAMES = { '#FFB347': 'Naranja', '#FF5C7A': 'Coral', '#6FF3FF': 'Hielo', '#9B8CFF': 'Lavanda', '#7BE08A': 'Menta', '#FFE066': 'Limón',
  '#FF8FD0': 'Chicle', '#5BA8FF': 'Cielo', '#F2F4F8': 'Nieve', '#FF7A3C': 'Fuego', '#3DDCB0': 'Turquesa', '#C9A0FF': 'Lila' };

// ============================================================ ajustes del jugador (se guardan en este navegador)
// acciones que se pueden reasignar: [clave, nombre, [tecla principal, tecla secundaria]]
const ACTIONS = [
  ['forward', 'Avanzar', ['KeyW', 'ArrowUp']], ['back', 'Retroceder', ['KeyS', 'ArrowDown']],
  ['left', 'Izquierda', ['KeyA', 'ArrowLeft']], ['right', 'Derecha', ['KeyD', 'ArrowRight']],
  ['up', 'Subir', ['Space', '']], ['down', 'Bajar', ['KeyC', 'ControlLeft']],
  ['sprint', 'Acelerón', ['ShiftLeft', 'ShiftRight']], ['rollL', 'Girar a la izquierda', ['KeyQ', '']], ['rollR', 'Girar a la derecha', ['KeyE', '']],
  ['grab', 'Agarrarse', ['KeyF', '']], ['charge', 'Lanzar carga', ['KeyV', '']], ['reload', 'Recargar', ['KeyR', '']],
  ['aim', 'Apuntar (teclado)', ['KeyZ', '']], ['board', 'Clasificación', ['Tab', '']], ['shoulder', 'Cambiar de hombro', ['KeyX', '']],
  ['view', 'Primera / tercera persona', ['KeyT', '']], ['mute', 'Silenciar', ['KeyM', '']], ['help', 'Ver u ocultar las teclas', ['KeyH', '']],
  ['fire', 'Disparar (teclado)', ['KeyJ', '']], ['emote', 'Gestos', ['KeyG', '']], ['chat', 'Chat rápido', ['KeyB', '']],
];
const DEFAULT_SETTINGS = {
  // controles
  sens: 0.5, adsSens: 0.55, rawInput: true, camSmooth: true, invertY: false, invertX: false,
  sprintMode: 'hold', aimMode: 'hold', aimAssist: true, boardMode: 'hold', grabMode: 'toggle', wheelMode: 'toggle',
  touchpad: /CrOS/.test(navigator.userAgent),   // modo panel táctil: activado de serie en Chromebook
  // cámara
  view: 'third', fov: 100, adsZoom: true, speedFov: true, shake: 1, shoulder: 'right', camDist: 1, vmScale: 1, vmOffset: 0,
  // gráficos
  fpsCap: 0, menuFpsCap: 60, renderScale: 1, shadows: 'high', particles: 'high', bloom: true, reflections: true, edges: true,
  // interfaz
  crosshair: 'circulo', crossColor: '#f4fbff', crossSize: 1, crossThick: 2, crossGap: 9, crossDot: true, crossDynamic: true,
  hitBody: '#ffd08a', hitHead: '#ff5c7a', dmgNumbers: true, hudOpacity: 1, hudScale: 1, colorblind: 'off',
  names: 'all', nameSize: 0.7, anon: false, keysHint: true,
  quality: 'auto', dynRes: true, lite: false, showFps: false, netBadge: true,
  // audio
  sound: true, music: true, volMaster: 1, volSfx: 1, volMusic: 0.8, volShots: 0.55, audioProfile: 'normal', hrtf: false, muteHidden: true,
  binds: Object.fromEntries(ACTIONS.map(([k, , d]) => [k, [...d]])),
};
const settings = (() => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('gc-ajustes')) || {}; } catch { /* sin almacenamiento */ }
  const st = Object.assign({}, DEFAULT_SETTINGS, saved);
  st.binds = Object.assign({}, DEFAULT_SETTINGS.binds, saved.binds || {});
  for (const [k] of ACTIONS) st.binds[k] = [...(st.binds[k] || ['', ''])];
  return st;
})();
function saveSettings() { try { localStorage.setItem('gc-ajustes', JSON.stringify(settings)); } catch { /* sin almacenamiento */ } }
// Colores para daltónicos: el rojo de los rivales se cambia por uno que se distinga en cada tipo de daltonismo
const ENEMY_COLORS = { off: '#FF4D6D', deuter: '#FFB000', protan: '#FFD23F', tritan: '#FF3BD4' };
function enemyColor() { return ENEMY_COLORS[settings.colorblind] || ENEMY_COLORS.off; }
// colores de los equipos: con el modo daltónico se cambia la pareja rojo/azul por una que se distinga en cada tipo
const TEAM_COLORS = { off: { red: '#ff5d5d', blue: '#4da3ff' }, deuter: { red: '#ff9f1c', blue: '#3d8bff' }, protan: { red: '#ffd23f', blue: '#3d8bff' }, tritan: { red: '#ff4d6d', blue: '#19d3c5' } };
function teamColor(t) { return (TEAM_COLORS[settings.colorblind] || TEAM_COLORS.off)[t] || TEAMS[t].color; }

// ============================================================ pantalla de carga
// Una sola pantalla con dos modos: 'boot' (al abrir el juego, con progreso real) y 'match' (al empezar una partida)
const LD_TIPS = [
  ['F', 'Mantén F junto a una roca para agarrarte y cubrirte.'],
  ['V', 'La V lanza una carga que se pega a lo que toca y explota al segundo.'],
  ['Clic dcho', 'Apunta con clic derecho: la cámara se acerca y aciertas más.'],
  ['Shift', 'Shift te da un acelerón, pero gasta combustible.'],
  ['Q · E', 'Q y E te giran sobre ti mismo. En el espacio no hay arriba ni abajo.'],
  ['Cabeza', 'Los disparos a la cabeza hacen el doble de daño.'],
  ['Racha', 'Encadena derribos: cada racha te da más daño y escudo extra.'],
  ['R', 'Recarga con R antes de que se vacíe el cargador.'],
];
const loader = (() => {
  const el = $('loader'), fill = $('ldFill'), ship = $('ldShip'), pct = $('ldPct'), step = $('ldStep');
  const len = fill.getTotalLength();
  let shown = 0, tipI = Math.floor(Math.random() * LD_TIPS.length), tipTimer = 0;
  function draw(p) {
    fill.style.strokeDashoffset = 100 - p;
    const pt = fill.getPointAtLength(len * p / 100);
    ship.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
    pct.textContent = Math.round(p) + '%';
  }
  function tip() { const [k, t] = LD_TIPS[tipI++ % LD_TIPS.length]; $('ldKey').textContent = k; $('ldTip').textContent = t; }
  function set(p, text) {
    if (window.__perf) (window.__perf.steps = window.__perf.steps || []).push([Math.round(performance.now() - window.__perf.t0), Math.round(p), text || '']);
    clearInterval(window.__ldTimer);
    shown = Math.max(shown, p); draw(shown);
    if (text) step.textContent = text;
  }
  function open(mode) {
    shown = 0; fill.style.transition = 'none'; draw(0); fill.getBoundingClientRect(); fill.style.transition = '';
    $('ldBoot').hidden = mode !== 'boot'; $('ldMatch').hidden = mode !== 'match';
    el.hidden = false; el.classList.remove('out');
    tip(); clearInterval(tipTimer); tipTimer = setInterval(tip, 4200);
  }
  function close() {
    el.classList.add('out'); clearInterval(tipTimer);
    setTimeout(() => { if (el.classList.contains('out')) el.hidden = true; }, 600);
  }
  draw(Math.max(0, parseFloat(pct.textContent) || 0)); tip(); tipTimer = setInterval(tip, 4200);
  return { set, open, close, get visible() { return !el.hidden && !el.classList.contains('out'); } };
})();
loader.set(32, 'Encendiendo el motor 3D');
// cede un fotograma al navegador: entre pasos pesados la pantalla de carga sigue moviéndose
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

// ============================================================ escena (ThreeKit)
const game = await K.createGame({ seed: 7, title: 'Gravedad Cero' });
// Mientras una pantalla opaca (cargando partida) tapa el juego, no se dibuja: la tarjeta gráfica tenía que pintar
// el juego entero debajo y además la pantalla de carga encima, y bajaba a ~27 fps justo al empezar.
const drawScene = game.render.bind(game);
let sceneHidden = false;
// límite de FPS (uno para la partida y otro para los menús): se salta el dibujado, la simulación sigue cada fotograma
let lastDraw = 0;
game.render = () => {
  if (sceneHidden) return;
  const inMatch = typeof room !== 'undefined' && room && room.state === 'playing';
  const cap = inMatch ? settings.fpsCap : settings.menuFpsCap;
  if (cap) { const now = performance.now(); if (now - lastDraw < 1000 / cap - 1.5) return; lastDraw = now; }
  drawScene();
};
loader.set(42, 'Pintando las nebulosas');
game.world.gravity = { x: 0, y: 0, z: 0 };
game.camera.far = 3000; game.camera.updateProjectionMatrix();

K.Look.apply(game, 'snow', {
  sky: { top: '#060a26', horizon: '#33468f', bottom: '#0b1236', stars: 1, sunGlow: 0.55, disc: 3, exponent: 0.5 },
  sun: { color: '#fff2dc', intensity: 2.7, elevation: 38, azimuth: 55 },
  hemi: { sky: '#c8dcff', ground: '#3b3470', intensity: 1.25 },
  palette: { primary: '#ffb347', accent: '#6ff3ff', snow: '#e6f4ff', stone: '#8fa3d6' },
  bloom: { strength: 0.32, radius: 0.45, threshold: 1.15 },   // más suave: los neones deslumbraban
  rim: { color: '#a6e4ff', strength: 0.7 },
  grade: { saturation: 1.12, contrast: 1.06, vignette: 0.32 },
  fog: { near: 0.7, far: 1.8 },
  edges: { strength: 0.2 },   // contorno muy fino: menos aspecto plano de dibujo animado   // contornos más finos: menos dibujo animado, más acabado
  // sin cambio automático de calidad: cada cambio recompila TODOS los shaders de golpe y congelaba la partida segundos
  autoQuality: false,
});
K.Look.fit(game, 260);
// resolución: como mucho 1,5 píxeles por píxel de pantalla. En pantallas con escalado 175-200 % dibujar a 2x
// cuesta casi el doble y apenas se nota; ThreeKit puede volver a subirlo al cambiar de calidad, así que se revisa a menudo
let prFrame = 0, dynScale = 1;
// ---------- calidad según el ordenador ----------
// Presets: cambiar de preset rellena las opciones de gráficos (sombras, partículas, brillos...) y luego se pueden retocar.
const QUALITY = {
  // mínima: para portátiles muy flojos (menos resolución, sin cristales ni meteoritos, menús a 30 FPS)
  min: { renderScale: 0.55, shadows: 'off', particles: 'low', bloom: false, reflections: false, edges: false, lite: true, menuFpsCap: 30 },
  low: { renderScale: 0.7, shadows: 'off', particles: 'low', bloom: false, reflections: false, edges: false, lite: false },
  mid: { renderScale: 0.85, shadows: 'low', particles: 'low', bloom: true, reflections: true, edges: false, lite: false },
  high: { renderScale: 1, shadows: 'high', particles: 'high', bloom: true, reflections: true, edges: true, lite: false },
};
// adivina la potencia: gráficas integradas o de móvil y procesadores de pocos núcleos van a calidad baja o media
function detectTier() {
  let gpu = '';
  try { const gl = game.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase(); } catch { /* sin datos */ }
  const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 8;
  if (/swiftshader|llvmpipe|software|mali|adreno|powervr/.test(gpu) || cores <= 2 || mem <= 2) return 'low';
  if (/intel|uhd|iris|hd graphics|radeon\(tm\) graphics|vega \d+ graphics|apple m1/.test(gpu) || cores <= 4 || mem <= 4) return 'mid';
  return 'high';
}
function applyQualityPreset(tier) {
  const wasLite = settings.lite;
  Object.assign(settings, QUALITY[tier] || QUALITY.mid);
  if (wasLite && !settings.lite && settings.menuFpsCap === 30) settings.menuFpsCap = 60;   // al salir de la mínima, los menús vuelven a 60
}
function capPixelRatio() {
  const pr = Math.min(window.devicePixelRatio || 1, settings.lite ? 1 : 1.5) * settings.renderScale * dynScale;   // escala de render (ajustes) y resolución dinámica
  if (Math.abs(game.renderer.getPixelRatio() - pr) > 0.01) { game.renderer.setPixelRatio(pr); if (game.composer && game.composer.setPixelRatio) game.composer.setPixelRatio(pr); }
}
capPixelRatio();
game.lateUpdate(() => { if (++prFrame % 90 === 0) capPixelRatio(); }, 30);
// resolución dinámica: mide los FPS de la partida cada segundo; si van bajos, baja un poco la resolución (hasta el 60 %),
// y si sobran, la vuelve a subir. Solo toca la resolución, que no recompila nada (sin tirones).
{
  let frames = 0, t0 = performance.now(), low = 0, high = 0;
  game.lateUpdate(() => {
    frames++;
    const now = performance.now();
    if (now - t0 < 1000) return;
    const fps = frames * 1000 / (now - t0); frames = 0; t0 = now;
    const inMatch = typeof room !== 'undefined' && room && room.state === 'playing';
    if (!settings.dynRes || !inMatch || document.hidden) { low = high = 0; if (!settings.dynRes && dynScale !== 1) { dynScale = 1; capPixelRatio(); } return; }
    const target = Math.min(60, settings.fpsCap || 60);
    if (fps < target * 0.78) { high = 0; if (++low >= 2 && dynScale > 0.6) { dynScale = Math.max(0.6, dynScale - 0.1); low = 0; capPixelRatio(); } }
    else if (fps > target * 0.95) { low = 0; if (++high >= 5 && dynScale < 1) { dynScale = Math.min(1, dynScale + 0.05); high = 0; capPixelRatio(); } }
    else low = high = 0;
  }, 31);
}
// sombras a 2048 (antes 4096): con el encuadre ajustado al jugador se ven igual de nítidas y cuestan la cuarta parte
game.scene.traverse(o => { if (o.isDirectionalLight) { o.shadow.mapSize.set(2048, 2048); if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } } });

// El mapa se puede cambiar en el lobby: todo lo que depende de él cuelga de mapGroup y se reconstruye.
// map, ROCKS y DEBRIS_LIST son siempre los mismos objetos (se rellenan de nuevo), porque medio juego los usa.
let currentMapId = 'hielo';
let lobbyMap = 'hielo';
const mapLabel = v => v === 'random' ? 'Aleatorio' : MAPS[v]?.name || '';
const mapChoice = s => s.randMap ? 'random' : s.map;   // mapa elegido en el menú (se construye al empezar la partida)
const map = buildMap(currentMapId);
const ROCKS = map.asteroids;
let boundary = null, spaceEnv = null;
const crystalSets = [];   // cristales instanciados, para volver a posarlos cuando llegan los modelos
const mapGroup = new THREE.Group(); mapGroup.name = 'mapa'; game.scene.add(mapGroup);
const fieldModels = { rocks: [], hielo: null, chatarra: null };

// ---------- modelos de TRELLIS para piezas de mapa, rocas de cada planeta y armas ----------
// Se cargan durante la pantalla de carga. Si alguno falta, se usa la versión hecha en código (nada se rompe).
// Las rocas se ajustan a su esfera de choque; el resto se encaja en la caja/cápsula de choque de la pieza.
const ROCK_PROPS = ['roca_luna', 'roca_marte', 'roca_alien', 'hielo_anillo'];
const BOX_PROPS = ['modulo_aterrizaje', 'caja_suministros', 'cupula', 'rover', 'chimenea_roca',
  'seta_gigante', 'monolito', 'aguja_cristal', 'contenedor', 'tanque', 'casco_nave'];
const PROPS = {};
// centra el modelo y lo deja en una caja de lado mayor 1 (conserva proporciones); guarda su tamaño normalizado
function prepBox(scene) {
  const w = prepProp(scene);
  w.traverse(o => { if (o.isMesh) { o.receiveShadow = true; const m = o.material; if (m && m.isMeshStandardMaterial) { m.color.multiplyScalar(1.25); if (m.map) m.emissiveIntensity = 0.2; } } });
  return w;
}
// coloca una copia del modelo encajada en una caja (tamaño completo sx, sy, sz) con su giro; alignY: el lado más
// largo del modelo se pone a lo largo del eje Y de la caja (cápsulas, pilares, cascos de nave)
function placeProp(name, pos, quat, sx, sy, sz, alignY = false) {
  const src = PROPS[name]; if (!src) return null;
  const outer = new THREE.Group(), inner = new THREE.Group(), pre = new THREE.Group();
  let size = src.userData.size.clone();
  if (alignY) {
    const ax = size.x >= size.y && size.x >= size.z ? 'x' : size.z >= size.y ? 'z' : 'y';
    if (ax === 'x') { pre.rotation.z = Math.PI / 2; size = new THREE.Vector3(size.y, size.x, size.z); }
    if (ax === 'z') { pre.rotation.x = Math.PI / 2; size = new THREE.Vector3(size.x, size.z, size.y); }
  }
  pre.add(src.clone(true)); inner.add(pre);
  inner.scale.set(sx / size.x, sy / size.y, sz / size.z);
  outer.add(inner); outer.position.copy(pos); if (quat) outer.quaternion.copy(quat);
  outer.userData.prop = name;
  mapGroup.add(outer);
  return outer;
}
// roca de TRELLIS ajustada a la esfera de choque (misma talla que la esfera)
function placeRock(name, a, rnd) {
  const src = PROPS[name]; if (!src) return false;
  const m = src.clone(true);
  m.position.set(...(a.c0 || a.c)); m.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28); m.scale.setScalar(a.r);
  m.userData.prop = name; mapGroup.add(m); a.mesh = m;
  return true;
}
async function loadPropModels(gltf, tick) {
  const one = (name, prep) => gltf.loadAsync(`assets/models/${name}.glb`).then(g => { PROPS[name] = prep(g.scene); }).catch(() => null).then(tick);
  for (const n of ROCK_PROPS) await one(n, prepModel);
  for (const n of BOX_PROPS) await one(n, prepBox);
}
// modelos comprimidos (meshopt): al cargarlos se pasan a números normales, que es como los prepara el juego
function modelLoader() {
  const g = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return { loadAsync: async url => {
    const r = await g.loadAsync(`${url}?v=2`);   // subir el número al cambiar los modelos (el navegador los guarda 7 días)
    r.scene.traverse(o => {
      if (!o.isMesh) return;
      for (const [k, a] of Object.entries(o.geometry.attributes)) {
        if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) continue;
        const out = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
        o.geometry.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize));
      }
    });
    return r;
  } };
}
// Las piezas de los otros mapas no hacen falta para el menú: se cargan de fondo, o al entrar en uno de esos mapas
let propsP = null;
const mapProps = () => propsP || (propsP = loadPropModels(modelLoader(), nextFrame));


// ---------- mapas de planeta (Luna, Marte, alienígena) y Anillo de gas: dibujo ----------
// colores de cada planeta: suelo, rocas, metal de las bases, luces, polvo flotante, niebla y bruma del cielo
const PLANET_LOOK = {
  luna: { floor: ['#34363d', '#62656e', '#a3a6af'], rock: ['#5a5d66', '#8e919a', '#d0d3da'], metal: '#e4e7ee', foil: '#d6a53a', glow: '#8ff0ff', warm: '#ffd27a',
    dust: '#dfe3ec', fog: '#090b16', haze: null },
  marte: { floor: ['#5a2614', '#a24d2c', '#dc9a66'], rock: ['#5a2412', '#a44f2b', '#e0a070'], metal: '#ebe4d8', foil: '#c9c2b4', glow: '#ffd27a', warm: '#ff9a52',
    dust: '#e9a777', fog: '#4c2418', haze: ['#d0703f', 0.78, 0.22] },
  alien: { floor: ['#1a1133', '#38296a', '#6a52b4'], rock: ['#3a2a68', '#6650a8', '#a991ee'], metal: '#9ff0de', foil: '#2a2350', glow: '#5ff7c8', warm: '#ff6fd8',
    dust: '#b9f7ff', fog: '#1b1036', haze: ['#6a3ac0', 0.62, 0.18] },
};
// ruido de valor 2D en JS (para el relieve del suelo y los colores)
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm2(x, z, oct = 4) { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * vnoise(x, z); x *= 2.03; z *= 2.03; a *= 0.5; } return s; }
const planetFloorY = (x, z) => FLOOR_Y - FLOOR_R + Math.sqrt(Math.max(0, FLOOR_R * FLOOR_R - x * x - z * z));

let rockMats = {}, bioGlow = null;
function planetRockMat(id) {
  // roca mate con relieve fino (triplanar) y cavidades oscuras: nada de brillo de plástico ni facetas planas
  if (!rockMats[id]) rockMats[id] = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.85 }),   // con algo de luz del cielo: sin siluetas negras
    { ch: 'r', scale: 0.55, bump: 1.5, cavity: 0.5, wear: 0.2 });
  return rockMats[id];
}
// roca hecha en código con los colores del planeta (relieve afilado, igual que las del mapa de hielo)
// une los vértices repetidos antes de calcular las normales: sombreado suave en vez de caras planas
function smoothNormals(geo) { geo.deleteAttribute('normal'); geo.deleteAttribute('uv'); const g = mergeVertices(geo, 1e-4); g.computeVertexNormals(); return g; }
function planetRockGeo(r, rnd, P, flat = 1) {
  const geo = new THREE.IcosahedronGeometry(1, r > 4 ? 5 : 4);
  const bumps = Array.from({ length: 10 }, () => [new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), (rnd() - 0.45) * 0.35, 3 + rnd() * 10]);
  const ph = rnd() * 10, pos = geo.attributes.position, v = new THREE.Vector3(), cols = [];
  const [c0, c1, c2] = P.rock.map(c => new THREE.Color(c));
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let h = 1;
    for (const [d, amp, k] of bumps) h += amp * Math.pow(Math.max(0, v.dot(d)), k);
    const ridge = 1 - Math.abs(Math.sin(v.x * 5.3 + ph) * Math.sin(v.y * 4.7 - ph) + Math.sin(v.z * 6.1 + ph * 0.5) * 0.5);
    h += ridge * 0.06 - 0.03 + fbm2(v.x * 3 + ph, v.z * 3 + v.y * 2, 4) * 0.06;   // grano fino
    const t = THREE.MathUtils.clamp((h - 0.92) * 2.4 + ridge * 0.2 + v.y * 0.15, 0, 1);
    const c = c0.clone().lerp(c1, Math.min(1, t * 1.6)).lerp(c2, Math.max(0, t * 1.5 - 0.6));
    cols.push(c.r, c.g, c.b);
    v.multiplyScalar(r * h); v.y *= flat;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return smoothNormals(geo);
}
// suelo: casquete de la esfera gigante en una malla polar (más detalle cerca del centro), con cráteres y dunas
function buildPlanetFloor(P) {
  const RINGS = 120, SEG = 200, RMAX = 640;
  const pos = [], col = [], idx = [];
  const [c0, c1, c2] = P.floor.map(c => new THREE.Color(c)), tmp = new THREE.Color();
  const craters = map.craters || [];
  for (let i = 0; i <= RINGS; i++) {
    const r = RMAX * Math.pow(i / RINGS, 1.75);
    for (let j = 0; j < SEG; j++) {
      const th = j / SEG * Math.PI * 2, x = Math.cos(th) * r, z = Math.sin(th) * r;
      // relieve suave dentro del campo (no más de medio metro: el suelo de choque es liso) y dunas fuera
      let h = fbm2(x * 0.09, z * 0.09) * 0.35 + THREE.MathUtils.smoothstep(r, 95, 200) * fbm2(x * 0.012 + 7, z * 0.012) * 9;
      let shade = fbm2(x * 0.035 + 3, z * 0.035 - 5) * 0.5 + 0.5, rim = 0;
      for (const c of craters) {
        const d = Math.hypot(x - c.x, z - c.z) / c.r;
        if (d < 1) { h -= c.depth * (1 - d * d); shade *= 0.78 + 0.22 * d; }
        rim = Math.max(rim, Math.exp(-Math.pow((d - 1) / 0.16, 2)));
        if (d < 1.6) h += c.depth * 0.45 * Math.exp(-Math.pow((d - 1) / 0.18, 2));
      }
      if (P === PLANET_LOOK.marte) shade = shade * 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(x * 0.05 + fbm2(x * 0.02, z * 0.02) * 4));   // vetas
      pos.push(x, planetFloorY(x, z) + h, z);
      tmp.copy(c0).lerp(c1, THREE.MathUtils.clamp(shade * 1.4, 0, 1)).lerp(c2, THREE.MathUtils.clamp(shade * 1.6 - 0.8 + rim * 0.45, 0, 1));
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
    const a = i * SEG + j, b = i * SEG + (j + 1) % SEG, c = (i + 1) * SEG + j, d = (i + 1) * SEG + (j + 1) % SEG;
    idx.push(a, b, c, b, d, c);   // caras hacia arriba
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mat = applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.5 }),
    { ch: 'r', scale: 0.45, bump: 1.6, cavity: 0.45, wear: 0.12 });
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true; m.userData.own = true; m.name = 'suelo';
  mapGroup.add(m);
}
function buildPlanetField() {
  const P = PLANET_LOOK[map.planet];
  buildPlanetFloor(P);
  const lists = { metal: [], dark: [], glow: [], rock: [], crystal: [], organic: [] };
  const V = a => new THREE.Vector3(...a), M4 = new THREE.Matrix4(), tmpQ = new THREE.Quaternion();
  const put = (kind, geo, color, m) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'color' && kind === 'rock')) g.deleteAttribute(k);
    g.applyMatrix4(m);
    if (!g.attributes.color) {
      const c = new THREE.Color(color), n = g.attributes.position.count, cl = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { cl[i * 3] = c.r; cl[i * 3 + 1] = c.g; cl[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    }
    lists[kind].push(g);
  };
  const at = (p, q = new THREE.Quaternion(), s = [1, 1, 1]) => new THREE.Matrix4().compose(V(p), q, V(s));
  const along = (a, b) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(b).sub(V(a)).normalize());
  const frameQ = p => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(p.ax), V(p.ay), V(p.az)));
  const local = (base, pos, rot = [0, 0, 0], scl = [1, 1, 1]) => base.clone().multiply(M4.compose(V(pos), tmpQ.setFromEuler(new THREE.Euler(...rot)), V(scl)));
  const glow = c => new THREE.Color(c).multiplyScalar(1.15);
  const rockColor = (rnd) => new THREE.Color(P.rock[1]).lerp(new THREE.Color(P.rock[2]), rnd() * 0.4);

  // esferas: cúpulas, rocas medio enterradas y rocas flotando (los arcos se dibujan aparte como un tubo)
  for (const a of ROCKS) {
    const rnd = mulberry32(a.seed * 7 + 1);
    if (a.kind === 'dome' && PROPS.cupula) {   // cúpula de TRELLIS encajada en la parte que asoma del suelo
      const fy = planetFloorY(a.c[0], a.c[2]), h = a.c[1] + a.r - fy, br = Math.sqrt(Math.max(0.1, a.r * a.r - (fy - a.c[1]) ** 2));
      placeProp('cupula', new THREE.Vector3(a.c[0], fy + h / 2 - 0.2, a.c[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), br * 2.05, h + 0.3, br * 2.05);
    } else if (a.kind === 'dome') {
      const top = Math.PI * 0.62;
      put('metal', new THREE.SphereGeometry(a.r, 48, 20, 0, Math.PI * 2, 0, top), P.metal, at(a.c));
      // nervios de la cúpula, anillo de ventanas y zócalo
      for (let k = 0; k < 8; k++) put('dark', new THREE.TorusGeometry(a.r * 1.004, 0.07 + a.r * 0.008, 4, 40, Math.PI * 0.62), '#5a6070', at(a.c, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, k * Math.PI / 8, Math.PI / 2))));
      const wy = a.c[1] + a.r * 0.62, wr = Math.sqrt(Math.max(0.1, a.r * a.r - (a.r * 0.62) ** 2));
      put('glow', new THREE.TorusGeometry(wr * 1.01, 0.16, 6, 48), glow(map.planet === 'marte' ? P.warm : P.glow), at([a.c[0], wy, a.c[2]], new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))));
      const by = planetFloorY(a.c[0], a.c[2]) + 0.35, br = Math.sqrt(Math.max(0.1, a.r * a.r - (by - a.c[1]) ** 2));
      put('dark', new THREE.CylinderGeometry(br + 0.35, br + 0.6, 0.9, 40, 1, true), '#3c414d', at([a.c[0], by, a.c[2]]));
      if (a.tone === 0) put('glow', new THREE.SphereGeometry(0.35, 10, 8), glow('#ff5a4a'), at([a.c[0], a.c[1] + a.r + 0.2, a.c[2]]));
    } else if (a.kind === 'boulder' || a.kind === 'float' || (!a.kind && map.planet)) {
      if (placeRock(`roca_${map.planet}`, a, rnd)) continue;   // roca de TRELLIS del planeta
      const g = planetRockGeo(a.r, rnd, P, a.kind === 'boulder' ? 0.8 : 1);
      put('rock', g, null, at(a.c, new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6))));
    }
  }
  // piezas con modelo de TRELLIS: se encajan en su caja o cápsula de choque
  const propFor = { lander: 'modulo_aterrizaje', crate: 'caja_suministros', rover: 'rover', monolith: 'monolito', hoodoo: 'chimenea_roca', spire: 'aguja_cristal', mushroom: 'seta_gigante' };
  const upQ = (a, b) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(b).sub(V(a)).normalize());
  for (const p of map.pieces || []) {
    const name = propFor[p.type];
    if (name && PROPS[name]) {
      if (p.h) { const [hx, hy, hz] = p.h, k = p.type === 'lander' ? 1.3 : p.type === 'rover' ? 1.15 : 1; placeProp(name, V(p.c), frameQ(p), hx * 2 * k, hy * 2 * (p.type === 'rover' ? 1.7 : k), hz * 2 * k); }
      else if (p.type === 'mushroom') { const top = p.cap[1] + 0.7, h = top - FLOOR_Y; placeProp(name, new THREE.Vector3(p.a[0], FLOOR_Y + h / 2, p.a[2]), null, p.R * 2, h, p.R * 2); }
      else { const L = V(p.b).distanceTo(V(p.a)); placeProp(name, V(p.a).lerp(V(p.b), 0.5), upQ(p.a, p.b), p.r * 2.4, L + p.r, p.r * 2.4, true); }
      continue;
    }
    const rnd = mulberry32(Math.floor((p.c || p.a)[0] * 997 + (p.c || p.a)[2] * 131) >>> 0);
    if (p.type === 'module') {
      const L = V(p.b).distanceTo(V(p.a)), mid = V(p.a).add(V(p.b)).multiplyScalar(0.5).toArray(), q = along(p.a, p.b);
      put('metal', new THREE.CapsuleGeometry(p.r, L, 6, 24), P.metal, at(mid, q));
      for (let t = -L / 2; t <= L / 2 + 0.01; t += L / 3) put('dark', new THREE.TorusGeometry(p.r * 1.02, 0.14, 6, 24), '#566072', at(mid, q).multiply(at([0, t, 0], new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)))));
      for (const s of [1, -1]) put('glow', new THREE.BoxGeometry(0.16, L * 0.7, 0.5), glow(map.planet === 'marte' ? P.warm : P.glow), at(mid, q).multiply(at([s * p.r * 0.97, 0, 0])));
    } else if (p.type === 'antenna') {
      const L = V(p.b).distanceTo(V(p.a)), mid = V(p.a).add(V(p.b)).multiplyScalar(0.5).toArray();
      put('dark', new THREE.CylinderGeometry(0.22, 0.32, L, 8), '#9aa2b2', at(mid));
      put('metal', new THREE.SphereGeometry(2.4, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.32), P.metal, at([p.b[0], p.b[1] - 1.6, p.b[2]], new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0.3))));
      put('glow', new THREE.SphereGeometry(0.3, 10, 8), glow('#ff5a4a'), at([p.b[0], p.b[1] + 0.4, p.b[2]]));
    } else if (p.type === 'lander' || p.type === 'crate' || p.type === 'rover') {
      const base = at(p.c, frameQ(p)), [hx, hy, hz] = p.h;
      if (p.type === 'lander') {
        put('metal', new THREE.BoxGeometry(hx * 2, hy * 1.4, hz * 2), P.foil, local(base, [0, hy * 0.3, 0]));
        put('dark', new THREE.CylinderGeometry(hx * 0.6, hx * 0.95, hy * 0.6, 8), '#4a4f5c', local(base, [0, -hy * 0.7, 0]));
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          put('dark', new THREE.CylinderGeometry(0.12, 0.12, hy * 2.6, 6), '#a9b0bd', local(base, [sx * hx * 1.15, -hy * 0.6, sz * hz * 1.15], [sz * 0.35, 0, -sx * 0.35]));
          put('dark', new THREE.CylinderGeometry(0.5, 0.55, 0.12, 12), '#a9b0bd', local(base, [sx * hx * 1.55, -hy - 0.7, sz * hz * 1.55]));
        }
        put('glow', new THREE.BoxGeometry(hx * 1.2, 0.18, 0.1), glow(P.glow), local(base, [0, hy * 0.6, hz + 0.02]));
      } else if (p.type === 'crate') {
        put('metal', new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), '#cfd3db', base);
        for (const t of [-0.6, 0, 0.6]) put('dark', new THREE.BoxGeometry(hx * 2.04, 0.18, hz * 2.04), '#d08a2a', local(base, [0, t * hy, 0]));
        put('glow', new THREE.BoxGeometry(0.3, 0.3, 0.1), glow('#ff4d4d'), local(base, [hx * 0.6, hy * 0.7, hz + 0.02]));
      } else {
        put('metal', new THREE.BoxGeometry(hx * 2, hy * 1.2, hz * 2), P.metal, local(base, [0, 0.1, 0]));
        for (const sx of [1, -1]) for (const sz of [-1, 0, 1]) put('dark', new THREE.CylinderGeometry(0.55, 0.55, 0.45, 14), '#2e323b', local(base, [sx * (hx + 0.2), -hy * 0.55, sz * hz * 0.75], [0, 0, Math.PI / 2]));
        put('dark', new THREE.CylinderGeometry(0.08, 0.08, 1.6, 6), '#9aa2b2', local(base, [hx * 0.5, hy + 0.8, hz * 0.6]));
        put('glow', new THREE.BoxGeometry(0.5, 0.25, 0.25), glow(P.warm), local(base, [hx * 0.5, hy + 1.6, hz * 0.6]));
        put('dark', new THREE.BoxGeometry(hx * 1.6, 0.06, hz * 1.2), '#2b3a6a', local(base, [0, hy * 0.75, -hz * 0.2]));   // panel solar
      }
    } else if (p.type === 'mesa') {
      // roca de techo plano con estratos: caja subdividida con el borde mordido por ruido
      const [hx, hy, hz] = p.h, g = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2, 18, 14, 18), ps = g.attributes.position, cl = [];
      const [c0, c1, c2] = P.rock.map(c => new THREE.Color(c));
      for (let i = 0; i < ps.count; i++) {
        const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i);
        const n = fbm2(x * 0.4 + p.c[0], z * 0.4 + y * 0.3 + p.c[2], 4);
        const top = y > hy - 0.01;
        const ledge = Math.floor((y + hy) / 1.4) % 2 ? 0.05 : -0.02;   // cornisas de los estratos
        const k = top ? 1 : 1 + n * 0.16 + ledge;
        ps.setXYZ(i, x * k, y + (top ? n * 0.25 : 0), z * k);
        const band = 0.5 + 0.5 * Math.sin(y * 1.7 + n * 2);
        const c = c0.clone().lerp(c1, 0.45 + band * 0.4).lerp(c2, top ? 0.45 : band * 0.25);
        cl.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeVertexNormals();
      put('rock', g, null, at(p.c, frameQ(p)));
    } else if (p.type === 'hoodoo') {
      // chimenea de roca: columna irregular con bandas y una roca más ancha arriba
      const L = V(p.b).distanceTo(V(p.a)), g = new THREE.CylinderGeometry(p.r * 0.95, p.r * 1.1, L, 10, 12), ps = g.attributes.position, cl = [];
      const [c0, c1, c2] = P.rock.map(c => new THREE.Color(c));
      for (let i = 0; i < ps.count; i++) {
        const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), k = 1 + fbm2(Math.atan2(z, x) * 2 + p.a[0], y * 0.6, 3) * 0.18;
        ps.setXYZ(i, x * k, y, z * k);
        const band = 0.5 + 0.5 * Math.sin(y * 2.1);
        const c = c0.clone().lerp(c1, 0.4 + band * 0.45).lerp(c2, band * 0.25); cl.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeVertexNormals();
      const mid = V(p.a).add(V(p.b)).multiplyScalar(0.5).toArray();
      put('rock', g, null, at(mid));
      put('rock', planetRockGeo(p.r * 1.35, rnd, P, 0.6), null, at(p.b));
    } else if (p.type === 'altar') {
      put('dark', new THREE.CylinderGeometry(p.R, p.R + 0.3, p.H * 2, 48), '#2a2148', at(p.c));
      put('glow', new THREE.TorusGeometry(p.R - 0.8, 0.12, 6, 64), glow(P.glow), at([p.c[0], p.c[1] + p.H + 0.02, p.c[2]], new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))));
      put('glow', new THREE.TorusGeometry(p.R * 0.45, 0.1, 6, 6), glow(P.warm), at([p.c[0], p.c[1] + p.H + 0.02, p.c[2]], new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))));
    } else if (p.type === 'monolith') {
      const base = at(p.c, frameQ(p)), [hx, hy, hz] = p.h;
      put('dark', new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), '#17122b', base);
      for (let i = 0; i < 4; i++) put('glow', new THREE.BoxGeometry(0.08, 0.5 + rnd() * 0.8, hz * 1.1), glow(i % 2 ? P.glow : P.warm), local(base, [hx + 0.01, -hy * 0.6 + i * hy * 0.42, (rnd() - 0.5) * hz * 0.6]));
      for (let i = 0; i < 4; i++) put('glow', new THREE.BoxGeometry(0.08, 0.5 + rnd() * 0.8, hz * 1.1), glow(i % 2 ? P.warm : P.glow), local(base, [-hx - 0.01, -hy * 0.6 + i * hy * 0.42, (rnd() - 0.5) * hz * 0.6]));
    } else if (p.type === 'arch') {
      const curve = new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => { const t = Math.PI * i / 20; return new THREE.Vector3(p.c[0], p.c[1] + Math.sin(t) * p.R, p.c[2] + Math.cos(t) * p.R); }));
      const g = new THREE.TubeGeometry(curve, 60, p.r * 1.05, 12, false), ps = g.attributes.position, cl = [];
      const [c0, c1, c2] = P.rock.map(c => new THREE.Color(c));
      for (let i = 0; i < ps.count; i++) {
        const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), n = fbm2(y * 0.5 + x, z * 0.5, 3);
        const c = c0.clone().lerp(c1, 0.5 + n * 0.6).lerp(c2, Math.max(0, n)); cl.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.computeVertexNormals();
      put('rock', g, null, new THREE.Matrix4());
      for (const s of [1, -1]) put('rock', planetRockGeo(p.r * 1.6, rnd, P, 0.7), null, at([p.c[0], p.c[1] + 0.5, p.c[2] + s * p.R]));
    } else if (p.type === 'mushroom') {
      const L = V(p.b).distanceTo(V(p.a)), mid = V(p.a).add(V(p.b)).multiplyScalar(0.5).toArray();
      const stemCol = new THREE.Color('#d9d0ff').lerp(new THREE.Color('#9fe8ff'), p.hue);
      // pie: tallo con estrías y algo torcido, del color del planeta (material orgánico, no metal)
      const stem = new THREE.CylinderGeometry(p.r * 0.85, p.r * 1.3, L, 24, 16), sp = stem.attributes.position;
      for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * 9) * 0.05 + Math.sin(y * 0.8 + p.hue * 9) * 0.06; sp.setXYZ(i, x * k + Math.sin(y * 0.25) * 0.3, y, z * k); }
      stem.computeVertexNormals();
      put('organic', stem, stemCol, at(mid));
      // sombrero: cúpula muy plana encima del disco de choque y láminas brillantes por debajo
      const capCol = new THREE.Color(P.warm).lerp(new THREE.Color('#7a4cff'), p.hue);
      put('organic', new THREE.SphereGeometry(p.R, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), capCol, at([p.cap[0], p.cap[1] - 0.7, p.cap[2]], undefined, [1, 1.7 / p.R, 1]));
      put('glow', new THREE.CylinderGeometry(p.R * 0.98, p.r * 1.2, 0.5, 36, 1, true), glow(P.glow), at([p.cap[0], p.cap[1] - 0.9, p.cap[2]]));
      for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2 + p.hue * 6; put('glow', new THREE.SphereGeometry(0.22 + rnd() * 0.18, 8, 6), glow('#ffffff'), at([p.cap[0] + Math.cos(t) * p.R * 0.55, p.cap[1] + 0.85, p.cap[2] + Math.sin(t) * p.R * 0.55])); }
    } else if (p.type === 'spire') {
      const L = V(p.b).distanceTo(V(p.a)), q = along(p.a, p.b);
      const col = new THREE.Color(P.glow).lerp(new THREE.Color('#c58bff'), p.hue);
      put('crystal', new THREE.CylinderGeometry(p.r * 0.85, p.r, L * 0.85, 6), col, at(V(p.a).lerp(V(p.b), 0.425).toArray(), q));
      put('crystal', new THREE.ConeGeometry(p.r * 0.85, L * 0.15 + p.r, 6), col, at(V(p.a).lerp(V(p.b), 0.85 + p.r / L / 2).toArray(), q));
    }
  }
  // plantas y piedras pequeñas brillantes por el suelo (solo dibujo)
  if (map.planet === 'alien') {
    const rnd = mulberry32(31337);
    for (let i = 0; i < 140; i++) {
      const x = (rnd() * 2 - 1) * 90, z = (rnd() * 2 - 1) * 90;
      if (Math.hypot(x, z) > 92 || Math.hypot(x, z) < 12) continue;
      const y = planetFloorY(x, z), h = 0.6 + rnd() * 1.4;
      put('glow', new THREE.ConeGeometry(0.08 + rnd() * 0.08, h, 5), glow(rnd() < 0.6 ? P.glow : P.warm), at([x, y + h / 2, z], new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5))));
    }
  }
  const mats = scrapMaterials();
  const crystalM = new THREE.MeshPhysicalMaterial({ vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.0, roughness: 0.1, metalness: 0.05, clearcoat: 1, flatShading: true,
    transparent: true, opacity: 0.9, envMapIntensity: 1.6 });
  crystalM.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = diffuseColor.rgb * 0.55;'); };
  // orgánico: piel mate con brillo aterciopelado en los bordes y relieve fino (setas del planeta alienígena)
  const organic = applyDetail(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, sheen: 1, sheenRoughness: 0.45, sheenColor: '#ffd6ff', clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.7 }),
    { ch: 'r', scale: 1.6, bump: 1.2, cavity: 0.4, wear: 0.15 });
  // en el planeta alienígena las luces respiran (laten despacio); en los demás, las luces normales
  const glowM = map.planet === 'alien' ? (bioGlow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })) : mats.glow;
  const matFor = { metal: mats.metal, dark: mats.dark, glow: glowM, rock: planetRockMat(map.planet), crystal: crystalM, organic };
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list), matFor[k]);
    mesh.castShadow = k !== 'glow' && k !== 'crystal'; mesh.receiveShadow = k !== 'glow';
    mesh.userData.own = true;
    mapGroup.add(mesh);
  }
}

// ---------- cielo de cada mapa: el planeta de fondo de siempre o el propio de cada sitio ----------
let bgDefault = null, dustPts = null, defaultFog = null, hazeRef = null;
const SUNV = new THREE.Vector3(0.645, 0.616, 0.452).normalize();
function hazeDome(color, horizon, top) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1900, 48, 24), new THREE.ShaderMaterial({
    fog: false, transparent: true, depthWrite: false, side: THREE.BackSide,
    uniforms: { uC: { value: new THREE.Color(color) }, uH: { value: horizon }, uT: { value: top }, uSun: { value: SUNV } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uC; uniform float uH; uniform float uT; uniform vec3 uSun; varying vec3 vD;
      void main(){ float e = vD.y; float a = mix(uT, uH, smoothstep(0.55, -0.02, e));
        float s = pow(max(dot(normalize(vD), normalize(uSun)), 0.0), 8.0);
        gl_FragColor = vec4(uC * (0.55 + 0.6 * s) + vec3(1.0, 0.9, 0.75) * s * 0.25, a); }`,
  }));
  m.renderOrder = -1; m.userData.own = true; m.userData.base = [horizon, top];
  hazeRef = m;
  return m;
}
function sunSprite(color, size) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.18, color); g.addColorStop(0.45, color + '55'); g.addColorStop(1, color + '00');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.scale.setScalar(size); s.userData.own = true;
  return s;
}
function gasGiant(radius, cA, cB) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({
    fog: false, uniforms: { uA: { value: new THREE.Color(cA) }, uB: { value: new THREE.Color(cB) }, uR: { value: radius }, uSun: { value: SUNV } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 uA; uniform vec3 uB; uniform float uR; uniform vec3 uSun; varying vec3 vN; varying vec3 vP;
      void main(){ float lat = vP.y / uR;
        float b = sin(lat * 26.0 + sin(vP.x / uR * 6.0) * 1.2) * 0.5 + 0.5, b2 = sin(lat * 71.0 + sin(vP.z / uR * 9.0) * 2.0) * 0.5 + 0.5;
        vec3 col = mix(uA, uB, b); col = mix(col, vec3(1.0, 0.95, 0.85), b2 * 0.18);
        float l = max(dot(normalize(vN), normalize(uSun)), 0.0); col *= 0.1 + 0.85 * smoothstep(0.0, 0.8, l);
        gl_FragColor = vec4(col, 1.0); }`,
  }));
}
function applyBackdrop() {
  const id = currentMapId, P = PLANET_LOOK[map.planet];
  hazeRef = null;
  if (bgDefault) bgDefault.visible = !map.planet && !map.ring;
  if (!defaultFog && game.scene.fog) defaultFog = game.scene.fog.color.clone();
  if (game.scene.fog && defaultFog) game.scene.fog.color.set(P ? P.fog : map.ring ? '#1a1420' : defaultFog);
  if (dustPts) dustPts.material.color.set(P ? P.dust : map.ring ? '#ffe2c4' : '#cfeeff');
  const add = o => { o.userData.own = true; skyGroup.add(o); return o; };
  if (id === 'luna') {
    const earth = rockyPlanet(120, ['#1c4fa6', '#3e8a4c', '#f4f8ff'], SUNV, '#8fc8ff');
    earth.position.set(-700, 430, -950); add(earth);
  } else if (id === 'marte') {
    add(hazeDome(P.haze[0], P.haze[1], P.haze[2]));
    const phobos = rockyPlanet(34, ['#3d2e28', '#6e5a4f', '#9a857a'], SUNV, '#d39a7a'); phobos.position.set(-640, 380, -900); add(phobos);
    const deimos = rockyPlanet(16, ['#4a3a32', '#7d685c', '#a89283'], SUNV, '#d39a7a'); deimos.position.set(820, 300, -700); add(deimos);
  } else if (id === 'alien') {
    add(hazeDome(P.haze[0], P.haze[1], P.haze[2]));
    const s1 = add(sunSprite('#ffd27a', 260)); s1.position.copy(SUNV).multiplyScalar(1700);
    const s2 = add(sunSprite('#7fe8ff', 150)); s2.position.set(-0.75, 0.42, -0.5).normalize().multiplyScalar(1700);
    const big = gasGiant(300, '#3a1f6e', '#d46bff'); big.position.set(-1250, 820, -1500); add(big);   // más lejos: ya no tapa medio cielo
    const green = rockyPlanet(70, ['#0f3b2e', '#2f9a6e', '#c9ffe6'], SUNV, '#7dffc8'); green.position.set(950, 260, -600); add(green);
  } else if (id === 'anillo') {
    // gigante gaseoso al lado y el plano de sus anillos pasando justo por el campo (se desvanece cerca de la cámara)
    const giant = gasGiant(430, '#8a5a2e', '#f2d3a0'); giant.position.set(-950, -40, -300); add(giant);
    const ring = new THREE.Mesh(new THREE.RingGeometry(560, 1700, 256, 1), new THREE.ShaderMaterial({
      fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uC: { value: giant.position.clone() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 uC; varying vec3 vW;
        void main(){ float r = distance(vW.xz, uC.xz);
          float b = 0.5 + 0.5 * sin(r * 0.045) * sin(r * 0.013 + 1.3); b *= smoothstep(560.0, 640.0, r) * smoothstep(1700.0, 1450.0, r);
          float gap = smoothstep(18.0, 0.0, abs(r - 1050.0)) * 0.9;
          float near = smoothstep(110.0, 420.0, distance(vW, cameraPosition));
          vec3 col = mix(vec3(0.75, 0.62, 0.48), vec3(0.95, 0.88, 0.76), b);
          gl_FragColor = vec4(col, (0.15 + 0.55 * b) * (1.0 - gap) * near); }`,
    }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(giant.position.x, 0, giant.position.z); add(ring);
    // polvo y piedrecitas del anillo, en una capa plana alrededor del campo
    const N = 2600, pts = new Float32Array(N * 3), r = mulberry32(5);
    for (let i = 0; i < N; i++) { const a = r() * Math.PI * 2, d = 20 + Math.pow(r(), 0.7) * 380; pts.set([Math.cos(a) * d, (r() + r() - 1) * 7, Math.sin(a) * d], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#f3e1c8', size: 0.45, transparent: true, opacity: 0.75, depthWrite: false })));
  }
}


// ---------- rasgos propios de cada mapa (dibujo y empujones del jugador) ----------
// El servidor manda el reloj de la partida (h.ts) y si hay tormenta; con eso cada jugador calcula géiseres,
// remolinos y el giro del anillo igual que el servidor. Meteoritos y relámpagos llegan como avisos ('hz').
const skyGroup = new THREE.Group(); skyGroup.name = 'cielo-mapa'; game.scene.add(skyGroup);
const debrisGroup = new THREE.Group(); debrisGroup.name = 'chatarra-flotante'; game.scene.add(debrisGroup);
const hzGroup = new THREE.Group(); hzGroup.name = 'rasgos'; game.scene.add(hzGroup);
const hzClock = { ts: 0, at: 0, on: false };
let stormOn = false, stormK = 0, sandK = 0, baseFog = null, hzVis = null;
const hzEvents = [];   // avisos de meteorito/relámpago en marcha
function matchTime() { return hzClock.on ? hzClock.ts + (performance.now() - hzClock.at) / 1000 : 0; }
function onHazSnap(h) {
  if (!h) { hzClock.on = false; return; }
  hzClock.ts = h.ts; hzClock.at = performance.now(); hzClock.on = true;
  if (!!h.st !== stormOn) setStorm(!!h.st, false);
}
function setStorm(on, announce = true) {
  stormOn = on;
  if (on && announce) { showBanner('¡Tormenta de polvo!', 'Se ve poco y el radar falla'); S.play('push'); }
}
function clearHazardVisuals() {
  for (const o of [...hzGroup.children]) { hzGroup.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); }); }
  hzVis = null; hzEvents.length = 0; stormOn = false; stormK = 0;
}

// ---------- efectos con shader (humo, polvo, esporas): nada de cuadrados planos ----------
const FX_NOISE = `
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n3(p); p *= 2.1; a *= 0.5; } return s; }`;
const fxTime = { value: 0 };
game.update(() => { fxTime.value = game.time; }, 40);
// columna de vapor: cono abierto con humo que sube (ruido que se desplaza), bordes suaves y más transparente arriba
function steamColumn(r0, r1, h, color, strength) {
  const geo = new THREE.CylinderGeometry(r1, r0, h, 32, 24, true).translate(0, h / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uT: fxTime, uC: { value: new THREE.Color(color) }, uK: { value: 0 }, uS: { value: strength }, uH: { value: h } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uT;
      void main(){ vP = position; vec3 p = position; float w = sin(p.y * 0.35 - uT * 3.0) * 0.25 * (p.y / 10.0); p.x += w; p.z += w * 0.6;
        vec4 wp = modelMatrix * vec4(p, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: FX_NOISE + `uniform float uT; uniform vec3 uC; uniform float uK; uniform float uS; uniform float uH; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ float y = vP.y / uH; float a = atan(vP.z, vP.x);
        float n = fbm3(vec3(a * 1.6, vP.y * 0.35 - uT * 4.5, uT * 0.4)) ;
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.3);
        float alpha = smoothstep(0.35, 0.85, n) * edge * (1.0 - y) * smoothstep(0.0, 0.06, y) * uK * uS;
        gl_FragColor = vec4(uC * (0.85 + 0.35 * n), alpha); }`,
  }));
  return m;
}
// embudo de remolino: bandas de polvo que giran y suben, con bordes deshilachados
function devilFunnel(r, h, phase) {
  const geo = new THREE.CylinderGeometry(r * 1.35, r * 0.35, h, 40, 24, true).translate(0, h / 2, 0);
  return new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uT: fxTime, uPh: { value: phase }, uH: { value: h } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: FX_NOISE + `uniform float uT; uniform float uPh; uniform float uH; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ float y = vP.y / uH; float a = atan(vP.z, vP.x);
        float n = fbm3(vec3(a * 2.0 + y * 6.0 - uT * 5.0 + uPh, y * 4.0 - uT * 1.5, uPh));
        float bands = smoothstep(0.42, 0.75, n);
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 0.8);
        float alpha = bands * edge * smoothstep(0.0, 0.05, y) * smoothstep(1.0, 0.65, y) * mix(0.8, 0.35, y);
        vec3 col = mix(vec3(0.45, 0.21, 0.1), vec3(0.93, 0.66, 0.45), n) * mix(0.75, 1.1, y);   // más oscuro y denso abajo
        gl_FragColor = vec4(col, alpha); }`,
  }));
}
// nube de arena que se abre en la base del remolino (disco con ruido que gira hacia fuera)
function devilSkirt(R) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(R, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { uT: fxTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: FX_NOISE + `uniform float uT; varying vec2 vP;
      void main(){ float r = length(vP) / ${R.toFixed(1)}, a = atan(vP.y, vP.x);
        float n = fbm3(vec3(a * 2.5 - uT * 2.0 + r * 4.0, r * 5.0 - uT * 1.2, 2.0));
        float alpha = smoothstep(1.0, 0.25, r) * smoothstep(0.35, 0.75, n) * 0.6;
        gl_FragColor = vec4(mix(vec3(0.5, 0.25, 0.12), vec3(0.9, 0.62, 0.42), n), alpha); }`,
  }));
  m.position.y = 0.6;
  return m;
}
// motas suaves y redondas (en vez de cuadrados) que giran en espiral subiendo
function swirlDust(r, h, n, color, seed) {
  const rnd = mulberry32(seed), pos = new Float32Array(n * 3), rnd2 = new Float32Array(n);
  for (let i = 0; i < n; i++) { const y = rnd() * h; pos.set([rnd() * Math.PI * 2, y, (0.35 + y / h) * r * (0.6 + rnd() * 0.6)], i * 3); rnd2[i] = rnd(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aR', new THREE.BufferAttribute(rnd2, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, h / 2, 0), h);
  return new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uT: fxTime, uC: { value: new THREE.Color(color) }, uH: { value: h } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT; uniform float uH; attribute float aR; varying float vA;
      void main(){ float y = mod(position.y + uT * (2.0 + aR * 3.0), uH); float ang = position.x + uT * (2.5 + aR) * (1.6 - y / uH);
        vec3 p = vec3(cos(ang) * position.z, y, sin(ang) * position.z);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = (40.0 + aR * 70.0) / -mv.z; vA = smoothstep(0.0, 0.1, y / uH) * smoothstep(1.0, 0.75, y / uH); }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
      gl_FragColor = vec4(uC, smoothstep(0.5, 0.0, r) * 0.55 * vA); }`,
  }));
}
// polvo de la tormenta: motas grandes y suaves que cruzan la pantalla con el viento, siempre alrededor de la cámara
function windDust() {
  const n = settings.particles === 'low' ? 500 : 1400, rnd = mulberry32(77), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([rnd() * 120, rnd() * 60, rnd() * 120], i * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uT: fxTime, uK: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT; varying float vA;
      void main(){ vec3 box = vec3(120.0, 60.0, 120.0);
        vec3 p = mod(position + vec3(uT * 38.0, sin(uT * 0.7 + position.x) * 2.0, uT * 14.0) - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = 900.0 / -mv.z; vA = smoothstep(2.0, 10.0, -mv.z) * smoothstep(60.0, 30.0, -mv.z); }`,
    fragmentShader: `uniform float uK; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
      gl_FragColor = vec4(vec3(0.78, 0.46, 0.27), smoothstep(0.5, 0.0, r) * 0.22 * vA * uK); }`,
  }));
  pts.frustumCulled = false; pts.renderOrder = 3;
  return pts;
}
// esporas del planeta alienígena: luces pequeñas de dos colores que suben y se mecen, con parpadeo suave
function sporeCloud() {
  const n = settings.particles === 'low' ? 350 : 900, rnd = mulberry32(4242), pos = new Float32Array(n * 3), aR = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 88; pos.set([Math.cos(a) * d, rnd() * 45, Math.sin(a) * d], i * 3); aR[i] = rnd(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aR', new THREE.BufferAttribute(aR, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, FLOOR_Y + 22, 0), 100);
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uT: fxTime, uY: { value: FLOOR_Y } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `uniform float uT; uniform float uY; attribute float aR; varying float vA; varying float vR;
      void main(){ float y = mod(position.y + uT * (0.6 + aR * 0.9), 45.0);
        vec3 p = vec3(position.x + sin(uT * 0.5 + aR * 20.0) * 1.5, uY + 1.0 + y, position.z + cos(uT * 0.4 + aR * 13.0) * 1.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = (14.0 + aR * 22.0) / -mv.z * 10.0; vR = aR;
        vA = (0.55 + 0.45 * sin(uT * (1.5 + aR * 2.0) + aR * 40.0)) * smoothstep(0.0, 3.0, y) * smoothstep(45.0, 35.0, y); }`,
    fragmentShader: `varying float vA; varying float vR; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
      vec3 c = vR < 0.6 ? vec3(0.37, 0.97, 0.78) : vec3(1.0, 0.44, 0.85);
      gl_FragColor = vec4(c * 1.3, smoothstep(0.5, 0.05, r) * vA); }`,
  }));
  pts.frustumCulled = false;
  return pts;
}


// ---------- Anillo de gas: estilo propio ----------
// Trozos del anillo: hielo sucio color crema con caras de fractura limpias (blancas), escarcha arriba y polvo
// tostado abajo. Alrededor, miles de piedrecitas y franjas de polvo que giran con el anillo. Nada de cristales.
function ringChunkGeo(r, rnd) {
  const geo = new THREE.IcosahedronGeometry(1, r > 5 ? 5 : 4), pos = geo.attributes.position, v = new THREE.Vector3(), cols = [];
  // planos de fractura: lo que queda fuera se aplasta contra el plano (caras planas como de hielo partido)
  const cuts = Array.from({ length: 3 + Math.floor(rnd() * 3) }, () => ({ n: new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), d: 0.55 + rnd() * 0.3 }));
  const ph = rnd() * 50, dust = new THREE.Color('#6e5a46'), cream = new THREE.Color('#cdb894'), ice = new THREE.Color('#eef4f7'), blue = new THREE.Color('#b9d6e6');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let h = 1 + fbm2(v.x * 2.2 + ph, v.z * 2.2 + v.y * 1.7, 4) * 0.22 + fbm2(v.x * 7 + ph, v.y * 7 - v.z * 3, 3) * 0.05;
    let cut = 0;
    for (const c of cuts) { const k = v.dot(c.n) * h; if (k > c.d) { h *= c.d / k; cut = 1; } }
    // color: polvo tostado en las zonas bajas, crema en general, escarcha en lo alto y hielo limpio en las fracturas
    const n = fbm2(v.x * 4 + ph, v.y * 4 + v.z * 2, 3) * 0.5 + 0.5;
    tmp.copy(dust).lerp(cream, THREE.MathUtils.clamp(n * 1.4, 0, 1));
    if (v.y > 0.35) tmp.lerp(ice, THREE.MathUtils.smoothstep(v.y, 0.35, 0.85) * 0.45);
    if (cut) tmp.lerp(n > 0.5 ? ice : blue, 0.5);
    cols.push(tmp.r, tmp.g, tmp.b);
    v.multiplyScalar(r * h * 0.98); v.y *= 0.82;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return smoothNormals(geo);
}
let ringIceMat = null;
function buildRingField() {
  ringIceMat = ringIceMat || applyDetail(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.3,
    sheen: 0.4, sheenRoughness: 0.6, sheenColor: '#fff2dc', envMapIntensity: 0.9 }), { ch: 'r', scale: 0.85, bump: 1.8, cavity: 0.5, wear: 0.25 });
  const geos = [];
  for (const a of ROCKS) {
    const rnd = mulberry32(a.seed * 3 + 11);
    if (placeRock('hielo_anillo', a, rnd)) continue;   // trozo de hielo de TRELLIS
    const g = ringChunkGeo(a.r, rnd);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...(a.c0 || a.c)), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 0.5, rnd() * 6.28, rnd() * 0.5)), new THREE.Vector3(1, 1, 1)));
    geos.push(g);
  }
  if (geos.length) { const big = new THREE.Mesh(mergeGeometries(geos), ringIceMat); big.castShadow = big.receiveShadow = true; big.userData.own = true; mapGroup.add(big); }
  // piedrecitas del anillo (solo dibujo): miles, en una capa fina, más densas en las franjas
  const pebbleMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0, flatShading: true, envMapIntensity: 0.8 });   // color por piedra (instancia)
  const N = settings.particles === 'low' ? 1100 : 3200, pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), pebbleMat, N);
  const rnd = mulberry32(2024), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let n = 0;
  for (let tries = 0; n < N && tries < N * 4; tries++) {
    const d = 8 + Math.pow(rnd(), 0.8) * 230, th = rnd() * Math.PI * 2;
    if ((d > 33 && d < 39) || (d > 58 && d < 63)) { if (rnd() < 0.9) continue; }   // las divisiones del anillo, casi vacías
    const p = new THREE.Vector3(Math.cos(th) * d, (rnd() + rnd() - 1) * (d < 95 ? 7 : 12), Math.sin(th) * d);
    const s = 0.12 + Math.pow(rnd(), 3) * (d < 95 ? 0.7 : 1.6);
    if (ROCKS.some(a => p.distanceTo(tmpV3.set(...(a.c0 || a.c))) < a.r + s + 0.3)) continue;
    m.compose(p, q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), tmpV3.set(s, s * (0.6 + rnd() * 0.4), s * (0.7 + rnd() * 0.5)));
    pebbles.setMatrixAt(n, m);
    pebbles.setColorAt(n, col.set(rnd() < 0.6 ? '#d8c6a6' : rnd() < 0.5 ? '#f1f5f7' : '#8d7660'));
    n++;
  }
  pebbles.count = n; pebbles.instanceMatrix.needsUpdate = true; if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
  pebbles.castShadow = false; pebbles.receiveShadow = true; pebbles.userData.own = true; mapGroup.add(pebbles);
  // franjas de polvo del anillo: capas casi transparentes con bandas, que se apagan cerca de la cámara
  for (const [y, op] of settings.particles === 'low' ? [[0.5, 0.32]] : [[-4, 0.22], [0.5, 0.3], [5, 0.18]]) {   // en calidad baja, una sola capa
    const lane = new THREE.Mesh(new THREE.RingGeometry(6, 320, 160, 1), new THREE.ShaderMaterial({
      uniforms: { uT: fxTime, uO: { value: op } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vW; varying vec2 vL; void main(){ vL = position.xy; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: FX_NOISE + `uniform float uT; uniform float uO; varying vec3 vW; varying vec2 vL;
        void main(){ float r = length(vL), a = atan(vL.y, vL.x);
          float bands = 0.5 + 0.5 * sin(r * 0.42 + fbm3(vec3(r * 0.05, a * 2.0, 1.0)) * 4.0);
          float gaps = smoothstep(2.0, 4.0, abs(r - 36.0)) * smoothstep(2.0, 4.0, abs(r - 60.5));
          float grain = fbm3(vec3(vL * 0.08, uT * 0.02));
          float near = smoothstep(8.0, 45.0, distance(vW, cameraPosition));
          float a2 = bands * gaps * (0.4 + 0.6 * grain) * near * smoothstep(320.0, 200.0, r) * uO;
          gl_FragColor = vec4(mix(vec3(0.72, 0.6, 0.47), vec3(0.95, 0.9, 0.82), grain), a2); }`,
    }));
    lane.rotation.x = -Math.PI / 2; lane.position.y = y; lane.userData.own = true; mapGroup.add(lane);
  }
}
const tmpV3 = new THREE.Vector3();

// piezas fijas y animadas de cada rasgo (se rehacen al cambiar de mapa)
function buildHazardVisuals() {
  clearHazardVisuals();
  const v = hzVis = { geysers: [], devils: [], portals: [], pads: [] };
  const glowMat = (c, o = 0.9) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.1), transparent: true, opacity: o, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  // Luna: lanzaderas flotando en el aire: aro doble con flechas que se encienden hacia donde te dispara
  for (const L of map.launchers || []) {
    const g = new THREE.Group(); g.position.set(...L.p);
    g.lookAt(L.p[0] + L.dir[0], L.p[1] + L.dir[1], L.p[2] + L.dir[2]);   // +Z del grupo = dirección del disparo
    const frame = new THREE.MeshStandardMaterial({ color: '#3a4152', metalness: 0.75, roughness: 0.3 });
    g.add(new THREE.Mesh(new THREE.TorusGeometry(L.r + 0.35, 0.32, 12, 48), frame));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(L.r, 0.12, 8, 48), glowMat('#6ff3ff')); g.add(ring);
    const back = new THREE.Mesh(new THREE.TorusGeometry(L.r * 0.8, 0.09, 8, 40), glowMat('#6ff3ff', 0.6)); back.position.z = -1.6; g.add(back);
    // cuatro raíles que unen los dos aros y bobinas que flotan alrededor
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.2), glowMat('#6ff3ff', 0.8));
      rail.position.set(Math.cos(a) * L.r * 0.92, Math.sin(a) * L.r * 0.92, -0.8); g.add(rail);
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 12), frame);
      coil.position.set(Math.cos(a) * (L.r + 0.5), Math.sin(a) * (L.r + 0.5), 0); coil.rotation.x = Math.PI / 2; g.add(coil);
    }
    const chev = [];
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1, 3), glowMat('#ffd27a')); c.rotation.x = Math.PI / 2; c.position.z = -1.2 + i * 1.2; g.add(c); chev.push(c); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(L.r, 40), glowMat('#6ff3ff', 0.12)); g.add(disc);
    hzGroup.add(g); v.pads.push({ chev, ring, g, base: L.p[1] });
  }
  // Marte: géiseres con vapor animado (dos capas de humo que suben con ruido) y remolinos de polvo que giran de verdad
  for (const G of map.geysers || []) {
    const g = new THREE.Group(); g.position.set(G.p[0], planetFloorY(G.p[0], G.p[2]), G.p[2]);
    // boca: cono de roca con borde mordido y costra clara alrededor
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(G.r * 0.75, G.r * 1.25, 0.9, 18, 2, true), planetRockMat('marte'));
    lip.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: lip.geometry.attributes.position.count }, (_, i) => i % 3 ? [0.55, 0.25, 0.13] : [0.78, 0.55, 0.38]).flat(), 3));
    lip.position.y = 0.2; g.add(lip);
    const crust = new THREE.Mesh(new THREE.RingGeometry(G.r * 1.1, G.r * 2.4, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9b08a', roughness: 1, transparent: true, opacity: 0.55 }));
    crust.position.y = 0.06; g.add(crust);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(G.r * 0.72, 24).rotateX(-Math.PI / 2), glowMat('#ff8a3c', 0.5)); mouth.position.y = 0.3; g.add(mouth);
    const jets = [steamColumn(G.r * 0.55, G.r * 1.6, G.h, '#fff1e0', 1.0), steamColumn(G.r * 0.95, G.r * 2.6, G.h * 1.15, '#e0a77a', 0.55)];
    for (const j of jets) { j.scale.y = 0.01; g.add(j); }
    hzGroup.add(g); v.geysers.push({ g, jets, mouth, k: 0 });
  }
  for (let i = 0; i < (map.devils || 0); i++) {
    const g = new THREE.Group();
    // tres capas de polvo girando a distinta velocidad, nube que se abre en la base y piedrecitas arrastradas
    g.add(devilFunnel(HAZ.devilR, HAZ.devilH, 0), devilFunnel(HAZ.devilR * 0.7, HAZ.devilH * 0.96, 1.7), devilFunnel(HAZ.devilR * 0.4, HAZ.devilH * 0.9, 3.1));
    g.add(devilSkirt(HAZ.devilR * 2.4));
    const pk = settings.particles === 'low' ? 0.4 : 1;
    g.add(swirlDust(HAZ.devilR, HAZ.devilH, Math.round(520 * pk), '#e3a77a', 900 + i), swirlDust(HAZ.devilR * 0.8, HAZ.devilH * 0.6, Math.round(90 * pk), '#5a2a16', 950 + i));
    hzGroup.add(g); v.devils.push(g);
  }
  // tormenta: cortinas de polvo que vuelan con el viento alrededor de la cámara (solo se ven mientras sopla)
  if (map.storm) { v.stormDust = windDust(); hzGroup.add(v.stormDust); }
  // alienígena: esporas brillantes que suben despacio meciéndose
  if (map.planet === 'alien') { v.spores = sporeCloud(); hzGroup.add(v.spores); }
  // Alienígena: portales (aro brillante con remolino dentro), mirando al centro
  for (const P of map.portals || []) for (const [end, col] of [[P.a, '#5ff7c8'], [P.b, '#ff6fd8']]) {
    const g = new THREE.Group(); g.position.set(...end.p); g.lookAt(end.p[0] + end.n[0], end.p[1], end.p[2] + end.n[2]);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(P.r, 0.22, 10, 48), glowMat(col, 1)));
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(P.r, 48), new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(col) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uT; uniform vec3 uC; varying vec2 vU;
        void main(){ float r = length(vU), a = atan(vU.y, vU.x); float s = 0.5 + 0.5 * sin(a * 5.0 + r * 14.0 - uT * 5.0);
          gl_FragColor = vec4(mix(uC, vec3(1.0), s * (1.0 - r) * 0.6), (0.25 + 0.55 * s) * smoothstep(1.0, 0.6, r)); }`,
    }));
    g.add(swirl);
    // trozos de roca y chispas orbitando alrededor del aro (flota en el aire)
    const orbit = new THREE.Group();
    for (let k = 0; k < 7; k++) {
      const rk = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25 + (k % 3) * 0.12, 0), new THREE.MeshStandardMaterial({ color: '#4a3480', roughness: 0.8, flatShading: true, emissive: col, emissiveIntensity: 0.15 }));
      const a = k / 7 * Math.PI * 2; rk.position.set(Math.cos(a) * (P.r + 1.1), Math.sin(a) * (P.r + 1.1), (k % 2 - 0.5) * 0.6); orbit.add(rk);
    }
    g.add(orbit); v.orbits = v.orbits || []; v.orbits.push(orbit);
    hzGroup.add(g); v.portals.push(swirl);
  }
}
// avisos que llegan del servidor
function onHazard(m) {
  const at = m.p ? new THREE.Vector3(...m.p) : null;
  if (m.k === 'meteor' || m.k === 'bolt') {
    const meteor = m.k === 'meteor', col = meteor ? '#ff4d3a' : '#7fe8ff';
    const mark = new THREE.Mesh(meteor ? new THREE.RingGeometry(m.r * 0.85, m.r, 40).rotateX(-Math.PI / 2) : new THREE.SphereGeometry(m.r, 24, 16),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending, wireframe: !meteor }));
    mark.position.copy(at); if (meteor) mark.position.y += 0.25;
    hzGroup.add(mark);
    let rock = null;
    if (meteor) {   // la roca cae en diagonal desde el cielo con su estela
      rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 1), new THREE.MeshBasicMaterial({ color: '#ffb070', toneMapped: false }));
      rock.add(new THREE.Mesh(new THREE.ConeGeometry(1.1, 9, 10).translate(0, 4.5, 0), new THREE.MeshBasicMaterial({ color: '#ff7a3c', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })));
      hzGroup.add(rock);
    }
    hzEvents.push({ kind: m.k, at, mark, rock, t0: performance.now(), dur: m.d, from: at.clone().add(new THREE.Vector3(40, 140, -30)) });
    if (meteor) S.play('meteor', ...spatial(at, 200));
  } else if (m.k === 'meteorHit' || m.k === 'boltHit') {
    const meteor = m.k === 'meteorHit';
    const ev = hzEvents.find(e => e.kind === (meteor ? 'meteor' : 'bolt') && e.at.distanceTo(at) < 0.5);
    if (ev) { endHazEvent(ev); hzEvents.splice(hzEvents.indexOf(ev), 1); }
    if (meteor) { fireball(at, m.r); shockwave(at, m.r); burst(at, { count: 30, speed: 18, size: 0.5, life: 0.9, gravity: 0, drag: 2, color: ['#9a8f86', '#ffb070', '#ffffff'], up: 0 }); }
    else { boltFlash(at); shockwave(at, m.r); }
    S.play('boom', ...spatial(at, 180));
    const d = at.distanceTo(me.pos); if (d < 30) shakeCam(0.5 * (1 - d / 30));
  } else if (m.k === 'storm') {
    setStorm(!!m.on);
  } else if (m.k === 'stun') {
    const until = performance.now() + m.ms;
    if (m.id === me.id) {
      me.stunUntil = until; if (me.grab) releaseGrab();
      showBanner('¡Paralizado!', 'El relámpago te ha dejado sin control unos segundos'); S.play('hurt');
    } else { const o = others.get(m.id); if (o) o.stunUntil = until; }
  } else if (m.k === 'portal') {
    for (const p of [m.from, m.to]) burst(new THREE.Vector3(...p), { count: 16, speed: 6, size: 0.35, gravity: 0, color: ['#5ff7c8', '#ff6fd8'], up: 0 });
  }
}
const stunned = () => performance.now() < (me.stunUntil || 0);
function endHazEvent(e) {
  hzGroup.remove(e.mark); e.mark.geometry.dispose();
  if (e.rock) { hzGroup.remove(e.rock); e.rock.traverse(x => x.geometry && x.geometry.dispose()); }
}
// rayo: línea quebrada desde arriba hasta el punto, con destello
function boltFlash(at) {
  const pts = [], top = at.clone().add(new THREE.Vector3(-30, 110, 10));
  for (let i = 0; i <= 14; i++) {
    const p = top.clone().lerp(at, i / 14);
    if (i > 0 && i < 14) p.add(new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6));
    pts.push(p);
  }
  const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1), 60, 0.35, 5, false),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#bff6ff').multiplyScalar(1.5), transparent: true, opacity: 1, toneMapped: false, depthWrite: false }));
  hzGroup.add(line);
  K.FX.flash(game, '#bff6ff', { opacity: 0.25 });
  const t0 = performance.now();
  const fade = () => { const k = (performance.now() - t0) / 350; if (k >= 1) { hzGroup.remove(line); line.geometry.dispose(); return; } line.material.opacity = 1 - k; requestAnimationFrame(fade); };
  requestAnimationFrame(fade);
}
// cada fotograma: animaciones de los rasgos, tormenta y giro del anillo
game.update(dt => {
  const t = matchTime(), playing = typeof room !== 'undefined' && room && room.state === 'playing';
  // en el menú siempre el cielo de siempre (planeta y lunas); el cielo propio del mapa solo en partida
  const menuView = !playing && !(typeof room !== 'undefined' && room && room.state === 'ended');
  if (bgDefault) bgDefault.visible = menuView || (!map.planet && !map.ring);
  skyGroup.visible = !menuView;
  if (game.scene.fog && defaultFog) game.scene.fog.color.set(menuView ? defaultFog : PLANET_LOOK[map.planet] ? PLANET_LOOK[map.planet].fog : map.ring ? '#1a1420' : defaultFog);
  // anillo que gira: las rocas (choque y dibujo) y el radar giran juntos
  if (map.spin) {
    const ang = playing ? t * map.spin : 0;
    spinRing(ROCKS, ang); mapGroup.rotation.y = ang;
    if (typeof holo !== 'undefined' && holo.setSpin) holo.setSpin(ang);
  } else if (mapGroup.rotation.y) mapGroup.rotation.y = 0;
  if (hzVis) {
    for (const p of hzVis.pads) { p.chev.forEach((c, i) => { c.material.opacity = 0.25 + 0.75 * Math.max(0, Math.sin(game.time * 6 - i * 1.2)); }); p.g.position.y = p.base + Math.sin(game.time * 0.8) * 0.25; }
    hzVis.geysers.forEach((G, i) => {
      const on = playing && geyserOn(i, t), soon = playing && geyserOn(i, t + 0.8);
      G.k = THREE.MathUtils.damp(G.k, on ? 1 : 0, on ? 10 : 4, dt);
      // en reposo sale un hilo de vapor; al soplar, la columna entera
      for (const j of G.jets) { j.scale.y = Math.max(0.22, G.k); j.material.uniforms.uK.value = Math.max(0.18, G.k); }
      G.mouth.material.opacity = 0.25 + (soon ? 0.45 + 0.25 * Math.sin(game.time * 20) : 0) + G.k * 0.3;
      if (soon && !on && Math.random() < dt * 8) burst(G.g.position.clone().add(new THREE.Vector3(0, 0.6, 0)), { count: 2, speed: 3, size: 0.5, life: 0.5, gravity: 0, color: ['#e0a070'], up: 1 });
    });
    hzVis.devils.forEach((g, i) => {
      const [x, z] = devilPos(i, t);
      g.position.set(x, planetFloorY(x, z) - 0.5, z); g.rotation.y += dt * 4.5;
    });
    for (const s of hzVis.portals) s.material.uniforms.uT.value = game.time;
    if (hzVis.stormDust) hzVis.stormDust.material.uniforms.uK.value = Math.max(stormK, sandK * 1.5);
    if (bioGlow && map.planet === 'alien') bioGlow.color.setScalar(0.7 + 0.45 * (0.5 + 0.5 * Math.sin(game.time * 1.6)));
    for (const o of hzVis.orbits || []) o.rotation.z += dt * 0.6;
  }
  // avisos de meteorito y relámpago
  const now = performance.now();
  for (const e of hzEvents) {
    const k = Math.min(1, (now - e.t0) / e.dur);
    e.mark.material.opacity = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.02 * (1 + k * 2)));
    if (e.kind === 'bolt') e.mark.rotation.y += dt * 3;
    if (e.rock) { e.rock.position.copy(e.from).lerp(e.at, k * k); e.rock.lookAt(e.from); e.rock.rotateX(-Math.PI / 2); }
  }
  // tormenta de polvo: niebla roja que se cierra, más polvo y el radar falla
  stormK = THREE.MathUtils.damp(stormK, stormOn && playing ? 1 : 0, 1.2, dt);
  // el kit recalcula la niebla cada fotograma con fogMul: se acerca muchísimo durante la tormenta
  sandK = THREE.MathUtils.damp(sandK, playing && me.alive ? me.sand || 0 : 0, 3, dt);
  const sfx = $('sandFx'); if (sfx) sfx.style.opacity = sandK.toFixed(3);
  if (game.look) game.look.fogMul = THREE.MathUtils.lerp(1, 0.03, Math.max(stormK, sandK * 0.95));
  if (hazeRef) { const [h0, t0] = hazeRef.userData.base, u = hazeRef.material.uniforms; u.uH.value = THREE.MathUtils.lerp(h0, 0.97, stormK); u.uT.value = THREE.MathUtils.lerp(t0, 0.92, stormK); }   // la bruma tapa el cielo
  const fx = $('stormFx'); if (fx) fx.style.opacity = (stormK * 0.85).toFixed(3);
  // paralizados: chispas eléctricas sobre el cuerpo y, si eres tú, la pantalla parpadea en azul eléctrico
  const nowS = performance.now(), mine = me.alive && nowS < (me.stunUntil || 0);
  const sfxEl = $('stunFx'); if (sfxEl) { sfxEl.hidden = !mine; if (mine) sfxEl.style.opacity = (0.45 + 0.4 * Math.random()).toFixed(2); }
  const sparkAt = p => burst(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.6)),
    { count: 3, speed: 5, size: 0.22, life: 0.25, gravity: 0, shape: 'spark', color: ['#bff6ff', '#63e6ff', '#ffffff'], up: 0 });
  if (mine && me.avatar && Math.random() < dt * 22) sparkAt(me.pos);
  for (const o of others.values()) if (o.alive && nowS < (o.stunUntil || 0) && Math.random() < dt * 18) sparkAt(o.av.root.position);
}, 41);
// empujones del entorno sobre ti (lo mismo que hace el servidor con los bots)
let lastBounce = 0;
function envForces(dt) {
  if (!me.alive) return;
  const t = matchTime(), p = me.pos, v = me.vel, now = performance.now();
  let pushed = false;
  (map.geysers || []).forEach((g, i) => {
    if (!geyserOn(i, t)) return;
    const up = p.y - g.p[1];
    if (Math.hypot(p.x - g.p[0], p.z - g.p[2]) < g.r && up > -1 && up < g.h) { v.y = Math.min(v.y + GEYSER.lift * dt, 30); pushed = true; }
  });
  // remolinos: dentro la arena te frena mucho y te arrastra un poco en círculo; cerca, la pantalla se llena de arena
  let sand = 0;
  for (let i = 0; i < (map.devils || 0); i++) {
    const [x, z] = devilPos(i, t), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1, up = p.y - FLOOR_Y;
    if (up > HAZ.devilH + 4) continue;
    sand = Math.max(sand, THREE.MathUtils.smoothstep(HAZ.devilR * 2.2 - d, 0, HAZ.devilR * 1.6) * THREE.MathUtils.smoothstep(HAZ.devilH + 4 - up, 0, 6));
    if (d > HAZ.devilR || up > HAZ.devilH) continue;
    const k = 1 - d / HAZ.devilR;
    v.multiplyScalar(Math.max(0, 1 - (1.5 + 3 * k) * dt));
    v.x += -dz / d * 9 * k * dt; v.y += 2.5 * k * dt; v.z += dx / d * 9 * k * dt;
    if (me.grab) releaseGrab();
  }
  me.sand = sand;
  for (const L of map.launchers || []) {
    if (throughRing(L, p.toArray()) && now - (me.launchAt || 0) > 1500) {   // al atravesar el aro
      me.launchAt = now; v.set(...L.dir).multiplyScalar(L.speed); me.launchUntil = now + 1800; me.coastUntil = now + 1800; pushed = true;   // vuela sin frenar mientras dura el disparo
      S.play('streak'); burst(p.clone(), { count: 20, speed: 12, size: 0.4, gravity: 0, color: ['#6ff3ff', '#ffffff'], up: 0 });
    }
  }
  for (const P of map.portals || []) for (const [from, to] of [[P.a, P.b], [P.b, P.a]]) {
    if (p.distanceTo(tmpV.set(...from.p)) < P.r + 0.6 && now - (me.portalAt || 0) > 1200) {
      me.portalAt = now;
      burst(p.clone(), { count: 16, speed: 6, size: 0.35, gravity: 0, color: ['#5ff7c8', '#ff6fd8'], up: 0 });
      p.set(...to.p).addScaledVector(tmpV.set(...to.n), 3.2);
      v.set(...to.n).multiplyScalar(Math.max(v.length(), 10));
      lastGoodPos.copy(p); S.play('spawn');
      me.coastUntil = now + 1500; pushed = true;   // sales disparado del otro portal, sin frenar de golpe
      K.FX.flash(game, '#c58bff', { opacity: 0.25 });
    }
  }
  for (const c of map.bouncers || []) {
    const dh = Math.hypot(p.x - c.c[0], p.z - c.c[2]), dy = p.y - c.c[1];
    if (dh > c.R + 0.3) continue;
    let b = 0;
    if (dy > 0 && dy < c.H + PLAYER_R + 0.5 && v.y < 4) { v.y = 24; b = 1; }
    else if (dy < 0 && dy > -(c.H + PLAYER_R + 0.5) && v.y > -4) { v.y = -18; b = -1; }
    if (b && now - lastBounce > 250) { lastBounce = now; S.play('bump', 0.9); burst(p.clone().add(new THREE.Vector3(0, -b * PLAYER_R, 0)), { count: 10, speed: 5, size: 0.35, gravity: 0, color: ['#ff6fd8', '#ffffff'], up: 0 }); }
    if (b) { me.coastUntil = now + 900; pushed = true; }
  }
  if (pushed) { me.coastUntil = Math.max(me.coastUntil || 0, now + 600); if (me.grab) releaseGrab(); }
}

await nextFrame();
buildArena();
loader.set(48, 'Esculpiendo asteroides');
await nextFrame();
const DEBRIS_LIST = buildDebris(map);
buildDebrisMeshes();
loader.set(55, 'Esculpiendo asteroides');
const modelsReady = loadModels();

// ---------- modelos 3D generados en Modal (TRELLIS). Si no están, se queda la versión procedural ----------
async function loadModels() {
  const gltf = modelLoader();
  let done = 0;
  const TOTAL = 6;
  const tick = v => { done++; loader.set(55 + Math.min(1, done / TOTAL) * 37, 'Cargando modelos 3D'); return v; };
  // cada modelo se prepara en su propio fotograma (en fila), para no congelar la pantalla de carga
  let turn = Promise.resolve();
  const inTurn = fn => (turn = turn.then(nextFrame).then(fn));
  const get = name => gltf.loadAsync(`assets/models/${name}.glb`).then(g => inTurn(() => prepModel(g.scene))).catch(() => null).then(tick);
  const [a1, a2, a3, hielo, chatarra] = await Promise.all(['asteroide1', 'asteroide2', 'asteroide3', 'hielo', 'chatarra'].map(get));
  fieldModels.rocks = [a1, a2, a3].filter(Boolean); fieldModels.hielo = hielo; fieldModels.chatarra = chatarra;
  fieldModels.loaded = true;
  await applyFieldModels();
  // armas y jetpack: modelos de TRELLIS sin redondear, solo centrados y con su lado más largo = 1
  const getProp = name => gltf.loadAsync(`assets/models/${name}.glb`).then(g => prepProp(g.scene)).catch(() => null).then(tick);
  const [granada] = await Promise.all(['granada'].map(getProp));   // bláster y jetpack ya van hechos en código con el traje
  grenadeModel = granada;
  // cabezas de cada especie y accesorios rígidos (TRELLIS); el cuerpo animado sigue hecho en código
  const heads = ['astro', 'piloto', 'gris', 'ciclope', 'pulpo', 'gelatina', 'insecto', 'reptil', 'droide', 'dron', 'mecha'];
  await Promise.all([...heads.map(sp => [sp, `cabeza_${sp}`]), ['hat', 'acc_chistera'], ['crown', 'acc_corona']].map(([k, file]) =>
    gltf.loadAsync(`assets/models/${file}.glb`).then(g => { CHAR_MODELS[k] = prepBox(g.scene); }).catch(() => null)));
  if (Object.keys(CHAR_MODELS).length) refreshAvatars();   // los personajes ya creados se rehacen con las cabezas nuevas
}
// Pone los modelos 3D en el mapa actual: rocas de TRELLIS (o hechas en código si no cargaron) y la chatarra flotante
async function applyFieldModels() {
  if (!fieldModels.loaded) return;
  if (currentMapId === 'hielo') {
    const rocks = fieldModels.rocks;
    if (!rocks.length) { for (const a of ROCKS) if (!a.mesh) proceduralRock(a); }   // sin modelos: rocas hechas en código
    else for (const a of ROCKS) {
      const rnd = mulberry32(a.seed + 7);
      const model = rocks[Math.floor(rnd() * rocks.length)];
      swapMesh(a, model, a.r, rnd);
      a.radial = model.userData.radial;
    }
    await nextFrame();
    if (rocks.length) seatCrystals();
    await nextFrame();
  }
  for (const d of DEBRIS_LIST) {
    const model = d.kind === 'hielo' ? fieldModels.hielo : fieldModels.chatarra;
    if (model) swapMesh(d, model, d.r, mulberry32(d.seed + 3));
  }
}
// Cambia de mapa (lo elige el admin en el lobby): reconstruye el campo, la chatarra flotante, el mapa 3D pequeño y la foto
let mapSwitching = null;
function setMap(id) {
  if (!MAPS[id] || id === currentMapId) return mapSwitching || Promise.resolve();
  mapSwitching = (async () => {
    currentMapId = id;
    for (const o of [...mapGroup.children]) { mapGroup.remove(o); if (o.userData.own && o.geometry) o.geometry.dispose(); }
    for (const g of [skyGroup, debrisGroup]) for (const o of [...g.children]) { g.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); }); }
    mapGroup.rotation.y = 0;
    crystalSets.length = 0;
    const nm = buildMap(id);
    ROCKS.length = 0; ROCKS.push(...nm.asteroids); ROCKS.shells = nm.asteroids.shells;
    // el objeto map se reutiliza: antes se quedaban datos del mapa anterior (aceleradores en Marte, géiseres en el alienígena...)
    for (const k of Object.keys(map)) if (!(k in nm)) delete map[k];
    Object.assign(map, nm, { asteroids: ROCKS });
    if (id !== 'hielo') await Promise.race([mapProps(), new Promise(r => setTimeout(r, 12000))]);   // sus piezas, si aún no han llegado
    if (currentMapId !== id) return;   // mientras tanto se ha elegido otro
    DEBRIS_LIST.length = 0; DEBRIS_LIST.push(...buildDebris(map));
    buildField();
    applyBackdrop();
    buildHazardVisuals();
    buildDebrisMeshes();
    await applyFieldModels();
    holo.setRocks();
    try { await game.renderer.compileAsync(mapGroup, game.camera, game.scene); } catch { /* compila al dibujar */ }
    if (!MAP_THUMBS[id]) captureMapPreview(); else $('mapImg').src = MAP_THUMBS[id];   // la foto ya está guardada: no se vuelve a sacar
    mapSwitching = null;
  })();
  return mapSwitching;
}
function prepProp(scene) {
  scene.updateMatrixWorld(true);
  const wrap = new THREE.Group(), box = new THREE.Box3().setFromObject(scene);
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), longest = Math.max(size.x, size.y, size.z) || 1;
  scene.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.translate(-c.x, -c.y, -c.z); g.scale(1 / longest, 1 / longest, 1 / longest);
    const m = o.material; if (m && m.isMeshStandardMaterial) { m.envMapIntensity = 1.4; if (m.map) { m.emissiveMap = m.map; m.emissive.set('#ffffff'); m.emissiveIntensity = 0.18; } }
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; wrap.add(mesh);
  });
  wrap.userData.size = size.clone().divideScalar(longest);
  return wrap;
}
// vuelve a crear los personajes cuando llegan los modelos de arma y jetpack
function refreshAvatars() {
  if (me.avatar) { const a = me.avatar; disposeAvatar(a); me.avatar = makeAvatar(a.species, a.color, null, a.accessory); Object.assign(me.avatar, { species: a.species, color: a.color, accessory: a.accessory }); me.avatar.root.visible = a.root.visible; }
  for (const o of others.values()) { const vis = o.av.root.visible; disposeAvatar(o.av); o.av = makeAvatar(o.info.species, o.info.color, o.info.name, o.info.accessory); o.av.root.visible = vis; o.av.root.scale.setScalar(o.info.sc || 1); }
  if (previewAv) { disposeAvatar(previewAv); previewAv = null; }
}
// Prepara un modelo para que encaje en una esfera de radio 1 (la misma esfera con la que se choca):
// junta todas sus mallas en un mismo espacio, lo centra, lo redondea un poco hacia la esfera y lo escala
// para que casi todo quede dentro. Así lo que se ve es lo que choca (ni atraviesas rocas ni chocas con el aire).
function prepModel(scene) {
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const wrap = new THREE.Group();
  const geos = meshes.map(o => { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); return g; });
  // centro: el de la caja de todos los vértices
  const box = new THREE.Box3(); for (const g of geos) { g.computeBoundingBox(); box.union(g.boundingBox); }
  const c = box.getCenter(new THREE.Vector3());
  for (const g of geos) g.translate(-c.x, -c.y, -c.z);
  // radio de referencia: percentil 95 de la distancia de los vértices al centro
  const radii = [];
  for (const g of geos) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) radii.push(Math.hypot(p.getX(i), p.getY(i), p.getZ(i))); }
  radii.sort((a, b) => a - b);
  const p95 = radii[Math.floor(radii.length * 0.95)] || 1;
  // redondear hacia la esfera (60 % forma original, 40 % esfera) y dejar el 97 % dentro del radio 1
  const v = new THREE.Vector3();
  for (const g of geos) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const rn = v.length() / p95;
      if (rn > 1e-6) v.multiplyScalar((0.6 * rn + 0.4) / rn / p95 * 0.97);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }
  wrap.userData.radial = radialMap(geos);
  meshes.forEach((o, i) => {
    const mesh = new THREE.Mesh(geos[i], o.material);
    wrap.add(mesh);
  });
  wrap.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    const m = o.material;
    if (m && m.isMeshStandardMaterial) {
      // las texturas de TRELLIS salen oscuras: más color base y una luz propia suave sacada de la propia textura
      m.color.multiplyScalar(1.35);
      if (m.map) { m.emissiveMap = m.map; m.emissive.set('#ffffff'); m.emissiveIntensity = 0.22; }
      m.envMapIntensity = 1.3; m.roughness = Math.min(m.roughness ?? 1, 0.6); m.needsUpdate = true;
    }
  });
  return wrap;
}
// Mapa de alturas por dirección (64 x 32 casillas): el radio de la superficie en cada dirección del modelo.
// Sirve para posar los cristales encima de la roca de verdad y no en el aire.
const RAD_U = 64, RAD_V = 32;
function radialBin(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  const u = Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * RAD_U) % RAD_U;
  const v = Math.min(RAD_V - 1, Math.floor(Math.acos(Math.max(-1, Math.min(1, y / l))) / Math.PI * RAD_V));
  return v * RAD_U + u;
}
function radialMap(geos) {
  const map = new Float32Array(RAD_U * RAD_V);
  for (const g of geos) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), b = radialBin(x, y, z), r = Math.hypot(x, y, z);
      if (r > map[b]) map[b] = r;
    }
  }
  for (let b = 0; b < map.length; b++) if (!map[b]) map[b] = 0.85;   // casillas sin vértices: radio medio
  return map;
}
// Posa cada cristal sobre la superficie real del modelo de su roca, con la base un poco hundida
function seatCrystals() {
  const up = new THREE.Vector3(0, 1, 0), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), inv = new THREE.Quaternion();
  const local = new THREE.Vector3(), scl = new THREE.Vector3(), center = new THREE.Vector3(), from = new THREE.Vector3(), back = new THREE.Vector3();
  const rc = new THREE.Raycaster();   // ~270 rayos, unos 0,1 s durante la pantalla de carga
  for (const { im, list } of crystalSets) {
    list.forEach((c, i) => {
      const a = c.a;
      if (a.radial) {
        center.set(...a.c);
        a.mesh.updateMatrixWorld(true);   // el modelo recién puesto aún no tiene su matriz calculada
        // rayo desde fuera hacia el centro de la roca: el primer impacto es la superficie que se ve
        rc.set(from.copy(center).addScaledVector(c.d, a.r * 2), back.copy(c.d).negate()); rc.far = a.r * 2;
        const hit = rc.intersectObject(a.mesh, true)[0];
        let surf;
        if (hit) surf = hit.point.distanceTo(center);
        else {   // sin impacto (hueco del modelo): mapa de alturas por dirección
          inv.copy(a.mesh.quaternion).invert();
          local.copy(c.d).applyQuaternion(inv);
          surf = a.radial[radialBin(local.x, local.y, local.z)] * a.r;
        }
        c.p.copy(center).addScaledVector(c.d, surf - c.size * 0.35);
      }
      q.setFromUnitVectors(up, c.d); mtx.compose(c.p, q, scl.setScalar(c.size)); im.setMatrixAt(i, mtx);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }
}
function swapMesh(obj, model, radius, rnd) {
  const m = model.clone(true);
  m.position.copy(obj.mesh ? obj.mesh.position : new THREE.Vector3(...obj.c));
  m.rotation.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28);
  m.scale.setScalar(radius);   // el modelo ya encaja en la esfera de radio 1: misma talla que la esfera de choque
  if (obj.mesh) mapGroup.remove(obj.mesh);
  mapGroup.add(m);
  obj.mesh = m;
}

// ---------- chatarra de hielo flotante (el servidor manda sus posiciones) ----------
function buildDebrisMeshes() {
  const iceMat = new THREE.MeshPhysicalMaterial({ color: '#cfeaff', roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, flatShading: true, emissive: '#16305c', emissiveIntensity: 0.25 });
  const metal = K.Look.material(game, { color: '#59627f' }), stripe = K.Look.material(game, { color: '#ffb347' });
  for (const d of DEBRIS_LIST) {
    const rnd = mulberry32(d.seed);
    let mesh;
    if (d.kind === 'hielo') {
      const geo = new THREE.IcosahedronGeometry(d.r, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * (0.75 + rnd() * 0.5), pos.getY(i) * (0.75 + rnd() * 0.5), pos.getZ(i) * (0.75 + rnd() * 0.5));
      geo.computeVertexNormals();
      mesh = new THREE.Mesh(geo, iceMat);
    } else {
      mesh = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(d.r * 1.5, d.r * 0.9, d.r * 1.1), metal);
      const band = new THREE.Mesh(new THREE.BoxGeometry(d.r * 1.52, d.r * 0.22, d.r * 1.12), stripe);
      box.castShadow = true; mesh.add(box, band);
    }
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.position.set(...d.p);
    d.mesh = mesh; d.target = new THREE.Vector3(...d.p);
    d.spin = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.6);
    debrisGroup.add(mesh);
  }
}
function debrisSpheres() { return DEBRIS_LIST.map(d => ({ c: d.mesh.position.toArray(), r: d.r })); }

// Mapa de entorno del espacio (para los reflejos): degradado azul, franja de nebulosa y el sol.
function spaceEnvironment() {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vD;
      void main(){
        vec3 sun = normalize(vec3(0.645, 0.616, 0.452));   // misma dirección que el sol de Look
        vec3 col = mix(vec3(0.02, 0.03, 0.10), vec3(0.10, 0.16, 0.42), smoothstep(-0.6, 0.6, vD.y));
        col += vec3(0.25, 0.55, 0.85) * exp(-pow(vD.y * 3.0 + sin(vD.x * 2.0) * 0.6, 2.0)) * 0.6;   // nebulosa
        col += vec3(1.0, 0.92, 0.8) * pow(max(dot(vD, sun), 0.0), 60.0) * 14.0;                     // sol
        col += vec3(0.6, 0.75, 1.0) * pow(max(dot(vD, sun), 0.0), 6.0) * 0.6;
        gl_FragColor = vec4(col, 1.0);
      }`,
  })));
  const pm = new THREE.PMREMGenerator(game.renderer);
  const env = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return env;
}

// ---------- asteroides de hielo ----------
let rockIceMat = null;
function proceduralRock(a) {
  // hielo brillante con capa de barniz: refleja el cielo y el sol
  rockIceMat = rockIceMat || new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.1, flatShading: true });
  const ice = new THREE.Color('#d6eeff'), rock = new THREE.Color('#3a5298'), deep = new THREE.Color('#151d45');
  const { bumps, ph, rot } = a.proc;
  const geo = new THREE.IcosahedronGeometry(1, a.r > 8 ? 4 : 3);
  // relieve afilado: crestas, cráteres y facetas (nada de formas blanditas)
  const pos = geo.attributes.position, v = new THREE.Vector3(), cols = [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let h = 1;
    for (const [d, amp, k] of bumps) h += amp * Math.pow(Math.max(0, v.dot(d)), k);
    const ridge = 1 - Math.abs(Math.sin(v.x * 5.3 + ph) * Math.sin(v.y * 4.7 - ph) + Math.sin(v.z * 6.1 + ph * 0.5) * 0.5);
    h += ridge * 0.07 - 0.035;
    v.multiplyScalar(a.r * h);
    pos.setXYZ(i, v.x, v.y, v.z);
    const t = THREE.MathUtils.clamp((h - 0.9) * 2.6 + ridge * 0.25, 0, 1);
    const c = deep.clone().lerp(rock, Math.min(1, t * 1.5)).lerp(ice, Math.max(0, t * 1.6 - 0.55));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, rockIceMat);
  m.position.set(...a.c); m.castShadow = true; m.receiveShadow = true;
  m.rotation.set(...rot);
  m.userData.own = true;
  mapGroup.add(m);
  a.mesh = m;
}
// campo del mapa actual: asteroides helados con cristales, o la chatarrería orbital
function buildField() { const M = MAPS[currentMapId]; if (M && M.scrap) buildScrapField(); else if (M && M.planet) buildPlanetField(); else if (M && M.ring) buildRingField(); else buildHieloField(); }
function buildHieloField() {
  // cristales con caras que reciben luz (brillan por dentro pero se ven sus facetas)
  const crystalMat = (col, glow) => new THREE.MeshPhysicalMaterial({ color: col, emissive: glow, emissiveIntensity: 1.1, roughness: 0.12, metalness: 0.1,
    clearcoat: 1, clearcoatRoughness: 0.05, flatShading: true, envMapIntensity: 1.6, transparent: true, opacity: 0.92 });
  const cyan = crystalMat('#bff8ff', '#2bd8ff'), violet = crystalMat('#e2d0ff', '#8a5cff');
  const crystals = { cyan: [], violet: [] };
  for (const a of ROCKS) {
    const rnd = mulberry32(a.seed);
    // la roca procedural solo se construye si no llegan los modelos 3D (antes se hacían las 40 y se tiraban)
    const bumps = Array.from({ length: 12 }, () => [new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), (rnd() - 0.45) * 0.42, 3 + rnd() * 12]);
    const ph = rnd() * 10;
    a.proc = { bumps, ph, rot: [rnd() * 6, rnd() * 6, rnd() * 6] };
    // racimos de cristales
    const n = a.r > 4 ? 2 + Math.floor(rnd() * (a.r / 2.5)) : rnd() < 0.5 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const dir = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
      const list = rnd() < 0.72 ? crystals.cyan : crystals.violet;
      const k = 2 + Math.floor(rnd() * 4);
      for (let j = 0; j < k; j++) {
        const d = dir.clone().add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.35)).normalize();
        const size = (0.5 + rnd() * 0.9) * Math.min(2.2, 0.6 + a.r * 0.1);
        list.push({ p: new THREE.Vector3(...a.c).addScaledVector(d, a.r * 0.93), d, size, a });
      }
    }
  }
  // prisma hexagonal con punta: cuerpo + pirámide, en una sola geometría
  const shaft = new THREE.CylinderGeometry(0.24, 0.3, 1.5, 6, 1).translate(0, 0.75, 0).toNonIndexed();
  const tip = new THREE.ConeGeometry(0.24, 0.6, 6, 1).translate(0, 1.8, 0).toNonIndexed();
  const crystalGeo = mergeGeometries([shaft, tip]); crystalGeo.computeVertexNormals();
  const up = new THREE.Vector3(0, 1, 0), mtx = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (const [list, mat] of [[crystals.cyan, cyan], [crystals.violet, violet]]) {
    const im = new THREE.InstancedMesh(crystalGeo, mat, list.length);
    list.forEach((c, i) => { q.setFromUnitVectors(up, c.d); mtx.compose(c.p, q, new THREE.Vector3(c.size, c.size, c.size)); im.setMatrixAt(i, mtx); });
    mapGroup.add(im); im.visible = !settings.lite;   // en calidad mínima no se dibujan los cristales
    crystalSets.push({ im, list });
  }

}
// ---------- estación habitable (Chatarrería orbital) ----------
// Paredes con grosor de verdad (superficie exterior e interior) y agujeros en el mismo sitio que en las colisiones.
let stationMats = null;
function stationMaterials() {
  if (stationMats) return stationMats;
  stationMats = {
    // paneles de casco blanco roto con juntas, remaches y desgaste
    hull: applyDetail(new THREE.MeshStandardMaterial({ color: '#d3d7dd', metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.1 }),
      { ch: 'g', scale: 0.7, bump: 1.05, cavity: 0.42, wear: 0.28 }),
    // manta térmica dorada (aislamiento multicapa), arrugada
    foil: applyDetail(new THREE.MeshStandardMaterial({ color: '#c8993c', metalness: 0.95, roughness: 0.3, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
      { ch: 'r', scale: 2.2, bump: 2.4, cavity: 0.3, wear: 0.12 }),
    // estructura oscura: radios, collares, mástiles, marcos
    dark: applyDetail(new THREE.MeshStandardMaterial({ color: '#3c4352', metalness: 0.6, roughness: 0.45, side: THREE.DoubleSide }),
      { ch: 'g', scale: 1.4, bump: 1.2, cavity: 0.5, wear: 0.2 }),
    // interior: paneles claros con luz propia (dentro no llega el sol)
    inside: applyDetail(new THREE.MeshStandardMaterial({ color: '#aeb8c4', emissive: '#1e2b3a', emissiveIntensity: 0.8, metalness: 0.25, roughness: 0.65, side: THREE.DoubleSide }),
      { ch: 'g', scale: 0.8, bump: 0.9, cavity: 0.35, wear: 0.25 }),
    // células solares
    solar: applyDetail(new THREE.MeshStandardMaterial({ color: '#2f55b0', emissive: '#0c1c46', emissiveIntensity: 0.6, metalness: 0.45, roughness: 0.3, envMapIntensity: 1.4 }),
      { ch: 'g', scale: 3, bump: 0.6, cavity: 0.7, wear: 0.05 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  return stationMats;
}
// superficie paramétrica (u, v en [0,1]) con huecos: hole(u, v) quita esa celda
function paramSurface(uN, vN, fn, hole) {
  const pos = [], idx = [];
  for (let i = 0; i <= uN; i++) for (let j = 0; j <= vN; j++) pos.push(...fn(i / uN, j / vN));
  for (let i = 0; i < uN; i++) for (let j = 0; j < vN; j++) {
    if (hole && hole((i + 0.5) / uN, (j + 0.5) / vN)) continue;
    const a = i * (vN + 1) + j, b = a + vN + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function angD(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function buildStation(p) {
  const M = stationMaterials(), lists = { hull: [], foil: [], dark: [], inside: [], solar: [], glow: [] };
  const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(...p.ax), new THREE.Vector3(...p.ay), new THREE.Vector3(...p.az)).setPosition(...p.c);
  const put = (mat, geo, m = frame, color = null) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(m);
    if (mat === 'glow') {
      const c = new THREE.Color(color).multiplyScalar(1.25), n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    lists[mat].push(g);
  };
  const L = (x, y, z, rx = 0, ry = 0, rz = 0) => frame.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  // cilindro entre dos puntos del mundo
  const between = (a, b) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    return new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(1, 1, 1));
  };
  const W = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(frame).toArray();
  const { hub, ring } = p, TAU = Math.PI * 2;

  // ---- anillo: tubo exterior e interior con los agujeros de esclusas y pasillos ----
  const rm = ring.r - ring.t / 2;
  const ringHole = (phi, psi) => p.spokeAng.some(a => Math.hypot(angD(phi, a) * (ring.R + rm * Math.cos(psi)), angD(psi, Math.PI) * rm) < p.spokeR)
    || p.lockAng.some(a => Math.hypot(angD(phi, a) * (ring.R + rm * Math.cos(psi)), angD(psi, 0) * rm) < p.lockRho);
  const torusAt = rt => (u, v) => { const phi = u * TAU, psi = v * TAU, rr = ring.R + rt * Math.cos(psi); return [rr * Math.cos(phi), rt * Math.sin(psi), rr * Math.sin(phi)]; };
  // malla fina (celdas de ~25 cm) para que el borde de los agujeros salga redondo
  put('hull', paramSurface(720, 64, torusAt(ring.r), (u, v) => ringHole(u * TAU, v * TAU)));
  put('inside', paramSurface(720, 64, torusAt(ring.r - ring.t), (u, v) => ringHole(u * TAU, v * TAU)));
  // costillas por fuera (cada 15°), por dentro (cada 7,5°), ventanas y luces del pasillo
  for (let k = 0; k < 48; k++) {
    const phi = k / 48 * TAU;
    if (p.spokeAng.concat(p.lockAng).some(a => Math.abs(angD(phi, a)) < 0.09)) continue;
    const radial = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi)), tang = new THREE.Vector3(-Math.sin(phi), 0, Math.cos(phi));
    const basisM = new THREE.Matrix4().makeBasis(radial, new THREE.Vector3(0, 1, 0), tang).setPosition(radial.clone().multiplyScalar(ring.R));
    if (k % 2 === 0) put('dark', new THREE.TorusGeometry(ring.r + 0.04, 0.16, 6, 36), frame.clone().multiply(basisM));
    put('inside', new THREE.TorusGeometry(ring.r - ring.t - 0.1, 0.12, 6, 30), frame.clone().multiply(basisM));
    // luces del techo del pasillo (hacia el eje de la estación) y ventanas por fuera
    put('glow', new THREE.BoxGeometry(0.5, 0.08, 1.6), frame.clone().multiply(basisM).multiply(new THREE.Matrix4().makeTranslation(0, ring.r - ring.t - 0.08, 0)), '#cfefff');
    for (const s of [1, -1]) put('glow', new THREE.BoxGeometry(0.1, 0.5, 0.9), frame.clone().multiply(basisM).multiply(new THREE.Matrix4().makeTranslation(Math.cos(0.55) * (ring.r + 0.02), s * Math.sin(0.55) * (ring.r + 0.02), 0)).multiply(new THREE.Matrix4().makeRotationZ(s * 0.55)), k % 6 === 0 ? '#ffb36b' : '#ffe2a8');
  }
  // tuberías a lo largo del pasillo
  for (const psi of [2.4, -2.4]) {
    const rin = ring.r - ring.t - 0.35, rr = ring.R + rin * Math.cos(psi);
    put('dark', new THREE.TorusGeometry(rr, 0.13, 6, 180), L(0, rin * Math.sin(psi), 0, Math.PI / 2));
  }
  // esclusas: collar exterior con marco y luces verdes
  for (const a of p.lockAng) {
    const d = [Math.cos(a), 0, Math.sin(a)], r0 = ring.R + ring.r - 0.3, rIn = ring.R + ring.r - ring.t - 0.1;
    const A = W(d[0] * r0, 0, d[2] * r0), B = W(d[0] * (r0 + 1.6), 0, d[2] * (r0 + 1.6)), Ain = W(d[0] * rIn, 0, d[2] * rIn);
    put('dark', new THREE.CylinderGeometry(p.lockRho + 0.25, p.lockRho + 0.25, 1.6, 36, 1, true), between(A, B));
    put('inside', new THREE.CylinderGeometry(p.lockRho + 0.04, p.lockRho + 0.04, r0 + 1.6 - rIn, 36, 1, true), between(Ain, B));
    const ringM = between(B, W(d[0] * (r0 + 1.7), 0, d[2] * (r0 + 1.7))).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
    put('glow', new THREE.TorusGeometry(p.lockRho + 0.1, 0.07, 6, 28), ringM, '#5cff9a');
  }
  // ---- pasillos radiales: tubo exterior e interior con franja de luz dentro ----
  for (const a of p.spokeAng) {
    const d = [Math.cos(a), 0, Math.sin(a)];
    // el tubo entra un poco en la sala del núcleo y en el pasillo del anillo: tapa el borde del agujero por los dos lados
    const r0 = hub.R - hub.t - 0.06, r1 = ring.R - (ring.r - ring.t) + 0.12;
    const A = W(d[0] * r0, 0, d[2] * r0), B = W(d[0] * r1, 0, d[2] * r1);
    const len = new THREE.Vector3(...A).distanceTo(new THREE.Vector3(...B));
    put('hull', new THREE.CylinderGeometry(p.spokeR + 0.06, p.spokeR + 0.06, len, 40, 1, true), between(A, B));
    put('inside', new THREE.CylinderGeometry(p.spokeR - p.spokeT, p.spokeR - p.spokeT, len, 40, 1, true), between(A, B));
    // brida donde el pasillo se une al núcleo y al anillo
    for (const rr of [hub.R + 0.05, ring.R - ring.r - 0.05]) put('dark', new THREE.TorusGeometry(p.spokeR + 0.12, 0.2, 8, 40), between(W(d[0] * rr, 0, d[2] * rr), W(d[0] * (rr + 0.1), 0, d[2] * (rr + 0.1))).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    for (let t = 0.12; t < 0.95; t += 0.2) put('dark', new THREE.TorusGeometry(p.spokeR + 0.03, 0.12, 6, 28), between(A, B).multiply(new THREE.Matrix4().makeTranslation(0, (t - 0.5) * len, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    put('glow', new THREE.BoxGeometry(0.4, len * 0.9, 0.08), between(A, B).multiply(new THREE.Matrix4().makeTranslation(0, 0, p.spokeR - p.spokeT - 0.06)), '#cfefff');
  }
  // ---- núcleo: lateral (casco arriba y abajo, manta dorada en el centro), tapas con atraque e interior ----
  const hubHole = (th, y) => p.spokeAng.some(a => Math.hypot(angD(th, a) * hub.R, y) < p.spokeR);
  const side = (r, y0, y1) => (u, v) => { const th = u * TAU, y = y0 + (y1 - y0) * v; return [r * Math.cos(th), y, r * Math.sin(th)]; };
  const sideHole = (y0, y1) => (u, v) => hubHole(u * TAU, y0 + (y1 - y0) * v);
  put('hull', paramSurface(192, 14, side(hub.R, 2.6, hub.H), sideHole(2.6, hub.H)));
  put('hull', paramSurface(192, 14, side(hub.R, -hub.H, -2.6), sideHole(-hub.H, -2.6)));
  put('foil', paramSurface(192, 22, side(hub.R, -2.6, 2.6), sideHole(-2.6, 2.6)));
  put('inside', paramSurface(192, 44, side(hub.R - hub.t, -(hub.H - hub.t), hub.H - hub.t), sideHole(-(hub.H - hub.t), hub.H - hub.t)));
  const cap = (y, r0, r1) => (u, v) => { const th = u * TAU, r = r0 + (r1 - r0) * v; return [r * Math.cos(th), y, r * Math.sin(th)]; };
  for (const s of [1, -1]) {
    put('hull', paramSurface(64, 6, cap(s * hub.H, hub.capRho, hub.R)));
    put('inside', paramSurface(64, 6, cap(s * (hub.H - hub.t), hub.capRho, hub.R - hub.t)));
    // atraque: collar y luces
    const A = W(0, s * (hub.H - 0.3), 0), B = W(0, s * (hub.H + 1.4), 0), Ain = W(0, s * (hub.H - hub.t - 0.06), 0);
    put('dark', new THREE.CylinderGeometry(hub.capRho + 0.25, hub.capRho + 0.25, 1.7, 36, 1, true), between(A, B));
    put('inside', new THREE.CylinderGeometry(hub.capRho + 0.02, hub.capRho + 0.02, hub.H + 1.4 - (hub.H - hub.t - 0.06), 36, 1, true), between(Ain, B));
    put('glow', new THREE.TorusGeometry(hub.capRho + 0.12, 0.07, 6, 28), L(0, s * (hub.H + 1.45), 0, Math.PI / 2), '#5cff9a');
    // radiadores en el borde de la tapa
    for (let k = 0; k < 4; k++) put('dark', new THREE.BoxGeometry(0.15, 1.6, 3.2), L(Math.cos(k * TAU / 4 + 1.2) * (hub.R - 1.2), s * (hub.H + 0.8), Math.sin(k * TAU / 4 + 1.2) * (hub.R - 1.2), 0, -(k * TAU / 4 + 1.2), 0));
  }
  // bandas y luces de navegación del núcleo
  for (const y of [2.6, -2.6]) put('dark', new THREE.TorusGeometry(hub.R + 0.03, 0.18, 6, 64), L(0, y, 0, Math.PI / 2));
  for (let k = 0; k < 8; k++) { const th = k / 8 * TAU + 0.2; put('glow', new THREE.SphereGeometry(0.18, 8, 6), L(Math.cos(th) * (hub.R + 0.2), hub.H - 0.4, Math.sin(th) * (hub.R + 0.2)), k % 2 ? '#ff4d4d' : '#5cff9a'); }
  // interior del núcleo: anillos de luz, consolas con pantalla y el reactor
  for (const y of [hub.H - hub.t - 0.15, -(hub.H - hub.t - 0.15)]) put('glow', new THREE.TorusGeometry(hub.R - hub.t - 1.2, 0.08, 6, 64), L(0, y, 0, Math.PI / 2), '#cfefff');
  for (const c of p.consoles) {
    const th = c.a, rr = hub.R - hub.t - 0.45;
    const m = L(Math.cos(th) * rr, -1.2, Math.sin(th) * rr, 0, -th + Math.PI / 2, 0);
    put('dark', new THREE.BoxGeometry(2.6, 2.2, 0.9), m);
    put('glow', new THREE.BoxGeometry(2.1, 1.2, 0.05), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.25, -0.47)), '#3fd7ff');
    for (let i = 0; i < 5; i++) put('glow', new THREE.BoxGeometry(0.22, 0.12, 0.05), m.clone().multiply(new THREE.Matrix4().makeTranslation(-0.8 + i * 0.4, -0.75, -0.47)), ['#ff6d4a', '#7be08a', '#ffe066'][i % 3]);
  }
  put('glow', new THREE.SphereGeometry(1.25, 24, 16), frame, '#59e4ff');
  put('dark', new THREE.SphereGeometry(1.6, 24, 16, 0, TAU, 0.9, 1.35), frame);   // carcasa del reactor (franja central abierta)
  for (const r of [0, Math.PI / 2]) put('dark', new THREE.TorusGeometry(2.1, 0.14, 8, 40), L(0, 0, 0, Math.PI / 2, r, 0));
  // ---- marcos curvos alrededor de cada agujero (por fuera y por dentro): pegados a la pared, tapan el borde ----
  // pos(du, dv): punto de la pared desplazado du metros a lo largo y dv metros a lo ancho desde el centro del agujero
  const holeFrame = (pos, rho) => put('dark', paramSurface(56, 3, (u, v) => {
    const al = u * TAU, rr = rho - 0.06 + 0.5 * v;
    return pos(rr * Math.cos(al), rr * Math.sin(al));
  }));
  for (const a of p.spokeAng) for (const rs of [hub.R + 0.025, hub.R - hub.t - 0.025]) {
    holeFrame((du, dv) => { const th = a + du / hub.R; return [rs * Math.cos(th), dv, rs * Math.sin(th)]; }, p.spokeR);
  }
  const ringFrame = (phi0, psi0, rho) => { for (const rs of [ring.r + 0.025, ring.r - ring.t - 0.025]) holeFrame((du, dv) => {
    const psi = psi0 + dv / rm, phi = phi0 + du / (ring.R + rm * Math.cos(psi)), rr = ring.R + rs * Math.cos(psi);
    return [rr * Math.cos(phi), rs * Math.sin(psi), rr * Math.sin(phi)];
  }, rho); };
  for (const a of p.spokeAng) ringFrame(a, Math.PI, p.spokeR);
  for (const a of p.lockAng) ringFrame(a, 0, p.lockRho);
  // ---- mástiles y alas solares ----
  for (const s of p.solar) {
    if (s.side === 1) put('dark', new THREE.CylinderGeometry(0.4, 0.4, 12, 10), between(W(5, s.sgn * hub.H, 0), W(5, s.sgn * (hub.H + 12), 0)));
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...p.ax), new THREE.Vector3(...p.ay), new THREE.Vector3(...p.az)).setPosition(...s.c);
    put('solar', new THREE.BoxGeometry(5.2, 0.16, 16), m);
    // rejilla de las células (marcos finos claros) para que no se vea un bloque liso
    for (let z = -7.2; z <= 7.21; z += 1.8) put('dark', new THREE.BoxGeometry(5.1, 0.18, 0.07), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.005, z)));
    for (const x of [-1.3, 0, 1.3]) put('dark', new THREE.BoxGeometry(0.07, 0.18, 15.8), m.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0.005, 0)));
    put('dark', new THREE.BoxGeometry(5.4, 0.22, 0.25), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 8)));
    put('dark', new THREE.BoxGeometry(0.25, 0.22, 16), m.clone().multiply(new THREE.Matrix4().makeTranslation(2.65, 0, 0)));
    put('dark', new THREE.BoxGeometry(0.25, 0.22, 16), m.clone().multiply(new THREE.Matrix4().makeTranslation(-2.65, 0, 0)));
  }
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list), M[k]);
    mesh.castShadow = k === 'hull' || k === 'foil' || k === 'dark' || k === 'solar';
    mesh.receiveShadow = k !== 'glow' && k !== 'inside';   // dentro no hay sombra del sol: se vería todo negro
    mesh.userData.own = true;
    mapGroup.add(mesh);
  }
}

// ---------- Chatarrería orbital: piezas dibujadas en código ----------
// Todo el mapa se une en 3 mallas (metal, metal oscuro y luces) con el color en los vértices: pocas llamadas de dibujo.
let scrapMats = null;
function scrapMaterials() {
  if (scrapMats) return scrapMats;
  scrapMats = {
    // chapa con juntas de panel, remaches y desgaste (relieve triplanar): nada de color liso
    metal: applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.45, envMapIntensity: 1.25, side: THREE.DoubleSide }),
      { ch: 'g', scale: 0.9, bump: 1.3, cavity: 0.5, wear: 0.35 }),
    dark: applyDetail(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.7, envMapIntensity: 0.9 }),
      { ch: 'g', scale: 1.4, bump: 1.2, cavity: 0.45, wear: 0.3 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  return scrapMats;
}
function buildScrapField() {
  const lists = { metal: [], dark: [], glow: [] };
  const M4 = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
  const V = a => new THREE.Vector3(...a);
  const add = (mat, geo, color, m) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(m);
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    lists[mat].push(g);
  };
  // base: el eje Y local apunta a dir, con giro "roll" alrededor de él
  const basis = (center, dir, roll = 0) => {
    const y = V(dir).normalize();
    const x = new THREE.Vector3().crossVectors(Math.abs(y.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0), y).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    const m = new THREE.Matrix4().makeBasis(x, y, z);
    m.multiply(new THREE.Matrix4().makeRotationY(roll));
    m.setPosition(V(center));
    return m;
  };
  const local = (base, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) =>
    base.clone().multiply(M4.compose(V(pos), tmpQ.setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scl)));
  const glowCol = c => new THREE.Color(c).multiplyScalar(1.25);
  const HULL = ['#8a919c', '#7d8590', '#9aa0a8'], RUST = '#9c5530', DARK = '#3a3f48', WARN = '#d9a23a';

  for (const p of map.pieces || []) {
    const rnd = mulberry32(p.seed || (p.c[0] * 1000 + p.c[1] * 10) | 0);
    if (p.type === 'station') {
      buildStation(p);
    } else if (p.type === 'hull' && PROPS.casco_nave) {
      placeProp('casco_nave', V(p.c), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(p.dir).normalize()), p.h * 2, p.L, p.h * 2, true);
    } else if (p.type === 'containers' && PROPS.contenedor) {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(p.dir).normalize());
      for (const bx of p.boxes) placeProp('contenedor', V(bx.p), q, 2.6, 6.4, 2.6, true);
    } else if (p.type === 'tank' && PROPS.tanque) {
      placeProp('tanque', V(p.c), null, p.r * 2, p.r * 2, p.r * 2);
    } else if (p.type === 'hull') {
      const b = basis(p.c, p.dir, p.roll), body = p.L - p.h;
      // casco cilíndrico (abierto por la popa: está partido), proa redondeada y costillas
      add('metal', new THREE.CylinderGeometry(p.h, p.h, body, 24, 1, true), HULL[Math.floor(rnd() * 3)], local(b, [0, -p.h / 2, 0]));
      add('metal', new THREE.SphereGeometry(p.h, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), HULL[1], local(b, [0, body / 2 - p.h / 2, 0], [0, 0, 0], [1, 1.4, 1]));
      for (let t = -body / 2 + 1.5; t < body / 2 - 1; t += 3.2) add('dark', new THREE.TorusGeometry(p.h * 1.01, 0.22, 6, 24), DARK, local(b, [0, t - p.h / 2, 0], [Math.PI / 2, 0, 0]));
      // banda de óxido, franja de aviso y ventanas encendidas a un lado
      add('dark', new THREE.CylinderGeometry(p.h * 1.015, p.h * 1.015, body * 0.22, 24, 1, true), RUST, local(b, [0, -body * 0.18, 0]));
      add('glow', new THREE.BoxGeometry(0.3, body * 0.55, 0.12), glowCol(WARN), local(b, [p.h * 0.995, 0, 0]));
      for (let t = -body / 2 + 2; t < body / 2 - 2; t += 2.2) if (rnd() < 0.75) add('glow', new THREE.BoxGeometry(0.6, 0.9, 0.2), glowCol(rnd() < 0.8 ? '#ffd27a' : '#7fe8ff'), local(b, [0, t - p.h / 2, p.h * 0.99]));
      // popa rota: chapas dobladas hacia fuera
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + rnd();
        add('dark', new THREE.BoxGeometry(1.6 + rnd() * 1.4, 2 + rnd() * 2, 0.2), DARK, local(b, [Math.cos(a) * p.h, -body / 2 - p.h / 2 - 0.6, Math.sin(a) * p.h], [0.5 + rnd() * 0.4, -a + Math.PI / 2, 0]));
      }
    } else if (p.type === 'containers') {
      const COLS = ['#a8432c', '#2f62a8', '#c8932f', '#3b7d4a', '#7d838e'];
      for (const bx of p.boxes) {
        const b = basis(bx.p, p.dir);
        const col = COLS[bx.color];
        add('metal', new THREE.BoxGeometry(2.6, 6.4, 2.6), col, b);
        // ondulado de la chapa y puertas
        for (let t = -2.6; t <= 2.6; t += 1.3) add('dark', new THREE.BoxGeometry(2.7, 0.18, 2.7), new THREE.Color(col).multiplyScalar(0.6), local(b, [0, t, 0]));
        add('dark', new THREE.BoxGeometry(2.4, 0.15, 2.4), DARK, local(b, [0, 3.25, 0]));
        add('glow', new THREE.BoxGeometry(0.25, 0.25, 0.1), glowCol('#ff4d4d'), local(b, [0.9, 3.3, 1.0]));
      }
    } else if (p.type === 'truss') {
      const b = basis(p.c, p.dir, p.roll), w = 0.8, YEL = '#c9a23a';
      for (const [x, z] of [[w, w], [-w, w], [w, -w], [-w, -w]]) add('dark', new THREE.CylinderGeometry(0.14, 0.14, p.L, 6), YEL, local(b, [x, 0, z]));
      // diagonales en zigzag en las cuatro caras
      const seg = 2, n = Math.floor(p.L / seg), diag = Math.hypot(seg, w * 2), ang = Math.atan2(w * 2, seg);
      for (let i = 0; i < n; i++) {
        const t = -p.L / 2 + seg * (i + 0.5), s = i % 2 ? 1 : -1;
        add('dark', new THREE.CylinderGeometry(0.09, 0.09, diag, 5), YEL, local(b, [0, t, w], [0, 0, ang * s]));
        add('dark', new THREE.CylinderGeometry(0.09, 0.09, diag, 5), YEL, local(b, [0, t, -w], [0, 0, -ang * s]));
        add('dark', new THREE.CylinderGeometry(0.09, 0.09, diag, 5), YEL, local(b, [w, t, 0], [ang * s, 0, 0]));
        add('dark', new THREE.CylinderGeometry(0.09, 0.09, diag, 5), YEL, local(b, [-w, t, 0], [-ang * s, 0, 0]));
      }
      add('glow', new THREE.SphereGeometry(0.22, 8, 6), glowCol('#ff6d4a'), local(b, [w, p.L / 2, w]));
    } else if (p.type === 'tank') {
      const b = basis(p.c, p.dir);
      add('metal', new THREE.SphereGeometry(p.r * 0.97, 24, 16), '#d6d0c2', b);
      add('dark', new THREE.TorusGeometry(p.r * 0.99, Math.max(0.2, p.r * 0.08), 8, 32), '#d9772f', local(b, [0, 0, 0], [Math.PI / 2, 0, 0]));
      add('dark', new THREE.CylinderGeometry(p.r * 0.3, p.r * 0.35, p.r * 0.5, 12), DARK, local(b, [0, p.r * 0.95, 0]));
      add('glow', new THREE.BoxGeometry(p.r * 0.35, 0.18, 0.18), glowCol('#7fe8ff'), local(b, [0, p.r * 0.2, p.r * 0.97]));
    }
  }
  const mats = scrapMaterials();
  for (const [k, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list), mats[k]);
    mesh.castShadow = k !== 'glow'; mesh.receiveShadow = k !== 'glow';
    mesh.userData.own = true;   // geometría propia de este mapa: se libera al cambiar de mapa
    mapGroup.add(mesh);
  }
}

function buildArena() {
  spaceEnv = game.scene.environment = spaceEnvironment();
  buildField();

  // polvo de hielo flotando
  const N = 1400, dust = new Float32Array(N * 3), r = mulberry32(99);
  for (let i = 0; i < N; i++) { const p = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).multiplyScalar(map.radius); dust.set([p.x, p.y, p.z], i * 3); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  // motas redondas y suaves (antes eran puntos cuadrados que de cerca se veían como cuadrados)
  const dotC = document.createElement('canvas'); dotC.width = dotC.height = 32;
  { const c = dotC.getContext('2d'), g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); }
  dustPts = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#cfeeff', size: 0.25, map: new THREE.CanvasTexture(dotC), transparent: true, opacity: 0.7, depthWrite: false }));
  game.scene.add(dustPts);
  game.update(dt => { dustPts.rotation.y += dt * 0.004; dustPts.rotation.x += dt * 0.002; }, 50);

  // planeta gigante con anillo y una luna, al fondo
  // gigante gaseoso con bandas, iluminado por el sol, y halo de atmósfera
  const SUN_DIR = 'vec3(0.645, 0.616, 0.452)';
  const planetMat = new THREE.ShaderMaterial({
    fog: false,
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vN; varying vec3 vP;
      void main(){
        float lat = vP.y / 330.0;
        float b = sin(lat * 22.0 + sin(vP.x * 0.02) * 1.4) * 0.5 + 0.5;
        float b2 = sin(lat * 57.0 + sin(vP.z * 0.03) * 2.0) * 0.5 + 0.5;
        vec3 col = mix(vec3(0.33, 0.38, 0.85), vec3(0.62, 0.70, 1.0), b);
        col = mix(col, vec3(0.86, 0.80, 1.0), b2 * 0.3);
        float l = max(dot(normalize(vN), normalize(${SUN_DIR})), 0.0);
        col *= 0.12 + 0.68 * smoothstep(0.0, 0.8, l);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(330, 96, 64), planetMat);
  bgDefault = new THREE.Group(); bgDefault.name = 'fondo'; game.scene.add(bgDefault);   // el planeta y las lunas de siempre (los planetas tienen su propio cielo)
  planet.position.set(-760, 260, -1100); bgDefault.add(planet);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(352, 64, 48), new THREE.ShaderMaterial({
    fog: false, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); float l = 0.35 + 0.65 * max(dot(-vN, normalize(${SUN_DIR})), 0.0);
        gl_FragColor = vec4(vec3(0.45, 0.65, 1.0) * f * l * 1.6, f); }`,
  }));
  atmo.position.copy(planet.position); bgDefault.add(atmo);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#c7d4ff', transparent: true, opacity: 0.35, side: THREE.DoubleSide, fog: false, depthWrite: false });
  const ringM = new THREE.Mesh(new THREE.RingGeometry(430, 640, 96), ringMat);
  ringM.position.copy(planet.position); ringM.rotation.set(1.25, 0.3, 0.2); bgDefault.add(ringM);
  // segundo planeta (helado, con casquetes) y luna con cráteres
  const SUNV = new THREE.Vector3(0.645, 0.616, 0.452).normalize();
  const icy = rockyPlanet(150, ['#1f3f7a', '#6f9bd6', '#f4f9ff'], SUNV, '#a9e2ff');
  icy.position.set(1150, 480, -650); bgDefault.add(icy);
  const moon = rockyPlanet(60, ['#5a5f70', '#a3a8b8', '#e8ecf4'], SUNV, '#c8d2ff');
  moon.position.set(820, -140, -900); bgDefault.add(moon);
  applyBackdrop();
  buildHazardVisuals();
  // cielo: nebulosas, galaxia, estrellas, sol y meteoritos
  const space = buildSpace(game, SUNV);
  game.lateUpdate((dt, t) => space.update(dt, game.camera, t, settings.lite), 21);

  // límite del mapa: campo de fuerza hexagonal que solo brilla cerca de donde estás
  boundary = new THREE.Mesh(new THREE.SphereGeometry(map.radius, 96, 64), new THREE.ShaderMaterial({
    uniforms: { uPlayer: { value: new THREE.Vector3() }, uOn: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(position);
      gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uPlayer; uniform float uOn; uniform float uTime; varying vec3 vW; varying vec3 vN;
      float hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.0) * 0.5; p = abs(fract(p) - 0.5); return abs(max(p.x * 1.5 + p.y, p.y * 2.0) - 1.0); }
      void main(){
        float d = distance(vW, uPlayer);
        float near = smoothstep(45.0, 2.0, d);          // muy visible cerca
        vec2 uv = vec2(atan(vN.z, vN.x) * 30.0, asin(clamp(vN.y, -1.0, 1.0)) * 30.0);
        float lines = smoothstep(0.08, 0.0, hex(uv));
        float pulse = 0.5 + 0.5 * sin(uTime * 3.0 - d * 0.5);
        float a = (lines * (0.025 + 0.975 * near) + 0.006 + 0.12 * near) * uOn;   // la cúpula se intuye de lejos y brilla al acercarte
        if (a < 0.005) discard;
        gl_FragColor = vec4(vec3(0.43, 0.95, 1.0) * (1.2 + pulse * near), a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  boundary.frustumCulled = false;
  game.scene.add(boundary);
}

// ============================================================ personajes
// piezas compartidas por todos los avatares (una geometría y un material para todos)
let _flameGeo = null, _flameMat = null;
function flameGeo() { if (!_flameGeo) { _flameGeo = new THREE.ConeGeometry(0.1, 0.7, 10); _flameGeo.translate(0, 0.35, 0); } return _flameGeo; }
function flameMat() { return _flameMat || (_flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#8ff6ff').multiplyScalar(1.2), transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false })); }
function makeAvatar(species, color, name = null, accessory = 'none') {
  const root = new THREE.Group();
  const ch = buildCharacter(species, color, ACC_OK.includes(accessory) ? accessory : 'none');
  ch.object.position.y = -0.85; ch.object.rotation.y = Math.PI;   // centro del cuerpo en el origen, mirando a -Z
  root.add(ch.object);
  const helmet = ch.head;
  // llamas de los propulsores de la mochila (el personaje mira a -Z: la espalda queda en +Z)
  const flames = [];
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(flameGeo(), flameMat());
    fl.position.set(0.14 * s, 0.36, -0.31); fl.rotation.x = Math.PI; ch.body.add(fl); flames.push(fl);   // en la mochila: se inclinan con el cuerpo
  }
  // bláster en la mano derecha: va dentro del brazo, así se mueve con él (el brazo apunta al frente, ver animateAvatar)
  // la empuñadura va en el guante (fin del brazo); el cañón sigue la dirección del brazo y la parte de arriba mira arriba
  const blaster = buildBlaster(color);
  const gun = blaster.object; gun.position.set(0, -0.47, 0.03); gun.rotation.set(-Math.PI / 2, 0, Math.PI); ch.arms[0].add(gun);
  const muzzle = blaster.muzzle;
  let tag = null, marker = null;
  if (name) {
    tag = nameTag(name, color); root.add(tag);
    marker = new THREE.Sprite(markerMat()); marker.material.sizeAttenuation = false;
    marker.scale.set(0.026, 0.022, 1); marker.position.y = 2.15; marker.renderOrder = 31;
    root.add(marker);
  }
  // escudo de reaparición: burbuja con borde brillante (visible mientras no te pueden dañar)
  const shield = new THREE.Mesh(shieldGeo || (shieldGeo = new THREE.SphereGeometry(1.45, 24, 16)), shieldMat());
  shield.visible = false; shield.renderOrder = 5; root.add(shield);
  game.scene.add(root);
  return { root, ch, flames, muzzle, helmet, tag, marker, shield, shieldUntil: 0, gun };
}

let _shieldMat = null, shieldGeo = null;
function shieldMat() {
  if (_shieldMat) return _shieldMat;
  _shieldMat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 1 }, uT: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uA; uniform float uT; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.5); float bands = 0.5 + 0.5 * sin(vN.y * 18.0 + uT * 6.0);
        gl_FragColor = vec4(vec3(0.45, 0.95, 1.0) * (1.6 + bands * 0.6), (f * 0.9 + 0.05 + bands * f * 0.3) * uA); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  return _shieldMat;
}
function updateShield(av, now) {
  const left = av.shieldUntil - now;
  av.shield.visible = left > 0 && av.root.visible;
  if (av.shield.visible) { av.shield.material.uniforms.uT.value = game.time; av.shield.scale.setScalar(1 + Math.sin(game.time * 8) * 0.02); }
}

// triángulo rojo que marca a cada rival (tamaño constante en pantalla)
let _markerMat = null;
let _allyMarkerMat = null;
function allyMarkerMat() {
  if (_allyMarkerMat) return _allyMarkerMat;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  c.beginPath(); c.moveTo(32, 5); c.lineTo(58, 32); c.lineTo(32, 59); c.lineTo(6, 32); c.closePath();
  c.lineJoin = 'round'; c.lineWidth = 8; c.strokeStyle = '#06200f'; c.stroke(); c.fillStyle = '#5dff8f'; c.fill();
  c.beginPath(); c.arc(32, 32, 7, 0, Math.PI * 2); c.fillStyle = '#06200f'; c.fill();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  return (_allyMarkerMat = new THREE.SpriteMaterial({ map: tex, depthTest: false, toneMapped: false, sizeAttenuation: false }));
}
function markerMat() {
  if (_markerMat) return _markerMat;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 56;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  _markerMat = new THREE.SpriteMaterial({ map: tex, depthTest: false, toneMapped: false, sizeAttenuation: false });
  _markerMat.userData.paint = color => {
    const c = cv.getContext('2d'); c.clearRect(0, 0, 64, 56);
    c.beginPath(); c.moveTo(6, 6); c.lineTo(58, 6); c.lineTo(32, 50); c.closePath();
    c.lineJoin = 'round'; c.lineWidth = 8; c.strokeStyle = '#1a0b10'; c.stroke();
    c.fillStyle = color; c.fill(); tex.needsUpdate = true;
  };
  _markerMat.userData.paint(enemyColor());
  return _markerMat;
}

// tamaño de los nombres (ajuste): todos los carteles se reescalan al cambiarlo
const NAME_TAGS = new Set();
function sizeTag(s) { const k = settings.nameSize; s.scale.set(3.2 * k, 0.8 * k, 1); }
function resizeNameTags() { for (const s of NAME_TAGS) { if (!s.parent) { NAME_TAGS.delete(s); continue; } sizeTag(s); } }
// nombre que ven los demás: el tuyo, o «Piloto 1234» en modo anónimo (siempre el mismo número en este navegador)
function publicName() {
  if (!settings.anon) return me.name;
  let n = localGet('gc-anon'); if (!n) { n = String(1000 + Math.floor(Math.random() * 9000)); localSet('gc-anon', n); }
  return `Piloto ${n}`;
}
function nameTag(text, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const c = cv.getContext('2d');
  c.font = '400 40px Lilita, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 9; c.strokeStyle = '#0a0f2e'; c.strokeText(text, 128, 34);
  c.fillStyle = color; c.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, toneMapped: false }));
  s.renderOrder = 30; s.position.y = 1.55;
  sizeTag(s); NAME_TAGS.add(s);
  return s;
}

const _invQ = new THREE.Quaternion(), _vLocal = new THREE.Vector3();
// x: { vel (mundo), sprint, grab, reload } — lo que hace el jugador, para que el cuerpo lo exprese
function animateAvatar(av, dt, thrust, alive, x = {}) {
  const now = performance.now();
  let vel = null;
  if (x.vel) {   // velocidad en el espacio del personaje (+Z delante, +X su izquierda, +Y arriba)
    _invQ.copy(av.root.quaternion).invert();
    _vLocal.copy(x.vel).applyQuaternion(_invQ);
    vel = { x: -_vLocal.x, y: _vLocal.y, z: -_vLocal.z };
  }
  av.ch.animate(dt, {
    mode: alive ? 'air' : 'dead', aim: alive && !av.noAim, vel, thrust, vy: thrust > 0.5 ? 0.3 : 0,
    sprint: !!x.sprint, grab: !!x.grab, reload: !!x.reload,
    fireAgo: av.fireT ? (now - av.fireT) / 1000 : undefined,
    hitAgo: av.hitT ? (now - av.hitT) / 1000 : undefined,
  });
  if (av.gun && av.gun.userData.tpl) animateAlien(av.gun.userData.tpl, game.time, av.fireT ? (now - av.fireT) / 1000 : 9);
  const t = game.time;
  paintGun(av, av.skin); tickGalaxy(av);
  const fm = trailMat(av.trail || 'none');
  trailSparks(av, av.trail, !!x.sprint, thrust);
  for (const f of av.flames) {
    if (f.material !== fm) f.material = fm;
    const k = thrust > 0.5 ? (x.sprint ? 1.35 : 1) : 0.15;
    f.scale.set(1, k * (0.85 + Math.sin(t * 40 + f.id) * 0.15), 1);
    f.visible = alive;
  }
  // destello rojo al recibir un impacto (se apaga solo)
  if (av.flashMats) {
    const f = Math.max(0, 1 - (now - av.hitT) / 160);
    for (const m of av.flashMats) m.emissiveIntensity = f * 1.4;
    if (f <= 0) { for (const m of av.flashMats) m.emissive.setRGB(0, 0, 0); av.flashMats = null; }
  }
}
// impacto: el cuerpo da un respingo y se enciende en rojo un instante. Cada avatar pasa a tener sus propios materiales
// la primera vez (copias que conservan el relieve), para no teñir de rojo a todos los personajes a la vez.
function hitAvatar(av) {
  if (!av) return;
  av.hitT = performance.now();
  if (!av.ownMats) {
    av.ch.object.traverse(m => { if (m.isMesh && !m.userData.gunPart && m.material && m.material.emissive) m.material = cloneCharMat(m.material); });
    av.ownMats = true;
  }
  const mats = [];
  av.ch.object.traverse(m => { if (m.isMesh && !m.userData.gunPart && m.material && m.material.emissive) { m.material.emissive.set('#ff3b3b'); mats.push(m.material); } });
  av.flashMats = mats;
}
function disposeAvatar(av) { game.scene.remove(av.root); }

// ============================================================ estado
const me = {
  id: null, name: '', species: 'cat', color: COLORS[0],
  pos: new THREE.Vector3(0, 0, 60), vel: new THREE.Vector3(), quat: new THREE.Quaternion(),
  fuel: 1, lastThrust: 0, alive: false, hp: MAX_HP, ammo: BLASTER.ammo, reloadUntil: 0, lastFire: 0,
  loadout: { weapon: 'blaster', ability: 'charge' }, curW: 'blaster', ammoBy: {}, reloadBy: {},
  specialReadyAt: 0, grab: null, avatar: null, thrusting: false, killedBy: null, respawnAt: 0,
};
let ws = null, room = null;
const others = new Map();   // id -> { av, buf, hp, alive, thrust, grab, info }
const shots = new Map();    // id -> { mesh, kind, d, speed, born, stuck, to }
let previewAv = null;
let curTab = 'play', passView = null, lvlView = null;   // pestaña del menú y recompensa que se mira en el pase

// ============================================================ red
let leaving = false;
// conexión con la sala por PeerJS (net.js): quien crea la sala hace de servidor en su navegador
function connect() {
  const clean = v => v.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (joinHow === 'watch') { const code = clean($('roomIn').value); $('joinError').textContent = 'Conectando para mirar…'; lastBk = null; useSocket(openSocket({ room: code }), { room: code, mustExist: true, watch: true }); return; }
  const kind = joinHow === 'training' ? { training: true } : playKind === 'public' ? { public: publicMode }
    : joinHow === 'create' ? { create: true, code: clean($('newCodeIn').value) || randomCode() }
    : { room: clean($('roomIn').value) };
  if (kind.create && kind.code.length < 3) { $('joinError').textContent = 'El código de la sala tiene que tener entre 3 y 6 letras o números.'; return; }
  if (!kind.training && !kind.public && !kind.create && !kind.room) { $('joinError').textContent = 'Escribe el código de la sala.'; return; }
  $('joinError').textContent = kind.training ? '' : kind.public ? 'Buscando partida…' : kind.create ? 'Abriendo la sala…' : 'Conectando con la sala…';
  lastBk = null;
  useSocket(openSocket(kind), kind.training ? { training: true } : kind.public ? { public: kind.public } : kind.create ? { create: true, code: kind.code } : { room: kind.room, mustExist: true });
}
// ---------- relevo de anfitrión: cada jugador tiene una clave para que el anfitrión lo reconozca si vuelve ----------
const pilotKey = (() => {
  let k = null; try { k = sessionStorage.getItem('gc-clave'); } catch { /* sin almacenamiento */ }
  if (!k || !/^[a-z0-9]{8,24}$/.test(k)) { k = Array.from({ length: 16 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join(''); try { sessionStorage.setItem('gc-clave', k); } catch { /* nada */ } }
  return k;
})();
let lastBk = null, resuming = null, heardAt = 0;
// latido: cada 2 s se avisa al anfitrión de que sigues aquí; si él lleva 5 s sin mandar nada (cerró la pestaña de golpe), se da por ido
every(() => {   // con el reloj del worker: así el latido sigue aunque la pestaña esté en segundo plano
  if (!ws || ws.readyState !== 1 || !room || room.training || !me.id) return;
  sendMsg({ t: 'hb' });
  if (room.hostId !== me.id && lastBk && performance.now() - heardAt > 5000) ws.close();
}, 2000);   // última copia de la sala que mandó el anfitrión y relevo en marcha
function netNote(text) { $('netNote').hidden = !text; if (text) $('netNoteTxt').textContent = text; }
function useSocket(sock, how) {
  ws = sock;
  ws.onopen = async () => {
    if (!resuming) $('joinError').textContent = '';
    await Promise.race([accountReady, new Promise(r => setTimeout(r, 4000))]);
    if (ws === sock && ws.readyState === 1) ws.send(JSON.stringify({ t: 'join', level: playerLevel(), loadout: me.loadout, name: publicName(), key: pilotKey,
      ...how, species: me.species, color: me.color, accessory: me.accessory, skin: me.skin, trail: me.trail }));
  };
  ws.onmessage = e => { heardAt = performance.now(); onMsg(JSON.parse(e.data)); };
  ws.onnote = text => { if (!resuming) $('joinError').textContent = text; };
  ws.onerror = msg => { if (!resuming) $('joinError').textContent = typeof msg === 'string' ? msg : 'No se pudo conectar con la sala.'; };
  ws.onclose = () => {
    if (ws !== sock) return;
    if (leaving) { leaving = false; resuming = null; netNote(''); return; }
    // se ha ido el anfitrión (o se te ha cortado a ti): se intenta seguir la partida
    if (lastBk && room && !room.training && me.id && roomPeer() && !(resuming && resuming.failed)) { startResume(); return; }
    lostRoom(resuming ? 'No se pudo seguir la partida: el nuevo anfitrión no responde.' : null);
  };
}
function startResume() {
  const b = lastBk, i = b.order.indexOf(pilotKey);
  const first = !resuming;
  resuming = { at: performance.now(), wasHost: room && room.hostId === me.id };
  netNote(first ? 'Se ha perdido la conexión con el anfitrión. Volviendo a la partida…' : 'Se ha vuelto a cortar. Reconectando…');
  const sock = resumeSocket(roomPeer(), b, i < 0 ? 15000 : i * 6000);
  useSocket(sock, { resume: b.code, ...(b.public ? { public: b.settings.mode } : { room: b.code }), ...(me.watch ? { watch: true } : {}) });
  sock.onerror = () => {};
  const old = sock.onclose;
  sock.onclose = () => { if (sock.readyState === 3 && resuming && !resuming.ok) resuming.failed = true; old(); };
}
function lostRoom(msg) {
  resuming = null; netNote('');
  endTut(); syncCaps([]);
  if (me.id) $('joinError').textContent = msg || 'Se ha cortado la conexión con la sala: puede que el anfitrión haya salido.';
  me.id = null; room = null; ws = null; lastBk = null; closeNet(); renderScreens();
}
const sendMsg = o => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));

function onMsg(m) {
  switch (m.t) {
    case 'welcome': me.id = m.id; me.watch = !!m.watch; watchId = null; watchFree = false; document.body.classList.toggle('watching', me.watch); break;
    case 'bk': lastBk = m.b && Array.isArray(m.b.order) ? m.b : lastBk; break;   // copia para el relevo
    case 'xpg': gainXp(m.n, m.why); break;   // "+100 Derribo" (lo decide el servidor)
    case 'xp': onMatchXp(m); break;
    case 'error': $('joinError').textContent = m.msg; $('watchBtn').hidden = !m.full; ws.close(); break;
    case 'room': onRoom(m); break;
    case 'spawn': onSpawn(m); break;
    case 'left': { const o = others.get(m.id); if (o) { disposeAvatar(o.av); others.delete(m.id); } break; }
    case 'snap': onSnap(m); break;
    case 'shot': onShot(m); break;
    case 'gone': onGone(m); break;
    case 'stick': onStick(m); break;
    case 'boom': onBoom(m); break;
    case 'emote': onEmote(m); break;
    case 'qc': onQuickChat(m); break;
    case 'replay': onReplay(m); break;
    case 'wpn': { if (m.id === me.id) { if (isGun()) forceWeapon(m.w); break; } const o = others.get(m.id); if (o) { o.info.weapon = m.w; setGunLook(o.av, m.w); } break; }
    case 'hole': onHole(m); break;
    case 'cap': onCap(m); break;
    case 'mv': onMove(m); break;
    case 'zap': onZap(m); break;
    case 'hit': onHit(m); break;
    case 'kill': onKill(m); break;
    case 'flag': onFlag(m); break;
    case 'hz': onHazard(m); break;
    case 'abil': {
      const av = m.id === me.id ? me.avatar : others.get(m.id)?.av, o = others.get(m.id);
      if (m.k === 'hook') { if (av && m.id !== me.id) { av.hookP = new THREE.Vector3(...m.p); av.hookUntil = performance.now() + m.ms; S.play('push', ...spatial(av.root.position, 80)); } break; }
      if (av) av.shieldUntil = performance.now() + m.ms; if (m.id === me.id) showBanner('Escudo activado', 'Absorbe daño unos segundos'); break;
    }
    case 'mine': onMine(m); break;
    case 'pos': if (me.alive) { me.pos.set(...m.p); me.vel.set(0, 0, 0); lastGoodPos.copy(me.pos); } break;   // el servidor corrige un movimiento imposible
    case 'wave': onWave(m); break;
    case 'push':
      if (me.alive) { me.vel.add(new THREE.Vector3(...m.v)); me.coastUntil = performance.now() + 1200; if (me.grab) releaseGrab(); }
      break;
  }
}

function playerInfo(id) { return room && room.players.find(p => p.id === id); }

function onRoom(m) {
  startsAtLocal = m.startsIn ? performance.now() + m.startsIn : 0;
  // sala privada: el enlace lleva su código (al recargar vuelves a ella) y queda en la casilla
  if (!m.public && !m.training && new URLSearchParams(location.search).get('sala') !== m.code) { history.replaceState(null, '', `?sala=${m.code}`); $('roomIn').value = m.code; }
  const prev = room && room.state;
  // recién entrado como admin con un mapa elegido antes: se le pide al servidor (y se muestra ya, sin volver al otro)
  if (wantedMap && m.adminId === me.id && m.state === 'lobby' && mapChoice(m.settings) !== wantedMap) {
    sendMsg({ t: 'settings', settings: { ...m.settings, map: wantedMap } });
    m.settings = wantedMap === 'random' ? { ...m.settings, randMap: true } : { ...m.settings, map: wantedMap, randMap: false };
  }
  if (m.adminId !== me.id || mapChoice(m.settings) === wantedMap) wantedMap = null;
  room = m;
  if (resuming && !resuming.ok) {   // relevo terminado: ya estás en la sala del nuevo anfitrión
    resuming.ok = true; netNote('');
    const h = m.players.find(p => p.id === m.hostId);
    showBanner('Partida recuperada', m.hostId === me.id ? 'Ahora el anfitrión eres tú' : h ? `Ahora el anfitrión es ${h.name}` : '', true);
    setTimeout(() => { if (resuming && resuming.ok) resuming = null; }, 3000);
  }
  syncCaps(m.state === 'playing' ? m.caps : []);
  syncMap();
  if (m.state === 'lobby' || m.state === 'ended') modeState = m.score && MODES[m.settings.mode]?.team && !MODES[m.settings.mode].coop ? { s: [Math.floor(m.score.red), Math.floor(m.score.blue)] } : null;
  // avatares remotos: crear / actualizar
  for (const p of m.players) {
    if (p.id === me.id) continue;
    let o = others.get(p.id);
    if (o && (o.info.species !== p.species || o.info.color !== p.color || o.info.accessory !== p.accessory)) { disposeAvatar(o.av); others.delete(p.id); o = null; }
    if (!o) {
      const av = makeAvatar(p.species, p.color, p.name, p.accessory); av.root.visible = false; av.root.scale.setScalar(p.sc || 1);
      others.set(p.id, { av, buf: [], hp: MAX_HP, alive: false, thrust: 0, grab: 0, info: p });
    } else o.info = p;
    const oo = others.get(p.id); oo.av.skin = p.skin; oo.av.trail = p.trail;
  }
  for (const [id, o] of others) if (!m.players.some(p => p.id === id)) { disposeAvatar(o.av); others.delete(id); }
  const mine = m.players.find(p => p.id === me.id);
  if (mine && (!me.avatar || me.avatar.species !== mine.species || me.avatar.color !== mine.color || me.avatar.accessory !== mine.accessory)) {
    if (me.avatar) disposeAvatar(me.avatar);
    me.avatar = makeAvatar(mine.species, mine.color, null, mine.accessory); me.avatar.species = mine.species; me.avatar.color = mine.color; me.avatar.accessory = mine.accessory;
    setGunLook(me.avatar, me.curW);
    me.avatar.root.visible = me.alive;
  }
  if (mine && me.avatar) { me.avatar.skin = mine.skin; me.avatar.trail = mine.trail; }
  if (m.state === 'lobby') {
    me.curW = me.loadout.weapon;
    me.alive = false;
    if (me.avatar) me.avatar.root.visible = false;
    for (const o of others.values()) o.av.root.visible = false;
    for (const s of shots.values()) game.scene.remove(s.mesh);
    shots.clear();
    releasePointer();
  }
  if (m.state !== 'playing' || prev !== 'playing') clearMines();
  if (m.state === 'playing' && prev !== 'playing' && m.settings.randMap) setTimeout(() => showBanner('Mapa aleatorio', `Esta vez toca ${MAPS[m.settings.map]?.name || ''}`, true), 2600);
  if (m.state === 'playing' && prev !== 'playing') { resetMatchXp(); matchFlags = 0; $('rXp').hidden = true; showMatchLoader(); }
  if (m.state === 'lobby' && prev !== 'lobby') setTimeout(showLevelUp, 400);
  if (m.state === 'playing' && matchLoading) renderLoaderPlayers();
  if (m.state === 'ended' && prev !== 'ended') {
    releasePointer();
    if (m.results && m.results[0] && m.results[0].id === me.id) S.play('win');
  }
  renderScreens();
}

// el mapa de la sala manda: si el admin elige otro, se reconstruye aquí también
function syncMap() {
  if (!room || !room.settings || !room.settings.map) return;
  lobbyMap = room.settings.map;
  if (room.state !== 'lobby' && room.settings.map !== currentMapId) setMap(room.settings.map);   // en el menú no se reconstruye (no se ve)
}
function onSpawn(m) {
  if (m.id === me.id) {
    me.pos.set(...m.p); me.quat.set(...m.q); me.vel.set(0, 0, 0);
    if (isGun() && m.w && WEAPONS[m.w]) me.curW = m.w;   // carrera de armas: sales con la que te toca
    me.alive = true; me.dmgUntil = 0; me.hp = MAX_HP; me.streak = 0; me.hook = null; me.fuel = 1; me.ammoBy = {}; me.reloadBy = {}; sendMsg({ t: 'wpn', w: me.curW }); me.ammo = WEAPONS[me.curW].ammo; me.reloadUntil = 0; setGunLook(me.avatar, me.curW); me.grab = null; me.killedBy = null; me.killerId = null; me.stunUntil = 0;
    camQuat.copy(me.quat); if (me.avatar) me.avatar.shieldUntil = performance.now() + 1500;
    if (me.avatar) me.avatar.root.visible = true;
    S.play('spawn');
    K.FX.sparkle(game, me.pos, { color: me.color });
  } else {
    const o = others.get(m.id);
    if (o) { o.buf.length = 0; o.buf.push({ t: performance.now(), p: m.p, q: m.q }); o.alive = true; o.av.root.visible = true; o.av.shieldUntil = performance.now() + 1500; if (m.w) o.info.weapon = m.w; setGunLook(o.av, o.info.weapon); K.FX.sparkle(game, new THREE.Vector3(...m.p), { color: o.info.color }); }
  }
  renderScreens();
}

function onSnap(m) {
  const t = performance.now();
  if (m.m !== undefined) { modeState = m.m; updateTeamHud(); }
  if (m.h !== undefined) onHazSnap(m.h);
  if (m.d) for (let i = 0; i < DEBRIS_LIST.length && i * 3 + 2 < m.d.length; i++) DEBRIS_LIST[i].target.set(m.d[i * 3], m.d[i * 3 + 1], m.d[i * 3 + 2]);
  for (const [id, x, y, z, qx, qy, qz, qw, hp, alive, thrust, grab, shield] of m.p) {
    if (id === me.id) { me.hp = hp; me.shield = shield || 0; continue; }
    const o = others.get(id); if (!o) continue;
    o.buf.push({ t, p: [x, y, z], q: [qx, qy, qz, qw] }); if (o.buf.length > 30) o.buf.shift();
    o.hp = hp; o.thrust = thrust; o.grab = grab;
    if (!!alive !== o.alive) { o.alive = !!alive; }
  }
}

// ---------- proyectiles (visuales; el servidor decide los impactos) ----------
const boltGeo = new THREE.CapsuleGeometry(0.09, 1.3, 4, 8); boltGeo.rotateX(Math.PI / 2);
// Bala de plasma: núcleo blanco, halo del color del tirador y una estela que se desvanece hacia atrás
const boltCoreGeo = new THREE.CapsuleGeometry(0.045, 0.9, 4, 8).rotateX(Math.PI / 2);
const boltGlowGeo = new THREE.CapsuleGeometry(0.14, 1.1, 4, 10).rotateX(Math.PI / 2);
const trailGeo = (() => { const g = new THREE.ConeGeometry(0.12, 3.2, 10, 1, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, 1.9); return g; })();
const boltCoreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(3), toneMapped: false });
const glowMats = new Map();
function glowMat(color, op) {
  const k = color + op;
  if (!glowMats.has(k)) glowMats.set(k, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.4), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  return glowMats.get(k);
}
function makeBolt(color, d, w = 'blaster') {
  if (ALIEN_BOLT[w]) { const b = ALIEN_BOLT[w](color); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d); return b; }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(boltCoreGeo, boltCoreMat), new THREE.Mesh(boltGlowGeo, glowMat(color, 0.55)), new THREE.Mesh(trailGeo, glowMat(color, 0.22)));
  // francotirador: rayo largo y fino; escopeta: perdigones pequeños
  if (w === 'sniper') g.scale.set(0.6, 0.6, 3.2); else if (w === 'shotgun') g.scale.setScalar(0.55);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d);
  return g;
}
// ---------- proyectiles de las armas alienígenas ----------
const unitSph = new THREE.SphereGeometry(1, 20, 14), octGeo = new THREE.OctahedronGeometry(1, 0), holeRing = new THREE.TorusGeometry(1, 0.045, 6, 48);
const blackMat = new THREE.MeshBasicMaterial({ color: '#000000', toneMapped: false });
const glowSprites = new Map();
function glowSprite(hex, size) {
  if (!glowSprites.has(hex)) glowSprites.set(hex, new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(hex).multiplyScalar(1.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  const s = new THREE.Sprite(glowSprites.get(hex)); s.scale.setScalar(size); return s;
}
const at3 = (geo, mat, sx, sy, sz, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; };
function makeHole() {   // esfera negra con aros que giran; sirve para el disparo y para el agujero abierto
  const g = new THREE.Group(), rings = [];
  g.add(glowSprite('#6a2cc8', 4.6), at3(unitSph, blackMat, 1, 1, 1));
  for (const [hex, r, rx, ry] of [['#ffd9a0', 1.12, 0, 0], ['#ff9d4d', 1.75, 1.25, 0.2], ['#b46bff', 2.3, 1.1, -0.5]]) { const t = new THREE.Group(); t.rotation.set(rx, ry, 0); const m = at3(holeRing, glowMat(hex, 0.9), r, r, r); t.add(m); g.add(t); rings.push(m); }
  g.userData.rings = rings;
  return g;
}
const ALIEN_BOLT = {
  singularity: () => { const g = makeHole(); g.scale.setScalar(0.42); return g; },
  medusa: () => { const g = new THREE.Group(); g.add(glowSprite('#d63aa8', 0.85), at3(unitSph, glowMat('#ffb0f2', 0.95), 0.2, 0.2, 0.26));
    g.userData.tails = [0, 1, 2].map(i => { const a = i * 2.09, m = at3(boltGlowGeo, glowMat(i ? '#b58cff' : '#7df9ff', 0.6), 0.3, 0.3, 0.7, Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.6); g.add(m); return m; }); return g; },
  prism: color => { const g = new THREE.Group(); g.add(glowSprite('#57e6ff', 0.9), at3(octGeo, boltCoreMat, 0.07, 0.07, 0.6), at3(octGeo, glowMat('#b58cff', 0.5), 0.17, 0.17, 0.85), at3(trailGeo, glowMat(color, 0.25), 1, 1, 1)); return g; },
};
// ---------- cápsulas que flotan por el mapa (el anfitrión dice dónde están y quién las coge) ----------
const capVis = [];
const capIcon = (() => {
  const sh = pts => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }); g.center(); return g; };
  return { hp: sh([[-.18, .55], [.18, .55], [.18, .18], [.55, .18], [.55, -.18], [.18, -.18], [.18, -.55], [-.18, -.55], [-.18, -.18], [-.55, -.18], [-.55, .18], [-.18, .18]]),
    shield: sh([[0, .6], [.5, .42], [.46, -.08], [.28, -.4], [0, -.62], [-.28, -.4], [-.46, -.08], [-.5, .42]]),
    dmg: sh([[.12, .65], [-.38, -.1], [-.04, -.1], [-.14, -.65], [.38, .14], [.04, .14]]) };
})();
function makeCap(k) {
  const g = new THREE.Group(), col = CAPS[k].color;
  const icon = new THREE.Mesh(capIcon[k], new THREE.MeshBasicMaterial({ color: new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.35), toneMapped: false }));
  g.add(glowSprite(col, 3.4), at3(unitSph, glowMat(col, 0.16), 1.05, 1.05, 1.05), at3(holeRing, glowMat(col, 0.8), 1.08, 1.08, 1.08), icon);
  g.userData.icon = icon; g.userData.ring = g.children[2];
  return g;
}
function setCap(i, k, p) {
  const key = p ? `${k}:${p}` : k, c = capVis[i];
  if (c && c.key === key) return;
  if (c && c.mesh) { game.scene.remove(c.mesh); c.mesh.userData.icon.material.dispose(); }
  const mesh = p ? makeCap(k) : null;
  if (mesh) { mesh.position.set(...p); game.scene.add(mesh); }
  capVis[i] = { key, k, mesh };
}
function syncCaps(list = []) {
  for (let i = 0; i < Math.max(list.length, capVis.length); i++) { const [k, ...p] = list[i] || ['']; setCap(i, k, p.length ? p : null); }
}
function onCap(m) {
  const c = capVis[m.i], at = c && c.mesh ? c.mesh.position.clone() : null;
  setCap(m.i, m.k, m.p || null);
  if (!m.by || !at) return;
  burst(at, { count: 14, speed: 6, size: 0.35, life: 0.4, gravity: 0, color: [CAPS[m.k].color, '#ffffff'], up: 0 });
  if (m.by !== me.id) return;
  if (m.k === 'dmg') me.dmgUntil = performance.now() + CAPS.dmg.ms;
  S.play('streak');
  showBanner({ hp: 'Vida recuperada', shield: 'Escudo', dmg: 'Daño doble' }[m.k], { hp: '+100 de vida', shield: `Absorbe ${CAPS.shield.amount} de daño`, dmg: `Durante ${CAPS.dmg.ms / 1000} segundos` }[m.k]);
  if (tut) tut.cap = true;
}
game.update(() => {
  for (const c of capVis) if (c && c.mesh) {
    c.mesh.userData.icon.quaternion.copy(game.camera.quaternion);
    c.mesh.userData.icon.scale.setScalar(1 + Math.sin(game.time * 3) * 0.06);
    c.mesh.userData.ring.rotation.set(Math.PI / 2 + Math.sin(game.time) * 0.3, game.time * 0.9, 0);
  }
}, 43);
// el agujero se abre donde choca: crece, gira y se traga la luz hasta explotar
function onHole(m) {
  const s = shots.get(m.id); if (!s) return;
  s.hole = performance.now(); s.holeMs = m.ms; s.born = s.hole; s.mesh.position.set(...m.at);
  S.play('hole', ...spatial(s.mesh.position, 110));
}
function animHole(s, now) {
  const k = Math.min(1, (now - s.hole) / s.holeMs), grow = Math.min(1, (now - s.hole) / 250);
  s.mesh.scale.setScalar(k > 0.88 ? 1.7 * (1 - (k - 0.88) / 0.12 * 0.85) : 0.42 + 1.28 * grow + Math.sin(now * 0.02) * 0.05);
  const near = s.mesh.position.distanceTo(game.camera.position) < 8;   // pegado a la cámara, el resplandor taparía la vista
  s.mesh.children[0].visible = !near; s.mesh.scale.multiplyScalar(Math.min(1, s.mesh.position.distanceTo(game.camera.position) / 9));
  s.mesh.userData.rings.forEach((r, i) => { r.rotation.z = now * 0.004 * (i % 2 ? -1 : 1.4); r.visible = !near || i === 0; });
  if (Math.random() < 0.5 * partK()) {   // polvo que cae hacia dentro
    const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    inflow.push({ sp: glowSprite(Math.random() < 0.5 ? '#b46bff' : '#ffb56b', 0.45), c: s.mesh.position.clone(), dir, t: 0 });
    const p = inflow[inflow.length - 1]; p.sp.position.copy(p.c).addScaledVector(dir, 8); game.scene.add(p.sp);
  }
}
const inflow = [], arcs = [];
game.update(dt => {
  for (let i = inflow.length - 1; i >= 0; i--) {
    const p = inflow[i]; p.t += dt / 0.55;
    if (p.t >= 1) { game.scene.remove(p.sp); inflow.splice(i, 1); continue; }
    p.sp.position.copy(p.c).addScaledVector(p.dir, 8 * (1 - p.t * p.t)); p.sp.scale.setScalar(0.45 * (1 - p.t * 0.6));
  }
  for (let i = arcs.length - 1; i >= 0; i--) { const a = arcs[i]; a.t -= dt; if (a.t <= 0) { game.scene.remove(a.g); arcs.splice(i, 1); } }
}, 42);
// cambios de rumbo que manda el anfitrión: larvas que persiguen y esquirlas que rebotan
function onMove(m) {
  for (const [id, x, y, z, dx, dy, dz, bounce] of m.s) {
    const s = shots.get(id); if (!s) continue;
    const p = new THREE.Vector3(x, y, z);
    if (bounce) { s.mesh.position.copy(p); burst(p, { count: 7, speed: 6, size: 0.25, life: 0.25, gravity: 0, color: ['#57e6ff', '#b58cff'], up: 0 }); S.play('clink', ...spatial(p, 60)); }
    else s.mesh.position.lerp(p, 0.5);
    s.d.set(dx, dy, dz).normalize(); s.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), s.d);
  }
}
// rayo de la Anguila: zigzag entre los puntos que manda el anfitrión, visible un instante
const arcGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
function onZap(m) {
  const mine = m.by === me.id, av = mine ? me.avatar : others.get(m.by)?.av;
  if (av) av.fireT = performance.now();
  if (!mine) setGunLook(av, m.w);
  const pts = m.pts.map(p => new THREE.Vector3(...p));
  if (mine && me.avatar && me.alive) pts[0] = muzzlePos();
  const g = new THREE.Group(), up = new THREE.Vector3(0, 1, 0);
  const bar = (a, b, r, mat) => { const d = b.clone().sub(a), L = d.length(); if (L < 0.01) return; const c = new THREE.Mesh(arcGeo, mat); c.scale.set(r, L, r); c.position.copy(a).addScaledVector(d, 0.5); c.quaternion.setFromUnitVectors(up, d.divideScalar(L)); c.frustumCulled = false; g.add(c); };
  for (let i = 0; i < pts.length - 1; i++) {
    for (const [r, amp, hex, op] of [[0.02, 0.22, '#e8fdff', 1], [0.055, 0.25, '#39dcff', 0.35], [0.012, 0.5, '#f6ff6b', 0.8]]) {
      const n = Math.max(4, Math.min(16, Math.round(pts[i].distanceTo(pts[i + 1]) / 1.1)));
      let prev = pts[i];
      for (let k = 1; k <= n; k++) { const q = pts[i].clone().lerp(pts[i + 1], k / n); if (k < n) q.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(amp * 2 * Math.min(1, k / 4))); bar(prev, q, r * Math.min(1, 0.3 + k * 0.25), glowMat(hex, op)); prev = q; }
    }
  }
  game.scene.add(g); arcs.push({ g, t: 0.1 });
  burst(pts[pts.length - 1], { count: m.hit ? 7 : 3, speed: 6, size: 0.25, life: 0.22, gravity: 0, color: ['#e8fdff', '#39dcff'], up: 0 });
  if (!mine) S.play('eel', ...spatial(pts[0], 80));
}
// Granada magnética: el modelo de TRELLIS si está cargado (si no, una esfera), con una luz que parpadea
let grenadeModel = null;
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c); })();
const blinkMat = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color('#ff8a3c').multiplyScalar(1.8), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
// estela de la granada: cinta que mira a la cámara, ancha y brillante junto a la granada y fina y transparente al final
const TRAIL_N = 28;
// volumen por distancia y panorámica izquierda/derecha respecto a la cámara
function spatial(pos, range = 120) {
  const p = pos.isVector3 ? pos : new THREE.Vector3(...pos);
  const d = p.distanceTo(game.camera.position);
  const vol = Math.max(0, 1 - d / range) ** 1.4;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(game.camera.quaternion);
  const pan = d > 0.5 ? right.dot(p.clone().sub(game.camera.position).normalize()) * 0.85 : 0;
  // dirección en el espacio de la cámara (x derecha, y arriba, z hacia atrás) para el audio 3D (HRTF)
  const dir = d > 0.5 ? p.clone().sub(game.camera.position).applyQuaternion(game.camera.quaternion.clone().invert()).normalize().toArray() : null;
  return [vol, pan, dir];
}
function removeShotVisual(s) { game.scene.remove(s.mesh); if (s.trail) { game.scene.remove(s.trail.mesh); s.trail.mesh.geometry.dispose(); } }
function makeTrail() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
  const col = new Float32Array(TRAIL_N * 2 * 4);
  for (let i = 0; i < TRAIL_N; i++) { const k = 1 - i / (TRAIL_N - 1); for (const j of [0, 1]) col.set([1.0, 0.42 + 0.3 * k, 0.08 + 0.3 * k, k * k * 0.95], (i * 2 + j) * 4); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const idx = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  mesh.frustumCulled = false;
  return { mesh, pts: [] };
}
function updateTrail(tr, head) {
  tr.pts.unshift(head.clone()); if (tr.pts.length > TRAIL_N) tr.pts.pop();
  const pos = tr.mesh.geometry.attributes.position, cam = game.camera.position, side = new THREE.Vector3(), dir = new THREE.Vector3();
  for (let i = 0; i < TRAIL_N; i++) {
    const p = tr.pts[Math.min(i, tr.pts.length - 1)], q = tr.pts[Math.min(i + 1, tr.pts.length - 1)];
    dir.subVectors(p, q); if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1);
    side.crossVectors(dir, cam.clone().sub(p)).normalize().multiplyScalar(0.22 * (1 - i / TRAIL_N) + 0.02);
    pos.setXYZ(i * 2, p.x + side.x, p.y + side.y, p.z + side.z); pos.setXYZ(i * 2 + 1, p.x - side.x, p.y - side.y, p.z - side.z);
  }
  pos.needsUpdate = true;
}
function makeGrenade() {
  const g = new THREE.Group();
  const body = grenadeModel ? grenadeModel.clone(true) : new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), chargeMat);
  body.scale.setScalar(0.42); g.add(body);
  const blink = new THREE.Sprite(blinkMat); blink.scale.setScalar(0.9); g.add(blink);
  g.userData.blink = blink; g.userData.body = body;
  return g;
}
const chargeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a3c').multiplyScalar(1.7), toneMapped: false });
const lastPellet = {};   // la escopeta manda 8 perdigones: un solo sonido
function onShot(m) {
  const shooter = m.by === me.id ? { color: me.color, skin: me.avatar?.skin } : (others.get(m.by)?.info || { color: '#ffffff' });
  const d = new THREE.Vector3(...m.d), o = new THREE.Vector3(...m.o);
  let mesh;
  if (m.k === 'b') mesh = makeBolt(shotColor(shooter), d, m.w);
  else mesh = makeGrenade();
  mesh.position.copy(o); game.scene.add(mesh);
  const shooterAv = m.by === me.id ? me.avatar : others.get(m.by)?.av;
  if (shooterAv) shooterAv.fireT = performance.now();   // retroceso del brazo
  if (m.by !== me.id && m.k === 'b') setGunLook(others.get(m.by)?.av, m.w);
  shots.set(m.id, { mesh, kind: m.k, by: m.by, d, speed: m.k === 'b' ? (WEAPONS[m.w] || BLASTER).speed : CHARGE.speed, born: performance.now(), stuck: false, to: 0, off: null });
  if (m.by !== me.id) {
    const vol = 1 - Math.min(1, o.distanceTo(me.pos) / 120);
    const multi = m.k === 'b' && (WEAPONS[m.w] || BLASTER).pellets > 1;   // varios proyectiles a la vez: un solo sonido
    if (multi && lastPellet[m.by] && performance.now() - lastPellet[m.by] < 60) return;
    if (m.k === 'b') { lastPellet[m.by] = performance.now(); const [v, ...rest] = spatial(o, 130); S.play(WEAPONS[m.w] ? m.w : 'blaster', v * settings.volShots * 0.8, ...rest); }   // los de los demás, algo más bajos
    else S.play('charge', ...spatial(o, 130));
  }
}
function onGone(m) {
  const s = shots.get(m.id); if (!s) return;
  removeShotVisual(s); shots.delete(m.id);
  const at = new THREE.Vector3(...m.at);
  burst(at, { count: 8, speed: 5, size: 0.3, life: 0.3, gravity: 0, color: m.hit ? '#ff5c7a' : '#cfeeff', up: 0 });
}
function onStick(m) {
  const s = shots.get(m.id); if (!s) return;
  s.stuck = true; s.stuckT = performance.now(); s.mesh.position.set(...m.at); s.to = m.to;
  if (m.to) {
    const holder = m.to === me.id ? me.avatar?.root : others.get(m.to)?.av.root;
    if (holder) s.off = s.mesh.position.clone().sub(holder.position);
  }
  S.play('stick', ...spatial(s.mesh.position, 90));
}
// ---------- explosión: bola de fuego de sprites (blanco → naranja → rojo), humo oscuro y fragmentos ----------
const fireTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.85)'); r.addColorStop(0.6, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  // grumos para que no parezca un círculo perfecto
  for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, d = 18 + Math.random() * 26, rr = 8 + Math.random() * 14;
    const q = g.createRadialGradient(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 0, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rr);
    q.addColorStop(0, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const FIRE_COLS = [new THREE.Color('#ffe39a'), new THREE.Color('#ffa23c'), new THREE.Color('#ff5a1f'), new THREE.Color('#5a140c')];
const puffs = [];
const chipGeo = new THREE.IcosahedronGeometry(0.22, 0);
const chipMat = new THREE.MeshStandardMaterial({ color: '#8fa6d6', roughness: 0.5, metalness: 0.1, flatShading: true, emissive: '#ff7a3c', emissiveIntensity: 0.6 });
// partículas: en calidad baja salen menos chispas y trozos (mismo efecto, más barato)
const partK = () => (settings.particles === 'low' ? 0.4 : 1);
function burst(at, o) { K.FX.burst(game, at, { ...o, count: Math.max(1, Math.round((o.count || 10) * partK())) }); }
function shakeCam(a) { if (settings.shake > 0) K.FX.shake(game, a * settings.shake); }
function fireball(at, r) {
  const rnd = () => Math.random() * 2 - 1, pk = partK();
  for (let i = 0; i < Math.round(16 * pk); i++) {   // fuego (aditivo)
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, rotation: Math.random() * 6.28 }));
    sp.position.copy(at).add(new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(r * 0.15));
    game.scene.add(sp);
    puffs.push({ sp, kind: 'fire', t: 0, life: 0.55 + Math.random() * 0.35, v: new THREE.Vector3(rnd(), rnd(), rnd()).normalize().multiplyScalar(2 + Math.random() * 5), size: r * (0.35 + Math.random() * 0.35) });
  }
  for (let i = 0; i < Math.round(10 * pk); i++) {   // humo (normal, oscuro, más lento)
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, color: '#2a3048', depthWrite: false, transparent: true, opacity: 0, rotation: Math.random() * 6.28 }));
    sp.position.copy(at).add(new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(r * 0.25));
    game.scene.add(sp);
    puffs.push({ sp, kind: 'smoke', t: -0.12, life: 1.6 + Math.random() * 0.6, v: new THREE.Vector3(rnd(), rnd(), rnd()).normalize().multiplyScalar(1 + Math.random() * 2), size: r * (0.5 + Math.random() * 0.4) });
  }
  for (let i = 0; i < Math.round(9 * pk); i++) {    // fragmentos incandescentes
    const m = new THREE.Mesh(chipGeo, chipMat); m.position.copy(at); m.scale.setScalar(0.5 + Math.random());
    game.scene.add(m);
    puffs.push({ sp: m, kind: 'chip', t: 0, life: 1.2, v: new THREE.Vector3(rnd(), rnd(), rnd()).normalize().multiplyScalar(10 + Math.random() * 10), spin: new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(8) });
  }
}
game.update(dt => {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i]; p.t += dt;
    if (p.t < 0) continue;
    const k = Math.min(1, p.t / p.life);
    p.sp.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.max(0, 1 - 1.6 * dt));
    if (p.kind === 'fire') {
      // del blanco al naranja y al rojo oscuro, creciendo y apagándose
      const c = k < 0.25 ? FIRE_COLS[0].clone().lerp(FIRE_COLS[1], k / 0.25) : k < 0.6 ? FIRE_COLS[1].clone().lerp(FIRE_COLS[2], (k - 0.25) / 0.35) : FIRE_COLS[2].clone().lerp(FIRE_COLS[3], (k - 0.6) / 0.4);
      p.sp.material.color.copy(c).multiplyScalar(1.25 * (1 - k * 0.5));
      p.sp.material.opacity = (1 - k) * (1 - k);
      p.sp.scale.setScalar(p.size * (0.35 + 1.1 * Math.sqrt(k)));
    } else if (p.kind === 'smoke') {
      p.sp.material.opacity = Math.sin(Math.PI * k) * 0.55;
      p.sp.scale.setScalar(p.size * (0.6 + 1.2 * k));
      p.sp.material.rotation += dt * 0.3;
    } else {
      p.sp.rotation.x += p.spin.x * dt; p.sp.rotation.y += p.spin.y * dt;
      chipMat.emissiveIntensity = 0.6;
      p.sp.scale.multiplyScalar(k > 0.7 ? 0.96 : 1);
    }
    if (k >= 1) { game.scene.remove(p.sp); if (p.sp.material && p.kind !== 'chip') p.sp.material.dispose(); puffs.splice(i, 1); }
  }
}, 41);

// onda expansiva: esfera de energía que crece y se desvanece, con un destello de luz que ilumina las rocas cercanas
const waves = [];
const waveGeo = new THREE.SphereGeometry(1, 32, 20);
// luces fijas reutilizadas (añadir o quitar luces obliga a recompilar materiales y da tirones)
const boomLights = [0, 1].map(() => { const l = new THREE.PointLight('#ff8a3c', 0, 36, 2); game.scene.add(l); return l; });
let boomLightNext = 0;
function shockwave(at, r, rgb = [1, 0.8, 0.55]) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uA; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 5.0); gl_FragColor = vec4(vec3(${rgb.map(v => v.toFixed(2)).join(', ')}) * 2.5, f * uA * 0.9); }`,
  });
  const m = new THREE.Mesh(waveGeo, mat); m.position.copy(at); m.scale.setScalar(0.5); game.scene.add(m);
  const light = boomLights[boomLightNext++ % boomLights.length]; light.position.copy(at); light.distance = r * 4;
  waves.push({ m, light, t: 0, r });
}
game.update(dt => {
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i]; w.t += dt;
    const k = Math.min(1, w.t / 0.5);
    w.m.scale.setScalar(0.5 + (1 - Math.pow(1 - k, 3)) * w.r * 1.2);
    w.m.material.uniforms.uA.value = 1 - k;
    w.light.intensity = 28 * Math.max(0, 1 - w.t / 0.4);
    if (k >= 1) { game.scene.remove(w.m); w.light.intensity = 0; w.m.material.dispose(); waves.splice(i, 1); }
  }
}, 40);
function onBoom(m) {
  if (mines.has(m.id)) dropMineVisual(m.id);
  for (const [id, s] of shots) if (s.kind === 'c' && s.mesh.position.distanceTo(new THREE.Vector3(...m.at)) < 3) { removeShotVisual(s); shots.delete(id); }
  const at = new THREE.Vector3(...m.at);
  if (m.w === 'singularity') {   // el agujero negro revienta: energía violeta en vez de fuego
    const s = shots.get(m.id); if (s) { removeShotVisual(s); shots.delete(m.id); }
    burst(at, { count: 60, speed: 26, size: 0.4, life: 0.8, gravity: 0, drag: 2.2, shape: 'spark', color: ['#ffffff', '#b46bff', '#ff9d4d'], up: 0 });
    shockwave(at, m.r, [0.72, 0.42, 1]);
    S.play('boom', ...spatial(at, 160));
    const dm = at.distanceTo(me.pos); if (dm < 30) shakeCam(0.55 * (1 - dm / 30));
    return;
  }
  fireball(at, m.r);
  // chispas rápidas que salen disparadas y se frenan
  burst(at, { count: 44, speed: 30, size: 0.28, life: 0.7, gravity: 0, drag: 2.6, shape: 'spark', color: ['#fff6d8', '#ffc46b', '#ff8a3c'], up: 0 });
  shockwave(at, m.r);
  const d = at.distanceTo(me.pos);
  S.play('boom', ...spatial(at, 160));
  if (d < 30) shakeCam(0.6 * (1 - d / 30));
}
function onHit(m) {
  if (m.id === me.id) {
    me.hp = m.hp; me.shield = m.sh || 0; S.play('hurt'); hitAvatar(me.avatar); K.FX.flash(game, '#ff3b5c', { vignette: true, opacity: m.head ? 0.5 : 0.35 });
    shakeCam(0.08);
    showDamageFrom(m.by);
    if (m.by && m.by !== me.id) { lastAttacker = m.by; lastAttackerT = performance.now(); }
  } else {
    const o = others.get(m.id);
    if (o) { o.hp = m.hp; hitAvatar(o.av); }
    if (m.by === me.id && o) {
      S.play(m.head ? 'headshot' : 'hitmark');
      const hm = $('hitmark'); hm.classList.toggle('head', !!m.head); hm.classList.remove('on'); void hm.offsetWidth; hm.classList.add('on');
      if (settings.dmgNumbers) K.FX.text(game, o.av.root.position.clone().add(new THREE.Vector3(0, m.head ? 1.9 : 1.4, 0)), m.head ? `¡Cabeza! ${m.dmg}` : String(m.dmg),
        { color: m.head ? '#ff5c7a' : '#ffb347', size: m.head ? 1.05 : 0.8, life: m.head ? 0.9 : 0.7 });
    }
  }
}
function onKill(m) {
  const killer = m.k === me.id ? { name: 'Tú' } : playerInfo(m.k);
  const victim = m.v === me.id ? { name: 'a ti' } : playerInfo(m.v);
  const li = document.createElement('li');
  li.textContent = killer ? `${killer.name} derriba ${m.v === me.id ? 'a ti' : 'a ' + victim?.name} (${m.w})` : m.w ? `${m.v === me.id ? 'Te derriba' : victim?.name + ' cae por'} ${m.w}` : `${victim?.name} se ha estrellado`;
  if (m.k === me.id || m.v === me.id) li.className = 'mine';
  $('feed').prepend(li); setTimeout(() => li.remove(), 5000);
  while ($('feed').children.length > 5) $('feed').lastChild.remove();
  const victimPos = m.v === me.id ? me.pos.clone() : others.get(m.v)?.av.root.position.clone();
  if (victimPos) { K.FX.poof(game, victimPos, { color: '#dcefff', size: 1.4 }); burst(victimPos, { count: 24, speed: 9, size: 0.5, gravity: 0, color: ['#6ff3ff', '#ffffff'], up: 0 }); }
  if (m.v === me.id) {
    me.alive = false; me.killedBy = killer ? killer.name : null; me.respawnAt = performance.now() + RESPAWN_MS; me.down = !!m.dn;
    me.killerId = m.k && m.k !== me.id ? m.k : null; specCam = null;   // mientras reapareces, ves la partida de quien te ha derribado
    if (me.avatar) me.avatar.root.visible = false;
    if (me.grab) me.grab = null;
    me.streak = 0; me.shield = 0;
    S.play('die');
  } else {
    const o = others.get(m.v); if (o) { o.alive = false; o.av.root.visible = false; }
  }
  if (isGun() && m.v === me.id && m.head && m.k && (playerInfo(me.id)?.gl || 0) > 0) setTimeout(() => showBanner('¡Te bajan de arma!', 'Te han derribado de un tiro a la cabeza'), 300);
  if (m.k === me.id && m.v !== me.id) {   // retos del día
    dailyProgress('kills', 1); if (playerInfo(m.v)?.al) dailyProgress('aliens', 1);
    if (m.head) dailyProgress('heads', 1); if (m.ks) dailyProgress('streak', m.ks, true);
  }
  if (m.as && m.as.includes(me.id)) dailyProgress('assists', 1);
  achKill(m);
  if (m.k === me.id && m.v !== me.id) {
    me.streak = m.ks || 0; me.shield = m.sh || 0;
    S.play('kill');
    // cartel: multiderribo, o racha, o derribo normal; y aviso del potenciador si has subido de nivel
    const multi = { 2: '¡Doble derribo!', 3: '¡Triple derribo!' }[m.mk] || (m.mk >= 4 ? '¡Imparable!' : null);
    const racha = { 3: '¡Racha de 3!', 5: '¡Racha de 5!', 8: '¡Leyenda!' }[m.ks];
    const title = multi || racha || (m.head ? '¡Derribo a la cabeza!' : '¡Derribo!');
    const sub = m.buff ? `Daño +${Math.round((m.buff.dmg - 1) * 100)}%${m.buff.shield ? ` · Escudo +${m.buff.shield}` : ''}` : '';
    showBanner(title, sub, !!(multi || racha || m.buff));
  } else if (m.k && m.ks >= 3 && killer) {
    li.textContent += ` · racha de ${m.ks}`;
  }
  renderScreens();
}

// ============================================================ controles
const keys = new Set();
let fireHeld = false, fireLatch = false;   // fireLatch: con panel táctil, un toque empieza a disparar y otro lo para
const aimToggles = () => settings.aimMode === 'toggle' || settings.touchpad;
// teclas reasignables: bound(acción, código) y held(acción) consultan settings.binds
const bound = (a, code) => !!code && settings.binds[a].includes(code);
const held = a => settings.binds[a].some(c => c && keys.has(c)) || touchHeld.has(a);
const touchHeld = new Set();   // acciones mantenidas con los controles táctiles
const touchMove = { x: 0, y: 0, run: false };   // palanca táctil: dirección y fuerza (0 a 1); run: empujada más allá del borde
let touchMode = false;
let sprintLatch = false, aimLatch = false;   // modo «alternar»: un toque activa, otro desactiva
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  keys.add(e.code);
  const is = a => bound(a, e.code);
  if (is('board')) {   // clasificación: mientras se mantiene la tecla, o un toque la abre y otro la cierra
    e.preventDefault();
    const open = settings.boardMode === 'toggle' ? (e.repeat ? !$('board').hidden : $('board').hidden) : true;
    $('board').hidden = !(open && room && room.state === 'playing'); if (!$('board').hidden) renderBoard();
  }
  if (!e.repeat) {
    if (is('grab') && !(settings.grabMode === 'hold' && me.grab)) toggleGrab();   // «mantener»: te sueltas al soltar la tecla
    if (is('help')) { clearTimeout(legendTimer); $('legend').classList.toggle('folded'); }
    if (is('reload')) reload();
    if (is('charge')) fireCharge();
    if (is('mute')) toggleMute();
    if (is('shoulder')) { settings.shoulder = settings.shoulder === 'right' ? 'left' : 'right'; saveSettings(); }
    if (is('view')) { settings.view = settings.view === 'first' ? 'third' : 'first'; saveSettings(); }
    if (is('sprint') && settings.sprintMode === 'toggle') sprintLatch = !sprintLatch;
    if (is('aim') && aimToggles()) aimLatch = !aimLatch;
    if (is('fire')) tryFire(performance.now());
    if (is('emote')) { toggleChat(false); toggleEmotes(settings.wheelMode === 'hold' ? true : undefined); }
    else if (is('chat')) toggleChat(settings.wheelMode === 'hold' ? true : undefined);
    else if (emoteOpen() && /^(Digit|Numpad)[1-4]$/.test(e.code)) doEmote(EMOTES[+e.code.slice(-1) - 1][0]);
    else if (chatOpen() && /^(Digit|Numpad)[1-6]$/.test(e.code)) doChat(+e.code.slice(-1) - 1);
  }
  if (is('up') && me.grab) { e.preventDefault(); pushOff(); }
  if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code) && room && room.state === 'playing') e.preventDefault();
});
addEventListener('keydown', e => { if (me.watch && room && room.state === 'playing' && e.code === 'Space') { e.preventDefault(); watchFree = !watchFree; } });
addEventListener('keyup', e => {
  keys.delete(e.code);
  if (bound('board', e.code) && settings.boardMode !== 'toggle') $('board').hidden = true;
  if (bound('grab', e.code) && settings.grabMode === 'hold' && me.grab) releaseGrab();
  if (settings.wheelMode === 'hold') { if (bound('emote', e.code)) toggleEmotes(false); if (bound('chat', e.code)) toggleChat(false); }   // ruedas «mantener»: se cierran al soltar
});
addEventListener('blur', () => { keys.clear(); fireHeld = false; fireLatch = false; });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) fireLatch = false; });

const canvas = game.renderer.domElement;
// Si el navegador no deja capturar el ratón (iframes, algunos navegadores), se juega con el ratón libre:
// la cámara gira con el movimiento del ratón sobre la pantalla y se dispara con clic.
let freeLook = false;
document.addEventListener('pointerlockerror', () => { freeLook = true; });
const controlling = () => document.pointerLockElement === canvas || ((freeLook || touchMode) && $('settingsModal').hidden);
// movimiento crudo del ratón (sin aceleración de Windows): evita los saltos falsos de Chrome con el ratón capturado
function lockPointer() {
  const fallback = () => { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { freeLook = true; }); } catch { freeLook = true; } };
  if (!settings.rawInput) { fallback(); return; }
  try { const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(fallback); } catch { fallback(); }
}
canvas.addEventListener('mousedown', e => {
  if (me.watch && room && room.state === 'playing') { watchFree = false; watchId = nextWatch(e.button === 2 ? -1 : 1); return; }   // espectador: siguiente piloto
  if (!room || room.state !== 'playing' || touchMode) return;   // en táctil se dispara con su botón
  if (!controlling()) {
    lockPointer();
    if (!freeLook) return;
  }
  if (e.button === 0) {
    if (settings.touchpad) fireLatch = !fireLatch;   // panel táctil: tocar para empezar o parar la ráfaga
    else fireHeld = true;
    tryFire(performance.now());   // un clic rápido también dispara
  }
  if (e.button === 2) { if (aimToggles()) aimLatch = !aimLatch; else aimHeld = true; }   // clic derecho: apuntar
  if (e.button === 1) e.preventDefault();
});
addEventListener('mouseup', e => { if (e.button === 0) fireHeld = false; if (e.button === 2) aimHeld = false; });
let aimHeld = false;
const isAiming = () => me.alive && (aimToggles() || touchMode ? aimLatch : (aimHeld || held('aim')));
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------- lobby: girar al personaje arrastrando con el ratón (o el dedo) ----------
const spin = { yaw: 0, vel: 0, drag: false, touched: false, x: 0, t: 0 };
const inMenu = () => !$('lobby').hidden && (!room || room.state === 'lobby');
canvas.addEventListener('pointerdown', e => {
  if (!inMenu() || e.button !== 0) return;
  spin.drag = true; spin.touched = true; spin.vel = 0; spin.x = e.clientX; spin.t = performance.now();
  canvas.setPointerCapture(e.pointerId); canvas.classList.add('grabbing');
});
canvas.addEventListener('pointermove', e => {
  if (!spin.drag) return;
  const now = performance.now(), dx = e.clientX - spin.x, d = dx * 0.012;
  spin.yaw += d; spin.vel = d / Math.max(0.008, (now - spin.t) / 1000);
  spin.x = e.clientX; spin.t = now;
});
const endSpin = e => { if (!spin.drag) return; spin.drag = false; canvas.classList.remove('grabbing'); if (performance.now() - spin.t > 80) spin.vel = 0; try { canvas.releasePointerCapture(e.pointerId); } catch { /* ya suelto */ } };
canvas.addEventListener('pointerup', endSpin);
canvas.addEventListener('pointercancel', endSpin);
function nudgeSpin(dir) { spin.touched = true; spin.vel = dir * 4.5; }

// ---------- controles táctiles ----------
// Palanca a la izquierda (moverse), arrastrar a la derecha (mirar) y botones (disparar, apuntar, subir/bajar...).
// Se activan al primer toque de pantalla; con ratón y teclado no aparecen.
{
  const ui = $('touchUI'), base = $('stickBase'), knob = $('stickKnob');
  const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* dedo ya levantado */ } };
  const enable = () => {
    if (touchMode) return;
    touchMode = true; document.body.classList.add('touch');
  };
  addEventListener('touchstart', enable, { passive: true, once: true });
  if (matchMedia('(pointer: coarse)').matches) enable();
  setInterval(() => {
    ui.hidden = !(touchMode && room && room.state === 'playing' && me.alive && $('settingsModal').hidden);
    // el botón de habilidad dice cuál llevas (Carga, Escudo, Gancho o Mina)
    const ab = ABILITIES[me.loadout.ability], name = ab ? ab.name.split(' ')[0] : 'Carga', btn = $('tbAbil');
    if (btn && btn.textContent !== name) { btn.textContent = name; btn.setAttribute('aria-label', `Usar la habilidad: ${ab ? ab.name : 'Carga explosiva'}`); }
  }, 200);
  // móvil a pantalla completa: Android deja pedirla al pulsar para jugar; en iPhone solo se consigue
  // abriendo el juego desde la pantalla de inicio, así que se explica cómo con un aviso que se puede cerrar
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const asApp = () => navigator.standalone || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  const goFull = () => {
    if (!touchMode || isIOS || asApp() || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      .then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => { /* el navegador no deja */ });
  };
  document.addEventListener('click', e => { if (e.target.closest('#playBtn, #trainBtn, #joinCodeBtn, #createBtn')) goFull(); }, true);
  if (isIOS && !asApp() && !localGet('gc-aviso-app')) {
    const tip = document.createElement('p');
    tip.id = 'appTip'; tip.className = 'appTip';
    tip.innerHTML = '<span>Para jugar sin la barra de Safari: <b>Compartir</b> y luego <b>Añadir a pantalla de inicio</b>.</span>'
      + '<button type="button" aria-label="Cerrar el aviso">×</button>';
    tip.querySelector('button').addEventListener('click', () => { tip.remove(); localSet('gc-aviso-app', '1'); });
    $('lobby').appendChild(tip);
  }
  // palanca: el centro aparece donde pones el dedo
  let stickId = null, sx = 0, sy = 0;
  const R = 44;
  const setDir = (dx, dy) => {
    const l = Math.hypot(dx, dy), k = Math.min(1, l / R), ax = l ? dx / l * k : 0, ay = l ? dy / l * k : 0;
    knob.style.transform = `translate(${ax * R}px, ${ay * R}px)`;
    // progresiva y en cualquier dirección, con una zona muerta pequeña en el centro
    const m = Math.hypot(ax, ay), f = m > 0.12 ? Math.pow((m - 0.12) / 0.88, 1.2) / m : 0;
    touchMove.x = ax * f; touchMove.y = ay * f;
    // empujar más allá del borde enciende el turbo sin soltar la palanca
    touchMove.run = l > R * (touchMove.run ? 1.15 : 1.4);
    base.classList.toggle('run', touchMove.run);
  };
  const zone = $('stickZone');
  zone.addEventListener('pointerdown', e => {
    e.preventDefault(); stickId = e.pointerId; sx = e.clientX; sy = e.clientY;
    const zr = zone.getBoundingClientRect();
    base.style.left = `${sx - zr.left}px`; base.style.top = `${sy - zr.top}px`; base.classList.add('on');
    capture(zone, e); setDir(0, 0);
  });
  zone.addEventListener('pointermove', e => { if (e.pointerId === stickId) setDir(e.clientX - sx, e.clientY - sy); });
  const stickEnd = e => { if (e.pointerId !== stickId) return; stickId = null; base.classList.remove('on'); base.style.left = base.style.top = ''; setDir(0, 0); };
  zone.addEventListener('pointerup', stickEnd); zone.addEventListener('pointercancel', stickEnd);
  // mirar: arrastrar el dedo por la mitad derecha gira la cámara (más sensible que el ratón)
  let lookId = null, lx = 0, ly = 0;
  const look = $('lookZone');
  look.addEventListener('pointerdown', e => { e.preventDefault(); lookId = e.pointerId; lx = e.clientX; ly = e.clientY; capture(look, e); });
  const lookBy = (dx, dy) => {
    const SENS = (0.0022 + settings.sens * 0.006) * (settings.aimAssist && me.onTarget ? 0.65 : 1) * (isAiming() ? settings.adsSens : 1);
    const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -dx * SENS * (settings.invertX ? -1 : 1));
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -dy * SENS * (settings.invertY ? -1 : 1));
    me.quat.multiply(qy).multiply(qx).normalize();
    if (Math.abs(dy) > 2) lastPitchT = performance.now();
    touchLookT = performance.now();
  };
  look.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId || !me.alive) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    lookBy(dx, dy);
  });
  const lookEnd = e => { if (e.pointerId === lookId) lookId = null; };
  look.addEventListener('pointerup', lookEnd); look.addEventListener('pointercancel', lookEnd);
  // joystick de cámara (abajo a la derecha): cuanto más lo inclinas, más rápido gira la vista
  const lb = $('lookStick'), lk = $('lookKnob'), LR = 42;
  let lsId = null, lcx = 0, lcy = 0, lvx = 0, lvy = 0, lsT = performance.now();
  const lsMove = e => {
    if (e.pointerId !== lsId) return;
    let dx = e.clientX - lcx, dy = e.clientY - lcy; const l = Math.hypot(dx, dy);
    if (l > LR) { dx *= LR / l; dy *= LR / l; }
    lk.style.transform = `translate(${dx}px, ${dy}px)`; lvx = dx / LR; lvy = dy / LR;
  };
  lb.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); lsId = e.pointerId;
    const r = lb.getBoundingClientRect(); lcx = r.left + r.width / 2; lcy = r.top + r.height / 2;
    capture(lb, e); lb.classList.add('on'); lsMove(e);
  });
  lb.addEventListener('pointermove', lsMove);
  const lsEnd = e => { if (e.pointerId !== lsId) return; lsId = null; lvx = lvy = 0; lk.style.transform = ''; lb.classList.remove('on'); };
  lb.addEventListener('pointerup', lsEnd); lb.addEventListener('pointercancel', lsEnd);
  const curve = v => Math.sign(v) * Math.pow(Math.max(0, Math.abs(v) - 0.1) / 0.9, 1.5);   // zona muerta y más control en lo fino
  (function lsLoop() {
    requestAnimationFrame(lsLoop);
    const now = performance.now(), dt = Math.min(0.05, (now - lsT) / 1000); lsT = now;
    if (lsId === null || !me.alive) return;
    const rate = (1.2 + settings.sens * 2.4) * (isAiming() ? settings.adsSens : 1) * (settings.aimAssist && me.onTarget ? 0.7 : 1);
    const yaw = -curve(lvx) * rate * dt * (settings.invertX ? -1 : 1), pitch = -curve(lvy) * rate * 0.75 * dt * (settings.invertY ? -1 : 1);
    me.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch)).normalize();
    if (Math.abs(lvy) > 0.1) lastPitchT = now;
    if (Math.hypot(lvx, lvy) > 0.1) touchLookT = now;
  })();
  // botones: mantener (disparar, subir, bajar, turbo, girar), alternar (apuntar) o tocar (agarrar, carga, recargar)
  for (const b of ui.querySelectorAll('.tb')) {
    const act = b.dataset.act, mode = b.dataset.mode;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); capture(b, e); b.classList.add('on');
      if (mode === 'hold') {
        if (act === 'fire') { fireHeld = true; tryFire(performance.now()); }
        else { touchHeld.add(act); if (act === 'up' && me.grab) pushOff(); }
      } else if (mode === 'toggle') { aimLatch = !aimLatch; b.classList.toggle('latched', aimLatch); }
      else if (act === 'grab') toggleGrab();
      else if (act === 'charge') fireCharge();
      else if (act === 'reload') reload();
      else if (act === 'swap' && !isGun()) openSettings('armeria');
      else if (act === 'emote') { toggleChat(false); toggleEmotes(); }
      else if (act === 'chat') toggleChat();
    });
    // disparar y mover la mira con el mismo dedo: arrastrar desde «Disparar» también gira la cámara
    if (act === 'fire') {
      let fx = 0, fy = 0;
      b.addEventListener('pointerdown', e => { fx = e.clientX; fy = e.clientY; });
      b.addEventListener('pointermove', e => {
        if (!fireHeld || !me.alive || !b.classList.contains('on')) return;
        const dx = e.clientX - fx, dy = e.clientY - fy; fx = e.clientX; fy = e.clientY; lookBy(dx, dy);
      });
    }
    const up = () => { b.classList.remove('on'); if (mode === 'hold') { if (act === 'fire') fireHeld = false; else touchHeld.delete(act); } };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  // al morir o salir de la partida, nada se queda pulsado
  setInterval(() => { if (!touchMode || (me.alive && room && room.state === 'playing')) return; touchHeld.clear(); touchMove.x = touchMove.y = 0; touchMove.run = false; fireHeld = false; }, 300);
}

let lastMouseT = 0;
addEventListener('mousemove', e => {
  if (!controlling() || !me.alive) return;
  mouseXY = [e.clientX, e.clientY];
  // Chrome a veces manda un salto enorme y falso (cientos de píxeles en un evento) al capturar el ratón o al
  // cambiar de ventana: eso eran los giros "solos". Un movimiento real nunca llega a tanto en un solo evento.
  if (Math.abs(e.movementX) > 220 || Math.abs(e.movementY) > 220) return;
  if (e.movementX || e.movementY) lastMouseT = performance.now();
  // ayuda al apuntar: la mira se frena al pasar por encima de un rival
  // panel táctil: más rápido y con aceleración (los barridos rápidos giran más), y ayuda al apuntar algo mayor
  const tp = settings.touchpad ? 1.5 * (1 + Math.min(1, Math.max(0, (Math.hypot(e.movementX, e.movementY) - 2) / 18)) * 0.9) : 1;
  const SENS = (0.0008 + settings.sens * 0.0036) * tp * (settings.aimAssist && me.onTarget ? (settings.touchpad ? 0.6 : 0.88) : 1) * (isAiming() ? settings.adsSens : 1);
  const mx = e.movementX * (settings.invertX ? -1 : 1), my = e.movementY * (settings.invertY ? -1 : 1);
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -mx * SENS);
  const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -my * SENS);
  me.quat.multiply(qy).multiply(qx).normalize();
  if (Math.abs(e.movementY) > 2) lastPitchT = performance.now();
});
// si el ratón sale de la ventana o cambias de programa, el ratón libre deja de girar la cámara
document.addEventListener('mouseleave', () => { mouseXY = null; });
addEventListener('blur', () => { mouseXY = null; });
// Esc en partida abre los ajustes. Con el ratón capturado el navegador se queda la tecla Esc (solo suelta el ratón),
// así que se detecta al perder la captura; sin captura (ratón libre) llega como tecla normal.
let expectUnlock = false, unlockAt = 0;
function releasePointer() { if (document.pointerLockElement) { expectUnlock = true; document.exitPointerLock(); } }
document.addEventListener('pointerlockchange', () => {
  mouseXY = null;
  if (document.pointerLockElement) return;
  unlockAt = performance.now();
  const ours = expectUnlock; expectUnlock = false;
  if (!ours && room && room.state === 'playing' && $('settingsModal').hidden) openSettings();
});

function toggleGrab() {
  if (!me.alive) return;
  if (me.grab) { releaseGrab(); return; }
  const ns = nearestSurface(ROCKS, me.pos.toArray());
  if (ns.d - PLAYER_R < MOVE.grabReach) {
    const n = new THREE.Vector3(...ns.n);
    me.grab = { n, target: new THREE.Vector3(...ns.point).addScaledVector(n, PLAYER_R + 0.05) };
    me.vel.set(0, 0, 0);
    S.play('push', 0.6);
  }
}
// Gira poco a poco alrededor del eje de la mirada para que "arriba" vuelva a ser el arriba del mapa.
const WORLD_UP = new THREE.Vector3(0, 1, 0);
let lastPitchT = 0, touchLookT = 0, mouseXY = null;
// Ratón libre (sin captura): si el ratón está en el borde de la pantalla, la cámara sigue girando hacia ese lado.
function edgePan(dt) {
  if (!freeLook || !controlling() || !mouseXY || !me.alive || !document.hasFocus()) return;
  const ex = mouseXY[0] / innerWidth, ey = mouseXY[1] / innerHeight, z = 0.04;
  const yaw = ex < z ? (z - ex) / z : ex > 1 - z ? -(ex - (1 - z)) / z : 0;
  const pitch = ey < z ? (z - ey) / z : ey > 1 - z ? -(ey - (1 - z)) / z : 0;
  if (yaw) me.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw * 2.4 * dt));
  if (pitch) { me.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch * 2.0 * dt)); lastPitchT = performance.now(); }
  me.quat.normalize();
}
function levelHorizon(dt) {
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(me.quat);
  const facing = Math.abs(fwd.dot(WORLD_UP));
  if (facing > 0.92) return;   // mirando casi en vertical no hay horizonte que enderezar
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(me.quat);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(me.quat);
  const angle = Math.atan2(right.dot(WORLD_UP), up.dot(WORLD_UP));
  // no pelear con el jugador: si estás boca abajo (dando una vuelta) o moviendo la mira en vertical, no se endereza
  // y solo cuando dejas el ratón quieto un momento, despacio: que nunca parezca que la cámara gira sola
  const now = performance.now();
  if (Math.abs(angle) > (touchMode ? 2.6 : 1.3) || now - lastPitchT < (touchMode ? 250 : 900) || now - lastMouseT < 600) return;
  const k = Math.min(1, (touchMode ? 2.4 : 0.9) * dt) * (1 - facing);   // en el móvil se endereza antes: no hay teclas a mano para hacerlo
  me.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -angle * k)).normalize();
}
function releaseGrab() { me.grab = null; }
function pushOff() {
  const n = me.grab.n;
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(me.quat);
  const dir = fwd.dot(n) > 0.15 ? fwd : fwd.clone().addScaledVector(n, 1.2).normalize();
  me.grab = null;
  me.vel.copy(dir).multiplyScalar(MOVE.pushOff); me.coastUntil = performance.now() + 1100;
  S.play('push');
  burst(me.pos.clone().addScaledVector(n, -PLAYER_R), { count: 14, speed: 5, size: 0.4, gravity: 0, color: '#eaf6ff', up: 0 });
}
// en partida se lleva una sola arma; se cambia en Ajustes > Armería. Cada una guarda su munición
const WLIST = Object.keys(WEAPONS);
// carrera de armas: el anfitrión te cambia el arma al derribar
function forceWeapon(w) {
  if (!WEAPONS[w] || w === me.curW) return;
  me.curW = w; me.ammoBy = {}; me.reloadBy = {}; me.ammo = WEAPONS[w].ammo; me.reloadUntil = 0;
  me.lastFire = 0; me.drawUntil = performance.now() + 300; swapT = performance.now(); S.play('grab', 0.6);
  setGunLook(me.avatar, w);
  const i = GUN_ORDER.indexOf(w);
  showBanner(`Arma nueva: ${WEAPONS[w].name}`, i === GUN_ORDER.length - 1 ? 'Última arma: un derribo más y ganas' : `Arma ${i + 1} de ${GUN_ORDER.length}`, true);
  dailyProgress('gun', i + 1, true);
}
function switchWeapon(w) {
  if (!WEAPONS[w] || w === me.curW || !me.alive) return;
  me.ammoBy[me.curW] = me.ammo; me.reloadBy[me.curW] = me.reloadUntil;
  me.curW = w; me.ammo = me.ammoBy[w] ?? WEAPONS[w].ammo; me.reloadUntil = me.reloadBy[w] || 0;
  me.lastFire = 0; me.drawUntil = performance.now() + 300; swapT = performance.now(); S.play('grab', 0.5);
  setGunLook(me.avatar, w);
  sendMsg({ t: 'wpn', w });   // los demás lo ven cambiar
}
// el arma en la mano cambia de forma: francotirador largo y fino, escopeta corta y gruesa
const GUN_TPL = {};
// plantilla del arma de TRELLIS orientada como el bláster: cañón hacia -Z (el extremo más fino es la boca), lo alto hacia +Y
// francotirador y escopeta hechos en código (characters.js), uno por arma y color
function gunTemplate(w, color = '#FFB347') {
  if (w !== 'sniper' && w !== 'shotgun' && !isAlien(w)) return null;
  const k = w + color;
  return GUN_TPL[k] || (GUN_TPL[k] = isAlien(w) ? buildAlien(w, color) : (w === 'sniper' ? buildSniper : buildShotgun)(color).object);
}
// el arma en la mano: el bláster, o el francotirador o la escopeta hechos en código
function setGunLook(av, w) {
  if (!av || !av.gun || av.lookW === w) return;
  av.lookW = w;
  const gun = av.gun;
  if (!gun.userData.base) gun.userData.base = gun.children.filter(c => c.isMesh);
  if (gun.userData.tpl) { gun.remove(gun.userData.tpl); gun.userData.tpl = null; }
  const tpl = gunTemplate(w, gun.userData.color);
  if (tpl) {
    gun.scale.set(1, 1, 1);
    for (const m of gun.userData.base) m.visible = false;
    gun.userData.tpl = tpl.clone(true); gun.add(gun.userData.tpl);
    // las alienígenas se llevan algo más grandes en la mano para que se distingan a distancia
    if (isAlien(w) && av.ch) gun.userData.tpl.scale.setScalar(1.7);
    else if (isAlien(w)) gun.userData.tpl.scale.setScalar(VM_POSE[w][2]);
    gun.userData.tpl.traverse(o => { o.userData.gunPart = true; });
    return;
  }
  for (const m of gun.userData.base) m.visible = true;
  const k = { blaster: [1, 1, 1], sniper: [0.85, 0.85, 1.8], shotgun: [1.35, 1.35, 0.85] }[w] || [1, 1, 1];   // el cañón va a lo largo de -Z
  gun.scale.set(...k);
}
function reload() {
  const W = WEAPONS[me.curW];
  if (!me.alive || me.ammo === W.ammo || performance.now() < me.reloadUntil) return;
  me.ammo = W.ammo; me.reloadUntil = performance.now() + W.reload * 1000; S.play('reload');
  sendMsg({ t: 'reload', w: me.curW });   // el servidor también recarga (si no, contaba las balas de antes)
}

// ---------- apuntado ----------
const ray = new THREE.Vector3();
function aimPoint() {
  const origin = game.camera.position.clone();
  ray.set(0, 0, -1).applyQuaternion(game.camera.quaternion);
  const far = origin.clone().addScaledVector(ray, 300);
  let bestT = 1;
  const rock = segAsteroids(ROCKS, origin.toArray(), far.toArray());
  if (rock) bestT = rock.t;
  const junk = segAsteroids(debrisSpheres(), origin.toArray(), far.toArray());
  if (junk && junk.t < bestT) bestT = junk.t;
  for (const o of others.values()) {
    if (!o.alive) continue;
    const sc = o.info?.sc || 1;
    for (const [off, r] of [[HEAD.offset, HEAD.radius], [BODY.offset, BODY.radius]]) {
      const c = o.av.root.position.clone().add(new THREE.Vector3(0, off * sc, 0).applyQuaternion(o.av.root.quaternion));
      const t = segSphere(origin.toArray(), far.toArray(), c.toArray(), r * sc);
      if (t >= 0 && t < bestT) bestT = t;
    }
  }
  const p = origin.lerp(far, bestT);
  // no apuntar a algo detrás del propio jugador
  if (p.distanceTo(game.camera.position) < 6) p.copy(game.camera.position).addScaledVector(ray, 40);
  return p;
}
// Imán de balas: si la mira pasa casi por encima de un rival visible, devuelve el punto al que corregir el disparo
// (su cabeza o su cuerpo, lo que esté más cerca de la mira) adelantándose a su movimiento.
function magnetPoint(maxAng = AIM_MAGNET.angle * (touchMode ? 1.5 : 1), lead = true) {
  const cam = game.camera, ray = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
  let best = null, bestAng = maxAng;
  for (const o of others.values()) {
    if (!o.alive || !isEnemy(o)) continue;
    for (const off of [HEAD.offset, BODY.offset]) {
      const c = o.av.root.position.clone().add(new THREE.Vector3(0, off * (o.info?.sc || 1), 0).applyQuaternion(o.av.root.quaternion));
      const to = c.clone().sub(cam.position), d = to.length();
      if (d > AIM_MAGNET.range) continue;
      const ang = to.angleTo(ray) * Math.min(1, 12 / d + 0.5);   // de cerca el ángulo pesa menos (el cuerpo ocupa más)
      if (ang < bestAng && !segAsteroids(ROCKS, cam.position.toArray(), c.toArray())) { bestAng = ang; best = { c, o }; }
    }
  }
  if (!best) return null;
  if (!lead) return best.c;
  // adelantarse: velocidad estimada con las dos últimas posiciones recibidas
  const b = best.o.buf;
  if (b.length >= 2) {
    const a = b[b.length - 2], z = b[b.length - 1], dt = (z.t - a.t) / 1000;
    if (dt > 0.01) {
      const v = new THREE.Vector3(z.p[0] - a.p[0], z.p[1] - a.p[1], z.p[2] - a.p[2]).divideScalar(dt);
      const flight = best.c.distanceTo(me.pos) / WEAPONS[me.curW].speed + 0.11;   // vuelo + el retraso con que vemos al rival
      best.c.addScaledVector(v, flight);
    }
  }
  return best.c;
}
// Ayuda táctil: si casi tienes a un rival en la mira mientras apuntas, disparas o mueves la cámara, la vista se acerca
// despacio a él. Con un dedo es mucho más difícil afinar que con un ratón. Se quita en Ajustes > Ayuda al apuntar.
function touchAimPull(dt) {
  if (!touchMode || !settings.aimAssist || !(fireHeld || isAiming() || performance.now() - touchLookT < 150)) return;
  const c = magnetPoint(0.17, false); if (!c) return;
  const cam = game.camera, l = c.sub(cam.position).applyQuaternion(cam.quaternion.clone().invert());
  const yaw = Math.atan2(-l.x, -l.z), pitch = Math.atan2(l.y, Math.hypot(l.x, l.z)), k = Math.min(1, 3.2 * dt), max = 0.55 * dt;
  const lim = v => Math.max(-max, Math.min(max, v * k));
  me.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lim(yaw)))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lim(pitch))).normalize();
}
function muzzlePos() {
  const v = new THREE.Vector3();
  // en primera persona el disparo sale del arma que ves delante de la cámara
  if (settings.view === 'first' && viewModel && viewModel.group.visible) { viewModel.group.updateMatrixWorld(true); viewModel.muzzle.getWorldPosition(v); }
  else me.avatar.muzzle.getWorldPosition(v);
  return v;
}
// ---------- primera persona: brazo y arma delante de la cámara ----------
let viewModel = null;
function ensureViewModel() {
  const key = me.species + me.color;
  if (viewModel && viewModel.key === key) return viewModel;
  if (viewModel) game.camera.remove(viewModel.group);
  const group = new THREE.Group();
  const bl = buildBlaster(me.color); group.add(bl.object);
  // el brazo sale de abajo a la derecha hasta la empuñadura (que está en el origen del arma)
  const arm = buildArmFor(me.species, me.color);
  const d = new THREE.Vector3(-0.18, 0.2, -0.3).normalize();
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d);
  arm.position.copy(d).multiplyScalar(-0.47);
  group.add(arm);
  group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
  if (!game.camera.parent) game.scene.add(game.camera);
  game.camera.add(group);
  viewModel = { group, key, muzzle: bl.muzzle, gun: bl.object, w: 'blaster' };
  return viewModel;
}
// colocación de cada arma en primera persona: [x, y, z sin apuntar], [x, y, z apuntando], escala.
// Regla: nada del arma llega a la mira, ni apuntando ni sin apuntar.
let swapT = 0;
const VM_REF = Math.tan(THREE.MathUtils.degToRad(50));   // el arma se dibuja siempre como con 100° de campo de visión
const VM_POSE = {
  blaster: [[0.34, -0.36, -0.75], [0, -0.34, -0.62], 1],
  sniper: [[0.36, -0.4, -0.75], [0, -0.42, -0.62], 1],
  shotgun: [[0.36, -0.38, -0.75], [0, -0.37, -0.62], 1],
  singularity: [[0.42, -0.46, -0.8], [0.12, -0.52, -0.72], 1],
  medusa: [[0.42, -0.48, -0.8], [0.12, -0.56, -0.72], 0.95],
  prism: [[0.42, -0.46, -0.8], [0.12, -0.54, -0.72], 1],
  eel: [[0.46, -0.48, -0.8], [0.14, -0.5, -0.72], 0.72],
};
function updateViewModel(dt, active) {
  // francotirador apuntando en primera persona: se mira por la mira telescópica y el arma no se dibuja (antes tapaba toda la vista)
  const scoped = active && me.alive && me.curW === 'sniper' && aimK > 0.55;
  $('scope').hidden = !scoped; if (scoped) $('scope').style.opacity = Math.min(1, (aimK - 0.55) / 0.3).toFixed(2);
  if (!active) { if (viewModel) viewModel.group.visible = false; return; }
  const vm = ensureViewModel(); vm.group.visible = !scoped;
  if (vm.w !== me.curW) {   // en primera persona también se ve el arma que llevas (francotirador o escopeta hechos en código)
    vm.w = me.curW; setGunLook(vm, me.curW);
    vm.group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  }
  const move = Math.min(1, me.vel.length() / 12), t = game.time;
  const fireAgo = me.avatar && me.avatar.fireT ? (performance.now() - me.avatar.fireT) / 1000 : 9;
  const recoil = Math.exp(-fireAgo * 16);
  paintGun(vm, me.avatar?.skin || me.skin); tickGalaxy(vm);
  if (vm.gun.userData.tpl) animateAlien(vm.gun.userData.tpl, game.time, fireAgo);
  const bob = Math.sin(t * 7) * 0.008 * move, sway = Math.sin(t * 1.6) * 0.004;
  // al apuntar el arma va al centro; si no, a un lado (ajustable) y con el tamaño elegido
  const [hip, ads] = VM_POSE[me.curW] || VM_POSE.blaster, L = THREE.MathUtils.lerp;
  const draw = Math.max(0, 1 - (performance.now() - swapT) / 260);   // al cambiar de arma, sube desde abajo
  const fk = Math.tan(THREE.MathUtils.degToRad(game.camera.fov / 2)) / VM_REF;   // con el zoom el arma ya no crece
  const x = L(hip[0] + settings.vmOffset * 0.18, ads[0], aimK);
  const y = L(hip[1], ads[1], aimK) + (bob + sway) * (1 - aimK * 0.7) - draw * draw * 0.35;
  const z = L(hip[2], ads[2], aimK) + recoil * 0.07;
  vm.group.position.set(x * fk, y * fk, z);
  vm.group.scale.set(settings.vmScale * fk, settings.vmScale * fk, settings.vmScale);
  vm.group.rotation.set(recoil * (0.15 - 0.1 * aimK) + draw * 0.5 + me.vel.y * 0.004, -0.05 * (1 - aimK) + settings.vmOffset * 0.05 * (1 - aimK), 0);
}

// ¿Hay un rival bajo la mira? (margen amplio para la ayuda al apuntar, estrecho para el disparo automático)
function rivalUnderCrosshair(margin) {
  const origin = game.camera.position.toArray();
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(game.camera.quaternion);
  const far = game.camera.position.clone().addScaledVector(dir, 120).toArray();
  const rock = segAsteroids(ROCKS, origin, far), junk = segAsteroids(debrisSpheres(), origin, far);
  let best = null, bestT = Math.min(rock ? rock.t : 1, junk ? junk.t : 1);
  for (const [id, o] of others) {
    if (!o.alive || !isEnemy(o)) continue;   // la ayuda al apuntar y la mira roja solo con rivales
    const t = segSphere(origin, far, o.av.root.position.toArray(), PLAYER_R * (o.info?.sc || 1) + margin);
    if (t >= 0 && t < bestT) { bestT = t; best = id; }
  }
  return best;
}

function tryFire(now) {
  if (fireLatch && (!me.alive || !room || room.state !== 'playing')) fireLatch = false;
  const wantFire = fireHeld || fireLatch || held('fire');
  if (!wantFire || !me.alive || !me.avatar || !controlling() || stunned()) return;
  const W = WEAPONS[me.curW];
  if (now < (me.drawUntil || 0) || now < me.reloadUntil || now - me.lastFire < W.interval * 1000) return;
  if (me.ammo <= 0) { reload(); return; }
  me.lastFire = now; me.ammo--;
  const o = muzzlePos(), d = (magnetPoint() || aimPoint()).sub(o).normalize();
  sendMsg({ t: 'fire', k: 'b', w: me.curW, o: o.toArray().map(r2), d: d.toArray().map(r3) });
  if (!me.grab) { me.vel.addScaledVector(d, -W.recoil); if (W.recoil > 1) me.coastUntil = now + 400; }
  S.play(W.id === 'blaster' ? 'blaster' : W.id, settings.volShots);
  if (W.recoil > 1) shakeCam(0.06 * W.recoil);
  spread = Math.min(1, spread + (W.id === 'sniper' || W.id === 'singularity' ? 0.8 : W.pellets > 1 ? 0.6 : W.id === 'eel' ? 0.1 : 0.28));   // la mira se abre al disparar
  burst(o, { count: 3, speed: 2, size: settings.view === 'first' ? 0.1 : 0.35, life: 0.12, gravity: 0, color: me.color, up: 0 });
  if (me.ammo <= 0) { me.ammo = W.ammo; me.reloadUntil = now + W.reload * 1000; S.play('reload'); }
}
function fireCharge() {
  const now = performance.now();
  if (!me.alive || !me.avatar || now < me.specialReadyAt || !room || room.state !== 'playing' || stunned()) return;
  if (me.loadout.ability === 'shield') {   // habilidad de escudo: burbuja que absorbe daño
    me.specialReadyAt = now + ABILITIES.shield.cooldown * 1000;
    sendMsg({ t: 'ability' }); S.play('spawn'); return;
  }
  if (me.loadout.ability === 'hook') { useHook(now); return; }
  if (me.loadout.ability === 'mine') {
    me.specialReadyAt = now + ABILITIES.mine.cooldown * 1000;
    sendMsg({ t: 'ability' }); S.play('grab', 0.8); return;
  }
  me.specialReadyAt = now + CHARGE.cooldown * 1000;
  const o = muzzlePos(), d = aimPoint().sub(o).normalize();
  sendMsg({ t: 'fire', k: 'c', o: o.toArray().map(r2), d: d.toArray().map(r3) });
  if (!me.grab) { me.vel.addScaledVector(d, -CHARGE.recoil); me.coastUntil = performance.now() + 700; }
  S.play('charge');
}
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
// gancho: el cable va hacia donde apuntas; si hay una roca a tiro, te lleva hasta ella
function useHook(now) {
  const A = ABILITIES.hook, o = game.camera.position.clone(), dir = new THREE.Vector3(0, 0, -1).applyQuaternion(game.camera.quaternion);
  const reach = A.range + o.distanceTo(me.pos), far = o.clone().addScaledVector(dir, reach);
  const rock = segAsteroids(ROCKS, o.toArray(), far.toArray());
  const p = rock ? o.clone().addScaledVector(dir, rock.t * reach - 1.2) : null;
  if (!p || p.distanceTo(me.pos) > A.range || p.distanceTo(me.pos) < 3) { showBanner('Gancho', 'No hay ninguna roca a tiro (40 m)'); S.play('bump', 0.4); return; }
  me.specialReadyAt = now + A.cooldown * 1000;
  if (me.grab) releaseGrab();
  me.hook = { p, until: now + 2500 };
  if (me.avatar) { me.avatar.hookP = p; me.avatar.hookUntil = now + 2500; }
  sendMsg({ t: 'ability', p: p.toArray().map(r2) });
  S.play('push', 0.9);
}
// el cable del gancho: una línea del piloto a la roca, hija del propio avatar
const _cableEnd = new THREE.Vector3();
function updateCable(av, now) {
  const on = av.hookUntil > now && av.root.visible && av.hookP;
  if (!on) { if (av.cable) av.cable.visible = false; return; }
  if (!av.cable) {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    av.cable = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#bff4ff', transparent: true, opacity: 0.9 }));
    av.cable.frustumCulled = false; av.root.add(av.cable);
  }
  const s = 1 / (av.root.scale.x || 1);
  av.root.updateMatrixWorld();
  av.root.worldToLocal(_cableEnd.copy(av.hookP));
  const a = av.cable.geometry.attributes.position;
  a.setXYZ(0, -0.35 * s, 0.25 * s, 0); a.setXYZ(1, _cableEnd.x, _cableEnd.y, _cableEnd.z); a.needsUpdate = true;
  av.cable.visible = true;
}
// minas: bola con pinchos que late; roja si es de un rival
const mines = new Map();
function onMine(m) {
  if (m.ev === 'gone') { dropMineVisual(m.id); return; }
  const mine = m.o === me.id || !isEnemy(others.get(m.o) || {}) ? '#2bd8ff' : '#ff3b5c';
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#2a2f3a', metalness: 0.7, roughness: 0.35, emissive: mine, emissiveIntensity: 1.2 });
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), mat));
  const spike = new THREE.ConeGeometry(0.09, 0.32, 6);
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    const c = new THREE.Mesh(spike, mat), v = new THREE.Vector3(...d);
    c.position.copy(v).multiplyScalar(0.5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); g.add(c);
  }
  g.position.set(...m.p); game.scene.add(g);
  mines.set(m.id, { g, mat, born: performance.now() });
  if (m.o === me.id) S.play('grab', 0.7);
}
function dropMineVisual(id) { const x = mines.get(id); if (!x) return; game.scene.remove(x.g); x.mat.dispose(); mines.delete(id); }
function clearMines() { for (const id of [...mines.keys()]) dropMineVisual(id); }
function animateMines(now) {
  for (const x of mines.values()) {
    const age = (now - x.born) / 1000;
    x.g.rotation.y += 0.02; x.g.rotation.x += 0.013;
    x.mat.emissiveIntensity = age < ABILITIES.mine.arm ? 0.3 : 0.8 + Math.sin(now / 160) * 0.6;
  }
}

// ============================================================ simulación local
const camQuat = new THREE.Quaternion();
const lastGoodPos = new THREE.Vector3(0, 0, 60);
const CAM_OFF = new THREE.Vector3(1.7, 0.95, 5.2);   // sobre el hombro derecho: el personaje queda a la izquierda de la mira
const AIM_OFF = new THREE.Vector3(1.15, 0.7, 2.9);   // al apuntar: más cerca del hombro
let aimK = 0;
let lastSend = 0, lastBump = 0;
const tmpV = new THREE.Vector3();

game.update((dt) => {
  const now = performance.now();
  if (room && room.state === 'playing' && me.alive) {
    // alabeo con Q / E; si no los usas, el horizonte se endereza solo
    const roll = (held('rollL') ? 1 : 0) - (held('rollR') ? 1 : 0);
    if (roll) me.quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll * 1.8 * dt)).normalize();
    else levelHorizon(dt);
    edgePan(dt); touchAimPull(dt);

    envForces(dt);   // géiseres, remolinos, lanzaderas, portales y setas
    if (me.grab) {
      me.thrusting = false; me.sprinting = false;
      if (me.grab.target) {
        // el agarre a distancia te lleva hasta la superficie
        const step = 22 * dt, d = me.pos.distanceTo(me.grab.target);
        if (d <= step) { me.pos.copy(me.grab.target); me.grab.target = null; S.play('grab'); burst(me.pos.clone().addScaledVector(me.grab.n, -PLAYER_R), { count: 10, speed: 3, size: 0.3, gravity: 0, color: '#eaf6ff', up: 0 }); }
        else me.pos.lerp(me.grab.target, step / d);
      }
      me.vel.set(0, 0, 0);
      me.fuel = Math.min(1, me.fuel + MOVE.fuelRegen * 1.5 * dt);
    } else {
      if (me.hook) {   // el gancho tira de ti hasta la roca
        const to = tmpV.copy(me.hook.p).sub(me.pos), d = to.length();
        if (d < 2.2 || now > me.hook.until || stunned()) { me.hook = null; me.vel.multiplyScalar(0.2); if (me.avatar) me.avatar.hookUntil = 0; if (d < 3.5) toggleGrab(); }
        else { me.vel.copy(to.multiplyScalar(ABILITIES.hook.speed / d)); me.launchUntil = now + 150; me.coastUntil = now + 300; }
      }
      // empuje en 6 ejes, relativo a hacia dónde miras. Moverse no gasta combustible; el sprint (Shift) sí.
      const input = new THREE.Vector3(
        (held('right') ? 1 : 0) - (held('left') ? 1 : 0),
        (held('up') ? 1 : 0) - (held('down') ? 1 : 0),
        (held('back') ? 1 : 0) - (held('forward') ? 1 : 0),
      );
      if (touchMode) { input.x += touchMove.x; input.z += touchMove.y; }
      if (stunned()) input.set(0, 0, 0);   // paralizado por un relámpago: los propulsores no responden
      me.thrusting = input.lengthSq() > 0;
      const wantSprint = settings.sprintMode === 'toggle' ? sprintLatch : held('sprint') || (touchMode && touchMove.run);
      me.sprinting = me.thrusting && wantSprint && me.fuel > 0.02;
      if (me.fuel <= 0.02) sprintLatch = false;   // sin combustible se apaga el acelerón alternado
      if (touchMode && now >= (me.coastUntil || 0) && now >= (me.launchUntil || 0)) {
        // móvil: la velocidad sigue a la palanca (dirección y fuerza) en vez de acumular inercia, así no te vas de lado
        const force = Math.min(1, input.length());
        if (force > 0) input.normalize().applyQuaternion(me.quat).multiplyScalar(force * (me.sprinting ? MOVE.sprintSpeed : MOVE.maxSpeed));
        me.vel.lerp(input, 1 - Math.exp(-(force > 0 ? 4 : 5.5) * dt));
      } else if (me.thrusting) {
        input.normalize().applyQuaternion(me.quat);
        me.vel.addScaledVector(input, (me.sprinting ? MOVE.sprintAccel : MOVE.accel) * dt);
        me.vel.multiplyScalar(Math.max(0, 1 - MOVE.drag * dt));
      } else {
        me.vel.multiplyScalar(Math.max(0, 1 - (now < (me.coastUntil || 0) ? 0.6 : MOVE.brake) * dt));   // frena al soltar, salvo justo tras un impulso
      }
      if (me.sprinting) { me.fuel = Math.max(0, me.fuel - MOVE.fuelUse * dt); me.lastThrust = now; }
      else if (now - me.lastThrust > MOVE.regenDelay * 1000) me.fuel = Math.min(1, me.fuel + MOVE.fuelRegen * dt);
      const limit = me.sprinting ? MOVE.sprintSpeed : MOVE.maxSpeed, sp = me.vel.length();
      if (sp > limit && now >= (me.launchUntil || 0)) me.vel.multiplyScalar(Math.max(limit / sp, 1 - 3 * dt));   // la lanzadera sí te deja ir rápido   // las explosiones pueden superar el máximo un momento
      me.pos.addScaledVector(me.vel, dt);
      // la chatarra te frena un poco al chocar (el servidor la aparta)
      const pj = pushOut(debrisSpheres(), me.pos.toArray(), PLAYER_R);
      if (pj.n) { me.pos.set(...pj.p); const n = tmpV.set(...pj.n), vn = me.vel.dot(n); if (vn < 0) me.vel.addScaledVector(n, -vn * 0.6); }
      // red de seguridad: una posición inválida (NaN) dejaba la pantalla azul; se vuelve a la última buena
      if (!Number.isFinite(me.pos.x + me.pos.y + me.pos.z) || !Number.isFinite(me.vel.x + me.vel.y + me.vel.z)) { me.pos.copy(lastGoodPos); me.vel.set(0, 0, 0); }
      else lastGoodPos.copy(me.pos);
      // choques con asteroides: rebote suave
      const po = pushOut(ROCKS, me.pos.toArray(), PLAYER_R);
      if (po.n) {
        me.pos.set(...po.p);
        const n = tmpV.set(...po.n), vn = me.vel.dot(n);
        if (vn < 0) { me.vel.addScaledVector(n, -vn * 1.3); if (-vn > 6 && now - lastBump > 300) { lastBump = now; S.play('bump', Math.min(1, -vn / 15)); burst(me.pos.clone().addScaledVector(n, -PLAYER_R), { count: 6, speed: 3, size: 0.3, gravity: 0, color: '#eaf6ff', up: 0 }); } }
      }
      // límite del mapa
      const l = me.pos.length();
      if (l > map.radius) { const n = me.pos.clone().divideScalar(l); me.pos.copy(n).multiplyScalar(map.radius); const vn = me.vel.dot(n); if (vn > 0) me.vel.addScaledVector(n, -vn * 1.4); }
    }
    me.onTarget = rivalUnderCrosshair(1.0);
    tryFire(now);
    if (now - lastSend > 50) {
      lastSend = now;
      sendMsg({ t: 's', p: me.pos.toArray().map(r2), q: me.quat.toArray().map(r3), v: me.vel.toArray().map(r2), th: me.thrusting ? 1 : 0, g: me.grab ? 1 : 0 });
    }
  } else me.thrusting = false;
  S.jetpack(me.thrusting ? 1 : 0, me.sprinting);

  // avatar propio
  if (me.avatar) {
    me.avatar.root.position.copy(me.pos);
    me.avatar.root.quaternion.copy(me.quat);
    me.avatar.root.visible = me.alive && settings.view !== 'first';   // en primera persona no se ve tu propio cuerpo
    animateAvatar(me.avatar, dt, me.thrusting ? 1 : 0, me.alive, { vel: me.vel, sprint: me.sprinting && me.thrusting, grab: !!me.grab, reload: now < me.reloadUntil }); updateShield(me.avatar, now); updateCable(me.avatar, now);
  }
  animateMines(now);
  // remotos: interpolación 110 ms por detrás
  const renderT = now - 110;
  for (const o of others.values()) {
    o.av.root.visible = o.alive && room && room.state === 'playing';
    const b = o.buf; if (!b.length) continue;
    let a = b[0], c = b[b.length - 1];
    for (let i = 0; i < b.length - 1; i++) if (b[i].t <= renderT && b[i + 1].t >= renderT) { a = b[i]; c = b[i + 1]; break; }
    const k = c.t === a.t ? 1 : THREE.MathUtils.clamp((renderT - a.t) / (c.t - a.t), 0, 1);
    o.av.root.position.set(a.p[0] + (c.p[0] - a.p[0]) * k, a.p[1] + (c.p[1] - a.p[1]) * k, a.p[2] + (c.p[2] - a.p[2]) * k);
    o.av.root.quaternion.set(...a.q).slerp(new THREE.Quaternion(...c.q), k);
    // velocidad a partir de las dos posiciones del servidor que se están mezclando
    const span = Math.max(0.03, (c.t - a.t) / 1000);
    o.vel = o.vel || new THREE.Vector3();
    o.vel.set((c.p[0] - a.p[0]) / span, (c.p[1] - a.p[1]) / span, (c.p[2] - a.p[2]) / span);
    animateAvatar(o.av, dt, o.thrust, o.alive, { vel: o.vel, sprint: o.vel.length() > MOVE.maxSpeed + 2, grab: !!o.grab }); updateShield(o.av, now); updateCable(o.av, now);
    // marcador y nombre: solo si no hay una roca en medio (marcador hasta 90 m, nombre hasta 30 m)
    const d = o.av.root.position.distanceTo(game.camera.position);
    const seen = o.alive && d < 90 && !segAsteroids(ROCKS, game.camera.position.toArray(), o.av.root.position.toArray());
    // por equipos: los compañeros llevan rombo verde y su nombre en verde, siempre visibles (también tras las rocas);
    // los rivales, el triángulo rojo de siempre y solo si se les ve
    const ally = isTeamRoom() && o.info && !isEnemy(o);
    if (ally && !o.av.allyTag && o.info.name) { o.av.allyTag = nameTag(o.info.name, '#7dff9e'); o.av.allyTag.position.y = 1.75; o.av.root.add(o.av.allyTag); }
    if (o.av.marker) { o.av.marker.visible = ally ? o.alive && d < 220 : seen || (o.alive && lastAliens()); o.av.marker.material = ally ? allyMarkerMat() : markerMat(); o.av.marker.scale.set(ally ? 0.03 : 0.026, ally ? 0.03 : 0.022, 1); }
    // los rivales, siempre en rojo (también su nombre), en todos los modos
    if (!ally && !o.av.enemyTag && o.info && o.info.name) { o.av.enemyTag = nameTag(o.info.name, enemyColor()); o.av.root.add(o.av.enemyTag); }
    if (o.av.tag) o.av.tag.visible = false;
    if (o.av.enemyTag) o.av.enemyTag.visible = settings.names === 'all' && !ally && seen && d < 30;
    if (o.av.allyTag) o.av.allyTag.visible = settings.names !== 'off' && ally && o.alive && d < 80;
  }
  // chatarra: se acerca suave a la posición del servidor y gira despacio
  const follow = 1 - Math.pow(0.002, dt);
  for (const d of DEBRIS_LIST) {
    d.mesh.position.lerp(d.target, follow);
    d.mesh.rotation.x += d.spin.x * dt; d.mesh.rotation.y += d.spin.y * dt; d.mesh.rotation.z += d.spin.z * dt;
  }
  // proyectiles
  for (const [id, s] of shots) {
    // los tuyos, en primera persona, nacen pequeños y crecen al alejarse: no tapan la mira
    if (s.by === me.id && s.kind === 'b' && !s.hole && settings.view === 'first') { s.base = s.base || s.mesh.scale.clone(); s.mesh.scale.copy(s.base).multiplyScalar(THREE.MathUtils.clamp(s.mesh.position.distanceTo(game.camera.position) / 9 - 0.05, 0.06, 1)); }
    if (s.hole) animHole(s, now);
    else if (s.stuck) {
      if (s.to && s.off) { const h = s.to === me.id ? me.avatar?.root : others.get(s.to)?.av.root; if (h) s.mesh.position.copy(h.position).add(s.off); }
      // pegada: parpadea cada vez más rápido hasta explotar
      const t = (now - (s.stuckT || now)) / 1000, f = 6 + t * 30;
      if (s.mesh.userData.blink) {
        const on = Math.sin(game.time * f) > 0;
        if (on && !s.mesh.userData.blink.visible) S.play('beep', ...spatial(s.mesh.position, 60));   // pita con cada parpadeo
        s.mesh.userData.blink.visible = on;
      }
      if (s.trail) updateTrail(s.trail, s.mesh.position);
    } else {
      s.mesh.position.addScaledVector(s.d, s.speed * dt);
      if (s.mesh.userData.rings) s.mesh.userData.rings.forEach((r, i) => { r.rotation.z = game.time * (i % 2 ? -5 : 7); });
      if (s.mesh.userData.tails) { s.mesh.rotateZ(dt * 7); }
      // silbido cuando una bala enemiga te pasa cerca
      if (s.kind === 'b' && s.by !== me.id && !s.whiz && me.alive && s.mesh.position.distanceTo(me.pos) < 4) { s.whiz = true; S.play('flyby', ...spatial(s.mesh.position, 10)); }
      if (s.kind === 'c' && s.mesh.userData.body) {
        s.mesh.userData.body.rotation.x += dt * 9; s.mesh.userData.body.rotation.y += dt * 6;
        s.mesh.userData.blink.visible = Math.sin(game.time * 10) > 0;
        if (!s.trail) { s.trail = makeTrail(); game.scene.add(s.trail.mesh); }
        updateTrail(s.trail, s.mesh.position);
      }
    }
    if (now - s.born > 4000) { removeShotVisual(s); shots.delete(id); }
  }
  // campo de fuerza del límite
  const bu = boundary.material.uniforms;
  bu.uPlayer.value.copy(me.pos); bu.uTime.value = game.time;
  bu.uOn.value = room && room.state === 'playing' && me.alive ? 1 : 0;
  updateHUD(now);
}, 0);

// cámara en tercera persona sobre el hombro (después de la simulación)
let orbit = 0, specCam = null;
game.lateUpdate((dt) => {
  const cam = game.camera;
  if (replay) { if (room && room.state === 'ended') { stepReplay(dt); return; } endReplay(); }
  if (!room || room.state !== 'playing' || (!me.alive && !me.avatar && !me.watch)) {
    // escenario del lobby: plataforma fuera del campo de asteroides, con el planeta detrás
    orbit += dt;
    updateViewModel(dt, false);   // fuera de la partida nunca se ve el arma de primera persona
    const ended = room && room.state === 'ended';
    stage.visible = !ended; stageLight.intensity = ended ? 0 : 2.6;
    if (ended && podiumSpot) {
      // podio dentro del mapa, de cerca: el podio queda a la izquierda y la consola de resultados a la derecha
      const { center, up, fwd, right } = podiumSpot, shift = innerWidth / innerHeight < 1.7 ? 3.0 : 2.1;
      const look = center.clone().addScaledVector(up, 0.55).addScaledVector(right, shift);
      cam.position.copy(look).addScaledVector(fwd, -6.6).addScaledVector(up, 1.1)
        .addScaledVector(right, Math.sin(orbit * 0.23) * 0.35).addScaledVector(up, Math.sin(orbit * 0.17) * 0.15);
      cam.up.copy(up); cam.lookAt(look); cam.up.set(0, 1, 0);
      if (game.look) game.look.focus = center;
    } else {
      if (game.look) game.look.focus = STAGE_POS;
      cam.position.copy(STAGE_CAM).add(new THREE.Vector3(Math.sin(orbit * 0.23) * 0.8, Math.sin(orbit * 0.17) * 0.35, Math.cos(orbit * 0.19) * 0.5));
      cam.lookAt(STAGE_POS.x, STAGE_POS.y + 0.35, STAGE_POS.z);
    }
    if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); }
    if (ended) {
      // podio: los tres primeros miran a cámara y flotan; barra de vuelta a la sala
      if (previewAv) previewAv.root.visible = false;
      for (const av of podiumAvs) {
        if (!av.faceQ) continue;
        const sway = new THREE.Quaternion().setFromAxisAngle(av.up, Math.sin(orbit * 0.6 + av.place) * 0.3);
        av.root.quaternion.copy(sway).multiply(av.faceQ);
        av.root.position.copy(av.base).addScaledVector(av.up, Math.sin(orbit * 2 + av.place) * 0.04);
        animateAvatar(av, dt, 0.3, true);
      }
      $('backFill').style.transform = `scaleX(${Math.min(1, (performance.now() - endedAt) / 10000)})`;
    } else placePreview(dt);
    return;
  }
  stage.visible = false; stageLight.intensity = 0;
  if (previewAv) previewAv.root.visible = false;
  if (me.watch && watchCam(dt)) { updateViewModel(dt, false); return; }
  if (game.look) game.look.focus = me.pos;   // las sombras se centran en ti
  aimK += ((isAiming() ? 1 : 0) - aimK) * Math.min(1, dt * 12);
  const firstPerson = settings.view === 'first' && me.alive;
  // cámara de la muerte: detrás del hombro de quien te ha derribado, siguiéndole mientras dura la cuenta atrás
  const spec = !me.alive && me.killerId ? others.get(me.killerId) : null;
  if (spec && spec.alive) {
    const q = spec.av.root.quaternion, pos = spec.av.root.position;
    const want = new THREE.Vector3(0.9, 1.1, 4.6).multiplyScalar(Math.max(1, spec.info.sc || 1)).applyQuaternion(q).add(pos);
    const wall = segAsteroids(ROCKS, pos.toArray(), want.toArray());
    if (wall) want.lerpVectors(pos, want, Math.max(0, wall.t - 0.12));
    if (!specCam) specCam = { p: cam.position.clone(), q: cam.quaternion.clone() };
    const k = 1 - Math.pow(0.002, dt);
    specCam.p.lerp(want, k); specCam.q.slerp(q, k);
    cam.position.copy(specCam.p); cam.quaternion.copy(specCam.q);
    if (game.look) game.look.focus = pos;
  } else if (firstPerson) {
    // primera persona: la cámara va en el casco y gira a la vez que el ratón (sin retraso)
    camQuat.copy(me.quat);
    cam.position.copy(me.pos).add(new THREE.Vector3(0, HEAD.offset, 0).applyQuaternion(me.quat));
    cam.quaternion.copy(me.quat);
  } else {
    camQuat.slerp(me.quat, settings.camSmooth ? 1 - Math.pow(0.00002, dt) : 1);
    // tercera persona: hombro derecho o izquierdo y distancia ajustable
    const side = settings.shoulder === 'left' ? -1 : 1, dist = settings.camDist;
    const off = new THREE.Vector3(CAM_OFF.x * side, CAM_OFF.y * dist, CAM_OFF.z * dist)
      .lerp(new THREE.Vector3(AIM_OFF.x * side, AIM_OFF.y, AIM_OFF.z * Math.min(1, dist)), aimK);
    if (!me.alive) off.multiplyScalar(1.8);
    const want = off.applyQuaternion(camQuat).add(me.pos);
    // si hay una pared entre tú y la cámara (pasillos de la estación), la cámara se acerca hasta delante de ella
    const wall = segAsteroids(ROCKS, me.pos.toArray(), want.toArray());
    if (wall) want.lerpVectors(me.pos, want, Math.max(0, wall.t - 0.12));
    // que la cámara no se meta dentro de una roca
    const po = pushOut(ROCKS, want.toArray(), 0.5);
    cam.position.set(...po.p);
    cam.quaternion.copy(camQuat);
  }
  updateViewModel(dt, firstPerson);
  // campo de visión: el ajuste es horizontal (como en la mayoría de juegos); three.js usa el vertical
  const baseFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(settings.fov) / 2) / cam.aspect));
  const speedFov = settings.speedFov ? Math.min(10, me.vel.length() * 0.3) + (me.sprinting ? 6 : 0) : 0;
  const wantFov = THREE.MathUtils.lerp(baseFov + speedFov, settings.adsZoom ? baseFov * WEAPONS[me.curW].zoom : baseFov, aimK);
  cam.fov = THREE.MathUtils.lerp(cam.fov, wantFov, 1 - Math.pow(0.0005, dt));
  cam.updateProjectionMatrix();
}, 20);

// ---------- astronauta de muestra en las pantallas de menú ----------
function placePreview(dt) {
  const showIt = !room || room.state === 'lobby';
  if (!showIt) { if (previewAv) previewAv.root.visible = false; return; }
  // en el pase, el piloto se prueba la recompensa que estás mirando
  const pv = lvlView || (curTab === 'pass' && passView ? passView : null);
  const sp = pv && pv.cat === 'species' ? pv.v : me.species, co = pv && pv.cat === 'color' ? pv.v : me.color, ac = pv && pv.cat === 'acc' ? pv.v : me.accessory;
  const key = sp + co + ac;
  if (!previewAv || previewAv.key !== key) {
    if (previewAv) disposeAvatar(previewAv);
    previewAv = makeAvatar(sp, co, null, ac); previewAv.key = key; previewAv.w = null;
  }
  if (previewAv.w !== me.loadout.weapon) { previewAv.w = me.loadout.weapon; setGunLook(previewAv, me.loadout.weapon); }   // el arma elegida en la Taquilla
  previewAv.skin = pv && pv.cat === 'skin' ? pv.v : me.skin; previewAv.trail = pv && pv.cat === 'trail' ? pv.v : me.trail;
  previewAv.root.visible = true;
  // flota sobre la plataforma y se gira despacio hacia la cámara
  previewAv.root.position.copy(STAGE_POS).add(new THREE.Vector3(0, Math.sin(game.time * 1.3) * 0.12, 0));
  const toCam = Math.atan2(STAGE_CAM.x - STAGE_POS.x, STAGE_CAM.z - STAGE_POS.z);
  // giro: el que le des con el ratón (con inercia al soltar) + un balanceo suave mientras no lo tocas
  if (!spin.drag) { spin.yaw += spin.vel * dt; spin.vel *= Math.pow(0.04, dt); }
  const idle = spin.touched ? 0 : Math.sin(game.time * 0.5) * 0.45;
  previewAv.root.rotation.set(0.05, toCam + Math.PI + spin.yaw + idle, Math.sin(game.time * 0.8) * 0.05);
  animateAvatar(previewAv, dt, 0.25, true);
  stage.rotation.y += dt * 0.25;
}

// ---------- podio de resultados: los tres primeros en plataformas, con el planeta detrás ----------
const podium = new THREE.Group(); podium.visible = false;
let podiumAvs = [];
// Dónde va el podio según el mapa: encima del gran asteroide central o sobre la tapa del núcleo de la estación.
// La cámara se pone en el lado contrario al planeta, para que el planeta quede detrás de los ganadores.
let podiumSpot = null;
function computePodiumSpot() {
  const planet = new THREE.Vector3(-760, 260, -1100);
  const st = (map.pieces || []).find(p => p.type === 'station');
  let up, center, surfaceAt, platform = false;
  if (map.ring) {   // anillo de gas: el anillo gira y su centro brilla demasiado; plataforma propia fuera del anillo, de cara al planeta
    up = new THREE.Vector3(0, 1, 0);
    center = new THREE.Vector3(-62, 24, -92);
    surfaceAt = () => 0; platform = true;
  } else if (map.podium) {   // planetas: en un claro del suelo, al lado de la base
    up = new THREE.Vector3(0, 1, 0);
    center = new THREE.Vector3(map.podium[0], FLOOR_Y - FLOOR_R + Math.sqrt(FLOOR_R * FLOOR_R - map.podium[0] ** 2 - map.podium[2] ** 2), map.podium[2]);
    surfaceAt = () => 0;
  } else if (st) {
    up = new THREE.Vector3(...st.ay);
    const frame = new THREE.Matrix4().makeBasis(new THREE.Vector3(...st.ax), up, new THREE.Vector3(...st.az)).setPosition(...st.c);
    // en el lado de la tapa que da a la cámara (el atraque queda detrás del podio), sin pisar el mástil ni los radiadores
    const hubC = new THREE.Vector3(...st.c), inv = new THREE.Matrix4().copy(frame).invert();
    const fl = planet.clone().sub(hubC).projectOnPlane(up).normalize().add(hubC).applyMatrix4(inv);   // dirección al planeta en local
    const want = Math.atan2(fl.z, fl.x) + Math.PI;
    const bad = [0, ...[0, 1, 2, 3].map(k => k * Math.PI / 2 + 1.2)];   // mástil (eje X local) y radiadores
    let ang = want;
    for (const d of [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1]) {
      const t = want + d;
      if (bad.every(x => Math.abs(Math.atan2(Math.sin(t - x), Math.cos(t - x))) > 0.45)) { ang = t; break; }
    }
    center = new THREE.Vector3(Math.cos(ang) * 4.6, st.hub.H, Math.sin(ang) * 4.6).applyMatrix4(frame);
    surfaceAt = () => 0;   // la tapa es plana
  } else {
    const rock = ROCKS[0];
    up = new THREE.Vector3(0, 1, 0);
    center = new THREE.Vector3(...rock.c).addScaledVector(up, rock.r);
    // la roca de TRELLIS no es una esfera perfecta: se busca la superficie real bajo cada pedestal
    const rc = new THREE.Raycaster();
    surfaceAt = pt => {
      if (!rock.mesh) return 0;
      rock.mesh.updateMatrixWorld(true);
      rc.set(pt.clone().addScaledVector(up, 6), up.clone().negate()); rc.far = 14;
      const hit = rc.intersectObject(rock.mesh, true)[0];
      return hit ? hit.point.clone().sub(pt).dot(up) : 0;
    };
  }
  const fwd = planet.clone().sub(center).projectOnPlane(up).normalize();   // de la cámara hacia el podio (y el planeta)
  const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
  return { center, up, fwd, right, surfaceAt, platform };
}
function buildPodium(results) {
  clearPodium();
  const spot = podiumSpot = computePodiumSpot();
  const { up, right, fwd } = spot;
  // podio clásico: tres bloques pegados, el 1º en el centro y más alto, con su número delante
  const W = 1.5, D = 1.5, sink = 1.6;
  const slots = [[0, 1.15], [-W, 0.8], [W, 0.5]];   // [desplazamiento lateral, altura] de 1º, 2º y 3º
  const rims = ['#ffcf5a', '#cfdbe8', '#e09a62'];
  // base x = derecha, y = arriba, z = hacia la cámara
  const blockQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate()));
  const faceQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, fwd), up, fwd));
  // metal pintado con paneles, remaches y bordes gastados (no color plano)
  const side = applyDetail(new THREE.MeshPhysicalMaterial({ color: '#2a3560', roughness: 0.38, metalness: 0.65, clearcoat: 0.4, clearcoatRoughness: 0.3, envMapIntensity: 1.3 }),
    { ch: 'g', scale: 1.1, bump: 2.4, cavity: 0.75, wear: 0.45 });
  const topMat = applyDetail(new THREE.MeshPhysicalMaterial({ color: '#36447a', roughness: 0.32, metalness: 0.55, clearcoat: 0.5, envMapIntensity: 1.3 }),
    { ch: 'g', scale: 1.6, bump: 2, cavity: 0.6, wear: 0.4 });
  // a la altura del punto más alto del suelo: ningún bloque queda enterrado y por abajo se hunden en la roca
  const ground = Math.max(...slots.map(([lat]) => spot.surfaceAt(spot.center.clone().addScaledVector(right, lat))));
  const frontTex = (i, h) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round(256 * (h + sink) / W);
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, '#34407a'); g.addColorStop(1, '#141a38');
    c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = rims[i]; c.fillRect(0, 0, cv.width, 10);
    const numY = 256 * h / W * 0.55;                       // el número en la parte visible (sobre el suelo)
    c.font = `900 ${Math.min(150, 256 * h / W * 0.8)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 10; c.strokeStyle = 'rgba(5,10,25,.6)'; c.strokeText(String(i + 1), 128, numY + 6);
    c.fillStyle = rims[i]; c.fillText(String(i + 1), 128, numY + 6);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  results.slice(0, 3).forEach((p, i) => {
    const [lat, h] = slots[i];
    const foot = spot.center.clone().addScaledVector(right, lat).addScaledVector(up, ground);
    const ft = frontTex(i, h);
    const front = new THREE.MeshStandardMaterial({ map: ft, emissiveMap: ft, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.5, metalness: 0.3 });
    const block = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, h + sink, D), [side, side, topMat, side, front, side]);
    block.position.copy(foot).addScaledVector(up, (h - sink) / 2); block.quaternion.copy(blockQ);
    block.castShadow = true; block.receiveShadow = true; podium.add(block);
    // canto de color alrededor de la cara de arriba
    const trimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(rims[i]).multiplyScalar(0.9), toneMapped: false });
    for (const [sx, sz, ox, oz] of [[W + 0.02, 0.07, 0, D / 2], [W + 0.02, 0.07, 0, -D / 2], [0.07, D, -W / 2, 0], [0.07, D, W / 2, 0]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.07, sz), trimMat);
      bar.position.copy(foot).addScaledVector(up, h).addScaledVector(right, ox).addScaledVector(fwd, -oz); bar.quaternion.copy(blockQ); podium.add(bar);
    }
    const top = h;
    const info = room.players.find(q => q.id === p.id) || p;
    const av = makeAvatar(info.species || p.species || 'astro', p.color, p.name, info.accessory || p.accessory);
    av.base = foot.clone().addScaledVector(up, top + 0.69); av.root.position.copy(av.base); av.noAim = true;
    av.faceQ = faceQ; av.up = up; setGunLook(av, info.weapon || 'blaster'); av.skin = info.skin; av.trail = info.trail;
    av.root.scale.setScalar(0.8);
    av.baseEmote = i === 0 ? 'win' : 'happy'; av.pid = p.id; av.ch.setEmote(av.baseEmote, 999);
    if (av.marker) av.marker.visible = false;   // en el podio no hace falta el triángulo de rival
    if (av.tag) av.tag.visible = settings.names !== 'off';
    av.place = i;
    podiumAvs.push(av);
  });
  if (spot.platform) {   // plataforma flotante hexagonal bajo el podio (tapa lo que asoma por debajo de los bloques)
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.2, 2, 6), [side, topMat, side]);
    deck.position.copy(spot.center).addScaledVector(up, ground - 1.02); deck.quaternion.copy(blockQ); deck.rotateY(Math.PI / 6);
    deck.receiveShadow = true; podium.add(deck);
    const glow = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.06, 6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#6ff3ff').multiplyScalar(1.4), toneMapped: false }));
    glow.position.copy(spot.center).addScaledVector(up, ground - 0.05); glow.rotation.set(Math.PI / 2, 0, Math.PI / 6); podium.add(glow);
  }
  if (!podium.parent) game.scene.add(podium);
  podium.visible = true;
}
function clearPodium() {
  for (const av of podiumAvs) disposeAvatar(av);
  podiumAvs = [];
  podium.clear(); podium.visible = false;
}

// ---------- plataforma de exhibición del lobby ----------
const STAGE_CAM = new THREE.Vector3(-120, 30, -150);   // fuera del campo de asteroides
// el astronauta un poco girado respecto al planeta, para que el planeta quede arriba a un lado y no detrás
const STAGE_POS = STAGE_CAM.clone().add(new THREE.Vector3(-640, 230, -950).normalize()
  .applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.42).add(new THREE.Vector3(0, -0.2, 0)).normalize().multiplyScalar(7.5));
const stage = new THREE.Group();
const stageLight = new THREE.PointLight('#8fd8ff', 2.6, 7, 2);
{
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, 0.28, 6),
    applyDetail(new THREE.MeshPhysicalMaterial({ color: '#28345f', roughness: 0.32, metalness: 0.7, clearcoat: 0.8, clearcoatRoughness: 0.2 }), { ch: 'g', scale: 2.2, bump: 2.2, cavity: 0.7, wear: 0.4 }));
  base.receiveShadow = true; stage.add(base);
  // superficie de la plataforma: rejilla metálica clara con relieve (antes un color liso)
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.05, 6), applyDetail(new THREE.MeshPhysicalMaterial({ color: '#c9d8ec', roughness: 0.35, metalness: 0.55, clearcoat: 0.6 }), { ch: 'g', scale: 3, bump: 2.6, cavity: 0.8, wear: 0.3 }));
  top.position.y = 0.16; stage.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.04, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#6ff3ff').multiplyScalar(1.2), toneMapped: false }));
  rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 6; rim.position.y = 0.05; stage.add(rim);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.5, 1.1, 6, 1, true), new THREE.MeshBasicMaterial({ color: '#6ff3ff', transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  beam.position.y = -0.7; stage.add(beam);
  stage.position.copy(STAGE_POS).add(new THREE.Vector3(0, -1.15, 0));
  game.scene.add(stage);
  // luz de contorno: va suelta en la escena y nunca se oculta (solo se apaga). Si se escondía con la plataforma,
  // cambiaba el número de luces y three.js recompilaba TODOS los materiales: era el parón al empezar la partida.
  stageLight.position.copy(stage.position).add(new THREE.Vector3(-1.8, 2.2, -2.2));
  game.scene.add(stageLight);
}

// ============================================================ interfaz
let audioReady = false;
addEventListener('pointerdown', () => {
  if (audioReady) return;
  audioReady = true; S.init(); S.setMuted(!settings.sound); applyAudio(); renderScreens();
}, { capture: true });
let spread = 0, lastHud = performance.now(), lastAttacker = null, lastAttackerT = 0;

// ============================================================ entrenamiento
// Una sala propia sin bots: ocho pasos cortos que se superan haciéndolos. Se puede saltar cada paso con Intro.
let tut = null;
const tutKey = (...acts) => acts.map(a => `<kbd>${keyName(settings.binds[a][0])}</kbd>`).join(' ');
const tutSay = (touch, keysText) => (touchMode ? touch : keysText);
// sitio libre y a la vista, a una distancia: de frente si se puede
function tutSpot(dist, from = me.pos, side = 0, up = 0) {
  for (let k = 0; k < 60; k++) {
    const d = new THREE.Vector3(side + (Math.random() - 0.5) * k * 0.06, up + (Math.random() - 0.5) * k * 0.05, -1).normalize().applyQuaternion(me.quat);
    const p = from.clone().addScaledVector(d, dist);
    if (p.length() < map.radius - 8 && nearestSurface(ROCKS, p.toArray()).d > 3 && !segAsteroids(ROCKS, from.toArray(), p.toArray())) return p;
  }
  return from.clone().multiplyScalar(0.5);
}
let tutRingGeo = null;
function tutRing(p, look) {
  tutRingGeo = tutRingGeo || new THREE.TorusGeometry(2.6, 0.16, 10, 48);
  const r = new THREE.Mesh(tutRingGeo, glowMat('#6ff3ff', 0.9));
  r.position.copy(p); r.lookAt(look); game.scene.add(r); return r;
}
const tutDummy = () => [...others.values()].find(x => x.info && x.info.name === 'Diana');
const TUT = [
  { title: 'Toma el control', text: () => 'Haz clic en la pantalla para mirar con el ratón.', skip: () => touchMode, done: () => controlling() },
  { title: 'Muévete sin gravedad',
    text: () => tutSay('Joystick izquierdo para moverte y joystick derecho para mirar. «Subir» y «Bajar» al lado. Atraviesa los 3 aros.', `${tutKey('forward', 'left', 'back', 'right')} para volar. ${tutKey('up')} sube y ${tutKey('down')} baja. Atraviesa los 3 aros.`),
    start(t) { let from = me.pos.clone(); t.rings = [[12, 0, 0], [12, 0.35, 0.25], [12, -0.3, 0.3]].map(([d, s, u]) => { const p = tutSpot(d, from, s, u), r = tutRing(p, from); from = p; return r; }); t.n = 0; },
    tick(t) { const r = t.rings[t.n]; if (r && me.pos.distanceTo(r.position) < 3.2) { r.visible = false; t.n++; S.play('hitmark'); burst(r.position, { count: 16, speed: 7, size: 0.35, life: 0.4, gravity: 0, color: ['#6ff3ff', '#ffffff'], up: 0 }); } t.rings.forEach((x, i) => { x.material = glowMat('#6ff3ff', i === t.n ? 0.9 : 0.25); }); return t.n / 3; },
    mark: t => t.rings[t.n] && t.rings[t.n].position, end(t) { for (const r of t.rings) game.scene.remove(r); } },
  { title: 'Acelera', text: () => tutSay('Empuja el joystick izquierdo más allá del borde para ir a toda velocidad. Gasta combustible y se recarga solo.', `Mantén ${tutKey('sprint')} mientras vuelas. Gasta combustible y se recarga solo.`),
    tick(t, dt) { t.s = (t.s || 0) + (me.sprinting ? dt : 0); return t.s; } },
  { title: 'Agárrate a una roca',
    text: t => t.held ? tutSay('Pulsa «Subir» para salir impulsado.', `Pulsa ${tutKey('up')} para salir impulsado.`) : tutSay('Acércate a la roca marcada y pulsa «Agarrar».', `Acércate a la roca marcada y pulsa ${tutKey('grab')}. Agarrado apuntas mejor.`),
    tick(t) { if (me.grab && !me.grab.target) t.held = true; return t.held && !me.grab ? 1 : t.held ? 0.5 : 0; },
    mark: t => { if (t.held) return null; const n = nearestSurface(ROCKS, me.pos.toArray()); return n.point && new THREE.Vector3(...n.point); } },
  { title: 'Derriba a la diana', text: () => tutSay('«Apuntar» acerca la vista. Mantén «Disparar» hasta derribarla.', 'Clic derecho para apuntar y clic izquierdo para disparar. A la cabeza hace el doble de daño.'),
    start() { sendMsg({ t: 'dummy', p: tutSpot(18).toArray().map(r2) }); },
    tick(t) { const o = tutDummy(); if (o && o.alive) { t.seen = true; return (1 - o.hp / MAX_HP) * 0.95; } return t.seen ? 1 : 0; },
    mark: () => { const o = tutDummy(); return o && o.alive && o.av.root.position; } },
  { title: 'Cambia de arma', text: () => tutSay('Llevas una sola. Toca el engranaje de arriba y elige otra en la Armería.', 'Llevas una sola. Pulsa <kbd>Esc</kbd> y elige otra en Ajustes, en la Armería.'),
    start(t) { t.w = me.curW; }, done: t => me.curW !== t.w },
  { title: 'Usa tu habilidad', text: () => tutSay(`Toca «${(ABILITIES[me.loadout.ability]?.name || 'Carga').split(' ')[0]}».`, `Pulsa ${tutKey('charge')}. Tarda unos segundos en volver a estar lista.`), done: () => me.specialReadyAt > performance.now() },
  { title: 'Coge la cápsula', text: () => 'Pasa por encima. Las hay de <b class="c-hp">vida</b>, <b class="c-sh">escudo</b> y <b class="c-dm">daño doble</b>.',
    start() { tut.cap = false; sendMsg({ t: 'trainCap', p: tutSpot(16).toArray().map(r2) }); }, done: () => tut.cap, mark: () => capVis[0] && capVis[0].mesh && capVis[0].mesh.position },
];
function tutStep(i) {
  const old = TUT[tut.i]; if (old && old.end && tut.d) old.end(tut.d);
  tut.i = i; tut.d = {}; tut.html = '';
  const st = TUT[i];
  if (!st) {   // terminado
    localSet('gc-entrenado', '1'); $('tut').hidden = true; $('tutMark').hidden = true;
    showBanner('¡Listo para jugar!', 'Vuelves al menú', true);
    tut.out = setTimeout(() => { if (tut && room && room.training) { leaveMatch(); $('playHint').textContent = 'Entrenamiento completado. Ya puedes buscar partida.'; } }, 3000);
    return;
  }
  if (st.skip && st.skip()) return tutStep(i + 1);
  if (st.start) st.start(tut.d);
  $('tutNum').textContent = `${i + 1} de ${TUT.length}`; $('tutTitle').textContent = st.title;
  $('tutSkip').textContent = touchMode ? 'Saltar' : 'Intro: saltar paso';
}
function endTut() {
  if (!tut) return;
  const st = TUT[tut.i]; if (st && st.end && tut.d) st.end(tut.d);
  clearTimeout(tut.out); tut = null; $('tut').hidden = true; $('tut').classList.remove('ok'); $('tutMark').hidden = true; $('hud').classList.remove('training');
}
const tutSkip = () => { if (tut && TUT[tut.i] && !tut.okAt) tutStep(tut.i + 1); };
$('tutSkip').addEventListener('click', tutSkip);
addEventListener('keydown', e => { if (e.code === 'Enter' && !e.repeat && tut && $('settingsModal').hidden) tutSkip(); });
game.update(dt => {
  if (!room || !room.training || room.state !== 'playing' || !me.alive || matchLoading || loader.visible) return;
  if (!tut) { tut = { i: -1, d: null }; $('tut').hidden = false; $('hud').classList.add('training'); tutStep(0); }
  const st = TUT[tut.i]; if (!st) return;
  const html = st.text(tut.d); if (html !== tut.html) { tut.html = html; $('tutText').innerHTML = html; }
  const k = tut.okAt ? 1 : Math.min(1, st.tick ? st.tick(tut.d, dt) : st.done(tut.d) ? 1 : 0);
  $('tutFill').style.transform = `scaleX(${k})`;
  if (k >= 1 && !tut.okAt) { tut.okAt = performance.now(); $('tut').classList.add('ok'); S.play('headshot'); }   // se ve un momento el «hecho»
  if (tut.okAt && performance.now() - tut.okAt > 700) { tut.okAt = 0; $('tut').classList.remove('ok'); tutStep(tut.i + 1); return; }
  // señal hacia el objetivo: sobre él si se ve, o en el borde de la pantalla
  const p = !tut.okAt && st.mark && st.mark(tut.d), el = $('tutMark'); el.hidden = !p;
  if (!p) return;
  const v = p.clone().applyMatrix4(game.camera.matrixWorldInverse), behind = v.z > 0;
  v.applyMatrix4(game.camera.projectionMatrix);
  let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
  const off = behind || Math.abs(x) > 0.86 || Math.abs(y) > 0.7;
  if (off) { const s = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.7) || 1; x /= s; y /= s; }
  el.style.transform = `translate(${(x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - y * 0.5) * innerHeight}px)`;
  el.classList.toggle('off', off); el.style.setProperty('--a', `${Math.atan2(x * innerWidth, y * innerHeight)}rad`);
  el.lastElementChild.textContent = `${Math.round(p.distanceTo(me.pos))} m`;
}, 44);

// cartel grande en el centro (derribos, rachas, multiderribos)
let bannerTimer = null;
function showBanner(title, sub = '', big = false) {
  const el = $('banner');
  $('bannerTitle').textContent = title; $('bannerSub').textContent = sub;
  el.classList.toggle('big', big);
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { el.hidden = true; }, 1800);
  if (big) S.play('streak');
}

// flechas en el borde de la pantalla hacia los rivales cercanos que no se ven
const arrowEls = [];
function renderArrows() {
  const cam = game.camera, list = [];
  if (me.alive) for (const o of others.values()) {
    if (!o.alive || (isCoop() && !isEnemy(o))) continue;
    const d = o.av.root.position.distanceTo(me.pos);
    if (d < (lastAliens() ? 250 : 70)) list.push([d, o]);
  }
  list.sort((a, b) => a[0] - b[0]);
  let n = 0;
  for (const [d, o] of list.slice(0, 5)) {
    const v = o.av.root.position.clone().project(cam);
    const behind = v.z > 1;
    let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
    if (!behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.88) continue;   // ya se ve en pantalla
    const a = Math.atan2(y, x);
    if (!arrowEls[n]) { const e = document.createElement('div'); e.className = 'rarrow'; $('arrows').appendChild(e); arrowEls.push(e); }
    const e = arrowEls[n++];
    const px = innerWidth / 2 + Math.cos(a) * innerWidth * 0.43, py = innerHeight / 2 - Math.sin(a) * innerHeight * 0.4;
    e.style.left = `${px - 11}px`; e.style.top = `${py - 11}px`;
    e.style.transform = `rotate(${Math.PI / 2 - a}rad)`;
    e.style.opacity = String(0.45 + 0.55 * Math.max(0, 1 - d / 70));
    e.hidden = false;
  }
  for (let i = n; i < arrowEls.length; i++) arrowEls[i].hidden = true;
}

// panel con el nombre y la vida de quien te ha disparado (4 s tras el último golpe)
function renderAttacker(now) {
  const o = others.get(lastAttacker), el = $('attacker');
  const on = o && me.alive && now - lastAttackerT < 4000;
  el.hidden = !on;
  if (!on) return;
  $('atkDot').style.background = o.info.color;
  $('atkName').textContent = o.info.name;
  const hp = o.alive ? Math.max(0, o.hp) : 0;
  $('atkFill').style.transform = `scaleX(${hp / (o.info.mh || MAX_HP)})`;
  $('atkHp').textContent = o.alive ? Math.ceil(hp) : 'derribado';
}

function show(which) {   // 'lobby' | 'hud' | 'results'
  if (which !== 'lobby' && curTab !== 'play') setTab('play');   // al empezar la partida se cierra la pantalla de ajustes del lobby
  $('lobby').hidden = which !== 'lobby';
  $('results').hidden = which !== 'results';
  $('hud').hidden = which !== 'hud';
  if (which !== 'hud') { $('death').hidden = true; $('board').hidden = true; }
}

let endedAt = 0;
function renderScreens() {
  buildModeVisuals();
  if (!room || room.state !== 'ended') { if (endedAt) clearPodium(); endedAt = 0; }
  // música: tranquila en el lobby, intensa en la partida (empieza tras el primer clic, por las reglas del navegador)
  if (audioReady) S.music(room && room.state === 'playing' ? null : 'menu');   // en partida, sin música
  if (!room || room.state === 'lobby') {
    show('lobby');
    const inRoom = !!room, btn = $('playBtn');
    $('trainBtn').hidden = inRoom; $('trainBtn').classList.toggle('first', !localGet('gc-entrenado'));
    $('joinBox').hidden = inRoom; $('roomBox').hidden = !inRoom; $('nameIn').disabled = inRoom;
    if (!inRoom) {
      const pub = playKind === 'public';
      $('setMap').disabled = false; $('setMap').value = lobbyMap;   // antes de entrar se puede elegir el mapa (en privadas)
      $('mapCard').classList.toggle('rotating', pub); $('mapStep').hidden = pub;
      $('mapName').textContent = pub ? 'Los mapas van rotando' : mapLabel(lobbyMap);
      btn.disabled = false; btn.textContent = pub ? 'Buscar partida' : 'Crear sala';
      $('playHint').textContent = pub ? `${MODES[publicMode].name} · partida pública` : 'Crea una sala y pasa el código, o únete con el de un amigo.';
      return;
    }
    $('mapCard').classList.toggle('rotating', !!room.public); $('mapStep').hidden = true;
    $('roomTitle').textContent = room.public ? `Pública · ${MODES[room.settings.mode].name}` : 'Sala privada';
    $('codeBox').hidden = !!room.public; $('codeVal').textContent = room.code;
    $('hostNote').hidden = room.hostId !== me.id || room.training;
    const humansIn = room.players.filter(p => !p.bot).length;
    $('rosterHead').innerHTML = `Jugadores <span>${humansIn} / ${room.settings.maxPlayers}</span>`;
    const teamed = MODES[room.settings.mode]?.team && !isCoop();
    const order = teamed ? [...room.players].sort((a, b) => (a.team || '').localeCompare(b.team || '')) : room.players;
    $('roster').innerHTML = order.map(p => `<li class="${teamed && p.team ? 'teamed' : ''}" style="${teamed && p.team ? `--t:${teamColor(p.team)}` : ''}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}<span class="tag">${SPECIES_NAMES[p.species] || ''}${p.id === room.adminId ? ' · admin' : ''}</span>${teamed && p.team ? `<span class="teamChip" style="--t:${teamColor(p.team)}">${TEAMS[p.team].name}</span>` : ''}</li>`).join('');
    $('teamBox').hidden = !teamed;
    if (teamed) $('teamBtn').textContent = `Cambiar al equipo ${myTeam() === 'red' ? 'Azul' : 'Rojo'}`;
    const admin = room.adminId === me.id, s = room.settings;
    $('settingsBox').hidden = !admin; $('setMap').disabled = !admin;
    $('setMode').value = s.mode || 'ffa';
    $('killRow').hidden = isCoop() || isGun(); $('minRow').hidden = isCoop();   // en las oleadas no se gana por derribos ni por tiempo
    $('setDiff').value = s.difficulty || 'normal'; $('setDiff').disabled = !s.bots; $('setCaps').checked = s.caps !== false;
    $('setBots').checked = s.bots; $('setMax').value = s.maxPlayers; $('setKills').value = s.killTarget; $('setMin').value = s.minutes; $('setMap').value = mapChoice(s);
    $('maxOut').textContent = s.maxPlayers; $('killOut').textContent = s.killTarget; $('minOut').textContent = s.minutes + ' min';
    $('mapName').textContent = mapLabel(mapChoice(s));
    $('mapImg').alt = `Vista del mapa ${MAPS[s.map].name} desde arriba`;
    $('settingsRead').textContent = admin ? '' :
      `${MODES[s.mode || 'ffa'].name} · hasta ${s.maxPlayers} jugadores${s.bots ? ` (bots en ${(DIFFICULTY[s.difficulty] || DIFFICULTY.normal).name.toLowerCase()})` : ' (sin bots)'} · ${modeGoal(s).text.toLowerCase()} · ${isCoop() ? WAVES.minutes : s.minutes} min`;
    if (room.public) { updatePublicCountdown(); return; }
    btn.disabled = !admin; btn.textContent = admin ? 'Empezar' : 'Esperando al admin';
    $('playHint').textContent = admin
      ? `${room.players.length} en la sala${s.bots ? ` · los bots rellenan hasta ${isCoop() ? WAVES.allies : s.maxPlayers}` : ''}`
      : 'El admin empezará la partida.';
  } else if (room.state === 'playing') {
    show('hud');
    $('goal').textContent = modeGoal(room.settings).text;
    updateTeamHud();
  } else if (room.state === 'ended') {
    show(replayOn() ? 'none' : 'results');
    $('rMap').textContent = `Informe de combate · ${MAPS[room.settings.map]?.name || ''}`;
    const r = room.results || [];
    const meIdx = r.findIndex(p => p.id === me.id), mine = r[meIdx];
    const wt = room.winnerTeam, teamGame = MODES[room.settings.mode]?.team && !isCoop();
    const won = isCoop() ? !!room.wave?.won : teamGame ? wt === mine?.team : meIdx === 0;
    if (isCoop()) {
      const w = room.wave || { n: 0, total: 0 };
      $('winner').textContent = won ? '¡Victoria!' : 'Derrota';
      $('resultsSub').textContent = won ? `Habéis superado las ${w.total} oleadas y derrotado a la Reina abisal.` : `Habéis llegado a la oleada ${w.n} de ${w.total}.`;
    } else if (teamGame) {
      const sc = room.score || { red: 0, blue: 0 };
      $('winner').textContent = wt === 'draw' ? 'Empate' : won ? '¡Victoria!' : `Gana el equipo ${teamName(wt)}`;
      $('resultsSub').textContent = `${MODES[room.settings.mode].name}: Rojo ${Math.floor(sc.red)} – ${Math.floor(sc.blue)} Azul${mine ? ` · tu equipo: ${teamName(mine.team)}` : ''}`;
    } else {
      $('winner').textContent = r[0] ? (won ? '¡Victoria!' : `Gana ${r[0].name}`) : 'Fin de la partida';
      $('resultsSub').textContent = mine && isGun() ? (won ? `Has pasado por las ${GUN_ORDER.length} armas.` : `Puesto ${meIdx + 1} de ${r.length}: llegaste a la ${Math.min(GUN_ORDER.length, (mine.gl || 0) + 1)}.ª arma.`) : mine ? (won ? `Primero con ${mine.kills} derribos.` : `Has quedado en el puesto ${meIdx + 1} de ${r.length}.`) : '';
    }
    $('winner').classList.toggle('win', won);
    $('myStats').innerHTML = mine ? [
      ['Puesto', `${meIdx + 1}º`], ['Derribos', mine.kills], ['Asistencias', mine.assists || 0], ['Caídas', mine.deaths], ['Mejor racha', mine.best || 0],
    ].map(([k, v]) => `<div><b>${v}</b><small>${k}</small></div>`).join('') : '';
    // cada fila lleva el retrato del personaje (la misma foto que en la Taquilla) con su color de traje alrededor
    $('resultsTable').innerHTML = '<li class="head"><span></span><span>Piloto</span><span class="num">Derrib.</span><span class="num">Asist.</span><span class="num">Caídas</span></li>' +
      r.map((p, i) => {
        const key = lookKey(p.species, p.color, p.accessory || 'none'), url = thumbs.get(key);
        return `<li class="${p.id === me.id ? 'me' : ''}${p.team ? ' t-' + p.team : ''}" style="${p.team ? `--t:${teamColor(p.team)}` : ''}"><span class="pos">${i + 1}</span><span class="who"><span class="rface" data-key="${key}" style="--c:${p.color}">${url ? `<img alt="" src="${url}">` : ''}</span><span>${esc(p.name)}${p.bot ? ' <small>bot</small>' : ''}</span></span><span class="num">${p.kills}</span><span class="num">${p.assists || 0}</span><span class="num">${p.deaths}</span></li>`;
      }).join('');
    for (const p of r) wantThumb(lookKey(p.species, p.color, p.accessory || 'none'));
    if (!endedAt && !replayOn()) { endedAt = performance.now(); buildPodium(r); }
  }
}

function renderBoard() {
  if (!room) return;
  const ps = room.players.filter(p => !p.al).sort((a, b) => (a.team || '').localeCompare(b.team || '') || b.kills - a.kills || a.deaths - b.deaths);
  $('boardTable').innerHTML = '<tr><th>Jugador</th><th class="n">Derribos</th><th class="n">Asist.</th><th class="n">Caídas</th></tr>' +
    ps.map(p => `<tr class="${p.id === me.id ? 'me' : ''}"><td>${p.team && !isCoop() ? `<span class="teamChip" style="--t:${teamColor(p.team)};margin:0 8px 0 0">${TEAMS[p.team].name}</span>` : ''}<span class="dot" style="background:${p.color};vertical-align:middle;margin-right:8px"></span>${esc(p.name)}${p.bot ? ' <small>(bot)</small>' : ''}</td><td class="n">${p.kills}</td><td class="n">${p.assists || 0}</td><td class="n">${p.deaths}</td></tr>`).join('');
}

// ============================================================ modos de juego y equipos (cliente)
const isTeamRoom = () => !!(room && MODES[room.settings.mode] && MODES[room.settings.mode].team);
// en las oleadas, los tres últimos alienígenas se marcan aunque estén detrás de una roca
const lastAliens = () => isCoop() && !!modeState?.w && modeState.w[2] <= 3;
const isGun = () => !!(room && room.settings.mode === 'gun');
const isCoop = () => !!(room && MODES[room.settings.mode]?.coop);
const teamOfId = id => (room && room.players.find(p => p.id === id)?.team) || null;
const myTeam = () => teamOfId(me.id);
const isEnemy = o => !isTeamRoom() || !o.info || !o.info.team || o.info.team !== myTeam();
const teamName = t => (TEAMS[t] ? TEAMS[t].name : '');
let modeState = null;   // lo último que mandó el servidor: { s: [rojo, azul], f: [[estado, x, y, z, portador] x2] }

// ---- objetos del modo en el mapa: bases y banderas ----
const modeGroup = new THREE.Group(); modeGroup.name = 'modo'; game.scene.add(modeGroup);
let modeKey = '', flagVis = null;
// indicador que se ve a través de las paredes (zona y banderas): icono blanco que se tiñe del color que toque
function beacon(label, icon) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const c = cv.getContext('2d');
  c.textAlign = 'center'; c.lineJoin = 'round';
  c.font = '900 64px system-ui, sans-serif'; c.lineWidth = 10; c.strokeStyle = 'rgba(5,10,25,0.85)';
  c.strokeText(icon, 128, 62); c.fillStyle = '#fff'; c.fillText(icon, 128, 62);
  c.font = '800 30px system-ui, sans-serif'; c.lineWidth = 8;
  c.strokeText(label, 128, 108); c.fillText(label, 128, 108);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, toneMapped: false }));
  sp.scale.set(0.16, 0.08, 1); sp.renderOrder = 999;
  return sp;
}
function buildModeVisuals() {
  const key = room && room.state !== 'ended' ? `${room.settings.mode}|${currentMapId}|${myTeam()}` : '';
  if (key === modeKey) return;
  modeKey = key;
  for (const o of [...modeGroup.children]) { modeGroup.remove(o); o.traverse(x => { if (x.geometry) x.geometry.dispose(); }); }
  flagVis = null;
  if (!room) return;
  const mode = room.settings.mode;
  if (mode === 'ctf') {
    flagVis = {};
    for (const t of ['red', 'blue']) {
      const col = new THREE.Color(teamColor(t)), b = map.bases[t];
      // base: plataforma hexagonal con aro y un haz de luz del color del equipo
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3, 0.5, 6), new THREE.MeshStandardMaterial({ color: '#2b3245', metalness: 0.6, roughness: 0.4 }));
      pad.position.set(b[0], b[1] - 1.6, b[2]); modeGroup.add(pad);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.08, 6, 6), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.2), toneMapped: false }));
      rim.position.set(b[0], b[1] - 1.3, b[2]); rim.rotation.set(Math.PI / 2, 0, Math.PI / 6); modeGroup.add(rim);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2.4, 22, 6, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      beam.position.set(b[0], b[1] + 9.5, b[2]); modeGroup.add(beam);
      // bandera: mástil y tela que ondea
      const flag = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), new THREE.MeshStandardMaterial({ color: '#d7dbe2', metalness: 0.8, roughness: 0.3 }));
      pole.position.y = 0.2; flag.add(pole);
      const clothGeo = new THREE.PlaneGeometry(1.3, 0.8, 12, 4); clothGeo.translate(0.65, 0, 0);
      const cloth = new THREE.Mesh(clothGeo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.7 }));
      cloth.position.y = 1.0; flag.add(cloth);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.3), toneMapped: false }));
      tip.position.y = 1.45; flag.add(tip);
      const tag = beacon(t === myTeam() ? 'DEFIENDE' : 'ROBA', '⚑'); tag.material.color.set(col); tag.position.y = 2.6; flag.add(tag);
      flag.position.set(...b); modeGroup.add(flag);
      flagVis[t] = { flag, cloth, base0: clothGeo.attributes.position.array.slice() };
    }
  }
}
// cada fotograma: banderas en su sitio, caídas o llevadas por alguien
game.update(dt => {
  if (flagVis && modeState && modeState.f) {
    ['red', 'blue'].forEach((t, i) => {
      const [st, x, y, z, carrier] = modeState.f[i], v = flagVis[t];
      if (st === 1) {   // la lleva alguien: encima de su espalda
        const holder = carrier === me.id ? (me.avatar && me.avatar.root) : others.get(carrier)?.av.root;
        v.flag.visible = !(carrier === me.id && me.avatar && !me.avatar.root.visible);   // en primera persona no tapa la vista
        if (holder) { v.flag.position.copy(holder.position).add(new THREE.Vector3(0, 0.9, 0).applyQuaternion(holder.quaternion)); v.flag.quaternion.copy(holder.quaternion); }
        else v.flag.position.set(x, y, z);
      } else { v.flag.visible = true; v.flag.position.set(x, y + (st === 2 ? 0.3 : 0), z); v.flag.quaternion.identity(); v.flag.rotation.y = game.time * 0.6; }
      // ondear la tela
      const pos = v.cloth.geometry.attributes.position;
      for (let j = 0; j < pos.count; j++) { const px = v.base0[j * 3]; pos.setZ(j, Math.sin(px * 4 - game.time * 6 + i) * 0.12 * px); }
      pos.needsUpdate = true;
    });
  }
}, 42);

// ---- marcador del HUD ----
function updateTeamHud() {
  // oleadas: en qué oleada vais, cuántos alienígenas quedan, las vidas del equipo y la vida de la reina
  const wv = isCoop() && modeState && modeState.w;
  const gun = isGun() && room.state === 'playing' && playerInfo(me.id);
  const swapBtn = document.querySelector('.tb.swap'); if (swapBtn) swapBtn.style.display = isGun() ? 'none' : '';
  $('waveBox').hidden = !wv && !gun; $('bossBar').hidden = !(wv && wv[6]);
  if (gun) {   // carrera de armas: cuál llevas y cuál viene
    const i = Math.min(gun.gl || 0, GUN_ORDER.length - 1), nx = GUN_ORDER[i + 1];
    $('waveBox').innerHTML = `<b>Arma ${i + 1} de ${GUN_ORDER.length}</b><span>${nx ? `Siguiente: ${WEAPONS[nx].name}` : '¡Última arma!'}</span>`;
  }
  if (wv) {
    const [n, total, left, lives, rest, bhp, bmax] = wv;
    $('waveBox').innerHTML = `<b>${n ? (n === total ? 'Oleada final' : `Oleada ${n} de ${total}`) : 'Preparaos'}</b><span>${rest ? `Siguiente en ${rest} s` : `${left} ${left === 1 ? 'alienígena' : 'alienígenas'}`}</span><span>${lives} ${lives === 1 ? 'vida' : 'vidas'}</span>`;
    if (bmax) $('bossFill').style.transform = `scaleX(${bhp / bmax})`;
  }
  const box = $('teamScore');
  if (!isTeamRoom() || isCoop() || !modeState) { box.hidden = true; return; }
  box.hidden = false;
  $('scRed').textContent = modeState.s[0]; $('scBlue').textContent = modeState.s[1];
  const mt = myTeam();
  $('scRed').classList.toggle('mine', mt === 'red'); $('scBlue').classList.toggle('mine', mt === 'blue');
  const mid = $('scMid'); mid.className = '';
  if (room.settings.mode === 'ctf' && modeState.f) {
    const st = s => ['en base', 'robada', 'caída'][s];
    mid.innerHTML = `<span style="color:var(--team-red)">${st(modeState.f[0][0])}</span><br><span style="color:var(--team-blue)">${st(modeState.f[1][0])}</span>`;
  } else mid.textContent = 'vs';
}
// avisos de bandera
function onFlag(m) {
  const who = m.by === me.id ? 'Tú' : playerInfo(m.by)?.name || 'Alguien';
  const flagOf = `la bandera ${m.team === 'red' ? 'roja' : 'azul'}`;
  const mine = m.team === myTeam();
  const txt = { take: `${who} roba ${flagOf}`, drop: `${who} suelta ${flagOf}`, return: m.by ? `${who} devuelve ${flagOf}` : `${flagOf[0].toUpperCase() + flagOf.slice(1)} vuelve a su base`, cap: `¡${who} captura ${flagOf}!` }[m.ev];
  const li = document.createElement('li'); li.textContent = txt; li.className = 'ev';
  $('feed').prepend(li); setTimeout(() => li.remove(), 6000);
  if (m.ev === 'cap' && m.by === me.id) { dailyProgress('flag', 1); achFlag(); }
  if (m.ev === 'cap') { showBanner(mine ? '¡Os han capturado la bandera!' : '¡Captura!', txt, true); }
  else if (m.ev === 'take') { if (m.by === me.id) showBanner('¡Llevas la bandera!', 'Vuelve a tu base para capturarla'); else if (mine) showBanner('¡Os roban la bandera!', txt); S.play('beep'); }
  else if (m.ev === 'return') S.play('grab');
}
// avisos de las oleadas
const colorsWave = ['#b46bff', '#ff5dd0', '#ffffff'];
function onWave(m) {
  if (m.ev === 'start') {
    dailyProgress('wave', m.n, true);
    showBanner(m.boss ? '¡Llega la Reina abisal!' : `Oleada ${m.n}`, m.boss ? 'Es la última: derrotadla entre todos' : `${m.count} alienígenas en camino`, true);
    if (m.boss) { S.play('meteor'); shakeCam(0.3); }
  } else if (m.ev === 'clear') { showBanner(`Oleada ${m.n} superada`, 'Una vida más y todo el equipo curado'); S.play('win'); }
  else if (m.ev === 'rage') { showBanner('La reina llama a sus larvas', 'Cuidado con la espalda'); S.play('streak'); }
  else if (m.ev === 'charge') {   // aviso de que va a soltar la ráfaga: se ilumina y suena
    const o = others.get(m.id); if (!o) return;
    const p = o.av.root.position;
    for (let i = 0; i < 4; i++) setTimeout(() => burst(p.clone(), { count: 26, speed: 6 + i * 2, size: 0.9, life: 0.6, gravity: 0, color: colorsWave, up: 0 }), i * 220);
    S.play('beep', ...spatial(p, 120));
  } else if (m.ev === 'won') { showBanner('¡La reina ha caído!', 'Habéis ganado', true); shakeCam(0.4); S.play('boom'); const o = others.get(m.id); if (o) { const p = o.av.root.position.clone(); for (let i = 0; i < 5; i++) setTimeout(() => burst(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5)), { count: 60, speed: 16, size: 1.1, life: 1.1, gravity: 0, color: colorsWave, up: 0 }), i * 260); } }
  else if (m.ev === 'lost') showBanner('Equipo derribado', 'No quedan vidas', true);
}
// cambiarse de equipo en el lobby
$('teamBtn').addEventListener('click', () => { const t = myTeam(); sendMsg({ t: 'team', team: t === 'red' ? 'blue' : 'red' }); });

// ---------- mapa 3D holográfico (escena propia en un canvas pequeño) ----------
// Todo el mapa a escala dentro de una esfera de radio 1: rocas, rivales y tú. Gira con tu cámara.
const holo = (() => {
  const r = new THREE.WebGLRenderer({ canvas: $('radar'), alpha: true, antialias: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(184, 184, false);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  cam.position.set(0, 0.55, 3.5); cam.lookAt(0, -0.05, 0);
  const world = new THREE.Group(); scene.add(world);
  // esfera del límite: meridianos y paralelos (anillos de puntos de una elipse, sin el centro)
  const ringGeo = rad => new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0, 0, rad, rad).getPoints(64));
  const ringMat = op => new THREE.LineBasicMaterial({ color: '#6ff3ff', transparent: true, opacity: op });
  const shell = new THREE.Group(); world.add(shell);
  for (let i = 0; i < 6; i++) { const ring = new THREE.LineLoop(ringGeo(1), ringMat(0.16)); ring.rotation.y = i * Math.PI / 6; shell.add(ring); }
  for (const y of [-0.66, -0.33, 0, 0.33, 0.66]) { const ring = new THREE.LineLoop(ringGeo(Math.sqrt(1 - y * y)), ringMat(y === 0 ? 0.45 : 0.14)); ring.rotation.x = Math.PI / 2; ring.position.y = y; shell.add(ring); }
  // rocas
  const rockMat = new THREE.MeshBasicMaterial({ color: '#7f9bd8', transparent: true, opacity: 0.55 });
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  // todas las rocas en una sola llamada de dibujo (se rehace al cambiar de mapa)
  let rockIM = null;
  const rm = new THREE.Matrix4();
  let floorDisc = null;
  function buildRocks() {
    if (rockIM) { world.remove(rockIM); rockIM.dispose(); }
    const list = ROCKS.filter(a => a.kind !== 'floor');   // el suelo de los planetas se dibuja como un disco
    rockIM = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, list.length));
    list.forEach((a, i) => { const k = Math.max(0.012, a.r / map.radius); rm.makeScale(k, k, k).setPosition(new THREE.Vector3(...a.c).divideScalar(map.radius)); rockIM.setMatrixAt(i, rm); });
    rockIM.count = list.length;
    world.add(rockIM);
    if (floorDisc) { world.remove(floorDisc); floorDisc = null; }
    if (map.floorY !== undefined) {
      const y = map.floorY / map.radius, rr = Math.sqrt(Math.max(0, 1 - y * y));
      floorDisc = new THREE.Mesh(new THREE.CircleGeometry(rr, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: rockMat.color ? rockMat.color : '#6f88c8', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
      floorDisc.position.y = y; world.add(floorDisc);
    }
  }
  buildRocks();
  // jugadores
  const dotGeo = new THREE.SphereGeometry(0.035, 10, 8);
  const allyMat = new THREE.MeshBasicMaterial({ color: '#7be08a' });
  const rivalMat = new THREE.MeshBasicMaterial({ color: enemyColor() }), meMat = new THREE.MeshBasicMaterial({ color: '#ffb347' });
  const dots = [], capDots = [];
  const meDot = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 10).rotateX(-Math.PI / 2), meMat); world.add(meDot);
  let frame = 0;
  return {
    setEnemy(c) { rivalMat.color.set(c); },
    setRocks: buildRocks,
    setSpin(a) { if (rockIM) rockIM.rotation.y = a; },
    draw() {
      if (++frame % 2) return;   // a 30 fps basta para el mapa pequeño (ahorra la mitad de su coste)
      // el mundo gira al revés que tu cámara: lo que tienes delante queda delante en el holograma
      world.quaternion.copy(game.camera.quaternion).invert();
      meDot.position.copy(me.pos).divideScalar(map.radius); meDot.quaternion.copy(me.quat);
      let i = 0;
      for (const o of others.values()) {
        if (!o.alive) continue;
        if (!dots[i]) { const d = new THREE.Mesh(dotGeo, rivalMat); world.add(d); dots.push(d); }
        const d = dots[i++]; d.visible = stormK < 0.5; d.position.copy(o.av.root.position).divideScalar(map.radius);   // la tormenta deja el radar sin rivales
        d.material = isEnemy(o) ? rivalMat : allyMat;   // compañeros de equipo en verde
      }
      for (; i < dots.length; i++) dots[i].visible = false;
      for (let k = 0; k < 6; k++) {   // cápsulas disponibles, en pequeño y con su color
        const c = capVis[k], on = !!(c && c.mesh);
        if (!capDots[k]) { if (!on) continue; capDots[k] = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial()); capDots[k].scale.setScalar(0.6); world.add(capDots[k]); }
        capDots[k].visible = on;
        if (on) { capDots[k].material.color.set(CAPS[c.k].color); capDots[k].position.copy(c.mesh.position).divideScalar(map.radius); }
      }
      r.render(scene, cam);
    },
  };
})();
function drawRadar() { holo.draw(); }

// ---------- aviso de daño: arco que apunta hacia quien te dispara ----------
function showDamageFrom(byId) {
  const src = others.get(byId)?.av.root.position;
  if (!src) return;
  const l = src.clone().sub(game.camera.position).applyQuaternion(game.camera.quaternion.clone().invert());
  const ang = Math.atan2(l.x, -l.z);
  const el = document.createElement('div');
  el.className = 'dmg'; el.style.transform = `rotate(${ang}rad)`;
  $('dmgRing').appendChild(el);
  setTimeout(() => el.remove(), 1200);
  while ($('dmgRing').children.length > 4) $('dmgRing').firstChild.remove();
}

function updateHUD(now) {
  const dt = Math.min(0.1, (now - lastHud) / 1000); lastHud = now;
  spread = Math.max(0, spread - dt * 2.2);
  if (!room || room.state !== 'playing') return;
  const hp = Math.max(0, me.hp);
  $('hpFill').style.transform = `scaleX(${hp / MAX_HP})`; $('hpNum').textContent = Math.ceil(hp);
  document.querySelector('.bar.hp').classList.toggle('low', hp <= MAX_HP * 0.3);
  $("fuelFill").style.strokeDashoffset = String(100 - me.fuel * 100); $("fuelBox").classList.toggle("low", me.fuel < 0.25);
  $('fuelBox').classList.toggle('grab', !!me.grab);
  $('fuelText').textContent = me.grab ? 'Agarrado' : `${Math.round(me.fuel * 100)}%`;
  updateWeaponHud(now);
  const ch = $('crosshair');
  ch.className = 'xh ' + settings.crosshair + (me.onTarget ? ' target' : '');
  ch.style.setProperty('--spread', settings.crossDynamic ? spread.toFixed(3) : '0');
  const secs = Math.max(0, Math.ceil((room.endsAt - Date.now()) / 1000));
  $('clock').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  const top = room.players.filter(p => !p.al).sort((a, b) => (b.gl || 0) - (a.gl || 0) || b.kills - a.kills).slice(0, 3);
  const rows = top.some(p => p.id === me.id) ? top : [...top.slice(0, 2), room.players.find(p => p.id === me.id)].filter(Boolean);
  $('leaders').innerHTML = rows.map(p => `<li class="${p.id === me.id ? 'me' : ''}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}<span class="k">${isGun() ? `${Math.min(GUN_ORDER.length, (p.gl || 0) + 1)}/${GUN_ORDER.length}` : p.kills}</span></li>`).join('');
  let hint = '';
  if (me.alive && me.grab) hint = touchMode ? '«Subir» para impulsarte · «Agarrar» para soltarte' : 'Espacio para impulsarte · F para soltarte';
  else if (me.alive && nearestSurface(ROCKS, me.pos.toArray()).d - PLAYER_R < MOVE.grabReach) hint = touchMode ? '«Agarrar» para agarrarte' : 'F para agarrarte';
  $('grabHint').textContent = hint;
  $('lockHint').hidden = controlling() || !me.alive || !$('settingsModal').hidden;
  canvas.style.cursor = freeLook && controlling() ? 'none' : '';   // con ratón libre, que no tape la mira
  $('edgeWarn').hidden = !me.alive || me.pos.length() < map.radius - 14;
  $('death').hidden = me.alive || !!me.watch;
  if (!me.alive) {
    $('deathBy').textContent = me.killedBy ? `Te ha derribado ${me.killedBy}` : 'Te has estrellado';
    $('deathWatch').hidden = !(me.killerId && others.get(me.killerId)?.alive);
    $('deathWatch').textContent = me.killedBy ? `Viendo a ${me.killedBy}` : '';
    $('deathIn').textContent = me.down ? 'Sin vidas: vuelves cuando acabe la oleada' : `Reapareces en ${Math.max(0, Math.ceil((me.respawnAt - now) / 1000))}…`;
  }
  if (me.alive) drawRadar();
  renderAttacker(now);
  renderArrows();
  // escudo de racha y potenciador de daño
  const sh = me.shield || 0;
  $('shieldBar').hidden = sh <= 0;
  if (sh > 0) { $('shieldFill').style.transform = `scaleX(${Math.min(1, sh / 100)})`; $('shieldNum').textContent = String(Math.ceil(sh)); }
  const buff = streakBuff(me.streak || 0);
  $('buffChip').hidden = buff.dmg <= 1 || !me.alive;
  $('buffChip').textContent = `Racha ${me.streak} · daño +${Math.round((buff.dmg - 1) * 100)}%`;
  const dd = me.alive ? Math.ceil(((me.dmgUntil || 0) - now) / 1000) : 0;   // cápsula de daño doble: manda sobre la racha
  if (dd > 0) { $('buffChip').hidden = false; $('buffChip').textContent = `Daño doble · ${dd} s`; }
  if (!$('board').hidden) renderBoard();
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- lobby: elegir astronauta y entrar ----------
function localGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function localSet(k, v) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } }
me.species = SPECIES.includes(localGet('gc-especie')) ? localGet('gc-especie') : 'astro';
me.color = COLORS.includes(localGet('gc-color')) ? localGet('gc-color') : COLORS[0];
me.accessory = ACC_OK.includes(localGet('gc-accesorio')) ? localGet('gc-accesorio') : 'none';
me.skin = UNLOCKS.skin[localGet('gc-aspecto')] ? localGet('gc-aspecto') : 'none';
me.trail = UNLOCKS.trail[localGet('gc-estela')] ? localGet('gc-estela') : 'none';
try { me.loadout = validLoadout(JSON.parse(localGet('gc-equipo') || 'null')); } catch { me.loadout = validLoadout(null); }
me.curW = me.loadout.weapon;
$('nameIn').value = localGet('gc-nombre') || '';
setTimeout(renderLevel, 0);
$('roomIn').value = (new URLSearchParams(location.search).get('sala') || '').toUpperCase();

// ---------- partida pública (emparejamiento por modo) o sala privada con código ----------
// un enlace con ?sala=XXXX abre directamente la privada; si no, se recuerda lo último elegido
let playKind = new URLSearchParams(location.search).get('sala') ? 'private' : (localGet('gc-tipo') === 'private' ? 'private' : 'public');
let publicMode = MODES[localGet('gc-modo')] ? localGet('gc-modo') : 'ffa';
let startsAtLocal = 0;
function syncKindUi() {
  $('kindPublic').setAttribute('aria-checked', playKind === 'public');
  $('kindPrivate').setAttribute('aria-checked', playKind === 'private');
  $('publicBox').hidden = playKind !== 'public'; $('privateBox').hidden = playKind !== 'private';
  for (const b of document.querySelectorAll('.modeCard')) b.setAttribute('aria-checked', b.dataset.mode === publicMode);
  if (!room) renderScreens();
}
function setKind(k) { playKind = k; localSet('gc-tipo', k); $('joinError').textContent = ''; syncKindUi(); }
$('kindPublic').addEventListener('click', () => setKind('public'));
$('kindPrivate').addEventListener('click', () => setKind('private'));
for (const b of document.querySelectorAll('.modeCard')) b.addEventListener('click', () => { publicMode = b.dataset.mode; localSet('gc-modo', publicMode); syncKindUi(); });
// flechas para moverse entre opciones de un grupo de radio
for (const g of document.querySelectorAll('#joinBox [role="radiogroup"]')) g.addEventListener('keydown', e => {
  const items = [...g.querySelectorAll('[role="radio"]')], i = items.indexOf(document.activeElement);
  if (i < 0 || !['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) return;
  e.preventDefault();
  const n = items[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length];
  n.focus(); n.click();
});
// cuenta atrás de la sala pública (la partida empieza sola)
function updatePublicCountdown() {
  if (!room || !room.public || room.state !== 'lobby') return;
  const left = startsAtLocal ? Math.max(0, Math.ceil((startsAtLocal - performance.now()) / 1000)) : 0;
  const btn = $('playBtn'); btn.disabled = true;
  btn.textContent = left ? `Empieza en ${left}` : 'Empezando…';
  $('playHint').textContent = `${room.players.length} en la sala · los bots rellenan hasta ${isCoop() ? WAVES.allies : room.settings.maxPlayers}`;
}
setInterval(updatePublicCountdown, 250);
$('exitRoomBtn').addEventListener('click', () => { leaveMatch(); $('playHint').textContent = 'Has salido de la sala.'; });
syncKindUi();

// ---------- pestañas Jugar / Taquilla ----------
let lockerCat = 'species';
const TABS = [['play', 'tabPlay'], ['locker', 'tabLocker'], ['pass', 'tabPass'], ['profile', 'tabProfile'], ['settings', 'tabSettings']];
function setTab(which) {
  curTab = which;
  for (const [name, id] of TABS) { const on = name === which; $(id).setAttribute('aria-selected', String(on)); $(id).tabIndex = on ? 0 : -1; }
  $('viewPlay').hidden = which !== 'play'; $('viewLocker').hidden = which !== 'locker'; $('viewProfile').hidden = which !== 'profile'; $('viewPass').hidden = which !== 'pass';
  if (which === 'pass') { passView = null; renderPass.scrolled = false; renderPass(); }
  if (which === 'profile') renderProfile();
  // Ajustes en el lobby: la misma ventana de ajustes, pero como pantalla de la pestaña
  const sm = $('settingsModal'), asScreen = which === 'settings';
  sm.classList.toggle('screen', asScreen); sm.setAttribute('role', asScreen ? 'tabpanel' : 'dialog');
  if (asScreen) { renderSettings(); sm.hidden = false; } else if (sm.classList.contains('screen') || !sm.hidden) sm.hidden = true;
  if (which === 'locker') renderLocker(); else renderLookCard();
}
$('tabPlay').addEventListener('click', () => setTab('play'));
$('lvlBox').addEventListener('click', () => setTab('pass'));
$('tabLocker').addEventListener('click', () => setTab('locker'));
$('tabSettings').addEventListener('click', () => setTab('settings'));
$('tabProfile').addEventListener('click', () => setTab('profile'));
$('tabPass').addEventListener('click', () => setTab('pass'));
document.querySelector('.tabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const i = TABS.findIndex(([n]) => n === curTab), n = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
  setTab(n[0]); $(n[1]).focus();
});
$('lookCard').addEventListener('click', () => setTab('locker'));
$('lockerDone').addEventListener('click', () => { setTab('play'); $('tabPlay').focus(); });
$('spinLeft').addEventListener('click', () => nudgeSpin(-1));
$('spinRight').addEventListener('click', () => nudgeSpin(1));

// ---------- equipamiento (arma y habilidad) ----------
// ---------- panel de armas y habilidad (abajo a la derecha) ----------
// El arma que llevas, con la munición en grande y una barra de un segmento por bala. La habilidad
// muestra su icono, un anillo que se llena y los segundos que faltan.
let wHudKey = '';
function buildWeaponHud() {
  const list = [me.curW];
  $('wSlots').innerHTML = list.map((w, i) => {
    const W = WEAPONS[w];
    return `<div class="wSlot" data-w="${w}">`
      + `<div class="wTop"><span class="wIco">${GEAR_ICONS[w]}</span><span class="wNm">${W.name}</span><span class="wMini"></span></div>`
      + `<div class="wAmmo"><b></b><span>/${W.ammo}</span><em>Recargar<span class="kbOnly"> con ${keyName(settings.binds.reload[0]) || 'R'}</span></em></div>`
      + `<div class="wBar" style="--n:${W.ammo}"><i></i></div></div>`;
  }).join('');
  const A = ABILITIES[me.loadout.ability];
  $('specialIco').innerHTML = GEAR_ICONS[me.loadout.ability] || '';
  $('specialName').textContent = A.name;
  $('specialKey').textContent = keyName(settings.binds.charge[0]) || 'V';
  $('special').title = `${A.name} (tecla ${keyName(settings.binds.charge[0]) || 'V'})`;
}
function updateWeaponHud(now) {
  const key = me.curW + me.loadout.ability + settings.binds.reload[0] + settings.binds.charge[0];
  if (key !== wHudKey) { wHudKey = key; buildWeaponHud(); }
  for (const el of $('wSlots').querySelectorAll('.wSlot')) {
    const w = el.dataset.w, W = WEAPONS[w], on = w === me.curW;
    const ammo = on ? me.ammo : (me.ammoBy[w] ?? W.ammo), until = on ? me.reloadUntil : (me.reloadBy[w] || 0);
    const reloading = now < until, low = !reloading && ammo <= Math.max(1, Math.floor(W.ammo * 0.25));
    el.classList.toggle('on', on); el.classList.toggle('reloading', reloading); el.classList.toggle('low', low);
    el.querySelector('.wAmmo b').textContent = reloading ? 'Recargando' : ammo;
    el.querySelector('.wMini').textContent = reloading ? '…' : ammo;
    const k = reloading ? 1 - (until - now) / (W.reload * 1000) : ammo / W.ammo;
    el.querySelector('.wBar i').style.transform = `scaleX(${Math.max(0, Math.min(1, k)).toFixed(3)})`;
  }
  const cd = ABILITIES[me.loadout.ability].cooldown * 1000, rest = Math.max(0, me.specialReadyAt - now);
  $('special').style.setProperty('--cd', (1 - rest / cd).toFixed(3));
  $('special').classList.toggle('ready', rest <= 0);
  $('specialCd').textContent = rest > 0 ? Math.ceil(rest / 1000) : '';
}
const GEAR_ICONS = {
  blaster: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10h12l2-2h3v5h-3l-1 1H9l-1 5H5l1-5H3v-4Z" fill="currentColor"/></svg>',
  sniper: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 11h15V9h4v2h3v2h-3l-2 1H8l-1 5H5l1-5H1v-3Zm8-4h5v2H9V7Z" fill="currentColor"/></svg>',
  singularity: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><ellipse cx="12" cy="12" rx="10" ry="3.6" fill="none" stroke="currentColor" stroke-width="1.6" transform="rotate(-25 12 12)"/><path d="M12 2a10 10 0 0 1 8 4M12 22a10 10 0 0 1-8-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  medusa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 0 1 18 0c0 1-3 1.5-9 1.5S3 13 3 12Z" fill="currentColor"/><path d="M6 14.5c-1.5 3 1 4 0 7M10 15c-1.5 3 1 4 0 7M14 15c1.5 3-1 4 0 7M18 14.5c1.5 3-1 4 0 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  prism: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 1 3.5 11L12 23 8.5 12 12 1Z" fill="currentColor"/><path d="m5 5 2 6-2 7-2-7 2-6Zm14 0 2 6-2 7-2-7 2-6Z" fill="currentColor" opacity=".65"/></svg>',
  eel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 19c5 2 6-3 3-5s-1-6 4-5 6 4 9 1" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="m18 3 4 3-3 1 3 4-6-4 3-1-1-3Z" fill="currentColor"/></svg>',
  shotgun: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9h14v2h5v3h-5l-2 1H9l-2 5H4l2-5H2V9Zm0-2h12v1H2V7Z" fill="currentColor"/></svg>',
  charge: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6.5V3m-3 1h6" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="13" r="2.5" fill="currentColor"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6v12" stroke="currentColor" stroke-width="2"/></svg>',
  hook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3v9a5 5 0 0 1-10 0V9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="m2.5 10.5 2.5-3 2.5 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15 3c2 0 4 1 6 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2 2"/></svg>',
  mine: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5.5" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2 19 19M19 5l-2.8 2.8M7.8 16.2 5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};
const bars = (n, max = 5) => '▮'.repeat(n) + '▯'.repeat(max - n);
const GEAR_STATS = { blaster: [3, 5, 3], sniper: [5, 1, 5], shotgun: [5, 2, 1], singularity: [5, 1, 3], medusa: [3, 2, 4], prism: [4, 3, 4], eel: [4, 5, 1] };   // daño, cadencia, alcance
// ---------- modelos de las habilidades para su foto ----------
// halo suave detrás del objeto, como el que ya tiene la carga
function photoGlow(color, size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, color); gr.addColorStop(0.45, color + '99'); gr.addColorStop(1, color + '00');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.8 })); s.scale.setScalar(size);
  return s;
}
// garfio de tres garras, con las puntas hacia arriba y el cable saliendo por la anilla
function hookObject() {
  const g = new THREE.Group(), tool = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#dbe3ee', metalness: 0.55, roughness: 0.3 }), dark = new THREE.MeshStandardMaterial({ color: '#4a5874', metalness: 0.5, roughness: 0.4 });
  const light = new THREE.MeshStandardMaterial({ color: '#0b3a46', emissive: '#2bd8ff', emissiveIntensity: 1.5 });
  const add = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; tool.add(m); return m; };
  add(new THREE.CylinderGeometry(0.065, 0.085, 0.8, 12), steel, 0.05);
  add(new THREE.CylinderGeometry(0.115, 0.115, 0.2, 14), dark, 0.2);
  add(new THREE.CylinderGeometry(0.125, 0.125, 0.045, 16), light, 0.2);
  add(new THREE.SphereGeometry(0.13, 18, 12), dark, -0.36);
  add(new THREE.TorusGeometry(0.1, 0.032, 8, 24), steel, 0.54);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group(); arm.rotation.y = [0, Math.PI, -Math.PI / 2][i];   // dos a los lados y una hacia la cámara
    const curve = new THREE.CatmullRomCurve3([[0.04, -0.36], [0.24, -0.4], [0.42, -0.24], [0.46, -0.02]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    arm.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.055, 10), steel));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 4), light); tip.position.set(0.455, 0.09, 0); tip.rotation.z = 0.08; arm.add(tip);
    tool.add(arm);
  }
  const rope = new THREE.CatmullRomCurve3([[0, 0.63, 0], [0.03, 0.76, 0], [0.16, 0.8, 0], [0.22, 0.68, 0], [0.34, 0.64, 0], [0.42, 0.8, 0]].map(p => new THREE.Vector3(...p)));
  add(new THREE.TubeGeometry(rope, 60, 0.026, 8), light);
  tool.position.y = -0.1; tool.rotation.set(0.12, -0.5, -0.3, 'ZYX');   // -0,5: la foto gira todos los objetos 0,5
  g.add(photoGlow('#2a8fd6', 1.5), tool);
  return g;
}
// la mina, con más detalle que en la partida (allí se ve pequeña): cuerpo de metal, costuras de luz y púas
function mineObject() {
  const g = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ color: '#56617a', metalness: 0.55, roughness: 0.38, flatShading: true }), steel = new THREE.MeshStandardMaterial({ color: '#cfd8e6', metalness: 0.6, roughness: 0.3 });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color('#2bd8ff').multiplyScalar(1.5), toneMapped: false });
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), metal));
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 8, 48), light); belt.rotation.x = Math.PI / 2; g.add(belt);
  const up = new THREE.Vector3(0, 1, 0), dirs = [[0, 1, 0], [0, -1, 0]];
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; dirs.push([Math.cos(a), i % 2 ? 0.6 : -0.6, Math.sin(a)]); }
  for (const d of dirs) {
    const v = new THREE.Vector3(...d).normalize(), q = new THREE.Quaternion().setFromUnitVectors(up, v);
    const put = (geo, mat, r) => { const m = new THREE.Mesh(geo, mat); m.position.copy(v).multiplyScalar(r); m.quaternion.copy(q); g.add(m); };
    put(new THREE.CylinderGeometry(0.085, 0.11, 0.08, 10), steel, 0.4); put(new THREE.ConeGeometry(0.06, 0.2, 10), steel, 0.53); put(new THREE.SphereGeometry(0.035, 10, 8), light, 0.64);
  }
  // ojo sensor mirando a la cámara
  const eye = new THREE.Group(); eye.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.1, 20), steel));
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 12), light); lens.scale.y = 0.5; lens.position.y = 0.05; eye.add(lens);
  eye.rotation.x = Math.PI / 2; eye.position.z = 0.37; g.add(eye);
  g.rotation.set(0.16, -0.75, 0.2);
  const o = new THREE.Group(); o.add(photoGlow('#1f9fd8', 1.55), g); return o;
}
// objeto 3D de cada arma o habilidad para fotografiarlo
function gearObject(id) {
  if (id === 'blaster') return buildBlaster(me.color).object;
  if (isAlien(id)) return gunTemplate(id, me.color).clone(true);
  if (id === 'sniper' || id === 'shotgun') { const t = gunTemplate(id, me.color); if (t) return t.clone(true); const o = buildBlaster(me.color).object; o.scale.set(...(id === 'sniper' ? [0.85, 0.85, 1.8] : [1.35, 1.35, 0.85])); return o; }
  if (id === 'charge') return makeGrenade();
  if (id === 'hook') return hookObject();
  if (id === 'mine') return mineObject();
  if (id === 'shield') { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 20), shieldMat()));
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), new THREE.MeshStandardMaterial({ color: '#d7dbe2', metalness: 0.8, roughness: 0.3, emissive: '#2bd8ff', emissiveIntensity: 0.6 })); g.add(core); return g; }
  return null;
}
async function captureGear(id) {
  const obj = gearObject(id); if (!obj) return null;
  const holder = new THREE.Group(); holder.add(obj);
  // tamaño y encuadre: el lado mayor del objeto ocupa el retrato; las armas, de perfil y algo giradas
  obj.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(obj), sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  obj.position.sub(c); holder.scale.setScalar(1 / (Math.max(sz.x, sz.y, sz.z) || 1));
  const toCam = STAGE_CAM.clone().sub(STAGE_POS).normalize();
  holder.rotation.y = Math.atan2(toCam.x, toCam.z) + (WEAPONS[id] ? Math.PI / 2 - 0.45 : 0.5);
  holder.position.copy(STAGE_POS).add(new THREE.Vector3(0, -400, 0)); game.scene.add(holder);
  try { await game.renderer.compileAsync(holder, game.camera, game.scene); } catch { /* compila al dibujar */ }
  holder.position.copy(STAGE_POS).add(new THREE.Vector3(0, 0.36, 0));
  const cam = game.camera, pos = cam.position.clone(), q = cam.quaternion.clone(), fov = cam.fov;
  const pv = previewAv && previewAv.root.visible, sv = stage.visible, podv = podium.visible;
  if (previewAv) previewAv.root.visible = false; stage.visible = false; podium.visible = false;
  cam.position.copy(holder.position).addScaledVector(toCam, 1.9).add(new THREE.Vector3(0, 0.25, 0)); cam.lookAt(holder.position);
  const cv = game.renderer.domElement, want = cv.height * 0.72, sideK = Math.min(want, cv.width) / want;
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) / sideK)); cam.updateProjectionMatrix();
  const li = stageLight.intensity; stageLight.intensity = 7; drawScene(); stageLight.intensity = li;
  const side = Math.min(cv.height * 0.72, cv.width), ctx = thumbCanvas.getContext('2d');
  ctx.clearRect(0, 0, 200, 200); ctx.drawImage(cv, (cv.width - side) / 2, (cv.height - side) / 2, side, side, 0, 0, 200, 200);
  let url = null; try { url = thumbCanvas.toDataURL('image/webp', 0.85); } catch { /* sin captura */ }
  game.scene.remove(holder);
  cam.position.copy(pos); cam.quaternion.copy(q); cam.fov = fov; cam.updateProjectionMatrix();
  if (previewAv) previewAv.root.visible = pv; stage.visible = sv; podium.visible = podv;
  drawScene();
  return url;
}
const gearPic = id => thumbs.get(gearKey(id)) || (WEAPONS[id] ? `assets/fotos/arma-${id}.webp` : '');   // la de tu color o la que viene con el juego
const gearKey = id => `gear|${id}|${WEAPONS[id] ? me.color : ''}`;
let gearBusy = false;
async function wantGear(ids) {
  if (gearBusy) return; gearBusy = true;
  for (const id of ids) if (!thumbs.has(gearKey(id))) { keepThumb(gearKey(id), await captureGear(id)); await nextFrame(); }
  gearBusy = false;
  if (lockerCat === 'weapon' || lockerCat === 'ability') renderLocker();
}
function renderGearShelf() {
  const weapon = lockerCat === 'weapon', list = weapon ? Object.values(WEAPONS) : Object.values(ABILITIES), cur = weapon ? me.loadout.weapon : me.loadout.ability;
  $('shelfTitle').textContent = weapon ? 'Arma' : 'Habilidad';
  $('shelfCount').textContent = weapon ? 'En la partida llevas solo esta. Se cambia en Ajustes, en la Armería' : 'Se usa con la tecla V';
  $('shelfGrid').innerHTML = list.map(g => {
    const st = GEAR_STATS[g.id], on = g.id === cur;
    const stats = st ? `<span class="stats">Daño ${bars(st[0])}<br>Cadencia ${bars(st[1])}<br>Alcance ${bars(st[2])}</span>` : `<span class="stats">Recarga ${g.cooldown} s</span>`;
    const pic = gearPic(g.id), need = weapon ? 1 : UNLOCKS.ability[g.id] || 1, locked = need > playerLevel();
    return `<button type="button" class="tile${locked ? ' locked' : ''}" role="radio" aria-checked="${on}" ${locked ? 'aria-disabled="true"' : ''} tabindex="${on ? 0 : -1}" data-v="${g.id}" title="${g.desc}"><span class="pic">${pic ? `<img alt="" src="${pic}">` : `<span class="gearPic">${GEAR_ICONS[g.id]}</span>`}${locked ? `<span class="lockTag">Nivel ${need}</span>` : ''}</span><span class="tName">${g.name}</span>${stats}</button>`;
  }).join('');
  const missing = list.map(g => g.id).filter(id => !thumbs.has(gearKey(id)));
  if (missing.length) wantGear(missing);
}
// Armería (en Ajustes): la única forma de cambiar de arma durante la partida
function equipWeapon(w) {
  if (!WEAPONS[w] || w === me.curW) return;
  if (!(room && room.state === 'playing')) { setLoadout({ weapon: w }); return; }
  if (isGun()) { showBanner('Carrera de armas', 'Aquí el arma cambia sola con cada derribo'); return; }
  me.loadout = validLoadout({ ...me.loadout, weapon: w });
  localSet('gc-equipo', JSON.stringify(me.loadout));
  if (me.alive) switchWeapon(w); else { me.curW = w; sendMsg({ t: 'wpn', w }); }   // derribado: sale con ella al reaparecer
}
function armoryHTML() {
  if (isGun() && room.state === 'playing') return `<p class="setNote">En Carrera de armas no hay Armería: cada derribo te da la siguiente arma (${GUN_ORDER.map(w => WEAPONS[w].name).join(', ')}). Si te derriban de un tiro a la cabeza, bajas una.</p>`;
  return `<p class="setNote">En la partida llevas una sola arma. Toca otra para cambiarla.</p>
    <div class="armory" role="radiogroup" aria-label="Arma">${Object.values(WEAPONS).map(g => { const st = GEAR_STATS[g.id], on = g.id === me.curW;
      return `<button type="button" class="tile" role="radio" aria-checked="${on}" data-weapon="${g.id}"><span class="pic"><img alt="" src="${gearPic(g.id)}"></span>
        <span class="aTxt"><b>${g.name}</b><span class="stats"><span>Daño <i>${bars(st[0])}</i></span><span>Cadencia <i>${bars(st[1])}</i></span><span>Alcance <i>${bars(st[2])}</i></span></span></span></button>`; }).join('')}</div>
    <p class="armDesc" aria-live="polite"><b>${WEAPONS[me.curW].name}.</b> ${WEAPONS[me.curW].desc}</p>`;
}
function setLoadout(patch) {
  me.loadout = validLoadout({ ...me.loadout, ...patch });
  if (!(room && room.state === 'playing')) me.curW = me.loadout.weapon;
  localSet('gc-equipo', JSON.stringify(me.loadout));
  sendMsg({ t: 'look', species: me.species, color: me.color, accessory: me.accessory, skin: me.skin, trail: me.trail, loadout: me.loadout });
  S.play('grab', 0.6); renderLocker();
}

// ---------- progresión: experiencia, nivel, desbloqueos y estadísticas (guardado en este navegador) ----------
const PROFILE_KEY = 'gc-perfil';
const profile = (() => {
  const base = { xp: 0, stats: { matches: 0, wins: 0, kills: 0, deaths: 0, assists: 0, best: 0, heads: 0, minutes: 0 } };
  try { const p = JSON.parse(localGet(PROFILE_KEY)); if (p && typeof p.xp === 'number') return { ...base, ...p, stats: { ...base.stats, ...(p.stats || {}) } }; } catch { /* nuevo */ }
  return base;
})();
const saveProfile = () => localSet(PROFILE_KEY, JSON.stringify(profile));
const playerLevel = () => levelFromXp(profile.xp);
// ---------- cuenta del piloto: el progreso vive en el servidor; aquí solo queda una copia para enseñarlo rápido ----------
const ACCOUNT_KEY = 'gc-cuenta';
let pilotCode = localGet(ACCOUNT_KEY) || '', codeShown = false, accountNote = '';
const cloudOn = () => !!(SUPABASE.url && SUPABASE.anonKey);
async function rpc(fn, args = {}) {
  const r = await fetch(`${SUPABASE.url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, { method: 'POST',
    // las claves nuevas (sb_publishable_…) van solo en apikey; las antiguas (JWT) también como Authorization
    headers: { apikey: SUPABASE.anonKey, ...(SUPABASE.anonKey.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE.anonKey}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) { const e = new Error('No se pudo abrir tu progreso ahora mismo. Prueba en un momento.'); e.status = r.status; throw e; }
  return r.json();
}
async function openAccount(code) {
  if (!cloudOn()) throw new Error('Las cuentas en la nube todavía no están configuradas: tu progreso se guarda en este navegador.');
  if (!code) return rpc('piloto_nuevo');
  const data = await rpc('piloto_abrir', { code });
  if (!data) { const e = new Error('Ese código de piloto no existe. Revisa que esté bien escrito.'); e.status = 404; throw e; }
  return { code: code.toUpperCase().trim(), profile: data };
}
// guarda el progreso en la nube; si falla, queda en este navegador y se vuelve a intentar en la siguiente partida
async function saveAccount() {
  if (!cloudOn() || !pilotCode) return false;
  try { return !!(await rpc('piloto_guardar', { code: pilotCode, nuevo: { xp: profile.xp, lastDay: profile.lastDay || null, stats: profile.stats, daily: profile.daily || null, ach: profile.ach || null } })); }
  catch { return false; }
}
function applyServerProfile(p) {
  if (p.daily && (!profile.daily || p.daily.day >= profile.daily.day)) profile.daily = p.daily;
  if (p.ach && Array.isArray(p.ach.got)) { const a = achState(); for (const k of ['got', 'maps', 'em']) a[k] = [...new Set([...(a[k] || []), ...(p.ach[k] || [])])]; }
  profile.xp = p.xp; profile.lastDay = p.lastDay; profile.stats = { ...profile.stats, ...p.stats };
  saveProfile(); renderLevel();
  if (curTab === 'profile') renderProfile();
  if (curTab === 'pass') renderPass();
  if (curTab === 'locker') renderLocker();
}
function useAccount(j) {
  // si en este navegador hay más progreso del mismo piloto (una partida que no llegó a guardarse), se conserva y se sube
  const ahead = j.code === pilotCode && profile.xp > (j.profile.xp || 0);
  pilotCode = j.code; localSet(ACCOUNT_KEY, pilotCode);
  if (ahead) saveAccount(); else applyServerProfile(j.profile);
  renderAccount();
}
const accountReady = (async () => {
  if (!cloudOn()) { accountNote = 'Tu progreso se guarda solo en este navegador.'; renderAccount(); return; }
  try {
    try { useAccount(await openAccount(pilotCode)); }
    catch (e) {
      if (e.status !== 404 || !pilotCode) throw e;
      useAccount(await openAccount(''));   // el código guardado ya no existe: cuenta nueva
      accountNote = 'Tu código guardado ya no existía, así que tienes una cuenta nueva.';
    }
  } catch (e) { accountNote = e.message; }
  renderAccount();
})();
function renderAccount() {
  $('pfCode').textContent = !pilotCode ? (cloudOn() ? 'Sin conexión con la base de datos' : 'Solo en este navegador') : codeShown ? pilotCode : 'GC-••••-••••-••••-••••';
  $('pfShow').textContent = codeShown ? 'Ocultar' : 'Mostrar';
  $('pfShow').disabled = $('pfCopy').disabled = !pilotCode;
  $('pfMsg').textContent = accountNote;
}
$('pfShow').addEventListener('click', () => { codeShown = !codeShown; renderAccount(); });
$('pfCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(pilotCode); accountNote = 'Código copiado.'; } catch { codeShown = true; accountNote = 'No se pudo copiar: apúntalo a mano.'; }
  renderAccount();
});
$('pfUse').addEventListener('submit', async e => {
  e.preventDefault();
  const code = $('pfCodeIn').value.trim(); if (!code) return;
  try { useAccount(await openAccount(code)); $('pfCodeIn').value = ''; codeShown = false; accountNote = 'Listo: ya estás jugando con esa cuenta.'; }
  catch (err) { accountNote = err.message; }
  renderAccount();
});
function unlockLevel(cat, v) {
  if (cat === 'color') return colorLevel(COLORS.indexOf(v));
  if (cat === 'species') return UNLOCKS.species[v] || 1;
  if (cat === 'accessory') return UNLOCKS.accessory[v] || 1;
  if (cat === 'skin') return UNLOCKS.skin[v] || 1;
  if (cat === 'trail') return UNLOCKS.trail[v] || 1;
  return 1;
}
// lo que se desbloquea justo en un nivel (para avisar al subir)
function unlocksAt(n) {
  const out = [];
  for (const [s, l] of Object.entries(UNLOCKS.species)) if (l === n) out.push(`especie ${SPECIES_NAMES[s]}`);
  for (const [a, l] of Object.entries(UNLOCKS.accessory)) if (l === n) out.push(`accesorio ${ACC_NAMES[a]}`);
  COLORS.forEach((c, i) => { if (colorLevel(i) === n && n > 1) out.push(`traje ${COLOR_NAMES[c].toLowerCase()}`); });
  for (const [s, l] of Object.entries(UNLOCKS.skin)) if (l === n && n > 1) out.push(`aspecto de arma ${SKIN_NAMES[s]}`);
  for (const [s, l] of Object.entries(UNLOCKS.trail)) if (l === n && n > 1) out.push(`estela ${TRAIL_NAMES[s]}`);
  return out;
}
function xpProgress() {
  const lv = playerLevel(), a = xpForLevel(lv), b = xpForLevel(lv + 1);
  return { lv, into: profile.xp - a, need: b - a, k: (profile.xp - a) / (b - a) };
}
function renderLevel() {
  const { lv, into, need, k } = xpProgress();
  $('lvlNum').textContent = `Nivel ${lv}`; $('lvlBadge').textContent = lv; $('xpFill').style.transform = `scaleX(${Math.min(1, Math.max(0, k)).toFixed(3)})`;
  $('lvlLeft').textContent = lv >= PASS_LEVELS ? 'Pase completado: sigue subiendo' : `Te faltan ${need - into} exp. para el nivel ${lv + 1}`;
  $('lvlNums').textContent = `${into} / ${need}`;
  renderDailyChip();
}
function renderProfile() {
  const { lv, into, need, k } = xpProgress(), st = profile.stats;
  $('pfLevel').textContent = `Nivel ${lv}`; $('pfXpText').textContent = `${into} / ${need} exp. para el nivel ${lv + 1}`;
  $('pfXpFill').style.transform = `scaleX(${Math.min(1, Math.max(0, k)).toFixed(3)})`;
  const kd = st.deaths ? (st.kills / st.deaths).toFixed(2) : String(st.kills);
  const rows = [['Partidas', st.matches], ['Victorias', st.wins], ['Derribos', st.kills], ['Caídas', st.deaths], ['Asistencias', st.assists],
    ['Derribos por caída', kd], ['Mejor racha', st.best], ['Tiros a la cabeza', st.heads]];
  $('pfDaily').innerHTML = dailyHTML();
  $('pfAch').innerHTML = achHTML(); $('pfAchN').textContent = `${achState().got.length} de ${ACH.length}`;
  $('pfStats').innerHTML = rows.map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('');
  const next = [];
  for (let n = lv + 1; n <= lv + 12 && next.length < 5; n++) for (const u of unlocksAt(n)) if (next.length < 5) next.push([u, n]);
  $('pfNext').innerHTML = next.length ? next.map(([u, n]) => `<li><span>${u[0].toUpperCase() + u.slice(1)}</span><b>Nivel ${n}</b></li>`).join('') : '<li><span>Lo tienes todo desbloqueado</span></li>';
}

// ---------- retos diarios: tres al día (los mismos para todo el mundo); cada uno da experiencia al cumplirlo ----------
const DAILY_XP = 150;
const DAILY = {
  kills: { name: 'Derriba a 10 rivales', n: 10 }, heads: { name: 'Haz 3 tiros a la cabeza', n: 3 }, assists: { name: 'Consigue 4 asistencias', n: 4 },
  streak: { name: 'Consigue una racha de 3 derribos', n: 3 }, matches: { name: 'Termina 3 partidas', n: 3 }, win: { name: 'Gana una partida', n: 1 },
  aliens: { name: 'Derriba a 12 alienígenas en Oleadas', n: 12 }, wave: { name: 'Llega a la oleada 4 en Oleadas', n: 4 },
  flag: { name: 'Captura una bandera', n: 1 }, gun: { name: 'Llega a la 4.ª arma en Carrera de armas', n: 4 },
};
const todayKey = () => new Date().toISOString().slice(0, 10);
// dos retos generales y uno de un modo concreto, elegidos con la fecha (así todo el mundo tiene los mismos)
function dailyList(day = todayKey()) {
  let h = 7; for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => (h = (Math.imul(h, 1103515245) + 12345) >>> 0) / 2 ** 32;
  const pick = arr => arr.splice(Math.floor(rnd() * arr.length), 1)[0];
  const gen = ['kills', 'heads', 'assists', 'streak', 'matches', 'win'], modes = ['aliens', 'wave', 'flag', 'gun'];
  return [pick(gen), pick(gen), pick(modes)];
}
function dailyState() {
  const day = todayKey();
  if (!profile.daily || profile.daily.day !== day) profile.daily = { day, p: {}, done: [] };
  return profile.daily;
}
// suma progreso a un reto (max: se queda con el mejor valor, como la racha o la oleada)
function dailyProgress(id, v, max = false) {
  if (!room || room.training) return;
  const d = dailyState();
  if (!dailyList(d.day).includes(id) || d.done.includes(id)) return;
  d.p[id] = max ? Math.max(d.p[id] || 0, v) : (d.p[id] || 0) + v;
  if (d.p[id] >= DAILY[id].n) {
    d.done.push(id);
    const before = playerLevel(); profile.xp += DAILY_XP;
    if (playerLevel() > before) pendingLevelUp = { from: pendingLevelUp ? pendingLevelUp.from : before, to: playerLevel() };
    gainXp(DAILY_XP, 'Reto diario');
    setTimeout(() => showBanner('¡Reto cumplido!', `${DAILY[id].name} · +${DAILY_XP} exp.`, true), 900);
  }
  saveProfile(); renderLevel();
  if (curTab === 'profile') renderProfile();
}
function dailyHTML() {
  const d = dailyState();
  return dailyList(d.day).map(id => {
    const D = DAILY[id], v = Math.min(D.n, d.p[id] || 0), ok = d.done.includes(id);
    return `<li class="${ok ? 'done' : ''}"><span class="dName">${D.name}</span><b class="dRew">${ok ? 'Hecho' : `+${DAILY_XP} exp.`}</b>`
      + `<span class="dBar"><span style="transform:scaleX(${(v / D.n).toFixed(3)})"></span></span><small>${v} / ${D.n}</small></li>`;
  }).join('');
}
function renderDailyChip() {
  const d = dailyState(), n = d.done.length;
  $('dailyTxt').textContent = n >= 3 ? 'Los tres hechos. Mañana salen otros' : `${n} de 3 hechos · +${DAILY_XP} exp. cada uno`;
}
$('dailyBtn').addEventListener('click', () => setTab('profile'));


// ---------- logros: insignias que se ganan una sola vez (se guardan en la cuenta) y dan experiencia ----------
const ACH_XP = 300;
const I = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ACH = [
  ['first', 'Primer derribo', 'Derriba a tu primer rival', I('M12 2 9 9H2l6 4.5L5.5 21 12 16.5 18.5 21 16 13.5 22 9h-7z')],
  ['clean', 'Impecable', 'Gana una partida sin caer ni una vez', I('M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5zm-1.5 14L7 12.5l1.4-1.4 2.1 2.1 5.1-5.1L17 9.5z')],
  ['queen', 'Cazarreinas', 'Acaba con la Reina abisal en Oleadas', I('M3 18h18l-2-10-5 4-2-7-2 7-5-4zm0 2h18v2H3z')],
  ['waves', 'Superviviente', 'Supera las seis oleadas', I('M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2v3c-2.5 0-2.5-2-5-2s-2.5 2-5 2-2.5-2-5-2-2.5 2-5 2zm0-6c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2v3c-2.5 0-2.5-2-5-2s-2.5 2-5 2-2.5-2-5-2-2.5 2-5 2z')],
  ['flags', 'Abanderado', 'Captura 3 banderas en una misma partida', I('M5 2h2v20H5zm3 1h11l-3 4 3 4H8z')],
  ['gun', 'Arsenal completo', 'Gana una Carrera de armas', I('M3 9h13l2-2h3v4h-2v2h-4l-1 5h-4l1-5H3z')],
  ['streak', 'Imparable', 'Consigue una racha de 8 derribos', I('M13 2 4 14h6l-1 8 9-12h-6z')],
  ['emotes', 'Showman', 'Usa los cuatro gestos', I('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8 9.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm8 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM7 15h10a5 5 0 0 1-10 0z')],
  ['heads', 'Ojo de halcón', 'Suma 25 tiros a la cabeza', I('M11 2h2v4.1A6 6 0 0 1 17.9 11H22v2h-4.1A6 6 0 0 1 13 17.9V22h-2v-4.1A6 6 0 0 1 6.1 13H2v-2h4.1A6 6 0 0 1 11 6.1zm1 6a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z')],
  ['team', 'Buen compañero', 'Consigue 5 asistencias en una partida', I('M8 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm8 0a4 4 0 1 1 0-8 4 4 0 0 1 0 8zM1 21c0-4 3-7 7-7s7 3 7 7zm14.5 0c0-2.7-1-5-2.6-6.6A7 7 0 0 1 23 21z')],
  ['maps', 'Explorador', 'Juega una partida en cada mapa', I('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1 17.9A8 8 0 0 1 4.1 11H8c.2 3.3 1.2 6.4 3 8.9zM8 9H4.1A8 8 0 0 1 11 4.1C9.2 6.6 8.2 5.7 8 9zm5 10.9c1.8-2.5 2.8-5.6 3-8.9h3.9a8 8 0 0 1-6.9 8.9zM16 9c-.2-3.3-1.2-2.4-3-4.9A8 8 0 0 1 19.9 9z')],
  ['veteran', 'Veterano', 'Termina 25 partidas', I('M12 1 15 7l6.5.9-4.7 4.6 1.1 6.5L12 16l-5.9 3 1.1-6.5L2.5 7.9 9 7zM8 21h8v2H8z')],
];
const ACH_BY = Object.fromEntries(ACH.map(a => [a[0], a]));
let matchFlags = 0;
function achState() {
  if (!profile.ach || !Array.isArray(profile.ach.got)) profile.ach = { got: [], maps: [], em: [] };
  profile.ach.maps = profile.ach.maps || []; profile.ach.em = profile.ach.em || [];
  return profile.ach;
}
// concede un logro (una sola vez) y su experiencia
function earn(id) {
  if (!room || room.training || me.watch) return;
  const a = achState(); if (a.got.includes(id) || !ACH_BY[id]) return;
  a.got.push(id);
  const before = playerLevel(); profile.xp += ACH_XP;
  if (playerLevel() > before) pendingLevelUp = { from: pendingLevelUp ? pendingLevelUp.from : before, to: playerLevel() };
  if (room.state === 'playing') gainXp(ACH_XP, 'Logro');
  const [, name] = ACH_BY[id];
  setTimeout(() => showBanner('¡Logro conseguido!', `${name} · +${ACH_XP} exp.`, true), 1400);
  S.play('streak', 0.6);
  saveProfile(); renderLevel();
  if (curTab === 'profile') renderProfile();
}
function achKill(m) {
  if (m.k === me.id && m.v !== me.id) { earn('first'); if ((m.ks || 0) >= 8) earn('streak'); }
  if (playerInfo(m.v)?.al === 'reina' && room?.state === 'playing') earn('queen');   // la Reina cae: logro para todo el equipo
}
function achEmote(id) {
  const a = achState(); if (!a.em.includes(id)) a.em.push(id);
  if (EMOTES.every(([e]) => a.em.includes(e))) earn('emotes'); else saveProfile();
}
function achFlag() { matchFlags++; if (matchFlags >= 3) earn('flags'); }
// al terminar la partida, con sus resultados
function achMatch(m) {
  if (!room || room.training) return;
  const s = m.stats || {}, st = profile.stats, a = achState(), mode = room.settings.mode;
  if (m.won && !(s.deaths > 0)) earn('clean');
  if (m.won && mode === 'gun') earn('gun');
  if (mode === 'waves' && room.wave?.won) earn('waves');
  if ((s.assists || 0) >= 5) earn('team');
  if (st.heads >= 25) earn('heads');
  if (st.matches >= 25) earn('veteran');
  if (MAPS[room.settings.map] && !a.maps.includes(room.settings.map)) a.maps.push(room.settings.map);
  if (Object.keys(MAPS).every(k => a.maps.includes(k))) earn('maps');
  matchFlags = 0;
  saveProfile();
}
function achHTML() {
  const a = achState();
  return ACH.map(([id, name, how, icon]) => {
    const ok = a.got.includes(id);
    return `<li class="${ok ? 'got' : ''}" title="${how}"><span class="achIco">${icon}</span><b>${name}</b><small>${how}</small></li>`;
  }).join('');
}
// ---------- gestos: tecla G (o el botón Gestos) y luego 1 a 4 ----------
const EMOTES = [['wave', 'Saludar', '👋'], ['cheer', 'Celebrar', '🙌'], ['dance', 'Bailar', '💃'], ['laugh', 'Reírse', '😂']];
let emoteTimer = 0, emoteAt = 0;
$('emoteWheel').innerHTML = EMOTES.map(([id, name, ico], i) => `<button type="button" role="menuitem" data-emote="${id}"><kbd>${i + 1}</kbd><span class="eIco" aria-hidden="true">${ico}</span>${name}</button>`).join('');
const emoteOpen = () => !$('emoteWheel').hidden;
function toggleEmotes(on = !emoteOpen()) {
  if (on && !(room && (room.state === 'playing' || room.state === 'ended'))) return;
  $('emoteWheel').hidden = !on;
  clearTimeout(emoteTimer); if (on && settings.wheelMode !== 'hold') emoteTimer = setTimeout(() => toggleEmotes(false), 4000);
}
function doEmote(id) {
  toggleEmotes(false);
  if (performance.now() - emoteAt < 1200) return;   // uno cada poco
  emoteAt = performance.now(); achEmote(id);
  sendMsg({ t: 'emote', e: id });
}
$('emoteWheel').addEventListener('click', e => { const b = e.target.closest('button[data-emote]'); if (b) doEmote(b.dataset.emote); });
function onEmote(m) {
  const E = EMOTES.find(x => x[0] === m.e); if (!E) return;
  const av = m.id === me.id ? me.avatar : others.get(m.id)?.av;
  if (av) av.ch.setEmote(m.e, 2.6);
  for (const p of podiumAvs) if (p.pid === m.id) { p.ch.setEmote(m.e, 2.6); setTimeout(() => p.ch.setEmote(p.baseEmote, 999), 2700); }
  // icono que sube sobre la cabeza (el tuyo, delante de la cámara si vas en primera persona)
  let at = null;
  if (m.id === me.id && settings.view === 'first' && me.alive) at = game.camera.position.clone().add(new THREE.Vector3(0, -0.2, -3).applyQuaternion(game.camera.quaternion));
  else if (av && av.root.visible) at = av.root.position.clone().add(new THREE.Vector3(0, 2.1 * (av.root.scale.x || 1), 0));
  if (at) K.FX.text(game, at, E[2], { color: '#ffffff', size: 1.3, life: 1.6 });
}

// ---------- chat rápido: tecla B y luego 1 a 6 (solo frases fijas) ----------
let chatTimer = 0, chatAt = 0;
$('chatWheel').innerHTML = QUICK_CHAT.map((t, i) => `<button type="button" role="menuitem" data-qc="${i}"><kbd>${i + 1}</kbd>${t}</button>`).join('');
const chatOpen = () => !$('chatWheel').hidden;
function toggleChat(on = !chatOpen()) {
  if (on && !(room && (room.state === 'playing' || room.state === 'ended'))) return;
  if (on) toggleEmotes(false);
  $('chatWheel').hidden = !on;
  clearTimeout(chatTimer); if (on && settings.wheelMode !== 'hold') chatTimer = setTimeout(() => toggleChat(false), 4000);
}
function doChat(i) {
  toggleChat(false);
  if (performance.now() - chatAt < 1500) return;
  chatAt = performance.now();
  sendMsg({ t: 'qc', i });
}
$('chatWheel').addEventListener('click', e => { const b = e.target.closest('button[data-qc]'); if (b) doChat(+b.dataset.qc); });
// bocadillo sobre la cabeza (o delante de la cámara si eres tú en primera persona)
function floatAbove(id, text, opt) {
  const av = id === me.id ? me.avatar : others.get(id)?.av;
  let at = null;
  if (id === me.id && settings.view === 'first' && me.alive) at = game.camera.position.clone().add(new THREE.Vector3(0, -0.2, -3).applyQuaternion(game.camera.quaternion));
  else if (av && av.root.visible) at = av.root.position.clone().add(new THREE.Vector3(0, 2.1 * (av.root.scale.x || 1), 0));
  if (at) K.FX.text(game, at, text, opt);
}
function onQuickChat(m) {
  const t = QUICK_CHAT[m.i], who = playerInfo(m.id); if (!t || !who) return;
  floatAbove(m.id, t, { color: '#ffffff', size: 0.75, life: 2.2 });
  const li = document.createElement('li'); li.className = 'qc';
  li.textContent = `${m.id === me.id ? 'Tú' : who.name}: ${t}`;
  $('feed').prepend(li); setTimeout(() => li.remove(), 5000);
  while ($('feed').children.length > 5) $('feed').lastChild.remove();
  S.play('grab', 0.35);
}

// ---------- repetición del derribo final (a cámara lenta, antes del podio) ----------
let replay = null;
const replayOn = () => !!replay;
function onReplay(m) {
  if (!Array.isArray(m.f) || m.f.length < 2 || !m.k) return;
  replay = { f: m.f, s: m.s || [], k: m.k, pt: Math.max(0, m.k.t - 2400), done: new Set(), lines: [], killDone: false, a0: Math.random() * Math.PI * 2 };
  clearPodium(); endedAt = 0;
  $('replayTag').hidden = false;
  renderScreens();
}
function endReplay() {
  if (!replay) return;
  for (const l of replay.lines) { game.scene.remove(l.line); l.line.geometry.dispose(); l.line.material.dispose(); }
  replay = null; $('replayTag').hidden = true;
  renderScreens();
}
$('replayTag').addEventListener('click', endReplay);
addEventListener('keydown', e => { if (replay && (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter')) endReplay(); });
// posición de cada uno en el instante t de la grabación
function replayAt(t) {
  const f = replay.f; let i = 0;
  while (i < f.length - 2 && f[i + 1].t <= t) i++;
  const a = f[i], b = f[i + 1], k = THREE.MathUtils.clamp((t - a.t) / Math.max(1, b.t - a.t), 0, 1);
  const out = new Map();
  for (const pa of a.p) {
    const pb = b.p.find(x => x[0] === pa[0]) || pa;
    out.set(pa[0], { p: new THREE.Vector3(pa[1] + (pb[1] - pa[1]) * k, pa[2] + (pb[2] - pa[2]) * k, pa[3] + (pb[3] - pa[3]) * k),
      q: new THREE.Quaternion(pa[4], pa[5], pa[6], pa[7]).slerp(new THREE.Quaternion(pb[4], pb[5], pb[6], pb[7]), k), alive: (k < 0.5 ? pa : pb)[8] });
  }
  return out;
}
function stepReplay(dt) {
  const R = replay, K = R.k, now = performance.now();
  const slow = Math.abs(R.pt - K.t) < 600 ? 0.28 : 0.6;   // aún más lento justo en el derribo
  R.pt += dt * 1000 * slow;
  if (R.pt > K.t + 1100) { endReplay(); return; }
  const pos = replayAt(Math.min(R.pt, R.f[R.f.length - 1].t));
  for (const [id, s] of pos) {
    const av = id === me.id ? me.avatar : others.get(id)?.av; if (!av) continue;
    av.root.position.copy(s.p); av.root.quaternion.copy(s.q); av.root.visible = !!s.alive || (id === K.v && R.pt < K.t);
  }
  // disparos: un trazo que se apaga enseguida
  for (const s of R.s) if (s.t <= R.pt && !R.done.has(s)) {
    R.done.add(s);
    const o = new THREE.Vector3(...s.o), d = new THREE.Vector3(...s.d), end = o.clone().addScaledVector(d, 60);
    const rock = segAsteroids(ROCKS, o.toArray(), end.toArray()); if (rock) end.lerpVectors(o, end, rock.t);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([o, end]), new THREE.LineBasicMaterial({ color: s.w === 'charge' ? '#ff9d4d' : '#ffe08a', transparent: true, opacity: 1 }));
    game.scene.add(line); R.lines.push({ line, born: now });
  }
  for (const l of R.lines) l.line.material.opacity = Math.max(0, 1 - (now - l.born) / 450);
  if (!R.killDone && R.pt >= K.t) {
    R.killDone = true;
    const at = new THREE.Vector3(...K.at), kn = playerInfo(K.k)?.name || '', vn = playerInfo(K.v)?.name || '';
    fireball(at, 3.5); burst(at, { count: 40, speed: 20, size: 0.3, life: 0.8, gravity: 0, drag: 2.4, shape: 'spark', color: ['#ffffff', '#ffc46b', '#ff8a3c'], up: 0 });
    S.play('boom', 0.8);
    showBanner('Derribo final', `${K.k === me.id ? 'Tú' : kn} → ${K.v === me.id ? 'tú' : vn}`, true);
  }
  // cámara de derribo: detrás de quien dispara, mirando hacia el derribado, y se desliza un poco de lado
  const v = pos.get(K.v)?.p || new THREE.Vector3(...K.at), kp = pos.get(K.k)?.p || v;
  const back = kp.clone().sub(v); if (back.lengthSq() < 0.01) back.set(0, 0, 1); back.normalize();
  const side = new THREE.Vector3().crossVectors(back, WORLD_UP); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize();
  const sway = Math.sin(R.a0 + R.pt / 1000 * 0.7) * 3.2;
  const cam = game.camera;
  cam.position.copy(kp).addScaledVector(back, 6.5).addScaledVector(side, sway).addScaledVector(WORLD_UP, 2.2);
  cam.up.set(0, 1, 0); cam.lookAt(kp.clone().lerp(v, 0.55));
  if (cam.fov !== 55) { cam.fov = 55; cam.updateProjectionMatrix(); }
  stage.visible = false; stageLight.intensity = 0;
  if (previewAv) previewAv.root.visible = false;
  updateViewModel(dt, false);
}

// ---------- modo espectador: mirar una sala sin jugar (clic: siguiente piloto · espacio: vista general) ----------
let watchId = null, watchFree = false;
function watchList() { return [...others.entries()].filter(([, o]) => o.alive && !o.info?.al).map(([id]) => id); }
function nextWatch(step = 1) {
  const l = watchList(); if (!l.length) return null;
  const i = l.indexOf(watchId);
  return l[((i < 0 ? 0 : i + step) % l.length + l.length) % l.length];
}
function watchCam(dt) {
  if (watchFree || !watchId || !others.get(watchId)?.alive) { if (!watchFree) watchId = nextWatch(0); }
  me.killerId = watchFree ? null : watchId;
  const tag = watchFree || !watchId ? 'Vista general' : `Mirando a ${esc(others.get(watchId)?.info?.name || '')}`;
  if ($('watchWho').innerHTML !== tag) $('watchWho').innerHTML = tag;
  if (!me.killerId) {   // vista general: gira despacio alrededor del mapa
    orbit += dt;
    const cam = game.camera, r = map.radius * 0.95, a = orbit * 0.06;
    cam.position.set(Math.cos(a) * r, r * 0.35, Math.sin(a) * r); cam.up.set(0, 1, 0); cam.lookAt(0, 0, 0);
    if (game.look) game.look.focus = new THREE.Vector3();
    return true;
  }
  return false;
}

// ---------- aspectos de arma y estelas del turbo ----------
const SKIN_NAMES = { none: 'Normal', gold: 'Dorado', neon: 'Neón', ice: 'Hielo', lava: 'Lava', galaxy: 'Galaxia' };
const TRAIL_NAMES = { none: 'Normal', comet: 'Cometa', fire: 'Fuego', rainbow: 'Arcoíris' };
const SKIN_CSS = { none: 'linear-gradient(135deg,#8b93a6,#4a5162)', gold: 'linear-gradient(135deg,#fff0a8,#ffc23d 45%,#a86a00)', neon: 'linear-gradient(135deg,#ff9bff,#ff3df5 50%,#5a00b8)',
  ice: 'linear-gradient(135deg,#ffffff,#8ff0ff 50%,#2b7fd6)', lava: 'linear-gradient(135deg,#ffd36b,#ff5a1f 45%,#5c0d00)', galaxy: 'radial-gradient(circle at 30% 30%,#ffffff 0 2%,transparent 3%),radial-gradient(circle at 70% 60%,#ffd6ff 0 2%,transparent 3%),linear-gradient(135deg,#1b0d4a,#9a6bff 55%,#ff5cd0)' };
const TRAIL_CSS = { none: 'linear-gradient(90deg,#8ff6ff,#3b5f7a)', comet: 'linear-gradient(90deg,#ffffff,#5fe4ff 40%,transparent)', fire: 'linear-gradient(90deg,#fff1a8,#ff7a2a 45%,#7a1200)', rainbow: 'linear-gradient(90deg,#ff5c7a,#ffd166,#7be08a,#5fe4ff,#9a6bff)' };
const galaxyCol = new THREE.Color();
function skinColor(skin) {
  if (skin === 'galaxy') return galaxyCol.setHSL(0.72 + Math.sin(game.time * 0.8) * 0.12, 0.85, 0.62);
  return SKINS[skin] ? new THREE.Color(SKINS[skin]) : null;
}
// color de los disparos: el del aspecto si lleva uno, si no el del traje
const shotColor = (info) => (info && SKINS[info.skin]) ? (info.skin === 'galaxy' ? '#' + skinColor('galaxy').getHexString() : SKINS[info.skin]) : (info?.color || '#ffffff');
const skinMats = new Map();
function skinMat(orig, skin) {
  const key = orig.uuid + skin; let m = skinMats.get(key);
  if (!m) {
    m = orig.clone(); const c = new THREE.Color(SKINS[skin]);
    if (m.color) m.color.lerp(c, skin === 'galaxy' ? 0.55 : 0.72);
    if (m.emissive) { m.emissive.copy(c); m.emissiveIntensity = skin === 'neon' || skin === 'galaxy' ? 0.7 : 0.32; }
    if ('metalness' in m && (skin === 'gold' || skin === 'ice')) { m.metalness = Math.max(m.metalness, 0.7); m.roughness = Math.min(m.roughness, 0.3); }
    skinMats.set(key, m);
  }
  return m;
}
// pinta el arma de un avatar (o del arma en primera persona) con el aspecto elegido
function paintGun(av, skin) {
  if (!av || !av.gun) return;
  const want = `${skin || 'none'}|${av.lookW || ''}`;
  if (av.paintedSkin === want) return;
  av.paintedSkin = want;
  av.gun.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    o.userData.gunPart = true;
    if (!o.userData.mat0) o.userData.mat0 = o.material;
    o.material = SKINS[skin] ? skinMat(o.userData.mat0, skin) : o.userData.mat0;
  });
}
// Galaxia: el brillo del arma cambia de tono poco a poco
function tickGalaxy(av) {
  if (!av || !av.gun || !av.paintedSkin?.startsWith('galaxy')) return;
  const c = skinColor('galaxy');
  av.gun.traverse(o => { if (o.isMesh && o.material && o.material.emissive && o.userData.mat0) o.material.emissive.copy(c); });
}
const trailMats = new Map();
function trailMat(trail) {
  if (!TRAILS[trail]) return flameMat();
  let m = trailMats.get(trail);
  if (!m) { m = flameMat().clone(); if (trail !== 'rainbow') m.color.set(TRAILS[trail]).multiplyScalar(1.2); trailMats.set(trail, m); }
  if (trail === 'rainbow') m.color.setHSL((game.time * 0.35) % 1, 1, 0.6);
  return m;
}
// estela de chispas detrás del piloto cuando va con turbo
function trailSparks(av, trail, sprint, thrust) {
  if (!TRAILS[trail] || !sprint || thrust < 0.5 || !av.root.visible) return;
  const now = performance.now(); if (now - (av.sparkT || 0) < 70) return;
  av.sparkT = now;
  const back = new THREE.Vector3(0, 0.1, 0.55).applyQuaternion(av.root.quaternion).add(av.root.position);
  const col = trail === 'rainbow' ? ['#' + new THREE.Color().setHSL((game.time * 0.35) % 1, 1, 0.6).getHexString(), '#ffffff'] : [TRAILS[trail], '#ffffff'];
  burst(back, { count: 4, speed: 1.6, size: 0.18, life: 0.55, gravity: 0, drag: 1.5, shape: 'spark', color: col, up: 0 });
}

// ---------- red y rendimiento en partida: ping (directa / reenviada), FPS y aviso de calidad mínima ----------
let netInfo = null, fpsNow = 0, slowSecs = 0;
async function pollNet() {
  if (!room || room.state !== 'playing' || room.training) { netInfo = null; return; }
  netInfo = await connStats();
}
setInterval(pollNet, 2000);
// FPS reales (cuenta fotogramas dibujados por segundo) y aviso si van muy bajos un buen rato
{
  let frames = 0, t0 = performance.now();
  game.lateUpdate(() => {
    frames++;
    const now = performance.now(); if (now - t0 < 1000) return;
    fpsNow = Math.round(frames * 1000 / (now - t0)); frames = 0; t0 = now;
    const inMatch = room && room.state === 'playing' && !document.hidden;
    if (inMatch && fpsNow < 25 && settings.quality !== 'min') slowSecs++; else slowSecs = Math.max(0, slowSecs - 1);
    if (slowSecs >= 8 && !localGet('gc-aviso-minima') && $('perfAsk').hidden) { $('perfAsk').hidden = false; localSet('gc-aviso-minima', '1'); }
    renderNetBadge();
  }, 32);
}
function renderNetBadge() {
  const el = $('netBadge'), show = room && room.state === 'playing' && !room.training && (settings.netBadge || settings.showFps);
  el.hidden = !show; if (!show) return;
  const parts = [];
  if (settings.netBadge && netInfo) {
    if (netInfo.kind === 'host') parts.push('<i class="q good"></i>Anfitrión');
    else {
      const ms = netInfo.rtt, q = ms == null ? 'mid' : ms < 80 ? 'good' : ms < 160 ? 'mid' : 'bad';
      parts.push(`<i class="q ${q}"></i>${ms == null ? '—' : ms} ms · ${netInfo.kind === 'relay' ? 'Reenviada' : 'Directa'}`);
    }
  }
  if (settings.showFps) parts.push(`${fpsNow} FPS`);
  const html = parts.join('<span class="sep"></span>');
  if (el.innerHTML !== html) el.innerHTML = html;
  el.hidden = !html;
}
$('perfYes').addEventListener('click', () => { $('perfAsk').hidden = true; setValue('quality', 'min'); showBanner('Calidad mínima', 'Se puede cambiar en Ajustes > Gráficos'); });
$('perfNo').addEventListener('click', () => { $('perfAsk').hidden = true; });
// prueba de conexión (Ajustes > Red)
let netTestHTML = '';
async function runNetTest(btn) {
  btn.disabled = true; btn.textContent = 'Probando… (unos segundos)';
  const r = await testConnection();
  let verdict, cls, tip;
  if (!r.signal) { verdict = 'Bloqueada'; cls = 'bad'; tip = 'No se llega al servidor que une las salas (PeerJS). Puede que la red del centro lo bloquee: prueba con otra red o con los datos del móvil.'; }
  else if (r.srflx) { verdict = 'Conexión directa'; cls = 'good'; tip = 'Tu red deja jugar directamente con los demás: es lo más rápido.'; }
  else if (r.relay) { verdict = 'Solo reenviada'; cls = 'mid'; tip = 'Tu red no deja conectar directo, pero sí por el servidor de reenvío. Se puede jugar, con un poco más de retraso.'; }
  else { verdict = 'Bloqueada'; cls = 'bad'; tip = 'Tu red no deja salir ninguna conexión del juego. Prueba con otra red, o que cree la sala alguien con conexión directa.'; }
  const row = (ok, txt) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '✕'} ${txt}</li>`;
  netTestHTML = `<b class="netVerdict ${cls}">${verdict}</b><p>${tip}</p><ul>`
    + row(r.signal, 'Servidor de salas (PeerJS)') + row(r.srflx, 'Conexión directa (UDP)') + row(r.relay, `Servidor de reenvío${r.relayTcp ? ' (también por TCP)' : ''}`) + '</ul>';
  if (setSection === 'red') renderSettings();
}
// ---------- pase gratuito: el camino de niveles con lo que se gana en cada uno ----------
const PASS_LEVELS = Math.max(...Object.values(UNLOCKS.species), ...Object.values(UNLOCKS.accessory), ...Object.values(UNLOCKS.skin), ...Object.values(UNLOCKS.trail), ...COLORS.map((c, i) => colorLevel(i)));
// rareza de cada recompensa (solo cambia el color de su casilla)
const TIER_NAMES = { comun: 'Común', raro: 'Rara', epico: 'Épica', legend: 'Legendaria' };
const rewardTier = r => (r.v === 'mecha' || r.v === 'crown' || r.v === 'galaxy') ? 'legend' : (r.cat === 'species' || r.cat === 'skin') ? 'epico' : (r.cat === 'acc' || r.cat === 'trail') ? 'raro' : 'comun';
function rewardsAt(n) {
  const out = [];
  for (const [sp, l] of Object.entries(UNLOCKS.species)) if (l === n && n > 1) out.push({ cat: 'species', v: sp, name: SPECIES_NAMES[sp], kind: 'Especie' });
  for (const [a, l] of Object.entries(UNLOCKS.accessory)) if (l === n && n > 1) out.push({ cat: 'acc', v: a, name: ACC_NAMES[a], kind: 'Accesorio' });
  COLORS.forEach((c, i) => { if (colorLevel(i) === n && n > 1) out.push({ cat: 'color', v: c, name: COLOR_NAMES[c], kind: 'Traje' }); });
  for (const [s, l] of Object.entries(UNLOCKS.skin)) if (l === n && n > 1) out.push({ cat: 'skin', v: s, name: SKIN_NAMES[s], kind: 'Aspecto de arma' });
  for (const [s, l] of Object.entries(UNLOCKS.trail)) if (l === n && n > 1) out.push({ cat: 'trail', v: s, name: TRAIL_NAMES[s], kind: 'Estela del turbo' });
  return out;
}
// recompensa que se está mirando en el pase: el piloto del centro se la prueba

const rewardKey = r => r.cat === 'species' ? lookKey(r.v) : r.cat === 'acc' ? accKey(r.v) : r.cat === 'color' ? lookKey(undefined, r.v) : null;
const rewardPatch = r => ({ species: { species: r.v }, acc: { accessory: r.v }, color: { color: r.v }, skin: { skin: r.v }, trail: { trail: r.v } })[r.cat];
const LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1Zm2 0h6V7a3 3 0 0 0-6 0v3Z"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L20.1 8.4 18.7 7z"/></svg>';
function renderPassPick() {
  const box = $('passPick'), r = passView;
  if (!r) { box.innerHTML = ''; return; }
  const got = playerLevel() >= r.n, tier = rewardTier(r);
  const worn = r.cat === 'species' ? me.species === r.v : r.cat === 'acc' ? me.accessory === r.v : r.cat === 'skin' ? me.skin === r.v : r.cat === 'trail' ? me.trail === r.v : me.color === r.v;
  box.className = `tier-${tier}`;
  box.innerHTML = `<span class="rar">${TIER_NAMES[tier]}</span><b>${r.name}</b><span class="pkind">${r.kind}</span>`
    + (got ? `<span class="st">Ya es tuyo</span>${worn ? '<span class="pkind">Lo llevas puesto</span>' : '<button type="button" class="btn" id="passEquip">Ponérmelo</button>'}`
      : `<span class="st lock">Se consigue en el nivel ${r.n}</span>`);
  const eq = $('passEquip');
  if (eq) eq.addEventListener('click', () => { applyLook(rewardPatch(r)); renderPass(); });
}
function renderPass() {
  const lv = playerLevel(), { into, need, k } = xpProgress();
  $('passLevel').textContent = `Nivel ${lv}`; $('passXpText').textContent = lv >= PASS_LEVELS ? 'Pase completado' : `${into} / ${need} exp. para el nivel ${lv + 1}`;
  $('passXpFill').style.transform = `scaleX(${Math.min(1, Math.max(0, k)).toFixed(3)})`;
  const all = [], slots = [];
  for (let n = 2; n <= PASS_LEVELS; n++) {
    const rw = rewardsAt(n); if (!rw.length) continue;
    const got = lv >= n, cur = n === lv + 1;
    const tiles = rw.map(r => {
      r.n = n; const i = all.push(r) - 1, key = rewardKey(r), pic = key && thumbs.get(key);
      if (key && !pic) wantThumb(key);
      const on = !!passView && passView.cat === r.cat && passView.v === r.v;
      return `<button type="button" class="prew tier-${rewardTier(r)}" data-i="${i}" aria-pressed="${on}" aria-label="${r.kind} ${r.name}, nivel ${n}${got ? ', conseguido' : ', bloqueado'}">`
        + (pic ? `<img alt="" src="${pic}">` : r.cat === 'color' ? `<span class="sw" style="background:${r.v}"></span>` : r.cat === 'skin' ? `<span class="sw skinSw" style="background:${SKIN_CSS[r.v]}"></span>` : r.cat === 'trail' ? `<span class="sw trailSw" style="background:${TRAIL_CSS[r.v]}"></span>` : '')
        + `<span class="${got ? 'ok' : 'lk'}">${got ? CHECK_SVG : LOCK_SVG}</span><span class="nm">${r.name}</span></button>`;
    }).join('');
    slots.push(`<li class="pslot${got ? ' got' : ''}${cur ? ' cur half' : ''}"><div class="prews">${tiles}</div><span class="lvl">${n}</span></li>`);
  }
  renderPass.all = all;
  const keepX = $('passTrack').scrollLeft;
  $('passTrack').innerHTML = slots.join(''); $('passTrack').scrollLeft = keepX;
  if (!passView) {
    passView = all.find(r => r.n > lv) || all[all.length - 1];
    $('passTrack').querySelector(`[data-i="${all.indexOf(passView)}"]`)?.setAttribute('aria-pressed', 'true');
  }
  renderPassPick();
  const curEl = $('passTrack').querySelector('.cur');
  if (curEl && !renderPass.scrolled) { $('passTrack').scrollLeft = Math.max(0, curEl.offsetLeft - 60); renderPass.scrolled = true; }
}
$('passTrack').addEventListener('click', e => {
  const b = e.target.closest('.prew'); if (!b) return;
  passView = renderPass.all[+b.dataset.i];
  for (const x of $('passTrack').querySelectorAll('.prew')) x.setAttribute('aria-pressed', String(x === b));
  S.play('grab', 0.4); renderPassPick();
});

renderLevel();   // tarjeta de nivel del lobby al arrancar

// ---------- experiencia durante la partida: avisos "+100 Derribo" junto a la mira y contador ----------
const liveXp = { total: 0 };
function resetMatchXp() {
  liveXp.total = 0;
  $('xpChipNum').textContent = '+0'; $('xpChip').hidden = true; $('xpPops').innerHTML = '';
}
function gainXp(n, why) {
  if (!room || room.state !== 'playing' || !n) return;
  liveXp.total += n;
  $('xpChip').hidden = false; $('xpChipNum').textContent = `+${liveXp.total}`;
  const chip = $('xpChip'); chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump');
  const el = document.createElement('div');
  el.className = 'xpPop'; el.innerHTML = `<b>+${n}</b><span>${why}</span>`;
  $('xpPops').prepend(el);
  while ($('xpPops').children.length > 4) $('xpPops').lastChild.remove();
  setTimeout(() => el.remove(), 2200);
}

// ---------- pantalla de subida de nivel: lo desbloqueado, con el piloto del lobby probándoselo ----------
let pendingLevelUp = null, lvlRewards = [];
function showLevelUp() {
  if (!pendingLevelUp || (room && room.state !== 'lobby')) return;
  const { from, to } = pendingLevelUp; pendingLevelUp = null;
  lvlRewards = [];
  for (let n = from + 1; n <= to; n++) for (const r of rewardsAt(n)) { r.n = n; lvlRewards.push(r); }
  $('lvlUpBadge').textContent = to; $('lvlUpTitle').textContent = `Nivel ${to}`;
  $('lvlUpNote').textContent = lvlRewards.length ? 'Pulsa una recompensa para verla en tu piloto.' : 'En este nivel no hay recompensa nueva. Sigue jugando.';
  setTab('play');
  renderLevelUp(lvlRewards[0] || null);
  $('lvlUp').hidden = false; S.play('win');
  $('lvlUpOk').focus();
}
function renderLevelUp(pick) {
  lvlView = pick;
  $('lvlUpList').innerHTML = lvlRewards.map((r, i) => {
    const key = rewardKey(r), pic = thumbs.get(key); if (!pic) wantThumb(key);
    return `<button type="button" class="prew tier-${rewardTier(r)}" data-i="${i}" aria-pressed="${r === pick}">`
      + (pic ? `<img alt="" src="${pic}">` : r.cat === 'color' ? `<span class="sw" style="background:${r.v}"></span>` : '')
      + `<span class="ok">${CHECK_SVG}</span><span class="nm">${r.name}</span></button>`;
  }).join('');
  const worn = pick && (pick.cat === 'species' ? me.species === pick.v : pick.cat === 'acc' ? me.accessory === pick.v : me.color === pick.v);
  $('lvlUpWear').hidden = !pick; $('lvlUpWear').disabled = !!worn;
  $('lvlUpWear').textContent = worn ? 'Ya lo llevas' : pick ? `Ponerme ${pick.kind.toLowerCase() === 'traje' ? 'el traje' : pick.name}` : '';
}
$('lvlUpList').addEventListener('click', e => {
  const b = e.target.closest('.prew'); if (!b) return;
  S.play('grab', 0.4); renderLevelUp(lvlRewards[+b.dataset.i]);
});
$('lvlUpWear').addEventListener('click', () => {
  const r = lvlView; if (!r) return;
  applyLook(r.cat === 'species' ? { species: r.v } : r.cat === 'acc' ? { accessory: r.v } : { color: r.v });
  renderLevelUp(r);
});
function closeLevelUp() { $('lvlUp').hidden = true; lvlView = null; renderLevel(); }
$('lvlUpOk').addEventListener('click', closeLevelUp);
$('lvlUp').addEventListener('keydown', e => { if (e.key === 'Escape') closeLevelUp(); });

// fin de partida: el servidor manda la experiencia ganada y el progreso ya guardado en la cuenta
async function onMatchXp(m) {
  const before = playerLevel(), today = new Date().toISOString().slice(0, 10), daily = profile.lastDay !== today;
  const parts = [...(m.parts || []), ...(daily ? [['Primera partida del día', XP.daily]] : [])];
  const gain = parts.reduce((a, [, n]) => a + n, 0), s = m.stats || {}, st = profile.stats;
  profile.xp += gain; profile.lastDay = today;
  st.matches++; if (m.won) st.wins++;
  st.kills += s.kills || 0; st.deaths += s.deaths || 0; st.assists += s.assists || 0; st.best = Math.max(st.best, s.best || 0);
  st.heads += s.heads || 0; st.minutes += s.minutes || 0;
  dailyProgress('matches', 1); if (m.won) dailyProgress('win', 1);
  achMatch(m);
  saveProfile(); renderLevel();
  m = { ...m, gain, parts, saved: true };
  const after = playerLevel(), { k, into, need } = xpProgress();
  $('rXp').hidden = false; $('rXpGain').textContent = `+${m.gain} de experiencia`;
  $('rXpGain').title = (m.parts || []).map(([why, n]) => `${why} +${n}`).join(', ');
  $('rXpFill').style.transform = `scaleX(${Math.min(1, Math.max(0, k)).toFixed(3)})`;
  $('rXpText').textContent = after > before ? `¡Subes al nivel ${after}!` : `Nivel ${after}: ${into} / ${need}`;
  if (cloudOn() && !(await saveAccount())) $('rXpText').textContent += ' (no se pudo guardar en la nube; se guardará en la siguiente)';
  if (after > before) {
    pendingLevelUp = { from: pendingLevelUp ? Math.min(pendingLevelUp.from, before) : before, to: after };
    setTimeout(() => showBanner(`¡Nivel ${after}!`, 'Al volver a la sala verás lo que has desbloqueado', true), 600);
  }
}

// ---------- taquilla: huecos (especie, accesorio, traje) y estante con los objetos ----------
function applyLook(patch) {
  Object.assign(me, patch);
  localSet('gc-especie', me.species); localSet('gc-accesorio', me.accessory); localSet('gc-color', me.color); localSet('gc-aspecto', me.skin); localSet('gc-estela', me.trail);
  sendMsg({ t: 'look', species: me.species, color: me.color, accessory: me.accessory, skin: me.skin, trail: me.trail, loadout: me.loadout });
  S.play('grab', 0.6);
  renderLocker(); renderLookCard();
}
// view: 'f' de frente (siempre, salvo...) 'b' de espaldas: solo la casilla de la capa en el estante de accesorios
const lookKey = (s = me.species, c = me.color, a = me.accessory, view = 'f') => `${s}|${c}|${a}|${view}`;
const accKey = a => lookKey(undefined, undefined, a, a === 'cape' ? 'b' : 'f');
function thumbImg(img, key) {
  const url = thumbs.get(key);
  if (url) { if (img.src !== url) img.src = url; img.hidden = false; } else { img.hidden = true; wantThumb(key); }
}
function renderLookCard() {
  $('lookName').textContent = SPECIES_NAMES[me.species];
  $('lookAcc').textContent = `${ACC_WITH[me.accessory]}, traje ${COLOR_NAMES[me.color].toLowerCase()}`;
  thumbImg($('lookThumb'), lookKey());
}
function renderLocker() {
  for (const slot of document.querySelectorAll('.slot')) {
    const cat = slot.dataset.cat;
    slot.setAttribute('aria-pressed', String(cat === lockerCat));
    slot.querySelector('b').textContent = cat === 'species' ? SPECIES_NAMES[me.species] : cat === 'acc' ? ACC_NAMES[me.accessory] : cat === 'color' ? COLOR_NAMES[me.color]
      : cat === 'skin' ? SKIN_NAMES[me.skin] : cat === 'trail' ? TRAIL_NAMES[me.trail]
      : cat === 'weapon' ? WEAPONS[me.loadout.weapon].name : ABILITIES[me.loadout.ability].name;
    if (cat === 'color') slot.querySelector('.swatch').style.background = me.color;
    else if (cat === 'skin') slot.querySelector('.swatch').style.background = SKIN_CSS[me.skin];
    else if (cat === 'trail') slot.querySelector('.swatch').style.background = TRAIL_CSS[me.trail];
    else if (cat === 'weapon' || cat === 'ability') { const id = me.loadout[cat], pic = thumbs.get(gearKey(id)); slot.querySelector('.sthumb').innerHTML = pic ? `<img alt="" src="${pic}">` : GEAR_ICONS[id]; }
    else thumbImg(slot.querySelector('img'), lookKey());
  }
  if (lockerCat === 'weapon' || lockerCat === 'ability') { renderGearShelf(); return; }
  const items = lockerCat === 'species' ? SPECIES_GROUPS.flatMap(([title, list]) => [[null, title], ...list.map(s => [s, SPECIES_NAMES[s], s === me.species, lookKey(s)])])
    : lockerCat === 'acc' ? ACC_OK.map(a => [a, ACC_NAMES[a], a === me.accessory, accKey(a)])
    : lockerCat === 'skin' ? Object.keys(UNLOCKS.skin).map(s => [s, SKIN_NAMES[s], s === me.skin, null])
    : lockerCat === 'trail' ? Object.keys(UNLOCKS.trail).map(s => [s, TRAIL_NAMES[s], s === me.trail, null])
    : COLORS.map(c => [c, COLOR_NAMES[c], c === me.color, null]);
  $('shelfTitle').textContent = { species: 'Especie', acc: 'Accesorio', color: 'Color del traje', skin: 'Aspecto del arma', trail: 'Estela del turbo' }[lockerCat];
  const swBg = v => lockerCat === 'skin' ? SKIN_CSS[v] : lockerCat === 'trail' ? TRAIL_CSS[v] : v;
  $('shelfCount').textContent = lockerCat === 'skin' ? 'También tiñe tus disparos' : lockerCat === 'trail' ? 'Se ve al usar el turbo' : `${items.filter(it => it[0]).length} para elegir`;
  const cat = lockerCat === 'acc' ? 'accessory' : lockerCat;
  $('shelfGrid').innerHTML = items.map(([v, name, on, key]) => {
    if (v === null) return `<p class="shelfGroup">${name}</p>`;
    const need = unlockLevel(cat, v), locked = !on && need > playerLevel();
    return `<button type="button" class="tile${locked ? ' locked' : ''}" role="radio" aria-checked="${on}" aria-disabled="${locked}" tabindex="${on ? 0 : -1}" data-v="${v}"${locked ? ` title="Se desbloquea en el nivel ${need}"` : ''}>
      <span class="pic${key ? '' : ' swatch'}">${key ? (thumbs.get(key) ? `<img alt="" src="${thumbs.get(key)}">` : '<span class="shimmer"></span>') : `<span style="background:${swBg(v)}"></span>`}</span>${locked ? `<span class="lockTag">Nivel ${need}</span>` : ''}<span class="tName">${name}</span></button>`;
  }).join('');
  for (const [v, , , key] of items) if (v && key && !thumbs.has(key)) wantThumb(key);
}
document.querySelectorAll('.slot').forEach(slot => slot.addEventListener('click', () => { lockerCat = slot.dataset.cat; renderLocker(); }));
$('shelfGrid').addEventListener('click', e => {
  const b = e.target.closest('.tile'); if (!b) return;
  if (b.classList.contains('locked')) { S.play('empty'); b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 180 }); return; }
  if (lockerCat === 'ability' && (UNLOCKS.ability[b.dataset.v] || 1) > playerLevel()) { showBanner('Todavía no', `Se desbloquea en el nivel ${UNLOCKS.ability[b.dataset.v]}`); return; }
  if (lockerCat === 'weapon' || lockerCat === 'ability') { setLoadout(lockerCat === 'weapon' ? { weapon: b.dataset.v } : { ability: b.dataset.v }); return; }
  applyLook(lockerCat === 'species' ? { species: b.dataset.v } : lockerCat === 'acc' ? { accessory: b.dataset.v } : lockerCat === 'skin' ? { skin: b.dataset.v } : lockerCat === 'trail' ? { trail: b.dataset.v } : { color: b.dataset.v });
  $('shelfGrid').querySelector('[aria-checked=true]')?.focus();
});
$('shelfGrid').addEventListener('keydown', e => {   // flechas para moverse por el estante (radiogroup)
  const tiles = [...$('shelfGrid').querySelectorAll('.tile')], i = tiles.indexOf(document.activeElement); if (i < 0) return;
  const cols = getComputedStyle($('shelfGrid')).gridTemplateColumns.split(' ').length;
  const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (!d) return;
  e.preventDefault(); const n = tiles[Math.max(0, Math.min(tiles.length - 1, i + d))]; n.click(); $('shelfGrid').querySelector('[aria-checked=true]')?.focus();
});

// ---------- miniaturas 3D: se fotografía cada look una vez con el propio motor del juego ----------
const thumbs = new Map(), thumbQueue = [];
let thumbsOn = false, pumping = false;
const thumbCanvas = document.createElement('canvas'); thumbCanvas.width = thumbCanvas.height = 200;
const THUMB_VER = 'v8';   // versión de las fotos guardadas (las viejas se borran)
try { for (const k of Object.keys(localStorage)) if (/^gc-(thumb|mapfoto)-/.test(k) && !k.startsWith(`gc-thumb-${THUMB_VER}-`)) localStorage.removeItem(k); } catch { /* sin almacenamiento */ }
try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(`gc-thumb-${THUMB_VER}-`)) thumbs.set(k.slice(`gc-thumb-${THUMB_VER}-`.length), localStorage.getItem(k)); } } catch { /* sin almacenamiento */ }
// fotos que ya vienen con el juego: nadie tiene que esperar a que se hagan al entrar
for (const [s, a] of [...SPECIES.map(s => [s, 'none']), ['astro', 'hat'], ['astro', 'crown'], ['astro', 'cape']]) thumbs.set(`${s}|${COLORS[0]}|${a}|${a === 'cape' ? 'b' : 'f'}`, `assets/fotos/${s}-${a}.webp`);
function keepThumb(key, url) { if (!url) return; thumbs.set(key, url); localSet(`gc-thumb-${THUMB_VER}-${key}`, url); }
function wantThumb(key) { if (!thumbs.has(key) && !thumbQueue.includes(key)) thumbQueue.push(key); pumpThumbs(); }
function pumpThumbs() {
  if (pumping || !thumbsOn || !thumbQueue.length) return;
  pumping = true;
  requestAnimationFrame(() => {
    pumping = false;
    if (($('lobby').hidden && $('results').hidden) || loader.visible) { setTimeout(pumpThumbs, 300); return; }
    const key = thumbQueue.shift();
    if (thumbs.has(key)) { pumpThumbs(); return; }
    pumping = true;
    const [s, c, a, view] = key.split('|');
    captureThumb(s, c, a, view).then(url => { keepThumb(key, url); refreshThumbs(); }).finally(() => { pumping = false; pumpThumbs(); });
  });
}
function refreshThumbs() {
  renderLookCard();
  if (!$('viewPass').hidden) renderPass();
  for (const f of document.querySelectorAll('.rface[data-key]')) {   // retratos de la tabla de resultados
    const url = thumbs.get(f.dataset.key);
    if (url && !f.querySelector('img')) f.innerHTML = `<img alt="" src="${url}">`;
  }
  if (!$('viewLocker').hidden) {
    for (const slot of document.querySelectorAll('.slot img')) thumbImg(slot, lookKey());
    for (const t of $('shelfGrid').querySelectorAll('.tile')) {
      const key = lockerCat === 'species' ? lookKey(t.dataset.v) : lockerCat === 'acc' ? accKey(t.dataset.v) : null;
      const pic = t.querySelector('.pic'); const url = key && thumbs.get(key);
      if (url && !pic.querySelector('img')) pic.innerHTML = `<img alt="" src="${url}">`;
    }
  }
}
async function captureThumb(species, color, acc, view = 'f') {
  // primero se compilan sus shaders en segundo plano (lejos de la cámara), así la foto no congela el menú
  const av = makeAvatar(species, color, null, acc);
  av.root.position.copy(STAGE_POS).add(new THREE.Vector3(0, -400, 0));
  animateAvatar(av, 0.016, 0.25, true);
  try { await game.renderer.compileAsync(av.root, game.camera, game.scene); } catch { /* compila al dibujar */ }
  const cam = game.camera, pos = cam.position.clone(), q = cam.quaternion.clone(), fov = cam.fov;
  const pv = previewAv && previewAv.root.visible, sv = stage.visible, podv = podium.visible;
  if (previewAv) previewAv.root.visible = false; stage.visible = false; podium.visible = false;
  const toCam = STAGE_CAM.clone().sub(STAGE_POS).normalize();
  av.root.position.copy(STAGE_POS);
  // la capa se ve desde atrás; chistera y corona piden encuadrar un poco más arriba
  av.root.rotation.set(0, Math.atan2(toCam.x, toCam.z) + Math.PI + (view === 'b' ? Math.PI - 0.6 : 0.45), 0);
  const up = acc === 'hat' || acc === 'crown' ? 0.22 : 0;
  animateAvatar(av, 0.016, 0.25, true);
  av.ch.arms[0].rotation.set(0.35, 0, -0.3); av.ch.arms[1].rotation.set(0.2, 0, 0.25);   // brazos abajo: que el arma no tape la cara
  // retrato de cabeza y hombros: la cara es lo que distingue a cada especie
  cam.position.copy(STAGE_POS).addScaledVector(toCam, 2.25 + up).add(new THREE.Vector3(0, 0.55 + up, 0));
  cam.lookAt(STAGE_POS.x, STAGE_POS.y + 0.36 + up, STAGE_POS.z);
  // encuadre igual en cualquier ventana: si es vertical (móvil), se abre el campo de visión para que quepa lo mismo
  const cv = game.renderer.domElement, want = cv.height * 0.72, sideK = Math.min(want, cv.width) / want;
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) / sideK)); cam.updateProjectionMatrix();
  // luz de relleno para la foto (sube la del escenario, sin añadir luces nuevas: no recompila nada); los cascos oscuros se veían negros
  const li = stageLight.intensity; stageLight.intensity = 7;
  drawScene();
  stageLight.intensity = li;
  const src = game.renderer.domElement, side = Math.min(src.height * 0.72, src.width);
  const ctx = thumbCanvas.getContext('2d');
  ctx.clearRect(0, 0, 200, 200);
  ctx.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, 200, 200);
  let url = null; try { url = thumbCanvas.toDataURL('image/webp', 0.85); } catch { /* sin captura */ }
  disposeAvatar(av);
  cam.position.copy(pos); cam.quaternion.copy(q); cam.fov = fov; cam.updateProjectionMatrix();
  if (previewAv) previewAv.root.visible = pv; stage.visible = sv; podium.visible = podv;
  drawScene();   // vuelve a dibujar el menú en el mismo fotograma: sin destello del primer plano
  return url;
}

// ---------- carga de partida: mapa, reglas y pilotos mientras el motor prepara la escena ----------
let matchLoadT = 0;
function showMatchLoader() {
  if (!room) return;
  const s = room.settings;
  $('ldMap').textContent = MAPS[s.map].name;
  $('ldMode').textContent = MODES[s.mode || 'ffa'].name + (MODES[s.mode || 'ffa'].team && !isCoop() && myTeam() ? ` · equipo ${teamName(myTeam())}` : '');
  $('ldRules').textContent = isCoop() ? `${WAVES.list.length - 1} oleadas y la Reina abisal. Compartís las vidas.` : `${modeGoal(s).text}, como mucho ${s.minutes} minutos`;
  renderLoaderPlayers();
  const mapReady = setMap(s.map);   // el mapa se monta mientras se ve la pantalla de carga
  const pic = MAP_THUMBS[s.map] || $('mapImg').src;
  $('ldMapBg').hidden = $('ldShade').hidden = !pic; if (pic) $('ldMapBg').src = pic;
  loader.open('match');
  sceneHidden = true;   // el juego sigue funcionando, solo no se dibuja
  const steps = [[18, 'Repartiendo asteroides'], [46, 'Preparando a los pilotos'], [74, 'Cargando el bláster'], [100, '¡Despegue!']];
  const teamGame = MODES[s.mode || 'ffa'].team && !isCoop();
  const t0 = performance.now(), my = ++matchLoadT, DUR = teamGame ? 3600 : 1900;   // por equipos: tiempo para ver con quién juegas
  matchLoading = true;
  (function step() {
    if (my !== matchLoadT) return;
    const k = Math.min(1, (performance.now() - t0) / DUR);
    const p = 100 * (1 - Math.pow(1 - k, 2));
    loader.set(p, steps.find(([lim]) => p <= lim)[1]);
    if (k < 1) requestAnimationFrame(step);
    else mapReady.then(() => {
      sceneHidden = false; matchLoading = false;
      setTimeout(() => {
        if (my !== matchLoadT) return;
        loader.close();
        $('legend').classList.remove('folded'); clearTimeout(legendTimer); legendTimer = setTimeout(() => $('legend').classList.add('folded'), 12000);   // las teclas se ven al empezar y luego se pliegan (H)
        if (teamGame && myTeam()) showBanner(`Eres del equipo ${teamName(myTeam())}`, 'Compañeros: rombo verde · Rivales: triángulo rojo');
      }, 250);   // vuelve a dibujar antes de quitar la pantalla
    });
  })();
}
// jugadores en la pantalla de carga; por equipos, los dos bandos enfrentados (se rehace cuando llegan los bots)
let matchLoading = false, legendTimer = 0;
function renderLoaderPlayers() {
  if (!room) return;
  const s = room.settings, ps = room.players.filter(p => !p.al), maxP = isCoop() ? WAVES.allies : s.maxPlayers;
  const chip = p => `<li class="${p.id === me.id ? 'me' : ''}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}${p.id === me.id ? ' <b class="you">Tú</b>' : ''} <small>${p.bot ? 'bot' : SPECIES_NAMES[p.species] || ''}</small></li>`;
  const box = $('ldPlayers');
  if (MODES[s.mode || 'ffa'].team && !isCoop()) {
    const mine = myTeam();
    const col = t => `<li class="teamCol${t === mine ? ' mine' : ''}" style="--t:${teamColor(t)}"><h4>Equipo ${TEAMS[t].name}${t === mine ? ' <span>tu equipo</span>' : ''}</h4><ul>${ps.filter(p => p.team === t).map(chip).join('')}</ul></li>`;
    box.classList.add('teams');
    box.innerHTML = col('red') + '<li class="vs">VS</li>' + col('blue');
  } else {
    box.classList.remove('teams');
    box.innerHTML = ps.map(chip).join('') + (s.bots && ps.length < maxP ? `<li><small>+ ${maxP - ps.length} bots</small></li>` : '');
  }
}

let joinHow = 'code';   // en privadas: 'create' (sala nueva) o 'code' (unirse a una que ya existe)
function join(how = 'code') {
  joinHow = how;
  $('joinError').textContent = '';
  me.name = $('nameIn').value.trim() || (how === 'training' ? 'Piloto' : '');
  if (!me.name) { $('joinError').textContent = 'Escribe tu nombre para entrar.'; $('nameIn').focus(); return; }
  if (how === 'training') { S.init(); S.setMuted(!settings.sound); connect(); return; }
  if (playKind === 'private' && how === 'create' && $('newCodeIn').value.trim() && $('newCodeIn').value.trim().length < 3) { $('joinError').textContent = 'El código tiene que tener entre 3 y 6 letras o números.'; $('newCodeIn').focus(); return; }
  if (playKind === 'private' && how === 'code' && !$('roomIn').value.trim()) { $('joinError').textContent = 'Escribe el código que te ha pasado tu amigo.'; $('roomIn').focus(); return; }
  localSet('gc-nombre', me.name);
  history.replaceState(null, '', playKind === 'private' && how === 'code' ? `?sala=${encodeURIComponent($('roomIn').value.trim().toUpperCase())}` : location.pathname);
  S.init(); S.setMuted(!settings.sound);
  connect();
}
$('trainBtn').addEventListener('click', () => { if (!room && !ws) join('training'); });
$('pilotPanel').addEventListener('submit', e => { e.preventDefault(); if (!room) join(playKind === 'private' ? 'create' : 'code'); });
$('roomIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!room) join('code'); } });
$('roomIn').addEventListener('input', () => { $('roomIn').value = $('roomIn').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('joinCodeBtn').addEventListener('click', () => { if (!room) join('code'); });
$('watchBtn').addEventListener('click', () => { if (!room) { $('watchBtn').hidden = true; join('watch'); } });
// crear sala: con el código escrito a mano o uno al azar (sin letras que se confunden: I, O, 0, 1)
const randomCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNQRSTUVWXYZ23456789'[Math.floor(Math.random() * 30)]).join('');
$('newCodeIn').addEventListener('input', () => { $('newCodeIn').value = $('newCodeIn').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('newCodeIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!room) join('create'); } });
$('randCodeBtn').addEventListener('click', () => { $('newCodeIn').value = randomCode(); $('newCodeIn').focus(); });
$('createBtn').addEventListener('click', () => {
  const c = $('newCodeIn').value.trim();
  if (c && c.length < 3) { $('joinError').textContent = 'El código tiene que tener entre 3 y 6 letras o números.'; $('newCodeIn').focus(); return; }
  if (!room) join('create');
});
$('copyCode').addEventListener('click', async () => {
  const b = $('copyCode');
  try { await navigator.clipboard.writeText(room.code); b.textContent = 'Copiado'; }
  catch { getSelection().selectAllChildren($('codeVal')); b.textContent = 'Ctrl+C'; }
  setTimeout(() => { b.textContent = 'Copiar'; }, 1600);
});
$('playBtn').addEventListener('click', () => {
  if (!room) join(playKind === 'private' ? 'create' : 'code');
  else if (room.adminId === me.id && room.state === 'lobby') { S.init(); sendMsg({ t: 'start' }); }
});

// ---------- ajustes de la partida (admin) ----------
// mapa elegido antes de entrar en una sala: se ve ya en el lobby y, si al entrar eres el admin, la sala lo usa
let wantedMap = null;
function pushSettings(e) {
  if (!room) {
    if (e && e.target === $('setMap')) {
      wantedMap = $('setMap').value; lobbyMap = wantedMap;   // el mapa no se ve en el menú: se construye al empezar la partida (tras la pantalla de carga)
      $('mapName').textContent = mapLabel(wantedMap);
      $('mapImg').alt = `Vista del mapa ${mapLabel(wantedMap)} desde arriba`;
    }
    return;
  }
  sendMsg({ t: 'settings', settings: { difficulty: $('setDiff').value, caps: $('setCaps').checked, bots: $('setBots').checked, maxPlayers: +$('setMax').value, killTarget: +$('setKills').value, minutes: +$('setMin').value, map: $('setMap').value, mode: $('setMode').value } });
}
for (const id of ['setBots', 'setMap', 'setMode', 'setDiff', 'setCaps']) $(id).addEventListener('change', pushSettings);
for (const [id, out, suf] of [['setMax', 'maxOut', ''], ['setKills', 'killOut', ''], ['setMin', 'minOut', ' min']]) {
  $(id).addEventListener('input', () => { $(out).textContent = $(id).value + suf; });
  $(id).addEventListener('change', pushSettings);
}

// ---------- ajustes del jugador ----------
const SWATCHES = ['#f4fbff', '#6ff3ff', '#7be08a', '#ffe066', '#ffb347', '#ff5c7a', '#ff8fd0', '#c9a0ff'];
const KEY_NAMES = { Space: 'Espacio', ShiftLeft: 'Shift izq.', ShiftRight: 'Shift dcho.', ControlLeft: 'Ctrl izq.', ControlRight: 'Ctrl dcho.',
  AltLeft: 'Alt izq.', AltRight: 'Alt dcho.', ArrowUp: 'Flecha arriba', ArrowDown: 'Flecha abajo', ArrowLeft: 'Flecha izq.', ArrowRight: 'Flecha dcha.',
  Tab: 'Tab', CapsLock: 'Bloq Mayús', Enter: 'Intro', Backquote: 'º', Minus: "'", Equal: '¡', BracketLeft: '`', BracketRight: '+', Semicolon: 'Ñ',
  Quote: '´', Backslash: 'Ç', Comma: ',', Period: '.', Slash: '-', IntlBackslash: '<' };
const keyName = c => !c ? '—' : KEY_NAMES[c] || (c.startsWith('Key') ? c.slice(3) : c.startsWith('Digit') ? c.slice(5) : c.startsWith('Numpad') ? 'Num ' + c.slice(6) : c);
const pct = v => `${Math.round(v)}%`;

// Lista de opciones por sección. t: range | toggle | chips | swatch | binds | crossPreview | action | note
const SETTINGS_UI = {
  armeria: { name: 'Armería', groups: [['Tu arma', [{ t: 'armory' }]]] },
  controles: { name: 'Controles', groups: [
    ['Ratón y panel táctil', [
      { k: 'touchpad', t: 'toggle', label: 'Juego con panel táctil', note: 'Para Chromebook o portátil sin ratón. Un toque empieza a disparar y otro lo para (o mantén J), apuntar se alterna con toque de dos dedos, la mira va más rápida con aceleración y la ayuda al apuntar es algo mayor.' },
      { k: 'sens', t: 'range', label: 'Sensibilidad', min: 10, max: 100, step: 1, scale: 100, fmt: pct },
      { k: 'adsSens', t: 'range', label: 'Sensibilidad al apuntar', min: 20, max: 150, step: 5, scale: 100, fmt: pct, note: 'Multiplica la sensibilidad mientras apuntas con clic derecho.' },
      { k: 'rawInput', t: 'toggle', label: 'Entrada sin procesar', note: 'Lee el movimiento directo del ratón, sin la aceleración de Windows. Se aplica al volver a capturar el ratón.' },
      { k: 'camSmooth', t: 'toggle', label: 'Suavizado de cámara', note: 'Solo en tercera persona. El juego no aplica aceleración al ratón.' },
      { k: 'invertY', t: 'toggle', label: 'Invertir eje vertical' },
      { k: 'invertX', t: 'toggle', label: 'Invertir eje horizontal' },
    ]],
    ['Acciones', [
      { k: 'sprintMode', t: 'chips', label: 'Acelerón', opts: [['hold', 'Mantener'], ['toggle', 'Alternar']] },
      { k: 'aimMode', t: 'chips', label: 'Apuntar', opts: [['hold', 'Mantener'], ['toggle', 'Alternar']] },
      { k: 'boardMode', t: 'chips', label: 'Clasificación', opts: [['hold', 'Mantener'], ['toggle', 'Alternar']] },
      { k: 'grabMode', t: 'chips', label: 'Agarrarse', opts: [['hold', 'Mantener'], ['toggle', 'Alternar']], note: 'Con «Mantener» sigues agarrado a la roca mientras tengas la tecla pulsada.' },
      { k: 'wheelMode', t: 'chips', label: 'Gestos y chat rápido', opts: [['hold', 'Mantener'], ['toggle', 'Alternar']], note: 'Con «Mantener», la rueda se abre mientras tienes pulsada G o B y eliges con un número.' },
      { k: 'aimAssist', t: 'toggle', label: 'Ayuda al apuntar', note: 'La mira se frena un poco al pasar por encima de un rival.' },
    ]],
    ['Teclas', [{ t: 'binds' }]],
  ] },
  camara: { name: 'Cámara', groups: [
    ['Vista', [
      { k: 'view', t: 'chips', label: 'Perspectiva', opts: [['third', 'Tercera persona'], ['first', 'Primera persona']], note: 'También se cambia en partida con su tecla (T por defecto).' },
      { k: 'fov', t: 'range', label: 'Campo de visión', min: 80, max: 120, step: 1, scale: 1, fmt: v => `${v}°` },
      { k: 'adsZoom', t: 'toggle', label: 'Zoom al apuntar', note: 'Apágalo para mantener la vista amplia al apuntar.' },
      { k: 'speedFov', t: 'toggle', label: 'Ensanchar la vista al acelerar' },
      { k: 'shake', t: 'range', label: 'Temblor de cámara', min: 0, max: 100, step: 5, scale: 100, fmt: pct },
    ]],
    ['Tercera persona', [
      { k: 'shoulder', t: 'chips', label: 'Hombro', opts: [['right', 'Derecho'], ['left', 'Izquierdo']], note: 'En partida se cambia con su tecla (X por defecto).' },
      { k: 'camDist', t: 'range', label: 'Distancia de la cámara', min: 70, max: 150, step: 5, scale: 100, fmt: pct },
    ]],
    ['Primera persona', [
      { k: 'vmScale', t: 'range', label: 'Tamaño del arma', min: 60, max: 130, step: 5, scale: 100, fmt: pct },
      { k: 'vmOffset', t: 'range', label: 'Posición del arma', min: -100, max: 100, step: 10, scale: 100, fmt: v => (v === 0 ? 'Centro' : v < 0 ? `${-v}% izq.` : `${v}% dcha.`) },
    ]],
  ] },
  graficos: { name: 'Gráficos', groups: [
    ['Pantalla', [
      { t: 'action', label: 'Pantalla completa', act: 'fullscreen', note: 'Ventana sin bordes a pantalla completa. Esc para salir.' },
      { k: 'fpsCap', t: 'chips', label: 'Límite de FPS en partida', opts: [[0, 'Sin límite'], [30, '30'], [60, '60'], [120, '120'], [144, '144']] },
      { k: 'menuFpsCap', t: 'chips', label: 'Límite de FPS en menús', opts: [[30, '30'], [60, '60'], [0, 'Sin límite']] },
      { k: 'showFps', t: 'toggle', label: 'Contador de FPS', note: 'Muestra en partida los fotogramas por segundo, arriba en el centro.' },
      { k: 'renderScale', t: 'range', label: 'Escala de render', min: 50, max: 100, step: 5, scale: 100, fmt: pct, note: 'Por debajo del 100 % el juego se dibuja a menos resolución y va más fluido.' },
      { t: 'note', text: 'En el navegador no hay V-Sync desactivable, NVIDIA Reflex, AMD Anti-Lag ni DLSS/FSR/XeSS: los controla el propio navegador.' },
    ]],
    ['Calidad', [
      { k: 'quality', t: 'chips', label: 'Calidad gráfica', opts: [['auto', 'Automática'], ['min', 'Mínima'], ['low', 'Baja'], ['mid', 'Media'], ['high', 'Alta']],
        note: 'Automática elige según tu ordenador. Baja va bien en portátiles con gráfica integrada; Mínima, en los muy flojos (quita cristales y meteoritos y baja la resolución). Las opciones de abajo se pueden retocar después.' },
      { k: 'dynRes', t: 'toggle', label: 'Resolución dinámica', note: 'Si los FPS bajan en partida, el juego baja un poco la resolución solo y la vuelve a subir cuando puede.' },
      { k: 'shadows', t: 'chips', label: 'Sombras', opts: [['high', 'Altas'], ['low', 'Bajas'], ['off', 'Sin sombras']] },
      { k: 'particles', t: 'chips', label: 'Partículas', opts: [['high', 'Altas'], ['low', 'Bajas']] },
      { k: 'reflections', t: 'toggle', label: 'Reflejos del entorno' },
      { k: 'bloom', t: 'toggle', label: 'Brillos (bloom)' },
      { k: 'edges', t: 'toggle', label: 'Contornos de dibujo' },
      { t: 'note', text: 'Cambiar sombras o reflejos recompila los materiales: puede haber un parón breve al aplicarlo.' },
    ]],
  ] },
  interfaz: { name: 'Interfaz', groups: [
    ['Mira', [
      { t: 'crossPreview' },
      { k: 'crosshair', t: 'chips', label: 'Estilo', opts: [['circulo', 'Círculo'], ['cruz', 'Cruz'], ['punto', 'Punto']] },
      { k: 'crossColor', t: 'swatch', label: 'Color' },
      { k: 'crossSize', t: 'range', label: 'Tamaño', min: 50, max: 200, step: 10, scale: 100, fmt: pct },
      { k: 'crossThick', t: 'range', label: 'Grosor', min: 1, max: 4, step: 1, scale: 1, fmt: v => `${v} px` },
      { k: 'crossGap', t: 'range', label: 'Separación', min: 0, max: 20, step: 1, scale: 1, fmt: v => `${v} px` },
      { k: 'crossDot', t: 'toggle', label: 'Punto central' },
      { k: 'crossDynamic', t: 'toggle', label: 'Mira dinámica', note: 'Se abre al disparar. Apagada, siempre igual.' },
    ]],
    ['Nombres', [
      { k: 'names', t: 'chips', label: 'Nombres sobre los jugadores', opts: [['all', 'Todos'], ['team', 'Solo mi equipo'], ['off', 'Ninguno']] },
      { k: 'nameSize', t: 'range', label: 'Tamaño de los nombres', min: 40, max: 140, step: 10, scale: 100, fmt: pct },
      { k: 'anon', t: 'toggle', label: 'Jugar en anónimo', note: 'Los demás te ven como «Piloto» y un número. Se aplica al entrar en la próxima sala.' },
    ]],
    ['Impactos y HUD', [
      { k: 'hitBody', t: 'swatch', label: 'Marca de impacto' },
      { k: 'hitHead', t: 'swatch', label: 'Marca de tiro a la cabeza' },
      { k: 'dmgNumbers', t: 'toggle', label: 'Números de daño' },
      { k: 'hudOpacity', t: 'range', label: 'Opacidad del HUD', min: 40, max: 100, step: 5, scale: 100, fmt: pct },
      { k: 'hudScale', t: 'range', label: 'Tamaño del HUD', min: 75, max: 125, step: 5, scale: 100, fmt: pct },
      { k: 'colorblind', t: 'chips', label: 'Modo daltónico', opts: [['off', 'No'], ['deuter', 'Deuteranopía'], ['protan', 'Protanopía'], ['tritan', 'Tritanopía']],
        note: 'Cambia el color de los rivales (marcadores, mapa, mira y avisos de daño) y el de los dos equipos (sala, marcador, bases y banderas). El marcador lleva además la letra de cada equipo.' },
    ]],
  ] },
  red: { name: 'Red', groups: [
    ['Conexión', [
      { t: 'netTest' },
      { k: 'netBadge', t: 'toggle', label: 'Ping en partida', note: 'Arriba en el centro: los milisegundos que tarda la partida en ir y volver y si tu conexión va directa o por el servidor de reenvío.' },
      { t: 'note', text: 'Si al unirte la conexión directa no pasa (redes de colegio o de empresa), el juego lo vuelve a intentar solo por el servidor de reenvío.' },
    ]],
  ] },
  audio: { name: 'Audio', groups: [
    ['Volumen', [
      { k: 'sound', t: 'toggle', label: 'Sonido', note: 'Silencia todo (también con su tecla, M por defecto).' },
      { k: 'volMaster', t: 'range', label: 'General', min: 0, max: 100, step: 5, scale: 100, fmt: pct },
      { k: 'volSfx', t: 'range', label: 'Efectos', min: 0, max: 100, step: 5, scale: 100, fmt: pct },
      { k: 'volShots', t: 'range', label: 'Disparos', min: 0, max: 100, step: 5, scale: 100, fmt: pct, note: 'Tus disparos y los de los demás.' },
      { k: 'volMusic', t: 'range', label: 'Música', min: 0, max: 100, step: 5, scale: 100, fmt: pct },
      { k: 'music', t: 'toggle', label: 'Música en los menús', note: 'En partida no suena música.' },
    ]],
    ['Sonido', [
      { k: 'audioProfile', t: 'chips', label: 'Perfil', opts: [['normal', 'Normal'], ['noche', 'Modo noche'], ['auriculares', 'Auriculares']],
        note: 'El modo noche suaviza las explosiones y sube los sonidos flojos.' },
      { k: 'hrtf', t: 'toggle', label: 'Audio 3D (HRTF)', note: 'Distingue si un sonido viene de arriba, abajo o detrás. Mejor con auriculares.' },
      { k: 'muteHidden', t: 'toggle', label: 'Silenciar al minimizar', note: 'Al cambiar de ventana (Alt+Tab) el juego se calla.' },
    ]],
  ] },
};
let setSection = 'armeria', listening = null;   // listening: [acción, 0|1] mientras se espera una tecla

function renderSettings() {
  $('setTabs').innerHTML = Object.entries(SETTINGS_UI).map(([id, sec]) =>
    `<button type="button" role="tab" data-sec="${id}" aria-selected="${id === setSection}" tabindex="${id === setSection ? 0 : -1}">${sec.name}</button>`).join('');
  const groups = SETTINGS_UI[setSection].groups;
  // dos columnas: los grupos se reparten alternando para que queden parejas
  const cols = [[], []];
  groups.forEach((g, i) => cols[groups.length === 3 && i === 2 ? 0 : i % 2].push(g));
  if (setSection === 'controles') { cols[0] = [groups[0], groups[1]]; cols[1] = [groups[2]]; }
  $('setBody').classList.toggle('solo', groups.length === 1);
  $('setBody').innerHTML = cols.filter(c => c.length).map(col => `<div class="setCol">${col.map(([title, items]) =>
    `<section class="setSec"><h3>${title}</h3>${items.map(itemHTML).join('')}</section>`).join('')}</div>`).join('');
  applyHud();
}
function itemHTML(it) {
  const v = settings[it.k];
  const note = it.note ? `<small>${it.note}</small>` : '';
  switch (it.t) {
    case 'range': {
      const val = Math.round(v * it.scale);
      return `<label class="setRow">${it.label} <output data-out="${it.k}">${it.fmt(val)}</output>
        <input type="range" data-k="${it.k}" min="${it.min}" max="${it.max}" step="${it.step}" value="${val}">${note}</label>`;
    }
    case 'toggle': return `<label class="setRow">${it.label} <input type="checkbox" data-k="${it.k}" ${v ? 'checked' : ''}>${note}</label>`;
    case 'chips': return `<div class="setRow"><span>${it.label}</span><div class="chips" role="radiogroup" aria-label="${it.label}">${it.opts.map(([ov, ol]) =>
      `<button type="button" role="radio" data-k="${it.k}" data-v="${ov}" aria-checked="${String(v) === String(ov)}">${ol}</button>`).join('')}</div>${note}</div>`;
    case 'swatch': return `<div class="setRow"><span>${it.label}</span><div class="swatchRow" role="radiogroup" aria-label="${it.label}">${SWATCHES.map(c =>
      `<button type="button" role="radio" data-k="${it.k}" data-v="${c}" aria-checked="${v === c}" aria-label="${it.label}: ${c}" style="background:${c}"></button>`).join('')}</div></div>`;
    case 'action': return `<div class="setRow"><button type="button" class="setBtn" data-act="${it.act}">${it.label}</button>${note}</div>`;
    case 'armory': return armoryHTML();
    case 'note': return `<p class="setNote">${it.text}</p>`;
    case 'netTest': return `<div class="setRow netTest"><span>Prueba de conexión</span><small>Comprueba si la red en la que estás deja jugar en línea.</small>`
      + `<button type="button" class="setBtn" data-act="netTest">${netTestHTML ? 'Volver a probar' : 'Probar mi conexión'}</button><div class="netOut" aria-live="polite">${netTestHTML}</div></div>`;
    case 'crossPreview': return `<div class="crossRow"><div class="crossPrev" aria-hidden="true"><div id="crossPrev" class="xh ${settings.crosshair}" style="--spread:0"><span class="ring"></span><span class="dot"></span><i></i><i></i><i></i><i></i></div></div>
      <small class="setNote">Así se verá la mira en partida.</small></div>`;
    case 'binds': return `<div class="bindList">${ACTIONS.map(([k, name]) => `<div class="bindRow"><span>${name}</span>${[0, 1].map(i => {
        const code = settings.binds[k][i], on = listening && listening[0] === k && listening[1] === i;
        return `<button type="button" data-bind="${k}" data-slot="${i}" class="${on ? 'listening' : code ? '' : 'empty'}" aria-label="${name}, tecla ${i ? 'secundaria' : 'principal'}">${on ? 'Pulsa una tecla' : keyName(code)}</button>`;
      }).join('')}</div>`).join('')}</div>
      <p class="setNote">Clic en una tecla y pulsa la nueva. Retroceso la borra, Esc cancela. Disparar y apuntar van en los botones del ratón.</p>
      <button type="button" class="setBtn" data-act="resetBinds">Restablecer teclas</button>`;
  }
  return '';
}
function setValue(k, v) {
  settings[k] = v;
  if (k === 'quality') applyQualityPreset(v === 'auto' ? detectTier() : v);
  saveSettings();
  if (k === 'quality') renderSettings();
  if (k === 'sound') { S.init(); S.setMuted(!settings.sound); }
  if (k === 'sprintMode') sprintLatch = false;
  if (k === 'aimMode' || k === 'touchpad') { aimLatch = false; aimHeld = false; fireLatch = false; }
  applyAudio(); applyGraphics(); applyHud();
}
$('setTabs').addEventListener('click', e => { const b = e.target.closest('[data-sec]'); if (!b) return; setSection = b.dataset.sec; listening = null; renderSettings(); $('setTabs').querySelector(`[data-sec="${setSection}"]`).focus(); });
$('setTabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const ids = Object.keys(SETTINGS_UI), i = ids.indexOf(setSection);
  setSection = ids[(i + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]; renderSettings();
  $('setTabs').querySelector(`[data-sec="${setSection}"]`).focus();
});
$('setBody').addEventListener('input', e => {
  const el = e.target; if (!el.dataset.k || el.type !== 'range') return;
  const it = Object.values(SETTINGS_UI).flatMap(sx => sx.groups.flatMap(g => g[1])).find(x => x.k === el.dataset.k);
  $('setBody').querySelector(`[data-out="${el.dataset.k}"]`).textContent = it.fmt(+el.value);
  settings[el.dataset.k] = +el.value / it.scale;
  if (['crossSize', 'crossThick', 'crossGap', 'hudOpacity', 'hudScale'].includes(el.dataset.k)) applyHud();   // se ve al momento
});
$('setBody').addEventListener('change', e => {
  const el = e.target; if (!el.dataset.k) return;
  if (el.type === 'checkbox') setValue(el.dataset.k, el.checked);
  else if (el.type === 'range') setValue(el.dataset.k, settings[el.dataset.k]);
});
$('setBody').addEventListener('click', e => {
  const gun = e.target.closest('button[data-weapon]');
  if (gun) { equipWeapon(gun.dataset.weapon); renderSettings(); $('setBody').querySelector(`[data-weapon="${gun.dataset.weapon}"]`)?.focus({ preventScroll: true }); return; }
  const chip = e.target.closest('button[data-k]');
  if (chip) {
    const k = chip.dataset.k, raw = chip.dataset.v;
    setValue(k, typeof DEFAULT_SETTINGS[k] === 'number' ? +raw : raw);
    renderSettings(); $('setBody').querySelector(`button[data-k="${k}"][data-v="${raw}"]`)?.focus(); return;
  }
  const bind = e.target.closest('button[data-bind]');
  if (bind) { listening = [bind.dataset.bind, +bind.dataset.slot]; renderSettings(); $('setBody').querySelector('.listening')?.focus(); return; }
  const act = e.target.closest('button[data-act]');
  if (!act) return;
  if (act.dataset.act === 'fullscreen') {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {});
  } else if (act.dataset.act === 'netTest') { runNetTest(act);
  } else if (act.dataset.act === 'resetBinds') {
    settings.binds = Object.fromEntries(ACTIONS.map(([k, , d]) => [k, [...d]])); saveSettings(); renderSettings(); applyHud();
  }
});
// captura de la tecla nueva (antes que cualquier otro atajo del juego)
addEventListener('keydown', e => {
  if (!listening) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const [k, i] = listening;
  if (e.code === 'Escape') { listening = null; renderSettings(); return; }
  if (e.code === 'Backspace' || e.code === 'Delete') settings.binds[k][i] = '';
  else {
    for (const [a] of ACTIONS) settings.binds[a] = settings.binds[a].map(c => (c === e.code ? '' : c));   // una tecla, una acción
    settings.binds[k][i] = e.code;
  }
  listening = null; saveSettings(); renderSettings(); applyHud();
  $('setBody').querySelector(`button[data-bind="${k}"][data-slot="${i}"]`)?.focus();
}, true);

// --- aplicar ---
function applyAudio() {
  S.setMix({ master: settings.volMaster, sfx: settings.volSfx, music: settings.volMusic });
  S.setProfile(settings.audioProfile); S.setHRTF(settings.hrtf); S.setMusicOn(settings.music);
  S.setHidden(settings.muteHidden && document.hidden);
}
document.addEventListener('visibilitychange', () => S.setHidden(settings.muteHidden && document.hidden));
function remakeMaterials() { game.scene.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; }); }
function applyGraphics() {
  capPixelRatio();
  const look = game.look, sun = look && look.sun;
  if (sun) {
    const on = settings.shadows !== 'off', size = settings.shadows === 'low' ? 1024 : 2048;
    if (game.renderer.shadowMap.enabled !== on || sun.castShadow !== on) { game.renderer.shadowMap.enabled = on; sun.castShadow = on; remakeMaterials(); }
    if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  }
  if (look && look.bloom) look.bloom.enabled = settings.bloom;
  if (look && look.lookPass) look.lookPass.uniforms.edgeStrength.value = settings.edges ? 0.2 : 0;
  for (const { im } of crystalSets) im.visible = !settings.lite;
  const env = settings.reflections ? spaceEnv : null;
  if (spaceEnv && game.scene.environment !== env) { game.scene.environment = env; remakeMaterials(); }
}
const LEGEND = [['Moverse', ['forward', 'left', 'back', 'right']], ['Subir / bajar', ['up', 'down']], ['Sprint', ['sprint']], ['Girar', ['rollL', 'rollR']],
  ['Agarrarse', ['grab']], ['Apuntar', null], ['Cambiar arma', 'Esc'], ['Carga', ['charge']], ['Recargar', ['reload']], ['Clasificación', ['board']], ['Vista', ['view']]];
let lastEnemyColor = null;
function applyHud() {
  const root = document.documentElement.style, enemy = enemyColor();
  root.setProperty('--enemy', enemy);
  root.setProperty('--team-red', teamColor('red')); root.setProperty('--team-blue', teamColor('blue'));
  root.setProperty('--hud-op', settings.hudOpacity); root.setProperty('--hud-zoom', settings.hudScale);
  if (typeof NAME_TAGS !== 'undefined') resizeNameTags();
  root.setProperty('--hit-body', settings.hitBody); root.setProperty('--hit-head', settings.hitHead);
  for (const el of [$('crosshair'), $('crossPrev')]) {
    if (!el) continue;
    el.style.setProperty('--cross-base', settings.crossColor); el.style.setProperty('--xs', settings.crossSize);
    el.style.setProperty('--xt', settings.crossThick + 'px'); el.style.setProperty('--xg', settings.crossGap + 'px');
    el.style.setProperty('--xdot', settings.crossDot ? 'block' : 'none');
  }
  if ($('crossPrev')) $('crossPrev').className = 'xh ' + settings.crosshair;
  if (_markerMat) _markerMat.userData.paint(enemy);
  // nombres de rivales con el color nuevo: se quitan y se vuelven a crear con él
  if (typeof others !== 'undefined' && lastEnemyColor !== enemy) {
    lastEnemyColor = enemy;
    for (const o of others.values()) if (o.av.enemyTag) { o.av.root.remove(o.av.enemyTag); o.av.enemyTag.material.map.dispose(); o.av.enemyTag = null; }
  }
  if (typeof holo !== 'undefined') holo.setEnemy(enemy);
  // leyenda del HUD con las teclas actuales
  $('legend').innerHTML = LEGEND.map(([name, acts]) => `<div><dt>${name}</dt><dd>${typeof acts === 'string' ? acts : acts ? acts.map(a => keyName(settings.binds[a][0])).join(' · ') : 'Clic dcho'}</dd></div>`).join('')
    + `<span class="legendChip">Teclas · ${keyName(settings.binds.help[0])}</span>`;
}
function openSettings(section) {
  if (section) setSection = section;
  releasePointer();
  renderSettings();
  const inMatch = !!room && room.state !== 'lobby';
  $('leaveBtn').hidden = !inMatch; resetLeave();
  $('closeSettings').textContent = inMatch ? 'Volver a la partida' : 'Cerrar';
  $('settingsModal').hidden = false; $('settingsModal').scrollTop = 0; $('closeSettings').focus({ preventScroll: true });
}
// abandonar: dos pulsaciones (la primera pide confirmación durante 4 s) para no salir por un clic sin querer
let leaveTimer = 0;
function resetLeave() { clearTimeout(leaveTimer); $('leaveBtn').classList.remove('confirm'); $('leaveBtn').textContent = 'Abandonar partida'; }
$('leaveBtn').addEventListener('click', () => {
  const b = $('leaveBtn');
  if (!b.classList.contains('confirm')) {
    b.classList.add('confirm'); b.textContent = 'Pulsa otra vez para salir';
    leaveTimer = setTimeout(resetLeave, 4000); return;
  }
  resetLeave(); leaveMatch();
});
function leaveMatch() {
  leaving = true; sceneHidden = false; endTut(); syncCaps([]); me.watch = false; document.body.classList.remove('watching'); clearMines(); lastBk = null; resuming = null; netNote('');
  if (ws) ws.close();   // el anfitrión te quita de la sala; si eras tú el anfitrión, la sala se cierra
  closeNet();
  ws = null; me.id = null; room = null; me.alive = false; me.grab = null;
  if (me.avatar) { disposeAvatar(me.avatar); me.avatar = null; }
  for (const o of others.values()) disposeAvatar(o.av);
  others.clear();
  for (const s of shots.values()) game.scene.remove(s.mesh);
  shots.clear();
  releasePointer();
  $('settingsModal').hidden = true;
  $('joinError').textContent = '';
  renderScreens();
  $('playHint').textContent = 'Has salido de la partida. Pulsa Jugar para volver a entrar.';
}
function closeSettings(relock = false) {
  if (curTab === 'settings' && !$('lobby').hidden) { setTab('play'); return; }
  $('settingsModal').hidden = true;
  // de vuelta a la partida con el ratón capturado (solo desde un clic: Esc no cuenta como gesto para el navegador)
  if (relock && room && room.state === 'playing' && !freeLook) lockPointer();
}
// en el lobby el engranaje lleva a la pestaña Ajustes; en partida abre la ventana encima del juego
$('gearBtn').addEventListener('click', () => {
  if (!$('lobby').hidden) { setTab(curTab === 'settings' ? 'play' : 'settings'); return; }
  $('settingsModal').hidden ? openSettings() : closeSettings();
});
$('closeSettings').addEventListener('click', () => closeSettings(true));
addEventListener('keydown', e => {
  if (e.code !== 'Escape' || performance.now() - unlockAt < 400) return;   // el Esc que soltó el ratón ya abrió los ajustes
  if (!$('settingsModal').hidden) closeSettings();
  else if (room && room.state === 'playing' && $('lobby').hidden) openSettings();
});
function toggleMute() { settings.sound = !settings.sound; S.init(); S.setMuted(!settings.sound); saveSettings(); if (!$('settingsModal').hidden) renderSettings(); }
S.setMuted(!settings.sound);
if (settings.quality === 'auto' && !settings.autoTier) { settings.autoTier = detectTier(); applyQualityPreset(settings.autoTier); saveSettings(); }
applyHud(); applyGraphics();

// ---------- foto del mapa para la tarjeta del lobby ----------
// Foto fija del mapa visto desde arriba para la tarjeta del lobby: la cámara mira hacia abajo con proporción 2:1
// y el lienzo se reescala a 1200x600 (así sale con la forma de la tarjeta aunque la ventana no la tenga).
const panoCanvas = document.createElement('canvas'); panoCanvas.width = 1200; panoCanvas.height = 600;
function captureMapPreview() {
  const cam = game.camera, pos = cam.position.clone(), q = cam.quaternion.clone(), fov = cam.fov, aspect = cam.aspect;
  const hide = [previewAv && previewAv.root, stage, podium].filter(Boolean), vis = hide.map(o => o.visible);
  hide.forEach(o => { o.visible = false; });
  const R = map.radius;
  // desde arriba, un poco inclinada para que se note el volumen de las piezas; el campo entero cabe en la foto
  cam.position.set(0, R * 1.42, R * 0.32); cam.lookAt(0, 0, 0);
  cam.fov = 60; cam.aspect = 2; cam.updateProjectionMatrix();
  drawScene();
  const src = game.renderer.domElement;
  try {
    panoCanvas.getContext('2d').drawImage(src, 0, 0, src.width, src.height, 0, 0, 1200, 600);
    $('mapImg').src = panoCanvas.toDataURL('image/jpeg', 0.85);
    // miniatura para el selector de mapas: se guarda en el navegador y no hay que volver a generarla
    mapThumbCanvas.getContext('2d').drawImage(panoCanvas, 0, 0, 1200, 600, 0, 0, 480, 240);
    MAP_THUMBS[currentMapId] = mapThumbCanvas.toDataURL('image/jpeg', 0.8);
    syncMapPicker();
  } catch { /* sin captura */ }
  cam.position.copy(pos); cam.quaternion.copy(q); cam.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix();
  hide.forEach((o, i) => { o.visible = vis[i]; });
  drawScene();
}

// ---------- selector visual de mapas ----------
const mapThumbCanvas = document.createElement('canvas'); mapThumbCanvas.width = 480; mapThumbCanvas.height = 240;
const MAP_THUMBS = {};
for (const id of Object.keys(MAPS)) MAP_THUMBS[id] = `assets/mapas/${id}.jpg`;   // vienen con el juego
$('mapPicker').innerHTML = Object.entries(MAPS).map(([id, M]) =>
  `<button type="button" role="radio" class="mapOpt" data-map="${id}" aria-checked="false"><span class="mapPic"></span><span class="mapLabel">${M.name}</span></button>`).join('')
  // aleatorio: una tira con todos los mapas; el anfitrión sortea uno distinto en cada partida
  + `<button type="button" role="radio" class="mapOpt rand" data-map="random" aria-checked="false"><span class="mapPic">${Object.keys(MAPS).map(id => `<img alt="" src="${MAP_THUMBS[id]}">`).join('')}</span>`
  + `<span class="mapLabel"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM7.5 15a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></svg><span class="rt">Aleatorio<small>Cambia en cada partida</small></span></span></button>`;
$('mapPicker').addEventListener('click', e => {
  const b = e.target.closest('.mapOpt'); if (!b || b.disabled) return;
  const sel = $('setMap'); if (sel.value === b.dataset.map) return;
  sel.value = b.dataset.map; sel.dispatchEvent(new Event('change'));
  syncMapPicker();
});
$('mapPicker').addEventListener('keydown', e => {   // flechas entre mapas, como un grupo de radio
  const items = [...$('mapPicker').querySelectorAll('.mapOpt:not([disabled])')], i = items.indexOf(document.activeElement);
  if (i < 0 || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault(); const n = items[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]; n.focus(); n.click();
});
function syncMapPicker() {
  const sel = $('setMap'), rotating = $('mapCard').classList.contains('rotating');
  $('mapPicker').hidden = rotating; $('mapRotate').hidden = !rotating;
  for (const b of $('mapPicker').querySelectorAll('.mapOpt')) {
    const on = b.dataset.map === sel.value;
    b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1;
    b.disabled = sel.disabled && !on;   // en la sala, quien no es admin solo ve el mapa elegido
    b.hidden = sel.disabled && !on;
    // la foto se pone cuando existe (sin <img> vacías mientras tanto)
    const src = MAP_THUMBS[b.dataset.map], pic = b.querySelector('.mapPic');
    let img = pic.querySelector('img');
    if (src && !img) { img = document.createElement('img'); img.alt = ''; pic.appendChild(img); }
    if (src && img.getAttribute('src') !== src) img.src = src;
  }
}
{ const base = renderScreens; renderScreens = function () {
  base(); syncMapPicker();
  // dentro de una sala, los mapas van justo debajo de los jugadores (antes quedaban al fondo y había que desplazar)
  const card = $('mapCard'), inRoom = !$('roomBox').hidden;
  if (inRoom && card.parentElement !== $('roomBox')) $('roomBox').insertBefore(card, $('settingsBox'));
  else if (!inRoom && card.parentElement !== $('matchPanel')) $('matchPanel').appendChild(card);
}; }
window.__gc = { me, others, room: () => room, game, settings, loader, thumbs, crystalSets, makeAvatar, disposeAvatar, buildPodium, setMap, onMsg,
};

// Calentamiento: todo lo que aparece en partida (personajes, disparos, granada, explosión, escudo, efectos) se crea una
// vez lejos de la vista y se compila en paralelo (compileAsync) mientras se ve la pantalla de carga. Antes cada cosa
// compilaba su shader la primera vez que salía y daba un tirón en plena partida.
async function prewarm() {
  const far = new THREE.Vector3(0, -2600, 0), tmp = [];
  try {
    for (const sp of ['gelatina', 'astro', 'droide']) {
      const av = makeAvatar(sp, COLORS[0], 'calentando', 'crown');
      av.root.position.copy(far); av.shield.visible = true; for (const f of av.flames) f.visible = true; tmp.push(av);
    }
    const bolt = makeBolt(COLORS[0], new THREE.Vector3(0, 0, -1)); bolt.position.copy(far); game.scene.add(bolt);
    // armas alienígenas y sus disparos: se preparan ahora para que el primer tiro no dé un tirón
    Object.keys(WEAPONS).forEach((w, i) => { if (!isAlien(w)) return; if (tmp[i % tmp.length]) { const g = gunTemplate(w, COLORS[0]).clone(true); tmp[i % tmp.length].gun.add(g); } if (ALIEN_BOLT[w]) bolt.add(ALIEN_BOLT[w](COLORS[0])); });
    const gren = makeGrenade(); gren.position.copy(far); game.scene.add(gren);
    const trail = makeTrail(); game.scene.add(trail.mesh);
    fireball(far, 6); shockwave(far, 6);
    K.FX.burst(game, far, { count: 4, speed: 1, size: 0.2, life: 0.2, gravity: 0, shape: 'spark', color: '#ffffff', up: 0 });
    K.FX.poof(game, far, { color: '#dcefff', size: 0.5 }); K.FX.sparkle(game, far, { color: '#ffffff' });
    K.FX.text(game, far, '0', { color: '#ffffff' });
    const r = game.renderer, tgt = game.composer && game.composer.renderTarget1;
    // la escena se dibuja en la imagen intermedia del posprocesado (no en la pantalla): se compila para ese destino
    if (tgt) r.setRenderTarget(tgt);
    await r.compileAsync(game.scene, game.camera);
    r.setRenderTarget(null);
    await r.compileAsync(game.scene, game.camera);
    // y los pases de posprocesado (contornos, bloom, salida, antialias)
    const passMats = new Set();
    for (const pass of (game.composer ? game.composer.passes : [])) for (const v of Object.values(pass)) {
      if (v && v.isMaterial) passMats.add(v);
      else if (Array.isArray(v)) v.forEach(x => x && x.isMaterial && passMats.add(x));
      else if (v && v._mesh && v._mesh.material) passMats.add(v._mesh.material);
    }
    const ps = new THREE.Scene(), quad = new THREE.PlaneGeometry(2, 2);
    for (const m of passMats) ps.add(new THREE.Mesh(quad, m));
    await r.compileAsync(ps, game.camera);
    // texturas: se suben a la tarjeta gráfica de dos en dos, un fotograma cada vez (todas juntas eran un parón)
    const texs = new Set();
    game.scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v && v.isTexture) texs.add(v); });
    let ti = 0;
    for (const t of texs) { try { r.initTexture(t); } catch { /* se subirá al dibujar */ } if (++ti % 2 === 0) await nextFrame(); }
    // Dibujar por primera vez compila además las sombras y el posprocesado y sube las texturas: hecho todo de golpe
    // congelaba la carga 1,3 s. Se hace por tandas (una por fotograma) y sin descartar lo que queda fuera de cámara.
    const kids = game.scene.children.filter(k => !k.isLight), vis = kids.map(k => k.visible), culled = [];
    game.scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    const N = 24;
    for (let b = 0; b < N; b++) {
      kids.forEach((k, i) => { k.visible = vis[i] && i % N === b; });
      drawScene();
      loader.set(93 + (b + 1) / N * 6, 'Calentando los propulsores');
      await nextFrame();
    }
    kids.forEach((k, i) => { k.visible = vis[i]; });
    for (const o of culled) o.frustumCulled = true;
    drawScene();
    holo.draw(); holo.draw();   // el mapa 3D pequeño tiene su propio motor: también se calienta aquí (antes, 130 ms al empezar)
    game.scene.remove(bolt, gren, trail.mesh); trail.mesh.geometry.dispose();
  } catch (err) { console.warn('calentamiento incompleto', err); }
  for (const av of tmp) disposeAvatar(av);
}
setTab('play');
renderScreens();
// la pantalla de carga se va cuando están los modelos (o a los 12 s, para no quedarse atascada) y los shaders compilados
await Promise.race([modelsReady, new Promise(r => setTimeout(r, 12000))]);
loader.set(93, 'Calentando los propulsores');
await prewarm();
game.start();
await nextFrame(); await nextFrame();
// fotos de pilotos (Taquilla) y de mapas: se sacan aquí, detrás de la pantalla de carga, y quedan guardadas;
// las siguientes veces ya están y el menú no da ni un tirón
{
  // las fotos esperan a que estén todos los modelos (cabezas y piezas de TRELLIS), o saldrían con las versiones de código
  await Promise.race([modelsReady, new Promise(r => setTimeout(r, 30000))]);
  const want = [lookKey()].filter(k => !thumbs.has(k));   // solo tu aspecto, y solo si lo has cambiado; el resto viene hecho
  const total = want.length; let done = 0;
  const step = () => loader.set(96 + 4 * (++done / Math.max(1, total)), 'Fotografiando pilotos y mapas');
  for (const key of want) { const [sp, c, a, view] = key.split('|'); keepThumb(key, await captureThumb(sp, c, a, view)); step(); await nextFrame(); }
  if (MAP_THUMBS[currentMapId]) $('mapImg').src = MAP_THUMBS[currentMapId];
  refreshThumbs(); syncMapPicker();
}
loader.set(100, 'Listo');
setTimeout(() => { loader.close(); thumbsOn = true; pumpThumbs(); }, 380);
setTimeout(mapProps, 2500);   // con el menú ya visible, el resto de modelos de fondo
