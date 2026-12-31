// Kimi Lab: what was made for a chat in KimiLM is kept with that chat, so the person can come back to it and change it.
import { keep, load, toast } from "./dom.js"; import { pack, unpack } from "./parts-ui.js";
const PARTS = ["tunnel", "strength", "fast"], MOST = 14; let link = null, last = "", timer = 0, look = null, writing = Promise.resolve();
/** hooks: {screen, where, go}. */
export function setChats(hooks) { look = hooks; setInterval(() => link && look.screen() === link.screen && remember(), 5000); }
export const chats = async () => Object.entries((await load("chats")) || {}).map(([chat, v]) => ({ chat, ...v })).sort((a, b) => b.when - a.when);
async function now() { const s = look.screen(), bench = look.where(); if (["home", "scan"].includes(bench) || !s) return null; if (PARTS.includes(bench)) return { bench, name: s.d.name, data: (await pack(s.d)).data }; if (bench === "circuit") return { bench, name: s.d.name, data: s.d }; return { bench, name: s.name, data: bench === "atoms" ? s.s : s.p }; }
/** Kimi did something for this chat: the design on the screen belongs to it from now on, also when the person goes on with it. */
export function worked(chat) { if (!chat || ["home", "scan"].includes(look.where())) return; link = { chat, screen: look.screen() }; clearTimeout(timer); timer = setTimeout(remember, 700); }
function remember() { const { chat, screen } = link || {}; writing = writing.then(async () => { if (!chat || look.screen() !== screen) return; const o = await now(); if (!o) return; const t = JSON.stringify(o); if (t === last || t.length > 500000) return; const all = (await load("chats")) || {}; all[chat] = { ...JSON.parse(t), when: Date.now() }; const rest = Object.entries(all).sort((a, b) => b[1].when - a[1].when).slice(0, MOST); if (await keep("chats", Object.fromEntries(rest))) last = t; }).catch(() => {}); return writing; }
/** The person comes from a chat: its design, unless it is on the screen already. */
export async function showChat(chat) { if (link?.chat === chat && look.screen() === link.screen) return true; await writing; const v = ((await load("chats")) || {})[chat]; if (!v) return false; openChat({ chat, ...v }); toast(`This is “${v.name}”, made in your chat. Change anything you like: it is kept with the chat.`); return true; }
export function openChat(v) { const d = JSON.parse(JSON.stringify(v.data)); look.go(v.bench, PARTS.includes(v.bench) || v.bench === "circuit" ? unpack(d) : { name: v.name, data: d }); link = { chat: v.chat, screen: look.screen() }; last = ""; }
export async function forget(chat) { if (link?.chat === chat) link = null; const all = (await load("chats")) || {}; delete all[chat]; await keep("chats", all); }
