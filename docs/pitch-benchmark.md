# Pitch tracking benchmark

## Why this exists

The desktop app uses `librosa.pyin`. That is not an oracle for every sung or spoken pitch, but it is the behavior the Web migration must not accidentally weaken. The Web app therefore has a checked-in regression corpus, a fixed reference implementation, and explicit quality thresholds.

The suite is intentionally small and redistributable. It covers:

| ID | Material |
| --- | --- |
| `speech-male-reading` | Continuous male reading |
| `speech-male-historical-noisy` | Noisy historical speech |
| `speech-female-tts` | Continuous female speech |
| `speech-female-noisy` | Female speech plus deterministic noise |
| `speech-female-soft` | Weak female speech |
| `singing-female-vibrato` | Singing with prominent vibrato |
| `humming-female` | Melodic humming |

Audio provenance, hashes, modifications and per-sample thresholds are in `benchmarks/manifest.json`. The source audio is public domain or CC0; it is not private user material.

## Metrics

- **Recall**: frames marked voiced by the reference that the Web tracker also marks voiced.
- **Precision**: Web-voiced frames that the reference also marks voiced.
- **MAE**: mean absolute pitch error in cents on frames voiced by both.
- **Octave error**: both-voiced frames approximately 1200 cents apart.
- **Gaps**: runs of unvoiced frames of at least 100 ms.
- **Runtime**: wall-clock time in Node on the build machine; a smoke upper bound, not a browser benchmark.

The reference is generated with:

```text
librosa.pyin(sr=48000, frame_length=2048, hop_length=512,
             fmin=65.406391, fmax=1108.730524)
```

Regenerate references with:

```bash
cd desktop
uv run python scripts/generate_pyin_reference.py
cd ..
npm run benchmark
```

## Results

Measured on 2026-12-02 with Node.js 24.14.1 on macOS arm64:

| Sample | Recall | Precision | MAE | Octave error | Longest gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Male reading | 99.9% | 91.8% | 2.5 cents | 0.0% | 0.35 s |
| Historical noisy male speech | 64.8% | 93.1% | 3.7 cents | 0.0% | 1.35 s |
| Female TTS | 99.7% | 98.7% | 2.6 cents | 0.0% | 0.35 s |
| Female noisy speech | 98.9% | 98.7% | 2.6 cents | 0.0% | 0.35 s |
| Female soft speech | 99.5% | 98.7% | 2.6 cents | 0.0% | 0.35 s |
| Female singing / vibrato | 99.9% | 100.0% | 2.5 cents | 0.0% | 0.49 s |
| Female humming | 100.0% | 99.9% | 2.5 cents | 0.0% | 0.46 s |

All thresholds pass. The historical noisy sample is deliberately kept visible rather than averaged away: its low-confidence reference frames and the detector's silence handling still produce the weakest recall in the corpus. It is a known limitation, not a reason to lower the target or hide the sample.

## What the result means

On clean speech, singing and humming, the Web tracker retains 98.9–100% of the reference-voiced frames with low pitch error. The earlier user-visible failure mode was not primarily a display problem: a hard confidence gate, a second adaptive silence floor and an over-aggressive transition model could turn long voiced passages into unvoiced runs. The adaptive floor was removed in 1.1.1 and the regression suite now includes a loud-noise-then-quiet-voice case that specifically catches it.

The corpus is a regression baseline, not a claim of professional acoustic measurement. Strong accompaniment, overlapping speakers and very low signal-to-noise audio remain outside the product's intended scope.
