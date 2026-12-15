#!/bin/sh
set -eu
mkdir -p /tmp/Sketch /tmp/build /tmp/user
cat > /tmp/Sketch/Sketch.ino
timeout -k 2 30 arduino-cli compile --fqbn arduino:avr:uno --jobs 1 --build-path /tmp/build /tmp/Sketch >&2
cat /tmp/build/Sketch.ino.hex
