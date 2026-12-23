export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds - Math.floor(seconds)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatTimeShort(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function normalizeTrackKey(track) {
  if (!track) return '';
  if (track.id) return String(track.id);
  if (track.path) return `local:${track.path}`;
  return `${track.artist || 'unknown'}::${track.title || 'untitled'}`;
}

/**
 * Detect BPM and first beat offset from decoded waveform peaks using
 * positive onset energy autocorrelation + beat-grid phase cross-correlation.
 */
export function analyzeBpmAndPhase(peaks, duration) {
  if (!peaks || peaks.length < 128 || !Number.isFinite(duration) || duration < 8) {
    return { bpm: 124.0, beatOffset: 0 };
  }

  const hopSec = duration / peaks.length;
  const n = peaks.length;

  // Positive flux onset envelope
  const onsets = new Float32Array(n);
  let mean = 0;
  for (let i = 1; i < n; i++) {
    const diff = peaks[i] - peaks[i - 1];
    const v = diff > 0 ? diff * peaks[i] : 0;
    onsets[i] = v;
    mean += v;
  }
  mean /= n;

  // Emphasize peaks above average energy
  for (let i = 0; i < n; i++) {
    onsets[i] = onsets[i] > mean * 1.15 ? onsets[i] - mean : 0;
  }

  // Test BPMs from 72 to 176 via lag autocorrelation
  const minLag = Math.max(1, Math.floor((60 / 176) / hopSec));
  const maxLag = Math.min(Math.floor(n / 4), Math.ceil((60 / 72) / hopSec));
  const sampleLen = Math.min(n - maxLag, 1800);

  let bestBpm = 124.0;
  let bestScore = -1;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let score = 0;
    for (let i = 0; i < sampleLen; i++) {
      score += onsets[i] * onsets[i + lag];
    }
    const candidateBpm = 60 / (lag * hopSec);
    // Slight perceptual weighting favoring common DJ range (92–148 BPM)
    const weight =
      candidateBpm >= 92 && candidateBpm <= 148
        ? 1.15
        : candidateBpm >= 80 && candidateBpm <= 160
        ? 1.0
        : 0.86;
    const weighted = score * weight;
    if (weighted > bestScore) {
      bestScore = weighted;
      bestBpm = candidateBpm;
    }
  }

  if (!Number.isFinite(bestBpm) || bestBpm <= 0) {
    return { bpm: 124.0, beatOffset: 0 };
  }
  while (bestBpm < 82) bestBpm *= 2;
  while (bestBpm > 165) bestBpm /= 2;
  bestBpm = Math.round(bestBpm * 10) / 10;

  // Find best downbeat offset within first beat interval
  const secPerBeat = 60 / bestBpm;
  const lagSamples = Math.max(1, Math.round(secPerBeat / hopSec));
  let bestOffsetIdx = 0;
  let bestPhaseScore = -1;
  for (let offset = 0; offset < lagSamples; offset++) {
    let s = 0;
    let count = 0;
    for (let idx = offset; idx < n && count < 64; idx += lagSamples) {
      s += onsets[idx];
      count++;
    }
    if (s > bestPhaseScore) {
      bestPhaseScore = s;
      bestOffsetIdx = offset;
    }
  }

  return {
    bpm: bestBpm,
    beatOffset: bestOffsetIdx * hopSec,
  };
}

export function estimateBpmFromPeaks(peaks, duration) {
  return analyzeBpmAndPhase(peaks, duration).bpm;
}

const CAMELOT_KEYS = [
  '1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B',
  '5A', '5B', '6A', '6B', '7A', '7B', '8A', '8B',
  '9A', '9B', '10A', '10B', '11A', '11B', '12A', '12B',
];

export function estimateMusicalKey(seedStr) {
  if (!seedStr) return '';
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return CAMELOT_KEYS[(h >>> 0) % CAMELOT_KEYS.length];
}

export function generateFallbackPeaks(seedStr, length = 900) {
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const rand = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    return ((seed ^= seed >>> 16) >>> 0) / 4294967296;
  };

  const peaks = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const pos = i / length;
    const envelope = Math.sin(pos * Math.PI) * 0.45 + 0.55;
    const beat = Math.abs(Math.sin(pos * Math.PI * 140)) > 0.78 ? 0.35 : 0;
    const noise = rand() * 0.55;
    peaks[i] = clamp((noise + beat) * envelope, 0.08, 0.98);
  }
  return peaks;
}
