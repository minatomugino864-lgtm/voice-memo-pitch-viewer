from __future__ import annotations

import argparse
from pathlib import Path
import sys

from PySide6.QtCore import QTimer
from PySide6.QtWidgets import QApplication

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from main import configure_qt_runtime
from app.main_window import MainWindow


def main() -> int:
    parser = argparse.ArgumentParser(description="Capture a real desktop-window screenshot.")
    parser.add_argument("audio", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--position", type=float, default=0.45)
    args = parser.parse_args()

    configure_qt_runtime()
    app = QApplication([])
    window = MainWindow()
    window.resize(1440, 1000)
    window.show()
    window.open_audio_file(args.audio)

    deadline_ms = 30_000
    elapsed_ms = 0

    def poll() -> None:
        nonlocal elapsed_ms
        if window.pitch_analysis is not None and window.audio_data is not None:
            position = int(window.audio_data.duration * args.position * 1000)
            window.position_slider.setValue(position)
            window.on_slider_moved(position)
            app.processEvents()
            args.output.parent.mkdir(parents=True, exist_ok=True)
            window.grab().save(str(args.output), "PNG")
            app.quit()
            return
        elapsed_ms += 200
        if elapsed_ms >= deadline_ms:
            raise SystemExit("Timed out waiting for desktop pitch analysis.")
        QTimer.singleShot(200, poll)

    QTimer.singleShot(200, poll)
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
