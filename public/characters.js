// Personajes de Gravedad Cero: astronautas, alienígenas y robots con traje espacial de ciencia ficción.
// Cada parte que se mueve (torso, cabeza, brazos, piernas) es UNA malla por material, con el color en los vértices:
// unas 14 mallas por personaje y solo 6 materiales compartidos por todos (antes eran 55 mallas y materiales sueltos).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const SPECIES_GROUPS = [
  ['Astronautas', ['astro', 'piloto']],
  ['Alienígenas', ['gris', 'ciclope', 'pulpo', 'gelatina', 'insecto', 'reptil']],
  ['Robots', ['droide', 'dron', 'mecha']],
];

// ---------- textura de detalle (hecha en código, se repite sin costuras) ----------
// R: tejido de la tela del traje · G: paneles con juntas, remaches y arañazos · B: manchas de desgaste / poros
let DETAIL = null;
function detailTexture() {
  if (DETAIL) return DETAIL;
  const N = 256, data = new Uint8Array(N * N * 4);
  const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
  const vnoise = (x, y, f) => {   // ruido suave repetible (período f)
    x *= f; y *= f; const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const sm = t => t * t * (3 - 2 * t), w = (a, b) => hash(((a % f) + f) % f, ((b % f) + f) % f);
    const a = w(xi, yi), b = w(xi + 1, yi), c = w(xi, yi + 1), d = w(xi + 1, yi + 1);
    return a + (b - a) * sm(xf) + (c - a) * sm(yf) + (a - b - c + d) * sm(xf) * sm(yf);
  };
  const scratches = [];
  for (let i = 0; i < 26; i++) scratches.push([hash(i, 1), hash(i, 2), (hash(i, 3) - 0.5) * 3, 0.03 + hash(i, 4) * 0.12]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    // tejido: hilos que suben y bajan alternados
    const tx = u * 24, ty = v * 24, cx = tx - Math.floor(tx), cy = ty - Math.floor(ty);
    const over = (Math.floor(tx) + Math.floor(ty)) % 2 === 0;
    const thread = over ? Math.sin(cx * Math.PI) : Math.sin(cy * Math.PI);
    const weave = 0.4 + 0.5 * thread + 0.1 * vnoise(u, v, 32);
    // paneles: juntas cada medio módulo, remaches en las esquinas y arañazos finos
    const pu = (u * 2) % 1, pv = (v * 2) % 1;
    const seam = Math.min(pu, 1 - pu, pv, 1 - pv);
    let panel = seam < 0.02 ? 0.05 : seam < 0.035 ? 0.5 : 0.85;   // juntas anchas: se leen a distancia de juego
    const rivet = Math.min(Math.hypot(pu - 0.06, pv - 0.06), Math.hypot(pu - 0.94, pv - 0.06), Math.hypot(pu - 0.06, pv - 0.94), Math.hypot(pu - 0.94, pv - 0.94));
    if (rivet < 0.026) panel = 1;
    for (const [sx, sy, ang, len] of scratches) {
      const dx = ((u - sx + 1.5) % 1) - 0.5, dy = ((v - sy + 1.5) % 1) - 0.5;
      const along = dx * Math.cos(ang) + dy * Math.sin(ang), across = -dx * Math.sin(ang) + dy * Math.cos(ang);
      if (Math.abs(along) < len && Math.abs(across) < 0.004) panel -= 0.35;
    }
    panel += (vnoise(u, v, 16) - 0.5) * 0.08;
    // desgaste: manchas grandes y pequeñas
    const wear = 0.6 * vnoise(u, v, 4) + 0.4 * vnoise(u, v, 16);
    data[i] = Math.max(0, Math.min(255, weave * 255)); data[i + 1] = Math.max(0, Math.min(255, panel * 255));
    data[i + 2] = wear * 255; data[i + 3] = 255;
  }
  DETAIL = new THREE.DataTexture(data, N, N);
  DETAIL.wrapS = DETAIL.wrapT = THREE.RepeatWrapping;
  DETAIL.magFilter = THREE.LinearFilter; DETAIL.minFilter = THREE.LinearMipmapLinearFilter; DETAIL.generateMipmaps = true;
  DETAIL.anisotropy = 4; DETAIL.needsUpdate = true;
  return DETAIL;
}

