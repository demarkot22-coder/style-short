#!/bin/bash
# full size, motion blur, captions: 12 pieces, 3 at a time; a piece already done is skipped
cd "$(dirname "$0")/.."; N=12; T=$(node -e "const w=require('./src/films/doubted/words.json');console.log(Math.ceil((w.at(-1).e+0.5)*30))")
piece(){ k=$1; a=$((T*k/N)); b=$((T*(k+1)/N-1)); f=out/doubted/$V/p$(printf %02d $k); [ -s $f.mp4 ] && return
  node scripts/final.mjs $f.mp4 $a $b ${Q:-1} > $f.log 2>&1; echo "$k $a-$b $(tail -1 $f.log)"; }
export -f piece; export N T V=${1:-v1}; mkdir -p out/doubted/$V; seq 0 $((N-1)) | xargs -P 3 -I{} bash -c 'piece {}'
# join the pieces and lay the voice under them, at the channel's loudness (-14 LUFS)
cd out/doubted; for i in $(seq -f %02g 0 $((N-1))); do [ -s $V/p$i.mp4 ] || { echo "piece $i failed: see $V/p$i.log"; exit 1; }; done
for f in $V/p??.mp4; do echo "file '$(basename $f)'"; done > $V/list.txt
ffmpeg -v error -y -f concat -safe 0 -i $V/list.txt -i ../../public/doubted/voice.wav -map 0:v -map 1:a -c:v copy -af "aformat=channel_layouts=mono,volume=7.2dB,aresample=192000,alimiter=limit=0.79:attack=4:release=80:level=false,aresample=48000,pan=stereo|c0=c0|c1=c0" -c:a aac -b:a 192k -movflags +faststart flying-machine.mp4 && echo "out/doubted/flying-machine.mp4"
