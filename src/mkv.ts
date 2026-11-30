// A small Matroska writer for a live stream: one H.264 video track and one PCM audio track, written as it
// happens (no seeking, no index). It exists so that a live stream can be encoded frame by frame, with the
// encoder's own timestamps, and handed to ffmpeg on a pipe; ffmpeg repackages the picture untouched and
// turns the sound into AAC.
//
//   const mkv = new Mkv((bytes) => send(bytes), { width, height, avcC }, { rate: 48000, channels: 2 });
//   mkv.video(data, ms, key);   // one encoded frame (length-prefixed NAL units, as WebCodecs gives them)
//   mkv.audio(float32, ms);     // interleaved samples
//   mkv.end();

const enc = new TextEncoder();
const cat = (parts: Uint8Array[]) => { let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
/** An element's size, as an 8-byte number (simple, and always long enough). */
function size(n: number) { const b = new Uint8Array(8); b[0] = 0x01; let v = n; for (let i = 7; i >= 1; i--) { b[i] = v % 256; v = Math.floor(v / 256); } return b; }
const UNKNOWN = new Uint8Array([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
const id = (hex: number) => { const out: number[] = []; let v = hex; while (v > 0) { out.unshift(v & 0xff); v = Math.floor(v / 256); } return new Uint8Array(out); };
const el = (hex: number, body: Uint8Array) => cat([id(hex), size(body.length), body]);
const uint = (hex: number, n: number) => { const out: number[] = []; let v = Math.max(0, Math.floor(n)); do { out.unshift(v % 256); v = Math.floor(v / 256); } while (v > 0); return el(hex, new Uint8Array(out)); };
const str = (hex: number, s: string) => el(hex, enc.encode(s));
const f64 = (hex: number, n: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, n); return el(hex, b); };

export type MkvVideo = { width: number; height: number; avcC: Uint8Array };
export type MkvAudio = { rate: number; channels: number };

export class Mkv {
  private out: (b: Uint8Array) => void;
  private blocks: Uint8Array[] = [];
  private start = -1; private bytes = 0; private last = 0;
  /** Milliseconds a cluster may span before it is sent (smaller: smoother delivery; larger: fewer, bigger writes). */
  span = 200;
  written = 0;

  constructor(out: (b: Uint8Array) => void, v: MkvVideo, a: MkvAudio | null) {
    this.out = out;
    const head = el(0x1a45dfa3, cat([uint(0x4286, 1), uint(0x42f7, 1), uint(0x42f2, 4), uint(0x42f3, 8), str(0x4282, "matroska"), uint(0x4287, 4), uint(0x4285, 2)]));
    const info = el(0x1549a966, cat([uint(0x2ad7b1, 1000000), str(0x4d80, "kimi/game"), str(0x5741, "kimi/game")]));
    const video = el(0xae, cat([uint(0xd7, 1), uint(0x73c5, 1), uint(0x83, 1), uint(0x9c, 0), str(0x86, "V_MPEG4/ISO/AVC"), el(0x63a2, v.avcC),
      el(0xe0, cat([uint(0xb0, v.width), uint(0xba, v.height)]))]));
    const tracks = [video];
    if (a) tracks.push(el(0xae, cat([uint(0xd7, 2), uint(0x73c5, 2), uint(0x83, 2), uint(0x9c, 0), str(0x86, "A_PCM/FLOAT/IEEE"),
      el(0xe1, cat([f64(0xb5, a.rate), uint(0x9f, a.channels), uint(0x6264, 32)]))])));
    // the segment has no end: it is written until the stream stops
    this.send(cat([head, id(0x18538067), UNKNOWN, info, el(0x1654ae6b, cat(tracks))]));
  }
  private send(b: Uint8Array) { this.written += b.length; this.out(b); }
  private block(track: number, data: Uint8Array, ms: number, key: boolean) {
    ms = Math.max(this.last - 30000, Math.round(ms)); // never far behind what has been written
    if (this.start < 0) this.start = ms;
    // a block's time is a 16-bit offset from its cluster's: start a new cluster well before that runs out
    if (ms - this.start >= this.span || ms < this.start || this.bytes > 1 << 20) { this.flush(); this.start = ms; }
    const rel = ms - this.start, head = new Uint8Array([0x80 | track, (rel >> 8) & 0xff, rel & 0xff, key ? 0x80 : 0]);
    this.blocks.push(cat([id(0xa3), size(head.length + data.length), head]), data);
    this.bytes += data.length + 16; this.last = Math.max(this.last, ms);
  }
  /** One encoded picture. */
  video(data: Uint8Array, ms: number, key: boolean) { this.block(1, data, ms, key); }
  /** Interleaved 32-bit float samples. */
  audio(samples: Float32Array, ms: number) { this.block(2, new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), ms, true); }
  /** Send what has been gathered as one cluster. */
  flush() {
    if (!this.blocks.length) return;
    const body = cat([uint(0xe7, Math.max(0, this.start)), ...this.blocks]);
    this.blocks = []; this.bytes = 0;
    this.send(cat([id(0x1f43b675), size(body.length), body]));
  }
  end() { this.flush(); }
}
