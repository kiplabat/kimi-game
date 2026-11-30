// Recording and live streaming. A game's picture and sound become one media stream that can be
// recorded to a file, or sent live:
//   - to Twitch, YouTube, Kick, Facebook and the rest over RTMP, from the desktop apps (their shell hands
//     the encoded stream to ffmpeg, which is the one thing the computer needs to have);
//   - to any WHIP address (WebRTC ingest, RFC 9725) straight from the page, desktop or browser.
// The picture is the whole game with its HUD when the window or tab can be captured (always in the desktop
// apps, after the browser's own prompt elsewhere); otherwise the game's canvas alone.
//
//   stream.tap(myMasterGain);                    // sound the game makes outside the engine's own
//   stream.panel(g.root);                        // the ready-made panel: destinations, keys, quality, go live, record
//   await stream.goLive({ platform: "twitch", key }); … stream.stop();
//   await stream.goLive({ quality: "1080p60", destinations: [{ platform: "twitch", key }, { platform: "youtube", key: k2 }] });
//
// Several destinations at once: every one gets its own connection, so a service that refuses or drops out
// ends alone. Each is sent the chosen quality up to what that service accepts; where a service accepts
// less (Twitch: 6 Mbps at 1080p), its copy is re-encoded for it by ffmpeg and the others keep the full quality.

import { sound } from "./sound";

export type Platform = { id: string; name: string; kind: "rtmp" | "whip"; url: string; ask: "key" | "url+key" | "url"; /** The most the service accepts: video kbps and picture height. */ kbps: number; maxH: number; note: string };
/** Where a stream can go. `url` has {key} where the stream key belongs; "url+key" means the platform gives both. */
export const PLATFORMS: Platform[] = [
  { id: "twitch", name: "Twitch", kind: "rtmp", url: "rtmps://ingest.global-contribute.live-video.net:443/app/{key}", ask: "key", kbps: 6000, maxH: 1080, note: "Stream key: Creator Dashboard → Settings → Stream. Takes up to 6 Mbps at 1080p." },
  { id: "youtube", name: "YouTube Live", kind: "rtmp", url: "rtmps://a.rtmps.youtube.com:443/live2/{key}", ask: "key", kbps: 40000, maxH: 2160, note: "Stream key: YouTube Studio → Go live → Stream. Takes the highest qualities here. A new channel waits up to 24 hours before its first stream." },
  { id: "kick", name: "Kick", kind: "rtmp", url: "", ask: "url+key", kbps: 8000, maxH: 1080, note: "Stream URL and key: Dashboard → Settings → Stream URL & Key. Takes up to 8 Mbps at 1080p." },
  { id: "facebook", name: "Facebook Live", kind: "rtmp", url: "rtmps://live-api-s.facebook.com:443/rtmp/{key}", ask: "key", kbps: 9000, maxH: 1080, note: "Stream key: Live Producer → Streaming software. Takes up to 9 Mbps at 1080p." },
  { id: "tiktok", name: "TikTok LIVE", kind: "rtmp", url: "", ask: "url+key", kbps: 6000, maxH: 1080, note: "Server URL and key: TikTok LIVE Producer (for accounts that have been given a stream key)." },
  { id: "restream", name: "Restream (relays to many)", kind: "rtmp", url: "rtmp://live.restream.io/live/{key}", ask: "key", kbps: 15000, maxH: 2160, note: "One upload, passed on to Twitch, YouTube, Kick and others from your Restream account: the choice when the internet connection cannot carry several streams." },
  { id: "rtmp", name: "Another service (RTMP)", kind: "rtmp", url: "", ask: "url+key", kbps: 51000, maxH: 2160, note: "Any service that gives a server address (rtmp:// or rtmps://) and a stream key: Trovo, Rumble, DLive, your own server." },
  { id: "whip", name: "WHIP address (WebRTC)", kind: "whip", url: "", ask: "url+key", kbps: 8000, maxH: 2160, note: "Cloudflare Stream, Mux, Amazon IVS, Restream's WHIP input, MediaMTX. The key is the bearer token, if the address needs one." },
];
/** The picture sizes, frame rates and bitrates on offer. 1080p60 at 6 Mbps is what every service accepts as it is. */
export const QUALITIES = [
  { id: "720p30", name: "720p · 30 fps · 3 Mbps (slow connections)", w: 1280, h: 720, fps: 30, kbps: 3000 },
  { id: "720p60", name: "720p · 60 fps · 4.5 Mbps", w: 1280, h: 720, fps: 60, kbps: 4500 },
  { id: "1080p30", name: "1080p · 30 fps · 4.5 Mbps", w: 1920, h: 1080, fps: 30, kbps: 4500 },
  { id: "1080p60", name: "1080p · 60 fps · 6 Mbps (accepted everywhere)", w: 1920, h: 1080, fps: 60, kbps: 6000 },
  { id: "1080p60hq", name: "1080p · 60 fps · 9 Mbps (high)", w: 1920, h: 1080, fps: 60, kbps: 9000 },
  { id: "1080p60max", name: "1080p · 60 fps · 12 Mbps (very high)", w: 1920, h: 1080, fps: 60, kbps: 12000 },
  { id: "1440p60", name: "1440p · 60 fps · 18 Mbps", w: 2560, h: 1440, fps: 60, kbps: 18000 },
  { id: "1440p60max", name: "1440p · 60 fps · 24 Mbps (the most)", w: 2560, h: 1440, fps: 60, kbps: 24000 },
];
const DEFAULT_QUALITY = "1080p60";
export type Destination = { platform: string; key?: string; url?: string };
/** One destination of a live stream, as it stands. */
export type Output = { id: string; name: string; state: "connecting" | "live" | "failed" | "ended"; kbps: number; error: string; reencoded: boolean };
type LiveOpts = { platform?: string; key?: string; url?: string; destinations?: Destination[]; quality?: string; hud?: boolean; mic?: boolean };
type Status = { live: boolean; recording: boolean; starting: boolean; platform: string; seconds: number; kbps: number; error: string; note: string; outputs: Output[] };
type Plan = { id: string; p: Platform; to: string; token: string; kbps: number; scaleH: number };
type Whip = { pc: RTCPeerConnection; url: string; auth: string; bytes: number };

