// Adverts inside games. Every game shows the house brands by default, offline. When the computer is
// online the engine reads a small manifest that the operator publishes (a JSON file and a folder of
// pictures); each advertiser in it is given a share of the ad space, and the house brands keep the rest.
// The same manifest gives the same layout on every machine: slots are shared out by count, not by chance.
//
//   ads.configure({ game: "my-game" }); await ads.start();
//   const boards = ads.atlas(20, { w: 512, rh: 64 });      // a canvas of 20 board adverts, redrawn on change
//   const sponsors = ads.plan(11, "cars");                  // one advert per team
//
// Nothing about the player is sent anywhere. Viewable impressions are counted on the device (ads.report()).

import { load, save } from "./storage";

export type Creative = {
  /** The advertiser's name as it should be written. */
  brand: string;
  /** A shorter form for tight places (a car's sidepod). */
  short?: string;
  tagline?: string;
  bg?: string; fg?: string; accent?: string;
  /** A small logo drawn beside the name: a data URL, or a path beside the manifest. */
  mark?: string | null;
  /** Finished artwork per shape, as paths beside the manifest: board 8:1, billboard 2:1, square 1:1. */
  board?: string; billboard?: string; square?: string; image?: string;
  url?: string;
  /** Set by the engine: the campaign it belongs to ("house" for the defaults). */
  campaign?: string;
};
export type Campaign = { id: string; advertiser?: string; share: number; from?: string; until?: string; games?: string[]; creatives: Creative[] };
export type Manifest = { v: number; updated?: string; ttlDays?: number; campaigns: Campaign[]; house?: { creatives?: Creative[] } };
export type AdSlot = { x: number; y: number; z: number; nx: number; ny: number; nz: number; w: number; h: number; creative: Creative; t?: number; counted?: boolean };

