# Why He Watered a Volcano: revision log

A Short in the style of the three reference videos: original story, our cast, our sets. Each round: the gap found, the
fix, and how it was checked. Their numbers come from `teardown/` (measured with reverse-video), ours from the same
`measure.py` on our own renders. Times are from 22 December 2026 (UTC).

## Version 1: the story in stills (01:12 to 01:43)

- **Gap**: lava far too bright, the hero half out of frame, two shots overlapping, steam hiding everything, and a banner
  that looked like a real country's flag.
- **Fix**: lava glow and framing re-tuned, the overlap removed, the flag redrawn as a yellow fish on waves. Seven shots were
  re-staged because they didn't read: the street, the doorstep, the pumps, "Mine's taller", the breakaway piece, the finale.
- **Also fixed**: a hole in the lava field seen from the air; the sliding mountain's path doubled back and threw the camera.
- **Checked**: every shot in stills, then the whole film at one frame every 0.9 s.

## Draft 1 (01:45 to 02:03), whole film at half size with sound

- **Daylight**: theirs is deep saturated blue with real shadow, ours was milky. Darker day skies, less fill light, shadow
  sides on the steam. Brightness 0.403, blacks 0.123, whites 0.85, all inside their range.
- **Clouds**: were soft smudges, now painted, inked shapes.
- **Captions**: nothing stays up for less than 0.16 s; very short words join the next one.
- **Finale**: the moment the lava turns towards the mayor's wall was easy to miss. Wider, so the lava and the mayor who
  hasn't noticed share one frame.
- **"Gets to work on a real plan"**: the mayor now rides a bulldozer, with a driver in the cab.
- **Music**: one take of three, picked by the mood a listening model heard. It dips for the doorstep gag and "stops dead" and
  builds into the finale.
- **Effects**: an audio model was asked to name each effect blind. The laugh read as applause, the knocks and the motors as
  bubbles, the crash as steam. Rebuilt from better public-domain clips; those now read as what they are.

## Draft 2 (02:15), measured 02:22 (`teardown/work/ours_d2`)

- **Caption lettering** (02:13): theirs is a heavy Franklin with a solid black rim, about 6% taller than ours. Same kind of
  letter now (Libre Franklin Black, open licence), same rim, same height.
- **"He's growing a wall"** (02:13): the caption covered his face and the volcano had left the frame. New camera.
- **Cloud and steam edges** (02:17): stair-stepped at full size. Redrawn with smooth edges.
- **Water cannons** (02:18): the big jets rose from bare ground. Five cannons on stands now, fed from the main pipe.
- **Pauses** (02:20): we talked 93.5% of the time with 15.7 pauses a minute, they talk 98 to 100% with 0 to 4.5.
  Second tightening, no word sped up.
- **Peak** (02:22): -0.6 dB after encoding, theirs -2. The ceiling is now -1.8.

## Clipped words (02:35 to 02:40)

- **Gap**: a speech model misheard "See", "a piece" and "goes looking" in our tightened voice, but not in the untouched take.
  The kit's `tighten.py` starts each phrase exactly at the word's listed time. That suits ElevenLabs' own timings, but the
  times of a free voice or a recording come from a speech model and ran up to 128 ms late here: it had removed the S of
  "See" and the whole of "a".
- **Fix**: `scripts/retime.py` rebuilt from the untouched take in one pass, cutting only inside silence measured in the sound
  (40 cuts, 10.6 s, nothing louder than -71 dB removed). The first word, "He", was about 10 dB quiet: lifted 4.5 dB.
- **Checked**: 227 words, all heard. Talking 98.7% of the time, 1.9 pauses a minute. All shots re-checked on the new times.

## Voice tone (02:27 to 02:44)

- **Seen**: the generated voice has almost no energy above 4.5 kHz.
- **Done**: only a lift of at most 3 dB in the film, as `loop.md` asks. The bigger change is a second sound version
  (`sound_alt.json`), on the list for you at the end.

## Final render (02:40)

1906 frames, 40 minutes on four processor cores, then every frame opened and checked. The encoded file was measured with the
same tool as the references:

| | rail | oil | cart | with the first voice | final film, your voice |
|---|---|---|---|---|---|
| Length | 65.2 s | 64.6 s | 66.9 s | 63.5 s | 62.1 s |
| Shots, cuts a minute | 8, 6.4 | 20, 17.6 | 9, 7.2 | 16, 14.2 | 19, 17.4 |
| First cut | 3.73 s | 1.3 s | 2.07 s | 2.3 s | 2.47 s |
| Brightness | 0.438 | 0.395 | 0.441 | 0.424 | 0.426 |
| Black floor, white | 0.139, 0.788 | 0.084, 0.931 | 0.157, 0.815 | 0.104, 0.886 | 0.106, 0.885 |
| Saturation | 0.465 | 0.585 | 0.388 | 0.597 | 0.597 |
| Captions | 1 word, 0.25 s, 70.5% down | same | same | 1 word, 0.25 s, 70.4% down | 1 word, 0.25 s, 70.4% down |
| Caption height | 4.38% | 4.37% | 4.27% | 4.58% | 4.68% |
| Words a minute | 201 | 229 | 215 | 218 | 222 |
| Talking | 99.7% | 99.8% | 98.1% | 98.2% | 98.6% |
| Pauses over 0.25 s, a minute | 0 | 0.9 | 4.5 | 4.7 | 5.8 |
| Loudness, range, peak | -14.1, 3.2, -2.2 | -14.0, 2.4, -2.1 | -14.1, 2.9, -2.0 | -14.0, 2.3, -3.1 | -13.9, 2.8, -1.9 |
| Music under the voice, present | -20.0 dB, 96% | -21.8 dB, 91% | -16.8 dB, 94% | -20.5 dB, 92% | -21.2 dB, 86% |
| Effects a minute, against the voice | 17.5, -6 dB | 20.4, -11 dB | 47.5, -4 dB | 20.8, -4.3 dB | 15.5, -7 dB |

