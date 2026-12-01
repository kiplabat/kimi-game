#!/usr/bin/env node
// The corners of every circuit: their numbers and names, placed on the lap. Writes src/data/corners.js.
//
//   node games/apex-gp/tools/corners.mjs          write the file (and check every entry against the track)
//   node games/apex-gp/tools/corners.mjs monza    also list what the track model itself finds on that circuit
//
// Each entry below is [where, numbers, name]: where is thousandths of the lap, read off the track model (the
// centre lines are the real layouts, so a corner is where its curvature peaks); numbers are the circuit's own
// turn numbers ("13-14" when two turns run together as one arc); the name is the one the place is known by,
// and is left out where there is none, where it is a sponsor's, or where it could not be confirmed.
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), R = join(here, "..", "src");
const { CIRCUITS, circuit } = await import(join(R, "data/circuits.js")); const { buildTrack } = await import(join(R, "sim/track.js"));

const SPEC = {
  melbourne: [[63, "1", "Jones"], [72, "2", "Brabham"], [202, "3"], [229, "4"], [270, "5"], [353, "6"], [367, "7"], [421, "8"], [626, "9"], [647, "10"], [776, "11"], [825, "12"], [874, "13"], [903, "14"]],
  shanghai: [[75, "1-2"], [88, "3-4"], [175, "5"], [219, "6"], [289, "7"], [358, "8"], [395, "9-10"], [505, "11"], [521, "12-13"], [809, "14"], [876, "16"]],
  suzuka: [[99, "1-2", "First Curve"], [150, "3", "S Curves"], [173, "4", "S Curves"], [197, "5", "S Curves"], [226, "6", "S Curves"], [267, "7", "Dunlop"], [355, "8", "Degner One"], [384, "9", "Degner Two"], [437, "10"], [461, "11", "Hairpin"], [510, "12"], [616, "13-14", "Spoon"], [817, "15", "130R"], [889, "16", "Chicane"], [898, "17", "Chicane"], [913, "18"]],
  sakhir: [[105, "1"], [123, "2"], [144, "3"], [252, "4"], [302, "5"], [318, "6"], [345, "7"], [391, "8"], [477, "9-10"], [610, "11"], [680, "12"], [734, "13"], [882, "14-15"]],
  jeddah: [[72, "1"], [80, "2"], [105, "3"], [155, "4"], [167, "5"], [218, "6"], [229, "7"], [252, "8"], [269, "9"], [286, "10"], [299, "11"], [396, "13"], [429, "14"], [478, "15"], [491, "16"], [505, "17"], [539, "18"], [580, "19"], [604, "20"], [649, "21"], [687, "22"], [725, "23"], [775, "24"], [812, "25"], [862, "26"], [891, "27"]],
  miami: [[46, "1"], [64, "2"], [84, "3"], [122, "4"], [181, "5"], [207, "6"], [284, "7-8"], [380, "9"], [456, "10"], [553, "11"], [580, "12-13"], [615, "14"], [620, "15"], [637, "16"], [880, "17"], [909, "18"], [958, "19"]],
  montreal: [[104, "1", "Senna S"], [120, "2", "Senna S"], [213, "3"], [226, "4"], [279, "5"], [332, "6"], [348, "7"], [507, "8"], [518, "9"], [663, "10", "Hairpin"], [694, "11"], [942, "13", "Final Chicane"], [948, "14", "Final Chicane"]],
  monaco: [[45, "1", "Sainte Devote"], [130, "2", "Beau Rivage"], [233, "3", "Massenet"], [253, "4", "Casino"], [321, "5", "Mirabeau Haute"], [362, "6", "Grand Hotel Hairpin"], [387, "7", "Mirabeau Bas"], [414, "8", "Portier"], [521, "9", "Tunnel"], [611, "10", "Nouvelle Chicane"], [619, "11", "Nouvelle Chicane"], [697, "12", "Tabac"], [755, "13-14", "Louis Chiron"], [794, "15", "Swimming Pool"], [802, "16", "Swimming Pool"], [861, "17-18", "La Rascasse"], [NaN, "19", "Anthony Noghes"]],
  barcelona: [[153, "1"], [179, "2"], [211, "3"], [344, "4"], [430, "5"], [490, "6"], [520, "7"], [539, "8"], [597, "9"], [723, "10-11"], [802, "12"], [853, "13"], [918, "14"]],
  spielberg: [[76, "1", "Niki Lauda"], [214, "2"], [294, "3"], [481, "4"], [604, "6"], [670, "7"], [708, "8"], [841, "9", "Jochen Rindt"], [896, "10"]],
  silverstone: [[54, "1", "Abbey"], [95, "2", "Farm"], [136, "3", "Village"], [160, "4", "The Loop"], [195, "5", "Aintree"], [324, "6", "Brooklands"], [345, "7", "Luffield"], [418, "8", "Woodcote"], [509, "9", "Copse"], [598, "10", "Maggotts"], [615, "11", "Maggotts"], [646, "12", "Becketts"], [671, "13", "Becketts"], [696, "14", "Chapel"], [840, "15", "Stowe"], [921, "16", "Vale"], [933, "17-18", "Club"]],
  spa: [[35, "1", "La Source"], [130, "2", "Eau Rouge"], [142, "3", "Raidillon"], [162, "4", "Raidillon"], [325, "5", "Les Combes"], [334, "6", "Les Combes"], [359, "7", "Malmedy"], [422, "8", "Bruxelles"], [450, "9"], [521, "10", "Pouhon"], [564, "11", "Pouhon"], [620, "12", "Fagnes"], [650, "13", "Fagnes"], [690, "14", "Campus"], [711, "15", "Stavelot"], [738, "16", "Paul Frere"], [829, "17", "Blanchimont"], [943, "18", "Bus Stop"], [952, "19", "Bus Stop"]],
  budapest: [[83, "1"], [191, "2"], [241, "3"], [352, "4"], [404, "5"], [483, "6"], [491, "7"], [532, "8"], [562, "9"], [606, "10"], [654, "11"], [744, "12"], [801, "13"], [855, "14"]],
  zandvoort: [[104, "1", "Tarzan"], [177, "2", "Gerlach"], [207, "3", "Hugenholtz"], [284, "4", "Hunserug"], [307, "5"], [319, "6"], [350, "7", "Scheivlak"], [417, "8", "Masters"], [546, "9"], [600, "10"], [745, "11", "Hans Ernst"], [756, "12", "Hans Ernst"], [848, "13"], [908, "14", "Arie Luyendyk"]],
  monza: [[107, "1", "Variante del Rettifilo"], [114, "2", "Variante del Rettifilo"], [189, "3", "Curva Grande"], [317, "4", "Variante della Roggia"], [324, "5", "Variante della Roggia"], [395, "6", "Lesmo One"], [445, "7", "Lesmo Two"], [630, "8", "Variante Ascari"], [643, "9", "Variante Ascari"], [662, "10", "Variante Ascari"], [835, "11", "Parabolica"]],
  madrid: [[37, "1"], [46, "2"], [74, "3"], [218, "4"], [238, "5"], [243, "6"], [249, "7"], [308, "8"], [320, "9"], [369, "10"], [391, "11"], [440, "12", "La Monumental"], [564, "13"], [601, "14"], [627, "15"], [681, "16"], [692, "17"], [732, "18"], [771, "19"], [837, "20"], [866, "21"], [921, "22"]],
  baku: [[30, "1"], [86, "2"], [232, "3"], [270, "4"], [326, "5"], [335, "6"], [401, "7"], [434, "8", "Castle"], [439, "9", "Castle"], [444, "10", "Castle"], [451, "11", "Castle"], [463, "12"], [529, "13"], [565, "14"], [604, "15"], [663, "16"], [698, "17"], [737, "18"], [763, "19"], [820, "20"]],
  singapore: [[61, "1", "Sheares"], [68, "2", "Sheares"], [90, "3", "Sheares"], [171, "5"], [261, "6"], [339, "7", "Memorial"], [382, "8"], [422, "9"], [509, "10", "Singapore Sling"], [540, "11"], [548, "12"], [595, "13"], [709, "14"], [753, "15"], [856, "16"], [869, "17"], [928, "18"], [948, "19"]],
  austin: [[61, "1"], [116, "2"], [152, "3"], [172, "4"], [189, "5"], [229, "6"], [254, "7"], [286, "8"], [301, "9"], [339, "10"], [411, "11"], [629, "12"], [670, "13-14"], [722, "15"], [778, "16-17"], [819, "18"], [858, "19"], [914, "20"]],
  mexico: [[269, "1"], [289, "2"], [301, "3"], [464, "4"], [481, "5"], [519, "6"], [594, "7"], [620, "8"], [636, "9"], [682, "10"], [705, "11"], [837, "12", "Stadium"], [880, "13", "Stadium"], [893, "14", "Stadium"], [904, "15", "Stadium"], [922, "16-17", "Peraltada"]],
  saopaulo: [[73, "1", "Senna S"], [97, "2", "Senna S"], [127, "3", "Curva do Sol"], [322, "4", "Descida do Lago"], [363, "5"], [462, "6-7", "Ferradura"], [535, "8", "Laranjinha"], [561, "9", "Pinheirinho"], [634, "10", "Bico de Pato"], [672, "11", "Mergulho"], [749, "12", "Juncao"], [782, "13"], [844, "14", "Subida dos Boxes"], [919, "15"]],
  lasvegas: [[22, "1"], [57, "2-3"], [229, "5"], [272, "6"], [305, "7"], [312, "8"], [336, "9"], [413, "10"], [457, "11"], [497, "12"], [810, "14"], [816, "15"], [829, "16"], [962, "17"]],
  lusail: [[93, "1"], [152, "2"], [199, "3"], [266, "4"], [298, "5"], [354, "6"], [429, "7"], [454, "8"], [493, "9"], [533, "10"], [647, "12"], [690, "13"], [723, "14"], [789, "15"], [867, "16"]],
  yasmarina: [[49, "1"], [96, "2"], [136, "3"], [186, "4"], [254, "5"], [478, "6"], [490, "7"], [510, "8"], [665, "9"], [752, "10"], [777, "11"], [803, "12"], [825, "13"], [846, "14"], [903, "15"], [945, "16"]],
};

