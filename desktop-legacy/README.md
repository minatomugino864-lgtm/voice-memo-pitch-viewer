# Archived desktop implementation

This directory preserves the original macOS PySide6 implementation for reference. It was recovered from the installed application bundle because the source directory on the original machine was empty.

The Web application at the repository root is the maintained version.

## What is included

- original Python source under `app/`
- original launcher `run.sh`
- original dependency list
- original README as `README.original.md`
- application icon

## What is intentionally excluded

- the approximately 2.9 GB bundled Python virtual environment
- generated caches and PyInstaller output
- the installed `.app` launcher bundle itself

## Known maintenance concerns

- PySide6, QtMultimedia and pyqtgraph require desktop packaging work per platform
- M4A/MP3 decoding relies on system codecs or ffmpeg
- `librosa.pyin` analysis blocks significant CPU time for long recordings
- there is no automated test suite
- Qt/PySide6 distribution has LGPL obligations that need separate review
- dependency ranges are broad and no lock file is included

## Possible path if desktop is revived

1. Move audio loading, pitch detection and subtitle statistics behind small, testable modules.
2. Add a lock file and a repeatable Python runtime workflow.
3. Replace the bundled-venv launcher with a signed application package built in CI.
4. Verify Qt LGPL compliance and ship required notices/source access instructions.
5. Add tests for the parser, note conversion and detector using synthetic audio.

Until then, prefer the browser version for personal use and new contributions.
