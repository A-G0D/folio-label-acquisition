"""Independent reconstruction with only development images and answers."""
import base64
import hashlib
import json
from pathlib import Path
from statistics import mean, stdev
import numpy as np
from sklearn.kernel_ridge import KernelRidge
from sklearn.metrics import f1_score

root = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((root/path).read_text())


def shuffle(ids, prefix):
    return sorted(ids, key=lambda i: hashlib.sha256(f"{prefix}/{i}".encode()).digest())


data = read("data/train.json")
labels = read("data/oracle.json")
labels.update({r["id"]: r["label"] for r in data["seed"]})
images = {r["id"]: base64.b64decode(r["image"]) for r in data["seed"]+data["pool"]}
pixels = {k:int.from_bytes(v,"big") for k,v in images.items()}
x = {k:np.unpackbits(np.frombuffer(v,dtype="uint8")).reshape(8,4,8,4).sum(axis=(1,3)).flatten().astype(float)
     for k,v in images.items()}
exclude = {a for a in images if any(a!=b and (pixels[a]^pixels[b]).bit_count()<=51 for b in images)}
study = read("study/deferral/results.json")
assert sorted(exclude)==study["report"]["blocked"]
order = shuffle(set(images)-exclude,"validation")
hold = order[:128]
assert hold==study["validation"]
y = [labels[i] for i in hold]


def fit(rows):
    return KernelRidge(alpha=.12,kernel="rbf",gamma=1/1800).fit(
        np.stack([x[i] for i in rows]), np.eye(10)[list(rows.values())])


def check(model,record):
    pred=model.predict(np.stack([x[i] for i in hold])).argmax(axis=1)
    assert record["correct"]==sum(pred==y)
    assert record["accuracy"]==np.mean(pred==y)
    assert abs(record["macroF1"]-f1_score(y,pred,average="macro"))<1e-12


assert [s["s"] for s in study["starts"]]==[11,23,37,53,71,89,107,131]
for start in study["starts"]:
    s=start["s"]
    ids=shuffle(order[128:],f"queue/{s}")
    assert ids[:96]==start["initial"] and ids[96:128]==start["stream"]
    initial={i:labels[i] for i in ids[:96]}
    check(fit(initial),start["before"])
    assert len(start["runs"])==11
    for run in start["runs"]:
        rows=initial.copy()
        arm=run["arm"]
        manual,auto=[],[]
        for b in range(4):
            group=ids[96+b*8:104+b*8]
            scores=fit(rows).predict(np.stack([x[i] for i in group]))
            gaps=dict(zip(group,np.diff(np.sort(scores)[:,-2:],axis=1).ravel()))
            guess=dict(zip(group,scores.argmax(axis=1)))
            if arm in {"skip","manual","defer"}:
                group.sort(key=lambda i:(gaps[i],i))
            n={"full":8,"blind":0}.get(arm,4)
            for j,i in enumerate(group):
                if j<n:
                    bad=run["noisy"] and j%4==(s+b)%4
                    label=None if arm=="skip" and j==0 else (labels[i]+int(bad))%10
                    manual.append((i,guess[i],label))
                elif arm!="manual":
                    label=int(guess[i])
                    auto.append((i,guess[i],label))
                else:
                    continue
                if label is not None:
                    rows[i]=label
        for key,values in [("manual",manual),("automatic",auto)]:
            assert [(r["id"],r["guess"],r["label"]) for r in run[key]]==values
        assert run["spent"]==len(manual)
        assert run["skipped"]==sum(v is None for _,_,v in manual)
        assert run["wrong"]==sum(v!=labels[i] for i,_,v in manual if v is not None)
        assert run["autoCorrect"]==sum(v==labels[i] for i,_,v in auto)
        check(fit(rows),run)
assert len(study["summary"])==11
for summary in study["summary"]:
    def lookup(start,arm):
        if arm=="before":
            return start["before"]
        return next(r for r in start["runs"] if r["arm"]==arm and
                    (arm=="blind" or summary["noisy"]==r["noisy"]))
    runs=[lookup(s,summary["arm"]) for s in study["starts"]]
    for field in ("accuracy","macroF1","spent","skipped","wrong"):
        assert abs(summary[field]-mean(r[field] for r in runs))<1e-12
    if runs[0]["automatic"]:
        assert summary["autoAccuracy"]==mean(r["autoCorrect"]/len(r["automatic"]) for r in runs)
    for key,arm in [("vsBlind","blind"),("vsSeed","before"),("vsFull","full"),
                    ("vsRandom","random"),("vsManual","manual")]:
        diff=[(r["accuracy"]-lookup(s,arm)["accuracy"])*100 for r,s in zip(runs,study["starts"])]
        report=summary[key]
        assert diff==report["values"] and mean(diff)==report["mean"]
        assert abs(stdev(diff)-report["sd"])<1e-12
        assert [sum(d>0 for d in diff),diff.count(0),sum(d<0 for d in diff)]==[
            report[k] for k in ("wins","ties","losses")]
print("Independent verification passed for 88 runs, 352 windows and all paired comparisons")
