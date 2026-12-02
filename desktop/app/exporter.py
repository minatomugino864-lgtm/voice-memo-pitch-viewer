from __future__ import annotations

import csv
from pathlib import Path
from typing import Iterable

import numpy as np

from .pitch_utils import hz_to_note_info
from .subtitle_loader import SubtitleStats


def export_pitch_csv(path: str | Path, pitch_analysis) -> Path:
    output_path = Path(path).expanduser().resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with output_path.open("w", newline="", encoding="utf-8") as csv_file:
        writer = csv.DictWriter(
            csv_file,
            fieldnames=["time_sec", "f0_hz", "midi", "note", "cents", "voiced_prob"],
        )
        writer.writeheader()

        for time_sec, f0_hz, voiced_prob in zip(
            pitch_analysis.times,
            pitch_analysis.f0_hz,
            pitch_analysis.voiced_prob,
            strict=False,
        ):
            info = hz_to_note_info(float(f0_hz))
            if info is None:
                row = {
                    "time_sec": _fmt(time_sec),
                    "f0_hz": "",
                    "midi": "",
                    "note": "",
                    "cents": "",
                    "voiced_prob": _fmt(voiced_prob),
                }
            else:
                row = {
                    "time_sec": _fmt(time_sec),
                    "f0_hz": _fmt(f0_hz),
                    "midi": _fmt(info.midi),
                    "note": info.note,
                    "cents": _fmt(info.cents),
                    "voiced_prob": _fmt(voiced_prob),
                }
            writer.writerow(row)

    return output_path


def export_subtitle_stats_csv(path: str | Path, subtitle_stats: Iterable[SubtitleStats]) -> Path:
    output_path = Path(path).expanduser().resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with output_path.open("w", newline="", encoding="utf-8") as csv_file:
        writer = csv.DictWriter(
            csv_file,
            fieldnames=[
                "start_time",
                "end_time",
                "text",
                "mean_f0_hz",
                "median_f0_hz",
                "min_f0_hz",
                "max_f0_hz",
                "mean_note",
                "voiced_ratio",
            ],
        )
        writer.writeheader()

        for item in subtitle_stats:
            writer.writerow(
                {
                    "start_time": _fmt(item.cue.start_time),
                    "end_time": _fmt(item.cue.end_time),
                    "text": _safe_csv_text(item.cue.text),
                    "mean_f0_hz": _fmt_optional(item.mean_f0_hz),
                    "median_f0_hz": _fmt_optional(item.median_f0_hz),
                    "min_f0_hz": _fmt_optional(item.min_f0_hz),
                    "max_f0_hz": _fmt_optional(item.max_f0_hz),
                    "mean_note": _safe_csv_text(item.mean_note),
                    "voiced_ratio": _fmt(item.voiced_ratio),
                }
            )

    return output_path


def _fmt(value: float | int) -> str:
    value_float = float(value)
    if not np.isfinite(value_float):
        return ""
    return f"{value_float:.6f}"


def _fmt_optional(value: float | None) -> str:
    if value is None:
        return ""
    return _fmt(value)


def _safe_csv_text(value: str) -> str:
    text = str(value)
    if text.startswith(("=", "+", "-", "@", "\t", "\r")):
        return f"'{text}"
    return text
