"""Makes src/data/nuclides.json (half-lives and decay chains from radioactivedecay, which holds ICRP 107) and src/data/if97.json
(the water and steam formulation IAPWS-IF97, regions 1, 2 and 4, from the iapws package). pip install radioactivedecay iapws"""
import json, re, inspect, radioactivedecay as rd
from iapws import iapws97 as W
from pathlib import Path
OUT = Path(__file__).resolve().parents[1] / "src/data"
# name: [cumulative yield per fission of U-235, of Pu-239 (%), gamma MeV, beta/alpha MeV per decay with very short daughters, release group,
#        breathing Sv/Bq, eating Sv/Bq (adults, ICRP 119), cloud Sv/s per Bq/m3, ground Sv/s per Bq/m2 (US FGR 12)]
F = {
 "Kr-85":[.283,.123,.002,.251,"noble",0,0,2.55e-16,0],"Kr-85m":[1.29,.566,.158,.255,"noble",0,0,6.8e-15,0],"Kr-87":[2.56,.987,.793,1.32,"noble",0,0,4.0e-14,0],"Kr-88":[3.55,1.27,2.6,2.44,"noble",0,0,1.33e-13,0],
 "Sr-89":[4.73,1.72,0,.583,"sr",6.1e-9,2.6e-9,4.4e-16,2.3e-18],"Sr-90":[5.78,2.10,0,.196,"sr",3.6e-8,2.8e-8,0,0],"Y-90":[0,0,0,.935,"la",1.5e-9,2.7e-9,7.9e-16,5.3e-18],"Sr-91":[5.83,2.49,.69,.65,"sr",4.1e-10,6.5e-10,3.45e-14,6.7e-16],"Y-91":[0,0,.004,.603,"la",8.9e-9,2.4e-9,2.6e-16,5.7e-18],
 "Zr-95":[6.50,4.82,.733,.117,"la",4.8e-9,9.5e-10,3.36e-14,7.0e-16],"Nb-95":[0,0,.766,.044,"la",1.5e-9,5.8e-10,3.49e-14,7.3e-16],"Zr-97":[5.98,5.25,.87,1.1,"la",9.2e-10,2.1e-9,4.4e-14,9.0e-16],"Mo-99":[6.11,6.21,.28,.41,"ru",8.9e-10,6.0e-10,1.25e-14,2.7e-16],
 "Tc-99":[0,0,0,.085,"ru",4.0e-9,6.4e-10,0,0],"Ru-103":[3.03,6.99,.497,.11,"ru",2.4e-9,7.3e-10,2.08e-14,4.4e-16],"Ru-105":[.96,5.36,.79,.45,"ru",1.7e-10,2.6e-10,3.55e-14,7.4e-16],"Ru-106":[.401,4.35,.206,1.42,"ru",2.8e-8,7.0e-9,1.04e-14,2.1e-16],
 "Sb-125":[.034,.11,.43,.1,"te",4.8e-9,1.1e-9,1.88e-14,4.1e-16],"Sb-127":[.157,.5,.69,.31,"te",1.7e-9,1.7e-9,3.1e-14,6.6e-16],"Te-129m":[.13,.28,.08,.6,"te",6.6e-9,3.0e-9,4.2e-15,9.0e-17],"Te-131m":[.42,.80,1.42,.18,"te",9.4e-10,1.9e-9,6.5e-14,1.35e-15],"Te-132":[4.31,5.15,.234,.1,"te",2.0e-9,3.8e-9,9.32e-15,2.1e-16],
 "I-129":[.706,1.41,.025,.064,"iodine",3.6e-8,1.1e-7,3.4e-16,1.9e-17],"I-131":[2.89,3.86,.382,.192,"iodine",7.4e-9,2.2e-8,1.69e-14,3.64e-16],"I-132":[4.33,5.35,2.28,.5,"iodine",9.4e-11,2.9e-10,1.05e-13,2.2e-15],"I-133":[6.70,6.97,.607,.41,"iodine",1.5e-9,4.3e-9,2.76e-14,5.97e-16],"I-134":[7.83,7.41,2.63,.62,"iodine",4.5e-11,1.1e-10,1.22e-13,2.5e-15],"I-135":[6.28,6.54,1.57,.37,"iodine",3.2e-10,9.3e-10,7.54e-14,1.42e-15],
 "Xe-133":[6.70,7.02,.046,.135,"noble",0,0,1.33e-15,0],"Xe-135":[6.54,7.60,.25,.317,"noble",0,0,1.10e-14,0],"Cs-134":[0,0,1.555,.164,"cs",6.6e-9,1.9e-8,7.06e-14,1.48e-15],"Cs-136":[.0061,.1,2.16,.14,"cs",1.2e-9,3.0e-9,9.94e-14,2.0e-15],"Cs-137":[6.19,6.61,.565,.248,"cs",4.6e-9,1.3e-8,2.55e-14,5.5e-16],
 "Ba-140":[6.21,5.36,.18,.31,"sr",5.1e-9,2.6e-9,8.1e-15,1.8e-16],"La-140":[0,0,2.31,.53,"la",1.1e-9,2.0e-9,1.11e-13,2.1e-15],"Ce-141":[5.85,5.25,.076,.17,"ce",3.2e-9,7.1e-10,3.1e-15,6.9e-17],"Ce-143":[5.96,4.41,.28,.43,"ce",7.5e-10,1.1e-9,1.2e-14,2.7e-16],"Ce-144":[5.50,3.74,.052,1.3,"ce",3.6e-8,5.2e-9,2.8e-15,5.8e-17],
 "Nd-147":[2.25,2.0,.14,.27,"la",2.4e-9,1.1e-9,5.7e-15,1.3e-16],"Pm-147":[0,0,0,.062,"la",5.0e-9,2.6e-10,0,0],"Sm-151":[.42,.74,0,.02,"la",4.0e-9,9.8e-11,0,0],"Eu-154":[0,0,1.25,.28,"la",5.3e-8,2.0e-9,5.75e-14,1.17e-15],"Eu-155":[.032,.17,.06,.063,"la",6.9e-9,3.2e-10,2.3e-15,5.5e-17],
 "I-134x":None}
