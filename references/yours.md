# Make it yours: two piles

A copy of a channel is just a copy. People already have their channel, so a second one gives viewers no reason to
watch, and YouTube doesn't pay channels whose videos look mass-produced from one template. So the skill sorts
everything the teardown found into two piles, and asks the user for their own before it builds anything.

## The two piles

**Keep: what makes their videos work.** These are the rules, and the loop matches them to theirs.

| Keep | Measured as (from `STYLE.md`) |
|---|---|
| The pacing | cuts a minute, shot lengths, joins and flights, dissolve lengths |
| The story shape | the beat map, the hook in the first second, the turn, the ending, the length |
| The narrator's pace | words a minute while talking, how much of the time they talk |
| The captions | words at a time, how long each holds, the lead on the voice, position and size (not the font) |
| The camera | how much of the time it moves, push-ins, flights between places, handheld share |
| The mix | how far the bed sits under the voice, effects a minute, loudness |
| The finish | detail, contrast and motion blur: the quality bar, not the colours |

**Yours: what makes their videos theirs.** These change, and the loop never moves them back towards theirs.

| Yours | Ask for |
|---|---|
| The characters | who they are and what they look like |
| The world | where and when the stories happen: the places, the century, the weather |
| The colours | a palette, or a picture whose colours they like |
| The fonts | the caption font and any in-world lettering (open fonts only) |
| The music | the mood and genre, or a track they have the rights to |
| The voice | their own recording (recommended), or an ElevenLabs voice unlike their narrator |

## Asking (before the story, before any build)

After the teardown, show the two piles with their values filled in for the keep pile and theirs for the yours
pile, then ask for the user's own, one short question each. Offer three suggestions for anything they leave
blank, each clearly unlike theirs (another place and time, a palette from the opposite side of the colour wheel, an
open font of another family, music of another genre), and let them pick. Never fill the yours pile from their
videos.

Pictures are the quickest way to say a look. The user can drop in images of characters, places or a whole style,
drawn by any image tool (the video behind this skill used ChatGPT) or found in their own work. Read the palette,
the shapes, the materials and the line from each one, and write them into the pile.

Write the answers to `<project>/PILES.md`: the keep table with theirs as the target, and the yours table with
theirs beside the user's choice, so every later round can see both. The story (step 4 in `SKILL.md`) is written
for the user's characters and world.

**A study first, if they want one.** The video behind this skill matched the channel's look too, on purpose, to
prove the teardown had caught the rules: like an art student copying a painting in a museum, you copy to learn and
never sell the copy. If the user asks for that, build the film in their look, label every file `study`, say it's
not for posting, then rebuild it in the user's look (below) before anything goes out.

## Rebuilding a finished film in a new look

Once a film works, the same story can wear any look: same shots, same camera, same timing, same voice, a
different frame. This is how the video got three looks of one film.

1. **Get concepts.** Ask the user for a few images of completely different looks for one frame of the film (any
   image tool will do), or describe three and let them choose. Keep the two they like most.
2. **Change the whole frame, not just the cast.** A new cast on the same sets and grade reads as the same film in
   new colours: in the video's tests, felt puppets on the old world looked "exactly the same" as the first new
   look. Change the cast, the materials of the sets, the palette and the grade together.
3. **Build the look as a layer over the same film.** Copy the film to a new folder and keep its story, shots,
   camera paths and word times. Write a new cast class with the same interface as `Actor` (`put`, the same poses),
   a pass over the built world that swaps its materials (flat shading, new colours from the concept, a new paper or
   paint texture), and a new grade. Base colours from a concept usually need darkening (about x0.6) under the
   film's grade, or they blow out.
4. **Re-measure the keep pile.** Cuts a minute, caption timing, talk time and the mix shouldn't move with the
   look. If one did, the swap broke something: fix it before judging the look.
5. **Show the looks side by side** (`scripts/side.py`), and let the user choose. A look is a taste call: Claude
   builds and measures it, the user decides.

Traps from the video's look tests:
- A stop-motion look (characters posed on twos) has to step from the frame's own time, not the motion-blur
  subframe's, or a fast move shows the puppet twice.
- Motion-blur subframes before frame 0 have a negative time: any index taken from the time needs a positive
  modulo.
- Close-ups were framed for the first cast's head size. A cast with smaller heads needs its close-ups pushed in.
- A heavy new world can time out on the first frame of a full render: render with fewer tabs at once
  (`--concurrency 4`) and a longer timeout.
- Rebuilding shapes as low-poly is safe only for the ones whose geometry still matches their parameters. A shape
  that was bent or moved after it was made turns into a blob.

## Rules

- The yours pile is never filled from their videos, and a round never moves it towards theirs.
- The keep pile is measured against theirs; the yours pile is judged against the user's choices and pictures.
- Their characters, places, logos, lines, music and fonts never go into the film, in any look.
