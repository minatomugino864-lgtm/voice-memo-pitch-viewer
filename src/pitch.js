/**
 * Dependency-free probabilistic YIN (pYIN-style) pitch tracking.
 *
 * This detector follows the structure of librosa.pyin:
 * 1. build a cumulative-mean normalized YIN function for every frame;
 * 2. derive multiple pitch candidates and their probabilities;
 * 3. decode the most plausible voiced/unvoiced path with continuity-aware
 *    Viterbi decoding.
 *
 * Audio is analysed at its decoded sample rate. A frame of 2048 samples and a
 * hop of 512 samples match the original desktop implementation.
 */

export const DEFAULT_ANALYSIS_SAMPLE_RATE = 48000;

export const DEFAULT_PITCH_OPTIONS = Object.freeze({
  sampleRate: DEFAULT_ANALYSIS_SAMPLE_RATE,
  frameSize: 2048,
  hopSize: 512,
  minHz: 65,
  maxHz: 1100,
  silenceRms: 0.0008,
  maxCandidates: 12,
  noTroughProbability: 0.01,
  switchProbability: 0.01,
  voicedSwitchProbability: 0.0003,
  maxTransitionRate: 35.92,
  resolution: 0.1,
  silenceFloorPercentile: 0.2,
  silenceFloorMultiplier: 0,
});

