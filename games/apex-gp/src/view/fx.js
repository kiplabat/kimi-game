// Particles (one draw call): tyre smoke, spray in the wet, sparks, dust and gravel, confetti and the spray
// on the podium. And the rain itself: streaks that fall around the camera.
import * as THREE from "three";

const VS = `attribute float size; attribute vec4 tint; varying vec4 vTint; uniform float uScale;
void main(){ vTint = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(-mv.z, 0.1); gl_Position = projectionMatrix * mv; }`;
const FS = `varying vec4 vTint; void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q); if (d > 0.25) discard; gl_FragColor = vec4(vTint.rgb, vTint.a * smoothstep(0.25, 0.02, d)); }`;

export class FX {
  constructor(scene, max = 3500) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.tint = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.life = new Float32Array(max); this.age = new Float32Array(max); this.grow = new Float32Array(max); this.grav = new Float32Array(max); this.a0 = new Float32Array(max); this.drag = new Float32Array(max);
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); g.setAttribute("tint", new THREE.BufferAttribute(this.tint, 4)); g.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 } } });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
    // rain: short lines in a box that follows the camera
    const R = 1400, rp = new Float32Array(R * 6);
    this.rainSeed = new Float32Array(R * 3);
    for (let i = 0; i < R * 3; i++) this.rainSeed[i] = Math.random();
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0.35, depthWrite: false }));
    this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
    this.t = 0;
  }
  /** One particle. o: { v: [x,y,z], life, size, grow, color: [r,g,b], alpha, gravity, drag } */
  emit(x, y, z, o) {
    if (this.n >= this.max) { // recycle the oldest
      let k = 0, best = -1; for (let i = 0; i < this.n; i += 7) { const f = this.age[i] / this.life[i]; if (f > best) { best = f; k = i; } }
      this.kill(k);
    }
    const i = this.n++, v = o.v ?? [0, 0, 0], c = o.color ?? [1, 1, 1];
    this.pos.set([x, y, z], i * 3); this.vel.set(v, i * 3); this.tint.set([c[0], c[1], c[2], o.alpha ?? 0.5], i * 4);
    this.size[i] = o.size ?? 1; this.life[i] = o.life ?? 1; this.age[i] = 0; this.grow[i] = o.grow ?? 0; this.grav[i] = o.gravity ?? 0; this.a0[i] = o.alpha ?? 0.5; this.drag[i] = o.drag ?? 0;
  }
  kill(i) {
    const j = --this.n; if (i === j) return;
    for (const [a, k] of [[this.pos, 3], [this.vel, 3], [this.tint, 4]]) for (let q = 0; q < k; q++) a[i * k + q] = a[j * k + q];
    for (const a of [this.size, this.life, this.age, this.grow, this.grav, this.a0, this.drag]) a[i] = a[j];
  }
  update(dt, cam, rain = 0, speed = 0, heading = 0) {
    this.t += dt;
    for (let i = this.n - 1; i >= 0; i--) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { this.kill(i); continue; }
      const k = i * 3, dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[k] *= dr; this.vel[k + 2] *= dr; this.vel[k + 1] = this.vel[k + 1] * dr - this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      this.tint[i * 4 + 3] = this.a0[i] * (1 - this.age[i] / this.life[i]);
    }
    this.geo.setDrawRange(0, this.n);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.tint.needsUpdate = true; this.geo.attributes.size.needsUpdate = true;
    this.mat.uniforms.uScale.value = (cam.userData.height ?? 600) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    // rain
    this.rain.visible = rain > 0.03;
    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position.array, n = Math.floor((p.length / 6) * Math.min(1, rain * 1.4)), B = 26, H = 16;
      const wx = -Math.cos(heading) * speed * 0.03, wz = -Math.sin(heading) * speed * 0.03; // streaks lean back when moving
      for (let i = 0; i < n; i++) {
        const sx = this.rainSeed[i * 3], sy = this.rainSeed[i * 3 + 1], sz = this.rainSeed[i * 3 + 2];
        const x = cam.position.x + sx * B * 2 - B, y = cam.position.y + H / 2 - ((sy * H + this.t * 22) % H), z = cam.position.z + sz * B * 2 - B;
        p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z; p[i * 6 + 3] = x + wx; p[i * 6 + 4] = y + 0.7; p[i * 6 + 5] = z + wz;
      }
      this.rain.geometry.setDrawRange(0, n * 2); this.rain.geometry.attributes.position.needsUpdate = true;
      this.rain.material.opacity = 0.18 + 0.3 * rain;
    }
  }
  /** What the cars throw up: smoke when sliding or locked, spray in the wet, dust and stones off the track. */
  cars(cars, wet, dt, cam, clock) {
    this.clockS = clock ?? this.clockS;
    for (const c of cars) {
      if (c.parked || c.cleared) continue;
      const v = Math.abs(c.speed);
      // what a broken car gives off, moving or not: smoke from an engine that has let go (thick at first, then a wisp),
      // carbon and dust where it met the wall, sparks from a rim with no tyre on it or a wing dragging on the road
      if (c.blown !== undefined && c.blown !== null && c.retired) {
        const R = Math.random, age = (this.clockS ?? 0) - c.blown, thick = age < 6 ? 1 : age < 16 ? 0.4 : 0.12, ch0 = Math.cos(c.h), sh0 = Math.sin(c.h);
        if (R() < thick) this.emit(c.x - ch0 * 1.9 + (R() - 0.5) * 0.5, c.y + 0.7, c.z - sh0 * 1.9 + (R() - 0.5) * 0.5, { v: [c.vx * 0.3 + (R() - 0.5) * 1.2, 1.6 + R() * 1.6, c.vz * 0.3 + (R() - 0.5) * 1.2], life: 2.4 + R() * 1.6, size: 1.1, grow: 3.2, color: age < 2.5 ? [0.95, 0.95, 1] : [0.42, 0.44, 0.5], alpha: age < 6 ? 0.5 : 0.3, drag: 0.5 });
        if (age < 1.2 && R() < 0.5) this.emit(c.x - ch0 * 2.2, c.y + 0.35, c.z - sh0 * 2.2, { v: [c.vx * 0.5 + (R() - 0.5) * 4, 1 + R() * 2, c.vz * 0.5 + (R() - 0.5) * 4], life: 0.5, size: 0.3, color: [3.5, 1.6, 0.3], alpha: 1, gravity: 8 });
      }
      if (c.hitWall > 11) { const R = Math.random; for (let k = 0; k < 16; k++) this.emit(c.x + (R() - 0.5) * 2, c.y + 0.4 + R() * 0.5, c.z + (R() - 0.5) * 2, { v: [c.vx * 0.45 + (R() - 0.5) * 12, 2.5 + R() * 6, c.vz * 0.45 + (R() - 0.5) * 12], life: 1.1 + R() * 0.9, size: 0.2 + R() * 0.22, color: k % 3 ? [0.05, 0.05, 0.06] : (c.team?.livery ? hexRgb(c.team.livery[0]) : [0.4, 0.4, 0.4]), alpha: 1, gravity: 13, drag: 0.6 }); for (let k = 0; k < 5; k++) this.emit(c.x + (R() - 0.5) * 2.5, c.y + 0.5, c.z + (R() - 0.5) * 2.5, { v: [(R() - 0.5) * 3, 1 + R(), (R() - 0.5) * 3], life: 1.6, size: 1.6, grow: 4, color: [0.7, 0.7, 0.72], alpha: 0.35 }); }
      if (v > 12 && (c.flat || c.wing > 0.55) && c.surf <= 1 && Math.random() < 0.7) { const R = Math.random, ch0 = Math.cos(c.h), sh0 = Math.sin(c.h), f = c.flat ? (c.flat <= 2 ? 1.6 : -1.7) : 2.3, sd = c.flat ? (c.flat % 2 ? -0.8 : 0.8) : 0; this.emit(c.x + ch0 * f - sh0 * sd, c.y + 0.06, c.z + sh0 * f + ch0 * sd, { v: [c.vx * 0.55 + (R() - 0.5) * 3, 0.8 + R() * 2.2, c.vz * 0.55 + (R() - 0.5) * 3], life: 0.4, size: 0.15, color: [3, 2, 0.6], alpha: 1, gravity: 9 }); }
      if (v < 6) continue;
      const dx = c.x - cam.position.x, dz = c.z - cam.position.z;
      if (dx * dx + dz * dz > 400 * 400) continue;
      const ch = Math.cos(c.h), sh = Math.sin(c.h), bx = c.x - ch * 2.2, bz = c.z - sh * 2.2, r = Math.random;
      if ((c.slide > 2.2 || c.lock) && c.surf <= 1 && r() < 0.6) this.emit(bx + (r() - 0.5) * 1.6, c.y + 0.2, bz + (r() - 0.5) * 1.6, { v: [c.vx * 0.2, 0.8, c.vz * 0.2], life: 0.9, size: 1.2, grow: 3.5, color: [0.85, 0.85, 0.88], alpha: 0.28 });
      if (wet > 0.12 && c.surf <= 1 && r() < Math.min(1, v / 40) * wet * 2.2) this.emit(bx + (r() - 0.5) * 1.8, c.y + 0.3, bz + (r() - 0.5) * 1.8, { v: [c.vx * 0.35 + (r() - 0.5) * 2, 2.2 + r() * 1.5, c.vz * 0.35 + (r() - 0.5) * 2], life: 1.1 + r() * 0.6, size: 1.6, grow: 5 + v * 0.06, color: [0.8, 0.84, 0.9], alpha: 0.22 * Math.min(1, wet * 2), gravity: 2.5, drag: 1.2 });
      if ((c.surf === 2 || c.surf === 3) && r() < 0.7) this.emit(bx + (r() - 0.5) * 1.6, c.y + 0.15, bz + (r() - 0.5) * 1.6, { v: [c.vx * 0.25 + (r() - 0.5) * 3, 1.5 + r() * 2, c.vz * 0.25 + (r() - 0.5) * 3], life: 1.0, size: 1.0, grow: 3, color: c.surf === 3 ? [0.75, 0.68, 0.52] : [0.45, 0.4, 0.28], alpha: 0.4, gravity: 3 });
      if (c.hitWall > 6 || (c.contact > 6 && r() < 0.5)) for (let k = 0; k < 10; k++) this.emit(c.x + (r() - 0.5) * 2, c.y + 0.3, c.z + (r() - 0.5) * 2, { v: [c.vx * 0.5 + (r() - 0.5) * 9, 2 + r() * 5, c.vz * 0.5 + (r() - 0.5) * 9], life: 0.5 + r() * 0.4, size: 0.22, color: [3, 1.8, 0.5], alpha: 1, gravity: 12 });
      // sparks from the floor at speed over a crest or a kerb
      if (v > 78 && c.surf === 1 && r() < 0.5) this.emit(bx, c.y + 0.06, bz, { v: [c.vx * 0.6 + (r() - 0.5) * 4, 1 + r() * 2.5, c.vz * 0.6 + (r() - 0.5) * 4], life: 0.35, size: 0.16, color: [3, 2, 0.6], alpha: 1, gravity: 9 });
      (c.live ?? c).contact = 0; // (on the car itself when this is its stand-in: view/between.js)
    }
  }
  confetti(x, y, z, n = 40, spread = 9) {
    const cols = [[1, 0.8, 0.1], [0.9, 0.15, 0.2], [0.2, 0.5, 1], [0.95, 0.95, 0.95], [0.2, 0.8, 0.4]], r = Math.random;
    for (let k = 0; k < n; k++) this.emit(x + (r() - 0.5) * spread, y + r() * 2, z + (r() - 0.5) * spread, { v: [(r() - 0.5) * 3, -0.6 - r(), (r() - 0.5) * 3], life: 4 + r() * 3, size: 0.2, color: cols[Math.floor(r() * cols.length)], alpha: 1, gravity: 0.5, drag: 0.6 });
  }
  spray(x, y, z, dx, dz, n = 6) {
    const r = Math.random;
    for (let k = 0; k < n; k++) this.emit(x, y, z, { v: [dx * (3 + r() * 3) + (r() - 0.5) * 1.5, 3 + r() * 3, dz * (3 + r() * 3) + (r() - 0.5) * 1.5], life: 0.9 + r() * 0.5, size: 0.14, grow: 0.25, color: [1, 0.98, 0.9], alpha: 0.8, gravity: 9 });
  }
  clear() { this.n = 0; this.geo.setDrawRange(0, 0); }
}
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
