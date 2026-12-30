#!/bin/sh
# Rebuilds lbm.wasm (needs clang with the wasm32 target and wasm-ld). The result is kept in git, so nobody else needs them.
cd "$(dirname "$0")" && clang --target=wasm32 ${CDEFS:-} -O3 -ffast-math -fno-finite-math-only -msimd128 -mbulk-memory -nostdlib -fno-builtin-memset \
  -Wl,--no-entry -Wl,--export-memory -Wl,-z,stack-size=65536 -Wl,--max-memory=4294967296 -Wl,--strip-all -o lbm.wasm lbm.c && ls -l lbm.wasm