The last column is the film with your voiceover: 1864 frames, 38 minutes. A little outside their range: saturation, caption
height, pauses, how often the music is heard, and the effects a minute, since they now dip under soft words. No black, frozen
or silent stretch.

## Late fixes, on the finished picture

- **Candle wax** (03:06): the first puddle showed before the drip reached it, and poked through the holder like crumpled paper.
  It now swells where and when the drip lands. 16 frames redrawn; the frames on both sides are identical to before.
- **Effects too loud** (03:28 to 03:43): they sat 0.5 dB under the voice where theirs sit 4 to 11, the biggest hits 5 dB over
  it, and the last crash covered the end of "mayor's", the punchline. All effects down 3 to 5 dB; the crash keeps its boom on
  the picture, its crackle waits for the word to end; the trickle stops before it. Music up 1.5 dB to stay in their range.
- **Captions of two words** (03:47): the words ran together ("Thelava"). Their gap is 24 to 27 px at 1080 wide, ours was 22
  with a thicker outline. Now 29 to 30, which leaves the same clear space between the outlines. 365 frames redrawn.
- **Ghost smoke** (03:54): a frame drawn straight after a jump could show faint smoke from pumps that hadn't landed yet. The
  smoke now asks for this frame's pumps, not the last one's. One delivered frame had it, at a few per cent strength.
- **Colours from `render.mjs`**: it wrote full-range BT.601, which some players show with shifted colours. BT.709 now.
- **Checked**: all 227 words heard in the finished files, music and effects included. Every redrawn frame compared with the
  one it replaced: nothing outside the caption moved.

## Your voiceover (08:56 to 09:54)

- **In**: an ElevenLabs read of the same 227 words, 70.8 s. It talks 85% of the time, with 25 pauses a minute and 18 breaths.
- **Pauses**: `retime.py` rewritten to work from the sound of any voice. For every pause it finds where the last word really
  ends and the next really begins, and takes out the silence and the breath between. It tells a breath from a soft f, th or h by
  the dip that follows a breath. 34 cuts, 8.9 s out, no word touched: all 227 still heard.
- **Word times**: the speech model put some words up to 0.4 s off around pauses. "Because" was 0.26 s early, which would have
  moved the film's first cut. Corrected from the sound, then checked against a second timing: 90% of words within 0.06 s.
- **Voice**: its tone is untouched, apart from rumble below 60 Hz. A light 2:1 levelling, and the two quietest lines up 2 dB.
- **Effects**: they had been levelled against the voice before that levelling, so they came out 5.6 dB too loud. Fixed, and they now
  dip for a moment under 16 softly spoken words. The s of "mayor's", the punchline, stands 30 dB clear.
- **Picture**: nothing restaged. Every shot, caption and effect follows the words, and the film is 1.4 s shorter.

## Tried and kept out

- **AP-BWE**, a model that rebuilds missing high frequencies: it added almost nothing to this voice.
- **Qwen3-TTS** for the narrator: 181 words a minute against their 201 to 229. VoxCPM2 read at their pace.
- **Two other music takes** and the first version of the second tightening (it clipped words).

## Scores now (Claude scored it, by eye and by measurement)

| Look | Motion | Edit pace | Captions | Sound | Story |
|---|---|---|---|---|---|
| 7.5 | 8.5 | 9 | 9 | 8 | 8.5 |

- **Look**: side by side it belongs with them, but their sets carry finer texture (grass, gravel, rigging). The first thing to
  improve with more time.
- **Sound**: up half a point for your narrator. Every number is in their range or next to it, but Claude can't hear it.

## For you to judge

Claude measured the sound; it did not hear it. In this order:

1. **The trimmed pauses.** Every breath is gone and the narrator hardly stops, as in the references. If a spot feels rushed,
   `STOP`, `COMMA` and `BEAT` at the top of the cut list in `retime.py` set how long the pauses stay. It needs a new render.
2. **The music**: tense strings and plucked bass, about 20 dB under the voice. Two other takes exist.
3. **The effects**: 51 of them, from public-domain clips and synthesis. Loudest moments: the mountain hitting the wall
   and the last word.
