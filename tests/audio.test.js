import assert from "node:assert/strict";
import test from "node:test";

import { applyImplicitMp4Priming } from "../src/audio.js";

const timing = {
  codec: "mp4a",
  sampleRate: 48000,
  declaredSampleCount: 10000,
  implicitPrimingSamples: 2112,
  explicitTiming: false,
};

test("removes implicit AAC priming from a full browser decode", () => {
  const samples = new Float32Array(10000).fill(0.25);
  const result = applyImplicitMp4Priming(samples, 48000, timing);

  assert.equal(result.samples.length, 7888);
  assert.equal(result.samples[0], 0.25);
  assert.ok(Math.abs(result.playbackOffset - 0.044) < 1e-9);
});

test("does not trim a browser decode that already removed AAC priming", () => {
  const samples = new Float32Array(7888).fill(0.25);
  const result = applyImplicitMp4Priming(samples, 48000, timing);

  assert.equal(result.samples, samples);
  assert.equal(result.playbackOffset, 0);
});

test("does not trim when the container supplied explicit timing metadata", () => {
  const samples = new Float32Array(10000).fill(0.25);
  const result = applyImplicitMp4Priming(samples, 48000, {
    ...timing,
    implicitPrimingSamples: 0,
    explicitTiming: true,
  });

  assert.equal(result.samples, samples);
  assert.equal(result.playbackOffset, 0);
});
