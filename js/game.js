import * as THREE from '../vendor/three.module.min.js';
import { createWorld, RING_EDGES, FLOOR_Y, SEA_Y } from './world.js';
import { createPenguin, posePenguin } from './penguin.js';
import { Fireworks } from './fx.js';
import { PartyAudio } from './audio.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const ROUND = 50;
const PEN_R = 0.6;
const ACCEL = 18.5;
const DASH_SPEED = 8.8;
const MEGA_SPEED = 12.2;
const CRACK_WARN = 1.7;
const SINK_DUR = 1.6;
const SCHEDULE = [
  { ring: 4, start: 6, gap: 0.55 },
  { ring: 3, start: 15.5, gap: 0.65 },
  { ring: 2, start: 25, gap: 0.75 },
  { ring: 1, start: 34.5, gap: 0.9 },
];
const POPPER_TIMES = [8, 19, 29];
const TAU = Math.PI * 2;

const LOOKS = [
  { name: 'YOU', scarf: 0xff3b5c, hatA: '#ffd257', hatB: '#ff3b5c', pom: 0xffffff, ring: 0xffd257 },
  { name: 'PEBBLE', scarf: 0x22d3c5, hatA: '#22d3c5', hatB: '#ffffff', pom: 0xff6fae, ring: 0x22d3c5, style: 'aggro' },
  { name: 'ZIGGY', scarf: 0x9b6bff, hatA: '#9b6bff', hatB: '#ffe066', pom: 0x6ff0ff, ring: 0x9b6bff, style: 'careful' },
  { name: 'MO', scarf: 0xff8a2a, hatA: '#ff8a2a', hatB: '#6ff0ff', pom: 0xffe066, ring: 0xff8a2a, style: 'chaos' },
];
const STYLES = {
  aggro: { dashRange: 3.1, alignMin: 0.22, aimErr: 0.36, reckless: 0.14, playerBias: 0.42, evade: 0.22, think: 0.2 },
  careful: { dashRange: 2.5, alignMin: 0.45, aimErr: 0.22, reckless: 0.0, playerBias: 0.15, evade: 0.5, think: 0.24 },
  chaos: { dashRange: 3.4, alignMin: -0.25, aimErr: 0.55, reckless: 0.32, playerBias: 0.25, evade: 0.3, think: 0.18 },
  hero: { dashRange: 2.8, alignMin: 0.42, aimErr: 0.10, reckless: 0.0, playerBias: 0.0, evade: 0.85, think: 0.12 },
};
const START = [[0, 3.0], [-3.0, 0], [0, -3.0], [3.0, 0]];

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const canvas = $('stage');
const timerEl = $('timer');
const timerPill = $('timerPill');
const badgesEl = $('badges');
const toastEl = $('toast');
const bigEl = $('bigCount');
const startHint = $('startHint');
const joyBase = $('joyBase');
const joyKnob = $('joyKnob');
const btnSlide = $('btnSlide');
const slideFill = $('slideFill');
const slideLbl = $('slideLbl');
const youTag = $('youTag');
const popLayer = $('popLayer');
const resultEl = $('result');
const btnSound = $('btnSound');
const btnRestart = $('btnRestart');
const btnReplay = $('btnReplay');

function penguinFaceSVG(look) {
  const c = '#' + new THREE.Color(look.scarf).getHexString();
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M18 22 L30 4 L36 20 Z" fill="${look.hatA}" stroke="#1d1240" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="30" cy="5" r="4" fill="#fff" stroke="#1d1240" stroke-width="2"/>
    <ellipse cx="32" cy="38" rx="22" ry="21" fill="#252c4a" stroke="#1d1240" stroke-width="3"/>
    <ellipse cx="32" cy="40" rx="15" ry="13" fill="#fffcf4"/>
    <circle cx="25" cy="36" r="3.6" fill="#0d0b1a"/><circle cx="39" cy="36" r="3.6" fill="#0d0b1a"/>
    <circle cx="24" cy="35" r="1.2" fill="#fff"/><circle cx="38" cy="35" r="1.2" fill="#fff"/>
    <path d="M28 42 L36 42 L32 47 Z" fill="#ffa12b" stroke="#1d1240" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M12 54 Q32 64 52 54 L50 60 Q32 66 14 60 Z" fill="${c}" stroke="#1d1240" stroke-width="2.5"/>
  </svg>`;
}
const badges = LOOKS.map((look, i) => {
  const b = document.createElement('div');
  b.className = 'badge' + (i === 0 ? ' you' : '');
  b.style.setProperty('--c', '#' + new THREE.Color(look.scarf).getHexString());
  b.innerHTML = `<div class="face">${penguinFaceSVG(look)}<span class="x">✕</span></div><span class="nm">${look.name}</span>`;
  badgesEl.appendChild(b);
  return b;
});
const pops = [];
for (let i = 0; i < 6; i++) {
  const d = document.createElement('div');
  d.className = 'pop';
  popLayer.appendChild(d);
  pops.push(d);
}
let popCursor = 0;

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 400);
const world = createWorld(scene);
const fx = new Fireworks(scene, camera, world.glowTex);
const audio = new PartyAudio();

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.fov = camera.aspect < 0.7 ? 58 : 50;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const scale = (h * DPR) / (2 * tanH);
  fx.setScale(scale);
  world.starMat.uniforms.uScale.value = scale;
  world.flakeMat.uniforms.uScale.value = scale;
}
resize();
window.addEventListener('resize', resize);

// ---------------------------------------------------------------------------
// Penguins
// ---------------------------------------------------------------------------
const ringGeo = new THREE.PlaneGeometry(2.4, 2.4);
ringGeo.rotateX(-Math.PI / 2);
function ringMaterial(color, you) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uC: { value: new THREE.Color(color) }, uP: { value: 1 }, uYou: { value: you ? 1 : 0 }, uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uC; uniform float uP; uniform float uYou; uniform float uT;
      void main(){ vec2 p = (vUv - 0.5) * 2.0; float r = length(p);
        float a = atan(p.x, -p.y) / 6.28318 + 0.5;
        float band = smoothstep(0.52, 0.56, r) * smoothstep(0.76, 0.72, r);
        float fill = step(a, uP);
        float alpha = band * (0.3 + 0.6 * fill);
        vec3 col = uC * (0.55 + 0.75 * fill);
        float fy = p.y; float fx = abs(p.x);
        float tri = step(0.8, fy) * step(fy, 0.99) * step(fx, (0.99 - fy) * 1.1);
        alpha = max(alpha, tri * uYou * (0.7 + 0.3 * fill));
        float soft = smoothstep(0.55, 0.0, r) * 0.22;
        gl_FragColor = vec4(mix(vec3(0.0), col, max(band, tri*uYou)), max(alpha, soft)); }`,
  });
}

