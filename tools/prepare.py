"""Repack the original UCI scans without headers. Adapted from Inkstep."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import zipfile

SOURCE = "https://archive.ics.uci.edu/static/public/80/optical+recognition+of+handwritten+digits.zip"
PIN = "0d7b054fea010270e9b3f06411c654c5e59547732ad626381980baffe0a23fb0"
ROOT = Path(__file__).resolve().parents[1] / "data"


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def scans(archive, name, count):
    raw = archive.read(f"optdigits-orig.{name}.Z")
    lines = subprocess.run(["gzip", "-dc"], input=raw, check=True,
                           stdout=subprocess.PIPE).stdout.decode("ascii").splitlines()[21:]
    if len(lines) != count * 33:
        raise ValueError("Unexpected partition")
    for i in range(count):
        bits = "".join(lines[33*i:33*i+32])
        label = int(lines[33*i+32])
        if len(bits) != 1024 or set(bits) - {"1", "0"} or label not in range(10):
            raise ValueError("Invalid scan")
        image = base64.b64encode(int(bits, 2).to_bytes(128, "big")).decode()
        yield dict(id=f"{name}-{i+1:04}", image=image, label=label)


def write(name, value):
    raw = (json.dumps(value, separators=(",", ":")) + "\n").encode()
    (ROOT / name).write_bytes(raw)
    return sha(raw)


def main(path):
    if sha(path.read_bytes()) != PIN:
        raise ValueError("Wrong source digest")
    with zipfile.ZipFile(path) as archive:
        train = sorted(scans(archive, "tra", 1934), key=lambda r: sha(r["id"].encode()))[:500]
        test = list(scans(archive, "windep", 1797))
    oracle = {r["id"]: r.pop("label") for r in train[100:]}
    files = {"train.json": write("train.json", dict(seed=train[:100], pool=train[100:])),
             "oracle.json": write("oracle.json", oracle), "test.json": write("test.json", test)}
    print(write("manifest.json", dict(source=SOURCE, sha256=PIN, files=files)))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
