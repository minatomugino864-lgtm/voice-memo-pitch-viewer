import { hzToNoteInfo } from "./notes.js";

const SUPPORTED_EXTENSIONS = [".srt", ".vtt"];

export class SubtitleError extends Error {
  constructor(message) {
    super(message);
    this.name = "SubtitleError";
  }
}

export function isSubtitleFile(file) {
  return SUPPORTED_EXTENSIONS.some((extension) =>
    file.name.toLowerCase().endsWith(extension),
  );
}

export function parseSubtitles(text, fileName = "subtitle.srt") {
  const normalized = String(text)
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
  const blocks = normalized.split(/\n[ \t]*\n+/);
  const cues = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length) continue;

    let cursor = 0;
    if (lines[cursor].toUpperCase().startsWith("WEBVTT")) {
      cursor += 1;
    }
    if (!lines[cursor] || /^(NOTE|STYLE|REGION)\b/i.test(lines[cursor])) {
      continue;
    }

    const timingIndex = lines.findIndex(
      (line, index) => index >= cursor && line.includes("-->"),
    );
    if (timingIndex < 0) continue;

    const timing = parseTimingLine(lines[timingIndex]);
    if (!timing) continue;

    const cueText = lines
      .slice(timingIndex + 1)
      .map(stripMarkup)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cueText || timing.end <= timing.start) continue;

    cues.push({
      start: timing.start,
      end: timing.end,
      text: cueText,
    });
  }

  if (!cues.length) {
    throw new SubtitleError(
      `No valid subtitle cues were found in ${fileName}. Check the SRT or VTT timing lines.`,
    );
  }

  cues.sort((a, b) => a.start - b.start);
  return cues;
}

export function findActiveCue(cues, time) {
  let low = 0;
  let high = cues.length - 1;
  let candidate = -1;

  while (low <= high) {
    const middle = (low + high) >> 1;
    if (cues[middle].start <= time) {
      candidate = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }

  if (candidate < 0) return -1;
  return time < cues[candidate].end ? candidate : -1;
}

export function computeSubtitleStats(cues, pitch) {
  const { f0, confidence, hopSec, frameCount } = pitch;

  return cues.map((cue) => {
    const firstFrame = Math.max(0, Math.ceil(cue.start / hopSec));
    const lastFrame = Math.min(frameCount - 1, Math.floor((cue.end - 1e-6) / hopSec));
    const voiced = [];
    let totalFrames = 0;

    for (let frame = firstFrame; frame <= lastFrame; frame += 1) {
      totalFrames += 1;
      const hz = f0[frame];
      const probability = confidence[frame];
      if (Number.isFinite(hz) && hz > 0 && probability >= 0.55) {
        voiced.push(hz);
      }
    }

    if (!voiced.length) {
      return {
        cue,
        meanHz: null,
        medianHz: null,
        minHz: null,
        maxHz: null,
        meanNote: null,
        voicedRatio: 0,
        frameCount: totalFrames,
      };
    }

    voiced.sort((a, b) => a - b);
    const sum = voiced.reduce((total, value) => total + value, 0);
    const meanHz = sum / voiced.length;
    const medianHz =
      voiced.length % 2 === 0
        ? (voiced[voiced.length / 2 - 1] + voiced[voiced.length / 2]) / 2
        : voiced[(voiced.length - 1) / 2];

    return {
      cue,
      meanHz,
      medianHz,
      minHz: voiced[0],
      maxHz: voiced[voiced.length - 1],
      meanNote: hzToNoteInfo(meanHz),
      voicedRatio: totalFrames > 0 ? voiced.length / totalFrames : 0,
      frameCount: totalFrames,
    };
  });
}

export function parseTimingLine(line) {
  const [left, right] = line.split("-->");
  if (!left || !right) return null;
  const start = parseTimecode(left.trim());
  const end = parseTimecode(right.trim().split(/\s+/)[0]);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return { start, end };
}

export function parseTimecode(value) {
  const normalized = String(value).trim().replace(",", ".");
  const parts = normalized.split(":");
  if (parts.length !== 3 && parts.length !== 2) return Number.NaN;

  const numeric = parts.map(Number);
  if (numeric.some((part) => !Number.isFinite(part))) return Number.NaN;

  if (numeric.length === 3) {
    return numeric[0] * 3600 + numeric[1] * 60 + numeric[2];
  }
  return numeric[0] * 60 + numeric[1];
}

function stripMarkup(line) {
  return decodeEntities(
    line
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]*>/g, "")
      .replace(/\{\\[^}]+\}/g, ""),
  ).trim();
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}
