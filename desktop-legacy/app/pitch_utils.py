from __future__ import annotations

from dataclasses import dataclass
import math

import numpy as np


NOTE_NAMES_SHARP = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
NOTE_NAMES_FLAT = ("C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B")


@dataclass(frozen=True, slots=True)
class NoteInfo:
    midi: float
    nearest_midi: int
    note: str
    cents: float


def is_valid_hz(hz: float | int | None) -> bool:
    if hz is None:
        return False
    try:
        hz_float = float(hz)
    except (TypeError, ValueError):
        return False
    return math.isfinite(hz_float) and hz_float > 0.0


def hz_to_midi(hz: float | int | None) -> float:
    if not is_valid_hz(hz):
        return float("nan")
    return 69.0 + 12.0 * math.log2(float(hz) / 440.0)


def midi_to_hz(midi: float | int) -> float:
    return 440.0 * (2.0 ** ((float(midi) - 69.0) / 12.0))


def midi_to_note_name(midi_number: float | int, use_sharps: bool = True) -> str:
    nearest_midi = int(round(float(midi_number)))
    names = NOTE_NAMES_SHARP if use_sharps else NOTE_NAMES_FLAT
    note_name = names[nearest_midi % 12]
    octave = nearest_midi // 12 - 1
    return f"{note_name}{octave}"


def hz_to_note_info(hz: float | int | None, use_sharps: bool = True) -> NoteInfo | None:
    midi = hz_to_midi(hz)
    if not math.isfinite(midi):
        return None
    nearest_midi = int(round(midi))
    cents = (midi - nearest_midi) * 100.0
    return NoteInfo(
        midi=midi,
        nearest_midi=nearest_midi,
        note=midi_to_note_name(nearest_midi, use_sharps=use_sharps),
        cents=cents,
    )


def hz_array_to_midi(f0_hz: np.ndarray) -> np.ndarray:
    values = np.asarray(f0_hz, dtype=float)
    midi = np.full(values.shape, np.nan, dtype=float)
    valid = np.isfinite(values) & (values > 0.0)
    midi[valid] = 69.0 + 12.0 * np.log2(values[valid] / 440.0)
    return midi


def format_note_with_cents(info: NoteInfo | None) -> str:
    if info is None:
        return "Unvoiced / No pitch"
    return f"{info.note} {info.cents:+.0f} cents"
