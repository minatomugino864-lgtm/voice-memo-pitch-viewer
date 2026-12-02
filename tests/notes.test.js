import assert from "node:assert/strict";
import test from "node:test";

import {
  formatCents,
  formatClock,
  formatDuration,
  hzToMidi,
  hzToNoteInfo,
  midiToHz,
  midiToNoteName,
  niceNumber,
} from "../src/notes.js";

test("converts between Hz and MIDI", () => {
  assert.ok(Math.abs(hzToMidi(440) - 69) < 1e-9);
  assert.ok(Math.abs(hzToMidi(220) - 57) < 1e-9);
  assert.ok(Math.abs(midiToHz(60) - 261.625565) < 1e-5);
});

test("names notes and calculates cents", () => {
  const a4 = hzToNoteInfo(443.2);
  assert.equal(a4.note, "A4");
  assert.ok(Math.abs(a4.cents - 12.55) < 0.2);

  const silver = hzToNoteInfo(261.625565);
  assert.equal(silver.note, "C4");
  assert.ok(Math.abs(silver.cents) < 0.001);

  assert.equal(midiToNoteName(61), "C♯4");
  assert.equal(midiToNoteName(61, false), "C♯");
  assert.equal(hzToNoteInfo(0), null);
});

test("formats durations and tuning values", () => {
  assert.equal(formatDuration(65.4321), "01:05.432");
  assert.equal(formatDuration(0), "00:00.000");
  assert.equal(formatDuration(599.9999), "10:00.000");
  assert.equal(formatDuration(65.9999, false), "01:06");
  assert.equal(formatClock(3661), "1:01:01");
  assert.equal(formatCents(7.4), "+7 cents");
  assert.equal(formatCents(-3.1), "-3 cents");
  assert.equal(formatCents(0.2), "±0 cents");
});

test("chooses human-friendly axis steps", () => {
  assert.equal(niceNumber(0.8), 1);
  assert.equal(niceNumber(2.2), 5);
  assert.equal(niceNumber(13), 20);
  assert.equal(niceNumber(260), 500);
});
