// Text to phonemes, for the voices (src/voice.ts). The voices take phonemes written the way eSpeak NG writes
// British English; a game carries no phonemizer. Words are looked up: first in the lists a game gives
// (voice.lexicon, made once with tools/voice/lexicon.py), then in the small list here (numbers, letters and the
// little words), and a word found nowhere is spelt out by a few rules, which is rough but understood.
// Numbers, times, positions and the like are turned into words first.

const BASE: Record<string, string> = {"a": "ɐ", "am": "am", "an": "ɐn", "and": "and", "are": "ɑː", "as": "az", "at": "at", "be": "biː", "been": "biːn", "but": "bʌt", "by": "baɪ", "can": "kan", "degrees": "dɪɡɹˈiːz", "do": "duː", "does": "dʌz", "eight": "ˈeɪt", "eighteen": "ˈeɪtiːn", "eighteenth": "ˈeɪtiːnθ", "eighth": "ˈeɪtθ", "eighty": "ˈeɪtɪ", "eleven": "ɪlˈɛvən", "eleventh": "ɪlˈɛvənθ", "fifteen": "fˈɪftiːn", "fifteenth": "fˈɪftiːnθ", "fifth": "fˈɪfθ", "fiftieth": "fˈɪftiəθ", "fifty": "fˈɪftɪ", "first": "fˈɜːst", "five": "fˈaɪv", "for": "fɔː", "fortieth": "fˈɔːtiəθ", "forty": "fˈɔːtɪ", "four": "fˈɔː", "fourteen": "fˈɔːtiːn", "fourteenth": "fˈɔːtiːnθ", "fourth": "fˈɔːθ", "from": "fɹɒm", "had": "hɐd", "has": "hɐz", "have": "hav", "he": "hiː", "her": "hɜː", "him": "hɪm", "his": "hɪz", "hour": "ˈaʊɐ", "hours": "ˈaʊəz", "hundred": "hˈʌndɹɪd", "i": "aɪ", "if": "ɪf", "in": "ɪn", "into": "ˌɪntə", "is": "ɪz", "it": "ɪt", "its": "ɪts", "kilometres": "kˈɪləmˌiːtəz", "me": "miː", "million": "mˈɪliən", "minus": "mˈaɪnəs", "minute": "mˈɪnɪt", "minutes": "mˈɪnɪts", "my": "maɪ", "nine": "nˈaɪn", "nineteen": "nˈaɪntiːn", "nineteenth": "nˈaɪntiːnθ", "ninety": "nˈaɪntɪ", "ninth": "nˈaɪnθ", "number": "nˈʌmbɐ", "of": "ɒv", "oh": "ˈəʊ", "on": "ɒn", "one": "wˌɒn", "or": "ɔː", "our": "aʊə", "per": "pɜː", "percent": "pəsˈɛnt", "plus": "plˈʌs", "point": "pˈɔɪnt", "second": "sˈɛkənd", "seconds": "sˈɛkəndz", "seven": "sˈɛvən", "seventeen": "sˈɛvəntˌiːn", "seventeenth": "sˈɛvəntˌiːnθ", "seventh": "sˈɛvənθ", "seventy": "sˈɛvəntɪ", "she": "ʃiː", "six": "sˈɪks", "sixteen": "sˈɪkstiːn", "sixteenth": "sˈɪkstiːnθ", "sixth": "sˈɪksθ", "sixty": "sˈɪkstɪ", "so": "səʊ", "some": "sʌm", "ten": "tˈɛn", "tenth": "tˈɛnθ", "than": "ðɐn", "that": "ðat", "the": "ðə", "their": "ðeə", "them": "ðɛm", "there": "ðeə", "they": "ðeɪ", "third": "θˈɜːd", "thirteen": "θˈɜːtiːn", "thirteenth": "θˈɜːtiːnθ", "thirtieth": "θˈɜːtiəθ", "thirty": "θˈɜːtɪ", "this": "ðɪs", "thousand": "θˈaʊzənd", "three": "θɹˈiː", "to": "tə", "twelfth": "twˈɛlfθ", "twelve": "twˈɛlv", "twentieth": "twˈɛntiəθ", "twenty": "twˈɛntɪ", "two": "tˈuː", "us": "ʌs", "was": "wɒz", "we": "wiː", "were": "wɜː", "who": "huː", "will": "wɪl", "with": "wɪð", "would": "wʊd", "you": "juː", "your": "jɔː", "zero": "zˈiəɹəʊ"};
const LETTER: Record<string, string> = {"a": "ˈeɪ", "b": "bˈiː", "c": "sˈiː", "d": "dˈiː", "e": "ˈiː", "f": "ˈɛf", "g": "dʒˈiː", "h": "ˈeɪtʃ", "i": "ˈaɪ", "j": "dʒˈeɪ", "k": "kˈeɪ", "l": "ˈɛl", "m": "ˈɛm", "n": "ˈɛn", "o": "ˈəʊ", "p": "pˈiː", "q": "kjˈuː", "r": "ˈɑː", "s": "ˈɛs", "t": "tˈiː", "u": "jˈuː", "v": "vˈiː", "w": "dˈʌbəljˌuː", "x": "ˈɛks", "y": "wˈaɪ", "z": "zˈɛd"};
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORD: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth", twenty: "twentieth", thirty: "thirtieth", forty: "fortieth", fifty: "fiftieth" };

