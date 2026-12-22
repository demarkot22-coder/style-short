#!/bin/bash
# Rebuilds the whole soundtrack from the untouched voiceover and the raw music, in about a minute.
#   bash scripts/sound.sh [python]      (python needs numpy and scipy; ffmpeg on the PATH)
# The voiceover isn't in the repo: put it at public/lava/voice_orig.mp3 (or .wav) first. Writes out/lava/mix.wav, and
# words.json, which the picture is timed by: the same voiceover always gives the same times.
set -e
cd "$(dirname "$0")/.."
PY=${1:-python3}; V=public/lava
if [ ! -f $V/voice_orig.wav ]; then
  [ -f $V/voice_orig.mp3 ] || { echo "Put the voiceover at $V/voice_orig.mp3 first."; exit 1; }
  ffmpeg -v error -i $V/voice_orig.mp3 -ac 1 -ar 44100 $V/voice_orig.wav
fi
$PY scripts/retime.py --apply | tail -1
$PY scripts/ride.py
$PY scripts/cues.py | sed -n 2p
$PY scripts/bed.py $V/music_orig.mp3 | tail -1
$PY scripts/mix.py --film lava | tail -1
