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
//   track is moved outwards until it is clear, or left out.
// tunnels: [from, to, { open: side open to the water, over: height of a building on top }] as lap fractions.
const C = [
  { id: "melbourne", name: "Melbourne", country: "Australia", cc: "AUS", laps: 58, hour: 15, theme: "park", ref: 75.1,
    elev: [[0, 0], [0.3, 2], [0.6, -1], [0.85, 1]], water: { inside: true, r: 0.55 },
    landmarks: [{ t: "skyline", f: 0.55, side: -1, d: 900, n: 14, h: 160 }, { t: "hall", f: 0.07, out: true, d: 120, n: 1, curved: true }, { t: "stadium", f: 0.4, out: true, d: 150, r: 75, h: 20 },
      { t: "tents", f: 0.72, in: true, d: 60, n: 6 }] },
  { id: "shanghai", name: "Shanghai", country: "China", cc: "CHN", laps: 56, hour: 15, sprint: true, theme: "modern", ref: 90.6,
    elev: [[0, 0], [0.12, 3], [0.4, -1], [0.7, 2]],
    landmarks: [{ t: "bridge", f: 0.0, d: 0, h: 34, w: 30 }, { t: "tower", f: 0.02, side: 1, d: 60, h: 60 }, { t: "leafroofs", f: 0.9, out: true, d: 46, n: 9 }, { t: "skyline", f: 0.5, out: true, d: 1600, n: 10, h: 120 }] },
  { id: "suzuka", name: "Suzuka", country: "Japan", cc: "JPN", laps: 53, hour: 14, theme: "forest", ref: 87.0,
    elev: [[0, 0], [0.06, -8], [0.12, -5], [0.25, 22], [0.32, 18], [0.38, 8], [0.45, 14], [0.62, 26], [0.78, 14], [0.9, 8]],
    landmarks: [{ t: "wheel", f: 0.97, side: 1, d: 120, h: 60 }, { t: "coaster", f: 0.93, side: 1, d: 190 }, { t: "chalets", f: 0.45, out: true, d: 120, n: 8 }] },
  { id: "sakhir", off: true, name: "Sakhir", country: "Bahrain", cc: "BHR", laps: 57, hour: 19.2, theme: "desert", ref: 89.8,
    elev: [[0, 0], [0.1, -2], [0.3, 10], [0.45, 14], [0.55, 6], [0.7, 10], [0.85, 2]],
    landmarks: [{ t: "tower", f: 0.03, side: 1, d: 70, h: 50, round: true }, { t: "tents", f: 0.97, side: 1, d: 120, n: 8 }, { t: "tents", f: 0.4, out: true, d: 90, n: 4 }] },
  { id: "jeddah", off: true, name: "Jeddah", country: "Saudi Arabia", cc: "KSA", laps: 50, hour: 21, theme: "coast", hw: 5.8, ref: 87.3,
    elev: [[0, 0], [0.5, 1]], water: { side: 1, d: 140 },
    landmarks: [{ t: "skyline", f: 0.4, side: -1, d: 500, n: 10, h: 120 }, { t: "fountain", f: 0.3, side: 1, d: 420, jet: 250 }, { t: "mosque", f: 0.62, side: 1, d: 150 }, { t: "mast", f: 0.8, side: -1, d: 700, h: 170 }] },
  { id: "miami", name: "Miami", country: "United States", cc: "USA", laps: 57, hour: 16, sprint: true, theme: "street", ref: 86.2,
    elev: [[0, 0], [0.55, 3], [0.6, 0]],
    landmarks: [{ t: "stadium", inside: true, r: 150, h: 45 }, { t: "skyline", f: 0.75, side: -1, d: 1200, n: 12, h: 110 }, { t: "flyover", f: 0.66 }, { t: "flyover", f: 0.73, skew: -0.3 }, { t: "tents", f: 0.3, out: true, d: 70, n: 8 }] },
  { id: "montreal", name: "Montreal", country: "Canada", cc: "CAN", laps: 70, hour: 14, sprint: true, theme: "park", hw: 6, ref: 70.9,
    elev: [[0, 0], [0.4, 2], [0.8, -1]], water: { side: -1, d: 60, both: true },
    landmarks: [{ t: "skyline", f: 0.25, side: 1, d: 1500, n: 16, h: 150 }, { t: "sphere", f: 0.45, side: 1, d: 260, r: 34, frame: true }, { t: "hall", f: 0.6, in: true, d: 70, n: 1 }, { t: "truss", f: 0.8, len: 46 }] },
  { id: "monaco", name: "Monaco", country: "Monaco", cc: "MON", laps: 78, hour: 15, theme: "street", hw: 4.8, pitLimit: 60, ref: 69.9, start: 0.749,
    elev: [[0, 0], [0.04, 2], [0.25, 40], [0.32, 30], [0.37, 20], [0.43, 5], [0.55, 0], [0.9, 0]], water: { side: 1, d: 26, from: 0.42, to: 0.86 },
    tunnels: [[0.458, 0.558, { open: 1, over: 24 }]],
    landmarks: [{ t: "yachts", from: 0.5, to: 0.84, side: 1 }, { t: "skyline", f: 0.3, side: -1, d: 240, n: 26, h: 70, hill: 90 }, { t: "casino", f: 0.235, side: -1, d: 16 }, { t: "pool", f: 0.7, side: 1, d: 5 },
      { t: "casino", f: 0.9, side: -1, d: 170, plain: true }] },
  { id: "barcelona", name: "Barcelona", country: "Spain", cc: "ESP", laps: 66, hour: 15, theme: "hills", ref: 71.5,
    elev: [[0, 0], [0.08, -4], [0.2, 10], [0.3, 2], [0.45, 18], [0.6, 6], [0.7, 14], [0.85, 6]],
    landmarks: [{ t: "tower", f: 0.99, side: 1, d: 80, h: 42, round: true }, { t: "chalets", f: 0.5, out: true, d: 150, n: 8 }, { t: "skyline", f: 0.3, out: true, d: 1400, n: 10, h: 50 }] },
  { id: "spielberg", name: "Spielberg", country: "Austria", cc: "AUT", laps: 71, hour: 15, theme: "alpine", ref: 64.0,
    elev: [[0, 0], [0.08, 12], [0.28, 60], [0.4, 52], [0.55, 35], [0.75, 12], [0.9, 3]],
    landmarks: [{ t: "arch", f: 0.5, inside: true, h: 18 }, { t: "wing", f: 0.0 }, { t: "chalets", f: 0.3, out: true, d: 110, n: 10 }, { t: "chalets", f: 0.75, out: true, d: 140, n: 6 }] },
  { id: "silverstone", name: "Silverstone", country: "Great Britain", cc: "GBR", laps: 52, hour: 15, sprint: true, theme: "field", ref: 84.9, start: 0.535,
    elev: [[0, 0], [0.3, 4], [0.6, -3], [0.85, 2]], landmarks: [{ t: "wing", f: 0.0 }, { t: "hall", f: 0.48, out: true, d: 90, n: 1 }, { t: "tents", f: 0.25, in: true, d: 80, n: 8 }, { t: "flyover", f: 0.62, h: 8 }] },
  { id: "spa", name: "Spa", country: "Belgium", cc: "BEL", laps: 44, hour: 15, theme: "forest", ref: 100.5, wet: 0.3,
    elev: [[0, 0], [0.03, 3], [0.1, -35], [0.15, -5], [0.3, 45], [0.4, 30], [0.5, 0], [0.58, -15], [0.65, -40], [0.85, -15], [0.96, 0]],
    landmarks: [{ t: "chalets", f: 0.02, out: true, d: 60, n: 8 }, { t: "tower", f: 0.98, side: 1, d: 80, h: 34, round: true }, { t: "chalets", f: 0.55, out: true, d: 130, n: 6 }] },
  { id: "budapest", name: "Budapest", country: "Hungary", cc: "HUN", laps: 70, hour: 15, theme: "hills", ref: 75.4,
    elev: [[0, 0], [0.05, -6], [0.15, -20], [0.3, -10], [0.45, 8], [0.7, 10], [0.85, 0], [0.93, -4]],
    landmarks: [{ t: "tower", f: 0.01, side: 1, d: 80, h: 36 }, { t: "pool", f: 0.8, out: true, d: 180 }, { t: "chalets", f: 0.35, out: true, d: 140, n: 8 }] },
  { id: "zandvoort", name: "Zandvoort", country: "Netherlands", cc: "NED", laps: 72, hour: 15, sprint: true, theme: "dunes", hw: 5.8, pitLimit: 60, ref: 68.7,
    elev: [[0, 0], [0.08, 2], [0.15, 6], [0.3, 2], [0.45, 8], [0.6, 3], [0.8, 5], [0.95, 3]], bank: [[0.193, 0.238, 18], [0.866, 0.94, 17]],
    water: { side: -1, d: 700, sea: true },
    landmarks: [{ t: "huts", f: 0.3, side: -1, d: 420, n: 16 }, { t: "watertower", f: 0.6, side: 1, d: 420 }, { t: "tower", f: 0.0, side: 1, d: 70, h: 30, round: true }, { t: "chalets", f: 0.85, side: 1, d: 260, n: 10 }] },
  { id: "monza", name: "Monza", country: "Italy", cc: "ITA", laps: 53, hour: 15, theme: "forest", ref: 78.8,
    elev: [[0, 0], [0.3, 5], [0.5, 9], [0.65, 3], [0.8, 2]], landmarks: [{ t: "oldbank", f: 0.9, side: 1, d: 90 }, { t: "deck" }, { t: "casino", f: 0.35, in: true, d: 320, plain: true }] },
  { id: "madrid", name: "Madrid", country: "Spain", cc: "ESP", laps: 57, hour: 15, theme: "street", hw: 6, ref: 92.0,
    elev: [[0, 0], [0.2, 5], [0.5, 12], [0.7, 6]], bank: [[0.5, 0.56, 13]],
    landmarks: [{ t: "skyline", f: 0.1, side: 1, d: 300, n: 12, h: 60 }, { t: "hall", f: 0.02, side: -1, d: 80 }, { t: "tower", f: 0.3, out: true, d: 400, h: 110 }] },
  { id: "baku", name: "Baku", country: "Azerbaijan", cc: "AZE", laps: 51, hour: 15, theme: "street", hw: 5.5, ref: 101.1,
    elev: [[0, 0], [0.3, 3], [0.45, 15], [0.6, 8], [0.75, 2]], water: { side: -1, d: 120, from: 0.78, to: 1.02 },
    landmarks: [{ t: "castle", f: 0.42, side: 1, d: 14 }, { t: "flames", f: 0.5, side: 1, d: 500, h: 180 }, { t: "keep", f: 0.47, side: 1, d: 40 }, { t: "mast", f: 0.55, side: 1, d: 900, h: 220 }, { t: "wheel", f: 0.86, side: -1, d: 45, h: 60 },
      { t: "skyline", f: 0.95, side: 1, d: 160, n: 14, h: 60 }] },
  { id: "singapore", name: "Singapore", country: "Singapore", cc: "SGP", laps: 62, hour: 20.5, sprint: true, theme: "street", hw: 5.6, ref: 89.2,
    elev: [[0, 0], [0.5, 2]], water: { inside: false, side: -1, d: 150, from: 0.6, to: 0.95 },
    landmarks: [{ t: "wheel", f: 0.02, side: -1, d: 130, h: 150 }, { t: "skyline", f: 0.5, side: -1, d: 500, n: 22, h: 220 }, { t: "trihotel", f: 0.8, side: -1, d: 700 }, { t: "supertrees", f: 0.84, side: -1, d: 520, n: 7 }, { t: "domes", f: 0.88, side: -1, d: 430 },
      { t: "truss", f: 0.57, len: 54 }] },
  { id: "austin", name: "Austin", country: "United States", cc: "USA", laps: 56, hour: 14, theme: "hills", ref: 92.5,
    elev: [[0, 0], [0.04, 30], [0.1, 5], [0.2, 0], [0.35, -5], [0.45, 2], [0.6, -10], [0.75, -5], [0.9, -8]],
    landmarks: [{ t: "tower", f: 0.72, side: -1, d: 60, h: 77, lattice: true }, { t: "stage", f: 0.76, side: -1, d: 150 }, { t: "tents", f: 0.05, out: true, d: 90, n: 8 }] },
  { id: "mexico", name: "Mexico City", country: "Mexico", cc: "MEX", laps: 71, hour: 14, theme: "park", ref: 75.6, air: 0.78,
    elev: [[0, 0], [0.5, 2]], landmarks: [{ t: "stadium", f: 0.84, side: 1, d: 24, r: 110, h: 30, open: true }, { t: "skyline", f: 0.3, side: -1, d: 1500, n: 14, h: 90 }, { t: "dome", f: 0.2, out: true, d: 240, r: 60 }] },
  { id: "saopaulo", name: "São Paulo", country: "Brazil", cc: "BRA", laps: 71, hour: 14, theme: "hills", ref: 69.5, wet: 0.3,
    elev: [[0, 0], [0.08, -15], [0.2, -30], [0.25, -38], [0.4, -25], [0.5, -20], [0.6, -30], [0.75, -35], [0.8, -30], [0.95, -5]], water: { inside: true, r: 0.18 },
    landmarks: [{ t: "skyline", f: 0.5, side: -1, d: 900, n: 30, h: 80 }, { t: "skyline", f: 0.1, side: 1, d: 600, n: 22, h: 55 }, { t: "tower", f: 0.0, side: 1, d: 80, h: 30 }] },
  { id: "lasvegas", name: "Las Vegas", country: "United States", cc: "USA", laps: 50, hour: 22, theme: "street", hw: 6, ref: 92.3,
    elev: [[0, 0], [0.5, 2]],
    landmarks: [{ t: "sphere", f: 0.3, inside: true, r: 55, glow: true }, { t: "skyline", f: 0.7, side: 1, d: 60, n: 24, h: 150, neon: true }, { t: "wheel", f: 0.42, side: 1, d: 180, h: 160 }, { t: "pyramid", f: 0.56, side: 1, d: 300, r: 62, h: 84 },
      { t: "tower", f: 0.63, side: 1, d: 190, h: 140, lattice: true, color: "#8a8f96" }, { t: "fountain", f: 0.6, side: 1, d: 90 }] },
  { id: "lusail", name: "Lusail", country: "Qatar", cc: "QAT", laps: 57, hour: 20, theme: "desert", ref: 79.4,
    elev: [[0, 0], [0.5, 2]], landmarks: [{ t: "skyline", f: 0.3, side: 1, d: 2500, n: 10, h: 200 }, { t: "crescent", f: 0.35, side: 1, d: 1500, h: 210 }, { t: "dome", f: 0.6, out: true, d: 700, r: 120, color: "#c9a23a" }, { t: "tents", f: 0.0, side: 1, d: 110, n: 8 }] },
  { id: "yasmarina", name: "Abu Dhabi", country: "United Arab Emirates", cc: "UAE", laps: 58, hour: 17.9, theme: "coast", ref: 82.2,
    elev: [[0, 0], [0.3, 6], [0.6, 0]], water: { inside: true, r: 0.2, marina: true },
    landmarks: [{ t: "bridge", f: 0.83, d: 0, h: 30, w: 70, glow: true }, { t: "yachts", from: 0.7, to: 0.8, side: -1 }, { t: "tower", f: 0.3, side: 1, d: 200, h: 70, flat: true }, { t: "canopy", f: 0.22, out: true, d: 520 }, { t: "tower", f: 0.12, out: true, d: 120, h: 60, round: true }] },
];

export const CIRCUITS = C.map((c, i) => ({ round: i + 1, hw: 6.5, pitLimit: 80, wet: 0.12, air: 1, elev: [[0, 0]], bank: [], landmarks: [], ...c, length: GEOMETRY[c.id].length, pts: GEOMETRY[c.id].pts }));
export const circuit = (id) => CIRCUITS.find((c) => c.id === id);
