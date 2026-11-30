// People made of a few boxes each: the pit crews (who jack the car, change four wheels and send it away),
// and the podium ceremony (the top three on the steps, trophies, confetti, the spray, a crowd below).
import * as THREE from "three";
import { textAtlas, canvas, tex } from "./geo.js";
import { TEAMS } from "../data/teams.js";
import { ads, crowd } from "kimi/game";

const G = {};
function geos() {
  if (G.torso) return G;
  const box = (w, h, d, y) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, y, 0); return g; };
  G.torso = box(0.44, 0.58, 0.24, 0.29); G.hips = box(0.4, 0.2, 0.22, -0.1);
  G.arm = box(0.11, 0.6, 0.11, -0.3); G.leg = box(0.15, 0.82, 0.15, -0.41);
  G.head = new THREE.SphereGeometry(0.115, 10, 8); G.helmet = new THREE.SphereGeometry(0.15, 10, 8);
  G.cap = new THREE.CylinderGeometry(0.12, 0.125, 0.07, 10); G.peak = box(0.14, 0.02, 0.12, 0);
  G.tyre = new THREE.CylinderGeometry(0.36, 0.36, 0.34, 16); G.tyre.rotateX(Math.PI / 2);
  G.cup = new THREE.LatheGeometry([[0.0, 0], [0.11, 0], [0.11, 0.03], [0.03, 0.06], [0.03, 0.2], [0.1, 0.27], [0.15, 0.42], [0.16, 0.52], [0.13, 0.52], [0.11, 0.4], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  G.bottle = new THREE.CylinderGeometry(0.035, 0.05, 0.3, 8); G.bottle.translate(0, 0.15, 0);
  return G;
}
const mats = new Map();
const mat = (color, rough = 0.8, metal = 0) => { const k = color + "|" + rough + "|" + metal; let m = mats.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); mats.set(k, m); } return m; };

/** A person. o: { suit, trim, skin, helmet: colour | null, cap: colour | null } */
export function figure(o) {
  const g = geos(), root = new THREE.Group(), suit = mat(o.suit), trim = mat(o.trim ?? o.suit);
  const M = (geo, m, x, y, z, parent = root) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; parent.add(q); return q; };
  const body = new THREE.Group(); body.position.y = 0.92; root.add(body);
  M(g.torso, suit, 0, 0, 0, body); M(g.hips, trim, 0, 0, 0, body);
  const head = o.helmet ? M(g.helmet, mat(o.helmet, 0.3, 0.2), 0, 0.72, 0, body) : M(g.head, mat(o.skin ?? "#c89878"), 0, 0.7, 0, body);
  if (o.cap) { M(g.cap, mat(o.cap), 0, 0.8, 0, body); M(g.peak, mat(o.cap), 0, 0.78, 0.14, body); }
  const armL = M(g.arm, suit, -0.28, 0.55, 0, body), armR = M(g.arm, suit, 0.28, 0.55, 0, body);
  const legL = M(g.leg, suit, -0.11, 0.82, 0), legR = M(g.leg, suit, 0.11, 0.82, 0);
  return { root, body, head, armL, armR, legL, legR, t: Math.random() * 10 };
}
/** Poses: 0 stand, crouch (0..1), arms up (0..1). The figure faces its local +z. */
export function pose(f, crouch = 0, armsUp = 0, reach = 0, hop = 0) {
  f.body.position.y = 0.92 - crouch * 0.42 + hop;
  f.body.rotation.x = crouch * 0.5 + reach * 0.3;
  f.legL.rotation.x = -crouch * 1.3; f.legR.rotation.x = crouch * 0.4;
  f.legL.position.y = 0.82 - crouch * 0.42 + hop; f.legR.position.y = 0.82 - crouch * 0.42 + hop;
  f.legL.scale.y = f.legR.scale.y = 1 - crouch * 0.45;
  const a = -armsUp * 2.9 - reach * 1.3;
  f.armL.rotation.x = a; f.armR.rotation.x = a;
  f.armL.rotation.z = -armsUp * 0.3; f.armR.rotation.z = armsUp * 0.3;
}

