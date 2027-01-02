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
| Strength test | 3D finite elements on a grid of cells (incompatible modes, multigrid), natural frequencies, heat growth, topology optimisation | Beam theory: sag 0.490 against 0.492 mm, notes 132 and 164 Hz, heat growth |
| Circuits | Modified nodal analysis in time and in frequency, 200 builds with real tolerances | Exact RC, LC and op-amp answers |
| Circuit board | Placement, routing, clearance and heat checks, Gerber, drill and parts list | Every ready-made circuit routes; files read back with an independent Gerber reader |
| Generator | 2D magnetic field with iron that saturates, winding, losses and heat | Only that tooth flux and voltage are plausible; no measured machine yet |
| Gears, suspension | Tooth bending and contact stress, noise, spring stress, quarter-car model | Built from handbook formulas; no measured part yet |
| Battery cell | Single-particle model with electrolyte, from the materials to the packaged cell | PyBaMM: capacity within 0.5 % |
| X-rays | Absorption, fluorescence with enhancement, detector response, spectrum with counting noise. Every absorption edge is a jump between two values, never a slope | NIST tables, on both sides of the edges |
| Crystals | Structure, density, powder diffraction, strain and mixing | Known densities and line positions |
| Superconductors | Eliashberg equations, critical field and current, a magnet coil | Published temperatures (the scale is set by one measured value for each material) |
| Atoms | Molecular dynamics with published potentials | Published properties; a few thousand atoms only |
| High-speed tunnel | Mach 0.8 to 15. A slice is solved with the Euler equations (second-order finite volumes, HLLE fluxes, ghost-cell walls), with the squeeze of air that breaks apart at high temperature. Forces and heat on the 3D shape by tangent-cone and Newtonian rules, flat-plate friction and Sutton-Graves heating | Exact wedge and cone solutions: shock angle within 1°, pressure within 3 %. A ball at Mach 3: drag 0.97 against 0.93 to 0.95, shock distance 0.217 against 0.205 radii |
| Rocket engine | Chemical equilibrium of the flame and of the expanding gas (NASA data for 41 species), nozzle flow with separation, Bartz heating, cooling channels | Cantera to five figures; specific impulse of six real engines within 4 % |
| Launch | Flight through the standard atmosphere in stages, drag, gravity and steering losses | Reads optimistic: 30 t where Falcon 9 lifts 22.8 |
| Coming back from space | 3-degree-of-freedom entry on Earth, Mars, Venus and Titan, convective and radiative heating, a shield that conducts, glows and burns away | Apollo 4, Vostok, Stardust, a Mars rover, Huygens: g-load within 15 %, heat within about 15 % |
| Spacecraft | Rocket equation with published speed changes, solar panels, one-lump heat balance | Exact rocket equation |
| Jet engine | Cycle with cooling air, compressor staging, creep life of the blade, jet and fan noise trends | Airliner engine 110 kN (107 to 121); cruise reads 15 % thirsty |
| Propeller | Blade elements and momentum, Gutin and thickness tones, back-edge noise | Light-plane propeller 83 % efficient |
| Whole car | Traction, gears, drag and downforce, braking, a lap on one line | Published times of three cars within about 10 % |
| Elements, molecules | 118 elements, about 80 molecules in 3D | Open data sets, named in `tools/make-data.py` |
| Gas chemistry | Equilibrium of any mix of H, C, N, O, S and Cl gases, with soot | Cantera; ammonia at 450 °C and 200 bar 25 % |
| Composites | Classical laminate theory, Tsai-Wu, heat of curing, sandwich cores | Maker's sheet of a standard carbon laminate |
| Keeping things cool | Fins, fans, heat pipes, cold plates, boiling, wax, thermoelectric, radiators | Textbook formulas, about 20 % |
| Lift and drag in anything | Wing, plate, ball and turning roller in about 50 media: gases, liquids, the air of other planets, low orbit, the solar wind, interstellar space. Thin-airfoil theory with friction and stall, creeping flow, shocks and fans, single molecules | Wind-tunnel data and closed formulas, see `verification/` |
| Take things apart | 13 machines made of closed parts (car, bicycle, jet engine, bottles and more). Pull apart, cut open, take out one part or a whole group, split any model by shape, by colour or with a straight cut | 3,108 cuts keep their volume, 3,107 leave both halves closed |
| Radiation through matter | Gamma rays, electrons, positrons, protons, antiprotons, neutrons, alpha particles, carbon ions, muons and pions through layers of 20 materials, followed one by one | NIST and Particle Data Group tables, mostly within 2 % above 1 MeV per nucleon |
| Cherenkov light | Threshold, angle, photons, colour, rings in a tank | Frank and Tamm's formula |
| Particle accelerators | Ring, straight machine and cyclotron: field, focusing, light given off, bunches, luminosity, and what comes out of a collision | Large Hadron Collider, LEP and the cyclotron near Zurich, mostly within 1 %. Collision pictures are schematic |
| Nuclear fusion | Tokamak, stellarator and laser pellet, five fuels: does it burn, does it pay | ITER, JET and SPARC within 17 %. Expect 30 %: it hangs on a formula for how long heat stays |
| Heat shield, alloy, reactor | Layered heat flow, spinodal and Orowan strengthening, stirred tank and pipe with runaway | Energy balance and limiting cases |

