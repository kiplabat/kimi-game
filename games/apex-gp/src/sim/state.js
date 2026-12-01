// The exact state of a session, as plain data, and back again. A session saved in the middle of a corner goes on
// from that instant: every car's position and speed, its tyres, fuel and damage, what each driver had decided,
// the clock, the weather, flags, penalties, the pit stop in progress, and the place the random numbers had
// reached. take(S) gives a value that survives JSON; give(S, state) puts it into a session made with the same
// options (circuit, entries, grid, laps, seed).
import { Car } from "./car.js";
import { Driver } from "./ai.js";

export const STATE_VERSION = 2; // (2: the pit lanes and two start lines moved in 0.4.0, so a session kept by an earlier version is not gone on with)
const KEEP_EVENTS = 120;
const SKIP = {
  session: new Set(["T", "K", "teams", "entries", "cars", "drivers", "rand", "inc", "assists", "events"]),
  car: new Set(["id", "driver", "team", "ai", "sponsor"]),
  driver: new Set(["car", "info", "rand"]),
};
const ARRAYS = { f32: Float32Array, f64: Float64Array, u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, i32: Int32Array };
const kindOf = (v) => Object.keys(ARRAYS).find((k) => v instanceof ARRAYS[k]);
function b64(bytes) { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
function bytes(str) { const s = atob(str), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }

// A long list of times that only ever grow (when each car passed each 50 m of the race) takes most of the room. It
// is kept whole and exact, but smaller: the numbers' bit patterns grow with them, so each is written as the step
// from the one before, in as few bytes as that step needs.
function packRising(v, n) {
  const u = new Uint32Array(v.buffer, v.byteOffset, n), out = new Uint8Array(n * 5); let o = 0, prev = 0;
  for (let i = 0; i < n; i++) { if (v[i] < 0 || u[i] < prev) return null; let d = u[i] - prev; prev = u[i]; while (d > 127) { out[o++] = (d & 127) | 128; d >>>= 7; } out[o++] = d; }
  return out.subarray(0, o);
}
function unpackRising(raw, out) {
  const u = new Uint32Array(out.buffer, out.byteOffset, out.length); let i = 0, prev = 0;
  for (let o = 0; o < raw.length;) { let d = 0, shift = 0, b; do { b = raw[o++]; d += (b & 127) * 2 ** shift; shift += 7; } while (b & 128); prev += d; u[i++] = prev; }
}

function encoder(S, lost) {
  const cars = S.cars, teams = S.teams ?? [], drivers = new Map(S.entries.map((e) => [e.driver, e.driver.id]));
  const enc = (v, path) => {
    if (v === null || v === undefined) return v;
    const t = typeof v;
    if (t === "number") return Number.isFinite(v) ? v : { $n: String(v) };
    if (t === "string" || t === "boolean") return v;
    if (t === "function" || t === "symbol") return undefined;
    if (v instanceof Car) { const i = cars.indexOf(v); return i < 0 ? undefined : { $car: i }; }
    if (v instanceof Driver) { const i = cars.indexOf(v.car); return i < 0 ? undefined : { $drv: i }; }
    if (v === S.T) return { $T: 1 };
    if (v === S) return { $S: 1 };
    if (teams.includes(v)) return { $team: v.id };
    if (drivers.has(v)) return { $driver: drivers.get(v) };
    const k = kindOf(v);
    if (k) {
      let n = v.length; while (n > 0 && v[n - 1] === 0) n--;
      const part = v.subarray(0, n), rising = k === "f32" && n > 64 && v.byteOffset % 4 === 0 ? packRising(v, n) : null;
      return rising ? { $a: k, n: v.length, r: b64(rising) } : { $a: k, n: v.length, d: b64(new Uint8Array(part.buffer, part.byteOffset, part.byteLength)) };
    }
    if (Array.isArray(v)) return v.map((x, i) => { const e = enc(x, path + "[" + i + "]"); return e === undefined ? null : e; });
    if (v instanceof Set) return { $set: [...v].map((x) => enc(x, path)) };
    if (v instanceof Map) return { $map: [...v].map(([a, b]) => [enc(a, path), enc(b, path)]) };
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) { lost.push(path + ": " + (v.constructor?.name ?? "?")); return undefined; }
    const out = {};
    for (const key of Object.keys(v)) { const e = enc(v[key], path + "." + key); if (e !== undefined) out[key] = e; }
    return out;
  };
  return enc;
}
function decoder(S) {
  const dec = (v, old) => {
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map((x) => dec(x));
    if ("$n" in v) return Number(v.$n);
    if ("$car" in v) return S.cars[v.$car];
    if ("$drv" in v) return S.cars[v.$drv].ai;
    if ("$T" in v) return S.T;
    if ("$S" in v) return S;
    if ("$team" in v) return (S.teams ?? []).find((t) => t.id === v.$team);
    if ("$driver" in v) return S.entries.find((e) => e.driver.id === v.$driver)?.driver;
    if ("$a" in v) {
      const A = ARRAYS[v.$a], out = old instanceof A && old.length === v.n ? old : new A(v.n);
      out.fill(0);
      if (v.r !== undefined) unpackRising(bytes(v.r), out);
      else { const raw = bytes(v.d); out.set(new A(raw.buffer, 0, raw.byteLength / A.BYTES_PER_ELEMENT)); }
      return out;
    }
    if ("$set" in v) return new Set(v.$set.map((x) => dec(x)));
    if ("$map" in v) return new Map(v.$map.map(([a, b]) => [dec(a), dec(b)]));
    const out = {};
    for (const key of Object.keys(v)) out[key] = dec(v[key]);
    return out;
  };
  return dec;
}
const fields = (o, skip, enc, path) => { const out = {}; for (const key of Object.keys(o)) { if (skip.has(key)) continue; const e = enc(o[key], path + "." + key); if (e !== undefined) out[key] = e; } return out; };

