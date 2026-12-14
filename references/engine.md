# The engine: how a film is built

Every frame is drawn in code: a three.js scene rendered into a Remotion composition, at 1080x1920 and 30 fps.
The kit ships two films. `src/films/starter` is the template: one place, one actor, four shots, 8.5 s, in a day
look (`StarterDay`) and a night look (`StarterNight`), about 650 lines in all. `src/films/mill` ("Why flour mills
banned lanterns", 54 s, about 4,400 lines) is the worked example: what a finished film looks like, and where to
borrow from (its looks, camera paths, snap zooms, effects). A new film starts as a copy of the starter; the engine
underneath stays.

## The layout

```
kit/
  src/
    Root.tsx          one Remotion composition per film in films/index.ts
    Film.tsx          FilmPlayer: runs a film's engine each frame, draws captions and speed lines on top
    Captions.tsx      from words.json, styled per film (FilmDef.captions: words a caption, position, lead, font;
                      pairUnder pairs a quick word with the next, for a one-word reference that shows two now and then)
    SpeedLines.tsx    comic speed lines for a few panic beats (the film's `bursts`)
    types.ts          FilmDef, FilmEngine, Word, Burst
    films/
      index.ts        FILMS: the list Root makes compositions from
      starter/        the template: film.ts (shots, W, join, the Film class), looks.ts (DAY, NIGHT, ROOM, the trim), world.ts
      mill/
        index.ts      the FilmDef: id, duration, words, bursts, voice, create
        film.ts       looks, camera helpers, the word-time table W, SHOTS, class Film (frame, dispose)
        world.ts      the sets: buildWorld(scene) and the props, lights and lantern timings
        script.txt    the narration
        voice.json    the ElevenLabs voice and settings
        words.json    every word's start and end in seconds (made by voice.py or words.py)
        sound.json    the music bed, the effects and where they land, for mix.py
    engine/
      core.ts         the renderer: passes, ink, depth of field, bloom, motion-blur accumulation, dissolves, grade
      cast.ts         Actor: the flat cartoon character, drawn on a canvas, placed as a billboard
      paint.ts        painted surfaces for the sets, and canvasTexture for in-world text
      sky.ts          the night sky dome, moon and clouds
      fx2.ts          Snow, Motes, FlourCloud, Spark, Flames, RuinEmbers
      vfx.ts          buildBlast (a building exploding), PuffSystem, Debris, Embers, Rain, Flash
      fireball.ts     a raymarched fireball for explosions of any size
      util.ts         easing, rng, noise1, keyed
  public/<film>/      voice.wav, music.mp3, sfx/*.wav
  scripts/            render, stills, measure helpers and the sound scripts (each takes --film <name>)
  out/<film>/         renders and mixes
```

## Starting a new film

1. Copy `src/films/starter` to `src/films/<name>`. In its `index.ts` keep one FilmDef with a new `id` (the
   composition name, e.g. `Lighthouse`) and `Film.create(canvas, o, 'day')` or `'night'`; add it to
   `src/films/index.ts`.
2. Write `script.txt`, make the voice (`scripts/voice.py` or `scripts/words.py`): that replaces `words.json` and
   writes `public/<name>/voice.wav`. Add `voice: '<name>/voice.wav'` and the `captions` style to the FilmDef.
3. In `film.ts`, rewrite the `W` table with `at('<word>')` (it throws if a word isn't in words.json): one entry per
   beat you cut on, and `end` about 0.45 s after the last word. Every shot's `a` and `b` and every action time
   refers to `W`, so a new take means updating `W` and nothing else moves.
4. Replace `world.ts` with the story's sets (build everything once in `buildWorld`, return what shots change,
   export the spots shots aim at), design the cast (`new Actor({...})` per character) and write the shots. Adjust
   or add a `Look` in `looks.ts` for each place: the starter has `DAY`, `NIGHT` and `ROOM` (a lamp-lit room, mill's
   `INT_LIT`); mill also has `INT_DARK` (a dark room) and `MACRO` (close-ups). Join shots into camera moves
   (`joinAt`, below) so the film doesn't cut on every line.
5. `npx tsc --noEmit`, then `node scripts/stills.mjs <first frame of each shot> --id <Id>` before rendering
   anything long.

Keep the machinery: the `Look` fields, the `Shot` fields, the camera helpers, `frame()`'s motion blur and
dissolves, the ink pass and the final grade. They are the hours the worked example spent getting the look right.

**Traps found building the starter:**
- The sky (`engine/sky.ts`) draws a mountain range with mill's castle on it (`uRanges`): set it to 0 for any other
  world. Day mode is `stars`, `moon` and `bands` at 0 with a blue gradient (the starter's `DAY.sky`).
- The moon's light and the moon's disc are set apart: the light from the look's `keyDir` and the night environment,
  the disc from the sky's `uMoonDir`. To put a front wall in shade, put the moon behind the set.
- The cast are canvas billboards and aren't lit by the scene: night reaches them only through the look's `tint`.
- Painted grass and cobbles ignore `base`; only `tint` changes them, and it only darkens.
- A light-coloured set wants less exposure at night than mill's (1.15 for dark stone and snow; 0.8 on pale plaster).
- The frame is narrow (at a vertical fov of 52, about 15 degrees either side): stage things in depth, not side by side.
- Textures need UVs in metres (`boxUVs`, `planeUVs`); `ExtrudeGeometry`'s side UVs turn brick courses 90 degrees.
- `core.collect(scene)` runs after the whole scene is built; a fov change needs `updateProjectionMatrix()`.

## Shots

A film is a list of `Shot`s, each with a time span and a function of time for the camera and the action:

```ts
{
  id: 'the keeper climbs the stairs',   // a name you'll recognise in the logs
  a: W.climbs, b: W.top,                // seconds
  dissolve: true,                       // comes in on a dissolve (else a cut); D = 9 frames
  flyIn: false,                         // the camera flies through a wall: the grade blends over 0.3 s
  look: INT_LIT,                        // light, fog, ink, bloom and grade for this place
  cam: (t) => ({ pos, tgt, fov }),      // where the camera is at time t
  act: (t, f) => f.put('keeper', V(0, 0, 0), { face: 'determined', arms: 'lantern', walk: t * 1.6 }),
  shutter: 0.5,                         // optional: frames of motion blur (else adaptive: blur only on fast moves)
  hand: 0.4,                            // optional: handheld wobble strength (1 = default)
  aperture: 0.6,                        // optional: depth of field (0 off)
  grade: (t) => ({ exposure: 1.1 }),    // optional: a per-shot grade on top of the look's
}
```

- **Looks** (the starter's `DAY`, `NIGHT` and `ROOM`, a lamp-lit room; mill's `EXT` outside at night, `INT_DARK` a
  dark room, `INT_LIT` a lamp-lit room, `MACRO` close-ups) hold
  the place's light: hemisphere sky and
  ground colours, environment light, the moon, fog, the clear colour, a colour tint, ink strength, bloom, the
  grade, and how much snow, motes and light shafts. Make a new look by spreading one: `{ ...INT_LIT, fog: '#...' }`.
- **The grade** (`Grade` in core.ts): exposure, lift (the black floor), liftTint (the colour the blacks lift to),
  gain, sat, warm, flash, contrast, gamma. `frame()` applies a global trim on top of every shot's grade: that trim
  is where the film's measured brightness and blacks get matched to the reference, on full-size renders only.
  Move brightness with **gamma** (after the tone curve) and the blacks with **lift**; exposure sits before the tone
  curve, which flattens it (x0.92 exposure moved the cold test's brightness from 0.608 to only 0.593).
- **A dissolve** renders both shots into their own buffers, grades each, and mixes them on screen, like an
  editor's crossfade. Keep dissolves for place changes, at the reference's length.

## The camera

- `move(t, a, b, p0, p1, ease)`: a straight move between two points.
- `bez(t, a, b, p0, control, p1, ease)`: a curved move through a control point (flights).
- `keyPath([{t, pos, tgt, fov}, ...])`: one continuous camera through keyframes (Catmull-Rom paths, monotone
  timing, no jerks at the joins). This is how a long take travels from place to place without a cut.
- `drift(p, t, k)`: a slow gimbal drift. `handheld(cam, t, k)`: a small aim and roll wobble at 2 to 6 Hz, the same
  angle near or far. `shake(cam, t, t0, amp, decay)`: an impact shake that dies away.
- Snap zooms are a fast `fov` change on a steady frame, eased with `easeSnap`; cap their blur with `shutterMax`
  so faces still read mid-snap.
- `join(A, B, at, blend, lift, turn)` and `joinAt(shots, id, at, ...)` (the starter's film.ts): two shots as one
  camera move, the way to cut less. A cut on every line measured 36 cuts a minute in a test film against the
  reference's 5.5 to 21. Inside the move the cast switch places and the whole look and grade blend. Keep `blend` at
  0.7 to 1.4 s, `lift` to crane over heads, `turn` only when the two aims are 100 degrees or more apart. The comment
  above `join()` lists what the cut detector still counts as a cut; check joins with `scripts/cutspots.py` on the
  measured render, never on stills.

## The cast

`new Actor(spec)` with a `CastSpec`: body and shirt colours, hat (`flatcap`, `tophat`, `cap`, `beanie`, `none`),
hat colour, hair, height in metres, belly, mustache, apron, scarf, waistcoat, stripes, dots, blush, a seed.
The character is drawn on a 2D canvas (ink outlines, a big round head, stick limbs) and stood in the 3D world as a
billboard facing the camera, so it lights and fogs with the set.

Each frame, `f.put(who, position, pose, flip?)` places one and draws its `Pose`:
- `face`: neutral, smug, determined, angry, laugh, shock, worried, blow, smirk, sleepy
- `arms`: down, hips, point, up, lantern, cross, hammer, blow, belly, flail, coin, shrug, grope, fan, cough, raise,
  hang, match, knock; `armsFrom` and `armsK` ease from one to another (arms move, they never snap). `coin` is a
  plain gold coin; `coinMark` stamps something on it (mill's is '$': check it fits the place and the century)
- `turn`, `look` (pupils), `bob`, `lean`, `tilt`, `shake`, `walk` (cycle phase), `blink`, `emanata` (the cartoon
  stress lines), `soot`, `squash` (landings), `talk` (lip sync over the face's expression), `breath` (cold breath)
- `talk` takes a mouth shape a frame: 1 closed smile, 2 small open, 3 teeth, 4 "O". For speech use the starter's
  `mouth(t)`, which changes shape every 2 frames on the words. Holding 3 and 4 reads as shouting, and 3 held, a row
  of square teeth, reads as gritted teeth or a stitched mouth at phone size: keep held open shapes for a shout.

Design your own cast for every film. The rig's look (big white head, thick ink, small textured torso) is the style;
the characters are yours.

## The sets

- `paint(kind, opts)` gives a painted material: brick, plaster, cobbles, tiles, wood, stone, burlap, grass, slabs.
  Options: base colour, seed, rough, bump, grime (darker near the ground), tint, rotate, scale. Use `boxUVs` and
  `planeUVs` so the pattern keeps its real size on any box or plane.
- `canvasTexture(w, h, draw)` draws anything in 2D (a sign, a newspaper, a tally, a poster) to put in the world.
  In-world text is how the reference names the story's key nouns: use Inter (`px Inter`), shipped in the kit.
  Two traps from the cold test: the worked example's `sign()` is a fixed 0.42 m plane, too big for a close shot
  (size it to the camera's distance); and depth of field reads the depth buffer, so anything drawn with
  `depthWrite: false` (signs, glows, labels) is blurred as if it were the background behind it. Give labels
  `depthWrite: true`, or keep them out of shots with depth of field.
- **Depth of field is off unless a shot sets it** (`aperture`, default 0). If the reference blurs backgrounds on
  close-ups, set an aperture on those shots (the starter films show one).
- Particles and effects (fx2, vfx, fireball) are built for the worked example's snow, flour, fire and blast;
  reuse them or write your own in the same pattern (an object with an update per frame). `Flames` follows its
  mesh's position, rotation and scale, so a flame can ride on a group (a candle burning down).

## Rendering

```
node scripts/stills.mjs 0 75 150 --id <Id> [--quality 1] [--nocaps]   # chosen frames as PNGs: the quickest look
$PY -I scripts/sheet.py out/stills out/sheet.jpg                         # a contact sheet of them
node scripts/render.mjs --id <Id> --name draft1 --from 0 --to 300       # a range, for a quick look at motion
node scripts/render.mjs --id <Id> --name full1                          # the whole film, full size, motion blur
$PY -I scripts/mix.py --film <name> out/<name>/full1.mp4 out/<name>/full1_mix.mp4
npx remotion studio                                                      # scrub it live (slow on big scenes)
scripts/render_chunks.sh <Id> v2 [quality] [chunk] [concurrency]         # the whole film in chunks that survive a restart
$PY -I scripts/q1_ranges.py <frames> 4.3-4.8 11.0-11.3 > out/<name>/ranges.txt   # quality 1 only in these windows (s)
node scripts/render_mixed.mjs --id <Id> --name final --ranges out/<name>/ranges.txt   # render them (one bundle), join
$PY -I scripts/cutscore.py out/<name>/draft1.mp4 [start end]              # the cuts reverse-video's detector would count
$PY -I scripts/edges.py out/stills                                       # edge pixels of stills, as detail.py measures
$PY -I scripts/emotion.py out/<name>/draft1.mp4 [start end]              # element motion on a clip, as measure.py does
```

- `--id` is required on both scripts. `render.mjs` writes to `out/<id in lower case>/`, the film's folder name by
  convention; if yours differs, pass `--film <folder>` so the mix finds it. A failed render prints `RENDER FAILED`
  and exits non-zero: chain the mix after it with `&&` so a failure stops there.
- The first render downloads Remotion's headless browser (about 130 MB), once.
- Renders go through Chrome's ANGLE backend on the GPU (`remotion.config.ts`, `chromiumOptions.gl = 'angle'`).
  If frames come out black or time out, check the GPU drivers first; `--concurrency 1` halves the memory.
- No GPU (a cloud container): `REMOTION_GL=swangle` before `node scripts/...` renders through SwiftShader on the CPU.
  On 4 cores: a still about 30 s, quality 0 about 2.5 s a frame, quality 1 about 8 s. Render a long film with
  `render_chunks.sh` (each chunk is its own file, a restart skips the ones on disk) and run it under `nohup`.
  Every chunk bundles `src/` again (`render_mixed.mjs` bundles once, at its start), so don't edit `src/` while
  `render_chunks.sh` runs: work in a copy of the project (`src`,
  `package.json`, `tsconfig.json`, `remotion.config.ts`, with `node_modules` and `public` linked) and copy back after.
- Without a GPU, quality 1 everywhere costs three times the hours. `q1_ranges.py` and `render_mixed.mjs` put it
  only where motion blur shows (whips, joins, a thrown prop) and quality 0 elsewhere. Motion blur doesn't stop
  a whip counting as two cuts: check a whip or a join with `cutscore.py` on a short test render first
  (`references/loop.md`). The second film's final, 2,388 frames with 253 at quality 1, took 2 h 56 min on 4 cores
  with nothing else running: quality 0 at 2.4 to 4.4 s a frame, quality 1 at 7.5 to 26 s (rain and blur cost most).
  Running stills or a test beside it made quality 1 four times slower: render alone.
- `--quality 0` is one subframe a frame: fine for stills and layout. `--quality 1` renders each shot's motion blur
  and is what you measure.
- Measure full-size renders only (`--scale 1`, the default). Small renders look brighter and sharper.

## Conventions in the code

- Comments say why a value is what it is, with the round that set it: `// round 94: 7 to 9 frames, the top of the
  reference's 5 to 9`. Keep doing that: the next round needs to know what not to undo.
- "the reference" is the channel being studied, and "ref 1" to "ref 4" are its videos in the teardown, with a time
  (`ref 2 0:12`). In the worked example they are the four videos it was measured against; in yours, your three.
