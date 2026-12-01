# Voices

`kimi/game`'s `voice` (src/voice.ts) makes speech inside the page: the commentary, the radio and the spoken
screens of Apex Grand Prix. It is made there, and not by the system's speech, for two reasons: what the system
says never passes through the page, so a live stream would be silent; and every computer then sounds the same.

## The voice pack

Four files beside the game (`dist/voice/`, in a desktop app `resources/voice/`):

| file | what | from |
|---|---|---|
| `voice-worker.js` | runs the model, away from the game's own thread | `npm run build` (src/voice-worker.js with onnxruntime-web inside) |
| `ort.wasm` | ONNX Runtime Web (MIT) | `npm run build` copies it from `node_modules` |
| `voice.onnx`, `voice.json` | the speech model and its description | `node tools/voice/fetch.mjs` |
| `NOTICE.txt` | credits and licences: ship it | `node tools/voice/fetch.mjs` |

The model is Piper's `en_GB-vctk-medium` (https://github.com/rhasspy/piper, MIT): 109 speakers in one 77 MB
file, trained on the CSTR VCTK corpus (University of Edinburgh, CC BY 4.0: credit is required, and
`NOTICE.txt` gives it). It is not kept in this repository; `fetch.mjs` takes it from the sherpa-onnx project's
release files and checks it against a known hash. The desktop workflows run it before packaging.

Without a pack (a page on its own, the game inside KimiLM) nothing fails: every line is a caption for as long
as it would have been spoken.

The voices are computer-generated. Say so where a game uses them (Apex Grand Prix does, in Settings).

## Pronunciation

The model takes phonemes, written as eSpeak NG writes British English. The games carry no phonemizer (eSpeak
NG is GPL-3.0). Instead:

1. a game's own words are looked up in a list made once, at development time, by `lexicon.py` (which does use
   eSpeak NG, as a tool; its output, how each word is said, is data):

       pip install espeakng-loader phonemizer-fork
       python3 tools/voice/lexicon.py --scan games/apex-gp/src/talk/*.js … -o games/apex-gp/src/data/lexicon.json \
           games/apex-gp/tools/words.txt --respell games/apex-gp/tools/names.txt

   `--scan` takes every word inside the quotes of those sources; a plain file adds words that the code puts
   together; `--respell` is for names that are not English (`rouge=roozh`).
2. numbers, times, positions and signs are turned into words (src/phonemes.ts);
3. a word found nowhere (a player's own name) is spelt out by rule, which is rough but understood.
   `voice.missing` collects those; a test keeps the commentary's own lines free of them.

## Choosing speakers

`games/apex-gp/src/talk/talk.js` names the speakers used. They were chosen by synthesising commentary
sentences with every speaker and reading them back with a speech recogniser: the ones it understood best.
That measures clarity, not charm; they have not been judged by ear.
