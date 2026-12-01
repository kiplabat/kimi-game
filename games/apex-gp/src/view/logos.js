// A logo for every team: an emblem drawn from the team's own colours, shape and initial (all original), or, for a
// team an advertiser has taken over, the logo the advertiser supplied (the campaign's team.logo, or its mark).
import { ads } from "kimi/game";

const cache = new Map();
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
const SHAPES = ["shield", "circle", "hex", "diamond", "square", "pennant"], MOTIFS = ["chevron", "stripe", "ring", "wave", "bolt", "peak", "rays", "bars"];

function outline(g, shape, S) {
  const c = S / 2, r = S * 0.46; g.beginPath();
  if (shape === "circle") g.arc(c, c, r, 0, Math.PI * 2);
  else if (shape === "hex") for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; g[k ? "lineTo" : "moveTo"](c + Math.cos(a) * r, c + Math.sin(a) * r); }
  else if (shape === "diamond") { g.moveTo(c, c - r); g.lineTo(c + r, c); g.lineTo(c, c + r); g.lineTo(c - r, c); }
  else if (shape === "square") g.roundRect(c - r * 0.92, c - r * 0.92, r * 1.84, r * 1.84, S * 0.12);
  else if (shape === "pennant") { g.moveTo(c - r * 0.9, c - r * 0.8); g.lineTo(c + r * 0.9, c - r * 0.8); g.lineTo(c + r * 0.9, c + r * 0.25); g.lineTo(c, c + r); g.lineTo(c - r * 0.9, c + r * 0.25); }
  else { g.moveTo(c - r * 0.86, c - r * 0.9); g.lineTo(c + r * 0.86, c - r * 0.9); g.lineTo(c + r * 0.86, c); g.quadraticCurveTo(c + r * 0.8, c + r * 0.72, c, c + r); g.quadraticCurveTo(c - r * 0.8, c + r * 0.72, c - r * 0.86, c); }
  g.closePath();
}
function emblem(g, t, S) {
  const [base, accent, detail] = t.livery, h = hash(t.id), shape = SHAPES[h % SHAPES.length], motif = MOTIFS[(h >>> 5) % MOTIFS.length], c = S / 2;
  g.clearRect(0, 0, S, S);
  outline(g, shape, S); g.fillStyle = base; g.fill();
  g.save(); g.clip(); g.fillStyle = accent; g.strokeStyle = accent; g.lineWidth = S * 0.085; g.lineCap = "round";
  switch (motif) {
    case "chevron": for (const y of [0.62, 0.8]) { g.beginPath(); g.moveTo(S * 0.1, S * (y + 0.16)); g.lineTo(c, S * y); g.lineTo(S * 0.9, S * (y + 0.16)); g.stroke(); } break;
    case "stripe": g.beginPath(); g.moveTo(-S * 0.1, S * 0.9); g.lineTo(S * 1.1, S * 0.42); g.lineTo(S * 1.1, S * 0.62); g.lineTo(-S * 0.1, S * 1.1); g.fill(); break;
    case "ring": g.beginPath(); g.arc(c, c, S * 0.33, 0, Math.PI * 2); g.stroke(); break;
    case "wave": g.beginPath(); for (let x = 0; x <= S; x += 4) g.lineTo(x, S * (0.74 + 0.07 * Math.sin((x / S) * 9))); g.lineTo(S, S); g.lineTo(0, S); g.fill(); break;
    case "bolt": g.beginPath(); g.moveTo(S * 0.62, S * 0.02); g.lineTo(S * 0.86, S * 0.02); g.lineTo(S * 0.3, S * 0.98); g.lineTo(S * 0.06, S * 0.98); g.fill(); break;
    case "peak": g.beginPath(); g.moveTo(S * 0.05, S * 0.95); g.lineTo(S * 0.36, S * 0.52); g.lineTo(S * 0.52, S * 0.72); g.lineTo(S * 0.72, S * 0.44); g.lineTo(S * 0.98, S * 0.95); g.fill(); break;
    case "rays": for (let k = 0; k < 7; k++) { const a = Math.PI + (k / 6) * Math.PI; g.beginPath(); g.moveTo(c, S * 0.98); g.lineTo(c + Math.cos(a) * S, S * 0.98 + Math.sin(a) * S); g.lineWidth = S * 0.04; g.stroke(); } break;
    default: for (const x of [0.12, 0.26]) g.fillRect(S * x, 0, S * 0.07, S); break;
  }
  g.restore();
  outline(g, shape, S); g.lineWidth = S * 0.05; g.strokeStyle = lum(detail) > 0.5 === lum(base) > 0.5 ? accent : detail; g.stroke();
  // the initial, in whichever colour stands out on the base
  const ink = lum(base) > 0.55 ? "#101216" : "#ffffff";
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 italic ${S * 0.5}px "Segoe UI", system-ui, Arial, sans-serif`;
  g.lineWidth = S * 0.045; g.strokeStyle = lum(base) > 0.55 ? "rgba(255,255,255,.55)" : "rgba(0,0,0,.45)"; g.strokeText(t.name[0].toUpperCase(), c, c * (shape === "pennant" ? 0.9 : shape === "shield" ? 0.92 : 1.02)); g.fillText(t.name[0].toUpperCase(), c, c * (shape === "pennant" ? 0.9 : shape === "shield" ? 0.92 : 1.02));
}
/** The logo of a team, on a square canvas (transparent round the emblem). */
export function teamLogo(t, size = 128) {
  const own = t.owner, pic = own ? ads.picture(own.logo) ?? ads.picture(own.creative?.mark) ?? ads.picture(own.creative?.square) : null;
  const key = `${t.id}|${t.name}|${t.livery.join()}|${size}|${pic ? "p" : ""}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d");
  if (pic) { // the advertiser's own logo, whole, on a plate in the team's colour
    g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(0, 0, size, size, size * 0.14); g.fill();
    const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, k = Math.min((size * 0.86) / w, (size * 0.86) / h);
    try { g.drawImage(pic, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k); } catch { emblem(g, t, size); }
  } else emblem(g, t, size);
  cache.set(key, c);
  return c;
}
const urls = new Map();
/** The same, as an address for an <img>. */
export function logoUrl(t) {
  const c = teamLogo(t, 64);
  if (!urls.has(c)) { try { urls.set(c, c.toDataURL("image/png")); } catch { const d = document.createElement("canvas"); d.width = d.height = 64; emblem(d.getContext("2d"), t, 64); urls.set(c, d.toDataURL("image/png")); } }
  return urls.get(c);
}
