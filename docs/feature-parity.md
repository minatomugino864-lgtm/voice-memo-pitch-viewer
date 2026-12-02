# Feature parity: desktop and Web

This project now maintains two distributions of the same product:

- `desktop/`: the macOS PySide6 application, with the original workflow preserved.
- The repository root: the browser application, including the private GPT Site deployment.

The Web application is intended to replace the desktop application for normal use, not to be a reduced demo. The table records the user-facing behavior that existed in the desktop application and how the Web version implements it.

| Capability | Desktop behavior | Web behavior | Status |
| --- | --- | --- | --- |
| Open audio | Native file picker and drag/drop for `.m4a`, `.wav`, `.mp3` | File picker and drag/drop for the same extensions through the File API | Equivalent |
| Local processing | Audio and `librosa.pyin` run in the Python process | Audio decodes at 48 kHz with offline Web Audio and F0 analysis runs in a module Web Worker | Equivalent |
| M4A timing | macOS AudioToolbox trims the container's encoder delay | Web parses MP4 timing metadata and applies QuickTime's implicit 2112-sample AAC priming only when no explicit trim metadata exists | Equivalent |
| Pitch range | C2–C6, 65–1,100 Hz | C2–C6, 65–1,100 Hz | Equivalent |
| Frame timing | 2048-sample frame, 512-sample hop at the decoded sample rate | 2048-sample frame, 512-sample hop at the decoded sample rate | Equivalent |
| Pitch tracking | `librosa.pyin` with continuity-aware decoding | Multi-candidate pYIN-style tracker with continuity-aware Viterbi decoding | Equivalent target; independently benchmarked |
| Playback | QtMultimedia playback with play/pause and seek | HTML audio playback with play/pause and seek | Equivalent |
| Follow playhead | Optional plot follow | Optional plot follow, including automatic viewport movement | Equivalent |
| Pitch chart | MIDI-note curve, note grid, zoom, pan, current point | Canvas MIDI-note curve, note grid, zoom, pan, tooltip, current point | Equivalent, with additional hover feedback |
| Live readout | Time, Hz, note, cents | Time, Hz, note, cents, confidence and tuning meter | Equivalent, with additional confidence feedback |
| Waveform overview | Desktop does not include a separate overview strip | Waveform overview with cue bands and viewport indicator | Additional Web capability |
| Subtitles | SRT/VTT import and current-cue display | SRT/VTT import, current-cue display, cue bands and per-cue statistics | Equivalent |
| Subtitle statistics | Mean, median, min, max, mean note and voiced ratio | Same statistics, formatted for the responsive panel | Equivalent |
| Pitch CSV | Frame time, F0, MIDI, note, cents, voiced probability | Same fields | Equivalent |
| Subtitle CSV | Cue timing, text, pitch statistics and voiced ratio | Same fields, with spreadsheet-formula neutralization | Equivalent and hardened |
| Empty/error states | Dialog messages and disabled controls | In-page empty, loading, error and toast states | Equivalent |
| Demo content | No built-in demo | Synthetic in-browser demo with matching cue sequence | Additional Web capability |
| Mobile | Not supported | Responsive layout, touch-capable Canvas and pointer controls | Additional Web capability |
| Offline use | Fully installed desktop app | Hosted Web app; a self-hosted static copy is possible | Platform difference |
| File limits | No explicit app limit beyond machine memory | 30-minute / 180-MB guard to avoid browser memory exhaustion | Documented Web constraint |

## Platform constraints, not feature choices

The Web version cannot silently read arbitrary paths because browsers do not expose filesystem paths. It uses the standard picker and drag/drop flows instead. M4A playback/decoding support is supplied by the browser; the desktop app uses the macOS codec and a `afconvert` fallback.

The browser version has a conservative large-file guard. The desktop application does not impose that guard, but a browser tab must hold the decoded signal and the intermediate F0 arrays in memory. This is documented rather than hidden: the UI explains the limit before a file is selected.

The desktop `TranscriptAligner` class in the original source is an extension point, not a shipped transcription feature. It is not counted as missing user functionality. The current subtitle workflow is manual SRT/VTT import on both platforms.

## Verification

- Desktop regression tests: `13 passed` (including a macOS M4A decode test).
- Web automated tests: `27 passed`, including synthetic MP4 timing metadata and AAC priming integration cases.
- Public corpus: seven redistributable recordings with `librosa.pyin` references; all declared thresholds pass.
- Real Web interaction: speech and singing files loaded in a Chromium session; playback, seek, curve, note readout, mobile viewport and responsive layout were exercised.
- Real M4A recovery: a private 4m14.6s iPhone Voice Memo now reports the same `254.633 s` duration in Web and desktop; playback seeking is mapped across the browser's retained AAC priming.
- Packaged macOS app: ZIP extracted, ad-hoc signature verified, app launched, and the M4A test exercised the system codec path.
