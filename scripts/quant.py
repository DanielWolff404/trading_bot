"""Local walk-forward study. No transport, trade decisions or persisted estimators."""
import os
for var in ('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','VECLIB_MAXIMUM_THREADS'):
    os.environ[var]='1'

import hashlib
import json
import random
import time
from collections import Counter, defaultdict
from itertools import groupby
from pathlib import Path
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.impute import SimpleImputer
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier
from lightgbm import LGBMClassifier
from prediction_score import SEED, MODELS, Metrics, forecasts, largest

ROOT=Path('.local/quant')
TASKS=('regime','first')
BASES=('random','majority','momentum','reversion','intelligence','geometry')
ALGORITHMS=('Logistic regression','Random forest','XGBoost','LightGBM')
GROUPS=('Statistics','Statistics + geometry','Full')
SYMBOLS=('SPY','QQQ','AAPL','NVDA','MSFT','TSLA')
HORIZON=1800000


def save(name,value):
    tmp=ROOT/(name+'.tmp')
    tmp.write_text(json.dumps(value,allow_nan=False))
    tmp.replace(ROOT/(name+'.json'))


def status(state,completed):
    save('status',dict(state=state,completed=completed,total=len(TASKS)*len(ALGORITHMS)*len(GROUPS)*6,updated=int(time.time()*1000)))


def load():
    raw=(ROOT/'features.json').read_bytes()
    assert hashlib.sha256(raw).hexdigest()=='9deb1cd7bc406ca9678b1241eb850f267e359051bb548cb7781b45870281c2d5'
    rows=json.loads(raw)
    assert len({r['id'] for r in rows})==len(rows)==12924
    assert {r['day'] for r in rows}==set(range(180))
    ends={}
    for r in rows:
        assert r['symbol'] in SYMBOLS and ends.get(r['symbol'],0)<=r['cutoff']
        ends[r['symbol']]=r['cutoff']+HORIZON
    return rows


def replay(rows):
    by_id={r['id']:r for r in rows}
    calls={}
    history=defaultdict(Counter)
    rng=random.Random(SEED)
    with open('.local/prediction/observations.ndjson') as f:
        for index,(day,group) in enumerate(groupby(map(json.loads,f),lambda x:x['day'])):
            assert index==day
            batch=list(group)
            for r in batch:
                if day<60 or r['y'] is None:
                    continue
                preds={m:(c,p) for m,c,p in forecasts(r,history,rng)}
                t=r['task']
                if t in TASKS:
                    original=by_id[r['id']]
                    assert original[t]==r['y'] and original['cutoff']==r['cutoff'] and original['day']==day
                    calls[t,r['id']]=preds
            for r in batch:
                if r['y'] is not None:
                    for m in MODELS[1:]:
                        history[r['task'],m,r.get(m)][r['y']]+=1
    for r in json.loads(Path('.local/advantage/fits.json').read_text()):
        if r['model']=='geometry':
            calls[r['task'],r['id']]['geometry']=largest(r['p']),r['p']
    assert len(calls)==8604+8077
    return calls


def estimator(name):
    trees=dict(n_estimators=64,max_depth=3,learning_rate=.05,n_jobs=1,random_state=SEED)
    if name==ALGORITHMS[0]:
        model=LogisticRegression(C=.25,max_iter=500)
    elif name==ALGORITHMS[1]:
        model=RandomForestClassifier(n_estimators=100,max_depth=6,min_samples_leaf=40,
                                     n_jobs=1,random_state=SEED)
    elif name==ALGORITHMS[2]:
        model=XGBClassifier(**trees,tree_method='hist',min_child_weight=15)
    else:
        assert name==ALGORITHMS[3]
        model=LGBMClassifier(**trees,num_leaves=8,min_child_samples=40,verbosity=-1,
                             deterministic=True,force_col_wise=True)
    return make_pipeline(SimpleImputer(strategy='median',add_indicator=True,keep_empty_features=True),
                         StandardScaler(),model)


def windows(days,times):
    for start in range(60,180,20):
        test=(days>=start)&(days<start+20)
        train=(days<start)&(times+HORIZON<times[test].min())
        assert train.any() and days[train].max()<days[test].min()
        yield train,test


def matrix(rows,group):
    keys=['stats','geometry','tjr'][:GROUPS.index(group)+1]
    names=[k for key in keys for k in rows[0][key]]+list(SYMBOLS)
    x=np.array([[r[key][k] for key in keys for k in rows[0][key]]+
                [int(r['symbol']==s) for s in SYMBOLS] for r in rows],dtype=float)
    return x,names


def loss(y,p):
    return ((np.eye(p.shape[1])[y]-p)**2).mean(axis=1)


def predict(model,x):
    # The LightGBM sklearn wrapper invents column names for ndarray input.
    # Preserve the fitted transformation and feed the same order to the native booster.
    learner=model[-1]
    if isinstance(learner,LGBMClassifier):
        arr=model[:-1].transform(x)
        assert arr.shape[1]==learner.booster_.num_feature()
        p=learner.booster_.predict(arr,num_threads=1)
        return np.column_stack((1-p,p)) if p.ndim==1 else p
    return model.predict_proba(x)


