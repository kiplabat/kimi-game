"""Compares what run.mjs, physics.mjs and scan.mjs wrote with references, and writes results/summary.json and the figures.

References: NIST X-ray mass attenuation coefficients and transition energies, tables of stopping power and range, CoolProp and
published machine figures (all frozen in reference/), xraydb (the source of the lab's X-ray table), xraylib, IAPWS-IF97 and
IAPWS-95 (iapws), the ICAO atmosphere (ambiance), and closed formulas."""
import cmath, csv, json, math, os, statistics as st, warnings
warnings.simplefilter("ignore")
import numpy as np, xraydb, xraylib
from iapws import IAPWS95, IAPWS97
from ambiance import Atmosphere
H = os.path.dirname(os.path.abspath(__file__)); R = lambda *p: os.path.join(H, *p)
rows = lambda p: list(csv.DictReader(open(R(p)))); V = json.load(open(R("results", "values.json"))); S = {"version": V["version"]}
pc = lambda a, b: abs(a / b - 1) * 100
def stats(d): d = sorted(d); return {"n": len(d), "median": st.median(d), "p95": float(np.percentile(d, 95)), "max": d[-1]}
# 1 heat transfer
t = [(float(r["asked_MW"]), float(r["turbine_MW"])) for r in rows("results/transfer.csv")]; S["transfer"] = {"n": len(t), "wrong": sum(abs(b / a - 1) > 1e-6 for a, b in t)}
# 2 chosen number of steam generators
L = rows("results/loops.csv")
for name in dict.fromkeys(r["set"] for r in L):
    q = [r for r in L if r["set"] == name]; S["loops_" + name] = {"n": len(q), "power_changed": sum(abs(float(r["turbine_MW"]) / float(r["asked_MW"]) - 1) > 1e-6 for r in q), "heat_fails": sum(r["heat_rows_ok"] != "true" for r in q), "any_fails": sum(r["all_rows_ok"] != "true" for r in q), "told": sum(r["told"] == "true" for r in q)}
# 3 first law of the turbine
T = rows("results/turbine.csv"); q = [r for r in T if r["case"] == "random" and r["possible"] == "true"]; g = [abs(float(r["gap_percent_of_heat"])) for r in q]
S["turbine"] = {**stats(g), "impossible": sum(r["case"] == "random" and r["possible"] != "true" for r in T), "named": {r["case"]: {"eta": float(r["eta"]), "gap": float(r["gap_percent_of_heat"])} for r in T if r["case"] != "random"}}
# 4 absorption
E = rows("results/edges.csv"); elam = {(r["element"], float(r["eV"])): None for r in E}
for s in {k[0] for k in elam}:
    es = sorted(e for a, e in elam if a == s)
    for e, p in zip(es, xraydb.mu_elam(s, np.array(es), kind="photo")): elam[s, e] = float(p)
S["edges"] = stats([pc(float(r["photo"]), elam[r["element"], float(r["eV"])]) for r in E if float(r["eV"]) > 1000])
S["nist_edges"] = [[s, side, e, m, ref, 100 * (m / ref - 1)] for (s, side, e, m), ref in zip(V["nist"], [float(r["cm2_g"]) for r in rows("reference/nist_edges.csv")])]
mu = {(r["element"], int(r["keV"])): float(r["cm2_g"]) for r in rows("reference/nist_mu.csv")}; G = V["grid"]
a = [(pc(m, mu[s, e]), s, e) for s, e, m in G]; b = [(pc(m, xraylib.CS_Total(xraylib.SymbolToAtomicNumber(s), e)), s, e) for s, e, m in G]
S["grid_nist"] = {**stats([x[0] for x in a]), "worst": max(a)}; S["grid_xraylib"] = {**stats([x[0] for x in b]), "worst": max(b)}
N = {(r["element"], r["transition"]): float(r["experimental_eV"]) for r in rows("reference/nist_lines.csv")}; l = [(abs(x - N[s, k]), s, k) for s, a1, a2 in V["lines"] for k, x in (("KL3", a1), ("KL2", a2))]
S["lines_eV"] = {"n": len(l), "mean": st.mean(x[0] for x in l), "max": max(l)}
# 5 water, air, sound, circuit
W = {}
for r in V["water"]:
    for f in (IAPWS97, IAPWS95):
        w = f(T=r["T"], P=r["P"])
        for k in ("v", "h", "s", "cp"): W.setdefault(f.__name__ + " " + k, []).append(pc(r[k], getattr(w, k)))
