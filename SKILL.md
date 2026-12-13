---
name: style-short
description: "Make an animated Short in the style of any channel, from three of its videos and your own idea, then improve it on its own in rounds for hours. Tears the style apart with the reverse-video skill, sorts what it finds into two piles (keep their rules: pace, story shape, captions, camera; make the rest yours: characters, world, colours, fonts, music) and asks the user for their own before building, writes an original story in that format (never their lines, characters or footage), builds every frame in code (three.js 3D scenes inside Remotion, from a starter kit of flat cartoon characters in painted 3D sets with a flying camera, ink lines and one-word captions), then loops: render, measure against theirs with the same tools, look at the frames side by side, fix the biggest gap, log it, score it, repeat. Use when someone wants a video 'in the style of' a channel, a 3D story Short like the ones going viral, to recreate a style with their own story, or says 'run the overnight loop'. The worked example (an original 54 s Short) ships in the kit."
---

# Style Short

Three links of a channel and your own idea in, a finished Short in that channel's style out, improved by Claude
in rounds while you're away. Built from one real night: 132 rounds over 8 hours (and one more for the voice once a
person listened), from a rough version 1 to the film in the kit (Claude scored it 8.5 to 9 out of 10 on every
count). Everything that night taught is in this
skill, so the next one starts where that one ended.

**Learn the style, never the video.** The story, the characters, the places and every line are new. Their
structure, pace, camera grammar, captions and sound design are what we learn (the keep pile); the characters, the
world, the colours, the fonts, the music and the voice are the user's own (the yours pile, step 3). Nothing of theirs (footage, music,
characters, logos, lines) goes into the film.

## What it needs

- **Claude Code**, on a plan that can run for hours (the night ran across more than one 5-hour usage window).
- **The reverse-video skill** (github.com/kelano86/reverse-video), installed with its setup done: it measures
  their videos and ours the same way. Look for it in `~/.claude/skills/reverse-video` or the project's
  `.claude/skills/reverse-video`. If it's missing, stop and ask the user to install it first. This skill uses its
  `fetch.py`, `measure.py`, `listen.py`, `strips.py` and `compare.py`. The music bed and effect measures need Demucs
  (its setup notes say how); without it, say that those rows fall back to the mix.
- **Node 18+ and ffmpeg** on the PATH. Python 3.10+ for the sound scripts (reverse-video's venv works: it has
  faster-whisper, numpy, opencv and Pillow).
- **One Python for everything.** On Windows, `python` usually finds the system interpreter, not the venv. Set it
  once and use it for every script in this skill and in reverse-video:
  reverse-video's own venv, in the folder it's installed in:
  `PY=~/.claude/skills/reverse-video/.venv/Scripts/python.exe` (Windows) or
  `PY=~/.claude/skills/reverse-video/.venv/bin/python` (Mac and Linux), or the same under the project's
  `.claude/skills/reverse-video`. Run it as `$PY -I scripts/<name>.py`. Every `$PY` in this skill and its references means this one.
- **ElevenLabs** (optional): the user's own key in `ELEVENLABS_API_KEY` or a `.env` in the project folder, for a
  generated voice, music and effects. Without it: the user records the narration (recommended) and brings music
  and effects they have the rights to.
- A GPU, ideally: every render is WebGL. On Windows the kit renders through ANGLE (the GPU). Without one (a cloud
  container), `REMOTION_GL=swangle` renders on the CPU, slowly: on 4 cores about 2.5 s a frame at quality 0 and 8 s
  at quality 1, so an 80 s film is about 1.7 hours at quality 0 and 6 at quality 1. See `references/engine.md`.

## Costs: say them, then wait for a yes

Never spend credits silently. Before any ElevenLabs call, tell the user what it costs and wait for a yes:
- the voice: up to one credit a character (ElevenLabs' list price for v2 voices; some plans pay less, and the cold
  test paid 283 for 644 characters);
- music: about 1,000 credits a minute (about 550 for 40 s in the cold test);
- effects: priced by length, about 15 to 20 for a 1 to 2 s effect: make one and report it before the rest.

Added up, a 60 s film costs about 1,500 credits (voice about 500, music about 900 at full length, effects about 100),
and a voice re-take about 500 more. Under a smaller budget, ask for a shorter music cue and loop it on a bar line
(`references/sound.md`), or bring a bed the user has the rights to.

After each call, report what it cost. `voice.py` reads the exact cost from the account history. `music.py` and
`sfx.py` read the account counter once it has caught up (about a minute); it's account-wide, so report it as an
upper bound and say so. Claude's own time is the other cost: say up front that this runs for hours, and that the
first render will be rough.

## The steps

### 1. Set up the project

