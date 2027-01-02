"""Compares what run.mjs wrote with references, and writes results/summary.json and the figures.

References: NIST X-ray mass attenuation coefficients and transition energies (frozen in reference/), xraydb (the source of the
lab's X-ray table), xraylib, IAPWS-IF97 and IAPWS-95 (iapws), the ICAO atmosphere (ambiance), and closed formulas."""
import cmath, csv, json, math, os, statistics as st, warnings
warnings.simplefilter("ignore")
import numpy as np, xraydb, xraylib
from iapws import IAPWS95, IAPWS97
from ambiance import Atmosphere
H = os.path.dirname(os.path.abspath(__file__)); R = lambda *p: os.path.join(H, *p)
rows = lambda p: list(csv.DictReader(open(R(p)))); V = json.load(open(R("results", "values.json"))); versions = list(V); S = {v: {} for v in versions}
pc = lambda a, b: abs(a / b - 1) * 100
def stats(d): d = sorted(d); return {"n": len(d), "median": st.median(d), "p95": float(np.percentile(d, 95)), "max": d[-1]}
# 1 heat transfer
for v in versions:
    t = [(float(r["asked_MW"]), float(r["turbine_MW"])) for r in rows("results/transfer.csv") if r["version"] == v]; bad = [b - a for a, b in t if abs(b / a - 1) > 1e-6]
    S[v]["transfer"] = {"n": len(t), "wrong": len(bad), "lowest_MW": min(bad, default=0), "highest_MW": max(bad, default=0)}
# 2 chosen number of steam generators
L = rows("results/loops.csv")
for key in dict.fromkeys(r["version"] for r in L):
    q = [r for r in L if r["version"] == key]; v, name = key.split()
    S[v]["loops_" + name] = {"n": len(q), "power_changed": sum(abs(float(r["turbine_MW"]) / float(r["asked_MW"]) - 1) > 1e-6 for r in q), "heat_fails": sum(r["heat_rows_ok"] != "true" for r in q), "any_fails": sum(r["all_rows_ok"] != "true" for r in q), "told": sum(r["told"] == "true" for r in q)}
# 3 first law of the turbine
T = rows("results/turbine.csv")
for v in versions:
    q = [r for r in T if r["version"] == v and r["case"] == "random" and r["possible"] == "true"]; g = [abs(float(r["gap_percent_of_heat"])) for r in q]
    S[v]["turbine"] = {**stats(g), "over_0.1": sum(x > 0.1 for x in g), "over_1": sum(x > 1 for x in g), "impossible": sum(r["version"] == v and r["case"] == "random" and r["possible"] != "true" for r in T), "named": {r["case"]: {"eta": float(r["eta"]), "gap": float(r["gap_percent_of_heat"])} for r in T if r["version"] == v and r["case"] != "random"}}
# 4 absorption
E = rows("results/edges.csv"); elam = {}
for r in E:
    k = (r["element"], float(r["eV"]))
    if k not in elam: elam[k] = None
for s in {k[0] for k in elam}:
    es = sorted(e for a, e in elam if a == s)
    for e, p in zip(es, xraydb.mu_elam(s, np.array(es), kind="photo")): elam[s, e] = float(p)
for v in versions:
    q = [r for r in E if r["version"] == v and float(r["eV"]) > 1000]; d = [(pc(float(r["photo"]), elam[r["element"], float(r["eV"])]), r["element"], r["edge"], float(r["eV"]), int(round(float(r["eV"]) - float(r["edge_eV"])))) for r in q]
    wrong = [x for x in d if x[0] > 5]; S[v]["edges"] = {**stats([x[0] for x in d]), "over_5": len(wrong), "edges_over_5": len({x[1:3] for x in wrong}), "K_edges_over_5": len({x[1] for x in wrong if x[2] == "K"}), "worst": max(d)}
    S[v]["nist_edges"] = [[s, side, e, m, ref, 100 * (m / ref - 1)] for (s, side, e, m), ref in zip(V[v]["nist"], [float(r["cm2_g"]) for r in rows("reference/nist_edges.csv")])]
    mu = {(r["element"], int(r["keV"])): float(r["cm2_g"]) for r in rows("reference/nist_mu.csv")}; G = V[v]["grid"]
    a = [(pc(m, mu[s, e]), s, e) for s, e, m in G]; b = [(pc(m, xraylib.CS_Total(xraylib.SymbolToAtomicNumber(s), e)), s, e) for s, e, m in G]
    S[v]["grid_nist"] = {**stats([x[0] for x in a]), "worst": max(a), "over_2": sum(x[0] > 2 for x in a)}; S[v]["grid_xraylib"] = {**stats([x[0] for x in b]), "worst": max(b), "over_2": sum(x[0] > 2 for x in b)}
    N = {(r["element"], r["transition"]): float(r["experimental_eV"]) for r in rows("reference/nist_lines.csv")}; l = [(abs(x - N[s, t]), s, t) for s, a1, a2 in V[v]["lines"] for t, x in (("KL3", a1), ("KL2", a2))]
    S[v]["lines_eV"] = {"n": len(l), "mean": st.mean(x[0] for x in l), "max": max(l)}
# 5 water, air, sound, circuit
v = versions[-1]; W = {}
for r in V[v]["water"]:
    for f in (IAPWS97, IAPWS95):
        w = f(T=r["T"], P=r["P"])
        for k in ("v", "h", "s", "cp"): W.setdefault(f.__name__ + " " + k, []).append(pc(r[k], getattr(w, k)))
for z, t, p, rho in V[v]["air"]:
    a = Atmosphere(Atmosphere.geop2geom_height(z)); W.setdefault("air p", []).append(pc(p, float(a.pressure[0]))); W.setdefault("air rho", []).append(pc(rho, float(a.density[0]))); W.setdefault("air T (K)", []).append(abs(t - float(a.temperature[0])))
