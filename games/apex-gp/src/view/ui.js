// Menus and result screens: one panel at a time over the picture, built from buttons, pickers and tables.
import { fmt } from "./hud.js";
import { TEAMS, DRIVERS, team } from "../data/teams.js";
import { ads } from "kimi/game";
import { logoUrl } from "./logos.js";
const logoImg = (t) => `<img class="lg" alt="" src="${logoUrl(t)}">`;

const CSS = `
.am{position:absolute;inset:0;display:flex;align-items:stretch;font:500 14px/1.4 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;color:#eef1f6;z-index:20;user-select:none}
.am-panel{width:min(520px,100%);padding:26px 30px;background:linear-gradient(90deg,rgba(9,11,18,.94),rgba(9,11,18,.82));overflow:auto;display:flex;flex-direction:column;gap:10px}
.am.wide .am-panel{width:min(880px,100%)}
.am.mid{justify-content:center;background:rgba(5,7,12,.55)}.am.mid .am-panel{background:rgba(9,11,18,.94);margin:auto;max-height:94%;border-radius:10px}
.am h1{font:900 34px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:1.5px;margin:0;font-style:italic}
.am h1 b{color:#ff3b30}.am h2{font:800 20px/1.2 inherit;margin:0}.am .sub{opacity:.72;margin-top:-4px}
.am button{font:700 15px/1 inherit;color:#eef1f6;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:6px;padding:11px 14px;text-align:left;cursor:pointer;transition:background .12s}
.am button:hover,.am button:focus{background:rgba(255,255,255,.2);outline:none}.am button.pri{background:#e0261c;border-color:#ff5a4f}.am button.pri:hover,.am button.pri:focus{background:#ff3b30}
.am button small{display:block;font-weight:500;opacity:.7;margin-top:4px;font-size:12px}
.am .col{display:flex;flex-direction:column;gap:8px}.am .rowb{display:flex;gap:8px;flex-wrap:wrap}.am .rowb button{flex:1;text-align:center}
.am .pick{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.05);border-radius:6px;padding:5px 6px 5px 12px}
.am .pick label{flex:1;opacity:.8}.am .pick b{min-width:170px;text-align:center}.am .pick button{padding:7px 12px}
.am input{font:700 15px/1 inherit;color:#fff;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);border-radius:5px;padding:8px 10px;width:170px}
.am table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}.am td,.am th{padding:4px 8px;text-align:left;border-bottom:1px solid rgba(255,255,255,.08);white-space:nowrap}
.am th{font-size:11px;letter-spacing:.8px;opacity:.6;text-transform:uppercase}.am tr.me td{background:rgba(255,255,255,.14);font-weight:700}
.am td.r,.am th.r{text-align:right}.am img.lg{width:18px;height:18px;vertical-align:-4px;margin-right:7px;border-radius:3px}.am .tcard img.lg{width:30px;height:30px;float:right;margin:0 0 0 8px}.am .chip{display:inline-block;width:5px;height:14px;border-radius:2px;vertical-align:-2px;margin-right:7px}
.am .teams{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}
.am .tcard{border-left:6px solid #fff;padding:9px 12px}.am .tcard i{display:block;height:4px;border-radius:2px;background:rgba(255,255,255,.14);margin-top:6px}.am .tcard i b{display:block;height:100%;border-radius:2px;background:#3ad26a}
.am .note{opacity:.65;font-size:12px}.am .keys{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;font-size:12.5px;opacity:.85}
.am kbd{display:inline-block;padding:0 6px;border:1px solid rgba(255,255,255,.45);border-radius:3px;font:700 11px/17px inherit;margin-right:2px}
.am .bar{height:8px;background:rgba(255,255,255,.14);border-radius:4px;overflow:hidden}.am .bar b{display:block;height:100%;background:#ff3b30;width:0}
`;
const el = (tag, cls, html = "") => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };

