// The television director. When the computer drives every car, this decides what the picture shows, the
// way a race broadcast does: the start, every close fight up and down the order, overtakes, pit stops,
// incidents, fastest laps and the finish, with cuts between trackside, helicopter, on-board and chase
// cameras, and a caption for what is on screen. It looks at the whole field: a car that has not been on
// screen for a while climbs the list until it is shown, so nobody is left out, and the front of the race
// still gets more time than the back.
//
// It runs without a screen (plain data in: the session; plain data out: a shot), so it is tested in node.
//   const d = new Director();  d.reset();
//   const shot = d.update(dt, S);   // { car, also, view, title, sub, color, type }

const fmt = (t) => (!t ? "-:--.---" : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, "0")}`);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// which cameras suit which story, and how often (weights)
const CAMS = {
  battle: [["tv", 5], ["kerb", 0.9], ["tcam", 1.8], ["chase", 1.2], ["heli", 1.3], ["far", 0.8], ["wing", 0.5]],
  group: [["tv", 4], ["kerb", 0.8], ["heli", 2.6], ["far", 1], ["tcam", 1]],
  pass: [["tv", 4], ["heli", 1.2], ["far", 1]],
  pit: [["orbit", 3], ["tv", 2], ["far", 1]],
  solo: [["tv", 4], ["kerb", 1.3], ["tcam", 1.6], ["orbit", 1.1], ["heli", 1.2], ["cockpit", 0.8], ["nose", 0.6], ["chase", 0.8]],
  lap: [["tcam", 3], ["tv", 3], ["kerb", 1.2], ["cockpit", 1.2], ["nose", 1], ["chase", 1]],
  incident: [["tv", 4], ["heli", 2], ["orbit", 1]],
  wide: [["heli", 3], ["tv", 3]],
};
const ONBOARD = ["tcam", "cockpit", "nose", "wing", "chase", "far"];

export class Director {
  constructor(rand = Math.random) { this.rand = rand; this.on = true; this.captions = true; this.reset(); }
  /** Start of a session. */
  reset() { this.t = 0; this.shot = null; this.ev = 0; this.urgent = []; this.seen = new Map(); this.views = []; this.log = []; this.pos = new Map(); this.posT = 0; }

  /** Every frame (dt in real seconds). Returns the shot to show, or null when there is nothing to show. */
  update(dt, S) {
    this.t += dt;
    this.read(S);
    this.passes(S);
    let s = this.shot;
    if (s) { this.seen.set(s.car, this.t); if (s.also) this.seen.set(s.also, this.t); }
    const gone = s && (!this.usable(s.car, S, s.type) || (s.also && !this.usable(s.also, S, s.type) && (s.also = null, false)));
    const top = this.urgent[0];
    const breaking = top && (!s || (top.prio >= s.prio + 12 && this.t - s.at > 1.4));
    if (!s || gone || breaking || this.t >= s.until) s = this.cut(S);
    else if (this.t >= s.angleAt) this.angle(s);
    if (s) this.caption(s, S);
    return s;
  }

  usable(car, S, type) {
    if (!car) return false;
    if (type === "retire" || type === "garage" || type === "pit" || type === "flag") return true;
    if (car.retired) return false;
    if (car.parked) return false;
    return true;
  }

  // ---------------------------------------------------------------- what has just happened
  push(u) { u.exp = this.t + (u.keep ?? 6); this.urgent.push(u); this.urgent.sort((a, b) => b.prio - a.prio); }
  read(S) {
    const ev = S.events, name = (c) => c.driver.name;
    if (this.ev > ev.length) this.ev = 0;
    for (; this.ev < ev.length; this.ev++) {
      const e = ev[this.ev], c = e.car;
      switch (e.type) {
        case "go":
          this.push({ type: "wide", car: S.order[0], prio: 100, len: 7, title: "LIGHTS OUT", sub: `${S.order.length} cars away`, view: "heli", keep: 3 });
          if (S.order.length > 8) this.push({ type: "wide", car: S.order[Math.min(S.order.length - 1, 9)], also: S.order[Math.min(S.order.length - 1, 13)], prio: 72, len: 6, title: "THE START", sub: "The middle of the field into the first corners", view: "tv", keep: 16 });
          if (S.order.length > 16) this.push({ type: "wide", car: S.order[S.order.length - 4], also: S.order[S.order.length - 1], prio: 66, len: 5, title: "THE START", sub: "The back of the grid", view: "heli", keep: 24 });
          break;
        case "pitstop":
          if (!c) break;
          if (e.phase === "in") this.push({ type: "pit", car: c, prio: (c.pos ?? 22) <= 3 ? 72 : (c.pos ?? 22) <= 8 ? 46 : 22, len: clamp((e.time ?? 2.5) + 2.6, 4, 8), title: "PIT STOP", sub: `${name(c)} · P${c.pos ?? "-"}`, view: "orbit", keep: 3 });
          else if (this.shot?.type === "pit" && this.shot.car === c) { this.shot.sub = `${name(c)} · ${e.time.toFixed(1)} s${e.tyre ? ` · ${e.tyre} tyres` : ""}`; this.shot.until = Math.max(this.shot.until, this.t + 2.2); }
          break;
        case "retire": if (c) this.push({ type: "retire", car: c, prio: 90, len: 5, title: "OUT OF THE RACE", sub: `${name(c)} · ${e.why === "mechanical" ? (e.kind ?? "mechanical") + " failure" : e.why === "damage" ? "accident damage" : "stopped"}`, keep: 5 }); break;
        case "yellow": if (c) this.push({ type: "incident", car: c, prio: 82, len: 5, title: "YELLOW FLAG", sub: `Sector ${e.sector} · ${name(c)}`, keep: 5 }); break;
        case "crash": if (c) this.push({ type: "incident", car: c, prio: e.heavy ? 96 : (c.pos ?? 22) <= 10 ? 80 : 60, len: e.heavy ? 7 : 5, title: e.heavy ? "ACCIDENT" : "INTO THE BARRIER", sub: name(c), keep: e.heavy ? 6 : 3 }); break;
        case "contact": if (c && e.hard) this.push({ type: "incident", car: e.other ?? c, also: c, prio: 84, len: 5, title: "CONTACT", sub: `${name(c)} · ${name(e.other ?? c)}`, keep: 3 }); break;
        case "puncture": if (c) this.push({ type: "incident", car: c, prio: 78, len: 5, title: "PUNCTURE", sub: name(c), keep: 6 }); break;
        case "wing": if (c && (c.pos ?? 22) <= 12) this.push({ type: "solo", car: c, prio: 52, len: 4, title: "FRONT WING DAMAGE", sub: name(c), keep: 5 }); break;
        case "recovery": if (c) this.push({ type: "incident", car: c, prio: 62, len: 6, title: "RECOVERY", sub: `The marshals at ${name(c)}'s car`, view: "orbit", keep: 9 }); break;
        case "serving": if (c) this.push({ type: "pit", car: c, prio: 60, len: 6, title: `SERVING ${e.sec} s`, sub: `${name(c)} · penalty`, view: "orbit", keep: 3 }); break;
        case "sector": if (c && e.best && !S.isRace && S.inPart.filter((x) => x.tm.best).length > 2 && this.shot?.car !== c) this.push({ type: "lap", car: c, prio: 44, len: 5, title: `PURPLE SECTOR ${e.k + 1}`, sub: name(c), keep: 3 }); break;
        case "penalty": if (c) this.push({ type: "solo", car: c, prio: 58, len: 4, title: `${e.sec} SECOND PENALTY`, sub: `${name(c)} · ${e.why}`, keep: 6 }); break;
        case "lap":
          if (!c || e.cut) break;
          if (S.isRace) { if (e.fastest && e.lap > 1) this.push({ type: "lap", car: c, prio: 50, len: 4.5, title: "FASTEST LAP", sub: `${name(c)} · ${fmt(e.time)}`, keep: 5 }); }
          else if (e.fastest) this.push({ type: "lap", car: c, prio: 76, len: 5, title: "GOES FASTEST", sub: `${name(c)} · ${fmt(e.time)}`, keep: 6 });
          else if (e.pb && (c.pos ?? 22) <= 6) this.push({ type: "lap", car: c, prio: 46, len: 4, title: `P${c.pos}`, sub: `${name(c)} · ${fmt(e.time)}`, keep: 4 });
          break;
        case "lastlap": if (c && c === S.order[0]) this.push({ type: "solo", car: c, prio: 86, len: 5, title: "FINAL LAP", sub: `${name(c)} leads`, keep: 6 }); break;
        case "flag": { const w = c ?? S.order[0]; if (w && S.isRace) this.push({ type: "flag", car: w, prio: 110, len: 6, title: "CHEQUERED FLAG", sub: `${name(w)} wins`, view: "tv", keep: 8 }); break; }
        case "partend": this.urgent.length = 0; break;
      }
    }
    this.urgent = this.urgent.filter((u) => u.exp > this.t);
  }

  /** Overtakes on the track, seen in the running order: one car up a place, the car it passed down one. */
  passes(S) {
    if (!S.isRace || S.state !== "green") { this.pos.clear(); return; }
    if (this.t < this.posT) return;
    this.posT = this.t + 0.2;
    const o = S.order, early = (o[0]?.tm.laps ?? 0) < 1;
    for (let i = 0; i < o.length - 1; i++) {
      const c = o[i], lost = o[i + 1], was = this.pos.get(c), wasL = this.pos.get(lost);
      if (was !== i + 2 || wasL !== i + 1) continue; // these two have just swapped
      if (c.inPit || lost.inPit || c.pitState || lost.pitState || c.retired || lost.retired || c.tm.finish || lost.tm.finish) continue;
      if (early && i > 5) continue; // the first lap shuffles everybody: only the front counts
      this.push({ type: "pass", car: c, also: lost, chaser: lost, prio: 60 + Math.max(0, 11 - i) * 2.4, len: 5, title: "OVERTAKE", sub: `${c.driver.code} takes P${i + 1} from ${lost.driver.code}`, keep: 4 });
    }
    this.pos.clear(); o.forEach((c, i) => this.pos.set(c, i + 1));
  }

  // ---------------------------------------------------------------- what is going on right now
  stale(c) { return clamp(this.t - (this.seen.get(c) ?? -45), 0, 150); }
  stories(S) {
    const out = [], posW = (c) => (23 - (c.pos ?? 22)) * 0.9;
    if (S.isRace) {
      const run = S.order.filter((c) => !c.retired && !c.parked && !c.tm.finish);
      if (S.state === "grid") {
        // before the lights: down the grid, row by row
        const k = Math.floor(this.t / 2.6) % Math.max(1, Math.ceil(S.order.length / 2)), a = S.order[k * 2], b = S.order[k * 2 + 1];
        if (a) out.push({ type: "wide", car: a, also: b ?? null, score: 100, len: 2.6, title: k === 0 ? "THE FRONT ROW" : `ROW ${k + 1}`, sub: [a, b].filter(Boolean).map((c) => `P${c.pos ?? S.order.indexOf(c) + 1} ${c.driver.name}`).join(" · "), view: k % 3 === 2 ? "heli" : "orbit" });
        return out;
      }
      for (let k = 1; k < run.length; k++) {
        const a = run[k - 1], b = run[k];
        if (a.inPit || b.inPit) continue;
        const gap = this.gap(S, b, a);
        if (gap > 1.7) continue;
        // how many more are right behind: a train of cars is a better picture than a pair
        let last = b, n = 2; for (let j = k + 1; j < run.length && !run[j].inPit && this.gap(S, run[j], run[j - 1]) < 1.1; j++) { last = run[j]; n++; }
        out.push({ type: n >= 3 ? "group" : "battle", car: a, also: n >= 3 ? last : b, chaser: b, n, gapOf: [b, a],
          score: 30 + (1.7 - gap) * 26 + posW(a) + Math.max(this.stale(a), this.stale(b)) * 0.3 + (n >= 3 ? 6 + n : 0), len: 8 + this.rand() * 4 });
      }
      for (const c of run) out.push({ type: "solo", car: c, score: 6 + posW(c) * 0.55 + this.stale(c) * 0.42 + (c === run[0] ? 8 : 0) + (c.inPit ? -30 : 0), len: 5 + this.rand() * 2.5 });
      if (S.flag) { // after the flag: whoever is next to reach the line
        const next = run.filter((c) => !c.inPit).sort((a, b) => S.T.gap(a.s, S.T.L) - S.T.gap(b.s, S.T.L))[0];
        if (next) out.push({ type: "solo", car: next, score: 70, len: 4, view: "tv", title: `P${next.pos ?? "-"}`, sub: `${next.driver.name} to the flag` });
      }
    } else {
      const out2 = S.order.filter((c) => !c.parked && !c.retired);
      for (const c of out2) {
        const flying = !!c.tm.valid && !c.inPit;
        out.push({ type: flying ? "lap" : "solo", car: c, flying, score: (flying ? 34 : c.inPit ? 4 : 14) + posW(c) * 0.5 + this.stale(c) * 0.4, len: 6 + this.rand() * 3 });
      }
      if (!out2.length) { const c = S.order[Math.floor(this.t / 6) % Math.max(1, S.order.length)]; if (c) out.push({ type: "garage", car: c, score: 1, len: 6, view: ["orbit", "tv", "orbit", "heli"][Math.floor(this.t / 6) % 4] }); }
    }
    return out;
  }
  /** Seconds from a back to b (ahead), from the timing where it is known, from distance and speed otherwise. */
  gap(S, a, b) {
    const g = S.gapTo ? S.gapTo(a, b) : 0;
    if (g > 0) return g;
    const d = (b.dist ?? 0) - (a.dist ?? 0);
    return d <= 0 ? 0.05 : d / Math.max(25, Math.abs(a.speed ?? 0));
  }

  // ---------------------------------------------------------------- cuts
  cut(S) {
    let s = null;
    const list = this.stories(S).sort((a, b) => b.score - a.score), u = this.urgent[0];
    // news first; small news (a pit stop far down the order) only when nothing better is going on
    if (u && (u.prio >= 45 || !list.length || u.prio + 28 >= list[0].score)) s = this.urgent.shift();
    else {
      if (!list.length) { this.shot = null; return null; }
      // not always the very best: one of those close to it, so that two races never get the same broadcast
      const near = list.filter((x) => x.score >= list[0].score - 9).slice(0, 4);
      let r = this.rand() * near.reduce((a, x) => a + (x.score - list[0].score + 10), 0);
      s = near[near.length - 1]; for (const x of near) { r -= x.score - list[0].score + 10; if (r <= 0) { s = x; break; } }
      s.prio = s.type === "battle" || s.type === "group" ? 30 : 10;
    }
    s.at = this.t; s.until = this.t + (s.len ?? 6);
    s.lead = s.car;
    this.shot = s;
    this.angle(s, s.view);
    this.log.push({ t: this.t, type: s.type, car: s.car.driver.code, also: s.also?.driver.code ?? null, view: s.view });
    if (this.log.length > 400) this.log.shift();
    return s;
  }
  /** Choose (or change) the camera for the story on screen. */
  angle(s, fixed) {
    const table = CAMS[s.type] ?? CAMS.solo, last = this.views[this.views.length - 1], before = this.views[this.views.length - 2];
    let view = fixed;
    if (!view) {
      // never the camera it is on, not the same camera three times running, and not from one on-board straight to another
      const pool = table.filter(([v]) => v !== s.view && !(v === last && v === before) && !(ONBOARD.includes(v) && ONBOARD.includes(last)));
      const list = pool.length ? pool : table;
      let r = this.rand() * list.reduce((a, x) => a + x[1], 0);
      view = list[list.length - 1][0]; for (const [v, w] of list) { r -= w; if (r <= 0) { view = v; break; } }
    }
    s.view = view;
    // from behind or on board the picture belongs to the chasing car, with its rival ahead in shot
    if ((s.type === "battle" || s.type === "pass" || s.type === "group") && s.chaser) s.car = ONBOARD.includes(view) ? s.chaser : s.lead;
    s.pair = !ONBOARD.includes(view) && view !== "orbit" ? s.also ?? null : null;
    s.angleAt = this.t + (ONBOARD.includes(view) ? 3.6 + this.rand() * 2 : 4.5 + this.rand() * 3);
    this.views.push(view); if (this.views.length > 6) this.views.shift();
  }

  // ---------------------------------------------------------------- the caption
  caption(s, S) {
    const c = s.lead ?? s.car;
    s.color = c.team?.livery?.[0] ?? "#ffffff";
    if (s.type === "battle" && s.gapOf) {
      const [b, a] = s.gapOf, g = this.gap(S, b, a);
      s.title = `BATTLE FOR P${a.pos ?? "-"}`; s.sub = `${a.driver.code}  ·  ${b.driver.code} +${g.toFixed(1)}`;
    } else if (s.type === "group" && s.gapOf) {
      const a = s.gapOf[1];
      s.title = `P${a.pos ?? "-"} TO P${(a.pos ?? 0) + s.n - 1}`; s.sub = `${s.n} cars together · led by ${a.driver.name}`;
    } else if (s.type === "solo" && !s.title) {
      s.title = c === S.order[0] && S.isRace ? "RACE LEADER" : c.driver.name.toUpperCase();
      const ahead = S.isRace && (c.pos ?? 1) > 1 ? S.order[(c.pos ?? 1) - 2] : null, g = ahead && !ahead.inPit && !c.inPit ? this.gap(S, c, ahead) : 0;
      s.sub0 = S.isRace ? `${c === S.order[0] ? c.driver.name : `P${c.pos ?? "-"}`} · ${c.team.short}${c.inPit ? " · in the pit lane" : g > 0.05 && g < 60 ? ` · +${g.toFixed(1)} to ${ahead.driver.code}` : ""}`
        : `${c.team.short}${c.tm.best ? ` · P${c.pos ?? "-"} · ${fmt(c.tm.best)}` : " · no time yet"}`;
      s.sub = s.sub0; s.titled = true;
    } else if (s.type === "solo" && s.titled) {
      const ahead = S.isRace && (c.pos ?? 1) > 1 ? S.order[(c.pos ?? 1) - 2] : null, g = ahead && !ahead.inPit && !c.inPit ? this.gap(S, c, ahead) : 0;
      if (S.isRace) s.sub = `${c === S.order[0] ? c.driver.name : `P${c.pos ?? "-"}`} · ${c.team.short}${c.inPit ? " · in the pit lane" : g > 0.05 && g < 60 ? ` · +${g.toFixed(1)} to ${ahead.driver.code}` : ""}`;
    } else if (s.type === "lap" && !s.title) {
      s.title = c.driver.name.toUpperCase(); s.sub = `${c.team.short} · on a flying lap${c.tm.best ? ` · best ${fmt(c.tm.best)}` : ""}`;
    } else if (s.type === "garage" && !s.title) { s.title = "IN THE GARAGES"; s.sub = "The cars are being prepared"; }
  }
}
