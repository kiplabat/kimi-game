// Kimi Lab: the two kinds of picture most benches use: a drawing that moves, and a page of charts.
import { calm, fill, h, isShown, onShown } from "./dom.js"; import { RAMPS, strip } from "./colour.js"; import { Viewer } from "./viewer.js";
export const INK = "#10313c", FONT = "Archivo, sans-serif";
export const scale = (ramp, lo, hi, unit) => h("div", { class: "scale" }, h("span", {}, lo), h("i", { style: { background: strip(ramp) } }), h("span", {}, hi), unit && h("span", { class: "muted" }, unit));
export const noGL = () => h("div", { class: "nogl" }, "This computer cannot show 3D pictures. Every number and chart still works.");
export const rgb = (r, t) => { const c = RAMPS[r](t); return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; };
/** A drawing on a canvas. Subclasses give draw(g, w, h, dt) and set `moving`. Coordinates are CSS pixels. */
export class Drawing {
  constructor(el, label) { this.stage = h("div", { class: "fill" }); this.c = h("canvas", { class: "slice", role: "img", "aria-label": label }); this.foot = h("div", { class: "stage-foot" }); this.stage.append(this.c); el.append(this.stage, this.foot); this.loop = this.loop.bind(this); this.obs = new ResizeObserver(() => this.go()); this.obs.observe(this.stage); this.un = onShown((v) => v && this.go()); this.last = 0; }
  go() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(this.loop); }
  loop(t) { this.raf = 0; if (this.dead || !isShown() || !this.r) return; const k = Math.min(2, devicePixelRatio || 1), w = this.stage.clientWidth, H = this.stage.clientHeight; if (w < 10 || H < 10) return; if (this.c.width !== Math.round(w * k)) this.c.width = Math.round(w * k); if (this.c.height !== Math.round(H * k)) this.c.height = Math.round(H * k); const g = this.c.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, H); const dt = Math.min(0.08, (t - this.last) / 1000 || 0.016); this.last = t; this.draw(g, w, H, calm() ? 0 : dt); if (this.moving && !calm()) this.go(); }
  dispose() { this.dead = 1; cancelAnimationFrame(this.raf); this.obs.disconnect(); this.un(); this.end?.(); }
}
export const label = (g, t, x, y, { size = 14, weight = 600, align = "left", colour = INK, pad = true } = {}) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = "middle"; const w = g.measureText(t).width; if (pad) { g.fillStyle = "rgba(255,255,255,.86)"; g.beginPath(); g.roundRect((align === "center" ? x - w / 2 : align === "right" ? x - w : x) - 5, y - size * 0.75, w + 10, size * 1.5, 4); g.fill(); } g.fillStyle = colour; g.fillText(t, x, y + 1); g.textAlign = "left"; };
/** A page of charts: make(p, r, base) returns elements. */
export const page = (make) => class { constructor(el) { this.el = el; el.classList.add("scroll"); } set(p, r, b) { fill(this.el, make(p, r, b)); } dispose() {} };
export const both = (b, r, f) => [b && { name: "Kept design", pts: f(b.r, b.p), ghost: true }, { name: "This design", pts: f(r) }].filter((s) => s && s.pts?.length > 1);
/** A 3D view with a foot. Subclasses give build(p, r). */
export class Solid3 { constructor(el, az = -1, up = 0.5) { this.stage = h("div", { class: "fill" }); this.foot = h("div", { class: "stage-foot" }); el.append(this.stage, this.foot); this.v = new Viewer(this.stage); if (!this.v.ok) this.stage.append(noGL()); this.v.az = az; this.v.el2 = up; } set(p, r, b) { if (this.v.ok) { this.v.clear(); this.build(p, r, b); } this.tell?.(p, r); } dispose() { this.v.dispose?.(); } }
