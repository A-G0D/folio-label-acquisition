# Folio • sources and changes

Folio is an AI-authored integration generated with OpenAI Codex. Original software and UI are offered under MIT. The following upstream notices apply separately.

- E. Alpaydin and C. Kaynak (1998). [Optical Recognition of Handwritten Digits](https://doi.org/10.24432/C50P49) [Dataset]. UCI Machine Learning Repository. [UCI license and description](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We subset and repack the original scans, assign partition and row numbers, separate answers, filter similar records, extract block features and generate annotations, predictions and model outputs. Keep this attribution, license link and change description with copies and derivatives. Indicate subsequent changes. No endorsement is implied.
- Inkstep, MIT. Adapted the scan preparation and kernel ridge implementation. See [license](notices/Inkstep-LICENSE) and [original notice](notices/Inkstep-NOTICE.md), which describes the upstream project. Folio includes no procedural digits, pretrained weights or upstream results.
- Framecheck, MIT. Inspired the split checks. We use direct Hamming distances on aligned scans instead of image transforms. Its [license](notices/Framecheck-LICENSE) is preserved.
- Grainlab inspired the paired acquisition experiment. No software license was present in the supplied ZIP. No code, data, artwork, or outputs from it are distributed. Folio independently implements margin ranking, random sampling and greedy farthest-first sampling.

## Input verification

The original UCI ZIP, its digest and the derived file digests are pinned in data/manifest.json. The archive's optdigits-orig.names identifies tra as training and windep as the writer-independent test. The 500 selected scans and labels and all 1,797 test records were checked against the Inkstep package after regeneration. The archive and original headers are excluded. These are the SHA-256 checksums of the supplied packages inspected for reuse.

    db4b42dff10ab7c5ad4f00d894d28a53184d16ab610dadb4d5f5f0b12360e71e  inkstep-c16a6ec.zip
    38a16d4f8e653c5a478e83bdff108316563a8f7f203c53075d354a93babf2694  framecheck-crop-source.zip
    04d43ad149425539bec7cf954abfc1c67fe2c8a9e0040e7d9e340122c5a2c0c5  grainlab-source.zip

Node, Chromium, gzip, Python, NumPy, scikit-learn and Playwright are external runtime, rebuild or verification tools. None is bundled.
