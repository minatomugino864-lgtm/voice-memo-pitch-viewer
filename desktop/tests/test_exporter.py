from __future__ import annotations

from pathlib import Path

import numpy as np

from app.exporter import export_pitch_csv, export_subtitle_stats_csv
from app.pitch_detector import PitchAnalysis
from app.subtitle_loader import SubtitleCue, SubtitleStats


def test_export_pitch_csv(tmp_path: Path) -> None:
    analysis = PitchAnalysis(
        times=np.array([0.0, 0.5]),
        f0_hz=np.array([440.0, np.nan]),
        voiced_flag=np.array([True, False]),
        voiced_prob=np.array([0.98, 0.1]),
        sample_rate=48000,
        frame_length=2048,
        hop_length=512,
        fmin_hz=65.0,
        fmax_hz=1100.0,
    )
    output = export_pitch_csv(tmp_path / "pitch.csv", analysis)
    lines = output.read_text(encoding="utf-8").splitlines()
    assert lines[0] == "time_sec,f0_hz,midi,note,cents,voiced_prob"
    assert "440.000000,69.000000,A4,0.000000" in lines[1]
    assert lines[2].startswith("0.500000,,,,,")


def test_export_subtitle_stats_escapes_formulas(tmp_path: Path) -> None:
    stats = [
        SubtitleStats(
            cue=SubtitleCue(
                start_time=0.0,
                end_time=1.0,
                text='=HYPERLINK("https://example.com")',
            ),
            mean_f0_hz=220.0,
            median_f0_hz=220.0,
            min_f0_hz=220.0,
            max_f0_hz=220.0,
            mean_note="A3",
            voiced_ratio=1.0,
        )
    ]
    output = export_subtitle_stats_csv(tmp_path / "stats.csv", stats)
    text = output.read_text(encoding="utf-8")
    assert "'=HYPERLINK" in text
    assert '"' in text
