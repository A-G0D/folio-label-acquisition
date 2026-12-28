# What changed when labels got worse?

Five starts on the same writer-independent test set, 32 new labels per run. Each cell is mean accuracy change in percentage points relative to that start's initial model, plus or minus sample SD across starts.

| Acquisition | Dataset labels | One wrong per batch | Accept guesses |
|---|---:|---:|---:|
| Smallest margin | +5.84 ± 2.05 | +2.76 ± 2.25 | −1.17 ± 1.10 |
| Farthest first | +5.15 ± 2.22 | +1.88 ± 2.32 | −2.28 ± 1.35 |
| Random | +4.07 ± 2.06 | −0.97 ± 2.94 | +1.15 ± 1.17 |

At 32, clean margin sampling averaged 93.49% accuracy and 0.9348 macro F1. Its paired edge over clean random was 1.77 points. At eight labels this edge was just 0.14 points and diversity had the highest mean. With one wrong label in four, margin changes ranged from −0.11 to +5.84 points. Blind acceptance sometimes helped random batches. Feedback quality and acquisition interact.

These are simulated labels. No human study was performed. Error positions and wrong classes are artificial, and the differences across five starts on one reused test set are descriptive. They do not measure uncertainty across new datasets or writers. We cannot attribute differences solely to the wrong labels because later margin choices can change. The conservative similarity filter itself uses test pixels and may discard legitimate lookalikes. No unfiltered benefit is claimed.

See [protocol](PLAN.md) and [all runs](results.json). Each summary records accuracy and macro F1 as fractions, with changes and dispersion in percentage points. The raw trails permit verification against the pinned source. Rebuild with node tools/study.mjs or compare with node tools/study.mjs --check from the repository root. See the root notice for data rights.
