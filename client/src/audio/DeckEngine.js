import {
  analyzeBpmAndPhase,
  clamp,
  estimateMusicalKey,
  generateFallbackPeaks,
  normalizeTrackKey,
} from '../utils/format';

const HOT_CUES_STORAGE_KEY_V2 = 'vdj_lastwave_hotcues_v2';
const HOT_CUES_STORAGE_KEY_V1 = 'vdj_lastwave_hotcues_v1';
const TRACK_TRIMS_STORAGE_KEY = 'vdj_track_trims_v1';
const NUM_HOT_CUES = 8;
const STEM_KEYS = ['vocals', 'drums', 'bass', 'other'];

function readAllTrims() {
  try {
    const raw = localStorage.getItem(TRACK_TRIMS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllTrims(map) {
  try {
    localStorage.setItem(TRACK_TRIMS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function emptyHotCues() {
  return Array(NUM_HOT_CUES).fill(null);
}

function readAllHotCues() {
  try {
    const rawV2 = localStorage.getItem(HOT_CUES_STORAGE_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      return parsed && typeof parsed === 'object' ? parsed : {};
    }
    const rawV1 = localStorage.getItem(HOT_CUES_STORAGE_KEY_V1);
    if (rawV1) {
      const parsed = JSON.parse(rawV1);
      return parsed && typeof parsed === 'object' ? parsed : {};
    }
    return {};
  } catch {
    return {};
  }
}

function writeAllHotCues(map) {
  try {
    localStorage.setItem(HOT_CUES_STORAGE_KEY_V2, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function dbForKnob(value) {
  return value <= 0 ? value * 24 : value * 12;
}

/** Generate a smooth synthetic stereo impulse response for Master Mix FX Reverb */
function createReverbImpulse(ctx, durationSec = 2.1, decay = 2.6) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

class DeckChannel {
  constructor(id, ctx, masterInput, cueBusInput, onEvent) {
    this.id = id;
    this.ctx = ctx;
    this.masterInput = masterInput;
    this.cueBusInput = cueBusInput;
    this.onEvent = onEvent;

    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';

    // Key Lock (Master Tempo) enabled by default
    this.keyLock = true;
    this._applyKeyLock();

    this.source = ctx.createMediaElementSource(this.audio);

    // 3-band EQ
    this.eqHigh = ctx.createBiquadFilter();
    this.eqHigh.type = 'highshelf';
    this.eqHigh.frequency.value = 3200;
    this.eqHigh.gain.value = 0;

    this.eqMid = ctx.createBiquadFilter();
    this.eqMid.type = 'peaking';
    this.eqMid.frequency.value = 1000;
    this.eqMid.Q.value = 1.0;
    this.eqMid.gain.value = 0;

    this.eqLow = ctx.createBiquadFilter();
    this.eqLow.type = 'lowshelf';
    this.eqLow.frequency.value = 320;
    this.eqLow.gain.value = 0;

    // 1. FILTER FX (bipolar resonant lowpass / highpass with smooth center bypass)
    this.filterFx = ctx.createBiquadFilter();
    this.filterFx.type = 'allpass';
    this.filterFx.frequency.value = 1000;
    this.filterFx.Q.value = 0.7;

    // 2. ECHO / DELAY FX (beat-synced feedback delay: 3/4 dotted beat)
    this.echoInput = ctx.createGain();
    this.echoOutput = ctx.createGain();
    this.echoDry = ctx.createGain();
    this.echoWet = ctx.createGain();
    this.echoDelay = ctx.createDelay(2.0);
    this.echoFeedback = ctx.createGain();
    this.echoTone = ctx.createBiquadFilter();
    this.echoTone.type = 'lowpass';
    this.echoTone.frequency.value = 3600;

    this.echoDry.gain.value = 1;
    this.echoWet.gain.value = 0;
    this.echoDelay.delayTime.value = 0.36;
    this.echoFeedback.gain.value = 0.35;
    this.echoAmount = 0;

    this.echoInput.connect(this.echoDry);
    this.echoDry.connect(this.echoOutput);
    this.echoInput.connect(this.echoDelay);
    this.echoDelay.connect(this.echoTone);
    this.echoTone.connect(this.echoFeedback);
    this.echoFeedback.connect(this.echoDelay);
    this.echoTone.connect(this.echoWet);
    this.echoWet.connect(this.echoOutput);

    // 3. FLANGER FX (LFO-modulated 1ms–7ms delay sweep)
    this.flangerInput = ctx.createGain();
    this.flangerOutput = ctx.createGain();
    this.flangerDry = ctx.createGain();
    this.flangerWet = ctx.createGain();
    this.flangerDelay = ctx.createDelay(0.02);
    this.flangerFeedback = ctx.createGain();
    this.flangerLfo = ctx.createOscillator();
    this.flangerLfoDepth = ctx.createGain();

    this.flangerDry.gain.value = 1;
    this.flangerWet.gain.value = 0;
    // Center 4ms ± 3ms -> 1ms to 7ms sweep
    this.flangerDelay.delayTime.value = 0.004;
    this.flangerFeedback.gain.value = 0.45;
    this.flangerLfo.type = 'sine';
    this.flangerLfo.frequency.value = 0.45;
    this.flangerLfoDepth.gain.value = 0.003;

    this.flangerLfo.connect(this.flangerLfoDepth);
    this.flangerLfoDepth.connect(this.flangerDelay.delayTime);
    this.flangerLfo.start();

    this.flangerInput.connect(this.flangerDry);
    this.flangerDry.connect(this.flangerOutput);
    this.flangerInput.connect(this.flangerDelay);
    this.flangerDelay.connect(this.flangerFeedback);
    this.flangerFeedback.connect(this.flangerDelay);
    this.flangerDelay.connect(this.flangerWet);
    this.flangerWet.connect(this.flangerOutput);

    // 4. CUT / SLICER FX (rhythmic BPM-synced gain gate)
    this.cutGain = ctx.createGain();
    this.cutGain.gain.value = 1;
    this.cutAmount = 0;

    // 5. Square Signature SLOWED + REVERB per-deck stereo ConvolverNode
    this.deckReverbIn = ctx.createGain();
    this.deckReverbDry = ctx.createGain();
    this.deckReverbWet = ctx.createGain();
    this.deckReverbOut = ctx.createGain();
    this.deckReverbNode = ctx.createConvolver();
    this.deckReverbNode.buffer = createReverbImpulse(ctx, 2.8, 2.2);
    this.deckReverbDry.gain.value = 1;
    this.deckReverbWet.gain.value = 0;
    this.slowedReverb = false;

    this.deckReverbIn.connect(this.deckReverbDry);
    this.deckReverbDry.connect(this.deckReverbOut);
    this.deckReverbIn.connect(this.deckReverbNode);
    this.deckReverbNode.connect(this.deckReverbWet);
    this.deckReverbWet.connect(this.deckReverbOut);

    // Gain Trim knob (-12dB .. +12dB)
    this.trimGain = ctx.createGain();
    this.trimGain.gain.value = 1;

    // Channel volume fader
    this.channelGain = ctx.createGain();
    this.channelGain.gain.value = id === 'C' || id === 'D' ? 0.75 : 0.85;

    // Pre-fader Headphone Cue / PFL tap (heard even when volume fader is down!)
    this.pflTap = ctx.createGain();
    this.pflTap.gain.value = 0;
    this.pflEnabled = false;

    // Analyser for VU meters & real-time bass energy (Club Vibe)
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.72;
    this.timeData = new Uint8Array(this.analyser.frequencyBinCount);
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

    // Crossfader gain node + assignment ('A' | 'B' | 'THRU')
    this.crossfaderGain = ctx.createGain();
    this.crossfaderGain.gain.value = Math.SQRT1_2;
    this.crossfaderAssign = id === 'A' ? 'A' : id === 'B' ? 'B' : 'THRU';

    // Main dry bus & True 4-Track Stem Bus
    this.mainDryGain = ctx.createGain();
    this.mainDryGain.gain.value = 1;

    this.stemBusGain = ctx.createGain();
    this.stemBusGain.gain.value = 0;

    this.stemMode = false;
    this.stemState = {
      vocals: { level: 1, muted: false, solo: false },
      drums: { level: 1, muted: false, solo: false },
      bass: { level: 1, muted: false, solo: false },
      other: { level: 1, muted: false, solo: false },
    };
    this.stemNodes = {};
    STEM_KEYS.forEach((key) => {
      const a = new Audio();
      a.crossOrigin = 'anonymous';
      a.preload = 'auto';
      const src = ctx.createMediaElementSource(a);
      const gain = ctx.createGain();
      gain.gain.value = 1;
      src.connect(gain);
      gain.connect(this.stemBusGain);
      this.stemNodes[key] = { audio: a, source: src, gain };
    });

    // Signal Chain:
    // main:  source -> eqHigh -> eqMid -> eqLow -> mainDryGain -> filterFx
    // stems: (vocals + drums + bass + other) -> stemBusGain -> filterFx
    // shared: filterFx -> echo -> flanger -> cutGain -> trimGain -> [pflTap -> cueBus] & [channelGain -> analyser -> crossfaderGain -> masterInput]
    this.source.connect(this.eqHigh);
    this.eqHigh.connect(this.eqMid);
    this.eqMid.connect(this.eqLow);
    this.eqLow.connect(this.mainDryGain);
    this.mainDryGain.connect(this.filterFx);
    this.stemBusGain.connect(this.filterFx);
    this.filterFx.connect(this.echoInput);
    this.echoOutput.connect(this.flangerInput);
    this.flangerOutput.connect(this.cutGain);
    this.cutGain.connect(this.deckReverbIn);
    this.deckReverbOut.connect(this.trimGain);
    this.trimGain.connect(this.pflTap);
    this.pflTap.connect(this.cueBusInput);
    this.trimGain.connect(this.channelGain);
    this.channelGain.connect(this.analyser);
    this.analyser.connect(this.crossfaderGain);
    this.crossfaderGain.connect(this.masterInput);

    // Deck State
    this.track = null;
    this.trackKey = '';
    this.objectUrl = null;
    this.peaks = null;
    this.baseBpm = 0;
    this.beatOffset = 0;
    this.musicalKey = '';
    this.trimIn = null;
    this.trimOut = null;
    this.cuePoint = 0;
    this.hotCues = emptyHotCues();
    this.loopActive = false;
    this.loopLength = 4; // beats or seconds display value
    this.loopSeconds = 4; // actual loop duration in seconds
    this.loopStart = 0;
    this.rollSavedLoop = null;
    this.playbackRate = 1.0;

    // Slip Mode
    this.slipMode = false;
    this.slipAnchor = null;

    // Scrub, scratch, load-abort, & FX safety state
    this.wasPlayingBeforeScrub = false;
    this.loadVersion = 0;
    this.loadAbort = null;
    this.scratchTimer = null;
    this.echoOutTimers = [];
    this.isBraking = false;

    // Media listeners
    this._onLoadedMetadata = () => this._emitChange({ duration: this.duration });
    this._onPlay = () => this._emitChange({ isPlaying: true });
    this._onPlaying = () => this._emitChange({ isLoading: false, error: null, isPlaying: true });
    this._onWaiting = () => {
      if (this.track) this._emitChange({ isLoading: true });
    };
    this._onStalled = () => {
      if (this.track && this.isPlaying) this._emitChange({ isLoading: true });
    };
    this._onPause = () => this._emitChange({ isPlaying: false });
    this._onEnded = () => {
      if (this.loopActive) {
        this.audio.currentTime = this.loopStart;
        if (this.stemMode) {
          STEM_KEYS.forEach((k) => {
            const el = this.stemNodes[k].audio;
            if (el.src) {
              try {
                el.currentTime = this.loopStart;
              } catch {
                // ignore
              }
            }
          });
        }
        this.audio.play().catch(() => {});
      } else {
        if (this.stemMode) {
          STEM_KEYS.forEach((k) => this.stemNodes[k].audio.pause());
        }
        this._emitChange({ isPlaying: false, isLoading: false });
      }
    };
    this._onError = () => {
      // Ignore synthetic empty-src errors triggered when unloading or disposing
      if (!this.track || !this.audio.getAttribute('src')) return;
      const mediaErr = this.audio.error;
      const reasonMap = {
        1: 'Load aborted',
        2: 'Network error while streaming',
        3: 'Audio decode error',
        4: 'Unsupported audio stream or source unavailable',
      };
      const detail = mediaErr ? reasonMap[mediaErr.code] || `Code ${mediaErr.code}` : 'Stream error';
      this._emitChange({
        isLoading: false,
        error: `Deck ${this.id}: ${detail}`,
        isPlaying: false,
      });
    };
    this._onCanPlay = () => this._emitChange({ isLoading: false, error: null });

    this.audio.addEventListener('loadedmetadata', this._onLoadedMetadata);
    this.audio.addEventListener('play', this._onPlay);
    this.audio.addEventListener('playing', this._onPlaying);
    this.audio.addEventListener('waiting', this._onWaiting);
    this.audio.addEventListener('stalled', this._onStalled);
    this.audio.addEventListener('pause', this._onPause);
    this.audio.addEventListener('ended', this._onEnded);
    this.audio.addEventListener('error', this._onError);
    this.audio.addEventListener('canplay', this._onCanPlay);
  }

  get duration() {
    return Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
  }

  get currentTime() {
    return Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
  }

  get isPlaying() {
    return !this.audio.paused && !this.audio.ended;
  }

  get effectiveBpm() {
    return (this.baseBpm || 124.0) * this.playbackRate;
  }

  _applyKeyLock() {
    const applyTo = (el) => {
      if ('preservesPitch' in el) el.preservesPitch = this.keyLock;
      if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = this.keyLock;
      if ('mozPreservesPitch' in el) el.mozPreservesPitch = this.keyLock;
    };
    applyTo(this.audio);
    STEM_KEYS.forEach((k) => {
      if (this.stemNodes?.[k]?.audio) applyTo(this.stemNodes[k].audio);
    });
  }

  _cloneStemState() {
    return {
      vocals: { ...this.stemState.vocals },
      drums: { ...this.stemState.drums },
      bass: { ...this.stemState.bass },
      other: { ...this.stemState.other },
    };
  }

  _applyStemMix() {
    const anySolo = STEM_KEYS.some((k) => this.stemState[k].solo);
    const now = this.ctx.currentTime;
    STEM_KEYS.forEach((k) => {
      const s = this.stemState[k];
      const audible = anySolo ? s.solo && !s.muted : !s.muted;
      const targetGain = audible ? s.level : 0;
      this.stemNodes[k].gain.gain.setTargetAtTime(targetGain, now, 0.015);
    });
  }

  async loadStems(stemUrls) {
    if (!stemUrls || !this.track) return;
    const t = this.currentTime;
    const wasPlaying = this.isPlaying;

    await Promise.all(
      STEM_KEYS.map(
        (key) =>
          new Promise((resolve) => {
            const url = stemUrls[key];
            const el = this.stemNodes[key].audio;
            if (!url) return resolve();
            const onReady = () => {
              el.removeEventListener('canplay', onReady);
              el.removeEventListener('error', onReady);
              resolve();
            };
            el.addEventListener('canplay', onReady, { once: true });
            el.addEventListener('error', onReady, { once: true });
            el.src = url;
            el.playbackRate = this.playbackRate;
            el.load();
            setTimeout(resolve, 6000);
          })
      )
    );

    this._applyKeyLock();
    this.stemState = {
      vocals: { level: 1, muted: false, solo: false },
      drums: { level: 1, muted: false, solo: false },
      bass: { level: 1, muted: false, solo: false },
      other: { level: 1, muted: false, solo: false },
    };
    this.stemMode = true;
    this.mainDryGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    this.stemBusGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.02);
    // Reset analog EQ when switching into true stem mode
    this.eqHigh.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    this.eqMid.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    this.eqLow.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    this._applyStemMix();

    STEM_KEYS.forEach((key) => {
      const el = this.stemNodes[key].audio;
      try {
        el.currentTime = t;
      } catch {
        // ignore seek before ready
      }
      if (wasPlaying) el.play().catch(() => {});
    });

    this._emitChange({ stemMode: true, stemState: this._cloneStemState() });
  }

  disableStems() {
    if (!this.stemMode) return;
    this.stemMode = false;
    this.stemBusGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    this.mainDryGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.02);
    STEM_KEYS.forEach((k) => {
      const el = this.stemNodes[k].audio;
      el.pause();
      el.src = '';
    });
    this._emitChange({ stemMode: false, stemState: this._cloneStemState() });
  }

  toggleStemMute(key) {
    if (!this.stemState[key]) return;
    this.stemState[key].muted = !this.stemState[key].muted;
    this._applyStemMix();
    this._emitChange({ stemState: this._cloneStemState() });
  }

  toggleStemSolo(key) {
    if (!this.stemState[key]) return;
    this.stemState[key].solo = !this.stemState[key].solo;
    this._applyStemMix();
    this._emitChange({ stemState: this._cloneStemState() });
  }

  setStemLevelFromKnob(key, knobVal) {
    if (!this.stemState[key]) return;
    const v = clamp(knobVal, -1, 1);
    // -1 -> 0 (kill), 0 -> 1.0 (unity), +1 -> 1.45 (boost)
    const lin = v <= 0 ? 1 + v : 1 + v * 0.45;
    this.stemState[key].level = clamp(lin, 0, 1.5);
    this._applyStemMix();
  }

  _syncEchoDelayTime() {
    const bpm = this.effectiveBpm;
    // Dotted-eighth / 3/4 beat musical echo clamped within DelayNode buffer
    const delaySec = clamp((60 / Math.max(60, bpm)) * 0.75, 0.08, 1.8);
    this.echoDelay.delayTime.setTargetAtTime(delaySec, this.ctx.currentTime, 0.03);
  }

  _beginSlipAnchor() {
    if (!this.slipMode || this.slipAnchor) return;
    this.slipAnchor = {
      wallTime: performance.now(),
      trackTime: this.currentTime,
      rate: this.playbackRate,
      wasPlaying: this.isPlaying,
    };
  }

  _releaseSlipAnchor() {
    if (!this.slipAnchor) return;
    const anchor = this.slipAnchor;
    this.slipAnchor = null;
    if (this.slipMode && anchor.wasPlaying) {
      const elapsedSec = (performance.now() - anchor.wallTime) / 1000;
      const targetTime = anchor.trackTime + elapsedSec * anchor.rate;
      this.seek(targetTime);
      if (!this.isPlaying) {
        this.play();
      }
    }
  }

  _emitChange(patch = {}) {
    if (this.onEvent) {
      this.onEvent(this.id, {
        track: this.track,
        duration: this.duration,
        currentTime: this.currentTime,
        isPlaying: this.isPlaying,
        cuePoint: this.cuePoint,
        hotCues: [...this.hotCues],
        loopActive: this.loopActive,
        loopLength: this.loopLength,
        loopStart: this.loopStart,
        playbackRate: this.playbackRate,
        bpm: this.baseBpm ? Math.round(this.baseBpm * this.playbackRate * 10) / 10 : 0,
        baseBpm: this.baseBpm,
        beatOffset: this.beatOffset,
        musicalKey: this.musicalKey,
        trimIn: this.trimIn,
        trimOut: this.trimOut,
        keyLock: this.keyLock,
        slipMode: this.slipMode,
        slowedReverb: this.slowedReverb,
        pflEnabled: this.pflEnabled,
        crossfaderAssign: this.crossfaderAssign,
        stemMode: this.stemMode,
        stemState: this._cloneStemState(),
        peaks: this.peaks,
        ...patch,
      });
    }
  }

  async _ensureResumed() {
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // ignore
      }
    }
  }

  _abortPendingLoad() {
    if (this.loadAbort) {
      try {
        this.loadAbort.abort();
      } catch {
        // ignore
      }
      this.loadAbort = null;
    }
  }

  _cancelEchoOut() {
    if (this.echoOutTimers.length > 0) {
      this.echoOutTimers.forEach((id) => clearTimeout(id));
      this.echoOutTimers = [];
    }
    const now = this.ctx.currentTime;
    this.echoDry.gain.setTargetAtTime(1, now, 0.02);
    this.echoWet.gain.setTargetAtTime(this.echoAmount * 0.72, now, 0.02);
    this.echoFeedback.gain.setTargetAtTime(0.2 + this.echoAmount * 0.56, now, 0.02);
    this._syncEchoDelayTime();
  }

  async loadTrack(track, streamUrl, { isObjectUrl = false } = {}) {
    const myVersion = ++this.loadVersion;
    this._abortPendingLoad();
    this._stopScratchPattern();
    this._cancelEchoOut();
    this.disableStems();

    if (this.objectUrl) {
      try {
        URL.revokeObjectURL(this.objectUrl);
      } catch {
        // ignore
      }
      this.objectUrl = null;
    }
    if (isObjectUrl) this.objectUrl = streamUrl;

    this.audio.pause();
    this.slipAnchor = null;
    this.rollSavedLoop = null;
    this.isBraking = false;

    // Reset Slowed+Reverb & playbackRate cleanly so prior track FX never leave audio stuck/slow/silent
    this.slowedReverb = false;
    this.keyLock = true;
    this.playbackRate = 1.0;
    const now = this.ctx.currentTime;
    this.deckReverbWet.gain.setTargetAtTime(0, now, 0.02);
    this.deckReverbDry.gain.setTargetAtTime(1, now, 0.02);
    this.cutGain.gain.setTargetAtTime(1, now, 0.01);

    this.track = track;
    this.trackKey = normalizeTrackKey(track);
    this.musicalKey = track.key || estimateMusicalKey(`${track.title || ''}::${track.artist || ''}`);
    this.cuePoint = 0;
    this.loopActive = false;
    this.loopStart = 0;
    this.beatOffset = 0;
    this.baseBpm = track.bpm || 0;

    // Load 8 hot cues (migrates 4-slot v1 arrays cleanly)
    const allCues = readAllHotCues();
    const saved = allCues[this.trackKey];
    const nextCues = emptyHotCues();
    if (Array.isArray(saved)) {
      for (let i = 0; i < Math.min(NUM_HOT_CUES, saved.length); i++) {
        nextCues[i] = Number.isFinite(saved[i]) ? saved[i] : null;
      }
    }
    this.hotCues = nextCues;

    // Load saved Intro/Outro Trim points
    const savedTrim = readAllTrims()[this.trackKey];
    this.trimIn = savedTrim && Number.isFinite(savedTrim.inTime) ? savedTrim.inTime : null;
    this.trimOut = savedTrim && Number.isFinite(savedTrim.outTime) ? savedTrim.outTime : null;

    // Instant placeholder waveform until AudioBuffer decodes
    this.peaks = generateFallbackPeaks(this.trackKey, 960);

    this._emitChange({
      isLoading: true,
      error: null,
      isPlaying: false,
      currentTime: 0,
      duration: track.duration_seconds || 0,
      peaks: this.peaks,
      baseBpm: this.baseBpm || 124.0,
      bpm: Math.round((this.baseBpm || 124.0) * this.playbackRate * 10) / 10,
    });

    this.audio.src = streamUrl;
    this.audio.playbackRate = 1.0;
    this._applyKeyLock();
    this.audio.load();

    const controller = new AbortController();
    this.loadAbort = controller;
    this._decodeWaveformAndBpm(streamUrl, myVersion, controller.signal);
  }

  async _decodeWaveformAndBpm(url, version, signal) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok || version !== this.loadVersion) return;
      const arrayBuffer = await response.arrayBuffer();
      if (version !== this.loadVersion) return;

      const decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      if (version !== this.loadVersion) return;

      const channel0 = decoded.getChannelData(0);
      const channel1 = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : null;
      const numBars = 1400;
      const blockSize = Math.max(1, Math.floor(channel0.length / numBars));
      const peaks = new Float32Array(numBars);
      let maxPeak = 0.01;

      for (let i = 0; i < numBars; i++) {
        const start = i * blockSize;
        let peakVal = 0;
        const step = Math.max(1, Math.floor(blockSize / 64));
        for (let j = start; j < start + blockSize && j < channel0.length; j += step) {
          const sample = channel1
            ? (Math.abs(channel0[j]) + Math.abs(channel1[j])) * 0.5
            : Math.abs(channel0[j]);
          if (sample > peakVal) peakVal = sample;
        }
        peaks[i] = peakVal;
        if (peakVal > maxPeak) maxPeak = peakVal;
      }

      for (let i = 0; i < numBars; i++) {
        peaks[i] = clamp(peaks[i] / maxPeak, 0.03, 1.0);
      }

      const analysis = analyzeBpmAndPhase(peaks, decoded.duration);
      this.peaks = peaks;
      this.baseBpm = this.track?.bpm || analysis.bpm;
      this.beatOffset = analysis.beatOffset || 0;
      this._syncEchoDelayTime();

      this._emitChange({
        peaks: this.peaks,
        duration: decoded.duration || this.duration,
        baseBpm: this.baseBpm,
        beatOffset: this.beatOffset,
        bpm: Math.round(this.baseBpm * this.playbackRate * 10) / 10,
      });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (version === this.loadVersion && !this.baseBpm) {
        this.baseBpm = 124.0;
        this._syncEchoDelayTime();
        this._emitChange({
          baseBpm: this.baseBpm,
          bpm: Math.round(this.baseBpm * this.playbackRate * 10) / 10,
        });
      }
    }
  }

  async play() {
    if (!this.track) return;
    await this._ensureResumed();
    // Always restore audible dry signal & normal playbackRate if recovering from Brake or Echo Out
    this._stopScratchPattern();
    this._cancelEchoOut();
    this.audio.playbackRate = this.playbackRate;
    try {
      // Auto-skip custom Intro Trim point if starting from the beginning
      if (Number.isFinite(this.trimIn) && this.trimIn > 0 && this.currentTime < this.trimIn - 0.1) {
        this.audio.currentTime = this.trimIn;
      }
      await this.audio.play();
      if (this.stemMode) {
        const t = this.currentTime;
        STEM_KEYS.forEach((k) => {
          const el = this.stemNodes[k].audio;
          if (el.src) {
            el.playbackRate = this.playbackRate;
            try {
              el.currentTime = t;
            } catch {
              // ignore
            }
            el.play().catch(() => {});
          }
        });
      }
    } catch (err) {
      this._emitChange({ error: err?.message || 'Playback blocked by browser', isLoading: false });
    }
  }

  pause() {
    this.audio.pause();
    if (this.stemMode) {
      STEM_KEYS.forEach((k) => this.stemNodes[k].audio.pause());
    }
  }

  togglePlay() {
    if (!this.track) return;
    if (this.isPlaying) this.pause();
    else this.play();
  }

  seek(timeSec) {
    if (!this.track || !Number.isFinite(timeSec)) return;
    const maxTime = this.duration > 0 ? this.duration : 999999;
    const clamped = clamp(timeSec, 0, maxTime);
    this.audio.currentTime = clamped;
    if (this.stemMode) {
      STEM_KEYS.forEach((k) => {
        const el = this.stemNodes[k].audio;
        if (el.src) {
          try {
            el.currentTime = clamped;
          } catch {
            // ignore
          }
        }
      });
    }
    if (
      this.loopActive &&
      (this.audio.currentTime < this.loopStart ||
        this.audio.currentTime > this.loopStart + this.loopSeconds)
    ) {
      this.loopStart = this.audio.currentTime;
    }
    this._emitChange({ currentTime: this.audio.currentTime, loopStart: this.loopStart });
  }

  nudge(deltaSec) {
    if (!this.track) return;
    this.seek(this.currentTime + deltaSec);
  }

  beginScrub() {
    if (!this.track) return;
    this.wasPlayingBeforeScrub = this.isPlaying;
    this._beginSlipAnchor();
    this.pause();
  }

  endScrub() {
    if (!this.track) return;
    if (this.slipMode && this.slipAnchor) {
      this._releaseSlipAnchor();
      this.wasPlayingBeforeScrub = false;
    } else if (this.wasPlayingBeforeScrub) {
      this.wasPlayingBeforeScrub = false;
      this.play();
    }
  }

  triggerCue() {
    if (!this.track) return;
    this._ensureResumed();
    if (this.isPlaying) {
      this.pause();
      this.seek(this.cuePoint);
    } else {
      this.cuePoint = this.currentTime;
      this._emitChange({ cuePoint: this.cuePoint });
    }
  }

  // 8 Hot Cues
  triggerHotCue(index) {
    if (!this.track || index < 0 || index >= NUM_HOT_CUES) return;
    this._ensureResumed();
    if (this.hotCues[index] === null || this.hotCues[index] === undefined) {
      this.hotCues[index] = this.currentTime;
      this._persistHotCues();
      this._emitChange({ hotCues: [...this.hotCues] });
    } else {
      this.seek(this.hotCues[index]);
      if (!this.isPlaying) this.play();
    }
  }

  setTrimIn(timeSec = this.currentTime) {
    if (!this.track) return;
    this.trimIn = Math.max(0, timeSec);
    this._persistTrim();
    this._emitChange({ trimIn: this.trimIn });
  }

  setTrimOut(timeSec = this.currentTime) {
    if (!this.track) return;
    this.trimOut = Math.max(0, timeSec);
    this._persistTrim();
    this._emitChange({ trimOut: this.trimOut });
  }

  clearTrim() {
    this.trimIn = null;
    this.trimOut = null;
    this._persistTrim();
    this._emitChange({ trimIn: null, trimOut: null });
  }

  _persistTrim() {
    if (!this.trackKey) return;
    const all = readAllTrims();
    if (this.trimIn === null && this.trimOut === null) {
      delete all[this.trackKey];
    } else {
      all[this.trackKey] = { inTime: this.trimIn, outTime: this.trimOut };
    }
    writeAllTrims(all);
  }

  /** Effective end time honoring custom Outro Trim */
  get effectiveEndTime() {
    if (Number.isFinite(this.trimOut) && this.trimOut > 0) {
      return this.duration > 0 ? Math.min(this.duration, this.trimOut) : this.trimOut;
    }
    return this.duration;
  }

  clearHotCue(index) {
    if (!this.track || index < 0 || index >= NUM_HOT_CUES) return;
    this.hotCues[index] = null;
    this._persistHotCues();
    this._emitChange({ hotCues: [...this.hotCues] });
  }

  _persistHotCues() {
    if (!this.trackKey) return;
    const all = readAllHotCues();
    all[this.trackKey] = [...this.hotCues];
    writeAllHotCues(all);
  }

  // Loop (beat-synced using deck BPM!)
  _beatsToSeconds(beats) {
    const baseBpm = this.baseBpm || 124.0;
    return clamp((60 / baseBpm) * beats, 0.05, 64);
  }

  toggleLoop(beatsOverride) {
    if (!this.track) return;
    this._ensureResumed();
    if (typeof beatsOverride === 'number') {
      this.loopLength = clamp(beatsOverride, 0.125, 32);
    }
    this.loopSeconds = this._beatsToSeconds(this.loopLength);
    if (this.loopActive && typeof beatsOverride !== 'number') {
      this.loopActive = false;
    } else {
      this.loopStart = this.currentTime;
      this.loopActive = true;
    }
    this._emitChange({
      loopActive: this.loopActive,
      loopLength: this.loopLength,
      loopStart: this.loopStart,
    });
  }

  setLoopLength(beats) {
    this.loopLength = clamp(beats, 0.125, 32);
    this.loopSeconds = this._beatsToSeconds(this.loopLength);
    this._emitChange({ loopLength: this.loopLength });
  }

  // Momentary beat-synced Loop Roll (honors Slip Mode!)
  startRoll(beats) {
    if (!this.track) return;
    this._ensureResumed();
    if (!this.rollSavedLoop) {
      this.rollSavedLoop = {
        active: this.loopActive,
        start: this.loopStart,
        length: this.loopLength,
        seconds: this.loopSeconds,
      };
    }
    this._beginSlipAnchor();
    this.loopStart = this.currentTime;
    this.loopLength = clamp(beats, 0.125, 16);
    this.loopSeconds = this._beatsToSeconds(this.loopLength);
    this.loopActive = true;
    if (!this.isPlaying) this.play();
    this._emitChange({ loopActive: true, loopStart: this.loopStart, loopLength: this.loopLength });
  }

  stopRoll() {
    if (!this.rollSavedLoop) return;
    this.loopActive = this.rollSavedLoop.active;
    this.loopStart = this.rollSavedLoop.start;
    this.loopLength = this.rollSavedLoop.length;
    this.loopSeconds = this.rollSavedLoop.seconds;
    this.rollSavedLoop = null;
    if (this.slipMode) {
      this._releaseSlipAnchor();
    }
    this._emitChange({
      loopActive: this.loopActive,
      loopStart: this.loopStart,
      loopLength: this.loopLength,
    });
  }

  // Automated Scratch Patterns (playbackRate + rhythmic cutGate curves!)
  _stopScratchPattern() {
    if (this.scratchTimer) {
      clearInterval(this.scratchTimer);
      this.scratchTimer = null;
    }
    this.isBraking = false;
    this.audio.playbackRate = this.playbackRate;
    if (this.stemMode) {
      STEM_KEYS.forEach((k) => {
        this.stemNodes[k].audio.playbackRate = this.playbackRate;
      });
    }
    if (this.cutAmount < 0.04) {
      this.cutGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.01);
    }
  }

  triggerScratch(type) {
    if (!this.track) return;
    this._ensureResumed();
    this._stopScratchPattern();
    this._beginSlipAnchor();

    const baseTime = this.currentTime;
    const baseRate = this.playbackRate;
    const nowPlay = () => {
      if (!this.isPlaying) this.audio.play().catch(() => {});
    };
    const finish = () => {
      this._stopScratchPattern();
      if (this.slipMode) this._releaseSlipAnchor();
    };

    const patterns = {
      // [dtOffset, playbackRateMult, gate]
      baby: [
        [-0.04, 1.35, 1],
        [0.05, 0.65, 1],
        [-0.03, 1.45, 1],
        [0.04, 0.7, 1],
        [0, 1.0, 1],
      ],
      transformer: [
        [0, 1.25, 0.05],
        [0.02, 1.25, 1],
        [0.01, 0.8, 0.05],
        [0.02, 1.35, 1],
        [0.0, 1.0, 0.05],
        [0.02, 1.0, 1],
      ],
      chirp: [
        [-0.02, 1.5, 1],
        [0.03, 1.5, 0.05],
        [-0.03, 0.7, 1],
        [0.02, 1.4, 0.05],
        [0, 1.0, 1],
      ],
      flare: [
        [-0.03, 1.4, 1],
        [0.01, 1.4, 0.04],
        [0.02, 1.1, 1],
        [0.01, 0.85, 0.04],
        [0.02, 1.25, 1],
        [0, 1.0, 1],
      ],
      '2-click': [
        [0, 1.5, 1],
        [0, 1.5, 0.04],
        [0, 1.2, 1],
        [0, 1.2, 0.04],
        [0, 0.9, 1],
        [0, 1.0, 1],
      ],
      tear: [
        [-0.05, 1.55, 1],
        [0.04, 0.55, 1],
        [0.06, 1.3, 1],
        [-0.02, 0.75, 1],
        [0, 1.0, 1],
      ],
      stab: [
        [0, 1.6, 1],
        [0.01, 1.3, 0.04],
        [0, 1.0, 1],
      ],
      spin: [
        [0, 0.85, 1],
        [-0.08, 0.7, 1],
        [-0.12, 0.55, 1],
        [-0.14, 0.4, 1],
        [-0.16, 0.28, 0.6],
        [-0.18, 0.25, 0.25],
      ],
    };

    const seq = patterns[type] || patterns.baby;
    nowPlay();
    let step = 0;

    const runStep = () => {
      if (step >= seq.length) {
        finish();
        return;
      }
      const [offset, rateMult, gate] = seq[step];
      if (offset !== 0) {
        this.seek(type === 'spin' ? Math.max(0, this.currentTime + offset) : Math.max(0, baseTime + offset));
      }
      this.audio.playbackRate = clamp(baseRate * rateMult, 0.25, 2.0);
      this.cutGain.gain.setTargetAtTime(gate, this.ctx.currentTime, 0.004);
      step++;
    };

    runStep();
    this.scratchTimer = setInterval(runStep, 68);
  }

  setKeyLock(enabled) {
    this.keyLock = Boolean(enabled);
    this._applyKeyLock();
    this._emitChange({ keyLock: this.keyLock });
  }

  setSlipMode(enabled) {
    this.slipMode = Boolean(enabled);
    if (!this.slipMode) this.slipAnchor = null;
    this._emitChange({ slipMode: this.slipMode });
  }

  /** Square Signature Audio Preset: 0.85x + preservesPitch=false + lush stereo Convolver reverb */
  setSlowedReverb(enabled) {
    const next = Boolean(enabled);
    this.slowedReverb = next;
    const now = this.ctx.currentTime;

    if (next) {
      this.keyLock = false;
      this._applyKeyLock();
      this.playbackRate = 0.85;
      this.audio.playbackRate = 0.85;
      if (this.stemMode) {
        STEM_KEYS.forEach((k) => {
          this.stemNodes[k].audio.playbackRate = 0.85;
        });
      }
      this.deckReverbWet.gain.setTargetAtTime(0.56, now, 0.08);
      this.deckReverbDry.gain.setTargetAtTime(0.78, now, 0.08);
    } else {
      this.keyLock = true;
      this._applyKeyLock();
      this.playbackRate = 1.0;
      this.audio.playbackRate = 1.0;
      if (this.stemMode) {
        STEM_KEYS.forEach((k) => {
          this.stemNodes[k].audio.playbackRate = 1.0;
        });
      }
      this.deckReverbWet.gain.setTargetAtTime(0, now, 0.08);
      this.deckReverbDry.gain.setTargetAtTime(1.0, now, 0.08);
    }

    this._syncEchoDelayTime();
    this._emitChange({
      slowedReverb: this.slowedReverb,
      keyLock: this.keyLock,
      playbackRate: this.playbackRate,
      bpm: this.baseBpm ? Math.round(this.baseBpm * this.playbackRate * 10) / 10 : 0,
    });
  }

  setPlaybackRate(rate) {
    this.playbackRate = clamp(rate, 0.85, 1.15);
    this.audio.playbackRate = this.playbackRate;
    if (this.stemMode) {
      STEM_KEYS.forEach((k) => {
        this.stemNodes[k].audio.playbackRate = this.playbackRate;
      });
    }
    this._syncEchoDelayTime();
    this._emitChange({
      playbackRate: this.playbackRate,
      bpm: this.baseBpm ? Math.round(this.baseBpm * this.playbackRate * 10) / 10 : 0,
    });
  }

  setVolume(val) {
    this.channelGain.gain.setTargetAtTime(clamp(val, 0, 1), this.ctx.currentTime, 0.015);
  }

  setTrim(val) {
    // val in [-1, 1] -> -12dB to +12dB
    const db = clamp(val, -1, 1) * 12;
    const lin = Math.pow(10, db / 20);
    this.trimGain.gain.setTargetAtTime(lin, this.ctx.currentTime, 0.02);
  }

  setPfl(enabled) {
    this.pflEnabled = Boolean(enabled);
    this.pflTap.gain.setTargetAtTime(this.pflEnabled ? 1 : 0, this.ctx.currentTime, 0.015);
    this._emitChange({ pflEnabled: this.pflEnabled });
  }

  setCrossfaderGain(val) {
    this.crossfaderGain.gain.setTargetAtTime(clamp(val, 0, 1), this.ctx.currentTime, 0.012);
  }

  setEQ(band, val) {
    const v = clamp(val, -1, 1);
    if (this.stemMode) {
      // True Stem Mode mapping: VOCAL -> vocals, INSTRU -> other, BEAT -> drums
      if (band === 'high') this.setStemLevelFromKnob('vocals', v);
      else if (band === 'mid') this.setStemLevelFromKnob('other', v);
      else if (band === 'low') this.setStemLevelFromKnob('drums', v);
      return;
    }
    const db = dbForKnob(v);
    const now = this.ctx.currentTime;
    if (band === 'high') this.eqHigh.gain.setTargetAtTime(db, now, 0.02);
    else if (band === 'mid') this.eqMid.gain.setTargetAtTime(db, now, 0.02);
    else if (band === 'low') this.eqLow.gain.setTargetAtTime(db, now, 0.02);
  }

  setFilter(val) {
    const v = clamp(val, -1, 1);
    const now = this.ctx.currentTime;
    if (Math.abs(v) < 0.04) {
      this.filterFx.type = 'allpass';
      this.filterFx.frequency.setTargetAtTime(1000, now, 0.02);
      this.filterFx.Q.setTargetAtTime(0.7, now, 0.02);
    } else if (v < 0) {
      const norm = 1 + v;
      this.filterFx.type = 'lowpass';
      this.filterFx.frequency.setTargetAtTime(160 * Math.pow(20000 / 160, norm), now, 0.02);
      this.filterFx.Q.setTargetAtTime(3.2, now, 0.02);
    } else {
      this.filterFx.type = 'highpass';
      this.filterFx.frequency.setTargetAtTime(25 * Math.pow(7200 / 25, v), now, 0.02);
      this.filterFx.Q.setTargetAtTime(3.2, now, 0.02);
    }
  }

  setEcho(val) {
    const v = clamp(val, 0, 1);
    this.echoAmount = v;
    this._syncEchoDelayTime();
    const now = this.ctx.currentTime;
    this.echoWet.gain.setTargetAtTime(v * 0.72, now, 0.025);
    this.echoFeedback.gain.setTargetAtTime(0.2 + v * 0.56, now, 0.025);
  }

  setFlanger(val) {
    const v = clamp(val, 0, 1);
    const now = this.ctx.currentTime;
    this.flangerWet.gain.setTargetAtTime(v * 0.68, now, 0.02);
    this.flangerDry.gain.setTargetAtTime(1 - v * 0.25, now, 0.02);
    this.flangerFeedback.gain.setTargetAtTime(0.18 + v * 0.62, now, 0.02);
    this.flangerLfo.frequency.setTargetAtTime(0.25 + v * 2.2, now, 0.02);
  }

  setCut(val) {
    this.cutAmount = clamp(val, 0, 1);
    if (this.cutAmount < 0.04 && !this.scratchTimer) {
      this.cutGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.015);
    }
  }

  /** Smooth Vinyl Brake: ramps playbackRate down over 0.8s then pauses */
  vinylBrake() {
    if (!this.track || !this.isPlaying) return;
    this._ensureResumed();
    this._stopScratchPattern();
    this.isBraking = true;
    const startRate = this.playbackRate;
    const durationMs = 800;
    const startTime = performance.now();

    this.scratchTimer = setInterval(() => {
      const t = Math.min(1, (performance.now() - startTime) / durationMs);
      // Smooth exponential-like slowdown curve
      const nextRate = Math.max(0.12, startRate * Math.pow(1 - t, 1.8));
      this.audio.playbackRate = nextRate;
      if (this.stemMode) {
        STEM_KEYS.forEach((k) => {
          this.stemNodes[k].audio.playbackRate = nextRate;
        });
      }
      if (t >= 1) {
        clearInterval(this.scratchTimer);
        this.scratchTimer = null;
        this.isBraking = false;
        this.pause();
        // Always restore current deck playbackRate (matches pitch fader)
        this.audio.playbackRate = this.playbackRate;
        if (this.stemMode) {
          STEM_KEYS.forEach((k) => {
            this.stemNodes[k].audio.playbackRate = this.playbackRate;
          });
        }
      }
    }, 28);
  }

  /** Echo Out: triggers 1/2-beat delay feedback while smoothly muting dry signal */
  echoOut() {
    if (!this.track) return;
    this._ensureResumed();
    this._cancelEchoOut();
    const now = this.ctx.currentTime;
    const bpm = this.effectiveBpm;
    const halfBeat = clamp((60 / Math.max(60, bpm)) * 0.5, 0.12, 0.9);

    this.echoDelay.delayTime.setTargetAtTime(halfBeat, now, 0.02);
    this.echoWet.gain.setTargetAtTime(0.92, now, 0.02);
    this.echoFeedback.gain.setTargetAtTime(0.76, now, 0.02);
    this.echoDry.gain.setTargetAtTime(0, now, 0.04);

    // Pause source slightly after muting dry so tail rings out dramatically
    const pauseTimer = setTimeout(() => {
      this.pause();
    }, 180);

    // Restore dry/wet after echo tail completes
    const restoreTimer = setTimeout(() => {
      this._cancelEchoOut();
    }, 2600);

    this.echoOutTimers = [pauseTimer, restoreTimer];
  }

  getBassEnergy() {
    if (!this.isPlaying) return 0;
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    const bins = 7; // ~0–1.2kHz kick/sub punch
    for (let i = 0; i < bins; i++) {
      sum += this.freqData[i];
    }
    return clamp(sum / (bins * 255), 0, 1);
  }

  tick() {
    // Auto-stop at custom Outro Trim point
    if (this.isPlaying && !this.loopActive && Number.isFinite(this.trimOut) && this.trimOut > 0) {
      if (this.currentTime >= this.trimOut) {
        this.pause();
      }
    }

    // Tight loop enforcement
    if (this.loopActive && this.isPlaying) {
      if (this.currentTime >= this.loopStart + this.loopSeconds) {
        this.audio.currentTime = this.loopStart;
        if (this.stemMode) {
          STEM_KEYS.forEach((k) => {
            const el = this.stemNodes[k].audio;
            if (el.src) {
              try {
                el.currentTime = this.loopStart;
              } catch {
                // ignore
              }
            }
          });
        }
      }
    }

    // Drift-correction for 4-track synchronized stem playback (<35ms lock)
    if (this.stemMode && this.isPlaying) {
      const refTime = this.currentTime;
      STEM_KEYS.forEach((k) => {
        const el = this.stemNodes[k].audio;
        if (el.src && !el.paused && Math.abs(el.currentTime - refTime) > 0.035) {
          try {
            el.currentTime = refTime;
          } catch {
            // ignore
          }
        }
      });
    }

    // BPM-synced rhythmic Cut / Slicer gain gate
    if (this.cutAmount >= 0.04 && this.isPlaying && !this.scratchTimer) {
      const bpm = this.effectiveBpm;
      const secPerBeat = 60 / Math.max(60, bpm);
      const divisions = this.cutAmount > 0.68 ? 4 : this.cutAmount > 0.34 ? 2 : 1;
      const slicePos = ((Math.max(0, this.currentTime - this.beatOffset) / secPerBeat) * divisions) % 1;
      const gate = slicePos < 0.52 ? 1.0 : 1.0 - this.cutAmount * 0.94;
      this.cutGain.gain.setTargetAtTime(gate, this.ctx.currentTime, 0.006);
    }
  }

  getVuLevel() {
    this.analyser.getByteTimeDomainData(this.timeData);
    let sumSq = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const norm = (this.timeData[i] - 128) / 128;
      sumSq += norm * norm;
    }
    return clamp(Math.sqrt(sumSq / this.timeData.length) * 2.9, 0, 1);
  }

  dispose() {
    this._abortPendingLoad();
    this._cancelEchoOut();
    this._stopScratchPattern();
    this.track = null;
    this.audio.pause();
    this.audio.removeEventListener('loadedmetadata', this._onLoadedMetadata);
    this.audio.removeEventListener('play', this._onPlay);
    this.audio.removeEventListener('playing', this._onPlaying);
    this.audio.removeEventListener('waiting', this._onWaiting);
    this.audio.removeEventListener('stalled', this._onStalled);
    this.audio.removeEventListener('pause', this._onPause);
    this.audio.removeEventListener('ended', this._onEnded);
    this.audio.removeEventListener('error', this._onError);
    this.audio.removeEventListener('canplay', this._onCanPlay);
    this.audio.removeAttribute('src');
    this.audio.load();
    if (this.objectUrl) {
      try {
        URL.revokeObjectURL(this.objectUrl);
      } catch {
        // ignore
      }
      this.objectUrl = null;
    }
    try {
      this.flangerLfo.stop();
      STEM_KEYS.forEach((k) => {
        this.stemNodes[k].audio.pause();
        this.stemNodes[k].audio.src = '';
        this.stemNodes[k].source.disconnect();
        this.stemNodes[k].gain.disconnect();
      });
      [
        this.source,
        this.eqHigh,
        this.eqMid,
        this.eqLow,
        this.mainDryGain,
        this.stemBusGain,
        this.filterFx,
        this.echoInput,
        this.echoDry,
        this.echoDelay,
        this.echoTone,
        this.echoFeedback,
        this.echoWet,
        this.echoOutput,
        this.flangerInput,
        this.flangerDry,
        this.flangerDelay,
        this.flangerFeedback,
        this.flangerLfo,
        this.flangerLfoDepth,
        this.flangerWet,
        this.flangerOutput,
        this.cutGain,
        this.deckReverbIn,
        this.deckReverbDry,
        this.deckReverbNode,
        this.deckReverbWet,
        this.deckReverbOut,
        this.trimGain,
        this.pflTap,
        this.channelGain,
        this.analyser,
        this.crossfaderGain,
      ].forEach((n) => n.disconnect());
    } catch {
      // ignore disconnect errors during unmount
    }
  }
}

