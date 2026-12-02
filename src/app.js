import {
  createDemoFile,
  decodeAudioFile,
  isSupportedAudioFile,
  validateAudioFile,
  AudioDecodeError,
} from "./audio.js";
import { PitchChart, OverviewChart } from "./chart.js";
import { buildPitchCsv, buildSubtitleStatsCsv, downloadText } from "./csv.js";
import {
  clamp,
  formatCents,
  formatClock,
  formatDuration,
  formatFrequency,
  hzToNoteInfo,
} from "./notes.js";
import {
  computeSubtitleStats,
  findActiveCue,
  isSubtitleFile,
  parseSubtitles,
  SubtitleError,
} from "./subtitles.js";

const $ = (selector) => document.querySelector(selector);
const MAX_SUBTITLE_BYTES = 10 * 1024 * 1024;
const dom = {
  audio: $("#audio"),
  audioInput: $("#audioInput"),
  subtitleInput: $("#subtitleInput"),
  openAudioButton: $("#openAudioButton"),
  emptyOpenButton: $("#emptyOpenButton"),
  demoButton: $("#demoButton"),
  openSubtitleButton: $("#openSubtitleButton"),
  subtitleCardButton: $("#subtitleCardButton"),
  exportPitchButton: $("#exportPitchButton"),
  exportSubtitleButton: $("#exportSubtitleButton"),
  fileName: $("#fileName"),
  fileSubtitle: $("#fileSubtitle"),
  fileStatusOrb: $("#fileStatusOrb"),
  chartFrame: $("#chartFrame"),
  emptyState: $("#emptyState"),
  dropOverlay: $("#dropOverlay"),
  pitchChart: $("#pitchChart"),
  overviewChart: $("#overviewChart"),
  chartTooltip: $("#chartTooltip"),
  chartRangeLabel: $("#chartRangeLabel"),
  zoomInButton: $("#zoomInButton"),
  zoomOutButton: $("#zoomOutButton"),
  fitButton: $("#fitButton"),
  analysisStatus: $("#analysisStatus"),
  analysisProgress: $("#analysisProgress"),
  analysisProgressBar: $("#analysisProgressBar"),
  currentNote: $("#currentNote"),
  currentHz: $("#currentHz"),
  currentCents: $("#currentCents"),
  voicingBadge: $("#voicingBadge"),
  confidenceLabel: $("#confidenceLabel"),
  tuningMarker: $("#tuningMarker"),
  subtitleText: $("#subtitleText"),
  subtitleStats: $("#subtitleStats"),
  detailDuration: $("#detailDuration"),
  detailSampleRate: $("#detailSampleRate"),
  detailPitchRange: $("#detailPitchRange"),
  detailFrameRate: $("#detailFrameRate"),
  playButton: $("#playButton"),
  currentTime: $("#currentTime"),
  durationTime: $("#durationTime"),
  seekBar: $("#seekBar"),
  followToggle: $("#followToggle"),
  helpButton: $("#helpButton"),
  helpDialog: $("#helpDialog"),
  closeHelpButton: $("#closeHelpButton"),
  closeHelpFooter: $("#closeHelpFooter"),
  toastRegion: $("#toastRegion"),
};

const state = {
  file: null,
  audioUrl: null,
  pitch: null,
  waveform: null,
  sampleRate: null,
  duration: 0,
  mediaDuration: 0,
  playbackOffset: 0,
  playbackOffsetSuggestion: 0,
  cues: [],
  stats: [],
  activeCue: -1,
  worker: null,
  loading: false,
  loadId: 0,
  analysisStartedAt: 0,
  playbackFrame: 0,
  seeking: false,
  isDemo: false,
};

const DEMO_CUES = [
  { start: 0.25, end: 1.1, text: "A3 · 220 赫兹" },
  { start: 1.3, end: 2.15, text: "C4 · 261.6 赫兹" },
  { start: 2.35, end: 3.25, text: "E4 · 329.6 赫兹" },
  { start: 3.5, end: 4.5, text: "D4 · 293.7 赫兹" },
  { start: 4.8, end: 5.65, text: "B3 · 246.9 赫兹" },
  { start: 5.85, end: 6.8, text: "G3 · 196.0 赫兹" },
  { start: 7.05, end: 8.45, text: "C4 · 261.6 赫兹" },
];

