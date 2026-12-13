#!/usr/bin/env bash
# Render a film in chunks that survive a restart, then join them.
#   scripts/render_chunks.sh <CompositionId> <name> [quality] [chunk_frames] [concurrency]
# Each chunk is out/<film>/<name>_parts/part_<from>.mp4; a chunk already on disk is skipped, so running the same
# command again after an interruption carries on where it stopped. The join is a stream copy (every chunk is encoded
# with the same settings by render.mjs), written to out/<film>/<name>.mp4.
set -euo pipefail
cd "$(dirname "$0")/.."
ID=${1:?composition id}
NAME=${2:?name}
Q=${3:-0}
CHUNK=${4:-300}
CONC=${5:-4}
FILM=$(echo "$ID" | tr '[:upper:]' '[:lower:]')
OUT=out/$FILM
PARTS=$OUT/${NAME}_parts
mkdir -p "$PARTS"
# the composition's length in frames, from the same bundle the render uses
FRAMES=$(node -e "
const {bundle}=require('@remotion/bundler');const {selectComposition}=require('@remotion/renderer');
(async()=>{const s=await bundle({entryPoint:require('path').resolve('src/index.ts'),publicDir:require('path').resolve('public')});
const c=await selectComposition({serveUrl:s,id:'$ID',inputProps:{film:'$ID',quality:$Q,scale:1,captions:true,audio:false},chromiumOptions:{gl:process.env.REMOTION_GL||'angle'}});
console.log(c.durationInFrames)})().catch(e=>{console.error(e);process.exit(1)})" | tail -1)
echo "$ID: $FRAMES frames in chunks of $CHUNK"
for ((a = 0; a < FRAMES; a += CHUNK)); do
  b=$((a + CHUNK - 1)); ((b >= FRAMES)) && b=$((FRAMES - 1))
  part=$PARTS/part_$(printf %05d $a).mp4
  [[ -s $part ]] && { echo "have $part"; continue; }
  node scripts/render.mjs --id "$ID" --film "$FILM" --name "${NAME}_parts/tmp" --quality "$Q" --concurrency "$CONC" --from $a --to $b > "$PARTS/log_$a.txt" 2>&1 \
    || { echo "CHUNK FAILED $a-$b"; tail -5 "$PARTS/log_$a.txt"; exit 1; }
  mv "$PARTS/tmp.mp4" "$part"
  echo "chunk $a-$b done $(date +%H:%M)"
done
ls "$PARTS"/part_*.mp4 | sed "s|^|file '$PWD/|; s|$|'|" > "$PARTS/list.txt"
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$PARTS/list.txt" -c copy "$OUT/$NAME.mp4"
echo "JOINED $OUT/$NAME.mp4 $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$NAME.mp4") s"