const arrowMat = new THREE.MeshStandardMaterial({ color: 0xffd257, emissive: 0xffb020, emissiveIntensity: 0.8, roughness: 0.3 });
const penguins = LOOKS.map((look, i) => {
  const pg = createPenguin(look);
  scene.add(pg.root);
  const ring = new THREE.Mesh(ringGeo, ringMaterial(look.ring, i === 0));
  ring.position.y = 0.02;
  ring.renderOrder = 2;
  pg.root.add(ring);
  let arrow = null;
  if (i === 0) {
    arrow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4), arrowMat);
    arrow.rotation.x = Math.PI;
    arrow.position.y = 1.95;
    pg.root.add(arrow);
  }
  const popIcon = new THREE.Group();
  const pc = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 12), new THREE.MeshStandardMaterial({ color: 0xff6fae, emissive: 0xff3e8e, emissiveIntensity: 0.6 }));
  pc.rotation.z = Math.PI;
  popIcon.add(pc);
  const pcg = new THREE.Sprite(new THREE.SpriteMaterial({ map: world.glowTex, color: 0xff8fd1, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
  pcg.scale.set(1.1, 1.1, 1);
  popIcon.add(pcg);
  popIcon.position.y = i === 0 ? 2.35 : 1.95;
  popIcon.visible = false;
  pg.root.add(popIcon);
  return {
    i, look, pg, ring, arrow, popIcon, isPlayer: i === 0,
    x: 0, z: 0, y: FLOOR_Y, vx: 0, vz: 0, vy: 0, face: 0, faceT: 0,
    state: 'alive', slide: 0, cd: 0, stun: 0, mega: false, megaDash: false,
    ix: 0, iz: 0, lastHitBy: -1, lastHitT: -99, celebrate: false, seed: i * 2.1,
    rank: 0, bonks: 0, kos: 0, puffT: 0, waterT: 0,
    ai: { next: 0, target: null, evadeT: 0, ex: 0, ez: 0, cfg: STYLES[look.style] || null },
  };
});
const player = penguins[0];

// ---------------------------------------------------------------------------
// Popper power-up
// ---------------------------------------------------------------------------
const popper = { active: false, x: 0, z: 0, chunk: null, group: new THREE.Group(), t: 0 };
{
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ff6fae'; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#ffd257';
  for (let i = -64; i < 128; i += 20) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 9, 0); ctx.lineTo(i + 73, 64); ctx.lineTo(i + 64, 64); ctx.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 18), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0x401030, emissiveIntensity: 0.5 }));
  cone.rotation.z = Math.PI;
  cone.position.y = 0.75;
  cone.castShadow = true;
  popper.group.add(cone);
  const cols = [0xffd257, 0x6ff0ff, 0xff6fae, 0xb9ff8f];
  for (let k = 0; k < 7; k++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.02), new THREE.MeshStandardMaterial({ color: cols[k % 4], emissive: cols[k % 4], emissiveIntensity: 0.6 }));
    const a = (k / 7) * TAU;
    b.position.set(Math.cos(a) * 0.18, 1.12 + (k % 3) * 0.06, Math.sin(a) * 0.18);
    b.rotation.set(k, k * 2, k * 0.5);
    popper.group.add(b);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 2.6, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xff9fd6, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.position.y = 1.3;
  popper.group.add(beam);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: world.glowTex, color: 0xff8fd1, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.y = 0.8;
  glow.scale.set(1.8, 1.8, 1);
  popper.group.add(glow);
  popper.group.visible = false;
  scene.add(popper.group);
}

// splash rings on water
const splashRings = [];
for (let i = 0; i < 8; i++) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 40), new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  scene.add(m);
  splashRings.push({ m, t: 9 });
}
let splashCursor = 0;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let phase = 'ready';
let roundT = 0;
let phaseT = 0;
let elapsed = 0;
let floeR = RING_EDGES[RING_EDGES.length - 1];
let popperIdx = 0;
let shake = 0;
let hitStop = 0;
let fwTimer = 1.5;
let lastBig = -1;
let finaleKind = '';
let winElapsed = 0;
let resultShown = false;
let toastT = 0;
let youTagTimer = 0;
const flashCol = new THREE.Color(0, 0, 0);
const camPos = new THREE.Vector3(0, 18, 18);
const camLook = new THREE.Vector3(0, 0, 0);
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const clock = new THREE.Clock();
let autoActive = new URLSearchParams(location.search).has('autoplay');

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function reset() {
  roundT = 0; phaseT = 0; popperIdx = 0; shake = 0; hitStop = 0; fwTimer = 1.2; lastBig = -1; resultShown = false; toastT = 0; youTagTimer = 0;
  finaleKind = '';
  world.chunks.forEach((c) => {
    c.state = 'solid'; c.crackAt = Infinity; c.sinkAt = Infinity; c.crack2 = false;
    c.group.visible = true;
    c.group.position.set(c.cx, 0, c.cz);
    c.group.rotation.set(0, 0, 0);
    c.ice.material = world.iceMat;
    if (c.ring > 0 && c.snow) c.snow.material = world.snowMat;
    c.mat = null;
  });
  for (const s of SCHEDULE) {
    const order = shuffle(world.byRing[s.ring].slice());
    order.forEach((c, k) => { c.crackAt = s.start + k * s.gap; c.sinkAt = c.crackAt + CRACK_WARN; });
  }
  penguins.forEach((p, i) => {
    p.x = START[i][0]; p.z = START[i][1]; p.y = FLOOR_Y; p.vx = p.vz = p.vy = 0;
    p.face = p.faceT = Math.atan2(-p.x, -p.z);
    p.state = 'alive'; p.slide = 0; p.cd = 0; p.stun = 0; p.mega = false; p.megaDash = false;
    p.squash = 0; p.flash = 0;
    p.ix = p.iz = 0; p.lastHitBy = -1; p.lastHitT = -99; p.celebrate = false; p.rank = 0; p.bonks = 0; p.kos = 0; p.waterT = 0;
    p.ai.next = 0.45 + i * 0.14; p.ai.target = null; p.ai.evadeT = 0;
    p.pg.root.visible = true;
    p.popIcon.visible = false;
    p.pg.root.rotation.set(0, p.face, 0);
    badges[i].classList.remove('out');
  });
  popper.active = false;
  popper.group.visible = false;
  splashRings.forEach((s) => { s.t = 9; s.m.visible = false; });
  fx.clear();
  joyEnd();
  btnSlide.classList.remove('show', 'cooling', 'mega');
  slideLbl.textContent = 'SLIDE!';
  timerEl.textContent = fmtTime(ROUND);
  timerPill.classList.remove('hot');
  bigEl.className = 'big-count';
  toastEl.classList.remove('show');
  resultEl.classList.remove('show');
  youTag.classList.remove('hide');
}