const chart = new PitchChart(dom.pitchChart, {
  tooltip: dom.chartTooltip,
  onSeek: seekTo,
  onViewportChange: (viewport) => overview.setViewport(viewport),
});

const overview = new OverviewChart(dom.overviewChart, {
  onSeek: seekTo,
});

chart.setFollow(dom.followToggle.checked);
bindEvents();
updateNoteDisplay(null);
updateSubtitleDisplay();

function bindEvents() {
  dom.openAudioButton.addEventListener("click", openAudioPicker);
  dom.emptyOpenButton.addEventListener("click", openAudioPicker);
  dom.audioInput.addEventListener("change", () => {
    const [file] = dom.audioInput.files;
    if (file) loadAudio(file);
    dom.audioInput.value = "";
  });

  dom.openSubtitleButton.addEventListener("click", openSubtitlePicker);
  dom.subtitleCardButton.addEventListener("click", openSubtitlePicker);
  dom.subtitleInput.addEventListener("change", () => {
    const [file] = dom.subtitleInput.files;
    if (file) loadSubtitles(file);
    dom.subtitleInput.value = "";
  });

  dom.demoButton.addEventListener("click", () => {
    loadAudio(createDemoFile(), { demo: true });
  });

  dom.exportPitchButton.addEventListener("click", exportPitchCsv);
  dom.exportSubtitleButton.addEventListener("click", exportSubtitleCsv);
  dom.playButton.addEventListener("click", togglePlayback);
  dom.zoomInButton.addEventListener("click", () => chart.zoom(0.62));
  dom.zoomOutButton.addEventListener("click", () => chart.zoom(1.6));
  dom.fitButton.addEventListener("click", () => chart.fit());

  dom.followToggle.addEventListener("change", () => {
    chart.setFollow(dom.followToggle.checked);
    if (dom.followToggle.checked) {
      chart.setPlayhead(getPlaybackTime(), true);
    }
  });

  dom.seekBar.addEventListener("pointerdown", () => {
    state.seeking = true;
  });
  dom.seekBar.addEventListener("input", () => {
    seekTo(Number(dom.seekBar.value) / 1000);
  });
  dom.seekBar.addEventListener("change", () => {
    state.seeking = false;
  });
  dom.seekBar.addEventListener("pointerup", () => {
    state.seeking = false;
  });

  dom.audio.addEventListener("loadedmetadata", () => {
    if (Number.isFinite(dom.audio.duration)) {
      state.mediaDuration = dom.audio.duration;
    }
    syncPlaybackTiming();
    setupPlaybackRange();
    updateTimeDisplay(getPlaybackTime());
  });
  dom.audio.addEventListener("play", () => {
    dom.playButton.classList.add("is-playing");
    dom.playButton.setAttribute("aria-label", "暂停");
    startPlaybackLoop();
  });
  dom.audio.addEventListener("pause", () => {
    dom.playButton.classList.remove("is-playing");
    dom.playButton.setAttribute("aria-label", "播放");
    cancelAnimationFrame(state.playbackFrame);
    updateTimeDisplay(getPlaybackTime());
  });
  dom.audio.addEventListener("ended", () => {
    dom.playButton.classList.remove("is-playing");
    dom.playButton.setAttribute("aria-label", "播放");
    updateTimeDisplay(state.duration);
  });
  dom.audio.addEventListener("timeupdate", () => {
    if (dom.audio.paused) updateTimeDisplay(getPlaybackTime());
  });
  dom.audio.addEventListener("error", () => {
    if (!state.audioUrl) return;
    showToast("播放失败", "浏览器无法播放这段音频，但分析结果仍然可以查看。", true);
  });

  dom.helpButton.addEventListener("click", () => dom.helpDialog.showModal());
  dom.closeHelpButton.addEventListener("click", () => dom.helpDialog.close());
  dom.closeHelpFooter.addEventListener("click", () => dom.helpDialog.close());
  dom.helpDialog.addEventListener("click", (event) => {
    if (event.target === dom.helpDialog) dom.helpDialog.close();
  });

  document.addEventListener("keydown", handleKeyboard);
  document.addEventListener("dragenter", () => {
    dragDepth += 1;
  });
  document.addEventListener("dragover", handleDragOver);
  document.addEventListener("dragleave", handleDragLeave);
  document.addEventListener("drop", handleDrop);
  window.addEventListener("beforeunload", cleanup);
}

