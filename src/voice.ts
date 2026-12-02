// Voices: speech made inside the game, so that it is part of the game's own sound. That matters for two
// reasons: a live stream carries it (the system's speech does not pass through the page, so viewers would
// never hear it), and it sounds the same on every computer. The speech model (a Piper voice, run with
// onnxruntime-web in a worker) is not part of the engine's file: it is a "voice pack" beside the game
// (dist/voice/, see tools/voice/README.md), and where there is none (inside KimiLM, or a page opened on
// its own) everything here still runs and every line comes out as a caption for as long as it would
// have been spoken, so a game is written once.
//
//   voice.connect(ctx, node)            where the speech goes (a node of the game's audio graph)
//   await voice.load({ base: "voice/" }) finds the pack; false when there is none
//   voice.say("Lights out!", { speaker: 12, priority: 5, channel: "tv", effect: "radio" })
//   voice.speaking                       someone is talking: lower the other sounds a little
//   voice.oncaption = (c) => …           { text, who, channel, seconds } when a line begins, null when it ends

import { phonemes, ids, sentences, type Lexicon } from "./phonemes";

declare const window: any;

export interface SayOptions {
  /** Which of the pack's speakers (0 … voice.speakers-1). */
  speaker?: number;
  /** Speed of speech: 1 is the voice's own, 1.15 a little hurried. */
  rate?: number;
  /** Pitch and pace together (0.94 … 1.06): a cheap way to make one speaker sound like another. */
  tone?: number;
  /** "radio": a team radio (narrow, a little rough). "hall": a public address with an echo. */
  effect?: "radio" | "hall";
  /** Higher is said first. A line with interrupt cuts a line of lower priority that is being said. */
  priority?: number; interrupt?: boolean;
  /** Seconds a line may wait for its turn before it is dropped as old news (default 6). */
  ttl?: number;
  /** A name for the kind of line ("tv", "radio", "screen"): voice.cancel(channel) drops those. */
  channel?: string;
  /** Who speaks, for the caption. */
  who?: string;
  gain?: number;
  onstart?: () => void;
  /** said: false when the line was dropped or cut. */
  onend?: (said: boolean) => void;
}
export interface Caption { text: string; who: string; channel: string; seconds: number }

interface Item { id: number; text: string; o: SayOptions; t: number; parts: string[]; bufs: (Float32Array | null)[]; asked: number; played: number; nodes: any[]; started: boolean; timer?: any; next: number; done: boolean }

class Voice {
  /** "off": no pack looked for or found. "loading". "ready": lines are spoken. "failed": a pack was found and would not run (voice.error). */
  state: "off" | "loading" | "ready" | "failed" = "off";
  error = "";
  /** Spoken or not (captions go on either way). */
  enabled = true;
  volume = 1;
  /** The pack's description: its speakers, sample rate, licence notes. */
  config: any = null;
  oncaption: ((c: Caption | null) => void) | null = null;
  /** Words that were in no list and had to be spelt out (for tests and for the lexicon tool). */
  readonly missing = new Set<string>();

  private lists: Lexicon[] = [];
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private worker: Worker | null = null;
  private queue: Item[] = [];
  private now: Item | null = null;
  private making: { item: Item; i: number } | null = null;
  private seq = 0;
  private cache = new Map<string, Float32Array>();
  private cached = 0;

  /** How many speakers the pack has (0 with no pack). */
  get speakers(): number { return this.config?.num_speakers ?? (this.state === "ready" ? 1 : 0); }
  get ready(): boolean { return this.state === "ready"; }
  /** A line is being said (or shown, with no pack). */
  get speaking(): boolean { return !!this.now; }
  /** Lines waiting, the one being said included. */
  get waiting(): number { return this.queue.length + (this.now ? 1 : 0); }
  /** What is being said now. */
  get current(): { text: string; channel: string; who: string; priority: number } | null {
    const n = this.now; return n ? { text: n.text, channel: n.o.channel ?? "", who: n.o.who ?? "", priority: n.o.priority ?? 0 } : null;
  }

  /** The game's own words and names, as made by tools/voice/lexicon.py. Later lists are looked in first. */
  lexicon(list: Lexicon): void { this.lists.unshift(list); }
  /** What a text becomes before the voice gets it. */
  phonemes(text: string): string { return phonemes(text, this.lists, this.missing); }

  /** Where the speech goes: a node of the game's audio graph (so that streams and recordings carry it). */
  connect(ctx: AudioContext, node: AudioNode): void { this.ctx = ctx; this.out = node; }