function fmtTime(s) {
  const v = Math.max(0, Math.ceil(s));
  return `0:${String(v).padStart(2, '0')}`;
}

function showBig(text, cls = '') {
  bigEl.textContent = text;
  bigEl.className = 'big-count';
  void bigEl.offsetWidth;
  bigEl.className = 'big-count show ' + cls;
}

function toast(text, color = '#ffd257') {
  toastEl.textContent = text;
  toastEl.style.setProperty('--c', color);
  toastEl.classList.remove('show');
  void toastEl.offsetWidth;
  toastEl.classList.add('show');
  toastT = 1.5;
}

function projectToScreen(v) {
  tmpV2.copy(v).project(camera);
  return { x: (tmpV2.x * 0.5 + 0.5) * window.innerWidth, y: (-tmpV2.y * 0.5 + 0.5) * window.innerHeight, behind: tmpV2.z > 1 };
}

function popText(text, worldPos, color) {
  const d = pops[popCursor];
  popCursor = (popCursor + 1) % pops.length;
  const s = projectToScreen(worldPos);
  const jx = (Math.random() - 0.5) * 44;
  const jy = (Math.random() - 0.5) * 26 - 10;
  d.textContent = text;
  d.style.left = `${s.x + jx}px`;
  d.style.top = `${s.y + jy}px`;
  d.style.setProperty('--c', color);
  d.classList.remove('show');
  void d.offsetWidth;
  d.classList.add('show');
}

// ---------------------------------------------------------------------------
// Flow (Instant Play — Zero Input Lock!)
// ---------------------------------------------------------------------------
function beginPlayNow() {
  audio.ensure();
  reset();
  phase = 'playing';
  phaseT = 0;
  youTagTimer = 3.2;
  startHint.classList.add('hidden');
  btnSlide.classList.add('show');
  showBig('GO!', 'go');
  audio.go();
  audio.startMusic();
}

function startFinale(kind) {
  if (phase === 'finale' || phase === 'result') return;
  phase = 'finale';
  phaseT = 0;
  finaleKind = kind;
  winElapsed = kind === 'midnight' ? ROUND : Math.max(1, Math.round(roundT));
  timerEl.textContent = '0:00';
  audio.stopMusic();
  audio.fanfare();
  showBig('HAPPY NEW YEAR!', 'ny');
  joyEnd();
  btnSlide.classList.remove('show');
  const alive = penguins.filter((p) => p.state === 'alive');
  alive.forEach((p) => { p.celebrate = true; p.rank = 1; });
  // "2027" written by fireworks launched from every boat
  const center = new THREE.Vector3(0, 9.6, -16);
  const W = 12.5;
  const pal = [0xffd257, 0xffffff, 0xff8fd1, 0x6ff0ff, 0xb48cff, 0xffb347];
  textPoints.forEach(([x, y], k) => {
    const b = world.boats[k % world.boats.length];
    const from = tmpV.copy(b.position).add(new THREE.Vector3(0, 1.2, 0));
    const to = new THREE.Vector3(center.x + x * W, center.y + y * W, center.z);
    fx.homing(from, to, pal[k % pal.length], 0.2, 1.3 + Math.random() * 0.4, 3.3 - Math.random() * 0.3);
  });
  for (let k = 0; k < 9; k++) {
    setTimeout(() => {
      if (phase !== 'finale' && phase !== 'result') return;
      const p = new THREE.Vector3((Math.random() - 0.5) * 18, 6 + Math.random() * 8, -12 - Math.random() * 10);
      const types = ['chrys', 'peony', 'ring', 'palm', 'willow', 'heart', 'mega'];
      fx.burst(types[k % types.length], p, [pal[k % 6], pal[(k + 2) % 6], 0xffffff], 1.7);
      audio.boom(0, 0.8);
      flashCol.setHex(pal[k % 6]).multiplyScalar(0.5);
    }, 1400 + k * 380);
  }
}

function showResult() {
  resultShown = true;
  phase = 'result';
  bigEl.className = 'big-count';
  const won = player.state === 'alive';
  const others = penguins.filter((p) => !p.isPlayer && p.state === 'alive').length;
  const rank = won ? 1 : player.rank;
  const suffix = ['TH', 'ST', 'ND', 'RD', 'TH'][rank] || 'TH';
  let title, sub;
  if (won && others === 0) { title = 'LAST PENGUIN STANDING!'; sub = 'You rang in 2027 as king of the iceberg!'; }
  else if (won) { title = 'YOU MADE IT TO 2027!'; sub = `You shared the iceberg with ${others} ${others === 1 ? 'friend' : 'friends'} at midnight.`; }
  else { title = 'SPLASHED OUT!'; sub = rank === 2 ? 'So close! One more bump and the iceberg was yours.' : 'Brrr! Shake it off and jump back in.'; }
  $('resTitle').textContent = title;
  $('resSub').textContent = sub;
  $('resPlace').textContent = `${rank}${suffix}`;
  $('resPlace').className = 'res-place p' + rank;
  $('resBonks').textContent = String(player.bonks);
  $('resKOs').textContent = String(player.kos);
  $('resTime').textContent = `${Math.floor(won ? winElapsed : player.outAt || 0)}s`;
  resultEl.classList.toggle('lose', !won);
  resultEl.classList.add('show');
}

// ---------------------------------------------------------------------------
// Support / chunks
// ---------------------------------------------------------------------------
function supported(x, z) {
  const c = world.chunkAt(x, z);
  return !!c && (c.state === 'solid' || c.state === 'cracking');
}
function safeAt(x, z) {
  const c = world.chunkAt(x, z);
  return !!c && c.state === 'solid' && c.crackAt - roundT > 1.2;
}