/** 0 to 999,999 in words. */
export function cardinal(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
  if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " and " + cardinal(n % 100) : "");
  if (n < 1e6) return cardinal(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? (n % 1000 < 100 ? " and " : " ") + cardinal(n % 1000) : "");
  return String(n).split("").map((d) => ONES[+d]).join(" ");
}
/** 1 → first, 22 → twenty second. */
export function ordinal(n: number): string {
  const w = cardinal(n).split(" "), last = w[w.length - 1];
  w[w.length - 1] = ORD[last] ?? (last.endsWith("y") ? last.slice(0, -1) + "ieth" : last + "th");
  return w.join(" ");
}
const digits = (s: string) => s.split("").map((d) => ONES[+d]).join(" ");

/** Numbers and signs as they are said: "P3" → "P three", "1:23.456" → "one twenty three point four five six", "2nd" → "second". */
export function words(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, ", ").replace(/\u00b7/g, ", ")
    .replace(/\b(\d+):(\d\d)\.(\d+)\b/g, (_m, a, b, c) => `${cardinal(+a)} ${+b < 10 ? "oh " + cardinal(+b) : cardinal(+b)} point ${digits(c)}`)
    .replace(/\b(\d+):(\d\d)\b/g, (_m, a, b) => `${cardinal(+a)} ${+b === 0 ? "" : +b < 10 ? "oh " + cardinal(+b) : cardinal(+b)}`)
    .replace(/\b(\d+)(st|nd|rd|th)\b/g, (_m, a) => ordinal(+a))
    .replace(/\bP(\d+)\b/g, (_m, a) => `P ${cardinal(+a)}`)
    .replace(/#(\d+)/g, (_m, a) => `number ${cardinal(+a)}`)
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/([+\u2212-])(\d)/g, (_m, s, d) => `${s === "+" ? "plus" : "minus"} ${d}`)
    .replace(/(\d+)\.(\d+)/g, (_m, a, b) => `${cardinal(+a)} point ${digits(b)}`)
    .replace(/(\d+)\s*%/g, (_m, a) => `${cardinal(+a)} percent`)
    .replace(/(\d+)\s*km\/h/g, (_m, a) => `${cardinal(+a)} kilometres an hour`)
    .replace(/([A-Za-z])(\d)/g, "$1 $2").replace(/(\d)([A-Za-z])/g, "$1 $2") // Q1 → Q 1, 130R → 130 R
    .replace(/\d+/g, (a) => (a.length > 6 ? digits(a) : cardinal(+a)))
    .replace(/&/g, " and ").replace(/[\/_]/g, " ");
}

