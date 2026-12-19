# Synthetic test of an intake + trend-weight expenditure estimator.
# "Truth" is the Hall-style dynamic model (reimplemented), the estimator uses the 3,500 kcal/lb rule.
import random, math, statistics as st
from hall import rhoF,rhoL,gF,gL,etaF,etaL,bTEF,bAT,tauAT,C,KJ,mifflin
LB=0.45359237
def simulate(seed, true_mult, prior_maint, plan_deficit, log_bias, miss_p, days=56, bf=0.20, noise=1.0, intake_sd=0.08):
    rnd=random.Random(seed)
    kg0=185*LB; cm=70*2.54; age=30
    F=kg0*bf; L=kg0-F
    maint_true=prior_maint*true_mult           # the person's real maintenance (kcal/day)
    ee0=maint_true*KJ
    rmr0=mifflin(kg0,cm,age)*KJ
    delta=((1-bTEF)*ee0-rmr0)/kg0
    K=rmr0-gF*F-gL*L
    Ib=ee0; AT=0.0
    plan_intake=maint_true-plan_deficit      # what they aim to eat
    T=None; trend=[]; logged=[]; true_ee=[]; wts=[]
    for d in range(days):
        I_true=plan_intake*(1+rnd.gauss(0,intake_sd))           # real intake that day
        I=I_true*KJ
        p=C/(C+F); BW=F+L
        E0=K+gF*F+gL*L+delta*BW+bTEF*I+AT
        S=(I-E0)/(1+etaF*(1-p)/rhoF+etaL*p/rhoL)
        E=(I-S)/KJ
        true_ee.append(E)
        F+=(1-p)*S/rhoF; L+=p*S/rhoL
        AT+=(-AT+bAT*(I-Ib))/tauAT
        w_obs=(F+L)/LB+rnd.gauss(0,noise)
        T=w_obs if T is None else T+0.1*(w_obs-T)
        trend.append(T)
        logged.append(None if rnd.random()<miss_p else I_true*(1+log_bias+rnd.gauss(0,0.05)))
    return trend,logged,true_ee

def estimate(trend,logged,d,win=14):
    idx=range(d-win+1,d+1)
    ys=[trend[i] for i in idx]; xs=list(range(win))
    mx=st.mean(xs); my=st.mean(ys)
    slope=sum((x-mx)*(y-my) for x,y in zip(xs,ys))/sum((x-mx)**2 for x in xs)   # lb/day
    li=[logged[i] for i in idx if logged[i] is not None]
    if len(li)<win-4: return None
    return st.mean(li)-slope*3500

def run(n=400, log_bias=0.0, miss_p=0.10, noise=1.0):
    res={14:[],21:[],28:[],42:[],55:[]}; prior_err=[]
    for s in range(n):
        rnd=random.Random(1000+s)
        mult=1+rnd.uniform(-0.15,0.15)
        prior=2729.0
        trend,logged,tee=simulate(s,mult,prior,plan_deficit=0.0*prior+500,log_bias=log_bias,miss_p=miss_p,noise=noise)
        prior_err.append(abs(prior-prior*mult))
        for d in res:
            est=estimate(trend,logged,d)
            truth=st.mean(tee[d-13:d+1])
            if est is not None: res[d].append((est-truth))
    return res,prior_err

if __name__=="__main__":
    for lb in (0.0,-0.10):
        for noise in (1.0,):
            res,pe=run(log_bias=lb,noise=noise)
            print(f"\nlogging bias {lb:+.0%}, daily scale noise {noise} lb, 10% days unlogged, 400 simulated users, 500 kcal planned deficit")
            print(f"  day 0 prior (weight multiplier) median abs error: {st.median(pe):.0f} kcal")
            for d,v in res.items():
                ae=[abs(x) for x in v]
                print(f"  day {d+1:>2}: n={len(v)} median abs err {st.median(ae):.0f} kcal | mean signed {st.mean(v):+.0f} | 90th pct abs {sorted(ae)[int(.9*len(ae))]:.0f}")
