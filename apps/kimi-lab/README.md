# Kimi Lab

A virtual test bench for people who are not engineers yet, and for engineers who want a quick answer. It runs on the processor of an ordinary laptop, offline, with no graphics card.

| Bench | What it solves | Checked against |
|---|---|---|
| Wind tunnel | 3D airflow: D3Q19 lattice-Boltzmann, recursive regularised collision, Smagorinsky large-eddy closure, a wall law at the real Reynolds number. Wings by the Hess-Smith panel method and lifting-line theory | Cube, square plate, ball, Ahmed car body, inviscid NACA sections |
| Wind turbine | Blade-element momentum (Ning, Buhl), trailing-edge noise (Brooks, Pope and Marcolini) | Betz limit, published 5 MW class turbine |
| Engine | First law through the cycle, Wiebe, Woschni, Douglas-Eyzat knock | Otto limit, energy balance |
| Battery | Cell heat, Gnielinski and laminar channel flow, coolant marched cell by cell | Energy balance |
| Motor | Copper and iron losses, heat-path network | Energy balance |
| Silencer | Transfer matrices, a finite-difference wave picture | Exact expansion chamber |
| Heat and stress | Axisymmetric finite elements, thermo-elastic | Exact heated rod |

## What the tunnel gets right, and what it does not

Drag coefficient, this solver against published values (Quick is about 160,000 cells, Good 480,000, Fine 1.4 million):

| Shape | Quick | Good | Fine | Published |
|---|---|---|---|---|
| Cube | 0.93 | 0.91 | | 1.05 |
| Square plate | 1.05 | | | 1.17 |
| Cube on edge | 0.82 | | | 0.80 |
| Ball, high speed | 0.16 | 0.03 | | 0.1 to 0.2 |
| Ahmed car body, 25 degrees | 0.47 | 0.40 | 0.34 | 0.285 |

- Smooth bodies read high on coarse grids. The app shows a likely range, not only the number.
- It does not reproduce the Ahmed body's known drag change between 25 and 35 degree slants. Do not use it to choose between fine details of a tail.
- An open-wheel race car reads low: about 0.5, where real ones are nearer 0.7 to 1.1.
- Wing lift from the grid alone reads about half of the true value, so wings come from wing theory, each on its own.
- Lift under a car is withheld when the gap is under four cells.
- Turbine noise reads 3 to 6 dB below field measurements: no inflow turbulence, no gearbox.

## Work on it

```sh
npm ci
node apps/kimi-lab/build.mjs              # dist/play/kimi-lab.html, and build/kimilm/ for KimiLM
node --test test/kimi-lab.test.mjs        # physics, printing, agents
sh apps/kimi-lab/src/core/build.sh        # only after changing lbm.c (needs clang and wasm-ld)
```

`src/sim` has no page in it: it runs in node too. `src/ui` is plain JavaScript, no framework.

## For agents

`node apps/kimi-lab/mcp.mjs` is an MCP server (stdin and stdout, no packages): `list_benches`, `run_bench`, `improve_design`, `run_wind_tunnel`, `export_stl`.

## Licence

Apache-2.0. Archivo typeface: SIL Open Font Licence 1.1 (`assets/OFL.txt`). three.js: MIT.