const G: any = globalThis;
const desk = () => G.kimiDesktop ?? null;
const taps = new Set<AudioNode>();
const listeners = new Set<(s: Status) => void>();
const st = {
  status: { live: false, recording: false, starting: false, platform: "", seconds: 0, kbps: 0, error: "", note: "", outputs: [] } as Status,
  media: null as MediaStream | null, cleanup: [] as (() => void)[], rec: null as MediaRecorder | null, chunks: [] as Blob[],
  liveRec: null as MediaRecorder | null, whips: new Map<string, Whip>(), sent: new Map<string, number>(), hooked: false, t0: 0, tick: 0 as any, canvas: null as HTMLCanvasElement | null,
};
function emit(patch: Partial<Status> = {}) { Object.assign(st.status, patch); const s = snapshot(); for (const f of listeners) { try { f(s); } catch {} } }
const snapshot = (): Status => ({ ...st.status, outputs: st.status.outputs.map((o) => ({ ...o })) });
/** Change one destination's line and tell the listeners. */
function output(id: string, patch: Partial<Output>) { const o = st.status.outputs.find((x) => x.id === id); if (o) Object.assign(o, patch); emit(); }
const liveCount = () => st.status.outputs.filter((o) => o.state === "live").length;
const pickMime = (list: string[]) => list.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "";

