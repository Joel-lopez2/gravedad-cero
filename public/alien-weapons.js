// Armas alienígenas: Singularidad, Medusa, Prisma y Anguila. Todo el modelo está hecho en código.
// Misma referencia que el bláster: la empuñadura en el origen, el disparo hacia -Z y el brazo detrás (+Z).
// Las piezas que se mueven llevan nombre; animateAlien() las busca y las anima en cada copia del arma.
import * as THREE from 'three';
import { Part, geo, lit } from './characters.js';

export const ALIEN_IDS = ['singularity', 'medusa', 'prism', 'eel'];
export const isAlien = id => ALIEN_IDS.includes(id);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// tubo que se afina: sirve para garras, tentáculos y el cuerpo de la anguila. radius(u) da el grosor de 0 a 1
function taper(points, radius, seg = 14, rad = 7) {
  const path = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(path, seg, 1, rad, false);
  const pos = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    path.getPointAt(i / seg, c); const r = radius(i / seg);
    for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c); pos.setXYZ(k, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g;
}
const grip = (p, color) => p.add(geo().box(0.066, 0.17, 0.075, 0.02), 'skin', color, [0, -0.02, 0.02], [0.28, 0, 0]);

// ---------- Singularidad: garras de obsidiana que sujetan un agujero negro ----------
function buildSingularity(color) {
  const g = geo(), o = new THREE.Group(), body = new Part();
  grip(body, '#191323');
  body.add(g.sph, 'hard', '#1a1426', [0, 0.1, 0.03], [0, 0, 0], [0.085, 0.085, 0.15]);
  body.add(g.tor(0.082, 0.014, 20), 'hard', color, [0, 0.1, -0.02]);
  for (let i = 0; i < 3; i++) body.add(g.cone(0.022, 0.12, 6), 'hard', '#241b38', [0, 0.19 - i * 0.012, 0.02 + i * 0.055], [0.75, 0, 0]);   // espinas del lomo
  body.add(g.sph, 'glow', lit('#b46bff', 2), [0, 0.1, -0.11], [0, 0, 0], [0.035, 0.035, 0.03]);
  o.add(body.build('cuerpo'));
  // cuatro garras curvas: se abren al disparar
  for (let i = 0; i < 4; i++) {
    const spin = new THREE.Group(); spin.position.set(0, 0.1, -0.08); spin.rotation.z = Math.PI / 4 + i * Math.PI / 2;
    const p = new Part();
    p.add(taper([V(0, 0.05, 0.02), V(0, 0.15, -0.07), V(0, 0.2, -0.22), V(0, 0.17, -0.38), V(0, 0.09, -0.48)], u => 0.034 * (1 - u) + 0.004), 'hard', '#1f1830');
    p.add(taper([V(0, 0.185, -0.12), V(0, 0.226, -0.22), V(0, 0.196, -0.37)], u => 0.009 * Math.sin(Math.PI * (0.1 + u * 0.8)), 10, 5), 'glow', lit('#b46bff', 2));   // vena de luz
    p.add(g.sph, 'hard', color, [0, 0.15, -0.07], [0, 0, 0], [0.03, 0.03, 0.04]);
    const claw = p.build('garra'); spin.add(claw); o.add(spin);
  }
  // el agujero negro y su disco
  const core = new THREE.Group(); core.name = 'nucleo'; core.position.set(0, 0.1, -0.34);
  core.add(new Part().add(g.sph, 'glow', '#000000', [0, 0, 0], [0, 0, 0], [0.085, 0.085, 0.085]).build('negro'));
  const ring = (r, t, hex, k, rx, ry) => { const tilt = new THREE.Group(); tilt.rotation.set(rx, ry, 0); tilt.add(new Part().add(g.tor(r, t, 30), 'glow', lit(hex, k)).add(g.sph, 'glow', lit('#ffffff', 2), [r, 0, 0], [0, 0, 0], [t * 1.7, t * 1.7, t * 1.7]).build('aro')); core.add(tilt); };
  ring(0.094, 0.007, '#ffe0b0', 2.4, 0, 0); ring(0.125, 0.01, '#ff9d4d', 2, 1.2, 0.25); ring(0.15, 0.006, '#b46bff', 2.4, 1.0, -0.6);
  o.add(core);
  return o;
}

