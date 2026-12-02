# VoiceMemo Pitch Viewer 1.1.1

**See your voice. Understand your pitch.**

This release fixes the remaining “missing passage” failure in the Web pitch tracker and makes the Web app the practical replacement for the core desktop workflow.

## What changed

- Removed the second-stage adaptive silence floor that could discard quiet but continuous voiced frames after a louder passage.
- Added a regression signal that deliberately places a quiet harmonic voice after loud noise.
- Decode preview and analysis audio at a consistent 48 kHz instead of inheriting the device output rate.
- Fixed the `09:60.000` duration-label rollover at the ten-minute boundary.
- Made both Viterbi switch weights explicit and validated.
- Raised clean speech, singing and humming recall from roughly 90–97% to **98.9–100%** on the seven-sample public benchmark.
- Kept the Web analysis browser-local: no upload endpoint, no cloud analysis service and no runtime npm dependencies.

## Pitch benchmark

| Sample | Recall | Precision | MAE | Longest gap |
| --- | ---: | ---: | ---: | ---: |
| Male reading | 99.9% | 91.8% | 2.5 cents | 0.35 s |
| Female TTS | 99.7% | 98.7% | 2.6 cents | 0.35 s |
| Female noisy speech | 98.9% | 98.7% | 2.6 cents | 0.35 s |
| Female soft speech | 99.5% | 98.7% | 2.6 cents | 0.35 s |
| Female singing / vibrato | 99.9% | 100.0% | 2.5 cents | 0.49 s |
| Female humming | 100.0% | 99.9% | 2.5 cents | 0.46 s |
| Historical noisy male speech | 64.8% | 93.1% | 3.7 cents | 1.35 s |

The noisy historical recording remains the weakest case. Strong accompaniment, overlapping speakers and extremely low SNR are outside the supported monophonic use case. Full methodology and limitations: https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer/blob/v1.1.1/docs/pitch-benchmark.md

## Web app

The Web app is the primary distribution. It supports M4A, WAV and MP3 import, 48 kHz local pitch analysis, playback and seek, zoomable contour interaction, waveform and subtitle bands, SRT/VTT cue statistics, and both CSV exports.

Try the public static demo: https://minatomugino864-lgtm.github.io/voice-memo-pitch-viewer/

Self-host or run locally:

```bash
git clone https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer.git
cd voice-memo-pitch-viewer
npm ci
npm test
npm run benchmark
npm run dev
```

## macOS download

Download the arm64 DMG or ZIP from the assets below. The app is ad-hoc signed, not notarized by Apple. If macOS blocks the first launch, use **System Settings → Privacy & Security → Open Anyway** for this app; do not disable Gatekeeper globally.

Verify the downloaded files:

```bash
shasum -a 256 -c SHA256SUMS.txt
```

The release includes:

- `VoiceMemoPitchViewer-macOS-arm64.dmg`
- `VoiceMemoPitchViewer-macOS-arm64.zip`
- `SHA256SUMS.txt`

Release asset SHA-256:

| Asset | SHA-256 |
| --- | --- |
| `VoiceMemoPitchViewer-macOS-arm64.dmg` | `c242a2b2844a70db20a5d3bede7ed4eb6f434546d6882f1971851eaa317e7622` |
| `VoiceMemoPitchViewer-macOS-arm64.zip` | `484574010cfc0614f999937eaa84ba5fa462e484e2ad62735c538b0a2ff59ddb` |
| `SHA256SUMS.txt` | `6543a0686d2b91b5cacc33d71a8f46a27fd929fd9b4647af262797c406b8a93a` |

Desktop source and the reproducible build are maintained under `desktop/`. The Web application is the easiest way to use the product; the macOS build remains available for fully offline use and large-file workflows.

## Credits and license

Project code is MIT licensed. Benchmark audio is public domain or CC0; provenance and hashes are recorded in `benchmarks/manifest.json`. Qt/PySide6 and other desktop dependencies retain their own licenses; see `THIRD_PARTY_NOTICES.md`.
