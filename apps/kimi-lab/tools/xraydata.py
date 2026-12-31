"""Writes src/data/xray.json from xraydb (Elam, Ravel and Sieber's tables, public domain): for every element to
californium its absorption, scattering, edges, fluorescence yields and lines. Run: python xraydata.py > ../src/data/xray.json"""
import json, sys
import numpy as np, xraydb as x
E = np.geomspace(1000, 160000, 56)              # eV; edges are kept apart, so 56 points are enough between them
r = lambda v, n=4: float(f"{float(v):.{n}g}")
out = {"E": [r(e, 6) for e in E], "el": []}
for z in range(1, 99):
    s = x.atomic_symbol(z); edges = {k: v for k, v in x.xray_edges(z).items() if v.energy > 900 and k in ("K", "L1", "L2", "L3", "M1", "M2", "M3", "M4", "M5")}
    pts = sorted(set([float(e) for e in E] + [v.energy + d for v in edges.values() for d in (-0.6, 0.6)]))
    ph = x.mu_elam(z, np.array(pts), kind="photo"); inc = x.mu_elam(z, E, kind="incoh"); coh = x.mu_elam(z, E, kind="coh")
    lines = {}
    for name, l in x.xray_lines(z).items():
        if l.energy > 900 and l.intensity > 0.004: lines[name] = [r(l.energy, 6), r(l.intensity, 3), l.initial_level]
    f0 = x.f0(s, np.arange(0, 1.21, 0.1))
    out["el"].append({"f": [r(v) for v in f0], "s": s, "a": r(x.atomic_mass(z), 6), "d": r(x.atomic_density(z), 4), "e": [r(p, 7) for p in pts], "p": [r(v) for v in ph], "i": [r(v) for v in inc], "c": [r(v) for v in coh],
                      "edges": {k: [r(v.energy, 7), r(v.fyield, 3), r(v.jump_ratio, 4)] for k, v in edges.items()}, "lines": lines})
json.dump(out, sys.stdout, separators=(",", ":"))