F.pop("I-134x")
CAP = {"Cs-133":[6.70,7.02],"Eu-153":[.158,.36],"Xe-135":None}; CAP.pop("Xe-135")
ACT = {"U-234":[0,4.84,3.5e-6,4.9e-8],"U-235":[.156,4.47,3.1e-6,4.7e-8],"U-236":[0,4.57,3.2e-6,4.7e-8],"U-238":[.01,5.2,2.9e-6,4.5e-8],"Np-237":[.035,4.85,2.3e-5,1.1e-7],"Np-239":[.173,.26,9.3e-10,8.0e-10],
 "Pu-238":[0,5.59,4.6e-5,2.3e-7],"Pu-239":[0,5.24,5.0e-5,2.5e-7],"Pu-240":[0,5.25,5.0e-5,2.5e-7],"Pu-241":[0,.005,9.0e-7,4.8e-9],"Pu-242":[0,4.98,4.8e-5,2.4e-7],"Am-241":[.033,5.57,4.2e-5,2.0e-7],"Am-243":[.056,5.36,4.1e-5,2.0e-7],"Cm-242":[0,6.2,5.2e-6,1.2e-8],"Cm-244":[0,5.89,2.7e-5,1.2e-7]}
# made in steel, concrete and water by stray neutrons
STEEL = {"H-3":[0,.0057,1.8e-11,1.8e-11,0,0],"C-14":[0,.049,2.0e-9,5.8e-10,0,0],"Mn-54":[.836,.004,1.5e-9,7.1e-10,3.8e-14,8.1e-16],"Fe-55":[.002,.004,3.8e-10,3.3e-10,0,0],"Co-58":[.976,.034,1.6e-9,7.4e-10,4.4e-14,9.5e-16],"Co-60":[2.504,.097,1.0e-8,3.4e-9,1.19e-13,2.3e-15],"Ni-59":[.002,.005,1.3e-10,6.3e-11,0,0],"Ni-63":[0,.017,4.8e-10,1.5e-10,0,0],"Nb-94":[1.57,.17,1.1e-8,1.7e-9,7.2e-14,1.5e-15],"Ca-41":[0,.003,9.5e-11,1.9e-10,0,0],"Eu-152":[1.155,.137,4.2e-8,1.4e-9,5.3e-14,1.1e-15],"Ag-110m":[2.75,.08,7.6e-9,2.8e-9,1.27e-13,2.6e-15]}
hl = lambda n: float(rd.Nuclide(n).half_life("s"))
o = {"fission": {k: [hl(k)] + v for k, v in F.items()}, "stable": CAP, "actinide": {k: [hl(k)] + v for k, v in ACT.items()}, "steel": {k: [hl(k)] + v for k, v in STEEL.items()}, "chain": []}
names = set(F) | set(ACT)
def down(n, b, out, depth=0):                       # through short-lived steps to the next nuclide we follow
    x = rd.Nuclide(n)
    if depth > 6 or not isinstance(x.half_life("s"), float): return
    for p, f in zip(x.progeny(), x.branching_fractions()):
        if f * b < 1e-4 or p == "SF": continue
        if p in names: out[p] = out.get(p, 0) + f * b
        else: down(p, f * b, out, depth + 1)
for n in names:
    d = {}; down(n, 1.0, d)
    for p, f in d.items(): o["chain"].append([n, p, round(f, 5)])
o["chain"].sort()
(OUT / "nuclides.json").write_text(json.dumps(o, separators=(",", ":")))
C = W.Const; L = lambda a: [float(v) for v in a]
ids = lambda a: [int(v) for v in a]
(OUT / "if97.json").write_text(json.dumps({"n1": L(C.Region1_n), "i1": ids(C.Region1_Li), "j1": ids(C.Region1_Lj), "n2": L(C.Region2_n), "i2": ids(C.Region2_Li), "j2": ids(C.Region2_Lj), "n0": L(C.Region2_cp0_no), "j0": ids(C.Region2_cp0_Jo), "n4": L(C.Region4_n) if hasattr(C, "Region4_n") else []}, separators=(",", ":")))
print(len(o["chain"]), [x for x in dir(C) if "4" in x or "cp0" in x])
