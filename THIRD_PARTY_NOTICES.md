# Third-party notices

The project source is MIT-licensed. The following components are distributed with or used by the desktop build under their own licenses.

## Desktop runtime

| Component | Version | License |
| --- | --- | --- |
| PySide6 / Qt | 6.7.3 | LGPL-3.0 / commercial dual license |
| shiboken6 | 6.7.3 | LGPL-3.0 |
| pyqtgraph | 0.14.0 | MIT |
| librosa | 0.11.0 | ISC |
| soundfile | 0.14.0 | BSD-3-Clause |
| audioread | 3.1.0 | MIT |
| numpy | 2.4.6 | BSD-3-Clause and bundled permissive licenses |
| scipy | 1.17.1 | BSD-3-Clause and bundled component licenses |
| numba / llvmlite | 0.68.1 / 0.50.0 | BSD-2-Clause / Apache-2.0 with LLVM exception |
| scikit-learn | 1.9.1 | BSD-3-Clause |
| soxr | 1.2.0 | LGPL-2.1-or-later |

The macOS bundle also contains the transitive runtime libraries selected by PyInstaller, including Qt frameworks and the numerical runtime libraries required by NumPy/SciPy/librosa. Their package metadata and license files are shipped inside the generated application bundle.

## Qt / PySide6

PySide6 and Qt are dynamically linked in the desktop bundle. The Qt libraries are available under the LGPLv3; the upstream source and license texts are available from:

- <https://code.qt.io/cgit/pyside/pyside-setup.git/>
- <https://code.qt.io/cgit/qt/qtbase.git/>
- <https://www.gnu.org/licenses/lgpl-3.0.html>

The full LGPL text is included in [`docs/licenses/LGPL-3.0.txt`](docs/licenses/LGPL-3.0.txt). This project does not claim that the Qt libraries are MIT-licensed. Users who redistribute a modified desktop build should review Qt's LGPL and, where applicable, Qt commercial licensing terms themselves.

## Web dependencies

The Web application uses no runtime npm packages. It is plain HTML, CSS and ES modules. The browser, operating system and hosting provider remain separate products governed by their own terms.

## Benchmark audio

The benchmark recordings are not covered by the project's MIT license. See `benchmarks/manifest.json` for each source, license and SHA-256 hash.
