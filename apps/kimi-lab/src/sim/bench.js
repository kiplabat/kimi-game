// Kimi Lab: the small words every bench is written in.
export const N = (key, label, unit, min, max, step, help, more) => ({ key, label, unit, min, max, step, help, ...more });
export const pick = (key, label, options, help, more) => ({ key, label, options, help, ...more });
export const words = (key, label, help, more) => ({ key, label, help, text: true, ...more });
export const names = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v?.name || (k === "none" ? "Nothing" : k)]));
export const f0 = (v) => Math.round(v).toLocaleString("en"), f1 = (v) => v.toFixed(1), f2 = (v) => v.toFixed(2);
export const span = (v) => !Number.isFinite(v) ? "for ever" : v > 8766 ? `${f0(v / 8766)} years` : v > 48 ? `${f0(v / 24)} days` : v > 1 ? `${f1(v)} hours` : `${f0(v * 60)} minutes`;
/** Names for a list of choices, also when an entry is only a name or points into another list. */
export const opts = (o, from) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, k === "none" ? (v?.name || "Nothing") : typeof v === "string" ? (from?.[v]?.name || v) : v?.name || k]));
export const yes = { yes: "Yes", no: "No" };
/** A number with three good digits, however big or small: 0.0123, 45.6, 7.8 × 10⁹. */
const UP = (n) => String(n).replace(/./g, (c) => c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[+c]); export const sig = (v, d = 3) => { if (!Number.isFinite(v)) return "–"; if (v === 0) return "0"; const e = Math.floor(Math.log10(Math.abs(v)) + 1e-12); if (e >= -3 && e < 6) return v.toLocaleString("en", { maximumFractionDigits: Math.max(0, d - 1 - e), minimumFractionDigits: 0 }); let m = v / 10 ** e; if (Math.abs(+m.toPrecision(d)) >= 10) return sig(+v.toPrecision(d), d); return `${+m.toPrecision(d)} × 10${UP(e)}`; };