/** The mark shared by Datavera.io, KimiLM and KimiOS. */
export const HOUSE_MARK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAMAAAC8EZcfAAAAYFBMVEX+Xl32jSirVwLfcSp/fwDxgDCqVVX/p1PygDDxgDB/AAD/Px////8A/wB/f3+qqgCqqlX//38AAADtfDD1gTL+fgD/AADufC/vfTDvfTDvey/ufC///wDvfS/vfS//VQA6qn11AAAAIHRSTlMCFQMJAp8DA8xaAgQBAQIDAwIA/v0CAS/QsBFPAY1uA15LKcwAAAsoSURBVHja7Vxrl6u2DhWETDKnvbetsc3LwP//l5V5JGBLxkwgbddK1vlyJg9vJGt7S5YN4l/+gg/AD8APwA/AD8D/LEBj3gVCmZ8AzITQb7NTth9gL5LkXQiLAofbCbAX9b2qtX6H8ZL7vWYRAoevKGXe8A923KsXjZQVa0MaoBnwyfb2hjgx9RWHqmoGCvlXJepK5nkuE/F1Nr5UJLkdChGmsQBnfLm8ns+TWn+PY1UXMpaB+krSDt/J5T0JEMAxDhZJOQ3WXpSOAahT0Y1fwS91aM6TQ2Q5WBoDEKMqn1+ySs5lGq1tiMyjNQQc8CdgkT++kp/NNIAc8zRHXvgOAz9AygU+ZBp9qgGT63I0DGUTBqjVHCDzKznThNZdyxfaww0UcL/RrfEh05wYJko7w/lTCtwnKh2AZXIeQvXgmOdw7jSEtYMvlfNEed6d5+NUfLvDyUqtnQxBBw8+Pk11aZH49kAnKw6g7+ApTE7y8ZcTIqSTVwBvLYFPtlqdNQXp8TIGYLpYQtaPdA5CxmGOk58A9a+6Ij+PayScs4p09HgrJQ+LByINODCNNmfoGMYgaxPCkzPrkvl83pxhwp4zyCBRjAcQDZ6zX7icoGkMa0Ara5QLMAsYMEeVkR4/A4s8ZBHjAEyXuucdTAMkx/iTCmZS5w1+yoLMcsxDd+kVQAgZcGCa/miAXWjAZyCPALUJGdCa8OAiQ9hjdlIlZgmwX+t88on6Y3VMk4df84oMUQY/nGl02ICLSQWTwUu5+UTpezjmYZExPYHgKrecFEadrWPcSfX1BPi/7c+XxXFME+aY2SIjNhiX7c3PM3n/y+WEEHEMPoaRBD00HmJZHhYmhggRee9oJQ/UqoMrh+9zeZimoXSMbF0vTnUhoIQZvlecyDSayB3RXq6VxuUOSJYuSKI/iGlS8ulrf7EdwhKIKYifVqQXTHYaxzTC03tyIBrAdVi7xv0Wv4kLESb1EUyjCM6wa70fCe1oQSNU5RdIyBz+kHImmSthXtb7jrzgJAS3IDhZyi+bjG/8OkPHDMm6x95jCg++sJCV3aVThpwp8LqHqdmNf9bCC+5vHM4C7DySuY2x5ld2LuZVpjEXkh964QOxjrdz0DXVyMhas790PMeApha0wbDgzYm5egOkL7TSZ3BMT0mIIUogc6Me0+YhYTGaCpMXNQ3DMcNujBeXEvcYFbhlYrsqjhMtpZkmfZFjco69tMt3QzIJnrh9sJ01OSeCflyPuVS8V/xUGac8+AlnMxtJm6M1TS++aY5hzIuDwc37ziOBU0drGtwWIZlheuSbF5adSMCH/YgDTQlLfPvryFxpUQ3Etz1GTsF1/LLMwTHNCRwzeUxKNxxAeQCfTKKPZRpufTfc+3Z6IsBKsqLqWKbpGR0jeIDa4EriAzTPjoziuOzJcDpm8QEH4PVPBKgdgKsdx+xApgFOx/AAW9SxWoUA9nTcmR9xDKE+ZLHcZ/BX3QsCNCGAHNP0r2+9zjpGE/0LDwsqTc7BbNMv2WEck4qQixM6SNSycak+hmlCOoYHmJkgD3I5zk+yJ0bH9KGakt1NJ1aSNUBFMs3uZhAd1DHcStIOANm1eN5BCa5PL9Vj3K1hei3uwoPTWUSqD6jHOLUUSs1QetBZyrQ5IHtKGeW2MU2tHuQV9XNj/HVNw3AMOANRiprISWAdAZokiF17TxzHmPU4msgvQRHri9NF0b/MNKFcaUm5d5+S+bx4rePyV5jG6G2OYfNiogjjqZVMxTENNlb1ae+n9gnNMb9vqJ2h0A9EN1TnN0wlRAz2DpDskavA+h2OB8CNdLo2o9y0Tla/67gRvtYzVdRFg6/iItbOo5/P3Z7EuXb1XHmb6oO5W3EwUevA/1cOunRVPhTEqiZxljBS9fZuP7U7Be9jfZDI9r1JiErtHp7l+JjVXK6TebVcI0wMxxBJ/VgkGrYhyOJwDNOky+1VyYCP4hjCznON2v8BefUej6nTzNOIKCMv0v8YjqGWg2ZE5/+6I3SntprAWkX03DzFfGT2D/w+CbnT5PuY1jSa3Q+f0KMB2wiOIfbjHjtNaC1vr87zMemoSdOQDQjYqWj4XCnRftLM7tUN5xE2U9+A4kxDfYAb9ZjAYvP9AOjPTwwTt5z/i8+emJ4WS7NkS5h1kPPr2rgsPae/QDOp9LuTmR2ilO2zm4IwSgn5E2HmOqAjQF41ROzjj60PAYCZieIY8Qs8E02aHUY5lFzl5o9oLnsKuJjhGC221Ii8TiUqrm+GYCo6r8BWekUGybCSEjVfSXCMt5n0DFNgJLmUPtdrRasmKucdaSYqVxoNKJmtX5ilxFVubip9cUzDEjWjY7wDBL03erduLiNbmr20KNMM0xhmqduq+QYo9pHWzg9joJJ+GdBEMY3ixEIfpWOM36CPIeJ2YBJPIRv3p2imsaxLyi2yuOjTAyXlnksN8JVK4rf4Gt9CsMpZsNKrI5jNp8bzAw8mgsAuFZaInThhmMYMqqMeJL/My6oZQhAzmXabY9DBV+9T3891DJ5UREiSxtlV0kxPzqiJnKSpj9pJIxxsZ7/2O9G//PXAOrmP0TSD14yTduoYjlFU7+dS7IAImdBGgArLtuVcRUJLsdqjA/UYp+teUXsnVbKgD9gow7vHBeMrwjEVHf+Ml1c2XJ0n+Wqpn1zVCRhN459GMBE1X5oocW3SO07k4KxZ6XNDM42K21dSKx2cEDIodCLHVkf8H3VGV+E9X/8EK1+XpXuVA2eakJNuFflIv63EeUxFmO4LWj1Hv159GO6F7e5XizAJP/fcEbuZR/frNElunxqAiA5xecd5aMJ7T7Vb0KLLxg/jaNJ+RMnAk2ZUrdLOw0xtME2/h41QzFL4cKUGvXk69k4h7MSytYDUNEaEN0kX4dkL01H4sJ5lts4X90wTdlsvEG7tW3IcM8FHYdHGHluB2IMK9ioElUXuypg0sK9kWxkrGXu4C8g1im4NbyY3a00zjQpzzDOPbOjG9078FXVLAGYYZGs/TsTEPj6raRZH4K5ctQu/j+4l8bUq7paAwHEZ62aBDX0qzDT8vpK6seazDRTZ3psqCCNirKB66P2DwdZDX2EdY6spBWM+T9iF7/ro2SNHskQ/i0Rx2RM3RctCodCuO+bYhf1yv++2FBZhblMOAbymuZEzFOElTZnvxce26KT8sa0RIls31SYldUzdVFLme/GFbuwJnL3Mq67gdreA5JgCnSv5w6Z8Oxjf5PSHqPmDRFKWJVMRJteZkodn4zewtQvBbro2Z1+SPuWjFHn+SAaOSXaX0NYzBPfJRZdvHj7yzgx0e74hMaUI9jEF+9gyI77LHQiHetPWkT5v/VTm5zeX6eUeYcwLzdHse6KlWP/J1WoYzJ2U8QMmt2v8p+30M6/e/YYTsYh3miySHeYrxHZnxnYvpRmiORKibNvYTw7sog+5PQ9JtKn2hfMmPFtCjGpeiupGRSPW3f04hEjzXb0RvTvvH5yEkjwO3o6R43pz+oMgSnlvrXfN4Tc4qsGK5WsQ0XoWXqpOuWLS5iNJ93OI0jp3H7y9d2Dan65tRMufwBulrkpPvaTTOvqC4m4nRlv872x1PVWn3yKa2a8kDWKMBImelVVnjSfAvOWaU91bMyRFVw0gZRAbilWU3xad6vX77mHNBoymbrp2QrkCOv+/rNoRHAZY9u6LYo0aK2V1UViY1ZgDjDDLsrq2XVOM4Ay8cFrwpcOkWsHXNKvqpE6KYaOpsbjwv/MuKmT6n71q16g+IaoqWApNemX+NXcBa2OUSvFfav8Zc9jNIJ/blD8APwA/AD8APwBfe/0NogNFnDwxGBkAAAAASUVORK5CYII=";
/** What every game advertises when nobody has bought the space. */
export const HOUSE: Creative[] = [
  { brand: "Datavera.io", short: "DATAVERA", tagline: "Data, made visible", bg: "#F7F5F2", fg: "#1b1b1f", accent: "#ED7D31", mark: HOUSE_MARK, url: "https://datavera.io" },
  { brand: "KimiLM", short: "KimiLM", tagline: "AI agents on your own computer", bg: "#15171c", fg: "#ffffff", accent: "#ED7D31", mark: HOUSE_MARK, url: "https://github.com/kiplabat/KimiLM" },
  { brand: "KimiOS", short: "KimiOS", tagline: "The LLM-native operating system", bg: "#ED7D31", fg: "#ffffff", accent: "#15171c", mark: null, url: "" },
  { brand: "SemaFacts", short: "SEMAFACTS", tagline: "Hire the right staff · semafacts.com", bg: "#0e3a5f", fg: "#ffffff", accent: "#F0F6FB", mark: null, url: "https://semafacts.com" },
];
export const ADS_URL = "https://raw.githubusercontent.com/kiplabat/kimi-game/main/ads/manifest.json";

