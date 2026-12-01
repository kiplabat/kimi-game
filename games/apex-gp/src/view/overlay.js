// What is laid over the picture besides the timing (view/hud.js): the captions of everything that is spoken,
// the name of the corner the car is at, the sector panel (purple: the best of anyone; green: a personal best;
// yellow: slower), and the REPLAY tag.
import { cornerNear } from "../sim/corners.js";

const CSS = `
.ov{position:absolute;inset:0;pointer-events:none;font:600 13px/1.25 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;color:#fff;user-select:none;overflow:hidden;z-index:6}
.ov-cap{position:absolute;left:50%;bottom:132px;transform:translateX(-50%);max-width:min(760px,64%);padding:7px 14px 8px;background:rgba(8,10,16,.78);border-radius:6px;border-left:4px solid #fff;display:none;font-size:15px;line-height:1.35}
.ov-cap small{display:block;font-size:10px;letter-spacing:1.2px;font-weight:800;opacity:.75;text-transform:uppercase}
.ov-corner{position:absolute;left:50%;top:50px;transform:translateX(-50%);padding:3px 12px;background:rgba(8,10,16,.6);border-radius:4px;font-size:12px;letter-spacing:.9px;font-weight:800;text-transform:uppercase;opacity:0;transition:opacity .35s}
.ov-replay{position:absolute;left:50%;top:84px;transform:translateX(-50%);padding:4px 16px;background:#e0261c;border-radius:4px;font:900 15px/1.2 inherit;letter-spacing:3px;display:none}
.ov-replay small{display:block;font:600 11px/1.2 inherit;letter-spacing:.4px;text-align:center;opacity:.9}
.ov-sec{position:absolute;right:12px;top:150px;width:226px;padding:7px 9px 8px;background:rgba(10,12,18,.74);border-radius:6px;display:none;font-variant-numeric:tabular-nums}
.ov-sec .h{display:flex;justify-content:space-between;font-weight:800;font-size:13px;margin-bottom:5px}.ov-sec .h span{opacity:.8;font-weight:600}
.ov-sec .c{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px}
.ov-sec .c b{display:block;padding:3px 0 4px;border-radius:3px;text-align:center;background:#30333b;font-size:12.5px;color:#fff;text-shadow:none}
.ov-sec .c b small{display:block;font-size:9px;opacity:.75;letter-spacing:1px}
.ov-sec .c b.k2{background:#a23cf0}.ov-sec .c b.k1{background:#1ea653}.ov-sec .c b.k0{background:#d9a400;color:#1b1500}
.ov-sec .l{display:flex;justify-content:space-between;margin-top:6px;font-size:12px}.ov-sec .l b{font-size:15px}
.ov-flash{position:absolute;right:12px;top:262px;padding:4px 10px;border-radius:4px;font-size:12px;font-weight:800;letter-spacing:.5px;opacity:0;transition:opacity .3s;background:#a23cf0}
`;
const fmt = (t) => (!t ? "–:––.–––" : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, "0")}`);
const el = (cls, html = "") => { const e = document.createElement("div"); e.className = cls; e.innerHTML = html; return e; };

export class Overlay {
  constructor(root) {
    if (!document.getElementById("ov-css")) { const s = document.createElement("style"); s.id = "ov-css"; s.textContent = CSS; document.head.appendChild(s); }
    this.root = el("ov"); root.appendChild(this.root);
    this.cap = el("ov-cap", "<small></small><span></span>"); this.corner = el("ov-corner"); this.replay = el("ov-replay"); this.flash = el("ov-flash");
    this.sec = el("ov-sec", `<div class="h"><b></b><span></span></div><div class="c"><b><small>S1</small><i></i></b><b><small>S2</small><i></i></b><b><small>S3</small><i></i></b></div><div class="l"><span></span><b></b></div>`);
    for (const e of [this.cap, this.corner, this.replay, this.sec, this.flash]) this.root.appendChild(e);
    this.captions = true; this.cornerT = 0; this.cornerNow = null; this.flashT = 0; this.n = 0;
  }
  show(on) { this.root.style.display = on ? "block" : "none"; }
  /** Off the track: only the captions stay. */
  clear() { this.sec.style.display = "none"; this.corner.style.opacity = 0; this.flash.style.opacity = 0; this.replay.style.display = "none"; this.cornerNow = null; }
  /** A line being spoken: { text, who, color }, or null when it ends. */
  caption(c) {
    if (!c || !this.captions) { this.cap.style.display = "none"; return; }
    this.cap.firstChild.textContent = c.who ?? ""; this.cap.lastChild.textContent = c.text; this.cap.style.borderLeftColor = c.color ?? "#fff"; this.cap.style.display = "block";
  }
  /** REPLAY on the screen, with what it is of ("" takes it off). */
  replaying(what) { this.replay.style.display = what ? "block" : "none"; if (what) this.replay.innerHTML = `REPLAY<small>${what}</small>`; }
  /** A short note beside the sector panel ("PURPLE S2 · VRANA"). */
  note(text, color = "#a23cf0") { this.flash.textContent = text; this.flash.style.background = color; this.flash.style.opacity = 1; this.flashT = 2.6; }
  update(dt, S, car, o = {}) {
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.flash.style.opacity = 0;
    // the corner the car is at
    const near = car && !car.parked && !car.inPit && !o.replay ? cornerNear(S.T, car.s, 140, 30) : null;
    if (near && near.c !== this.cornerNow) { this.cornerNow = near.c; this.corner.textContent = near.c.label; this.corner.style.opacity = 1; this.cornerT = 2.4; }
    else if (!near) this.cornerNow = null;
    if (this.cornerT > 0 && (this.cornerT -= dt) <= 0) this.corner.style.opacity = 0;
    // the sector panel: timed sessions, and a race that is being watched
    const on = !!car && !o.hide && (!S.isRace || o.watching) && !car.parked && S.state !== "done";
    this.sec.style.display = on ? "block" : "none";
    if (!on || (this.n = (this.n + 1) % 4) !== 0) return;
    const tm = car.tm, [h, cells, line] = this.sec.children, fresh = S.t - tm.timeLaps < 3.5 && tm.last > 0 && tm.laps > 0;
    h.firstChild.textContent = car.driver.name.split(" ").pop().toUpperCase(); h.lastChild.textContent = `P${car.pos ?? "-"}`;
    const col = fresh ? tm.lastCol : tm.col, t = fresh ? tm.lastSec : tm.cur;
    [...cells.children].forEach((b, k) => { const done = fresh || (col[k] >= 0 && k < tm.sec) || (col[k] >= 0 && tm.sec === 0 && false); b.className = done && col[k] >= 0 ? "k" + col[k] : ""; b.lastChild.textContent = done && col[k] >= 0 ? t[k].toFixed(3) : S.isRace || tm.valid ? (k === tm.sec && !fresh ? "…" : "") : ""; });
    const best = S.bestLap?.t || 0;
    if (fresh) { line.firstChild.textContent = !S.isRace && best && tm.last > best ? `+${(tm.last - best).toFixed(3)}` : tm.last === tm.best ? "Personal best" : "Last lap"; line.lastChild.textContent = fmt(tm.last); }
    else { const running = S.isRace ? S.state === "green" && !tm.finish : tm.valid; line.firstChild.textContent = running ? "This lap" : tm.best ? "Best" : S.isRace ? "" : car.ai?.mode === "out" ? "Out lap" : "In lap"; line.lastChild.textContent = running ? fmt(S.t - tm.lapStart).slice(0, -2) : tm.best ? fmt(tm.best) : ""; }
  }
}
