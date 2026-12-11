// Sonido del juego. Efectos sintetizados con Web Audio por capas (grave + cuerpo + chasquido + cola),
// con reverberación espacial, compresor y posición (izquierda/derecha y distancia). Música en MP3 (Modal).
let ctx = null, master = null, bus = null, revSend = null, jet = null, muted = false, comp = null, makeup = null;
// mezcla (0..1), perfil dinámico, audio 3D y silencio al minimizar: los controla la pantalla de Ajustes
const mix = { master: 1, sfx: 1, music: 1 };
let profile = 'normal', hrtf = false, hiddenMute = false, curDir = null;
const masterLevel = () => (muted || hiddenMute ? 0 : 0.9 * mix.master);
try { muted = localStorage.getItem('gc-silencio') === '1'; } catch { /* sin almacenamiento */ }

export function init() {
  if (ctx) { ctx.resume(); return; }
  ctx = new AudioContext();
  comp = ctx.createDynamicsCompressor();
  makeup = ctx.createGain();
  master = ctx.createGain(); master.gain.value = masterLevel();
  master.connect(comp); comp.connect(makeup); makeup.connect(ctx.destination);
  applyProfile();
  bus = ctx.createGain(); bus.gain.value = mix.sfx; bus.connect(master);
  // reverberación: respuesta al impulso generada (cola de ruido que se apaga, estéreo)
  const rev = ctx.createConvolver(); rev.buffer = impulse(2.6, 2.4);
  revSend = ctx.createGain(); revSend.gain.value = 0.32; revSend.connect(rev);
  const wet = ctx.createGain(); wet.gain.value = 0.55; rev.connect(wet); wet.connect(master);
  // jetpack: soplo continuo (ruido filtrado) + zumbido grave
  const src = ctx.createBufferSource(); src.buffer = noise(2); src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7;
  const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 55;
  const humF = ctx.createBiquadFilter(); humF.type = 'lowpass'; humF.frequency.value = 180;
  const g = ctx.createGain(); g.gain.value = 0; const hg = ctx.createGain(); hg.gain.value = 0;
  src.connect(f); f.connect(g); g.connect(bus); hum.connect(humF); humF.connect(hg); hg.connect(bus);
  src.start(); hum.start();
  jet = { g, f, hg, hum };
}
export function setMuted(v) {
  muted = v;
  try { localStorage.setItem('gc-silencio', v ? '1' : '0'); } catch { /* sin almacenamiento */ }
  if (master) master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.05);
}
// volúmenes 0..1 de general, efectos y música
export function setMix(m) {
  Object.assign(mix, m);
  if (master) master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.05);
  if (bus) bus.gain.setTargetAtTime(mix.sfx, ctx.currentTime, 0.05);
  const cur = currentTrack && tracks[currentTrack];
  if (cur && !cur.paused) cur.volume = MUSIC_VOL * mix.music;
}
// perfil: 'normal' | 'noche' (comprime mucho: explosiones más suaves, pasos y disparos lejanos más altos) | 'auriculares'
export function setProfile(p) { profile = p; applyProfile(); }
function applyProfile() {
  if (!comp) return;
  const P = {
    normal: { th: -16, knee: 10, ratio: 4, att: 0.004, rel: 0.2, gain: 1 },
    noche: { th: -34, knee: 6, ratio: 14, att: 0.002, rel: 0.25, gain: 1.9 },
    auriculares: { th: -20, knee: 12, ratio: 3, att: 0.006, rel: 0.3, gain: 1.1 },
  }[profile] || {};
  comp.threshold.value = P.th; comp.knee.value = P.knee; comp.ratio.value = P.ratio; comp.attack.value = P.att; comp.release.value = P.rel;
  makeup.gain.value = P.gain;
}
// audio 3D (HRTF): sonido binaural que distingue delante/detrás y arriba/abajo (mejor con auriculares)
export function setHRTF(v) { hrtf = v; }
// silencio mientras la pestaña está oculta (Alt+Tab, minimizar)
export function setHidden(v) { hiddenMute = v; if (master) master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.05); }
// amount 0..1 (empuje); sprint: más fuerte y más agudo
export function jetpack(amount, sprint = false) {
  if (!jet) return;
  const t = ctx.currentTime, a = amount * (sprint ? 1.6 : 1);
  jet.g.gain.setTargetAtTime(a * 0.11, t, 0.07);
  jet.f.frequency.setTargetAtTime(600 + a * 700, t, 0.12);
  jet.hg.gain.setTargetAtTime(a * 0.05, t, 0.1);
  jet.hum.frequency.setTargetAtTime(48 + a * 22, t, 0.15);
}

