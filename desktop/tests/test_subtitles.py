from __future__ import annotations

from pathlib import Path

import numpy as np
import pytest

from app.pitch_detector import PitchAnalysis
from app.subtitle_loader import (
    SubtitleCue,
    SubtitleLoadError,
    compute_subtitle_stats,
    find_active_cue,
    parse_subtitle_file,
)


def test_parse_srt_and_vtt(tmp_path: Path) -> None:
    srt = tmp_path / "sample.srt"
    srt.write_text(
        "\ufeff1\n00:00:01,250 --> 00:00:03,500\n<b>Hello</b> &amp; welcome\n",
        encoding="utf-8",
    )
    cues = parse_subtitle_file(srt)
    assert cues == [
        SubtitleCue(start_time=1.25, end_time=3.5, text="Hello & welcome")
    ]

    vtt = tmp_path / "sample.vtt"
    vtt.write_text(
        "WEBVTT\n\nNOTE benchmark\n\ncue-1\n00:01.000 --> 00:02.500\nFirst line\nSecond line\n",
        encoding="utf-8",
    )
    cues = parse_subtitle_file(vtt)
    assert cues[0].text == "First line Second line"


def test_parse_gb18030_subtitle(tmp_path: Path) -> None:
    path = tmp_path / "zh.srt"
    path.write_bytes(
        "1\n00:00:00,000 --> 00:00:01,000\n你好，世界\n".encode("gb18030")
    )
    assert parse_subtitle_file(path)[0].text == "你好，世界"


def test_invalid_subtitle(tmp_path: Path) -> None:
    path = tmp_path / "broken.srt"
    path.write_text("no timing line", encoding="utf-8")
    with pytest.raises(SubtitleLoadError):
        parse_subtitle_file(path)


def test_find_active_cue_and_stats() -> None:
    cues = [
        SubtitleCue(1.0, 2.0, "one"),
        SubtitleCue(4.0, 5.0, "two"),
    ]
    assert find_active_cue(cues, 1.5) == 0
    assert find_active_cue(cues, 3.0) is None

    analysis = PitchAnalysis(
        times=np.array([1.0, 1.5, 2.0, 4.0, 4.5]),
        f0_hz=np.array([200.0, 210.0, np.nan, np.nan, np.nan]),
        voiced_flag=np.array([True, True, False, False, False]),
        voiced_prob=np.array([0.9, 0.8, 0.0, 0.0, 0.0]),
        sample_rate=48000,
        frame_length=2048,
        hop_length=512,
        fmin_hz=65.0,
        fmax_hz=1100.0,
    )
    stats = compute_subtitle_stats(cues, analysis)
    assert stats[0].mean_f0_hz == 205.0
    assert stats[0].voiced_ratio == pytest.approx(1.0)
    assert stats[1].mean_f0_hz is None
