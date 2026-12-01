from __future__ import annotations

from pathlib import Path
import math

import numpy as np
import pyqtgraph as pg
from PySide6.QtCore import QObject, QThread, QTimer, QUrl, Qt, Signal, Slot
from PySide6.QtGui import QDragEnterEvent, QDropEvent
from PySide6.QtMultimedia import QAudioOutput, QMediaPlayer
from PySide6.QtWidgets import (
    QApplication,
    QCheckBox,
    QFileDialog,
    QFormLayout,
    QFrame,
    QHBoxLayout,
    QLabel,
    QMainWindow,
    QMessageBox,
    QPushButton,
    QSlider,
    QSplitter,
    QStatusBar,
    QStyle,
    QVBoxLayout,
    QWidget,
)

from .audio_loader import AudioData, AudioLoadError, is_supported_audio_file, load_audio_file
from .exporter import export_pitch_csv, export_subtitle_stats_csv
from .pitch_detector import PitchAnalysis, PitchDetectionError, detect_pitch
from .pitch_utils import format_note_with_cents, hz_array_to_midi, hz_to_note_info, midi_to_note_name
from .subtitle_loader import (
    SubtitleCue,
    SubtitleLoadError,
    SubtitleStats,
    compute_subtitle_stats,
    find_active_cue,
    parse_subtitle_file,
)


pg.setConfigOptions(antialias=True)


class NoteAxisItem(pg.AxisItem):
    def tickStrings(self, values, scale, spacing):  # noqa: N802 - pyqtgraph API
        labels: list[str] = []
        for value in values:
            if not math.isfinite(value):
                labels.append("")
                continue
            rounded = int(round(value))
            if abs(value - rounded) < 0.08:
                labels.append(midi_to_note_name(rounded))
            elif spacing >= 4:
                labels.append(midi_to_note_name(rounded))
            else:
                labels.append("")
        return labels


class AnalysisWorker(QObject):
    status = Signal(str)
    finished = Signal(object, object, object)

    def __init__(self, path: Path):
        super().__init__()
        self.path = Path(path)

    @Slot()
    def run(self) -> None:
        try:
            self.status.emit("Loading audio...")
            audio_data = load_audio_file(self.path)
            self.status.emit("Analyzing pitch...")
            pitch_analysis = detect_pitch(audio_data.samples, audio_data.sample_rate)
        except (AudioLoadError, PitchDetectionError) as exc:
            self.finished.emit(None, None, exc)
        except Exception as exc:  # noqa: BLE001 - keep the GUI alive on unexpected errors
            self.finished.emit(None, None, RuntimeError(f"Unexpected analysis error: {exc}"))
        else:
            self.finished.emit(audio_data, pitch_analysis, None)