function openAudioPicker() {
  dom.audioInput.click();
}

function openSubtitlePicker() {
  dom.subtitleInput.click();
}

async function loadAudio(file, { demo = false } = {}) {
  try {
    validateAudioFile(file);
  } catch (error) {
    showError(error);
    return;
  }

  const loadId = ++state.loadId;
  stopWorker();
  pauseAndResetAudio();
  state.file = file;
  state.isDemo = demo;
  state.loading = true;
  state.pitch = null;
  state.waveform = null;
  state.stats = [];
  state.activeCue = -1;
  state.cues = demo ? DEMO_CUES : [];
  state.analysisStartedAt = 0;

  chart.clear();
  overview.clear();
  chart.setSubtitles(state.cues);
  overview.setData({ cues: state.cues });
  setChartControlsEnabled(false);
  dom.chartFrame.classList.remove("has-audio");
  dom.fileName.textContent = file.name;
  dom.fileSubtitle.textContent = "正在解码音频…";
  dom.fileStatusOrb.className = "status-orb is-busy";
  dom.analysisStatus.textContent = "解码音频 · 准备本地分析";
  setProgress(0.02);
  setControlsBusy(true);
  updateExportState();
  document.title = `${file.name} — VoiceMemo Pitch Viewer`;

  state.audioUrl = URL.createObjectURL(file);
  dom.audio.src = state.audioUrl;
  dom.audio.load();

  try {
    const decoded = await decodeAudioFile(file);
    if (loadId !== state.loadId) return;

    state.duration = decoded.duration;
    state.mediaDuration = decoded.mediaDuration;
    state.playbackOffsetSuggestion = decoded.playbackOffset;
    state.sampleRate = decoded.sampleRate;
    state.waveform = decoded.waveform;
    syncPlaybackTiming();
    setupPlaybackRange();
    overview.setData({ waveform: state.waveform, cues: state.cues });
    dom.detailDuration.textContent = formatDuration(decoded.duration);
    dom.detailSampleRate.textContent = `${decoded.sampleRate.toLocaleString()} Hz`;
    dom.detailPitchRange.textContent = "C2–C6 · 65–1,100 Hz";
    dom.fileSubtitle.textContent = `${formatDuration(decoded.duration)} · ${decoded.sampleRate.toLocaleString()} Hz 分析 · 处理中`;
    dom.analysisStatus.textContent = "分析音高 · 0%";
    setProgress(0.05);

    startPitchWorker(decoded, loadId);
  } catch (error) {
    if (loadId !== state.loadId) return;
    state.loading = false;
    dom.fileStatusOrb.className = "status-orb";
    dom.fileSubtitle.textContent = "无法读取这段音频";
    dom.analysisStatus.textContent = "解码失败";
    setProgress(0);
    setControlsBusy(false);
    dom.audio.removeAttribute("src");
    dom.audio.load();
    URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = null;
    showError(error);
  }
}

