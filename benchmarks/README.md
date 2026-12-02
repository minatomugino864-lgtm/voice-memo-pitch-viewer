# Pitch benchmark

This directory contains a reproducible regression set for the browser pitch tracker.

## Purpose

The desktop application uses `librosa.pyin`. That is not the absolute ground truth for every sung or spoken note, but it is the migration baseline this project must not regress against. The benchmark therefore stores:

- short, redistributable audio excerpts;
- a `librosa.pyin` F0 reference generated with the desktop parameters;
- explicit recall, precision, pitch-error, octave-error and gap thresholds.

Run:

```bash
npm run benchmark
```

The current set covers:

| Sample | Coverage |
| --- | --- |
| `speech-male-reading` | male continuous reading |
| `speech-male-historical-noisy` | noisy historical speech |
| `speech-female-tts` | female continuous speech |
| `speech-female-noisy` | female speech mixed with deterministic noise |
| `speech-female-soft` | female speech at 10% gain |
| `singing-female-vibrato` | singing with prominent vibrato |
| `humming-female` | melodic humming |

Known-frequency synthetic tests live in `tests/pitch.test.js`; they cover exact
frequency accuracy, vibrato continuity, silence, and rejection of white noise.

## Reference generation

Reference CSVs were generated with:

```text
librosa.pyin(sr=48000, frame_length=2048, hop_length=512,
             fmin=65.406391, fmax=1108.730524)
```

This is the same algorithm and effective frame timing used by the desktop app.
See `desktop/scripts/generate_pyin_reference.py` for a rerunnable implementation.

## Metrics

- **Recall**: reference-voiced frames that the Web tracker also marks voiced.
- **Precision**: Web-voiced frames that the reference also marks voiced.
- **MAE**: mean absolute pitch error in cents on frames voiced by both.
- **Octave error**: both-voiced frames approximately one octave apart.
- **Gaps**: silent runs of at least 100 ms.

The historical noisy sample intentionally has a lower recall threshold. It is
included to expose failure modes rather than to hide them behind a single
average.

## Licensing

All audio excerpts are public domain or CC0. Exact source URLs, modifications,
hashes and thresholds are recorded in `manifest.json`. The code benchmark and
these audio excerpts are separate works; the repository's MIT license does not
replace the source audio licenses.