const HEX = /^#[0-9a-fA-F]{6}$/, REL = /^[A-Za-z0-9][A-Za-z0-9._\-/]{0,119}\.(png|jpg|jpeg|webp)$/;
const str = (v: any, max: number) => typeof v === "string" && v.length > 0 && v.length <= max;

/** Checks a manifest; returns the cleaned manifest (unknown fields dropped) or the reasons it was refused. */
export function validate(m: any): { ok: boolean; errors: string[]; manifest: Manifest | null } {
  const errors: string[] = [], say = (e: string) => { errors.push(e); };
  if (!m || typeof m !== "object") return { ok: false, errors: ["not an object"], manifest: null };
  if (m.v !== 1) say("v must be 1");
  const creative = (c: any, where: string): Creative | null => {
    if (!c || !str(c.brand, 40)) { say(`${where}: brand is required (at most 40 characters)`); return null; }
    const out: Creative = { brand: c.brand };
    if (c.short !== undefined) { if (str(c.short, 14)) out.short = c.short; else say(`${where}: short is at most 14 characters`); }
    if (c.tagline !== undefined) { if (str(c.tagline, 60)) out.tagline = c.tagline; else say(`${where}: tagline is at most 60 characters`); }
    for (const k of ["bg", "fg", "accent"] as const) if (c[k] !== undefined) { if (HEX.test(c[k])) out[k] = c[k]; else say(`${where}: ${k} must be a colour like #1a2b3c`); }
    for (const k of ["mark", "board", "billboard", "square", "image"] as const) if (c[k] !== undefined && c[k] !== null) {
      if (typeof c[k] === "string" && REL.test(c[k]) && !c[k].includes("..")) out[k] = c[k]; else say(`${where}: ${k} must be a picture path beside the manifest (png, jpg or webp)`);
    }
    if (c.url !== undefined) { if (typeof c.url === "string" && /^https:\/\/[^\s]{4,200}$/.test(c.url)) out.url = c.url; else say(`${where}: url must start with https://`); }
    return out;
  };
  const campaigns: Campaign[] = [];
  if (!Array.isArray(m.campaigns)) say("campaigns must be a list"); else {
    if (m.campaigns.length > 16) say("at most 16 campaigns");
    const ids = new Set<string>();
    m.campaigns.slice(0, 16).forEach((c: any, i: number) => {
      const where = `campaign ${i + 1}`;
      if (!c || !str(c.id, 40) || !/^[a-z0-9][a-z0-9\-]*$/.test(c.id)) { say(`${where}: id is required (lower-case letters, digits, hyphens)`); return; }
      if (ids.has(c.id)) { say(`${where}: id "${c.id}" is used twice`); return; }
      ids.add(c.id);
      if (typeof c.share !== "number" || !(c.share > 0) || c.share > 100) { say(`${where}: share is a percentage above 0 and up to 100`); return; }
      for (const k of ["from", "until"]) if (c[k] !== undefined && (typeof c[k] !== "string" || Number.isNaN(Date.parse(c[k])))) say(`${where}: ${k} must be a date like 2026-12-31`);
      if (c.games !== undefined && (!Array.isArray(c.games) || c.games.some((g: any) => !str(g, 40)))) say(`${where}: games must be a list of game names`);
      if (!Array.isArray(c.creatives) || !c.creatives.length || c.creatives.length > 8) { say(`${where}: 1 to 8 creatives`); return; }
      const list = c.creatives.map((x: any, k: number) => creative(x, `${where}, creative ${k + 1}`)).filter(Boolean) as Creative[];
      if (list.length) campaigns.push({ id: c.id, advertiser: str(c.advertiser, 60) ? c.advertiser : undefined, share: c.share, from: c.from, until: c.until, games: c.games, creatives: list.map((x) => ({ ...x, campaign: c.id })) });
    });
  }
  let house: Manifest["house"];
  if (m.house?.creatives !== undefined) {
    if (!Array.isArray(m.house.creatives) || m.house.creatives.length > 8) say("house.creatives: at most 8");
    else { const list = m.house.creatives.map((x: any, k: number) => creative(x, `house creative ${k + 1}`)).filter(Boolean) as Creative[]; if (list.length) house = { creatives: list }; }
  }
  const manifest: Manifest = { v: 1, updated: str(m.updated, 40) ? m.updated : undefined, ttlDays: typeof m.ttlDays === "number" && m.ttlDays > 0 ? Math.min(m.ttlDays, 365) : undefined, campaigns, house };
  return { ok: errors.length === 0, errors, manifest: errors.length ? null : manifest };
}

