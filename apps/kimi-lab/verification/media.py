"""Reference properties from CoolProp's equations of state, for reference/media.csv. pip install CoolProp"""
import csv, json, CoolProp
from CoolProp.CoolProp import PropsSI as P
G = {"air": "Air", "n2": "Nitrogen", "o2": "Oxygen", "co2": "CarbonDioxide", "he": "Helium", "h2": "Hydrogen", "ne": "Neon", "ar": "Argon", "kr": "Krypton", "xe": "Xenon", "ch4": "Methane", "co": "CarbonMonoxide", "sf6": "SulfurHexafluoride", "steam": "Water"}
L = {"water": "Water", "heavy": "HeavyWater", "ethanol": "Ethanol", "methanol": "Methanol", "ammonia": "Ammonia", "lng": "Methane", "lox": "Oxygen", "ln2": "Nitrogen", "lh2": "ParaHydrogen", "propane": "n-Propane", "r134a": "R134a", "kerosene": "n-Dodecane", "petrol": "n-Heptane"}
FIT = json.load(open("../src/data/liquids.json"))  # the range each fit was made for
out = [["medium", "C", "bar", "rho", "mu", "c", "cp", "k", "source"]]
def one(k, f, T, b):
    r = [k, round(T - 273.15, 2), b]
    for n in "DVACL":
        try: v = f"{P(n, 'T', T, 'P', b * 1e5, f):.7g}"
        except Exception: v = ""
        r.append("" if v in ("inf", "nan") else v)
    out.append(r + [f"CoolProp {CoolProp.__version__}, {f}"])
for k, f in G.items():
    for t, b in [(-100, 1), (15, 1.01325), (15, 20), (200, 1), (200, 20), (300 if k == "sf6" else 500, 1)]:
        T = t + 273.15; Tc = P("Tcrit", f)
        if T < Tc * 1.0 and (T < P("Ttriple", f) or b * 1e5 > 0.95 * P("P", "T", T, "Q", 1, f)): continue
        if k == "co2" and t < -70 or k in ("kr", "xe") and t < -90 or k == "sf6" and (t < -40 or t > 300) or k == "steam" and t < 105: continue
        one(k, f, T, b)
for k, f in L.items():
    lo, hi = FIT[k]["T"][0], min(P("T", "P", 101325, "Q", 0, f) - 1, 420)
    for x in (0.1, 0.5, 0.95): one(k, f, lo + x * (hi - lo), 1.01325)
csv.writer(open("reference/media.csv", "w"), lineterminator="\n").writerows(out)
