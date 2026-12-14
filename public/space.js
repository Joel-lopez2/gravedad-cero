// Paisaje espacial: cielo con nebulosas y franja galáctica, estrellas que titilan, sol, planetas y meteoritos.
// Todo procedural (ruido en la tarjeta gráfica): sin texturas ni costuras.
import * as THREE from 'three';

const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;} vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);} vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){ const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx); vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy); vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i); vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx; vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y); vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0)); vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3))); p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3))); }
float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*snoise(p); p*=2.03; a*=0.5; } return s; }
`;

export function buildSpace(game, sunDir) {
  const group = new THREE.Group(); group.name = 'espacio';
  const R = 2500;

  // ---- cielo: degradado + nebulosas + franja galáctica ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: sunDir.clone() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: NOISE + `
      uniform vec3 uSun; varying vec3 vD;
      void main(){
        vec3 d = normalize(vD);
        vec3 col = mix(vec3(0.010, 0.016, 0.055), vec3(0.035, 0.060, 0.170), smoothstep(-0.7, 0.8, d.y));
        // franja galáctica inclinada
        vec3 bandN = normalize(vec3(0.35, 0.9, -0.25));
        float band = exp(-pow(dot(d, bandN) * 3.2, 2.0));
        float dust = fbm(d * 3.0 + 4.0);
        col += vec3(0.42, 0.36, 0.75) * band * (0.35 + 0.65 * smoothstep(-0.3, 0.6, dust)) * 0.55;
        col -= vec3(0.05, 0.05, 0.08) * band * smoothstep(0.2, 0.7, fbm(d * 9.0)) ;   // franjas de polvo oscuro
        // nebulosas
        float n1 = fbm(d * 1.6 + vec3(1.7, 0.0, 3.1));
        float n2 = fbm(d * 2.8 + vec3(-2.0, 5.0, 0.5));
        col += vec3(0.55, 0.16, 0.62) * pow(max(n1, 0.0), 2.2) * 0.9;
        col += vec3(0.08, 0.48, 0.62) * pow(max(n2, 0.0), 2.6) * 0.8;
        col += vec3(0.9, 0.35, 0.45) * pow(max(fbm(d * 5.0 + 9.0), 0.0), 4.0) * 0.6 * smoothstep(0.0, 0.5, n1);
        // halo cálido alrededor del sol
        float s = max(dot(d, normalize(uSun)), 0.0);
        col += vec3(1.0, 0.75, 0.45) * (pow(s, 24.0) * 0.6 + pow(s, 6.0) * 0.12);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  // el ruido de las nebulosas es caro: se pinta UNA vez en una textura de cubo y luego solo se lee
  const bake = new THREE.Scene(); bake.add(sky);
  const rt = new THREE.WebGLCubeRenderTarget(1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(1, R * 2, rt);
  cubeCam.update(game.renderer, bake);
  sky.geometry.dispose(); sky.material.dispose();
  const skyCheap = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uCube: { value: rt.texture } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform samplerCube uCube; varying vec3 vD; void main(){ gl_FragColor = textureCube(uCube, vec3(-vD.x, vD.y, vD.z)); }',
  }));
  skyCheap.renderOrder = -10;
  group.add(skyCheap);

  // ---- estrellas que titilan ----
  const N = 7000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), siz = new Float32Array(N), ph = new Float32Array(N);
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, q = Math.sqrt(1 - u * u);
    pos.set([q * Math.cos(t) * R * 0.95, u * R * 0.95, q * Math.sin(t) * R * 0.95], i * 3);
    const tone = Math.random();
    c.set(tone < 0.6 ? '#ffffff' : tone < 0.82 ? '#bcd6ff' : tone < 0.95 ? '#ffe2b8' : '#ffb3c8');
    col.set([c.r, c.g, c.b], i * 3);
    siz[i] = Math.random() < 0.97 ? 1 + Math.random() * 1.8 : 3 + Math.random() * 2.5;
    ph[i] = Math.random() * 6.28;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  sg.setAttribute('size', new THREE.BufferAttribute(siz, 1)); sg.setAttribute('phase', new THREE.BufferAttribute(ph, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uPx: { value: Math.min(devicePixelRatio, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute float size; attribute float phase; attribute vec3 color; uniform float uT; uniform float uPx; varying vec3 vC; varying float vA;
      void main(){ vC = color; vA = 0.65 + 0.35 * sin(uT * (1.5 + phase) + phase * 7.0);
        gl_PointSize = size * uPx * (0.85 + 0.25 * vA); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 p = gl_PointCoord - 0.5; float d = length(p);
      float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC * 1.6, a * vA); }`,
  });
  const stars = new THREE.Points(sg, starMat); stars.renderOrder = -9; stars.frustumCulled = false;
  group.add(stars);

  // ---- sol con resplandor (misma dirección que la luz del juego) ----
  const glowTex = radial(['rgba(255,255,255,1)', 'rgba(255,240,210,.55)', 'rgba(255,190,120,.12)', 'rgba(255,170,90,0)']);
  const sunSpot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff1d6', blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  sunSpot.scale.setScalar(520); sunSpot.position.copy(sunDir).multiplyScalar(R * 0.9); sunSpot.renderOrder = -8;
  const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color('#ffffff').multiplyScalar(2.5), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  sunCore.scale.setScalar(130); sunCore.position.copy(sunSpot.position); sunCore.renderOrder = -7;
  group.add(sunSpot, sunCore);

  game.scene.add(group);

  // ---- meteoritos fugaces ----
  const meteors = [];
  let nextMeteor = 2;
  const headTex = radial(['rgba(255,255,255,1)', 'rgba(200,235,255,.6)', 'rgba(140,200,255,0)']);
  function spawnMeteor(cam) {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const start = fwd.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5)).normalize().multiplyScalar(900 + Math.random() * 500).add(cam.position);
    const dir = new THREE.Vector3(Math.random() - 0.5, -0.25 - Math.random() * 0.4, Math.random() - 0.5).normalize();
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: headTex, color: new THREE.Color('#dff3ff').multiplyScalar(2), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    head.scale.setScalar(14); head.position.copy(start);
    const tailGeo = new THREE.BufferGeometry();
    tailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    tailGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 0.2, 0.45, 0.8]), 3));
    const tail = new THREE.Line(tailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    tail.frustumCulled = false;
    game.scene.add(head, tail);
    meteors.push({ head, tail, v: dir.multiplyScalar(420 + Math.random() * 260), t: 0, life: 1.3 + Math.random() * 0.8 });
  }

  return {
    group,
    update(dt, cam, t, lite = false) {
      group.position.copy(cam.position);   // el cielo siempre "infinitamente lejos"
      starMat.uniforms.uT.value = t;
      nextMeteor -= dt;
      if (nextMeteor <= 0 && lite) nextMeteor = 3;   // calidad mínima: sin meteoritos
      if (nextMeteor <= 0) { spawnMeteor(cam); nextMeteor = 2.5 + Math.random() * 4; }
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i]; m.t += dt;
        m.head.position.addScaledVector(m.v, dt);
        const k = m.t / m.life, fade = Math.sin(Math.PI * Math.min(1, k));
        m.head.material.opacity = fade;
        const tailEnd = m.head.position.clone().addScaledVector(m.v, -0.28);
        const p = m.tail.geometry.attributes.position; p.setXYZ(0, m.head.position.x, m.head.position.y, m.head.position.z); p.setXYZ(1, tailEnd.x, tailEnd.y, tailEnd.z); p.needsUpdate = true;
        m.tail.material.opacity = fade;
        if (k >= 1) { game.scene.remove(m.head, m.tail); m.head.material.dispose(); m.tail.geometry.dispose(); m.tail.material.dispose(); meteors.splice(i, 1); }
      }
    },
  };
}

// planeta rocoso/helado con continentes, cráteres y atmósfera fina
export function rockyPlanet(radius, palette, sunDir, atmoColor = '#9fd8ff') {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    fog: false, uniforms: { uSun: { value: sunDir.clone() }, uA: { value: new THREE.Color(palette[0]) }, uB: { value: new THREE.Color(palette[1]) }, uC: { value: new THREE.Color(palette[2]) } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: NOISE + `
      uniform vec3 uSun; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; varying vec3 vN; varying vec3 vP;
      void main(){
        float h = fbm(vP * 3.0);
        float crat = smoothstep(0.55, 0.62, abs(snoise(vP * 9.0))) * 0.25;
        vec3 col = mix(uA, uB, smoothstep(-0.2, 0.3, h));
        col = mix(col, uC, smoothstep(0.45, 0.8, h + abs(vP.y) * 0.5));   // casquetes y cumbres
        col *= 1.0 - crat;
        float l = max(dot(normalize(vN), normalize(uSun)), 0.0);
        col *= 0.06 + 1.0 * smoothstep(0.0, 0.9, l);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), mat));
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.06, 64, 48), new THREE.ShaderMaterial({
    fog: false, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { uC: { value: new THREE.Color(atmoColor) }, uSun: { value: sunDir.clone() } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform vec3 uC; uniform vec3 uSun; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); float l = 0.25 + 0.75 * max(dot(-vN, normalize(uSun)), 0.0); gl_FragColor = vec4(uC * f * l * 1.5, f); }',
  }));
  g.add(atmo);
  return g;
}

function radial(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach((s, i) => r.addColorStop(i / (stops.length - 1), s));
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
