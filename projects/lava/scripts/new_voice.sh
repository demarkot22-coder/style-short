#!/bin/bash
# Puts another voiceover in the film: times every word, trims the pauses, and rebuilds the sound. Then render the picture again.
#   bash scripts/new_voice.sh <voiceover.mp3 or .wav> [python]      (python needs faster-whisper, numpy and scipy)
# It has to say script.txt word for word: the shots are timed by those words.
set -e
cd "$(dirname "$0")/.."
[ -f "$1" ] || { echo "Give the voiceover file: bash scripts/new_voice.sh <file>"; exit 1; }
PY=${2:-python3}; V=public/lava; F=src/films/lava
$PY scripts/words.py --film lava "$1" | sed -n 1,2p
mv $V/voice.wav $V/voice_orig.wav
cp $F/words.json $F/words_orig.json
$PY - <<'PYEOF'
import json, re, sys
a = [w['w'] for w in json.load(open('src/films/lava/words_orig.json'))]; b = re.findall(r"[\w'’-]+", open('src/films/lava/script.txt').read())
if a != b: sys.exit(f'The voiceover does not say script.txt word for word ({len(a)} words heard, {len(b)} in the script): fix one or the other.')
PYEOF
bash scripts/sound.sh "$PY"