/** The game's picture and sound as one MediaStream (shared by recording and going live). */
async function capture(o: { hud?: boolean; mic?: boolean; fps?: number; w?: number; h?: number } = {}): Promise<MediaStream> {
  if (st.media) return st.media;
  const fps = o.fps ?? 30, out = new MediaStream(), md: any = navigator.mediaDevices;
  let video: MediaStreamTrack | null = null;
  if (o.hud !== false && md?.getDisplayMedia && (desk() || G.isSecureContext)) {
    try {
      // the desktop apps hand over their own window without asking; a browser shows its prompt (this tab is offered first)
      const ds: MediaStream = await md.getDisplayMedia({ video: { frameRate: fps, width: { max: o.w ?? 1920 }, height: { max: o.h ?? 1080 } }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include" });
      video = ds.getVideoTracks()[0] ?? null;
      try { if (video) (video as any).contentHint = "motion"; } catch {} // a game: keep the frame rate when the encoder is pressed
    } catch { video = null; }
  }
  if (!video) {
    const canvas: any = st.canvas ?? [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!canvas?.captureStream) throw new Error("This browser cannot capture the game's picture.");
    video = canvas.captureStream(fps).getVideoTracks()[0];
    if (o.hud !== false) emit({ note: "Showing the game's picture without its on-screen panels (the window could not be captured)." });
  }
  out.addTrack(video!);
  st.cleanup.push(() => video!.stop());
  // sound: everything tapped, mixed into one track (a silent source keeps the track alive when nothing plays)
  const AC = G.AudioContext || G.webkitAudioContext;
  if (AC) {
    const mix: AudioContext = new AC(), dest = mix.createMediaStreamDestination();
    const quiet = mix.createGain(); quiet.gain.value = 0; const osc = mix.createOscillator(); osc.connect(quiet).connect(dest); osc.start();
    const nodes = new Set(taps); const own = sound.output(); if (own) nodes.add(own);
    for (const node of nodes) {
      try {
        const ctx = node.context as AudioContext, d = ctx.createMediaStreamDestination();
        node.connect(d); mix.createMediaStreamSource(d.stream).connect(dest);
        st.cleanup.push(() => { try { node.disconnect(d); } catch {} });
      } catch {}
    }
    if (o.mic && md?.getUserMedia) {
      try { const mic: MediaStream = await md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); mix.createMediaStreamSource(mic).connect(dest); st.cleanup.push(() => mic.getTracks().forEach((t) => t.stop())); }
      catch { emit({ note: "The microphone could not be opened; streaming the game's sound only." }); }
    }
    out.addTrack(dest.stream.getAudioTracks()[0]);
    st.cleanup.push(() => { mix.close().catch(() => {}); });
  }
  st.media = out;
  return out;
}
function release() {
  if (st.status.live || st.status.recording || st.status.starting) return;
  for (const f of st.cleanup.splice(0)) { try { f(); } catch {} }
  st.media = null; clearInterval(st.tick);
}
function clock() {
  clearInterval(st.tick);
  st.tick = setInterval(async () => {
    if (!st.status.live && !st.status.recording) return;
    const now = new Map<string, number>();
    for (const [id, w] of st.whips) { try { const stats = await w.pc.getStats(); let b = 0; stats.forEach((r: any) => { if (r.type === "outbound-rtp") b += r.bytesSent ?? 0; }); now.set(id, b); } catch {} }
    if (st.liveRec) { try { const outs = (await desk()?.stream.state())?.outputs ?? {}; for (const id of Object.keys(outs)) now.set(id, outs[id].sent ?? 0); } catch {} }
    let total = 0;
    for (const o of st.status.outputs) {
      if (o.state !== "live" || !now.has(o.id)) { if (o.state !== "live") o.kbps = 0; continue; }
      const b = now.get(o.id)!, was = st.sent.get(o.id) ?? b; st.sent.set(o.id, b);
      o.kbps = Math.max(0, Math.round(((b - was) * 8) / 2000)); total += o.kbps;
    }
    emit({ seconds: Math.round((performance.now() - st.t0) / 1000), kbps: st.status.live ? total : 0 });
  }, 2000);
}

/** Fills {key} into a platform's address (or joins a pasted server address and key). */
export function target(p: Platform, key = "", url = ""): string {
  if (p.kind === "whip") return url.trim();
  const k = key.trim();
  if (p.url) return p.url.replace("{key}", k);
  const u = url.trim().replace(/\/+$/, "");
  return k ? `${u}/${k}` : u;
}

export const stream = {
  PLATFORMS, QUALITIES, target, advise,
  /** Include a sound source of your own (the last node before the speakers) in recordings and streams. */
  tap(node: AudioNode) { taps.add(node); return node; },
  /** Use this canvas when the window cannot be captured (default: the largest canvas on the page). */
  set canvas(c: HTMLCanvasElement | null) { st.canvas = c; },
  get status(): Status { return snapshot(); },
  onStatus(fn: (s: Status) => void) { listeners.add(fn); return () => listeners.delete(fn); },
  /** What this build can do: record, send to a WHIP address, send over RTMP (desktop app with ffmpeg). */
  async can() {
    const d = desk(); let ffmpeg: string | null = null;
    try { ffmpeg = d?.stream ? await d.stream.probe() : null; } catch {}
    // inside KimiLM a game runs in a sealed frame: no network, no downloads and no window capture of its own
    const sealed = !!G.kimi && !d?.stream;
    return { record: typeof MediaRecorder !== "undefined", whip: typeof RTCPeerConnection !== "undefined" && !sealed, desktop: !!d?.stream, rtmp: !!ffmpeg, ffmpeg, download: !sealed, sealed };
  },
  /** Start recording to a file (WebM or MP4, whichever the browser writes). */
  async record(o: { hud?: boolean; mic?: boolean; quality?: string } = {}) {
    if (st.status.recording) return;
    const q = QUALITIES.find((x) => x.id === o.quality) ?? QUALITIES.find((x) => x.id === DEFAULT_QUALITY)!;
    try {
      const media = await capture({ hud: o.hud, mic: o.mic, fps: q.fps, w: q.w, h: q.h });
      const mime = pickMime(["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/webm;codecs=h264,opus", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]);
      st.chunks = [];
      st.rec = new MediaRecorder(media, { mimeType: mime || undefined, videoBitsPerSecond: q.kbps * 2000, audioBitsPerSecond: 160000 });
      st.rec.ondataavailable = (e) => { if (e.data.size) st.chunks.push(e.data); };
      st.rec.start(1000);
      if (!st.status.live) { st.t0 = performance.now(); clock(); }
      emit({ recording: true, error: "" });
    } catch (e: any) { emit({ error: e?.message ?? "Recording could not start." }); release(); }
  },
  /** Stop recording; the file is saved (or returned when save is false). */
  stopRecording(save = true): Promise<Blob | null> {
    return new Promise((done) => {
      const rec = st.rec; if (!rec) return done(null);
      rec.onstop = () => {
        const blob = new Blob(st.chunks, { type: rec.mimeType || "video/webm" });
        st.rec = null; st.chunks = []; emit({ recording: false }); release();
        if (save) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${(document.title || "game").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.${blob.type.includes("mp4") ? "mp4" : "webm"}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
        done(blob);
      };
      rec.stop();
    });
  },
  /**
   * Go live, to one destination ({ platform, key, url }) or to several at once ({ destinations: [...] }).
   * The stream is live when at least one destination has accepted it; the others are listed in status.outputs
   * with what went wrong.
   */
  async goLive(o: LiveOpts) {
    if (st.status.live || st.status.starting) return;
    const q = QUALITIES.find((x) => x.id === o.quality) ?? QUALITIES.find((x) => x.id === DEFAULT_QUALITY)!;
    const wanted: Destination[] = o.destinations?.length ? o.destinations : o.platform ? [{ platform: o.platform, key: o.key, url: o.url }] : [];
    if (!wanted.length) return emit({ error: "Choose at least one destination." });
    const plan: Plan[] = [], many = wanted.length > 1;
    for (const d of wanted) {
      const p = PLATFORMS.find((x) => x.id === d.platform), say = (m: string) => emit({ error: many && p ? `${p.name}: ${m}` : m });
      if (!p) return emit({ error: "Unknown destination." });
      if (plan.some((x) => x.id === p.id)) return say("chosen twice.");
      const to = target(p, d.key, d.url);
      if (!to || (p.ask !== "url" && p.kind === "rtmp" && !d.key?.trim())) return say(p.ask === "key" ? "Paste your stream key first." : "Paste the server address and the stream key first.");
      if (p.kind === "rtmp" && !/^rtmps?:\/\//.test(to)) return say("The server address should start with rtmp:// or rtmps://");
      if (p.kind === "whip" && !/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(to)) return say("A WHIP address starts with https://");
      plan.push({ id: p.id, p, to, token: d.key?.trim() ?? "", kbps: Math.min(q.kbps, p.kbps), scaleH: 0 });
    }
    // the picture is captured at the largest size any destination takes; a destination that takes less gets it scaled down
    const capH = Math.min(q.h, Math.max(...plan.map((x) => x.p.maxH))), capW = Math.round((q.w * capH) / q.h), topR = Math.max(0, ...plan.filter((x) => x.p.kind === "rtmp").map((x) => x.kbps));
    for (const x of plan) x.scaleH = x.p.kind === "rtmp" && capH > x.p.maxH ? x.p.maxH : 0;
    st.sent.clear();
    emit({ starting: true, error: "", note: "", platform: plan.map((x) => x.p.name).join(" + "), kbps: 0,
      outputs: plan.map((x) => ({ id: x.id, name: x.p.name, state: "connecting" as const, kbps: 0, error: "", reencoded: x.p.kind === "rtmp" && (x.kbps < topR || !!x.scaleH) })) });
    try {
      const media = await capture({ hud: o.hud, mic: o.mic, fps: q.fps, w: capW, h: capH });
      const rt = plan.filter((x) => x.p.kind === "rtmp"), wh = plan.filter((x) => x.p.kind === "whip");
      // every destination connects on its own; one that fails is marked and the rest go on
      await Promise.all([
        rt.length ? rtmp(media, rt, q).catch((e) => { for (const x of rt) if (st.status.outputs.find((y) => y.id === x.id)?.state === "connecting") output(x.id, { state: "failed", error: e?.message ?? "The stream could not start." }); }) : null,
        ...wh.map((x) => whip(media, x).then(() => output(x.id, { state: "live" }), (e) => { dropWhip(x.id); output(x.id, { state: "failed", error: e?.message ?? "The stream could not start." }); })),
      ]);
      if (!liveCount()) throw new Error(many ? "None of the destinations accepted the stream. " + st.status.outputs.map((x) => `${x.name}: ${x.error}`).join(" ") : st.status.outputs[0]?.error || "The stream could not start.");
      const failed = st.status.outputs.filter((x) => x.state === "failed");
      st.t0 = performance.now(); clock();
      emit({ live: true, starting: false, seconds: 0, platform: st.status.outputs.filter((x) => x.state === "live").map((x) => x.name).join(" + "), note: failed.map((x) => `${x.name}: ${x.error}`).join(" ") });
    } catch (e: any) {
      const outs = st.status.outputs;
      await stream.stop(true);
      emit({ starting: false, live: false, error: e?.message ?? "The stream could not start.", outputs: outs });
    }
  },
  /** End the live stream (every destination). */
  async stop(quiet = false) {
    if (st.liveRec) { try { st.liveRec.stop(); } catch {} st.liveRec = null; try { await desk()?.stream.stop(); } catch {} }
    for (const id of [...st.whips.keys()]) await dropWhip(id, true);
    for (const o of st.status.outputs) if (o.state === "live" || o.state === "connecting") { o.state = "ended"; o.kbps = 0; }
    emit(quiet ? { live: false, starting: false } : { live: false, starting: false, kbps: 0, outputs: [] });
    release();
  },
  panel, badge,
};

/** A destination ended while live: mark it, and end the stream when it was the last one. */
function lost(id: string, error: string) {
  const o = st.status.outputs.find((x) => x.id === id);
  if (!o || o.state !== "live") return;
  output(id, { state: "failed", error: error || "The stream to this service ended.", kbps: 0 });
  if (!st.status.live) return;
  if (!liveCount()) { const outs = st.status.outputs; stream.stop(true).then(() => emit({ error: outs.length > 1 ? "Every destination has ended." : o.error, outputs: outs })); }
  else emit({ platform: st.status.outputs.filter((x) => x.state === "live").map((x) => x.name).join(" + "), note: `${o.name} ended: ${o.error}` });
}

// RTMP: the browser encodes once (H.264 where it can, so ffmpeg only repackages the picture) and the shell pipes
// that to one ffmpeg per destination; a destination that accepts less than the chosen quality gets a re-encode
async function rtmp(media: MediaStream, plan: Plan[], q: { kbps: number; fps: number }) {
  const d = desk();
  if (!d?.stream) throw new Error("Streaming to this service needs the desktop app (or use OBS with this window). A WHIP address works from here.");
  const ff = await d.stream.probe();
  if (!ff) throw new Error("ffmpeg was not found on this computer. Install it (Windows: winget install ffmpeg · Fedora: sudo dnf install ffmpeg-free · Ubuntu: sudo apt install ffmpeg), then try again.");
  const mime = pickMime(["video/webm;codecs=h264,opus", "video/x-matroska;codecs=avc1,opus", "video/webm;codecs=vp8,opus"]);
  if (!mime) throw new Error("This build cannot encode video for streaming.");
  const h264 = /h264|avc1/.test(mime), top = Math.max(...plan.map((x) => x.kbps));
  const res = await d.stream.start({ fps: q.fps, outputs: plan.map((x) => ({ id: x.id, url: x.to, kbps: x.kbps, scaleH: x.scaleH, copy: h264 && x.kbps >= top && !x.scaleH })) });
  for (const [id, error] of Object.entries(res?.errors ?? {})) output(id, { state: "failed", error: String(error) });
  if (!res?.ok) throw new Error(res?.error || "The stream could not start.");
  const rec = new MediaRecorder(media, { mimeType: mime, videoBitsPerSecond: top * 1000, audioBitsPerSecond: 160000, videoKeyFrameIntervalDuration: 2000, videoBitrateMode: "constant" } as any);
  rec.ondataavailable = async (e) => { if (!e.data.size) return; try { d.stream.write(await e.data.arrayBuffer()); } catch {} };
  if (!st.hooked) { st.hooked = true; d.stream.onStatus((s: any) => { for (const id of Object.keys(s?.outputs ?? {})) if (s.outputs[id].ended) lost(id, s.outputs[id].error); }); }
  rec.start(250);
  st.liveRec = rec;
  // a destination is live once its ffmpeg reports bytes sent; a wrong key or address shows up as an early exit instead
  const waiting = new Set(plan.map((x) => x.id).filter((id) => st.status.outputs.find((o) => o.id === id)?.state === "connecting"));
  for (let k = 0; k < 40 && waiting.size; k++) {
    await new Promise((r) => setTimeout(r, 500));
    const outs = (await d.stream.state())?.outputs ?? {};
    for (const id of [...waiting]) {
      const o = outs[id];
      if (o?.ended) { waiting.delete(id); output(id, { state: "failed", error: o.error || "The service refused the stream. Check the address and the stream key." }); }
      else if (o?.sent > 0) { waiting.delete(id); st.sent.set(id, o.sent); output(id, { state: "live" }); }
    }
  }
  for (const id of waiting) output(id, { state: "failed", error: "The service did not accept the stream in time." });
  if (!plan.some((x) => st.status.outputs.find((o) => o.id === x.id)?.state === "live")) { try { rec.stop(); } catch {} st.liveRec = null; try { await d.stream.stop(); } catch {} }
}

async function dropWhip(id: string, tell = false) {
  const w = st.whips.get(id); if (!w) return;
  st.whips.delete(id);
  if (tell && w.url) { try { await fetch(w.url, { method: "DELETE", headers: w.auth ? { Authorization: w.auth } : {} }); } catch {} }
  try { w.pc.close(); } catch {}
}
// WHIP: one HTTP POST with an SDP offer; the answer completes a WebRTC connection that carries the stream
async function whip(media: MediaStream, plan: Plan) {
  const d = desk(), url = plan.to, id = plan.id;
  if (d?.net) await d.net.allow(new URL(url).origin);
  const pc = new RTCPeerConnection({ bundlePolicy: "max-bundle" }), w: Whip = { pc, url: "", auth: plan.token ? "Bearer " + plan.token : "", bytes: 0 };
  st.whips.set(id, w);
  for (const track of media.getTracks()) {
    const tr = pc.addTransceiver(track, { direction: "sendonly", streams: [media] });
    if (track.kind === "video") {
      try { // H.264 first: it is what the services pass on without re-encoding
        const caps = RTCRtpSender.getCapabilities("video")?.codecs ?? [];
        const h264 = caps.filter((c) => /h264/i.test(c.mimeType)), rest = caps.filter((c) => !/h264/i.test(c.mimeType));
        if (h264.length) tr.setCodecPreferences([...h264, ...rest]);
      } catch {}
    }
  }
  await pc.setLocalDescription(await pc.createOffer());
  await new Promise<void>((done) => { if (pc.iceGatheringState === "complete") return done(); const t = setTimeout(done, 2500); pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); done(); } }); });
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/sdp", ...(w.auth ? { Authorization: w.auth } : {}) }, body: pc.localDescription!.sdp });
  if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? "The address refused the token." : `The address answered ${res.status}.`);
  const loc = res.headers.get("Location"); w.url = loc ? new URL(loc, url).href : "";
  await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });
  for (const s of pc.getSenders()) if (s.track?.kind === "video") { try { const prm = s.getParameters(); if (!prm.encodings?.length) prm.encodings = [{}]; prm.encodings[0].maxBitrate = plan.kbps * 1000; (prm as any).degradationPreference = "maintain-framerate"; await s.setParameters(prm); } catch {} }
  await new Promise<void>((done, fail) => {
    const t = setTimeout(() => fail(new Error("No connection to the address (a firewall may be blocking WebRTC).")), 12000);
    const check = () => { if (pc.connectionState === "connected") { clearTimeout(t); done(); } else if (pc.connectionState === "failed") { clearTimeout(t); fail(new Error("The connection failed.")); } };
    pc.addEventListener("connectionstatechange", check); check();
  });
  pc.addEventListener("connectionstatechange", () => { if ((pc.connectionState === "failed" || pc.connectionState === "closed") && st.whips.get(id) === w) { dropWhip(id); lost(id, "The connection to the address was lost."); } });
}