class MainWindow(QMainWindow):
    def __init__(self) -> None:
        super().__init__()
        self.setWindowTitle("VoiceMemoPitchViewer")
        self.setAcceptDrops(True)

        self.audio_data: AudioData | None = None
        self.pitch_analysis: PitchAnalysis | None = None
        self.subtitle_cues: list[SubtitleCue] = []
        self.subtitle_stats: list[SubtitleStats] = []
        self.current_subtitle_index: int | None = None

        self.analysis_thread: QThread | None = None
        self.analysis_worker: AnalysisWorker | None = None
        self.scale_lines: list[pg.InfiniteLine] = []
        self.duration_ms = 0
        self.slider_is_pressed = False

        self.player = QMediaPlayer(self)
        self.audio_output = QAudioOutput(self)
        self.audio_output.setVolume(0.9)
        self.player.setAudioOutput(self.audio_output)

        self.position_timer = QTimer(self)
        self.position_timer.setInterval(50)
        self.position_timer.timeout.connect(self.refresh_position_from_player)

        self._build_ui()
        self._connect_signals()
        self._set_ready_state(False)

    def _build_ui(self) -> None:
        central = QWidget(self)
        root_layout = QVBoxLayout(central)
        root_layout.setContentsMargins(14, 12, 14, 10)
        root_layout.setSpacing(10)
        self.setCentralWidget(central)

        top_layout = QHBoxLayout()
        top_layout.setSpacing(8)

        self.open_audio_button = QPushButton("Open Audio")
        self.open_audio_button.setIcon(self.style().standardIcon(QStyle.StandardPixmap.SP_DialogOpenButton))
        self.open_audio_button.setToolTip("Open an m4a, wav, or mp3 file")

        self.open_subtitle_button = QPushButton("Open Subtitles")
        self.open_subtitle_button.setIcon(
            self.style().standardIcon(QStyle.StandardPixmap.SP_FileDialogDetailedView)
        )
        self.open_subtitle_button.setToolTip("Open an srt or vtt subtitle file")

        self.export_pitch_button = QPushButton("Export Pitch CSV")
        self.export_pitch_button.setIcon(self.style().standardIcon(QStyle.StandardPixmap.SP_DialogSaveButton))

        self.export_subtitle_button = QPushButton("Export Subtitle Stats")
        self.export_subtitle_button.setIcon(self.style().standardIcon(QStyle.StandardPixmap.SP_DialogSaveButton))

        self.file_label = QLabel("No audio loaded")
        self.file_label.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
        self.file_label.setMinimumWidth(260)

        self.audio_meta_label = QLabel("")
        self.audio_meta_label.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
        self.audio_meta_label.setStyleSheet("color: #666;")

        top_layout.addWidget(self.open_audio_button)
        top_layout.addWidget(self.open_subtitle_button)
        top_layout.addWidget(self.export_pitch_button)
        top_layout.addWidget(self.export_subtitle_button)
        top_layout.addSpacing(8)
        top_layout.addWidget(self.file_label, stretch=1)
        top_layout.addWidget(self.audio_meta_label)
        root_layout.addLayout(top_layout)

        splitter = QSplitter(Qt.Orientation.Horizontal)
        splitter.setChildrenCollapsible(False)

        self.plot_widget = pg.PlotWidget(axisItems={"left": NoteAxisItem(orientation="left")})
        self.plot_widget.setBackground("w")
        self.plot_item = self.plot_widget.getPlotItem()
        self.plot_item.setMenuEnabled(True)
        self.plot_item.showGrid(x=True, y=True, alpha=0.18)
        self.plot_item.setLabel("bottom", "Time", units="s")
        self.plot_item.setLabel("left", "Pitch", units="MIDI")
        self.plot_item.setLimits(xMin=0, yMin=24, yMax=96, minXRange=0.25, minYRange=4)
        self.plot_item.setXRange(0, 10, padding=0)
        self.plot_item.setYRange(36, 84, padding=0)

        self.pitch_curve = pg.PlotDataItem(
            [],
            [],
            pen=pg.mkPen("#1f77b4", width=2.2),
            connect="finite",
        )
        self.plot_item.addItem(self.pitch_curve)

        self.playhead = pg.InfiniteLine(
            pos=0.0,
            angle=90,
            movable=False,
            pen=pg.mkPen("#d62728", width=2),
        )
        self.plot_item.addItem(self.playhead)

        self.current_pitch_point = pg.ScatterPlotItem(
            [],
            [],
            size=11,
            pen=pg.mkPen("#111111", width=1.2),
            brush=pg.mkBrush("#ffbf00"),
        )
        self.plot_item.addItem(self.current_pitch_point)

        splitter.addWidget(self.plot_widget)
        splitter.addWidget(self._build_info_panel())
        splitter.setStretchFactor(0, 4)
        splitter.setStretchFactor(1, 1)
        root_layout.addWidget(splitter, stretch=1)

        controls = QHBoxLayout()
        controls.setSpacing(8)

        self.play_button = QPushButton("Play")
        self.play_button.setIcon(self.style().standardIcon(QStyle.StandardPixmap.SP_MediaPlay))
        self.play_button.setMinimumWidth(92)

        self.position_slider = QSlider(Qt.Orientation.Horizontal)
        self.position_slider.setRange(0, 0)
        self.position_slider.setSingleStep(100)
        self.position_slider.setPageStep(1000)

        self.time_label = QLabel("00:00.000 / 00:00.000")
        self.time_label.setMinimumWidth(170)
        self.time_label.setAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)

        self.follow_checkbox = QCheckBox("Follow")
        self.follow_checkbox.setToolTip("Keep the plot near the current playback position")

        controls.addWidget(self.play_button)
        controls.addWidget(self.position_slider, stretch=1)
        controls.addWidget(self.time_label)
        controls.addWidget(self.follow_checkbox)
        root_layout.addLayout(controls)

        self.status_bar = QStatusBar(self)
        self.setStatusBar(self.status_bar)
        self.status_bar.showMessage("Ready")

    def _build_info_panel(self) -> QWidget:
        panel = QFrame()
        panel.setFrameShape(QFrame.StyledPanel)
        panel.setMinimumWidth(300)
        panel.setMaximumWidth(380)

        layout = QVBoxLayout(panel)
        layout.setContentsMargins(14, 12, 14, 12)
        layout.setSpacing(10)

        title = QLabel("Current Frame")
        title.setStyleSheet("font-weight: 600; font-size: 15px;")
        layout.addWidget(title)

        form = QFormLayout()
        form.setLabelAlignment(Qt.AlignmentFlag.AlignRight)
        form.setFormAlignment(Qt.AlignmentFlag.AlignTop)
        form.setHorizontalSpacing(12)
        form.setVerticalSpacing(8)

        self.current_time_value = QLabel("--")
        self.current_hz_value = QLabel("--")
        self.current_note_value = QLabel("--")
        self.current_cents_value = QLabel("--")
        for value_label in (
            self.current_time_value,
            self.current_hz_value,
            self.current_note_value,
            self.current_cents_value,
        ):
            value_label.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)

        form.addRow("Time", self.current_time_value)
        form.addRow("Hz", self.current_hz_value)
        form.addRow("Note", self.current_note_value)
        form.addRow("Cents", self.current_cents_value)
        layout.addLayout(form)

        separator = QFrame()
        separator.setFrameShape(QFrame.HLine)
        separator.setFrameShadow(QFrame.Sunken)
        layout.addWidget(separator)

        subtitle_title = QLabel("Subtitle")
        subtitle_title.setStyleSheet("font-weight: 600; font-size: 15px;")
        layout.addWidget(subtitle_title)

        self.subtitle_text_value = QLabel("No subtitle loaded")
        self.subtitle_text_value.setWordWrap(True)
        self.subtitle_text_value.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
        self.subtitle_text_value.setMinimumHeight(80)
        self.subtitle_text_value.setAlignment(Qt.AlignmentFlag.AlignTop | Qt.AlignmentFlag.AlignLeft)
        layout.addWidget(self.subtitle_text_value)

        self.subtitle_pitch_value = QLabel("--")
        self.subtitle_pitch_value.setWordWrap(True)
        self.subtitle_pitch_value.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
        layout.addWidget(self.subtitle_pitch_value)

        layout.addStretch(1)
        return panel

    def _connect_signals(self) -> None:
        self.open_audio_button.clicked.connect(self.open_audio_dialog)
        self.open_subtitle_button.clicked.connect(self.open_subtitle_dialog)
        self.export_pitch_button.clicked.connect(self.export_pitch_dialog)
        self.export_subtitle_button.clicked.connect(self.export_subtitle_dialog)
        self.play_button.clicked.connect(self.toggle_playback)

        self.position_slider.sliderPressed.connect(self.on_slider_pressed)
        self.position_slider.sliderMoved.connect(self.on_slider_moved)
        self.position_slider.sliderReleased.connect(self.on_slider_released)

        self.player.positionChanged.connect(self.on_player_position_changed)
        self.player.durationChanged.connect(self.on_player_duration_changed)
        self.player.playbackStateChanged.connect(self.on_playback_state_changed)
        self.player.errorOccurred.connect(self.on_player_error)

    def dragEnterEvent(self, event: QDragEnterEvent) -> None:  # noqa: N802 - Qt API
        if self._event_has_supported_audio(event):
            event.acceptProposedAction()
        else:
            event.ignore()

    def dropEvent(self, event: QDropEvent) -> None:  # noqa: N802 - Qt API
        for url in event.mimeData().urls():
            if not url.isLocalFile():
                continue
            path = Path(url.toLocalFile())
            if is_supported_audio_file(path):
                self.open_audio_file(path)
                event.acceptProposedAction()
                return
        event.ignore()

    def _event_has_supported_audio(self, event: QDragEnterEvent | QDropEvent) -> bool:
        if not event.mimeData().hasUrls():
            return False
        return any(
            url.isLocalFile() and is_supported_audio_file(Path(url.toLocalFile()))
            for url in event.mimeData().urls()
        )

    @Slot()
    def open_audio_dialog(self) -> None:
        path, _ = QFileDialog.getOpenFileName(
            self,
            "Open Audio",
            str(Path.home()),
            "Audio Files (*.m4a *.wav *.mp3)",
        )
        if path:
            self.open_audio_file(Path(path))

    def open_audio_file(self, path: Path) -> None:
        if self.analysis_thread is not None:
            QMessageBox.information(self, "Analysis in progress", "Please wait for the current analysis to finish.")
            return

        self._clear_current_audio()
        self._set_busy(True)
        self.file_label.setText(Path(path).name)
        self.audio_meta_label.setText("")
        self.status_bar.showMessage("Analyzing...")

        self.analysis_thread = QThread(self)
        self.analysis_worker = AnalysisWorker(Path(path))
        self.analysis_worker.moveToThread(self.analysis_thread)

        self.analysis_thread.started.connect(self.analysis_worker.run)
        self.analysis_worker.status.connect(self.status_bar.showMessage)
        self.analysis_worker.finished.connect(self.on_analysis_finished)
        self.analysis_worker.finished.connect(self.analysis_thread.quit)
        self.analysis_worker.finished.connect(self.analysis_worker.deleteLater)
        self.analysis_thread.finished.connect(self._analysis_thread_finished)
        self.analysis_thread.finished.connect(self.analysis_thread.deleteLater)
        self.analysis_thread.start()

    @Slot(object, object, object)
    def on_analysis_finished(self, audio_data: AudioData | None, pitch_analysis: PitchAnalysis | None, error) -> None:
        if error is not None:
            self._set_busy(False)
            self._set_ready_state(False)
            self.file_label.setText("No audio loaded")
            self.audio_meta_label.setText("")
            self.status_bar.showMessage("Ready")
            self._show_error("Could not analyze audio", str(error))
            return

        if audio_data is None or pitch_analysis is None:
            self._set_busy(False)
            self._set_ready_state(False)
            self.file_label.setText("No audio loaded")
            self.audio_meta_label.setText("")
            self.status_bar.showMessage("Ready")
            self._show_error("Could not analyze audio", "Analysis returned no usable data.")
            return

        self.audio_data = audio_data
        self.pitch_analysis = pitch_analysis
        self.duration_ms = max(1, int(round(audio_data.duration * 1000.0)))

        self.player.stop()
        self.player.setSource(QUrl.fromLocalFile(str(audio_data.path)))
        self.position_slider.setRange(0, self.duration_ms)
        self.position_slider.setValue(0)

        self.file_label.setText(audio_data.file_name)
        self.audio_meta_label.setText(
            f"{format_duration(audio_data.duration)} | {audio_data.sample_rate:,} Hz"
        )

        self._plot_pitch_analysis(pitch_analysis, audio_data.duration)
        self._recompute_subtitle_stats()
        self._set_busy(False)
        self._set_ready_state(True)
        self._update_position_ui(0)
        self.status_bar.showMessage("Analysis complete")

    @Slot()
    def _analysis_thread_finished(self) -> None:
        self.analysis_thread = None
        self.analysis_worker = None

    def _clear_current_audio(self) -> None:
        self.player.stop()
        self.player.setSource(QUrl())
        self.position_timer.stop()
        self.audio_data = None
        self.pitch_analysis = None
        self.subtitle_cues = []
        self.subtitle_stats = []
        self.current_subtitle_index = None
        self.duration_ms = 0
        self.position_slider.setRange(0, 0)
        self.position_slider.setValue(0)
        self.time_label.setText("00:00.000 / 00:00.000")
        self.audio_meta_label.setText("")
        self.pitch_curve.setData([], [])
        self.current_pitch_point.setData([], [])
        self.playhead.setValue(0.0)
        self._clear_scale_lines()
        self._reset_info_panel()

    @Slot()
    def open_subtitle_dialog(self) -> None:
        path, _ = QFileDialog.getOpenFileName(
            self,
            "Open Subtitles",
            str(Path.home()),
            "Subtitle Files (*.srt *.vtt)",
        )
        if not path:
            return

        try:
            self.subtitle_cues = parse_subtitle_file(path)
        except SubtitleLoadError as exc:
            self._show_error("Could not load subtitles", str(exc))
            return

        self._recompute_subtitle_stats()
        self.current_subtitle_index = None
        self._update_subtitle_ui(self.player.position() / 1000.0)
        self.status_bar.showMessage(f"Loaded {len(self.subtitle_cues)} subtitle cues")

    def _recompute_subtitle_stats(self) -> None:
        if self.subtitle_cues and self.pitch_analysis is not None:
            self.subtitle_stats = compute_subtitle_stats(self.subtitle_cues, self.pitch_analysis)
        else:
            self.subtitle_stats = []
        self.export_subtitle_button.setEnabled(bool(self.subtitle_stats))
        if not self.subtitle_cues:
            self.subtitle_text_value.setText("No subtitle loaded")
            self.subtitle_pitch_value.setText("--")

    @Slot()
    def export_pitch_dialog(self) -> None:
        if self.pitch_analysis is None or self.audio_data is None:
            QMessageBox.information(self, "No pitch data", "Load and analyze an audio file first.")
            return

        default_path = self.audio_data.path.with_name(f"{self.audio_data.path.stem}_pitch.csv")
        path, _ = QFileDialog.getSaveFileName(
            self,
            "Export Pitch CSV",
            str(default_path),
            "CSV Files (*.csv)",
        )
        if not path:
            return

        try:
            output_path = export_pitch_csv(path, self.pitch_analysis)
        except OSError as exc:
            self._show_error("Could not export CSV", str(exc))
            return
        self.status_bar.showMessage(f"Exported pitch CSV: {output_path}")
        QMessageBox.information(self, "Export complete", f"Pitch CSV exported to:\n{output_path}")

    @Slot()
    def export_subtitle_dialog(self) -> None:
        if not self.subtitle_stats or self.audio_data is None:
            QMessageBox.information(
                self,
                "No subtitle statistics",
                "Load audio, analyze pitch, and import subtitles first.",
            )
            return

        default_path = self.audio_data.path.with_name(f"{self.audio_data.path.stem}_subtitle_pitch_stats.csv")
        path, _ = QFileDialog.getSaveFileName(
            self,
            "Export Subtitle Stats",
            str(default_path),
            "CSV Files (*.csv)",
        )
        if not path:
            return

        try:
            output_path = export_subtitle_stats_csv(path, self.subtitle_stats)
        except OSError as exc:
            self._show_error("Could not export subtitle CSV", str(exc))
            return
        self.status_bar.showMessage(f"Exported subtitle stats: {output_path}")
        QMessageBox.information(self, "Export complete", f"Subtitle statistics exported to:\n{output_path}")

    @Slot()
    def toggle_playback(self) -> None:
        if self.audio_data is None:
            return

        if self.player.playbackState() == QMediaPlayer.PlaybackState.PlayingState:
            self.player.pause()
        else:
            self.player.play()

    @Slot(int)
    def on_player_position_changed(self, position_ms: int) -> None:
        if not self.slider_is_pressed:
            self._update_position_ui(position_ms)

    @Slot(int)
    def on_player_duration_changed(self, duration_ms: int) -> None:
        if duration_ms > 0:
            self.duration_ms = duration_ms
            self.position_slider.setRange(0, duration_ms)
            self._update_position_ui(self.player.position())

    @Slot(object)
    def on_playback_state_changed(self, state) -> None:
        if state == QMediaPlayer.PlaybackState.PlayingState:
            self.play_button.setText("Pause")
            self.play_button.setIcon(self.style().standardIcon(QStyle.StandardPixmap.SP_MediaPause))
            self.position_timer.start()
        else:
            self.play_button.setText("Play")
            self.play_button.setIcon(self.style().standardIcon(QStyle.StandardPixmap.SP_MediaPlay))
            self.position_timer.stop()
            self.refresh_position_from_player()

    @Slot()
    def refresh_position_from_player(self) -> None:
        if not self.slider_is_pressed and self.audio_data is not None:
            self._update_position_ui(self.player.position())

    @Slot()
    def on_slider_pressed(self) -> None:
        self.slider_is_pressed = True

    @Slot(int)
    def on_slider_moved(self, value: int) -> None:
        self._update_position_ui(value, update_slider=False)

    @Slot()
    def on_slider_released(self) -> None:
        self.slider_is_pressed = False
        position = self.position_slider.value()
        self.player.setPosition(position)
        self._update_position_ui(position)

    @Slot(object, str)
    def on_player_error(self, error, error_string: str = "") -> None:
        if error == QMediaPlayer.Error.NoError:
            return
        message = error_string or "QtMultimedia could not play this file."
        self.status_bar.showMessage("Playback error")
        self._show_error("Playback error", message)

    def _update_position_ui(self, position_ms: int, *, update_slider: bool = True) -> None:
        if self.audio_data is None:
            return

        duration_ms = max(self.duration_ms, int(round(self.audio_data.duration * 1000.0)))
        position_ms = max(0, min(int(position_ms), duration_ms))
        time_sec = position_ms / 1000.0

        if update_slider:
            self.position_slider.setValue(position_ms)

        self.playhead.setValue(time_sec)
        self.time_label.setText(f"{format_duration(time_sec)} / {format_duration(duration_ms / 1000.0)}")
        self.current_time_value.setText(format_duration(time_sec))
        self._update_current_pitch_ui(time_sec)
        self._update_subtitle_ui(time_sec)
        self._follow_playhead_if_needed(time_sec)

    def _update_current_pitch_ui(self, time_sec: float) -> None:
        if self.pitch_analysis is None or self.pitch_analysis.times.size == 0:
            self.current_hz_value.setText("--")
            self.current_note_value.setText("--")
            self.current_cents_value.setText("--")
            self.current_pitch_point.setData([], [])
            return

        index = nearest_index(self.pitch_analysis.times, time_sec)
        f0_hz = float(self.pitch_analysis.f0_hz[index])
        info = hz_to_note_info(f0_hz)
        if info is None:
            self.current_hz_value.setText("Unvoiced / No pitch")
            self.current_note_value.setText("--")
            self.current_cents_value.setText("--")
            self.current_pitch_point.setData([], [])
            return

        self.current_hz_value.setText(f"{f0_hz:.1f} Hz")
        self.current_note_value.setText(info.note)
        self.current_cents_value.setText(f"{info.cents:+.0f} cents")
        self.current_pitch_point.setData([time_sec], [info.midi])

    def _update_subtitle_ui(self, time_sec: float) -> None:
        if not self.subtitle_cues:
            self.subtitle_text_value.setText("No subtitle loaded")
            self.subtitle_pitch_value.setText("--")
            self.current_subtitle_index = None
            return

        index = find_active_cue(self.subtitle_cues, time_sec)
        if index is None:
            self.subtitle_text_value.setText("No subtitle at current time")
            self.subtitle_pitch_value.setText("--")
            self.current_subtitle_index = None
            return

        if index == self.current_subtitle_index:
            return

        self.current_subtitle_index = index
        cue = self.subtitle_cues[index]
        self.subtitle_text_value.setText(cue.text)

        if index < len(self.subtitle_stats):
            stats = self.subtitle_stats[index]
            if stats.mean_f0_hz is None:
                self.subtitle_pitch_value.setText("Mean: Unvoiced / No pitch")
            else:
                self.subtitle_pitch_value.setText(
                    "Mean: "
                    f"{stats.mean_f0_hz:.1f} Hz ({stats.mean_note})\n"
                    f"Median: {stats.median_f0_hz:.1f} Hz\n"
                    f"Range: {stats.min_f0_hz:.1f}-{stats.max_f0_hz:.1f} Hz\n"
                    f"Voiced: {stats.voiced_ratio:.0%}"
                )
        else:
            self.subtitle_pitch_value.setText("Pitch stats available after audio analysis")

    def _plot_pitch_analysis(self, pitch_analysis: PitchAnalysis, duration: float) -> None:
        times = np.asarray(pitch_analysis.times, dtype=float)
        midi = hz_array_to_midi(pitch_analysis.f0_hz)

        self.pitch_curve.setData(times, midi, connect="finite")

        valid = midi[np.isfinite(midi)]
        if valid.size:
            y_min = max(24, math.floor(float(np.nanmin(valid))) - 2)
            y_max = min(96, math.ceil(float(np.nanmax(valid))) + 2)
            if y_max <= y_min:
                y_min, y_max = y_min - 2, y_max + 2
        else:
            y_min, y_max = 36, 84

        x_max = max(float(duration), float(times[-1]) if times.size else 10.0, 1.0)
        self.plot_item.setLimits(xMin=0, xMax=max(x_max, 1.0), yMin=24, yMax=96, minXRange=0.25, minYRange=4)
        self.plot_item.setXRange(0, x_max, padding=0.02)
        self.plot_item.setYRange(y_min, y_max, padding=0.05)
        self._draw_scale_lines(y_min, y_max)

    def _draw_scale_lines(self, y_min: float, y_max: float) -> None:
        self._clear_scale_lines()
        natural_pitch_classes = {0, 2, 4, 5, 7, 9, 11}
        pen = pg.mkPen((120, 120, 120, 55), width=1)
        for midi in range(int(math.floor(y_min)), int(math.ceil(y_max)) + 1):
            if midi % 12 not in natural_pitch_classes:
                continue
            line = pg.InfiniteLine(pos=midi, angle=0, movable=False, pen=pen)
            line.setZValue(-10)
            self.plot_item.addItem(line)
            self.scale_lines.append(line)

    def _clear_scale_lines(self) -> None:
        for line in self.scale_lines:
            self.plot_item.removeItem(line)
        self.scale_lines.clear()

    def _follow_playhead_if_needed(self, time_sec: float) -> None:
        if (
            not self.follow_checkbox.isChecked()
            or self.player.playbackState() != QMediaPlayer.PlaybackState.PlayingState
        ):
            return

        x_range = self.plot_item.viewRange()[0]
        left, right = x_range
        width = max(right - left, 5.0)
        if left + width * 0.2 <= time_sec <= right - width * 0.2:
            return

        duration = self.audio_data.duration if self.audio_data is not None else right
        new_left = max(0.0, time_sec - width * 0.35)
        new_right = min(max(duration, width), new_left + width)
        new_left = max(0.0, new_right - width)
        self.plot_item.setXRange(new_left, new_right, padding=0)

    def _set_busy(self, busy: bool) -> None:
        self.open_audio_button.setEnabled(not busy)
        self.open_subtitle_button.setEnabled(not busy)
        self.play_button.setEnabled(False if busy else self.audio_data is not None)
        self.position_slider.setEnabled(False if busy else self.audio_data is not None)
        self.export_pitch_button.setEnabled(False if busy else self.pitch_analysis is not None)
        self.export_subtitle_button.setEnabled(False if busy else bool(self.subtitle_stats))
        QApplication.setOverrideCursor(Qt.CursorShape.WaitCursor) if busy else QApplication.restoreOverrideCursor()

    def _set_ready_state(self, has_audio: bool) -> None:
        self.play_button.setEnabled(has_audio)
        self.position_slider.setEnabled(has_audio)
        self.export_pitch_button.setEnabled(has_audio and self.pitch_analysis is not None)
        self.export_subtitle_button.setEnabled(has_audio and bool(self.subtitle_stats))

    def _reset_info_panel(self) -> None:
        self.current_time_value.setText("--")
        self.current_hz_value.setText("--")
        self.current_note_value.setText("--")
        self.current_cents_value.setText("--")
        self.subtitle_text_value.setText("No subtitle loaded")
        self.subtitle_pitch_value.setText("--")

    def _show_error(self, title: str, message: str) -> None:
        QMessageBox.critical(self, title, message)


def nearest_index(values: np.ndarray, target: float) -> int:
    if values.size == 0:
        return 0
    index = int(np.searchsorted(values, target, side="left"))
    if index <= 0:
        return 0
    if index >= values.size:
        return values.size - 1
    before = index - 1
    if abs(values[before] - target) <= abs(values[index] - target):
        return before
    return index


def format_duration(seconds: float) -> str:
    seconds = max(0.0, float(seconds))
    minutes = int(seconds // 60)
    remaining = seconds - minutes * 60
    return f"{minutes:02d}:{remaining:06.3f}"