## Nuclear energy and safety

Since 0.6.0 all nuclear benches share **one plant** (`src/sim/record.js`): what is set on one bench is what the next one gets, in whatever order they are opened, and the heat of the plant is written down once. **Whole plant**, the first stop of the strip, shows it on one sheet: heat from the core to the grid, a ledger of heat, water, steam and fuel between the benches, and the range of the electricity when small errors go through the whole chain (160 repeatable draws). **How it was checked** works out 53 comparisons on the reader's computer (IAPWS check values, published plants, accidents, bookkeeping, X-ray edges, radiation, fluids, lift, accelerators, fusion) and saves them as a table (`src/sim/validation.js`). The references were chosen by us; it does not replace an independent check.

Saved designs of the calculated benches keep their inputs, repeat number, results and lab version (`src/sim/experiment.js`). Opening one works it out again and says one of three things: verified, different, or not enough in the file to tell. For spectra every channel is kept and compared; "As a file" saves it as `.kimilab.json`. Agent tools: `whole_plant` and `checks`.

A number of steam generators that you chose is kept. When it cannot carry the heat or the water of the reactor, the sheet says so, uses the nearest number that can, and offers the two ways out. The power that was asked for never changes by itself. The waste heat of the turbine is added up stream by stream, so the balance is a check and not a definition.


Twelve benches follow one plant from the fuel to the fish. The strip on top carries its numbers from one to the next.

| Bench | What you can do | Checked against |
|---|---|---|
| Reactor core | Choose fuel, moderator, absorbers and coolant; read k, the three natural brakes, stopping power, fuel temperature | k of 1.33 for fresh 3.1 % fuel in hot water; natural uranium runs in heavy water (1.15) and graphite (1.09), not in ordinary water (0.84) |
| Steam generator | Tubes, deposits, shaking, cracks | Steam at 67 bar and 417 kg/s for a quarter of a 3,000 MW plant |
| Steam turbine and condenser | Nuclear, coal, solar and geothermal cycles, last blades | IAPWS-IF97 check values; 34 % nuclear, 41 % coal; heat in and out agree to rounding |
| **Control room** | Run the whole plant live: 13 situations from a normal day to an earthquake and a wave, 6 human mistakes, interlocks, a look 20 minutes ahead before a risky order, alarms by priority, the next thing to do, a debrief | Order and timing of published studies; fuel uncovered after about 75 minutes in the Three Mile Island case |
| Defence in depth | Separate trains, shared failures, people, last lines; how likely fuel damage is and why | Published studies: about 1 in 100,000 to 1,000,000 years |
| What is inside | 45 isotopes in the core, the pool, dry storage and the steel, from an hour to 1,000 years | 3,080 PBq of iodine-131 and 310 of caesium-137 in a 1,000 MW core; decay heat within 16 % of the ANS curve |
| Spent fuel pool | Time to boiling and to bare fuel, leaks, help, dose at the edge, dry casks | Fukushima Daiichi 4: 3.7 MW |
| Containment | Sprays, vents, recombiners, melt catcher; release hour by hour | NUREG-1465 release shares |
| People near and far | A map of dose; shelter, tablets, leaving; ages; food | Under 1 mSv from 3 km at Three Mile Island, about 2 at 1 km (official: at most about 1); 1,600 person-sievert for Windscale (published about 2,000) |
| Rivers, lakes and the sea | Water, tap, mud and fish over time | About 200 Bq/L 30 km off Fukushima |
| Plants and animals | 19 kinds of living things, on land and in water | About 50 Gy to the pines of the Red Forest |
| Radiation shield | Seven materials, eight sources | 351 mSv/h at 1 m from 1 TBq of cobalt-60 |

