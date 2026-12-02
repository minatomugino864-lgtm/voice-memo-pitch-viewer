import assert from "node:assert/strict";
import test from "node:test";

import {
  checkThresholds,
  evaluateSample,
  loadManifest,
} from "../benchmarks/metrics.mjs";

test("public benchmark set stays within the desktop-parity thresholds", () => {
  const manifest = loadManifest();
  assert.equal(manifest.samples.length, 7);

  for (const sample of manifest.samples) {
    const metrics = evaluateSample(sample);
    assert.deepEqual(
      checkThresholds(metrics),
      [],
      `${sample.id}: ${JSON.stringify(metrics)}`,
    );
    assert.ok(
      metrics.runtimeMs < 5000,
      `${sample.id} took ${metrics.runtimeMs.toFixed(0)} ms`,
    );
  }
});