function updateChunks(dt) {
  let maxR = 0;
  for (const c of world.chunks) {
    if (phase === 'playing' && c.state === 'solid' && roundT >= c.crackAt) {
      c.state = 'cracking';
      c.mat = world.iceMat.clone();
      c.ice.material = c.mat;
      if (c.ring > 0 && c.snow) c.snow.material = world.crackSnowMat;
      audio.crack();
    }
    if (c.state === 'cracking') {
      const u = Math.min(1, (roundT - c.crackAt) / CRACK_WARN);
      const pulse = 0.5 + 0.5 * Math.sin(roundT * (10 + u * 26));
      c.mat.emissive.setRGB(0.05 + pulse * 0.9 * u, 0.25 * (1 - u) + pulse * 0.18 * u, 0.5 * (1 - u));
      c.mat.emissiveIntensity = 0.5 + u * 0.6;
      const j = 0.015 + u * 0.05;
      c.group.position.set(c.cx + (Math.random() - 0.5) * j, (Math.random() - 0.5) * j * 0.6, c.cz + (Math.random() - 0.5) * j);
      if (u > 0.55 && !c.crack2) { c.crack2 = true; audio.crack(); }
      if (Math.random() < dt * 6) fx.fountain(tmpV.set(c.cx + (Math.random() - 0.5) * 0.6, FLOOR_Y + 0.05, c.cz + (Math.random() - 0.5) * 0.6), 0xcfefff, 1, 1.2, 1.2);
      if (phase === 'playing' && roundT >= c.sinkAt) {
        c.state = 'sinking';
        c.sinkT = 0;
        c.crack2 = false;
        audio.sink();
        splashAt(c.cx, c.cz, 1.6, 26);
      }
    }
    if (c.state === 'sinking') {
      c.sinkT += dt;
      const u = Math.min(1, c.sinkT / SINK_DUR);
      c.group.position.set(c.cx, -u * u * 1.6, c.cz);
      c.group.setRotationFromAxisAngle(c.tiltAxis, u * 0.7);
      if (u >= 1) { c.state = 'gone'; c.group.visible = false; }
    }
    if (c.state === 'solid' || c.state === 'cracking') maxR = Math.max(maxR, c.r1);
  }
  floeR += (maxR - floeR) * Math.min(1, dt * 3);
  world.seaMat.uniforms.uFloeR.value = floeR;
}

function splashAt(x, z, size = 1, n = 40) {
  const s = splashRings[splashCursor];
  splashCursor = (splashCursor + 1) % splashRings.length;
  s.m.position.set(x, SEA_Y + 0.05, z);
  s.t = 0;
  s.size = size;
  s.m.visible = true;
  const c = fx.c;
  for (let k = 0; k < n; k++) {
    const a = Math.random() * TAU;
    const sp = 0.8 + Math.random() * 1.8 * size;
    c.setHex(k % 3 === 0 ? 0x9fe8ff : 0xffffff);
    fx.sparks.spawn(x + Math.cos(a) * 0.3, SEA_Y + 0.1, z + Math.sin(a) * 0.3, Math.cos(a) * sp, 3 + Math.random() * 3.5, Math.sin(a) * sp, c, 0.12 + Math.random() * 0.08, 0.7 + Math.random() * 0.4, 0.6, 9, 0);
  }
}

// ---------------------------------------------------------------------------
// Penguin physics & actions
// ---------------------------------------------------------------------------
function dash(p, dx, dz) {
  if (p.state !== 'alive' || p.cd > 0 || p.stun > 0 || phase !== 'playing') return false;
  const l = Math.hypot(dx, dz);
  if (l < 1e-4) { dx = Math.sin(p.face); dz = Math.cos(p.face); } else { dx /= l; dz /= l; }
  const mega = p.mega;
  const spd = mega ? MEGA_SPEED : DASH_SPEED;
  p.vx = dx * spd; p.vz = dz * spd;
  p.slide = mega ? 0.48 : 0.38;
  p.cd = p.isPlayer ? 0.85 : 1.75 + Math.random() * 0.6;
  p.faceT = Math.atan2(dx, dz);
  p.face = p.faceT;
  p.megaDash = mega;
  p.mega = false;
  p.popIcon.visible = false;
  audio.dash(mega);
  if (mega) {
    const c = fx.c;
    const cols = [0xffd257, 0xff6fae, 0x6ff0ff, 0xb9ff8f, 0xffffff];
    for (let k = 0; k < 60; k++) {
      c.setHex(cols[k % cols.length]);
      const a = Math.atan2(dx, dz) + Math.PI + (Math.random() - 0.5) * 1.6;
      const s = 2 + Math.random() * 4;
      fx.sparks.spawn(p.x, FLOOR_Y + 0.9, p.z, Math.sin(a) * s, 2 + Math.random() * 3, Math.cos(a) * s, c, 0.1 + Math.random() * 0.06, 1 + Math.random() * 0.6, 1.4, 4, 1);
    }
  }
  return true;
}

function startFall(p) {
  p.state = 'falling';
  p.vy = 0.8;
  p.slide = 0;
  p.popIcon.visible = false;
  if (p.isPlayer) {
    p.rank = penguins.filter((o) => o !== p && o.state === 'alive').length + 1;
    p.outAt = roundT;
  }
}

function enterWater(p) {
  p.state = 'water';
  p.waterT = 0;
  p.y = SEA_Y - 0.3;
  splashAt(p.x, p.z, 1.2, 46);
  audio.splash(true);
  shake = Math.max(shake, p.isPlayer ? 0.5 : 0.25);
  badges[p.i].classList.add('out');
  if (p.isPlayer) {
    toast('SPLASH! YOU FELL IN!', '#6ff0ff');
    setTimeout(() => audio.sadTrombone(), 250);
    if (phase === 'playing') {
      phase = 'over';
      phaseT = 0;
      joyEnd();
      btnSlide.classList.remove('show');
      audio.stopMusic();
    }
  } else {
    const credit = p.lastHitBy === 0 && roundT - p.lastHitT < 4;
    if (credit) { player.kos++; toast(`YOU KNOCKED OUT ${p.look.name}!`, '#ffd257'); audio.cheer(); }
    else toast(`${p.look.name} SPLASHED OUT!`, '#' + new THREE.Color(p.look.scarf).getHexString());
    popText('SPLASH!', tmpV.set(p.x, 0.8, p.z), '#9fe8ff');
  }
}