export class DeckEngine {
  constructor(onDeckEvent) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    // Master Mix Bus: Filter -> Reverb Dry/Wet -> Master Gain -> Compressor
    this.masterBusInput = this.ctx.createGain();
    this.masterFilter = this.ctx.createBiquadFilter();
    this.masterFilter.type = 'allpass';
    this.masterFilter.frequency.value = 1000;

    this.reverbDry = this.ctx.createGain();
    this.reverbWet = this.ctx.createGain();
    this.reverbDry.gain.value = 1;
    this.reverbWet.gain.value = 0;

    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = createReverbImpulse(this.ctx, 2.0, 2.6);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.85;

    // Dedicated Sampler Volume Bus routed directly to Master Gain
    this.samplerGain = this.ctx.createGain();
    this.samplerGain.gain.value = 0.8;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -3;
    this.compressor.knee.value = 6;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.1;

    // Pre-fader Headphone Cue Bus (Dual Audio Output via MediaStreamDestination + setSinkId)
    this.cueBusGain = this.ctx.createGain();
    this.cueBusGain.gain.value = 0.9;
    this.cueDest = this.ctx.createMediaStreamDestination();
    this.cueBusGain.connect(this.cueDest);

    this.cueAudio = new Audio();
    this.cueAudio.srcObject = this.cueDest.stream;
    this.cueAudio.autoplay = true;
    this.cueAudio.muted = false;