// ------------------------------------------------------------------------------------------ the panel
const CSS = `
.ks{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(5,7,12,.6);font:500 14px/1.45 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;color:#eef1f6;user-select:none}
.ks-box{box-sizing:border-box;width:min(620px,94%);max-height:94%;overflow:auto;background:rgba(12,14,22,.97);border-radius:10px;padding:22px 24px;display:flex;flex-direction:column;gap:10px}
.ks h2{margin:0;font:800 20px/1.2 inherit}.ks p{margin:0;opacity:.72;font-size:12.5px}
.ks label{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.05);border-radius:6px;padding:6px 8px 6px 12px}
.ks label span{flex:1;opacity:.85}.ks select,.ks input[type=text],.ks input[type=password]{font:600 14px/1 inherit;color:#fff;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);border-radius:5px;padding:8px 9px;width:270px;max-width:60%}
.ks select option{color:#111}.ks .row{display:flex;gap:8px}.ks button{flex:1;font:700 14px/1 inherit;color:#eef1f6;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);border-radius:6px;padding:11px 12px;cursor:pointer}
.ks button:hover{background:rgba(255,255,255,.2)}.ks button.live{background:#e0261c;border-color:#ff5a4f}.ks button:disabled{opacity:.45;cursor:default}
.ks .err{color:#ff8a80;font-size:13px;min-height:18px}.ks .ok{color:#7ee2a0}.ks .warn{color:#ffd27a}
.ks *{box-sizing:border-box}.ks-dests{display:grid;grid-template-columns:1fr 1fr;gap:6px}.ks-d{background:rgba(255,255,255,.05);border-radius:6px;padding:2px 4px}.ks-d.on{grid-column:1/-1;background:rgba(255,255,255,.09)}
.ks label.ks-pick{background:none;padding:6px 8px;cursor:pointer}.ks-pick input{width:16px;height:16px;accent-color:#e0261c}.ks-pick b{font-weight:700}.ks-pick em{flex:1;text-align:right;font-style:normal;font-size:12px;opacity:.8}.ks-pick em.good{color:#7ee2a0}.ks-pick em.bad{color:#ff8a80}
.ks-f{display:none;flex-wrap:wrap;gap:6px;padding:0 8px 8px}.ks-d.on .ks-f{display:flex}.ks-f input[type=text],.ks-f input[type=password]{flex:1 1 200px;width:auto;max-width:none}.ks-f small{flex:1 1 100%;opacity:.65;font-size:12px}
.ks-badge{position:absolute;right:12px;top:12px;z-index:55;padding:4px 10px;border-radius:5px;background:rgba(10,12,18,.8);color:#fff;font:700 12px/1.4 "Segoe UI",system-ui,sans-serif;display:none;cursor:pointer}
.ks-badge i{display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff3b30;margin-right:6px;animation:ksb 1.2s infinite}@keyframes ksb{50%{opacity:.25}}
`;
function css() { if (!document.getElementById("ks-css")) { const s = document.createElement("style"); s.id = "ks-css"; s.textContent = CSS; document.head.appendChild(s); } }
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** A small "LIVE 12:34" / "REC" marker in the corner of root while streaming or recording. */
function badge(root: HTMLElement) {
  css();
  const b = document.createElement("div"); b.className = "ks-badge"; root.appendChild(b);
  b.title = "Stream and record"; b.addEventListener("click", (e) => { e.stopPropagation(); if (!root.querySelector(".ks")) panel(root); });
  stream.onStatus((s) => {
    b.style.display = s.live || s.recording ? "block" : "none";
    b.innerHTML = `<i></i>${[s.live ? `LIVE ${mmss(s.seconds)} · ${s.platform}${s.kbps ? ` · ${(s.kbps / 1000).toFixed(1)} Mbps` : ""}` : "", s.recording ? "REC" : ""].filter(Boolean).join(" · ")}`;
  });
  return b;
}
/** What a choice of destinations and quality means: the upload it needs, and what the player should know. */
export function advise(ids: string[], quality: string): { upload: number; notes: string[] } {
  const q = QUALITIES.find((x) => x.id === quality) ?? QUALITIES.find((x) => x.id === DEFAULT_QUALITY)!;
  const ps = ids.map((id) => PLATFORMS.find((p) => p.id === id)!).filter(Boolean), notes: string[] = [];
  const upload = ps.reduce((a, p) => a + Math.min(q.kbps, p.kbps) + 160, 0);
  const capH = Math.min(q.h, Math.max(0, ...ps.map((p) => p.maxH))), top = Math.max(0, ...ps.filter((p) => p.kind === "rtmp").map((p) => Math.min(q.kbps, p.kbps)));
  const less = ps.filter((p) => p.kind === "rtmp" && (Math.min(q.kbps, p.kbps) < top || capH > p.maxH));
  if (less.length) notes.push(`${less.map((p) => p.name).join(" and ")} ${less.length > 1 ? "take" : "takes"} less than this quality: ${less.length > 1 ? "their copies are" : "its copy is"} re-encoded on this computer (more work for the processor), the others get the full quality.`);
  if (ps.length > 1 && ps.some((p) => p.id === "twitch") && less.some((p) => p.id === "twitch")) notes.push("Twitch asks that its stream is not of lower quality than the same stream elsewhere: 1080p · 60 fps · 6 Mbps sends one picture to all.");
  if (ps.length > 1) notes.push(`Each destination is its own upload: about ${(upload / 1000).toFixed(1)} Mbps in all. On a slower connection, pick a lower quality or send one stream through Restream.`);
  return { upload, notes };
}

