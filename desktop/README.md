# VoiceMemo Pitch Viewer desktop

The macOS desktop implementation is maintained alongside the Web app. It keeps the original native workflow and is built reproducibly with Python 3.11, `uv` and PyInstaller.

## Features

- drag/drop or native file picker for `.m4a`, `.wav` and `.mp3`
- offline `librosa.pyin` pitch analysis with 2048/512 framing and C2–C6 range
- synchronized playback, pause, seek and follow-playhead mode
- MIDI-note pitch curve with zoom, pan and current-frame readout
- optional SRT/VTT import with per-cue pitch statistics
- pitch CSV and subtitle statistics CSV export
- macOS system codec fallback through `afconvert` for M4A/MP3

## Setup

```bash
uv sync --frozen --extra dev
uv run pytest
./run.sh
```

The launcher uses the local `.venv`. If you only need the application bundle, use the release artifact instead.

## Build the macOS app

```bash
./scripts/build-macos.sh
```

The script installs the locked environment, builds a windowed app, stages it outside the File Provider workspace for valid signing, and writes a ZIP, DMG and SHA-256 manifest under `dist/macos/`.

The produced app uses ad-hoc signing unless a developer supplies a Developer ID identity. It is not notarized by Apple.

## Tests

```bash
uv run pytest
```

The suite covers audio loading (including a macOS M4A codec test), pitch conversion, pitch detection, subtitle parsing/statistics, CSV export and spreadsheet formula neutralization.

## Legacy source

`docs-original-readme.md` preserves the original README for historical context. The current implementation is the package in this directory, not a source-only archive.

## Licenses

PySide6/Qt and other dependencies retain their own licenses. See the repository's [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
