// Kimi Lab: small helpers for the page. No framework: the whole interface is plain elements.
export function h(tag, props = {}, ...kids) {
  const svg = /^(svg|g|path|line|rect|circle|polyline|text|polygon|title|defs|ellipse)$/.test(tag), el = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "class") el.setAttribute("class", v); else if (k === "style" && typeof v === "object") Object.assign(el.style, v); else if (k === "html") el.innerHTML = v; else if (k in el && !svg && typeof v !== "string") el[k] = v; else el.setAttribute(k, v === true ? "" : v); }
  add(el, kids); return el;
}
function add(el, kids) { for (const k of kids) if (Array.isArray(k)) add(el, k); else if (k !== null && k !== undefined && k !== false) el.append(k.nodeType ? k : String(k)); }
export const fill = (el, ...kids) => { el.replaceChildren(); add(el, kids); return el; };
export const num = (v, d = 0) => !Number.isFinite(v) ? "–" : Math.abs(v) < 0.5 * 10 ** -d ? (0).toFixed(d) : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(2)} million` : v.toLocaleString("en", { minimumFractionDigits: d, maximumFractionDigits: d });

// ---- kept between visits: KimiLM's store for the app, or the browser's
const mem = {};          // __SEALED__: built for KimiLM, whose apps have its store and no browser storage
export async function load(key) { try { if (window.kimi?.storage) return await Promise.race([window.kimi.storage.get(key), new Promise((r) => setTimeout(r, 2500, null))]); if (!__SEALED__) return JSON.parse(localStorage.getItem("kimi-lab:" + key)); return mem[key] ?? null; } catch { return mem[key] ?? null; } }
export async function keep(key, v) { mem[key] = v; try { if (window.kimi?.storage) await window.kimi.storage.set(key, v); else if (!__SEALED__) localStorage.setItem("kimi-lab:" + key, JSON.stringify(v)); return true; } catch (e) { toast(/full|quota/i.test(e.message) ? "There is no room left to save. Delete an older design first." : "This could not be saved here."); return false; } }

let bar; export function toast(text, action) { bar ||= document.body.appendChild(h("div", { class: "toasts", role: "status" })); const t = h("div", { class: "toast" }, text, action && h("button", { class: "link", onclick: () => { action[1](); t.remove(); } }, action[0])); bar.append(t); setTimeout(() => t.remove(), Math.max(action ? 8000 : 5000, String(text).length * 65)); }

/** Hands a file to the person: through KimiLM's window, or as a download in a browser. */
export async function give(name, data, type) {
  const blob = new Blob([data], { type });
  if (window.kimi) { if (!window.kimi.file) { toast("Saving files needs KimiLM 2.67 or newer. Update KimiLM, or open Kimi Lab in a browser."); return false; } try { await window.kimi.file.save(name, await blob.arrayBuffer(), type); toast(`Saved ${name} to your downloads.`); return true; } catch (e) { toast(/said no/.test(e.message) ? "Nothing was saved." : `Not saved: ${e.message}`); return false; } }
  const a = h("a", { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(`Saved ${name} to your downloads.`); return true;
}
/** A labelled slider with a number you can type, and its help on request. */
export function slider(q, value, on, done) {
  const lg = q.log && q.min > 0, to = (v) => lg ? Math.log(v / q.min) / Math.log(q.max / q.min) * 1000 : v, from = (s) => { const v = lg ? q.min * (q.max / q.min) ** (s / 1000) : +s; const st = lg ? 10 ** Math.floor(Math.log10(v) - 1) : q.step; return +(Math.round(v / st) * st).toPrecision(6); };
  const dig = Math.max(0, -Math.floor(Math.log10(q.step) + 1e-9)), id = "s" + Math.random().toString(36).slice(2, 8), r = h("input", { type: "range", id, min: lg ? 0 : q.min, max: lg ? 1000 : q.max, step: lg ? 1 : q.step, value: String(to(value)) }), n = h("input", { type: "number", class: "num", min: q.min, max: q.max, step: q.step, "aria-label": `${q.label}, ${q.unit}`, value: String(+value.toFixed(dig + (lg ? 1 : 0))) });
  const paint = () => r.style.setProperty("--at", `${(r.value - r.min) / (r.max - r.min) * 100}%`); paint();
  r.oninput = () => { const v = from(r.value); n.value = v; paint(); on(v); }; r.onchange = () => done?.();
  n.onchange = () => { const v = Math.min(q.max, Math.max(q.min, Number.isFinite(parseFloat(n.value)) ? parseFloat(n.value) : value)); n.value = v; r.value = to(v); paint(); on(v); done?.(); };
  const el = h("div", { class: "field" }, h("div", { class: "field-top" }, h("label", { for: id }, q.label), q.help && tip(q.help), h("span", { class: "val" }, n, h("span", { class: "unit" }, q.unit))), r, q.help && h("p", { class: "help", hidden: true }, q.help));
  el.set = (v) => { n.value = +v.toFixed(dig + (lg ? 1 : 0)); r.value = to(v); paint(); }; el.dataset.key = q.key || ""; return el;
}
function tip() { return h("button", { class: "tip", type: "button", "aria-label": "What does this do?", "aria-expanded": "false", onclick: (e) => { const p = e.currentTarget.closest(".field").querySelector(".help"); p.hidden = !p.hidden; e.currentTarget.setAttribute("aria-expanded", String(!p.hidden)); } }, "?"); }
export function choice(q, value, on) {
  const keys = Object.keys(q.options), id = "c" + Math.random().toString(36).slice(2, 8); let ctl;
  if (keys.length <= 2) { ctl = h("div", { class: "seg", role: "radiogroup", "aria-label": q.label }, keys.map((k) => h("button", { type: "button", role: "radio", "aria-checked": String(String(value) === k), onclick: (e) => { for (const b of ctl.children) b.setAttribute("aria-checked", String(b === e.currentTarget)); on(k === "true" ? true : k === "false" ? false : k); } }, q.options[k]))); }
  else ctl = h("select", { id, onchange: (e) => on(e.target.value) }, (() => { const o = (k) => h("option", { value: k, selected: String(value) === k }, q.options[k]); if (!q.sets) return keys.map(o); return [...new Set(keys.map((k) => q.sets[k]))].map((g) => { const el = document.createElement("optgroup"); el.label = g; el.append(...keys.filter((k) => q.sets[k] === g).map(o)); return el; }); })());
  const el = h("div", { class: "field" }, h("div", { class: "field-top" }, h("label", { for: id }, q.label), q.help && tip(q.help)), ctl, q.help && h("p", { class: "help", hidden: true }, q.help)); el.dataset.key = q.key || "";
  el.set = (v) => { if (ctl.tagName === "SELECT") ctl.value = String(v); else [...ctl.children].forEach((b, i) => b.setAttribute("aria-checked", String(keys[i] === String(v)))); }; return el;
}
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let shown = true; const watchers = new Set(); const tell = () => watchers.forEach((f) => f(shown && !document.hidden)); window.kimi?.on?.("visible", (v) => { shown = v !== false; tell(); }); document.addEventListener("visibilitychange", tell);
export const onShown = (f) => { watchers.add(f); return () => watchers.delete(f); };
export const isShown = () => shown && !document.hidden;