/** The streaming panel over root. Returns a function that closes it. */
function panel(root: HTMLElement, o: { onClose?: () => void } = {}) {
  css();
  const el = document.createElement("div"); el.className = "ks";
  const saved: any = (() => { try { return JSON.parse(localStorage.getItem("kimi-game:stream") ?? "{}"); } catch { return {}; } })();
  const on = new Set<string>(Array.isArray(saved.on) ? saved.on : saved.platform ? [saved.platform] : []);
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  el.innerHTML = `<div class="ks-box"><h2>Stream and record</h2>
    <p>Go live from here, on one service or several at once, or record a clip to upload. With OBS or Streamlabs instead: add this game as a Window Capture; nothing else is needed. All of the game's music and sound is original, so there is nothing to mute for copyright.</p>
    <div class="ks-dests">${PLATFORMS.map((p) => `<div class="ks-d" data-d="${p.id}"><label class="ks-pick"><input type="checkbox" data-on="${p.id}"><b>${esc(p.name)}</b><em data-state="${p.id}"></em></label>
      <div class="ks-f">${p.ask === "key" ? "" : `<input type="text" data-url="${p.id}" spellcheck="false" autocomplete="off" placeholder="${p.kind === "whip" ? "Address (https://…)" : "Server address (rtmp:// or rtmps://…)"}">`}<input type="password" data-key="${p.id}" spellcheck="false" autocomplete="off" placeholder="${p.kind === "whip" ? "Token (if the address needs one)" : "Stream key"}"><small>${esc(p.note)}</small></div></div>`).join("")}</div>
    <label><span>Quality</span><select data-k="quality">${QUALITIES.map((q) => `<option value="${q.id}">${esc(q.name)}</option>`).join("")}</select></label>
    <label><span>Show the game's on-screen panels</span><select data-k="hud"><option value="1">Yes</option><option value="0">No, the picture only</option></select></label>
    <label><span>Microphone</span><select data-k="mic"><option value="0">Off</option><option value="1">On</option></select></label>
    <p data-k="note"></p><div class="err" data-k="msg"></div>
    <div class="row"><button class="live" data-k="live">Go live</button><button data-k="rec">Record</button><button data-k="close">Close</button></div></div>`;
  const $ = (k: string) => el.querySelector(`[data-k="${k}"]`) as any, at = (attr: string, id: string) => el.querySelector(`[data-${attr}="${id}"]`) as any;
  for (const ev of ["keydown", "keyup", "keypress", "mousedown", "click", "pointerdown", "wheel"]) el.addEventListener(ev, (e) => e.stopPropagation());
  $("quality").value = QUALITIES.some((q) => q.id === saved.quality) ? saved.quality : DEFAULT_QUALITY; $("hud").value = saved.hud ?? "1"; $("mic").value = saved.mic ?? "0";
  let caps: any = { record: true, whip: true, rtmp: false, desktop: false, download: true, sealed: false };
  const chosen = () => PLATFORMS.filter((p) => at("on", p.id).checked);
  const paint = (s: Status = stream.status) => {
    const busy = s.live || s.starting, ps = chosen();
    for (const p of PLATFORMS) {
      const box = at("on", p.id), row = at("d", p.id), out = s.outputs.find((x) => x.id === p.id), em = at("state", p.id);
      box.disabled = busy; row.classList.toggle("on", box.checked);
      em.textContent = !out ? "" : out.state === "live" ? `live${out.kbps ? ` · ${(out.kbps / 1000).toFixed(1)} Mbps` : ""}` : out.state === "connecting" ? "connecting…" : out.state === "failed" ? out.error : "ended";
      em.className = out?.state === "failed" ? "bad" : out?.state === "live" ? "good" : "";
    }
    const notes = advise(ps.map((p) => p.id), $("quality").value).notes, rt = ps.filter((p) => p.kind === "rtmp");
    if (caps.sealed) { notes.length = 0; notes.push("Inside KimiLM a game runs in a sealed frame, so it cannot send or save video itself. To stream it, add the KimiLM window to OBS as a Window Capture, or use this game's desktop app, which goes live by itself."); }
    else if (rt.length && !caps.desktop) notes.unshift(`${rt.map((p) => p.name).join(", ")}: sending straight to ${rt.length > 1 ? "these services" : "this service"} needs the desktop app, or OBS; a WHIP address works from a browser.`);
    else if (rt.length && !caps.rtmp) notes.unshift("ffmpeg was not found on this computer: install it first (Windows: winget install ffmpeg · Fedora: sudo dnf install ffmpeg-free · Ubuntu: sudo apt install ffmpeg).");
    $("note").textContent = notes.join(" ");
    $("live").textContent = s.live ? `Stop (live ${mmss(s.seconds)})` : s.starting ? "Connecting…" : ps.length > 1 ? `Go live on ${ps.length}` : "Go live"; $("live").disabled = s.starting || (!s.live && (!ps.length || caps.sealed));
    $("rec").textContent = s.recording ? "Stop and save" : "Record"; $("rec").disabled = !caps.record || !caps.download;
    const m = $("msg"); m.textContent = s.error || s.note || (s.live ? `Live on ${s.platform}${s.kbps ? ` · ${(s.kbps / 1000).toFixed(1)} Mbps in all` : ""}` : ""); m.className = s.error ? "err" : s.note ? "err warn" : "err ok";
  };
  // once a stream or a recording has started the panel steps out of the picture (the badge in the corner stays)
  let was = stream.status.live || stream.status.recording, close = () => {};
  const off = stream.onStatus((s) => { paint(s); const now = s.live || s.recording; if (now && !was && !s.note) close(); was = now; });
  stream.can().then((c) => { caps = c; paint(); });
  const keyFor = async (id: string) => { try { const k = await desk()?.keys?.get(id); if (k && !at("key", id).value) at("key", id).value = k; } catch {} };
  for (const p of PLATFORMS) {
    at("on", p.id).checked = on.has(p.id);
    if (at("url", p.id) && p.kind !== "whip") at("url", p.id).value = saved.urls?.[p.id] ?? "";
    at("on", p.id).addEventListener("change", () => { if (at("on", p.id).checked) keyFor(p.id); paint(); });
    if (on.has(p.id)) keyFor(p.id);
  }
  $("quality").addEventListener("change", () => paint());
  const remember = () => { // a WHIP address can carry a secret, and keys never go here: neither is kept in the page's storage
    const urls: any = {}; for (const p of PLATFORMS) if (at("url", p.id) && p.kind !== "whip") urls[p.id] = at("url", p.id).value;
    try { localStorage.setItem("kimi-game:stream", JSON.stringify({ on: chosen().map((p) => p.id), quality: $("quality").value, hud: $("hud").value, mic: $("mic").value, urls })); } catch {}
  };
  $("live").addEventListener("click", async () => {
    if (stream.status.live) return stream.stop();
    remember();
    const destinations = chosen().map((p) => ({ platform: p.id, key: at("key", p.id).value, url: at("url", p.id)?.value ?? "" }));
    for (const d of destinations) { try { await desk()?.keys?.set(d.platform, d.key.trim()); } catch {} }
    stream.goLive({ destinations, quality: $("quality").value, hud: $("hud").value === "1", mic: $("mic").value === "1" });
  });
  $("rec").addEventListener("click", () => { remember(); if (stream.status.recording) stream.stopRecording(); else stream.record({ quality: $("quality").value, hud: $("hud").value === "1", mic: $("mic").value === "1" }); });
  close = () => { off(); el.remove(); o.onClose?.(); };
  $("close").addEventListener("click", close);
  root.appendChild(el); paint();
  return close;
}