// ---------- música (generada en Modal con ACE-Step) ----------
const tracks = {};
let currentTrack = null, musicOn = true;
const MUSIC_VOL = 0.3;
export function setMusicOn(v) {
  musicOn = v;
  for (const a of Object.values(tracks)) a.muted = !v;
  if (v && currentTrack && tracks[currentTrack] && tracks[currentTrack].paused) tracks[currentTrack].play().catch(() => {});
}
export function music(name) {
  if (currentTrack === name) return;
  const prev = currentTrack && tracks[currentTrack];
  currentTrack = name;
  if (prev) fadeTo(prev, 0, () => prev.pause());
  if (!name) return;
  let a = tracks[name];
  if (!a) { a = tracks[name] = new Audio(`assets/musica-${name}.mp3`); a.loop = true; a.volume = 0; }
  a.muted = !musicOn; a.currentTime = 0;
  a.play().then(() => fadeTo(a, MUSIC_VOL * mix.music)).catch(() => {});
}
function fadeTo(a, to, done) {
  const from = a.volume, t0 = performance.now();
  const step = () => { const k = Math.min(1, (performance.now() - t0) / 900); a.volume = from + (to - from) * k; if (k < 1) requestAnimationFrame(step); else if (done) done(); };
  step();
}

// ---------- bloques de síntesis ----------
function noise(sec) {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function impulse(sec, decay) {
  const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return b;
}
// salida de una voz: panorámica + volumen, al bus seco y (opcional) a la reverb
function out(pan = 0, vol = 1, rev = 0.3) {
  let p;
  if (hrtf && curDir) {
    // dirección del sonido respecto a la cámara (x derecha, y arriba, z hacia atrás): el navegador la convierte en binaural
    p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.refDistance = 1; p.maxDistance = 10000; p.rolloffFactor = 0;
    p.positionX.value = curDir[0]; p.positionY.value = curDir[1]; p.positionZ.value = curDir[2];
  } else { p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); }
  const g = ctx.createGain(); g.gain.value = vol;
  p.connect(g); g.connect(bus);
  if (rev > 0) { const s = ctx.createGain(); s.gain.value = rev; g.connect(s); s.connect(revSend); }
  return p;
}
function osc(dest, type, f0, t, dur, { vol = 0.2, to = null, attack = 0.005, detune = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.detune.value = detune;
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
// un solo búfer de ruido de 4 s compartido: cada sonido lee un trozo al azar. Antes se generaba ruido nuevo
// (miles de Math.random) en cada disparo y explosión, y con 8 jugadores disparando eso daba tirones.
let NOISE = null;
const NOISE_SEC = 4;
function hiss(dest, t, dur, { vol = 0.3, type = 'lowpass', from = 800, to = 800, q = 1, attack = 0.002 } = {}) {
  if (!NOISE) NOISE = noise(NOISE_SEC);
  const s = ctx.createBufferSource(); s.buffer = NOISE;
  const len = Math.min(dur + 0.1, NOISE_SEC), off = Math.random() * (NOISE_SEC - len);
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t, off, len); s.stop(t + len);
}
// metal: parciales inarmónicos que se apagan (clank, golpe metálico)
function metal(dest, t, base, dur, vol) {
  for (const [r, a] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.93, 0.2]]) osc(dest, 'sine', base * r, t, dur * (1.2 - r * 0.08), { vol: vol * a, attack: 0.002 });
}

