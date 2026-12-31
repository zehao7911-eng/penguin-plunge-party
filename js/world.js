import * as THREE from '../vendor/three.module.min.js';

// Ice floe made of concentric rings of chunks. Outer rings crack and sink first.
export const RING_EDGES = [0, 1.5, 2.6, 3.6, 4.6, 5.6];
export const RING_SECTORS = [1, 6, 8, 10, 12];
export const RING_OFFSETS = [0, 0.3, 0.1, 0.45, 0.2];
export const FLOOR_Y = 0.14;
export const SEA_Y = -0.42;
const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeGlowTexture() {
  return canvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,230,180,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

export function makeRingTexture() {
  return canvasTex(256, 256, (ctx) => {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 14;
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(128, 128, 98, 0, TAU);
    ctx.stroke();
  });
}

function makeCenterTexture() {
  const t = canvasTex(512, 512, (ctx) => {
    ctx.fillStyle = '#f2f8ff';
    ctx.fillRect(0, 0, 512, 512);
    const R = rng(77);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = R() > 0.5 ? 'rgba(200,220,255,0.35)' : 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(R() * 512, R() * 512, 2 + R() * 6, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#ffc94a';
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(256, 256, 200, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,201,74,0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(256, 256, 176, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#ffc94a';
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      ctx.save();
      ctx.translate(256 + Math.cos(a) * 188, 256 + Math.sin(a) * 188);
      ctx.rotate(a + Math.PI / 4);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '150px "Lilita One", "Arial Black", sans-serif';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#2a1f5c';
    ctx.strokeText('2027', 256, 268);
    const g = ctx.createLinearGradient(0, 190, 0, 340);
    g.addColorStop(0, '#fff3a8');
    g.addColorStop(1, '#ff9f2e');
    ctx.fillStyle = g;
    ctx.fillText('2027', 256, 268);
  });
  t.repeat.set(1 / 3, 1 / 3);
  t.offset.set(0.5, 0.5);
  t.anisotropy = 4;
  return t;
}

function makeCrackTexture() {
  const t = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#ffe2ea';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#ff3868';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const bolts = [
      [[20, 30], [92, 84], [128, 130], [210, 224]],
      [[232, 42], [156, 108], [128, 130], [46, 214]],
      [[128, 16], [116, 78], [128, 130], [148, 240]],
      [[16, 144], [86, 126], [128, 130], [238, 148]],
    ];
    for (const pts of bolts) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    for (const pts of bolts) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.35, 0.35);
  return t;
}

function sectorShape(r0, r1, a0, a1, gap, jag, rand) {
  const shape = new THREE.Shape();
  const pts = [];
  const ro = r1 - gap;
  if (r0 <= 0.001) {
    const n = 24;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const r = ro + (rand() - 0.5) * jag;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  } else {
    const ri = r0 + gap;
    const aI0 = a0 + gap / ri, aI1 = a1 - gap / ri;
    const aO0 = a0 + gap / ro, aO1 = a1 - gap / ro;
    const nO = Math.max(3, Math.ceil(((a1 - a0) * ro) / 0.3));
    for (let i = 0; i <= nO; i++) {
      const a = aO0 + ((aO1 - aO0) * i) / nO;
      const r = ro + (i === 0 || i === nO ? 0 : (rand() - 0.5) * jag);
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const nI = Math.max(2, Math.ceil(((a1 - a0) * ri) / 0.3));
    for (let i = nI; i >= 0; i--) {
      const a = aI0 + ((aI1 - aI0) * i) / nI;
      const r = ri + (i === 0 || i === nI ? 0 : (rand() - 0.5) * jag * 0.4);
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }
  pts.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  shape.closePath();
  return shape;
}

function windowTex(facade, cols, rows, seed) {
  const R = rng(seed);
  return canvasTex(64, 128, (ctx, W, H) => {
    ctx.fillStyle = facade;
    ctx.fillRect(0, 0, W, H);
    const cw = W / cols, rh = H / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const on = R() < 0.62;
      ctx.fillStyle = on ? (R() < 0.3 ? '#ffd9a0' : '#ffeec2') : '#1b1838';
      ctx.fillRect(i * cw + cw * 0.25, j * rh + rh * 0.25, cw * 0.5, rh * 0.5);
    }
  });
}

// ---------------------------------------------------------------------------
export function createWorld(scene) {
  const glowTex = makeGlowTexture();
  const ringTex = makeRingTexture();
  scene.fog = new THREE.Fog(0x1c1846, 40, 110);

  // ---- sky dome ---------------------------------------------------------------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(150, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vD; void main(){ float y = vD.y;
        vec3 top = vec3(0.025,0.03,0.11); vec3 mid = vec3(0.07,0.06,0.22); vec3 hor = vec3(0.24,0.13,0.38); vec3 low = vec3(0.09,0.10,0.26);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.25, y)); c = mix(c, top, smoothstep(0.25, 0.8, y));
        c = mix(c, low, smoothstep(0.0, -0.3, y)); gl_FragColor = vec4(c,1.0); }`,
    })
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // ---- stars ------------------------------------------------------------------
  const SN = 900;
  const sp = new Float32Array(SN * 3), ss = new Float32Array(SN), sph = new Float32Array(SN);
  for (let i = 0; i < SN; i++) {
    const y = 0.04 + Math.random() * 0.96;
    const a = Math.random() * TAU;
    const r = Math.sqrt(1 - y * y);
    sp.set([Math.cos(a) * r * 120, y * 120, Math.sin(a) * r * 120], i * 3);
    ss[i] = 0.4 + Math.pow(Math.random(), 3) * 1.8;
    sph[i] = Math.random() * 6.28;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
  sg.setAttribute('aPhase', new THREE.BufferAttribute(sph, 1));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uScale: { value: 400 } },
    vertexShader: `attribute float aSize; attribute float aPhase; uniform float uTime; uniform float uScale; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vA = 0.55+0.45*sin(uTime*1.6+aPhase); gl_PointSize = aSize*uScale/-mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); a*=a; gl_FragColor = vec4(vec3(1.0,0.96,0.9)*a*vA, a*vA); }`,
  });
  const stars = new THREE.Points(sg, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  // ---- aurora -----------------------------------------------------------------
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime;
      void main(){ float u = vUv.x, v = vUv.y;
        float b = 0.5+0.5*sin(u*38.0 + uTime*0.6 + sin(u*7.0+uTime*0.25)*3.0);
        float cur = pow(b, 2.0)*0.75+0.25;
        float a = smoothstep(0.0,0.12,v)*(1.0-smoothstep(0.25,1.0,v))*smoothstep(0.0,0.12,u)*smoothstep(1.0,0.88,u);
        vec3 c = mix(vec3(0.2,1.0,0.65), vec3(0.8,0.4,1.0), smoothstep(0.2,0.9,v));
        gl_FragColor = vec4(c*a*cur*0.6, a*cur*0.6); }`,
  });
  for (const [z, y0, phase] of [[-80, 16, 0], [-90, 24, 2]]) {
    const N = 60;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const x = -80 + 160 * u;
      const zz = z + Math.sin(u * 7 + phase) * 7;
      const yb = y0 + Math.sin(u * 5 + phase) * 4;
      pos.push(x, yb, zz, x, yb + 22, zz + 3);
      uv.push(u, 0, u, 1);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, auroraMat);
    m.frustumCulled = false;
    scene.add(m);
  }

  // ---- moon -------------------------------------------------------------------
  const moon = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff1cf, fog: false }));
  moon.position.set(-34, 30, -95);
  scene.add(moon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe2b0, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  moonGlow.position.copy(moon.position);
  moonGlow.scale.set(34, 34, 1);
  scene.add(moonGlow);

  // ---- lights -----------------------------------------------------------------
  scene.add(new THREE.HemisphereLight(0x9fb6ff, 0x2a2060, 1.15));
  const key = new THREE.DirectionalLight(0xdfe8ff, 2.3);
  key.position.set(-6, 14, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7.5, right: 7.5, top: 7.5, bottom: -7.5, near: 2, far: 40 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const warm = new THREE.DirectionalLight(0xff9ec8, 0.9);
  warm.position.set(8, 5, -6);
  scene.add(warm);
  const rim = new THREE.DirectionalLight(0x7fe3ff, 0.8);
  rim.position.set(-8, 3, -10);
  scene.add(rim);

  // ---- sea --------------------------------------------------------------------
  const seaGeo = new THREE.PlaneGeometry(220, 220, 160, 160);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0 }, uFloeR: { value: 5.6 }, uFlash: { value: new THREE.Color(0, 0, 0) },
      uMoonDir: { value: new THREE.Vector3(-0.3, 0.42, -1).normalize() },
    },
    vertexShader: `uniform float uTime; uniform float uFloeR; varying vec3 vW; varying vec3 vN;
      float wave(vec2 p){ return sin(p.x*0.42+uTime*1.05)*0.11 + sin(p.y*0.55-uTime*1.3)*0.08 + sin(p.x*0.7+p.y*0.9+uTime*2.2)*0.035 + sin(-p.x*1.3+p.y*1.1-uTime*2.7)*0.02; }
      void main(){ vec3 p = position; float d = length(p.xz); float damp = 0.35+0.65*smoothstep(uFloeR-0.3, uFloeR+4.0, d);
        float h = wave(p.xz)*damp;
        float hx = wave(p.xz + vec2(0.35, 0.0))*damp;
        float hz = wave(p.xz + vec2(0.0, 0.35))*damp;
        vN = normalize(vec3(h - hx, 0.35, h - hz));
        p.y += h; vec4 w = modelMatrix*vec4(p,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime; uniform float uFloeR; uniform vec3 uFlash; uniform vec3 uMoonDir; varying vec3 vW; varying vec3 vN;
      void main(){ vec3 n = normalize(vN);
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        float d = length(vW.xz);
        vec3 deep = vec3(0.014,0.055,0.16); vec3 teal = vec3(0.032,0.25,0.40);
        vec3 col = mix(teal, deep, smoothstep(uFloeR, uFloeR+12.0, d));
        col = mix(col, vec3(0.2,0.17,0.44), fres*0.65);
        vec3 r = reflect(-v, n);
        float m = max(dot(r, uMoonDir), 0.0);
        col += vec3(1.0,0.94,0.78)*pow(m, 64.0)*0.75 + vec3(0.55,0.58,0.96)*pow(m, 14.0)*0.20;
        float edge = abs(d - uFloeR - 0.12);
        float foam = smoothstep(0.6, 0.0, edge) * (0.55 + 0.45*sin(atan(vW.z, vW.x)*16.0 + uTime*2.0 + d*5.0));
        col = mix(col, vec3(0.86,0.96,1.0), clamp(foam, 0.0, 1.0)*0.6);
        float sparkle = step(0.988, fract(sin(dot(floor(vW.xz*3.0), vec2(12.9898,78.233)))*43758.5453 + uTime*0.15));
        col += vec3(0.6,0.75,1.0)*sparkle*fres*0.5;
        col += uFlash*(0.22 + fres*0.7);
        float far = smoothstep(30.0, 95.0, length(vW.xz - cameraPosition.xz));
        col = mix(col, vec3(0.16,0.12,0.34), far);
        gl_FragColor = vec4(col, 1.0); }`,
  });
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.y = SEA_Y;
  scene.add(sea);

  // ---- floe -------------------------------------------------------------------
  const floe = new THREE.Group();
  scene.add(floe);
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0x8fd8ff, roughness: 0.16, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.12,
    emissive: 0x0d4f86, emissiveIntensity: 0.45, flatShading: true,
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f8ff, roughness: 0.75, emissive: 0x1b2c5c, emissiveIntensity: 0.3 });
  const crackSnowMat = new THREE.MeshStandardMaterial({
    map: makeCrackTexture(),
    color: 0xffd2df,
    roughness: 0.65,
    emissive: 0xff2858,
    emissiveIntensity: 0.45,
  });
  const centerMat = snowMat.clone();
  centerMat.map = makeCenterTexture();
  centerMat.color.set(0xffffff);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b2f55, roughness: 0.5, metalness: 0.4 });
  const bulbCols = [0xffd257, 0xff6fae, 0x6ff0ff, 0xb48cff];
  const bulbMats = bulbCols.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.4 }));
  const bulbGlow = bulbCols.map((c) => new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  const moundMat = new THREE.MeshStandardMaterial({ color: 0xf6fbff, roughness: 0.8, emissive: 0x1b2c5c, emissiveIntensity: 0.3 });
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0xb9f3ff, emissive: 0x3fb8ff, emissiveIntensity: 0.6, roughness: 0.2, flatShading: true });

  const R = rng(2027);
  const byRing = [];
  const chunks = [];
  for (let k = 0; k < RING_SECTORS.length; k++) {
    const n = RING_SECTORS[k];
    const step = TAU / n;
    const off = RING_OFFSETS[k];
    const ring = [];
    for (let s = 0; s < n; s++) {
      const a0 = off + s * step, a1 = a0 + step;
      const r0 = RING_EDGES[k], r1 = RING_EDGES[k + 1];
      const am = (a0 + a1) / 2;
      const rc = k === 0 ? 0 : (r0 + r1) / 2;
      const cx = Math.cos(am) * rc, cz = Math.sin(am) * rc;
      const g = new THREE.Group();
      g.position.set(cx, 0, cz);
      floe.add(g);
      const iceGeo = new THREE.ExtrudeGeometry(sectorShape(r0, r1, a0, a1, 0.05, 0.18, R), {
        depth: 0.6, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 1, curveSegments: 4,
      });
      iceGeo.rotateX(-Math.PI / 2);
      iceGeo.translate(-cx, -0.65, -cz);
      const ice = new THREE.Mesh(iceGeo, iceMat);
      ice.castShadow = true;
      ice.receiveShadow = true;
      g.add(ice);
      const snowGeo = new THREE.ExtrudeGeometry(sectorShape(r0, r1, a0, a1, 0.14, 0.1, R), {
        depth: 0.05, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 2, curveSegments: 6,
      });
      snowGeo.rotateX(-Math.PI / 2);
      snowGeo.translate(-cx, 0.04, -cz);
      const snow = new THREE.Mesh(snowGeo, k === 0 ? centerMat : snowMat);
      snow.receiveShadow = true;
      g.add(snow);

      if (k === 4) {
        const pr = r1 - 0.34;
        const px = Math.cos(am) * pr - cx, pz = Math.sin(am) * pr - cz;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 8), poleMat);
        pole.position.set(px, FLOOR_Y + 0.47, pz);
        pole.castShadow = true;
        const ci = s % bulbMats.length;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), bulbMats[ci]);
        bulb.position.set(px, FLOOR_Y + 1.0, pz);
        const glow = new THREE.Sprite(bulbGlow[ci]);
        glow.position.copy(bulb.position);
        glow.scale.set(1.1, 1.1, 1);
        g.add(pole, bulb, glow);
      }
      if (k >= 2) {
        const nDec = k === 2 ? 1 : 2;
        for (let d = 0; d < nDec; d++) {
          const rr = r0 + 0.35 + R() * (r1 - r0 - 0.7);
          const aa = a0 + 0.15 + R() * (step - 0.3);
          const dx = Math.cos(aa) * rr - cx, dz = Math.sin(aa) * rr - cz;
          if (R() < 0.55) {
            const m = new THREE.Mesh(new THREE.SphereGeometry(0.2 + R() * 0.12, 10, 8), moundMat);
            m.scale.y = 0.42;
            m.position.set(dx, FLOOR_Y, dz);
            m.receiveShadow = true;
            g.add(m);
          } else {
            const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 + R() * 0.06, 0), crystalMat);
            c.scale.y = 1.8;
            c.position.set(dx, FLOOR_Y + 0.12, dz);
            c.rotation.y = R() * 3;
            g.add(c);
          }
        }
      }
      const chunk = { ring: k, idx: s, r0, r1, a0, a1, cx, cz, group: g, ice, snow, state: 'solid', crackAt: Infinity, sinkAt: Infinity, mat: null, tiltAxis: new THREE.Vector3(-Math.sin(am), 0, Math.cos(am)) };
      ring.push(chunk);
      chunks.push(chunk);
    }
    byRing.push(ring);
  }

  function chunkAt(x, z) {
    const r = Math.hypot(x, z);
    if (r >= RING_EDGES[RING_EDGES.length - 1]) return null;
    let k = 0;
    while (k < RING_SECTORS.length - 1 && r >= RING_EDGES[k + 1]) k++;
    if (k === 0) return byRing[0][0];
    let a = Math.atan2(z, x) - RING_OFFSETS[k];
    a = ((a % TAU) + TAU) % TAU;
    const s = Math.floor(a / (TAU / RING_SECTORS[k])) % RING_SECTORS[k];
    return byRing[k][s];
  }

  // ---- distant mini floes -------------------------------------------------------
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + R() * 0.3;
    const dist = 9 + R() * 8;
    const sz = 0.5 + R() * 0.9;
    const shape = sectorShape(0, sz, 0, TAU, 0, sz * 0.5, R);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, iceMat);
    m.position.set(Math.cos(a) * dist, SEA_Y - 0.12, Math.sin(a) * dist);
    m.userData.phase = R() * 6;
    m.userData.mini = true;
    scene.add(m);
    const top = new THREE.Mesh(geo, snowMat);
    top.scale.set(0.82, 0.4, 0.82);
    top.position.y = 0.2;
    m.add(top);
    chunks.mini = chunks.mini || [];
    chunks.mini.push(m);
  }

  // ---- floating warm sea lanterns drifting around the outer bay ----------------
  const lanterns = [];
  const lanternBodyMat = new THREE.MeshStandardMaterial({ color: 0xffe494, emissive: 0xffa832, emissiveIntensity: 1.2, roughness: 0.3 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.18;
    const dist = 8.4 + (i % 3) * 1.45;
    const lg = new THREE.Group();
    const box = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 6), lanternBodyMat);
    box.position.y = 0.14;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 8), poleMat);
    base.position.y = 0.02;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc858, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.y = 0.18;
    glow.scale.set(1.2, 1.2, 1);
    lg.add(base, box, glow);
    lg.position.set(Math.cos(a) * dist, SEA_Y, Math.sin(a) * dist);
    lg.userData.phase = i * 1.7;
    scene.add(lg);
    lanterns.push(lg);
  }

  // ---- fireworks boats ----------------------------------------------------------
  const boats = [];
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xe9eef8, roughness: 0.4 });
  const hullStripe = new THREE.MeshStandardMaterial({ color: 0xff5470, roughness: 0.4 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: 0x3a3f78, emissive: 0xffd27a, emissiveIntensity: 0.6 });
  const boatAngles = [200, 228, 256, 284, 312, 340, 172, 8];
  boatAngles.forEach((deg, i) => {
    const a = THREE.MathUtils.degToRad(deg);
    const dist = 11.5 + (i % 3) * 1.6;
    const b = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.6), hullMat);
    hull.position.y = 0.1;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.62), hullStripe);
    stripe.position.y = 0.18;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.5, 4), hullMat);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.position.set(0.98, 0.1, 0);
    bow.scale.set(1, 1, 0.68);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.42), cabinMat);
    cabin.position.set(-0.2, 0.42, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), poleMat);
    mast.position.set(0.25, 0.7, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), bulbMats[i % 4]);
    bulb.position.set(0.25, 1.17, 0);
    const glow = new THREE.Sprite(bulbGlow[i % 4]);
    glow.position.copy(bulb.position);
    glow.scale.set(1.0, 1.0, 1);
    b.add(hull, stripe, bow, cabin, mast, bulb, glow);
    b.position.set(Math.cos(a) * dist, SEA_Y, Math.sin(a) * dist);
    b.rotation.y = -a + Math.PI / 2 + (i % 2 ? 0.4 : -0.4);
    b.userData.phase = i * 1.3;
    scene.add(b);
    boats.push(b);
  });

  // ---- city skyline (revealed when the camera looks up at midnight) -------------
  const facadeMats = [
    ['#2a2a5a', 4, 10], ['#33285a', 3, 8], ['#24345e', 4, 12],
  ].map(([f, c, r], i) => new THREE.MeshStandardMaterial({ map: windowTex(f, c, r, 11 + i), emissiveMap: windowTex('#000000', c, r, 11 + i), emissive: 0xffe0a8, emissiveIntensity: 0.9, roughness: 0.6 }));
  const sky1 = rng(99);
  for (let i = 0; i < 46; i++) {
    const x = -60 + i * 2.65 + sky1() * 1.2;
    const h = 3 + sky1() * 9 + (Math.abs(x) < 14 ? 4 : 0);
    const w = 1.6 + sky1() * 1.6;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2), facadeMats[i % 3]);
    m.position.set(x, SEA_Y + h / 2, -52 - sky1() * 6);
    scene.add(m);
    if (sky1() < 0.25) {
      const sp2 = new THREE.Mesh(new THREE.ConeGeometry(w * 0.3, 2.4, 6), facadeMats[i % 3]);
      sp2.position.set(x, SEA_Y + h + 1.2, m.position.z);
      scene.add(sp2);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), bulbMats[(i * 3) % 4]);
      tip.position.set(x, SEA_Y + h + 2.5, m.position.z);
      scene.add(tip);
    }
  }

  // ---- snowfall -----------------------------------------------------------------
  const FN = 320;
  const fp = new Float32Array(FN * 3);
  const fs = new Float32Array(FN);
  for (let i = 0; i < FN; i++) {
    fp.set([(Math.random() - 0.5) * 26, Math.random() * 14, (Math.random() - 0.5) * 26], i * 3);
    fs[i] = 0.5 + Math.random() * 0.9;
  }
  const fg = new THREE.BufferGeometry();
  const fAttr = new THREE.BufferAttribute(fp, 3).setUsage(THREE.DynamicDrawUsage);
  fg.setAttribute('position', fAttr);
  fg.setAttribute('aSize', new THREE.BufferAttribute(fs, 1));
  const flakeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uScale: { value: 400 } },
    vertexShader: `attribute float aSize; uniform float uScale; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = aSize*0.09*uScale/-mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.15,d); gl_FragColor = vec4(1.0,1.0,1.0,a*0.75); }`,
  });
  const flakes = new THREE.Points(fg, flakeMat);
  flakes.frustumCulled = false;
  scene.add(flakes);

  function updateAmbient(dt, t) {
    seaMat.uniforms.uTime.value = t;
    starMat.uniforms.uTime.value = t;
    auroraMat.uniforms.uTime.value = t;
    for (let i = 0; i < FN; i++) {
      const i3 = i * 3;
      fp[i3 + 1] -= dt * (0.6 + fs[i] * 0.5);
      fp[i3] += Math.sin(t * 0.8 + i) * dt * 0.25;
      if (fp[i3 + 1] < SEA_Y) { fp[i3 + 1] = 13 + Math.random() * 2; fp[i3] = (Math.random() - 0.5) * 26; fp[i3 + 2] = (Math.random() - 0.5) * 26; }
    }
    fAttr.needsUpdate = true;
    boats.forEach((b) => {
      const ph = b.userData.phase;
      b.position.y = SEA_Y + Math.sin(t * 1.3 + ph) * 0.08;
      b.rotation.z = Math.sin(t * 1.1 + ph) * 0.06;
    });
    lanterns.forEach((l) => {
      const ph = l.userData.phase;
      l.position.y = SEA_Y + Math.sin(t * 1.7 + ph) * 0.06;
      l.rotation.y += dt * 0.4;
    });
    (chunks.mini || []).forEach((m) => {
      m.position.y = SEA_Y - 0.12 + Math.sin(t * 1.2 + m.userData.phase) * 0.06;
      m.rotation.y += dt * 0.02;
    });
  }

  return {
    floe, chunks, byRing, chunkAt, iceMat, snowMat, crackSnowMat, seaMat, starMat, flakeMat, boats, glowTex, ringTex, updateAmbient, key,
  };
}
