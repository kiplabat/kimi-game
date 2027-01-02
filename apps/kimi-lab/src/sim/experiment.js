// Kimi Lab: an experiment that can be done again (0.6.0): what was set (with the repeat number of anything random), what
// came out, and with which version of the lab. Opened later, it is worked out again and the two are compared.
import { BENCHES, clean } from "./benches.js";
export const KIND = "kimi-lab-experiment";
export const outcome = (bench, r) => Object.fromEntries((BENCHES[bench]?.results || []).filter((q) => Number.isFinite(r?.[q.key])).map((q) => [q.key, +r[q.key].toPrecision(10)]));
export const experiment = (bench, name, p, r, version) => ({ kind: KIND, v: 1, lab: version, when: new Date().toISOString(), bench, name, inputs: { ...p }, results: outcome(bench, r), units: Object.fromEntries((BENCHES[bench]?.results || []).map((q) => [q.key, q.unit])) });
/** Works it out again. rows: every result that is not the same to one part in a million. */
export function again(e) { const B = BENCHES[e.bench]; if (e.kind !== KIND || !B?.solve) throw new Error("This file is not an experiment of Kimi Lab."); const p = clean(e.bench, { ...B.base, ...e.inputs }), now = outcome(e.bench, B.solve(p)), rows = Object.keys(e.results || {}).filter((k) => !(Math.abs(now[k] - e.results[k]) <= 1e-6 * Math.max(1e-9, Math.abs(e.results[k])))).map((k) => ({ key: k, label: B.results.find((q) => q.key === k)?.label || k, was: e.results[k], now: now[k] })); return { p, rows, same: rows.length === 0, count: Object.keys(e.results || {}).length }; }