function startPitchWorker(decoded, loadId) {
  state.analysisStartedAt = performance.now();
  const worker = new Worker(new URL("./pitch-worker.js", import.meta.url), {
    type: "module",
  });
  state.worker = worker;

  worker.addEventListener("message", (event) => {
    if (loadId !== state.loadId) return;
    const { type } = event.data;

    if (type === "progress") {
      const progress = event.data.progress;
      dom.analysisStatus.textContent = `分析音高 · ${Math.round(progress * 100)}%`;
      setProgress(0.05 + progress * 0.95);
      return;
    }

    if (type === "complete") {
      const elapsed = (performance.now() - state.analysisStartedAt) / 1000;
      state.pitch = event.data.result;
      state.loading = false;
      state.waveform = state.waveform || null;
      dom.chartFrame.classList.add("has-audio");
      dom.fileStatusOrb.className = "status-orb is-ready";
      dom.fileSubtitle.textContent = `${formatDuration(state.duration)} · ${state.sampleRate.toLocaleString()} Hz 分析 · 本地处理`;
      dom.analysisStatus.textContent = `分析完成 · ${elapsed < 10 ? elapsed.toFixed(1) : Math.round(elapsed)} 秒`;
      dom.detailFrameRate.textContent = `${Math.round(1 / state.pitch.hopSec)} fps`;
      dom.chartRangeLabel.textContent = getDetectedRangeLabel(state.pitch);
      setProgress(1);
      chart.setPitch(state.pitch);
      setChartControlsEnabled(true);
      chart.setSubtitles(state.cues);
      overview.setData({
        waveform: state.waveform,
        pitch: state.pitch,
        cues: state.cues,
      });
      recomputeSubtitleStats();
      updateExportState();
      setControlsBusy(false);
      if (state.isDemo) {
        seekTo(0.55);
      } else {
        updateTimeDisplay(getPlaybackTime());
      }
      stopWorker();
      return;
    }

    if (type === "error") {
      state.loading = false;
      dom.fileStatusOrb.className = "status-orb";
      dom.analysisStatus.textContent = "音高分析失败";
      dom.fileSubtitle.textContent = "音频可播放，但没有音高结果";
      setProgress(0);
      setChartControlsEnabled(false);
      setControlsBusy(false);
      showToast("音高分析失败", event.data.message, true);
      stopWorker();
      return;
    }

    if (type === "cancelled") {
      stopWorker();
    }
  });

  worker.addEventListener("error", (event) => {
    if (loadId !== state.loadId) return;
    state.loading = false;
    dom.analysisStatus.textContent = "分析进程异常";
    dom.fileStatusOrb.className = "status-orb";
    setControlsBusy(false);
    showToast("分析进程异常", event.message || "无法启动本地分析线程。", true);
    stopWorker();
  });

  const samples = decoded.samples;
  worker.postMessage(
    {
      type: "analyze",
      payload: {
        samples,
        options: { sampleRate: decoded.sampleRate },
      },
    },
    [samples.buffer],
  );
}

function stopWorker() {
  if (!state.worker) return;
  try {
    state.worker.postMessage({ type: "cancel" });
  } catch {
    // The worker may already have exited.
  }
  state.worker.terminate();
  state.worker = null;
}

async function loadSubtitles(file) {
  if (!isSubtitleFile(file)) {
    showToast("格式不支持", "请选择 .srt 或 .vtt 字幕文件。", true);
    return;
  }
  if (file.size > MAX_SUBTITLE_BYTES) {
    showToast("字幕文件过大", "请将字幕文件控制在 10 MB 以内。", true);
    return;
  }

  try {
    const text = await readTextFile(file);
    const cues = parseSubtitles(text, file.name);
    state.cues = cues;
    state.activeCue = -1;
    state.stats = [];
    chart.setSubtitles(cues);
    overview.setData({ cues });
    recomputeSubtitleStats();
    updateSubtitleDisplay();
    dom.subtitleText.classList.remove("is-empty");
    if (!state.pitch) {
      dom.subtitleStats.textContent = "已载入字幕。完成音高分析后会自动计算区间统计。";
    }
    updateExportState();
    showToast("字幕已载入", `${cues.length} 条字幕已与时间轴同步。`);
  } catch (error) {
    showError(error, "无法读取字幕");
  }
}

async function readTextFile(file) {
  const bytes = await file.arrayBuffer();
  for (const encoding of ["utf-8", "gb18030", "windows-1252"]) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      // Try the next common subtitle encoding.
    }
  }
  return new TextDecoder("utf-8").decode(bytes);
}

