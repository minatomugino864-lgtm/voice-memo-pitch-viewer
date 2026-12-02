import assert from "node:assert/strict";
import test from "node:test";

import { readMp4AacTiming } from "../src/mp4.js";

test("applies QuickTime's implicit AAC priming when the container has no edit metadata", () => {
  const timing = readMp4AacTiming(makeMp4());

  assert.deepEqual(timing, {
    codec: "mp4a",
    sampleRate: 48000,
    declaredSampleCount: 12224512,
    implicitPrimingSamples: 2112,
    explicitTiming: false,
  });
});

test("does not trim twice when an edit list already declares the delay", () => {
  const timing = readMp4AacTiming(
    makeMp4({ edts: atom("edts", atom("elst", new Uint8Array(8))) }),
  );

  assert.equal(timing?.explicitTiming, true);
  assert.equal(timing?.implicitPrimingSamples, 0);
});

test("does not trim twice when iTunSMPB metadata is present", () => {
  const timing = readMp4AacTiming(
    makeMp4({
      metadata: atom("udta", ascii("iTunSMPB 00000000 00000840")),
    }),
  );

  assert.equal(timing?.explicitTiming, true);
  assert.equal(timing?.implicitPrimingSamples, 0);
});

test("does not trim twice when an AAC roll sample group is present", () => {
  const sgpd = atom("sgpd", concat(new Uint8Array(4), ascii("roll")));
  const timing = readMp4AacTiming(makeMp4({ sampleGroup: sgpd }));

  assert.equal(timing?.explicitTiming, true);
  assert.equal(timing?.implicitPrimingSamples, 0);
});

test("ignores non-AAC and malformed input", () => {
  assert.equal(readMp4AacTiming(ascii("not an MP4")), null);
  assert.equal(readMp4AacTiming(makeMp4({ codec: "alac" })), null);

  const malformed = atom("moov", new Uint8Array([0, 0, 0, 64, 116, 114]));
  assert.equal(readMp4AacTiming(malformed), null);
});

function makeMp4({
  codec = "mp4a",
  edts = null,
  metadata = null,
  sampleGroup = null,
} = {}) {
  const sampleEntry = atom(
    codec,
    concat(new Uint8Array(24), uint32(48000 * 65536)),
  );
  const stsd = atom(
    "stsd",
    concat(new Uint8Array(8), sampleEntry),
  );
  const stbl = atom("stbl", stsd, ...(sampleGroup ? [sampleGroup] : []));
  const minf = atom("minf", stbl);
  const mdhd = atom(
    "mdhd",
    concat(
      new Uint8Array(12),
      uint32(48000),
      uint32(12_224_512),
      new Uint8Array(4),
    ),
  );
  const hdlr = atom(
    "hdlr",
    concat(new Uint8Array(8), ascii("soun")),
  );
  const mdia = atom("mdia", mdhd, hdlr, minf);
  const trak = atom("trak", ...(edts ? [edts] : []), mdia);
  return atom("moov", trak, ...(metadata ? [metadata] : []));
}

function atom(type, ...payloads) {
  const body = concat(...payloads);
  const output = new Uint8Array(8 + body.length);
  const view = new DataView(output.buffer);
  view.setUint32(0, output.length);
  output.set(ascii(type), 4);
  output.set(body, 8);
  return output;
}

function uint32(value) {
  const output = new Uint8Array(4);
  new DataView(output.buffer).setUint32(0, value);
  return output;
}

function ascii(text) {
  return new TextEncoder().encode(text);
}

function concat(...parts) {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}
