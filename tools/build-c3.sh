#!/bin/sh
# From a clean checkout of the pinned Espressif fork with the patch applied.
set -eu
export GIT_TERMINAL_PROMPT=0 GIT_EDITOR=true
./configure --target-list=riscv32-softmmu --enable-gcrypt --disable-docs \
  --disable-gtk --disable-sdl --disable-vnc --disable-tools --disable-werror \
  --disable-capstone --disable-user --disable-debug-info --disable-plugins \
  --enable-slirp --disable-cocoa --disable-spice --disable-curl \
  --python="${PYTHON:-python3}"
ninja -C build -j6 qemu-system-riscv32
