#!/bin/sh
set -eu

if [ "$#" -gt 0 ] && [ -f "$1" ]; then
  [ "$#" -eq 2 ] || {
    echo "Usage: $0 <source-file> <output-directory>" >&2
    exit 2
  }

  source=$1
  output_dir=$2
  filename=${source##*/}
  stem=${filename%.*}
  extension=$(printf '%s' "${filename##*.}" | tr '[:upper:]' '[:lower:]')
  temporary_base="$output_dir/.${stem}.conversion-$$"
  temporary_image="$temporary_base.jpg"
  temporary_video="$temporary_base.mp4"
  temporary_poster="$temporary_base-poster.jpg"
  trap 'rm -f -- "$temporary_image" "$temporary_video" "$temporary_poster"' EXIT HUP INT TERM
  mkdir -p -- "$output_dir"

  case "$extension" in
    heic|heif)
      if ! heif-convert -q 90 "$source" "$temporary_image" || [ ! -s "$temporary_image" ]; then
        echo "HEIC conversion failed: $source" >&2
        exit 1
      fi
      mv -- "$temporary_image" "$output_dir/$stem.jpg"
      ;;
    jpg|jpeg)
      cp -- "$source" "$temporary_image"
      mv -- "$temporary_image" "$output_dir/$stem.jpg"
      ;;
    png|webp)
      if ! ffmpeg -hide_banner -loglevel error -n -i "$source" -frames:v 1 -q:v 2 "$temporary_image" ||
        [ ! -s "$temporary_image" ]; then
        echo "Image conversion failed: $source" >&2
        exit 1
      fi
      mv -- "$temporary_image" "$output_dir/$stem.jpg"
      ;;
    mov|mp4|m4v|webm)
      if ! ffmpeg -hide_banner -loglevel error -n -i "$source" \
        -map 0:v:0 -map '0:a:0?' -c:v libx264 -preset veryfast -crf 23 \
        -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "$temporary_video" ||
        [ ! -s "$temporary_video" ]; then
        echo "Video conversion failed: $source" >&2
        exit 1
      fi
      if ! ffmpeg -hide_banner -loglevel error -ss 0.15 -i "$source" \
        -frames:v 1 -vf 'scale=720:-2' -q:v 4 -n "$temporary_poster" ||
        [ ! -s "$temporary_poster" ]; then
        echo "Video poster extraction failed: $source" >&2
        exit 1
      fi
      mv -- "$temporary_video" "$output_dir/$stem.mp4"
      mv -- "$temporary_poster" "$output_dir/$stem-poster.jpg"
      ;;
    *)
      echo "Unsupported media type: $source" >&2
      exit 2
      ;;
  esac
  exit 0
fi

[ "$#" -le 1 ] || {
  echo "Usage: $0 [gallery-directory] or $0 <source-file> <output-directory>" >&2
  exit 2
}

gallery_dir=${1:-/usr/share/nginx/html/images/gallery}
failed=0

for source in "$gallery_dir"/*.[Hh][Ee][Ii][Cc] "$gallery_dir"/*.[Hh][Ee][Ii][Ff]; do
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

  temporary_image="$gallery_dir/.${stem}.heic-conversion-$$.jpg"
  if ! heif-convert -q 90 "$source" "$temporary_image" || [ ! -s "$temporary_image" ]; then
    echo "HEIC conversion failed: $source" >&2
    rm -f -- "$temporary_image"
    failed=1
    continue
  fi

  if [ -n "$existing_image" ]; then
    mv -- "$temporary_image" "$existing_image"
  else
    mv -- "$temporary_image" "$gallery_dir/$stem.jpg"
  fi
  rm -- "$source"
done

if [ "$failed" -ne 0 ]; then
  exit 1
fi
