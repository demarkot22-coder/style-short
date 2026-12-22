# Why He Watered a Volcano

A 62 second vertical Short, made with the kit in this repo. The story, cast, sets, music and effects are made by code or by
free models on one machine; the narrator is an ElevenLabs voiceover, which isn't in the repo. `STYLE.md` holds the measured
style, `PILES.md` what we kept and what is ours, `REVISIONS.md` every round, the final numbers and what is left to judge by ear.

## Render it again

Put the voiceover at `public/lava/voice_orig.mp3`, then:

```bash
npm install
```

```bash
bash scripts/sound.sh
```

```bash
node scripts/render.mjs --id Lava --name final
```

```bash
python3 scripts/mix.py --film lava out/lava/final.mp4 out/lava/lava.mp4
```

No graphics card needed. Faster on several cores, in place of the render command (needs Playwright; 38 minutes on four cores):

```bash
python3 scripts/frames.py Lava out/lava/final 4
```

```bash
bash scripts/encode.sh out/lava/final out/lava/final.mp4
```

## Another voiceover

It has to say `script.txt` word for word. This times every word, trims the pauses and rebuilds the sound; then render again.

```bash
bash scripts/new_voice.sh voiceover.mp3
```

## Change it

| What | Where |
|---|---|
| The words | `src/films/lava/script.txt`, then a new voiceover |
| How long the pauses stay | `STOP`, `COMMA` and `BEAT` in `scripts/retime.py` |
| Shots, camera, staging | `src/films/lava/film.ts`: every time in it is a word, so the film follows the voice |
| The cast's clothes and faces | `src/films/lava/looks.ts` |
| Colours and light | `src/films/lava/looks.ts` and `sky.ts` |
| Caption lettering and spacing | `captions` in `src/films/lava/index.ts` |
| Effects and when they land | `scripts/cues.py`, which writes `sound.json` |
| Music level along the story | `scripts/bed.py` |

After any change to the sound: `bash scripts/sound.sh`, which runs every step in order.

## Where things came from

- **Story**: based on Heimaey, Iceland, 1973, when a town saved its harbour by hosing seawater on lava. Real: the threatened
  harbour, the cooled lava holding, an earth wall that was overrun, 43 pumps, a piece of the crater wall riding the lava towards the
  harbour. Invented: the fisherman, the mayor, their bet, the watering can and the timing. The video never names the place.
- **Voice**: an ElevenLabs voiceover. Only its pauses are trimmed and its level evened out; no word is cut, stretched or re-toned.
- **Music**: ACE-Step 1.5 (MIT), made for this film.
- **Effects**: public-domain (CC0) clips from FSD50K, trimmed and layered, and some made from scratch.
- **Fonts**: Libre Franklin and Inter (SIL Open Font License, texts in `public/fonts`).
