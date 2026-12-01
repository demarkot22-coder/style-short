# The sound: voice, music, effects, mix

Every script here reads `src/films/<name>/` and writes to `public/<name>/` and `out/<name>/`, and takes
`--film <name>`. The ElevenLabs ones read the key from `ELEVENLABS_API_KEY` or a `.env` file in the kit folder,
never print it, and report the credits used. Say the cost and get a yes before each one.

**How the credits are read, and why it matters.** The voice's cost comes from the account history: exact, and only
that call. Music and effects aren't in the history, so their cost is the account counter before and after, re-read
once it has caught up (it lags about a minute: read straight away, every call in the cold test printed "about 0").
That counter is account-wide, so if anything else uses the same key in that minute (another project, another
session), it counts too: report it as an upper bound, and say so.

## The voice

**Your own recording (recommended).** A real voice is what most channels in this style don't have. Record the
script in a quiet room on any decent mic, one take or several joined, then:

```
python scripts/words.py --film <name> path/to/take.wav
```

It converts the take to `public/<name>/voice.wav` and times every word with faster-whisper on the CPU, matched to
`script.txt` so the captions keep your spelling. Free, a minute or two.

**ElevenLabs.** Write `src/films/<name>/voice.json`:

```json
{"voice_id": "<from the ElevenLabs voice library>", "model": "eleven_multilingual_v2",
 "settings": {"stability": 0.4, "similarity_boost": 0.8, "style": 0.35, "use_speaker_boost": true, "speed": 1.18}}
```

then `python scripts/voice.py --film <name>`. Quote the user "up to one credit a character": that's ElevenLabs'
list price for its v2 voices (Flash and Turbo cost half), and some plans pay less (in the cold test, 644 characters
on eleven_multilingual_v2 cost 283). The script reports the exact cost after. Cached: a re-run with the same text
and settings is free.

