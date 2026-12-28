# Folio

A local review desk for finding out what a few extra labels buy on handwritten digits. One fixed, licensed dataset. One model at a time. No API keys, package installation, network fetches or pretrained checkpoint required to use the app.

## Run

Use Node.js 24 and a current browser. From the extracted directory run

```sh
node server.mjs
```

Open **http://127.0.0.1:4317**. Use the exact numeric address printed by the server. Set PORT to change it. Stop with Ctrl+C. The process listens on loopback and keeps no user database. The browser stores the current plan, labels and cursor per origin. Use one tab. New run clears them after confirmation.

1. **Audit.** Inspect flagged pairs. The filter has already removed suspect records from both the initial fit and the candidate pool. Test images and answer keys stay out of the review desk.
2. **Plan.** Pick 4–32 manual reviews and one strategy. The existing 96 labels are sunk cost. Each manual decision costs one review, including an explicit abstention. The budget counts reviews, not time or money.
3. **Review.** Type or tap a digit for each scan. Select a thumbnail or use the arrow keys to revise within the current batch. Each refit commits four decisions. To change a committed decision, restart the run since it may have changed the later queue.
4. **Compare.** The last refit unlocks accuracy, macro F1, correct counts by class and a separate [stress study](study/README.md). Export the receipt before resetting. Changes are measured in percentage points (pp).
5. **Verify.** Run the following command with your downloaded JSON in place of the example.

```sh
node tools/replay.mjs examples/four-labels.json
```

The example is a scripted Codex demonstration using the first four uncertainty scans visible in the review desk. Labels 1, 9, 9, 2 override guesses 5 and 3 on the second and fourth scans. This is an illustrative visual reading following automated tests with access to the answer key. It is neither an independent human evaluation nor a recommended budget. The model went from 1,583 to 1,630 correct out of 1,797 (88.09% to 90.71%). Macro F1 went from 0.8779 to 0.9055. Repeated runs can overfit the test set.

## Optional deferral queue

Select **Defer uncertain scans** in Review plan. For each group of eight eligible scans, the model withholds the four guesses with the smallest score gaps and requests manual readings. Select a digit or **Unsure · exclude this scan**. Each unresolved scan still spends a review and is never presented again. You can revise that decision until retraining. The other four predictions automatically enter training. Expand the automatic list to inspect their IDs, gaps and labels. These guesses can be wrong. Select an original strategy to avoid automatic labels.

Eight review slots therefore cover 16 scans. Two abstentions leave six manual labels and eight automatic labels. The JSON receipt preserves manual decisions in trail (null means excluded), separate automatic labels, routing and cost. Replay reconstructs the stream in groups of eight from SHA-256 order of "queue/0/ID". Previously exported runs still replay unchanged.

In the [development-only evaluation](study/deferral/README.md), deferral beat blind acceptance by 0.78 percentage points with clean simulated answers and lost by 1.27 with 25% review noise. The application shows these comparisons separately from the original study and your own held-out result.

## How the pieces connect

- **Source.** [Data, license and upstream notices](NOTICE.md). The first 500 original training records in SHA-256 order of the assigned ID give 100 initial labels and 400 candidates. The 1,797 writer-independent records retain source order. IDs are partition names plus one-based row numbers. Only offline study and test programs read data/oracle.json. To regenerate, obtain the small pinned UCI ZIP named in data/manifest.json and run `python3 tools/prepare.py PATH_TO_ZIP` with gzip available. The derived manifest digest is also pinned in lib/data.mjs.
- **Audit.** Exhaustively compare each development scan with the other development scans once and with every test scan. Hamming distance counts changed bits on the aligned 32×32 bitmap. A pair at or below 51 pixels (about 5%) excludes every development member. The 1,023,250 comparisons flag 18 cross-split and two development pairs, zero identical pairs. Four seed and 13 pool scans are removed. Test images enter this filter only, with no label comparison. This is a precaution against similarity, with possible false positives, missed crops and shifts. It cannot establish shared authorship or guarantee no leakage. We rely on UCI for writer separation.
- **Acquisition.** Uncertainty uses the four smallest gaps between the two highest kernel scores. Diversity greedily maximizes the minimum squared Euclidean distance on the 64 block counts, adding each pick to the comparison set. Random sorts by SHA-256 of 0/ID. IDs break ties. Guesses do not reveal pool answers. The four suggestions come from a single model per batch.
- **Fit.** Nonoverlapping 4×4 block counts feed ten-output kernel ridge regression. The kernel is exp(−squared distance / 1800), ridge 0.12. Cholesky solves the regularized system for one-hot targets. Stored weights and scores round to billionths, ties favor smaller digits. Scores are uncalibrated. Every request reconstructs the model and checks the ordered edit history against the evolving queue. No server-side session or stale model can cross runs.
- **Evaluation.** Both fits use the same test order. Accuracy is correct / total. Macro F1 averages ten per-class scores, assigning zero for undefined values. Confusion rows are actual classes, columns predictions. Test labels enter scoring only. The app does not serve source files, raw answers or intermediate evaluation results. Local users with source access can of course inspect them. This is an educational single-user tool.
- **Replay.** The receipt records the manifest, quarantine, ordered IDs, policy, seed, proposed and chosen labels, fitted feature rows, integer weights, confusion matrices and predictions. The SHA-256 covers JSON.stringify(result). Replay rebuilds from the packaged data and compares the entire parsed receipt. This checks consistency, not authorship. Use the same runtime for strict numeric replay. The export includes dataset derivatives. Keep attribution with it.

## Check the release

The app and built-in tests have zero npm dependencies. For optional reference and browser checks, use Python 3.12 with the versions in requirements-test.txt and a system Chromium executable (set CHROMIUM if needed). No browser download is invoked by the tests.

```sh
node --test
node tools/study.mjs --check
node tools/deferral.mjs --check
node tools/replay.mjs examples/four-labels.json
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 test/reference.py
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 test/deferral_reference.py
python3 test/browser.py
```

Reference checks rebuild pixel distances with packed integers, block sums with NumPy, fitting and metrics with scikit-learn, and policy choices independently. Browser checks use a fresh context per width, simulate labels from the local answer key, exercise correction, reload, refit, download, tamper rejection and reset. They do not measure human labeling quality.

The companion Git bundle contains only this project's local milestone history. A source ZIP can run on its own. To inspect history from the bundle run `git clone folio-deferral.bundle folio-history`.
