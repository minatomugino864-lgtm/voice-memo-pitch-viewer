# Recovery guide

This document describes how to reconstruct the project from public source and where private deployment context is stored.

## Public source

Repository: <https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer>

The repository contains both maintained implementations:

- Web source at the repository root
- Desktop source under `desktop/`
- Public-domain/CC0 benchmark audio and `librosa.pyin` references
- CI, build scripts, tests and documentation

## Rebuild the Web app

```bash
git clone https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer.git
cd voice-memo-pitch-viewer
npm ci
npm test
npm run benchmark
npm run build
npm run dev
```

The app is then available at `http://127.0.0.1:4173`. There are no runtime npm dependencies and no private data required.

## Rebuild the desktop app

On macOS with Python 3.11 and `uv`:

```bash
cd voice-memo-pitch-viewer/desktop
uv sync --frozen --extra dev
uv run pytest
./scripts/build-macos.sh
```

The versioned release archives and `SHA256SUMS.txt` are produced under `desktop/dist/macos/`. A clean clone must not rely on the old `/Applications/VoiceMemoPitchViewer.app` bundle or its bundled virtual environment.

## Private archive

The private companion repository is:

<https://github.com/minatomugino864-lgtm/voice-memo-pitch-viewer-private>

It is intentionally not linked from the public README. It records deployment metadata, release hashes, local inventory and recovery notes. It must never contain live credentials; credentials belong in a password manager or the hosting provider's secret store.

If a future private asset is too large for GitHub, record its storage location, SHA-256 hash and retrieval instructions in that repository. Do not commit a vague “somewhere in cloud storage” note.

## Release verification

1. Clone the public repository into a fresh directory.
2. Run the Web test/benchmark/build commands above.
3. Run `uv sync --frozen --extra dev` and the desktop tests in the same fresh clone.
4. Build the macOS app, extract the release ZIP, verify `codesign --verify --deep --strict`, and launch it.
5. Verify `shasum -a 256 -c SHA256SUMS.txt` for both release archives.
6. Confirm the private archive inventory and live deployment metadata.
7. Open the private GPT Site and recheck audio import, analysis, playback, subtitles and CSV export.

The old installed app is not required for recovery. Its source lives in `desktop/`, and its 2.9-GB bundled virtual environment is reproducible from the locked dependency files.
