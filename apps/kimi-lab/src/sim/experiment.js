// Kimi Lab: an experiment that can be done again (0.6.0): what was set (with the repeat number of anything random), what
// came out, and with which version of the lab. Opened later, it is worked out again and the two are compared.
import { BENCHES, clean } from "./benches.js";
export const KIND = "kimi-lab-experiment";
export const outcome = (bench, r) => Object.fromEntries((BENCHES[bench]?.results || []).filter((q) => Number.isFinite(r?.[q.key])).map((q) => [q.key, +r[q.key].toPrecision(10)]));
/** Whole curves that belong to the result, such as the counts of a spectrum. A bench names them in `curves`. */
const curves = (bench, r) => Object.fromEntries((BENCHES[bench]?.curves || []).filter((c) => r?.[c.key]).map((c) => [c.key, { label: c.label, unit: c.unit, along: c.along, first: c.first(r), step: c.step(r), values: Array.from(r[c.key], (v) => +v.toPrecision(10)) }]));
export const experiment = (bench, name, p, r, version) => ({ kind: KIND, v: 2, lab: version, when: new Date().toISOString(), bench, name, inputs: { ...p }, results: outcome(bench, r), curves: curves(bench, r), units: Object.fromEntries((BENCHES[bench]?.results || []).map((q) => [q.key, q.unit])) });
const same = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1e-9, Math.abs(b));
/**
 * Works it out again. status says what that shows:
 *   "verified"      everything this bench gives is in the file and comes out the same, to one part in a million;
 *   "different"     something comes out otherwise (rows, and how many points of which curve);
 *   "insufficient"  nothing disagrees, but the file lacks something that is needed to say so (missing, in words).
 */
export function again(e) {
  const B = BENCHES[e?.bench]; if (e?.kind !== KIND || !B?.solve) throw new Error("This file is not an experiment of Kimi Lab.");
  const given = e.inputs || {}, was = e.results || {}, p = clean(e.bench, { ...B.base, ...given }), r = B.solve(p), now = outcome(e.bench, r), line = curves(e.bench, r), name = (k) => B.results.find((q) => q.key === k)?.label || k, missing = [];
  const rows = Object.keys(was).filter((k) => !same(now[k], was[k])).map((k) => ({ key: k, label: name(k), was: was[k], now: now[k] }));
  for (const [k, c] of Object.entries(line)) { const o = e.curves?.[k]; if (!Array.isArray(o?.values)) { missing.push(`the ${c.label.toLowerCase()}`); continue; } const off = o.values.length !== c.values.length ? Math.max(o.values.length, c.values.length) : c.values.filter((v, i) => !same(v, o.values[i])).length; if (off || !same(o.step, c.step) || Math.abs(o.first - c.first) > 1e-6) rows.push({ key: k, label: c.label, points: off, of: c.values.length }); }
  const noInput = Object.keys(B.base).filter((k) => !(k in given)), moved = Object.keys(given).filter((k) => k in p && (typeof p[k] === "number" ? !same(p[k], +given[k]) : String(p[k]) !== String(given[k]))), noResult = Object.keys(now).filter((k) => !(k in was)), unit = B.results.filter((q) => q.key in was && e.units?.[q.key] !== q.unit).map((q) => q.key);
  if (noInput.length) missing.push(`inputs (${noInput.join(", ")})`); if (moved.length) missing.push(`inputs that this version accepts (${moved.join(", ")})`); if (noResult.length) missing.push(`results (${noResult.map(name).join(", ")})`); if (unit.length) missing.push(`units (${unit.map(name).join(", ")})`); if (!e.lab) missing.push("the version of the lab");
  const status = rows.length ? "different" : missing.length ? "insufficient" : "verified";
  return { p, rows, missing, status, same: status === "verified", count: Object.keys(was).length, points: Object.values(line).reduce((t, c) => t + c.values.length, 0) };
}
/** The answer of again(), in words. */
export function verdict(e, a, now) {
  const then = e.lab && e.lab !== now ? ` with version ${e.lab}` : "", num = (v) => Number.isFinite(v) ? String(+v.toPrecision(4)) : "nothing";
  if (a.status === "verified") return `Verified. Worked out again, all ${a.count} results${a.points ? ` and ${a.points.toLocaleString("en")} points` : ""} are the same as when it was saved${then}.`;
  if (a.status === "different") return `Different from when it was saved${then}. ${a.rows.slice(0, 2).map((r) => r.of ? `${r.label}: ${r.points.toLocaleString("en")} of ${r.of.toLocaleString("en")} points` : `${r.label}: ${num(r.was)} then, ${num(r.now)} now`).join(". ")}${a.rows.length > 2 ? `. And ${a.rows.length - 2} more` : ""}.`;
  return `Not enough in this file to verify it. ${a.count ? `The ${a.count} results in it are the same, but it lacks ` : "It lacks "}${a.missing.join("; ")}.`;
}
