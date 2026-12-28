# Should the model defer uncertain scans?

The answer depended on the quality of review. Across eight fixed starts, the queue used **16 manual reviews for 32 scans** and averaged 91.11% validation accuracy with dataset answers. Blindly accepting all guesses for the same stream averaged 90.33%. The paired gain was **0.78 percentage points** (sample SD 1.02, five wins, two ties, one loss). Clean manual-only review at equal cost and full review at twice the cost both averaged 91.11%. This does not establish equivalence.

With one wrong review per four, deferral averaged 89.06%, **1.27 points below blind acceptance** (SD 1.18, one win, one tie, six losses). It also fell 0.68 points below random review at the same cost. Deferral is optional. This experiment does not support treating it as a reliable improvement.

| Rule | Reviews | Clean accuracy | Noisy accuracy |
|---|---:|---:|---:|
| Unchanged seed fit | 0 | 89.94% | — |
| Blind acceptance | 0 | 90.33% | — |
| Defer uncertain scans | 16 | 91.11% | 89.06% |
| Defer and skip four | 16 | 90.63% | 88.96% |
| Random review | 16 | 90.72% | 89.75% |
| Manual only | 16 | 91.11% | 89.26% |
| Full review | 32 | 91.11% | 88.67% |

The skip arm spent four reviews without returning labels. Of the remaining twelve, three were wrong in the noisy condition. Abstaining on the smallest gap in every group did not improve the mean here. The unchanged and blind comparators have no manual noise intervention. Blind acceptance did **not** hurt on average in this stream. The earlier benchmark acquired the most uncertain records across the whole pool, a different population.

## Interpretation and verification

The 128 validation scans are held out of fitting and routing for this experiment. They come from previously used development data and may share writers with training. All starts reuse the same split. One changed validation prediction moves an individual score by 0.78125 points. Simulated mistakes differ from human behavior. Review counts ignore time, and the score gap is a relative ranking within eight, without any guarantee about automatic labels. Even a weak group sends four predictions into training. Use the original fully manual workflow if automatic labels are unsuitable.

The [frozen plan](PLAN.md) specifies all alternatives and seeds. [Raw output](results.json) includes the development-only audit, validation IDs, initial IDs, streams, manual and automatic decisions, macro F1 and paired differences. The experiment redoes the development audit without loading the official test, so its eligible IDs differ from the app. The application and experiment call the same routing and update functions. The application uses its original quarantine and official test for final scoring only after the split audit.

From the root run `node tools/deferral.mjs --check` to reproduce the results and `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 test/deferral_reference.py` to reconstruct them independently. See the [source notice](../../NOTICE.md) for attribution and licenses.