/** The arcs the model itself has: where the curvature keeps one sign and is more than a kink. */
export function arcs(T, minDeg = 9, kMin = 1 / 900) {
  const n = T.k.length, ds = T.L / n, out = [];
  let start = 0; while (start < n && Math.abs(T.k[start]) > kMin) start++;
  for (let c = 0; c < n;) {
    const a = (start + c) % n;
    if (Math.abs(T.k[a]) <= kMin) { c++; continue; }
    const sign = Math.sign(T.k[a]); let ang = 0, peak = 0, at = a, c0 = c;
    while (c < n) { const j = (start + c) % n, k = T.k[j]; if (Math.abs(k) <= kMin || Math.sign(k) !== sign) break; ang += Math.abs(k) * ds; if (Math.abs(k) > peak) { peak = Math.abs(k); at = j; } c++; }
    out.push({ f: at / n, dir: sign > 0 ? "R" : "L", deg: (ang * 180) / Math.PI, from: ((start + c0) % n) / n, to: ((start + c) % n) / n });
  }
  return out.filter((x) => x.deg >= minDeg).sort((a, b) => a.f - b.f);
}

const out = {}, bad = [];
for (const c of CIRCUITS) {
  const spec = SPEC[c.id]; if (!spec) { bad.push(c.id + ": no corners listed"); continue; }
  const T = buildTrack(circuit(c.id)), A = arcs(T), n = T.k.length;
  if (process.argv[2] === c.id) console.log(c.id, A.map((x) => `${x.dir}${Math.round(x.deg)}@${Math.round(x.f * 1000)}[${Math.round(x.from * 1000)}-${Math.round(x.to * 1000)}]`).join(" "));
  out[c.id] = spec.map(([pm, nums, name]) => {
    let a = A.slice().sort((p, q) => Math.abs(p.f * 1000 - pm) - Math.abs(q.f * 1000 - pm))[0];
    if (Number.isNaN(pm)) { // the last corner of Monaco runs on from the one before: it is the end of that arc
      const prev = A.slice().sort((p, q) => Math.abs(p.f * 1000 - 861) - Math.abs(q.f * 1000 - 861))[0];
      return [Math.round((prev.to - 0.006) * 1000), prev.dir, nums, name ?? ""];
    }
    if (!a || Math.abs(a.f * 1000 - pm) > 6) { bad.push(`${c.id} turn ${nums}: nothing at ${pm} (nearest ${a ? Math.round(a.f * 1000) : "none"})`); return null; }
    return [Math.round(a.f * 1000), a.dir, nums, name ?? ""];
  }).filter(Boolean);
  const order = out[c.id].map((e) => e[0]); if (order.some((v, i) => i && v <= order[i - 1])) bad.push(c.id + ": out of order");
}
if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
const text = `// The corners of every circuit, in lap order: [where (thousandths of the lap), L or R, the circuit's own turn\n// number(s), name]. Generated by games/apex-gp/tools/corners.mjs, which is where they are written down and\n// checked against the track model. Do not edit.\nexport const CORNERS = {\n${Object.entries(out).map(([id, list]) => `  ${id}: ${JSON.stringify(list)},`).join("\n")}\n};\n`;
writeFileSync(join(R, "data/corners.js"), text);
console.log("data/corners.js:", Object.values(out).reduce((a, l) => a + l.length, 0), "corners on", Object.keys(out).length, "circuits,", Object.values(out).flat().filter((e) => e[3]).length, "named");
