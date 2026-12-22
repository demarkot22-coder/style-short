# Why He Watered a Volcano

A 63 second vertical Short, made with the kit in this repo. The story, cast, sets, voice, music and most of the mix are made by
code or by free models on one machine. `STYLE.md` holds the measured style, `PILES.md` what we kept and what is ours,
`REVISIONS.md` every round, the final numbers and what is left to judge by ear.

## Render it again

```bash
npm install
```

```bash
node scripts/render.mjs --id Lava --name final
```

```bash
bash scripts/sound.sh
```

```bash
python3 scripts/mix.py --film lava out/lava/final.mp4 out/lava/lava.mp4
```

No graphics card needed. Add `--sound=sound_alt.json` to the last command for the version with the brighter narrator.

Faster on several cores: one preview server per core, each on its own port and its own part of the 1906 frames, then
`encode.sh` in place of the render command. The film was made this way, in 40 minutes on four cores.

```bash
node scripts/lab.mjs --port 7788
```

```bash
curl "localhost:7788/range?film=Lava&from=0&to=476&w=1080&q=1&out=out/lava/final&resume=1"
```

```bash
bash scripts/encode.sh out/lava/final out/lava/final.mp4
```

## Change it

| What | Where |
|---|---|
| The words | `src/films/lava/script.txt`, then a new `public/lava/voice_orig.wav` and `python3 scripts/words.py` |
| Shots, camera, staging | `src/films/lava/film.ts`: every time in it is a word, so the film follows the voice |
| The cast's clothes and faces | `src/films/lava/looks.ts` |
| Colours and light | `src/films/lava/looks.ts` and `sky.ts` |
| Caption lettering and spacing | `captions` in `src/films/lava/index.ts` |
| Effects and when they land | `scripts/cues.py`, which writes `sound.json` |
| Music level along the story | `scripts/bed.py` |

After any change to the sound, or a new voice: `bash scripts/sound.sh`, which runs every step in order.

## Where things came from

- **Story**: based on Heimaey, Iceland, 1973, when a town saved its harbour by hosing seawater on lava. Real: the threatened
  harbour, the cooled lava holding, an earth wall that was overrun, 43 pumps, a piece of the crater wall riding the lava towards the
  harbour. Invented: the fisherman, the mayor, their bet, the watering can and the timing. The video never names the place.
- **Voice**: VoxCPM2 (Apache 2.0), from a written description, no real person's voice.
- **Music**: ACE-Step 1.5 (MIT), made for this film.
- **Effects**: public-domain (CC0) clips from FSD50K, trimmed and layered, and some made from scratch.
- **Fonts**: Libre Franklin and Inter (SIL Open Font License, texts in `public/fonts`).