// ---------------------------------------------------------------------------------------- pit crews
const SPOTS = [ // in the car's frame: [x (forward), z (right), role]
  [1.7, -1.55, "gun"], [1.7, 1.55, "gun"], [-1.7, -1.6, "gun"], [-1.7, 1.6, "gun"],
  [2.25, -1.9, "tyre"], [2.25, 1.9, "tyre"], [-1.1, -1.95, "tyre"], [-1.1, 1.95, "tyre"],
  [3.35, 0, "jack"], [-3.35, 0, "jack"], [0.2, -1.5, "steady"], [0.2, 1.5, "steady"],
];
class Crew {
  constructor(scene) {
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root);
    this.team = null; this.figs = []; this.tyres = []; this.car = null; this.t = 0; this.phase = "idle";
  }
  dress(team) {
    if (this.team === team) return;
    this.team = team;
    for (const f of this.figs) this.root.remove(f.root);
    this.figs = SPOTS.map(([x, z, role]) => { const f = figure({ suit: team.livery[0], trim: team.livery[1], helmet: team.livery[2] === team.livery[0] ? "#222" : team.livery[1] }); f.home = [x, z]; f.role = role; this.root.add(f.root); return f; });
    if (!this.tyres.length) for (let k = 0; k < 8; k++) { const m = new THREE.Mesh(geos().tyre, mat("#141416", 0.9)); m.castShadow = true; this.root.add(m); this.tyres.push(m); }
    this.light = this.light ?? (() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.35), new THREE.MeshBasicMaterial({ color: 0xff0000 })); this.root.add(m); return m; })();
  }
  attend(car, T) {
    this.car = car; this.dress(car.team); this.root.visible = true; this.phase = "wait"; this.t = 0;
    // stand where the car will stop
    const p = T.pos(car.boxS, T.pit.side * T.pit.boxD);
    this.root.position.set(p.x, p.y, p.z); this.root.rotation.y = -p.h;
  }
  update(dt, S) {
    const car = this.car; if (!car) return;
    this.t += dt;
    // the crew works round the car where it actually stands (it is guided onto its marks as it stops)
    if (car.pitState === "stopped") { const k = Math.min(1, dt * 12), r = this.root; r.position.x += (car.x - r.position.x) * k; r.position.z += (car.z - r.position.z) * k; r.position.y += (car.y - r.position.y) * k; let dh = -car.h - r.rotation.y; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; r.rotation.y += dh * k; }
    const stopped = car.pitState === "stopped" && car.svc, gone = car.pitState !== "stopped" && car.pitState !== "box" && car.pitState !== "lane";
    let k = 0; // progress of the service 0..1
    if (stopped) { this.phase = "work"; k = 1 - Math.max(0, car.svc.left) / car.svc.total; this.done = car.svc.done; }
    else if (this.phase === "work") { this.phase = "away"; this.t = 0; }
    if (gone && this.phase === "wait" && this.t > 6) { this.release(); return; }
    if (this.phase === "away" && this.t > 2.5) { this.release(); return; }
    const work = this.phase === "work", lift = work && k > 0.06 && k < 0.92 ? 1 : 0;
    this.lift = (this.lift ?? 0) + (lift - (this.lift ?? 0)) * Math.min(1, dt * 14);
    car.jack = this.lift * 0.075;
    const away = this.phase === "away" ? Math.min(1, this.t / 0.5) : 0;
    for (let i = 0; i < this.figs.length; i++) {
      const f = this.figs[i], [hx, hz] = f.home, side = Math.sign(hz) || 1;
      let x = hx, z = hz, crouch = 0, up = 0, reach = 0;
      if (f.role === "gun") { crouch = work ? 0.9 : 0.6; reach = work && k < 0.85 ? 0.6 + 0.2 * Math.sin(this.t * 40) : 0; up = work && k >= 0.85 ? 1 : 0; z = hz + side * away * 0.8; }
      else if (f.role === "tyre") { const off = work && k < 0.45, on = work && k >= 0.45; z = hz - side * (off ? 0.45 : 0) + side * (on && k > 0.7 ? 0.5 : 0) + side * away; crouch = work ? 0.5 : 0.2; reach = work ? 0.5 : 0; }
      else if (f.role === "jack") { crouch = work ? 0.55 : 0.25; reach = 0.7; x = hx + Math.sign(hx) * ((work ? 0 : 0.9) + away * 1.2); if (this.phase === "away") { z = side * away * 1.6; } }
      else { crouch = work ? 0.3 : 0; reach = work ? 0.8 : 0; z = hz + side * away * 0.7; }
      f.root.position.set(x, 0, z);
      f.root.rotation.y = f.role === "jack" ? (hx > 0 ? Math.PI : 0) + Math.PI / 2 : side > 0 ? Math.PI : 0; // facing the car
      if (f.role === "jack") f.root.rotation.y = hx > 0 ? -Math.PI / 2 : Math.PI / 2;
      pose(f, crouch, up, reach);
    }
    // the wheels: the old ones come off and are carried away, the new ones go on
    const W = [[1.7, -0.79], [1.7, 0.79], [-1.7, -0.76], [-1.7, 0.76]];
    for (let w = 0; w < 4; w++) {
      const [wx, wz] = W[w], side = Math.sign(wz), old = this.tyres[w], neu = this.tyres[w + 4];
      const a = work ? Math.min(1, Math.max(0, (k - 0.12) / 0.3)) : this.phase === "away" ? 1 : 0;   // old tyre moving out
      const b = work ? Math.min(1, Math.max(0, (k - 0.42) / 0.3)) : this.phase === "away" ? 1 : 0;   // new tyre moving in
      old.visible = work && k > 0.12; old.position.set(wx + 0.2, 0.36, wz + side * (0.05 + a * 2.0));
      neu.visible = (this.phase !== "away" && b < 1); neu.position.set(wx + 0.55, 0.36, wz + side * (2.1 - b * 2.05));
    }
    car.wheelsOff = work && k > 0.14 && k < 0.7;
    this.light.position.set(3.6, 2.3, -1.2 * 0 - 0); this.light.material.color.setRGB(work && !this.done ? 6 : 0, work && !this.done ? 0 : 5, 0); this.light.visible = this.phase !== "away";
  }
  release() { if (this.car) { this.car.jack = 0; this.car.wheelsOff = false; this.car.crew = null; } this.car = null; this.root.visible = false; this.phase = "idle"; }
}
export class Crews {
  constructor(scene, n = 3) { this.list = Array.from({ length: n }, () => new Crew(scene)); this.scene = scene; }
  update(dt, S, cam) {
    if (!S.isRace) { for (const c of this.list) if (c.car) c.release(); return; }
    for (const car of S.cars) {
      if (car.crew || car.tm.finish || car.retired) continue;
      if (car.pitState === "lane" || car.pitState === "box" || car.pitState === "stopped" || (car.pitState === "entry" && car.inPit)) { const free = this.list.find((c) => !c.car); if (free) { free.attend(car, S.T); car.crew = free; } }
    }
    for (const c of this.list) c.update(dt, S);
  }
  dispose() { for (const c of this.list) { c.release(); this.scene.remove(c.root); } }
}

