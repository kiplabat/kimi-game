#!/bin/sh
# Rebuilds the solvers (needs clang with the wasm32 target and wasm-ld). The results are kept in git, so nobody else needs them.
cd "$(dirname "$0")" || exit 1
for f in ${1:-lbm atoms solid fast}; do [ -f $f.c ] || continue; clang --target=wasm32 -O3 -ffast-math -fno-finite-math-only -msimd128 -mbulk-memory -nostdlib -fno-builtin-memset \
  -Wl,--no-entry -Wl,--export-memory -Wl,-z,stack-size=65536 -Wl,--max-memory=4294967296 -Wl,--strip-all -o $f.wasm $f.c && ls -l $f.wasm; done
