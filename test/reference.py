"""Independent pixel, batch, fit and evaluation checks. Run without -O."""
import base64
import hashlib
import json
import subprocess
from pathlib import Path
import numpy as np
from sklearn.kernel_ridge import KernelRidge
from sklearn.metrics import f1_score, confusion_matrix
from sklearn.metrics.pairwise import euclidean_distances

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT/path).read_text())


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def node(js):
    return json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", js], cwd=ROOT))


def bits(rows):
    return np.unpackbits(np.frombuffer(b"".join(base64.b64decode(r["image"]) for r in rows),
                                       dtype=np.uint8)).reshape(-1, 1024)


def features(x):
    return x.reshape(-1, 8, 4, 8, 4).sum(axis=(2, 4)).reshape(-1, 64).astype(float)


train = read("data/train.json")
test = read("data/test.json")
oracle = read("data/oracle.json")
raw = train["seed"] + train["pool"]
ids = [r["id"] for r in raw + test]
all_bits = bits(raw+test)
# Independently count differing bits with packed Python integers.
packed = [int.from_bytes(row, "big") for row in np.packbits(all_bits, axis=1)]
matches = [(ids[i], ids[j], (v ^ packed[j]).bit_count()) for i, v in enumerate(packed[:500])
           for j in range(i+1, len(ids)) if (v ^ packed[j]).bit_count() <= 51]
report = node("import {report} from './lib/data.mjs'; console.log(JSON.stringify(report))")
assert sorted(matches) == sorted((r["left"], r["right"], r["pixels"]) for r in report["matches"])
bad = {k for a,b,_ in matches for k in (a,b) if k in ids[:500]}
assert sorted(bad) == report["blocked"]
valid = [i for i in range(500) if ids[i] not in bad]
X = features(all_bits)
truth = np.array([r.get("label",oracle.get(r["id"])) for r in raw+test])


def solve(rows, labels):
    return KernelRidge(alpha=0.12, kernel="rbf", gamma=1/1800).fit(X[rows], np.eye(10)[labels])


def compare(model, result):
    pred = model.predict(X[500:]).argmax(axis=1)
    target = truth[500:]
    assert result["correct"] == int((pred == target).sum()) and result["total"] == len(target)
    assert abs(result["accuracy"] - np.mean(pred == target)) < 1e-12
    assert abs(result["macroF1"] - f1_score(target,pred,average="macro")) < 1e-12
    if "predictions" in result:
        assert result["predictions"] == pred.tolist()
        assert result["confusion"] == confusion_matrix(target,pred).tolist()


def select(model, policy, rows, salt):
    available = sorted(set(valid)-set(rows), key=ids.__getitem__)
    score = model.predict(X[available])
    guesses = dict(zip(available, score.argmax(axis=1)))
    if policy == "margin":
        top = np.sort(score, axis=1)[:, -2:]
        chosen = np.array(available)[np.argsort(top[:,1]-top[:,0], kind="stable")[:4]]
    elif policy == "random":
        chosen = sorted(available, key=lambda i:digest(f"{salt}/{ids[i]}"))[:4]
    else:
        chosen = []
        for _ in range(4):
            d = euclidean_distances(X[available], X[rows+chosen], squared=True)
            chosen.append(available.pop(d.min(axis=1).argmax()))
    return [(i, int(guesses[i])) for i in chosen]


study = read("study/results.json")
assert len(study["runs"]) == 45
for run in study["runs"]:
    s = run["s"]
    order = sorted(valid, key=lambda i:digest(f"start/{s}/{ids[i]}")) if s else valid
    rows = order[:96]
    labels = truth[rows].tolist()
    model = solve(rows, labels)
    compare(model, run["before"])
    for b in range(8):
        for j,(idx,guess) in enumerate(select(model,run["policy"],rows,s)):
            y = int(truth[idx])
            if run["arm"] == "noise" and j == (s+b)%4:
                y = (y+1)%10
            if run["arm"] == "accept":
                y = guess
            assert run["trail"][4*b+j] == dict(id=ids[idx],label=y,guess=guess)
            rows.append(idx)
            labels.append(y)
        model = solve(rows, labels)
        if b in (1,3,7):
            compare(model,next(c for c in run["checkpoints"] if c["budget"]==4*(b+1)))

for group in study["summary"]:
    records = [r for r in study["runs"] if (r["arm"],r["policy"])==(group["arm"],group["policy"])]
    def at(r):
        return next(c for c in r["checkpoints"] if c["budget"]==group["budget"])
    def clean(s,p):
        return at(next(r for r in study["runs"] if (r["s"],r["policy"],r["arm"])==(s,p,"clean")))["accuracy"]
    values = np.array([at(r)["accuracy"] for r in records])
    change = 100*(values-[r["before"]["accuracy"] for r in records])
    expected = dict(accuracy=values.mean(),macroF1=np.mean([at(r)["macroF1"] for r in records]),
                    changePP=change.mean(),sdPP=change.std(ddof=1),minPP=change.min(),maxPP=change.max(),
                    vsCleanRandomPP=100*np.mean(values-[clean(r["s"],"random") for r in records]),
                    vsCleanPolicyPP=100*np.mean(values-[clean(r["s"],r["policy"]) for r in records]))
    for k,v in expected.items():
        assert abs(group[k]-v)<1e-12

sample = node("""
import {run,protocol} from './lib/run.mjs'
const s={protocol,policy:'margin',budget:8,edits:[]}
for(let i=0;i<2;i++) s.edits.push(...run(s).batch.map(({id,guess},j)=>({id,label:(guess+j)%10})))
console.log(JSON.stringify(run(s).result))
""")
rows = valid[:96]+[ids.index(t["id"]) for t in sample["trail"]]
labels = truth[rows[:96]].tolist()+[t["label"] for t in sample["trail"]]
model = solve(rows,labels)
np.testing.assert_array_equal([r["x"] for r in sample["model"]["rows"]], X[rows])
np.testing.assert_allclose(np.array(sample["model"]["weights"])/1e9, model.dual_coef_, atol=5.1e-10, rtol=0)
compare(model, sample["after"])
print("Verified all pixel matches, 360 batches, 135 study checkpoints, 27 summaries and an edited model")
