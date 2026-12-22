#!/bin/bash
# Rebuilds the whole soundtrack from the untouched voice take and the raw music, in about a minute.
#   bash scripts/sound.sh [python]      (python needs numpy and scipy; ffmpeg on the PATH)
# Writes out/lava/mix.wav, and out/lava/mix_alt.wav with the brighter narrator. Picture times come from words.json,
# which this also writes: the same voice always gives the same times.
set -e
cd "$(dirname "$0")/.."
PY=${1:-python3}; V=public/lava
[ -f $V/voice_orig.wav ] || ffmpeg -v error -i $V/voice_orig.flac -c:a pcm_s16le $V/voice_orig.wav
$PY scripts/retime.py --apply | tail -1
$PY scripts/bright.py > /dev/null
$PY scripts/ride.py
$PY scripts/ride.py voice_bright.wav voice_alt.wav
$PY scripts/cues.py | sed -n 1p
$PY scripts/bed.py $V/music_orig.mp3 | tail -1
$PY scripts/mix.py --film lava | tail -1
$PY scripts/mix.py --film lava --sound=sound_alt.json | tail -1
