from __future__ import annotations

import csv
import json
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf


ROOT = Path(__file__).resolve().parents[2]
MANIFEST_PATH = ROOT / "benchmarks" / "manifest.json"


def main() -> int:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    reference = manifest["reference"]
    sample_rate = int(reference["sample_rate"])
    frame_length = int(reference["frame_length"])
    hop_length = int(reference["hop_length"])

    for entry in manifest["samples"]:
        audio_path = ROOT / "benchmarks" / entry["audio"]
        output_path = ROOT / "benchmarks" / entry["reference"]
        samples, source_rate = sf.read(audio_path, dtype="float32", always_2d=False)
        if source_rate != sample_rate:
            raise RuntimeError(
                f"{audio_path} has sample rate {source_rate}; expected {sample_rate}"
            )
        if samples.ndim == 2:
            samples = np.mean(samples, axis=1)

        f0_hz, _voiced_flag, voiced_prob = librosa.pyin(
            samples,
            sr=sample_rate,
            frame_length=frame_length,
            hop_length=hop_length,
            fmin=float(reference["fmin_hz"]),
            fmax=float(reference["fmax_hz"]),
            center=bool(reference.get("center", True)),
        )
        times = librosa.times_like(f0_hz, sr=sample_rate, hop_length=hop_length)

        output_path.parent.mkdir(parents=True, exist_ok=True)
        with output_path.open("w", encoding="utf-8", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(("time_sec", "f0_hz", "voiced_prob"))
            for time_value, hz, probability in zip(times, f0_hz, voiced_prob):
                writer.writerow(
                    (
                        f"{time_value:.6f}",
                        "" if not np.isfinite(hz) else f"{hz:.6f}",
                        f"{probability:.6f}",
                    )
                )
        print(f"wrote {output_path.relative_to(ROOT)}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
