const SHARP_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function hzToMidi(hz) {
  if (!Number.isFinite(hz) || hz <= 0) return Number.NaN;
  return 69 + 12 * Math.log2(hz / 440);
}

export function midiToHz(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function midiToNoteName(midi, includeOctave = true) {
  if (!Number.isFinite(midi)) return "";
  const nearest = Math.round(midi);
  const name = SHARP_NAMES[((nearest % 12) + 12) % 12];
  if (!includeOctave) return name;
  return `${name}${Math.floor(nearest / 12) - 1}`;
}

export function hzToNoteInfo(hz) {
  const midi = hzToMidi(hz);
  if (!Number.isFinite(midi)) return null;

  const nearestMidi = Math.round(midi);
  return {
    hz,
    midi,
    nearestMidi,
    note: midiToNoteName(nearestMidi),
    noteClass: midiToNoteName(nearestMidi, false),
    octave: Math.floor(nearestMidi / 12) - 1,
    cents: (midi - nearestMidi) * 100,
  };
}

export function formatFrequency(hz, digits = 1) {
  if (!Number.isFinite(hz)) return "—";
  return `${hz.toFixed(digits)} Hz`;
}

export function formatCents(cents) {
  if (!Number.isFinite(cents)) return "—";
  const rounded = Math.round(cents);
  if (rounded === 0) return "±0 cents";
  return `${rounded > 0 ? "+" : ""}${rounded} cents`;
}

export function formatDuration(seconds, includeMilliseconds = true) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.000";
  const totalMilliseconds = Math.round(seconds * 1000);
  const wholeMinutes = Math.floor(totalMilliseconds / 60000);
  const remainingMilliseconds =
    totalMilliseconds - wholeMinutes * 60000;
  const minutes = String(wholeMinutes).padStart(2, "0");
  const wholeSeconds = Math.floor(remainingMilliseconds / 1000);
  const milliseconds = remainingMilliseconds % 1000;
  const secondsValue = includeMilliseconds
    ? `${String(wholeSeconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`
    : String(wholeSeconds).padStart(2, "0");
  return `${minutes}:${secondsValue}`;
}

export function formatClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const rounded = Math.floor(seconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const remaining = rounded % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  }
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

export function niceNumber(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const fraction = value / 10 ** exponent;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * 10 ** exponent;
}
