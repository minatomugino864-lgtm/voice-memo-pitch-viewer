import {
  clamp,
  formatClock,
  formatCents,
  formatFrequency,
  hzToMidi,
  hzToNoteInfo,
  midiToNoteName,
  niceNumber,
} from "./notes.js";

const COLORS = {
  plot: "#081115",
  grid: "rgba(147, 178, 180, 0.085)",
  gridStrong: "rgba(147, 178, 180, 0.16)",
  text: "#789094",
  textStrong: "#afc0c1",
  accent: "#d5ff6d",
  mint: "#75e4d0",
  coral: "#ff9d76",
  blue: "#91a9ff",
};

export class PitchChart {
  constructor(canvas, { tooltip, onSeek, onViewportChange } = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.tooltip = tooltip;
    this.onSeek = onSeek;
    this.onViewportChange = onViewportChange;
    this.pitch = null;
    this.duration = 0;
    this.cues = [];
    this.activeCue = -1;
    this.viewStart = 0;
    this.viewEnd = 1;
    this.playhead = 0;
    this.hoverTime = null;
    this.follow = true;
    this.padding = { left: 58, right: 18, top: 20, bottom: 30 };
    this.yMin = 48;
    this.yMax = 72;
    this.frame = 0;
    this.drag = null;
    this.lastPointer = null;

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.bindPointerEvents();
    this.resize();
  }

  setPitch(pitch) {
    this.pitch = pitch;
    this.duration = pitch?.duration || 0;
    this.fit();
    this.updateNoteRange();
    this.draw();
  }

  setSubtitles(cues) {
    this.cues = cues || [];
    this.activeCue = -1;
    this.draw();
  }

  setActiveCue(index) {
    if (this.activeCue === index) return;
    this.activeCue = index;
    this.draw();
  }

  setPlayhead(time, follow = this.follow) {
    this.playhead = clamp(time || 0, 0, this.duration || 0);
    if (follow && this.duration > 0) {
      this.ensurePlayheadVisible(this.playhead);
    }
    this.draw();
  }

  setFollow(follow) {
    this.follow = Boolean(follow);
  }

  fit() {
    this.viewStart = 0;
    this.viewEnd = Math.max(this.duration, 0.01);
    this.emitViewport();
    this.draw();
  }

  zoom(factor, anchorTime = null) {
    if (!this.duration) return;
    const currentSpan = this.viewEnd - this.viewStart;
    const minimumSpan = Math.min(0.8, this.duration);
    const nextSpan = clamp(
      currentSpan * factor,
      minimumSpan,
      this.duration,
    );
    const anchor = anchorTime ?? (this.viewStart + this.viewEnd) / 2;
    const ratio = clamp((anchor - this.viewStart) / currentSpan, 0, 1);
    let nextStart = anchor - nextSpan * ratio;
    nextStart = clamp(nextStart, 0, Math.max(0, this.duration - nextSpan));

    this.viewStart = nextStart;
    this.viewEnd = nextStart + nextSpan;
    this.emitViewport();
    this.draw();
  }

  clear() {
    this.pitch = null;
    this.duration = 0;
    this.cues = [];
    this.activeCue = -1;
    this.viewStart = 0;
    this.viewEnd = 1;
    this.playhead = 0;
    this.hoverTime = null;
    this.hideTooltip();
    this.draw();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  draw() {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.render());
  }

  render() {
    if (!this.width || !this.height) return;
    const ctx = this.context;
    const { width, height, padding } = this;
    const plotWidth = Math.max(1, width - padding.left - padding.right);
    const plotHeight = Math.max(1, height - padding.top - padding.bottom);
    const plotTop = padding.top;
    const plotBottom = height - padding.bottom;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = COLORS.plot;
    ctx.fillRect(0, 0, width, height);

    this.drawTimeGrid(ctx, plotWidth, plotTop, plotBottom);
    this.drawPitchGrid(ctx, plotWidth, plotTop, plotBottom);
    this.drawSubtitleBands(ctx, plotWidth, plotTop, plotHeight);

    if (this.pitch) {
      this.drawPitch(ctx, plotWidth, plotTop, plotHeight);
      this.drawPlayhead(ctx, plotWidth, plotTop, plotBottom);
      this.drawCurrentPoint(ctx, plotWidth, plotTop, plotHeight);
    }

    if (Number.isFinite(this.hoverTime)) {
      this.drawHover(ctx, plotWidth, plotTop, plotBottom);
    }
  }

