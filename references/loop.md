# The loop: rounds until it holds up beside theirs

The worked example went from a rough version 1 to the film in the kit in 133 rounds, over 8 hours, mostly while
nobody watched. Claude scored round 3 at 6 to 9 out of 10 across the six counts and the final at 8.5 to 9. A cold
test on another channel (a fresh Claude, from this skill alone, about 2 hours) ran 39 rounds of about 2.5 minutes
and closed most measured gaps; what it couldn't close was the cast (flat cartoon characters against their soft 3D
people) and a voice take that was too fast. This file is what made those rounds count, and the mistakes that cost
the most time.

## One round

1. **Render** what changed: stills of the frames it touches (`scripts/stills.mjs`), a range if it moves
   (`render.mjs --from --to`), and a full-size, full-quality render with sound every few rounds, so the numbers
   come from the real thing.
2. **Measure ours exactly as theirs was measured**: reverse-video's `measure.py` and `listen.py` on our mix, with
   the same flags and the same stems, in a new work folder for every render (`teardown/work/ours_full7`):
   its `fetch.py` copies the mix in (as for any local file), then `measure.py` and `listen.py` run on that folder.
   Always measure the mix: a render straight from `render.mjs` is silent, and its sound rows come back empty
   without a warning. An older
   reverse-video reuses a folder that already holds a video and returns the last render's numbers without a word;
   a newer one notices the file changed and moves the old folder aside. Compare against the numbers in `STYLE.md`, video by video, not one average:
   their range is the target, and a value inside it is done.
3. **Look**: our frames beside theirs at the same beat, full size, for the keep pile (`PILES.md`); for the yours
   pile, beside the user's own pictures and choices instead (`$PY -I scripts/side.py ours.png theirs.png
   out.jpg`, `--crop` to zoom in on a texture, an outline or a face). Look at the whole film's contact sheet and the
   first 5 seconds frame by frame too. Most of the big gaps in the worked example were found by eye, not by a number:
   a hook that opened on a wide, sacks that read as eggs, a character standing in front of a black wall.
4. **Name the single biggest gap**: what a viewer would notice first, comparing the two. Write it in one line.
5. **Fix that one thing.** One gap a round, so you know what moved the number.
6. **Check** the fix moved what it was meant to and nothing else (colour and brightness especially). A fix that
   doesn't move its number gets undone, not built on.
7. **Log it** in `REVISIONS.md` (format below).
8. **Score** the six counts out of 10 every few rounds: look, motion, edit pace, captions, sound, story. Say
   "Claude scored it": these are Claude's judgement, against the reference for the keep pile and against the user's
   choices for the yours pile, and they drift up. The measured
   table beside them keeps them honest.

Then the next round. Don't stop after one or two; stop when the user's time is up, or when the scores have stopped
moving for several rounds and the biggest gap left can't be closed in code (write down what it is and why).

## REVISIONS.md

```markdown
# <Film>: revision log

The <channel>-style film "<title>" (original story, our cast, our sets). Each round: the gap found against their
videos, the fix, and where it was checked. Their numbers: teardown/ (measured with reverse-video). Ours: the same
measure.py on our renders. Scores are out of 10, the keep pile for closeness to their videos and the yours pile
against our choices in PILES.md: look, motion, edit pace, captions, sound, story.

## Round 12: the hook opens on a wide (09:40 to 09:52)

- **Gap**: their first frame is a mid shot of the character with the story's object (ref 1 0:00); ours opens on a
  full-length wide for 0.4 s before the push in.
- **Fix** (`film.ts`, shot 1): opens at 38 degrees, knees up, the lamp in frame.
- **Checked**: `out/<name>/r12_hook.jpg` (the first 2 s at 10 fps, beside theirs).

