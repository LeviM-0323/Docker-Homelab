#!/bin/sh
set -eu

gallery_dir=${1:-/usr/share/nginx/html/images/gallery}
failed=0

for source in "$gallery_dir"/*.[Hh][Ee][Ii][Cc]; do
  [ -f "$source" ] || continue

  filename=${source##*/}
  stem=${filename%.*}

  existing_image=
  for extension in jpg JPG jpeg JPEG; do
    candidate="$gallery_dir/$stem.$extension"
    if [ -f "$candidate" ]; then
      existing_image=$candidate
      break
    fi
  done

  if [ -n "$existing_image" ] && [ -s "$existing_image" ]; then
    rm -- "$source"
    continue
  fi

  temp="$gallery_dir/.${stem}.heic-conversion-$$.jpg"
  if ! heif-convert -q 90 "$source" "$temp" || [ ! -s "$temp" ]; then
    echo "HEIC conversion failed: $source" >&2
    rm -f -- "$temp"
    failed=1
    continue
  fi

  if [ -n "$existing_image" ]; then
    mv -- "$temp" "$existing_image"
  else
    mv -- "$temp" "$gallery_dir/$stem.jpg"
  fi
  rm -- "$source"
done

if [ "$failed" -ne 0 ]; then
  exit 1
fi