// ---------- Medusa: un arma viva con campana transparente y tentáculos ----------
let veilMat = null;
function buildMedusa(color) {
  const g = geo(), o = new THREE.Group(), body = new Part();
  grip(body, '#4a2350');
  body.add(taper([V(0, 0.02, 0.08), V(0, 0.1, 0.03), V(0, 0.11, -0.1), V(0, 0.1, -0.24)], u => 0.05 + 0.018 * Math.sin(u * 14) - u * 0.012, 18, 10), 'skin', '#7a3a7d');
  body.add(g.tor(0.06, 0.013, 18), 'skin', color, [0, 0.11, -0.06]);
  o.add(body.build('cuerpo'));
  const bell = new THREE.Group(); bell.name = 'campana'; bell.position.set(0, 0.1, -0.3);
  const dome = new THREE.SphereGeometry(0.19, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.55); dome.rotateX(-Math.PI / 2);
  const bp = new Part();
  bp.add(dome, 'jelly', '#ff7ad9').add(dome, 'jelly', '#8a5cff', [0, 0, 0.02], [0, 0, 0], [0.72, 0.72, 0.72]);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; bp.add(g.sph, 'glow', lit('#ff9df0', 2.2), [Math.cos(a) * 0.06, Math.sin(a) * 0.06, -0.06], [0, 0, 0], [0.03, 0.03, 0.045]); }
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; bp.add(g.sph, 'glow', lit(i % 2 ? '#7df9ff' : '#ff9df0', 2), [Math.cos(a) * 0.187, Math.sin(a) * 0.187, 0.02], [0, 0, 0], [0.013, 0.013, 0.013]); }
  const veil = bp.build('velo'); veil.children.forEach(m => { if (m.material.transparent) m.material = veilMat || (veilMat = Object.assign(m.material.clone(), { side: THREE.DoubleSide, opacity: 0.6 })); });   // se ve también por dentro (primera persona)
  bell.add(veil); o.add(bell);
  // tentáculos en dos tramos que ondulan hacia atrás
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7 + 0.2, root = new THREE.Group(); root.position.set(Math.cos(a) * 0.15, 0.1 + Math.sin(a) * 0.15, -0.28); root.rotation.z = a;
    const A = new THREE.Group(), B = new THREE.Group(); A.name = 'tentaculo'; B.name = 'punta'; A.userData.i = B.userData.i = i; B.position.set(0.03, 0, 0.2);
    A.add(new Part().add(taper([V(0, 0, 0), V(0.03, 0, 0.1), V(0.03, 0, 0.2)], u => 0.017 - u * 0.006, 6, 6), 'skin', '#c557c9').build('t1'));
    B.add(new Part().add(taper([V(0, 0, 0), V(-0.015, 0, 0.1), V(0.015, 0, 0.21)], u => 0.011 - u * 0.007, 6, 6), 'skin', '#ff8ae2')
      .add(g.sph, 'glow', lit('#7df9ff', 2.4), [0.015, 0, 0.215], [0, 0, 0], [0.014, 0.014, 0.018]).build('t2'));
    A.add(B); root.add(A); o.add(root);
  }
  return o;
}