function stepPenguin(p, dt) {
  if (p.state === 'alive') {
    let ix = 0, iz = 0;
    const control = p.stun <= 0 && p.slide <= 0 && phase === 'playing';
    if (control) { ix = p.ix; iz = p.iz; }
    const il = Math.hypot(ix, iz);
    if (il > 1) { ix /= il; iz /= il; }
    const sp0 = Math.hypot(p.vx, p.vz);
    p.vx += ix * ACCEL * dt;
    p.vz += iz * ACCEL * dt;
    const sp1 = Math.hypot(p.vx, p.vz);
    const maxW = p.isPlayer ? 4.35 : 3.35;
    if (sp1 > maxW && sp1 > sp0) { const cap = Math.max(maxW, sp0); p.vx *= cap / sp1; p.vz *= cap / sp1; }
    const fr = p.slide > 0 ? 2.45 : il > 0.1 ? 2.75 : 2.05;
    const k = Math.exp(-fr * dt);
    p.vx *= k; p.vz *= k;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    if (il > 0.15) p.faceT = Math.atan2(ix, iz);
    p.slide = Math.max(0, p.slide - dt);
    p.cd = Math.max(0, p.cd - dt);
    p.stun = Math.max(0, p.stun - dt);
    if (p.slide <= 0) p.megaDash = false;
    if (phase === 'playing' && !supported(p.x, p.z)) startFall(p);
  } else if (p.state === 'falling') {
    p.vy -= 20 * dt;
    p.y += p.vy * dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.vx *= 0.985; p.vz *= 0.985;
    if (p.y < SEA_Y - 0.2) enterWater(p);
  } else if (p.state === 'water') {
    p.waterT += dt;
    const r = Math.hypot(p.x, p.z) || 1;
    const want = floeR + 1.3;
    if (r < want) { p.x += (p.x / r) * dt * 1.4; p.z += (p.z / r) * dt * 1.4; }
    p.y = SEA_Y - 0.32 + Math.sin(elapsed * 3 + p.seed) * 0.06;
    if (Math.random() < dt * 1.2) splashAt(p.x, p.z, 0.4, 4);
  }
}

function collide() {
  for (let a = 0; a < penguins.length; a++) {
    const A = penguins[a];
    if (A.state !== 'alive') continue;
    for (let b = a + 1; b < penguins.length; b++) {
      const B = penguins[b];
      if (B.state !== 'alive') continue;
      const dx = B.x - A.x, dz = B.z - A.z;
      const d = Math.hypot(dx, dz);
      const minD = PEN_R * 2;
      if (d >= minD || d < 1e-5) continue;
      const nx = dx / d, nz = dz / d;
      const ov = (minD - d) / 2;
      A.x -= nx * ov; A.z -= nz * ov; B.x += nx * ov; B.z += nz * ov;
      const aAlong = A.vx * nx + A.vz * nz;
      const bAlong = -(B.vx * nx + B.vz * nz);
      const rvn = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
      if (rvn >= 0) continue;
      const j = (-(1 + 0.28) * rvn) / 2;
      const aScale = A.isPlayer ? 0.78 : 1.08;
      const bScale = B.isPlayer ? 0.78 : 1.08;
      A.vx -= j * nx * aScale; A.vz -= j * nz * aScale; B.vx += j * nx * bScale; B.vz += j * nz * bScale;
      const aHit = A.slide > 0 && aAlong > 2.2;
      const bHit = B.slide > 0 && bAlong > 2.2;
      const cp = tmpV.set((A.x + B.x) / 2, FLOOR_Y + 0.75, (A.z + B.z) / 2);
      if (aHit || bHit) {
        const atk = aHit && (!bHit || aAlong >= bAlong) ? A : B;
        const vic = atk === A ? B : A;
        const sgn = atk === A ? 1 : -1;
        const along = atk === A ? aAlong : bAlong;
        if (atk.megaDash) {
          vic.vx += nx * sgn * along * 0.65;
          vic.vz += nz * sgn * along * 0.65;
        } else if (atk.isPlayer) {
          vic.vx += nx * sgn * along * 0.22;
          vic.vz += nz * sgn * along * 0.22;
        }
        vic.stun = atk.megaDash ? 0.8 : (vic.isPlayer ? 0.32 : 0.50);
        vic.squash = 1.0;
        vic.flash = 1.0;
        atk.squash = 0.55;
        vic.slide = 0;
        vic.lastHitBy = atk.i;
        vic.lastHitT = roundT;
        atk.vx *= 0.55; atk.vz *= 0.55;
        if (atk.isPlayer) atk.bonks++;
        const power = atk.megaDash ? 1.4 : Math.min(1.2, along / 8);
        audio.bonk(power);
        if (atk.isPlayer || vic.isPlayer || atk.megaDash) hitStop = Math.max(hitStop, atk.megaDash ? 0.06 : 0.038);
        shake = Math.max(shake, atk.isPlayer || vic.isPlayer ? 0.38 * power : 0.14);
        const cols = [0xffe066, 0xffffff, atk.look.scarf];
        for (let k = 0; k < (atk.megaDash ? 46 : 22); k++) {
          const u = Math.random() * 2 - 1, an = Math.random() * TAU, r = Math.sqrt(1 - u * u);
          const s = 2.5 + Math.random() * 2.5;
          fx.c.setHex(cols[k % 3]);
          fx.sparks.spawn(cp.x, cp.y, cp.z, Math.cos(an) * r * s, Math.abs(u) * s + 1, Math.sin(an) * r * s, fx.c, 0.11, 0.5 + Math.random() * 0.3, 2.4, 3, 1);
        }
        fx.flash(cp, atk.look.scarf, 2.2, 0.25, 10);
        const words = atk.megaDash ? ['KA-BOOM!', 'MEGA BONK!'] : ['BONK!', 'BOOP!', 'WHAM!', 'POW!'];
        if (atk.isPlayer || vic.isPlayer || atk.megaDash) popText(words[Math.floor(Math.random() * words.length)], cp, '#' + new THREE.Color(atk.look.scarf).getHexString());
        if (navigator.vibrate && (atk.isPlayer || vic.isPlayer)) { try { navigator.vibrate(atk.megaDash ? 40 : 18); } catch (e) { /* ignore */ } }
      } else if (rvn < -2) {
        audio.bump();
      }
    }
  }
}