def fit(rows,task,name,group):
    x,names=matrix(rows,group)
    days=np.array([r['day'] for r in rows])
    times=np.array([r['cutoff'] for r in rows])
    y=np.array([r[task] for r in rows])
    k=3 if task=='regime' else 2
    probs=np.full((len(y),k),np.nan)
    rng=np.random.default_rng(SEED)
    importance=Counter()
    insample=[]
    for train,test in windows(days,times):
        model=estimator(name).fit(x[train],y[train])
        insample.append(float(loss(y[train],predict(model,x[train])).mean()))
        xt=x[test]
        probs[test]=predict(model,xt)
        if group=='Full':
            base=loss(y[test],probs[test]).sum()
            # Shuffle the entire instrument encoding together, never a single dummy.
            for j,label in enumerate(names[:-6]+['instrument']):
                damaged=xt.copy()
                ix=slice(j,None) if label=='instrument' else j
                damaged[:,ix]=xt[rng.permutation(len(xt)),ix]
                importance[label]+=float(loss(y[test],predict(model,damaged)).sum()-base)
    oos=probs[days>=60]
    assert np.isfinite(oos).all() and np.allclose(oos.sum(axis=1),1)
    return oos.argmax(axis=1),oos,float(np.mean(insample)),[
        dict(feature=f,gain=v/len(oos)) for f,v in importance.most_common()]


def summarize(rows,task,name,group,calls,p,training=None,importance=None):
    k=p.shape[1]
    truth=np.array([r[task] for r in rows])
    blocks=np.array([(r['day']-60)//5 for r in rows])
    errors=loss(truth,p)
    metrics=Metrics(k)
    for y,c,probs,r in zip(truth.tolist(),calls.tolist(),p.tolist(),rows):
        metrics.add(y,c,probs,r['gross'])
    positive=[r for c,r in zip(calls,rows) if c==k-1]
    def mean(field):
        return float(np.mean([r[field] for r in positive])) if positive else None
    reliability=[]
    for (j,b),v in sorted(metrics.bins.items()):
        reliability.append(dict(label=j,bin=b,n=v['n'],forecast=v['sum']/v['n'],actual=v['yes']/v['n']))
    folds=[float(errors[blocks//4==i].mean()) for i in range(6)]
    result=dict(task=task,model=name,group=group,**metrics.summary(),classes=list(metrics.classes()),
                reliability=reliability,positive=len(positive),gross=mean('gross'),net=mean('net'),
                train=training,folds=folds,importance=importance or [])
    return result,np.bincount(blocks,weights=errors,minlength=24)


def compare(losses):
    rng=np.random.default_rng(SEED)
    signs=rng.choice([-1,1],(99999,24)).astype(np.int32)
    rows=[]
    for task in TASKS:
        for model in ALGORITHMS:
            pairs=[(GROUPS[2],base) for base in (*BASES,*GROUPS[:2])]+[(GROUPS[1],GROUPS[0])]
            for group,base in pairs:
                diff=losses[task,base if base in BASES else model,base]-losses[task,model,group]
                values=np.rint(diff*1e10).astype(np.int64)
                p=(1+int(np.count_nonzero(np.abs(signs@values)>=abs(values.sum()))))/100000
                rows.append(dict(task=task,model=model,group=group,base=base,
                                 gain=float(diff.sum())/(8604 if task=='regime' else 8077),p=p))
    adj=0
    assert len(rows)==72
    for i,r in enumerate(sorted(rows,key=lambda x:x['p'])):
        adj=max(adj,min(1,r['p']*(len(rows)-i)))
        r['holm']=adj
    return rows


def run():
    status('Training',0)
    data=load()
    baselines=replay(data)
    scores,losses=[],{}
    done=0
    for task in TASKS:
        rows=[r for r in data if r[task] is not None]
        evaluation=[r for r in rows if r['day']>=60]
        assert len(evaluation)==(8604 if task=='regime' else 8077)
        for base in BASES:
            c,p=zip(*(baselines[task,r['id']][base] for r in evaluation))
            score,losses[task,base,base]=summarize(evaluation,task,base,'Benchmark',np.array(c),np.array(p))
            scores.append(score)
        for name in ALGORITHMS:
            for group in GROUPS:
                pred=fit(rows,task,name,group)
                score,losses[task,name,group]=summarize(evaluation,task,name,group,*pred)
                scores.append(score)
                done+=6
                status('Training',done)
                print(done,task,name,group,flush=True)
    save('results',dict(scores=scores,tests=compare(losses),sessions=180,updated=int(time.time()*1000)))
    status('Complete',done)


if __name__=='__main__':
    try:
        run()
    except Exception:
        status('Failed',0)
        raise
