from hall import *
import math
LB=0.45359237
# Linea worked example: 185 lb, 4 days, daily tracking, looser weekends, cut = lose 10 lb
w0=185*LB; goal=175*LB
maint=185*14.75        # Linea maintenance kcal
cm=70*2.54; age=30
rate=0.0075
def linea_weeks(A): return round(1+math.log(185/175)/(-math.log(1-rate*A)))
print("Linea weeks: perfect A=1 ->",linea_weeks(1),"| daily/same 0.9 ->",linea_weeks(0.9),"| daily/looser 0.675 ->",linea_weeks(0.675))
defi_full=min(rate*185*3500/7, 0.25*maint)
print("Linea planned deficit kcal/d:",round(defi_full), "maint",round(maint))
for label,adh in (("perfect",1.0),("daily+same (0.90)",0.90),("daily+looser (0.675)",0.675)):
    defi=defi_full*adh
    print(f"\n{label}: realised deficit {defi:.0f} kcal/d")
    for bf in (0.15,0.20,0.25):
        res=run(w0,cm,age,bf,None,-defi,200,ee0_kcal=maint)
        # first day when loss >= 10 lb
        tgt=10*LB
        day=next((d for d,bw,_,_ in res if res[0][1]-bw>=tgt),None)
        wk=None if day is None else day/7
        loss12=(res[0][1]-res[84][1])/LB
        fat12=(res[0][2]-res[84][2])/LB
        print(f"  BF {int(bf*100)}%: Hall reaches 10 lb at {wk:.1f} wk | 12-wk loss {loss12:.1f} lb (fat {fat12:.1f}) | static 3500 rule 12 wk: {defi*84/3500:.1f} lb")