/** The campaigns that run now in this game, with shares scaled down if they add up to more than 100. */
export function active(m: Manifest | null, game: string, now = Date.now()): Campaign[] {
  if (!m) return [];
  const list = m.campaigns.filter((c) => (!c.from || Date.parse(c.from) <= now) && (!c.until || Date.parse(c.until) + 86399000 >= now) && (!c.games || !c.games.length || c.games.includes(game)));
  const sum = list.reduce((a, c) => a + c.share, 0);
  return sum > 100 ? list.map((c) => ({ ...c, share: (c.share * 100) / sum })) : list;
}

/**
 * Shares n slots out: each campaign gets its percentage of them (largest remainders make up the count),
 * the house creatives share what is left equally, and every line is spread evenly along the slots.
 */
export function allocate(n: number, campaigns: Campaign[], house: Creative[], rotate = 0): Creative[] {
  if (n <= 0) return [];
  const paid = campaigns.reduce((a, c) => a + c.share, 0), left = Math.max(0, 100 - paid);
  const lines: { w: number; pick: (k: number) => Creative }[] = campaigns.map((c) => ({ w: c.share, pick: (k: number) => c.creatives[k % c.creatives.length] }));
  if (house.length && (left > 0 || !lines.length)) for (const h of house) lines.push({ w: (left || 100) / house.length, pick: () => h });
  const total = lines.reduce((a, l) => a + l.w, 0) || 1;
  const exact = lines.map((l) => (l.w / total) * n), count = exact.map(Math.floor);
  let short = n - count.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; short > 0; k++, short--) count[order[k % order.length][1]]++;
  const marks: [number, number, number][] = [];
  lines.forEach((_, i) => { for (let k = 0; k < count[i]; k++) marks.push([((k + 0.5) * n) / count[i] + i * 1e-6, i, k]); });
  marks.sort((a, b) => a[0] - b[0]);
  const out = marks.map(([, i, k]) => lines[i].pick(k));
  const r = ((rotate % n) + n) % n;
  return r ? out.slice(r).concat(out.slice(0, r)) : out;
}

