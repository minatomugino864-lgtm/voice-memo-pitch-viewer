import assert from "node:assert/strict";
import test from "node:test";

import { buildPitchCsv, buildSubtitleStatsCsv } from "../src/csv.js";

test("exports voiced and unvoiced pitch frames", () => {
  const pitch = {
    hopSec: 0.5,
    frameCount: 2,
    f0: new Float32Array([440, Number.NaN]),
    confidence: new Float32Array([0.98, 0.12]),
  };
  const csv = buildPitchCsv(pitch);
  const lines = csv.trim().split("\n");
  assert.equal(lines[0], "time_sec,f0_hz,midi,note,cents,voiced_prob");
  assert.match(lines[1], /^0\.000000,440\.000000,69\.000000,A4,0\.000000,0\.980000$/);
  assert.equal(lines[2], "0.500000,,,,,0.120000");
});

test("escapes subtitle text in CSV output", () => {
  const pitch = {
    hopSec: 1,
    frameCount: 1,
    f0: new Float32Array([220]),
    confidence: new Float32Array([1]),
  };
  const stats = [
    {
      cue: { start: 0, end: 1, text: 'say "hello", then pause' },
      meanHz: 220,
      medianHz: 220,
      minHz: 220,
      maxHz: 220,
      meanNote: { note: "A3", cents: 0 },
      voicedRatio: 1,
    },
  ];
  const csv = buildSubtitleStatsCsv(stats);
  assert.match(csv, /"say ""hello"", then pause"/);
  assert.match(csv, /A3/);
});

test("neutralizes spreadsheet formulas in subtitle text", () => {
  const csv = buildSubtitleStatsCsv([
    {
      cue: { start: 0, end: 1, text: "=HYPERLINK(\"https://example.com\")" },
      meanHz: null,
      medianHz: null,
      minHz: null,
      maxHz: null,
      meanNote: null,
      voicedRatio: 0,
    },
  ]);
  assert.match(csv, /"'=HYPERLINK\(""https:\/\/example\.com""\)"/);
});