// ---------------------------------------------------------------------------
// AI
// ---------------------------------------------------------------------------
function aiThink(p) {
  const ai = p.ai;
  const cfg = ai.cfg;
  ai.next = roundT + cfg.think + Math.random() * 0.12;
  const others = penguins.filter((o) => o !== p && o.state === 'alive');
  if (!others.length) { p.ix = p.iz = 0; return; }
  const r = Math.hypot(p.x, p.z);
  const danger = !safeAt(p.x, p.z) || r > floeR - 0.7;
  let tx = 0, tz = 0;

  // evade an incoming dash
  for (const o of others) {
    if (o.slide <= 0) continue;
    const dx = p.x - o.x, dz = p.z - o.z;
    const d = Math.hypot(dx, dz);
    const sp = Math.hypot(o.vx, o.vz);
    if (d < 3 && sp > 3 && (o.vx * dx + o.vz * dz) / (d * sp) > 0.8 && Math.random() < cfg.evade) {
      const side = Math.random() < 0.5 ? 1 : -1;
      ai.ex = (-dz / d) * side; ai.ez = (dx / d) * side;
      // never evade toward the edge
      if (!safeAt(p.x + ai.ex * 1.2, p.z + ai.ez * 1.2)) { ai.ex = -ai.ex; ai.ez = -ai.ez; }
      ai.evadeT = 0.35;
    }
  }

  let best = null, bestScore = 1e9;
  for (const o of others) {
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    const edge = Math.hypot(o.x, o.z) / Math.max(1.5, floeR);
    let s = d - edge * 2.4;
    if (o.isPlayer) s -= cfg.playerBias;
    if (s < bestScore) { bestScore = s; best = o; }
  }
  ai.target = best;

  if (danger) {
    tx = 0; tz = 0;
  } else if (popper.active && Math.hypot(popper.x - p.x, popper.z - p.z) < 3.8 && p.look.style !== 'careful') {
    tx = popper.x; tz = popper.z;
  } else {
    const ox = best.x, oz = best.z;
    const orr = Math.hypot(ox, oz);
    const ux = orr > 0.3 ? ox / orr : Math.sin(p.seed), uz = orr > 0.3 ? oz / orr : Math.cos(p.seed);
    tx = ox - ux * 1.5; tz = oz - uz * 1.5;
    const dT = Math.hypot(ox - p.x, oz - p.z);
    const range = cfg.dashRange * (p.mega ? 1.3 : 1);
    if (p.cd <= 0 && p.stun <= 0 && dT < range && dT > 0.8) {
      const dx = (ox - p.x) / dT, dz = (oz - p.z) / dT;
      const align = dx * ux + dz * uz;
      if (align > cfg.alignMin || (p.look.style === 'chaos' && Math.random() < 0.25)) {
        const landing = safeAt(p.x + dx * 2.2, p.z + dz * 2.2);
        if (landing || Math.random() < cfg.reckless) {
          const ang = Math.atan2(dx, dz) + (Math.random() - 0.5) * cfg.aimErr;
          dash(p, Math.sin(ang), Math.cos(ang));
          return;
        }
      }
    }
  }
  let mx = tx - p.x, mz = tz - p.z;
  const ml = Math.hypot(mx, mz);
  if (ml > 0.3) { mx /= ml; mz /= ml; } else { mx = 0; mz = 0; }
  if (ml > 0.3 && !safeAt(p.x + mx * 1.1, p.z + mz * 1.1)) {
    const rr = r || 1;
    mx = mx * 0.25 - p.x / rr; mz = mz * 0.25 - p.z / rr;
    const l2 = Math.hypot(mx, mz) || 1;
    mx /= l2; mz /= l2;
  }
  p.ix = mx * (danger ? 1 : 0.9);
  p.iz = mz * (danger ? 1 : 0.9);
}

function updateAI(dt) {
  for (const p of penguins) {
    if (p.isPlayer && !autoActive) continue;
    if (p.state !== 'alive') continue;
    if (p.isPlayer && autoActive && !p.ai.cfg) p.ai.cfg = STYLES.hero;
    if (p.ai.evadeT > 0) {
      p.ai.evadeT -= dt;
      p.ix = p.ai.ex; p.iz = p.ai.ez;
      continue;
    }
    if (roundT >= p.ai.next) aiThink(p);
  }
}

// ---------------------------------------------------------------------------
// Input (Instant Floating Joystick + Dedicated SLIDE! Button + Aim-Assist + Keyboard)
// ---------------------------------------------------------------------------
const joy = { active: false, id: null, ox: 0, oy: 0, jx: 0, jy: 0, t0: 0, moved: false };
const keys = new Set();

function joyEnd() {
  joy.active = false; joy.id = null; joy.jx = joy.jy = 0; joy.moved = false;
  joyBase.classList.remove('show');
}

function getMoveDir() {
  let dx = joy.jx, dz = joy.jy;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) dz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) dz += 1;
  const l = Math.hypot(dx, dz);
  if (l > 0.15) return [dx / l, dz / l];
  return [Math.sin(player.face), Math.cos(player.face)];
}

function dashPlayer() {
  if (phase === 'ready') beginPlayNow();
  if (phase !== 'playing') return;
  autoActive = false;
  let [dx, dz] = getMoveDir();
  // Subtle smart aim-assist (+/- 26 deg within 3.8m) so belly-slide bonks feel super crispy!
  let best = null, bestDot = Math.cos(THREE.MathUtils.degToRad(26));
  for (const o of penguins) {
    if (o.isPlayer || o.state !== 'alive') continue;
    const rx = o.x - player.x, rz = o.z - player.z;
    const dist = Math.hypot(rx, rz);
    if (dist > 0.5 && dist < 3.8) {
      const dot = (rx / dist) * dx + (rz / dist) * dz;
      if (dot > bestDot) { bestDot = dot; best = [rx / dist, rz / dist]; }
    }
  }
  if (best) { dx = best[0]; dz = best[1]; }
  dash(player, dx, dz);
}

canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  if (phase === 'ready') {
    beginPlayNow();
    // Keep going into joystick setup right on this exact same pointerdown!
  }
  if (phase !== 'playing') return;
  if (joy.active && e.pointerId !== joy.id) {
    dashPlayer();
    return;
  }
  joy.active = true;
  joy.id = e.pointerId;
  joy.ox = e.clientX;
  joy.oy = e.clientY;
  joy.jx = joy.jy = 0;
  joy.t0 = performance.now();
  joy.moved = false;
  joyBase.style.left = `${e.clientX}px`;
  joyBase.style.top = `${e.clientY}px`;
  joyKnob.style.transform = 'translate(-50%, -50%)';
  if (!autoActive) joyBase.classList.add('show');
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});

