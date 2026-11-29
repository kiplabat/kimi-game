// Team radio: the race engineer talking to one car (the player's, or the car being watched), and the
// driver answering now and then. It reads the session's events and state and queues short messages:
// gaps, pit calls, tyres, flags, weather, penalties, the finish. No sound here — the game speaks them.
import { TYRES } from "./car.js";

const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];
const sec = (t) => (t < 10 ? t.toFixed(1) : t.toFixed(0));
const lapTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, "0")}`;
const ord = (n) => "P" + n;

export class Radio {
  /** S: the session. who(): the car to talk to. say({ from, text, urgent }): called for each message. */
  constructor(S, who, say, rand = Math.random) {
    Object.assign(this, { S, who, say, rand, seen: 0, queue: [], quiet: 2, lastGap: -1, told: {}, last: "", wearTold: 0, batTold: 0 });
  }
  push(text, o = {}) {
    if (!text || text === this.last) return;
    const m = { from: o.from ?? "engineer", text, urgent: !!o.urgent, t: this.S.t, ttl: o.ttl ?? 12 };
    if (m.urgent) this.queue.unshift(m); else this.queue.push(m);
    if (this.queue.length > 4) this.queue.splice(1, this.queue.length - 4); // never a backlog
  }
  eng(list, o) { this.push(pick(this.rand, list), o); }
  drv(list, o) { this.push(pick(this.rand, list), { ...o, from: "driver" }); }

  update(dt) {
    const S = this.S, me = this.who();
    for (; this.seen < S.events.length; this.seen++) this.on(S.events[this.seen], me);
    if (me && S.state === "green") this.watch(me, dt);
    this.quiet -= dt;
    if (this.quiet <= 0 && this.queue.length) {
      const m = this.queue.shift();
      if (S.t - m.t > m.ttl && !m.urgent) return; // stale
      this.last = m.text; this.quiet = 2.2 + m.text.length * 0.055;
      this.say(m);
    }
  }

  on(e, me) {
    const S = this.S, mine = e.car && e.car === me, name = (c) => c.driver.name.split(" ").pop();
    switch (e.type) {
      case "part":
        if (!S.isRace && me) this.eng(e.part === 0 ? [`Radio check. ${e.name} is green when you are ready.`, `${e.name} under way. Track is clear, go when you like.`] : [`${e.name} is green.`, `Into ${e.name}. Everything resets, we need a lap.`]);
        break;
      case "partend":
        if (!me || !S.K.parts) break;
        if (e.final) this.eng(e.pos === 1 ? ["That is pole position! Brilliant lap.", "Pole! P1. Superb."] : e.pos <= 3 ? [`${ord(e.pos)}. Great job, front of the grid.`] : [`${ord(e.pos)} in the end. We race from there.`], { urgent: true });
        else if (e.through) this.eng([`We are through, ${ord(e.pos)}. Good work.`, `Safe. ${ord(e.pos)} in that part.`], { urgent: true });
        else this.eng([`That is us out, ${ord(e.pos)}. Sorry, not enough today.`, `${ord(e.pos)}. We are out in ${e.name}.`], { urgent: true });
        break;
      case "light": if (e.n === 1 && me) this.eng(["Lights coming on. Find the bite point.", "Here we go. Eyes on the lights."], { urgent: true, ttl: 3 }); break;
      case "go": if (me) this.told.start = S.t; break;
      case "lap":
        if (!mine) { if (e.fastest && S.isRace && me && e.lap > 2 && this.rand() < 0.5) this.eng([`${name(e.car)} has the fastest lap, ${lapTime(e.time)}.`]); break; }
        if (!S.isRace) {
          if (e.cut) this.eng(["That lap is deleted. Track limits.", "Lap time deleted, you were wide."]);
          else if (e.fastest) this.eng([`${lapTime(e.time)}. That is P1 for now.`, `Purple. ${lapTime(e.time)}, fastest of anyone.`]);
          else if (e.pb) this.eng([`${lapTime(e.time)}. ${ord(me.pos)} at the moment.`, `Personal best, ${lapTime(e.time)}. Currently ${ord(me.pos)}.`]);
          else this.eng([`${lapTime(e.time)}. No improvement.`, `${lapTime(e.time)}, you did not improve.`]);
        } else if (e.fastest && e.lap > 1) this.eng([`Fastest lap of the race, ${lapTime(e.time)}.`, `That was purple. ${lapTime(e.time)}.`]);
        else this.lapNote(me, e);
        break;
      case "overtake": if (mine) this.eng(["Overtake available. You are inside one second.", "You have overtake mode. Use it on the straight."], { ttl: 5 }); break;
      case "position":
        if (!mine) break;
        if (e.to < e.from) { if (e.to === 1) this.eng(["You lead the race!", "P1. You are the leader."], { urgent: true }); else if (this.rand() < 0.7) this.eng([`Good move. ${ord(e.to)} now.`, `Nicely done, that is ${ord(e.to)}.`, `${ord(e.to)}. Keep it coming.`]); }
        else if (this.rand() < 0.6) this.eng([`Lost that one. ${ord(e.to)}. Head down.`, `${ord(e.to)} now. Stay with them.`]);
        break;
      case "pitstop":
        if (!mine) break;
        if (e.phase === "in") this.eng(["Brakes on. Hold it there.", "Stopped. Hold the brakes."], { urgent: true, ttl: 4 });
        else this.eng([`${e.time < 3 ? "Good stop" : e.time > 6 ? "Slow stop, sorry" : "Stop done"}, ${sec(e.time)} seconds. ${TYRES[e.tyre].name}s on. Go, go.`], { urgent: true, ttl: 6 });
        break;
      case "pitexit": if (mine && S.isRace) { const a = me.ahead; this.eng([a && me.gapAhead < 120 ? `You are out behind ${name(a)}. Tyres are cold.` : `Clear track ahead. ${ord(me.pos)}. Bring the tyres in.`]); } break;
      case "lastlap": if (mine) this.eng(["Last lap. This is the last lap.", "One more lap. Bring it home."], { urgent: true }); break;
      case "flag": if (!S.isRace && me) this.eng(["Chequered flag. Finish this lap if you are on one.", "That is the flag. Complete the lap, then box."]); break;
      case "finish":
        if (!mine) break;
        if (e.pos === 1) { this.eng(["P1! You have won the race! Fantastic drive!", "You win! P1! What a race, well done everyone."], { urgent: true }); this.drv(["Yes! Thank you, all of you. What a car!", "We did it! Thank you, team. Incredible."]); }
        else if (e.pos <= 3) { this.eng([`${ord(e.pos)}! That is a podium. Great job.`, `Chequered flag, ${ord(e.pos)}. See you on the podium.`], { urgent: true }); this.drv(["Good work, everyone. We take that.", "Thanks. Great job by the team today."]); }
        else if (e.pos <= 10) this.eng([`${ord(e.pos)} at the flag. Points. Good job.`, `Chequered flag. ${ord(e.pos)}, in the points.`], { urgent: true });
        else this.eng([`${ord(e.pos)}. Not our day. Bring it in.`, `Chequered flag, ${ord(e.pos)}. We learn and go again.`], { urgent: true });
        break;
      case "penalty": if (mine) { this.eng([`We have a ${e.sec} second penalty for ${e.why}.`, `${e.sec} seconds added, ${e.why}.`], { urgent: true }); if (this.rand() < 0.5) this.drv(["Copy. My mistake.", "Understood."]); } break;
      case "limits": if (mine) this.eng(e.deleted ? ["Track limits. That lap will be deleted."] : e.strikes >= 3 ? ["Track limits, that is three. One more is a penalty."] : [`Track limits. Strike ${e.strikes}.`, "Watch the track limits."]); break;
      case "retire":
        if (mine) { this.eng(e.why === "mechanical" ? ["We have a problem. Stop the car, stop the car. Sorry."] : ["That is too much damage. Park it somewhere safe."], { urgent: true }); this.drv(["Understood. Sorry, guys.", "Copy. Stopping."]); }
        else if (me && this.rand() < 0.7) this.eng([`${name(e.car)} is out of the race.`, `${name(e.car)} has stopped.`]);
        break;
      case "yellow": if (me && !mine) this.eng([`Yellow flag, sector ${e.sector}. No overtaking there.`, `Yellows in sector ${e.sector}. Car stopped, be careful.`], { urgent: true, ttl: 8 }); break;
      case "green": if (me && this.rand() < 0.6) this.eng(["Track is clear. Green, green."], { ttl: 6 }); break;
      case "rain":
        if (!me) break;
        if (e.start) { this.eng(["Rain is starting. Tell us how the grip is.", "We see rain on the radar, arriving now."], { urgent: true }); if (this.rand() < 0.5) this.drv(["I can feel it. Getting slippery.", "Yes, spots on the visor."]); }
        else this.eng(["The rain has stopped. Track will dry from here."]);
        break;
    }
  }

  /** Once a lap in a race: the gaps, and what the tyres are doing. */
  lapNote(me, e) {
    const S = this.S, left = S.laps - e.lap, name = (c) => c.driver.name.split(" ").pop();
    const i = S.order.indexOf(me), a = S.order[i - 1], b = S.order[i + 1];
    const ga = a ? S.gapTo(me, a) : 0, gb = b ? S.gapTo(b, me) : 0;
    const bits = [];
    if (left === 3 || left === 5 || left === 10) bits.push(`${left} laps to go.`);
    if (a && ga > 0 && ga < 30) bits.push(ga < 1.2 ? `${name(a)} is ${sec(ga)} ahead. Go and get that car.` : `Gap ahead ${sec(ga)}, ${name(a)}.`);
    if (b && gb > 0 && gb < 6) bits.push(gb < 1 ? `${name(b)} right behind, ${sec(gb)}, with overtake.` : `Gap behind ${sec(gb)}.`);
    if (!bits.length && i === 0 && gb > 0) bits.push(`You lead by ${sec(gb)}.`);
    if (!bits.length) bits.push(`${lapTime(e.time)}. ${ord(i + 1)}.`);
    if (this.rand() < 0.75 || left <= 5) this.push(bits.slice(0, 2).join(" "));
  }

  watch(me, dt) {
    const S = this.S, t = S.t, told = this.told;
    if (S.isRace) {
      // the call to stop
      if (me.player && !me.auto && S.suggest?.length) {
        const p = S.suggest[0];
        if (me.tm.laps + 1 >= p.lap && !told["box" + p.lap] && me.s > S.T.L * 0.55 && !me.inPit) { told["box" + p.lap] = 1; this.eng([`Box this lap, box, box. ${TYRES[p.tyre].name}s ready.`, `Box, box. Pit this lap for ${TYRES[p.tyre].name}s.`], { urgent: true }); S.suggest.shift(); }
      } else if (me.wantPit && me.pitState === "" && !me.tm.finish && !told["boxai" + me.tm.laps]) { told["boxai" + me.tm.laps] = 1; this.eng(["Box, box. Box this lap.", "Box now, box, box."], { urgent: true }); this.drv(["Copy, box.", "Coming in."]); }
      if (me.wear > 0.75 && t - this.wearTold > 60) { this.wearTold = t; if (me.player && !me.auto) this.eng(["Tyres are close to the end. Think about boxing.", "Those tyres are finished. We should stop."]); else this.drv(["These tyres are gone.", "I have no grip left. Tyres are done."]); }
      if (me.wing > 0.3 && !told.wing) { told.wing = 1; this.eng(["You have front wing damage. We can change it at a stop.", "Damage on the front wing. Box if it is undrivable."], { urgent: true }); }
      if (me.wing < 0.1) told.wing = 0;
      // tyres wrong for the weather
      const slick = TYRES[me.tyre].wet === undefined;
      if (slick && S.wet > 0.25 && !told.inter) { told.inter = 1; this.eng([S.wet > 0.62 ? "It is too wet for slicks. Box for full wets." : "Track is wet enough for inters. Box, box.", "We think intermediates now. Box this lap."], { urgent: true }); }
      if (!slick && S.wet < 0.1 && !told.dry) { told.dry = 1; this.eng(["Dry line is there. Box for slicks.", "It is ready for slicks. Box, box."], { urgent: true }); }
      if (S.wet < 0.1) told.inter = 0; if (S.wet > 0.25) told.dry = 0;
      if (me.battery < 0.4e6 && t - this.batTold > 45 && me.player && !me.auto) { this.batTold = t; this.eng(["Battery is low. Lift and coast to recharge.", "You are out of battery. Harvest for a lap."]); }
      // someone a lap ahead coming through
      const B = me.behind;
      if (B && me.gapBehind < 60 && S.mustYield(me, B) && t - (told.blue ?? -99) > 20) { told.blue = t; this.eng(["Blue flags. Let the car through.", `Blue flag, ${B.driver.name.split(" ").pop()} behind is a lap ahead.`], { urgent: true, ttl: 6 }); }
      if (told.start !== undefined && t > 3.5 && !told.started) { told.started = 1; const gain = me.tm.grid - me.pos; this.eng(gain > 1 ? [`Great start, up to ${ord(me.pos)}.`] : gain < -1 ? [`${ord(me.pos)}. We lost a few, settle in.`] : [`${ord(me.pos)}. Clean start. Manage the tyres.`, `Good launch. ${ord(me.pos)}.`]); }
    } else {
      const left = S.partEnd - t;
      if (left < 60 && left > 55 && !told["min" + S.part]) { told["min" + S.part] = 1; this.eng(["One minute left in the session.", "Sixty seconds to the flag."]); }
      const B = me.behind;
      if (B && me.gapBehind < 110 && S.mustYield(me, B) && t - (told.traffic ?? -99) > 12) { told.traffic = t; this.eng([`${B.driver.name.split(" ").pop()} behind is on a push lap. Stay off the line.`, "Car on a fast lap behind you. Let it by."], { urgent: true, ttl: 6 }); }
    }
  }
}
