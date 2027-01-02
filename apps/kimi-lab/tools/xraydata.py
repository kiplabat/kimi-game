"""Writes src/data/xray.json from xraydb (Elam, Ravel and Sieber's tables, public domain): for every element to
californium its absorption, scattering, edges, fluorescence yields and lines. Run: python xraydata.py > ../src/data/xray.json

An absorption edge is a jump, so it is written as two values at one energy, just below it and just above it, and nothing is
ever interpolated across it. The absorption table of the source has its jumps up to 5 eV away from the edge energies of the
same source. Each jump is moved to the edge energy, so that absorption and fluorescence begin together."""
import json, sys
import numpy as np, xraydb as x
from xraydb.xray import get_xraydb
E = np.geomspace(1000, 160000, 56)              # eV; edges are kept apart, so 56 points are enough between them
r = lambda v, n=4: float(f"{float(v):.{n}g}")
def nodes(s):
    """The source's own table: energies (eV) and absorption. A jump is two rows at one energy."""
    db = get_xraydb(); row = db.get_cache("photoabsorption", column="element", value=s)[0]
    return np.exp(db.unpack(row.log_energy)), np.exp(db.unpack(row.log_photoabsorption))
def sides(s, edge):
    """Absorption just below and just above an edge, from the jump that the table has within 6 eV of it."""
    e, p = nodes(s); i = [a for a in range(len(e) - 1) if e[a + 1] / e[a] - 1 < 1e-7 and abs(e[a] - edge) < 6 and p[a + 1] > p[a]]
    if not i: raise SystemExit(f"{s}: no jump near {edge} eV")
    a = min(i, key=lambda a: abs(e[a] - edge)); return float(e[a]), float(p[a]), float(p[a + 1])
out = {"E": [r(e, 6) for e in E], "el": []}
for z in range(1, 99):
    s = x.atomic_symbol(z); edges = {k: v for k, v in x.xray_edges(z).items() if v.energy > 900 and k in ("K", "L1", "L2", "L3", "M1", "M2", "M3", "M4", "M5")}
    at = {v.energy: sides(s, v.energy) for v in edges.values()}
    far = np.array([e for e in E if all(abs(e - a) > 7 for a in at)]); node = list(zip(map(float, far), map(float, x.mu_elam(z, far, kind="photo"))))
    if at and min(at) < E[0]: low = min(at) - 8; node.append((low, float(x.mu_elam(z, np.array([low]), kind="photo")[0])))   # a row below the first edge
    for e, (_, below, above) in at.items(): node += [(e, below), (e, above)]
    node.sort(key=lambda q: q[0])               # stable: below stays before above
    while True:                                 # the source bends more than the grid in places (heavy elements, 1 to 2 keV): keep its own rows there
        a, b = np.array([q[0] for q in node]), np.array([q[1] for q in node]); e, p = nodes(s); up = e >= np.maximum.accumulate(e); e, p = e[up], p[up]; ok = (e > E[0]) & (e < E[-1]) & np.array([all(abs(v - t) > abs(j[0] - t) + 0.5 for t, j in at.items()) for v in e]); e, p = e[ok], p[ok]
        i = np.clip(np.searchsorted(a, e, side="right") - 1, 0, len(a) - 2); w = b[i] * (b[i + 1] / b[i]) ** (np.log(e / a[i]) / np.log(a[i + 1] / a[i])); off = np.where(np.isin(np.round(e, 3), np.round(a, 3)), 0, np.abs(w / p - 1))
        if not len(off) or off.max() < 0.005: break
        k = int(off.argmax()); node.append((float(e[k]), float(p[k]))); node.sort(key=lambda q: q[0])
    pts, ph = zip(*node); inc = x.mu_elam(z, E, kind="incoh"); coh = x.mu_elam(z, E, kind="coh")
    lines = {}
    for name, l in x.xray_lines(z).items():
        if l.energy > 900 and l.intensity > 0.004: lines[name] = [r(l.energy, 6), r(l.intensity, 3), l.initial_level]
    f0 = x.f0(s, np.arange(0, 1.21, 0.1))
    out["el"].append({"f": [r(v) for v in f0], "s": s, "a": r(x.atomic_mass(z), 6), "d": r(x.atomic_density(z), 4), "e": [r(p, 7) for p in pts], "p": [r(v) for v in ph], "i": [r(v) for v in inc], "c": [r(v) for v in coh],
                      "edges": {k: [r(v.energy, 7), r(v.fyield, 3), r(v.jump_ratio, 4)] for k, v in edges.items()}, "lines": lines})
json.dump(out, sys.stdout, separators=(",", ":"))
