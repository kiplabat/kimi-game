// Kimi Lab: the 3D view. Draws only when something changes (or when trails or a rotor move), so an ordinary laptop
// stays cool. If the computer has no WebGL at all, `ok` is false and the flat views take over.
import * as THREE from "three"; import { RAMPS } from "./colour.js"; import { calm, fill, h, isShown } from "./dom.js";

/** A mesh as three.js geometry with creases kept sharp; split until no edge is longer than `fine` (for colouring). */
export function geometry({ pos, idx, col }, fine = 0) {
  let tri = []; for (let t = 0; t < idx.length; t += 3) tri.push([0, 1, 2].map((k) => [pos[idx[t + k] * 3], pos[idx[t + k] * 3 + 1], pos[idx[t + k] * 3 + 2]]));
  if (fine) for (let pass = 0; pass < 9 && tri.length < 90000; pass++) { const next = []; let cut = false; for (const [a, b, c] of tri) { const d = [dist(a, b), dist(b, c), dist(c, a)], m = Math.max(...d); if (m <= fine) { next.push([a, b, c]); continue; } cut = true; const i = d.indexOf(m), v = [[a, b, c], [b, c, a], [c, a, b]][i], q = [0, 1, 2].map((k) => (v[0][k] + v[1][k]) / 2); next.push([v[0], q, v[2]], [q, v[1], v[2]]); } tri = next; if (!cut) break; }
  const P = new Float32Array(tri.length * 9), N = new Float32Array(tri.length * 9), at = new Map(), fn = tri.map(([a, b, c]) => { const e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]); return [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; }), unit = fn.map((n) => { const m = Math.hypot(...n) || 1; return n.map((v) => v / m); }), key = (p) => `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)}`;
  tri.forEach((t, i) => t.forEach((p) => { const k = key(p); let l = at.get(k); if (!l) at.set(k, l = []); l.push(i); }));
  tri.forEach((t, i) => t.forEach((p, j) => { let x = 0, y = 0, z = 0; for (const o of at.get(key(p))) if (unit[o][0] * unit[i][0] + unit[o][1] * unit[i][1] + unit[o][2] * unit[i][2] > 0.78) { x += fn[o][0]; y += fn[o][1]; z += fn[o][2]; } const m = Math.hypot(x, y, z) || 1; P.set(p, i * 9 + j * 3); N.set([x / m, y / m, z / m], i * 9 + j * 3); }));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); if (col && !fine) { const C = new Float32Array(idx.length * 3); for (let i = 0; i < idx.length; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = (col[idx[i] * 3 + k] / 255) ** 2.2; g.setAttribute("color", new THREE.BufferAttribute(C, 3)); } return g;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const PI = Math.PI, LOOKS = [["Corner", -2.2, 0.36], ["Front", PI, 0.02], ["Back", 0, 0.02], ["Left side", -PI / 2, 0.02], ["Right side", PI / 2, 0.02], ["Above", -PI / 2, 1.55], ["Underneath", -PI / 2, -1.55], ["Low, from the front", -2.6, -0.25]];
export class Viewer {
  constructor(el) {
    this.el = el; this.moving = new Set(); this.ok = true; this.clock = performance.now(); this.loop = this.loop.bind(this);
    try { this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); } catch { this.ok = false; return; }
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); el.append(this.r.domElement); const c = this.canvas = this.r.domElement; c.setAttribute("role", "img"); c.setAttribute("aria-label", "3D view. Drag to turn, scroll to zoom, right-drag to move, double-click to centre on a spot."); c.tabIndex = 0;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(32, 1, 0.01, 5000); this.cam.up.set(0, 0, 1); this.root = new THREE.Group(); this.scene.add(this.root);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb4bd, 1.9)); const s = new THREE.DirectionalLight(0xffffff, 2.1); s.position.set(-4, -6, 9); this.scene.add(s); const b = new THREE.DirectionalLight(0xcfe6f2, 0.8); b.position.set(6, 5, 2); this.scene.add(b);
    this.at = new THREE.Vector3(); this.az = -2.2; this.el2 = 0.36; this.dist = 8; this.drag();
    this.obs = new ResizeObserver(() => this.size()); this.obs.observe(el); this.size(); this.tools(); el.append(this.bar);
  }
  /** The buttons every 3D picture has: nearer, further, where to look from, and what to turn around. */
  tools() {
    const b = this.bar ||= h("div", { class: "viewtools", role: "toolbar", "aria-label": "View" }), t = (label, text, on, o = {}) => h("button", { title: label, "aria-label": label, onclick: on, ...o }, text), pic = (d) => h("svg", { viewBox: "0 0 20 20", "aria-hidden": "true" }, h("path", { d })); this.told = () => this.tools();
    fill(b, t("Nearer", "+", () => this.zoom(0.75)), t("Further away", "−", () => this.zoom(1.33)), t("See all of it", "All", () => this.fit ? this.fit() : this.home && this.frame(...this.home), { class: "word" }), h("span", { class: "sep" }),
      t("Centre on a spot: press, then click the spot. A double-click does the same.", [pic("M10 2v4M10 14v4M2 10h4M14 10h4M10 6.5a3.5 3.5 0 1 0 .01 0"), this.aim ? "Now click a spot" : ""], () => { this.aim = !this.aim; this.canvas.style.cursor = this.aim ? "crosshair" : ""; this.tools(); }, { "aria-pressed": String(!!this.aim) }),
      t("Move the picture by dragging. Dragging with the right button does the same.", pic("M10 2v16M2 10h16M10 2 7.5 4.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5"), () => { this.hand = !this.hand; this.canvas.style.cursor = this.hand ? "move" : ""; this.tools(); }, { "aria-pressed": String(!!this.hand) }), h("span", { class: "sep" }),
      h("select", { "aria-label": "Look from", title: "Look from", onchange: (e) => { const q = LOOKS[e.target.value]; if (q) this.look(q[1], q[2]); e.target.value = ""; } }, h("option", { value: "" }, "Look from"), LOOKS.map((q, i) => h("option", { value: i }, q[0])))); if (!this.aim && !this.hand) this.canvas.style.cursor = "";
  }
  show(on) { if (!this.ok) return; this.canvas.style.display = on ? "" : "none"; this.bar.hidden = !on; }
  size() { const w = this.el.clientWidth || 2, h = this.el.clientHeight || 2; this.r.setSize(w, h, false); this.canvas.style.width = "100%"; this.canvas.style.height = "100%"; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.draw(); }
  drag() { const c = this.canvas, pts = new Map(); let pinch = 0;
    c.addEventListener("pointerdown", (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); try { c.setPointerCapture(e.pointerId); } catch {} this.hold = !this.hand && !this.aim && this.grab?.(e) || null; this.moved = 0; });
    c.addEventListener("pointermove", (e) => { const o = pts.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); this.moved += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); this.slide(dx / 2, dy / 2); if (pinch) this.dist *= pinch / d; pinch = d; this.draw(); return; }
      if (this.hold) { this.hold.move(e); return; }
      if (this.hand || e.shiftKey || e.buttons === 4 || e.buttons === 2) this.slide(dx, dy); else { this.az -= dx * 0.008; this.el2 = Math.min(1.55, Math.max(-1.55, this.el2 + dy * 0.007)); } this.draw(); });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; const hold = this.hold; this.hold = null; if (hold && this.moved > 4) hold.end?.(); else if (this.moved < 5) { if (this.aim) { this.aim = false; if (!this.centre(e)) this.aim = true; this.told?.(); } else if (e.type === "pointerup") this.tap?.(e); } }; c.addEventListener("dblclick", (e) => this.centre(e)); c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); c.addEventListener("contextmenu", (e) => e.preventDefault());
    c.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0016), e); }, { passive: false });
    c.addEventListener("keydown", (e) => { if (e.shiftKey && /^Arrow/.test(e.key)) { e.preventDefault(); this.slide(...{ ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] }[e.key]); this.draw(); return; } const k = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (k) { this.az += k[0]; this.el2 = Math.min(1.55, Math.max(-1.55, this.el2 + k[1])); } else if (e.key === "+" || e.key === "=") this.dist *= 0.9; else if (e.key === "-") this.dist *= 1.1; else return; e.preventDefault(); this.draw(); }); }
  /** Moves the picture across the screen: what you turn and zoom around moves with it. */
  slide(dx, dy) { const k = this.dist * 0.573 / Math.max(this.el.clientHeight, 1), r = new THREE.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 0), u = new THREE.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 1); this.at.addScaledVector(r, -dx * k).addScaledVector(u, dy * k); }
  /** Nearer or further, towards the pointer rather than the middle. */
  zoom(k, e) { if (e && !this.eased) { const q = this.ray(e).ray, n = this.cam.getWorldDirection(new THREE.Vector3()), p = q.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, this.at), new THREE.Vector3()); if (p) this.at.lerp(p, 1 - k); } this.dist *= k; this.draw(); }
  /** Turns and zooms around the spot under the pointer from now on. */
  centre(e) { const l = []; this.root.traverse((o) => { if (o.isMesh && !o.isLine && o.material?.type !== "ShaderMaterial" && !o.userData.aside) l.push(o); }); const h = this.ray(e).intersectObjects(l, false)[0]; if (!h) return false; this.moveTo(h.point); return true; }
  moveTo(p, dist) { const a = this.at.clone(), b = new THREE.Vector3(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]), d0 = this.dist, d1 = dist || d0; if (calm()) { this.at.copy(b); this.dist = d1; this.draw(); return; } let t = 0; this.stopMove?.(); this.stopMove = this.animate((dt) => { t = Math.min(1, t + dt * 4); const q = t * t * (3 - 2 * t); this.at.lerpVectors(a, b, q); this.dist = d0 + (d1 - d0) * q; if (t >= 1) this.stopMove(); }); }
  look(az, up) { this.az = az; this.el2 = up; this.draw(); }
  /** A box drawn as lines. */
  frameBox(lo, hi, color = 0xffc21a) { const g = new THREE.BoxGeometry(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), l = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color })); g.dispose(); l.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); this.root.add(l); return l; }
  /** A ray from a pointer event into the scene. */
  ray(e) { const b = this.canvas.getBoundingClientRect(), r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam); return r; }
  frame(lo, hi, pad = 1.15) { this.home = [lo, hi, pad]; const s = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); this.at.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); this.dist = s * pad / 2 / Math.tan(16 * Math.PI / 180) / Math.min(1, this.cam.aspect * 0.85); this.draw(); }
  clear() { this.moving.clear(); this.root.traverse((o) => { if (!o.geometry?.userData?.keep) o.geometry?.dispose?.(); o.material?.map?.dispose?.(); o.material?.dispose?.(); }); this.root.clear(); }
  mesh(geo, o = {}) { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: o.color ?? 0x8fb3c4, roughness: o.rough ?? 0.55, metalness: 0.05, vertexColors: !!o.colors, side: o.both ? THREE.DoubleSide : THREE.FrontSide, transparent: o.opacity < 1, opacity: o.opacity ?? 1 })); this.root.add(m); return m; }
  floor(x0, x1, w, z = 0, color = 0xb9c9d0) { const g = new THREE.PlaneGeometry(x1 - x0, w), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); m.position.set((x0 + x1) / 2, 0, z - 0.002 * (x1 - x0) / 10); this.root.add(m);
    m.userData.aside = true; const p = [], n = 12; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; p.push(x, -w / 2, z, x, w / 2, z); } const l = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3)), new THREE.LineBasicMaterial({ color: 0x5b7680, transparent: true, opacity: 0.22 })); this.root.add(l); return m; }
  /** Smoke trails: lines = [[x,y,z,value 0..1], …]; they flow unless the person prefers no motion. */
  trails(lines, ramp, width = 2.2, speed = 1) {
    let n = 0, m0 = 0; for (const l of lines) if (l.length > 1) { n += l.length; m0 += l.length - 1; } const P = new Float32Array(n * 6), Q = new Float32Array(n * 6), S = new Float32Array(n * 2), C = new Float32Array(n * 6), T = new Float32Array(n * 4), I = new Uint32Array(m0 * 6); let v = 0, w0 = 0;
    for (const l of lines) { if (l.length < 2) continue; const off = Math.random(); let s = 0; for (let i = 0; i < l.length; i++) { const p = l[i], b = i === l.length - 1 ? l[i - 1] : null, q = b ? [2 * p[0] - b[0], 2 * p[1] - b[1], 2 * p[2] - b[2]] : l[i + 1]; if (i) s += dist(p, l[i - 1]); const c = RAMPS[ramp](p[3]); for (let k = 0; k < 2; k++, v++) { for (let e = 0; e < 3; e++) { P[v * 3 + e] = p[e]; Q[v * 3 + e] = q[e]; C[v * 3 + e] = c[e] / 255; } S[v] = k ? 1 : -1; T[v * 2] = s; T[v * 2 + 1] = off; } if (i) { I.set([v - 4, v - 3, v - 2, v - 2, v - 3, v - 1], w0); w0 += 6; } } }
    const g = new THREE.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k)); A("position", P, 3); A("nxt", Q, 3); A("side", S, 1); A("col", C, 3); A("trail", T, 2); g.setIndex(new THREE.BufferAttribute(I, 1)); const len = Math.max(1e-6, this.span || 5);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, w: { value: width }, res: { value: new THREE.Vector2(1, 1) }, len: { value: len } },
      vertexShader: "attribute vec3 nxt; attribute float side; attribute vec3 col; attribute vec2 trail; uniform vec2 res; uniform float w; varying vec3 vc; varying vec2 vt; varying float vs; void main(){ vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.); vec4 b=projectionMatrix*modelViewMatrix*vec4(nxt,1.); vec2 d=(b.xy/b.w-a.xy/a.w)*res; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.); a.xy+=vec2(-d.y,d.x)/res*w*side*a.w; gl_Position=a; vc=col; vt=trail; vs=side; }",
      fragmentShader: "uniform float t; uniform float len; varying vec3 vc; varying vec2 vt; varying float vs; void main(){ float p=fract(vt.x/len*1.6-t+vt.y); float a=.42+.58*smoothstep(0.,.75,p)*(1.-smoothstep(.93,1.,p)); a*=1.-.55*abs(vs); gl_FragColor=vec4(vc,a); }" });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.onBeforeRender = () => m.uniforms.res.value.set(this.canvas.width / this.r.getPixelRatio(), this.canvas.height / this.r.getPixelRatio()); this.root.add(o); if (!calm()) this.animate((dt) => { m.uniforms.t.value += dt * 0.45 * speed; }); return o;
  }
  animate(f) { this.moving.add(f); this.draw(); return () => this.moving.delete(f); }
  draw() { if (this.ok && !this.due) { this.due = requestAnimationFrame(this.loop); } }
  loop(now) { this.due = 0; if (this.dead) return; const dt = Math.min(0.1, (now - this.clock) / 1000);
    if (this.moving.size && dt < 0.03) { this.due = requestAnimationFrame(this.loop); return; }          // about 30 pictures a second is plenty
    this.clock = now; for (const f of this.moving) f(dt); const c = Math.cos(this.el2); this.cam.position.set(this.at.x + this.dist * c * Math.cos(this.az), this.at.y + this.dist * c * Math.sin(this.az), this.at.z + this.dist * Math.sin(this.el2)); this.cam.near = this.dist / 200; this.cam.far = this.dist * 40; this.cam.updateProjectionMatrix(); this.cam.lookAt(this.at); this.cam.updateMatrixWorld(); this.r.render(this.scene, this.cam); if (this.moving.size && isShown()) this.due = requestAnimationFrame(this.loop); }
  dispose() { if (!this.ok) return; this.dead = true; cancelAnimationFrame(this.due); this.obs.disconnect(); this.clear(); this.bar.remove(); this.r.dispose(); this.r.forceContextLoss?.(); this.canvas.remove(); }
}
/** Opened and scanned shapes are heavy: their picture is built once and then only moved. */
const heavy = new WeakMap(); export function still(mesh) { let g = heavy.get(mesh); if (!g) { g = geometry(mesh); g.userData.keep = true; heavy.set(mesh, g); } return g; }
export { THREE };
