"""Fits short formulas for liquids to the reference equations of state in CoolProp, for src/data/liquids.json.
Needs: pip install CoolProp numpy. Each property is taken at 1 atm, or just above the boiling pressure where that is higher."""
import json, math, sys
import numpy as np, CoolProp
from CoolProp.CoolProp import PropsSI as P
L = {"water": ("Water", 273.16, 473), "heavy": ("HeavyWater", 277, 473), "ethanol": ("Ethanol", 250, 420), "methanol": ("Methanol", 220, 400), "ammonia": ("Ammonia", 200, 350),
     "lng": ("Methane", 91, 165), "lox": ("Oxygen", 55, 135), "ln2": ("Nitrogen", 64, 112), "lh2": ("ParaHydrogen", 14, 29), "lhe": ("Helium", 2.4, 4.9), "propane": ("n-Propane", 100, 330), "r134a": ("R134a", 180, 340), "kerosene": ("n-Dodecane", 264, 560), "petrol": ("n-Heptane", 190, 470)}
out, worst = {}, {}
def fit(x, y, n): return [float(f"{c:.10g}") for c in np.polyfit(x, y, n)[::-1]]
def val(c, x): return sum(a * x ** i for i, a in enumerate(c))
for k, (f, a, b) in L.items():
    T = np.linspace(a, b, 60); Tc = P("Tcrit", f); q = {"M": P("M", f) * 1000, "Tc": Tc, "pc": P("pcrit", f), "T": [a, b]}; w = {}
    p = [max(101325, 1.02 * P("P", "T", t, "Q", 0, f)) for t in T]; u = (T - a) / (b - a); v = 1 / T * a - 1
    R = {"rho": [P("D", "T", t, "P", s, f) for t, s in zip(T, p)], "mu": [P("V", "T", t, "P", s, f) for t, s in zip(T, p)], "c": [P("A", "T", t, "P", s, f) for t, s in zip(T, p)], "cp": [P("C", "T", t, "P", s, f) for t, s in zip(T, p)], "k": [P("L", "T", t, "P", s, f) for t, s in zip(T, p)], "ps": [P("P", "T", t, "Q", 0, f) for t in T], "st": [P("I", "T", t, "Q", 0, f) for t in T]}
    for n, y in R.items():
        y = np.array(y); c = fit(v, np.log(y), 5) if n in ("mu", "ps") else fit(u, y, 5); g = np.exp(val(c, v)) if n in ("mu", "ps") else val(c, u); q[n] = [float(f"{z:.7g}") for z in c]; w[n] = float(np.max(np.abs(g / y - 1))) * 100
    out[k] = q; worst[k] = w
json.dump({"from": f"CoolProp {CoolProp.__version__}", **out}, open(sys.argv[1], "w"), separators=(",", ":"))
for k, w in worst.items(): print(k, {n: round(e, 2) for n, e in w.items()})