  /**
   * Looks for the voice pack and starts it. In a desktop app the shell hands the files over; on a web page they
   * are fetched from base. Resolves false when there is no pack (captions only), true when lines will be spoken.
   */
  async load(o: { base?: string } = {}): Promise<boolean> {
    if (this.state === "ready" || this.state === "loading") return this.state === "ready";
    const desk = typeof window !== "undefined" ? window.kimiDesktop?.voice : null;
    // (inside KimiLM an app is sealed and has no pack: nothing is asked for)
    const web = !desk && o.base && typeof location !== "undefined" && /^https?:$/.test(location.protocol) && !(typeof window !== "undefined" && window.kimi);
    if (!desk && !web) return false;
    this.state = "loading";
    try {
      const get = async (name: string): Promise<ArrayBuffer> => {
        if (desk) { const b = await desk.read(name); if (!b) throw new Error("no " + name); return b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b; }
        const r = await fetch(o.base + name); if (!r.ok) throw new Error("no " + name); return r.arrayBuffer();
      };
      let cfg: ArrayBuffer;
      try { cfg = await get("voice.json"); } catch { this.state = "off"; return false; } // no pack: not an error
      this.config = JSON.parse(new TextDecoder().decode(cfg));
      const [code, wasm, model] = await Promise.all([get("voice-worker.js"), get("ort.wasm"), get("voice.onnx")]);
      const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      const w = new Worker(url);
      await new Promise<void>((ok, no) => {
        w.onmessage = (e) => (e.data.type === "ready" ? ok() : no(new Error(e.data.error ?? "the voice did not start")));
        w.onerror = (e) => no(new Error(e.message || "the voice worker failed"));
        w.postMessage({ type: "load", wasm, model }, [wasm, model]);
      });
      w.onmessage = (e) => this.made(e.data);
      w.onerror = (e) => { this.error = e.message || "the voice worker failed"; this.state = "failed"; this.worker = null; this.flushMaking(); };
      this.worker = w; this.state = "ready"; this.pump();
      return true;
    } catch (e: any) { this.state = "failed"; this.error = String(e?.message ?? e); return false; }
  }

  /** Says a line (or shows it, with no pack). Returns its number. */
  say(text: string, o: SayOptions = {}): number {
    const parts = sentences(text);
    if (!parts.length) { o.onend?.(false); return 0; }
    const item: Item = { id: ++this.seq, text, o, t: performance.now(), parts, bufs: parts.map(() => null), asked: 0, played: 0, nodes: [], started: false, next: 0, done: false };
    const p = o.priority ?? 0;
    let i = this.queue.length; while (i > 0 && (this.queue[i - 1].o.priority ?? 0) < p) i--;
    this.queue.splice(i, 0, item);
    if (o.interrupt && this.now && (this.now.o.priority ?? 0) < p) this.end(this.now, false);
    this.pump();
    return item.id;
  }
  /** Drops the lines of a channel (all of them with none given), the one being said included. */
  cancel(channel?: string): void {
    const hit = (it: Item) => channel === undefined || it.o.channel === channel;
    for (const it of this.queue.filter(hit)) { this.queue.splice(this.queue.indexOf(it), 1); it.done = true; it.o.onend?.(false); }
    if (this.now && hit(this.now)) this.end(this.now, false);
  }
  /** Is a line of this channel waiting or being said? */
  busy(channel?: string): boolean { return (!!this.now && (channel === undefined || this.now.o.channel === channel)) || this.queue.some((q) => channel === undefined || q.o.channel === channel); }

  private get spoken(): boolean { return this.state === "ready" && this.enabled && !!this.ctx && !!this.out && !!this.worker; }
  private key(it: Item, i: number): string { return `${it.o.speaker ?? 0}|${(it.o.rate ?? 1).toFixed(2)}|${it.parts[i]}`; }

