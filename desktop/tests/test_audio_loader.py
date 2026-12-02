from __future__ import annotations

import wave
from pathlib import Path
import shutil
import subprocess
import sys

import numpy as np
import pytest

from app.audio_loader import AudioLoadError, is_supported_audio_file, load_audio_file


def _write_wav(path: Path, sample_rate: int = 22050) -> None:
    samples = (np.sin(2 * np.pi * 440 * np.arange(sample_rate) / sample_rate) * 12000)
    with wave.open(str(path), "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(sample_rate)
        output.writeframes(samples.astype("<i2").tobytes())


def test_load_wav(tmp_path: Path) -> None:
    path = tmp_path / "tone.wav"
    _write_wav(path)
    audio = load_audio_file(path)
    assert audio.sample_rate == 22050
    assert audio.duration == pytest.approx(1.0, abs=1e-3)
    assert audio.samples.dtype == np.float32


def test_missing_and_unsupported_files(tmp_path: Path) -> None:
    with pytest.raises(AudioLoadError):
        load_audio_file(tmp_path / "missing.wav")
    unsupported = tmp_path / "file.txt"
    unsupported.write_text("not audio")
    with pytest.raises(AudioLoadError):
        load_audio_file(unsupported)
    assert is_supported_audio_file("voice.M4A")


@pytest.mark.skipif(sys.platform != "darwin", reason="uses the macOS system codec")
def test_load_m4a_with_macos_codec(tmp_path: Path) -> None:
    afconvert = shutil.which("afconvert")
    if afconvert is None:
        pytest.skip("afconvert is unavailable")

    wav_path = tmp_path / "tone.wav"
    m4a_path = tmp_path / "tone.m4a"
    _write_wav(wav_path)
    result = subprocess.run(
        [
            afconvert,
            str(wav_path),
            str(m4a_path),
            "-f",
            "m4af",
            "-d",
            "aac",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        pytest.skip(f"afconvert could not create M4A: {result.stderr.strip()}")

    audio = load_audio_file(m4a_path)
    assert audio.duration == pytest.approx(1.0, abs=0.08)
    assert np.isfinite(audio.samples).all()
