# Fixed study protocol

This plan precedes the comparative study in this repository. The underlying data have been used before in Inkstep. The audit threshold was chosen after examining development-to-test pixel distances. This is an exploratory benchmark on a known test set.

- Use the app's fixed quarantine for all runs. Start 0 uses the app's 96 labeled records. For starts 1 through 4, sort the 483 retained records by SHA-256 of "start/S/ID" (S is the start index) and use the first 96. Use the remaining 387 as the pool. Repartitioning uses no labels. All arms share each start.
- Run margin, farthest-first and random acquisition with four scans per batch for eight batches. Use S as the random policy salt. Report checkpoints at 8, 16 and 32 additional labels. Refit the same kernel ridge model after every batch. Keep the 1,797 writer-independent rows fixed for scoring only after the audit.
- Compare the dataset answer key, one simulated error per four new labels, and unedited model suggestions. In the error arm change position (S + zero-based batch index) modulo 4 by adding 1 modulo 10. This structured stress is deliberately simple. Only acquisition labels change. Subsequent choices can diverge. The third arm represents blind acceptance with no corrective information.
- Record counts, accuracy and macro F1 at all checkpoints, with per-start ordered selections and labels. Report mean paired changes against the initial model and clean random selection, including dispersion across starts. No model selection or significance claims. Preserve all arms including regressions.
