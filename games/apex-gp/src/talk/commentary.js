// The commentary box: a lead commentator who calls what happens and an expert who adds to it. It reads the
// session's events and the running order, knows the circuit's corners by name, and remembers what happened
// earlier in the weekend and the season (given to it when the session begins). It only writes the lines:
// say(role, text, { priority, ttl, cut }) is the game's (a voice and a caption).
//
// Every line here is written for this game. Phrases that belong to real commentators are not used.
import { TYRES } from "../sim/car.js";
import { where, cornerNear, firstCorner, cornersOf } from "../sim/corners.js";
import { PLACES } from "../data/places.js";

const fmt = (t) => (!t ? "no time" : `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, "0")}`);
const ORD = ["", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th", "13th", "14th", "15th", "16th", "17th", "18th", "19th", "20th", "21st", "22nd"];
const WORD = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const gapSay = (g) => (g < 0.95 ? `${Math.max(1, Math.round(g * 10))} tenth${Math.round(g * 10) > 1 ? "s" : ""}` : `${g.toFixed(1)} seconds`);
const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const FAIL = { engine: "an engine failure", gearbox: "a gearbox failure", hydraulics: "a hydraulics failure", "power unit": "a power unit failure", brakes: "a brake failure", suspension: "a suspension failure" };

export class Commentary {
  /** o: { say(role, text, opts), busy() → lines waiting, rand } */
  constructor(o) { this.o = o; this.rand = o.rand ?? Math.random; this.turn = {}; this.S = null; this.clock = 0; this.lastLead = -99; this.lastP = 0; this.took = false; }
  nm(car) { return car.driver.name.split(" ").pop(); }
  full(car) { return car.driver.name; }
  byId(id) { const c = this.S.cars.find((x) => x.driver.id === id); return c ? this.nm(c) : null; }
  /** One of several ways to say a thing, never the same twice running. */
  one(key, a) { const n = a.length, t = this.turn; if (t[key] === undefined) t[key] = Math.floor(this.rand() * n); else t[key] = (t[key] + 1 + (n > 2 && this.rand() < 0.4 ? 1 : 0)) % n; return a[t[key]]; }
  /**
   * The lead commentator. A line is dropped when too much has just been said: the bigger the news, the sooner it may
   * follow the last line (p 9 always; 7-8 after 2.5 s; 5-6 after 4.5 s; less only when nobody is talking).
   */
  lead(text, p = 3, o = {}) {
    const since = this.clock - this.lastLead, wait = p >= 9 ? 0 : p >= 7 ? 2.5 : p >= 5 ? 4.5 : 7;
    this.took = !!o.must || (!(since < wait && p <= this.lastP) && !(p <= 4 && !this.idle())); // (must: said whatever else is going on)
    if (!this.took) return false;
    this.lastLead = this.clock; this.lastP = p; this.quiet = 0;
    this.o.say("lead", text, { priority: p, ttl: o.ttl ?? (p >= 6 ? 8 : 4), cut: !!o.cut });
    return true;
  }
  /** The expert follows a line of the lead's that was said (or speaks alone: o.alone). */
  expert(text, p = 2, o = {}) { if (!this.took && !o.alone) return; this.quiet = 0; this.o.say("expert", text, { priority: p, ttl: o.ttl ?? 7 }); }
  at(car) { return where(this.S.T, car.s); }
  idle() { return (this.o.busy?.() ?? 0) === 0; }

  /** A session begins (or is gone on with). ctx: { place, session, laps, round, rounds, mem: { … } } */
  begin(S, ctx = {}) {
    Object.assign(this, { S, ctx, quiet: 0, seen: new Map(), pairT: new Map(), duel: new Map(), duelT: 0, scan: 0, topic: 0, started: S.isRace ? S.state !== "grid" : true, firstCalled: S.t > 6, lapCalled: 0, purple: [0, 0, 0], history: [], prevOrder: null, lastLap: false, limpT: -99, clockSaid: -1, modes: new Map(), outT: -99,
      gaps: new Map(), gapT: 0, offT: new Map(), lapped: new Set(), worn: new Set(), vmax: new Map(), placeSaid: 0, watchT: 0 });
    if (S.t > 1 || (S.isRace && S.state !== "grid")) return; // gone on with: no welcome twice
    const m = ctx.mem ?? {}, K = S.K, place = ctx.place ?? S.T.c.name;
    if (S.isRace) {
      this.lead(this.one("hello", [`Welcome to ${place}. ${S.laps} laps of ${S.type === "sprint" ? "sprint racing" : "racing"} are ahead of us.`, `This is ${place}, and the ${S.type === "sprint" ? "sprint" : "race"} is moments away: ${S.laps} laps.`, `Hello from ${place}, where the grid is formed for ${S.laps} laps.`]), 4, { ttl: 12 });
      const pole = S.order?.[0] ?? S.cars.find((c) => c.tm.grid === 1), p2 = S.cars.find((c) => c.tm.grid === 2);
      const bits = [];
      if (pole) bits.push(m.pole && m.pole === pole.driver.id ? `${this.full(pole)} starts from the pole position he won in qualifying${p2 ? `, with ${this.nm(p2)} alongside` : ""}.` : `${this.full(pole)} starts at the front${p2 ? `, ${this.nm(p2)} alongside him` : ""}.`);
      if (m.sprint && this.byId(m.sprint)) bits.push(`${this.byId(m.sprint)} won the sprint here.`);
      else if (m.practice && this.byId(m.practice)) bits.push(`${this.byId(m.practice)} was quickest in practice.`);
      if (m.leader && m.played > 0 && this.byId(m.leader.id)) bits.push(m.second && m.leader.pts > m.second.pts ? `${this.byId(m.leader.id)} leads the championship on ${m.leader.pts} points, ${m.leader.pts - m.second.pts} clear of ${this.byId(m.second.id) ?? "the next man"}.` : `${this.byId(m.leader.id)} heads the championship on ${m.leader.pts} points.`);
      else if (ctx.round === 1 && ctx.rounds > 1) bits.push("It is the first round of the season: everybody starts on zero.");
      if (m.last && this.byId(m.last.winner)) bits.push(`Last time out, ${this.byId(m.last.winner)} won at ${m.last.place}.`);
      if (S.wet > 0.15) bits.push("And the track is wet, which changes everything.");
      if (bits.length) this.expert(bits.slice(0, 3).join(" "), 3, { ttl: 14, alone: true });
    } else {
      const mins = Math.round((S.partEnd - S.t) / 60);
      this.lead(K.parts ? `${K.name} at ${place}. ${K.parts[0]} is under way: ${mins} minutes, and the slowest ${WORD[S.cars.length - K.cut[0]] ?? S.cars.length - K.cut[0]} go no further.` : `${ctx.session ?? K.name} at ${place}: ${mins} minutes for the teams to find a set-up.`, 4, { ttl: 12 });
      if (m.practice && K.parts && this.byId(m.practice)) this.expert(`${this.byId(m.practice)} set the pace in practice. Let us see if that holds when it counts.`, 2, { ttl: 12, alone: true });
      else if (m.leader && m.played > 0 && this.byId(m.leader.id)) this.expert(`${this.byId(m.leader.id)} arrives here leading the championship on ${m.leader.pts} points.`, 2, { ttl: 12, alone: true });
    }
  }

  /** Something happened (an event of the session). focus: the car the camera is on. */
  event(e, focus) {
    const S = this.S; if (!S || !e) return;
    const c = e.car, n = c ? this.nm(c) : "", top = c ? (c.pos ?? 99) <= 10 || c === focus || c.player : false;
    switch (e.type) {
      case "light": if (e.n === 1) this.lead(this.one("lights", ["The red lights are coming on.", "Here come the lights.", "Engines up, eyes on the lights.", "Five red lights, one at a time.", "Twenty-two drivers watch the gantry."]), 6, { ttl: 3 }); break;
      case "go": this.started = true; this.lead(this.one("go", [`Lights out! We are racing at ${this.ctx.place ?? S.T.c.name}!`, `The lights go out, and ${S.laps} laps begin!`, "And they are away! All of them off the line cleanly.", "Out go the lights, and the field charges for the first corner!"]), 9, { cut: true, ttl: 4 }); break;
      case "crash": {
        if (e.heavy) { this.lead(this.one("heavy", [`Big accident! ${n} has hit the barrier hard ${this.at(c)}, and that car is going nowhere.`, `${n} is in the wall ${this.at(c)}! A heavy one, and the ${c.team.short} is wrecked.`, `Oh, that is a big hit for ${n} ${this.at(c)}! His race ends in the barrier.`]), 9, { cut: true }); this.expert(this.one("heavy2", ["The good news: he is out of the car and walking away.", "He is climbing out unaided, and that is all that matters.", "The car did its job there. He is out and he is fine."]), 6, { ttl: 12 }); }
        else if (top || this.idle()) { this.lead(this.one("crash", [`${n} is into the barrier ${this.at(c)}!`, `${n} has hit the wall ${this.at(c)}! He spins, but he keeps it going.`, `A mistake from ${n} ${this.at(c)}, and he has touched the barrier.`, `${n} clouts the wall ${this.at(c)}!`]), top ? 7 : 4, { cut: top }); if (top) this.expert(this.one("crash2", ["He just asked too much of the rear tyres on the way in.", "A snap of oversteer, and there is no room for it here.", "He will be worried about that front wing now.", "That is a lot of lap time gone, and maybe some damage too."]), 3); }
        this.note("crash", e); break;
      }
      case "contact": if (e.hard) { const o = this.nm(e.other); this.lead(e.spun ? this.one("spun", [`${n} has hit ${o} ${this.at(c)}, and ${o} is round!`, `Contact ${this.at(c)}! ${o} is spun round by ${n}!`, `${n} tags ${o} ${this.at(c)}, and ${o} is facing the wrong way!`]) : this.one("contact", [`Contact! ${n} and ${o} have come together ${this.at(c)}!`, `They have touched! ${n} into the back of ${o} ${this.at(c)}.`, `${n} and ${o} bang wheels ${this.at(c)}!`]), 8, { cut: true }); this.expert(this.one("contact2", ["The stewards will want a look at that one.", `${n} was never going to get that stopped in time.`, "That is one for the stewards' room.", "Neither of them left the other much room there."]), 4); this.note("contact", e); } break;
      case "wing": if (top || this.idle()) { this.lead(this.one("wing", [`${n} has front wing damage. That will mean a longer stop.`, `The front wing on the ${c.team.short} of ${n} is broken.`, `${n} is carrying a broken front wing, and he will lose grip everywhere with that.`]), top ? 6 : 3); } break;
      case "puncture": this.lead(this.one("punct", [`Puncture for ${n}! The tyre has let go ${this.at(c)}.`, `${n} has a puncture! He has to nurse it back to the pits.`, `That is a flat tyre on the ${c.team.short} of ${n}, and a long, slow way back.`]), top ? 7 : 5, { cut: top }); if (e.why === "debris") this.expert("He ran over the debris there, and that is the price.", 3); else if (top) this.expert(this.one("punct2", ["Every second on three wheels costs him places.", "The danger now is the tyre coming apart and damaging the floor."]), 2); this.note("puncture", e); break;
      case "retire": {
        if (e.why === "mechanical") { this.lead(this.one("fail", [`${n} is slowing! That looks like ${FAIL[e.kind] ?? "a failure"}, and his race is over.`, `Smoke from the back of the ${c.team.short}! ${n} is out with ${FAIL[e.kind] ?? "a failure"}.`, `Heartbreak for ${n}: ${FAIL[e.kind] ?? "a failure"} ${this.at(c)}, and he pulls off.`]), 8, { cut: top }); this.expert(c.pos <= 6 ? `He was running ${ORD[c.pos]}. Those are big points gone for ${c.team.short}.` : this.one("fail2", [`A long walk back for ${n}.`, `${c.team.short} will want to know what let go there.`]), 3); }
        else if (e.why === "damage" && !this.recent("heavy", c)) this.lead(`${n} is out of the race. Too much damage on that ${c.team.short}.`, 6);
        else if (e.why === "stopped") this.lead(`${n} has stopped ${this.at(c)}, and that is his race done.`, 5);
        this.note("retire", e); break;
      }
      case "debris": this.lead(this.one("debris", [`There is debris on the track ${this.at(c)}. Yellow flags in sector ${e.sector}.`, `Pieces of carbon on the racing line ${this.at(c)}: yellows in sector ${e.sector}.`]), 5); break;
      case "yellow": if (!this.recent("yel", null, 6)) { this.lead(this.one("yellow", [`Yellow flags in sector ${e.sector}: ${n} has stopped ${this.at(c)}.`, `Yellows are out in sector ${e.sector} for the ${c.team.short} of ${n}.`]), 6); this.mark("yel"); } break;
      case "recovery": this.lead(this.one("recov", [`The marshals are out to recover the ${c.team.short} of ${n}.`, `Here come the marshals and the recovery vehicle for ${n}'s car.`, `The recovery crew is on its way to the stranded ${c.team.short}.`]), 4); this.expert(this.one("recov2", ["Brave people, the marshals. No overtaking through there while they work.", "Drivers have to lift through that sector until the car is gone."]), 2); break;
      case "cleared": this.lead(e.what === "debris" ? this.one("swept", [`The debris in sector ${e.sector} has been swept away.`, "The marshals have cleared the track of debris."]) : this.one("lifted", [`The ${c.team.short} has been lifted clear.`, `${n}'s car is behind the barrier now.`]), 3); break;
      case "green": if (S.yellow.length === 0 && !this.recent("green", null, 8)) { this.lead(this.one("green", ["Green flag. The track is clear.", "We are green again.", "All clear: back to racing."]), 5); this.mark("green"); } break;
      case "penalty": this.lead(this.one("pen", [`A ${e.sec} second penalty for ${n}, for ${e.why}.`, `The stewards have decided: ${e.sec} seconds for ${n} for ${e.why}.`, `${n} is given ${e.sec} seconds for ${e.why}.`]), 6, { must: true, ttl: 10 }); this.expert(S.isRace ? this.one("pen2", ["He can serve that at his next stop, or have it added at the end.", `That could cost ${n} a place or two when it is all added up.`]) : "Hard to argue with that.", 2); break;
      case "serving": this.lead(this.one("serve", [`${n} is in the pits and serving his ${e.sec} second penalty. The crew may not touch the car until it is done.`, `${n} sits in his pit box for ${e.sec} seconds before the stop can begin: that is the penalty being served.`]), 5); break;
      case "pitstop":
        if (e.phase === "in" && (top || this.idle())) this.lead(this.one("pitin", [`${n} comes in from ${ORD[c.pos] ?? "the back"}.`, `Into the pits goes ${n}.`, `${c.team.short} call ${n} in.`, `${n} peels off into the pit lane.`, `Here comes ${n} for his stop.`, `${n} is in. The crew is out and waiting.`]), top ? 4 : 2);
        else if (e.phase === "out" && (top || this.idle())) { const slow = e.time > 5, quick = e.time < 2.4, tyre = TYRES[e.tyre]?.name.toLowerCase() ?? "", pos = S.order.indexOf(c) + 1, ahead = pos > 1 ? S.order[pos - 2] : null;
          this.lead(this.one("pitout", [`${slow ? "A slow one: " : quick ? "A quick one: " : ""}${e.time.toFixed(1)} seconds for ${n}, and he leaves on the ${tyre} tyre.`, `${n} is away again after ${e.time.toFixed(1)} seconds${slow ? ", and that was slow" : quick ? ", and that was sharp" : ""}. He is on the ${tyre} tyre for this stint.`, `${e.time.toFixed(1)} seconds stationary for ${n}. He has the ${tyre} tyre on now.`]), top ? 4 : 2);
          if (slow && top) this.expert(this.one("pitslow", ["That has cost him track position, no question.", "A wheel was slow to go on there, and it shows on the clock.", `${c.team.short} will not enjoy watching that one back.`]), 2);
          else if (top && pos > 0) this.expert(this.one("rejoin", [`He rejoins in ${ORD[pos]}${ahead && !ahead.inPit ? `, behind ${this.nm(ahead)}` : ""}.`, `That puts him back out in ${ORD[pos]}.`, quick ? "The crew gave him everything there. Now it is up to him." : `Out he comes in ${ORD[pos]}, on tyres that need a lap to wake up.`]), 2); }
        break;
      case "rain": this.lead(e.start ? this.one("rain", ["Rain is starting to fall. Now the pit walls have a decision to make.", "Spots of rain on the cameras! This could turn the session on its head."]) : "The rain has stopped, and a dry line will start to appear.", 6); break;
      case "lap": this.lapDone(e, focus); break;
      case "sector": this.sector(e, focus); break;
      case "lastlap": if (c === S.order[0] && !this.lastLap) { this.lastLap = true; const second = S.order[1], g = second ? S.gapTo(second, c) : 0; this.lead(`Last lap! ${n} leads${second && g > 0 ? ` ${this.nm(second)} by ${gapSay(g)}` : ""}.`, 7); } break;
      case "finish": this.finish(e, focus); break;
      case "flag": if (!S.isRace) this.lead(this.one("timeup", ["The chequered flag is out. Anyone on a lap may finish it.", "Time is up, but those on a flying lap can complete it."]), 5); break;
      case "part": if (e.part > 0) this.lead(`${e.name} begins: ${Math.round((S.partEnd - S.t) / 60)} minutes${e.part === 1 ? `, and the slowest ${WORD[S.inPart.length - S.K.cut[1]] ?? ""} go out` : ", and this is for pole position"}.`, 5); break;
      case "partend": this.partEnd(e); break;
      case "limits": if (e.deleted) this.lead(`${n} ran wide beyond the track limits. That lap time is deleted.`, 5); break;
    }
  }
  note(kind, e) { this.history.push({ kind, t: this.S.t, car: e.car, e }); this.mark(kind === "crash" && e.heavy ? "heavy" : kind, e.car); }
  mark(key, car = null) { this.seen.set(key + (car ? car.driver.id : ""), this.S.t); }
  recent(key, car = null, within = 10) { const t = this.seen.get(key + (car ? car.driver.id : "")); return t !== undefined && this.S.t - t < within; }

  lapDone(e, focus) {
    const S = this.S, c = e.car, n = this.nm(c);
    if (S.isRace) {
      if (c === S.order[0] && e.lap > this.lapCalled) {
        this.lapCalled = e.lap; const left = S.laps - e.lap;
        if (e.lap === 1) { const o = S.order, up = S.cars.filter((x) => !x.retired).map((x) => [x.tm.grid - x.pos, x]).sort((a, b) => b[0] - a[0])[0]; this.lead(`At the end of lap one, ${this.nm(o[0])} leads ${list(o.slice(1, 3).map((x) => this.nm(x)))}.`, 5); if (up && up[0] >= 2) this.expert(`The big mover is ${this.nm(up[1])}: up ${WORD[up[0]] ?? up[0]} places from ${ORD[up[1].tm.grid]} on the grid.`, 3); }
        else if (left === Math.floor(S.laps / 2) && S.laps >= 6) this.lead(`Half distance. ${n} leads, ${left} laps to go.`, 3);
        else if ((left === 10 || left === 5 || left === 3) && S.laps > left + 2) this.lead(`${WORD[left][0].toUpperCase() + WORD[left].slice(1)} laps to go, and ${n} is in front.`, 3);
      }
      if (e.fastest && e.lap > 2 && !this.recent("fl", null, 20)) { this.lead(`Fastest lap of the race for ${n}: ${fmt(e.time)}.`, 3); this.mark("fl"); }
      return;
    }
    if (e.cut) return;
    const pos = S.inPart.slice().sort((a, b) => (a.tm.best || 1e9) - (b.tm.best || 1e9)).indexOf(c) + 1, set = S.inPart.filter((x) => x.tm.best).length, K = S.K, last = K.parts && S.part === K.parts.length - 1;
    if (e.fastest && set > 2) { const second = S.inPart.filter((x) => x !== c && x.tm.best).sort((a, b) => a.tm.best - b.tm.best)[0]; this.lead(this.one("p1", [`${n} goes fastest! A ${fmt(e.time)}${second ? `, ${gapSay(second.tm.best - e.time)} quicker than ${this.nm(second)}` : ""}.`, `Top of the times for ${n}: ${fmt(e.time)}.`, `${last ? "Provisional pole" : "P 1"} for ${n} with a ${fmt(e.time)}!`]), 6); if (last && S.flag) this.expert("And with the flag out, that might just be enough.", 3); }
    else if (e.pb && (pos <= 3 || c === focus || c.player) && set > 3) this.lead(this.one("imp", [`${n} improves and goes ${ORD[pos]} with a ${fmt(e.time)}.`, `A better lap from ${n}: ${ORD[pos]} now.`, `${n} crosses the line: ${fmt(e.time)}, and that is ${ORD[pos]}.`]), c === focus ? 4 : 3);
    else if (!e.pb && (c === focus || c.player)) this.lead(this.one("noimp", [`No improvement for ${n}. He stays ${ORD[pos]}.`, `${n} cannot find the time on that lap.`]), 3);
    if (K.parts && S.part < K.parts.length - 1 && S.flag && pos > K.cut[S.part] && (c === focus || c.player || this.idle())) this.expert(`That leaves ${n} in the drop zone, ${ORD[pos]}, and out of time.`, 3);
  }
  sector(e, focus) {
    const S = this.S, c = e.car, n = this.nm(c), k = e.k + 1, set = S.inPart.filter((x) => x.tm.best).length;
    if (e.best && set > 2 && S.t - this.purple[e.k] > 12) { this.purple[e.k] = S.t; this.lead(this.one("purple", [`${n} goes purple in sector ${k}.`, `Fastest of anyone in sector ${k}: ${n}.`, `A purple sector ${k} for ${n}. This lap is alive.`]), c === focus ? 6 : 5, { ttl: 4 }); }
    else if (c === focus || c.player) {
      if (e.pb && !e.best) this.lead(this.one("green", [`Personal best in sector ${k} for ${n}: that is a green.`, `${n} is up on his own best through sector ${k}.`]), 3, { ttl: 3 });
      else if (!e.pb && c.tm.bestSec[e.k] && e.time - c.tm.bestSec[e.k] < 2.5) this.lead(this.one("yel", [`Yellow in sector ${k}: ${n} is ${gapSay(e.time - c.tm.bestSec[e.k])} down on his best there.`, `${n} loses ${gapSay(e.time - c.tm.bestSec[e.k])} in sector ${k}.`]), 3, { ttl: 3 });
    }
  }
  partEnd(e) {
    const S = this.S;
    if (e.final) {
      const o = S.finalOrder ?? S.order, p = o[0], q = o[1];
      if (S.K.parts && p) { this.lead(`${this.full(p)} takes pole position at ${this.ctx.place ?? S.T.c.name} with a ${fmt(p.tm.qBest ?? p.tm.best)}!`, 8); if (q) this.expert(`${this.nm(q)} will start alongside, ${gapSay((q.tm.qBest ?? q.tm.best) - (p.tm.qBest ?? p.tm.best))} away${o[2] ? `, with ${this.nm(o[2])} third` : ""}.`, 4, { ttl: 12 }); }
      else if (p) this.lead(`That is the end of the session. ${this.full(p)} was quickest with a ${fmt(p.tm.best)}${q ? `, from ${this.nm(q)}` : ""}.`, 6);
    } else {
      const out = (e.out ?? []).map((id) => this.byId(id)).filter(Boolean);
      this.lead(`That is the end of ${e.name}.${out.length ? ` Out go ${list(out.slice(0, 6))}.` : ""}`, 6, { ttl: 12 });
    }
  }
  finish(e, focus) {
    const S = this.S, c = e.car, n = this.nm(c), m = this.ctx.mem ?? {};
    if (e.pos === 1) {
      this.lead(this.one("win", [`${this.full(c)} wins at ${this.ctx.place ?? S.T.c.name}!`, `The chequered flag falls, and ${this.full(c)} takes victory for ${c.team.short}!`, `${n} crosses the line and wins the ${S.type === "sprint" ? "sprint" : "race"}!`]), 9, { cut: true, ttl: 8 });
      const bits = [];
      if (S.type === "race" && m.wins) { const w = (m.wins[c.driver.id] ?? 0) + 1; bits.push(w === 1 ? "That is his first win of the season." : `That is win number ${w} of the season for him.`); }
      if (c.tm.grid > 3) bits.push(`And he did it from ${ORD[c.tm.grid]} on the grid.`);
      else if (c.tm.grid === 1) bits.push("From pole to the flag: he controlled it.");
      if (bits.length) this.expert(bits.join(" "), 5, { ttl: 14, alone: true });
    } else if (e.pos <= 3) this.lead(e.pos === 2 ? `${n} comes home second.` : `And ${n} completes the podium in third.`, 7, { ttl: 14, must: true });
    else if (c === focus || c.player) this.lead(`${n} takes the flag in ${ORD[e.pos]}.`, 4);
    if (e.pos === 3 && m.leader && m.points) {
      const P = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], pts = S.type === "sprint" ? [8, 7, 6, 5, 4, 3, 2, 1] : P;
      const now = S.cars.map((x) => [(m.points[x.driver.id] ?? 0) + (x.tm.finish && !x.retired ? pts[x.pos - 1] ?? 0 : 0), x]).sort((a, b) => b[0] - a[0]);
      if (now[0] && now[1]) this.expert(`As it stands, ${this.nm(now[0][1])} leaves here with ${now[0][0]} points in the championship${now[0][0] > now[1][0] ? `, ${now[0][0] - now[1][0]} ahead of ${this.nm(now[1][1])}` : ""}.`, 4, { ttl: 20, alone: true });
    }
  }

  /** The replay director is about to show something again. */
  replay(kind, car, other) {
    const n = car ? this.nm(car) : "";
    const text = { crash: [`Let us see that again: ${n} into the barrier.`, `Here is the replay of ${n}'s accident.`], contact: [`Another look at the contact between ${n} and ${other ? this.nm(other) : "the other car"}.`, `Here is how ${n} and ${other ? this.nm(other) : "his rival"} came together.`], pass: [`Watch this move again from ${n}.`, `Here is the replay of that overtake by ${n}.`], start: ["Here is the start again.", "Let us look at the start once more."], puncture: [`This is where ${n} picked up the puncture.`], retire: [`And this is the moment it went wrong for ${n}.`], finish: [`The moment of victory for ${n}, once more.`] }[kind];
    if (text) this.lead(this.one("rp" + kind, text), 6, { ttl: 5 });
    const more = { crash: ["Watch the rear step out just before the kerb.", "You can see how late he is on the brakes there.", "From this angle you see how little room there is."], contact: ["See the car ahead move across, just a little, under braking.", "He was committed, and the gap closed."], pass: ["Late on the brakes, and he makes it stick.", "He set that up two corners earlier.", "All the battery spent in one go, and it works."], start: ["Look at the reaction off the line from the front row."] }[kind];
    if (more) this.expert(this.one("rq" + kind, more), 4, { ttl: 7 });
  }

  /** Every frame: overtakes, duels, the first corner, and something to say when it is quiet. */
  tick(dt, focus) {
    const S = this.S; this.clock += dt; if (!S || S.state === "done") return;
    this.quiet += dt;
    if (!S.isRace) { this.timed(focus); if (this.quiet > 10 && this.idle()) this.fill(focus); return; }
    if (S.state !== "green") return;
    if (!this.firstCalled && S.t > 3.8) { this.firstCalled = true; const o = S.order, fc = firstCorner(S.T); this.lead(`${this.nm(o[0])} leads into ${fc ? fc.say : "the first corner"}${o[1] ? `, ${this.nm(o[1])} behind him` : ""}.`, 8, { ttl: 6 }); this.prevOrder = null; }
    if ((this.scan -= dt) > 0) return;
    this.scan = 0.4;
    const o = S.order, run = (c) => !c.inPit && !c.retired && !c.tm.finish && !c.parked, prev = this.prevOrder;
    // overtakes: two cars on the track that have changed places since the last look
    if (prev && S.t > 12) for (let i = 0; i < o.length - 1; i++) {
      const a = o[i], b = o[i + 1];
      if (!run(a) || !run(b) || prev.get(a) === undefined || prev.get(b) === undefined || prev.get(a) < prev.get(b)) continue;
      if (Math.abs(a.dist - b.dist) > 45 || Math.abs(a.speed) < 18) continue;
      const key = a.driver.id + ">" + b.driver.id, back = b.driver.id + ">" + a.driver.id;
      if (S.t - (this.pairT.get(key) ?? -99) < 15) continue;
      const again = S.t - (this.pairT.get(back) ?? -99) < 25; this.pairT.set(key, S.t);
      const A = this.nm(a), B = this.nm(b), pos = i + 1, w = this.at(a), limp = b.flat || b.wing > 0.4 || Math.abs(b.speed) < 30, p = pos === 1 ? 8 : pos <= 3 ? 7 : pos <= 10 ? 5 : 3;
      if (p <= 3 && !this.idle() && a !== focus && b !== focus) continue;
      this.history.push({ kind: "pass", t: S.t, car: a, other: b, pos });
      if (limp) { if (pos <= 10 && this.clock - this.limpT > 20) { this.limpT = this.clock; this.lead(`${A} goes by the wounded car of ${B} for ${ORD[pos]}.`, Math.min(5, p - 1)); } }
      else if (pos === 1) this.lead(this.one("newlead", [`We have a new leader! ${A} takes it from ${B} ${w}!`, `${A} is through! He passes ${B} for the lead ${w}!`, `The lead changes ${w}: ${A} is in front!`]), p, { cut: true });
      else if (again) this.lead(this.one("back", [`And ${A} takes the place straight back from ${B}!`, `${A} fights back and is ${ORD[pos]} again!`]), p);
      else this.lead(this.one("pass", [`${A} goes through on ${B} ${w} for ${ORD[pos]}!`, `${A} makes the move ${w} and takes ${ORD[pos]} from ${B}.`, `Round the outside ${w}! ${A} is up to ${ORD[pos]}.`, `${A} dives inside ${B} ${w}, and that is ${ORD[pos]}.`, `${B} could not hold him off: ${A} is ${ORD[pos]} now.`, `${A} is through ${w}, and ${ORD[pos]} place changes hands.`, `Side by side ${w}, and it is ${A} who comes out ahead of ${B}.`, `${A} has the run on ${B}, pulls out, and takes ${ORD[pos]}.`]), p);
      if (pos <= 10 && !limp) { const dw = b.wear - a.wear; this.expert(dw > 0.2 ? `${A} has much the fresher tyres, and it shows.` : this.one("pass2", ["He had been lining that one up for a while.", "Brave on the brakes, and fair.", `${B} left the door open just enough.`, "That is how you use the battery: all of it down one straight.", `Now can ${A} pull away, or does ${B} come straight back at him?`, "Clean, decisive, and done before the corner.", `${B} saw him coming and could do nothing about it.`, "He got the exit of the corner before just right, and the rest followed."]), 2); }
    }
    this.prevOrder = new Map(o.map((c, i) => [c, run(c) ? i : undefined]));
    // duels: nose to tail for a while
    if (S.t - this.duelT > 13) for (let i = 0; i < Math.min(o.length - 1, 12); i++) {
      const a = o[i], b = o[i + 1], key = a.driver.id + b.driver.id;
      const close = run(a) && run(b) && a.dist - b.dist < 16 && Math.abs(b.speed) > 28;
      const d = this.duel.get(key) ?? { t: 0, said: -99 }; d.t = close ? d.t + 0.4 : 0; this.duel.set(key, d);
      if (d.t > 5 && S.t - d.said > 40 && (i < 3 || this.idle())) {
        d.said = S.t; this.duelT = S.t; const A = this.nm(a), B = this.nm(b), g = Math.max(0.1, S.gapTo(b, a));
        this.lead(this.one("duel", [`${B} is right on the gearbox of ${A}: ${gapSay(g)} between them for ${ORD[i + 1]}.`, `This is a fight for ${ORD[i + 1]}: ${A} from ${B}, nose to tail.`, `${A} cannot shake ${B} off. The gap is ${gapSay(g)}.`, `${B} is looking for a way past ${A} ${this.at(a)}.`, `${B} fills the mirrors of ${A}, with ${ORD[i + 1]} place at stake.`, `Still ${A}, still ${B} right behind: ${gapSay(g)} in it.`]), i < 3 ? 5 : 3);
        this.expert(this.one("duel2", [b.overtake > 0 ? `${B} has overtake mode for the next straight. Watch this.` : `${B} needs to be within a second at the line to get the extra power.`, a.wear - b.wear > 0.15 ? `${A}'s tyres are older, and he is having to defend everywhere.` : "There is nothing between these two cars on pace.", `${A} is placing the car perfectly: nothing given away on the inside.`]), 2);
        break;
      }
    }
    this.watch(focus, run);
    if (this.quiet > 8 && this.idle()) this.fill(focus);
  }
  /** What a commentator notices between the big moments: a car off the road, a gap that is closing, the leader among the backmarkers, tyres that are finished. */
  watch(focus, run) {
    const S = this.S, o = S.order;
    for (const c of S.cars) { const v = Math.abs(c.speed); if (!c.inPit && v > (this.vmax.get(c) ?? 0)) this.vmax.set(c, v); }
    if (S.t < 20) return;
    // off the road
    for (let i = 0; i < Math.min(o.length, 12); i++) {
      const c = o[i]; if (!run(c) || !(c.surf >= 2 && c.surf <= 4) || Math.abs(c.speed) < 30 || this.recent("crash", c, 10) || this.clock - (this.offT.get(c) ?? -99) < 35) continue;
      this.offT.set(c, this.clock); const n = this.nm(c), w = this.at(c), p = i < 3 ? 5 : c === focus ? 4 : 3;
      if (this.lead(c.surf === 3 ? this.one("gravel", [`${n} is through the gravel ${w}!`, `${n} runs out of road ${w} and takes to the gravel.`]) : c.surf === 2 ? this.one("grass", [`${n} has a wheel on the grass ${w}.`, `${n} is off the road ${w}, and across the grass.`]) : this.one("wide", [`${n} runs wide ${w}.`, `${n} misses the apex ${w} and uses all of the run-off.`, `${n} locks a wheel ${w}, and he goes deep.`]), p))
        this.expert(this.one("wide2", ["That is time he will not get back.", "Dirty tyres now for the next few corners.", "He got away with that one.", "The stewards keep a count of those."]), 2);
      break;
    }
    if (S.t - this.gapT < 9) return;
    this.gapT = S.t;
    // gaps that are closing, and a leader who is getting away
    for (let i = 0; i < Math.min(o.length - 1, 8); i++) {
      const a = o[i], b = o[i + 1]; if (!run(a) || !run(b)) continue;
      const g = S.gapTo(b, a); if (!(g > 0)) continue;
      const key = a.driver.id + "<" + b.driver.id, h = this.gaps.get(key) ?? []; h.push([S.t, g]); while (h.length && S.t - h[0][0] > 80) h.shift(); this.gaps.set(key, h);
      if (S.t - h[0][0] < 40 || this.recent("trend" + key, null, 100)) continue;
      const was = h[0][1], A = this.nm(a), B = this.nm(b);
      if (was - g > 0.8 && g > 0.9 && g < 4.5) { this.mark("trend" + key); if (this.lead(this.one("closing", [`${B} is catching ${A}: the gap was ${gapSay(was)}, and now it is ${gapSay(g)}.`, `Watch ${B}. He has taken ${gapSay(was - g)} out of ${A} in the last lap or so.`, `The gap from ${A} to ${B} is coming down: ${gapSay(g)} now, for ${ORD[i + 1]}.`]), i < 3 ? 4 : 2)) this.expert(b.wear < a.wear - 0.12 ? `${B} is on the newer tyres, and that is where the time is coming from.` : this.one("closing2", [`${A} will have been told on the radio by now.`, "At this rate he is with him in three or four laps.", `Has ${A} got anything in hand, or is that all there is?`]), 2); break; }
      if (i === 0 && g - was > 1.5 && g > 2.5) { this.mark("trend" + key); this.lead(this.one("away", [`${A} is getting away at the front: ${gapSay(g)} now over ${B}.`, `The lead is growing. ${A} has ${gapSay(g)} in hand.`, `${A} keeps pulling out time: ${gapSay(g)} to ${B} behind.`]), 2); break; }
    }
    // the leader comes up to lap somebody
    const L = o[0];
    if (L && run(L)) for (const c of S.cars) {
      if (c === L || !run(c) || this.lapped.has(c)) continue;
      const d = (L.dist ?? 0) - (c.dist ?? 0);
      if (d > S.T.L - 80 && d < S.T.L) { this.lapped.add(c); this.lead(this.one("lap", [`The leader comes up to lap ${this.nm(c)}.`, `${this.nm(L)} has ${this.nm(c)} ahead of him on the road: a lap down, and blue flags.`, `Blue flags for ${this.nm(c)}: ${this.nm(L)} is coming through.`]), 2); break; }
    }
    // tyres at the end of their life
    for (let i = 0; i < Math.min(o.length, 8); i++) {
      const c = o[i], key = c.driver.id + ":" + (c.tm.pits ?? 0);
      if (!run(c) || !(c.wear > 0.72) || this.worn.has(key)) continue;
      this.worn.add(key); if (this.lead(this.one("worn", [`${this.nm(c)}'s ${TYRES[c.tyre].name.toLowerCase()} tyres are finished. He is sliding everywhere.`, `There is nothing left in the tyres on ${this.nm(c)}'s car.`, `${this.nm(c)} is hanging on with tyres that are well past their best.`]), i < 3 ? 4 : 2)) this.expert(S.mandatory && !c.tm.pits ? "He has to stop anyway. Staying out now only costs him time." : this.one("worn2", ["Every lap on those costs him a little more.", "The question is whether he can make them last to the flag."]), 2);
      break;
    }
  }
  /** Practice and qualifying: who is going out, who starts a flying lap. */
  timed(focus) {
    const S = this.S;
    for (const c of S.inPart) {
      const was = this.modes.get(c), now = c.parked ? "garage" : c.ai.mode; this.modes.set(c, now);
      if (was === undefined || was === now || this.clock - this.outT < 7) continue;
      const big = c === focus || c.player || (c.pos ?? 99) <= 4;
      if (was === "garage" && now === "out" && (big || this.idle())) { this.outT = this.clock; this.lead(this.one("out", [`${this.nm(c)} heads out of the garage.`, `Out comes ${this.nm(c)} on the ${TYRES[c.tyre].name.toLowerCase()} tyre.`, `${c.team.short} send ${this.nm(c)} out.`]), big ? 3 : 2); }
      else if (now === "push" && was === "out" && (big || this.idle())) { this.outT = this.clock; this.lead(this.one("fly", [`${this.nm(c)} starts his flying lap.`, `${this.nm(c)} is on a lap now.`, `Here goes ${this.nm(c)}.`]), big ? 3 : 2); }
    }
  }
  /** A line about the circuit itself (data/places.js), or about its lap, each once in a session. Returns whether one was said. */
  place() {
    const S = this.S, lines = PLACES[S.T.id ?? S.T.c?.id] ?? [], k = this.placeSaid++;
    if (k < lines.length) { this.expert(lines[k], 1, { alone: true, ttl: 9 }); return true; }
    if (k === lines.length) { const cs = cornersOf(S.T); this.expert(`One lap here is ${(S.T.L / 1000).toFixed(1)} kilometres${cs.length ? `, with ${cs.length} corners` : ""}.`, 1, { alone: true }); return true; }
    return false;
  }
  /** Nothing is happening: say where things stand, in turn. */
  fill(focus) {
    const S = this.S, o = S.order ?? []; if (o.length < 3) return;
    this.quiet = 0; this.took = true; const k = this.topic++ % 12, a = o[0], b = o[1], c = o[2];
    if (!S.isRace) {
      const set = o.filter((x) => x.tm.best), left = Math.max(0, S.partEnd - S.t);
      if (k % 2 === 0 && set.length > 2) this.lead(`As it stands: ${this.nm(set[0])} fastest on a ${fmt(set[0].tm.best)}, then ${this.nm(set[1])} and ${this.nm(set[2])}.`, 1);
      else if (S.K.parts && S.part < S.K.parts.length - 1 && set.length > S.K.cut[S.part]) this.expert(`On the bubble is ${this.nm(set[S.K.cut[S.part] - 1])} in ${ORD[S.K.cut[S.part]]}. ${this.nm(set[S.K.cut[S.part]])} is the first man out as it stands.`, 1);
      else if (left > 30 && Math.ceil(left / 60) !== this.clockSaid) { this.clockSaid = Math.ceil(left / 60); this.expert(`${Math.ceil(left / 60)} minute${left > 60 ? "s" : ""} left on the clock.`, 1); }
      else if (k % 4 === 1 && set.length > 3) this.lead(this.one("qgap", [`${this.nm(set[1])} is ${gapSay(set[1].tm.best - set[0].tm.best)} away from ${this.nm(set[0])}'s time, and ${this.nm(set[2])} ${gapSay(set[2].tm.best - set[0].tm.best)}.`, `The top ${Math.min(10, set.length)} are covered by ${gapSay(set[Math.min(10, set.length) - 1].tm.best - set[0].tm.best)}.`]), 1);
      else if (k % 4 === 3 && this.place()) { /* (a line about the circuit) */ }
      else if (k % 6 === 5 && S.inPart.some((x) => !x.tm.best)) { const none = S.inPart.filter((x) => !x.tm.best); this.expert(none.length > 4 ? `${none.length} drivers have yet to set a time.` : `Still without a time: ${list(none.map((x) => this.nm(x)))}.`, 1); }
      else { const out = S.inPart.filter((x) => !x.parked && !x.inPit).length; this.expert(out ? this.one("qfill", [`${out === 1 ? "One car is" : out + " cars are"} out on the circuit at the moment.`, "The track gets quicker with every car that goes round: nobody wants to go too early.", "It is all about one clean lap, and finding a gap in the traffic to do it in.", "The tyres give their best for one lap, perhaps two. After that the time has gone.", "Getting the tyres warm enough for the first corner, without using them up: that is the out lap."]) : this.one("qwait", ["Everyone is in the garage for now, waiting for the right moment.", "A quiet pit lane. They are saving the tyres for one run when the track is at its best."]), 1); }
      return;
    }
    const g1 = b ? S.gapTo(b, a) : 0;
    if (k === 0) this.lead(`The order: ${this.nm(a)} leads ${this.nm(b)}${g1 > 0 ? ` by ${gapSay(g1)}` : ""}, with ${this.nm(c)} third.`, 1);
    else if (k === 1 && focus && !focus.retired) { const n = cornerNear(S.T, focus.s, 200, 20); this.lead(n && n.c.name ? `${this.nm(focus)} through ${n.c.say}, running ${ORD[focus.pos]}.` : `${this.nm(focus)} is ${ORD[focus.pos]}, on ${TYRES[focus.tyre].name.toLowerCase()} tyres${focus.wear > 0.6 ? " that are well past their best" : ""}.`, 1); }
    else if (k === 2) { const m = this.ctx.mem ?? {}, lead = m.leader && S.cars.find((x) => x.driver.id === m.leader.id); if (lead && m.played > 0) this.expert(lead.retired ? `The championship leader ${this.nm(lead)} is out, and that opens the door for everyone else.` : `The championship leader ${this.nm(lead)} is running ${ORD[lead.pos]} at the moment.`, 1); else this.expert(`${S.laps - (a.tm.laps ?? 0)} laps to go for the leader.`, 1); }
    else if (k === 3) { const up = S.cars.filter((x) => !x.retired && !x.inPit).map((x) => [x.tm.grid - x.pos, x]).sort((p, q) => q[0] - p[0])[0]; if (up && up[0] >= 3) this.expert(`Drive of the day so far: ${this.nm(up[1])}, up from ${ORD[up[1].tm.grid]} to ${ORD[up[1].pos]}.`, 1); else this.expert(`${this.nm(a)} started ${ORD[a.tm.grid]} and has it under control for now.`, 1); }
    else if (k === 4) { const stops = o.filter((x) => x.tm.pits === 0 && !x.retired).length; if (S.mandatory && stops) this.expert(stops === o.length ? "Nobody has stopped yet. The first one to blink sets the others off." : `${stops} of them still have to make their stop.`, 1); else if (S.wet > 0.15) this.expert("The track is still wet off line, and one mistake is all it takes.", 1); else this.lead(`${this.nm(c)} holds third, ${gapSay(Math.max(0.1, S.gapTo(c, b)))} behind ${this.nm(b)}.`, 1); }
    else if (k === 6) { if (!this.place()) this.expert(`${S.laps - (a.tm.laps ?? 0)} laps to go for the leader.`, 1); }
    else if (k === 7) { const tyre = (x) => TYRES[x.tyre].name.toLowerCase(), same = tyre(a) === tyre(b) && tyre(b) === tyre(c); this.expert(same ? `The first three are all on the ${tyre(a)} tyre.` : `On tyres: ${this.nm(a)} has the ${tyre(a)}, ${this.nm(b)} the ${tyre(b)}, and ${this.nm(c)} the ${tyre(c)}.`, 1); }
    else if (k === 8) { const top = [...this.vmax].sort((p, q) => q[1] - p[1])[0]; if (top && top[1] > 60) this.expert(`Quickest in a straight line so far is ${this.nm(top[0])}, at ${Math.round(top[1] * 3.6)} kilometres an hour.`, 1); else this.lead(`${this.nm(a)} leads ${this.nm(b)}.`, 1); }
    else if (k === 9 && focus && !focus.retired && focus.pos > 1) { const up = o[focus.pos - 2], dn = o[focus.pos], gu = up ? S.gapTo(focus, up) : 0, gd = dn ? S.gapTo(dn, focus) : 0; this.lead(`${this.nm(focus)}, ${ORD[focus.pos]}, has ${up && gu > 0 ? `${this.nm(up)} ${gapSay(gu)} up the road` : "a clear track ahead"}${dn && gd > 0 ? `, and ${this.nm(dn)} ${gapSay(gd)} behind` : ""}.`, 1); }
    else if (k === 10) { const pts = o.slice(0, 10).filter((x) => !x.retired), both = pts.find((x) => pts.some((y) => y !== x && y.team === x.team)); if (both) { const mate = pts.find((y) => y !== both && y.team === both.team); this.expert(`Both ${both.team.short} cars are in the points as it stands: ${this.nm(both)} ${ORD[both.pos]} and ${this.nm(mate)} ${ORD[mate.pos]}.`, 1); } else this.expert(`Ten different teams could score today if it stays like this${pts[9] ? `, with ${this.nm(pts[9])} holding the last point` : ""}.`, 1); }
    else if (k === 11) { let best = null; for (let i = 5; i < o.length - 1; i++) { const x = o[i], y = o[i + 1]; if (x.retired || y.retired || x.inPit || y.inPit) continue; const g = S.gapTo(y, x); if (g > 0 && (!best || g < best.g)) best = { g, x, y, i }; } if (best && best.g < 2.5) this.lead(`Further back, ${this.nm(best.y)} is ${gapSay(best.g)} behind ${this.nm(best.x)} in the fight for ${ORD[best.i + 1]}.`, 1); else this.expert(this.one("calm", ["It has settled down for the moment. These are the laps where races are won quietly.", "Everyone is looking after their tyres just now. It will not stay this calm."]), 1); }
    else { const out = S.cars.filter((x) => x.retired); this.expert(out.length ? `${out.length === 1 ? "One retirement" : WORD[out.length][0].toUpperCase() + WORD[out.length].slice(1) + " retirements"} so far: ${list(out.slice(0, 4).map((x) => this.nm(x)))}.` : "Every car is still running. That is not something we say very often.", 1); }
  }
}