for z, t_, p, rho in V["air"]:
    a = Atmosphere(Atmosphere.geop2geom_height(z)); W.setdefault("air p", []).append(pc(p, float(a.pressure[0]))); W.setdefault("air rho", []).append(pc(rho, float(a.density[0]))); W.setdefault("air T (K)", []).append(abs(t_ - float(a.temperature[0])))
for D, l, f, tl in V["sound"]:
    m = (D / 50) ** 2; ph = 2 * math.pi * f * l / 1000 / math.sqrt(1.4 * 287 * 293.15); z = ph * (1 - 0.002j)
    W.setdefault("silencer, no losses (dB)", []).append(abs(tl - 10 * math.log10(1 + 0.25 * (m - 1 / m) ** 2 * math.sin(ph) ** 2))); W.setdefault("silencer, same losses (dB)", []).append(abs(tl - 20 * math.log10(abs(cmath.cos(z) + 0.5j * (m + 1 / m) * cmath.sin(z)))))
for r, c, f, g in V["rc"]: W.setdefault("RC gain", []).append(pc(g, 1 / math.sqrt(1 + (2 * math.pi * f * (r + 50) * c) ** 2)))
S["reference"] = {k: stats(d) for k, d in W.items()}; S["replay"] = V["replay"]; S["checks"] = {"n": len(V["checks"]), "inside": sum(c["inside"] for c in V["checks"])}
# 6 radiation, fluids, lift, machines: one group at a time, tuned quantities apart from independent ones
P = rows("results/physics.csv"); Q = {}
for r in P: Q.setdefault(r["kind"], {}).setdefault(r["group"], []).append((abs(float(r["off_percent"])), r["what"]))
S["physics"] = {k: {g: {**stats([x[0] for x in l]), "worst": max(l)[1]} for g, l in d.items()} for k, d in Q.items()}
S["machines"] = [[r["what"], float(r["value"]), float(r["ref"]), r["unit"], round(float(r["off_percent"]), 2), r["kind"]] for r in P if r["group"] in ("accel", "fusion")]
S["scan"] = [[r["object"], r["axis"], float(r["true_mm"]), float(r["scanned_mm"]), r["see_through"] == r["taken_as_see_through"]] for r in rows("results/scan.csv")]
S["tools"] = {"xraydb": xraydb.__version__, "xraylib": xraylib.__version__, "numpy": np.__version__}
json.dump(S, open(R("results", "summary.json"), "w"), indent=1, default=str); json.dump({"version": V["version"], "checks": V["checks"]}, open(R("results", "lab_checks.json"), "w"), indent=1)
# figures: differences in per cent, so that one scale holds every quantity
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter
INK, SOFT = "#191919", "#666666"; C = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"]; MK = ["o", "s", "^", "D", "v"]
plt.rcParams.update({"font.size": 9, "font.family": "DejaVu Sans", "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "grid.color": "#ebebeb", "axes.axisbelow": True, "axes.edgecolor": "#c4c4c4", "text.color": INK, "axes.labelcolor": SOFT, "xtick.color": SOFT, "ytick.color": SOFT, "axes.titlesize": 9.5, "axes.titlelocation": "left", "axes.titlecolor": INK, "figure.dpi": 200})
def save(f, n): f.tight_layout(); f.savefig(R("results", n)); plt.close(f)
def plain(ax): ax.xaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:,.6g}")); ax.axhline(0, color="#9a9a9a", lw=1)
f, axs = plt.subplots(1, 3, figsize=(7.2, 3.3)); kinds = ["Electron", "Proton", "Alpha particle", "Carbon ion", "Muon"]; mats = ["Water", "Iron", "Tungsten", "Lead", "Uranium"]
energy = lambda r: float(r["what"].rsplit(", ", 1)[1].split()[0])
for ax, g, title in ((axs[0], "stopping", "Energy loss"), (axs[1], "range", "Range")):
    for i, k in enumerate(kinds): d = [(energy(r), float(r["off_percent"])) for r in P if r["group"] == g and r["what"].startswith(k)]; ax.plot(*zip(*d), MK[i], ms=4.5, color=C[i], mec="white", mew=.5, label=k)
    ax.set(xscale="log", title=title, xlabel="Energy (MeV)", ylim=(-20, 20), xlim=(.005, 3e6)); plain(ax)
axs[0].xaxis.set_major_formatter(matplotlib.ticker.LogFormatterMathtext()); axs[1].xaxis.set_major_formatter(matplotlib.ticker.LogFormatterMathtext())
for i, k in enumerate(mats): d = [(energy(r), float(r["off_percent"])) for r in P if r["group"] == "photons" and r["what"].startswith(k)]; axs[2].plot(*zip(*d), MK[i], ms=4.5, color=C[i], mec="white", mew=.5, label=k)
axs[2].set(xscale="log", title="Absorption of photons", xlabel="Energy (MeV)", ylim=(-5, 5)); plain(axs[2]); axs[0].set_ylabel("Lab minus reference (%)")
h, n = axs[0].get_legend_handles_labels(); axs[1].legend(h, n, frameon=False, fontsize=7, loc="lower right", labelcolor=SOFT); axs[2].legend(frameon=False, fontsize=7, loc="lower right", ncol=2, labelcolor=SOFT); save(f, "fig_radiation.png")
f, axs = plt.subplots(1, 3, figsize=(7.2, 3.0), sharex=False)
for ax, (s, name, lo, hi) in zip(axs, [("Ce", "Cerium", 36500, 42500), ("Gd", "Gadolinium", 45000, 53000), ("Mo", "Molybdenum", 19940, 20060)]):
    r = next(r for r in json.load(open(R("results", "curves.json"))) if r["s"] == s); ax.plot(np.array(r["E"]) / 1000, r["mu"], color=C[0], lw=1.8, label="Kimi Lab")
    n = [(float(r["eV"]) / 1000, float(r["cm2_g"])) for r in rows("reference/nist_edges.csv") if r["element"] == s]; ax.plot(*zip(*n), "o", mfc="none", mec=INK, ms=6, label="NIST"); ax.set(title=name, xlabel="Energy (keV)", xlim=(lo / 1000, hi / 1000))
axs[0].set_ylabel("μ/ρ (cm²/g)"); axs[0].legend(frameon=False, fontsize=8, labelcolor=SOFT); axs[2].ticklabel_format(useOffset=False); axs[2].set_xticks([19.95, 20.0, 20.05]); save(f, "fig_edges.png")
groups = [("gas rho", "Density"), ("gas c", "Speed of sound"), ("gas cp", "Heat capacity"), ("gas mu", "Viscosity"), ("gas k", "Heat conduction")]
f, ax = plt.subplots(figsize=(6.6, 2.9))
for i, (g, name) in enumerate(groups[::-1]): d = [float(r["off_percent"]) for r in P if r["group"] == g]; ax.plot(d, i + np.linspace(-.28, .28, len(d)), "o", ms=4, color=C[0], mec="white", mew=.5)
ax.axvline(0, color="#9a9a9a", lw=1); ax.set(yticks=range(5), yticklabels=[n for _, n in groups[::-1]], xlabel="Lab minus CoolProp (%), 14 gases, −100 to 500 °C, 1 and 20 bar", xlim=(-16, 16)); ax.grid(axis="y", visible=False); ax.tick_params(axis="y", length=0, labelcolor=INK); save(f, "fig_media.png")
m = [r for r in P if r["group"] in ("accel", "fusion")][::-1]; f, ax = plt.subplots(figsize=(7.2, 4.6))
for i, r in enumerate(m): x = float(r["off_percent"]); tuned = r["kind"] == "tuned"; ax.plot([0, x], [i, i], color=C[0], lw=2, solid_capstyle="butt"); ax.plot(x, i, "o", ms=7, color=C[0], mfc="white" if tuned else C[0], mew=1.6); ax.text(33, i, f"{float(r['value']):,.3g}", va="center", ha="right", fontsize=8); ax.text(43, i, (">" if "more than" in r["what"] else "") + f"{float(r['ref']):,.4g}", va="center", ha="right", fontsize=8)
ax.text(33, len(m) - .1, "Lab", ha="right", fontsize=8, color=SOFT); ax.text(43, len(m) - .1, "Published", ha="right", fontsize=8, color=SOFT); ax.axvline(0, color="#9a9a9a", lw=1)
ax.set(yticks=range(len(m)), yticklabels=[r["what"].replace(" (it starts at 72 MeV, the lab at rest)", "").replace(" (published as more than 4)", "") + (f" ({r['unit']})" if r["unit"] else "") for r in m], xlim=(-20, 44), xticks=[-20, -10, 0, 10, 20], ylim=(-.7, len(m) + .6)); ax.set_xlabel("Lab minus published (%)", x=.3125); ax.grid(axis="y", visible=False); ax.tick_params(axis="y", length=0, labelcolor=INK, labelsize=8); save(f, "fig_machines.png")
print(json.dumps({k: S[k] for k in S if k not in ("nist_edges", "machines", "scan", "turbine")}, indent=0, default=str)[:9000]); print({k: S["turbine"][k] for k in ("n", "median", "max", "impossible")})