Make a new folder for this video (never inside the skill), copy `kit/` into it **without** any `node_modules`,
`out` or `work` folder in it, and install the project's own packages (`<skill>` is this skill's folder, `<project>` the new one, which may
already exist and be empty):

```
$PY -I -c "import shutil,sys; shutil.copytree(sys.argv[1], sys.argv[2], dirs_exist_ok=True, ignore=shutil.ignore_patterns('node_modules','out','work','__pycache__'))" <skill>/kit <project>
cd <project> && npm install
npm run typecheck                            # the kit compiles
node scripts/stills.mjs 450 --id Mill       # the worked example renders: the setup works
```

Never copy the skill's own `node_modules` across (a plain `cp -r` does): a clean-up of the project could then
delete the skill's packages. The first still downloads Remotion's headless browser (about 130 MB), once. If npm reports vulnerabilities and
suggests `npm audit fix --force`, don't run it: it moves Remotion off the version the kit is pinned to.

Look at `out/stills/f0450.png`. If it's black or the render times out, fix the GL setup before going on
(`references/engine.md`, "Rendering").

### 2. Take their style apart

Run reverse-video on all three links (its SKILL.md: fetch, measure, listen, look, strips), one work folder each
under `<project>/teardown/` (its own steps may name another place for teardowns: use this one), then its
`compare.py` across the three. Later, measure every render of ours in a new work folder: a reused one can hand back
the last render's numbers. Three videos, not one: a trait in all three
is the style, a trait in one is that video's topic.

