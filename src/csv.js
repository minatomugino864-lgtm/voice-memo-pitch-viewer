import { hzToNoteInfo } from "./notes.js";

export function buildPitchCsv(pitch) {
  const lines = [
    "time_sec,f0_hz,midi,note,cents,voiced_prob",
  ];

  for (let frame = 0; frame < pitch.frameCount; frame += 1) {
    const time = (frame * pitch.hopSec).toFixed(6);
    const hz = pitch.f0[frame];
    const probability = pitch.confidence[frame].toFixed(6);
    const info = hzToNoteInfo(hz);

    if (!info) {
      lines.push(`${time},,,,,${probability}`);
      continue;
    }

    lines.push(
      [
        time,
        hz.toFixed(6),
        info.midi.toFixed(6),
        info.note,
        info.cents.toFixed(6),
        probability,
      ].join(","),
    );
  }

  return `${lines.join("\n")}\n`;
}

export function buildSubtitleStatsCsv(stats) {
  const lines = [
    "start_time,end_time,text,mean_f0_hz,median_f0_hz,min_f0_hz,max_f0_hz,mean_note,voiced_ratio",
  ];

  for (const item of stats) {
    lines.push(
      [
        number(item.cue.start),
        number(item.cue.end),
        csvCell(item.cue.text),
        number(item.meanHz),
        number(item.medianHz),
        number(item.minHz),
        number(item.maxHz),
        csvCell(item.meanNote?.note ?? ""),
        number(item.voicedRatio),
      ].join(","),
    );
  }

  return `${lines.join("\n")}\n`;
}

function number(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  return value.toFixed(6);
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (!/[",\n\r]/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadText(text, fileName, mime = "text/csv;charset=utf-8") {
  const blob = new Blob(["\uFEFF", text], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
