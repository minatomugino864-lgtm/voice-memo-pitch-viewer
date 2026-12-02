from __future__ import annotations

import math

from app.pitch_utils import (
    format_note_with_cents,
    hz_to_midi,
    hz_to_note_info,
    midi_to_hz,
    midi_to_note_name,
)


def test_hz_and_midi_round_trip() -> None:
    assert math.isclose(hz_to_midi(440.0), 69.0)
    assert math.isclose(hz_to_midi(220.0), 57.0)
    assert math.isclose(midi_to_hz(60), 261.625565, rel_tol=1e-7)


def test_note_name_and_cents() -> None:
    info = hz_to_note_info(443.2)
    assert info is not None
    assert info.note == "A4"
    assert math.isclose(info.cents, 12.55, abs_tol=0.2)
    assert midi_to_note_name(61) == "C#4"
    assert format_note_with_cents(info) == "A4 +13 cents"


def test_invalid_pitch() -> None:
    assert hz_to_note_info(0) is None
    assert hz_to_note_info(float("nan")) is None
