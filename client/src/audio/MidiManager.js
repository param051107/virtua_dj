const MIDI_STORAGE_KEY = 'vdj_midi_mappings_v1';

export const MIDI_CONTROLS = [
  { id: 'playA', label: 'Deck A — Play/Pause', type: 'button' },
  { id: 'cueA', label: 'Deck A — Cue', type: 'button' },
  { id: 'syncA', label: 'Deck A — Sync', type: 'button' },
  { id: 'volA', label: 'Deck A — Volume Fader', type: 'cc' },
  { id: 'filterA', label: 'Deck A — Filter FX', type: 'cc' },
  { id: 'pitchA', label: 'Deck A — Pitch Fader', type: 'cc' },
  { id: 'eqHighA', label: 'Deck A — EQ High (Vocal)', type: 'cc' },
  { id: 'eqMidA', label: 'Deck A — EQ Mid (Instru)', type: 'cc' },
  { id: 'eqLowA', label: 'Deck A — EQ Low (Beat)', type: 'cc' },
  { id: 'playB', label: 'Deck B — Play/Pause', type: 'button' },
  { id: 'cueB', label: 'Deck B — Cue', type: 'button' },
  { id: 'syncB', label: 'Deck B — Sync', type: 'button' },
  { id: 'volB', label: 'Deck B — Volume Fader', type: 'cc' },
  { id: 'filterB', label: 'Deck B — Filter FX', type: 'cc' },
  { id: 'pitchB', label: 'Deck B — Pitch Fader', type: 'cc' },
  { id: 'eqHighB', label: 'Deck B — EQ High (Vocal)', type: 'cc' },
  { id: 'eqMidB', label: 'Deck B — EQ Mid (Instru)', type: 'cc' },
  { id: 'eqLowB', label: 'Deck B — EQ Low (Beat)', type: 'cc' },
  { id: 'crossfader', label: 'Mixer — Crossfader', type: 'cc' },
  { id: 'mixFx', label: 'Mixer — Mix FX', type: 'cc' },
  { id: 'masterVol', label: 'Master — Volume', type: 'cc' },
];

export function loadMidiMappings() {
  try {
    const raw = localStorage.getItem(MIDI_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMidiMappings(mappings) {
  try {
    localStorage.setItem(MIDI_STORAGE_KEY, JSON.stringify(mappings));
  } catch {
    // ignore quota errors
  }
}

export class MidiManager {
  constructor(onControlAction, onLearnCapture, onDevicesChange) {
    this.onControlAction = onControlAction;
    this.onLearnCapture = onLearnCapture;
    this.onDevicesChange = onDevicesChange;
    this.access = null;
    this.mappings = loadMidiMappings();
    this.learningControlId = null;
    this.connectedInputs = [];
  }

  get supported() {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  async init() {
    if (!this.supported) {
      return { ok: false, error: 'Web MIDI API is not supported in this browser (use Chrome or Edge).' };
    }
    try {
      this.access = await navigator.requestMIDIAccess();
      this._bindInputs();
      this.access.onstatechange = () => this._bindInputs();
      return { ok: true, devices: this.connectedInputs };
    } catch (err) {
      return { ok: false, error: err?.message || 'MIDI access denied.' };
    }
  }

  _bindInputs() {
    if (!this.access) return;
    const names = [];
    for (const input of this.access.inputs.values()) {
      input.onmidimessage = (msg) => this._handleMessage(msg);
      names.push(input.name || input.id || 'MIDI Controller');
    }
    this.connectedInputs = names;
    this.onDevicesChange?.(names);
  }

  setLearning(controlId) {
    this.learningControlId = controlId;
  }

  clearMapping(controlId) {
    const next = { ...this.mappings };
    delete next[controlId];
    this.mappings = next;
    saveMidiMappings(next);
    return next;
  }

  clearAllMappings() {
    this.mappings = {};
    saveMidiMappings({});
    return {};
  }

  _handleMessage(event) {
    const [status, data1 = 0, data2 = 0] = event.data || [];
    const cmd = status & 0xf0;
    const channel = status & 0x0f;

    // Ignore Note Off (0x80) and CC spam of unknown system messages
    const isNoteOn = cmd === 0x90 && data2 > 0;
    const isCC = cmd === 0xb0;
    if (!isNoteOn && !isCC) return;

    const sig = `${isCC ? 'cc' : 'note'}:${channel}:${data1}`;

    // MIDI Learn capture mode
    if (this.learningControlId) {
      const targetId = this.learningControlId;
      this.learningControlId = null;
      const next = {
        ...this.mappings,
        [targetId]: { sig, type: isCC ? 'cc' : 'note', channel, data1 },
      };
      this.mappings = next;
      saveMidiMappings(next);
      this.onLearnCapture?.(targetId, next[targetId], next);
      return;
    }

    // Dispatch mapped controls
    const norm = data2 / 127; // 0..1
    for (const [controlId, m] of Object.entries(this.mappings)) {
      if (m && m.sig === sig) {
        this.onControlAction?.(controlId, norm, isCC);
      }
    }
  }

  dispose() {
    if (this.access) {
      for (const input of this.access.inputs.values()) {
        input.onmidimessage = null;
      }
      this.access.onstatechange = null;
    }
  }
}
