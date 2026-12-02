# Changelog

## 1.1.2 — 2026-12-02

### Fixed

- strip the 2112-sample implicit AAC priming from Apple MP4/M4A files when the container has no edit list, `iTunSMPB` metadata or AAC roll sample group
- avoid double-trimming files whose edit list or gapless metadata is already honoured by the browser
- map playback time to the trimmed analysis timeline so seeking, the playhead and current-note readout stay aligned

### Verified

- a private 4m14.6s iPhone Voice Memo changed from the browser's untrimmed `254.677 s` timeline to the desktop-compatible `254.633 s` timeline
- after container correction, the real-recording pitch curves aligned at zero frame shift with a 2.54-cent median error; 97.41% of jointly voiced frames were within 25 cents
- added synthetic MP4 container tests for implicit priming, edit lists, `iTunSMPB` and AAC roll groups

## 1.1.1 — 2026-12-02

### Fixed

- removed the second-stage adaptive silence gate that could discard quiet but continuous voiced frames after a louder passage
- added a regression test that forces a quiet harmonic voice to follow a loud noise-only passage
- raised clean speech, singing and humming recall from roughly 90–97% to 98.9–100% on the public benchmark corpus while retaining low pitch error
- decode both the Web preview and pitch analysis at a consistent 48 kHz instead of inheriting the output device sample rate
- corrected minute rollover in duration labels, including the previous `09:60.000` display at the ten-minute boundary

### Changed

- made both Viterbi switch weights explicit and validated
- added regression coverage for the ten-minute duration boundary
- updated the public benchmark report and release documentation with the corrected measurements
- fixed the macOS packaging script so `SHA256SUMS.txt` uses portable basenames instead of runner-specific absolute paths

## 1.1.0 — 2026-12-01

### Fixed

- replaced the frame-wise lightweight YIN decision with probabilistic multi-candidate tracking and continuity-aware Viterbi decoding
- restored full-band 48 kHz audio analysis instead of the previous 16 kHz downsampling step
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
- archived the original PySide6 desktop source under `desktop-legacy/` in the first release; version 1.1.0 restored it as the maintained `desktop/` implementation