    // Split Mono Merger (L = Master, R = Headphone Cue)
    this.splitMono = false;
    this.splitMerger = this.ctx.createChannelMerger(2);
    this.splitMasterMono = this.ctx.createGain();
    this.splitCueMono = this.ctx.createGain();
    this.splitMasterMono.gain.value = 1;
    this.splitCueMono.gain.value = 1;
    this.splitMasterMono.connect(this.splitMerger, 0, 0);
    this.splitCueMono.connect(this.splitMerger, 0, 1);

    // Default Stereo Output Routing (non-split-mono)
    this.masterBusInput.connect(this.masterFilter);
    this.masterFilter.connect(this.reverbDry);
    this.reverbDry.connect(this.masterGain);
    this.masterFilter.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbWet);
    this.reverbWet.connect(this.masterGain);
    this.samplerGain.connect(this.masterGain);
    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.ctx.destination);

    // Master Analyser for Live Audio-Reactive Visualizer
    this.masterAnalyser = this.ctx.createAnalyser();
    this.masterAnalyser.fftSize = 256;
    this.masterAnalyser.smoothingTimeConstant = 0.78;
    this.masterFreqData = new Uint8Array(this.masterAnalyser.frequencyBinCount);
    this.compressor.connect(this.masterAnalyser);

    // Master Mix Recorder bus (MediaStreamAudioDestinationNode)
    this.recordDest = this.ctx.createMediaStreamDestination();
    this.compressor.connect(this.recordDest);
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecording = false;

    // 4 Independent Decks (A, B, C, D)
    this.decks = {
      A: new DeckChannel('A', this.ctx, this.masterBusInput, this.cueBusGain, onDeckEvent),
      B: new DeckChannel('B', this.ctx, this.masterBusInput, this.cueBusGain, onDeckEvent),
      C: new DeckChannel('C', this.ctx, this.masterBusInput, this.cueBusGain, onDeckEvent),
      D: new DeckChannel('D', this.ctx, this.masterBusInput, this.cueBusGain, onDeckEvent),
    };

    this.crossfader = 0;
    this.setCrossfader(0);

    this._tickInterval = setInterval(() => {
      this.decks.A.tick();
      this.decks.B.tick();
      this.decks.C.tick();
      this.decks.D.tick();
    }, 22);
  }

  async ensureResumed() {
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // ignore
      }
    }
  }

  getDeck(id) {
    return this.decks[id];
  }

  setMasterVolume(val) {
    this.masterGain.gain.setTargetAtTime(clamp(val, 0, 1), this.ctx.currentTime, 0.015);
  }

  setSamplerVolume(val) {
    this.samplerGain.gain.setTargetAtTime(clamp(val, 0, 1), this.ctx.currentTime, 0.015);
  }

  setMixFx(val) {
    // Master Filter + Reverb wet/dry sweep
    const v = clamp(val, -1, 1);
    const abs = Math.abs(v);
    const now = this.ctx.currentTime;

    if (abs < 0.05) {
      this.masterFilter.type = 'allpass';
      this.reverbWet.gain.setTargetAtTime(0, now, 0.03);
      this.reverbDry.gain.setTargetAtTime(1, now, 0.03);
    } else if (v < 0) {
      const norm = 1 + v;
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.setTargetAtTime(220 * Math.pow(18000 / 220, norm), now, 0.025);
      this.masterFilter.Q.setTargetAtTime(2.0, now, 0.025);
      this.reverbWet.gain.setTargetAtTime(abs * 0.42, now, 0.03);
      this.reverbDry.gain.setTargetAtTime(1 - abs * 0.2, now, 0.03);
    } else {
      this.masterFilter.type = 'highpass';
      this.masterFilter.frequency.setTargetAtTime(30 * Math.pow(5200 / 30, v), now, 0.025);
      this.masterFilter.Q.setTargetAtTime(2.0, now, 0.025);
      this.reverbWet.gain.setTargetAtTime(abs * 0.55, now, 0.03);
      this.reverbDry.gain.setTargetAtTime(1 - abs * 0.25, now, 0.03);
    }
  }

  setCrossfader(value) {
    this.crossfader = clamp(value, -1, 1);
    const x = (this.crossfader + 1) * 0.5;
    const gainA = Math.cos(x * 0.5 * Math.PI);
    const gainB = Math.sin(x * 0.5 * Math.PI);
    Object.values(this.decks).forEach((deck) => {
      if (deck.crossfaderAssign === 'A') deck.setCrossfaderGain(gainA);
      else if (deck.crossfaderAssign === 'B') deck.setCrossfaderGain(gainB);
      else deck.setCrossfaderGain(1.0); // THRU bypasses crossfader
    });
  }

  setCrossfaderAssign(deckId, assign) {
    const deck = this.decks[deckId];
    if (!deck) return;
    deck.crossfaderAssign = assign === 'A' || assign === 'B' ? assign : 'THRU';
    this.setCrossfader(this.crossfader);
    deck._emitChange({ crossfaderAssign: deck.crossfaderAssign });
  }

  async setMasterOutputDevice(deviceId) {
    if (typeof this.ctx.setSinkId === 'function') {
      await this.ctx.setSinkId(deviceId || '');
      return true;
    }
    return false;
  }

  async setCueOutputDevice(deviceId) {
    if (typeof this.cueAudio.setSinkId === 'function') {
      await this.cueAudio.setSinkId(deviceId || '');
      if (this.cueAudio.paused) {
        this.cueAudio.play().catch(() => {});
      }
      return true;
    }
    return false;
  }

  setSplitMono(enabled) {
    const next = Boolean(enabled);
    if (this.splitMono === next) return;
    this.splitMono = next;

    try {
      this.compressor.disconnect(this.ctx.destination);
    } catch {
      // ignore
    }
    try {
      this.compressor.disconnect(this.splitMasterMono);
      this.cueBusGain.disconnect(this.splitCueMono);
      this.splitMerger.disconnect(this.ctx.destination);
    } catch {
      // ignore
    }

    if (next) {
      // Split Mono: Master on LEFT channel, Headphone Cue on RIGHT channel
      this.compressor.connect(this.splitMasterMono);
      this.cueBusGain.connect(this.splitCueMono);
      this.splitMerger.connect(this.ctx.destination);
      this.cueAudio.muted = true;
    } else {
      this.compressor.connect(this.ctx.destination);
      this.cueAudio.muted = false;
      this.cueAudio.play().catch(() => {});
    }
  }

  /** Match BOTH tempo (playbackRate) AND beat phase between decks */
  syncDeck(targetId) {
    this.ensureResumed();
    const sourceId = targetId === 'A' ? 'B' : 'A';
    const source = this.decks[sourceId];
    const target = this.decks[targetId];
    if (!source.baseBpm || !target.baseBpm) return;

    // 1. Match Tempo
    const sourceEffBpm = source.baseBpm * source.playbackRate;
    const requiredRate = clamp(sourceEffBpm / target.baseBpm, 0.85, 1.15);
    target.setPlaybackRate(requiredRate);

    // 2. Align Beat Phase when source is playing and target has track
    if (source.track && target.track && target.duration > 0) {
      const srcSecPerBeat = 60 / sourceEffBpm;
      const srcPhase = (((source.currentTime - source.beatOffset) % srcSecPerBeat) + srcSecPerBeat) % srcSecPerBeat;
      const srcFrac = srcPhase / srcSecPerBeat;

      const tgtSecPerBeat = 60 / (target.baseBpm * requiredRate);
      const tgtPhase = (((target.currentTime - target.beatOffset) % tgtSecPerBeat) + tgtSecPerBeat) % tgtSecPerBeat;
      const tgtFrac = tgtPhase / tgtSecPerBeat;

      let diffFrac = srcFrac - tgtFrac;
      if (diffFrac > 0.5) diffFrac -= 1;
      if (diffFrac < -0.5) diffFrac += 1;

      const shiftSec = diffFrac * tgtSecPerBeat;
      if (Math.abs(shiftSec) > 0.015) {
        target.seek(target.currentTime + shiftSec);
      }
    }
  }

  /** 8 Built-in DJ Sampler Voices routed to Master Bus via samplerGain */
  triggerSampler(slotIndex) {
    this.ensureResumed();
    const now = this.ctx.currentTime;
    const out = this.samplerGain;

    const makeNoiseBuffer = (dur) => {
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    };

    switch (slotIndex) {
      case 0: {
        // 1. Airhorn
        [440, 554.37, 659.25, 880].forEach((freq) => {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, now);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.025, now + 0.08);
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
          osc.connect(g);
          g.connect(out);
          osc.start(now);
          osc.stop(now + 0.5);
        });
        break;
      }
      case 1: {
        // 2. Police Siren
        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(920, now);
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(3.2, now);
        lfoGain.gain.value = 320;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(0.24, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + 1.0);
        lfo.stop(now + 1.0);
        break;
      }
      case 2: {
        // 3. Sub Bass Drop
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(32, now + 0.85);
        g.gain.setValueAtTime(0.55, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 1.1);
        break;
      }
      case 3: {
        // 4. White Noise Riser
        const src = this.ctx.createBufferSource();
        src.buffer = makeNoiseBuffer(1.2);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 2.4;
        filter.frequency.setValueAtTime(280, now);
        filter.frequency.exponentialRampToValueAtTime(6200, now + 1.15);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.005, now);
        g.gain.exponentialRampToValueAtTime(0.32, now + 1.0);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
        src.connect(filter);
        filter.connect(g);
        g.connect(out);
        src.start(now);
        break;
      }
      case 4: {
        // 5. Vinyl Brake FX shot
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(380, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.55);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2400, now);
        filter.frequency.exponentialRampToValueAtTime(180, now + 0.55);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        osc.connect(filter);
        filter.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.6);
        break;
      }
      case 5: {
        // 6. Laser Pew
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1950, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.24);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.28);
        break;
      }
      case 6: {
        // 7. Crisp DJ Clap
        const src = this.ctx.createBufferSource();
        src.buffer = makeNoiseBuffer(0.22);
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1750;
        filter.Q.value = 1.4;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        [0, 0.014, 0.028].forEach((t) => {
          g.gain.setValueAtTime(0.36, now + t);
          g.gain.exponentialRampToValueAtTime(0.08, now + t + 0.011);
        });
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        src.connect(filter);
        filter.connect(g);
        g.connect(out);
        src.start(now);
        break;
      }
      case 7:
      default: {
        // 8. Punchy Kick
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(44, now + 0.14);
        g.gain.setValueAtTime(0.55, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.26);
        break;
      }
    }
  }

  async startRecording() {
    if (this.isRecording) return false;
    await this.ensureResumed();
    this.recordedChunks = [];

    const mimeCandidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
    ];
    let mimeType = '';
    if (typeof MediaRecorder !== 'undefined') {
      for (const m of mimeCandidates) {
        if (MediaRecorder.isTypeSupported(m)) {
          mimeType = m;
          break;
        }
      }
    } else {
      throw new Error('MediaRecorder is not supported in this browser.');
    }

    const recorder = mimeType
      ? new MediaRecorder(this.recordDest.stream, { mimeType })
      : new MediaRecorder(this.recordDest.stream);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.recordedChunks.push(ev.data);
      }
    };

    recorder.start(250);
    this.mediaRecorder = recorder;
    this.isRecording = true;
    return true;
  }

  stopRecording() {
    return new Promise((resolve) => {
      const recorder = this.mediaRecorder;
      if (!recorder || !this.isRecording) {
        this.isRecording = false;
        resolve(null);
        return;
      }

      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(this.recordedChunks, { type: mime });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        this.isRecording = false;

        // Auto-download recorded DJ mix
        if (blob.size > 0) {
          const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          const filename = `VirtualDJ-Mix-${ts}.webm`;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          resolve({ filename, size: blob.size });
        } else {
          resolve(null);
        }
      };

      try {
        recorder.stop();
      } catch {
        this.isRecording = false;
        this.mediaRecorder = null;
        resolve(null);
      }
    });
  }

  getVuLevels() {
    return {
      A: this.decks.A.getVuLevel(),
      B: this.decks.B.getVuLevel(),
      C: this.decks.C.getVuLevel(),
      D: this.decks.D.getVuLevel(),
    };
  }

  getBassEnergies() {
    return {
      A: this.decks.A.getBassEnergy(),
      B: this.decks.B.getBassEnergy(),
    };
  }

  getMasterFreqData() {
    this.masterAnalyser.getByteFrequencyData(this.masterFreqData);
    return this.masterFreqData;
  }

  dispose() {
    if (this._tickInterval) {
      clearInterval(this._tickInterval);
      this._tickInterval = null;
    }
    if (this.mediaRecorder && this.isRecording) {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
      this.isRecording = false;
    }
    try {
      this.cueAudio.pause();
      this.cueAudio.srcObject = null;
    } catch {
      // ignore
    }
    this.decks.A.dispose();
    this.decks.B.dispose();
    this.decks.C.dispose();
    this.decks.D.dispose();
    try {
      [
        this.masterBusInput,
        this.masterFilter,
        this.reverbDry,
        this.reverbNode,
        this.reverbWet,
        this.samplerGain,
        this.masterGain,
        this.compressor,
        this.recordDest,
      ].forEach((n) => n.disconnect());
      this.ctx.close();
    } catch {
      // ignore
    }
  }
}
