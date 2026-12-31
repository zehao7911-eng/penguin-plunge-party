import * as THREE from '../vendor/three.module.min.js';

// GPU-light additive particle system: fireworks, rocket trails, sparkles and the
// finale "2027" sky formation. One draw call, CPU-simulated ring buffer.

const F_TWINKLE = 1, F_TRAIL = 2, F_HOME = 4, F_STROBE = 8;

export class Sparks {
  constructor(scene, max = 6500, trailSink = null) {
    this.trailSink = trailSink;
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.age = new Float32Array(max);
    this.life = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.base = new Float32Array(max);
    this.flags = new Uint8Array(max);
    this.trailT = new Float32Array(max);
    this.home = new Float32Array(max * 6);
    this.homeT = new Float32Array(max * 2);
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('aColor', this.aCol);
    g.setAttribute('aSize', this.aSize);
    g.setAttribute('aAlpha', this.aAlpha);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uScale;
        varying vec3 vC; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(96.0, aSize * uScale / max(0.1, -mv.z));
          gl_Position = projectionMatrix * mv; vC = aColor; vA = aAlpha; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ vec2 p = gl_PointCoord - 0.5; float d = length(p) * 2.0;
          if (d > 1.0) discard;
          float core = 1.0 - d; float a = core * core;
          vec3 c = vC + vec3(1.0) * pow(core, 5.0) * 0.85;
          gl_FragColor = vec4(c, a * vA); }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, c, size, life, drag = 1.6, grav = 2.0, flags = 0) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
    this.base[i] = size; this.size[i] = size;
    this.age[i] = 0; this.life[i] = life;
    this.drag[i] = drag; this.grav[i] = grav;
    this.flags[i] = flags; this.trailT[i] = 0;
    this.alpha[i] = 1;
    return i;
  }

  spawnHoming(sx, sy, sz, tx, ty, tz, c, size, travel, hold) {
    const i = this.spawn(sx, sy, sz, 0, 0, 0, c, size, travel + hold + 3, 0, 0, F_HOME | F_TWINKLE);
    this.home.set([sx, sy, sz, tx, ty, tz], i * 6);
    this.homeT[i * 2] = travel;
    this.homeT[i * 2 + 1] = hold;
    return i;
  }

  clear() {
    this.life.fill(0);
    this.alpha.fill(0);
    this.size.fill(0);
    this.aAlpha.needsUpdate = true;
    this.aSize.needsUpdate = true;
  }

  update(dt, time) {
    const tc = new THREE.Color();
    for (let i = 0; i < this.max; i++) {
      const life = this.life[i];
      if (life <= 0) continue;
      const age = (this.age[i] += dt);
      const i3 = i * 3;
      if (age >= life) {
        this.life[i] = 0; this.alpha[i] = 0; this.size[i] = 0;
        continue;
      }
      const fl = this.flags[i];
      if (fl & F_HOME) {
        const tr = this.homeT[i * 2], hold = this.homeT[i * 2 + 1];
        const h = i * 6;
        if (age < tr) {
          const u = age / tr;
          const e = 1 - Math.pow(1 - u, 3);
          this.pos[i3] = this.home[h] + (this.home[h + 3] - this.home[h]) * e;
          this.pos[i3 + 1] = this.home[h + 1] + (this.home[h + 4] - this.home[h + 1]) * e + Math.sin(u * Math.PI) * 1.4;
          this.pos[i3 + 2] = this.home[h + 2] + (this.home[h + 5] - this.home[h + 2]) * e;
          if (Math.random() < 0.18) {
            tc.setRGB(this.col[i3] * 0.8, this.col[i3 + 1] * 0.8, this.col[i3 + 2] * 0.8);
            (this.trailSink || this).spawn(this.pos[i3], this.pos[i3 + 1], this.pos[i3 + 2], 0, -0.2, 0, tc, this.base[i] * 0.55, 0.45, 2, 0.4, 0);
          }
          this.alpha[i] = 1;
        } else if (age < tr + hold) {
          this.pos[i3] = this.home[h + 3] + Math.sin(time * 3 + i) * 0.015;
          this.pos[i3 + 1] = this.home[h + 4] + Math.cos(time * 2.6 + i) * 0.015;
          this.alpha[i] = 0.7 + 0.3 * Math.sin(time * 18 + i * 1.7);
        } else {
          this.flags[i] = F_TWINKLE | F_TRAIL;
          this.vel[i3] = (Math.random() - 0.5) * 0.6;
          this.vel[i3 + 1] = Math.random() * 0.4;
          this.vel[i3 + 2] = (Math.random() - 0.5) * 0.6;
          this.grav[i] = 1.1; this.drag[i] = 1.3;
          this.age[i] = 0; this.life[i] = 1.6 + Math.random() * 0.8;
        }
        this.size[i] = this.base[i];
        continue;
      }
      const k = Math.exp(-this.drag[i] * dt);
      this.vel[i3] *= k; this.vel[i3 + 1] = this.vel[i3 + 1] * k - this.grav[i] * dt; this.vel[i3 + 2] *= k;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const u = age / life;
      let a = 1 - Math.pow(u, 2.2);
      if ((fl & F_TWINKLE) && u > 0.35) a *= 0.45 + 0.55 * (Math.sin(time * 38 + i * 2.3) > 0 ? 1 : 0.2);
      if (fl & F_STROBE) a *= Math.sin(time * 55 + i) > 0.2 ? 1 : 0.05;
      this.alpha[i] = a;
      this.size[i] = this.base[i] * (1 - u * 0.4);
      if (fl & F_TRAIL) {
        this.trailT[i] += dt;
        if (this.trailT[i] > 0.04) {
          this.trailT[i] = 0;
          tc.setRGB(this.col[i3] * 0.65, this.col[i3 + 1] * 0.55, this.col[i3 + 2] * 0.45);
          (this.trailSink || this).spawn(this.pos[i3], this.pos[i3 + 1], this.pos[i3 + 2], 0, 0, 0, tc, this.base[i] * 0.5, 0.5 * (1 - u) + 0.15, 3, 0.5, 0);
        }
      }
    }
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
    this.aSize.needsUpdate = true;
    this.aAlpha.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
export class Fireworks {
  constructor(scene, camera, glowTex) {
    this.scene = scene;
    this.camera = camera;
    this.sparks = new Sparks(scene, 9000);
    this.formation = new Sparks(scene, 720, this.sparks);
    this.c = new THREE.Color();
    this.right = new THREE.Vector3();
    this.up = new THREE.Vector3();
    this.flashes = [];
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.visible = false;
      s.renderOrder = 6;
      scene.add(s);
      this.flashes.push({ s, t: 9, size: 1, dur: 0.5 });
    }
    this.flashCursor = 0;
    this.lights = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 16, 1.4);
      scene.add(l);
      this.lights.push(l);
    }
    this.lightCursor = 0;
  }

  setScale(v) { this.sparks.material.uniforms.uScale.value = v; this.formation.material.uniforms.uScale.value = v; }

  camBasis() {
    this.camera.updateMatrixWorld();
    this.right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    this.up.setFromMatrixColumn(this.camera.matrixWorld, 1);
  }

  flash(p, color, size = 3, dur = 0.5, light = 0) {
    const f = this.flashes[this.flashCursor];
    this.flashCursor = (this.flashCursor + 1) % this.flashes.length;
    f.s.position.copy(p);
    f.s.material.color.set(color);
    f.s.visible = true;
    f.t = 0; f.size = size; f.dur = dur;
    if (light > 0) {
      const l = this.lights[this.lightCursor];
      this.lightCursor = (this.lightCursor + 1) % this.lights.length;
      l.position.copy(p);
      l.color.set(color);
      l.intensity = light;
    }
  }

  burst(type, p, colors, scale = 1) {
    const S = this.sparks;
    const c = this.c;
    const pick = (k) => c.setHex(colors[k % colors.length]);
    this.camBasis();
    const sp = 3.1 * scale;
    if (type === 'ring' || type === 'heart') {
      // planar bursts facing the camera
      const n = type === 'ring' ? 70 : 80;
      const tilt = (Math.random() - 0.5) * 0.6;
      for (let k = 0; k < n; k++) {
        const t = (k / n) * Math.PI * 2;
        let x, y;
        if (type === 'ring') { x = Math.cos(t); y = Math.sin(t) * Math.cos(tilt); }
        else { x = Math.pow(Math.sin(t), 3); y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16; }
        const vx = (this.right.x * x + this.up.x * y) * sp;
        const vy = (this.right.y * x + this.up.y * y) * sp;
        const vz = (this.right.z * x + this.up.z * y) * sp;
        pick(type === 'heart' ? 0 : k % 2);
        S.spawn(p.x, p.y, p.z, vx, vy, vz, c, 0.17 * scale, 1.3 + Math.random() * 0.3, 1.7, 0.9, F_TWINKLE);
      }
      for (let k = 0; k < 26; k++) this._sphereSpark(p, sp * 0.45, colors[colors.length - 1], 0.12 * scale, 0.9, F_TWINKLE);
    } else if (type === 'palm') {
      const arms = 9;
      for (let a = 0; a < arms; a++) {
        const th = (a / arms) * Math.PI * 2;
        const dir = new THREE.Vector3(Math.cos(th) * 0.8, 0.55 + Math.random() * 0.3, Math.sin(th) * 0.8).normalize();
        for (let k = 0; k < 7; k++) {
          const v = sp * (0.55 + k * 0.08);
          pick(a);
          S.spawn(p.x, p.y, p.z, dir.x * v, dir.y * v, dir.z * v, c, (0.22 - k * 0.015) * scale, 1.5, 1.4, 2.2, k === 6 ? F_TRAIL : 0);
        }
      }
    } else if (type === 'willow') {
      for (let k = 0; k < 85; k++) this._sphereSpark(p, sp * 0.85, k % 3 === 0 ? colors[1] : 0xffc65a, 0.15 * scale, 2.3 + Math.random() * 0.5, F_TRAIL | F_TWINKLE, 2.4, 1.1);
    } else if (type === 'mega') {
      for (let k = 0; k < 140; k++) this._sphereSpark(p, sp * 1.25, colors[k % colors.length], 0.19 * scale, 1.7 + Math.random() * 0.4, k % 4 === 0 ? F_TRAIL : F_TWINKLE);
      for (let k = 0; k < 60; k++) this._sphereSpark(p, sp * 0.5, 0xffffff, 0.1 * scale, 1.4, F_STROBE);
    } else if (type === 'glitter') {
      for (let k = 0; k < 40; k++) this._sphereSpark(p, sp * 0.35, 0xffffff, 0.09 * scale, 0.9 + Math.random() * 0.5, F_STROBE, 1.5, 0.3);
      return;
    } else {
      // peony / chrysanthemum
      const trail = type === 'chrys';
      const n = trail ? 90 : 110;
      for (let k = 0; k < n; k++) this._sphereSpark(p, sp, colors[k % 2], 0.17 * scale, 1.2 + Math.random() * 0.4, trail ? (k % 2 === 0 ? F_TRAIL : F_TWINKLE) : (k % 5 === 0 ? F_TWINKLE : 0));
      for (let k = 0; k < 24; k++) this._sphereSpark(p, sp * 0.45, colors[2 % colors.length], 0.13 * scale, 0.9, F_TWINKLE);
    }
    this.flash(p, colors[0], 4.2 * scale, 0.45, 26 * scale);
  }

  _sphereSpark(p, speed, hex, size, life, flags, drag = 1.65, grav = 1.6) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    const v = speed * (0.82 + Math.random() * 0.18);
    this.c.setHex(hex);
    this.sparks.spawn(p.x, p.y, p.z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, this.c, size, life, drag, grav, flags);
  }

  // small fountain spray (held notes, lava)
  fountain(p, hex, count = 4, speed = 2.2, spread = 0.6, dir = null) {
    for (let k = 0; k < count; k++) {
      const d = dir ? dir.clone() : new THREE.Vector3(0, 1, 0);
      d.x += (Math.random() - 0.5) * spread;
      d.y += Math.random() * 0.2;
      d.z += (Math.random() - 0.5) * spread;
      d.normalize().multiplyScalar(speed * (0.7 + Math.random() * 0.5));
      this.c.setHex(hex);
      this.sparks.spawn(p.x, p.y, p.z, d.x, d.y, d.z, this.c, 0.08 + Math.random() * 0.05, 0.6 + Math.random() * 0.4, 1.4, 3.2, F_TWINKLE);
    }
  }

  trail(p, hex, size = 0.12) {
    this.c.setHex(hex);
    this.sparks.spawn(p.x + (Math.random() - 0.5) * 0.03, p.y, p.z + (Math.random() - 0.5) * 0.03, (Math.random() - 0.5) * 0.25, -0.3, (Math.random() - 0.5) * 0.25, this.c, size, 0.45, 2.5, 0.6, 0);
  }

  fizzle(p) {
    for (let k = 0; k < 14; k++) this._sphereSpark(p, 0.9, 0x8a86a8, 0.07, 0.6, 0, 2, 2.5);
  }

  homing(from, to, hex, size, travel, hold) {
    this.c.setHex(hex);
    this.formation.spawnHoming(from.x, from.y, from.z, to.x, to.y, to.z, this.c, size, travel, hold);
  }

  clear() {
    this.sparks.clear();
    this.formation.clear();
    this.flashes.forEach((f) => { f.t = 9; f.s.visible = false; });
    this.lights.forEach((l) => { l.intensity = 0; });
  }

  update(dt, time) {
    this.sparks.update(dt, time);
    this.formation.update(dt, time);
    for (const f of this.flashes) {
      if (f.t > f.dur) { f.s.visible = false; continue; }
      f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      const s = f.size * (0.45 + 0.55 * Math.min(1, f.t / 0.07));
      f.s.scale.set(s, s, 1);
      f.s.material.opacity = (1 - u) * (1 - u) * 0.95;
    }
    for (const l of this.lights) l.intensity *= Math.exp(-dt * 5.5);
  }
}
