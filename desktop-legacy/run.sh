#!/bin/zsh

set -u

SCRIPT_PATH="${0:A}"
PROJECT_DIR="${SCRIPT_PATH:h}"
PYTHON="$PROJECT_DIR/.venv/bin/python"

if [ ! -x "$PYTHON" ]; then
  echo "Python virtual environment not found: $PYTHON" >&2
  exit 1
fi

qt_paths="$("$PYTHON" - <<'PY' 2>&1
from PySide6.QtCore import QLibraryInfo

print(QLibraryInfo.path(QLibraryInfo.LibraryPath.PluginsPath))
print(QLibraryInfo.path(QLibraryInfo.LibraryPath.LibrariesPath))
PY
)"

qt_status=$?
if [ "$qt_status" -ne 0 ]; then
  echo "Could not locate PySide6 Qt plugins:" >&2
  printf '%s\n' "$qt_paths" >&2
  exit 1
fi

QT_PLUGIN_DIR="$(printf '%s\n' "$qt_paths" | /usr/bin/sed -n '1p')"
QT_LIBRARY_DIR="$(printf '%s\n' "$qt_paths" | /usr/bin/sed -n '2p')"

export QT_PLUGIN_PATH="$QT_PLUGIN_DIR"
export QT_QPA_PLATFORM_PLUGIN_PATH="$QT_PLUGIN_DIR/platforms"
export DYLD_LIBRARY_PATH="$QT_LIBRARY_DIR:${DYLD_LIBRARY_PATH:-}"

cd "$PROJECT_DIR" || exit 1
exec "$PYTHON" "$PROJECT_DIR/main.py"
