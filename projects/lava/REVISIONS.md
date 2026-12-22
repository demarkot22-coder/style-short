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
  The kit's `tighten.py` cuts at the speech model's word times, and those run up to 128 ms late: it had removed the S of
  "See" and the whole of "a".
- **Fix**: `scripts/retime.py` rebuilt from the untouched take in one pass, cutting only inside silence measured in the sound
  (40 cuts, 10.6 s, nothing louder than -71 dB removed). The first word, "He", was about 10 dB quiet: lifted 4.5 dB.
- **Checked**: 227 words, all heard. Talking 98.7% of the time, 1.9 pauses a minute. All shots re-checked on the new times.

## Final render (02:40)

Rendering now; the measured table follows with the finished film.

## Tried and kept out

- **AP-BWE**, a model that rebuilds missing high frequencies: it added almost nothing to this voice.
- **Qwen3-TTS** for the narrator: 181 words a minute against their 201 to 229. VoxCPM2 read at their pace.
- **Two other music takes** and the first version of the second tightening (it clipped words).

## Scores now (Claude scored it, by eye and by measurement)

Follow with the finished film.

## For you to judge

Claude measured the sound; it did not hear it. In this order:

1. **The narrator's tone.** It is dull: s-sounds sit about 18 dB under the vowels and the vowels have nothing above 4.5 kHz
   (their voices measure about 20 dB more "air"). The film keeps it almost as generated, with a light lift of at most 3 dB.
   The same film with a much brighter voice is ready beside it. It is made from the voice's own harmonics, so it could sound
   clearer or it could sound harsh. No cost either way.
2. **The voice itself.** It is synthetic. Your own recording or an ElevenLabs voice can replace it: about 1,200 characters
   for one take. The shots follow the word times, so the film re-times itself, but it needs a new render.
3. **The music**: tense strings and plucked bass, 20 dB under the voice. Two other takes exist.
4. **The effects**: 51 of them, from public-domain clips and synthesis. Loudest moments: the mountain hitting the wall
   and the last word.
5. **The pace**: only silence was cut, but it is relentless, as theirs is.