// vol 0..1 (por distancia), pan -1..1 (izquierda/derecha)
// dir (opcional): [x, y, z] unitario respecto a la cámara, para el audio 3D
export function play(name, vol = 1, pan = 0, dir = null) {
  if (!ctx || vol < 0.02) return;
  curDir = dir;
  const t = ctx.currentTime;
  switch (name) {
    case 'blaster': { // láser suave: «pew» grave y redondo, sin zumbido de sierra; cada disparo varía un poco el tono
      const o = out(pan, vol, 0.08), d = (Math.random() - 0.5) * 80;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.5; lp.connect(o);
      osc(lp, 'triangle', 760, t, 0.1, { vol: 0.13, to: 230, detune: d });
      osc(lp, 'sine', 1150, t, 0.05, { vol: 0.04, to: 520, detune: d });
      osc(o, 'sine', 150, t, 0.07, { vol: 0.09, to: 62 });                       // golpe sordo
      hiss(o, t, 0.025, { vol: 0.035, type: 'bandpass', from: 2600, to: 1800, q: 1.2 });
      break;
    }
    case 'sniper': { // francotirador: chasquido seco y potente con cola larga
      const o = out(pan, vol, 0.35), d = (Math.random() - 0.5) * 40;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.connect(o);
      osc(lp, 'triangle', 980, t, 0.18, { vol: 0.12, to: 120, detune: d });
      osc(o, 'sine', 120, t, 0.22, { vol: 0.16, to: 40 });
      hiss(o, t, 0.06, { vol: 0.1, type: 'bandpass', from: 3500, to: 900, q: 0.8 });
      break;
    }
    case 'shotgun': { // escopeta: golpe grave y ráfaga de ruido corta
      const o = out(pan, vol, 0.2);
      osc(o, 'sine', 110, t, 0.16, { vol: 0.2, to: 45 });
      hiss(o, t, 0.14, { vol: 0.16, type: 'lowpass', from: 2400, to: 500 });
      osc(o, 'triangle', 420, t, 0.07, { vol: 0.06, to: 160 });
      break;
    }
    // armas alienígenas
    case 'singularity': {   // soplido grave que se hunde
      const o = out(pan, vol, 0.4);
      osc(o, 'sine', 210, t, 0.5, { vol: 0.2, to: 38 }); osc(o, 'triangle', 320, t, 0.3, { vol: 0.05, to: 70 });
      hiss(o, t, 0.35, { vol: 0.08, type: 'bandpass', from: 300, to: 1400, q: 2, attack: 0.08 });
      break;
    }
    case 'hole': {   // el agujero abierto: zumbido que sube hasta reventar
      const o = out(pan, vol, 0.4);
      osc(o, 'sine', 46, t, 1.6, { vol: 0.22, to: 120, attack: 0.15 }); osc(o, 'sawtooth', 60, t, 1.6, { vol: 0.03, to: 260, attack: 0.5 });
      hiss(o, t, 1.6, { vol: 0.09, type: 'bandpass', from: 250, to: 2200, q: 3, attack: 0.4 });
      break;
    }
    case 'medusa': {   // tres burbujas húmedas
      const o = out(pan, vol, 0.2);
      for (let i = 0; i < 3; i++) osc(o, 'sine', 300 + i * 110, t + i * 0.045, 0.11, { vol: 0.12, to: 760 + i * 160 });
      hiss(o, t, 0.06, { vol: 0.04, type: 'lowpass', from: 900, to: 300 });
      break;
    }
    case 'prism': {   // cristal tañido
      const o = out(pan, vol, 0.3), d = (Math.random() - 0.5) * 60;
      osc(o, 'triangle', 1560, t, 0.16, { vol: 0.07, to: 1180, detune: d }); osc(o, 'sine', 2340, t, 0.22, { vol: 0.04, detune: d }); osc(o, 'sine', 190, t, 0.07, { vol: 0.09, to: 80 });
      break;
    }
    case 'clink': { const o = out(pan, vol, 0.3); osc(o, 'sine', 2600 + Math.random() * 500, t, 0.14, { vol: 0.07 }); osc(o, 'triangle', 1700, t, 0.06, { vol: 0.05 }); break; }
    case 'eel': {   // chisporroteo eléctrico
      const o = out(pan, vol, 0.1);
      hiss(o, t, 0.1, { vol: 0.12, type: 'highpass', from: 2600 + Math.random() * 1800, to: 1500 }); osc(o, 'sawtooth', 95 + Math.random() * 40, t, 0.1, { vol: 0.045, to: 70 });
      break;
    }
    case 'flyby': { // bala enemiga que pasa cerca: silbido que barre
      const o = out(pan, vol, 0.05);
      hiss(o, t, 0.28, { vol: 0.32, type: 'bandpass', from: 2600, to: 900, q: 6, attack: 0.06 });
      osc(o, 'sine', 900, t, 0.25, { vol: 0.05, to: 420, attack: 0.05 });
      break;
    }
    case 'hitmark': { const o = out(0, 1, 0); metal(o, t, 1900, 0.09, 0.06); break; }
    case 'headshot': { // ding brillante + campanita
      const o = out(0, 1, 0.25);
      metal(o, t, 2300, 0.25, 0.09); osc(o, 'sine', 3520, t + 0.05, 0.3, { vol: 0.08 });
      break;
    }
    case 'hurt': { const o = out(pan, 1, 0.05); osc(o, 'sine', 120, t, 0.18, { vol: 0.35, to: 55 }); hiss(o, t, 0.12, { vol: 0.25, from: 1800, to: 300 }); break; }
    case 'charge': { // lanzar la granada: golpe + silbido que sube
      const o = out(pan, vol, 0.2);
      osc(o, 'sine', 200, t, 0.18, { vol: 0.3, to: 70 }); metal(o, t, 520, 0.12, 0.06);
      hiss(o, t + 0.02, 0.35, { vol: 0.2, type: 'bandpass', from: 500, to: 2600, q: 2, attack: 0.05 });
      break;
    }
    case 'stick': { const o = out(pan, vol, 0.25); metal(o, t, 640, 0.35, 0.14); osc(o, 'square', 1760, t + 0.06, 0.06, { vol: 0.05 }); break; }
    case 'beep': { const o = out(pan, vol, 0.1); osc(o, 'square', 1760, t, 0.05, { vol: 0.06 }); osc(o, 'sine', 3520, t, 0.05, { vol: 0.03 }); break; }
    case 'boom': { // explosión: grave que cae + estruendo + crujido inicial + chisporroteo de restos + mucha reverb
      const o = out(pan, vol, 0.6);
      osc(o, 'sine', 70, t, 1.3, { vol: 0.7, to: 26, attack: 0.004 });
      osc(o, 'triangle', 140, t, 0.5, { vol: 0.25, to: 45 });
      hiss(o, t, 1.6, { vol: 0.75, from: 2600, to: 70 });
      hiss(o, t, 0.09, { vol: 0.5, type: 'highpass', from: 4000, to: 1500 });
      for (let i = 0; i < 14; i++) hiss(o, t + 0.08 + Math.random() * 0.8, 0.03, { vol: 0.08 + Math.random() * 0.1, type: 'bandpass', from: 2000 + Math.random() * 3000, to: 1500, q: 3 });
      break;
    }
    case 'kill': { const o = out(0, 1, 0.3); osc(o, 'sine', 90, t, 0.25, { vol: 0.3, to: 50 }); [784, 1175, 1568].forEach((f, i) => osc(o, 'triangle', f, t + i * 0.06, 0.22, { vol: 0.13 })); break; }
    case 'streak': { const o = out(0, 1, 0.35); [523, 659, 784, 1047, 1319].forEach((f, i) => { osc(o, 'sawtooth', f, t + i * 0.06, 0.28, { vol: 0.05 }); osc(o, 'triangle', f * 2, t + i * 0.06, 0.2, { vol: 0.05 }); }); break; }
    case 'die': { const o = out(0, 1, 0.4); osc(o, 'triangle', 620, t, 0.9, { vol: 0.16, to: 80 }); hiss(o, t, 0.8, { vol: 0.2, from: 1500, to: 120 }); break; }
    case 'spawn': { // reaparición: barrido ascendente + brillo
      const o = out(0, 1, 0.5);
      hiss(o, t, 0.6, { vol: 0.18, type: 'bandpass', from: 300, to: 3200, q: 2, attack: 0.15 });
      [523, 784, 1047, 1568].forEach((f, i) => osc(o, 'sine', f, t + 0.15 + i * 0.05, 0.5, { vol: 0.06 }));
      break;
    }
    case 'grab': { const o = out(0, 1, 0.15); metal(o, t, 330, 0.25, 0.12); osc(o, 'sine', 90, t, 0.12, { vol: 0.25, to: 50 }); break; }
    case 'push': { const o = out(0, vol, 0.2); hiss(o, t, 0.45, { vol: 0.35, type: 'bandpass', from: 350, to: 2000, q: 1.2, attack: 0.02 }); osc(o, 'sine', 70, t, 0.3, { vol: 0.25, to: 110 }); break; }
    case 'reload': { // dos clics mecánicos con cuerpo metálico
      const o = out(0, 1, 0.05);
      for (const dt of [0, 0.32]) { hiss(o, t + dt, 0.035, { vol: 0.2, type: 'bandpass', from: 2500, to: 1800, q: 4 }); metal(o, t + dt, 420, 0.08, 0.04); }
      break;
    }
    case 'empty': { const o = out(0, 1, 0); hiss(o, t, 0.03, { vol: 0.12, type: 'bandpass', from: 1500, to: 1200, q: 5 }); break; }
    case 'bump': { const o = out(pan, vol, 0.1); osc(o, 'sine', 95, t, 0.18, { vol: 0.35, to: 45 }); hiss(o, t, 0.15, { vol: 0.25, from: 600, to: 90 }); break; }
    case 'win': { const o = out(0, 1, 0.45); [[523, 659, 784], [587, 740, 880], [659, 831, 988, 1319]].forEach((ch, i) => ch.forEach(f => osc(o, 'triangle', f, t + i * 0.22, 0.6, { vol: 0.07 }))); break; }
    case 'meteor': { const o = out(pan, vol, 0.6); hiss(o, t, 1.4, { vol: 0.12, type: 'bandpass', from: 900, to: 250, q: 1.5, attack: 0.3 }); break; }
  }
}
