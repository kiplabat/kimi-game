// Who speaks: the commentary team, the race engineer and the drivers on the radio, and the announcer who reads
// the screens. Each is a speaker of the voice pack (kimi/game voice); three teams can be chosen from. Without a
// voice pack every line is still shown as a caption for as long as it would have been spoken.
import { voice } from "kimi/game";

// Speakers of the pack (Piper en_GB-vctk-medium), picked for clear speech: checked with a speech recogniser, which
// made the fewest mistakes on these. tone: a small shift of pitch and pace that sets two uses of one speaker apart.
export const BOOTHS = [
  { id: "a", name: "Team 1 (he leads, she adds)", lead: { speaker: 104, rate: 1.1 }, expert: { speaker: 21, rate: 1.04 }, engineer: { speaker: 16, rate: 1.1 }, announcer: { speaker: 93, rate: 1 } },
  { id: "b", name: "Team 2 (she leads, he adds)", lead: { speaker: 101, rate: 1.1 }, expert: { speaker: 93, rate: 1.04 }, engineer: { speaker: 90, rate: 1.1 }, announcer: { speaker: 75, rate: 1 } },
  { id: "c", name: "Team 3 (two men)", lead: { speaker: 16, rate: 1.1 }, expert: { speaker: 71, rate: 1.02 }, engineer: { speaker: 51, rate: 1.1 }, announcer: { speaker: 97, rate: 1 } },
];
const DRIVER_VOICES = [75, 97, 98, 81, 65, 39, 95, 106];
const WHO = { lead: "Commentary", expert: "Commentary", engineer: "Race engineer", driver: "Driver", announcer: "" };
const COLOR = { lead: "#ffffff", expert: "#ffd60a", engineer: "#3ad26a", driver: "#6ab7ff", announcer: "#ff5a4f" };
const hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const plain = (s) => String(s ?? "").replace(/<[^>]*>/g, " ").replace(/&[a-z]+;/g, " ").replace(/[⏱◀▶]/g, "").replace(/\s+/g, " ").trim();

export class Talk {
  /** o: { caption(c | null), chirp() } */
  constructor(o) {
    this.o = o; this.booth = BOOTHS[0]; this.commentary = true; this.radio = true; this.screens = true; this.muted = false; this.colors = new Map();
    // (the radio has its own box on the screen)
    voice.oncaption = (c) => this.o.caption(c && c.channel !== "radio" ? { text: c.text, who: c.who, color: this.colors.get(c.text) } : null);
  }
  set(o) { if (o.booth !== undefined) this.booth = BOOTHS.find((b) => b.id === o.booth) ?? BOOTHS[0]; for (const k of ["commentary", "radio", "screens", "muted"]) if (o[k] !== undefined) this[k] = o[k]; voice.enabled = !this.muted; }
  get waiting() { return voice.waiting; }
  line(role, text, o = {}, who = WHO[role], v = this.booth[role]) {
    if (this.colors.size > 60) this.colors.clear();
    this.colors.set(text, o.color ?? COLOR[role]);
    return voice.say(text, { speaker: v.speaker, rate: v.rate, tone: v.tone, who, priority: o.priority ?? 2, ttl: o.ttl, interrupt: !!o.cut, channel: o.channel ?? "tv", effect: o.effect, gain: o.gain, onstart: o.onstart, onend: o.onend });
  }
  /** The commentary box. role: "lead" | "expert". */
  say(role, text, o = {}) { if (this.commentary) this.line(role, text, o); }
  /** Team radio: the engineer to the driver, or the driver back. A chirp, then the voice through the radio. */
  radioMsg(m, car) {
    if (!this.radio) return;
    const drv = m.from === "driver", name = car ? car.driver.name.split(" ").pop() : "";
    const v = drv ? { speaker: DRIVER_VOICES[hash(car?.driver.id ?? "") % DRIVER_VOICES.length], rate: 1.12 } : this.booth.engineer;
    this.line(drv ? "driver" : "engineer", m.text, { priority: m.urgent ? 8 : 6, ttl: m.urgent ? 6 : 4, cut: !!m.urgent, channel: "radio", effect: "radio", gain: 1.15, onstart: () => this.o.chirp?.(), color: car?.team.livery[0] }, drv ? `${name} · radio` : `Engineer to ${name}`, v);
  }
  /** A menu, a result, a table: read out. o: what was given to the screen ({ title, sub, say }). */
  screen(o) {
    voice.cancel("screen");
    if (!this.screens) return;
    const text = plain(o.say ?? [o.title, o.sub].filter(Boolean).join(". ")).replace(/ — /g, ", ").replace(/ · /g, ", ");
    if (text) this.line("announcer", text, { priority: 2, ttl: 3, channel: "screen" });
  }
  /** The announcer over the public address (the podium). */
  announce(text, o = {}) { if (this.screens) this.line("announcer", text, { priority: 7, ttl: 10, channel: "pa", effect: "hall", ...o }); }
  hush(channel) { voice.cancel(channel); }
}