/** The share of n slots each campaign ends up with (for the operator's tool and for tests). */
export function shares(plan: Creative[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of plan) { const k = c.campaign ?? "house"; out[k] = (out[k] ?? 0) + 1; }
  return out;
}

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/\s+/g, "")), (c) => c.charCodeAt(0));
/** True when sig (base64, ECDSA P-256 with SHA-256) is the key holder's signature of text. */
export async function verify(text: string, sig: string, jwk: any): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64(sig), new TextEncoder().encode(text));
  } catch { return false; }
}

// ------------------------------------------------------------------------------------------ in the game
type Opts = { game?: string; url?: string; key?: any; house?: Creative[]; online?: boolean; refreshMinutes?: number };
type Atlas = { canvas: any; creatives: Creative[]; rows: number; row: (i: number) => [number, number]; redraw: () => void; onRedraw?: () => void };
declare const __ADS_KEY__: any;
/** The key the build was given (ads/key.json); null when adverts are not signed. */
const BUILT_KEY = typeof __ADS_KEY__ !== "undefined" ? __ADS_KEY__ : null;
const state = {
  game: "game", url: ADS_URL, key: BUILT_KEY as any, house: HOUSE, online: true, refresh: 30,
  manifest: null as Manifest | null, base: "", source: "house", error: "", updated: "",
  images: new Map<string, any>(), atlases: [] as { a: Atlas; group: string; format: string }[], listeners: [] as (() => void)[],
  counts: {} as Record<string, { brand: string; impressions: number; seconds: number }>, since: Date.now(), poll: 0, timer: 0 as any, started: false,
};
const g: any = globalThis;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const houseNow = () => (state.manifest?.house?.creatives?.length ? state.manifest.house.creatives.map((c) => ({ ...c, campaign: "house" })) : state.house.map((c) => ({ ...c, campaign: "house" })));
const src = (p: string) => (/^data:|^blob:|^https?:/.test(p) ? p : state.base + p);