// Relieve y desgaste sin coordenadas UV: proyección desde los tres ejes (triplanar) en el espacio de cada pieza.
// ch: canal de altura ('r' tela, 'g' paneles, 'b' poros) · scale: repeticiones por metro · bump: fuerza del relieve
export function applyDetail(mat, opt) {
  mat.userData.detail = opt;
  const { ch, scale, bump, cavity = 0.35, wear = 0.18 } = opt;
  mat.customProgramCacheKey = () => `det-${ch}-${scale}-${bump}-${cavity}-${wear}`;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDetail = { value: detailTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos; varying vec3 vTriN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTriPos = position * ${scale.toFixed(3)}; vTriN = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uDetail; varying vec3 vTriPos; varying vec3 vTriN;
vec4 triDetail(vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
  return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.zx) * w.y + texture2D(uDetail, p.xy) * w.z;
}
vec3 perturbDetail(vec3 surfPos, vec3 n, vec2 dH, float fd) {
  vec3 sx = normalize(dFdx(surfPos)), sy = normalize(dFdy(surfPos));
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float dt = dot(sx, r1) * fd;
  vec3 grad = sign(dt) * (dH.x * r1 + dH.y * r2);
  return normalize(abs(dt) * n - grad);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec4 det4 = triDetail(vTriPos, normalize(vTriN));
float detH = det4.${ch};
diffuseColor.rgb *= mix(1.0, 0.55 + 0.45 * detH, ${cavity.toFixed(2)}) * (1.0 - ${wear.toFixed(2)} * (det4.b - 0.5));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * (0.8 + 0.45 * det4.b) + (1.0 - detH) * 0.25, 0.04, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = perturbDetail(-vViewPosition, normal, vec2(dFdx(detH), dFdy(detH)) * ${bump.toFixed(3)}, faceDirection);`);
  };
  return mat;
}
// copia de un material de personaje que conserva el relieve (el destello de impacto necesita materiales propios)
export function cloneCharMat(m) {
  const c = m.clone();
  if (m.userData.detail) applyDetail(c, m.userData.detail);
  return c;
}

// ---------- materiales compartidos ----------
let M = null;
function mats() {
  if (M) return M;
  M = {
    // tela técnica del traje: mate, con tejido en relieve y brillo de tela (sheen) en los bordes
    soft: applyDetail(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, sheen: 0.7, sheenRoughness: 0.6, sheenColor: '#cfd8e6' }),
      { ch: 'r', scale: 7, bump: 1.2, cavity: 0.55, wear: 0.3 }),
    // placas, cascos y piezas duras: composite pintado con juntas de panel, remaches, arañazos y desgaste
    hard: applyDetail(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.45, clearcoat: 0.45, clearcoatRoughness: 0.3, envMapIntensity: 1.45 }),
      { ch: 'g', scale: 1.05, bump: 0.9, cavity: 0.38, wear: 0.3 }),   // juntas grandes y suaves: más pequeñas y fuertes se veían como una rejilla
    // piel de los alienígenas: poros y manchas, sin tejido
    skin: applyDetail(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, sheen: 0.4, sheenRoughness: 0.5, sheenColor: '#ffffff', clearcoat: 0.15 }),
      { ch: 'b', scale: 5, bump: 1.1, cavity: 0.5, wear: 0.42 }),
    // ojos, lentes, pieles húmedas
    gloss: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 }),
    // luces del traje (el color va por encima de 1 para que lo recoja el bloom)
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    // visor dorado de astronauta: refleja el espacio
    visor: new THREE.MeshStandardMaterial({ color: '#d3a24a', metalness: 1, roughness: 0.1, envMapIntensity: 2.4 }),
    // cuerpo de gelatina
    jelly: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.15, transparent: true, opacity: 0.78, clearcoat: 1, depthWrite: false }),
    // burbuja de cristal de los alienígenas
    glass: new THREE.MeshPhysicalMaterial({ color: '#dff4ff', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.1,
      clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2, depthWrite: false }),
  };
  return M;
}

// ---------- montaje: piezas sueltas -> una malla por material ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export class Part {
  constructor() { this.groups = {}; }
  add(geo, mat, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    _m.compose(_p.set(...pos), _q.setFromEuler(_e.set(...rot)), _s.set(...scale));
    g.applyMatrix4(_m);
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (this.groups[mat] = this.groups[mat] || []).push(g);
    return this;
  }
  // geometrías ya unidas (una por material); se guardan para reutilizarlas en otros personajes iguales
  merged() { return Object.entries(this.groups).map(([mat, list]) => [mat, mergeGeometries(list)]); }
  build(name) { return groupFrom(name, this.merged()); }
}
// Las piezas ya montadas se guardan por especie/color/accesorio: el segundo personaje igual sale casi gratis
// (montar uno nuevo cuesta ~30 ms; al empezar la partida con 7 bots eran ~200 ms de golpe)
const PART_CACHE = new Map();
function cachedPart(key, name, make) {
  let entry = PART_CACHE.get(key);
  if (!entry) { entry = make().merged(); PART_CACHE.set(key, entry); }
  return groupFrom(name, entry);
}
function groupFrom(name, entry) {
  const group = new THREE.Group(); group.name = name;
  const mm = mats();
  for (const [mat, geom] of entry) {
    const mesh = new THREE.Mesh(geom, mm[mat]);
    mesh.castShadow = mat !== 'glow' && mat !== 'glass' && mat !== 'jelly';
    mesh.receiveShadow = mat === 'soft' || mat === 'hard' || mat === 'skin';
    if (mat === 'glass' || mat === 'jelly') mesh.renderOrder = 2;
    group.add(mesh);
  }
  return group;
}

// geometrías base reutilizadas (pocos polígonos: se ven de lejos casi siempre)
const G = {};
export function geo() {
  if (G.sph) return G;
  G.sph = new THREE.SphereGeometry(1, 20, 14);
  G.sphHi = new THREE.SphereGeometry(1, 28, 20);
  // cada forma se crea una vez por medidas y se reutiliza (Part.add la copia antes de transformarla)
  const memo = (tag, fn) => { const m = new Map(); return (...a) => { const k = tag + a.join(','); let g = m.get(k); if (!g) m.set(k, g = fn(...a)); return g; }; };
  G.cap = memo('cap', (r, l) => new THREE.CapsuleGeometry(r, l, 4, 12));
  G.cyl = memo('cyl', (rt, rb, h, s = 14) => new THREE.CylinderGeometry(rt, rb, h, s));
  G.box = memo('box', (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, r));
  G.tor = memo('tor', (r, t, s = 20) => new THREE.TorusGeometry(r, t, 6, s));
  G.cone = memo('cone', (r, h, s = 10) => new THREE.ConeGeometry(r, h, s));
  return G;
}

// luces de los trajes: 0,55 de lo que eran (deslumbraban con el bloom)
export const lit = (hex, k) => new THREE.Color(hex).multiplyScalar(k * 0.55);

// Paleta del traje según la familia
const SUITS = {
  astro: { suit: '#e8e5dd', joint: '#4a4f5a', metal: '#b9c2d0', fabric: 'soft' },
  piloto: { suit: '#3b4150', joint: '#23262e', metal: '#8e98aa', fabric: 'soft' },
  alien: { suit: '#5d6474', joint: '#2c3038', metal: '#a4adbd', fabric: 'soft' },
  robot: { suit: '#596273', joint: '#2a2e36', metal: '#c4ccd8', fabric: 'hard' },
};
const FAMILY = { astro: 'astro', piloto: 'piloto', gris: 'alien', ciclope: 'alien', pulpo: 'alien', gelatina: 'alien', insecto: 'alien', reptil: 'alien', droide: 'robot', dron: 'robot', mecha: 'robot' };

// ---------- cuerpo con traje ----------
const HEAD_Y = 1.27, SHOULDER = [0.37, 0.95], HIP = [0.135, 0.5];

function torso(fam, color) {
  const g = geo(), S = SUITS[fam], p = new Part(), F = S.fabric;
  p.add(g.box(0.56, 0.5, 0.36, 0.14), F, S.suit, [0, 0.75, 0]);
  // placa de pecho con panel de control
  p.add(g.box(0.42, 0.24, 0.07, 0.03), 'hard', color, [0, 0.83, 0.17]);
  p.add(g.box(0.2, 0.1, 0.05, 0.015), 'hard', '#2b2f38', [0, 0.69, 0.2]);
  p.add(g.box(0.035, 0.035, 0.02, 0.008), 'glow', lit('#6ff3ff', 2), [-0.05, 0.69, 0.225]);
  p.add(g.box(0.035, 0.035, 0.02, 0.008), 'glow', lit('#ffb347', 2), [0.0, 0.69, 0.225]);
  p.add(g.box(0.035, 0.035, 0.02, 0.008), 'glow', lit('#7be08a', 2), [0.05, 0.69, 0.225]);
  // costuras horizontales y cinturón con hebilla
  p.add(g.tor(0.29, 0.018, 24), 'soft', S.joint, [0, 0.6, 0], [Math.PI / 2, 0, 0], [1, 0.66, 1]);
  p.add(g.box(0.5, 0.09, 0.34, 0.04), 'hard', S.joint, [0, 0.52, 0]);
  p.add(g.box(0.1, 0.07, 0.03, 0.01), 'hard', S.metal, [0, 0.52, 0.18]);
  // aro del cuello (donde encaja el casco)
  p.add(g.tor(0.22, 0.045, 24), 'hard', S.metal, [0, 1.0, 0], [Math.PI / 2, 0, 0]);
  // mochila de soporte vital con propulsores
  p.add(g.box(0.5, 0.56, 0.24, 0.07), 'hard', fam === 'piloto' ? '#4a5263' : '#d7dbe2', [0, 0.78, -0.3]);
  p.add(g.box(0.52, 0.07, 0.25, 0.02), 'hard', color, [0, 0.9, -0.3]);
  p.add(g.box(0.16, 0.2, 0.03, 0.02), 'hard', '#2b2f38', [0.12, 0.72, -0.43]);
  p.add(g.box(0.03, 0.12, 0.01, 0.005), 'glow', lit(color, 2.2), [0.06, 0.72, -0.447]);
  for (const s of [-1, 1]) {
    p.add(g.cyl(0.075, 0.1, 0.16), 'hard', '#3a3f4a', [0.14 * s, 0.44, -0.31]);
    p.add(g.tor(0.09, 0.016, 16), 'glow', lit('#6ff3ff', 2), [0.14 * s, 0.36, -0.31], [Math.PI / 2, 0, 0]);
    // tubos de la mochila al pecho
    p.add(g.tor(0.2, 0.025, 12), 'soft', S.joint, [0.27 * s, 0.86, -0.08], [0, Math.PI / 2, 0], [1, 0.8, 1]);
  }
  return p;
}

function arm(fam, color, side) {
  const g = geo(), S = SUITS[fam], p = new Part(), F = S.fabric;
  p.add(g.sph, 'hard', color, [0, 0, 0], [0, 0, 0], [0.13, 0.12, 0.13]);              // hombrera
  p.add(g.cap(0.085, 0.16), F, S.suit, [0, -0.16, 0]);
  p.add(g.tor(0.085, 0.022, 14), 'soft', S.joint, [0, -0.26, 0], [Math.PI / 2, 0, 0]); // codo
  p.add(g.cap(0.08, 0.13), F, S.suit, [0, -0.35, 0]);
  p.add(g.tor(0.08, 0.02, 14), 'hard', color, [0, -0.42, 0], [Math.PI / 2, 0, 0]);   // puño
  p.add(g.sph, 'soft', S.joint, [0, -0.47, 0.01], [0, 0, 0], [0.085, 0.09, 0.085]);     // guante
  if (side > 0) p.add(g.box(0.1, 0.06, 0.02, 0.01), 'glow', lit(color, 1.8), [0, -0.33, 0.085]); // pantalla de muñeca
  return p;
}

function leg(fam, color) {
  const g = geo(), S = SUITS[fam], p = new Part(), F = S.fabric;
  p.add(g.cap(0.105, 0.18), F, S.suit, [0, -0.13, 0]);
  p.add(g.sph, 'hard', color, [0, -0.27, 0.06], [0, 0, 0], [0.09, 0.08, 0.06]);        // rodillera
  p.add(g.cap(0.095, 0.14), F, S.suit, [0, -0.37, 0]);
  p.add(g.box(0.19, 0.15, 0.28, 0.05), 'hard', fam === 'astro' ? '#dcdfe5' : '#3a3f4a', [0, -0.5, 0.03]); // bota
  p.add(g.box(0.2, 0.04, 0.29, 0.015), 'soft', '#24272e', [0, -0.58, 0.03]);           // suela
  return p;
}

// ---------- cabezas ----------
function helmetBubble(p) {
  const g = geo();
  p.add(g.sphHi, 'glass', '#ffffff', [0, 0.02, 0], [0, 0, 0], [0.5, 0.5, 0.5]);
  p.add(g.tor(0.36, 0.035, 24), 'hard', '#c9d0db', [0, -0.3, 0], [Math.PI / 2, 0, 0]);
  p.add(g.cyl(0.05, 0.05, 0.08, 10), 'hard', '#c9d0db', [0.44, 0, 0], [0, 0, Math.PI / 2]);
  p.add(g.cyl(0.05, 0.05, 0.08, 10), 'hard', '#c9d0db', [-0.44, 0, 0], [0, 0, Math.PI / 2]);
}
const EYE_BLACK = '#07080c';

const HEADS = {
  astro(p, color) {
    const g = geo();
    p.add(g.sphHi, 'hard', '#ecebe6', [0, 0, 0], [0, 0, 0], [0.46, 0.47, 0.46]);
    p.add(g.sphHi, 'visor', '#ffffff', [0, 0.01, 0.1], [0, 0, 0], [0.4, 0.33, 0.4]);
    p.add(g.tor(0.33, 0.03, 24), 'hard', '#b9c2d0', [0, 0.01, 0.2], [0, 0, 0], [1.1, 0.95, 1]); // marco del visor
    p.add(g.box(0.1, 0.22, 0.14, 0.03), 'hard', '#d0d4db', [0.45, 0, -0.02]);
    p.add(g.box(0.1, 0.22, 0.14, 0.03), 'hard', '#d0d4db', [-0.45, 0, -0.02]);
    p.add(g.cyl(0.035, 0.035, 0.03, 10), 'glow', lit(color, 2.4), [0.5, 0.05, 0.02], [0, 0, Math.PI / 2]);
    p.add(g.box(0.16, 0.06, 0.06, 0.02), 'hard', color, [0, 0.44, 0.05]);           // franja del casco
    p.add(g.tor(0.36, 0.04, 24), 'hard', '#b9c2d0', [0, -0.32, 0], [Math.PI / 2, 0, 0]);
  },
  piloto(p, color) {
    const g = geo();
    p.add(g.sphHi, 'hard', '#3d4352', [0, 0.02, 0], [0, 0, 0], [0.44, 0.47, 0.47]);
    p.add(g.box(0.5, 0.3, 0.2, 0.08), 'hard', '#3d4352', [0, -0.14, 0.24]);          // mandíbula del casco
    p.add(g.box(0.56, 0.08, 0.06, 0.03), 'hard', '#14161c', [0, 0.06, 0.42]);        // visor en T: barra
    p.add(g.box(0.12, 0.26, 0.06, 0.03), 'hard', '#14161c', [0, -0.06, 0.42]);
    p.add(g.box(0.5, 0.03, 0.02, 0.01), 'glow', lit(color, 2.6), [0, 0.06, 0.455]);
    p.add(g.box(0.08, 0.12, 0.3, 0.03), 'hard', color, [0, 0.46, -0.02]);            // cresta
    for (const s of [-1, 1]) p.add(g.box(0.06, 0.2, 0.22, 0.02), 'hard', '#2a2e38', [0.44 * s, -0.02, 0]);
    p.add(g.tor(0.36, 0.04, 24), 'hard', '#8e98aa', [0, -0.32, 0], [Math.PI / 2, 0, 0]);
  },
  gris(p) {
    const g = geo(), skin = '#a6b1ad';
    p.add(g.sph, 'skin', skin, [0, 0.1, 0], [0, 0, 0], [0.32, 0.3, 0.3]);            // cráneo grande
    p.add(g.sph, 'skin', skin, [0, -0.12, 0.06], [0.3, 0, 0], [0.16, 0.2, 0.14]);   // barbilla fina
    for (const s of [-1, 1]) p.add(g.sph, 'gloss', EYE_BLACK, [0.12 * s, 0.02, 0.255], [0, 0.35 * s, -0.5 * s], [0.12, 0.065, 0.05]);   // ojos almendrados
    p.add(g.sph, 'skin', '#7d8884', [0, -0.15, 0.19], [0, 0, 0], [0.03, 0.008, 0.01]);
    helmetBubble(p);
  },
  ciclope(p) {
    const g = geo(), skin = '#6fa85a';
    p.add(g.sph, 'skin', skin, [0, 0, 0], [0, 0, 0], [0.3, 0.32, 0.29]);
    p.add(g.sph, 'gloss', '#f4f1e8', [0, 0.05, 0.19], [0, 0, 0], [0.15, 0.15, 0.12]); // ojo
    p.add(g.sph, 'gloss', '#e0a21b', [0, 0.05, 0.29], [0, 0, 0], [0.08, 0.08, 0.03]); // iris
    p.add(g.sph, 'gloss', EYE_BLACK, [0, 0.05, 0.315], [0, 0, 0], [0.04, 0.05, 0.015]);
    p.add(g.box(0.3, 0.05, 0.08, 0.02), 'skin', '#5a8c48', [0, 0.21, 0.2], [0.3, 0, 0]); // ceja
    p.add(g.box(0.16, 0.02, 0.02, 0.01), 'skin', '#3d5e31', [0, -0.16, 0.26]);       // boca
    for (const s of [-1, 1]) p.add(g.cone(0.04, 0.14, 8), 'skin', '#5a8c48', [0.2 * s, 0.24, 0], [0, 0, -0.5 * s]);
    helmetBubble(p);
  },
  pulpo(p) {
    const g = geo(), skin = '#b8476b';
    p.add(g.sph, 'gloss', skin, [0, 0.1, -0.02], [0, 0, 0], [0.27, 0.31, 0.28]);     // manto
    for (const s of [-1, 1]) {
      p.add(g.sph, 'gloss', '#f6e7b0', [0.12 * s, 0.0, 0.2], [0, 0, 0], [0.07, 0.07, 0.05]);
      p.add(g.box(0.07, 0.02, 0.02, 0.008), 'gloss', EYE_BLACK, [0.12 * s, 0.0, 0.245]);
    }
    for (let i = 0; i < 6; i++) {                                                       // tentáculos
      const a = (i / 6) * Math.PI * 2;
      p.add(g.cone(0.06, 0.3, 8), 'gloss', '#a33c5f', [Math.cos(a) * 0.16, -0.2, Math.sin(a) * 0.12 + 0.04], [Math.PI + Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5]);
    }
    for (let i = 0; i < 5; i++) p.add(g.sph, 'skin', '#e7a0b7', [Math.cos(i) * 0.2, 0.25 + i * 0.01, Math.sin(i) * 0.15], [0, 0, 0], [0.025, 0.025, 0.02]);
    helmetBubble(p);
  },
  gelatina(p, color) {
    const g = geo();
    p.add(g.sphHi, 'jelly', '#6ff0c0', [0, -0.02, 0], [0, 0, 0], [0.33, 0.3, 0.31]);
    p.add(g.sph, 'glow', lit('#9dffd8', 1.6), [0, -0.05, -0.02], [0, 0, 0], [0.09, 0.09, 0.09]);   // núcleo
    for (const s of [-1, 1]) p.add(g.sph, 'gloss', EYE_BLACK, [0.1 * s, 0.06, 0.29], [0, 0, 0], [0.05, 0.065, 0.03]);
    p.add(g.sph, 'jelly', '#8cf7d0', [0.15, 0.2, 0.05], [0, 0, 0], [0.06, 0.06, 0.06]);
    helmetBubble(p);
  },
  insecto(p) {
    const g = geo(), shell = '#2f5a57';
    p.add(g.sph, 'hard', shell, [0, 0.02, 0], [0, 0, 0], [0.27, 0.25, 0.3]);
    for (const s of [-1, 1]) {
      p.add(g.sph, 'gloss', '#c2264a', [0.16 * s, 0.06, 0.16], [0, 0.4 * s, 0], [0.11, 0.13, 0.09]);   // ojos compuestos
      p.add(g.cone(0.035, 0.14, 6), 'hard', '#1e3a38', [0.06 * s, -0.2, 0.22], [2.4, 0, 0.3 * s]);      // mandíbulas
      p.add(g.cyl(0.01, 0.012, 0.34, 6), 'hard', '#1e3a38', [0.08 * s, 0.32, 0.08], [0.5, 0, -0.35 * s]); // antenas
      p.add(g.sph, 'hard', '#1e3a38', [0.15 * s, 0.46, 0.17], [0, 0, 0], [0.025, 0.025, 0.025]);
    }
    p.add(g.box(0.16, 0.04, 0.2, 0.02), 'hard', '#3e7470', [0, 0.25, 0]);
    helmetBubble(p);
  },
  reptil(p) {
    const g = geo(), skin = '#5d8a4c';
    p.add(g.sph, 'skin', skin, [0, 0.05, -0.04], [0, 0, 0], [0.26, 0.25, 0.27]);
    p.add(g.box(0.24, 0.16, 0.26, 0.07), 'skin', skin, [0, -0.06, 0.18]);            // hocico
    p.add(g.box(0.2, 0.03, 0.2, 0.01), 'skin', '#c9b98a', [0, -0.13, 0.2]);          // boca clara
    for (const s of [-1, 1]) {
      p.add(g.sph, 'gloss', '#e8c23a', [0.13 * s, 0.1, 0.16], [0, 0, 0], [0.075, 0.08, 0.06]);
      p.add(g.box(0.018, 0.1, 0.02, 0.005), 'gloss', EYE_BLACK, [0.13 * s, 0.1, 0.215]);
      p.add(g.sph, 'skin', '#3f6132', [0.05 * s, 0.0, 0.31], [0, 0, 0], [0.015, 0.015, 0.01]);
    }
    for (let i = 0; i < 4; i++) p.add(g.cone(0.035, 0.1, 6), 'skin', '#3f6132', [0, 0.28 - i * 0.03, 0.05 - i * 0.1], [-0.4 - i * 0.2, 0, 0]);
    helmetBubble(p);
  },
  droide(p, color) {
    const g = geo(), metal = '#5c6576';
    p.add(g.box(0.5, 0.46, 0.46, 0.12), 'hard', metal, [0, 0, 0]);
    p.add(g.box(0.42, 0.12, 0.06, 0.04), 'hard', '#121419', [0, 0.04, 0.22]);
    p.add(g.box(0.36, 0.035, 0.02, 0.01), 'glow', lit(color, 2.6), [0, 0.04, 0.255]);
    p.add(g.box(0.24, 0.08, 0.04, 0.02), 'hard', '#3b414d', [0, -0.15, 0.22]);       // rejilla
    for (let i = -1; i <= 1; i++) p.add(g.box(0.03, 0.05, 0.02, 0.005), 'hard', '#20232a', [i * 0.07, -0.15, 0.245]);
    for (const s of [-1, 1]) p.add(g.cyl(0.08, 0.08, 0.08, 12), 'hard', color, [0.27 * s, 0, 0], [0, 0, Math.PI / 2]);
    p.add(g.cyl(0.012, 0.012, 0.26, 6), 'hard', '#c4ccd8', [0.16, 0.34, -0.05]);
    p.add(g.sph, 'glow', lit(color, 2.4), [0.16, 0.48, -0.05], [0, 0, 0], [0.03, 0.03, 0.03]);
  },
  dron(p, color) {
    const g = geo();
    p.add(g.sphHi, 'hard', '#e3e6ec', [0, 0, 0], [0, 0, 0], [0.38, 0.38, 0.38]);
    p.add(g.tor(0.38, 0.03, 28), 'hard', color, [0, 0, 0], [0, 0, 0], [1, 1, 1]);   // anillo ecuatorial vertical
    p.add(g.cyl(0.17, 0.19, 0.1, 24), 'hard', '#1a1d24', [0, 0.02, 0.33], [Math.PI / 2, 0, 0]);
    p.add(g.tor(0.13, 0.018, 24), 'glow', lit(color, 2.6), [0, 0.02, 0.385]);
    p.add(g.sph, 'gloss', '#0f2340', [0, 0.02, 0.37], [0, 0, 0], [0.1, 0.1, 0.04]);  // lente
    p.add(g.sph, 'glow', lit('#ffffff', 1.5), [0.04, 0.06, 0.4], [0, 0, 0], [0.02, 0.02, 0.01]);
    for (const s of [-1, 1]) p.add(g.box(0.06, 0.04, 0.22, 0.015), 'hard', '#9aa3b2', [0.4 * s, 0.05, -0.05]);
  },
  mecha(p, color) {
    const g = geo(), metal = '#6a7385';
    p.add(g.box(0.56, 0.38, 0.48, 0.06), 'hard', metal, [0, 0.02, 0]);
    p.add(g.box(0.6, 0.1, 0.5, 0.04), 'hard', color, [0, 0.22, 0]);                  // visera superior
    for (const s of [-1, 1]) {
      p.add(g.cyl(0.075, 0.075, 0.06, 16), 'hard', '#14161c', [0.13 * s, 0.03, 0.24], [Math.PI / 2, 0, 0]);
      p.add(g.cyl(0.05, 0.05, 0.02, 16), 'glow', lit('#ffd27a', 2.6), [0.13 * s, 0.03, 0.275], [Math.PI / 2, 0, 0]);
      p.add(g.box(0.06, 0.24, 0.2, 0.02), 'hard', '#3e4553', [0.31 * s, -0.02, 0]);
    }
    p.add(g.box(0.3, 0.1, 0.08, 0.02), 'hard', '#3e4553', [0, -0.16, 0.22]);
    for (let i = -2; i <= 2; i++) p.add(g.box(0.02, 0.06, 0.02, 0.005), 'hard', '#1b1e25', [i * 0.05, -0.16, 0.265]);
  },
};

// ---------- modelos de TRELLIS para cabezas y accesorios rígidos ----------
// main.js los rellena al cargar (CHAR_MODELS[especie] = cabeza, CHAR_MODELS.hat / .crown). Cada modelo viene centrado y
// con su lado mayor = 1; aquí se encaja en el sitio de la cabeza. El cuerpo, los brazos y las piernas siguen en código.
export const CHAR_MODELS = {};
export const HEAD_FIT = {   // [tamaño, altura, giro en Y] por especie (los alienígenas van dentro de la burbuja de cristal)
  astro: [1.0, 0.02, 0], piloto: [0.98, 0.02, 0], droide: [0.9, 0.04, Math.PI], dron: [0.9, 0.04, Math.PI], mecha: [0.95, 0.04, 0],
  gris: [0.66, 0.04, 0], ciclope: [0.66, 0.04, Math.PI], pulpo: [0.7, 0.0, 0], gelatina: [0.68, 0.02, 0], insecto: [0.7, 0.04, 0], reptil: [0.68, 0.02, 0],
};
function headModel(species) {
  const src = CHAR_MODELS[species]; if (!src) return null;
  const [size, y, ry] = HEAD_FIT[species] || [0.9, 0, 0];
  const m = src.clone(true); m.scale.setScalar(size); m.position.y = y; m.rotation.y = ry; m.userData.charModel = species;
  return m;
}
function accModel(acc) {
  const src = CHAR_MODELS[acc]; if (!src) return null;
  const m = src.clone(true); m.userData.charModel = acc;
  if (acc === 'hat') { m.scale.setScalar(0.56); m.position.y = 0.6; } else { m.scale.setScalar(0.44); m.position.y = 0.56; }
  return m;
}

// ---------- accesorios ----------
function accessory(acc, torsoP, headP, color) {
  const g = geo();
  if (CHAR_MODELS[acc]) return;   // chistera y corona de TRELLIS: se añaden aparte
  if (acc === 'cape') {
    torsoP.add(g.box(0.66, 0.78, 0.03, 0.015), 'soft', '#272c45', [0, 0.62, -0.44], [0.12, 0, 0]);
    torsoP.add(g.box(0.67, 0.05, 0.035, 0.01), 'hard', color, [0, 0.99, -0.4], [0.12, 0, 0]);
  } else if (acc === 'hat') {
    headP.add(g.cyl(0.32, 0.32, 0.03, 24), 'soft', '#1f2333', [0, 0.47, 0]);
    headP.add(g.cyl(0.2, 0.21, 0.32, 24), 'soft', '#1f2333', [0, 0.64, 0]);
    headP.add(g.cyl(0.212, 0.212, 0.06, 24), 'soft', color, [0, 0.52, 0]);
  } else if (acc === 'crown') {
    headP.add(g.cyl(0.2, 0.2, 0.1, 20), 'hard', '#e8b93a', [0, 0.53, 0]);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      headP.add(g.cone(0.045, 0.12, 6), 'hard', '#e8b93a', [Math.cos(a) * 0.19, 0.63, Math.sin(a) * 0.19]);
    }
    headP.add(g.sph, 'glow', lit('#ff5c7a', 1.8), [0, 0.54, 0.2], [0, 0, 0], [0.03, 0.03, 0.02]);
  } else if (acc === 'goggles') {   // gafas de piloto sobre la frente del casco
    headP.add(g.tor(0.37, 0.028, 28), 'soft', '#2a2f45', [0, 0.3, 0], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      headP.add(g.cyl(0.1, 0.1, 0.07, 20), 'hard', '#c9a45a', [0.13 * s, 0.33, 0.33], [Math.PI / 2 - 0.35, 0, 0]);
      headP.add(g.cyl(0.078, 0.078, 0.02, 20), 'glow', lit('#7ff3ff', 1.4), [0.13 * s, 0.343, 0.365], [Math.PI / 2 - 0.35, 0, 0]);
    }
  }
}

// ---------- personaje completo ----------
// Misma interfaz que el personaje de ThreeKit: { object, arms: [derecho, izquierdo], animate(dt, opts), setEmote(name, s) }
// Todo cuelga de un "rig" con el pivote en la cadera: así el cuerpo entero se inclina hacia donde vuela.
const RIG_Y = 0.75;
export function buildCharacter(species, color, acc = 'none') {
  const fam = FAMILY[species] ? (FAMILY[species] === 'alien' ? 'alien' : FAMILY[species]) : 'astro';
  const object = new THREE.Group();
  const rig = new THREE.Group(); rig.position.y = RIG_Y; object.add(rig);
  const hm = !!CHAR_MODELS[species], am = !!CHAR_MODELS[acc];
  const tKey = `t|${fam}|${color}|${acc}`, hKey = `h|${species}|${color}|${acc}|${hm ? 'T' : ''}${am ? 'A' : ''}`;
  if (!PART_CACHE.has(tKey) || !PART_CACHE.has(hKey)) {
    const tP = torso(fam, color), hP = new Part();
    if (!hm) (HEADS[species] || HEADS.astro)(hP, color);
    else if (fam === 'alien') helmetBubble(hP);   // la cabeza de TRELLIS va dentro de la burbuja de cristal
    else hP.add(geo().tor(0.36, 0.04, 24), 'hard', '#b9c2d0', [0, -0.32, 0], [Math.PI / 2, 0, 0]);   // aro del cuello
    accessory(acc, tP, hP, color);
    PART_CACHE.set(tKey, tP.merged()); PART_CACHE.set(hKey, hP.merged());
  }
  const body = groupFrom('torso', PART_CACHE.get(tKey)); body.position.y = -RIG_Y; rig.add(body);
  const head = groupFrom('cabeza', PART_CACHE.get(hKey)); head.position.y = HEAD_Y - RIG_Y; rig.add(head);
  { const hmod = headModel(species); if (hmod) head.add(hmod); const amod = accModel(acc); if (amod) head.add(amod); }
  const arms = [], legs = [];
  for (const s of [-1, 1]) {   // -1 = brazo derecho (el personaje mira a +Z)
    const a = cachedPart(`a|${fam}|${color}|${s}`, 'brazo', () => arm(fam, color, s < 0 ? 1 : 0)); a.position.set(SHOULDER[0] * s, SHOULDER[1] - RIG_Y, 0); rig.add(a); arms.push(a);
    const l = cachedPart(`l|${fam}|${color}`, 'pierna', () => leg(fam, color)); l.position.set(HIP[0] * s, HIP[1] - RIG_Y, 0); rig.add(l); legs.push(l);
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  // estado suavizado (para que nada salte de golpe)
  const sm = { vx: 0, vy: 0, vz: 0, lean: 0, roll: 0, legL: 0, legR: 0, spread: 0, tumbleX: 0, tumbleZ: 0, deadK: 0 };
  let t = Math.random() * 10, emote = null, emoteLeft = 0, prevSpeed = 0, kickT = 9;
  // o: { mode: 'air'|'dead', aim, vel (en el espacio del personaje: +Z delante, +X izquierda, +Y arriba),
  //      thrust 0..1, sprint, grab, fireAgo (s desde el último disparo), hitAgo (s desde el último impacto), reload }
  function animate(dt, o = {}) {
    t += dt;
    const k = 1 - Math.exp(-7 * dt), kSlow = 1 - Math.exp(-3 * dt);
    const v = o.vel || { x: 0, y: o.vy ? 3 : 0, z: 0 };
    sm.vx = lerp(sm.vx, v.x, k); sm.vy = lerp(sm.vy, v.y, k); sm.vz = lerp(sm.vz, v.z, k);
    const speed = Math.hypot(sm.vx, sm.vy, sm.vz), move = Math.min(1, speed / 14);
    if (speed - prevSpeed > 4 * dt * 60 * 0.12) kickT = 0;   // acelerón: patada rápida de piernas
    prevSpeed = speed; kickT += dt;
    const dead = o.mode === 'dead';
    sm.deadK = lerp(sm.deadK, dead ? 1 : 0, kSlow);

    // --- cuerpo: se inclina hacia donde vuela (como nadar en el vacío) y respira ---
    const leanTarget = THREE.MathUtils.clamp(sm.vz * 0.045, -0.45, 0.75) + (o.sprint ? 0.3 : 0);
    const rollTarget = THREE.MathUtils.clamp(-sm.vx * 0.05, -0.55, 0.55);
    sm.lean = lerp(sm.lean, leanTarget, kSlow); sm.roll = lerp(sm.roll, rollTarget, kSlow);
    const hit = o.hitAgo !== undefined ? Math.exp(-o.hitAgo * 7) : 0;         // golpe recibido: echa el cuerpo atrás
    const recoil = o.fireAgo !== undefined ? Math.exp(-o.fireAgo * 16) : 0;   // retroceso del disparo
    const breathe = Math.sin(t * 1.9);
    if (dead) { sm.tumbleX += dt * 1.6; sm.tumbleZ += dt * 0.7; } else { sm.tumbleX *= 0.9; sm.tumbleZ *= 0.9; }
    rig.rotation.set(sm.lean - hit * 0.45 - recoil * 0.06 + breathe * 0.015 + sm.tumbleX * sm.deadK,
      Math.sin(t * 0.5) * 0.04 * (1 - move), sm.roll + Math.sin(hit * 20) * hit * 0.15 + sm.tumbleZ * sm.deadK);
    body.scale.set(1, 1 + breathe * 0.012, 1 + breathe * 0.008);

    // --- piernas: patada alternada al moverse, juntas y estiradas al esprintar, recogidas al subir ---
    const freq = 5 + speed * 0.35, amp = (0.15 + 0.4 * move) * (o.sprint ? 0.35 : 1);
    const kick = Math.sin(t * freq) * amp;
    const trail = THREE.MathUtils.clamp(sm.vz * 0.05, -0.5, 0.9) + (o.sprint ? 0.4 : 0);   // las piernas quedan atrás al avanzar
    const tuck = THREE.MathUtils.clamp(sm.vy * 0.05, 0, 0.6) + (o.thrust > 0.5 && speed < 3 ? 0.25 : 0);
    const burst = kickT < 0.35 ? Math.sin(kickT / 0.35 * Math.PI) * 0.5 : 0;
    const idle = Math.sin(t * 1.4) * 0.1 * (1 - move);
    sm.spread = lerp(sm.spread, THREE.MathUtils.clamp(Math.abs(sm.vx) * 0.02, 0, 0.25) + (o.grab ? 0.15 : 0), k);
    if (sm.deadK > 0.5) {
      legs[0].rotation.set(0.5 + Math.sin(t * 2) * 0.2, 0, -0.6);
      legs[1].rotation.set(-0.3 + Math.sin(t * 2 + 1) * 0.2, 0, 0.7);
    } else {
      legs[0].rotation.set(trail + tuck + kick + burst + idle, 0, -0.04 - sm.spread);
      legs[1].rotation.set(trail + tuck * 0.8 - kick + burst * 0.6 - idle, 0, 0.04 + sm.spread);
    }

    // --- cabeza: mira un poco hacia donde va y tiembla con los golpes ---
    head.rotation.set(-sm.lean * 0.4 + Math.sin(t * 0.9) * 0.03 + hit * 0.25,
      THREE.MathUtils.clamp(sm.vx * 0.02, -0.3, 0.3) + Math.sin(t * 0.6) * 0.06 * (1 - move),
      Math.sin(hit * 30) * hit * 0.25 + (sm.deadK > 0.5 ? 0.4 : 0));

    // --- brazos ---
    const [r, l] = arms;
    if (sm.deadK > 0.5) {
      r.rotation.set(-0.4 + Math.sin(t * 1.7) * 0.2, 0, -1.4);
      l.rotation.set(0.3 + Math.sin(t * 1.5) * 0.2, 0, 1.3);
    } else if (o.aim) {
      // apunta al frente; el disparo levanta el brazo y la otra mano sujeta el arma
      const sway = Math.sin(t * 1.3) * 0.02 * (1 - move);
      r.rotation.set(-1.5 - recoil * 0.35 + sway - sm.lean * 0.6, 0, 0.1);
      if (o.grab) l.rotation.set(-2.5 + Math.sin(t * 2) * 0.05, 0, 0.35);            // agarrado a la roca
      else if (o.reload) l.rotation.set(-0.5 + Math.sin(t * 9) * 0.35, 0, -0.35);     // saca un cargador del cinturón
      else l.rotation.set(-1.15 - recoil * 0.25 - sm.lean * 0.6, 0, -0.45);
    } else {
      // sin arma en alto (menús): brazos que flotan relajados
      r.rotation.set(Math.sin(t * 1.3) * 0.1 - sm.lean * 0.5, 0, -0.15 - move * 0.2);
      l.rotation.set(-Math.sin(t * 1.3) * 0.1 - sm.lean * 0.5, 0, 0.15 + move * 0.2);
    }
    if (emote && emoteLeft > 0) {
      emoteLeft -= dt;
      const w = Math.sin(t * 9) * 0.35;
      if (emote === 'win' || emote === 'cheer') { r.rotation.set(0, 0, -2.7 - w * 0.3); l.rotation.set(0, 0, 2.7 + w * 0.3); }
      else if (emote === 'dance') {   // brazos y piernas al ritmo, y el cuerpo se balancea
        const s = Math.sin(t * 7);
        r.rotation.set(0, 0, -1.6 - s * 0.9); l.rotation.set(0, 0, 1.6 - s * 0.9);
        rig.rotation.y += Math.sin(t * 3.5) * 0.5; rig.rotation.z += s * 0.12;
        legs[0].rotation.x += s * 0.4; legs[1].rotation.x -= s * 0.4;
      } else if (emote === 'laugh') {   // se dobla de la risa, con las manos en la barriga
        r.rotation.set(-0.9, 0, -0.5); l.rotation.set(-0.9, 0, 0.5);
        rig.rotation.x += 0.25 + Math.sin(t * 16) * 0.08;
      } else { l.rotation.set(0, 0, 2.5 + w); }   // saludar
    }
  }
  function setEmote(name, secs = 2) { emote = name; emoteLeft = secs; }
  return { object, rig, arms, legs, head, body, animate, setEmote };
}

// ---------- bláster de plasma ----------
// El origen es la empuñadura (va en el guante) y el cañón apunta a -Z. Tres mallas: duro, blando y luces.
export function buildBlaster(color) {
  const g = geo(), p = new Part();
  p.add(g.box(0.1, 0.12, 0.4, 0.025), 'hard', '#2c313c', [0, 0.1, -0.12]);           // cuerpo
  p.add(g.box(0.11, 0.045, 0.3, 0.018), 'hard', color, [0, 0.175, -0.12]);           // cubierta superior
  p.add(g.box(0.03, 0.045, 0.07, 0.01), 'hard', '#1a1d24', [0, 0.215, -0.02]);       // mira
  p.add(g.box(0.08, 0.09, 0.12, 0.02), 'hard', '#3a404c', [0, 0.11, 0.13]);          // culata corta
  p.add(g.cyl(0.032, 0.036, 0.2, 12), 'hard', '#b9c2d0', [0, 0.1, -0.42], [Math.PI / 2, 0, 0]);  // cañón
  p.add(g.tor(0.04, 0.012, 14), 'glow', lit('#6ff3ff', 2.4), [0, 0.1, -0.52]);       // boca
  p.add(g.cyl(0.03, 0.03, 0.16, 10), 'glow', lit('#6ff3ff', 1.8), [0.058, 0.09, -0.08], [Math.PI / 2, 0, 0]);   // célula de energía
  p.add(g.box(0.066, 0.17, 0.075, 0.02), 'soft', '#1f232b', [0, -0.02, 0.02], [0.28, 0, 0]);   // empuñadura
  p.add(g.tor(0.045, 0.01, 10), 'hard', '#3a404c', [0, 0.02, -0.06], [0, Math.PI / 2, 0]);  // guardamonte
  const object = p.build('blaster');
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.1, -0.56); object.add(muzzle);
  object.userData.color = color;
  return { object, muzzle };
}
// Francotirador y escopeta hechos en código con el mismo estilo que el bláster (piezas nítidas con relieve).
// Los modelos de TRELLIS se veían borrosos de cerca en primera persona. Misma referencia que el bláster:
// la empuñadura en el origen, el cañón hacia -Z y la boca hacia (0, 0.1, -0.56); el arma crece hacia atrás.
export function buildSniper(color) {
  const g = geo(), p = new Part();
  p.add(g.box(0.09, 0.12, 0.46, 0.022), 'hard', '#2c313c', [0, 0.1, 0.02]);            // cajón de mecanismos
  p.add(g.box(0.095, 0.035, 0.3, 0.012), 'hard', color, [0, 0.172, 0.0]);              // franja de color
  p.add(g.cyl(0.02, 0.024, 0.42, 14), 'hard', '#b9c2d0', [0, 0.11, -0.39], [Math.PI / 2, 0, 0]);   // cañón largo
  p.add(g.cyl(0.03, 0.03, 0.1, 14), 'hard', '#3a404c', [0, 0.11, -0.25], [Math.PI / 2, 0, 0]);     // guardamanos
  p.add(g.box(0.055, 0.05, 0.07, 0.012), 'hard', '#1a1d24', [0, 0.11, -0.585]);        // freno de boca
  p.add(g.cyl(0.036, 0.036, 0.28, 16), 'hard', '#1a1d24', [0, 0.245, -0.01], [Math.PI / 2, 0, 0]);  // mira telescópica
  p.add(g.cyl(0.044, 0.036, 0.05, 16), 'hard', '#1a1d24', [0, 0.245, -0.17], [Math.PI / 2, 0, 0]);  // parasol de la mira
  p.add(g.tor(0.034, 0.008, 16), 'glow', lit('#6ff3ff', 2.2), [0, 0.245, -0.195]);     // lente
  p.add(g.box(0.03, 0.06, 0.03, 0.008), 'hard', '#3a404c', [0, 0.2, -0.08]);           // soportes de la mira
  p.add(g.box(0.03, 0.06, 0.03, 0.008), 'hard', '#3a404c', [0, 0.2, 0.08]);
  p.add(g.box(0.07, 0.13, 0.24, 0.03), 'hard', '#3a404c', [0, 0.075, 0.36]);           // culata
  p.add(g.box(0.075, 0.04, 0.16, 0.012), 'hard', color, [0, 0.155, 0.34]);             // apoyo de la mejilla
  p.add(g.box(0.06, 0.13, 0.07, 0.015), 'hard', '#1f232b', [0, 0.0, -0.13], [-0.12, 0, 0]);   // cargador
  p.add(g.cyl(0.022, 0.022, 0.14, 10), 'glow', lit('#6ff3ff', 1.8), [0.05, 0.1, 0.06], [Math.PI / 2, 0, 0]);   // célula de energía
  p.add(g.box(0.066, 0.17, 0.075, 0.02), 'soft', '#1f232b', [0, -0.02, 0.06], [0.28, 0, 0]);   // empuñadura
  p.add(g.tor(0.045, 0.01, 10), 'hard', '#3a404c', [0, 0.02, -0.02], [0, Math.PI / 2, 0]);    // guardamonte
  const object = p.build('francotirador');
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.11, -0.62); object.add(muzzle);
  return { object, muzzle };
}
export function buildShotgun(color) {
  const g = geo(), p = new Part();
  p.add(g.box(0.13, 0.13, 0.32, 0.03), 'hard', '#2c313c', [0, 0.1, -0.04]);            // cuerpo ancho
  p.add(g.box(0.135, 0.04, 0.24, 0.014), 'hard', color, [0, 0.172, -0.06]);            // franja de color
  for (const x of [-0.032, 0.032]) {
    p.add(g.cyl(0.03, 0.03, 0.34, 14), 'hard', '#b9c2d0', [x, 0.115, -0.37], [Math.PI / 2, 0, 0]);   // dos cañones
    p.add(g.tor(0.03, 0.008, 14), 'glow', lit('#ff9a52', 2.2), [x, 0.115, -0.545]);    // bocas
  }
  p.add(g.box(0.1, 0.08, 0.17, 0.025), 'hard', color, [0, 0.05, -0.33]);               // corredera
  p.add(g.box(0.03, 0.04, 0.05, 0.008), 'hard', '#1a1d24', [0, 0.205, -0.12]);         // mira
  p.add(g.box(0.085, 0.11, 0.17, 0.03), 'hard', '#3a404c', [0, 0.085, 0.2]);           // culata corta
  p.add(g.cyl(0.026, 0.026, 0.14, 10), 'glow', lit('#ffb347', 1.8), [0.07, 0.1, 0.0], [Math.PI / 2, 0, 0]);   // cartuchos de energía
  p.add(g.box(0.066, 0.17, 0.075, 0.02), 'soft', '#1f232b', [0, -0.02, 0.06], [0.28, 0, 0]);   // empuñadura
  p.add(g.tor(0.045, 0.01, 10), 'hard', '#3a404c', [0, 0.02, -0.02], [0, Math.PI / 2, 0]);    // guardamonte
  const object = p.build('escopeta');
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.115, -0.56); object.add(muzzle);
  return { object, muzzle };
}

// brazo derecho suelto (para la vista en primera persona: el arma y la mano delante de la cámara)
export function buildArmFor(species, color) {
  const fam = FAMILY[species] ? (FAMILY[species] === 'alien' ? 'alien' : FAMILY[species]) : 'astro';
  return cachedPart(`a|${fam}|${color}|-1`, 'brazo', () => arm(fam, color, 1));
}
