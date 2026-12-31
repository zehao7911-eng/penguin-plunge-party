import * as THREE from '../vendor/three.module.min.js';

const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0x252c4a, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.3, emissive: 0x0c1030, emissiveIntensity: 0.4 });
const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfffcf4, roughness: 0.5, emissive: 0x2a2c55, emissiveIntensity: 0.12 });
const orangeMat = new THREE.MeshStandardMaterial({ color: 0xffa12b, roughness: 0.38, emissive: 0x5a2400, emissiveIntensity: 0.25 });
const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0d0b1a, roughness: 0.15 });
const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const cheekMat = new THREE.MeshStandardMaterial({ color: 0xff8fb8, roughness: 0.6, transparent: true, opacity: 0.85 });
const starMat = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb020, emissiveIntensity: 0.9, flatShading: true });

function stripeTex(a, b) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = a;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = b;
  for (let i = -64; i < 128; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i + 10, 0); ctx.lineTo(i + 10 + 64, 64); ctx.lineTo(i + 64, 64);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(8 + k * 11, 10 + (k % 3) * 18, 2.4, 0, Math.PI * 2); ctx.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}

function m(geo, mat, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  return o;
}

export function createPenguin(look) {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  root.add(tilt);
  const body = new THREE.Group();
  body.position.y = 0.66;
  tilt.add(body);

  const myBodyMat = bodyMat.clone();
  const torso = m(new THREE.SphereGeometry(0.52, 28, 20), myBodyMat);
  torso.scale.set(1, 1.16, 0.96);
  torso.castShadow = true;
  const belly = m(new THREE.SphereGeometry(0.46, 24, 18), bellyMat, 0, -0.07, 0.2);
  belly.scale.set(0.82, 1.0, 0.62);
  const face = m(new THREE.SphereGeometry(0.3, 20, 14), bellyMat, 0, 0.3, 0.3);
  face.scale.set(1.18, 0.78, 0.6);
  body.add(torso, belly, face);

  for (const s of [-1, 1]) {
    const eye = m(new THREE.SphereGeometry(0.098, 14, 12), eyeMat, s * 0.13, 0.34, 0.45);
    eye.scale.z = 0.6;
    const pupil = m(new THREE.SphereGeometry(0.062, 12, 10), pupilMat, s * 0.135, 0.33, 0.505);
    pupil.scale.z = 0.6;
    const shine = m(new THREE.SphereGeometry(0.022, 8, 6), shineMat, s * 0.115, 0.36, 0.54);
    const cheek = m(new THREE.SphereGeometry(0.065, 10, 8), cheekMat, s * 0.25, 0.21, 0.42);
    cheek.scale.set(1, 0.6, 0.35);
    body.add(eye, pupil, shine, cheek);
  }
  const beak = m(new THREE.ConeGeometry(0.085, 0.2, 10), orangeMat, 0, 0.22, 0.56);
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(1.2, 1, 0.8);
  body.add(beak);

  const flipL = new THREE.Group();
  const flipR = new THREE.Group();
  flipL.position.set(-0.47, 0.12, 0);
  flipR.position.set(0.47, 0.12, 0);
  for (const [f, s] of [[flipL, -1], [flipR, 1]]) {
    const w = m(new THREE.SphereGeometry(0.28, 14, 10), myBodyMat, s * 0.04, -0.2, 0);
    w.scale.set(0.24, 0.78, 0.46);
    w.castShadow = true;
    f.add(w);
    body.add(f);
  }

  const footL = m(new THREE.SphereGeometry(0.14, 12, 8), orangeMat, -0.19, -0.6, 0.12);
  const footR = m(new THREE.SphereGeometry(0.14, 12, 8), orangeMat, 0.19, -0.6, 0.12);
  footL.scale.set(1, 0.38, 1.55);
  footR.scale.set(1, 0.38, 1.55);
  body.add(footL, footR);

  const scarfMat = new THREE.MeshStandardMaterial({ color: look.scarf, roughness: 0.6, emissive: look.scarf, emissiveIntensity: 0.15 });
  const scarf = m(new THREE.TorusGeometry(0.4, 0.085, 10, 28), scarfMat, 0, 0.07, 0.02);
  scarf.rotation.x = Math.PI / 2;
  scarf.scale.set(1.02, 0.94, 1);
  const scarfTail = m(new THREE.BoxGeometry(0.15, 0.34, 0.07), scarfMat, 0.2, -0.12, 0.38);
  scarfTail.rotation.set(0.25, 0, 0.22);
  body.add(scarf, scarfTail);

  const hat = new THREE.Group();
  hat.position.set(0.06, 0.58, -0.02);
  hat.rotation.set(-0.12, 0, -0.22);
  const cone = m(new THREE.ConeGeometry(0.2, 0.46, 20), new THREE.MeshStandardMaterial({ map: stripeTex(look.hatA, look.hatB), roughness: 0.45 }), 0, 0.23, 0);
  cone.castShadow = true;
  const pom = m(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshStandardMaterial({ color: look.pom, roughness: 0.7, emissive: look.pom, emissiveIntensity: 0.2 }), 0, 0.47, 0);
  const brim = m(new THREE.TorusGeometry(0.19, 0.035, 8, 20), new THREE.MeshStandardMaterial({ color: look.pom, roughness: 0.6 }), 0, 0.01, 0);
  brim.rotation.x = Math.PI / 2;
  hat.add(cone, pom, brim);
  body.add(hat);

  const dizzy = new THREE.Group();
  dizzy.position.y = 1.55;
  for (let k = 0; k < 3; k++) {
    const st = m(new THREE.OctahedronGeometry(0.09, 0), starMat);
    const a = (k / 3) * Math.PI * 2;
    st.position.set(Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
    dizzy.add(st);
  }
  dizzy.visible = false;
  root.add(dizzy);

  return { root, tilt, body, flipL, flipR, footL, footR, hat, dizzy, scarfTail, myBodyMat };
}

// s: { state, speed, slide, stun, celebrate, seed, squash, flash }
export function posePenguin(pg, s, dt, t) {
  const { tilt, body, flipL, flipR, footL, footR, dizzy, scarfTail, hat, myBodyMat } = pg;
  const ph = t * 13 + s.seed;
  let slideAmt = 0, waddle = 0, flap = 0.25, bodyY = 0.66, wobble = 0, flapFast = false;
  if (s.state === 'alive') {
    if (s.slide > 0) slideAmt = 1;
    else waddle = Math.min(1, s.speed / 3.4);
    if (s.stun > 0) wobble = 1;
    if (s.celebrate) { bodyY += Math.abs(Math.sin(t * 9 + s.seed)) * 0.42; flap = 2.3 + Math.sin(t * 18) * 0.3; }
  } else if (s.state === 'falling') {
    flapFast = true;
  } else if (s.state === 'water') {
    flapFast = true;
    bodyY = 0.66;
  }
  body.userData.slide = (body.userData.slide || 0) + (slideAmt - (body.userData.slide || 0)) * Math.min(1, dt * 16);
  const sl = body.userData.slide;
  const sq = s.squash || 0;
  body.scale.set(1 + sq * 0.22 - sl * 0.08, 1 - sq * 0.18 + sl * 0.16, 1 + sq * 0.22 - sl * 0.04);
  if (myBodyMat) {
    const fl = s.flash || 0;
    myBodyMat.emissive.setRGB(0.05 + fl * 0.9, 0.06 + fl * 0.85, 0.19 + fl * 0.8);
    myBodyMat.emissiveIntensity = 0.4 + fl * 1.4;
  }
  body.rotation.x = sl * 1.32;
  body.position.y = bodyY - sl * 0.25 + Math.abs(Math.sin(ph)) * 0.08 * waddle + Math.sin(t * 2.2 + s.seed) * 0.012;
  body.position.z = sl * -0.1;
  tilt.rotation.z = Math.sin(ph) * 0.2 * waddle + (wobble ? Math.sin(t * 22) * 0.14 : 0);
  tilt.rotation.x = wobble ? Math.sin(t * 17) * 0.08 : 0;
  footL.position.z = 0.12 + Math.sin(ph) * 0.13 * waddle;
  footR.position.z = 0.12 - Math.sin(ph) * 0.13 * waddle;
  footL.position.y = -0.6 + Math.max(0, Math.sin(ph)) * 0.06 * waddle;
  footR.position.y = -0.6 + Math.max(0, -Math.sin(ph)) * 0.06 * waddle;
  let fz;
  if (flapFast) fz = 1.2 + Math.sin(t * 34 + s.seed) * 0.7;
  else if (sl > 0.5) fz = 1.45;
  else fz = flap + Math.abs(Math.sin(ph)) * 0.35 * waddle + Math.sin(t * 2 + s.seed) * 0.04;
  flipL.rotation.z = -fz;
  flipR.rotation.z = fz;
  scarfTail.rotation.x = 0.25 + Math.min(0.9, s.speed * 0.12) + Math.sin(t * 9 + s.seed) * 0.08;
  hat.rotation.z = -0.22 + Math.sin(ph) * 0.06 * waddle;
  dizzy.visible = s.stun > 0 && s.state === 'alive';
  if (dizzy.visible) dizzy.rotation.y = t * 7;
}
