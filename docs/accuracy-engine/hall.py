# Reimplementation of the Hall dynamic energy-balance model from published constants
# (Hall 2011 Lancet web appendix constants as quoted on the page I opened). Units: kJ, kg, days.
import math
KJ=4.184
rhoF,rhoL=39500.0,7600.0
gF,gL=13.0,92.0
etaF,etaL=750.0,960.0
bTEF,bAT,tauAT=0.10,0.14,14.0
C=10.4*rhoL/rhoF

def mifflin(kg,cm,age,male=True):
    return 10*kg+6.25*cm-5*age+(5 if male else -161)

def run(kg0,cm,age,bf,pal,intake_delta_kcal,days,male=True,ee0_kcal=None):
    F0=kg0*bf; L0=kg0-F0
    rmr0=mifflin(kg0,cm,age,male)*KJ
    ee0=(ee0_kcal*KJ) if ee0_kcal else pal*rmr0
    delta=((1-bTEF)*ee0-rmr0)/kg0
    K=rmr0-gF*F0-gL*L0
    Ib=ee0
    I=Ib+intake_delta_kcal*KJ
    F,L,AT=F0,L0,0.0
    out=[]
    for d in range(days+1):
        out.append((d,F+L,F,L))
        p=C/(C+F)
        BW=F+L
        TEF=bTEF*I
        E0=K+gF*F+gL*L+delta*BW+TEF+AT
        S=(I-E0)/(1+etaF*(1-p)/rhoF+etaL*p/rhoL)
        dF=(1-p)*S/rhoF
        dL=p*S/rhoL
        AT+= (-AT+bAT*(I-Ib))/tauAT
        F+=dF; L+=dL
    return out

if __name__=="__main__":
    # sanity check against the published example: 100 kg man, 2 MJ/day lower intake
    res=run(100,180,40,0.25,1.5,-2000/KJ,365*5)
    w0=res[0][1]
    final=res[-1][1]
    print("Hall sanity: 100 kg man, -2 MJ/d")
    for yrs in (0.5,1,2,3,5):
        d=int(365*yrs); print(f"  year {yrs}: {w0-res[d][1]:.1f} kg lost")
    tot=w0-final
    half=next(d for d,bw,_,_ in res if w0-bw>=tot/2)
    print(f"  plateau ~{tot:.1f} kg, half of it by day {half} ({half/365:.2f} yr)")
    print("  static 3500 rule, first year:", round(2000/KJ*365/7716,1),"kg")
