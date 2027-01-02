# Verification study

Scripts, references and results behind the verification of Kimi Lab. They ask the lab questions whose answers are known, from conservation laws, closed formulas or published values. Everything here concerns the version in `../src` (its number is in `../package.json`).

```sh
node run.mjs        # heat, steam, X-rays, air, sound, circuits, saved experiments (2 minutes)
node physics.mjs    # radiation, Cherenkov light, lift, fluids, accelerators, fusion, taking apart (15 seconds)
node scan.mjs       # objects of known size, drawn as a phone would film them, then scanned (3 minutes)
pip install -r requirements.txt && python analyse.py
```

`results/summary.json` holds every number, `results/physics.csv` every comparison of the newer physics in one table with its source, and `results/lab_checks.json` the checks that the lab shows on its own screen. The long tables of `run.mjs` are not kept in the repository. `media.py` rewrites `reference/media.csv`.

## What was asked

| Question | Cases | Compared with |
|---|---|---|
| Does the turbine get the heat of the core? | 483 powers | Conservation of energy |
| Does a chosen number of steam generators change the power? | 156 and 8,544 cases | The power asked for |
| Is the heat of the turbine accounted for, stream by stream? | 12 named and 5,000 random designs | First law, summed here, apart from the lab's own sum |
| Is absorption right near its edges? | 520 edges, 10 energies each | xraydb, the source of the table: this tests the table and its use, not the physics |
| | 20 rows of 8 elements on and near K edges, 165 energies away from them | NIST |
| Line energies, water and steam, air, silencer, RC circuit | 30, 108 states, 41 heights, 90, 99 | NIST, IAPWS-IF97 and IAPWS-95, ICAO, closed formulas |
| Does a saved experiment say when it cannot be verified? | One whole file, six altered ones | What was altered |
| How fast do particles lose energy, and how far do they get? | 57 losses and 57 ranges of electrons, protons, alpha particles, carbon ions and muons | NIST after ICRU Report 90, Particle Data Group |
| How much do photons lose on their way? | 107 points in water, iron, tungsten, lead and uranium | NIST |
| Do particles that are followed one by one agree with that? | Proton and electron depths, neutron age and diffusion length, 8 energy sums | PSTAR, dosimetry codes, reactor physics texts, conservation of energy |
| Lift and drag | 17 points from creeping flow to Mach 8 and single molecules | Wind-tunnel data, computed flow, NACA Report 1135, closed formulas |
| Properties of fluids | 14 gases and 13 liquids | CoolProp 8.2, UNESCO check values for sea water |
| Accelerators and fusion | 20 figures of 7 machines, 12 reaction rates | Design reports and papers, NRL Plasma Formulary |
| Are parts that were cut still solid? | 3,108 cuts | Conservation of volume, closed surfaces |
| Does the scanner find the size and kind of an object? | 6 objects | The size they were drawn with |

## Three kinds of agreement

Column `kind` in `results/physics.csv` keeps them apart.

- **independent**: the reference was not used to make the model.
- **tuned**: something in the model was set with this reference, or with the same source. Agreement shows that it was done well, nothing more.
- **identity**: a closed formula or a conservation law. Agreement shows that the code solves what it says it solves.

## Where it is weak

- Slow protons and alpha particles (below 1 MeV per nucleon): up to 12 % in energy loss, 17 % in range at 0.01 MeV.
- Fusion power depends on the formula for confinement so strongly that 10 to 17 % is luck. Expect 30 %. ITER's inputs were chosen with its goal in mind; JET's and SPARC's were taken from papers, except for the peak and the impurities.
- At 1 keV the reaction rates are 25 to 34 % above the NRL table. That table uses an older fit (Duane); the lab uses Bosch and Hale's, which replaced it.
- Dense xenon (20 bar, near its critical point): 14 % in heat conduction.
- Fermi age in beryllium was found 25 to 35 % low, in a separate trial. Water and graphite are within 5 %.
- The cyclotron makes 202 turns against about 180, because it starts at rest and the real one at 72 MeV.
- The scanner makes objects with flat tops too tall, by up to 22 % in these trials, because a camera never sees under the edge of the top from above. Widths are 1 to 17 % too large, most for shapes with a hollow or a handle.
- Lift near the speed of sound (Mach 0.8 to 1.2) is a blend between two theories and was compared with nothing.

**What this is not.** It is verification, with some validation against published measurements. Measurements made for the purpose have not been done. NIST, xraydb and xraylib give nearly the same absorption values, so agreement with all three is not three independent confirmations. The pictures of `scan.mjs` are computed, so they say nothing about blur, glare or poor light. The first audit of the lab was done with ChatGPT, the later corrections and these scripts were written with Claude. `reference/nist_lines.csv` and `reference/nist_mu.csv` come from that audit; every row names its page at NIST.