const N_THRESHOLDS = 100;
const BOLTZMANN_LAMBDA = 2;
const PARABOLIC_RADIUS = 0.5;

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
    silenceRms,
    maxCandidates,
    noTroughProbability,
    switchProbability,
    voicedSwitchProbability,
    maxTransitionRate,
    resolution,
    silenceFloorPercentile,
    silenceFloorMultiplier,
  } = config;

  const frameCount = Math.max(1, Math.ceil(samples.length / hopSize));
  const minPeriod = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxPeriod = Math.min(
    Math.max(minPeriod + 2, Math.ceil(sampleRate / minHz)),
    frameSize - 1,
  );
  const fftSize = nextPowerOfTwo(frameSize * 2);
  const betaProbabilities = makeBetaBinProbabilities();
  const boltzmannCache = new Map();

  const real = new Float64Array(fftSize);
  const imag = new Float64Array(fftSize);
  const prefixEnergy = new Float64Array(frameSize + 1);
  const difference = new Float64Array(maxPeriod + 1);
  const yin = new Float32Array(maxPeriod - minPeriod + 1);
  const frames = new Array(frameCount);
  const rmsValues = new Float32Array(frameCount);

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const center = frameIndex * hopSize;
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
    rmsValues[frameIndex] = frameRms;

    fft(real, imag, false);
    for (let index = 0; index < fftSize; index += 1) {
      const power = real[index] * real[index] + imag[index] * imag[index];
      real[index] = power;
      imag[index] = 0;
    }
    fft(real, imag, true);

    const autocorrelationZero = real[0];
    for (let lag = 1; lag <= maxPeriod; lag += 1) {
      // This is the same difference-function form used by librosa/pYIN.
      difference[lag] =
        2 * (autocorrelationZero - real[lag]) - prefixEnergy[lag];
    }

    yin.fill(0);
    let cumulativeDifference = 0;
    for (let lag = 1; lag <= maxPeriod; lag += 1) {
      cumulativeDifference += difference[lag];
      if (lag >= minPeriod) {
        const cumulativeMean = cumulativeDifference / lag;
        yin[lag - minPeriod] =
          cumulativeMean > 1e-15 ? difference[lag] / cumulativeMean : 0;
      }
    }

    const candidates = findCandidates(
      yin,
      minPeriod,
      sampleRate,
      minHz,
      maxHz,
      noTroughProbability,
      betaProbabilities,
      boltzmannCache,
    );

    const totalCandidateProbability = Math.min(
      1,
      candidates.reduce((sum, candidate) => sum + candidate.probability, 0),
    );
    candidates.sort((a, b) => b.probability - a.probability);
    frames[frameIndex] = {
      candidates: candidates.slice(0, maxCandidates),
      probability: totalCandidateProbability,
      rms: frameRms,
    };

    reportProgress(frameIndex, frameCount, 0.82, onProgress);
  }

  const noiseFloor = percentile(rmsValues, silenceFloorPercentile);
  const silenceThreshold = Math.max(
    silenceRms,
    noiseFloor * silenceFloorMultiplier,
  );
  for (const frame of frames) {
    if (frame.rms < silenceThreshold) {
      frame.candidates = [];
      frame.probability = 0;
    }
  }

  const pitchBins =
    Math.floor(12 * (1 / resolution) * Math.log2(maxHz / minHz)) + 1;
  const hopSec = hopSize / sampleRate;
  const maxStepSemitones = Math.max(
    0.75,
    (Math.round(maxTransitionRate * 12 * hopSec) * (1 / resolution) + 1) /
      (2 * (1 / resolution)),
  );
  const switchLog = Math.log(voicedSwitchProbability);
  const stayVoicedLog = Math.log(1 - switchProbability);
  const stayUnvoicedLog = Math.log(1 - switchProbability);
  const stride = maxCandidates + 1;
  const backPointers = new Uint8Array(frameCount * stride).fill(255);
  const path = new Uint8Array(frameCount);

  let previousScores = null;
  let previousHz = null;

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const frame = frames[frameIndex];
    const candidates = frame.candidates;
    const stateCount = candidates.length + 1;
    const scores = new Float64Array(stateCount);
    const unvoicedEmission = Math.log(
      Math.max(1e-9, (1 - frame.probability) / pitchBins),
    );

    let bestUnvoicedScore = Number.NEGATIVE_INFINITY;
    let bestUnvoicedBack = 255;

    if (!previousScores) {
      scores[0] = unvoicedEmission;
    } else {
      for (let previousState = 0; previousState < previousScores.length; previousState += 1) {
        const transition =
          previousState === 0 ? stayUnvoicedLog : switchLog;
        const score =
          previousScores[previousState] + transition + unvoicedEmission;
        if (score > bestUnvoicedScore) {
          bestUnvoicedScore = score;
          bestUnvoicedBack = previousState;
        }
      }
      scores[0] = bestUnvoicedScore;
      backPointers[frameIndex * stride] = bestUnvoicedBack;
    }

    for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex += 1) {
      const candidate = candidates[candidateIndex];
      const emission = Math.log(Math.max(1e-9, candidate.probability));
      let bestScore = Number.NEGATIVE_INFINITY;
      let bestBack = 255;

      if (!previousScores) {
        bestScore = emission;
      } else {
        for (let previousState = 0; previousState < previousScores.length; previousState += 1) {
          let transition;
          if (previousState === 0) {
            transition = switchLog;
          } else {
            const previousFrequency = previousHz[previousState - 1];
            const deltaSemitones = Math.abs(
              12 * Math.log2(candidate.hz / previousFrequency),
            );
            if (deltaSemitones > maxStepSemitones) continue;
            transition =
              stayVoicedLog +
              Math.log(
                Math.max(
                  1e-6,
                  1 - deltaSemitones / (maxStepSemitones + 0.6),
                ),
              );
          }

          const score =
            previousScores[previousState] + transition + emission;
          if (score > bestScore) {
            bestScore = score;
            bestBack = previousState;
          }
        }
      }

      scores[candidateIndex + 1] = bestScore;
      backPointers[frameIndex * stride + candidateIndex + 1] = bestBack;
    }

    previousScores = scores;
    previousHz = new Float32Array(candidates.length);
    for (let index = 0; index < candidates.length; index += 1) {
      previousHz[index] = candidates[index].hz;
    }
    reportProgress(frameIndex, frameCount, 0.18, onProgress, 0.82);
  }

  let finalState = 0;
  for (let state = 1; state < previousScores.length; state += 1) {
    if (previousScores[state] > previousScores[finalState]) finalState = state;
  }

  let state = finalState;
  for (let frameIndex = frameCount - 1; frameIndex >= 0; frameIndex -= 1) {
    path[frameIndex] = state;
    const back = backPointers[frameIndex * stride + state];
    if (back === 255) break;
    state = back;
  }

  const f0 = new Float32Array(frameCount);
  const confidence = new Float32Array(frameCount);
  const rms = new Float32Array(frameCount);
  f0.fill(Number.NaN);

  for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
    const frame = frames[frameIndex];
    rms[frameIndex] = frame.rms;
    const stateForFrame = path[frameIndex];
    if (stateForFrame === 0) continue;
    const candidate = frame.candidates[stateForFrame - 1];
    if (!candidate) continue;
    f0[frameIndex] = candidate.hz;
    confidence[frameIndex] = clamp01(1 - candidate.cmnd);
  }

  onProgress(1);

  return {
    f0,
    confidence,
    rms,
    frameCount,
    hopSec,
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

function findCandidates(
  yin,
  minPeriod,
  sampleRate,
  minHz,
  maxHz,
  noTroughProbability,
  betaProbabilities,
  boltzmannCache,
) {
  const troughs = [];
  for (let index = 0; index < yin.length; index += 1) {
    if (index === 0) {
      if (yin[0] < yin[1]) troughs.push(0);
    } else if (
      index < yin.length - 1 &&
      yin[index] < yin[index - 1] &&
      yin[index] <= yin[index + 1]
    ) {
      troughs.push(index);
    }
  }
  if (!troughs.length) return [];

  let globalMinimum = troughs[0];
  for (const index of troughs) {
    if (yin[index] < yin[globalMinimum]) globalMinimum = index;
  }

  const candidates = [];

  for (let thresholdIndex = 0; thresholdIndex < N_THRESHOLDS; thresholdIndex += 1) {
    const threshold = (thresholdIndex + 1) / N_THRESHOLDS;
    const eligible = [];
    for (const index of troughs) {
      if (yin[index] < threshold) eligible.push(index);
    }
    const betaProbability = betaProbabilities[thresholdIndex];

    if (eligible.length === 0) {
      continue;
    }

    const normalization = boltzmannNormalization(
      eligible.length - 1,
      boltzmannCache,
    );
    for (let rank = 0; rank < eligible.length; rank += 1) {
      const prior = Math.exp(-BOLTZMANN_LAMBDA * rank) / normalization;
      addCandidate(
        candidates,
        eligible[rank],
        yin,
        minPeriod,
        sampleRate,
        minHz,
        maxHz,
        betaProbability * prior,
      );
    }
  }

  let thresholdsAtOrBelowMinimum = 0;
  for (let thresholdIndex = 0; thresholdIndex < N_THRESHOLDS; thresholdIndex += 1) {
    if (yin[globalMinimum] >= (thresholdIndex + 1) / N_THRESHOLDS) {
      thresholdsAtOrBelowMinimum += 1;
    }
  }
  let noTroughMass = 0;
  for (let index = 0; index < thresholdsAtOrBelowMinimum; index += 1) {
    noTroughMass += betaProbabilities[index];
  }
  if (noTroughMass > 0) {
    addCandidate(
      candidates,
      globalMinimum,
      yin,
      minPeriod,
      sampleRate,
      minHz,
      maxHz,
      noTroughProbability * noTroughMass,
    );
  }

  return candidates;
}

function addCandidate(
  candidates,
  lagIndex,
  yin,
  minPeriod,
  sampleRate,
  minHz,
  maxHz,
  probability,
) {
  if (!(probability > 0)) return;

  let shift = 0;
  if (lagIndex > 0 && lagIndex < yin.length - 1) {
    const left = yin[lagIndex - 1];
    const center = yin[lagIndex];
    const right = yin[lagIndex + 1];
    const denominator = left - 2 * center + right;
    if (Math.abs(denominator) > 1e-12) {
      shift = clamp(
        (0.5 * (left - right)) / denominator,
        -PARABOLIC_RADIUS,
        PARABOLIC_RADIUS,
      );
    }
  }

  const period = minPeriod + lagIndex + shift;
  const hz = sampleRate / period;
  if (hz < minHz || hz > maxHz) return;

  const duplicate = candidates.find(
    (candidate) => Math.abs(Math.log2(candidate.hz / hz)) < 0.004,
  );
  if (duplicate) {
    duplicate.probability += probability;
  } else {
    candidates.push({
      hz,
      probability,
      cmnd: Math.max(0, yin[lagIndex]),
    });
  }
}

function makeBetaBinProbabilities() {
  const probabilities = new Float64Array(N_THRESHOLDS);
  let previous = 0;
  for (let index = 0; index < N_THRESHOLDS; index += 1) {
    const threshold = (index + 1) / N_THRESHOLDS;
    const complement = 1 - threshold;
    const cumulative =
      1 - 19 * complement ** 18 + 18 * complement ** 19;
    probabilities[index] = Math.max(0, cumulative - previous);
    previous = cumulative;
  }
  return probabilities;
}

function boltzmannNormalization(maxRank, cache) {
  let value = cache.get(maxRank);
  if (value) return value;
  value = 0;
  for (let rank = 0; rank <= maxRank; rank += 1) {
    value += Math.exp(-BOLTZMANN_LAMBDA * rank);
  }
  cache.set(maxRank, value);
  return value;
}

function percentile(values, fraction) {
  if (!values.length) return 0;
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
}

function validateOptions(options) {
  const {
    sampleRate,
    frameSize,
    hopSize,
    minHz,
    maxHz,
    resolution,
    switchProbability,
    voicedSwitchProbability,
    silenceFloorPercentile,
    silenceFloorMultiplier,
  } = options;
  if (!Number.isFinite(sampleRate) || sampleRate < 4000) {
    throw new Error("Analysis sample rate must be at least 4000 Hz.");
  }
  if (!(frameSize > 16) || hopSize < 1 || hopSize >= frameSize) {
    throw new Error("Invalid frame or hop size.");
  }
  if (!(minHz > 0) || !(maxHz > minHz) || maxHz >= sampleRate / 2) {
    throw new Error("Invalid pitch range.");
  }
  if (!(resolution > 0) || resolution > 0.5) {
    throw new Error("Pitch resolution must be between 0 and 0.5 semitones.");
  }
  if (!(switchProbability > 0) || switchProbability >= 1) {
    throw new Error("Voicing switch probability must be between 0 and 1.");
  }
  if (!(voicedSwitchProbability > 0) || voicedSwitchProbability >= 1) {
    throw new Error("Pitch switch probability must be between 0 and 1.");
  }
  if (!(silenceFloorPercentile >= 0) || silenceFloorPercentile > 1) {
    throw new Error("Silence floor percentile must be between 0 and 1.");
  }
  if (!(silenceFloorMultiplier >= 0) || !Number.isFinite(silenceFloorMultiplier)) {
    throw new Error("Silence floor multiplier must be a finite non-negative number.");
  }
}

function reportProgress(
  frame,
  frameCount,
  interval,
  onProgress,
  offset = 0,
) {
  if (frame % 50 !== 0 && frame !== frameCount - 1) return;
  onProgress(offset + ((frame + 1) / frameCount) * interval);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value) {
  return clamp(value, 0, 1);
}
