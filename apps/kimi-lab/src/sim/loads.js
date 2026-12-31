// Kimi Lab: ready-made parts to stress-test. Metres.
import { newId } from "./designs.js";
const P = (type, name, at, p, more) => ({ id: newId(), type, name, at, rot: [0, 0, 0], p, ...more }), box = (name, at, l, w, h, round = 0, more) => P("box", name, at, { length: l, width: w, height: h, round }, more), rod = (name, at, r, l, along, more) => P("cylinder", name, at, { radius: r, length: l, along, round: 0 }, more);
const S = (o) => ({ material: "steel", hold: "left", push: "right", force: 500, dir: "down", quality: "quick", weight: 0, heat: 0, spot: {}, ...o });
const make = {
  bracket: () => [box("Wall plate", [0, 0, 0], 0.008, 0.06, 0.1), box("Shelf arm", [0.004, 0, 0.088], 0.15, 0.05, 0.012), box("Rib", [0.004, 0, 0.04], 0.07, 0.008, 0.052)],
  hook: () => [box("Shank", [0, 0, 0.05], 0.022, 0.02, 0.09), box("Curve, bottom", [0, 0, 0.03], 0.075, 0.02, 0.022, 30), box("Tip", [0.055, 0, 0.035], 0.02, 0.02, 0.035, 30)],
  beam: () => [box("Top flange", [0, 0, 0.18], 2, 0.1, 0.012), box("Web", [0, 0, 0.01], 2, 0.01, 0.175), box("Bottom flange", [0, 0, 0], 2, 0.1, 0.012)],
  crank: () => [rod("Hub", [0, 0, 0], 0.02, 0.022, "y"), box("Arm", [0, 0, -0.011], 0.17, 0.014, 0.022, 40), rod("Pedal end", [0.17, 0, 0], 0.016, 0.022, "y"), rod("Hole for the axle", [0, 0, 0], 0.009, 0.1, "y", { cut: true })],
  drone: () => [box("Middle", [-0.04, 0, 0], 0.08, 0.08, 0.006, 20), box("Arm", [0.03, 0, 0], 0.12, 0.018, 0.006), rod("Motor seat", [0.15, 0, 0.003], 0.017, 0.006, "z")],
  chair: () => [box("Seat", [0, 0, 0.42], 0.42, 0.42, 0.025, 20), box("Front leg", [0.01, 0.17, 0], 0.035, 0.035, 0.43, 0, { twin: true }), box("Back leg", [0.375, 0.17, 0], 0.035, 0.035, 0.43, 0, { twin: true }), box("Rail", [0.03, 0.17, 0.2], 0.36, 0.02, 0.035, 0, { twin: true })],
  bridge: () => [box("Block to carve", [0, 0, 0], 0.6, 0.06, 0.12)], arm: () => [box("Block to carve", [0, 0, 0], 0.16, 0.04, 0.1)],
  fork: () => [box("Handle", [0, 0, 0], 0.05, 0.008, 0.008), box("Bridge", [0.044, 0, 0], 0.01, 0.024, 0.008), box("Prong", [0.05, 0.009, 0], 0.064, 0.006, 0.008, 0, { twin: true })],
  tube: () => [rod("Post", [0, 0, 0], 0.03, 1.2, "z"), rod("Hollow inside", [0, 0, -0.1], 0.026, 1.4, "z", { cut: true })],
};
export const TESTS = [
  { id: "bracket", name: "Shelf bracket", about: "Holds a shelf to a wall. Where would it bend first?", set: S({ force: 600 }) }, { id: "hook", name: "Crane hook", about: "Half a tonne on a hook. Is mild steel enough?", set: S({ hold: "top", push: "right", force: 5000, dir: "down" }) }, { id: "beam", name: "Steel beam", about: "An I-beam across two metres with a car on its end.", set: S({ force: 12000 }) }, { id: "crank", name: "Bicycle crank", about: "A heavy rider standing on one pedal.", set: S({ material: "al6061", force: 1500 }) },
  { id: "drone", name: "Drone arm", about: "Printed in nylon. Does it ring at the motor's speed?", set: S({ material: "nylon", force: 8, dir: "up" }) }, { id: "chair", name: "Wooden chair", about: "Someone drops onto it: 250 kg for a moment.", set: S({ material: "oak", hold: "bottom", push: "top", force: 2500 }) }, { id: "arm", name: "Let it find the shape", about: "A solid block that the lab lightens for you.", set: S({ material: "al6061", force: 800, keep: 0.3 }) }, { id: "bridge", name: "Grow a bridge", about: "Hold both ends, load the middle, and carve away what does no work.", set: S({ hold: "spot", push: "top", force: 5000, keep: 0.3, spot: { hold: [[0, 0, 0, 0.045], [0.6, 0, 0, 0.045]] } }) },
  { id: "fork", name: "Tuning fork", about: "Strike it. It should sound close to the A of an orchestra, 440 Hz.", set: S({ hold: "left", force: 1 }) }, { id: "tube", name: "Sign post in a storm", about: "A hollow pole that the wind pushes at the top.", set: S({ hold: "bottom", push: "top", dir: "along", force: 400 }) },
];
export const test = (id) => { const t = TESTS.find((x) => x.id === id) || TESTS[0]; return { from: t.id, name: t.name, parts: make[t.id](), set: { road: false, speed: 0, temp: 15, quality: "quick", ...JSON.parse(JSON.stringify(t.set)) } }; };