## full4 (rounds 10 to 13), measured 10:05
| Measure | Theirs | full3 | full4 |
...
```

Keep the times (from the files' timestamps). Put a measured table after every full render, and a "Scores now"
section with the open gaps at the end, rewritten as they change.

## Rules that saved hours (and what breaking them cost)

- **The same meter, the same stem, the same settings.** The music bed sat 6 to 10 dB too quiet for 131 rounds
  because our mix set the bed by one meter (LUFS) and the teardown measured theirs with another (reverse-video's
  bed-under-voice). A number measured a different way only looks like a gap, or hides one. Measure ours with the
  tool that measured theirs.
- **Full size.** Every grade trim set on half-size drafts was off at full size: snow, motes and glints are sized in
  pixels, so they cover four times the frame on a small render and it reads brighter and sharper.
- **Per second, not per video.** An average hides a dark opening and a flat middle. A per-second (or per-3-second)
  profile of brightness and cut rate found the dark first 9 seconds that the film's mean said was fine.
- **Check the colour after any picture change.** Ink lines, lit windows, lanterns, soot, a moon moved into a corner:
  each changed the measured brightness and blacks. Re-measure, re-trim the grade in `frame()`'s global trim, and
  move brightness with **gamma**, not exposure: exposure sits before the tone curve, which flattens it (in the cold
  test x0.92 exposure moved brightness only from 0.608 to 0.593). Lift sets the blacks.
- **Keep the original of anything processed**: the voice take, the music, any effect. Name the processed copy, keep
  the raw one beside it, so a change can be undone in seconds.
- **Don't let a number decide how it sounds.** Matching their voice-tone numbers with EQ, and closing the voice's
  pauses with a phase-vocoder stretch (rubberband), both moved the numbers the right way and made the voice reverby
  and robotic. Their numbers were measured on a real mic'd voice; ours was a generated one. A voice or music change
  that only a number asked for waits for the user to hear it.
- **As many effects as theirs.** Count theirs in the teardown (listen.py's "Added effects") and match the count and
  the places, under the music. The count varies a lot from channel to channel, so never carry one over from
  another film: a mix with far more than its reference reads as busy.
- **Tried and kept out is a result.** Log the things that didn't work and why, so a later round doesn't try them
  again.
- **Loudness is not a gap.** The platforms turn every Short down to about -14 LUFS; a reference mastered louder plays
  no louder. Leave the master at -14 LUFS, -1 dBTP (`references/sound.md`).

## Which numbers to trust

reverse-video measures ours and theirs the same way, but some rows move when nothing that matters changed. From the
cold test, on the same picture with only the music bed changed:
- **Steady, trust them:** brightness, blacks, whites, saturation, cuts a minute, shot lengths, the camera-move
  shares, caption words, hold and position, words a minute, talking share, pauses, loudness and true peak.
- **Noisy, read them with care:** "cuts on a word start" (96% to 82% from a bed change alone: Whisper's word times
  move with the music under them), "music heard" (it falls as the bed goes down, so it trades against the bed level),
  effects named (each call is a model's guess: count patterns, not single calls).
- **Cuts a minute counts more than your cuts.** reverse-video's detector also calls a cut on a camera move under
  about 0.7 s, on the light switching in one frame inside a move, on someone vanishing in front of the lens, and on
  a camera that swings 100 degrees or more. A join that looks smooth on stills a few frames apart can still count:
  check it with `$PY -I scripts/cutspots.py <work folder> <time>` (the detector's score frame by frame) on the
  measured render. `join()` in the starter's film.ts avoids all four.
  A second film found three more: a whip pan whose turn eases to a stop either side of the cut reads as two cuts
  (the frame after the cut barely moves, so the whip-in becomes its own peak; motion blur at quality 1 changed
  nothing), while a whip that turns fastest at the cut reads as one; a lamp's bloom vanishing in one frame as the bulb
  leaves the picture; and a character placed on one frame rather than walked in.
  And three more: a dissolve between two very different looks (a bright close-up into a dark room) counts twice,
  because the colour histogram swings on every frame of the fade (a dissolve between two lit places counted once); a
  big object moving fast inside a close frame (a block turning over and leaving the top of the frame in eight frames)
  counts as a cut, so stand the camera back while it moves; and nothing else does. Check a suspect stretch before the
  full render with `$PY -I scripts/cutscore.py <test render>` (the same detector on any clip).
  The other way round too: dissolves sit near the detector's line, so a change to either side of one (rain over
  the outgoing shot, motion blur on the move into it) can drop it from the count. In the second film's final two
  dissolves fell under the line and cuts a minute went 17.3 to 13.6 with five fewer counted, three of them false.
  Before logging a drop in cuts as a fix, find each vanished cut with `cutscore.py` on both renders and say which
  were real place changes.
- **Element motion** (what moves once the camera move is taken out) is measured on 160 px grey frames, per shot,
  then the median of the shots. Small movement doesn't register: papers stirring a centimetre on a board, a bulb
  swinging a few degrees (0.0125 to 0.0132), measured nothing. Rain over the whole frame and people crossing it do.
  Clean, flat-shaded frames also score lower than painted, busy ones for the same move (theirs score 0.02 to 0.03 on
  a plain push-in), so detail and element motion rise together. Check a change on a short test render with
  `$PY -I scripts/emotion.py <clip> [start end]`, which matches measure.py's per-shot numbers.
- **Detail** (how busy the sets are): `$PY -I scripts/detail.py <video>` on theirs and ours, at full size. Use the
  edge-pixel share; the Laplacian compares the encoder and the engine more than the set (YouTube frames about 1,000,
  our renders about 50 to 70). It is a median over one frame a second, so find the plain seconds first (`fps=1`
  frames through `scripts/edges.py`) and dress the wides that are under their floor: a close-up of one object stays
  plain however it is dressed, and theirs have soft close-ups too.
- **Don't render two things at once on a CPU.** Without a GPU every render shares the cores: stills or a test clip
  beside a long render made its motion-blur frames four times slower. Work on the next round in a copy of the project
  while a render runs, check it on stills between renders.
- A value inside their range is done. Don't spend rounds on a noisy row's last few points.

## Running unattended

Most rounds run with nobody watching. Two kinds of change have to wait for a human:
- **The voice and the music.** Stretch the voice no more than 1.15 (`tighten.py --max`; `--close` moves every word
  after the first gap, so use it only before the film is built on the take), keep the voice EQ within
  +-3 dB a band, and change music only for a measured level or a mood listen.py names. Anything past that goes on
  the list below, with the numbers, not into the film.
- **The script.** A re-take (a new voice call) costs credits and changes every word time. If the pace or the ending
  needs one, list it with its cost; don't spend it unasked.

Keep a "For you to judge" list at the end of `REVISIONS.md`: every voice or music change, every gap that needs a
re-take, and what each would cost. The hand-back starts from it.

## What Claude can't hear or see

Claude reads numbers about sound (loudness, tone, the bed's level, what CLAP and AudioSet call it); it doesn't hear
it. It sees frames, not motion as a viewer does. So:

- Every round that changes the voice or the music says so in the log, and the hand-back lists them for the user to
  play out loud against version 1.
- A strip of frames (reverse-video's `strips.py`) is how to judge an animation's timing, not one still.
- When Claude's eyes and a number disagree, run a strip and say which one to trust and why.

## Where the time goes

In the worked example most of the 133 rounds were picture (light, grade, sets, the cast, camera moves), each 2 to
15 minutes. Full renders with motion blur are the slow part: render ranges and stills while working, and the whole
film only every few rounds. If a usage limit stops the run, the log is how the next session picks up: read
`REVISIONS.md` first, then the open gaps.
