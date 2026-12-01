// The marshals. A car that cannot go on is reached by three of them and a recovery vehicle, hooked up, lifted and
// taken behind the barrier (sim/session.js decides when: car.rec). Pieces left on the track are swept up by two
// more. Their timing is the session's; this only shows it.
import * as THREE from "three";
import { figure, pose } from "./people.js";

const ORANGE = "#ff6a13", WHITE = "#f4f4f4";
function truck() {
  const g = new THREE.Group(), M = (w, h, d, x, y, z, col, parent = g) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  M(4.6, 0.5, 2.1, 0, 0.75, 0, "#d9a400"); M(1.5, 1.3, 2.0, 1.5, 1.6, 0, "#e8b400"); M(1.2, 0.6, 1.7, 1.55, 1.75, 0, "#1c2430");
  for (const [x, z] of [[1.5, 1.05], [1.5, -1.05], [-1.4, 1.05], [-1.4, -1.05]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 14), new THREE.MeshStandardMaterial({ color: "#15171a", roughness: 0.9 })); w.rotation.x = Math.PI / 2; w.position.set(x, 0.5, z); g.add(w); }
  // the crane: a mast, an arm that swings up, and a hook line
  M(0.3, 2.6, 0.3, -1.2, 2.3, 0, "#444a52");
  const arm = new THREE.Group(); arm.position.set(-1.2, 3.5, 0); g.add(arm); M(4.2, 0.24, 0.24, -2.0, 0, 0, "#444a52", arm);
  const line = M(0.05, 1.5, 0.05, -4.05, -0.75, 0, "#101010", arm);
  const lamp = M(0.3, 0.2, 0.3, 1.5, 2.36, 0, "#ff9a00"); lamp.material = new THREE.MeshBasicMaterial({ color: 0xffa000 });
  return { root: g, arm, line, lamp };
}
export class Marshals {
  constructor(scene) { this.scene = scene; this.jobs = new Map(); this.sweeps = new Map(); this.t = 0; }
  people(n) { return Array.from({ length: n }, () => { const f = figure({ suit: ORANGE, trim: WHITE, helmet: null, cap: ORANGE }); this.scene.add(f.root); return f; }); }
  /** views: the cars' views, in the session's order (a lifted car is raised and carried by moving its view). */
  update(dt, S, views, T) {
    this.t += dt;
    // ---- stranded cars
    S.cars.forEach((car, k) => {
      const rec = car.rec; let job = this.jobs.get(car);
      if (!rec) { if (job) this.drop(car); return; }
      if (!job) { const tr = truck(); this.scene.add(tr.root); job = { tr, crew: this.people(3) }; this.jobs.set(car, job); }
      const u = Math.min(1.25, (S.t - rec.t0) / rec.len), side = rec.side, i = car.i, hh = T.h[i], nx = -Math.sin(hh) * side, nz = Math.cos(hh) * side; // towards the nearer wall
      const wall = (side > 0 ? T.limR[i] : T.limL[i]) - 0.2, off = wall - Math.abs(car.d), out = Math.max(2.5, off);
      // the truck drives in along the wall, stops beside the car, lifts it, and backs away with it
      const arrive = Math.min(1, u / 0.3), lift = Math.max(0, Math.min(1, (u - 0.42) / 0.2)), away = Math.max(0, Math.min(1, (u - 0.68) / 0.32));
      // the truck backs up to the car from ahead until its crane arm is over it, lifts, and takes it to the barrier
      const fx = Math.cos(hh), fz = Math.sin(hh), ahead = 5.3 + (1 - arrive) * 34 + away * 9, across = away * (out + 1.6);
      const tx = car.x + fx * ahead + nx * across, tz = car.z + fz * ahead + nz * across;
      job.tr.root.position.set(tx, car.y, tz); job.tr.root.rotation.y = -hh; job.tr.arm.rotation.z = -lift * 0.12; job.tr.lamp.visible = Math.floor(this.t * 5) % 2 === 0;
      job.tr.root.visible = !car.cleared || u < 1.2;
      const v = views[k];
      if (v && !car.cleared && lift > 0) { // hooked up: off the ground under the arm, and away with the truck
        v.root.position.set(tx - fx * 5.3, car.y + lift * 1.25, tz - fz * 5.3);
        v.root.rotation.x += Math.sin(this.t * 1.7) * 0.02 * lift;
      }
      job.tr.line.scale.y = 1 + lift * 0.4;
      job.crew.forEach((f, q) => {
        // from the wall to the car, round it while it is hooked up, then back
        const a = (q / 3) * Math.PI * 2 + 0.6, there = Math.min(1, u / 0.26), back = away, r = 2.6;
        const hx = car.x + Math.cos(a) * r, hz = car.z + Math.sin(a) * r, wx = car.x + nx * (out + 1.2) + Math.cos(hh) * (q - 1) * 2.5, wz = car.z + nz * (out + 1.2) + Math.sin(hh) * (q - 1) * 2.5;
        const w = there * (1 - back), x = wx + (hx - wx) * w, z = wz + (hz - wz) * w, moving = (there < 1 && u < 0.3) || (back > 0 && back < 1);
        f.root.position.set(x, car.y, z); f.root.rotation.y = Math.atan2(car.x - x, car.z - z) + (back > 0 ? Math.PI : 0);
        pose(f, moving ? 0 : 0.25, lift > 0 && lift < 1 && q === 0 ? 1 : 0, !moving && lift < 1 ? 0.6 : 0, moving ? Math.abs(Math.sin(this.t * 9 + q)) * 0.5 : 0);
        f.root.visible = job.tr.root.visible;
      });
      if (car.cleared && u >= 1.2) this.drop(car);
    });
    for (const car of [...this.jobs.keys()]) if (!S.cars.includes(car)) this.drop(car);
    // ---- debris: the pieces, and two marshals with brushes for the second half of its time
    const live = new Set(S.debris ?? []);
    for (const d of live) {
      let sw = this.sweeps.get(d.t + "|" + d.s);
      if (!sw) {
        const bits = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: "#0c0d10", roughness: 0.5 }), m2 = new THREE.MeshStandardMaterial({ color: d.from?.team?.livery?.[0] ?? "#666", roughness: 0.5 });
        const p = T.pos(d.s, d.d);
        for (let q = 0; q < 6 + d.n * 3; q++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.12 + Math.random() * 0.4, 0.03, 0.08 + Math.random() * 0.25), q % 3 ? m : m2); b.position.set(p.x + (Math.random() - 0.5) * 7, p.y + 0.03, p.z + (Math.random() - 0.5) * 7); b.rotation.y = Math.random() * 6; bits.add(b); }
        this.scene.add(bits); sw = { bits, crew: this.people(2), p, i: p.i, side: d.d >= 0 ? 1 : -1 }; this.sweeps.set(d.t + "|" + d.s, sw); sw.d = d;
      }
      const u = (S.t - d.t) / Math.max(1, d.until - d.t), work = Math.max(0, Math.min(1, (u - 0.45) / 0.45)), hh = T.h[sw.i], nx = -Math.sin(hh) * sw.side, nz = Math.cos(hh) * sw.side, wall = (sw.side > 0 ? T.limR[sw.i] : T.limL[sw.i]) - Math.abs(d.d);
      sw.bits.children.forEach((b, q) => { b.visible = q / sw.bits.children.length >= work; });
      sw.crew.forEach((f, q) => {
        const on = u > 0.4, w = on ? Math.min(1, (u - 0.4) / 0.12) * (u > 0.92 ? Math.max(0, 1 - (u - 0.92) / 0.08) : 1) : 0;
        const x = sw.p.x + nx * wall * (1 - w) + Math.cos(hh) * (q ? 1.6 : -1.6) + Math.sin(this.t * 2 + q) * 0.6 * w, z = sw.p.z + nz * wall * (1 - w) + Math.sin(hh) * (q ? 1.6 : -1.6) + Math.cos(this.t * 2 + q) * 0.6 * w;
        f.root.position.set(x, sw.p.y, z); f.root.rotation.y = this.t * 1.3 + q * 2; f.root.visible = on;
        pose(f, 0.35, 0, 0.7 + 0.2 * Math.sin(this.t * 8 + q), 0);
      });
    }
    for (const [key, sw] of this.sweeps) if (!live.has(sw.d)) { this.scene.remove(sw.bits); for (const f of sw.crew) this.scene.remove(f.root); this.sweeps.delete(key); }
  }
  drop(car) { const j = this.jobs.get(car); if (!j) return; this.scene.remove(j.tr.root); for (const f of j.crew) this.scene.remove(f.root); this.jobs.delete(car); }
  dispose() { for (const c of [...this.jobs.keys()]) this.drop(c); for (const [, sw] of this.sweeps) { this.scene.remove(sw.bits); for (const f of sw.crew) this.scene.remove(f.root); } this.sweeps.clear(); }
}