function recomputeSubtitleStats() {
  if (state.cues.length && state.pitch) {
    state.stats = computeSubtitleStats(state.cues, state.pitch);
    dom.subtitleStats.textContent = `已汇总 ${state.stats.length} 条字幕区间。`;
  } else {
    state.stats = [];
  }
  updateExportState();
  updateSubtitleDisplay(getPlaybackTime());
}

function getPlaybackTime() {
  const mediaTime = Number.isFinite(dom.audio.currentTime)
    ? dom.audio.currentTime
    : 0;
  return clamp(mediaTime - state.playbackOffset, 0, state.duration || 0);
}

function syncPlaybackTiming() {
  const mediaDuration = Number.isFinite(dom.audio.duration)
    ? dom.audio.duration
    : state.mediaDuration;
  const priming = state.playbackOffsetSuggestion;
  const durationDifference = mediaDuration - state.duration;

  state.mediaDuration = mediaDuration || 0;
  state.playbackOffset =
    priming > 0 &&
    durationDifference > 0.001 &&
    durationDifference <= priming + 0.02
      ? Math.min(priming, durationDifference)
      : 0;
}

function updateTimeDisplay(time) {
  const duration = state.duration || Number(dom.audio.duration) || 0;
  const safeTime = clamp(time || 0, 0, duration || 0);
  dom.currentTime.textContent = formatDuration(safeTime);
  dom.durationTime.textContent = formatDuration(duration);

  if (!state.seeking && duration > 0) {
    dom.seekBar.value = String(Math.round(safeTime * 1000));
  }
  setRangeProgress(duration > 0 ? safeTime / duration : 0);

  chart.setPlayhead(safeTime, dom.followToggle.checked);
  overview.setPlayhead(safeTime);
  updateCurrentPitch(safeTime);
  updateSubtitleDisplay(safeTime);
}

function updateCurrentPitch(time) {
  if (!state.pitch) {
    updateNoteDisplay(null);
    return;
  }

  const frame = clamp(
    Math.round(time / state.pitch.hopSec),
    0,
    state.pitch.frameCount - 1,
  );
  const hz = state.pitch.f0[frame];
  const confidence = state.pitch.confidence[frame] || 0;
  const info = hzToNoteInfo(hz);

  if (!info) {
    updateNoteDisplay(null, confidence);
    return;
  }
  updateNoteDisplay({ ...info, hz, confidence });
}

function updateNoteDisplay(info, confidence = 0) {
  if (!info) {
    dom.currentNote.textContent = "—";
    dom.currentHz.textContent = "—";
    dom.currentCents.textContent = "—";
    dom.voicingBadge.textContent = "UNVOICED";
    dom.voicingBadge.classList.remove("is-voiced");
    dom.confidenceLabel.textContent = confidence > 0 ? `稳定度 ${Math.round(confidence * 100)}%` : "静音";
    dom.tuningMarker.style.left = "50%";
    dom.tuningMarker.classList.remove("is-tuned");
    return;
  }

  dom.currentNote.textContent = info.note;
  dom.currentHz.textContent = formatFrequency(info.hz);
  dom.currentCents.textContent = formatCents(info.cents);
  dom.voicingBadge.textContent = "VOICED";
  dom.voicingBadge.classList.add("is-voiced");
  dom.confidenceLabel.textContent = `稳定度 ${Math.round(info.confidence * 100)}%`;
  dom.tuningMarker.style.left = `${clamp(50 + info.cents, 0, 100)}%`;
  dom.tuningMarker.classList.toggle("is-tuned", Math.abs(info.cents) <= 5);
}

