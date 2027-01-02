// Kimi Lab: what the nuclear benches were compared with (0.6.0). Every line is worked out when it is asked for, on the
// computer of whoever reads it, and says where its reference comes from. The references were chosen by the makers of the lab:
// this shows where the models stand, and does not replace a check by somebody else.
import { BENCHES, clean } from "./benches.js"; import * as w from "./steam.js"; import * as rad from "./radiation.js"; import * as nuc from "./nuclides.js"; import { mu } from "./xray.js"; import { PlantRecord } from "./record.js";
const nb = (id, set = {}, preset) => { const b = BENCHES[id]; return b.solve(clean(id, { ...b.base, ...(preset ? b.presets.find((q) => q.id === preset).set : {}), ...set })); };
const IF = "IAPWS R7-97(2012), check tables of the release", near = (ref, share) => [ref * (1 - share), ref * (1 + share)];
export const KINDS = { formula: "Formulas against their published check values", plant: "Against published plants, measurements and handbooks", accident: "Against what was found after real accidents", books: "Bookkeeping: nothing made, nothing lost", xray: "X-rays: absorption on both sides of an edge" };
const NIST = (el) => `NIST X-ray mass attenuation coefficients, ${el}`, turbines = () => BENCHES.steam.presets.concat([0, 1, 3, 9].flatMap((heaters) => ["none", "dry", "steam", "boiler"].map((reheat) => ({ set: { heaters, reheat } })))).map((q) => { const p = clean("steam", { ...BENCHES.steam.base, ...q.set }), r = BENCHES.steam.solve(p); return Math.abs((r.mwe + r.cooled + r.lost) / p.heat - 1); });
const sizes = [10, 57, 200, 600, 601, 1000, 1500, 1501, 2200, 3000, 4800], most = (f) => Math.max(...sizes.map((mw) => { const r = new PlantRecord(); r.put("core", { ...BENCHES.core.base, mw }); return f(r.balance()); }));
export const CHECKS = [
  ["formula", "Enthalpy of water at 300 K and 3 MPa", "kJ/kg", () => w.water(300, 3).h, 115.331273, near(115.331273, 1e-6), IF],
  ["formula", "Volume of water at 300 K and 3 MPa", "m³/kg", () => w.water(300, 3).v, 0.00100215168, near(0.00100215168, 1e-6), IF],
  ["formula", "Enthalpy of steam at 700 K and 30 MPa", "kJ/kg", () => w.steam(700, 30).h, 2631.49474, near(2631.49474, 1e-6), IF],
  ["formula", "Entropy of steam at 700 K and 30 MPa", "kJ/(kg K)", () => w.steam(700, 30).s, 5.17540298, near(5.17540298, 1e-6), IF],
  ["formula", "Boiling point at 1 MPa", "K", () => w.tsat(1), 453.035632, near(453.035632, 1e-7), IF],
  ["formula", "Boiling pressure at 500 K", "MPa", () => w.psat(500), 2.63889776, near(2.63889776, 1e-7), IF],
  ["plant", "Dose rate 1 m from 1 TBq of caesium-137", "mSv/h", () => rad.point(0.662, 0.85e12, 1) * 1e3, 87, near(87, 0.06), "Gamma dose constants in radiation protection handbooks"],
  ["plant", "Dose rate 1 m from 1 TBq of cobalt-60", "mSv/h", () => (rad.point(1.173, 1e12, 1) + rad.point(1.333, 1e12, 1)) * 1e3, 351, near(351, 0.06), "Gamma dose constants in radiation protection handbooks"],
  ["plant", "k of natural uranium in ordinary water", "", () => nb("core", { ppm: 0, burn: 0, gad: 0, enrich: 0.711 }).kinf, null, [0, 1], "It cannot run in any arrangement: the reason for enrichment or heavy water"],
  ["plant", "k of natural uranium in graphite (the 1942 pile)", "", () => nb("core", { ppm: 0, burn: 0, gad: 0 }, "first").kinf, 1.07, [1.03, 1.12], "Chicago Pile 1, about 1.07 in its best lattice"],
  ["plant", "Steam in the channels of the Chernobyl design", "pcm per %", () => nb("core", {}, "rbmk").voidc, null, [1, 60], "Positive, as reported in INSAG-7 (IAEA, 1992)"],
  ["plant", "Uranium-235 left in used fuel, 37.5 GWd/t from 3.2 %", "g/t", () => nuc.grams(nuc.burn(nuc.fresh(3.2), 37.5, 880), "U-235"), 8000, [6500, 9500], "Typical figures for light-water reactor fuel"],
  ["plant", "Steam pressure in a 1,000 MW plant's steam generator", "bar", () => nb("steamgen").ps, 67, [60, 74], "Published design figures of four-loop plants"],
  ["plant", "Efficiency of a large pressurized-water plant", "%", () => nb("steam").eta, 33, [31.5, 35], "Published net figures, 32 to 34 %"],
  ["plant", "Efficiency of coal with reheat", "%", () => nb("steam", {}, "coal").eta, 41, [39, 44], "Published figures of subcritical and early supercritical plants"],
  ["accident", "Three Mile Island: the fuel overheats after", "minutes", () => nb("plant", {}, "tmi").log.find((l) => l[2] === "Fuel too hot.")[0] / 60, 110, [60, 160], "Kemeny report, 1979: the core began to uncover within two hours"],
  ["accident", "Fukushima: share of the caesium-137 in the fuel that got out", "%", () => nb("plant", {}, "fuku").csPBq / 300 * 100, 1.9, [0.3, 8.6], "UNSCEAR 2013: 6 to 20 of 700 PBq in units 1 to 3, which is 0.9 to 2.9 %. Accepted: three times wider each way, as good as these models claim to be. The lab reads high"],
  ["accident", "Windscale 1957: dose to everybody together", "person-Sv", () => nb("people", {}, "wind").man, 2000, [1000, 3000], "Later estimates of about 2,000 person-sievert"],
  ["accident", "Fukushima unit 4: heat in the fuel pool", "MW", () => nb("pool", {}, "fuku").heat, 2.3, [1.8, 4.2], "About 2.3 MW in March 2011 (TEPCO)"],
  ["books", "Heat lost between core, steam generator, turbine and grid, worst of 11 sizes", "%", () => most((b) => b.worst) * 100, 0, [0, 0.1], "The first law"],
  ["books", "Heat in against electricity, condenser and losses, worst of 23 turbines", "%", () => Math.max(...turbines()) * 100, 0, [0, 1e-6], "The first law, added up stream by stream"],
  ["books", "Steam made against steam used, worst of 11 sizes", "%", () => most((b) => Math.abs(b.rows.find((r) => r.what === "Steam").off)) * 100, 0, [0, 1], "Worked out twice, by two benches"],
  ["xray", "Molybdenum just below its K edge (20 keV)", "cm²/g", () => mu("Mo", 19999.9), 13.08, near(13.08, 0.02), NIST("molybdenum")],
  ["xray", "Molybdenum at 20 keV, on the upper side", "cm²/g", () => mu("Mo", 20000), 80.54, near(80.54, 0.02), NIST("molybdenum")],
  ["xray", "Cerium just below its K edge (40.443 keV)", "cm²/g", () => mu("Ce", 40442.9), 5.066, near(5.066, 0.02), NIST("cerium")],
  ["xray", "Cerium just above its K edge", "cm²/g", () => mu("Ce", 40443), 26.35, near(26.35, 0.02), NIST("cerium")],
].map(([kind, what, unit, run, ref, ok, source]) => ({ kind, what, unit, run, ref, ok, source }));
export function check(c) { try { const v = c.run(); return { ...c, v, pass: v >= c.ok[0] && v <= c.ok[1] }; } catch (e) { return { ...c, v: NaN, pass: false, error: e.message }; } }
const q = (t) => `"${String(t ?? "").replace(/"/g, '""')}"`;
export const csv = (rows, version) => [["lab", "kind", "what", "unit", "value", "reference", "lowest", "highest", "inside", "source"], ...rows.map((r) => [version, KINDS[r.kind], r.what, r.unit, r.v, r.ref, r.ok[0], r.ok[1], r.pass ? "yes" : "no", r.source])].map((l) => l.map(q).join(",")).join("\n");
