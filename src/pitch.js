/**
 * Monophonic F0 tracking in the browser.
 *
 * The detector uses YIN's cumulative mean normalized difference function with
 * FFT-based autocorrelation. It intentionally favours transparent, dependency-
 * free behaviour over perfect polyphonic transcription.
 */

export const DEFAULT_ANALYSIS_SAMPLE_RATE = 16000;

export const DEFAULT_PITCH_OPTIONS = Object.freeze({
  sampleRate: DEFAULT_ANALYSIS_SAMPLE_RATE,
  frameSize: 2048,
  hopSize: 320,
  minHz: 65,
  maxHz: 1100,
  threshold: 0.18,
  silenceRms: 0.003,
  minConfidence: 0.72,
});

export function detectPitch(samples, options = {}, onProgress = () => {}) {
  if (!(samples instanceof Float32Array)) {
    samples = new Float32Array(samples);
  }
  if (!samples.length) {
    throw new Error("The audio buffer is empty.");
  }

  const config = { ...DEFAULT_PITCH_OPTIONS, ...options };
  validateOptions(config);

  const {
    sampleRate,
    frameSize,
    hopSize,
    minHz,
    maxHz,
    threshold,
    silenceRms,
    minConfidence,
  } = config;

  const frameCount = Math.max(1, Math.ceil(samples.length / hopSize));
  const f0 = new Float32Array(frameCount);
  const confidence = new Float32Array(frameCount);
  const rms = new Float32Array(frameCount);
  f0.fill(Number.NaN);

  const fftSize = nextPowerOfTwo(frameSize * 2);
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxLag = Math.min(frameSize - 2, Math.ceil(sampleRate / minHz));
  const tauCount = maxLag + 1;

  const real = new Float64Array(fftSize);
  const imag = new Float64Array(fftSize);
  const power = new Float64Array(fftSize);
  const prefixEnergy = new Float64Array(frameSize + 1);
  const difference = new Float64Array(tauCount);
  const normalizedDifference = new Float64Array(tauCount);

  for (let frame = 0; frame < frameCount; frame += 1) {
    const center = frame * hopSize;
    const start = center - Math.floor(frameSize / 2);
    let energy = 0;

    for (let index = 0; index < frameSize; index += 1) {
      const sourceIndex = start + index;
      const value =
        sourceIndex >= 0 && sourceIndex < samples.length
          ? samples[sourceIndex]
          : 0;
      real[index] = value;
      imag[index] = 0;
      energy += value * value;
      prefixEnergy[index + 1] = energy;
    }
    for (let index = frameSize; index < fftSize; index += 1) {
      real[index] = 0;
      imag[index] = 0;
    }

    const frameRms = Math.sqrt(energy / frameSize);
    rms[frame] = frameRms;

    if (frameRms < silenceRms) {
      confidence[frame] = 0;
      reportProgress(frame, frameCount, onProgress);
      continue;
    }

    fft(real, imag, false);
    for (let index = 0; index < fftSize; index += 1) {
      power[index] = real[index] * real[index] + imag[index] * imag[index];
      real[index] = power[index];
      imag[index] = 0;
    }
    fft(real, imag, true);

    for (let tau = 0; tau <= maxLag; tau += 1) {
      const pairCount = frameSize - tau;
      const firstEnergy = prefixEnergy[pairCount];
      const secondEnergy = prefixEnergy[frameSize] - prefixEnergy[tau];
      const autocorrelation = real[tau];
      difference[tau] = Math.max(
        0,
        firstEnergy + secondEnergy - 2 * autocorrelation,
      );
    }

    normalizedDifference[0] = 1;
    let cumulative = 0;
    for (let tau = 1; tau <= maxLag; tau += 1) {
      cumulative += difference[tau];
      normalizedDifference[tau] =
        cumulative > 0 ? (difference[tau] * tau) / cumulative : 1;
    }

    const candidateLag = chooseYinLag(
      normalizedDifference,
      minLag,
      maxLag,
      threshold,
    );
    if (candidateLag < 0) {
      reportProgress(frame, frameCount, onProgress);
      continue;
    }

    const refinedLag = parabolicMinimum(
      normalizedDifference,
      candidateLag,
      minLag,
      maxLag,
    );
    const probability = clamp01(1 - normalizedDifference[candidateLag]);
    confidence[frame] = probability;

    if (probability >= minConfidence) {
      const hz = sampleRate / refinedLag;
      if (hz >= minHz && hz <= maxHz) {
        f0[frame] = hz;
      }
    }

    reportProgress(frame, frameCount, onProgress);
  }

  medianSmoothF0(f0, 5);
  removeShortVoicedRuns(f0, 3);
  onProgress(1);

  return {
    f0,
    confidence,
    rms,
    frameCount,
    hopSec: hopSize / sampleRate,
    sampleRate,
    frameSize,
    minHz,
    maxHz,
    duration: samples.length / sampleRate,
  };
}