for D, l, f, tl in V[v]["sound"]:
    m = (D / 50) ** 2; ph = 2 * math.pi * f * l / 1000 / math.sqrt(1.4 * 287 * 293.15); z = ph * (1 - 0.002j)
    W.setdefault("silencer, no losses (dB)", []).append(abs(tl - 10 * math.log10(1 + 0.25 * (m - 1 / m) ** 2 * math.sin(ph) ** 2))); W.setdefault("silencer, same losses (dB)", []).append(abs(tl - 20 * math.log10(abs(cmath.cos(z) + 0.5j * (m + 1 / m) * cmath.sin(z)))))
for r, c, f, g in V[v]["rc"]: W.setdefault("RC gain", []).append(pc(g, 1 / math.sqrt(1 + (2 * math.pi * f * (r + 50) * c) ** 2)))
S["reference"] = {k: stats(d) for k, d in W.items()}; same = {k: all(V[x][k] == V[v][k] for x in versions) for k in ("water", "air", "sound", "rc", "lines")}; S["same_in_every_version"] = same
for x in versions: S[x]["replay"] = V[x]["replay"]; S[x]["checks"] = V[x]["checks"] and [len(V[x]["checks"]), sum(c["inside"] for c in V[x]["checks"])]
if "0.6.0" in V:
    A, B = V["0.6.0"]["presets"], V[v]["presets"]; S["preset_changes_percent"] = {p: {k: round(100 * (B[p][k] / A[p][k] - 1), 3) for k in A[p] if A[p][k] and abs(B[p].get(k, 0) / A[p][k] - 1) > 5e-5} for p in A}
S["tools"] = {"xraydb": xraydb.__version__, "xraylib": xraylib.__version__, "numpy": np.__version__}
json.dump(S, open(R("results", "summary.json"), "w"), indent=1, default=str)
json.dump({x: {"checks": V[x]["checks"]} for x in versions if V[x]["checks"]}, open(R("results", "lab_checks.json"), "w"), indent=1)
# figures
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
plt.rcParams.update({"font.size": 10, "font.family": "DejaVu Sans", "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "grid.color": "#e3e7ea", "axes.axisbelow": True, "figure.dpi": 200}); C = {"0.5.0": "#b5541c", "0.6.0": "#8a949b", "0.6.1": "#1f6fa8"}; M = {"0.5.0": "o", "0.6.0": "s", "0.6.1": "^"}
def save(f, n): f.tight_layout(); f.savefig(R("results", n)); plt.close(f)
f, ax = plt.subplots(figsize=(6.6, 3.6))
for x in ("0.5.0", v):
    t = [(float(r["asked_MW"]), float(r["turbine_MW"])) for r in rows("results/transfer.csv") if r["version"] == x]; ax.plot(*zip(*t), ".", ms=3.2, color=C.get(x), label="Version " + x + (" (0.6.0 is the same)" if x != "0.5.0" else ""))
ax.set(xlabel="Thermal power of the reactor (MW)", ylabel="Heat supplied to the turbine (MW)", xlim=(0, 4850), ylim=(0, 5200)); ax.legend(frameon=False, loc="upper left"); save(f, "fig_transfer.png")
f, axs = plt.subplots(1, 3, figsize=(7.2, 3.1))
for ax, (s, name, lo, hi) in zip(axs, [("Ce", "Cerium", 36500, 42500), ("Gd", "Gadolinium", 45000, 53000), ("Mo", "Molybdenum", 19940, 20060)]):
    es = [r for r in json.load(open(R("results", "curves.json"))) if r["s"] == s]
    for r in es: ax.plot(np.array(r["E"]) / 1000, r["mu"], "-" if r["v"] == v else "--", color=C.get(r["v"]), lw=1.8, label=r["v"])
    n = [(float(r["eV"]) / 1000, float(r["cm2_g"])) for r in rows("reference/nist_edges.csv") if r["element"] == s]; ax.plot(*zip(*n), "o", mfc="none", mec="#111", ms=6, label="NIST"); ax.set(title=name, xlabel="Energy (keV)", xlim=(lo / 1000, hi / 1000)); ax.title.set_fontsize(10)
axs[0].set_ylabel("μ/ρ (cm²/g)"); axs[0].legend(frameon=False, fontsize=8); axs[2].ticklabel_format(useOffset=False); axs[2].set_xticks([19.95, 20.0, 20.05]); save(f, "fig_edges.png")
f, ax = plt.subplots(figsize=(6.6, 3.4))
for x in ("0.6.0", v):
    g = np.sort([max(1e-14, abs(float(r["gap_percent_of_heat"]))) for r in T if r["version"] == x and r["case"] == "random" and r["possible"] == "true"]); ax.step(g, np.arange(1, len(g) + 1) / len(g) * 100, color=C[x], lw=2, label=f"Version {x} ({len(g):,} designs)")
ax.set(xscale="log", xlabel="Heat unaccounted for (% of the heat supplied)", ylabel="Share of designs (%)", ylim=(0, 102)); ax.legend(frameon=False, loc="center", bbox_to_anchor=(0.45, 0.68)); save(f, "fig_turbine.png")
for x in versions: print(x, json.dumps({k: S[x][k] for k in S[x] if k not in ("nist_edges",)}, default=str)[:2600], "\n")
print(json.dumps({k: S[k] for k in ("reference", "same_in_every_version", "preset_changes_percent")}, indent=0)[:5200])
for x in versions[1:]: print(x, *[f"{a[0]} {a[1]} {a[2]} {a[3]:.3f} {a[4]} {a[5]:+.2f}%" for a in S[x]["nist_edges"]], sep="\n ")
