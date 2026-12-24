# Flying machine

A 66-second vertical cartoon short: a young inventor, a town that laughs at him, and a flying machine.
Built on this repo's kit. The film is in `src/films/doubted/`:

- `script.txt`, `words.json`: the narration and the time of every word
- `film.ts`: the shots, camera and acting, all timed from the words
- `world.ts`, `looks.ts`: the places, the machine, and the light
- `public/doubted/voice.wav`: the voiceover

`PILES.md` has the story choices, `STYLE.md` the style measurements it aims for.

## Rebuild it

```bash
npm install
npm install --no-save playwright
npx playwright install chromium
bash scripts/final.sh v1
```

Needs Node, ffmpeg and bash. The film lands in `out/doubted/flying-machine.mp4`. It took about 50 minutes on a 4-core
machine with no graphics card. A piece that's already rendered is skipped: delete `out/doubted/v1/pNN.mp4` to redo it.

Quick look at any moments (seconds), at 40% size: `node scripts/peek.mjs out/look 0.4 0 3.2 23 55`

If `scripts/words.py` fails with `metadata_errors`, install an older audio library: `pip install "av<17"`.
