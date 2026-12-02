import assert from "node:assert/strict";
import test from "node:test";

import { detectPitch, nextPowerOfTwo } from "../src/pitch.js";

const sampleRate = 16000;

test("finds common monophonic pitch frequencies", () => {
  for (const hz of [82.41, 110, 220, 261.63, 440, 880]) {
    const samples = sineWave(hz, 1.6, sampleRate, 0.38);
    const result = detectPitch(samples, { sampleRate });
    const voiced = [...result.f0].filter(Number.isFinite);

    assert.ok(voiced.length > result.frameCount * 0.8, `${hz} Hz should be voiced`);
    const average = voiced.reduce((sum, value) => sum + value, 0) / voiced.length;
    const relativeError = Math.abs(average - hz) / hz;
    assert.ok(relativeError < 0.012, `${hz} Hz was detected as ${average.toFixed(2)} Hz`);
  }
});

test("handles a harmonic-rich voice-like signal", () => {
  const fundamental = 196;
  const samples = new Float32Array(sampleRate * 1.5);
  for (let index = 0; index < samples.length; index += 1) {
    const phase = (2 * Math.PI * fundamental * index) / sampleRate;
    samples[index] =
      0.24 * Math.sin(phase) +
      0.12 * Math.sin(phase * 2 + 0.4) +
      0.07 * Math.sin(phase * 3 + 0.8);
  }

  const result = detectPitch(samples, { sampleRate });
  const voiced = [...result.f0].filter(Number.isFinite);
  const average = voiced.reduce((sum, value) => sum + value, 0) / voiced.length;
  assert.ok(Math.abs(average - fundamental) / fundamental < 0.012);
});

test("leaves silence unvoiced", () => {
  const result = detectPitch(new Float32Array(sampleRate), { sampleRate });
  assert.equal(
    [...result.f0].filter(Number.isFinite).length,
    0,
  );
});

test("keeps a continuous contour through vibrato and background noise", () => {
  const rate = 48000;
  const samples = new Float32Array(rate * 3);
  let seed = 7;
  const noise = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 2 ** 32) * 2 - 1;
  };

  let phase = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / rate;
    const frequency =
      185 +
      1.2 * Math.sin(2 * Math.PI * 5.1 * time) +
      2 * Math.sin(2 * Math.PI * 0.7 * time);
    phase += (2 * Math.PI * frequency) / rate;
    const envelope = 0.18 + 0.08 * Math.sin(2 * Math.PI * 0.4 * time) ** 2;
    samples[index] =
      envelope *
        (Math.sin(phase) +
          0.38 * Math.sin(2 * phase + 0.4) +
          0.17 * Math.sin(3 * phase + 0.7)) +
      0.012 * noise();
  }

  const result = detectPitch(samples, { sampleRate: rate });
  const voiced = [...result.f0].filter(Number.isFinite);
  let currentGap = 0;
  let longestGap = 0;
  for (const value of result.f0) {
    if (Number.isFinite(value)) {
      currentGap = 0;
    } else {
      currentGap += result.hopSec;
      longestGap = Math.max(longestGap, currentGap);
    }
  }

  assert.ok(voiced.length / result.frameCount > 0.8);
  assert.ok(longestGap < 0.15, `longest gap was ${longestGap.toFixed(3)} s`);
  const average = voiced.reduce((sum, value) => sum + value, 0) / voiced.length;
  assert.ok(Math.abs(average - 185) / 185 < 0.03);
});

test("does not silence a quiet continuous voice after a loud passage", () => {
  const rate = 48000;
  const duration = 5;
  const samples = new Float32Array(rate * duration);
  let seed = 11;
  const noise = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 2 ** 32) * 2 - 1;
  };

  for (let index = 0; index < samples.length; index += 1) {
    const time = index / rate;
    if (time < 1.5) {
      samples[index] = 0.05 * noise();
      continue;
    }

    const phase = 2 * Math.PI * 220 * time;
    samples[index] =
      0.012 *
        (Math.sin(phase) +
          0.3 * Math.sin(2 * phase + 0.2) +
          0.12 * Math.sin(3 * phase + 0.5)) +
      0.001 * noise();
  }

  const result = detectPitch(samples, { sampleRate: rate });
  const startFrame = Math.ceil((1.7 / result.hopSec));
  const endFrame = Math.floor((4.8 / result.hopSec));
  let voicedFrames = 0;
  let currentGap = 0;
  let longestGap = 0;

  for (let frame = startFrame; frame < endFrame; frame += 1) {
    if (Number.isFinite(result.f0[frame])) {
      voicedFrames += 1;
      currentGap = 0;
    } else {
      currentGap += result.hopSec;
      longestGap = Math.max(longestGap, currentGap);
    }
  }

  assert.ok(voicedFrames / (endFrame - startFrame) > 0.9);
  assert.ok(longestGap < 0.15, `longest gap was ${longestGap.toFixed(3)} s`);
});

test("returns frame timing metadata", () => {
  const result = detectPitch(sineWave(220, 0.5, sampleRate), {
    sampleRate,
    hopSize: 320,
  });
  assert.equal(result.sampleRate, sampleRate);
  assert.equal(result.hopSec, 0.02);
  assert.equal(result.duration, 0.5);
  assert.equal(nextPowerOfTwo(3000), 4096);
});

function sineWave(hz, duration, rate, amplitude) {
  const samples = new Float32Array(Math.floor(rate * duration));
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = amplitude * Math.sin((2 * Math.PI * hz * index) / rate);
  }
  return samples;
}
