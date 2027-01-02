# Verification study

Scripts, references and results behind the verification of Kimi Lab. They put the same questions to several versions of the lab and compare the answers with each other, with conservation laws, and with published values.

```sh
mkdir -p /tmp/kl && for v in 0.5.0=80f5743addfba7dd54bc7b656d36ae39919cce5d 0.6.0=8ef2a98b54a9526a47ca6d69ee1508cd1b9a1265; do
  d=/tmp/kl/${v%%=*}; mkdir -p $d; echo '{"type":"module"}' > $d/package.json
  curl -fsSL https://api.github.com/repos/kiplabat/kimi-game/tarball/${v#*=} | tar -xz --strip-components=1 -C $d
done
node run.mjs 0.5.0=/tmp/kl/0.5.0/apps/kimi-lab/src 0.6.0=/tmp/kl/0.6.0/apps/kimi-lab/src 0.6.1=../src
pip install -r requirements.txt && python analyse.py
```

`results/summary.json` holds every number, `results/lab_checks.json` the lab's own comparisons. The long tables (`*.csv`, `values.json`, `curves.json`) are written by `run.mjs` and are not kept in the repository.

| Question | Cases | Compared with |
|---|---|---|
| Does the turbine get the heat of the core? | 483 powers, each version | Conservation of energy |
| Does a chosen number of steam generators change the power? | 156 cases of the first audit, 8,544 wider ones | The power asked for |
| Is the heat of the turbine accounted for, stream by stream? | 12 named and 5,000 random designs | First law. The sum is added to older versions by `run.mjs`, which changes no result |
| Is absorption right near its edges? | 520 edges, 10 energies each | xraydb, the source of the table: this tests the table and its use, not the physics |
| | 20 rows of 8 elements on and near K edges, 165 energies away from them | NIST |
| Line energies, water and steam, air, silencer, RC circuit | 30, 108 states, 41 heights, 90, 99 | NIST, IAPWS-IF97 and IAPWS-95, ICAO, closed formulas |
| Does a saved experiment say when it cannot be verified? | One whole file, seven altered ones | What was altered |

**What this is not.** It is verification: the equations are solved as written and the tables are read as published. Validation against measurements made for the purpose has not been done. NIST, xraydb and xraylib give nearly the same absorption values, so agreement with all three is not three independent confirmations. The first audit (versions 0.5.0 and 0.6.0) was done with ChatGPT. The corrections of 0.6.1 and these scripts were written with Claude. `reference/nist_lines.csv` and `reference/nist_mu.csv` come from the first audit; every row names its page at NIST.
