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
