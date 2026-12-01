from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .pitch_utils import hz_array_to_midi


class PitchDetectionError(RuntimeError):
    """Raised when pitch extraction fails."""


@dataclass(slots=True)
class PitchAnalysis:
    times: np.ndarray
    f0_hz: np.ndarray
    voiced_flag: np.ndarray
    voiced_prob: np.ndarray
    sample_rate: int
    frame_length: int
    hop_length: int
    fmin_hz: float
    fmax_hz: float

    @property
    def midi(self) -> np.ndarray:
        return hz_array_to_midi(self.f0_hz)


def detect_pitch(
    samples: np.ndarray,
    sample_rate: int,
    *,
    frame_length: int = 2048,
    hop_length: int = 512,
    fmin_hz: float | None = None,
    fmax_hz: float | None = None,
) -> PitchAnalysis:
    try:
        import librosa
    except ImportError as exc:
        raise PitchDetectionError(
            "Missing dependency: librosa. Install dependencies with `pip install -r requirements.txt`."
        ) from exc

    if samples.ndim != 1:
        raise PitchDetectionError("Pitch detection expects a mono audio signal.")
    if samples.size == 0:
        raise PitchDetectionError("Cannot analyze an empty audio signal.")

    fmin = float(fmin_hz if fmin_hz is not None else librosa.note_to_hz("C2"))
    fmax = float(fmax_hz if fmax_hz is not None else librosa.note_to_hz("C6"))

    try:
        f0_hz, voiced_flag, voiced_prob = librosa.pyin(
            samples.astype(np.float32, copy=False),
            fmin=fmin,
            fmax=fmax,
            sr=int(sample_rate),
            frame_length=int(frame_length),
            hop_length=int(hop_length),
        )
    except Exception as exc:  # noqa: BLE001 - pyin errors should be visible in the GUI
        raise PitchDetectionError(f"Pitch analysis failed: {exc}") from exc

    f0_hz = np.asarray(f0_hz, dtype=float)
    voiced_flag = np.asarray(voiced_flag, dtype=bool)
    voiced_prob = np.asarray(voiced_prob, dtype=float)
    times = librosa.frames_to_time(
        np.arange(len(f0_hz)),
        sr=int(sample_rate),
        hop_length=int(hop_length),
    )

    return PitchAnalysis(
        times=np.asarray(times, dtype=float),
        f0_hz=f0_hz,
        voiced_flag=voiced_flag,
        voiced_prob=voiced_prob,
        sample_rate=int(sample_rate),
        frame_length=int(frame_length),
        hop_length=int(hop_length),
        fmin_hz=fmin,
        fmax_hz=fmax,
    )
