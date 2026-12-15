#!/usr/bin/env bash
set -e

VERSION="$(date +%Y%m%d-%H%M%S)"

if [ "$#" -eq 0 ]; then
  echo "Usage: $0 IMAGE [IMAGE ...]"
  exit 1
fi

for IMAGE_NAME in "$@"; do
  IMAGE="reg.levimclean.world/$IMAGE_NAME"

  docker build \
    --target runner \
    --tag "$IMAGE:$VERSION" \
    --tag "$IMAGE:latest" \
    "./config/$IMAGE_NAME-config"

  docker push "$IMAGE:$VERSION"
  docker push "$IMAGE:latest"
done
