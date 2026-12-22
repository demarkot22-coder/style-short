#!/bin/bash
# The preview server's frames (lab.mjs /range, faster than render.mjs without a graphics card) to a silent H.264 film.
#   bash scripts/encode.sh out/lava/final out/lava/final.mp4
# The frames are full-range JPEG (BT.601); video players expect limited-range BT.709, so the conversion is spelled out.
set -e
ffmpeg -v error -y -framerate 30 -i "$1/f%05d.jpg" \
  -vf "scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p" \
  -c:v libx264 -preset slow -crf 18 -aq-mode 3 -profile:v high -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -movflags +faststart "$2"
ls -la "$2" | awk '{printf "%.1f MB\n", $5/1e6}'