  private pump(): void {
    // old news goes
    const t = performance.now();
    for (const it of this.queue.slice()) if (!it.started && t - it.t > (it.o.ttl ?? 6) * 1000) { this.queue.splice(this.queue.indexOf(it), 1); it.done = true; it.o.onend?.(false); }
    if (this.spoken && !this.making) {
      // the next sentence to make: the line being said first, then the queue in order
      for (const it of this.now ? [this.now, ...this.queue] : this.queue) {
        while (it.asked < it.parts.length) { const c = this.cache.get(this.key(it, it.asked)); if (!c) break; it.bufs[it.asked++] = c; }
        if (it.asked < it.parts.length) {
          const i = it.asked++, cfg = this.config, inf = cfg.inference ?? {};
          this.making = { item: it, i };
          this.worker!.postMessage({ type: "say", id: it.id * 1000 + i, ids: ids(this.phonemes(it.parts[i]), cfg.phoneme_id_map), sid: Math.max(0, Math.min((cfg.num_speakers ?? 1) - 1, it.o.speaker ?? 0)), scales: [inf.noise_scale ?? 0.667, (inf.length_scale ?? 1) / (it.o.rate ?? 1), inf.noise_w ?? 0.8] });
          break;
        }
      }
    }
    if (!this.now && this.queue.length) {
      const it = this.queue[0];
      if (!this.spoken) { this.queue.shift(); this.begin(it); const s = this.seconds(it); it.timer = setTimeout(() => this.end(it, true), s * 1000); }
      else if (it.bufs[0]) { this.queue.shift(); this.begin(it); this.feed(it); }
    } else if (this.now && this.spoken) this.feed(this.now);
  }
  private seconds(it: Item): number { return Math.max(1.1, (it.text.split(/\s+/).length * 0.36 + 0.3) / (it.o.rate ?? 1)); }
  private begin(it: Item): void {
    this.now = it; it.started = true;
    it.o.onstart?.();
    this.oncaption?.({ text: it.text, who: it.o.who ?? "", channel: it.o.channel ?? "", seconds: this.seconds(it) });
  }
  private end(it: Item, said: boolean): void {
    if (it.done) return;
    it.done = true; clearTimeout(it.timer);
    for (const n of it.nodes) { try { n.onended = null; n.stop(); } catch {} }
    if (this.now === it) { this.now = null; this.oncaption?.(null); }
    const q = this.queue.indexOf(it); if (q >= 0) this.queue.splice(q, 1);
    it.o.onend?.(said);
    this.pump();
  }
  // the sentences that are ready go to the loudspeaker, one after the other
  private feed(it: Item): void {
    const ctx = this.ctx!;
    while (it.played < it.parts.length && it.bufs[it.played]) {
      const pcm = it.bufs[it.played]!, i = it.played++, rate = this.config?.audio?.sample_rate ?? 22050, tone = it.o.tone ?? 1;
      const buf = ctx.createBuffer(1, Math.max(1, pcm.length), rate); buf.getChannelData(0).set(pcm);
      const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = tone;
      const g = ctx.createGain(); g.gain.value = (it.o.gain ?? 1) * this.volume;
      this.chain(src, g, it.o.effect); g.connect(this.out!);
      const at = Math.max(ctx.currentTime + 0.03, it.next);
      src.start(at); it.next = at + pcm.length / rate / tone + 0.14; it.nodes.push(src);
      if (i === it.parts.length - 1) src.onended = () => this.end(it, true);
    }
  }
  private chain(src: AudioNode, to: AudioNode, effect?: string): void {
    const ctx = this.ctx!;
    if (effect === "radio") {
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 420; hp.Q.value = 0.8;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2900; lp.Q.value = 0.9;
      const ws = ctx.createWaveShaper(), c = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 3.2) * 0.9; } ws.curve = c;
      const up = ctx.createGain(); up.gain.value = 1.5;
      src.connect(hp); hp.connect(lp); lp.connect(up); up.connect(ws); ws.connect(to);
    } else if (effect === "hall") {
      const d = ctx.createDelay(0.5); d.delayTime.value = 0.17; const fb = ctx.createGain(); fb.gain.value = 0.33; const wet = ctx.createGain(); wet.gain.value = 0.4;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400;
      src.connect(to); src.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(to);
    } else src.connect(to);
  }
  private made(m: any): void {
    const mk = this.making; this.making = null;
    if (mk && m.type === "pcm" && m.id === mk.item.id * 1000 + mk.i) {
      const pcm: Float32Array = trim(m.pcm);
      const k = this.key(mk.item, mk.i);
      this.cache.set(k, pcm); this.cached += pcm.length;
      while (this.cached > 4_000_000) { const first = this.cache.keys().next().value as string; this.cached -= this.cache.get(first)!.length; this.cache.delete(first); }
      if (!mk.item.done) mk.item.bufs[mk.i] = pcm;
    } else if (mk && m.type === "error") { this.error = m.error; if (!mk.item.done) { if (mk.item.started) this.end(mk.item, false); else { mk.item.bufs[mk.i] = new Float32Array(1); } } }
    this.pump();
  }
  private flushMaking(): void { this.making = null; if (this.now) this.end(this.now, false); this.pump(); }
}
// the quiet at both ends of what the model returns
function trim(pcm: Float32Array): Float32Array {
  let a = 0, b = pcm.length; const lim = 0.012;
  while (a < b && Math.abs(pcm[a]) < lim) a++;
  while (b > a && Math.abs(pcm[b - 1]) < lim) b--;
  a = Math.max(0, a - 400); b = Math.min(pcm.length, b + 900);
  return level(a === 0 && b === pcm.length ? pcm : pcm.slice(a, b));
}
/**
 * Every sentence at the same loudness. The model's speakers differ a good deal (some come out at a third of the
 * level of others), which made some voices faint beside a game's other sounds. The loud parts of the sentence (the
 * speech, not the gaps in it) are brought to one level, and no sample is allowed past full scale.
 */
export function level(pcm: Float32Array, target = 0.16): Float32Array {
  let sum = 0, n = 0, peak = 0;
  for (let i = 0; i < pcm.length; i++) { const v = Math.abs(pcm[i]); if (v > peak) peak = v; if (v > 0.02) { sum += v * v; n++; } }
  if (n < 200 || peak <= 0) return pcm;
  const k = Math.min(target / Math.sqrt(sum / n), 0.97 / peak, 6);
  if (Math.abs(k - 1) < 0.05) return pcm;
  for (let i = 0; i < pcm.length; i++) pcm[i] *= k;
  return pcm;
}

export const voice = new Voice();
export type { Lexicon };