const VOWEL = /[aeiouɐɑɒɔəɛɜɪʊʌæ]/;
// a word nobody listed: said by its spelling. Rough, British, understood.
const RULES: [RegExp, string][] = [
  [/^tion/, "ʃən"], [/^sion/, "ʒən"], [/^ture/, "tʃə"], [/^ough/, "əʊ"], [/^igh/, "aɪ"], [/^eigh/, "eɪ"], [/^augh/, "ɔː"], [/^tch/, "tʃ"], [/^dge/, "dʒ"], [/^sch/, "ʃ"],
  [/^ch/, "tʃ"], [/^sh/, "ʃ"], [/^th/, "θ"], [/^ph/, "f"], [/^wh/, "w"], [/^ck/, "k"], [/^ng/, "ŋ"], [/^qu/, "kw"], [/^gh/, "ɡ"], [/^kn/, "n"], [/^wr/, "ɹ"],
  [/^ee/, "iː"], [/^ea/, "iː"], [/^oo/, "uː"], [/^ai/, "eɪ"], [/^ay/, "eɪ"], [/^ei/, "eɪ"], [/^ey/, "eɪ"], [/^oa/, "əʊ"], [/^ou/, "aʊ"], [/^ow/, "aʊ"], [/^oi/, "ɔɪ"], [/^oy/, "ɔɪ"], [/^au/, "ɔː"], [/^aw/, "ɔː"], [/^ie/, "iː"], [/^ue/, "uː"], [/^eu/, "juː"], [/^ew/, "juː"],
  [/^ar/, "ɑː"], [/^er/, "ɜː"], [/^ir/, "ɜː"], [/^ur/, "ɜː"], [/^or/, "ɔː"],
  [/^a(?=[^aeiouy]e$)/, "eɪ"], [/^i(?=[^aeiouy]e$)/, "aɪ"], [/^o(?=[^aeiouy]e$)/, "əʊ"], [/^u(?=[^aeiouy]e$)/, "uː"], [/^e(?=[^aeiouy]e$)/, "iː"],
  [/^c(?=[eiy])/, "s"], [/^g(?=[ei])/, "dʒ"], [/^x/, "ks"], [/^j/, "dʒ"], [/^y(?=[aeiou])/, "j"], [/^y$/, "i"], [/^y/, "ɪ"], [/^e$/, ""],
  [/^a/, "a"], [/^e/, "ɛ"], [/^i/, "ɪ"], [/^o/, "ɒ"], [/^u/, "ʌ"],
  [/^b/, "b"], [/^c/, "k"], [/^d/, "d"], [/^f/, "f"], [/^g/, "ɡ"], [/^h/, "h"], [/^k/, "k"], [/^l/, "l"], [/^m/, "m"], [/^n/, "n"], [/^p/, "p"], [/^q/, "k"], [/^r/, "ɹ"], [/^s/, "s"], [/^t/, "t"], [/^v/, "v"], [/^w/, "w"], [/^z/, "z"],
];
const PLAIN: Record<string, string> = { à: "a", á: "a", â: "a", ä: "a", ã: "a", å: "a", ç: "s", è: "e", é: "e", ê: "e", ë: "e", ì: "i", í: "i", î: "i", ï: "i", ñ: "n", ò: "o", ó: "o", ô: "o", ö: "o", õ: "o", ø: "o", ù: "u", ú: "u", û: "u", ü: "u", ý: "y", ß: "ss" };
/** A word by its spelling. */
export function spell(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z]/g, (c) => PLAIN[c] ?? ""), out = "";
  if (!w) return "";
  if (w.length <= 3 && !/[aeiouy]/.test(w)) return w.split("").map((c) => LETTER[c]).join(" "); // letters with no vowel among them: said one by one
  while (w) {
    let hit = false;
    for (const [re, to] of RULES) { const m = re.exec(w); if (m) { out += to; w = w.slice(m[0].length); hit = true; break; } }
    if (!hit) w = w.slice(1);
  }
  out = out.replace(/(.)\1+/g, "$1"); // doubled letters are one sound
  const i = out.search(VOWEL);
  return i < 0 ? out : out.slice(0, i) + "ˈ" + out.slice(i); // weight on the first syllable
}

export type Lexicon = Record<string, string>;
/**
 * Text to phonemes. lists: the game's own words, most particular first. missing (when given) collects the words
 * that had to be spelt out, so that a test can say which are not listed.
 */
export function phonemes(text: string, lists: Lexicon[] = [], missing?: Set<string>): string {
  const out: string[] = [], src = words(text);
  const re = /([A-Za-zÀ-ÿ]+(?:'[A-Za-z]+)?)|([.,!?;:])|(\s+)|(.)/g;
  const toks: { w?: string; p?: string }[] = [];
  for (let m; (m = re.exec(src)); ) { if (m[1]) toks.push({ w: m[1] }); else if (m[2]) toks.push({ p: m[2] }); }
  const find = (w: string): string | undefined => { for (const l of lists) if (l[w] !== undefined) return l[w]; return BASE[w]; };
  const one = (raw: string): string => {
    const w = raw.toLowerCase();
    let p = find(w);
    if (p === undefined && /^[A-Z]{2,5}$/.test(raw)) p = raw.toLowerCase().split("").map((c) => LETTER[c]).join(" "); // initials
    if (p === undefined && w.endsWith("'s")) { const b = find(w.slice(0, -2)); if (b !== undefined) p = b + (/[sʃzʒ]$/.test(b) ? "ɪz" : /[ptkfθ]$/.test(b) ? "s" : "z"); }
    if (p === undefined && w.length === 1) p = LETTER[w];
    if (p === undefined) { missing?.add(w); p = spell(w); }
    return p;
  };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.p) { if (out.length) out[out.length - 1] += t.p; continue; }
    let p = one(t.w!);
    // "the" before a vowel sound
    if (t.w!.toLowerCase() === "the") { const n = toks[i + 1]; if (n?.w) { const q = one(n.w).replace(/[ˈˌ]/g, ""); if (VOWEL.test(q[0] ?? "")) p = "ði"; } }
    if (p) out.push(p);
  }
  return out.join(" ");
}

/** Phonemes to the numbers a voice takes (Piper's layout: start, each sound followed by a pad, end). Sounds the voice does not have are left out. */
export function ids(ph: string, map: Record<string, number[]>): number[] {
  const out = [...(map["^"] ?? [])], pad = map["_"] ?? [];
  for (const ch of ph) { const v = map[ch]; if (v) out.push(...v, ...pad); }
  return out.concat(map["$"] ?? []);
}
/** Whole sentences, so that a long passage can begin to be heard before all of it is made. */
export function sentences(text: string): string[] {
  return text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]*["')\]]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
}