// ---------- Prisma: esquirlas de cristal que flotan alrededor de un núcleo ----------
let crystalMat = null;
function crystal() {
  return crystalMat || (crystalMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.15, flatShading: true, clearcoat: 1,
    iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 150, iridescenceThicknessMaximum: 600, envMapIntensity: 2.2, emissive: '#1b6f8f', emissiveIntensity: 0.55 }));
}
function buildPrism(color) {
  const g = geo(), o = new THREE.Group(), body = new Part(), oct = new THREE.OctahedronGeometry(1, 0);
  grip(body, '#233047');
  body.add(g.box(0.07, 0.05, 0.22, 0.02), 'hard', '#2d3b57', [0, 0.06, 0]);
  body.add(g.tor(0.07, 0.012, 6), 'hard', color, [0, 0.1, -0.06]);
  o.add(body.build('cuerpo'));
  const core = new Part().add(oct, 'glow', lit('#aef6ff', 2.4), [0, 0, 0], [0, 0, 0], [0.045, 0.045, 0.1]).build('cristal'); core.position.set(0, 0.1, -0.2); o.add(core);
  const cluster = new THREE.Group(); cluster.name = 'corona'; cluster.position.set(0, 0.1, -0.2); o.add(cluster);
  const COL = ['#57e6ff', '#b58cff', '#ff8ad8', '#7dffcf'];
  for (let i = 0; i < 8; i++) {
    const big = i % 2 === 0, a = i * Math.PI / 4, r = big ? 0.105 : 0.14;
    const s = new THREE.Group(); s.name = 'esquirla'; s.position.set(Math.cos(a) * r, Math.sin(a) * r, big ? -0.1 : 0.08);
    s.userData.b = s.position.toArray(); s.userData.a = a; s.userData.i = i;
    const m = new THREE.Mesh(new Part().add(oct, 'gloss', COL[i % 4], [0, 0, 0], [0, 0, a], big ? [0.03, 0.045, 0.2] : [0.022, 0.032, 0.11]).merged()[0][1], crystal());
    m.castShadow = true; s.add(m); cluster.add(s);
  }
  return o;
}

// ---------- Anguila: criatura eléctrica enroscada al brazo ----------
function buildEel(color) {
  const g = geo(), o = new THREE.Group(), body = new Part(), pts = [];
  for (let i = 0; i <= 26; i++) {
    const u = i / 26, a = u * Math.PI * 4.6 + Math.PI * 0.4, r = 0.135 * (1 - Math.max(0, u - 0.82) / 0.18 * 0.9);
    pts.push(V(Math.cos(a) * r, 0.01 + Math.sin(a) * r + Math.max(0, u - 0.7) * 0.3, 0.46 - u * 0.62));
  }
  pts.push(V(0, 0.1, -0.22), V(0, 0.1, -0.3));
  const thick = u => 0.012 + 0.048 * Math.min(1, u * 1.15);
  body.add(taper(pts, thick, 90, 9), 'skin', '#12616b');
  const path = new THREE.CatmullRomCurve3(pts);
  for (let i = 2; i < 24; i++) {   // manchas de luz y aletas a lo largo del lomo
    const u = i / 25, c = path.getPointAt(u), out = V(c.x, c.y - 0.03, 0).normalize(), th = thick(u), p = c.clone().addScaledVector(out, th * 0.9);
    if (i % 2) body.add(g.sph, 'glow', lit('#f6ff6b', 2.2), p.toArray(), [0, 0, 0], [th * 0.24, th * 0.24, th * 0.24]);
    else body.add(g.cone(th * 0.4, th * 1.5, 5), 'gloss', color, c.clone().addScaledVector(out, th * 1.35).toArray(), [0, 0, Math.atan2(out.y, out.x) - Math.PI / 2]);
  }
  // cabeza: cráneo, ojos y dientes de arriba
  body.add(g.sph, 'skin', '#17808a', [0, 0.13, -0.36], [0.12, 0, 0], [0.085, 0.06, 0.16]);
  for (const s of [-1, 1]) {
    body.add(g.sph, 'glow', lit('#f6ff6b', 2.6), [0.062 * s, 0.165, -0.38], [0, 0, 0], [0.024, 0.024, 0.032]);
    body.add(g.sph, 'glow', '#05080a', [0.074 * s, 0.17, -0.395], [0, 0, 0], [0.01, 0.018, 0.018]);
    body.add(g.cone(0.028, 0.16, 6), 'gloss', color, [0.075 * s, 0.17, -0.24], [1.1, 0, -0.5 * s]);   // cuernos hacia atrás
    for (let i = 0; i < 4; i++) body.add(g.cone(0.01, 0.05, 5), 'gloss', '#fff6dc', [(0.062 - i * 0.012) * s, 0.085, -0.38 - i * 0.034], [Math.PI, 0, 0]);
  }
  o.add(body.build('cuerpo'));
  const jaw = new THREE.Group(); jaw.name = 'mandibula'; jaw.position.set(0, 0.07, -0.26);
  const jp = new Part().add(g.sph, 'skin', '#0f5058', [0, 0, -0.1], [0, 0, 0], [0.072, 0.028, 0.14]).add(g.sph, 'gloss', '#b0316b', [0, 0.018, -0.1], [0, 0, 0], [0.045, 0.014, 0.1]);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) jp.add(g.cone(0.009, 0.045, 5), 'gloss', '#fff6dc', [(0.058 - i * 0.011) * s, 0.03, -0.11 - i * 0.032]);
  jaw.add(jp.build('m')); o.add(jaw);
  // la bola de electricidad de la boca y sus chispas
  const spark = new THREE.Group(); spark.name = 'chispa'; spark.position.set(0, 0.075, -0.46);
  const sp = new Part().add(new THREE.IcosahedronGeometry(0.03, 0), 'glow', lit('#d8fbff', 3));
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; sp.add(g.cone(0.005, 0.1, 4), 'glow', lit('#6fe9ff', 2.4), [Math.cos(a) * 0.055, Math.sin(a) * 0.055, i % 2 ? 0.02 : -0.02], [0, 0, a - Math.PI / 2]); }
  spark.add(sp.build('s')); o.add(spark);
  return o;
}