  drawTimeGrid(ctx, plotWidth, plotTop, plotBottom) {
    const span = this.viewEnd - this.viewStart;
    const step = niceNumber(span / Math.max(4, plotWidth / 110));
    const first = Math.ceil(this.viewStart / step) * step;

    ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    for (let value = first; value <= this.viewEnd + step * 0.01; value += step) {
      const x =
        this.padding.left +
        ((value - this.viewStart) / Math.max(span, 1e-9)) * plotWidth;
      if (x < this.padding.left - 1 || x > this.width - this.padding.right + 1) {
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(x, plotTop);
      ctx.lineTo(x, plotBottom);
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = COLORS.text;
      const label =
        span > 3600
          ? formatClock(value)
          : value < 60
            ? `${formatAxisNumber(value)}s`
            : formatClock(value);
      ctx.fillText(label, x, plotBottom + 9);
    }
  }

  drawPitchGrid(ctx, plotWidth, plotTop, plotBottom) {
    const range = this.yMax - this.yMin;
    const labels = [];

    ctx.fillStyle = "rgba(8, 17, 21, 0.94)";
    ctx.fillRect(0, 0, this.padding.left - 2, this.height);
    ctx.fillRect(
      0,
      plotBottom + 22,
      this.width,
      this.height - plotBottom - 22,
    );

    for (let midi = Math.ceil(this.yMin); midi <= Math.floor(this.yMax); midi += 1) {
      const y =
        plotTop +
        ((this.yMax - midi) / Math.max(range, 1e-9)) * (plotBottom - plotTop);
      const pitchClass = ((midi % 12) + 12) % 12;

      ctx.beginPath();
      ctx.moveTo(this.padding.left, y);
      ctx.lineTo(this.width - this.padding.right, y);
      ctx.strokeStyle = pitchClass === 0 ? COLORS.gridStrong : COLORS.grid;
      ctx.lineWidth = pitchClass === 0 ? 1.1 : 0.7;
      ctx.stroke();

      if (range <= 15 || pitchClass === 0 || pitchClass === 7) {
        labels.push({ midi, y });
      } else if (midi % 2 === 0) {
        labels.push({ midi, y });
      }
    }

    ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";

    for (const label of labels) {
      ctx.fillStyle =
        label.midi % 12 === 0 ? COLORS.textStrong : COLORS.text;
      ctx.fillText(midiToNoteName(label.midi), this.padding.left - 10, label.y);
    }

  }

  drawSubtitleBands(ctx, plotWidth, plotTop, plotHeight) {
    if (!this.cues.length) return;
    const span = Math.max(this.viewEnd - this.viewStart, 1e-9);

    for (let index = 0; index < this.cues.length; index += 1) {
      const cue = this.cues[index];
      if (cue.end < this.viewStart || cue.start > this.viewEnd) continue;
      const startX =
        this.padding.left +
        ((Math.max(cue.start, this.viewStart) - this.viewStart) / span) *
          plotWidth;
      const endX =
        this.padding.left +
        ((Math.min(cue.end, this.viewEnd) - this.viewStart) / span) *
          plotWidth;
      if (endX - startX < 0.25) continue;

      ctx.fillStyle =
        index === this.activeCue
          ? "rgba(145, 169, 255, 0.12)"
          : "rgba(145, 169, 255, 0.045)";
      ctx.fillRect(startX, plotTop, endX - startX, plotHeight);

      ctx.fillStyle =
        index === this.activeCue
          ? "rgba(145, 169, 255, 0.65)"
          : "rgba(145, 169, 255, 0.22)";
      ctx.fillRect(startX, plotTop, Math.max(1, endX - startX), 2);
    }
  }

  drawPitch(ctx, plotWidth, plotTop, plotHeight) {
    const { pitch } = this;
    if (!pitch?.frameCount) return;
    const span = Math.max(this.viewEnd - this.viewStart, 1e-9);
    const firstFrame = Math.max(0, Math.floor(this.viewStart / pitch.hopSec));
    const lastFrame = Math.min(
      pitch.frameCount - 1,
      Math.ceil(this.viewEnd / pitch.hopSec),
    );
    const gapFrames = Math.max(2, Math.ceil(0.075 / pitch.hopSec));
    const segments = [];
    let segment = [];
    let bucketX = -1;
    let bucketSum = 0;
    let bucketCount = 0;
    let previousVoiced = -Infinity;

    const flushBucket = () => {
      if (bucketCount > 0) {
        const midi = bucketSum / bucketCount;
        const y = this.midiToY(midi, plotTop, plotHeight);
        segment.push([bucketX, y]);
      }
      bucketX = -1;
      bucketSum = 0;
      bucketCount = 0;
    };

    const flushSegment = () => {
      flushBucket();
      if (segment.length > 1) segments.push(segment);
      segment = [];
    };

    for (let frame = firstFrame; frame <= lastFrame; frame += 1) {
      const hz = pitch.f0[frame];
      if (!Number.isFinite(hz)) continue;

      if (frame - previousVoiced > gapFrames) {
        flushSegment();
      }
      previousVoiced = frame;

      const time = frame * pitch.hopSec;
      const xRaw =
        this.padding.left +
        ((time - this.viewStart) / span) * plotWidth;
      const roundedX = Math.round(xRaw);
      if (bucketX !== roundedX && bucketCount > 0) {
        flushBucket();
      }
      if (bucketX < 0) bucketX = roundedX;
      bucketSum += hzToMidi(hz);
      bucketCount += 1;
    }
    flushSegment();

    if (!segments.length) return;

    const gradient = ctx.createLinearGradient(
      this.padding.left,
      0,
      this.width - this.padding.right,
      0,
    );
    gradient.addColorStop(0, COLORS.blue);
    gradient.addColorStop(0.35, COLORS.mint);
    gradient.addColorStop(0.72, COLORS.accent);
    gradient.addColorStop(1, COLORS.accent);

    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = gradient;

    for (const points of segments) {
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let index = 1; index < points.length; index += 1) {
        ctx.lineTo(points[index][0], points[index][1]);
      }
      ctx.shadowColor = "rgba(213, 255, 109, 0.32)";
      ctx.shadowBlur = 7;
      ctx.lineWidth = 3.3;
      ctx.globalAlpha = 0.35;
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.65;
      ctx.globalAlpha = 0.95;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPlayhead(ctx, plotWidth, plotTop, plotBottom) {
    const x = this.timeToX(this.playhead, plotWidth);
    if (x < this.padding.left || x > this.width - this.padding.right) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, plotTop);
    ctx.lineTo(x, plotBottom);
    ctx.strokeStyle = "rgba(255, 157, 118, 0.9)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x, plotTop);
    ctx.lineTo(x - 4, plotTop - 7);
    ctx.lineTo(x + 4, plotTop - 7);
    ctx.closePath();
    ctx.fillStyle = COLORS.coral;
    ctx.fill();
    ctx.restore();
  }

  drawCurrentPoint(ctx, plotWidth, plotTop, plotHeight) {
    const hz = this.valueAt(this.playhead);
    if (!Number.isFinite(hz)) return;
    const x = this.timeToX(this.playhead, plotWidth);
    const y = this.midiToY(hzToMidi(hz), plotTop, plotHeight);
    if (x < this.padding.left || x > this.width - this.padding.right) return;

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(8, 17, 21, 0.95)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.accent;
    ctx.shadowColor = COLORS.accent;
    ctx.shadowBlur = 11;
    ctx.fill();
    ctx.restore();
  }

  drawHover(ctx, plotWidth, plotTop, plotBottom) {
    const x = this.timeToX(this.hoverTime, plotWidth);
    if (x < this.padding.left || x > this.width - this.padding.right) return;

    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([3, 5]);
    ctx.moveTo(x, plotTop);
    ctx.lineTo(x, plotBottom);
    ctx.strokeStyle = "rgba(213, 255, 109, 0.34)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  ensurePlayheadVisible(time) {
    if (!this.duration) return;
    const span = this.viewEnd - this.viewStart;
    if (span >= this.duration - 1e-6) return;

    const leftGuard = this.viewStart + span * 0.18;
    const rightGuard = this.viewEnd - span * 0.18;
    if (time >= leftGuard && time <= rightGuard) return;

    let nextStart = time - span * 0.3;
    nextStart = clamp(nextStart, 0, Math.max(0, this.duration - span));
    this.viewStart = nextStart;
    this.viewEnd = nextStart + span;
    this.emitViewport();
  }

  valueAt(time) {
    if (!this.pitch?.frameCount) return Number.NaN;
    const frame = clamp(
      Math.round(time / this.pitch.hopSec),
      0,
      this.pitch.frameCount - 1,
    );
    return this.pitch.f0[frame];
  }

  updateNoteRange() {
    if (!this.pitch?.f0?.length) {
      this.yMin = 48;
      this.yMax = 72;
      return;
    }

    const values = [];
    const stride = Math.max(1, Math.floor(this.pitch.f0.length / 12000));
    for (let index = 0; index < this.pitch.f0.length; index += stride) {
      const hz = this.pitch.f0[index];
      if (Number.isFinite(hz)) values.push(hzToMidi(hz));
    }

    if (!values.length) {
      this.yMin = 48;
      this.yMax = 72;
      return;
    }

    values.sort((a, b) => a - b);
    const low = values[Math.floor(values.length * 0.04)];
    const high = values[Math.floor(values.length * 0.96)];
    let min = Math.floor(low) - 3;
    let max = Math.ceil(high) + 3;
    if (max - min < 12) {
      const middle = (max + min) / 2;
      min = Math.floor(middle - 6);
      max = Math.ceil(middle + 6);
    }
    this.yMin = clamp(min, 20, 100);
    this.yMax = clamp(max, this.yMin + 8, 108);
  }

  midiToY(midi, plotTop, plotHeight) {
    return (
      plotTop +
      ((this.yMax - midi) / Math.max(this.yMax - this.yMin, 1e-9)) *
        plotHeight
    );
  }

  timeToX(time, plotWidth) {
    return (
      this.padding.left +
      ((time - this.viewStart) / Math.max(this.viewEnd - this.viewStart, 1e-9)) *
        plotWidth
    );
  }

  xToTime(x) {
    const plotWidth = this.width - this.padding.left - this.padding.right;
    return clamp(
      this.viewStart +
        ((x - this.padding.left) / Math.max(plotWidth, 1e-9)) *
          (this.viewEnd - this.viewStart),
      this.viewStart,
      this.viewEnd,
    );
  }

  emitViewport() {
    this.onViewportChange?.({
      start: this.viewStart,
      end: this.viewEnd,
      duration: this.duration,
    });
  }

  bindPointerEvents() {
    this.canvas.addEventListener("pointerdown", (event) => {
      if (!this.pitch) return;
      this.canvas.setPointerCapture(event.pointerId);
      this.drag = {
        x: event.clientX,
        start: this.viewStart,
        end: this.viewEnd,
        moved: false,
      };
    });

    this.canvas.addEventListener("pointermove", (event) => {
      if (!this.pitch) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = clamp(event.clientX - rect.left, this.padding.left, rect.width - this.padding.right);

      if (this.drag) {
        const dx = event.clientX - this.drag.x;
        if (Math.abs(dx) > 3) {
          this.drag.moved = true;
          this.canvas.parentElement.classList.add("is-panning");
          this.hideTooltip();
          const plotWidth = this.width - this.padding.left - this.padding.right;
          const shift = (dx / Math.max(plotWidth, 1)) * (this.drag.end - this.drag.start);
          let nextStart = this.drag.start - shift;
          const span = this.drag.end - this.drag.start;
          nextStart = clamp(nextStart, 0, Math.max(0, this.duration - span));
          this.viewStart = nextStart;
          this.viewEnd = nextStart + span;
          this.emitViewport();
          this.draw();
        }
        return;
      }

      this.hoverTime = this.xToTime(x);
      this.lastPointer = { x, y: event.clientY - rect.top };
      this.showTooltip(this.hoverTime, x, this.lastPointer.y);
      this.draw();
    });

    this.canvas.addEventListener("pointerup", (event) => {
      if (!this.pitch) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = clamp(event.clientX - rect.left, this.padding.left, rect.width - this.padding.right);
      const wasDrag = this.drag?.moved;
      this.drag = null;
      this.canvas.parentElement.classList.remove("is-panning");
      if (!wasDrag) {
        this.onSeek?.(this.xToTime(x));
      }
    });

    this.canvas.addEventListener("pointercancel", () => {
      this.drag = null;
      this.canvas.parentElement.classList.remove("is-panning");
    });

    this.canvas.addEventListener("pointerleave", () => {
      if (this.drag) return;
      this.hoverTime = null;
      this.hideTooltip();
      this.draw();
    });

    this.canvas.addEventListener(
      "wheel",
      (event) => {
        if (!this.pitch) return;
        event.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const x = clamp(
          event.clientX - rect.left,
          this.padding.left,
          rect.width - this.padding.right,
        );
        this.zoom(Math.exp(event.deltaY * 0.0012), this.xToTime(x));
      },
      { passive: false },
    );

    this.canvas.addEventListener("dblclick", () => this.fit());
  }

  showTooltip(time, x, y) {
    if (!this.tooltip) return;
    const hz = this.valueAt(time);
    const info = hzToNoteInfo(hz);
    this.tooltip.hidden = false;
    this.tooltip.style.left = `${Math.min(x, this.width - 150)}px`;
    this.tooltip.style.top = `${clamp(y, 42, this.height - 42)}px`;

    if (info) {
      this.tooltip.innerHTML = `<strong>${info.note}</strong><br>${formatFrequency(hz)} · ${formatCents(info.cents)}<br>${formatClock(time)}`;
    } else {
      this.tooltip.innerHTML = `<strong>未检测到音高</strong><br>${formatClock(time)}`;
    }
  }

  hideTooltip() {
    if (this.tooltip) this.tooltip.hidden = true;
  }
}

export class OverviewChart {
  constructor(canvas, { onSeek } = {}) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.onSeek = onSeek;
    this.waveform = null;
    this.pitch = null;
    this.cues = [];
    this.duration = 0;
    this.playhead = 0;
    this.viewStart = 0;
    this.viewEnd = 1;
    this.dragging = false;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.bindEvents();
    this.resize();
  }

