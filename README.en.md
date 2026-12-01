# VoiceMemo Pitch Viewer

[中文](README.md)

A local-first browser workbench for inspecting the pitch of voice memos and other monophonic audio.

Open an M4A, WAV or MP3, then explore a frame-by-frame F0 contour, note names, cents deviation, playback position, and optional SRT/VTT subtitle intervals. Audio decoding, pitch detection, subtitle calculations and CSV generation all run in the browser.

## Features

- M4A, WAV and MP3 input with drag-and-drop
- FFT-accelerated YIN pitch detection in a Web Worker
- synchronized playback, seek, playhead and current-note readout
- zoomable and pannable Canvas pitch contour
- waveform overview and subtitle interval bands
- SRT/VTT import with UTF-8, GB18030 and Western encoding detection
- per-frame pitch CSV and per-subtitle interval statistics CSV
- synthetic built-in demo
- responsive desktop and mobile interface

## Run

No runtime npm dependencies. Node.js 20+ is required for the development server and tests.

```bash
npm test
npm run dev
```

Open `http://127.0.0.1:4173`.

Build a static site:

```bash
npm run build
```

The output is written to `dist/`. See `.openai/hosting.example.json` for the ChatGPT Sites static manifest shape.

## Privacy

The app has no upload endpoint. Recordings are read through the browser File API, decoded with Web Audio, and analyzed in a local Worker. The built-in demo is a program-generated signal, not a user recording.

## Algorithm

Audio is downmixed at its native decoded sample rate. The detector uses a 2048-sample frame, a 512-sample hop, multiple pYIN-style candidates per frame, FFT autocorrelation, and continuity-aware Viterbi decoding. This matches the original desktop analysis parameters more closely than the earlier 16 kHz simplification.

Default pitch range: 65–1100 Hz (roughly C2–C6). This is a monophonic visualization tool; strong accompaniment, overlapping speakers, breathy voice and low signal-to-noise audio can cause octave jumps or gaps.

## Why the desktop version is archived

The original PySide6 implementation was recovered from the installed `.app` bundle. It is preserved under `desktop-legacy/`, excluding its approximately 2.9 GB virtual environment. The browser version is the maintained implementation because it is easier to distribute, test, audit and use across platforms.

## License

MIT
