# -*- mode: python ; coding: utf-8 -*-

from pathlib import Path

from PyInstaller.utils.hooks import collect_all, collect_data_files, collect_submodules


PROJECT_ROOT = Path(SPECPATH).resolve().parent
REPOSITORY_ROOT = PROJECT_ROOT.parent

datas = []
binaries = []
hiddenimports = []

for package_name in ("librosa", "audioread", "soxr"):
    package_data, package_binaries, package_imports = collect_all(package_name)
    datas += package_data
    binaries += package_binaries
    hiddenimports += package_imports

hiddenimports += collect_submodules("app")
hiddenimports += [
    "pyqtgraph",
    "pyqtgraph.Qt",
    "pyqtgraph.graphicsItems",
    "pyqtgraph.widgets",
]
datas += collect_data_files("pyqtgraph")
for document_name in ("README.md", "LICENSE", "THIRD_PARTY_NOTICES.md", "RECOVERY.md"):
    datas.append((str(REPOSITORY_ROOT / document_name), "docs"))
for license_file in (REPOSITORY_ROOT / "docs" / "licenses").glob("*.txt"):
    datas.append((str(license_file), "docs/licenses"))

a = Analysis(
    [str(PROJECT_ROOT / "main.py")],
    pathex=[str(PROJECT_ROOT)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter", "matplotlib.backends.backend_tkagg"],
    noarchive=False,
    optimize=0,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="VoiceMemoPitchViewer",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(PROJECT_ROOT / "VoiceMemoPitchViewer.icns"),
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="VoiceMemoPitchViewer",
)

app = BUNDLE(
    coll,
    name="VoiceMemo Pitch Viewer.app",
    icon=str(PROJECT_ROOT / "VoiceMemoPitchViewer.icns"),
    bundle_identifier="io.github.minatomugino864-lgtm.voicememopitchviewer",
    version="1.1.0",
    info_plist={
        "CFBundleDisplayName": "VoiceMemo Pitch Viewer",
        "CFBundleShortVersionString": "1.1.0",
        "CFBundleVersion": "1.1.0",
        "LSMinimumSystemVersion": "12.0",
        "NSHighResolutionCapable": True,
        "NSHumanReadableCopyright": "MIT License. See the project repository for notices.",
        "CFBundleDocumentTypes": [
            {
                "CFBundleTypeName": "Audio file",
                "CFBundleTypeRole": "Viewer",
                "LSHandlerRank": "Alternate",
                "LSItemContentTypes": [
                    "public.mp3",
                    "com.apple.m4a-audio",
                    "public.aiff-audio",
                    "com.microsoft.waveform-audio",
                ],
            }
        ],
    },
)