  setData({ waveform, pitch, cues } = {}) {
    if (waveform !== undefined) this.waveform = waveform;
    if (pitch !== undefined) {
      this.pitch = pitch;
      this.duration = pitch?.duration || 0;
    }
    if (cues !== undefined) this.cues = cues || [];
    this.draw();
  }

  setPlayhead(time) {
    this.playhead = time || 0;
    this.draw();
  }

  setViewport({ start, end, duration }) {
    this.viewStart = start;
    this.viewEnd = end;
    this.duration = duration || this.duration;
    this.draw();
  }

  clear() {
    this.waveform = null;
    this.pitch = null;
    this.cues = [];
    this.duration = 0;
    this.playhead = 0;
    this.viewStart = 0;
    this.viewEnd = 1;
    this.draw();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  draw() {
    if (!this.width || !this.height) return;
    const ctx = this.context;
    const center = this.height / 2;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.fillStyle = "rgba(255, 255, 255, 0.018)";
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.beginPath();
    ctx.moveTo(0, center);
    ctx.lineTo(this.width, center);
    ctx.strokeStyle = "rgba(147, 178, 180, 0.1)";
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!this.waveform?.length) {
      ctx.fillStyle = "rgba(143, 165, 170, 0.24)";
      ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText("等待音频", this.width / 2, center + 3);
      return;
    }

    const barStep = 2;
    const barCount = Math.floor(this.width / barStep);
    const step = this.waveform.length / Math.max(barCount, 1);
    const viewLeft = (this.viewStart / Math.max(this.duration, 1e-9)) * this.width;
    const viewRight = (this.viewEnd / Math.max(this.duration, 1e-9)) * this.width;

    ctx.fillStyle = "rgba(143, 165, 170, 0.22)";
    for (let bar = 0; bar < barCount; bar += 1) {
      const start = Math.floor(bar * step);
      const end = Math.max(start + 1, Math.floor((bar + 1) * step));
      let peak = 0;
      for (let index = start; index < end && index < this.waveform.length; index += 1) {
        peak = Math.max(peak, this.waveform[index]);
      }
      const height = Math.max(1, peak * this.height * 0.76);
      ctx.fillRect(bar * barStep, center - height / 2, 1, height);
    }

    ctx.fillStyle = "rgba(213, 255, 109, 0.07)";
    ctx.fillRect(viewLeft, 0, Math.max(1, viewRight - viewLeft), this.height);
    ctx.strokeStyle = "rgba(213, 255, 109, 0.24)";
    ctx.lineWidth = 1;
    ctx.strokeRect(
      viewLeft + 0.5,
      0.5,
      Math.max(0, viewRight - viewLeft - 1),
      this.height - 1,
    );

    if (this.cues.length) {
      ctx.fillStyle = "rgba(145, 169, 255, 0.55)";
      for (const cue of this.cues) {
        const x = (cue.start / Math.max(this.duration, 1e-9)) * this.width;
        ctx.fillRect(x, 0, 1, 4);
      }
    }

    const x = (this.playhead / Math.max(this.duration, 1e-9)) * this.width;
    ctx.fillStyle = COLORS.coral;
    ctx.fillRect(x, 0, 1.5, this.height);
  }

  bindEvents() {
    const seekAt = (event) => {
      if (!this.duration) return;
      const rect = this.canvas.getBoundingClientRect();
      const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      this.onSeek?.(ratio * this.duration);
    };

    this.canvas.addEventListener("pointerdown", (event) => {
      if (!this.duration) return;
      this.dragging = true;
      this.canvas.setPointerCapture(event.pointerId);
      seekAt(event);
    });
    this.canvas.addEventListener("pointermove", (event) => {
      if (this.dragging) seekAt(event);
    });
    this.canvas.addEventListener("pointerup", () => {
      this.dragging = false;
    });
    this.canvas.addEventListener("pointercancel", () => {
      this.dragging = false;
    });
  }
}

function formatAxisNumber(value) {
  if (Math.abs(value - Math.round(value)) < 1e-9) return String(Math.round(value));
  return value.toFixed(value < 10 ? 1 : 0);
}
