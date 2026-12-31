// Kimi Lab: more ready-made circuits, given as lists of parts and what joins what. Each is drawn the first time it is opened.
import { drawCircuit } from "./draw-circuit.js";
const P = (o) => Object.entries(o).map(([id, [kind, values]]) => ({ id, kind, values })), N = (s) => s.trim().split("\n").map((l) => l.trim().split(/\s*,\s*/)), G = (label, what, at, lo, hi) => ({ label, what, at, lo, hi });
const S = (id, name, about, time, parts, nets, goals, hint, more = {}) => ({ id, name, about, spec: { name, time, from: more.from, parts: P(parts), nets: N(nets), goals, note: hint }, hint, more });
const LEDS = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`L${i}`, ["led", { colour: ["red", "amber", "green", "blue"][i % 4], vf: i % 4 === 3 ? 3 : 2 }]]));
const L = [
  S("night", "Light that comes on at dusk", "A light sensor and one transistor. Change the light and watch it switch.", 0.01, { BT1: ["dc", { v: 5, r: 0.2, imax: 1 }], R1: ["res", { r: 47000 }], LDR1: ["ldr", { lux: 1 }], Q1: ["npn"], R2: ["res", { r: 150 }], LED1: ["led", { colour: "white", vf: 3 }] }, `BT1.+, R1.1, R2.1
    R1.2, LDR1.1, Q1.B
    R2.2, LED1.A
    LED1.K, Q1.C
    LDR1.2, Q1.E, BT1.−, GND`, [G("Voltage at the transistor when dark", "avg", "Q1.C", 0, 1)], "Set the light to 300 lux, a lit room: the sensor pulls the base down and the LED goes out."),
  S("fan", "Fan that starts when it is hot", "A heat sensor, a comparator and a MOSFET: a thermostat.", 0.02, { BT1: ["dc", { v: 12, r: 0.05, imax: 5 }], R1: ["res", { r: 10000 }], TH1: ["ntc", { temp: 45 }], R2: ["res", { r: 10000 }], RV1: ["pot", { r: 10000, at: 20 }], U1: ["comp"], Q1: ["nmos", { vth: 1.8, imax: 10 }], M1: ["motor", { r: 4, l: 1e-3, emf: 7, imax: 2 }], D1: ["schottky", { imax: 2 }] }, `BT1.+, R1.1, R2.1, U1.V+, M1.+, D1.K
    R1.2, TH1.1, U1.−
    R2.2, RV1.1
    RV1.wiper, U1.+
    U1.out, Q1.G
    M1.−, D1.A, Q1.D
    TH1.2, RV1.2, U1.V−, Q1.S, BT1.−, GND`, [G("Fan is on at 45 °C", "avg", "Q1.D", 0, 0.5)], "Cool the sensor to 25 °C. The knob sets where it switches."),
  S("chaser", "Running lights", "A timer ticks and a counter moves one light along.", 2, { BT1: ["dc", { v: 9, r: 1, imax: 0.5 }], R1: ["res", { r: 10000 }], R2: ["res", { r: 68000 }], C1: ["cap", { c: 1e-6, vmax: 25 }], U1: ["t555"], U2: ["count10"], ...LEDS(4), R3: ["res", { r: 680 }] }, `BT1.+, R1.1, U1.V+, U2.V+
    R1.2, R2.1, U1.disch
    R2.2, C1.+, U1.thresh, U1.trig
    U1.out, U2.clock
    U2.0, L0.A
    U2.1, L1.A
    U2.2, L2.A
    U2.3, L3.A
    U2.4, U2.reset
    L0.K, L1.K, L2.K, L3.K, R3.1
    R3.2, C1.−, U1.ground, U2.ground, U2.stop, BT1.−, GND`, [G("Each light, times a second", "f", "U2.1", 1.5, 3.2)], "The fifth output resets the counter, so four lights take turns."),
  S("digit", "Count to nine", "Pulses in, a number on a digit out.", 1.2, { BT1: ["dc", { v: 5, r: 0.1, imax: 1 }], PG1: ["pulse", { v: 5, f: 10 }], U1: ["count4", { kind: "dec" }], U2: ["seg7"], ...Object.fromEntries([..."abcdefg"].map((c) => [`R${c}`, ["res", { r: 330 }]])), DS1: ["digit"] }, `BT1.+, U1.V+, U2.V+, U1.enable
    PG1.+, U1.clock
    U1.Q0, U2.A
    U1.Q1, U2.B
    U1.Q2, U2.C
    U1.Q3, U2.D
    ${[..."abcdefg"].map((c) => `U2.${c}, R${c}.1\nR${c}.2, DS1.${c}`).join("\n")}
    DS1.K, U1.ground, U1.reset, U2.ground, PG1.−, BT1.−, GND`, [G("Lit segment voltage", "hi", "DS1.b", 1.5, 2.3)], "Look at the counter's outputs over time: they count in twos, fours and eights."),
  S("shift", "Eight lights from three wires", "A shift register takes bits one at a time and shows them all at once.", 0.0095, { BT1: ["dc", { v: 5, r: 0.1, imax: 1 }], U1: ["word", { n: 178, f: 1000 }], U2: ["shift8"], ...Object.fromEntries([1, 4, 5, 7].flatMap((i) => [[`R${i}`, ["res", { r: 330 }]], [`L${i}`, ["led"]]])) }, `BT1.+, U1.V+, U2.V+
    U1.data, U2.data
    U1.clock, U2.clock
    U1.end, U2.latch
    ${[1, 4, 5, 7].map((i) => `U2.Q${i}, R${i}.1\nR${i}.2, L${i}.A`).join("\n")}
    L1.K, L4.K, L5.K, L7.K, U1.ground, U2.ground, BT1.−, GND`, [G("Output 7 ends high", "hi", "U2.Q7", 4, 5.1)], "178 is 10110010 in binary. Change the number and see which lights come on."),
  S("half", "Divide a clock by four", "Two flip-flops, each halving the frequency.", 0.02, { BT1: ["dc", { v: 5 }], PG1: ["pulse", { v: 5, f: 1000 }], U1: ["dff"], U2: ["dff"], R1: ["res", { r: 10000 }] }, `BT1.+, U1.V+, U2.V+
    PG1.+, U1.clock
    U1.Q̅, U1.D, U2.clock
    U2.Q̅, U2.D
    U2.Q, R1.1
    U1.reset, U2.reset, U1.ground, U2.ground, R1.2, PG1.−, BT1.−, GND`, [G("Frequency out", "f", "U2.Q", 245, 255)], "This is how a quartz watch gets one tick a second from 32,768."),
  S("add", "Add two numbers", "5 + 6 with wires: each wire is one binary digit.", 0.001, { BT1: ["dc", { v: 5 }], U1: ["adder"], ...Object.fromEntries([0, 1, 2, 3].map((i) => [`R${i}`, ["res", { r: 10000 }]])) }, `BT1.+, U1.V+, U1.A0, U1.A2, U1.B1, U1.B2
    ${[0, 1, 2, 3].map((i) => `U1.S${i}, R${i}.1`).join("\n")}
    R0.2, R1.2, R2.2, R3.2, U1.A1, U1.A3, U1.B0, U1.B3, U1.carry in, U1.ground, BT1.−, GND`, [G("Ones", "avg", "U1.S0", 4.5, 5.1), G("Twos", "avg", "U1.S1", 4.5, 5.1), G("Fours", "avg", "U1.S2", -0.1, 0.5), G("Eights", "avg", "U1.S3", 4.5, 5.1)], "1 + 2 + 8 is 11. Move a wire to plus or to ground to change the sum."),
  S("dimmer", "Mains lamp dimmer", "A triac lets through only part of each half wave.", 0.1, { SG1: ["ac", { v: 325, f: 50, r: 1, imax: 5 }], LD1: ["lamp", { r: 880, w: 100 }], R1: ["res", { r: 68000, w: 2 }], C1: ["cap", { c: 1e-7, vmax: 400, tol: 10 }], D1: ["diac"], R2: ["res", { r: 100 }], Q1: ["triac", { vmax: 600 }] }, `SG1.+, LD1.1
    LD1.2, Q1.2, R1.1
    R1.2, C1.+, D1.1
    D1.2, R2.1
    R2.2, Q1.G
    Q1.1, C1.−, SG1.−, GND`, [G("Voltage left across the triac", "rms", "Q1.2", 40, 160)], "A bigger R1 fires later and dims more. Mains can kill: only ever simulate this side.", { danger: true }),
  S("relay", "Switch a big lamp from a tiny signal", "A driver chip, a relay and the diode inside the driver.", 0.12, { BT1: ["dc", { v: 12, r: 0.05, imax: 10 }], PG1: ["pulse", { v: 5, f: 10, duty: 50 }], U1: ["uln"], K1: ["relay", { v: 12, rc: 270 }], LD1: ["lamp", { r: 6, w: 30 }] }, `BT1.+, U1.coils +, K1.coil +, K1.common
    PG1.+, U1.1
    U1.o1, K1.coil −
    K1.open, LD1.1
    LD1.2, U1.ground, PG1.−, BT1.−, GND`, [G("Lamp gets its voltage", "hi", "LD1.1", 11, 12.5)], "The contacts follow a few thousandths of a second after the signal: metal has to move."),
  S("isolate", "A signal through light", "Two circuits with no wire between them, joined by an optocoupler.", 0.01, { PG1: ["pulse", { v: 5, f: 500, r: 20, imax: 0.04 }], R1: ["res", { r: 470 }], U1: ["opto"], BT1: ["dc", { v: 12 }], R2: ["res", { r: 4700 }] }, `PG1.+, R1.1
    R1.2, U1.A
    U1.K, PG1.−, GND
    BT1.+, R2.1
    R2.2, U1.C
    U1.E, BT1.−, GND`, [G("Output swings, top to bottom", "ripple", "U1.C", 11, 12.5)], "In a real build the two grounds stay apart. That is the point of it."),
  S("adjust", "Adjustable supply", "An LM317 and a knob: any voltage from 1.25 up.", 0.01, { BT1: ["dc", { v: 15, r: 0.05, imax: 3 }], C1: ["cap", { c: 1e-7 }], U1: ["regadj", { w: 15 }], R1: ["res", { r: 240 }], RV1: ["pot", { r: 2000, at: 36, tol: 5 }], C2: ["elcap", { c: 1e-5, vmax: 25 }], LD1: ["lamp", { r: 25, w: 5 }] }, `BT1.+, C1.+, U1.in
    U1.out, R1.1, C2.+, LD1.1
    R1.2, U1.adjust, RV1.1
    RV1.wiper, RV1.2, C1.−, C2.−, LD1.2, BT1.−, GND`, [G("Output voltage", "avg", "U1.out", 4.4, 5.8)], "Output = 1.25 × (1 + R2 / R1). R2 is what is left of the knob."),
  S("charger", "12 volts to a phone's 5", "A PWM chip, a gate driver, a MOSFET and a coil: a real step-down converter.", 0.005, { BT1: ["dc", { v: 12, r: 0.03, imax: 5 }], PG1: ["pulse", { v: 12, f: 1e5, duty: 56, r: 6, imax: 2 }], Q1: ["pmos", { vth: 2, ron: 0.04, qg: 1.2e-8, vmax: 30 }], D1: ["schottky", { imax: 3 }], L1: ["ind", { l: 4.7e-5, dcr: 0.04, isat: 4 }], C1: ["elcap", { c: 2.2e-4, vmax: 16, esr: 0.03 }], LD1: ["lamp", { r: 5, w: 10 }] }, `BT1.+, Q1.S
    PG1.+, Q1.G
    Q1.D, D1.K, L1.1
    L1.2, C1.+, LD1.1
    D1.A, C1.−, LD1.2, PG1.−, BT1.−, GND`, [G("Output voltage", "avg", "C1.+", 4.75, 5.25), G("Ripple", "ripple", "C1.+", 0, 0.1)], "The gate drive is upside down: low switches a P-channel MOSFET on, so 56 % high leaves it on for 44 %.", { from: 0.75 }),
  S("powerbank", "Power bank", "One lithium cell, lifted to 5 volts for USB.", 0.004, { BT1: ["lipo", { charge: 60 }], U1: ["dcdc", { v: 5.1, vmin: 3, eff: 92, imax: 2.5 }], C1: ["elcap", { c: 1e-4, vmax: 10 }], LD1: ["lamp", { r: 3.4, w: 10 }] }, `BT1.+, U1.in
    U1.out, C1.+, LD1.1
    U1.ground, C1.−, LD1.2, BT1.−, GND`, [G("USB voltage", "avg", "U1.out", 4.75, 5.25)], "Look at the current from the cell: more than comes out, because the voltage went up."),
  S("solar", "Garden light from the sun", "A small panel fills a lithium cell through a diode.", 0.01, { PV1: ["solar", { voc: 6, isc: 0.2 }], D1: ["schottky", { imax: 1 }], BT1: ["lipo", { charge: 30, r: 0.1 }], R1: ["res", { r: 100, w: 0.5 }], LED1: ["led", { colour: "white", vf: 3, imax: 0.03 }] }, `PV1.+, D1.A
    D1.K, BT1.+, R1.1
    R1.2, LED1.A
    LED1.K, BT1.−, PV1.−, GND`, [G("Cell voltage while charging", "avg", "BT1.+", 3.65, 4.2)], "Set the sunlight to zero: the diode stops the cell from draining back into the panel."),
  S("scale", "Kitchen scale", "Four strain wires and an amplifier turn grams into volts.", 0.01, { BT1: ["dc", { v: 5 }], BR1: ["strain", { mvv: 1 }], U1: ["inamp", { gain: 400 }], R1: ["res", { r: 10000 }] }, `BT1.+, BR1.+, U1.V+
    BR1.out +, U1.+
    BR1.out −, U1.−
    U1.out, R1.1
    BR1.−, U1.ground, R1.2, BT1.−, GND`, [G("Output at full load", "avg", "U1.out", 1.9, 2.1)], "The bridge gives five thousandths of a volt. Without the amplifier nothing could read it."),
  S("reverse", "Run a motor both ways", "An H-bridge and one inverter: a signal chooses the direction.", 0.04, { BT1: ["dc", { v: 12, r: 0.05, imax: 5 }], BT2: ["dc", { v: 5 }], PG1: ["pulse", { v: 5, f: 50 }], U1: ["inv", { kind: "not" }], U2: ["hbridge"], M1: ["motor", { r: 12, l: 2e-3, emf: 0 }] }, `BT1.+, U2.V+
    BT2.+, U1.V+
    PG1.+, U2.forward, U1.A
    U1.out, U2.back
    U2.out A, M1.+
    U2.out B, M1.−
    U1.ground, U2.ground, PG1.−, BT1.−, BT2.−, GND`, [G("One side reaches the supply", "hi", "M1.+", 11, 12.6)], "Watch the current through M1: it changes sign with the direction."),
  S("speed", "Motor speed knob", "A knob sets how long the motor is on in each beat.", 0.003, { BT1: ["dc", { v: 12, r: 0.05, imax: 5 }], RV1: ["pot", { at: 40, tol: 5 }], U1: ["pwm", { f: 20000 }], R1: ["res", { r: 47 }], Q1: ["nmos", { vth: 2 }], M1: ["motor", { r: 2, l: 1e-3, emf: 5 }], D1: ["schottky", { imax: 3 }] }, `BT1.+, RV1.1, U1.V+, M1.+, D1.K
    RV1.wiper, U1.level
    U1.out, R1.1
    R1.2, Q1.G
    M1.−, D1.A, Q1.D
    Q1.S, RV1.2, U1.ground, BT1.−, GND`, [G("Average at the gate", "avg", "U1.out", 6, 8.4)], "The MOSFET is only ever fully on or off, so it stays cool at any speed."),
  S("bounce", "A button that counts once", "Real contacts chatter. A resistor, a capacitor and a Schmitt gate calm them.", 0.06, { BT1: ["dc", { v: 5 }], R1: ["res", { r: 10000 }], SW1: ["button", { at: 0.01, for: 0.02 }], SW2: ["button", { at: 0.0315, for: 0.0008 }], R3: ["res", { r: 220 }], C1: ["cap", { c: 4.7e-7 }], U1: ["inv", { kind: "schmitt" }], R2: ["res", { r: 100000 }] }, `BT1.+, R1.1, U1.V+
    R1.2, R3.1, C1.+, U1.A
    R3.2, SW1.1, SW2.1
    U1.out, R2.1
    SW1.2, SW2.2, C1.−, R2.2, U1.ground, BT1.−, GND`, [G("A clean step", "hi", "U1.out", 4.5, 5.1)], "SW2 is the bounce, a short second contact. Take the capacitor away and the output shows it."),
  S("filter", "Sharp audio filter", "An op-amp and two capacitors cut everything above 1 kHz, twice as steeply.", 0.01, { BT1: ["dc", { v: 9 }], BT2: ["dc", { v: 9 }], SG1: ["noise", { v: 1, f: 200, v2: 0.5, f2: 10000 }], R1: ["res", { r: 11000 }], R2: ["res", { r: 11000 }], C1: ["cap", { c: 2.2e-8 }], C2: ["cap", { c: 1e-8 }], U1: ["opamp", { gbw: 3e6, slew: 13 }], R3: ["res", { r: 10000 }] }, `SG1.+, R1.1
    R1.2, R2.1, C1.+
    R2.2, U1.+, C2.+
    U1.out, U1.−, C1.−, R3.1
    BT1.+, U1.V+
    BT2.−, U1.V−
    BT1.−, BT2.+, SG1.−, C2.−, R3.2, GND`, [G("Clean tone out, top to bottom", "ripple", "U1.out", 1.9, 2.15)], "The hiss at 10 kHz goes in at half a volt and comes out a hundred times smaller.", { ac: true }),
  S("wobble", "Clock from one gate", "A Schmitt gate, a resistor and a capacitor make a square wave.", 0.002, { BT1: ["dc", { v: 5 }], U1: ["inv", { kind: "schmitt" }], R1: ["res", { r: 10000 }], C1: ["cap", { c: 1e-8, tol: 5 }] }, `BT1.+, U1.V+
    U1.out, R1.1
    R1.2, C1.+, U1.A
    C1.−, U1.ground, BT1.−, GND`, [G("Frequency", "f", "U1.out", 7000, 11000)], "Double R or C and it runs at half the speed."),
  S("shunt", "Measure a current", "A resistor of a hundredth of an ohm and an amplifier.", 0.01, { BT1: ["dc", { v: 12, r: 0.02, imax: 10 }], BT2: ["dc", { v: 5 }], U1: ["isense", { rs: 0.01, gain: 50 }], LD1: ["lamp", { r: 6, w: 30 }], R1: ["res", { r: 10000 }] }, `BT1.+, U1.in
    U1.through, LD1.1
    BT2.+, U1.V+
    U1.out, R1.1
    LD1.2, R1.2, U1.ground, BT1.−, BT2.−, GND`, [G("One volt for two amps", "avg", "U1.out", 0.9, 1.1)], "2 A × 0.01 Ω × 50 = 1 V."),
  S("listen", "Hear a microphone", "A tiny electret signal, amplified for a small speaker.", 0.01, { BT1: ["dc", { v: 6, r: 0.3, imax: 1 }], R1: ["res", { r: 4700 }], MK1: ["mic", { db: 80, f: 1000 }], C1: ["cap", { c: 1e-6 }], U1: ["audio", { gain: 200 }], C2: ["elcap", { c: 2.2e-4, vmax: 16 }], LS1: ["speaker"] }, `BT1.+, R1.1, U1.V+
    R1.2, MK1.+, C1.+
    C1.−, U1.in
    U1.out, C2.+
    C2.−, LS1.+
    MK1.−, LS1.−, U1.ground, BT1.−, GND`, [G("Signal at the speaker, top to bottom", "ripple", "LS1.+", 0.2, 5)], "Raise the loudness to 100 dB and the tops flatten: that is distortion.", { ac: false }),
  S("three", "Three-phase to DC", "Six diodes in the power supply of every big motor drive.", 0.06, { G1: ["ac3", { v: 325, f: 50, r: 0.3 }], ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`D${i}`, ["diode", { imax: 10, vr: 1000 }]])), C1: ["elcap", { c: 4.7e-4, vmax: 800 }], LD1: ["lamp", { r: 100, w: 5000 }] }, `G1.A, D1.A, D4.K
    G1.B, D2.A, D5.K
    G1.C, D3.A, D6.K
    D1.K, D2.K, D3.K, C1.+, LD1.1
    D4.A, D5.A, D6.A, C1.−, LD1.2, GND`, [G("DC voltage", "avg", "C1.+", 480, 570)], "It is smoother than one phase even without the capacitor. This voltage kills: only simulate it.", { danger: true }),
  S("sample", "Digital and back", "A wave is turned into numbers and back into a voltage: steps instead of a curve.", 0.02, { BT1: ["dc", { v: 5 }], SG1: ["ac", { v: 2, f: 100, dc: 2.5 }], PG1: ["pulse", { v: 5, f: 2000 }], U1: ["adc8"], U2: ["dac8"], R1: ["res", { r: 10000 }] }, `BT1.+, U1.V+, U2.V+
    SG1.+, U1.in
    PG1.+, U1.clock
    ${[4, 5, 6, 7].map((i) => `U1.D${i}, U2.D${i}`).join("\n")}
    U2.out, R1.1
    U2.D0, U2.D1, U2.D2, U2.D3, U1.ground, U2.ground, R1.2, SG1.−, PG1.−, BT1.−, GND`, [G("Wave out, top to bottom", "ripple", "U2.out", 3.4, 4.2)], "Only the top four bits are joined, so there are sixteen steps. Slow the clock to 500 Hz and see how few points are left of the wave."),
];
export const MORE_CIRCUITS = L.map((c) => { let d = null; const get = () => d ||= Object.assign(drawCircuit(c.spec), c.more), o = { id: c.id, name: c.name, about: c.about, hint: c.hint, probes: [], drawn: true, ...c.more }; for (const k of ["parts", "wires", "goals", "set"]) Object.defineProperty(o, k, { enumerable: true, get: () => get()[k] }); return o; });