Then write `<project>/STYLE.md`, the targets the loop measures against, each tagged measured or seen:
- **Story shape:** the beat map, the hook (what's on screen and said in the first second), the turn, the
  ending. How long, how many words a minute, how much of the time the narrator talks.
- **Picture:** brightness, blacks, saturation, palette, detail (`$PY -I scripts/detail.py <video>`: the share of
  edge pixels above the captions, theirs and ours the same way), light frames.
- **Edit:** cuts a minute, shot lengths, dissolves (length in frames), snap zooms, how the camera moves
  (handheld share, push-ins, flights), what every establishing shot contains.
- **Captions:** words at a time, position, size, font (closest open match), colour, outline, lead on the voice.
- **Sound:** the bed (genre, mood, how far under the voice), effects a minute and which, the voice's tone,
  loudness and true peak.
- **The world:** characters (drawn or 3D, proportions, outlines), sets (drawn texture or clean), in-world text.

Show the user the five things that most define the style, in a few lines, before moving on. **Say plainly what
the kit can't match.** Its cast are flat cartoon characters (a 2D rig standing in 3D sets). If their characters
are 3D people, the film can measure like theirs and still not look like theirs: the cold test matched a 3D channel
on brightness, colour, pace, captions and sound, and Claude scored its look 4 out of 10. Say it now, not at the
hand-back.

### 3. Two piles: keep their rules, make the rest yours (ask first)

Read `references/yours.md`. Sort everything in `STYLE.md` into two piles and show them to the user:
- **Keep, what makes their videos work:** the pacing, the story shape, how fast the narrator talks and how much,
  the captions' timing, a camera that's always moving, the mix and the finish. The loop matches these to theirs.
- **Yours, what makes their videos theirs:** the characters, the world, the colours, the fonts, the music and the
  voice. These change.

Then **ask the user for their own** in the yours pile, one short question each, before writing the story or
building anything: their characters, their world, a palette or a picture they like, a caption font (open fonts
only), the music's mood, and whose voice. Pictures from any image tool are welcome. For anything left blank, offer
three suggestions clearly unlike theirs and let them pick. Never fill the yours pile from their videos. Write both
piles to `<project>/PILES.md`.

If the user wants a study first (their look too, to prove the teardown caught the rules), build it, label it a
study that's never posted, and rebuild it in the user's look before anything goes out (`references/yours.md`).

### 4. Write an original story in their format (show it first)

Read `references/story.md`. Pick an idea with the user (theirs, or three of yours to choose from), for the
characters and world in `PILES.md`, then write the narration to their beat map and word rate, sized to their
typical length. Show the script with its word count and the length it will run, and **wait for the user's OK before
building**. Save it to
`src/films/<name>/script.txt`.

### 5. The voice

- **The user's own recording (recommended):** a human voice is the touch AI channels don't have. They record
  the script (any decent mic, a quiet room), drop the file in, and `$PY -I scripts/words.py --film <name> <file>`
  times every word locally for free.
- **ElevenLabs:** pick a voice that suits their narrator (ask the user, or suggest two), write
  `src/films/<name>/voice.json` with a `speed` that puts the script at their words a minute *while talking*
  (`references/sound.md`), say the cost, then `$PY -I scripts/voice.py --film <name>`. Measure the take before
  building on it: a take that's too fast needs a re-take, which costs credits again.
- Measure the take's pauses too, not only its pace: an ElevenLabs take stops after nearly every comma, and slowing
  it with `speed` makes those stops longer. If their narrator never pauses and ours does, `scripts/tighten.py
  --close` closes the gaps on the fresh take, before anything is built on it (`references/sound.md`), and lists the
  times in the film that moved. **Listen first**: in the worked example this was the change that broke the voice (see
  `references/loop.md`, "What Claude can't hear"). With nobody to listen, keep to `--max 1.15` and list it.

### 6. Build version 1

Read `references/engine.md`. Copy `src/films/starter` (the template: one place, a day and a night look, four shots)
to `src/films/<name>`, add it to `src/films/index.ts`, and replace the world, the cast and the shot list with the
new story's, locked to the words' times. The cast, the places, the palette, the fonts and the music come from the
yours pile in `PILES.md`; the pace, the cuts, the camera and the captions' timing from the keep pile. Borrow from `src/films/mill` (the finished worked example) for rooms,
lamp light, camera paths and effects. Keep the machinery (looks, shots, camera paths, joins, dissolves, motion blur,
the ink pass, the grade). Cut less than once a line: their films cut 5 to 21 times a minute, a shot per line about
36, so join shots into camera moves with `joinAt` (`references/engine.md`, "The camera"). Write every time from the
words (`W`, `at()`, word times in `sound.json`), never as raw seconds, so a re-take moves the whole film. Then:

- the captions: set `captions` in the film's `index.ts` from the teardown (words a caption, position, lead, font,
  size; `src/Captions.tsx` has the options and the cold test's three-word setting);
- music: `$PY -I scripts/music.py --film <name> "<the user's mood and genre from PILES.md>"` (cost first), or a bed the user
  has the rights to, as `public/<name>/music.mp3` (then `--check` it); set `music_start` if it suggests one;
- effects, as many as theirs and where theirs go (`scripts/sfx.py`, cost first, or CC0 files), listed in
  `sound.json`; start `bed_under` at 20 to 22;
- render at full size, mix, and keep it as version 1:
  `node scripts/render.mjs --id <Id> --name v1 && $PY -I scripts/mix.py --film <name> out/<name>/v1.mp4 out/<name>/v1_mix.mp4`.

Show the user version 1 next to one of their videos and say plainly where the gaps are. It will be rough.

### 7. The loop

Read `references/loop.md` and follow it. Each round: render, measure ours with reverse-video exactly as theirs
was measured, look at our frames beside theirs at full size, name the single biggest gap, fix that one thing,
log the round in `REVISIONS.md` (the gap, the fix, the numbers before and after), score it out of 10 on look,
motion, pace, captions, sound and story. Then the next round.

The loop closes gaps on the keep pile against theirs, and judges the yours pile against the user's choices and
pictures in `PILES.md`. A round never moves a yours-pile item (a colour, a character, a font, the music) towards
theirs, even when a number would.

Keep going for as long as the user said (ask before starting: "until I'm back", or a number of hours). Don't
stop after one or two rounds. Stop when the time is up, or the scores have stopped moving for several rounds and
the biggest gap left can't be closed in code (say what it is). Aim for a 9.5.

Running unattended, the voice, the music and the script wait for the user: no stretch past 1.15, no EQ past
+-3 dB a band, no re-take. Each one that's needed goes on a "For you to judge" list at the end of `REVISIONS.md`,
with its numbers and cost (`references/loop.md`, "Running unattended").

### 8. Hand it back

- The final film with sound, version 1 beside it, and the scores' history from `REVISIONS.md`.
- The "For you to judge" list, with what each item would cost.
- The honest gaps: what still doesn't match, with the numbers.
- **What the user has to judge by ear and eye:** the voice and the music, played out loud, against version 1
  and against their video. Claude measured them; it didn't hear them.
- The two piles, with where each item landed: the keep pile beside their numbers, the yours pile beside the
  user's choices.
- Suggest the user's own spin: their own voice on it, their own story ideas, and another look for the same film
  (`references/yours.md`, "Rebuilding a finished film in a new look").

## Rules

- Original story, cast and places, every time. Never their footage, lines, characters, logos or music.
- Two piles: keep their rules, make the rest yours. Ask for the user's own before building, and never move the
  yours pile back towards theirs.
- Costs said before spending, credits reported after.
- Measure ours with the same tool, the same settings and the same stem as theirs.
- Measure at full size; half-size drafts lie about brightness and sharpness.
- Keep the original of anything processed (the voice take, the music), so any change can be undone.
- No number decides how the voice or the music sounds. A change that moves the sound to match their numbers
  waits for the user's ears.
- One gap per round, logged. A fix that doesn't move its number gets undone, not stacked on.