export class UI {
  constructor(root) {
    if (!document.getElementById("am-css")) { const s = el("style"); s.id = "am-css"; s.textContent = CSS; document.head.appendChild(s); }
    this.root = root; this.el = null;
    // keyboard: arrows move between buttons, left/right change a picker, Escape goes back
    addEventListener("keydown", (e) => {
      if (!this.el) return;
      const f = [...this.el.querySelectorAll("button:not([data-step])")], i = f.indexOf(document.activeElement);
      if (e.code === "ArrowDown") { f[(i + 1) % f.length]?.focus(); e.preventDefault(); }
      else if (e.code === "ArrowUp") { f[(i - 1 + f.length) % f.length]?.focus(); e.preventDefault(); }
      else if (e.code === "Escape" && this.back) { e.preventDefault(); e.stopPropagation(); this.back(); }
    }, true);
  }
  get open() { return !!this.el; }
  close() { clearInterval(this.autoT); this.autoT = 0; this.el?.remove(); this.el = null; this.back = null; }
  /** o: { title, sub, logo, wide, mid, parts: [element | html], buttons: [{ label, sub, go, pri }], back,
   *       auto: { secs, go } (the screen moves on by itself: the main button counts down) } */
  screen(o) {
    this.close();
    const m = (this.el = el("div", "am" + (o.wide ? " wide" : "") + (o.mid ? " mid" : ""))), p = el("div", "am-panel");
    if (o.logo) p.appendChild(el("h1", "", "APEX <b>GRAND PRIX</b>"));
    if (o.title) p.appendChild(el("h2", "", o.title));
    if (o.sub) p.appendChild(el("div", "sub", o.sub));
    for (const part of o.parts ?? []) p.appendChild(typeof part === "string" ? el("div", "", part) : part);
    if (o.buttons?.length) { const c = el("div", o.row ? "rowb" : "col"); for (const b of o.buttons) c.appendChild(this.button(b)); p.appendChild(c); }
    m.appendChild(p); this.root.appendChild(m);
    this.back = o.back ?? null;
    this.onscreen?.(o); // (the game reads every screen out)
    for (const ev of ["mousedown", "click", "pointerdown"]) m.addEventListener(ev, (e) => e.stopPropagation());
    (p.querySelector("button.pri") ?? p.querySelector("button:not([data-step])"))?.focus();
    if (o.auto) {
      const b = p.querySelector("button.pri"), text = b?.childNodes[0], base = text?.textContent ?? ""; let left = Math.round(o.auto.secs);
      const show = () => { if (text) text.textContent = `${base} · in ${left} s`; };
      show();
      this.autoT = setInterval(() => { if (--left <= 0) { clearInterval(this.autoT); this.autoT = 0; o.auto.go(); } else show(); }, 1000);
    }
    return p;
  }
  button(b) { const e = el("button", b.pri ? "pri" : "", b.label + (b.sub ? `<small>${b.sub}</small>` : "")); e.addEventListener("click", (ev) => { ev.stopPropagation(); b.go(); }); return e; }
  /** A picker: label ◀ value ▶. options: [{ id, name }]; returns the element; get() gives the id. */
  pick(label, options, value, onChange) {
    const e = el("div", "pick", `<label>${label}</label><button data-step="-1">◀</button><b></b><button data-step="1">▶</button>`);
    let i = Math.max(0, options.findIndex((o) => o.id === value));
    const show = () => (e.querySelector("b").textContent = options[i].name);
    e.querySelectorAll("button").forEach((b) => b.addEventListener("click", (ev) => { ev.stopPropagation(); i = (i + +b.dataset.step + options.length) % options.length; show(); onChange?.(options[i].id); }));
    show(); e.get = () => options[i].id;
    return e;
  }
  input(label, value, max = 14) { const e = el("div", "pick", `<label>${label}</label><input maxlength="${max}">`); const inp = e.querySelector("input"); inp.value = value; for (const ev of ["keydown", "keyup", "keypress"]) inp.addEventListener(ev, (x) => x.stopPropagation()); e.get = () => inp.value.trim(); return e; }
  buttons(list, row = true) { const c = el("div", row ? "rowb" : "col"); for (const b of list) c.appendChild(this.button(b)); return c; }
  html(h, cls = "") { return el("div", cls, h); }

