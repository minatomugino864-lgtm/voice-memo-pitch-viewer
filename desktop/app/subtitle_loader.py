from __future__ import annotations

from dataclasses import dataclass
import html
from pathlib import Path
from typing import Protocol, Sequence
import re

import numpy as np

from .pitch_utils import format_note_with_cents, hz_to_note_info


SUPPORTED_SUBTITLE_EXTENSIONS = {".srt", ".vtt"}


class SubtitleLoadError(RuntimeError):
    """Raised when subtitle parsing fails."""


@dataclass(frozen=True, slots=True)
class SubtitleCue:
    start_time: float
    end_time: float
    text: str


@dataclass(frozen=True, slots=True)
class SubtitleStats:
    cue: SubtitleCue
    mean_f0_hz: float | None
    median_f0_hz: float | None
    min_f0_hz: float | None
    max_f0_hz: float | None
    mean_note: str
    voiced_ratio: float


class TranscriptAligner(Protocol):
    """Future extension point for Whisper, WhisperX, or other alignment backends."""

    def align(self, audio_path: Path) -> Sequence[SubtitleCue]:
        ...


class ManualSubtitleAligner:
    """Simple aligner that trusts user-provided subtitle timing."""

    def __init__(self, subtitle_path: str | Path):
        self.subtitle_path = Path(subtitle_path)

    def align(self, audio_path: Path) -> Sequence[SubtitleCue]:
        del audio_path
        return parse_subtitle_file(self.subtitle_path)


def parse_subtitle_file(path: str | Path) -> list[SubtitleCue]:
    subtitle_path = Path(path).expanduser().resolve()
    if not subtitle_path.exists():
        raise SubtitleLoadError(f"Subtitle file does not exist: {subtitle_path}")
    if subtitle_path.suffix.lower() not in SUPPORTED_SUBTITLE_EXTENSIONS:
        allowed = ", ".join(sorted(SUPPORTED_SUBTITLE_EXTENSIONS))
        raise SubtitleLoadError(f"Unsupported subtitle format. Please choose one of: {allowed}")

    raw_text = _read_text_with_fallbacks(subtitle_path)

    blocks = re.split(r"\n\s*\n", raw_text.replace("\r\n", "\n").replace("\r", "\n"))
    cues: list[SubtitleCue] = []
    for block in blocks:
        lines = [line.strip() for line in block.splitlines() if line.strip()]
        if not lines:
            continue
        if lines[0].upper().startswith("WEBVTT"):
            lines = lines[1:]
            if not lines:
                continue
        if lines[0].startswith(("NOTE", "STYLE", "REGION")):
            continue

        timing_index = next((idx for idx, line in enumerate(lines) if "-->" in line), None)
        if timing_index is None:
            continue

        timing_line = lines[timing_index]
        text_lines = lines[timing_index + 1 :]
        if not text_lines:
            continue

        try:
            start_time, end_time = _parse_timing_line(timing_line)
        except ValueError as exc:
            raise SubtitleLoadError(f"Invalid subtitle timing line: {timing_line}") from exc

        text = " ".join(_strip_subtitle_markup(line) for line in text_lines).strip()
        if text and end_time > start_time:
            cues.append(SubtitleCue(start_time=start_time, end_time=end_time, text=text))

    if not cues:
        raise SubtitleLoadError("No valid subtitle cues were found.")

    cues.sort(key=lambda cue: cue.start_time)
    return cues


def find_active_cue(cues: Sequence[SubtitleCue], time_sec: float) -> int | None:
    for index, cue in enumerate(cues):
        if cue.start_time <= time_sec < cue.end_time:
            return index
    return None


def compute_subtitle_stats(cues: Sequence[SubtitleCue], pitch_analysis) -> list[SubtitleStats]:
    times = np.asarray(pitch_analysis.times, dtype=float)
    f0_hz = np.asarray(pitch_analysis.f0_hz, dtype=float)
    stats: list[SubtitleStats] = []

    for cue in cues:
        in_interval = (times >= cue.start_time) & (times < cue.end_time)
        interval_f0 = f0_hz[in_interval]
        voiced = interval_f0[np.isfinite(interval_f0) & (interval_f0 > 0.0)]
        total_frames = int(interval_f0.size)

        if voiced.size:
            mean_f0 = float(np.mean(voiced))
            median_f0 = float(np.median(voiced))
            min_f0 = float(np.min(voiced))
            max_f0 = float(np.max(voiced))
            mean_note = format_note_with_cents(hz_to_note_info(mean_f0))
            voiced_ratio = float(voiced.size / max(total_frames, 1))
        else:
            mean_f0 = None
            median_f0 = None
            min_f0 = None
            max_f0 = None
            mean_note = "Unvoiced / No pitch"
            voiced_ratio = 0.0

        stats.append(
            SubtitleStats(
                cue=cue,
                mean_f0_hz=mean_f0,
                median_f0_hz=median_f0,
                min_f0_hz=min_f0,
                max_f0_hz=max_f0,
                mean_note=mean_note,
                voiced_ratio=voiced_ratio,
            )
        )

    return stats


def _parse_timing_line(line: str) -> tuple[float, float]:
    left, right = line.split("-->", maxsplit=1)
    start = _parse_timecode(left.strip())
    end_token = right.strip().split()[0]
    end = _parse_timecode(end_token)
    return start, end


def _parse_timecode(value: str) -> float:
    normalized = value.replace(",", ".")
    parts = normalized.split(":")
    if len(parts) == 3:
        hours = int(parts[0])
        minutes = int(parts[1])
        seconds = float(parts[2])
    elif len(parts) == 2:
        hours = 0
        minutes = int(parts[0])
        seconds = float(parts[1])
    else:
        raise ValueError(f"Invalid timecode: {value}")
    return hours * 3600.0 + minutes * 60.0 + seconds


def _strip_subtitle_markup(text: str) -> str:
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def _read_text_with_fallbacks(path: Path) -> str:
    last_error: UnicodeDecodeError | None = None
    for encoding in ("utf-8-sig", "utf-8", "gb18030", "latin-1"):
        try:
            return path.read_text(encoding=encoding)
        except UnicodeDecodeError as exc:
            last_error = exc
        except OSError as exc:
            raise SubtitleLoadError(f"Could not read subtitle file: {exc}") from exc
    if last_error is not None:
        raise SubtitleLoadError(f"Could not decode subtitle file: {last_error}") from last_error
    raise SubtitleLoadError("Could not decode subtitle file.")
