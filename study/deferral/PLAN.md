# Frozen deferral evaluation

This follow-up follows the original exploratory benchmark. No threshold search. No new official test comparison for selecting the design. The study reads only the pinned training and oracle files and manifest. The browser still scores completed user runs on the original writer-independent test.

Use SHA-256 of the indicated UTF-8 strings, ascending hexadecimal order. Audit all pairs among the 500 development rows at the existing 51-pixel cutoff, excluding both members of every hit. Sort the survivors by "validation/ID" and reserve the first 128 as a single internal validation set. This split is row-based. Writers may overlap and these rows have been used in earlier work.

For each new seed S in [11, 23, 37, 53, 71, 89, 107, 131], sort remaining rows by "queue/S/ID". Fit the same kernel ridge learner to the first 96. Use the next 32 as four successive groups of eight. Keep the stream identical across arms. Recompute each group's predictions after fitting the preceding group. Refit from scratch at every step. All groups are disjoint.

- Blind accepts all eight predictions. Zero manual reviews.
- Defer ranks each group by increasing top-two score gap, breaking ties by ID. The four lowest go to a reviewer without seeing suggestions. Keep the four higher-gap predictions as automatic training labels. Sixteen reviews total.
- Skip follows Defer but the reviewer marks the lowest-gap scan unresolved in each group. Charge it, exclude it from training and never present it again. Sixteen reviews, twelve manual labels.
- Random reviews the first four in stream order and accepts the other four automatically. Sixteen reviews.
- Manual only uses the same four lowest-gap rule with no automatic labels. Sixteen reviews.
- Full reviews all eight. Thirty-two reviews. Fit once per eight for a matched stream.

For every reviewed arm run clean and noisy annotations. Corrupt exactly one out of four submitted labels, chosen by position (S + zero-based group index) modulo four within each block of four, changing the class by +1 modulo ten. For Skip apply that mask before dropping the first scan and report realized errors. These are scripted interventions. Each abstention still costs one review. Reviewer errors, including skipped items, do not affect automatic labels in the current group.

Primary measure is final accuracy change in percentage points against blind acceptance for Defer under clean and noisy review. Report all paired differences, sample SD, wins/ties/losses and comparisons with the unchanged model, equal-cost controls and full review. Also record macro F1, counts, ordered labels, automatic accuracy, and all eight starts. Do not select a winner for deployment or revise the rule after seeing results.