Pick a voice close to their narrator's kind (the teardown's listen step names it: male, female, age, tone).
**Set the pace with `speed` before the first take**: compare the script's words a minute at the voice's pace with
their words a minute *while talking* (reverse-video's measure), and their talking share. A take that's too fast or
pauses too much can only be fixed with a new take (more credits) or `tighten.py`; the cold test's first take ran at
244 words a minute against their 160 to 202, and with no re-take allowed it never got inside their range.

**Words a minute, then the pauses.** An ElevenLabs take stops after nearly every comma and full stop: the
candle-auction test film's first take talked 83% of the time against its reference's 99%. Slowing the voice with
`speed` stretches those pauses more than the speech (1.18 to 0.91 gave 0.80 times the speech rate and 1.38 times
the pauses), so `speed` can't fix both. Set `speed` from their words a minute *while talking*, then close the
pauses with `tighten.py --close`, aiming the word gaps at about 0.10 s: reverse-video measures pauses with Whisper,
which ends words earlier than ElevenLabs' own timings and hears a 0.22 s gap as a 0.26 to 0.40 s pause.

**Closing the pauses** (`scripts/tighten.py`), only if their narrator never pauses: a dry run prints the stretch per
phrase; `--apply` writes the tightened voice and words and keeps the originals, and lists every time written as
plain seconds in the film's folder (film.ts, index.ts, sound.json) that sat on a word that moved: update them, or
better, write them from the words. It stretches with ffmpeg's atempo, at most `--max` (1.15 by default). On its own
it only fills gaps, so a take that pauses a quarter of the time tops out at about 84% talking. `--close` also
removes what each gap has left (`--gap` for a short gap, `--keep` after a pause over 0.3 s) and moves every later
word earlier: run it on a fresh take, before anything is built on its times. The candle test's re-take went to
98.7% talking and 219 words a minute (theirs 99% and 201 to 222) with `--close --max 1.08 --keep 0.06 --gap 0.05`. Play the result next to `voice_orig.wav` before building on it: in the worked example the first
version of this step used a phase-vocoder stretch that made the voice reverby and robotic, and the numbers all
said it was better. With nobody there to listen, stay at 1.15 or under and list it for the user to hear.

**Tone** (`scripts/tone.py`): the voice's low, presence and air against a reference. Use it to compare, never to
chase: their numbers come from a real mic in a real room. Keep the voice EQ light (`voice_eq` in sound.json, at
most +-3 dB a band) and judge it by ear. Unattended, leave any tone gap bigger than that open and list it for the
user.

## The music bed

One steady instrumental from the first frame to the last, under the voice the whole time.

- `python scripts/music.py --film <name> "<prompt>"`: ElevenLabs Music, about 1,000 credits for a minute in the
  worked example and about 550 for 40 s in the cold test. It asks for the film's length plus 10 s, because a cue
  doesn't hold to its last second even when told to: the cold test's 40 s cue faded in over 2 s and went silent
  at 33 s. It then prints the level of every second, the steady part, and a `music_start` for sound.json that skips
  the fade-in. If the steady part is still shorter than the film, loop it by hand on a bar line with a 0.25 s
  crossfade (the cold test did, for no credits). Write the prompt from the teardown's listen step: its genre, mood
  and instruments in its own words, a tempo and key, and "steady from the first second to the last, no intro, no
  drops, no ending, instrumental".
- Or any instrumental you have the rights to (your own, or CC0 from Openverse or Freesound), as
  `public/<name>/music.mp3`, then `python scripts/music.py --film <name> --check` (free) for the same read-out.
- Check the bed alone with reverse-video's `listen.py` before mixing: if it reads "playful" where theirs reads
  "tense", the prompt is wrong, not the mix.

## Effects

As many as theirs, and no more: count them in the teardown (listen.py's "Added effects" line), and put them where
theirs go. The count varies a lot from channel to channel, so never carry one over from another film.

- `python scripts/sfx.py --film <name> <sound name> "<what it sounds like>" [<name 2> "<desc 2>" ...] [--secs 1.5]`:
  ElevenLabs sound generation, priced by length (about 15 to 20 credits for a 1 to 2 s effect in the cold test).
  Make one, report the credits, then the rest in one run. Give one its own length with `name:secs`
  (`whoosh:1 crowd:1.5`); `--secs` sets the rest.
- Or CC0 effects from Openverse or Freesound (check each one's licence), in `public/<name>/sfx/`.

Each goes in `sound.json` as an event: `[file, when its peak lands (s), the peak's offset in the file (s), gain dB,
trim [from, to] or null, fade-out s]`. Land the peak on the frame the action happens. "When" can be a word, so the
effect follows a new take the way the shots do: `"went"` (the word's start), `"went#1"` (its second saying),
`"went.e"` (its end), each with an offset, `"went+0.12"`. `end` can be `"last+0.45"`. Plain seconds stay put when
the words move.

## The mix

```
python scripts/mix.py --film <name> out/<name>/full1.mp4 out/<name>/full1_mix.mp4
```

The voice, the bed `bed_under` LU under it (never ducked), the effects, mastered by measurement to `lufs` (default
-14) with the true peak under `ceiling_db` (default -1.0 dBTP), re-measured after the limiter until both hold.

**Loudness isn't a style target.** YouTube and Instagram turn every Short down to about -14 LUFS, so a reference
mastered at -9 to -11 plays no louder than ours; matching it only adds limiting. Leave `lufs` at -14 unless the user
asks. Their true peak above 0 dBFS is clipping, not a target.

**Set the bed by measuring, the same way as theirs.** `bed_under` is in LU; reverse-video reports the bed in dB
under the voice on its own meter, and the two don't agree, by an amount that depends on the music file. Start at
20 to 22, mix, run reverse-video's `measure.py --stems on` on the mix, read the bed-under-voice figure, and move
`bed_under` until it sits inside their range. In the worked example `bed_under` 17.7 measured -20.0 dB, inside the
reference's -17.5 to -21.1; on the cold test's music the same 17.7 measured -13.1. The first mixes in the worked
example, set by LUFS alone, measured -30 dB and nobody noticed for 131 rounds. `BED_UNDER=19 python scripts/mix.py
...` tries a level without editing the file. Lowering the bed also lowers listen.py's "music heard" share (the cold
test's bed at -19.4 dB was "heard" 47% of the time, against their 72 to 96%): trade the two, don't chase one.

Then check the whole mix with `measure.py` and `listen.py` against their numbers: music heard (their share of the
time), effects named, mood, the bed. And then the part no number covers: the user plays it out loud.