window.addEventListener('pointermove', (e) => {
  if (!joy.active || e.pointerId !== joy.id) return;
  const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
  const d = Math.hypot(dx, dy);
  if (d > 5) {
    if (d > 14) autoActive = false;
    joy.moved = true;
    joyBase.classList.add('show');
    const maxR = 44;
    const c = Math.min(maxR, d);
    joy.jx = (dx / d) * Math.min(1, d / maxR);
    joy.jy = (dy / d) * Math.min(1, d / maxR);
    joyKnob.style.transform = `translate(calc(-50% + ${(dx / d) * c}px), calc(-50% + ${(dy / d) * c}px))`;
  } else {
    joy.jx = joy.jy = 0;
    joyKnob.style.transform = 'translate(-50%, -50%)';
  }
});

function onUp(e) {
  if (!joy.active || e.pointerId !== joy.id) return;
  if (!joy.moved && !autoActive && performance.now() - joy.t0 < 260) dashPlayer();
  joyEnd();
}
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);

btnSlide.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  e.preventDefault();
  audio.ensure();
  dashPlayer();
});

window.addEventListener('keydown', (e) => {
  const k = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'].includes(k)) {
    e.preventDefault();
    autoActive = false;
    if (phase === 'ready') beginPlayNow();
  }
  if ((k === 'Space' || k === 'ShiftLeft' || k === 'ShiftRight') && !e.repeat) {
    dashPlayer();
  }
  keys.add(k);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

btnSound.addEventListener('click', () => { audio.ensure(); btnSound.classList.toggle('muted', audio.toggleMute()); });
btnRestart.addEventListener('click', () => { audio.ensure(); audio.stopMusic(); beginPlayNow(); });
btnReplay.addEventListener('click', () => { audio.ensure(); audio.stopMusic(); beginPlayNow(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.suspend(); else audio.resume(); });

function playerInput() {
  if (autoActive) return;
  let ix = joy.jx, iz = joy.jy;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;
  player.ix = ix; player.iz = iz;
}

// ---------------------------------------------------------------------------
// Finale text points
// ---------------------------------------------------------------------------
let textPoints = [];
function buildTextPoints() {
  const c = document.createElement('canvas');
  c.width = 420; c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '140px "Lilita One", "Arial Black", sans-serif';
  ctx.fillText('2027', 210, 86);
  const d = ctx.getImageData(0, 0, 420, 160).data;
  const pts = [];
  for (let y = 0; y < 160; y += 5) for (let x = 0; x < 420; x += 5) if (d[(y * 420 + x) * 4 + 3] > 140) pts.push([(x - 210) / 420, (80 - y) / 420]);
  textPoints = shuffle(pts).slice(0, 560);
}
buildTextPoints();
if (document.fonts) document.fonts.load('140px "Lilita One"').then(buildTextPoints, () => {});

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
const PITCH = THREE.MathUtils.degToRad(47);
function updateCamera(dt) {
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let tPos, tLook;
  if (phase === 'finale' || phase === 'result') {
    const u = Math.min(1, phaseT / 1.8);
    const e = u * u * (3 - 2 * u);
    tPos = new THREE.Vector3(0, 2.8, 12.5);
    tLook = new THREE.Vector3(0, 7.2, -14);
    camPos.lerp(tPos, Math.min(1, dt * (1.2 + e * 2)));
    camLook.lerp(tLook, Math.min(1, dt * (1.2 + e * 2)));
  } else {
    const W = THREE.MathUtils.clamp(floeR * 1.1 + 1.0, 4.4, 7.2);
    const D = THREE.MathUtils.clamp(W / (tanH * Math.min(camera.aspect, 1.0)), 9, 32);
    const pAlive = player.state === 'alive' && phase !== 'ready';
    const fx0 = pAlive ? player.x * 0.28 : 0;
    const fz0 = (pAlive ? player.z * 0.28 : 0) - 0.7;
    tLook = tmpV.set(fx0, 0, fz0);
    tPos = new THREE.Vector3(fx0, Math.sin(PITCH) * D, fz0 + Math.cos(PITCH) * D);
    camPos.lerp(tPos, Math.min(1, dt * 2.5));
    camLook.lerp(tLook, Math.min(1, dt * 2.5));
  }
  const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
  camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
  camera.lookAt(camLook);
  shake *= Math.exp(-dt * 7);
}

function frame() {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.05, clock.getDelta());
  elapsed += rawDt;
  audio.tick();

  if (hitStop > 0) {
    hitStop -= rawDt;
    updateCamera(rawDt);
    renderer.render(scene, camera);
    return;
  }
  const dt = rawDt;
  phaseT += dt;

  if (youTagTimer > 0) {
    youTagTimer -= dt;
    if (youTagTimer <= 0) youTag.classList.add('hide');
  }

  if (phase === 'playing') {
    roundT += dt;
    const left = ROUND - roundT;
    timerEl.textContent = fmtTime(left);
    if (left <= 10) {
      timerPill.classList.add('hot');
      audio.intensity = 1;
      const s = Math.ceil(left);
      if (s !== lastBig && s > 0) { lastBig = s; showBig(String(s), 'count'); audio.beep(false); }
    }
    // popper spawns
    if (popperIdx < POPPER_TIMES.length && roundT >= POPPER_TIMES[popperIdx]) {
      popperIdx++;
      const cand = world.chunks.filter((c) => c.ring <= 2 && c.state === 'solid' && c.crackAt - roundT > 7);
      if (cand.length) {
        const c = cand[Math.floor(Math.random() * cand.length)];
        popper.active = true;
        popper.chunk = c;
        popper.x = c.ring === 0 ? (Math.random() - 0.5) * 1.2 : c.cx;
        popper.z = c.ring === 0 ? (Math.random() - 0.5) * 1.2 : c.cz;
        popper.group.position.set(popper.x, FLOOR_Y, popper.z);
        popper.group.visible = true;
        toast('PARTY POPPER! GRAB IT FOR A MEGA SLIDE!', '#ff8fd1');
      }
    }
    if (roundT >= ROUND && player.state === 'alive') {
      timerEl.textContent = '0:00';
      startFinale('midnight');
    }
  }
  if (phase === 'over' && phaseT > 1.8 && !resultShown) showResult();
  if (phase === 'finale' && phaseT > 6.2 && !resultShown) showResult();

  playerInput();
  if (phase === 'playing' || phase === 'over') updateAI(dt);

  updateChunks(dt);
  const sub = 2;
  for (let s = 0; s < sub; s++) {
    for (const p of penguins) stepPenguin(p, dt / sub);
    if (phase === 'playing' || phase === 'over') collide();
  }

  // popper pickup
  if (popper.active) {
    popper.group.rotation.y += dt * 2.4;
    popper.group.position.y = FLOOR_Y + Math.sin(elapsed * 3) * 0.08 + world.floe.position.y;
    if (popper.chunk && popper.chunk.state !== 'solid' && popper.chunk.state !== 'cracking') { popper.active = false; popper.group.visible = false; }
    for (const p of penguins) {
      if (p.state !== 'alive' || !popper.active) continue;
      if (Math.hypot(p.x - popper.x, p.z - popper.z) < 0.85) {
        popper.active = false;
        popper.group.visible = false;
        p.mega = true;
        p.popIcon.visible = true;
        audio.pickup();
        fx.burst('glitter', tmpV.set(popper.x, 1, popper.z), [0xff8fd1], 1);
        popText(p.isPlayer ? 'MEGA SLIDE READY!' : 'MEGA!', tmpV.set(popper.x, 1.4, popper.z), '#ff8fd1');
        if (p.isPlayer) toast('TAP TO FIRE YOUR MEGA SLIDE!', '#ff8fd1');
      }
    }
  }

  // early win / lose checks
  if (phase === 'playing') {
    const aliveAI = penguins.filter((p) => !p.isPlayer && (p.state === 'alive' || p.state === 'falling')).length;
    if (aliveAI === 0 && player.state === 'alive') {
      toast('LAST PENGUIN STANDING!', '#ffd257');
      startFinale('solo');
    }
  }

  // ambient fireworks from the boats
  fwTimer -= dt;
  if (fwTimer <= 0 && phase !== 'finale' && phase !== 'result') {
    fwTimer = (phase === 'playing' && ROUND - roundT < 10 ? 0.7 : 1.5) + Math.random() * 1.2;
    const back = world.boats.filter((b) => b.position.z < -4);
    const b = back[Math.floor(Math.random() * back.length)];
    if (b) {
      const pal = [[0xff6fae, 0xffd257, 0xffffff], [0x6ff0ff, 0xb48cff, 0xffffff], [0xffd257, 0xff8a2a, 0xfff2c0], [0xb9ff8f, 0x6ff0ff, 0xffffff]];
      const cols = pal[Math.floor(Math.random() * pal.length)];
      const types = ['peony', 'chrys', 'ring', 'palm', 'willow', 'heart'];
      fx.burst(types[Math.floor(Math.random() * types.length)], tmpV.set(b.position.x, 4.5 + Math.random() * 3, b.position.z), cols, 1.25);
      audio.boom(0, 0.35);
      flashCol.setHex(cols[0]).multiplyScalar(0.35);
    }
  }

  // visuals
  world.floe.position.y = Math.sin(elapsed * 0.9) * 0.035;
  penguins.forEach((p) => {
    const y = p.state === 'alive' ? FLOOR_Y + world.floe.position.y : p.y;
    p.pg.root.position.set(p.x, y, p.z);
    let df = p.faceT - p.face;
    while (df > Math.PI) df -= TAU;
    while (df < -Math.PI) df += TAU;
    p.face += df * Math.min(1, dt * 12);
    p.pg.root.rotation.y = p.face + (p.state === 'falling' ? elapsed * 6 : 0);
    p.squash = Math.max(0, (p.squash || 0) - dt * 5.5);
    p.flash = Math.max(0, (p.flash || 0) - dt * 6.5);
    posePenguin(p.pg, { state: p.state, speed: Math.hypot(p.vx, p.vz), slide: p.slide, stun: p.stun, celebrate: p.celebrate, seed: p.seed, squash: p.squash, flash: p.flash }, dt, elapsed);
    p.ring.visible = p.state === 'alive';
    const u = p.ring.material.uniforms;
    if (p.isPlayer) u.uP.value = p.cd > 0 ? 1 - p.cd / 0.85 : 1;
    const nearEdge = p.state === 'alive' && Math.hypot(p.x, p.z) > floeR - 1.05;
    if (p.mega) u.uC.value.setHSL((elapsed * 1.5) % 1, 0.9, 0.62);
    else if (nearEdge && Math.sin(elapsed * 16) > 0) u.uC.value.setHex(0xff3b5c);
    else u.uC.value.setHex(p.look.ring);
    if (p.arrow) { p.arrow.position.y = 1.95 + Math.sin(elapsed * 5) * 0.08; p.arrow.visible = p.state === 'alive'; }
    if (p.popIcon.visible) p.popIcon.rotation.y = elapsed * 3;
    if (p.state === 'alive' && p.slide > 0 && Math.random() < 0.72) {
      fx.c.setHex(p.megaDash ? 0xff8fd1 : (p.isPlayer ? 0xffe484 : 0xdff3ff));
      fx.sparks.spawn(p.x + (Math.random() - 0.5) * 0.4, FLOOR_Y + 0.05, p.z + (Math.random() - 0.5) * 0.4, -p.vx * 0.14 + (Math.random() - 0.5), 0.9 + Math.random(), -p.vz * 0.14 + (Math.random() - 0.5), fx.c, p.isPlayer ? 0.11 : 0.09, 0.48, 2, 3, 0);
    }
    if (p.state === 'water' && p.waterT > 3.5) p.pg.root.visible = Math.sin(elapsed * 2 + p.seed) > -2;
  });

  // Sync bottom-right SLIDE! button cooldown & MEGA state
  if (phase === 'playing' && player.state === 'alive') {
    const readyPct = player.cd > 0 ? Math.max(0, 1 - player.cd / 0.85) : 1;
    slideFill.style.transform = `scaleY(${readyPct.toFixed(2)})`;
    btnSlide.classList.toggle('cooling', player.cd > 0);
    btnSlide.classList.toggle('mega', player.mega);
    slideLbl.textContent = player.mega ? 'MEGA!' : 'SLIDE!';
  }

  for (const s of splashRings) {
    if (s.t > 0.9) { s.m.visible = false; continue; }
    s.t += dt;
    const u = s.t / 0.9;
    const sc = (1 + u * 4) * (s.size || 1);
    s.m.scale.set(sc, sc, sc);
    s.m.material.opacity = (1 - u) * 0.75;
  }

  // you tag
  if (!youTag.classList.contains('hide')) {
    const sp = projectToScreen(tmpV.set(player.x, 2.5, player.z));
    youTag.style.transform = `translate(${sp.x}px, ${sp.y}px)`;
  }
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.classList.remove('show'); }

  flashCol.multiplyScalar(Math.exp(-dt * 4));
  world.seaMat.uniforms.uFlash.value.copy(flashCol);
  world.updateAmbient(dt, elapsed);
  fx.update(dt, elapsed);
  updateCamera(dt);
  renderer.render(scene, camera);
}

reset();
frame();