**What it is not.** These are teaching models with one fuel rod, one loop and a straight wind. Doses are right within a factor of three to ten. Nothing here may be used to run a plant or to decide in an emergency: follow the operator, the regulator and the authorities. Safety benches are searched one way only, towards less harm, by people and by agents alike. Plutonium appears as radioactivity only, and enrichment stops at 5 % for water reactors and under 20 % for small gas reactors.

The data in `src/data/nuclides.json` and `if97.json` come from `tools/make-nuclear.py` (half-lives and decay chains: ICRP 107 through the radioactivedecay package; water: IAPWS-IF97).

## Verification study

`verification/` holds the scripts, references and results of a study that compares this version with conservation laws, closed formulas and published values: more than 800 comparisons of the radiation, fluid, accelerator and fusion benches alone, each with its source, and the heat, X-ray, steam and sound benches beside them. Its README says where the lab is weak.

## Find the best setup

**Optimize** is on every bench with something to improve, on the strength test and on both tunnels. Say what is best and which limits hold, tick what must not change, and choose how many combinations to try. The lab times one design on your computer first, so it can say how long the search takes. It starts as a Monte Carlo spread evenly over everything that may change (a Latin hypercube) and then closes in (differential evolution), on all processor threads but one. Afterwards it lists the best setups, what mattered most, and how often the best one still holds when every size is off by 2 %. Overall size is held by default, so a search does not win by making the thing smaller. Circuits and atoms have no optimizer yet.

## Share a simulation

**Share** saves one HTML file of about 3 to 10 MB with the whole lab, your design, its finished results and a note. It opens in any browser without internet, and whoever opens it can turn it, change it and run it again.

## Scan an object

Print the mat (A4, Letter or A3), put the object in the middle, and film it from a video file, the computer's camera or, in KimiLM, a paired phone. The markers give the camera its place and the true size, so the twin comes out in millimetres. The mat has never changed, so an old print still works. The scan learns what the paper and the table look like, so it tells an object from its shadow, and it notices glass: a thing that lets the mat shine through is carved by its edges. The twin keeps its colours, and a switch shows it plain. Round things can be made perfectly round or left as scanned. In drawn test films with objects of known size, widths came out 1 to 17 % large and heights 1 % small to 22 % large: flat tops read too tall, because a camera never sees under their far edge. Film once from low down and once from high up. Hollows that no outline shows (the inside of a cup) are not seen. Then **Real size** makes it any size or model scale, and it can be taken apart, cut, hollowed, joined with other parts and tested. STL, OBJ, PLY, 3MF and GLB files open the same way.

## The air

Height above the sea sets temperature, pressure and density by the standard atmosphere, up to 20 km. Layers give wind, side wind and density their own value at each height: wind over a town, a jet stream, cold air by the ground. Density layers use Yih's transform (the flow of a layered fluid without gravity), so buoyancy is left out. The tunnel has no compressibility: it warns above Mach 0.3 and is wrong near the speed of sound.

**Look closer** runs one box again with cells four to five times finer, fed at its faces by the finished run. It works one way: what the box finds does not go back to the whole. Use it to see and compare the air under a floor or round a wing tip; take the total drag from the whole run.

## Electronics

91 kinds of part, analogue and digital, and 169 real part numbers with typical data-sheet values. Digital parts are behavioural: right logic, supply and drive limits, no exact timing. Where a chip's real pin order is not known to the lab, the board says so. Boards are refused for circuits on mains voltage.

## Kimi inside the lab

**Agent tool `apart`** works the take-apart screen. `src/api.js` says what the lab can do in words a model can use. In KimiLM it is handed over with `kimi.agent.expose`, and the Ask Kimi panel has KimiLM's agent look, change, run and compare on the open screen. The same calls are on `window.kimiLab`.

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
node --test test/kimi-lab*.test.mjs       # physics, printing, agents (about 10 minutes)
sh apps/kimi-lab/src/core/build.sh        # only after changing a .c file (needs clang and wasm-ld)
```

`src/sim` has no page in it: it runs in node too. `src/ui` is plain JavaScript, no framework.

## For agents

`node apps/kimi-lab/mcp.mjs` is an MCP server (stdin and stdout, no packages): `list_benches`, `run_bench`, `improve_design`, `run_wind_tunnel`, `test_strength`, `run_circuit`, `find_component`, `make_board`, `export_stl`.

## Licence

Apache-2.0. Archivo typeface: SIL Open Font Licence 1.1 (`assets/OFL.txt`). three.js: MIT.
