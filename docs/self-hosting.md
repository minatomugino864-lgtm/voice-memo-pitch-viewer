# Build and self-host

## Web application

Requirements:

- Node.js 20 or newer
- A static HTTP server

```bash
npm test
npm run build
```

The resulting `dist/` directory is self-contained. Serve it from any static host:

```bash
npx serve dist
```

For ChatGPT Sites, copy `.openai/hosting.example.json` to `.openai/hosting.json`, set the project ID and deploy the `dist` directory through the Sites workflow. `hosting.json` is intentionally ignored by Git; it is deployment configuration, not source.

The app has no runtime npm dependencies and no upload endpoint. Its CSP allows only same-origin scripts, workers, media and styles. If your host injects external analytics or scripts, that host changes the privacy model and should be documented separately.

## macOS desktop application

Requirements:

- macOS 12 or newer
- Python 3.11
- `uv`
- Xcode command-line tools for `codesign`/`hdiutil`

```bash
cd desktop
uv sync --frozen --extra dev
uv run pytest
./scripts/build-macos.sh
```

The signed (ad-hoc for local builds) app and archives are written to `desktop/dist/macos/`:

- `VoiceMemo Pitch Viewer.app`
- `VoiceMemoPitchViewer-macOS-arm64.zip`
- `VoiceMemoPitchViewer-macOS-arm64.dmg`
- `SHA256SUMS.txt`

The build script copies the bundle outside the File Provider workspace before signing, so Finder/iCloud extended attributes from a managed Documents folder do not invalidate the signature. Release artifacts produced by CI are not Developer ID notarized unless a developer adds signing credentials.

For a quick source run:

```bash
cd desktop
uv sync --frozen
./run.sh
```

The Qt runtime and PyInstaller packaging are pinned in `pyproject.toml`, `requirements.txt`, and `uv.lock`. Do not replace the lock file with an unpinned `pip install` when producing a release.

## Verification checklist

```bash
cd desktop
uv run pytest
cd ..
npm test
npm run benchmark
npm run build
```

Then verify:

- `npm run dev` opens the Web interface and accepts a supported audio file.
- `desktop/dist/macos/VoiceMemo Pitch Viewer.app` launches from a fresh extraction.
- A `.m4a`, `.wav`, or `.mp3` can be loaded; playback and seek work.
- Pitch CSV and subtitle statistics CSV can be exported.
- `shasum -a 256 -c desktop/dist/macos/SHA256SUMS.txt` passes.
