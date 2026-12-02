// The calendar: the 24 venues of the 2026 schedule as first announced, in order. Two of them were cancelled that
// year (marked off: they are left out of a championship season but can still be driven on their own). The centre lines are the
// real layouts (data/circuits.gen.js, from open map data). Everything else here is authored for the game:
// elevation is approximate (key points round the lap, metres relative to the start line), and the scenery
// captures each place's character (theme, landmarks, time of day), not a survey of every building.
import { GEOMETRY } from "./circuits.gen.js";

// start: where the start line is on the map data's own line, as a fraction (the data of some circuits begins elsewhere on the lap).
// f: fraction of the lap (0..1). elev: [f, metres]. bank: [f0, f1, degrees]. hw: half the track width (m).
// ref: a representative dry qualifying lap for this layout in seconds (used only to check the simulation).
// landmarks: { t: type, f: lap fraction, side: 1 right / -1 left (or out: true / in: true for outside / inside the lap),
//   d: distance from the track, ...size }. Positions are approximate; a landmark that would stand on any part of the
//   track is moved outwards until it is clear, or left out. Instead of f: at: a corner's name, or turn: its number
//   (data/corners.js), with outer / inner for the side of that corner, df to move it round the lap, len for a stretch.
//   The kinds are drawn by view/scenery.js and view/landmarks.js. None of them carries a name or a sign.
// tunnels: [from, to, { open: side open to the water, over: height of a building on top }] as lap fractions.
const C = [
  { id: "melbourne", name: "Melbourne", country: "Australia", cc: "AUS", laps: 58, hour: 15, theme: "park", ref: 75.1,
    elev: [[0, 0], [0.3, 2], [0.6, -1], [0.85, 1]], water: { inside: true, r: 0.55 },
    landmarks: [{ t: "skyline", f: 0.55, side: -1, d: 900, n: 14, h: 160 }, { t: "hall", f: 0.07, out: true, d: 120, n: 1, curved: true }, { t: "stadium", f: 0.4, out: true, d: 150, r: 75, h: 20 }, { t: "tents", f: 0.72, in: true, d: 60, n: 6 }, { t: "palms", from: 0.43, to: 0.62, in: true, d: 9, gap: 17 }, { t: "palms", from: 0.9, to: 0.985, out: true, d: 10, gap: 19 }, { t: "lawn", f: 0.82, out: true, d: 90, w: 150, dp: 100, lines: true }] },
  { id: "shanghai", name: "Shanghai", country: "China", cc: "CHN", laps: 56, hour: 15, sprint: true, theme: "modern", ref: 90.6,
    elev: [[0, 0], [0.12, 3], [0.4, -1], [0.7, 2]],
    landmarks: [{ t: "bridge", f: 0.0, d: 0, h: 34, w: 30 }, { t: "tower", f: 0.02, side: 1, d: 60, h: 60 }, { t: "leafroofs", f: 0.9, out: true, d: 46, n: 9 }, { t: "skyline", f: 0.5, out: true, d: 1600, n: 10, h: 120 }, { t: "ponds", f: 0.955, side: 1, d: 130, n: 3 }] },
  { id: "suzuka", name: "Suzuka", country: "Japan", cc: "JPN", laps: 53, hour: 14, theme: "forest", ref: 87.0,
    elev: [[0, 0], [0.06, -8], [0.12, -5], [0.25, 22], [0.32, 18], [0.38, 8], [0.45, 14], [0.62, 26], [0.78, 14], [0.9, 8]],
    landmarks: [{ t: "wheel", f: 0.97, side: 1, d: 120, h: 60 }, { t: "coaster", f: 0.93, side: 1, d: 190 }, { t: "chalets", f: 0.45, out: true, d: 120, n: 8 }, { t: "ctrltower", f: 0.992, side: 1, d: 30, h: 22 }, { t: "terrace", from: 0.135, to: 0.2, out: true, dp: 22 }] },
  { id: "sakhir", off: true, name: "Sakhir", country: "Bahrain", cc: "BHR", laps: 57, hour: 19.2, theme: "desert", ref: 89.8,
    elev: [[0, 0], [0.1, -2], [0.3, 10], [0.45, 14], [0.55, 6], [0.7, 10], [0.85, 2]],
    landmarks: [{ t: "tents", f: 0.97, side: 1, d: 120, n: 8 }, { t: "tents", f: 0.4, out: true, d: 90, n: 4 }, { t: "ringtower", f: 0.03, side: 1, d: 70, h: 52 }, { t: "massif", f: 0.5, out: true, far: 3600, h: 260, arc: 1.3, jag: 0.5, color: "#b89a6a" }] },
  { id: "jeddah", off: true, name: "Jeddah", country: "Saudi Arabia", cc: "KSA", laps: 50, hour: 21, theme: "coast", hw: 5.8, ref: 87.3,
    elev: [[0, 0], [0.5, 1]], water: { side: 1, d: 140 },
    landmarks: [{ t: "skyline", f: 0.4, side: -1, d: 500, n: 10, h: 120 }, { t: "fountain", f: 0.3, side: 1, d: 420, jet: 250 }, { t: "mosque", f: 0.62, side: 1, d: 150 }, { t: "mast", f: 0.8, side: -1, d: 260, h: 170 }, { t: "yachts", from: 0.55, to: 0.66, side: 1 }, { t: "palace", f: 0.6, side: 1, d: 40, w: 46, dp: 20, h: 11, tint: "#f2f2f0", roof: "#2f6f9a" }, { t: "palms", from: 0.12, to: 0.52, side: 1, d: 10, gap: 26 }] },
  { id: "miami", name: "Miami", country: "United States", cc: "USA", laps: 57, hour: 16, sprint: true, theme: "street", ref: 86.2,
    elev: [[0, 0], [0.55, 3], [0.6, 0]],
    landmarks: [{ t: "stadium", inside: true, r: 150, h: 45 }, { t: "skyline", f: 0.75, side: -1, d: 1200, n: 12, h: 110 }, { t: "flyover", f: 0.66 }, { t: "flyover", f: 0.73, skew: -0.3 }, { t: "tents", f: 0.3, out: true, d: 70, n: 8 }, { t: "stadiumroof", inside: true, r: 150, h: 45 }, { t: "marina", turn: "7-8", inner: true, d: 30 }, { t: "beachclub", turn: "11", outer: true, d: 40 }, { t: "lawn", f: 0.5, out: true, d: 130, w: 110, dp: 70, lines: true }, { t: "hall", f: 0.52, out: true, d: 230, n: 1 }, { t: "palms", from: 0.0, to: 0.18, out: true, d: 10, gap: 20 }, { t: "palms", from: 0.66, to: 0.86, out: true, d: 10, gap: 22 }] },
  { id: "montreal", name: "Montreal", country: "Canada", cc: "CAN", laps: 70, hour: 14, sprint: true, theme: "park", hw: 6, ref: 70.9,
    elev: [[0, 0], [0.4, 2], [0.8, -1]], water: { side: -1, d: 60, both: true },
    landmarks: [{ t: "skyline", f: 0.25, side: 1, d: 1500, n: 16, h: 150 }, { t: "sphere", f: 0.45, side: 1, d: 260, r: 34, frame: true }, { t: "hall", f: 0.6, in: true, d: 70, n: 1 }, { t: "truss", f: 0.8, len: 46 }, { t: "pavilion", f: 0.5, in: true, d: 60, r: 26, h: 24, color: "#c9a23a", water: true }, { t: "bigbridge", f: 0.2, side: 1, d: 620, len: 640 }] },
  { id: "monaco", name: "Monaco", country: "Monaco", cc: "MON", laps: 78, hour: 15, theme: "street", hw: 4.8, pitLimit: 60, ref: 69.9, start: 0.749,
    elev: [[0, 0], [0.04, 2], [0.25, 40], [0.32, 30], [0.37, 20], [0.43, 5], [0.55, 0], [0.9, 0]], water: { side: 1, d: 26, from: 0.42, to: 0.86 },
    tunnels: [[0.458, 0.558, { open: 1, over: 24 }]],
    landmarks: [{ t: "yachts", from: 0.5, to: 0.84, side: 1 }, { t: "skyline", f: 0.3, side: -1, d: 240, n: 26, h: 70, hill: 90 }, { t: "casino", f: 0.235, side: -1, d: 16 }, { t: "pool", f: 0.7, side: 1, d: 5 }, { t: "casino", f: 0.9, side: -1, d: 170, plain: true }, { t: "chapel", at: "Sainte Devote", outer: true, d: 9 }, { t: "palace", at: "Casino", outer: true, df: 0.012, d: 20, w: 46, dp: 22, h: 24, towers: 2, domed: true, roof: "#6d7a84" }, { t: "arcblock", at: "Grand Hotel Hairpin", outer: true, d: 5, r: 30, arc: 1.9, h: 20, dp: 12, tint: "#eadfc8" }] },
  { id: "barcelona", name: "Barcelona", country: "Spain", cc: "ESP", laps: 66, hour: 15, theme: "hills", ref: 71.5,
    elev: [[0, 0], [0.08, -4], [0.2, 10], [0.3, 2], [0.45, 18], [0.6, 6], [0.7, 14], [0.85, 6]],
    landmarks: [{ t: "tower", f: 0.99, side: 1, d: 80, h: 42, round: true }, { t: "chalets", f: 0.5, out: true, d: 150, n: 8 }, { t: "skyline", f: 0.3, out: true, d: 1400, n: 10, h: 50 }, { t: "massif", f: 0.62, out: true, far: 4300, h: 980, arc: 0.62, jag: 1 }] },
  { id: "spielberg", name: "Spielberg", country: "Austria", cc: "AUT", laps: 71, hour: 15, theme: "alpine", ref: 64.0,
    elev: [[0, 0], [0.08, 12], [0.28, 60], [0.4, 52], [0.55, 35], [0.75, 12], [0.9, 3]],
    landmarks: [{ t: "wing", f: 0.0 }, { t: "chalets", f: 0.3, out: true, d: 110, n: 10 }, { t: "chalets", f: 0.75, out: true, d: 140, n: 6 }, { t: "bull", f: 0.5, inside: true, h: 18 }] },
  { id: "silverstone", name: "Silverstone", country: "Great Britain", cc: "GBR", laps: 52, hour: 15, sprint: true, theme: "field", ref: 84.9, start: 0.535,
    elev: [[0, 0], [0.3, 4], [0.6, -3], [0.85, 2]], landmarks: [{ t: "wing", f: 0.0 }, { t: "hall", f: 0.48, out: true, d: 90, n: 1 }, { t: "tents", f: 0.25, in: true, d: 80, n: 8 }, { t: "flyover", f: 0.62, h: 8 }, { t: "runway", f: 0.28, in: true, d: 130, len: 210, yaw: 0.5 }, { t: "hangars", f: 0.74, out: true, d: 110, n: 3 }, { t: "ctrltower", f: 0.71, in: true, d: 70, h: 13 }, { t: "palace", at: "Brooklands", inner: true, d: 34, w: 38, dp: 16, h: 9, tint: "#eceef0", roof: "#70777f" }] },
  { id: "spa", name: "Spa", country: "Belgium", cc: "BEL", laps: 44, hour: 15, theme: "forest", ref: 100.5, wet: 0.3,
    elev: [[0, 0], [0.03, 3], [0.1, -35], [0.15, -5], [0.3, 45], [0.4, 30], [0.5, 0], [0.58, -15], [0.65, -40], [0.85, -15], [0.96, 0]],
    landmarks: [{ t: "chalets", f: 0.02, out: true, d: 60, n: 8 }, { t: "tower", f: 0.98, side: 1, d: 80, h: 34, round: true }, { t: "chalets", f: 0.55, out: true, d: 130, n: 6 }, { t: "stream", at: "Eau Rouge" }, { t: "pitblock", from: 0.048, to: 0.085, side: 1 }, { t: "terrace", from: 0.132, to: 0.176, side: -1, dp: 30, rise: 0.5 }, { t: "terrace", from: 0.5, to: 0.56, out: true, dp: 22 }] },
  { id: "budapest", name: "Budapest", country: "Hungary", cc: "HUN", laps: 70, hour: 15, theme: "hills", ref: 75.4,
    elev: [[0, 0], [0.05, -6], [0.15, -20], [0.3, -10], [0.45, 8], [0.7, 10], [0.85, 0], [0.93, -4]],
    landmarks: [{ t: "tower", f: 0.01, side: 1, d: 80, h: 36 }, { t: "pool", f: 0.8, out: true, d: 180 }, { t: "chalets", f: 0.35, out: true, d: 140, n: 8 }, { t: "terrace", from: 0.2, to: 0.3, out: true, dp: 30, rise: 0.45 }, { t: "terrace", from: 0.73, to: 0.85, out: true, dp: 30, rise: 0.45 }, { t: "terrace", from: 0.34, to: 0.4, out: true, dp: 24, rise: 0.45 }] },
  { id: "zandvoort", name: "Zandvoort", country: "Netherlands", cc: "NED", laps: 72, hour: 15, sprint: true, theme: "dunes", hw: 5.8, pitLimit: 60, ref: 68.7,
    elev: [[0, 0], [0.08, 2], [0.15, 6], [0.3, 2], [0.45, 8], [0.6, 3], [0.8, 5], [0.95, 3]], bank: [[0.193, 0.238, 18], [0.866, 0.94, 17]],
    water: { side: -1, d: 700, sea: true },
    landmarks: [{ t: "huts", f: 0.3, side: -1, d: 420, n: 16 }, { t: "watertower", f: 0.6, side: 1, d: 420 }, { t: "tower", f: 0.0, side: 1, d: 70, h: 30, round: true }, { t: "chalets", f: 0.85, side: 1, d: 260, n: 10 }, { t: "turbines", f: 0.26, side: -1, d: 1050, n: 7 }] },
  { id: "monza", name: "Monza", country: "Italy", cc: "ITA", laps: 53, hour: 15, theme: "forest", ref: 78.8,
    elev: [[0, 0], [0.3, 5], [0.5, 9], [0.65, 3], [0.8, 2]], landmarks: [{ t: "oldbank", f: 0.9, side: 1, d: 90 }, { t: "deck" }, { t: "casino", f: 0.35, in: true, d: 320, plain: true }, { t: "flyover", f: 0.527, h: 7.5, skew: 0.4 }, { t: "terrace", from: 0.905, to: 0.94, side: -1, built: true, roof: true, dp: 20, tint: "#c9a86a" }] },
  { id: "madrid", name: "Madrid", country: "Spain", cc: "ESP", laps: 57, hour: 15, theme: "street", hw: 6, ref: 92.0,
    elev: [[0, 0], [0.2, 5], [0.5, 12], [0.7, 6]], bank: [[0.5, 0.56, 13]],
    landmarks: [{ t: "skyline", f: 0.1, side: 1, d: 300, n: 12, h: 60 }, { t: "hall", f: 0.02, side: -1, d: 80 }, { t: "tower", f: 0.3, out: true, d: 400, h: 110 }, { t: "fort", turn: "8", outer: true, d: 50 }, { t: "flyover", f: 0.16, h: 8.5 }, { t: "terrace", at: "La Monumental", outer: true, len: 330, built: true, dp: 30, rise: 0.55 }, { t: "lawn", f: 0.82, out: true, d: 80, w: 160, dp: 110 }, { t: "palms", from: 0.78, to: 0.9, out: true, d: 14, gap: 22 }] },
  { id: "baku", name: "Baku", country: "Azerbaijan", cc: "AZE", laps: 51, hour: 15, theme: "street", hw: 5.5, ref: 101.1,
    elev: [[0, 0], [0.3, 3], [0.45, 15], [0.6, 8], [0.75, 2]], water: { side: -1, d: 120, from: 0.78, to: 1.02 },
    landmarks: [{ t: "castle", f: 0.42, side: 1, d: 14 }, { t: "flames", f: 0.5, side: 1, d: 500, h: 180 }, { t: "keep", f: 0.47, side: 1, d: 40 }, { t: "mast", f: 0.55, side: 1, d: 900, h: 220 }, { t: "wheel", f: 0.86, side: -1, d: 45, h: 60 }, { t: "skyline", f: 0.95, side: 1, d: 160, n: 14, h: 60 }, { t: "palace", f: 0.447, side: 1, d: 64, w: 42, dp: 30, h: 12, dome: 7, domeColor: "#b59f7a", tint: "#b59f7a", roof: "#b59f7a", towers: 2, domed: true, towerH: 4 }, { t: "palace", f: 0.985, side: -1, d: 30, w: 124, dp: 30, h: 27, towers: 6, colonnade: true, tint: "#d9c7a0", roof: "#8a7a62" }, { t: "palms", from: 0.8, to: 0.97, side: -1, d: 9, gap: 20 }] },
  { id: "singapore", name: "Singapore", country: "Singapore", cc: "SGP", laps: 62, hour: 20.5, sprint: true, theme: "street", hw: 5.6, ref: 89.2,
    elev: [[0, 0], [0.5, 2]], water: { inside: false, side: -1, d: 150, from: 0.6, to: 0.95 },
    landmarks: [{ t: "wheel", f: 0.02, side: -1, d: 130, h: 150 }, { t: "skyline", f: 0.5, side: -1, d: 500, n: 22, h: 220 }, { t: "trihotel", f: 0.8, side: -1, d: 700 }, { t: "supertrees", f: 0.84, side: -1, d: 520, n: 7 }, { t: "domes", f: 0.88, side: -1, d: 430 }, { t: "truss", f: 0.57, len: 54 }, { t: "columns", at: "Memorial", outer: true, d: 26, h: 66, n: 4 }, { t: "palace", f: 0.47, side: 1, d: 16, w: 78, dp: 30, h: 22, colonnade: true, dome: 9, tint: "#d8d4c8", roof: "#70777f" }, { t: "lawn", f: 0.47, side: -1, d: 14, w: 170, dp: 90, lines: true }, { t: "palace", f: 0.59, side: 1, d: 14, w: 62, dp: 32, h: 30, colonnade: true, tint: "#c9ccd0", roof: "#5d6470" }, { t: "statue", f: 0.61, side: -1, d: 70 }] },
  { id: "austin", name: "Austin", country: "United States", cc: "USA", laps: 56, hour: 14, theme: "hills", ref: 92.5,
    elev: [[0, 0], [0.04, 30], [0.1, 5], [0.2, 0], [0.35, -5], [0.45, 2], [0.6, -10], [0.75, -5], [0.9, -8]],
    landmarks: [{ t: "stage", f: 0.76, side: -1, d: 150 }, { t: "tents", f: 0.05, out: true, d: 90, n: 8 }, { t: "obstower", f: 0.72, side: -1, d: 60, h: 77 }, { t: "flag", turn: "1", outer: true, d: 46, h: 48, bands: [[0, 0.34, 0, 1, "#1d3f9a"], [0.34, 1, 0.5, 1, "#f4f4f4"], [0.34, 1, 0, 0.5, "#b3121d"]] }] },
  { id: "mexico", name: "Mexico City", country: "Mexico", cc: "MEX", laps: 71, hour: 14, theme: "park", ref: 75.6, air: 0.78,
    elev: [[0, 0], [0.5, 2]], landmarks: [{ t: "stadium", f: 0.84, side: 1, d: 24, r: 110, h: 30, open: true }, { t: "skyline", f: 0.3, side: -1, d: 1500, n: 14, h: 90 }, { t: "dome", f: 0.2, out: true, d: 240, r: 60 }, { t: "lawn", f: 0.56, in: true, d: 60, w: 100, dp: 64, lines: true }, { t: "lawn", f: 0.64, in: true, d: 160, w: 100, dp: 64, lines: true }, { t: "stadium", f: 0.45, out: true, d: 130, r: 52, h: 14 }] },
  { id: "saopaulo", name: "São Paulo", country: "Brazil", cc: "BRA", laps: 71, hour: 14, theme: "hills", ref: 69.5, wet: 0.3,
    elev: [[0, 0], [0.08, -15], [0.2, -30], [0.25, -38], [0.4, -25], [0.5, -20], [0.6, -30], [0.75, -35], [0.8, -30], [0.95, -5]], water: { inside: true, r: 0.18 },
    landmarks: [{ t: "skyline", f: 0.5, side: -1, d: 900, n: 30, h: 80 }, { t: "skyline", f: 0.1, side: 1, d: 600, n: 22, h: 55 }, { t: "tower", f: 0.0, side: 1, d: 80, h: 30 }, { t: "houses", f: 0.3, side: 1, d: 230, n: 46, r: 130 }, { t: "houses", f: 0.72, out: true, d: 230, n: 46, r: 130 }, { t: "monument", at: "Senna S", inner: true, d: 30 }] },
  { id: "lasvegas", name: "Las Vegas", country: "United States", cc: "USA", laps: 50, hour: 22, theme: "street", hw: 6, ref: 92.3,
    elev: [[0, 0], [0.5, 2]],
    landmarks: [{ t: "sphere", f: 0.3, inside: true, r: 55, glow: true }, { t: "skyline", f: 0.7, side: 1, d: 60, n: 24, h: 150, neon: true }, { t: "wheel", f: 0.42, side: 1, d: 180, h: 160 }, { t: "pyramid", f: 0.56, side: 1, d: 300, r: 62, h: 84 }, { t: "tower", f: 0.63, side: 1, d: 190, h: 140, lattice: true, color: "#8a8f96" }, { t: "fountain", f: 0.6, side: 1, d: 90 }, { t: "campanile", f: 0.35, side: -1, d: 60, h: 96 }, { t: "arcblock", f: 0.45, side: 1, d: 90, r: 80, arc: 1.2, h: 150, dp: 22, tint: [0.62, 0.42, 0.22], glassy: true, glow: [2.6, 1.3, 0.4] }, { t: "palace", f: 0.66, side: -1, d: 70, w: 110, dp: 36, h: 34, colonnade: true, towers: 4, towerH: 60, tint: "#e8e2d2", roof: "#70777f" }, { t: "glowtower", f: 0.71, side: 1, d: 110, h: 110 }] },
  { id: "lusail", name: "Lusail", country: "Qatar", cc: "QAT", laps: 57, hour: 20, theme: "desert", ref: 79.4,
    elev: [[0, 0], [0.5, 2]], landmarks: [{ t: "skyline", f: 0.3, side: 1, d: 2500, n: 10, h: 200 }, { t: "crescent", f: 0.35, side: 1, d: 1500, h: 210 }, { t: "dome", f: 0.6, out: true, d: 700, r: 120, color: "#c9a23a" }, { t: "tents", f: 0.0, side: 1, d: 110, n: 8 }, { t: "wing", f: 0.0 }] },
  { id: "yasmarina", name: "Abu Dhabi", country: "United Arab Emirates", cc: "UAE", laps: 58, hour: 17.9, theme: "coast", ref: 82.2,
    elev: [[0, 0], [0.3, 6], [0.6, 0]], water: { inside: true, r: 0.2, marina: true },
    landmarks: [{ t: "bridge", f: 0.83, d: 0, h: 30, w: 70, glow: true }, { t: "yachts", from: 0.7, to: 0.8, side: -1 }, { t: "tower", f: 0.3, side: 1, d: 200, h: 70, flat: true }, { t: "canopy", f: 0.22, out: true, d: 520 }, { t: "tower", f: 0.12, out: true, d: 120, h: 60, round: true }] },
];

export const CIRCUITS = C.map((c, i) => ({ round: i + 1, hw: 6.5, pitLimit: 80, wet: 0.12, air: 1, elev: [[0, 0]], bank: [], landmarks: [], ...c, length: GEOMETRY[c.id].length, pts: GEOMETRY[c.id].pts }));
export const circuit = (id) => CIRCUITS.find((c) => c.id === id);
