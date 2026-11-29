// Generated art and music for games (scope G3). Inside KimiLM a game can ask the person's own image
// and music models for pictures and tracks (KimiLM asks the person once, makes them in the background,
// and keeps them, so a second start is instant). Anywhere else, and whenever a model is missing or
// slow, these resolve null: every game keeps its code-made look and sound as the fallback.

declare const window: any;

export const media = {
  /** True inside KimiLM 2.41+ (the kimi.media bridge is there). */
  get available(): boolean { return !!(typeof window !== "undefined" && window.kimi && window.kimi.media); },
  /** A picture from a description: resolves to a URL the game can load, or null. */
  async image(prompt: string, opts: { width?: number; height?: number; seed?: number } = {}): Promise<string | null> {
    if (!media.available) return null;
    try { const r = await window.kimi.media.image(prompt, opts); return (r && r.url) || null; } catch { return null; }
  },
  /** A music track from a description (style, instruments, mood, tempo): a URL, or null. */
  async music(prompt: string, opts: { seconds?: number } = {}): Promise<string | null> {
    if (!media.available) return null;
    try { const r = await window.kimi.media.music(prompt, opts); return (r && r.url) || null; } catch { return null; }
  },
};
