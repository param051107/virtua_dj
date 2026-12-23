import { useState, useEffect } from 'react';
import {
  X,
  FolderOpen,
  Link2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Headphones,
  Speaker,
  Sliders,
  Trash2,
  Download,
  Upload,
} from 'lucide-react';
import { DEFAULT_API_BASE, exportBackupJson, scanLastWaveLocal, verifyProviderModule } from '../utils/api';
import { MIDI_CONTROLS } from '../audio/MidiManager';

function ConnectedBadge({ label = 'Connected' }) {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-emerald-950/70 border border-emerald-500/60 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
      {label}
    </span>
  );
}

export default function SettingsModal({
  isOpen,
  onClose,
  lastWaveFolder,
  providerModuleUrl,
  folderVerified,
  providerVerified,
  apiBase,
  onSave,
  // Audio Pre-Cueing props
  masterDeviceId,
  cueDeviceId,
  splitMono,
  onApplyAudioOutputs,
  // Web MIDI props
  midiSupported,
  midiDevices,
  midiMappings,
  midiLearningId,
  onInitMidi,
  onStartMidiLearn,
  onClearMidiMapping,
  onClearAllMidiMappings,
}) {
  const [tab, setTab] = useState('lastwave'); // 'lastwave' | 'audio' | 'midi'

  // LastWave state
  const [folder, setFolder] = useState(lastWaveFolder || '');
  const [providerUrl, setProviderUrl] = useState(providerModuleUrl || '');
  const [serverUrl, setServerUrl] = useState(apiBase || DEFAULT_API_BASE);
  const [isFolderOk, setIsFolderOk] = useState(Boolean(folderVerified));
  const [isProviderOk, setIsProviderOk] = useState(Boolean(providerVerified));
  const [status, setStatus] = useState(null);
  const [testingTarget, setTestingTarget] = useState(null);

  // Audio device state
  const [outputDevices, setOutputDevices] = useState([]);
  const [selMaster, setSelMaster] = useState(masterDeviceId || '');
  const [selCue, setSelCue] = useState(cueDeviceId || '');
  const [selSplitMono, setSelSplitMono] = useState(Boolean(splitMono));
  const [audioStatus, setAudioStatus] = useState(null);

  // MIDI status
  const [midiStatus, setMidiStatus] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFolder(lastWaveFolder || '');
    setProviderUrl(providerModuleUrl || '');
    setServerUrl(apiBase || DEFAULT_API_BASE);
    setIsFolderOk(Boolean(folderVerified));
    setIsProviderOk(Boolean(providerVerified));
    setSelMaster(masterDeviceId || '');
    setSelCue(cueDeviceId || '');
    setSelSplitMono(Boolean(splitMono));
    setStatus(null);
    setAudioStatus(null);

    // Enumerate audio outputs
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) => {
          setOutputDevices(list.filter((d) => d.kind === 'audiooutput'));
        })
        .catch(() => {});
    }
  }, [
    isOpen,
    lastWaveFolder,
    providerModuleUrl,
    folderVerified,
    providerVerified,
    apiBase,
    masterDeviceId,
    cueDeviceId,
    splitMono,
  ]);

  if (!isOpen) return null;

  const withTempApiBase = async (fn) => {
    const prev = localStorage.getItem('vdj_api_base_url');
    localStorage.setItem('vdj_api_base_url', (serverUrl.trim() || DEFAULT_API_BASE).replace(/\/+$/, ''));
    try {
      return await fn();
    } finally {
      if (prev !== null) localStorage.setItem('vdj_api_base_url', prev);
      else localStorage.removeItem('vdj_api_base_url');
    }
  };

  const handleTestFolder = async () => {
    if (!folder.trim()) {
      setIsFolderOk(false);
      setStatus({ type: 'err', msg: 'Please enter a Windows folder path first.' });
      return;
    }
    setTestingTarget('folder');
    setStatus(null);
    try {
      const data = await withTempApiBase(() => scanLastWaveLocal(folder.trim()));
      setIsFolderOk(true);
      setStatus({
        type: 'ok',
        msg: `Local folder verified: ${data.count} audio file${data.count === 1 ? '' : 's'} in "${data.folder}".`,
      });
    } catch (err) {
      setIsFolderOk(false);
      setStatus({ type: 'err', msg: err?.message || 'Unable to scan folder.' });
    } finally {
      setTestingTarget(null);
    }
  };

  const handleTestProvider = async () => {
    if (!providerUrl.trim()) {
      setIsProviderOk(false);
      setStatus({ type: 'err', msg: 'Please enter a LastWave Provider Module URL first.' });
      return;
    }
    setTestingTarget('provider');
    setStatus(null);
    try {
      const data = await withTempApiBase(() => verifyProviderModule(providerUrl.trim()));
      if (data.connected) {
        setIsProviderOk(true);
        setStatus({
          type: 'ok',
          msg: `Provider module verified (HTTP ${data.status_code}). Ready for lossless FLAC addons.`,
        });
      } else {
        setIsProviderOk(false);
        setStatus({ type: 'err', msg: 'Provider module did not return a healthy response.' });
      }
    } catch (err) {
      setIsProviderOk(false);
      setStatus({ type: 'err', msg: err?.message || 'Unable to reach provider module URL.' });
    } finally {
      setTestingTarget(null);
    }
  };

  const handleSubmitLastWave = (e) => {
    e.preventDefault();
    onSave({
      lastWaveFolder: folder.trim(),
      providerModuleUrl: providerUrl.trim(),
      folderVerified: isFolderOk,
      providerVerified: isProviderOk,
      apiBase: (serverUrl.trim() || DEFAULT_API_BASE).replace(/\/+$/, ''),
    });
    onClose();
  };

  const handleApplyAudio = async () => {
    setAudioStatus(null);
    try {
      await onApplyAudioOutputs?.({
        masterDeviceId: selMaster,
        cueDeviceId: selCue,
        splitMono: selSplitMono,
      });
      setAudioStatus({
        type: 'ok',
        msg: selSplitMono
          ? 'Split Mono enabled: Master on Left channel, Headphone Cue on Right channel.'
          : 'Audio output routing applied successfully.',
      });
    } catch (err) {
      setAudioStatus({
        type: 'err',
        msg: err?.message || 'Output device routing failed (ensure browser allows setSinkId).',
      });
    }
  };

  const handleRefreshDevices = async () => {
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        // Request minimal audio permission only if labels are hidden
        const devs = await navigator.mediaDevices.enumerateDevices();
        setOutputDevices(devs.filter((d) => d.kind === 'audiooutput'));
      }
    } catch {
      // ignore
    }
  };

  const handleConnectMidi = async () => {
    setMidiStatus(null);
    const res = await onInitMidi?.();
    if (res?.ok) {
      setMidiStatus({
        type: 'ok',
        msg: res.devices?.length
          ? `Connected ${res.devices.length} MIDI controller(s).`
          : 'MIDI access granted — plug in a Pioneer / Numark / Hercules controller.',
      });
    } else {
      setMidiStatus({ type: 'err', msg: res?.error || 'Could not initialize Web MIDI.' });
    }
  };

  const anyConnected = isFolderOk || isProviderOk;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[560px] vdj-panel-surface rounded-[4px] border border-[#4A4A4A] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="h-[38px] px-3 bg-[#202020] border-b border-[#3A3A3A] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
            <span>Settings</span>
            {anyConnected && <ConnectedBadge label="Connected" />}
          </div>
          <button type="button" onClick={onClose} className="text-[#999999] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 border-b border-[#333333] bg-[#252729] shrink-0">
          {[
            { id: 'lastwave', label: 'LastWave', icon: FolderOpen },
            { id: 'audio', label: 'Audio / Pre-Cue', icon: Headphones },
            { id: 'midi', label: 'MIDI Controllers', icon: Sliders },
          ].map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="h-[34px] flex items-center justify-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? '#353739' : 'transparent',
                  color: active ? '#00A8E8' : '#9AA0A6',
                  borderBottom: active ? '2px solid #00A8E8' : '2px solid transparent',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 text-xs">
          {tab === 'lastwave' && (
            <form onSubmit={handleSubmitLastWave} className="flex flex-col gap-3.5">
              {/* LastWave Local Downloads Folder */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#B0B0B0] flex items-center gap-1.5">
                    <FolderOpen className="w-3 h-3 text-[#E53935]" />
                    <span>LastWave Local Downloads Folder</span>
                  </label>
                  {isFolderOk && <ConnectedBadge label="Connected" />}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={folder}
                    onChange={(e) => {
                      setFolder(e.target.value);
                      setIsFolderOk(false);
                    }}
                    placeholder="e.g. C:\Users\YourName\Music\LastWave Downloads"
                    className="flex-1 h-[30px] px-2.5 rounded-[2px] bg-[#141414] border border-[#3E3E3E] text-[#F0F0F0] placeholder:text-[#666666] focus:outline-none focus:border-[#00A8E8] font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={handleTestFolder}
                    disabled={testingTarget !== null}
                    className="vdj-btn-tactile h-[30px] px-3 rounded-[2px] text-[10px] font-bold text-[#00A8E8] cursor-pointer flex items-center gap-1 min-w-[66px] justify-center"
                  >
                    {testingTarget === 'folder' && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Verify</span>
                  </button>
                </div>
              </div>

              {/* LastWave Provider Module URL */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#B0B0B0] flex items-center gap-1.5">
                    <Link2 className="w-3 h-3 text-[#00A8E8]" />
                    <span>LastWave Provider Module URL (Lossless FLAC)</span>
                  </label>
                  {isProviderOk && <ConnectedBadge label="Connected" />}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="url"
                    value={providerUrl}
                    onChange={(e) => {
                      setProviderUrl(e.target.value);
                      setIsProviderOk(false);
                    }}
                    placeholder="https://example.com/lastwave-flac-provider/manifest.json"
                    className="flex-1 h-[30px] px-2.5 rounded-[2px] bg-[#141414] border border-[#3E3E3E] text-[#F0F0F0] placeholder:text-[#666666] focus:outline-none focus:border-[#00A8E8] font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={handleTestProvider}
                    disabled={testingTarget !== null}
                    className="vdj-btn-tactile h-[30px] px-3 rounded-[2px] text-[10px] font-bold text-[#00A8E8] cursor-pointer flex items-center gap-1 min-w-[66px] justify-center"
                  >
                    {testingTarget === 'provider' && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Verify</span>
                  </button>
                </div>
              </div>

              {/* FastAPI Backend URL */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-[#B0B0B0]">
                  FastAPI Backend URL
                </label>
                <input
                  type="text"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder={DEFAULT_API_BASE}
                  className="h-[30px] px-2.5 rounded-[2px] bg-[#141414] border border-[#3E3E3E] text-[#F0F0F0] focus:outline-none focus:border-[#00A8E8] font-mono text-[11px]"
                />
              </div>

              {status && (
                <div
                  className={`p-2 rounded-[2px] border flex items-center gap-2 text-[11px] ${
                    status.type === 'ok'
                      ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                      : 'bg-red-950/50 border-red-700/60 text-red-200'
                  }`}
                >
                  {status.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  )}
                  <span>{status.msg}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#323232]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const backup = {
                          exportedAt: new Date().toISOString(),
                          settings: {
                            lastWaveFolder: folder.trim(),
                            providerModuleUrl: providerUrl.trim(),
                            apiBase: serverUrl.trim(),
                          },
                          hotCues: JSON.parse(localStorage.getItem('vdj_lastwave_hotcues_v2') || '{}'),
                          trackTrims: JSON.parse(localStorage.getItem('vdj_track_trims_v1') || '{}'),
                          recentTracks: JSON.parse(localStorage.getItem('vdj_recent_tracks_v1') || '[]'),
                          midiMappings: JSON.parse(localStorage.getItem('vdj_midi_mappings_v1') || '{}'),
                        };
                        const blob = await exportBackupJson(backup);
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `VirtualDJ-Spotifry-Backup-${new Date().toISOString().slice(0, 10)}.json`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        setTimeout(() => URL.revokeObjectURL(url), 3000);
                        setStatus({ type: 'ok', msg: 'Backup exported successfully!' });
                      } catch (err) {
                        setStatus({ type: 'err', msg: err?.message || 'Backup export failed.' });
                      }
                    }}
                    className="vdj-btn-flat h-[28px] px-2.5 rounded-[2px] text-[10px] font-semibold text-emerald-300 flex items-center gap-1 cursor-pointer"
                    title="Export playlists, Hot Cues, Track Trims, MIDI & Settings as JSON"
                  >
                    <Download className="w-3 h-3" />
                    <span>Export Backup</span>
                  </button>

                  <label className="vdj-btn-flat h-[28px] px-2.5 rounded-[2px] text-[10px] font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>Restore</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const data = JSON.parse(await file.text());
                          if (data.hotCues) localStorage.setItem('vdj_lastwave_hotcues_v2', JSON.stringify(data.hotCues));
                          if (data.trackTrims) localStorage.setItem('vdj_track_trims_v1', JSON.stringify(data.trackTrims));
                          if (data.recentTracks) localStorage.setItem('vdj_recent_tracks_v1', JSON.stringify(data.recentTracks));
                          if (data.midiMappings) localStorage.setItem('vdj_midi_mappings_v1', JSON.stringify(data.midiMappings));
                          if (data.settings?.lastWaveFolder !== undefined) setFolder(data.settings.lastWaveFolder);
                          if (data.settings?.providerModuleUrl !== undefined) setProviderUrl(data.settings.providerModuleUrl);
                          setStatus({ type: 'ok', msg: 'Backup restored! Reloading tracks & cues...' });
                        } catch {
                          setStatus({ type: 'err', msg: 'Invalid backup JSON file.' });
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="vdj-btn-tactile h-[28px] px-3 rounded-[2px] text-[11px] text-[#CCCCCC] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-[28px] px-4 rounded-[2px] bg-[#00A8E8] hover:bg-[#19B5F0] text-[#0A0A0A] font-bold text-[11px] cursor-pointer"
                  >
                    Save &amp; Sync
                  </button>
                </div>
              </div>
            </form>
          )}

          {tab === 'audio' && (
            <div className="flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-[#B8BCC0]">
                  Route Master output to speakers and Headphone Pre-Cue (PFL) to a separate USB/Bluetooth device via <code className="text-[#7DD3FC]">setSinkId()</code>.
                </p>
                <button
                  type="button"
                  onClick={handleRefreshDevices}
                  className="vdj-btn-flat h-[24px] px-2 rounded-[2px] text-[9.5px] font-semibold text-[#D6D9DC] cursor-pointer shrink-0 ml-2"
                >
                  Refresh
                </button>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-[#B0B0B0] flex items-center gap-1.5">
                  <Speaker className="w-3.5 h-3.5 text-[#00A8E8]" />
                  <span>Master Output (Speakers)</span>
                </label>
                <select
                  value={selMaster}
                  onChange={(e) => setSelMaster(e.target.value)}
                  className="h-[30px] px-2 rounded-[2px] bg-[#141414] border border-[#3E3E3E] text-[#F0F0F0] text-[11px] focus:outline-none focus:border-[#00A8E8]"
                >
                  <option value="">System Default Output</option>
                  {outputDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Audio Output ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-[#B0B0B0] flex items-center gap-1.5">
                  <Headphones className="w-3.5 h-3.5 text-[#E53935]" />
                  <span>Headphone Cue Output (PFL Pre-Cue)</span>
                </label>
                <select
                  value={selCue}
                  onChange={(e) => setSelCue(e.target.value)}
                  disabled={selSplitMono}
                  className="h-[30px] px-2 rounded-[2px] bg-[#141414] border border-[#3E3E3E] text-[#F0F0F0] text-[11px] focus:outline-none focus:border-[#00A8E8] disabled:opacity-45"
                >
                  <option value="">System Default / Same Device</option>
                  {outputDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Audio Output ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>

              <label className="p-2.5 rounded-[3px] bg-[#1A1C1E] border border-[#34383C] flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-[11px] font-bold text-white">Split Mono Fallback (DJ Y-Splitter Cable)</div>
                  <div className="text-[9.5px] text-[#8E9296]">
                    Routes Master to Left channel and Headphone Cue (PFL) to Right channel.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={selSplitMono}
                  onChange={(e) => setSelSplitMono(e.target.checked)}
                  className="w-4 h-4 accent-[#00A8E8] cursor-pointer"
                />
              </label>

              {audioStatus && (
                <div
                  className={`p-2 rounded-[2px] border flex items-center gap-2 text-[11px] ${
                    audioStatus.type === 'ok'
                      ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                      : 'bg-red-950/50 border-red-700/60 text-red-200'
                  }`}
                >
                  {audioStatus.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  )}
                  <span>{audioStatus.msg}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#323232]">
                <button
                  type="button"
                  onClick={handleApplyAudio}
                  className="h-[28px] px-4 rounded-[2px] bg-[#00A8E8] hover:bg-[#19B5F0] text-[#0A0A0A] font-bold text-[11px] cursor-pointer"
                >
                  Apply Audio Routing
                </button>
              </div>
            </div>
          )}

          {tab === 'midi' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-[3px] bg-[#1A1C1E] border border-[#34383C]">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-white flex items-center gap-2">
                    <span>Web MIDI Controllers</span>
                    {midiDevices?.length > 0 && (
                      <ConnectedBadge label={`${midiDevices.length} Ready`} />
                    )}
                  </div>
                  <div className="text-[9.5px] text-[#8E9296] truncate">
                    {midiDevices?.length
                      ? midiDevices.join(', ')
                      : midiSupported
                      ? 'Supports Pioneer, Numark, Hercules & standard USB MIDI controllers.'
                      : 'Web MIDI API requires Chrome or Edge desktop.'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleConnectMidi}
                    className="h-[26px] px-3 rounded-[2px] bg-[#00A8E8] hover:bg-[#19B5F0] text-[#0A0A0A] font-bold text-[10px] cursor-pointer"
                  >
                    Connect MIDI
                  </button>
                  <button
                    type="button"
                    onClick={onClearAllMidiMappings}
                    className="vdj-btn-flat h-[26px] px-2 rounded-[2px] text-[9.5px] text-[#CCCCCC] cursor-pointer"
                    title="Clear all saved MIDI bindings"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {midiStatus && (
                <div
                  className={`p-2 rounded-[2px] border flex items-center gap-2 text-[10.5px] ${
                    midiStatus.type === 'ok'
                      ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                      : 'bg-red-950/50 border-red-700/60 text-red-200'
                  }`}
                >
                  {midiStatus.type === 'ok' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  )}
                  <span>{midiStatus.msg}</span>
                </div>
              )}

              {midiLearningId && (
                <div className="p-2 rounded-[2px] bg-amber-950/60 border border-amber-500 text-amber-200 text-[10.5px] font-semibold flex items-center justify-between">
                  <span>
                    MIDI Learn active: move a knob, fader, or press a button on your controller...
                  </span>
                  <button
                    type="button"
                    onClick={() => onStartMidiLearn?.(null)}
                    className="text-[9.5px] underline cursor-pointer ml-2"
                  >
                    Cancel
                  </button>
                </div>
              )}

              <div className="border border-[#2F3236] rounded-[2px] overflow-hidden divide-y divide-[#272A2D] max-h-[260px] overflow-y-auto bg-[#141617]">
                {MIDI_CONTROLS.map((ctrl) => {
                  const mapped = midiMappings?.[ctrl.id];
                  const isLearning = midiLearningId === ctrl.id;
                  return (
                    <div key={ctrl.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                      <span className="text-[10.5px] text-[#E2E5E8] font-medium truncate">
                        {ctrl.label}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[9.5px] font-mono text-[#8A8E93] min-w-[78px] text-right">
                          {mapped ? `${mapped.type.toUpperCase()} CH${mapped.channel + 1} #${mapped.data1}` : 'Unmapped'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onStartMidiLearn?.(isLearning ? null : ctrl.id)}
                          className="h-[21px] px-2 rounded-[2px] border text-[9px] font-bold uppercase cursor-pointer"
                          style={{
                            backgroundColor: isLearning ? '#D97706' : '#252729',
                            borderColor: isLearning ? '#FBBF24' : '#3E4246',
                            color: isLearning ? '#0A0A0A' : '#E0E3E6',
                          }}
                        >
                          {isLearning ? 'Listening...' : 'Learn'}
                        </button>
                        {mapped && (
                          <button
                            type="button"
                            onClick={() => onClearMidiMapping?.(ctrl.id)}
                            className="w-[20px] h-[20px] flex items-center justify-center text-[#777777] hover:text-red-400 cursor-pointer"
                            title="Clear mapping"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