function loadImage(path: string): Promise<void> {
  if (state.images.has(path) || typeof Image === "undefined") return Promise.resolve();
  return new Promise((done) => {
    const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => { state.images.set(path, im); done(); };
    im.onerror = () => done();
    im.src = src(path);
    setTimeout(done, 8000);
  });
}
async function preload(list: Creative[]) {
  const paths = new Set<string>();
  for (const c of list) for (const k of ["mark", "board", "billboard", "square", "image"] as const) if (c[k]) paths.add(c[k] as string);
  await Promise.all([...paths].map(loadImage));
}
function changed() {
  for (const { a } of state.atlases) a.redraw();
  for (const f of state.listeners) { try { f(); } catch {} }
}
/** Get the manifest: from KimiLM, from the desktop app's shell, or straight from the address. */
async function fetchManifest(): Promise<{ text: string; sig?: string; images?: Record<string, string>; via: string } | null> {
  const withTimeout = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
  try {
    if (g.kimi?.ads?.get) { const r: any = await withTimeout(Promise.resolve(g.kimi.ads.get(state.url)), 9000); return r && r.text ? { ...r, via: "host" } : null; }
    if (g.kimiDesktop?.ads) { const r: any = await withTimeout(Promise.resolve(g.kimiDesktop.ads(state.url)), 9000); return r && r.text ? { ...r, via: "desktop" } : null; }
    if (typeof fetch === "undefined" || (typeof navigator !== "undefined" && navigator.onLine === false)) return null;
    const res: any = await withTimeout(fetch(state.url, { cache: "no-store", credentials: "omit" }), 7000);
    if (!res || !res.ok) return null;
    const text = await res.text();
    let sig: string | undefined;
    if (state.key) { const s: any = await withTimeout(fetch(state.url.replace(/\.json$/, ".sig"), { cache: "no-store", credentials: "omit" }), 7000); if (s && s.ok) sig = await s.text(); }
    return { text, sig, via: "online" };
  } catch { return null; }
}
async function accept(text: string, sig: string | undefined, via: string, images?: Record<string, string>): Promise<boolean> {
  if (text.length > 60000) { state.error = "the manifest is too large"; return false; }
  if (state.key && !(sig && (await verify(text, sig, state.key)))) { state.error = "the manifest is not signed by the operator's key"; return false; }
  let parsed: any; try { parsed = JSON.parse(text); } catch { state.error = "the manifest is not JSON"; return false; }
  const v = validate(parsed);
  if (!v.ok || !v.manifest) { state.error = v.errors[0] ?? "the manifest was refused"; return false; }
  if (images) for (const [k, url] of Object.entries(images)) if (/^data:image\//.test(url)) { await new Promise<void>((done) => { const im = new Image(); im.onload = () => { state.images.set(k, im); done(); }; im.onerror = () => done(); im.src = url; }); }
  state.manifest = v.manifest; state.source = via; state.error = ""; state.updated = v.manifest.updated ?? "";
  await preload([...active(v.manifest, state.game).flatMap((c) => c.creatives), ...houseNow()]);
  return true;
}
async function refresh() {
  if (!state.online) return;
  const r = await fetchManifest();
  if (!r) return;
  if (await accept(r.text, r.sig, r.via, r.images)) {
    save("ads:" + state.game, { text: r.text, sig: r.sig ?? null, at: Date.now(), base: state.base });
    changed();
  }
}

function fit(c: any, text: string, weight: number, size: number, maxW: number) {
  let s = size; c.font = `${weight} ${s}px system-ui, "Segoe UI", Arial, sans-serif`;
  const m = c.measureText(text).width; if (m > maxW) { s *= maxW / m; c.font = `${weight} ${s}px system-ui, "Segoe UI", Arial, sans-serif`; }
  return s;
}
/** Draws one advert into a rectangle of a 2D canvas: the advertiser's own artwork when it has some for this shape, a wordmark otherwise. */
export function drawCreative(c: any, cr: Creative, x: number, y: number, w: number, h: number) {
  const ratio = w / h, shape = ratio > 5 ? "board" : ratio > 1.4 ? "billboard" : "square";
  const art = state.images.get((cr as any)[shape] ?? "") ?? state.images.get(cr.image ?? "");
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = cr.bg ?? "#101418"; c.fillRect(x, y, w, h);
  if (art) {
    const k = Math.min(w / art.width, h / art.height), dw = art.width * k, dh = art.height * k;
    c.drawImage(art, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    c.restore(); return;
  }
  const mark = cr.mark ? state.images.get(cr.mark) : null, fg = cr.fg ?? "#ffffff", acc = cr.accent ?? fg;
  c.textBaseline = "middle";
  if (shape === "square") {
    c.textAlign = "center";
    if (mark) { const s = h * 0.42; c.drawImage(mark, x + (w - s) / 2, y + h * 0.1, s, s); }
    c.fillStyle = fg; fit(c, cr.brand, 900, h * 0.2, w * 0.88); c.fillText(cr.brand, x + w / 2, y + h * (mark ? 0.68 : 0.45));
    if (cr.tagline) { c.fillStyle = acc; fit(c, cr.tagline, 600, h * 0.08, w * 0.88); c.fillText(cr.tagline, x + w / 2, y + h * (mark ? 0.84 : 0.66)); }
  } else {
    const tag = shape === "billboard" && !!cr.tagline, pad = h * 0.14, ms = mark ? (tag ? h * 0.42 : h - pad * 2) : 0; // with a line beneath, the mark stays in the upper part
    c.font = `900 ${h * (tag ? 0.34 : 0.56)}px system-ui, "Segoe UI", Arial, sans-serif`;
    const avail = w - pad * 2 - (mark ? ms + pad : 0);
    const size = fit(c, cr.brand, 900, h * (tag ? 0.34 : 0.56), avail), tw = c.measureText(cr.brand).width;
    const total = tw + (mark ? ms + pad : 0), x0 = x + (w - total) / 2;
    if (mark) c.drawImage(mark, x0, tag ? y + h * 0.4 - ms / 2 : y + pad, ms, ms);
    c.textAlign = "left"; c.fillStyle = fg; c.fillText(cr.brand, x0 + (mark ? ms + pad : 0), y + h * (tag ? 0.4 : 0.53));
    if (tag) { c.fillStyle = acc; c.textAlign = "center"; fit(c, cr.tagline!, 600, h * 0.13, w - pad * 2); c.fillText(cr.tagline!, x + w / 2, y + h * 0.78); }
    else { c.fillStyle = acc; c.fillRect(x, y + h - Math.max(2, h * 0.07), w, Math.max(2, h * 0.07)); }
    void size;
  }
  c.restore();
}

export const ads = {
  HOUSE, validate, active, allocate, shares, verify, draw: drawCreative,
  /** Set the game's name (campaigns can name the games they run in), and optionally another address or a signing key. */
  configure(o: Opts) {
    if (o.game) state.game = o.game;
    if (o.url) state.url = o.url;
    if (o.key !== undefined) state.key = o.key;
    if (o.house) state.house = o.house;
    if (o.online !== undefined) state.online = o.online;
    if (o.refreshMinutes) state.refresh = Math.max(5, o.refreshMinutes);
    state.base = state.url.replace(/[^/]*$/, "");
    return ads;
  },
  /** Load the house brands, then the last manifest seen, then (in the background) the current one. */
  async start() {
    if (!state.base) ads.configure({});
    await preload(houseNow());
    if (!state.started) {
      state.started = true;
      const saved: any = await load("ads:" + state.game, null);
      // a manifest seen before is used while offline, for a month at most (or the days the manifest asks for)
      if (saved?.text && state.online) { let ttl = 30; try { ttl = JSON.parse(saved.text).ttlDays ?? 30; } catch {} if (Date.now() - (saved.at ?? 0) < ttl * 86400000) await accept(saved.text, saved.sig ?? undefined, "cache"); }
      const c: any = await load("ads:counts:" + state.game, null);
      if (c?.counts) { state.counts = c.counts; state.since = c.since ?? Date.now(); }
      changed();
      if (typeof setInterval !== "undefined") state.timer = setInterval(refresh, state.refresh * 60000);
    }
    refresh();
    return ads;
  },
  /** Turn the online adverts off (house brands only, and no request is made) or back on. */
  setOnline(on: boolean) {
    state.online = on;
    if (!on) { state.manifest = null; state.source = "house"; changed(); } else if (state.started) refresh();
  },
  /** n adverts for n places, in order. Give each kind of place its own group name so they do not all start alike. */
  plan(n: number, group = ""): Creative[] { return allocate(n, active(state.manifest, state.game), houseNow(), group ? hash(group) % Math.max(1, n) : 0); },
  /**
   * A canvas holding `rows` adverts stacked top to bottom, kept up to date. Make a texture of `canvas`;
   * row(i) gives the v range of row i (for a flipped canvas texture); set onRedraw to mark the texture dirty.
   */
  atlas(rows: number, o: { w?: number; rh?: number; group?: string } = {}): Atlas {
    const w = o.w ?? 512, rh = o.rh ?? 64, canvas: any = document.createElement("canvas");
    canvas.width = w; canvas.height = rh * rows;
    const a: Atlas = { canvas, creatives: [], rows, row: (i) => [1 - ((i % rows) + 1) / rows, 1 - (i % rows) / rows], redraw() {
      a.creatives = ads.plan(rows, o.group ?? "atlas");
      const c = canvas.getContext("2d");
      a.creatives.forEach((cr, i) => drawCreative(c, cr, 0, i * rh, w, rh));
      a.onRedraw?.();
    } };
    state.atlases.push({ a, group: o.group ?? "atlas", format: "" });
    a.redraw();
    return a;
  },
  /** Stop keeping an atlas up to date (when its texture is thrown away). */
  release(a: Atlas) { const i = state.atlases.findIndex((x) => x.a === a); if (i >= 0) state.atlases.splice(i, 1); },
  /** Called when the adverts change (a new manifest arrived, or the setting changed). */
  onChange(fn: () => void) { state.listeners.push(fn); return () => { const i = state.listeners.indexOf(fn); if (i >= 0) state.listeners.splice(i, 1); }; },
  /**
   * Count viewable impressions the way the in-game advertising guidelines describe them: at least half of
   * the advert on screen, covering at least 1.5 % of the screen, seen at no more than 55 degrees, for one
   * continuous second. Call every frame with the camera and the adverts near it; it samples five times a
   * second. Things in front of an advert are not checked (occlusion is not measured). Beside the impressions
   * it adds up the seconds each advertiser was on screen at all (half visible, from the front, 0.1 % of the
   * screen): fast games show boards for less than a second, and that time is still worth reporting.
   */
  measure(dt: number, camera: any, slots: AdSlot[], maxDist = 260) {
    state.poll += dt;
    if (state.poll < 0.2 || !camera) return;
    const step = state.poll; state.poll = 0;
    const e = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements, cw = camera.matrixWorld.elements, cx = cw[12], cy = cw[13], cz = cw[14];
    const proj = (x: number, y: number, z: number) => {
      const vx = e[0] * x + e[4] * y + e[8] * z + e[12], vy = e[1] * x + e[5] * y + e[9] * z + e[13], vz = e[2] * x + e[6] * y + e[10] * z + e[14];
      const w = p[3] * vx + p[7] * vy + p[11] * vz + p[15];
      return w <= 0.01 ? null : [(p[0] * vx + p[4] * vy + p[8] * vz + p[12]) / w, (p[1] * vx + p[5] * vy + p[9] * vz + p[13]) / w];
    };
    for (const s of slots) {
      const dx = cx - s.x, dy = cy - s.y, dz = cz - s.z, d2 = dx * dx + dy * dy + dz * dz;
      let seen = false, inView = false;
      if (d2 < maxDist * maxDist && d2 > 0.01) {
        const cos = (dx * s.nx + dy * s.ny + dz * s.nz) / Math.sqrt(d2);
        if (cos >= 0.17) { // from the front
          const rx = s.nz, rz = -s.nx, rl = Math.hypot(rx, rz) || 1, hx = (rx / rl) * s.w * 0.5, hz = (rz / rl) * s.w * 0.5, hy = s.h * 0.5;
          const cs = [proj(s.x - hx, s.y - hy, s.z - hz), proj(s.x + hx, s.y - hy, s.z + hz), proj(s.x + hx, s.y + hy, s.z + hz), proj(s.x - hx, s.y + hy, s.z - hz)];
          if (cs.every(Boolean)) {
            const xs = cs.map((q) => q![0]), ys = cs.map((q) => q![1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
            const area = (x1 - x0) * (y1 - y0), vis = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)) * Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
            inView = area > 0 && vis / area >= 0.5 && vis / 4 >= 0.001; // on screen and large enough to make out
            seen = inView && cos >= 0.5736 && vis / 4 >= 0.015; // the industry's rule: within 55 degrees, 1.5% of the screen
          }
        }
      }
      if (!seen) { s.t = 0; s.counted = false; }
      if (!inView) continue;
      const k = s.creative.campaign ?? "house", key = k === "house" ? "house:" + s.creative.brand : k;
      const row = (state.counts[key] ??= { brand: s.creative.brand, impressions: 0, seconds: 0 });
      row.seconds += step; // time on screen, by the looser test
      if (!seen) continue;
      s.t = (s.t ?? 0) + step;
      if (s.t >= 1 && !s.counted) { s.counted = true; row.impressions++; }
    }
  },
  /** What has been seen on this device: viewable impressions and seconds per campaign (house brands each on their own line). */
  report() {
    save("ads:counts:" + state.game, { counts: state.counts, since: state.since });
    return { game: state.game, since: new Date(state.since).toISOString(), counts: JSON.parse(JSON.stringify(state.counts)) };
  },
  /** Where the adverts came from and who is in them now. */
  status() {
    const list = active(state.manifest, state.game);
    return { source: state.source, online: state.online, updated: state.updated, error: state.error, signed: !!state.key,
      campaigns: list.map((c) => ({ id: c.id, advertiser: c.advertiser ?? c.creatives[0].brand, share: Math.round(c.share * 10) / 10, until: c.until ?? null })),
      houseShare: Math.max(0, Math.round((100 - list.reduce((a, c) => a + c.share, 0)) * 10) / 10) };
  },
  /** For tests and tools: use this manifest now. */
  async use(manifest: any, base = "") { const v = validate(manifest); if (!v.ok || !v.manifest) return v; state.manifest = v.manifest; if (base) state.base = base; state.source = "given"; await preload(active(v.manifest, state.game).flatMap((c) => c.creatives)); changed(); return v; },
};
