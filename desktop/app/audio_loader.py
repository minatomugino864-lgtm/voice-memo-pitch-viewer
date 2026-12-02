from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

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

    samples = None
    sample_rate = None
    first_error: Exception | None = None
    try:
        samples, sample_rate = librosa.load(str(audio_path), sr=None, mono=True)
    except Exception as exc:  # noqa: BLE001 - try the macOS system decoder next
        first_error = exc

    if samples is None and sys.platform == "darwin" and audio_path.suffix.lower() in {".m4a", ".mp3"}:
        try:
            samples, sample_rate = _load_with_macos_afconvert(audio_path, librosa)
        except Exception as fallback_error:  # noqa: BLE001 - expose both decoder failures
            raise AudioLoadError(
                "Could not read audio file with librosa or macOS Audio File Convert.\n"
                f"librosa: {first_error}\n"
                f"afconvert: {fallback_error}"
            ) from fallback_error

    if samples is None or sample_rate is None:
        raise AudioLoadError(
            f"Could not read audio file: {first_error or 'unknown decoding error'}"
        ) from first_error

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


def _load_with_macos_afconvert(audio_path: Path, librosa_module) -> tuple[np.ndarray, int]:
    afconvert = shutil.which("afconvert") or "/usr/bin/afconvert"
    if not Path(afconvert).exists():
        raise AudioLoadError("macOS Audio File Convert is not available.")

    with tempfile.TemporaryDirectory(prefix="voice-memo-pitch-") as temp_directory:
        decoded_path = Path(temp_directory) / "decoded.wav"
        result = subprocess.run(
            [
                afconvert,
                str(audio_path),
                str(decoded_path),
                "-f",
                "WAVE",
                "-d",
                "LEI16",
            ],
            capture_output=True,
            text=True,
            timeout=180,
            check=False,
        )
        if result.returncode != 0 or not decoded_path.exists():
            detail = (result.stderr or result.stdout).strip()
            raise AudioLoadError(detail or "afconvert did not produce a WAV file.")

        return librosa_module.load(str(decoded_path), sr=None, mono=True)
