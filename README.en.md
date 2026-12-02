# VoiceMemo Pitch Viewer

**See your voice. Understand your pitch.**

[中文](README.md)

VoiceMemo Pitch Viewer is a free, open-source pitch visualization tool for speech, reading, singing and humming. Open a voice memo and inspect a frame-by-frame F0 contour, note names, cents deviation, playback position, waveform and optional subtitle intervals.

Audio decoding, pitch analysis, subtitle calculations and CSV generation run on the local device. The Web app never uploads recordings; the desktop app works fully offline.

![Web pitch analysis](assets/screenshots/web-speech.png)

## A full Web replacement

The Web version is not a lightweight demo. It covers the desktop workflow and adds responsive mobile use, a waveform overview, live confidence and richer chart interaction:

- M4A, WAV and MP3 input through a picker or drag/drop
- 2048-sample analysis frame, 512-sample hop and 65–1100 Hz range
- multi-candidate pYIN-style tracking with continuity-aware Viterbi decoding
- playback, pause, seek, playhead and optional automatic following
- zoomable, pannable Canvas pitch curve with click-to-seek and reset-to-full-view
- current note, Hz, cents, confidence and tuning meter
- waveform overview, subtitle cue bands and per-cue pitch statistics
- per-frame pitch CSV and subtitle statistics CSV
- synthetic in-browser demo
- mobile touch layout and keyboard shortcuts

| Web speech | Web singing |
| --- | --- |
| ![Web voice](assets/screenshots/web-speech.png) | ![Web singing](assets/screenshots/web-singing.png) |

![Desktop pitch analysis](assets/screenshots/desktop-speech.png)

Short interaction demo: [Web GIF](assets/screenshots/web-demo.gif)

## Try it

Public static demo:

<https://minatomugino864-lgtm.github.io/voice-memo-pitch-viewer/>

The owner's personal GPT Site remains a separate private deployment. It is not made public by open-sourcing this repository.

## Run the Web app

Node.js 20 or newer is required:

```bash
npm ci
npm test
npm run dev
```

Open <http://127.0.0.1:4173>. Build a static site with:

```bash
npm run build
```

The output is `dist/`. See [self-hosting](docs/self-hosting.md).

## Download the macOS app

Download the arm64 DMG or ZIP from [GitHub Releases](https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer/releases/latest). Local builds use ad-hoc signing rather than Developer ID notarization; follow the release notes for the macOS first-launch step.

The maintained desktop source and reproducible build are in [`desktop/`](desktop/):

```bash
cd desktop
uv sync --frozen --extra dev
uv run pytest
./scripts/build-macos.sh
```

## Pitch quality

The migration is backed by seven redistributable recordings with `librosa.pyin` references: male reading, noisy historical speech, female TTS, noisy speech, soft speech, vibrato singing and humming. Run:

```bash
npm test
npm run benchmark
```

Clean speech, singing and humming currently retain 98.9–100% of reference-voiced frames, with 2.5–2.6 cents MAE. The second-stage silence gate that could erase a quiet continuous passage has been removed. The noisy historical sample remains the weakest case and is documented openly in [the benchmark report](docs/pitch-benchmark.md).

iPhone Voice Memos can omit AAC encoder-delay information from the MP4 container. The Web app reads the container and removes QuickTime's implicit 2112 priming samples when no edit list, `iTunSMPB` entry or AAC roll group already describes the delay. This keeps the browser timeline aligned with macOS decoding without double-trimming explicit metadata.

This is a monophonic visualization tool, not a professional vocal score, medical diagnostic or automatic transcription system. Strong accompaniment, overlapping speakers and very low SNR can still produce gaps or octave jumps.

## Privacy

- No upload endpoint, analysis server or cloud API.
- Web audio is read through the File API and analyzed in a local Worker.
- The page CSP blocks external scripts, external connections and form submission.
- The public repository contains no private recordings, personal subtitles or deployment credentials. Benchmark provenance and hashes are in `benchmarks/manifest.json`.

## Documentation

- [Feature parity](docs/feature-parity.md)
- [Pitch benchmark](docs/pitch-benchmark.md)
- [Build and self-host](docs/self-hosting.md)
- [Privacy and copyright audit](docs/privacy-audit.md)
- [Recovery guide](RECOVERY.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [Changelog](CHANGELOG.md)

## License

Project code is licensed under [MIT](LICENSE). Desktop third-party components, especially Qt/PySide6, retain their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
