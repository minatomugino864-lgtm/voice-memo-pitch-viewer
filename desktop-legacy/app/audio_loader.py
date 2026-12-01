from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np


SUPPORTED_AUDIO_EXTENSIONS = {".m4a", ".wav", ".mp3"}


class AudioLoadError(RuntimeError):
    """Raised when an audio file cannot be loaded for analysis."""


@dataclass(slots=True)
class AudioData:
    path: Path
    samples: np.ndarray
    sample_rate: int
    duration: float

    @property
    def file_name(self) -> str:
        return self.path.name


def is_supported_audio_file(path: str | Path) -> bool:
    return Path(path).suffix.lower() in SUPPORTED_AUDIO_EXTENSIONS


def load_audio_file(path: str | Path) -> AudioData:
    audio_path = Path(path).expanduser().resolve()
    if not audio_path.exists():
        raise AudioLoadError(f"File does not exist: {audio_path}")
    if not audio_path.is_file():
        raise AudioLoadError(f"Path is not a file: {audio_path}")
    if not is_supported_audio_file(audio_path):
        allowed = ", ".join(sorted(SUPPORTED_AUDIO_EXTENSIONS))
        raise AudioLoadError(f"Unsupported audio format. Please choose one of: {allowed}")

    try:
        import librosa
    except ImportError as exc:
        raise AudioLoadError(
            "Missing dependency: librosa. Install dependencies with `pip install -r requirements.txt`."
        ) from exc

    try:
        samples, sample_rate = librosa.load(str(audio_path), sr=None, mono=True)
    except Exception as exc:  # noqa: BLE001 - convert decoder details to a user-facing message
        hint = ""
        if audio_path.suffix.lower() in {".m4a", ".mp3"}:
            hint = (
                "\n\nThis format may require ffmpeg. On macOS, install it with:\n"
                "  brew install ffmpeg\n"
                "Then restart the terminal and run the app again."
            )
        raise AudioLoadError(f"Could not read audio file: {exc}{hint}") from exc

    if samples.size == 0:
        raise AudioLoadError("The selected audio file contains no readable samples.")

    samples = np.asarray(samples, dtype=np.float32)
    duration = float(librosa.get_duration(y=samples, sr=sample_rate))
    return AudioData(
        path=audio_path,
        samples=samples,
        sample_rate=int(sample_rate),
        duration=duration,
    )