// ---------------------------------------------------------------------------------------- the podium
export class Podium {
  /** top: three { driver, team } (winner first). where: a point high above the circuit (so nothing else is in view). */
  constructor(scene, top, title, fx, where = [0, 400, 0]) {
    this.fx = fx; this.t = 0;
    const root = (this.root = new THREE.Group()); root.position.set(...where); scene.add(root);
    const S = THREE.MeshStandardMaterial, white = mat("#aeb2ba", 0.7), dark = mat("#15171b", 0.6), carpet = mat("#1c2030", 0.95);
    const add = (geo, m, x, y, z) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; q.receiveShadow = true; root.add(q); return q; };
    add(new THREE.BoxGeometry(60, 0.4, 30), carpet, 0, -0.2, 0);
    add(new THREE.BoxGeometry(16, 0.5, 5), white, 0, 0.25, 0);
    // the steps: 2 - 1 - 3, seen from the front
    const steps = [[0, 1.2], [-2.6, 0.8], [2.6, 0.55]];
    steps.forEach(([x, h], k) => { add(new THREE.BoxGeometry(2.4, h, 2.2), white, x, 0.5 + h / 2, 0); add(new THREE.BoxGeometry(2.4, 0.5, 0.05), dark, x, 0.5 + h - 0.3, 1.13); });
    // the wall behind: the event's name over the adverts
    const wallC = canvas(1024, 512, (g, W, H) => {
      g.fillStyle = "#0d1020"; g.fillRect(0, 0, W, H); g.fillStyle = "#e0b040"; g.fillRect(0, 94, W, 6);
      g.fillStyle = "#ffffff"; g.font = '800 54px system-ui, "Segoe UI", Arial, sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(title.toUpperCase(), W / 2, 50, W - 60);
      ads.plan(8, "podium").forEach((cr, k) => ads.draw(g, cr, 14 + (k % 4) * 252, 118 + Math.floor(k / 4) * 194, 240, 182));
    });
    this.atlas = { map: tex(wallC, { clamp: true }) };
    add(new THREE.PlaneGeometry(22, 7.5), new S({ map: this.atlas.map, roughness: 0.7 }), 0, 4.2, -2.6);
    add(new THREE.BoxGeometry(22.6, 8, 0.3), dark, 0, 4, -2.8);
    // numbers on the steps
    const nums = textAtlas(["1", "2", "3"].map((t) => ({ text: t, bg: "#15171b", fg: "#ffffff" })), { w: 64, rh: 64 });
    steps.forEach(([x, h], k) => { const g = new THREE.PlaneGeometry(0.42, 0.42), [v0, v1] = nums.row(k), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) > 0.5 ? v1 : v0); add(g, new S({ map: nums.map, roughness: 0.8 }), x, 0.5 + h - 0.3, 1.16); });
    this.nums = nums;
    // the three, in their team's overalls and a cap
    this.figs = top.slice(0, 3).map((e, k) => {
      const f = figure({ suit: e.team.livery[0], trim: e.team.livery[1], cap: e.team.livery[1], skin: ["#c89878", "#8a5a3c", "#e8c4a0", "#5a3a28", "#d8a880"][(e.driver.no ?? k) % 5] });
      f.root.position.set(steps[k][0], 0.5 + steps[k][1], 0.1); root.add(f.root);
      f.cup = new THREE.Mesh(geos().cup, mat(["#e8c040", "#c9ccd2", "#c08040"][k], 0.2, 0.9)); f.cup.scale.setScalar(k === 0 ? 1.25 : 1); root.add(f.cup);
      f.bottle = new THREE.Mesh(geos().bottle, mat("#1d5a2a", 0.3, 0.2)); root.add(f.bottle);
      f.k = k;
      return f;
    });
    // the winning team's people below, and a crowd behind them
    this.fans = [];
    for (let k = 0; k < 26; k++) { const t = k < 12 ? top[0].team : TEAMS[Math.floor(Math.random() * TEAMS.length)]; const f = figure({ suit: t.livery[0], trim: t.livery[1], cap: k % 3 ? t.livery[1] : null, skin: ["#c89878", "#8a5a3c", "#e8c4a0", "#5a3a28"][Math.floor(Math.random() * 4)] }); f.root.position.set(-9 + (k % 13) * 1.5 + (Math.random() - 0.5) * 1.1, 0, 6.5 + Math.floor(k / 13) * 1.4 + (Math.random() - 0.5) * 0.7); f.root.scale.setScalar(0.92 + Math.random() * 0.16); f.root.rotation.y = Math.PI; root.add(f.root); this.fans.push(f); }
    const cg = new THREE.PlaneGeometry(60, 9), cu = Math.floor(Math.random() * 64) / 64; for (let k = 0; k < 4; k++) cg.attributes.uv.setX(k, cu + cg.attributes.uv.getX(k) * 2);
    this.crowdMat = crowd.material();
    const people = add(cg, this.crowdMat, 0, 3.2, 13.5); people.rotation.y = Math.PI; people.rotation.x = 0.5;
    this.lights = [new THREE.PointLight(0xfff0d8, 22, 40), new THREE.PointLight(0xd8e8ff, 14, 40)];
    this.lights[0].position.set(-6, 8, 8); this.lights[1].position.set(7, 7, 7); root.add(...this.lights);
    this.where = where;
  }
  /** Advance the ceremony and place the camera. */
  update(dt, cam) {
    const t = (this.t += dt), [ox, oy, oz] = this.where;
    crowd.update(this.crowdMat, dt, 0.95, 0);
    for (const f of this.figs) {
      const k = f.k, arrive = Math.min(1, Math.max(0, (t - 0.6 - k * 0.5) / 1.2));
      const cheer = t > 4 + k * 0.4 && t < 9 ? 1 : t > 16 ? 0.5 + 0.5 * Math.sin(t * 5 + k) : 0, hop = cheer > 0 ? Math.abs(Math.sin(t * 6 + k * 1.3)) * 0.12 * cheer : 0;
      pose(f, 0, t > 9 && t < 16 ? 0.55 : cheer, 0, hop);
      f.root.visible = arrive > 0;
      // the trophy is lifted, then put down for the spray
      const lift = t > 4.5 + k * 0.4 && t < 9, x = f.root.position.x, y = f.root.position.y;
      f.cup.position.set(x + (lift ? 0 : 0.55), y + (lift ? 2.05 + hop : 0), lift ? 0.25 : 0.7);
      const spray = t > 10 && t < 16;
      f.bottle.visible = t > 9.3; f.bottle.position.set(x + 0.2, y + (spray ? 1.5 : 0.02), spray ? 0.45 : 0.7);
      f.bottle.rotation.z = spray ? Math.sin(t * 9 + k) * 0.5 - 1.0 * (k === 1 ? -1 : 1) : 0;
      if (spray && Math.random() < 0.8) { const dir = k === 0 ? (Math.sin(t * 2) > 0 ? 1 : -1) : k === 1 ? 1 : -1; this.fx.spray(ox + x + 0.2, oy + y + 1.75, oz + 0.45, dir * (0.6 + 0.4 * Math.sin(t * 3)), 0.25); }
    }
    for (const f of this.fans) { const h = Math.abs(Math.sin(t * 5 + f.t)) * 0.14; pose(f, 0, 0.6 + 0.4 * Math.sin(t * 3 + f.t), 0, h); }
    if (t > 3.5 && Math.random() < 0.7) this.fx.confetti(ox + (Math.random() - 0.5) * 12, oy + 8, oz + (Math.random() - 0.5) * 4, 3, 5);
    // the camera: wide, then each driver, then wide again
    const shots = [[0, 4.2, 15, 0, 2.2, 0, 38], [0, 2.9, 5.2, 0, 2.5, 0, 30], [-3.6, 2.6, 5, -2.6, 2.2, 0, 30], [3.6, 2.4, 5, 2.6, 2.0, 0, 30], [5, 3.4, 9, 0, 2.2, 0, 36], [-6, 3.0, 8.5, 0, 2.4, 0, 34]];
    const i = t < 3.5 ? 0 : t < 6 ? 1 : t < 7.5 ? 2 : t < 9 ? 3 : t < 16 ? 4 : 5, s = shots[i], drift = Math.sin(t * 0.3) * 0.5;
    cam.position.set(ox + s[0] + drift, oy + s[1], oz + s[2] - (i === 0 ? t * 0.5 : 0));
    cam.lookAt(ox + s[3], oy + s[4], oz + s[5]);
    if (cam.fov !== s[6]) { cam.fov = s[6]; cam.updateProjectionMatrix(); }
    return t;
  }
  dispose(scene) { scene.remove(this.root); this.atlas.map.dispose(); this.nums.map.dispose(); this.root.traverse((o) => { if (o.geometry && !Object.values(geos()).includes(o.geometry)) o.geometry.dispose(); }); }
}
