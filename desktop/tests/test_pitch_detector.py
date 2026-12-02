from __future__ import annotations

import numpy as np

from app.pitch_detector import detect_pitch


def test_synthetic_pitch() -> None:
    sample_rate = 48000
    frequency = 220.0
    time = np.arange(sample_rate, dtype=np.float32) / sample_rate
    samples = 0.35 * np.sin(2 * np.pi * frequency * time)

    result = detect_pitch(samples, sample_rate)
    voiced = result.f0_hz[np.isfinite(result.f0_hz)]
    assert len(voiced) > len(result.f0_hz) * 0.8
    np.testing.assert_allclose(np.mean(voiced), frequency, rtol=0.01)
