#!/usr/bin/env python3
"""Pronunciations for the words a game speaks (development only; nothing here ships).

The voices (Piper, en_GB) take phonemes, written the way eSpeak NG writes British English. The games carry no
phonemizer: they look each word up in a list made here, once, and fall back to simple spelling rules for a word
that is not in it. This tool makes that list.

    pip install espeakng-loader phonemizer-fork
    python3 tools/voice/lexicon.py words.txt out.json            # one word a line
    python3 tools/voice/lexicon.py --scan a.js b.js -o out.json [more-words.txt] [--respell names.txt]
                                                                  # every word inside the quotes of some sources

eSpeak NG is GPL-3.0; it is used here as a tool and is not part of the games. What it prints for a word (how the
word is said) is kept as data.
"""
import sys, re, json
import espeakng_loader
from phonemizer.backend.espeak.wrapper import EspeakWrapper
EspeakWrapper.set_library(espeakng_loader.get_library_path()); EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
from phonemizer.backend import EspeakBackend

BK = EspeakBackend("en-gb-x-rp", preserve_punctuation=False, with_stress=True)
def say(words):
    out = BK.phonemize(list(words))
    return [o.strip().replace(" ", "") for o in out]

# words that are said lightly inside a sentence (what eSpeak gives them in running speech)
WEAK = {"a": "ɐ", "an": "ɐn", "the": "ðə", "to": "tə", "of": "ɒv", "and": "and", "for": "fɔː", "from": "fɹɒm", "at": "at", "as": "az", "is": "ɪz", "are": "ɑː", "was": "wɒz", "were": "wɜː",
        "has": "hɐz", "have": "hav", "had": "hɐd", "can": "kan", "will": "wɪl", "would": "wʊd", "that": "ðat", "than": "ðɐn", "but": "bʌt", "or": "ɔː", "his": "hɪz", "her": "hɜː", "him": "hɪm",
        "them": "ðɛm", "us": "ʌs", "you": "juː", "he": "hiː", "she": "ʃiː", "we": "wiː", "it": "ɪt", "its": "ɪts", "in": "ɪn", "on": "ɒn", "by": "baɪ", "with": "wɪð", "be": "biː", "been": "biːn",
        "there": "ðeə", "their": "ðeə", "this": "ðɪs", "they": "ðeɪ", "into": "ˌɪntə", "so": "səʊ", "if": "ɪf", "who": "huː", "some": "sʌm", "do": "duː", "does": "dʌz", "am": "am", "i": "aɪ", "my": "maɪ", "your": "jɔː", "our": "aʊə", "me": "miː"}

def scan(paths):
    words = set()
    for p in paths:
        text = open(p, encoding="utf8").read()
        for lit in re.findall(r'"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|\'(?:[^\'\\\n]|\\.)*\'', text):
            lit = re.sub(r"\$\{[^}]*\}", " ", lit[1:-1])
            for w in re.findall(r"[A-Za-zÀ-ÿ]+(?:'[a-z]+)?", lit): words.add(w.lower())
    return words

def main():
    a = sys.argv[1:]
    if a and a[0] == "--scan":
        o = a.index("-o"); words = scan(a[1:o]); out = a[o + 1]
        extra = [x for x in a[o + 2:] if x != "--respell" and a[a.index(x) - 1] != "--respell"]
        for p in extra: words |= {w.strip().lower() for w in open(p, encoding="utf8") if w.strip() and not w.startswith("#")}
    else:
        words = {w.strip().lower() for w in open(a[0], encoding="utf8") if w.strip() and not w.startswith("#")}; out = a[1]
    # names that are not English: said by a respelling ("rouge=roozh"), one a line, in a file named after --respell
    respell = {}
    if "--respell" in a:
        for line in open(a[a.index("--respell") + 1], encoding="utf8"):
            if "=" in line and not line.startswith("#"): k, v = line.strip().split("=", 1); respell[k.strip().lower()] = v.strip()
    words |= set(respell)
    words = sorted(w for w in words if re.fullmatch(r"[a-zà-ÿ]+(?:'[a-z]+)?", w))
    ipa = say([respell.get(w, w) for w in words])
    lex = {w: (p if w in respell else (WEAK.get(w) or p)) for w, p in zip(words, ipa) if p}
    json.dump(lex, open(out, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    print(f"{len(lex)} words -> {out}")

if __name__ == "__main__": main()
