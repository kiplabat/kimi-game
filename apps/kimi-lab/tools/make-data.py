"""Rebuilds src/data/{thermo,molecules,elements}.json. Needs: pip install cantera mendeleev rdkit chemicals. The results are kept in git.
thermo: NASA Glenn 7-coefficient polynomials (McBride, Gordon and Reno, NASA, public domain) as shipped with Cantera.
molecules: shapes by RDKit (ETKDG and MMFF94); melting, boiling, critical point, polarity and heat of formation from `chemicals`.
elements: mendeleev (measured properties)."""
import json, os, yaml, cantera as ct
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "data")
def out(n, d):
    p = os.path.join(HERE, n); json.dump(d, open(p, "w"), separators=(",", ":"), ensure_ascii=False); print(n, os.path.getsize(p))
r = lambda v, n=6: None if v is None else float(f"{v:.{n}g}")

# ---- gases
want = "H2 H O2 O OH H2O HO2 H2O2 O3 CO CO2 CH4 CH3 C2H2 C2H4 C2H6 C3H8 HCHO CH3OH C2H5OH N2 N NO NO2 N2O N2O4 N2H4 NH3 NH2 NH HCN HCl CL2 SO2 H2S S2 Ar He Xe C".split()
T = {}
Y = {("NO" if s["name"] is False else str(s["name"])): s for f in ("nasa_gas.yaml",) for s in yaml.safe_load(open(os.path.join(ct.__path__[0], "data", f)))["species"]}
U = {k.upper().replace("(G)", ""): k for k in Y}
for w in want:
    k = w if w in Y else {"HCHO": "HCHO,formaldehy", "CH3OH": "CH3OH", "C2H2": "C2H2,acetylene"}.get(w, U.get(w.upper()))
    if k not in Y: k = next((x for x in Y if x.upper().split(",")[0] == w.upper()), None)
    if k is None: print("no", w); continue
    s = Y[k]; t = s["thermo"]; T[w if w != "CL2" else "Cl2"] = {"c": s["composition"], "T": t["temperature-ranges"], "a": [[r(x, 10) for x in q] for q in t["data"]]}
C = {s["name"]: s for s in yaml.safe_load(open(os.path.join(ct.__path__[0], "data", "nasa_condensed.yaml")))["species"]}
g = C.get("C(gr)"); T["C(s)"] = {"c": {"C": 1}, "T": g["thermo"]["temperature-ranges"], "a": [[r(x, 10) for x in q] for q in g["thermo"]["data"]], "solid": 1}
out("thermo.json", T)

# ---- elements
import mendeleev
E = []
for z in range(1, 119):
    e = mendeleev.element(z); k = e.thermal_conductivity
    E.append([e.symbol, e.name.replace("Aluminum", "Aluminium").replace("Cesium", "Caesium").replace("Sulfur", "Sulfur"), e.group_id or 0, e.period, r(e.atomic_weight), r(e.melting_point if not isinstance(e.melting_point, dict) else None, 5), r(e.boiling_point, 5), r(e.density, 5), r(e.en_pauling, 3), r(k, 4), r(e.specific_heat_capacity, 4), r(e.abundance_crust, 3), r(e.abundance_sea, 3), e.discovery_year, e.lattice_structure, r(e.lattice_constant, 5), r(e.c_over_a if hasattr(e, "c_over_a") else None, 4), (e.uses or "")[:150], r(e.ionenergies.get(1), 5), r(e.covalent_radius_pyykko, 4), r(e.fusion_heat, 4), r(e.evaporation_heat, 4)])
out("elements.json", E)

# ---- molecules
from rdkit import Chem; from rdkit.Chem import AllChem, Descriptors; import chemicals as ch
M = [l.split("|") for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "molecules.txt")).read().strip().splitlines() if l and l[0] != "#"]
O = {}
for key, name, group, smi, look, about in M:
    if key == "c60":
        from ase.build import molecule; import numpy as np
        a = molecule("C60"); p = a.get_positions(); p -= p.mean(0); d = np.linalg.norm(p[:, None] - p[None], axis=2)
        O[key] = {"n": name, "g": group, "s": "", "f": "C60", "m": 720.66, "a": ["C"] * 60, "x": [round(float(v), 2) for q in p for v in q], "b": [[int(i), int(j), 2 if d[i, j] < 1.42 else 1] for i in range(60) for j in range(i) if d[i, j] < 1.6], "w": about, "dip": 0}; continue
    m = Chem.AddHs(Chem.MolFromSmiles(smi))
    if AllChem.EmbedMolecule(m, randomSeed=7) < 0: print("embed", name); continue
    try: AllChem.MMFFOptimizeMolecule(m, maxIters=2000) if AllChem.MMFFHasAllMoleculeParams(m) else AllChem.UFFOptimizeMolecule(m, maxIters=2000)
    except Exception as x: print("shape", name, x)
    c = m.GetConformer().GetPositions(); c = c - c.mean(0); Chem.Kekulize(m, clearAromaticFlags=True)
    q = {}
    try:
        cas = ch.CAS_from_any(look or name); q = {"mp": r(ch.Tm(cas), 5), "bp": r(ch.Tb(cas), 5), "tc": r(ch.Tc(cas), 5), "pc": r(ch.Pc(cas), 4), "dip": r(ch.dipole_moment(cas), 3), "hg": r(ch.Hfg(cas), 6), "hl": r(ch.Hfl(cas), 6), "hs": r(ch.Hfs(cas), 6)}
    except Exception as x: print("look up", name, x)
    f = Chem.rdMolDescriptors.CalcMolFormula(m)
    O[key] = {"n": name, "g": group, "s": smi, "f": f, "m": r(Descriptors.MolWt(m), 6), "a": [a.GetSymbol() for a in m.GetAtoms()], "x": [round(float(v), 2) for p in c for v in p], "b": [[b.GetBeginAtomIdx(), b.GetEndAtomIdx(), int(b.GetBondTypeAsDouble())] for b in m.GetBonds()], "w": about, "tpsa": r(Descriptors.TPSA(m), 4), "logp": r(Descriptors.MolLogP(m), 3), **{k: v for k, v in q.items() if v is not None}}
import math    # RDKit has no force field for these two: measured shapes instead
s = math.radians(119.3 / 2); O["so2"]["a"], O["so2"]["x"] = ["O", "S", "O"], [round(v, 2) for v in (-1.43 * math.sin(s), -0.36, 0, 0, 0.36, 0, 1.43 * math.sin(s), -0.36, 0)]
O["sf6"]["a"], O["sf6"]["x"], O["sf6"]["b"] = ["S"] + ["F"] * 6, [0, 0, 0, 1.56, 0, 0, -1.56, 0, 0, 0, 1.56, 0, 0, -1.56, 0, 0, 0, 1.56, 0, 0, -1.56], [[0, i, 1] for i in range(1, 7)]
O["so2"]["b"] = [[0, 1, 2], [1, 2, 2]]
out("molecules.json", O)
