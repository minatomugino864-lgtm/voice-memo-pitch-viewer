import { DEFAULT_ANALYSIS_SAMPLE_RATE } from "./pitch.js";
import { readMp4AacTiming } from "./mp4.js";

export const MAX_FILE_BYTES = 180 * 1024 * 1024;
export const MAX_DURATION_SECONDS = 30 * 60;
export const SUPPORTED_AUDIO_EXTENSIONS = [".m4a", ".wav", ".mp3"];

export class AudioDecodeError extends Error {
  constructor(message) {
    super(message);
    this.name = "AudioDecodeError";
  }
}

export function isSupportedAudioFile(file) {
  const name = file?.name?.toLowerCase() || "";
  return SUPPORTED_AUDIO_EXTENSIONS.some((extension) => name.endsWith(extension));
}

export function validateAudioFile(file) {
  if (!file) {
    throw new AudioDecodeError("没有选择文件。");
  }
  if (!isSupportedAudioFile(file)) {
    throw new AudioDecodeError("请选择 M4A、WAV 或 MP3 音频文件。");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new AudioDecodeError("文件超过 180 MB。请先裁剪或压缩录音后再试。");
  }
}

export async function decodeAudioFile(file) {
  validateAudioFile(file);

  const OfflineAudioContextClass =
    window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineAudioContextClass) {
    throw new AudioDecodeError("当前浏览器不支持 Web Audio。请使用最新版 Chrome、Edge 或 Safari。");
  }

  const decodeContext = new OfflineAudioContextClass(
    1,
    1,
    DEFAULT_ANALYSIS_SAMPLE_RATE,
  );
  let decoded;
  let mp4Timing = null;

  try {
    const bytes = await file.arrayBuffer();
    mp4Timing = readMp4AacTiming(bytes);
    decoded = await decodeContext.decodeAudioData(bytes);
  } catch (error) {
    const hint =
      file.name.toLowerCase().endsWith(".m4a")
        ? "如果文件来自 iCloud 语音备忘录，请先确认它已完整下载。"
        : "文件可能损坏，或使用了浏览器不支持的编码。";
    throw new AudioDecodeError(`无法解码这段音频。${hint}`, { cause: error });
  }

  if (!decoded.length || decoded.duration <= 0) {
    throw new AudioDecodeError("音频中没有可读取的采样。");
  }
  if (decoded.duration > MAX_DURATION_SECONDS) {
    throw new AudioDecodeError("音频超过 30 分钟。请分段后分别分析。");
  }

  try {
    let samples = mixToMono(decoded);
    const prepared = applyImplicitMp4Priming(
      samples,
      decoded.sampleRate,
      mp4Timing,
    );
    samples = prepared.samples;

    return {
      samples,
      sampleRate: decoded.sampleRate,
      duration: samples.length / decoded.sampleRate,
      mediaDuration: decoded.duration,
      playbackOffset: prepared.playbackOffset,
      channels: decoded.numberOfChannels,
      waveform: buildWaveform(samples, 640),
    };
  } catch (error) {
    throw new AudioDecodeError("无法将音频准备为分析信号。", { cause: error });
  }
}

export function applyImplicitMp4Priming(samples, sampleRate, timing) {
  const primingSamples = Math.round(
    ((timing?.implicitPrimingSamples || 0) * sampleRate) /
      (timing?.sampleRate || sampleRate),
  );
  const expectedFullSamples =
    ((timing?.declaredSampleCount || 0) * sampleRate) /
    (timing?.sampleRate || sampleRate);
  const decodedIncludesPriming =
    primingSamples > 0 &&
    samples.length >= expectedFullSamples - 2 &&
    primingSamples < samples.length;

  if (!decodedIncludesPriming) {
    return { samples, playbackOffset: 0 };
  }

  return {
    samples: samples.slice(primingSamples),
    playbackOffset: primingSamples / sampleRate,
  };
}

function mixToMono(audioBuffer) {
  const channels = audioBuffer.numberOfChannels;
  const length = audioBuffer.length;

  if (channels === 1) {
    return audioBuffer.getChannelData(0).slice();
  }

  const mono = new Float32Array(length);
  for (let channel = 0; channel < channels; channel += 1) {
    const samples = audioBuffer.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      mono[index] += samples[index] / channels;
    }
  }
  return mono;
}

export function buildWaveform(samples, bins = 600) {
  const peaks = new Float32Array(Math.max(1, bins));
  const stride = Math.max(1, Math.floor(samples.length / peaks.length));

  for (let bin = 0; bin < peaks.length; bin += 1) {
    const start = bin * stride;
    const end = Math.min(samples.length, start + stride);
    let peak = 0;
    for (let index = start; index < end; index += 1) {
      peak = Math.max(peak, Math.abs(samples[index]));
    }
    peaks[bin] = peak;
  }

  const max = peaks.reduce((value, peak) => Math.max(value, peak), 0);
  if (max > 0) {
    for (let index = 0; index < peaks.length; index += 1) {
      peaks[index] /= max;
    }
  }
  return peaks;
}

export function createDemoFile() {
  const sampleRate = 24000;
  const duration = 8.8;
  const sampleCount = Math.floor(sampleRate * duration);
  const samples = new Float32Array(sampleCount);
  const notes = [
    { start: 0.25, end: 1.1, hz: 220, drift: -5 },
    { start: 1.3, end: 2.15, hz: 261.63, drift: 7 },
    { start: 2.35, end: 3.25, hz: 329.63, drift: 2 },
    { start: 3.5, end: 4.5, hz: 293.66, drift: -8 },
    { start: 4.8, end: 5.65, hz: 246.94, drift: 4 },
    { start: 5.85, end: 6.8, hz: 196, drift: -3 },
    { start: 7.05, end: 8.45, hz: 261.63, drift: 1 },
  ];

  for (const note of notes) {
    const start = Math.floor(note.start * sampleRate);
    const end = Math.floor(note.end * sampleRate);
    const noteDuration = (end - start) / sampleRate;
    let phase = 0;

    for (let index = start; index < end; index += 1) {
      const localTime = (index - start) / sampleRate;
      const progress = localTime / noteDuration;
      const attack = Math.min(1, progress / 0.09);
      const release = Math.min(1, (1 - progress) / 0.16);
      const envelope = Math.max(0, Math.min(attack, release));
      const vibrato = 1 + 0.0035 * Math.sin(2 * Math.PI * 5.1 * localTime);
      const glide =
        note.hz * 2 ** ((note.drift * progress) / 1200) * vibrato;
      phase += (2 * Math.PI * glide) / sampleRate;

      const harmonic =
        Math.sin(phase) +
        0.32 * Math.sin(phase * 2 + 0.2) +
        0.16 * Math.sin(phase * 3 + 0.7) +
        0.06 * Math.sin(phase * 5 + 0.1);
      const breath =
        0.018 *
        Math.sin(2 * Math.PI * 1870 * localTime) *
        Math.sin(2 * Math.PI * 0.7 * localTime);
      samples[index] += 0.21 * envelope * (harmonic + breath);
    }
  }

  const wav = encodeWav(samples, sampleRate);
  return new File([wav], "pitch-viewer-demo.wav", { type: "audio/wav" });
}

export function encodeWav(samples, sampleRate) {
  const bytesPerSample = 2;
  const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + samples.length * bytesPerSample, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, samples.length * bytesPerSample, true);

  let offset = 44;
  for (const sample of samples) {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true,
    );
    offset += 2;
  }

  return buffer;
}

function writeAscii(view, offset, text) {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}