function updateSubtitleDisplay(time = 0) {
  if (!state.cues.length) {
    dom.subtitleText.textContent = "导入字幕文件后，这里会跟随播放显示当前语句。";
    dom.subtitleText.classList.add("is-empty");
    dom.subtitleStats.textContent = "字幕与音高会按区间自动汇总。";
    state.activeCue = -1;
    chart.setActiveCue(-1);
    return;
  }

  const index = findActiveCue(state.cues, time);
  state.activeCue = index;
  chart.setActiveCue(index);

  if (index < 0) {
    dom.subtitleText.textContent = "当前时间不在字幕区间。";
    dom.subtitleText.classList.add("is-empty");
    dom.subtitleStats.textContent = `${state.cues.length} 条字幕已载入。`;
    return;
  }

  const cue = state.cues[index];
  const stats = state.stats[index];
  dom.subtitleText.textContent = cue.text;
  dom.subtitleText.classList.remove("is-empty");

  if (!stats) {
    dom.subtitleStats.textContent = state.pitch
      ? "正在计算字幕区间统计…"
      : "完成音高分析后自动计算区间统计。";
    return;
  }

  if (!stats.meanHz) {
    dom.subtitleStats.textContent =
      "本条字幕区间内未检测到稳定音高。";
    return;
  }

  dom.subtitleStats.textContent =
    `平均 ${formatFrequency(stats.meanHz)} · ${stats.meanNote.note} ${formatCents(stats.meanNote.cents)}\n` +
    `范围 ${stats.minHz.toFixed(0)}–${stats.maxHz.toFixed(0)} Hz · 有声 ${Math.round(stats.voicedRatio * 100)}%`;
}

function togglePlayback() {
  if (!state.audioUrl) return;
  if (dom.audio.paused) {
    dom.audio.play().catch(() => {
      showToast("无法播放", "请再点一次播放，或确认浏览器允许此页面播放音频。", true);
    });
  } else {
    dom.audio.pause();
  }
}

function seekTo(time) {
  if (!state.audioUrl) return;
  const duration = state.duration || dom.audio.duration || 0;
  const safeTime = clamp(time, 0, duration);
  try {
    dom.audio.currentTime = safeTime + state.playbackOffset;
  } catch {
    return;
  }
  updateTimeDisplay(safeTime);
}

function startPlaybackLoop() {
  cancelAnimationFrame(state.playbackFrame);
  const loop = () => {
    if (dom.audio.paused) return;
    updateTimeDisplay(getPlaybackTime());
    state.playbackFrame = requestAnimationFrame(loop);
  };
  state.playbackFrame = requestAnimationFrame(loop);
}

function setupPlaybackRange() {
  const max = Math.max(0, Math.round(state.duration * 1000));
  dom.seekBar.max = String(max);
  dom.seekBar.disabled = !state.duration;
  dom.playButton.disabled = !state.duration;
  dom.durationTime.textContent = formatDuration(state.duration);
  setRangeProgress(0);
}

function setRangeProgress(value) {
  dom.seekBar.style.setProperty(
    "--range-progress",
    `${(clamp(value, 0, 1) * 100).toFixed(3)}%`,
  );
}

function setControlsBusy(busy) {
  if (busy) {
    dom.playButton.disabled = true;
    dom.seekBar.disabled = true;
  } else {
    dom.playButton.disabled = !state.duration;
    dom.seekBar.disabled = !state.duration;
  }
}

function setProgress(value) {
  const safe = clamp(value, 0, 1);
  dom.analysisProgressBar.style.width = `${safe * 100}%`;
  dom.analysisProgress.style.opacity = safe > 0 && safe < 1 ? "1" : "0.42";
}

function updateExportState() {
  dom.exportPitchButton.disabled = !state.pitch;
  dom.exportSubtitleButton.disabled = !state.stats.length;
}

function setChartControlsEnabled(enabled) {
  dom.zoomInButton.disabled = !enabled;
  dom.zoomOutButton.disabled = !enabled;
  dom.fitButton.disabled = !enabled;
}

function exportPitchCsv() {
  if (!state.pitch) return;
  const base = getFileBaseName();
  downloadText(buildPitchCsv(state.pitch), `${base}_pitch.csv`);
  showToast("音高 CSV 已生成", "逐帧 F0、MIDI 音符、cents 和置信度已导出。");
}

function exportSubtitleCsv() {
  if (!state.stats.length) return;
  const base = getFileBaseName();
  downloadText(buildSubtitleStatsCsv(state.stats), `${base}_subtitle_pitch_stats.csv`);
  showToast("字幕统计已导出", "已生成每个字幕区间的音高汇总 CSV。");
}

