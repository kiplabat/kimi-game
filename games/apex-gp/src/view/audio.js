// Sound, all synthesised: the engine of the car in view (firing order tone, a turbo and electric whine,
// opening up with the throttle), the nearest other cars with distance and Doppler, wind, tyres, kerbs,
// the crowd, wheel guns, the start beeps, a fanfare, and the radio's chirp. The voices (kimi/game voice) join the
// same mix here, so that a stream carries them, and the cars are turned down a little while somebody speaks.
import { sound, stream, voice } from "kimi/game";

export class Audio {
  constructor() { this.ctx = null; this.volume = 0.8; this.cars = 0.8; this.voices = 1; this.voice = true; this.others = []; this.speaking = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = (this.ctx = new C());
    // Two paths to the loudspeaker, each with its own level (Settings: Cars, Commentators) under the overall volume.
    // The cars and the circuit go through a compressor of their own. The voices (commentary, radio, the announcer)
    // go through another: they used to share the cars', and a loud engine pushed the speech down with it, which is
    // why the commentators were faint. While somebody speaks the cars are turned down (mix), the voices are not.
    // A limiter at the end keeps the sum from clipping, and it is what a recording or a live stream hears.
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -3; this.out.knee.value = 3; this.out.ratio.value = 16; this.out.attack.value = 0.002; this.out.release.value = 0.12; this.out.connect(c.destination);
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.connect(this.out);
    this.master = c.createGain(); this.master.gain.value = this.volume * this.cars; this.master.connect(this.comp);
    stream.tap(this.out); // recordings and live streams carry the game's sound
    this.voiceComp = c.createDynamicsCompressor(); this.voiceComp.threshold.value = -20; this.voiceComp.knee.value = 8; this.voiceComp.ratio.value = 3; this.voiceComp.attack.value = 0.004; this.voiceComp.release.value = 0.2;
    this.voiceUp = c.createGain(); this.voiceUp.gain.value = 1.7; this.voiceComp.connect(this.voiceUp).connect(this.out); // (what the compressor took off the peaks is given back to the whole)
    this.voiceOut = c.createGain(); this.voiceOut.gain.value = this.volume * this.voices * 1.5; this.voiceOut.connect(this.voiceComp); this.duck = 1;
    voice.connect(c, this.voiceOut);
    const n = c.sampleRate * 2;
    this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.brown = c.createBuffer(1, n, c.sampleRate); const b = this.brown.getChannelData(0); let last = 0; for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
    const shape = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; shape[i] = Math.tanh(x * 2.4); }
    this.shape = shape;
    this.me = this.engine(1);
    this.others = [this.engine(0.6), this.engine(0.6), this.engine(0.6)];
    const loop = (buf, type, freq, q = 0.7) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(f).connect(g).connect(this.master); s.start(); return { f, g }; };
    this.wind = loop(this.noise, "bandpass", 700, 0.5); this.squeal = loop(this.noise, "bandpass", 1900, 6); this.rumble = loop(this.brown, "lowpass", 160); this.crowd = loop(this.brown, "bandpass", 900, 0.4); this.rainS = loop(this.noise, "highpass", 3500);
  }
  get ready() { return !!this.ctx && this.ctx.state === "running"; }
  /** v: the overall volume; cars: the cars and the circuit; voices: the commentators, the radio and the announcer (each 0..1). */
  setVolume(v, cars = this.cars, voices = this.voices) { this.volume = v; this.cars = cars; this.voices = voices; if (this.master) this.master.gain.value = sound.muted ? 0 : v * cars * (this.duck ?? 1); if (this.voiceOut) this.voiceOut.gain.value = sound.muted ? 0 : v * voices * 1.5; }
  /** Called every frame, on the track or in a menu: the voices keep the game's volume, and the cars make room for them. */
  mix(silent = false) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.duck = voice.speaking && voice.ready && voice.enabled && this.voices > 0 ? 0.42 : 1;
    this.voiceOut.gain.setTargetAtTime(sound.muted ? 0 : this.volume * this.voices * 1.5, t, 0.1);
    this.master.gain.setTargetAtTime(sound.muted || silent ? 0 : this.volume * this.cars * this.duck, t, this.duck < 1 ? 0.12 : 0.35);
  }

  engine(level) {
    const c = this.ctx, o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator(), mix = c.createGain(), ws = c.createWaveShaper(), lp = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
    o1.type = "sawtooth"; o2.type = "square"; o3.type = "sine"; ws.curve = this.shape; lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 1.2; g.gain.value = 0;
    const g1 = c.createGain(), g2 = c.createGain(), g3 = c.createGain(); g1.gain.value = 0.5; g2.gain.value = 0.22; g3.gain.value = 0.1;
    o1.connect(g1).connect(mix); o2.connect(g2).connect(mix); mix.connect(ws).connect(lp).connect(g); o3.connect(g3).connect(g); g.connect(pan).connect(this.master);
    o1.start(); o2.start(); o3.start();
    return { o1, o2, o3, lp, g, pan, level };
  }
  drive(e, rpm, throttle, gain, pitch = 1, pan = 0) {
    const t = this.ctx.currentTime, f = (rpm / 60) * 3 * pitch * 0.5; // six cylinders, half order for a fuller tone
    e.o1.frequency.setTargetAtTime(f, t, 0.03); e.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03); e.o3.frequency.setTargetAtTime(f * 4.02, t, 0.05);
    e.lp.frequency.setTargetAtTime(500 + 2600 * throttle + rpm * 0.12, t, 0.05);
    e.g.gain.setTargetAtTime(gain * e.level * (0.25 + 0.75 * throttle), t, 0.05);
    if (e.pan.pan) e.pan.pan.setTargetAtTime(pan, t, 0.08);
  }
  /** Each frame: the car in view, the others, the camera. */
  update(car, cars, cam, o = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.mix(o.silent);
    const lx = cam.position.x, lz = cam.position.z, on = o.onboard ? 1 : 0.75;
    if (car && !car.parked) {
      const d = Math.hypot(car.x - lx, car.z - lz), g = Math.min(1, 14 / Math.max(d, 6));
      this.drive(this.me, car.rpm, car.throttle, 0.34 * on * g + 0.06 * g);
      const v = Math.abs(car.speed);
      this.wind.g.gain.setTargetAtTime(Math.min(0.2, v * v * 0.000022) * on, t, 0.1); this.wind.f.frequency.setTargetAtTime(400 + v * 9, t, 0.1);
      this.squeal.g.gain.setTargetAtTime(Math.min(0.16, Math.max(0, car.slide - 1.2) * 0.05 + (car.lock ? 0.12 : 0)) * (car.surf <= 1 ? 1 : 0), t, 0.05);
      this.rumble.g.gain.setTargetAtTime(car.surf === 1 ? 0.5 * Math.min(1, v / 40) : car.surf >= 2 && car.surf <= 3 ? 0.35 * Math.min(1, v / 25) : 0, t, 0.03);
      this.rumble.f.frequency.setTargetAtTime(car.surf === 1 ? 60 + v * 2.2 : 140, t, 0.03);
    } else { this.drive(this.me, 4000, 0, 0); for (const k of [this.wind, this.squeal, this.rumble]) k.g.gain.setTargetAtTime(0, t, 0.1); }
    // the three nearest other cars
    const near = [];
    for (const c of cars) { if (c === car || c.parked || c.cleared || Math.abs(c.speed) < 1) continue; const d = Math.hypot(c.x - lx, c.z - lz); if (d < 260) near.push([d, c]); }
    near.sort((a, b) => a[0] - b[0]);
    const rx = Math.cos(cam.rotation.y), rz = -Math.sin(cam.rotation.y);
    this.others.forEach((e, k) => {
      const q = near[k]; if (!q) { e.g.gain.setTargetAtTime(0, t, 0.1); return; }
      const [d, c] = q, dx = (c.x - lx) / (d || 1), dz = (c.z - lz) / (d || 1);
      const vr = -(c.vx - (car ? car.vx : 0) * (o.onboard ? 1 : 0)) * dx - (c.vz - (car ? car.vz : 0) * (o.onboard ? 1 : 0)) * dz; // closing speed
      this.drive(e, c.rpm, c.throttle, 0.5 * Math.min(1, 22 / Math.max(d, 8)) ** 1.3, 343 / (343 - Math.max(-90, Math.min(90, vr))), Math.max(-1, Math.min(1, dx * rx + dz * rz)));
    });
    this.crowd.g.gain.setTargetAtTime((o.crowd ?? 0) * 0.14, t, 0.3);
    this.rainS.g.gain.setTargetAtTime((o.rain ?? 0) * 0.05, t, 0.3);
  }
  tone(freq, dur, type = "sine", vol = 0.2, when = 0, slide = 0) {
    if (!this.ready) return;
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  burst(dur, freq, vol = 0.3, when = 0) {
    if (!this.ready) return;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + when;
    s.buffer = this.noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 2; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  light() { this.tone(520, 0.16, "square", 0.08); }
  go() { this.tone(1040, 0.5, "square", 0.1); }
  gun() { for (let k = 0; k < 3; k++) this.burst(0.09, 2600 + k * 400, 0.16, k * 0.11); }
  chirp() { this.tone(1400, 0.07, "sine", 0.12); this.tone(1900, 0.07, "sine", 0.12, 0.08); }
  /** Radio: the chirp, then the words. */
  radio(m) { this.chirp(); } // (the words are spoken by the game's own voices: talk/talk.js)
  /** An original fanfare for the podium. */
  fanfare() {
    const N = { C: 261.6, D: 293.7, E: 329.6, F: 349.2, G: 392, A: 440, B: 493.9, c: 523.3, d: 587.3, e: 659.3, g: 784 };
    const tune = [["G", 0.22], ["G", 0.22], ["c", 0.44], ["G", 0.22], ["c", 0.22], ["e", 0.66], ["d", 0.22], ["c", 0.22], ["d", 0.44], ["G", 0.22], ["B", 0.22], ["d", 0.66], ["e", 0.22], ["d", 0.22], ["c", 0.3], ["e", 0.3], ["g", 1.1]];
    let t = 0;
    for (const [n, d] of tune) { this.tone(N[n], d * 0.95, "sawtooth", 0.07, t); this.tone(N[n] / 2, d * 0.95, "square", 0.04, t); this.tone(N[n] * 1.5, d * 0.95, "triangle", 0.03, t); t += d; }
  }
  stop() {}
}