/** The state of a session, as data. `lost` (when given) collects anything that could not be kept. */
export function take(S, lost = []) {
  const enc = encoder(S, lost);
  return {
    v: STATE_VERSION, type: S.type, circuit: S.T.id, seed: S.seed, ids: S.cars.map((c) => c.driver.id), rand: S.rand.state, inc: S.inc?.state,
    session: fields(S, SKIP.session, enc, "session"),
    events: { n: S.events.length, last: S.events.slice(-KEEP_EVENTS).map((e, i) => enc(e, "event" + i)) },
    cars: S.cars.map((c, i) => fields(c, SKIP.car, enc, "car" + i)),
    drivers: S.cars.map((c, i) => fields(c.ai, SKIP.driver, enc, "driver" + i)),
  };
}
/** Is this state for this session (same circuit, kind of session, cars in the same order, same seed)? */
export function fits(S, st) {
  return !!st && st.v === STATE_VERSION && st.type === S.type && st.circuit === S.T.id && st.seed === S.seed && st.ids?.length === S.cars.length && st.ids.every((id, i) => S.cars[i].driver.id === id);
}
/** Put a saved state into a session made with the same options. False (and nothing changed) when it does not fit. */
export function give(S, st) {
  if (!fits(S, st)) return false;
  const dec = decoder(S), assists = S.assists;
  const put = (o, data, skip) => {
    for (const key of Object.keys(o)) if (!skip.has(key) && !(key in data) && typeof o[key] !== "function") delete o[key];
    for (const key of Object.keys(data)) o[key] = dec(data[key], o[key]);
  };
  S.cars.forEach((c, i) => { put(c, st.cars[i], SKIP.car); put(c.ai, st.drivers[i], SKIP.driver); });
  put(S, st.session, SKIP.session);
  S.rand.state = st.rand; if (S.inc && st.inc !== undefined) S.inc.state = st.inc;
  S.assists = assists; if (S.env) S.env.assists = assists; // the driving aids are the player's settings as they are now
  // the events keep their numbering (the radio and the screen remember how many they have read); the old ones are gone
  S.events = new Array(Math.max(0, st.events.n - st.events.last.length)).fill(null).concat(st.events.last.map((e) => dec(e)));
  return true;
}
