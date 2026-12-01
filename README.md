# Style Short: a free skill for Claude Code

Give Claude three videos from a channel you like and your own idea. It works out their style as numbers, keeps the
rules that make it work, asks you for your own characters, world, colours, fonts and music, writes an original story
in their format, builds every frame in code (three.js scenes inside Remotion), and then improves the film on its
own in rounds for as long as you leave it: render, measure against theirs, look at the frames side by side, fix the
biggest gap, log it, repeat.

It comes from one real run: 132 rounds over 8 hours (and one more for the voice once a person listened), from a
rough version 1 to the 54-second film that ships in the kit as the worked example (an original story, "Why flour
mills banned lanterns"). Every lesson from that run is
written into the skill. Made by [FreshStack](https://freshstack.ai).

**It learns the style, never the video.** The story, the characters, the places and every line are new. Nothing of
theirs (footage, music, characters, logos, lines) goes into your film. A copy is just a copy: people already have
their channel, and YouTube doesn't pay for videos that look mass-produced from one template.

## What it does

1. **Takes their style apart** with the [reverse-video](https://github.com/kelano86/reverse-video) skill: cuts a
   minute, shot lengths, how much of the time the narrator talks, the music under the voice, colour, camera moves,
   captions, sound effects. Three videos, so it can tell their style from one video's topic.
2. **Sorts it into two piles** and asks you for yours before it builds anything. Keep: what makes their videos
   work (the pacing, the story shape, how fast the narrator talks, the captions' timing, a camera that never stops).
   Yours: what makes them theirs (the characters, the world, the colours, the fonts, the music and the voice). Drop
   in pictures of a look you like, from any image tool, or let it suggest three options unlike theirs.
3. **Writes an original story** for your characters and world, to their beat map and word rate, and shows you the
   script before building.
4. **Voices it**: your own recording (recommended, timed locally for free) or ElevenLabs on your key.
5. **Builds version 1** from the starter kit: flat cartoon characters on a 2D rig standing in painted 3D sets, a
   camera that flies between places, ink outlines, motion blur, dissolves, one-word captions, a music bed and a few
   effects.
6. **Loops**: each round fixes one measured or seen gap and logs it in `REVISIONS.md` with the numbers before and
   after, and Claude scores the film on look, motion, pace, captions, sound and story. It matches the keep pile to
   theirs and never moves the yours pile back towards theirs.
7. **Hands it back** with version 1 beside the final, the score history, the gaps left, and the things only you can
   judge: how the voice and the music sound.

## What you need

- [Claude Code](https://claude.com/claude-code), on a plan that can run for hours (the worked example's run went
  past more than one usage window).
- The [reverse-video](https://github.com/kelano86/reverse-video) skill, installed and set up (it does the
  measuring, of their videos and of yours).
- Node 18 or newer and ffmpeg (with ffprobe) on your PATH, Python 3.10+ (reverse-video's venv has everything the
  scripts need: faster-whisper, numpy, Pillow).
- A GPU. Every frame is WebGL (the kit hasn't been tried without one); on Windows it renders through ANGLE.
- Optional: an [ElevenLabs](https://elevenlabs.io) API key as `ELEVENLABS_API_KEY` in your environment or a `.env`
  file in the project folder, for a generated voice, music and effects. Costs: up to one credit per character of
  narration (ElevenLabs' list price; our test paid 283 for 644 characters), about 1,000 for a minute of music, and
  about 15 to 20 per short effect: about 1,500 for a 60 s film. Claude says the cost and waits for your yes before
  every call, then reports what it really cost. Check ElevenLabs' terms for commercial use on your plan. Without a
  key, record the narration yourself and bring music and effects you have the rights to.

## Install

In the Claude Code app, paste this (it installs reverse-video too, which this skill needs):

> Install these two skills and set them up from their READMEs: https://github.com/kelano86/reverse-video and https://github.com/kelano86/style-short

Or install it yourself: set up [reverse-video](https://github.com/kelano86/reverse-video) from its README first
(this skill stops without it), then:

```bash
git clone https://github.com/kelano86/style-short ~/.claude/skills/style-short
```

If Claude installs any programs for you (Git, Node, ffmpeg, uv), restart Claude Code afterwards so it finds them.

Then, in Claude Code, in a new empty folder:

> Make a Short in the style of [channel]: [link 1] [link 2] [link 3]. My idea: [one line]. Run the loop until I'm back.

Claude follows `SKILL.md`: it copies the kit into the folder, installs it, checks the worked example renders, then
tears down the three videos and shows you the script before it builds anything.

To see the worked example first: copy `kit/` somewhere, `npm install`, then `npx remotion studio` and open `Mill`.
The first render downloads Remotion's headless browser (about 130 MB), once. If npm reports vulnerabilities and
suggests `npm audit fix --force`, don't run it: it moves Remotion off the version the kit is pinned to.

## What's in it

```
SKILL.md              the steps Claude follows
references/
  engine.md           how a film is built: shots, looks, the camera, the cast, the sets, rendering
  loop.md             one round, the REVISIONS.md log, and the rules that saved hours
  story.md            from their beat map to an original script
  yours.md            the two piles, what to ask for, and how to rebuild a finished film in a new look
  sound.md            voice, music, effects and the mix
kit/                  the starter kit (Remotion 4 + three.js)
  src/films/starter/  the template a new film starts from: one place, one actor, four shots (two joined into one
                      camera move), by day and by night, plus a lamp-lit room look
  src/films/mill/     the worked example: a finished 54 s film, to borrow looks, rooms and camera moves from
  scripts/            render, stills, side-by-side frames, contact sheets, detail, cut checks, voice, words,
                      tighten, music, sfx, mix
```

## Honest limits

- Version 1 is rough. The film gets good in the rounds, and the rounds take hours.
- Claude measures sound; it doesn't hear it. In the worked example, two changes that moved the voice's numbers the
  right way made it sound robotic. Listen to the voice and the music yourself before you post.
- The kit is built for one look: flat cartoon characters in painted 3D sets. Your colours, fonts, music, places and
  costumes fit straight in; a whole new kind of character or set (felt puppets, low-poly people) is new engine code,
  which Claude writes from your pictures (`references/yours.md`), and that takes longer. Other styles mean writing new parts of
  the engine, which Claude can do, but that's the long part of the job. We tested it cold on a channel whose
  characters are soft 3D people: in about two hours the film matched their brightness, colour, pace, captions and
  sound, and still didn't look like theirs, because of the cast (Claude scored the look 4 out of 10). Claude tells
  you this at the start when it applies.
- A voice take that's too fast can only be fixed with a new take. Claude sets the pace before the first one, but
  check it.
- The worked example ships its picture, script and word timings. Its voice, music and effects aren't included, so it
  renders silent until you make your own sound.

## Licences

- This skill and the kit: MIT (see `LICENSE`).
- [Remotion](https://www.remotion.dev/license) has its own licence: free for individuals and small teams, and
  companies above its size limit need a company licence. Check it before you use the kit for a business.
- [three.js](https://github.com/mrdoob/three.js): MIT.
- Fonts in `kit/public/fonts`: Inter and Archivo Black, both under the SIL Open Font License (the licence files are
  beside them).
