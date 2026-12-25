#!/bin/sh
# tools/art/sheet.sh : contact sheets of public/art in shots/, to look everything over at once.
cd "$(dirname "$0")/../.." || exit 1
sheet() { out=$1; tile=$2; size=$3; shift 3; magick montage "$@" -background '#5d7f73' -geometry "$size" -tile "$tile" "shots/$out.png"; }
sheet art-modes 3x '620x349+4+4' public/art/mode-*.webp &
sheet art-maps 2x '900x506+4+4' public/art/map-*.webp public/art/win.webp public/art/lose.webp &
sheet art-class 6x '320x400+4+4' public/art/class-*.webp &
sheet art-things 4x '440x220+6+6' public/art/gun-*.webp public/art/ability-*.webp public/art/paper.webp public/art/crate.webp public/art/canvas.webp &
sheet art-logo 1x '1400x560+0+0' public/art/logo.webp &
wait
