from __future__ import annotations

import os
import sys
from pathlib import Path

from PySide6.QtCore import QCoreApplication, QLibraryInfo

PROJECT_ROOT = Path(__file__).resolve().parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.main_window import MainWindow


def configure_qt_runtime() -> None:
    plugin_path = Path(QLibraryInfo.path(QLibraryInfo.LibraryPath.PluginsPath))
    library_path = Path(QLibraryInfo.path(QLibraryInfo.LibraryPath.LibrariesPath))
    platform_path = plugin_path / "platforms"

    if plugin_path.exists():
        os.environ.setdefault("QT_PLUGIN_PATH", str(plugin_path))
        QCoreApplication.addLibraryPath(str(plugin_path))
    if platform_path.exists():
        os.environ.setdefault("QT_QPA_PLATFORM_PLUGIN_PATH", str(platform_path))
    if library_path.exists():
        existing_dyld_path = os.environ.get("DYLD_LIBRARY_PATH")
        os.environ.setdefault(
            "DYLD_LIBRARY_PATH",
            f"{library_path}:{existing_dyld_path}" if existing_dyld_path else str(library_path),
        )

def main() -> int:
    configure_qt_runtime()

    from PySide6.QtCore import QTimer
    from PySide6.QtWidgets import QApplication

    app = QApplication(sys.argv)
    app.setApplicationName("VoiceMemoPitchViewer")
    app.setOrganizationName("VoiceMemoPitchViewer")

    window = MainWindow()
    window.resize(1280, 780)
    window.show()

    open_path = take_option("--open")
    screenshot_path = take_option("--capture-screenshot")
    if open_path is not None:
        window.open_audio_file(Path(open_path))

    if "--smoke-test" in sys.argv:
        QTimer.singleShot(500, app.quit)
    elif screenshot_path is not None:
        install_screenshot_timer(app, window, Path(screenshot_path))

    return app.exec()


def take_option(name: str) -> str | None:
    try:
        index = sys.argv.index(name)
    except ValueError:
        return None
    if index + 1 >= len(sys.argv):
        raise SystemExit(f"{name} requires a path.")
    value = sys.argv[index + 1]
    del sys.argv[index : index + 2]
    return value


def install_screenshot_timer(app, window, output_path: Path) -> None:
    from PySide6.QtCore import QTimer

    deadline_ms = 30_000
    elapsed_ms = 0

    def poll() -> None:
        nonlocal elapsed_ms
        if window.pitch_analysis is not None and window.audio_data is not None:
            position = int(window.audio_data.duration * 0.45 * 1000)
            window.position_slider.setValue(position)
            window.on_slider_moved(position)
            app.processEvents()
            output_path.parent.mkdir(parents=True, exist_ok=True)
            window.grab().save(str(output_path), "PNG")
            app.quit()
            return
        elapsed_ms += 200
        if elapsed_ms >= deadline_ms:
            raise SystemExit("Timed out waiting for desktop pitch analysis.")
        QTimer.singleShot(200, poll)

    QTimer.singleShot(200, poll)


if __name__ == "__main__":
    raise SystemExit(main())