  /** Team cards to choose from. pace(team): how quick its car is now (0..1 of the bar), when it is known. */
  teams(onPick, pace = null) {
    const c = el("div", "teams");
    for (const t of TEAMS) {
      const ds = DRIVERS.filter((d) => d.team === t.id).map((d) => d.name).join(" · ");
      const b = el("button", "tcard", `${logoImg(t)}${t.name}<small>${t.base} · ${ds}</small><i><b style="width:${Math.round(Math.max(0.08, Math.min(1, pace ? pace(t) : (t.pace - 0.972) / 0.03)) * 100)}%"></b></i>`);
      b.style.borderLeftColor = t.livery[0];
      b.addEventListener("click", (ev) => { ev.stopPropagation(); onPick(t); });
      c.appendChild(b);
    }
    return c;
  }
  /** A classification. rows from Session.classify(); names: id → { name, code, team }. */
  results(res, names, o = {}) {
    const race = res.type === "race" || res.type === "sprint";
    const head = race ? `<tr><th>Pos</th><th>Driver</th><th>Team</th><th class="r">Time</th><th class="r">Best</th><th class="r">Stops</th><th class="r">Pts</th></tr>` : `<tr><th>Pos</th><th>Driver</th><th>Team</th><th class="r">Time</th><th class="r">Gap</th></tr>`;
    const rows = res.order.map((r, k) => {
      const d = names(r.id), t = team(r.team);
      const time = race ? (r.status !== "fin" ? "DNF" : k === 0 ? fmt(r.time) : r.lapsDown > 0 ? `+${r.lapsDown} lap${r.lapsDown > 1 ? "s" : ""}` : "+" + r.gap.toFixed(3)) + (r.pen ? ` <span class="note">(+${r.pen}s)</span>` : "") : fmt(r.best);
      return `<tr class="${d.player ? "me" : ""}"><td>${r.pos}</td><td>${logoImg(t)}${d.name}${res.fastest === r.id ? " ⏱" : ""}</td><td>${t.short}</td><td class="r">${time}</td>` +
        (race ? `<td class="r">${fmt(r.best)}</td><td class="r">${r.pits}</td><td class="r">${r.points || ""}</td>` : `<td class="r">${k && r.best ? "+" + r.gap.toFixed(3) : ""}${r.part !== undefined ? ` <span class="note">out in ${o.parts?.[r.part] ?? ""}</span>` : ""}</td>`) + `</tr>`;
    }).join("");
    const box = el("div", "", `<table>${head}${rows}</table>`); box.appendChild(this.sponsor());
    return box;
  }
  /** The advert that goes with the results and the tables (ads engine, placement "screen"). */
  sponsor() {
    const c = document.createElement("canvas"); c.width = 512; c.height = 64;
    const cr = ads.plan(1, "screen", "screen")[0]; if (cr) ads.draw(c.getContext("2d"), cr, 0, 0, 512, 64);
    const im = document.createElement("img"); im.alt = cr?.brand ?? ""; im.style.cssText = "display:block;width:256px;height:32px;margin:12px 0 0 auto;border-radius:4px";
    try { im.src = c.toDataURL("image/png"); } catch { return document.createElement("span"); } // (artwork from another origin cannot be read back: no strip then)
    return im;
  }
  standings(list, teamsList) {
    const a = `<table><tr><th>Pos</th><th>Driver</th><th>Team</th><th class="r">Wins</th><th class="r">Pts</th></tr>` + list.map((d, k) => `<tr class="${d.player ? "me" : ""}"><td>${k + 1}</td><td>${logoImg(team(d.team))}${d.name}</td><td>${team(d.team).short}</td><td class="r">${d.wins || ""}</td><td class="r">${d.points}</td></tr>`).join("") + `</table>`;
    const b = `<table><tr><th>Pos</th><th>Team</th><th class="r">Pts</th></tr>` + teamsList.map((t, k) => `<tr><td>${k + 1}</td><td>${logoImg(team(t.id))}${t.name}</td><td class="r">${t.points}</td></tr>`).join("") + `</table>`;
    const box = el("div", "", `<div style="display:grid;grid-template-columns:1.3fr 1fr;gap:18px;align-items:start">${a}${b}</div>`); box.appendChild(this.sponsor());
    return box;
  }
  /** One championship table: "drivers" or "teams". rows: { name, team | id, add (scored in this session), points, wins, player }. */
  table(kind, rows) {
    const drivers = kind === "drivers", any = rows.some((r) => r.add);
    const head = `<tr><th>Pos</th>${drivers ? "<th>Driver</th><th>Team</th>" : "<th>Constructor</th>"}${any ? '<th class="r">This race</th>' : ""}${drivers ? '<th class="r">Wins</th>' : ""}<th class="r">Points</th></tr>`;
    const body = rows.map((r, k) => { const t = team(drivers ? r.team : r.id); return `<tr class="${r.player ? "me" : ""}"><td>${k + 1}</td><td>${logoImg(t)}${drivers ? r.name : t.name}</td>${drivers ? `<td>${t.short}</td>` : ""}${any ? `<td class="r">${r.add ? "+" + r.add : ""}</td>` : ""}${drivers ? `<td class="r">${r.wins || ""}</td>` : ""}<td class="r"><b>${r.points}</b></td></tr>`; }).join("");
    const box = el("div", "", `<table>${head}${body}</table>`); box.appendChild(this.sponsor());
    return box;
  }
  progress(title, sub = "") { const p = this.screen({ mid: true, title, sub, parts: [`<div class="bar"><b></b></div>`] }); return (f) => { const b = p.querySelector(".bar b"); if (b) b.style.width = Math.round(f * 100) + "%"; }; }
}
export const KEYS = [["W / ↑", "Throttle"], ["S / ↓", "Brake (hold when stopped to reverse)"], ["A D / ← →", "Steer"], ["Shift", "Deploy the battery (boost)"], ["Q", "Ask for a pit stop · T chooses the tyres"],
  ["C", "Next camera · B look behind"], ["R", "Back on the track"], ["V", "Director on or off (when watching)"], ["Tab", "Watch another car (when watching)"], ["+ −", "Faster / slower (when watching)"], ["H", "Hide or show the timing"], ["Esc / P", "Pause"]];
