# Changelog

## 1.1.0 — 2026-12-01

### Fixed

- replaced the frame-wise lightweight YIN decision with probabilistic multi-candidate tracking and continuity-aware Viterbi decoding
- restored native-rate audio analysis instead of the previous 16 kHz downsampling step
- aligned frame and hop settings with the original desktop implementation
- removed the aggressive confidence gate that caused long voiced passages to disappear
- validated against `librosa.pyin` on a real 4m15s recording: voiced coverage rose from 22.9% to 37.9%, while the longest lost passage fell from 20.8s to 4.2s

### Added

- restored the desktop source as a maintained `desktop/` implementation with locked Python 3.11 dependencies
- added macOS M4A/MP3 system-codec fallback and desktop regression tests
- added a reproducible PyInstaller macOS app, ZIP, DMG and SHA-256 build
- added seven public-domain/CC0 audio benchmarks with `librosa.pyin` references and thresholds
- added feature parity, benchmark, privacy, self-hosting, recovery and third-party documentation
- added real Web screenshots for speech, singing and mobile layouts

## 1.0.0 — 2026-12-01

### Added

- browser-local audio decoding and FFT-accelerated YIN F0 analysis
- interactive pitch contour, note grid, playhead, hover details and waveform overview
- SRT and VTT parsing with per-cue pitch statistics
- pitch CSV and subtitle statistics CSV export
- synthetic in-browser demo with matching subtitle cues
- responsive Chinese-language interface and keyboard controls
- public-site policy, documentation, tests and CI workflow

### Changed

- promoted the static Web app as the maintained implementation
- archived the original PySide6 desktop app under `desktop-legacy/`
