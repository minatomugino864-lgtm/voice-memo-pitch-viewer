import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { detectPitch } from "../src/pitch.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadManifest() {
  return JSON.parse(readFileSync(path.join(root, "benchmarks/manifest.json"), "utf8"));
}

export function readPcm16Wav(filePath) {
  const bytes = readFileSync(filePath);
  if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error(`Not a RIFF/WAVE file: ${filePath}`);
  }

  let offset = 12;
  let format;
  let channels;
  let sampleRate;
  let bitsPerSample;
  let data;

  while (offset + 8 <= bytes.length) {
    const id = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === "fmt ") {
      format = bytes.readUInt16LE(start);
      channels = bytes.readUInt16LE(start + 2);
      sampleRate = bytes.readUInt32LE(start + 4);
      bitsPerSample = bytes.readUInt16LE(start + 14);
    } else if (id === "data") {
      data = bytes.subarray(start, start + size);
      break;
    }
    offset = start + size + (size & 1);
  }

  if (format !== 1 || bitsPerSample !== 16 || !data) {
    throw new Error(`Expected PCM16 WAV: ${filePath}`);
  }

  const frames = data.length / (2 * channels);
  const samples = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame += 1) {
    let sum = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      sum += data.readInt16LE((frame * channels + channel) * 2) / 32768;
    }
    samples[frame] = sum / channels;
  }

  return { samples, sampleRate, channels };
}

export function readReference(filePath) {
  const [header, ...lines] = readFileSync(filePath, "utf8")
    .replace(/\r\n?/g, "\n")
    .trim()
    .split("\n");
  if (header !== "time_sec,f0_hz,voiced_prob") {
    throw new Error(`Unexpected reference format: ${filePath}`);
  }
  return lines.map((line) => {
    const [time, hz, probability] = line.split(",");
    return {
      time: Number(time),
      hz: hz ? Number(hz) : Number.NaN,
      probability: probability ? Number(probability) : 0,
    };
  });
}

export function evaluateSample(entry) {
  const audioPath = path.join(root, "benchmarks", entry.audio);
  const referencePath = path.join(root, "benchmarks", entry.reference);
  const { samples, sampleRate } = readPcm16Wav(audioPath);
  const reference = readReference(referencePath);
  const startedAt = performance.now();
  const result = detectPitch(samples, { sampleRate });
  const runtimeMs = performance.now() - startedAt;

  let truePositive = 0;
  let falsePositive = 0;
  let falseNegative = 0;
  let trueNegative = 0;
  const pitchErrors = [];

  for (const expected of reference) {
    const frame = Math.round(expected.time / result.hopSec);
    const detectedHz = result.f0[frame];
    const detectedVoiced = Number.isFinite(detectedHz);
    const expectedVoiced = Number.isFinite(expected.hz);

    if (detectedVoiced && expectedVoiced) {
      truePositive += 1;
      pitchErrors.push(1200 * Math.log2(detectedHz / expected.hz));
    } else if (detectedVoiced) {
      falsePositive += 1;
    } else if (expectedVoiced) {
      falseNegative += 1;
    } else {
      trueNegative += 1;
    }
  }

  const absoluteErrors = pitchErrors.map(Math.abs).sort((a, b) => a - b);
  const gaps = findGaps(result.f0, result.hopSec);
  const detectedFrames = countFinite(result.f0);
  const referenceFrames = reference.filter((item) => Number.isFinite(item.hz)).length;

  return {
    id: entry.id,
    category: entry.category,
    durationSeconds: samples.length / sampleRate,
    runtimeMs,
    memoryRssBytes: process.memoryUsage().rss,
    frames: result.frameCount,
    detectedVoicedRatio: detectedFrames / result.frameCount,
    referenceVoicedRatio: referenceFrames / reference.length,
    recall: ratio(truePositive, truePositive + falseNegative),
    precision: ratio(truePositive, truePositive + falsePositive),
    pitchMaeCents: mean(absoluteErrors),
    pitchP95Cents: percentile(absoluteErrors, 0.95),
    octaveErrorRate:
      ratio(
        absoluteErrors.filter((error) => Math.abs(error - 1200) < 150).length,
        absoluteErrors.length,
      ) || 0,
    gapCount: gaps.filter((gap) => gap >= 0.1).length,
    maxGapSeconds: gaps.length ? Math.max(...gaps) : 0,
    truePositive,
    falsePositive,
    falseNegative,
    trueNegative,
    thresholds: entry.thresholds,
  };
}

export function checkThresholds(metrics) {
  const failures = [];
  if (metrics.recall < metrics.thresholds.recall) failures.push("recall");
  if (metrics.precision < metrics.thresholds.precision) failures.push("precision");
  if (metrics.pitchMaeCents > metrics.thresholds.mae_cents) failures.push("mae_cents");
  if (metrics.octaveErrorRate > metrics.thresholds.octave_rate) failures.push("octave_rate");
  if (metrics.maxGapSeconds > metrics.thresholds.max_gap_seconds) failures.push("max_gap_seconds");
  return failures;
}

export function formatMetrics(metrics) {
  return [
    metrics.id.padEnd(30),
    `recall ${(metrics.recall * 100).toFixed(1).padStart(5)}%`,
    `precision ${(metrics.precision * 100).toFixed(1).padStart(5)}%`,
    `MAE ${metrics.pitchMaeCents.toFixed(1).padStart(5)}c`,
    `octave ${(metrics.octaveErrorRate * 100).toFixed(1).padStart(4)}%`,
    `gaps ${String(metrics.gapCount).padStart(2)}`,
    `max ${metrics.maxGapSeconds.toFixed(2)}s`,
    `time ${Math.round(metrics.runtimeMs).toString().padStart(4)}ms`,
  ].join(" | ");
}

function findGaps(f0, hopSec) {
  const gaps = [];
  let start = -1;
  for (let frame = 0; frame < f0.length; frame += 1) {
    if (!Number.isFinite(f0[frame]) && start < 0) start = frame;
    if (Number.isFinite(f0[frame]) && start >= 0) {
      gaps.push((frame - start) * hopSec);
      start = -1;
    }
  }
  if (start >= 0) gaps.push((f0.length - start) * hopSec);
  return gaps;
}

function countFinite(values) {
  let count = 0;
  for (const value of values) if (Number.isFinite(value)) count += 1;
  return count;
}

function mean(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function percentile(values, fraction) {
  if (!values.length) return 0;
  return values[Math.min(values.length - 1, Math.floor(values.length * fraction))];
}

function ratio(numerator, denominator) {
  return denominator > 0 ? numerator / denominator : 0;
}
