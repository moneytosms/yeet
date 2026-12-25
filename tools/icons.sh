#!/bin/sh
# Redraws the Android launcher icons from build/icon.png. Needs ImageMagick; run it when the icon changes.
cd "$(dirname "$0")/../android/app/src/main/res" || exit 1
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  dir=mipmap-${d%:*} s=${d#*:} f=$((${d#*:} * 9 / 4))
  # An adaptive icon is 108 units wide, of which a round mask shows the middle 66.
  magick ../../../../../build/icon.png -resize $((f * 62 / 100)) -background none -gravity center -extent "${f}x$f" "$dir/ic_launcher_foreground.png"
  magick ../../../../../build/icon.png -resize "$s" "$dir/ic_launcher.png"
  magick ../../../../../build/icon.png -resize "$s" \( -size "${s}x$s" xc:none -fill white -draw "circle $((s / 2)),$((s / 2)) $((s / 2)),0" \) -compose DstIn -composite "$dir/ic_launcher_round.png"
done