const BUILD = { singularity: buildSingularity, medusa: buildMedusa, prism: buildPrism, eel: buildEel };
export function buildAlien(id, color) {
  const object = BUILD[id](color);
  object.userData.alien = id;
  object.traverse(o => { o.userData.gunPart = true; });
  return object;
}

// mueve las piezas vivas de una copia del arma. t: reloj · fireAgo: segundos desde el último disparo
const partsOf = new WeakMap();
export function animateAlien(w, t, fireAgo = 9) {
  const id = w && w.userData.alien; if (!id) return;
  let P = partsOf.get(w);
  if (!P) { P = {}; w.traverse(o => { if (o.name) (P[o.name] = P[o.name] || []).push(o); }); partsOf.set(w, P); }
  const kick = Math.exp(-Math.max(0, fireAgo) * 5);
  if (id === 'singularity') {
    for (const c of P.garra) c.rotation.x = kick * 0.35 + Math.sin(t * 1.6) * 0.04;
    P.aro.forEach((r, i) => { r.rotation.z = t * (i === 1 ? -2.6 : 1.8 + i * 1.3); });
    P.nucleo[0].scale.setScalar(1 - kick * 0.75 + Math.sin(t * 3) * 0.04);   // se vacía al disparar y vuelve a crecer
  } else if (id === 'medusa') {
    const beat = Math.sin(t * 3.2), s = 1 + beat * 0.09 + kick * 0.3;
    P.campana[0].scale.set(s, s, 1 - beat * 0.12 - kick * 0.25);
    for (const a of P.tentaculo) a.rotation.set(Math.sin(t * 2.4 + a.userData.i) * 0.28, Math.sin(t * 3 + a.userData.i * 1.7) * 0.3 + kick * 0.3, 0);
    for (const b of P.punta) b.rotation.set(Math.sin(t * 2.4 + b.userData.i - 1) * 0.5, Math.sin(t * 3 + b.userData.i * 1.7 - 1) * 0.55, 0);
  } else if (id === 'prism') {
    P.corona[0].rotation.z = t * 0.6 + kick * 1.2;
    P.cristal[0].scale.setScalar(1 + Math.sin(t * 4) * 0.12 + kick * 0.5);
    for (const e of P.esquirla) { const k = 1 + kick * 0.65 + Math.sin(t * 2 + e.userData.i) * 0.06, b = e.userData.b; e.position.set(b[0] * k, b[1] * k, b[2] + kick * 0.06 + Math.sin(t * 1.7 + e.userData.i * 2) * 0.012); e.rotation.z = Math.sin(t + e.userData.i) * 0.2; }
  } else {
    P.mandibula[0].rotation.x = -0.38 - kick * 0.35 + Math.sin(t * 2) * 0.05;
    P.chispa[0].rotation.z = Math.floor(t * 14) * 1.9;
    P.chispa[0].scale.setScalar(0.65 + Math.abs(Math.sin(t * 23)) * 0.45 + kick * 0.9);
  }
}
