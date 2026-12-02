const AAC_IMPLICIT_PRIMING_SAMPLES = 2112;

export function readMp4AacTiming(input) {
  const bytes =
    input instanceof Uint8Array
      ? input
      : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const topLevel = readBoxes(view, bytes, 0, bytes.byteLength);
  const moov = topLevel.find((box) => box.type === "moov");
  if (!moov) return null;

  const tracks = children(view, bytes, moov).filter(
    (box) => box.type === "trak",
  );
  for (const trak of tracks) {
    const mdia = child(view, bytes, trak, "mdia");
    const minf = mdia && child(view, bytes, mdia, "minf");
    const stbl = minf && child(view, bytes, minf, "stbl");
    const hdlr = mdia && child(view, bytes, mdia, "hdlr");
    const stsd = stbl && child(view, bytes, stbl, "stsd");
    if (!hdlr || !stsd || readAscii(bytes, hdlr.payload + 8, 4) !== "soun") {
      continue;
    }

    const sampleEntry = readBoxes(
      view,
      bytes,
      stsd.payload + 8,
      stsd.end,
    )[0];
    if (!sampleEntry || sampleEntry.type !== "mp4a") return null;

    const mdhd = mdia && child(view, bytes, mdia, "mdhd");
    const timing = mdhd && readMdhd(view, mdhd);
    if (!timing || !timing.duration || !timing.timescale) return null;

    const sampleRate = readSampleRate(view, sampleEntry);
    if (!sampleRate) return null;

    const explicitTiming =
      hasRollSampleGroup(view, bytes, stbl) ||
      containsAscii(bytes, moov.payload, moov.end, "iTunSMPB") ||
      hasEditList(view, bytes, trak);

    return {
      codec: "mp4a",
      sampleRate,
      declaredSampleCount:
        (timing.duration * sampleRate) / timing.timescale,
      implicitPrimingSamples: explicitTiming
        ? 0
        : AAC_IMPLICIT_PRIMING_SAMPLES,
      explicitTiming,
    };
  }

  return null;
}

function readBoxes(view, bytes, start, end) {
  const boxes = [];
  let offset = start;

  while (offset + 8 <= end) {
    let size = view.getUint32(offset);
    const type = readAscii(bytes, offset + 4, 4);
    let headerSize = 8;

    if (size === 1) {
      if (offset + 16 > end) break;
      const high = view.getUint32(offset + 8);
      const low = view.getUint32(offset + 12);
      size = high * 2 ** 32 + low;
      headerSize = 16;
    } else if (size === 0) {
      size = end - offset;
    }

    if (
      !Number.isSafeInteger(size) ||
      size < headerSize ||
      offset + size > end
    ) {
      break;
    }

    boxes.push({
      type,
      start: offset,
      payload: offset + headerSize,
      end: offset + size,
    });
    offset += size;
  }

  return boxes;
}

function children(view, bytes, box) {
  return readBoxes(view, bytes, box.payload, box.end);
}

function child(view, bytes, box, type) {
  return (
    children(view, bytes, box).find((candidate) => candidate.type === type) ||
    null
  );
}

function readMdhd(view, box) {
  const version = view.getUint8(box.payload);
  if (version === 1) {
    if (box.payload + 32 > box.end) return null;
    return {
      timescale: view.getUint32(box.payload + 20),
      duration: Number(view.getBigUint64(box.payload + 24)),
    };
  }
  if (box.payload + 20 > box.end) return null;
  return {
    timescale: view.getUint32(box.payload + 12),
    duration: view.getUint32(box.payload + 16),
  };
}

function readSampleRate(view, box) {
  if (box.start + 36 > box.end) return 0;
  return view.getUint32(box.start + 32) / 65536;
}

function hasEditList(view, bytes, trak) {
  const edts = child(view, bytes, trak, "edts");
  return Boolean(edts && child(view, bytes, edts, "elst"));
}

function hasRollSampleGroup(view, bytes, stbl) {
  return children(view, bytes, stbl).some(
    (box) =>
      box.type === "sgpd" &&
      readAscii(bytes, box.payload + 4, 4) === "roll",
  );
}

function containsAscii(bytes, start, end, text) {
  const last = end - text.length;
  for (let offset = start; offset <= last; offset += 1) {
    let matches = true;
    for (let index = 0; index < text.length; index += 1) {
      if (bytes[offset + index] !== text.charCodeAt(index)) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

function readAscii(bytes, offset, length) {
  if (offset < 0 || offset + length > bytes.length) return "";
  let result = "";
  for (let index = 0; index < length; index += 1) {
    result += String.fromCharCode(bytes[offset + index]);
  }
  return result;
}