function getFileBaseName() {
  return (state.file?.name || "audio").replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]+/g, "_");
}

function getDetectedRangeLabel(pitch) {
  const notes = [];
  const stride = Math.max(1, Math.floor(pitch.f0.length / 5000));
  for (let index = 0; index < pitch.f0.length; index += stride) {
    if (Number.isFinite(pitch.f0[index])) notes.push(pitch.f0[index]);
  }
  if (!notes.length) return "—";
  notes.sort((a, b) => a - b);
  const low = hzToNoteInfo(notes[Math.floor(notes.length * 0.03)]);
  const high = hzToNoteInfo(notes[Math.floor(notes.length * 0.97)]);
  return low && high ? `${low.note} — ${high.note}` : "—";
}

function pauseAndResetAudio() {
  dom.audio.pause();
  cancelAnimationFrame(state.playbackFrame);
  if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
  state.audioUrl = null;
  dom.audio.removeAttribute("src");
  dom.audio.load();
  state.duration = 0;
  state.mediaDuration = 0;
  state.playbackOffset = 0;
  state.playbackOffsetSuggestion = 0;
  dom.seekBar.max = "0";
  dom.seekBar.value = "0";
  dom.playButton.disabled = true;
  dom.playButton.classList.remove("is-playing");
  dom.seekBar.disabled = true;
  setRangeProgress(0);
  dom.currentTime.textContent = "00:00.000";
  dom.durationTime.textContent = "00:00.000";
}

function handleKeyboard(event) {
  if (dom.helpDialog.open) return;
  const target = event.target;
  const isEditing =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLButtonElement ||
    target?.isContentEditable;

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "o") {
    event.preventDefault();
    if (!state.loading) openAudioPicker();
    return;
  }

  if (isEditing) return;

  if (event.code === "Space") {
    event.preventDefault();
    togglePlayback();
    return;
  }

  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    if (!state.audioUrl) return;
    event.preventDefault();
    const delta = event.key === "ArrowLeft" ? -1 : 1;
    const jump = event.shiftKey ? 10 : 2;
    seekTo(getPlaybackTime() + delta * jump);
  }
}

let dragDepth = 0;

function handleDragOver(event) {
  if (!event.dataTransfer?.types?.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  dom.dropOverlay.hidden = false;
}

function handleDragLeave(event) {
  if (!event.dataTransfer?.types?.includes("Files")) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (event.relatedTarget === null || dragDepth === 0) {
    window.setTimeout(() => {
      if (!document.querySelector(".chart-frame:hover")) {
        dom.dropOverlay.hidden = true;
      }
    }, 30);
  }
}

function handleDrop(event) {
  event.preventDefault();
  dom.dropOverlay.hidden = true;
  dragDepth = 0;
  const files = [...(event.dataTransfer?.files || [])];
  const audioFile = files.find(isSupportedAudioFile);
  const subtitleFile = files.find(isSubtitleFile);

  if (audioFile) {
    loadAudio(audioFile);
  } else if (subtitleFile) {
    loadSubtitles(subtitleFile);
  } else {
    showToast("没有可用的文件", "请拖入 M4A、WAV、MP3 或 SRT、VTT 文件。", true);
  }
}

function showError(error, title = "无法打开文件") {
  const message =
    error instanceof AudioDecodeError ||
    error instanceof SubtitleError ||
    error instanceof Error
      ? error.message
      : String(error);
  showToast(title, message, true);
}

function showToast(title, message, isError = false) {
  const toast = document.createElement("div");
  toast.className = `toast${isError ? " is-error" : ""}`;
  const heading = document.createElement("strong");
  heading.textContent = title;
  const body = document.createElement("span");
  body.textContent = message;
  toast.append(heading, body);
  dom.toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), isError ? 7000 : 4200);
}

function cleanup() {
  stopWorker();
  cancelAnimationFrame(state.playbackFrame);
  if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
}