export function fft(real, imag, inverse) {
  const size = real.length;
  if (size !== imag.length || (size & (size - 1)) !== 0) {
    throw new Error("FFT arrays must have the same power-of-two length.");
  }

  for (let index = 1, reversed = 0; index < size; index += 1) {
    let bit = size >> 1;
    while (reversed & bit) {
      reversed ^= bit;
      bit >>= 1;
    }
    reversed ^= bit;
    if (index < reversed) {
      [real[index], real[reversed]] = [real[reversed], real[index]];
      [imag[index], imag[reversed]] = [imag[reversed], imag[index]];
    }
  }

  for (let length = 2; length <= size; length <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / length;
    const stepReal = Math.cos(angle);
    const stepImag = Math.sin(angle);
    const half = length >> 1;

    for (let start = 0; start < size; start += length) {
      let twiddleReal = 1;
      let twiddleImag = 0;
      for (let offset = 0; offset < half; offset += 1) {
        const evenIndex = start + offset;
        const oddIndex = evenIndex + half;
        const oddReal =
          real[oddIndex] * twiddleReal - imag[oddIndex] * twiddleImag;
        const oddImag =
          real[oddIndex] * twiddleImag + imag[oddIndex] * twiddleReal;

        real[oddIndex] = real[evenIndex] - oddReal;
        imag[oddIndex] = imag[evenIndex] - oddImag;
        real[evenIndex] += oddReal;
        imag[evenIndex] += oddImag;

        const nextReal =
          twiddleReal * stepReal - twiddleImag * stepImag;
        twiddleImag =
          twiddleReal * stepImag + twiddleImag * stepReal;
        twiddleReal = nextReal;
      }
    }
  }

  if (inverse) {
    for (let index = 0; index < size; index += 1) {
      real[index] /= size;
      imag[index] /= size;
    }
  }
}

export function nextPowerOfTwo(value) {
  let result = 1;
  while (result < value) result <<= 1;
  return result;
}

function chooseYinLag(values, minLag, maxLag, threshold) {
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    const value = values[lag];
    const previous = values[lag - 1];
    const next = values[lag + 1] ?? Number.POSITIVE_INFINITY;
    if (value < threshold && value <= previous && value <= next) {
      return lag;
    }
  }

  let bestLag = -1;
  let bestValue = 0.32;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    if (values[lag] < bestValue) {
      bestValue = values[lag];
      bestLag = lag;
    }
  }
  return bestLag;
}

function parabolicMinimum(values, index, min, max) {
  if (index <= min || index >= max) return index;

  const left = values[index - 1];
  const center = values[index];
  const right = values[index + 1];
  const denominator = left - 2 * center + right;
  if (!Number.isFinite(denominator) || Math.abs(denominator) < 1e-12) {
    return index;
  }

  const offset = (0.5 * (left - right)) / denominator;
  return index + Math.max(-0.5, Math.min(0.5, offset));
}

function medianSmoothF0(f0, radius) {
  const source = f0.slice();
  const neighbors = [];

  for (let index = 0; index < source.length; index += 1) {
    if (!Number.isFinite(source[index])) continue;
    neighbors.length = 0;

    for (
      let neighbor = Math.max(0, index - radius);
      neighbor <= Math.min(source.length - 1, index + radius);
      neighbor += 1
    ) {
      if (Number.isFinite(source[neighbor])) {
        neighbors.push(source[neighbor]);
      }
    }

    if (neighbors.length >= 3) {
      neighbors.sort((a, b) => a - b);
      f0[index] = neighbors[(neighbors.length - 1) >> 1];
    }
  }
}

function removeShortVoicedRuns(f0, minimumFrames) {
  let start = 0;
  while (start < f0.length) {
    if (!Number.isFinite(f0[start])) {
      start += 1;
      continue;
    }

    let end = start;
    while (end + 1 < f0.length && Number.isFinite(f0[end + 1])) {
      end += 1;
    }
    if (end - start + 1 < minimumFrames) {
      f0.fill(Number.NaN, start, end + 1);
    }
    start = end + 1;
  }
}

function validateOptions(options) {
  const { sampleRate, frameSize, hopSize, minHz, maxHz, threshold } = options;
  if (!Number.isFinite(sampleRate) || sampleRate < 4000) {
    throw new Error("Analysis sample rate must be at least 4000 Hz.");
  }
  if (!Number.isInteger(frameSize) || (frameSize & (frameSize - 1)) !== 0) {
    throw new Error("Frame size must be a power of two.");
  }
  if (!Number.isInteger(hopSize) || hopSize < 1 || hopSize >= frameSize) {
    throw new Error("Hop size must be a positive integer below frame size.");
  }
  if (!(minHz > 0) || !(maxHz > minHz) || maxHz >= sampleRate / 2) {
    throw new Error("Invalid pitch range.");
  }
  if (!(threshold > 0) || threshold > 1) {
    throw new Error("YIN threshold must be between 0 and 1.");
  }
}

function reportProgress(frame, frameCount, onProgress) {
  if (frame % 25 !== 0 && frame !== frameCount - 1) return;
  onProgress((frame + 1) / frameCount);
}

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}
