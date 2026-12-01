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

    from PySide6.QtWidgets import QApplication

    app = QApplication(sys.argv)
    app.setApplicationName("VoiceMemoPitchViewer")
    app.setOrganizationName("VoiceMemoPitchViewer")

    window = MainWindow()
    window.resize(1280, 780)
    window.show()

    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
