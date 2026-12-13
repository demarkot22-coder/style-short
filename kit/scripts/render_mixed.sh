#!/usr/bin/env bash
# Render a film in parts of different quality, then join them: motion blur (quality 1) only where the camera or a
# prop moves fast enough to show it (whips, joins, a thrown check, a kicked door), quality 0 everywhere else.
#   scripts/render_mixed.sh <CompositionId> <name> <ranges file> [concurrency]
# The ranges file has one part a line, "<from> <to> <quality>", frames inclusive, covering the film end to end
# (scripts/q1_ranges.py writes one). Like render_chunks.sh: a part already on disk is skipped, so the same command
# carries on after an interruption; the join is a stream copy to out/<film>/<name>.mp4.
set -euo pipefail
cd "$(dirname "$0")/.."
ID=${1:?composition id}
NAME=${2:?name}
RANGES=${3:?ranges file}
CONC=${4:-4}
FILM=$(echo "$ID" | tr '[:upper:]' '[:lower:]')
OUT=out/$FILM
PARTS=$OUT/${NAME}_parts
mkdir -p "$PARTS"
: > "$PARTS/list.txt"
while read -r a b q; do
  [[ -z "${a:-}" || "$a" == \#* ]] && continue
  part=$PARTS/part_$(printf %05d $a)_q$q.mp4
  echo "file '$PWD/$part'" >> "$PARTS/list.txt"
  [[ -s $part ]] && { echo "have $part"; continue; }
  node scripts/render.mjs --id "$ID" --film "$FILM" --name "${NAME}_parts/tmp" --quality "$q" --concurrency "$CONC" --from $a --to $b > "$PARTS/log_$a.txt" 2>&1 \
    || { echo "PART FAILED $a-$b q$q"; tail -5 "$PARTS/log_$a.txt"; exit 1; }
  mv "$PARTS/tmp.mp4" "$part"
  echo "part $a-$b q$q done $(date +%H:%M)"
done < "$RANGES"
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$PARTS/list.txt" -c copy "$OUT/$NAME.mp4"
echo "JOINED $OUT/$NAME.mp4 $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$NAME.mp4") s"
