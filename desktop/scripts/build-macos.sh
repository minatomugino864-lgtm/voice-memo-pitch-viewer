#!/bin/zsh

set -euo pipefail

SCRIPT_PATH="${0:A}"
DESKTOP_DIR="${SCRIPT_PATH:h:h}"
ARCH="$(/usr/bin/uname -m)"
OUTPUT_DIR="$DESKTOP_DIR/dist/macos"
APP_PATH="$OUTPUT_DIR/VoiceMemo Pitch Viewer.app"
ZIP_PATH="$OUTPUT_DIR/VoiceMemoPitchViewer-macOS-$ARCH.zip"
DMG_PATH="$OUTPUT_DIR/VoiceMemoPitchViewer-macOS-$ARCH.dmg"
STAGING_DIR="$(/usr/bin/mktemp -d)"
STAGED_APP="$STAGING_DIR/VoiceMemo Pitch Viewer.app"
trap '/bin/rm -rf "$STAGING_DIR"' EXIT

cd "$DESKTOP_DIR"

uv sync --frozen --extra dev
/bin/rm -rf "$DESKTOP_DIR/build/macos" "$OUTPUT_DIR"

uv run pyinstaller \
  --noconfirm \
  --clean \
  --workpath "$DESKTOP_DIR/build/macos" \
  --distpath "$OUTPUT_DIR" \
  packaging/VoiceMemoPitchViewer.spec

if [[ ! -d "$APP_PATH" ]]; then
  print -u2 -- "Expected application bundle was not produced: $APP_PATH"
  exit 1
fi

# Documents may be managed by a File Provider. Copy without those attributes
# before signing so codesign does not reject the bundle as detritus.
/usr/bin/ditto --norsrc --noextattr "$APP_PATH" "$STAGED_APP"
/usr/bin/codesign --force --deep --sign - --timestamp=none "$STAGED_APP"
/usr/bin/codesign --verify --deep --strict "$STAGED_APP"
/usr/bin/plutil -lint "$STAGED_APP/Contents/Info.plist"

/usr/bin/ditto -c -k --sequesterRsrc --keepParent "$STAGED_APP" "$ZIP_PATH"

DMG_STAGE="$STAGING_DIR/dmg"
/bin/mkdir -p "$DMG_STAGE"
/usr/bin/ditto "$STAGED_APP" "$DMG_STAGE/VoiceMemo Pitch Viewer.app"
/bin/ln -s /Applications "$DMG_STAGE/Applications"
/bin/mkdir -p "$DMG_STAGE/Documents"
/usr/bin/ditto "$DESKTOP_DIR/../README.md" "$DMG_STAGE/Documents/README.md"
/usr/bin/ditto "$DESKTOP_DIR/../LICENSE" "$DMG_STAGE/Documents/LICENSE"
/usr/bin/ditto "$DESKTOP_DIR/../THIRD_PARTY_NOTICES.md" "$DMG_STAGE/Documents/THIRD_PARTY_NOTICES.md"
/usr/bin/ditto "$DESKTOP_DIR/../RECOVERY.md" "$DMG_STAGE/Documents/RECOVERY.md"
/usr/bin/ditto "$DESKTOP_DIR/../docs/licenses" "$DMG_STAGE/Documents/licenses"
/usr/bin/hdiutil create \
  -volname "VoiceMemo Pitch Viewer" \
  -srcfolder "$DMG_STAGE" \
  -ov \
  -format UDZO \
  "$DMG_PATH"

cd "$OUTPUT_DIR"
/usr/bin/shasum -a 256 \
  "$(/usr/bin/basename "$ZIP_PATH")" \
  "$(/usr/bin/basename "$DMG_PATH")" > SHA256SUMS.txt
/bin/cat "$OUTPUT_DIR/SHA256SUMS.txt"
