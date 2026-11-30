// The screen furniture while on track: the timing tower, the session clock and flags, the driver's
// instruments (speed, gear, rev lights, battery, tyres), lap and sector times, the circuit map, team
// radio with subtitles, the start lights and messages. Plain HTML over the canvas.
import { TYRES } from "../sim/car.js";

const CSS = `
.ax{position:absolute;inset:0;pointer-events:none;font:600 13px/1.25 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.6);user-select:none;overflow:hidden}
.ax *{box-sizing:border-box}
.ax .p{position:absolute;background:rgba(10,12,18,.72);border-radius:6px;backdrop-filter:blur(3px)}
.ax-top{left:12px;top:12px;padding:7px 12px;min-width:238px}
.ax-top b{font-size:15px;letter-spacing:.3px}.ax-top .s{opacity:.8;font-size:12px}
.ax-flag{display:inline-block;padding:1px 8px;border-radius:3px;margin-left:8px;font-size:11px;font-weight:800;color:#111}
.ax-tower{left:12px;top:64px;padding:4px 0;width:238px;font-size:12px}
.ax-row{display:flex;align-items:center;height:19px;padding:0 8px 0 0}
.ax-row.me{background:rgba(255,255,255,.2)}.ax-row.out{opacity:.45}
.ax-row i{width:22px;text-align:center;font-style:normal;font-weight:800}
.ax-row u{width:4px;height:13px;border-radius:1px;margin-right:6px}
.ax-row span{width:40px;font-weight:800;letter-spacing:.4px}
.ax-row em{flex:1;text-align:right;font-style:normal;font-variant-numeric:tabular-nums;opacity:.95}
.ax-row s{width:16px;height:14px;line-height:14px;margin-left:6px;border-radius:7px;text-align:center;text-decoration:none;font-size:10px;font-weight:900;color:#111;text-shadow:none}
.ax-row q{width:12px;margin-left:3px;font-size:10px;opacity:.7;quotes:none}
.ax-dash{left:50%;bottom:14px;transform:translateX(-50%);padding:8px 16px 9px;display:flex;gap:16px;align-items:center}
.ax-speed{font:800 34px/1 "Segoe UI",system-ui,sans-serif;min-width:74px;text-align:right;font-variant-numeric:tabular-nums}
.ax-speed small{display:block;font-size:10px;opacity:.7;font-weight:600;text-align:right}
.ax-gear{font:800 44px/1 "Segoe UI",system-ui,sans-serif;width:36px;text-align:center}
.ax-rev{display:flex;gap:3px;margin-bottom:5px}.ax-rev b{width:13px;height:7px;border-radius:2px;background:#333}
.ax-bars{width:150px}.ax-bar{height:6px;background:rgba(255,255,255,.16);border-radius:3px;margin:4px 0;overflow:hidden}
.ax-bar>b{display:block;height:100%;border-radius:3px}
.ax-tags{display:flex;gap:5px;font-size:10px;font-weight:800;margin-top:3px;min-height:15px}
.ax-tags b{padding:1px 6px;border-radius:3px;background:#444;color:#aaa;text-shadow:none}
.ax-tags b.on{background:#3ad26a;color:#062}.ax-tags b.ot.on{background:#c05cff;color:#fff}.ax-tags b.pit.on{background:#ffcf33;color:#320}
.ax-tyre{text-align:center;font-size:10px}.ax-tyre b{display:block;width:34px;height:34px;line-height:28px;border-radius:50%;border:4px solid #fff;font-size:15px;margin:0 auto 2px;background:#15171c}
.ax-lap{right:12px;top:12px;padding:8px 12px;min-width:196px;text-align:right;font-variant-numeric:tabular-nums}
.ax-lap .big{font:800 22px/1.1 "Segoe UI",system-ui,sans-serif}
.ax-lap .pos{font:800 30px/1 "Segoe UI",system-ui,sans-serif;float:left;margin-right:10px}
.ax-lap .pos small{font-size:13px;opacity:.7}
.ax-sec{display:flex;gap:3px;justify-content:flex-end;margin-top:5px}.ax-sec b{width:44px;height:5px;border-radius:2px;background:#444}
.ax-map{right:12px;bottom:14px;width:190px;height:150px;padding:4px}
.ax-radio{left:50%;top:86px;transform:translateX(-50%);padding:7px 14px 8px;max-width:560px;min-width:240px;display:none;border-left:4px solid #fff}
.ax-radio small{display:block;font-size:10px;letter-spacing:1.2px;opacity:.75;font-weight:800}
.ax-radio span{font-size:15px;font-weight:600}
.ax-msg{position:absolute;left:50%;top:27%;transform:translateX(-50%);text-align:center;font:800 30px/1.2 "Segoe UI",system-ui,sans-serif;letter-spacing:1px;opacity:0;transition:opacity .3s}
.ax-msg small{display:block;font-size:14px;font-weight:600;letter-spacing:.3px;opacity:.9}
.ax-lights{left:50%;top:40px;transform:translateX(-50%);display:none;gap:10px;padding:10px 14px}
.ax-lights b{width:30px;height:30px;border-radius:50%;background:#2a0b0b;border:2px solid #000}
.ax-lights b.on{background:#ff1d1d;box-shadow:0 0 18px #ff2020}
.ax-hint{left:50%;bottom:112px;transform:translateX(-50%);padding:5px 12px;font-size:12px;display:none}
.ax-cam{right:12px;top:118px;padding:4px 10px;font-size:11px;opacity:0;transition:opacity .4s}
.ax-tv{left:12px;bottom:14px;padding:7px 46px 8px 14px;display:none;border-left:6px solid #fff;min-width:250px;max-width:46%;white-space:nowrap;overflow:hidden}
.ax-tv b{display:block;font-size:15px;font-weight:800;letter-spacing:.06em}.ax-tv span{display:block;font-size:13px;opacity:.9;margin-top:1px}.ax-tv i{position:absolute;right:10px;top:7px;font:800 9px/1 inherit;font-style:normal;letter-spacing:.12em;color:#ff5a4f}
.ax-who{left:50%;top:12px;transform:translateX(-50%);padding:5px 14px;display:none;border-bottom:3px solid #fff;font-size:14px}
.ax kbd{display:inline-block;padding:0 5px;border:1px solid rgba(255,255,255,.5);border-radius:3px;font:700 11px/16px inherit;margin:0 1px}
@media (max-width:900px){.ax-tower{font-size:11px;width:206px}.ax-map{display:none}.ax-row{height:17px}}
@media (max-height:620px){.ax-row{height:16px}.ax-row:nth-child(n+17){display:none}}
`;
const fmt = (t) => (!t ? "-:--.---" : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, "0")}`);
const el = (tag, cls, html = "") => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };

export class HUD {
  constructor(root) {
    if (!document.getElementById("ax-css")) { const s = el("style"); s.id = "ax-css"; s.textContent = CSS; document.head.appendChild(s); }
    const R = (this.root = el("div", "ax")); root.appendChild(R);
    const P = (cls, html = "") => { const e = el("div", "p " + cls, html); R.appendChild(e); return e; };
    this.top = P("ax-top"); this.tower = P("ax-tower"); this.lap = P("ax-lap"); this.mapBox = P("ax-map");
    this.dash = P("ax-dash", `<div class="ax-tyre"><b></b><span></span></div><div class="ax-speed">0<small>km/h</small></div><div class="ax-gear">N</div>
      <div class="ax-bars"><div class="ax-rev">${"<b></b>".repeat(10)}</div><div class="ax-bar"><b class="thr" style="background:#3ad26a"></b></div><div class="ax-bar"><b class="brk" style="background:#ff4b3a"></b></div><div class="ax-bar"><b class="bat" style="background:#4aa8ff"></b></div>
      <div class="ax-tags"><b class="sm">STRAIGHT</b><b class="ot">OVERTAKE</b><b class="bo">BOOST</b><b class="pit">PIT</b></div></div>`);
    this.radio = P("ax-radio", "<small></small><span></span>"); this.msg = el("div", "ax-msg"); R.appendChild(this.msg);
    this.lights = P("ax-lights", "<b></b>".repeat(5)); this.hint = P("ax-hint"); this.camTag = P("ax-cam"); this.who = P("ax-who"); this.tvBox = P("ax-tv", "<i>LIVE</i><b></b><span></span>");
    this.map = el("canvas"); this.map.width = 364; this.map.height = 284; this.map.style.cssText = "width:182px;height:142px"; this.mapBox.appendChild(this.map);
    this.rows = []; this.msgT = 0; this.radioT = 0; this.camT = 0; this.tick = 0; this.mapBg = null;
    this.q = { speed: this.dash.querySelector(".ax-speed"), gear: this.dash.querySelector(".ax-gear"), rev: [...this.dash.querySelectorAll(".ax-rev b")], thr: this.dash.querySelector(".thr"), brk: this.dash.querySelector(".brk"), bat: this.dash.querySelector(".bat"),
      sm: this.dash.querySelector(".sm"), ot: this.dash.querySelector(".ot"), bo: this.dash.querySelector(".bo"), pit: this.dash.querySelector(".pit"), tyre: this.dash.querySelector(".ax-tyre b"), tyreT: this.dash.querySelector(".ax-tyre span") };
  }
  show(on) { this.root.style.display = on ? "" : "none"; }
  dispose() { this.root.remove(); }

  /** Draw the circuit once for the map; cars are dots on top each frame. */
  setTrack(T) {
    this.T = T;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < T.n; i += 4) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
    const W = this.map.width, H = this.map.height, k = Math.min((W - 28) / (x1 - x0), (H - 28) / (z1 - z0));
    this.mx = (x) => (x - (x0 + x1) / 2) * k + W / 2; this.mz = (z) => (z - (z0 + z1) / 2) * k + H / 2;
    const bg = (this.mapBg = document.createElement("canvas")); bg.width = W; bg.height = H;
    const g = bg.getContext("2d");
    const path = () => { g.beginPath(); for (let i = 0; i <= T.n; i += 3) { const j = i % T.n; if (i === 0) g.moveTo(this.mx(T.x[j]), this.mz(T.z[j])); else g.lineTo(this.mx(T.x[j]), this.mz(T.z[j])); } };
    g.lineJoin = g.lineCap = "round";
    path(); g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 9; g.stroke();
    path(); g.strokeStyle = "#e8eaee"; g.lineWidth = 4.5; g.stroke();
    const sx = this.mx(T.x[0]), sz = this.mz(T.z[0]), h = T.h[0]; g.strokeStyle = "#ff3b30"; g.lineWidth = 3; g.beginPath(); g.moveTo(sx - Math.sin(h) * 8, sz + Math.cos(h) * 8); g.lineTo(sx + Math.sin(h) * 8, sz - Math.cos(h) * 8); g.stroke();
  }
  message(text, sub = "", secs = 2.6) { this.msg.innerHTML = text + (sub ? `<small>${sub}</small>` : ""); this.msg.style.opacity = 1; this.msgT = secs; }
  say(m, name, color = "#fff") {
    this.radio.style.display = "block"; this.radio.style.borderLeftColor = color;
    this.radio.firstChild.textContent = (m.from === "driver" ? name : m.from === "control" ? "RACE CONTROL" : "ENGINEER") + " · RADIO";
    this.radio.lastChild.textContent = m.text; this.radioT = 2.6 + m.text.length * 0.06;
  }
  /** The broadcast caption at the foot of the picture (the director's): what is on screen. Empty title hides it. */
  tv(title, sub = "", color = "#fff") {
    const on = !!title; this.tvBox.style.display = on ? "block" : "none"; if (!on) return;
    const [, b, s] = this.tvBox.children; if (b.textContent !== title) b.textContent = title; if (s.textContent !== sub) s.textContent = sub; this.tvBox.style.borderLeftColor = color;
  }
  camera(name) { this.camTag.textContent = "Camera: " + name; this.camTag.style.opacity = 1; this.camT = 1.8; }
  /** A short note where the camera name shows (for the director switching on and off). */
  note(text) { this.camTag.textContent = text; this.camTag.style.opacity = 1; this.camT = 2.6; }
  setHint(html) { this.hint.style.display = html ? "block" : "none"; if (html && this.hint.innerHTML !== html) this.hint.innerHTML = html; }

  update(dt, S, car, o = {}) {
    if (this.msgT > 0 && (this.msgT -= dt) <= 0) this.msg.style.opacity = 0;
    if (this.radioT > 0 && (this.radioT -= dt) <= 0) this.radio.style.display = "none";
    if (this.camT > 0 && (this.camT -= dt) <= 0) this.camTag.style.opacity = 0;
    // start lights
    const grid = S.isRace && S.state === "grid" && S.gridT > 1.5;
    this.lights.style.display = grid ? "flex" : "none";
    if (grid) [...this.lights.children].forEach((b, k) => b.classList.toggle("on", k < S.lights));
    this.dashOn = !!car && !o.hideDash; this.dash.style.display = this.dashOn ? "flex" : "none";
    if (car && this.dashOn) {
      const q = this.q, v = Math.abs(car.speed) * 3.6;
      q.speed.firstChild.textContent = Math.round(v); q.gear.textContent = car.speed < -0.5 ? "R" : car.gear || "N";
      const rf = (car.rpm - 4200) / 7600; q.rev.forEach((b, k) => { const on = rf > k / 10; b.style.background = on ? (k < 4 ? "#3ad26a" : k < 7 ? "#ff4b3a" : "#b06cff") : "#333"; });
      q.thr.style.width = car.throttle * 100 + "%"; q.brk.style.width = car.brake * 100 + "%"; q.bat.style.width = (car.battery / 4e6) * 100 + "%";
      q.sm.classList.toggle("on", car.straightMode > 0.5); q.ot.classList.toggle("on", car.overtake > 0); q.bo.classList.toggle("on", !!car.boosting); q.pit.classList.toggle("on", !!car.wantPit || car.inPit);
      q.pit.textContent = car.inPit ? "PIT LANE" : car.wantPit ? "PIT " + (car.nextTyre ?? "") : "PIT";
      const ty = TYRES[car.tyre]; q.tyre.textContent = car.tyre; q.tyre.style.borderColor = ty.color; q.tyreT.textContent = Math.max(0, Math.round((1 - car.wear) * 100)) + "%";
    }
    this.who.style.display = o.watching && car ? "block" : "none";
    if (o.watching && car) { this.who.textContent = `${car.driver.name} · ${car.team.short} · P${car.pos ?? "-"}${o.speedX > 1 ? "  ×" + o.speedX : ""}`; this.who.style.borderBottomColor = car.team.livery[0]; }
    if ((this.tick = (this.tick + 1) % 6) !== 0 && !o.force) { this.drawMap(S, car); return; }
    // header
    const T = S.T, c = T.c, wet = S.wet > 0.6 ? "Wet" : S.wet > 0.15 ? "Damp" : S.rain > 0.05 ? "Rain" : "";
    let clock;
    if (S.isRace) { const lead = S.order[0], lap = Math.min(S.laps, (lead?.tm.laps ?? 0) + 1); clock = S.state === "grid" ? "Grid" : S.flag && lead?.tm.finish ? "Finish" : `Lap ${lap} / ${S.laps}`; }
    else { const left = Math.max(0, S.partEnd - S.t); clock = S.flag ? "Chequered flag" : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`; }
    const yel = S.yellow.length > 0, flag = yel ? `<span class="ax-flag" style="background:#ffd60a">YELLOW</span>` : wet ? `<span class="ax-flag" style="background:#6ab7ff">${wet.toUpperCase()}</span>` : "";
    this.top.innerHTML = `<b>${S.K.parts ? S.K.parts[S.part] : o.title ?? S.K.name}</b> <span class="s">· ${c.name}</span>${flag}<div class="s">${clock}</div>`;
    // tower
    const order = S.order ?? [], lead = order[0];
    while (this.rows.length < order.length) { const r = el("div", "ax-row", "<i></i><u></u><span></span><em></em><s></s><q></q>"); this.tower.appendChild(r); this.rows.push(r); }
    order.forEach((cr, k) => {
      const r = this.rows[k], tm = cr.tm; let gap = "";
      if (S.isRace) {
        if (cr.retired) gap = "OUT"; else if (tm.finish && k > 0 && lead.tm.finish) gap = lead.tm.laps > tm.laps ? `+${lead.tm.laps - tm.laps} lap` : "+" + (tm.finish - lead.tm.finish).toFixed(1);
        else if (k === 0) gap = S.state === "grid" ? "" : "Leader"; else if (cr.inPit) gap = "PIT";
        else { const dl = Math.floor((lead.dist - cr.dist) / T.L); gap = dl >= 1 ? `+${dl} lap` : o.interval ? "+" + S.gapTo(cr, order[k - 1]).toFixed(1) : "+" + S.gapTo(cr, lead).toFixed(1); }
      } else gap = tm.best ? (k === 0 || !lead.tm.best ? fmt(tm.best) : "+" + (tm.best - lead.tm.best).toFixed(3)) : cr.parked ? "" : cr.inPit ? "PIT" : "OUT LAP";
      const out = S.isRace ? cr.retired : !S.inPart.includes(cr);
      r.className = "ax-row" + (cr === car ? " me" : "") + (out ? " out" : "");
      const ch = r.children; ch[0].textContent = k + 1; ch[1].style.background = cr.team.livery[0]; ch[2].textContent = cr.driver.code; ch[3].textContent = gap;
      ch[4].textContent = cr.tyre; ch[4].style.background = TYRES[cr.tyre].color; ch[5].textContent = S.isRace && tm.pits ? tm.pits : "";
    });
    // lap panel
    if (car) {
      const tm = car.tm, cur = S.state === "green" && (S.isRace || tm.valid) && !car.parked ? S.t - tm.lapStart : 0;
      const secs = [0, 1, 2].map((k) => { const m = tm.sec > k || (tm.secMark && tm.secMark.k === k && S.t - tm.secMark.t < 6) ? tm.lastSecCol?.[k] : null; return `<b style="background:${m ?? "#444"}"></b>`; }).join("");
      this.lap.style.display = "";
      this.lap.innerHTML = `<div class="pos">P${car.pos ?? "-"}<small>/${S.cars.length}</small></div><div class="big">${fmt(cur)}</div><div class="s">Last ${fmt(tm.last)} · Best ${fmt(tm.best)}</div>${tm.pen ? `<div class="s" style="color:#ffcf33">Penalty +${tm.pen}s</div>` : ""}<div class="ax-sec">${secs}</div>`;
      if (tm.secMark && tm.secMark !== this.lastMark) { this.lastMark = tm.secMark; tm.lastSecCol = tm.lastSecCol ?? []; tm.lastSecCol[tm.secMark.k] = tm.secMark.best ? "#b06cff" : tm.secMark.pb ? "#3ad26a" : "#ffd60a"; if (tm.secMark.k === 2) setTimeout(() => (tm.lastSecCol = []), 4000); }
    } else this.lap.style.display = "none";
    this.drawMap(S, car);
  }
  drawMap(S, car) {
    if (!this.mapBg || this.mapBox.offsetParent === null) return;
    const g = this.map.getContext("2d"); g.clearRect(0, 0, this.map.width, this.map.height); g.drawImage(this.mapBg, 0, 0);
    for (const c of S.cars) { if (c.parked || c.cleared || c === car) continue; g.fillStyle = c.team.livery[0]; g.strokeStyle = "#000"; g.lineWidth = 1.5; g.beginPath(); g.arc(this.mx(c.x), this.mz(c.z), 5, 0, 6.283); g.fill(); g.stroke(); }
    if (car && !car.parked) { g.fillStyle = "#fff"; g.strokeStyle = car.team.livery[0]; g.lineWidth = 3.5; g.beginPath(); g.arc(this.mx(car.x), this.mz(car.z), 7, 0, 6.283); g.fill(); g.stroke(); }
    for (const y of S.yellow) { const p = S.T.pos(y.s, 0); g.fillStyle = "#ffd60a"; g.fillRect(this.mx(p.x) - 5, this.mz(p.z) - 5, 10, 10); }
  }
}
export { fmt };
