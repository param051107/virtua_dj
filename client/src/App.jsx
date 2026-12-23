import { useCallback, useEffect, useRef, useState } from 'react';
import { DeckEngine } from './audio/DeckEngine';
import { MidiManager, loadMidiMappings } from './audio/MidiManager';
import TopBar from './components/TopBar';
import DualWaveformStrip from './components/DualWaveformStrip';
import DeckPanel from './components/DeckPanel';
import CompactDeckStrip from './components/CompactDeckStrip';
import CenterMixer from './components/CenterMixer';
import FourDeckMixer from './components/FourDeckMixer';
import BrowserSection from './components/BrowserSection';
import LastWaveBrowser from './components/LastWaveBrowser';
import DiscoverView from './components/DiscoverView';
import SquareBrowser from './components/SquareBrowser';
import SpotifryBrowser from './components/SpotifryBrowser';
import DJKeyboard, { DJ_KEY_CODES } from './components/DJKeyboard';
import XYFxPad from './components/XYFxPad';
import MiniDeckDropBar from './components/MiniDeckDropBar';
import SettingsModal from './components/SettingsModal';
import ShortcutsModal from './components/ShortcutsModal';
import PhoneRemoteModal from './components/PhoneRemoteModal';
import {
  DEFAULT_API_BASE,
  checkHealth,
  fetchTrendingLastWave,
  getApiBase,
  getLocalFileUrl,
  getSpotifryProxyUrl,
  getStreamUrl,
  pollRemoteQueue,
  requestStemsSeparation,
  scanLastWaveLocal,
  searchLastWaveOnline,
} from './utils/api';

const STORAGE_FOLDER_KEY = 'vdj_lastwave_folder';
const STORAGE_PROVIDER_KEY = 'vdj_lastwave_provider_url';
const STORAGE_FOLDER_VERIFIED_KEY = 'vdj_lastwave_folder_verified';
const STORAGE_PROVIDER_VERIFIED_KEY = 'vdj_lastwave_provider_verified';
const STORAGE_API_KEY = 'vdj_api_base_url';
const STORAGE_RECENT_KEY = 'vdj_recent_tracks_v1';
const STORAGE_LAYOUT_KEY = 'vdj_layout_mode_v1';
const STORAGE_THEME_KEY = 'vdj_theme_mode_v1';
const THEMES = ['vdj-pro', 'cyberpunk', 'liquid-glass'];

const initialDeckState = () => ({
  track: null,
  isPlaying: false,
  isLoading: false,
  error: null,
  duration: 0,
  currentTime: 0,
  cuePoint: 0,
  hotCues: Array(8).fill(null),
  loopActive: false,
  loopLength: 4,
  loopStart: 0,
  playbackRate: 1.0,
  bpm: 0,
  baseBpm: 0,
  beatOffset: 0,
  musicalKey: '',
  trimIn: null,
  trimOut: null,
  keyLock: true,
  slipMode: false,
  slowedReverb: false,
  pflEnabled: false,
  crossfaderAssign: 'THRU',
  stemMode: false,
  stemState: {
    vocals: { level: 1, muted: false, solo: false },
    drums: { level: 1, muted: false, solo: false },
    bass: { level: 1, muted: false, solo: false },
    other: { level: 1, muted: false, solo: false },
  },
  peaks: null,
});

function loadRecentTracks() {
  try {
    const raw = localStorage.getItem(STORAGE_RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const engineRef = useRef(null);
  const midiRef = useRef(null);
  const localFileMapRef = useRef(new Map()); // id -> File for browser-picked local files

  // Layout switcher state (STARTER | PRO | 4-DECKS | PERFORMANCE)
  const [layoutMode, setLayoutMode] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LAYOUT_KEY);
      if (['STARTER', 'PRO', '4-DECKS', 'PERFORMANCE'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'STARTER';
  });
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState('console'); // 'console' | 'discover'
  const [discoverFocusTick, setDiscoverFocusTick] = useState(0);

  // 1-Click Pro Theme Switcher (VDJ Pro | Cyberpunk Club | Liquid Glass)
  const [themeMode, setThemeMode] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (THEMES.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'vdj-pro';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, themeMode);
    } catch {
      // ignore
    }
  }, [themeMode]);

  const handleCycleTheme = useCallback(() => {
    setThemeMode((cur) => THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length]);
  }, []);

  const [deckA, setDeckA] = useState(initialDeckState);
  const [deckB, setDeckB] = useState(initialDeckState);
  const [deckC, setDeckC] = useState(initialDeckState);
  const [deckD, setDeckD] = useState(initialDeckState);

  const [fxState, setFxState] = useState({
    A: { filter: 0, echo: 0, flanger: 0, cut: 0 },
    B: { filter: 0, echo: 0, flanger: 0, cut: 0 },
    C: { filter: 0, echo: 0, flanger: 0, cut: 0 },
    D: { filter: 0, echo: 0, flanger: 0, cut: 0 },
  });

  const [mixerState, setMixerState] = useState({
    volumeA: 0.85,
    volumeB: 0.85,
    volumeC: 0.75,
    volumeD: 0.75,
    trimA: 0,
    trimB: 0,
    trimC: 0,
    trimD: 0,
    eqA: { high: 0, mid: 0, low: 0 },
    eqB: { high: 0, mid: 0, low: 0 },
    crossfader: 0,
    mixFx: 0,
    samplerVolume: 0.8,
    pflA: false,
    pflB: false,
    pflC: false,
    pflD: false,
    xfAssign: { A: 'A', B: 'B', C: 'THRU', D: 'THRU' },
  });

  // Dual Audio Output / Pre-Cueing state
  const [masterDeviceId, setMasterDeviceId] = useState('');
  const [cueDeviceId, setCueDeviceId] = useState('');
  const [splitMono, setSplitMono] = useState(false);

  // Web MIDI state
  const [midiDevices, setMidiDevices] = useState([]);
  const [midiMappings, setMidiMappings] = useState(() => loadMidiMappings());
  const [midiLearningId, setMidiLearningId] = useState(null);

  const [masterVolume, setMasterVolume] = useState(0.85);
  const [serverOnline, setServerOnline] = useState(false);

  // Master Mix Recorder state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  // AI Stems state
  const [stemsLoading, setStemsLoading] = useState({ A: false, B: false });
  const [stemsStatus, setStemsStatus] = useState({ A: '', B: '' });

  // Automix state
  const [automixEnabled, setAutomixEnabled] = useState(false);
  const [automixStatus, setAutomixStatus] = useState('');
  const automixBusyRef = useRef(false);
  const sideviewRef = useRef([]);
  const deckARef = useRef(null);
  const deckBRef = useRef(null);

  // Settings
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lastWaveFolder, setLastWaveFolder] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_FOLDER_KEY) || '';
    } catch {
      return '';
    }
  });
  const [providerModuleUrl, setProviderModuleUrl] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_PROVIDER_KEY) || '';
    } catch {
      return '';
    }
  });
  const [folderVerified, setFolderVerified] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_FOLDER_VERIFIED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [providerVerified, setProviderVerified] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_PROVIDER_VERIFIED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [apiBase, setApiBase] = useState(() => getApiBase());
  const [onlineListLabel, setOnlineListLabel] = useState('');

  // Browser state
  const [lastWaveUiOpen, setLastWaveUiOpen] = useState(false);
  const [squareUiOpen, setSquareUiOpen] = useState(false);
  const [spotifryUiOpen, setSpotifryUiOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [remoteReceivedCount, setRemoteReceivedCount] = useState(0);
  const remoteSeqRef = useRef(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false); // Pinned/Locked state
  const [altHeld, setAltHeld] = useState(false); // Momentary Alt-Hold overlay state
  const [clubMode, setClubMode] = useState(false);
  const [bassEnergy, setBassEnergy] = useState({ A: 0, B: 0 });
  const [xyPadOpen, setXyPadOpen] = useState(false);
  const [padModes, setPadModes] = useState({ A: 'HOT CUES', B: 'HOT CUES' });
  const [activeKeyCodes, setActiveKeyCodes] = useState(() => new Set());
  const mixNowRef = useRef(false);
  const mixNowRafRef = useRef(0);
  const automixRafRef = useRef(0);
  const keyFlashTimersRef = useRef(new Map());
  const toastTimerRef = useRef(0);
  const [appToast, setAppToast] = useState(null);

  const showAppToast = useCallback((msg, color = '#22C55E', durationMs = 2800) => {
    if (!msg) return;
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setAppToast({ msg, color });
    toastTimerRef.current = setTimeout(() => {
      setAppToast((cur) => (cur?.msg === msg ? null : cur));
    }, durationMs);
  }, []);

  // Cancel any in-flight rAFs, key-flash timers, and toast timers on unmount
  useEffect(() => {
    const keyTimers = keyFlashTimersRef.current;
    return () => {
      if (mixNowRafRef.current) cancelAnimationFrame(mixNowRafRef.current);
      if (automixRafRef.current) cancelAnimationFrame(automixRafRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      keyTimers.forEach((tid) => clearTimeout(tid));
      keyTimers.clear();
    };
  }, []);

  // Surface audio stream errors cleanly via non-blocking toast
  useEffect(() => {
    if (deckA.error) showAppToast(deckA.error, '#EF4444', 4000);
  }, [deckA.error, showAppToast]);
  useEffect(() => {
    if (deckB.error) showAppToast(deckB.error, '#EF4444', 4000);
  }, [deckB.error, showAppToast]);
  useEffect(() => {
    if (deckC.error) showAppToast(deckC.error, '#EF4444', 4000);
  }, [deckC.error, showAppToast]);
  useEffect(() => {
    if (deckD.error) showAppToast(deckD.error, '#EF4444', 4000);
  }, [deckD.error, showAppToast]);
  const [isBrowserExpanded, setIsBrowserExpanded] = useState(false);
  const [consoleHeight, setConsoleHeight] = useState(298);
  const [activeSource, setActiveSource] = useState('lastwave-online');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlineTracks, setOnlineTracks] = useState([]);
  const [syncTracks, setSyncTracks] = useState([]);
  const [localTracks, setLocalTracks] = useState([]);
  const [recentTracks, setRecentTracks] = useState(() => loadRecentTracks());
  const [sideviewTracks, setSideviewTracks] = useState([]);
  const [selectedTrack, setSelectedTrack] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  // Initialize single shared DeckEngine in useRef (StrictMode-safe!)
  useEffect(() => {
    const engine = new DeckEngine((deckId, patch) => {
      if (deckId === 'A') setDeckA((prev) => ({ ...prev, ...patch }));
      else if (deckId === 'B') setDeckB((prev) => ({ ...prev, ...patch }));
      else if (deckId === 'C') setDeckC((prev) => ({ ...prev, ...patch }));
      else if (deckId === 'D') setDeckD((prev) => ({ ...prev, ...patch }));
    });
    engineRef.current = engine;

    // Periodic UI time sync across all 4 decks
    const syncTimer = setInterval(() => {
      ['A', 'B', 'C', 'D'].forEach((id) => {
        const d = engine.getDeck(id);
        if (!d || !d.isPlaying) return;
        const setter = id === 'A' ? setDeckA : id === 'B' ? setDeckB : id === 'C' ? setDeckC : setDeckD;
        setter((prev) =>
          Math.abs(prev.currentTime - d.currentTime) > 0.03
            ? { ...prev, currentTime: d.currentTime, duration: d.duration || prev.duration }
            : prev
        );
      });
    }, 60);

    // Resume AudioContext on first user interaction
    const resumeOnFirstClick = () => {
      engine.ensureResumed();
    };
    window.addEventListener('pointerdown', resumeOnFirstClick, { once: true });

    return () => {
      clearInterval(syncTimer);
      window.removeEventListener('pointerdown', resumeOnFirstClick);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Backend health check
  const probeBackend = useCallback(async () => {
    try {
      await checkHealth();
      setServerOnline(true);
    } catch {
      setServerOnline(false);
    }
  }, []);

  useEffect(() => {
    probeBackend();
    const timer = setInterval(probeBackend, 15000);
    return () => clearInterval(timer);
  }, [probeBackend, apiBase]);

  // Persist recent tracks
  const recordRecentTrack = useCallback((track) => {
    // Don't persist transient blob-only tracks as playable recent entries after reload
    const serializable = { ...track };
    setRecentTracks((prev) => {
      const filtered = prev.filter((t) => t.id !== serializable.id);
      const next = [serializable, ...filtered].slice(0, 40);
      try {
        localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Load Trending / Quick Picks from LastWave Online
  const handleLoadTrending = useCallback(async () => {
    setIsSearching(true);
    setSearchError(null);
    setOnlineListLabel('Trending / Quick Picks');
    try {
      const results = await fetchTrendingLastWave();
      setOnlineTracks(results);
      setServerOnline(true);
    } catch (err) {
      setOnlineListLabel('');
      setSearchError(
        err?.message || 'Unable to load Trending picks. Ensure the FastAPI server is running on port 8000.'
      );
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Automatically populate LastWave Online with Trending / Quick Picks on startup
  useEffect(() => {
    handleLoadTrending();
  }, [handleLoadTrending]);

  const handleOpenLastWaveUI = useCallback(() => {
    setKeyboardOpen(false);
    setSquareUiOpen(false);
    setSpotifryUiOpen(false);
    setLastWaveUiOpen(true);
    setActiveSource('lastwave-online');
    if (onlineTracks.length === 0 && !isSearching) {
      handleLoadTrending();
    }
  }, [onlineTracks.length, isSearching, handleLoadTrending]);

  const handleToggleLastWaveUI = useCallback(() => {
    const next = !lastWaveUiOpen;
    setKeyboardOpen(false);
    setSquareUiOpen(false);
    setSpotifryUiOpen(false);
    setLastWaveUiOpen(next);
    if (next) {
      setActiveSource('lastwave-online');
      if (onlineTracks.length === 0 && !isSearching) {
        handleLoadTrending();
      }
    }
  }, [lastWaveUiOpen, onlineTracks.length, isSearching, handleLoadTrending]);

  const handleOpenSquareUI = useCallback(() => {
    setKeyboardOpen(false);
    setLastWaveUiOpen(false);
    setSpotifryUiOpen(false);
    setSquareUiOpen(true);
    setActiveSource('lastwave-online');
    if (onlineTracks.length === 0 && !isSearching) {
      handleLoadTrending();
    }
  }, [onlineTracks.length, isSearching, handleLoadTrending]);

  const handleToggleSquareUI = useCallback(() => {
    const next = !squareUiOpen;
    setKeyboardOpen(false);
    setLastWaveUiOpen(false);
    setSpotifryUiOpen(false);
    setSquareUiOpen(next);
    if (next) {
      setActiveSource('lastwave-online');
      if (onlineTracks.length === 0 && !isSearching) {
        handleLoadTrending();
      }
    }
  }, [squareUiOpen, onlineTracks.length, isSearching, handleLoadTrending]);

  const handleOpenSpotifryUI = useCallback(() => {
    setKeyboardOpen(false);
    setLastWaveUiOpen(false);
    setSquareUiOpen(false);
    setSpotifryUiOpen(true);
  }, []);

  const handleToggleSpotifryUI = useCallback(() => {
    const next = !spotifryUiOpen;
    setKeyboardOpen(false);
    setLastWaveUiOpen(false);
    setSquareUiOpen(false);
    setSpotifryUiOpen(next);
  }, [spotifryUiOpen]);

  const handleToggleKeyboard = useCallback(() => {
    setKeyboardOpen((prev) => {
      const next = !prev;
      if (next) {
        setLastWaveUiOpen(false);
        setSquareUiOpen(false);
        setSpotifryUiOpen(false);
      }
      return next;
    });
  }, []);

  // Load any track onto Deck A or B (or C / D)
  const handleLoadDeck = useCallback(
    async (deckId, track, { autoPlay = false } = {}) => {
      const engine = engineRef.current;
      if (!engine || !track) return;
      await engine.ensureResumed();

      let resolvedTrack = track;
      let streamUrl = '';
      let isObjectUrl = false;

      // JioSaavn 320 kbps stream via CORS-safe proxy
      if (track.source === 'jiosaavn' && track.stream_url) {
        streamUrl = getSpotifryProxyUrl(track.stream_url);
      } else if (track.source === 'square-spotify' || String(track.id || '').startsWith('sp:')) {
        try {
          const query = `${track.title || ''} ${track.artist || ''}`.trim();
          const matches = await searchLastWaveOnline(query);
          if (!matches.length) throw new Error('No matching audio stream found.');
          const top = matches[0];
          resolvedTrack = {
            ...track,
            id: top.id,
            thumbnail: track.thumbnail || top.thumbnail,
            duration: track.duration && track.duration !== '--:--' ? track.duration : top.duration,
            duration_seconds: track.duration_seconds || top.duration_seconds,
            source: 'Square (Spotify → YT)',
          };
          streamUrl = getStreamUrl(top.id);
        } catch (err) {
          showAppToast(`Could not resolve "${track.title}": ${err?.message || err}`, '#EF4444', 4000);
          return;
        }
      } else if (track.source === 'Local Music' || track.isBrowserLocal) {
        const fileObj = localFileMapRef.current.get(track.id);
        if (fileObj) {
          streamUrl = URL.createObjectURL(fileObj);
          isObjectUrl = true;
        } else if (track.path) {
          streamUrl = getLocalFileUrl(track.path);
        } else {
          return;
        }
      } else if (track.path && track.source === 'LastWave Sync') {
        streamUrl = getLocalFileUrl(track.path);
      } else if (
        track.source === 'lastwave' ||
        track.source === 'LastWave Online' ||
        (track.id && !String(track.id).startsWith('local:') && !String(track.id).startsWith('browser:'))
      ) {
        streamUrl = getStreamUrl(track.id);
      } else if (track.path) {
        streamUrl = getLocalFileUrl(track.path);
      } else {
        return;
      }

      setSelectedTrack(resolvedTrack);
      recordRecentTrack(resolvedTrack);
      const deck = engine.getDeck(deckId);
      await deck.loadTrack(resolvedTrack, streamUrl, { isObjectUrl });
      if (autoPlay) {
        deck.play().catch(() => {});
      }
    },
    [recordRecentTrack]
  );

  // Pick local files via browser dialog
  const handlePickLocalFiles = useCallback((files) => {
    const newTracks = files.map((file, i) => {
      const id = `browser:${file.name}-${file.size}-${file.lastModified}-${i}`;
      localFileMapRef.current.set(id, file);
      const baseName = file.name.replace(/\.[^.]+$/, '');
      const hasDash = baseName.includes(' - ');
      const [artist, title] = hasDash ? baseName.split(' - ', 2) : ['Local File', baseName];
      return {
        id,
        title: title.trim() || baseName,
        artist: artist.trim() || 'Local File',
        album: 'Local Music',
        duration: '--:--',
        duration_seconds: null,
        thumbnail: '',
        source: 'Local Music',
        isBrowserLocal: true,
      };
    });

    setLocalTracks((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      return [...newTracks.filter((t) => !existingIds.has(t.id)), ...prev];
    });
    setActiveSource('local');
    setSearchError(null);
  }, []);

  // Search LastWave Online via FastAPI /search
  const handleSearchOnline = useCallback(async (query) => {
    const trimmed = (query || '').trim();
    if (!trimmed) return;
    setIsSearching(true);
    setSearchError(null);
    setOnlineListLabel(`Results for "${trimmed}"`);
    try {
      const results = await searchLastWaveOnline(trimmed);
      setOnlineTracks(results);
      setServerOnline(true);
    } catch (err) {
      setSearchError(err?.message || 'Failed to search LastWave Online. Is the FastAPI server running?');
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Scan LastWave Sync local folder via FastAPI /lastwave-local
  const handleScanSyncFolder = useCallback(async (folderOverride) => {
    const targetFolder = (folderOverride ?? lastWaveFolder ?? '').trim();
    if (!targetFolder) {
      setSyncTracks([]);
      return;
    }
    setIsSearching(true);
    setSearchError(null);
    try {
      const data = await scanLastWaveLocal(targetFolder);
      setSyncTracks(Array.isArray(data.results) ? data.results : []);
      setServerOnline(true);
    } catch (err) {
      setSearchError(err?.message || 'Failed to scan LastWave Downloads folder.');
    } finally {
      setIsSearching(false);
    }
  }, [lastWaveFolder]);

  // Auto-scan when switching to LastWave Sync if folder is configured
  const handleSelectSource = useCallback(
    (source) => {
      setActiveSource(source);
      setSearchError(null);
      if (source === 'lastwave-sync' && lastWaveFolder) {
        handleScanSyncFolder(lastWaveFolder);
      }
    },
    [lastWaveFolder, handleScanSyncFolder]
  );

  // Keep refs synced for Automix timer without recreating intervals
  useEffect(() => {
    sideviewRef.current = sideviewTracks;
  }, [sideviewTracks]);
  useEffect(() => {
    deckARef.current = deckA;
  }, [deckA]);
  useEffect(() => {
    deckBRef.current = deckB;
  }, [deckB]);

  // Live recording timer
  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  // Master Mix Recorder toggle
  const handleToggleRecord = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      if (!isRecording) {
        await engine.startRecording();
        setRecordSeconds(0);
        setIsRecording(true);
      } else {
        setIsRecording(false);
        await engine.stopRecording();
      }
    } catch (err) {
      setIsRecording(false);
      showAppToast(err?.message || 'Unable to start mix recording.', '#EF4444', 3500);
    }
  }, [isRecording, showAppToast]);

  // Prepare / toggle AI Stems for a deck
  const handlePrepareStems = useCallback(async (deckId) => {
    const engine = engineRef.current;
    const deck = engine?.getDeck(deckId);
    if (!deck || !deck.track) return;

    if (deck.stemMode) {
      deck.disableStems();
      setStemsStatus((prev) => ({ ...prev, [deckId]: '' }));
      return;
    }

    const trackId = String(deck.track.id || '');
    if (!trackId || trackId.startsWith('local:') || trackId.startsWith('browser:')) {
      const msg = 'AI Stems requires a cached LastWave Online track.';
      setStemsStatus((prev) => ({
        ...prev,
        [deckId]: msg,
      }));
      showAppToast(msg, '#F59E0B', 3500);
      return;
    }

    setStemsLoading((prev) => ({ ...prev, [deckId]: true }));
    setStemsStatus((prev) => ({ ...prev, [deckId]: 'Separating track into 4 stems...' }));
    try {
      const data = await requestStemsSeparation(trackId);
      if (data.status === 'unavailable') {
        const msg =
          data.message ||
          'Demucs is not installed on the server. Install with: pip install demucs torch torchaudio';
        setStemsStatus((prev) => ({ ...prev, [deckId]: msg }));
        showAppToast(msg, '#F59E0B', 4500);
      } else if (data.status === 'ready' && data.stems) {
        await deck.loadStems(data.stems);
        setStemsStatus((prev) => ({ ...prev, [deckId]: 'True 4-track stems active.' }));
        showAppToast(`Deck ${deckId}: 4-track stems ready`, '#22C55E');
      }
    } catch (err) {
      const msg = err?.message || 'Stem separation failed.';
      setStemsStatus((prev) => ({ ...prev, [deckId]: msg }));
      showAppToast(msg, '#EF4444', 4000);
    } finally {
      setStemsLoading((prev) => ({ ...prev, [deckId]: false }));
    }
  }, [showAppToast]);

  // Reorder Automix queue
  const handleReorderSideview = useCallback((fromIdx, toIdx) => {
    setSideviewTracks((prev) => {
      if (toIdx < 0 || toIdx >= prev.length || fromIdx === toIdx) return prev;
      const next = [...prev];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      return next;
    });
  }, []);

  // Automix background monitor: 15s before active deck finishes -> load idle deck, sync BPM, play, smooth 8s crossfade!
  useEffect(() => {
    if (!automixEnabled) {
      setAutomixStatus('');
      return;
    }

    const timer = setInterval(async () => {
      if (automixBusyRef.current) return;
      const engine = engineRef.current;
      if (!engine) return;

      const dA = engine.getDeck('A');
      const dB = engine.getDeck('B');
      const activeId = dA.isPlaying && !dB.isPlaying ? 'A' : dB.isPlaying && !dA.isPlaying ? 'B' : null;
      if (!activeId) {
        setAutomixStatus(sideviewRef.current.length ? 'Waiting for playing deck...' : 'Queue is empty');
        return;
      }

      const activeDeck = activeId === 'A' ? dA : dB;
      const idleId = activeId === 'A' ? 'B' : 'A';
      const endTarget = activeDeck.effectiveEndTime || activeDeck.duration;
      const remain = endTarget > 0 ? endTarget - activeDeck.currentTime : 999;

      if (remain > 15) {
        setAutomixStatus(
          sideviewRef.current.length
            ? `Deck ${activeId} • next mix in ${Math.max(0, Math.round(remain - 15))}s`
            : `Deck ${activeId} playing • add tracks to queue`
        );
        return;
      }

      if (remain <= 15 && remain > 0 && sideviewRef.current.length > 0) {
        automixBusyRef.current = true;
        const nextTrack = sideviewRef.current[0];
        setSideviewTracks((prev) => prev.slice(1));
        setAutomixStatus(`Loading "${nextTrack.title}" on Deck ${idleId}...`);

        try {
          await handleLoadDeck(idleId, nextTrack);
          const idleDeck = engine.getDeck(idleId);

          // Wait up to 8s for metadata / audio readiness
          const startWait = performance.now();
          while (performance.now() - startWait < 8000 && idleDeck.audio.readyState < 2) {
            await new Promise((r) => setTimeout(r, 150));
          }

          engine.syncDeck(idleId);
          await idleDeck.play();

          setAutomixStatus(`Crossfading ${activeId} → ${idleId} (8s)...`);
          const startXf = engine.crossfader;
          const targetXf = idleId === 'B' ? 1 : -1;
          const fadeMs = 8000;
          const fadeStart = performance.now();

          await new Promise((resolve) => {
            const step = () => {
              const t = Math.min(1, (performance.now() - fadeStart) / fadeMs);
              // Smooth cosine ease-in-out
              const eased = 0.5 - Math.cos(t * Math.PI) * 0.5;
              const val = Math.round((startXf + (targetXf - startXf) * eased) * 100) / 100;
              engine.setCrossfader(val);
              setMixerState((prev) => ({ ...prev, crossfader: val }));
              if (t < 1) {
                automixRafRef.current = requestAnimationFrame(step);
              } else {
                automixRafRef.current = 0;
                resolve();
              }
            };
            automixRafRef.current = requestAnimationFrame(step);
          });

          activeDeck.pause();
          setAutomixStatus(`Now playing on Deck ${idleId}`);
        } catch {
          setAutomixStatus('Automix transition skipped');
        } finally {
          automixBusyRef.current = false;
        }
      }
    }, 300);

    return () => clearInterval(timer);
  }, [automixEnabled, handleLoadDeck]);

  // Save settings modal
  const handleSaveSettings = ({
    lastWaveFolder: nextFolder,
    providerModuleUrl: nextProvider,
    folderVerified: nextFolderVerified,
    providerVerified: nextProviderVerified,
    apiBase: nextApi,
  }) => {
    const cleanApi = nextApi || DEFAULT_API_BASE;
    setLastWaveFolder(nextFolder);
    setProviderModuleUrl(nextProvider || '');
    setFolderVerified(Boolean(nextFolderVerified));
    setProviderVerified(Boolean(nextProviderVerified));
    setApiBase(cleanApi);
    try {
      localStorage.setItem(STORAGE_FOLDER_KEY, nextFolder);
      localStorage.setItem(STORAGE_PROVIDER_KEY, nextProvider || '');
      localStorage.setItem(STORAGE_FOLDER_VERIFIED_KEY, String(Boolean(nextFolderVerified)));
      localStorage.setItem(STORAGE_PROVIDER_VERIFIED_KEY, String(Boolean(nextProviderVerified)));
      localStorage.setItem(STORAGE_API_KEY, cleanApi);
    } catch {
      // ignore
    }
    probeBackend();
    if (nextFolder) {
      setActiveSource('lastwave-sync');
      handleScanSyncFolder(nextFolder);
    }
  };

  const lastWaveConnected = folderVerified || providerVerified;

  // Layout switcher handler
  const handleChangeLayout = useCallback((nextLayout) => {
    setLayoutMode(nextLayout);
    try {
      localStorage.setItem(STORAGE_LAYOUT_KEY, nextLayout);
    } catch {
      // ignore
    }
    if (nextLayout === 'PERFORMANCE') setConsoleHeight(350);
    else if (nextLayout === 'PRO') setConsoleHeight(328);
    else if (nextLayout === '4-DECKS') setConsoleHeight(336);
    else setConsoleHeight(298);
  }, []);

  // Dual Audio Output / Pre-Cueing handler
  const handleApplyAudioOutputs = useCallback(async ({ masterDeviceId: mId, cueDeviceId: cId, splitMono: sm }) => {
    const engine = engineRef.current;
    if (!engine) return;
    await engine.ensureResumed();
    setMasterDeviceId(mId || '');
    setCueDeviceId(cId || '');
    setSplitMono(Boolean(sm));
    engine.setSplitMono(Boolean(sm));
    if (mId !== undefined) await engine.setMasterOutputDevice(mId);
    if (!sm && cId !== undefined) await engine.setCueOutputDevice(cId);
  }, []);

  // Mixer handlers (all 4 decks supported)
  const handleVolumeChange = useCallback((deckId, val) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.getDeck(deckId).setVolume(val);
    setMixerState((prev) => ({
      ...prev,
      [`volume${deckId}`]: val,
    }));
  }, []);

  const handleTrimChange = useCallback((deckId, val) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.getDeck(deckId).setTrim(val);
    setMixerState((prev) => ({
      ...prev,
      [`trim${deckId}`]: val,
    }));
  }, []);

  const handleCrossfaderAssign = useCallback((deckId, assign) => {
    engineRef.current?.setCrossfaderAssign(deckId, assign);
    setMixerState((prev) => ({
      ...prev,
      xfAssign: { ...prev.xfAssign, [deckId]: assign },
    }));
  }, []);

  const handleEqChange = useCallback((deckId, band, val) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.getDeck(deckId).setEQ(band, val);
    const key = deckId === 'A' ? 'eqA' : 'eqB';
    setMixerState((prev) => ({
      ...prev,
      [key]: { ...prev[key], [band]: val },
    }));
  }, []);

  const handleStemMute = (deckId, stemKey) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.getDeck(deckId).toggleStemMute(stemKey);
  };

  const handleStemSolo = (deckId, stemKey) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.getDeck(deckId).toggleStemSolo(stemKey);
  };

  const handleCrossfaderChange = useCallback((val) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.setCrossfader(val);
    setMixerState((prev) => ({ ...prev, crossfader: val }));
  }, []);

  const handleMixFxChange = useCallback((val) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.setMixFx(val);
    setMixerState((prev) => ({ ...prev, mixFx: val }));
  }, []);

  const handleSamplerVolumeChange = useCallback((val) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.setSamplerVolume(val);
    setMixerState((prev) => ({ ...prev, samplerVolume: val }));
  }, []);

  const handleToggleCueHeadphones = useCallback((deckId) => {
    engineRef.current?.ensureResumed();
    const deck = engineRef.current?.getDeck(deckId);
    if (!deck) return;
    const next = !deck.pflEnabled;
    deck.setPfl(next);
    setMixerState((prev) => ({ ...prev, [`pfl${deckId}`]: next }));
  }, []);

  const handleMasterVolumeChange = useCallback((val) => {
    engineRef.current?.ensureResumed();
    engineRef.current?.setMasterVolume(val);
    setMasterVolume(val);
  }, []);

  // Deck FX handlers
  const handleFxChange = useCallback((deckId, param, val) => {
    engineRef.current?.ensureResumed();
    const deck = engineRef.current?.getDeck(deckId);
    if (deck) {
      if (param === 'filter') deck.setFilter(val);
      if (param === 'echo') deck.setEcho(val);
      if (param === 'flanger') deck.setFlanger(val);
      if (param === 'cut') deck.setCut(val);
    }
    setFxState((prev) => ({
      ...prev,
      [deckId]: { ...prev[deckId], [param]: val },
    }));
  }, []);

  // Initialize Web MIDI Manager
  const handleInitMidi = useCallback(async () => {
    if (!midiRef.current) {
      midiRef.current = new MidiManager(
        (controlId, norm) => {
          const engine = engineRef.current;
          if (!engine) return;
          switch (controlId) {
            case 'playA': engine.getDeck('A').togglePlay(); break;
            case 'cueA': engine.getDeck('A').triggerCue(); break;
            case 'syncA': engine.syncDeck('A'); break;
            case 'volA': handleVolumeChange('A', norm); break;
            case 'filterA': handleFxChange('A', 'filter', norm * 2 - 1); break;
            case 'pitchA': engine.getDeck('A').setPlaybackRate(0.85 + norm * 0.30); break;
            case 'eqHighA': handleEqChange('A', 'high', norm * 2 - 1); break;
            case 'eqMidA': handleEqChange('A', 'mid', norm * 2 - 1); break;
            case 'eqLowA': handleEqChange('A', 'low', norm * 2 - 1); break;
            case 'playB': engine.getDeck('B').togglePlay(); break;
            case 'cueB': engine.getDeck('B').triggerCue(); break;
            case 'syncB': engine.syncDeck('B'); break;
            case 'volB': handleVolumeChange('B', norm); break;
            case 'filterB': handleFxChange('B', 'filter', norm * 2 - 1); break;
            case 'pitchB': engine.getDeck('B').setPlaybackRate(0.85 + norm * 0.30); break;
            case 'eqHighB': handleEqChange('B', 'high', norm * 2 - 1); break;
            case 'eqMidB': handleEqChange('B', 'mid', norm * 2 - 1); break;
            case 'eqLowB': handleEqChange('B', 'low', norm * 2 - 1); break;
            case 'crossfader': handleCrossfaderChange(norm * 2 - 1); break;
            case 'mixFx': handleMixFxChange(norm * 2 - 1); break;
            case 'masterVol': handleMasterVolumeChange(norm); break;
            default: break;
          }
        },
        (_targetId, _mapping, allMappings) => {
          setMidiLearningId(null);
          setMidiMappings({ ...allMappings });
        },
        (devices) => setMidiDevices([...devices])
      );
    }
    return midiRef.current.init();
  }, [
    handleVolumeChange,
    handleFxChange,
    handleEqChange,
    handleCrossfaderChange,
    handleMixFxChange,
    handleMasterVolumeChange,
  ]);

  // Cross-tab BroadcastChannel bridge for standalone /lastwave page
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('vdj-lastwave-bridge');
    ch.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'PING') {
        ch.postMessage({ type: 'PONG' });
        return;
      }
      if (msg.type === 'LOAD_DECK' && msg.track) {
        if (msg.deck === 'A') {
          handleLoadDeck('A', msg.track);
          showAppToast(`Loaded "${msg.track.title}" on Deck A`, '#00A8E8');
        } else if (msg.deck === 'B') {
          handleLoadDeck('B', msg.track);
          showAppToast(`Loaded "${msg.track.title}" on Deck B`, '#E53935');
        } else if (msg.deck === 'QUEUE') {
          setSideviewTracks((prev) =>
            prev.some((x) => x.id === msg.track.id) ? prev : [...prev, msg.track]
          );
          showAppToast(`Queued "${msg.track.title}"`, '#22C55E');
        }
      }
    };
    ch.postMessage({ type: 'PONG' });
    return () => ch.close();
  }, [handleLoadDeck, showAppToast]);

  // Phone-to-DJ LAN Bridge polling (every 2 seconds)
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const data = await pollRemoteQueue(remoteSeqRef.current);
        if (typeof data.latest_seq === 'number' && data.latest_seq > remoteSeqRef.current) {
          remoteSeqRef.current = data.latest_seq;
        }
        const items = Array.isArray(data.items) ? data.items : [];
        if (items.length > 0) {
          setRemoteReceivedCount((c) => c + items.length);
          for (const item of items) {
            if (!item.track) continue;
            if (item.action === 'deckA') {
              await handleLoadDeck('A', item.track);
            } else if (item.action === 'deckB') {
              await handleLoadDeck('B', item.track);
            } else {
              setSideviewTracks((prev) =>
                prev.some((x) => x.id === item.track.id) ? prev : [...prev, item.track]
              );
            }
          }
        }
      } catch {
        // Ignore offline polling errors silently
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [handleLoadDeck]);

  // Club Vibe real-time bass energy polling (drives neon pulse rings & kick strobe)
  useEffect(() => {
    if (!clubMode) {
      setBassEnergy({ A: 0, B: 0 });
      return;
    }
    const timer = setInterval(() => {
      const engine = engineRef.current;
      if (engine) setBassEnergy(engine.getBassEnergies());
    }, 45);
    return () => clearInterval(timer);
  }, [clubMode]);

  // XY FX Pad handlers
  const handleApplyXY = useCallback(
    (target, filterVal, echoVal) => {
      const targets = target === 'BOTH' ? ['A', 'B'] : [target];
      targets.forEach((id) => {
        handleFxChange(id, 'filter', filterVal);
        handleFxChange(id, 'echo', echoVal);
      });
    },
    [handleFxChange]
  );

  const handleResetXY = useCallback(
    (target) => {
      const targets = target === 'BOTH' ? ['A', 'B'] : [target];
      targets.forEach((id) => {
        handleFxChange(id, 'filter', 0);
        handleFxChange(id, 'echo', 0);
      });
    },
    [handleFxChange]
  );

  // Smooth 4-second MIX NOW auto-sync crossfade (triggered by BACKSPACE)
  const handleMixNow = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || mixNowRef.current) return;
    const dA = engine.getDeck('A');
    const dB = engine.getDeck('B');
    const targetId = dA.isPlaying && !dB.isPlaying ? 'B' : !dA.isPlaying && dB.isPlaying ? 'A' : engine.crossfader < 0 ? 'B' : 'A';
    const targetDeck = engine.getDeck(targetId);
    if (!targetDeck.track) return;

    mixNowRef.current = true;
    engine.ensureResumed();
    engine.syncDeck(targetId);
    targetDeck.play();

    const startXf = engine.crossfader;
    const targetXf = targetId === 'B' ? 1 : -1;
    const fadeStart = performance.now();
    const fadeMs = 4000;

    const step = () => {
      const t = Math.min(1, (performance.now() - fadeStart) / fadeMs);
      const eased = 0.5 - Math.cos(t * Math.PI) * 0.5;
      const val = Math.round((startXf + (targetXf - startXf) * eased) * 100) / 100;
      engine.setCrossfader(val);
      setMixerState((prev) => ({ ...prev, crossfader: val }));
      if (t < 1) {
        mixNowRafRef.current = requestAnimationFrame(step);
      } else {
        mixNowRafRef.current = 0;
        mixNowRef.current = false;
      }
    };
    mixNowRafRef.current = requestAnimationFrame(step);
  }, []);

  // Unified DJ Keyboard trigger handler (used by BOTH real keydown & clicking keycaps!)
  const handleTriggerDjKey = useCallback(
    (code) => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.ensureResumed();

      const PAD_CYCLE = ['HOT CUES', 'ROLL', 'SCRATCH', 'SAMPLER'];
      const LOOP_STEPS = [0.25, 0.5, 1, 2, 4, 8, 16];

      const stepLoop = (deckId, dir) => {
        const d = engine.getDeck(deckId);
        const idx = LOOP_STEPS.indexOf(d.loopLength);
        const nextIdx = Math.max(0, Math.min(LOOP_STEPS.length - 1, (idx === -1 ? 4 : idx) + dir));
        d.setLoopLength(LOOP_STEPS[nextIdx]);
      };

      const firePad = (deckId, padIdx) => {
        const mode = padModes[deckId] || 'HOT CUES';
        const d = engine.getDeck(deckId);
        if (mode === 'HOT CUES') d.triggerHotCue(padIdx);
        else if (mode === 'ROLL') {
          const beats = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16][padIdx];
          d.toggleLoop(beats);
        } else if (mode === 'SCRATCH') {
          const types = ['baby', 'transformer', 'chirp', 'flare', '2-click', 'tear', 'stab', 'spin'];
          d.triggerScratch(types[padIdx]);
        } else {
          engine.triggerSampler(padIdx);
        }
      };

      const cyclePadPage = (deckId) => {
        setPadModes((prev) => {
          const cur = prev[deckId] || 'HOT CUES';
          const next = PAD_CYCLE[(PAD_CYCLE.indexOf(cur) + 1) % PAD_CYCLE.length];
          return { ...prev, [deckId]: next };
        });
      };

      // Flash key visually for mouse clicks (timers tracked & cleaned up on unmount)
      setActiveKeyCodes((prev) => {
        const next = new Set(prev);
        next.add(code);
        return next;
      });
      const prevTimer = keyFlashTimersRef.current.get(code);
      if (prevTimer) clearTimeout(prevTimer);
      const tid = setTimeout(() => {
        keyFlashTimersRef.current.delete(code);
        setActiveKeyCodes((prev) => {
          if (!prev.has(code)) return prev;
          const next = new Set(prev);
          next.delete(code);
          return next;
        });
      }, 160);
      keyFlashTimersRef.current.set(code, tid);

      switch (code) {
        // Deck A (Cyan)
        case 'Digit1': engine.getDeck('A').togglePlay(); break;
        case 'Digit2': engine.getDeck('A').triggerCue(); break;
        case 'Digit3': engine.getDeck('A').pause(); break;
        case 'Digit4': engine.getDeck('A').toggleLoop(); break;
        case 'Digit5': stepLoop('A', -1); break;
        case 'Digit6': stepLoop('A', 1); break;
        case 'KeyQ': engine.syncDeck('A'); break;
        case 'KeyW': engine.getDeck('A').nudge(-0.15); break;
        case 'KeyE': engine.getDeck('A').nudge(0.15); break;
        case 'KeyR': engine.getDeck('A').setPlaybackRate(engine.getDeck('A').playbackRate - 0.01); break;
        case 'KeyT': engine.getDeck('A').setPlaybackRate(engine.getDeck('A').playbackRate + 0.01); break;
        case 'KeyY': engine.getDeck('A').setPlaybackRate(1.0); break;
        case 'KeyA': firePad('A', 0); break;
        case 'KeyS': firePad('A', 1); break;
        case 'KeyD': firePad('A', 2); break;
        case 'KeyF': firePad('A', 3); break;
        case 'KeyG': cyclePadPage('A'); break;
        case 'KeyZ': firePad('A', 4); break;
        case 'KeyX': firePad('A', 5); break;
        case 'KeyC': firePad('A', 6); break;
        case 'KeyV': firePad('A', 7); break;

        // Deck B (Red)
        case 'Digit7': engine.getDeck('B').togglePlay(); break;
        case 'Digit8': engine.getDeck('B').triggerCue(); break;
        case 'Digit9': engine.getDeck('B').pause(); break;
        case 'Digit0': engine.getDeck('B').toggleLoop(); break;
        case 'Minus': stepLoop('B', -1); break;
        case 'Equal': stepLoop('B', 1); break;
        case 'KeyU': engine.syncDeck('B'); break;
        case 'KeyI': engine.getDeck('B').nudge(-0.15); break;
        case 'KeyO': engine.getDeck('B').nudge(0.15); break;
        case 'KeyP': engine.getDeck('B').setPlaybackRate(engine.getDeck('B').playbackRate - 0.01); break;
        case 'BracketLeft': engine.getDeck('B').setPlaybackRate(engine.getDeck('B').playbackRate + 0.01); break;
        case 'BracketRight': engine.getDeck('B').setPlaybackRate(1.0); break;
        case 'KeyJ': firePad('B', 0); break;
        case 'KeyK': firePad('B', 1); break;
        case 'KeyL': firePad('B', 2); break;
        case 'Semicolon': firePad('B', 3); break;
        case 'Quote': cyclePadPage('B'); break;
        case 'KeyM': firePad('B', 4); break;
        case 'Comma': firePad('B', 5); break;
        case 'Period': firePad('B', 6); break;
        case 'Slash': firePad('B', 7); break;

        // Global
        case 'Backquote': {
          const aOn = engine.getDeck('A').pflEnabled;
          engine.getDeck('A').setPfl(!aOn);
          engine.getDeck('B').setPfl(aOn);
          setMixerState((prev) => ({ ...prev, pflA: !aOn, pflB: aOn }));
          break;
        }
        case 'Backspace': handleMixNow(); break;
        case 'Space': {
          const dA = engine.getDeck('A');
          const dB = engine.getDeck('B');
          if (dA.track && !dA.isPlaying) dA.play();
          else if (dB.track && !dB.isPlaying) dB.play();
          else if (dA.track) dA.togglePlay();
          break;
        }
        case 'ArrowLeft':
          handleCrossfaderChange(Math.max(-1, engine.crossfader - 0.1));
          break;
        case 'ArrowRight':
          handleCrossfaderChange(Math.min(1, engine.crossfader + 0.1));
          break;
        case 'ArrowUp':
          engine.getDeck('A').setPlaybackRate(engine.getDeck('A').playbackRate - 0.01);
          engine.getDeck('B').setPlaybackRate(engine.getDeck('B').playbackRate - 0.01);
          break;
        case 'ArrowDown':
          engine.getDeck('A').setPlaybackRate(engine.getDeck('A').playbackRate + 0.01);
          engine.getDeck('B').setPlaybackRate(engine.getDeck('B').playbackRate + 0.01);
          break;
        default:
          break;
      }
    },
    [padModes, handleMixNow, handleCrossfaderChange]
  );

  // Global Alt + Key DJ Keyboard listener (prevents Chrome menu bar & Alt+Left/Right navigation!)
  useEffect(() => {
    const isTypingTarget = (el) => {
      const tag = el?.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable;
    };

    const isAltKey = (e) => e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight';

    const onKeyDown = (e) => {
      // Ctrl+K or Ctrl+F jumps straight to Discover Search (works even inside other tabs)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K' || e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        e.stopPropagation();
        setWorkspaceMode('discover');
        setDiscoverFocusTick((n) => n + 1);
        return;
      }

      if (isTypingTarget(e.target)) return;

      // Bare Alt press -> show overlay & block Chrome menu bar focus
      if (isAltKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        setAltHeld(true);
        return;
      }

      if (e.key === '?' && !e.altKey) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setSettingsOpen(false);
        setXyPadOpen(false);
        setPhoneModalOpen(false);
        setAltHeld(false);
        setActiveKeyCodes(new Set());
        return;
      }

      // REQUIRE Alt + Key for all DJ keyboard shortcuts
      if (!e.altKey) return;

      if (!DJ_KEY_CODES.has(e.code)) return;

      // Block Chrome Alt+F, Alt+E, Alt+Left/Right back/forward, Alt+Space window menu
      e.preventDefault();
      e.stopPropagation();

      setAltHeld(true);
      setActiveKeyCodes((prev) => {
        const next = new Set(prev);
        next.add(e.code);
        return next;
      });

      // Avoid auto-repeat spam for toggles/cues/pads
      if (
        e.repeat &&
        ![
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'KeyW',
          'KeyE',
          'KeyI',
          'KeyO',
          'KeyR',
          'KeyT',
          'KeyP',
          'BracketLeft',
        ].includes(e.code)
      ) {
        return;
      }

      handleTriggerDjKey(e.code);
    };

    const onKeyUp = (e) => {
      if (isAltKey(e)) {
        // Prevent Chrome from focusing the 3-dot/menu bar on Alt release
        e.preventDefault();
        e.stopPropagation();
        setAltHeld(false);
        setActiveKeyCodes(new Set());
        return;
      }
      setActiveKeyCodes((prev) => {
        if (!prev.has(e.code)) return prev;
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
    };

    const onBlur = () => {
      setAltHeld(false);
      setActiveKeyCodes(new Set());
    };

    const onVisibility = () => {
      if (document.hidden) onBlur();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handleTriggerDjKey]);

  // Active track list for BrowserSection
  const activeTracks =
    activeSource === 'lastwave-online'
      ? onlineTracks
      : activeSource === 'lastwave-sync'
      ? syncTracks
      : activeSource === 'local'
      ? localTracks
      : recentTracks;

  // Determine beat phase bar source
  const beatSourcePlaying = deckA.isPlaying || deckB.isPlaying;
  const beatBpm = deckA.isPlaying
    ? deckA.bpm || 124
    : deckB.isPlaying
    ? deckB.bpm || 124
    : deckA.bpm || deckB.bpm || 0;

  // Horizontal drag-resizer between DJ Console and Bottom Browser
  const handleStartResize = (e) => {
    if (e.button !== 0 || isBrowserExpanded) return;
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = consoleHeight;

    const onMove = (ev) => {
      const next = Math.max(254, Math.min(440, startHeight + (ev.clientY - startY)));
      setConsoleHeight(next);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const kickFlash = clubMode && (bassEnergy.A > 0.72 || bassEnergy.B > 0.72);

  const activeBrowserTab = keyboardOpen
    ? 'keyboard'
    : spotifryUiOpen
    ? 'spotifry'
    : squareUiOpen
    ? 'square'
    : lastWaveUiOpen
    ? 'lastwave'
    : 'classic';

  const handleSelectBrowserTab = (tabId) => {
    if (tabId === 'lastwave') {
      handleOpenLastWaveUI();
    } else if (tabId === 'square') {
      handleOpenSquareUI();
    } else if (tabId === 'spotifry') {
      handleOpenSpotifryUI();
    } else if (tabId === 'keyboard') {
      setLastWaveUiOpen(false);
      setSquareUiOpen(false);
      setSpotifryUiOpen(false);
      setKeyboardOpen(true);
    } else {
      setLastWaveUiOpen(false);
      setSquareUiOpen(false);
      setSpotifryUiOpen(false);
      setKeyboardOpen(false);
    }
  };

  return (
    <div
      className="w-screen h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col overflow-hidden transition-colors duration-200"
      style={{
        boxShadow: kickFlash
          ? 'inset 0 0 36px rgba(168, 85, 247, 0.55), inset 0 0 12px rgba(0, 168, 232, 0.45)'
          : undefined,
      }}
    >
      {/* 1. Sleek De-Cluttered Top Window Bar (40px) */}
      <TopBar
        masterVolume={masterVolume}
        onMasterVolumeChange={handleMasterVolumeChange}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        layoutMode={layoutMode}
        onChangeLayout={handleChangeLayout}
        workspaceMode={workspaceMode}
        onChangeWorkspace={setWorkspaceMode}
        themeMode={themeMode}
        onCycleTheme={handleCycleTheme}
        serverOnline={serverOnline}
        lastWaveConnected={lastWaveConnected}
        onOpenPhoneRemote={() => setPhoneModalOpen(true)}
        clubMode={clubMode}
        onToggleClubMode={() => setClubMode((v) => !v)}
        isRecording={isRecording}
        recordSeconds={recordSeconds}
        onToggleRecord={handleToggleRecord}
        beatSourcePlaying={beatSourcePlaying}
        beatBpm={beatBpm}
        lastWaveFolder={lastWaveFolder}
      />

      {/* Full-Screen Discover Workspace vs DJ Console (DeckEngine stays mounted at root!) */}
      {workspaceMode === 'discover' ? (
        <DiscoverView
          focusSearchTrigger={discoverFocusTick}
          deckA={deckA}
          deckB={deckB}
          crossfader={mixerState.crossfader}
          masterVolume={masterVolume}
          onCrossfaderChange={handleCrossfaderChange}
          onMasterVolumeChange={handleMasterVolumeChange}
          onTogglePlayA={() => engineRef.current?.getDeck('A').togglePlay()}
          onTogglePlayB={() => engineRef.current?.getDeck('B').togglePlay()}
          onSeekActive={(id, t) => engineRef.current?.getDeck(id).seek(t)}
          onLoadDeck={handleLoadDeck}
          onAddToQueue={(t) =>
            setSideviewTracks((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t]))
          }
          onBackToConsole={() => setWorkspaceMode('console')}
          onOpenSettings={() => setSettingsOpen(true)}
          onPickLocalFiles={handlePickLocalFiles}
          localTracks={localTracks}
        />
      ) : (
        <>
          {/* 2. Top Full-Width Dual-Waveform Strip (expanded in PERFORMANCE mode, Phase Meter in PRO mode) */}
          <DualWaveformStrip
        engineRef={engineRef}
        deckAState={deckA}
        deckBState={deckB}
        height={layoutMode === 'PERFORMANCE' ? 108 : 62}
        showPhaseMeter={layoutMode === 'PRO'}
      />

      {/* 3. Main Console (collapsible into compact mini-drop bar when browser is expanded) */}
      {isBrowserExpanded ? (
        <MiniDeckDropBar
          deckA={deckA}
          deckB={deckB}
          onTogglePlayA={() => engineRef.current?.getDeck('A').togglePlay()}
          onTogglePlayB={() => engineRef.current?.getDeck('B').togglePlay()}
          onDropTrack={handleLoadDeck}
          onShowDecks={() => setIsBrowserExpanded(false)}
        />
      ) : layoutMode === '4-DECKS' ? (
        <>
          <div
            className="flex items-stretch gap-1.5 p-1.5 bg-[var(--bg-app)] shrink-0 min-w-0"
            style={{ height: `${consoleHeight}px` }}
          >
            {/* Left Stack: Deck A + Deck C */}
            <div className="flex-1 min-w-0 flex flex-col gap-1 h-full">
              <CompactDeckStrip
                deckId="A"
                accentColor="#00A8E8"
                state={deckA}
                fxState={fxState.A}
                onFxChange={(p, v) => handleFxChange('A', p, v)}
                onTogglePlay={() => engineRef.current?.getDeck('A').togglePlay()}
                onCue={() => engineRef.current?.getDeck('A').triggerCue()}
                onSync={() => engineRef.current?.syncDeck('A')}
                onSeek={(t) => engineRef.current?.getDeck('A').seek(t)}
                onToggleLoop={() => engineRef.current?.getDeck('A').toggleLoop()}
                onDropTrack={handleLoadDeck}
              />
              <CompactDeckStrip
                deckId="C"
                accentColor="#FF9800"
                state={deckC}
                fxState={fxState.C}
                onFxChange={(p, v) => handleFxChange('C', p, v)}
                onTogglePlay={() => engineRef.current?.getDeck('C').togglePlay()}
                onCue={() => engineRef.current?.getDeck('C').triggerCue()}
                onSync={() => engineRef.current?.syncDeck('C')}
                onSeek={(t) => engineRef.current?.getDeck('C').seek(t)}
                onToggleLoop={() => engineRef.current?.getDeck('C').toggleLoop()}
                onDropTrack={handleLoadDeck}
              />
            </div>

            {/* 4-Channel Center Mixer */}
            <FourDeckMixer
              volumes={{
                A: mixerState.volumeA,
                B: mixerState.volumeB,
                C: mixerState.volumeC,
                D: mixerState.volumeD,
              }}
              trims={{
                A: mixerState.trimA,
                B: mixerState.trimB,
                C: mixerState.trimC,
                D: mixerState.trimD,
              }}
              pflStates={{
                A: mixerState.pflA,
                B: mixerState.pflB,
                C: mixerState.pflC,
                D: mixerState.pflD,
              }}
              xfAssigns={mixerState.xfAssign}
              crossfader={mixerState.crossfader}
              onVolumeChange={handleVolumeChange}
              onTrimChange={handleTrimChange}
              onTogglePfl={handleToggleCueHeadphones}
              onChangeAssign={handleCrossfaderAssign}
              onCrossfaderChange={handleCrossfaderChange}
            />

            {/* Right Stack: Deck B + Deck D */}
            <div className="flex-1 min-w-0 flex flex-col gap-1 h-full">
              <CompactDeckStrip
                deckId="B"
                accentColor="#E53935"
                state={deckB}
                fxState={fxState.B}
                onFxChange={(p, v) => handleFxChange('B', p, v)}
                onTogglePlay={() => engineRef.current?.getDeck('B').togglePlay()}
                onCue={() => engineRef.current?.getDeck('B').triggerCue()}
                onSync={() => engineRef.current?.syncDeck('B')}
                onSeek={(t) => engineRef.current?.getDeck('B').seek(t)}
                onToggleLoop={() => engineRef.current?.getDeck('B').toggleLoop()}
                onDropTrack={handleLoadDeck}
              />
              <CompactDeckStrip
                deckId="D"
                accentColor="#00E676"
                state={deckD}
                fxState={fxState.D}
                onFxChange={(p, v) => handleFxChange('D', p, v)}
                onTogglePlay={() => engineRef.current?.getDeck('D').togglePlay()}
                onCue={() => engineRef.current?.getDeck('D').triggerCue()}
                onSync={() => engineRef.current?.syncDeck('D')}
                onSeek={(t) => engineRef.current?.getDeck('D').seek(t)}
                onToggleLoop={() => engineRef.current?.getDeck('D').toggleLoop()}
                onDropTrack={handleLoadDeck}
              />
            </div>
          </div>

          <div
            onPointerDown={handleStartResize}
            onDoubleClick={() => setConsoleHeight(336)}
            className="h-[6px] shrink-0 bg-[#232527] hover:bg-[#1A9AD688] border-y border-[#1A1C1D] cursor-row-resize flex items-center justify-center group transition-colors"
            title="Drag to resize DJ console vs. browser height"
          >
            <div className="w-14 h-[2px] rounded-full bg-[#52565B] group-hover:bg-white transition-colors" />
          </div>
        </>
      ) : (
        <>
          <div
            className="flex items-stretch gap-1.5 p-1.5 bg-[var(--bg-app)] shrink-0 min-w-0"
            style={{ height: `${consoleHeight}px` }}
          >
        <div className="flex-1 min-w-0 h-full">
          <DeckPanel
            deckId="A"
            layoutMode={layoutMode}
            clubMode={clubMode}
            bassEnergy={bassEnergy.A}
            padModeOverride={padModes.A}
            onPadModeChange={(m) => setPadModes((p) => ({ ...p, A: m }))}
            state={deckA}
            fxState={fxState.A}
            onFxChange={(p, v) => handleFxChange('A', p, v)}
            onTogglePlay={() => engineRef.current?.getDeck('A').togglePlay()}
            onCue={() => {
              engineRef.current?.ensureResumed();
              engineRef.current?.getDeck('A').triggerCue();
            }}
            onSync={() => engineRef.current?.syncDeck('A')}
            onMatch={() => engineRef.current?.syncDeck('A')}
            onVinylBrake={() => engineRef.current?.getDeck('A').vinylBrake()}
            onEchoOut={() => engineRef.current?.getDeck('A').echoOut()}
            onToggleKeyLock={() => {
              const d = engineRef.current?.getDeck('A');
              if (d) d.setKeyLock(!d.keyLock);
            }}
            onToggleSlipMode={() => {
              const d = engineRef.current?.getDeck('A');
              if (d) d.setSlipMode(!d.slipMode);
            }}
            onToggleSlowedReverb={() => {
              const d = engineRef.current?.getDeck('A');
              if (d) d.setSlowedReverb(!d.slowedReverb);
            }}
            onPrepareStems={() => handlePrepareStems('A')}
            stemsLoading={stemsLoading.A}
            stemsStatus={stemsStatus.A}
            onSetTrimIn={() => engineRef.current?.getDeck('A').setTrimIn()}
            onSetTrimOut={() => engineRef.current?.getDeck('A').setTrimOut()}
            onClearTrim={() => engineRef.current?.getDeck('A').clearTrim()}
            onSeek={(t) => engineRef.current?.getDeck('A').seek(t)}
            onScrubStart={() => engineRef.current?.getDeck('A').beginScrub()}
            onScrubDelta={(dt) => engineRef.current?.getDeck('A').nudge(dt)}
            onScrubEnd={() => engineRef.current?.getDeck('A').endScrub()}
            onHotCueTrigger={(idx) => {
              engineRef.current?.ensureResumed();
              engineRef.current?.getDeck('A').triggerHotCue(idx);
            }}
            onHotCueClear={(idx) => engineRef.current?.getDeck('A').clearHotCue(idx)}
            onRollStart={(beats) => {
              engineRef.current?.ensureResumed();
              engineRef.current?.getDeck('A').startRoll(beats);
            }}
            onRollStop={() => engineRef.current?.getDeck('A').stopRoll()}
            onScratch={(type) => {
              engineRef.current?.ensureResumed();
              engineRef.current?.getDeck('A').triggerScratch(type);
            }}
            onSampler={(slot) => engineRef.current?.triggerSampler(slot)}
            onToggleLoop={() => engineRef.current?.getDeck('A').toggleLoop()}
            onLoopLengthChange={(len) => engineRef.current?.getDeck('A').setLoopLength(len)}
            onPitchChange={(rate) => engineRef.current?.getDeck('A').setPlaybackRate(rate)}
            onDropTrack={handleLoadDeck}
          />
        </div>

        <CenterMixer
          engineRef={engineRef}
          layoutMode={layoutMode}
          mixerState={mixerState}
          deckAState={deckA}
          deckBState={deckB}
          onVolumeChange={handleVolumeChange}
          onTrimChange={handleTrimChange}
          onEqChange={handleEqChange}
          onStemMute={handleStemMute}
          onStemSolo={handleStemSolo}
          onCrossfaderChange={handleCrossfaderChange}
          onMixFxChange={handleMixFxChange}
          onSamplerVolumeChange={handleSamplerVolumeChange}
          onToggleCueHeadphones={handleToggleCueHeadphones}
          xyPadOpen={xyPadOpen}
          onToggleXyPad={() => setXyPadOpen((v) => !v)}
        />

        <div className="flex-1 min-w-0 h-full">
          <DeckPanel
            deckId="B"
            layoutMode={layoutMode}
            clubMode={clubMode}
            bassEnergy={bassEnergy.B}
            padModeOverride={padModes.B}
            onPadModeChange={(m) => setPadModes((p) => ({ ...p, B: m }))}
            state={deckB}
            fxState={fxState.B}
            onFxChange={(p, v) => handleFxChange('B', p, v)}
            onTogglePlay={() => engineRef.current?.getDeck('B').togglePlay()}
            onCue={() => {
              engineRef.current?.ensureResumed();
              engineRef.current?.getDeck('B').triggerCue();
            }}
            onSync={() => engineRef.current?.syncDeck('B')}
            onMatch={() => engineRef.current?.syncDeck('B')}
            onVinylBrake={() => engineRef.current?.getDeck('B').vinylBrake()}
            onEchoOut={() => engineRef.current?.getDeck('B').echoOut()}
            onToggleKeyLock={() => {
              const d = engineRef.current?.getDeck('B');
              if (d) d.setKeyLock(!d.keyLock);
            }}
            onToggleSlipMode={() => {
              const d = engineRef.current?.getDeck('B');
              if (d) d.setSlipMode(!d.slipMode);
            }}
            onToggleSlowedReverb={() => {
              const d = engineRef.current?.getDeck('B');
              if (d) d.setSlowedReverb(!d.slowedReverb);
            }}
            onPrepareStems={() => handlePrepareStems('B')}
            stemsLoading={stemsLoading.B}
            stemsStatus={stemsStatus.B}
            onSetTrimIn={() => engineRef.current?.getDeck('B').setTrimIn()}
            onSetTrimOut={() => engineRef.current?.getDeck('B').setTrimOut()}
            onClearTrim={() => engineRef.current?.getDeck('B').clearTrim()}
            onSeek={(t) => engineRef.current?.getDeck('B').seek(t)}
            onScrubStart={() => engineRef.current?.getDeck('B').beginScrub()}
            onScrubDelta={(dt) => engineRef.current?.getDeck('B').nudge(dt)}
            onScrubEnd={() => engineRef.current?.getDeck('B').endScrub()}
            onHotCueTrigger={(idx) => {
              engineRef.current?.ensureResumed();
              engineRef.current?.getDeck('B').triggerHotCue(idx);
            }}
            onHotCueClear={(idx) => engineRef.current?.getDeck('B').clearHotCue(idx)}
            onRollStart={(beats) => {
              engineRef.current?.ensureResumed();
              engineRef.current?.getDeck('B').startRoll(beats);
            }}
            onRollStop={() => engineRef.current?.getDeck('B').stopRoll()}
            onScratch={(type) => {
              engineRef.current?.ensureResumed();
              engineRef.current?.getDeck('B').triggerScratch(type);
            }}
            onSampler={(slot) => engineRef.current?.triggerSampler(slot)}
            onToggleLoop={() => engineRef.current?.getDeck('B').toggleLoop()}
            onLoopLengthChange={(len) => engineRef.current?.getDeck('B').setLoopLength(len)}
            onPitchChange={(rate) => engineRef.current?.getDeck('B').setPlaybackRate(rate)}
            onDropTrack={handleLoadDeck}
          />
        </div>
      </div>

          {/* Thin Horizontal Drag-Resizer Handle */}
          <div
            onPointerDown={handleStartResize}
            onDoubleClick={() => setConsoleHeight(298)}
            className="h-[6px] shrink-0 bg-[#232527] hover:bg-[#1A9AD688] border-y border-[#1A1C1D] cursor-row-resize flex items-center justify-center group transition-colors"
            title="Drag to resize DJ console vs. browser height (double-click to reset)"
          >
            <div className="w-14 h-[2px] rounded-full bg-[#52565B] group-hover:bg-white transition-colors" />
          </div>
        </>
      )}

      {/* 4. Unified Segmented Pill Browser Switcher + Bottom Panel */}
      <div className="h-[32px] shrink-0 px-2.5 vdj-chrome-bar flex items-center justify-between gap-2 z-20">
        <div className="inline-flex items-center p-[2px] rounded-full vdj-oled-well gap-0.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'lastwave', label: 'LastWave', accent: '#E53935' },
            { id: 'square', label: 'Square', accent: '#FFFFFF' },
            { id: 'spotifry', label: 'Spotifry', accent: '#22C55E' },
            { id: 'classic', label: 'Classic', accent: 'var(--deck-a)' },
            { id: 'keyboard', label: 'Keyboard', accent: '#38BDF8' },
          ].map((tab) => {
            const active = activeBrowserTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectBrowserTab(tab.id)}
                className="h-[22px] px-3 rounded-full text-[9.5px] font-bold tracking-wide uppercase cursor-pointer transition-all duration-150 active:scale-95 whitespace-nowrap"
                style={{
                  backgroundColor: active ? tab.accent : 'transparent',
                  color: active
                    ? tab.id === 'lastwave'
                      ? '#FFFFFF'
                      : '#0A0A0A'
                    : 'var(--text-secondary)',
                  boxShadow: active ? `0 0 10px ${tab.accent}55` : 'none',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsBrowserExpanded((prev) => !prev)}
          className="vdj-btn-flat h-[22px] px-2.5 rounded-full text-[9px] font-bold uppercase tracking-wider text-[var(--text-secondary)] hover:text-white cursor-pointer shrink-0"
          title={isBrowserExpanded ? 'Restore full DJ console' : 'Maximize browser panel'}
        >
          {isBrowserExpanded ? 'Show Decks' : 'Expand'}
        </button>
      </div>

      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {keyboardOpen ? (
          <DJKeyboard
            activeCodes={activeKeyCodes}
            altHeld={altHeld}
            isPinned={true}
            isOverlay={false}
            onTogglePin={() => setKeyboardOpen(false)}
            onClose={() => setKeyboardOpen(false)}
            onTriggerKey={handleTriggerDjKey}
          />
        ) : spotifryUiOpen ? (
          <SpotifryBrowser
            losslessConnected={providerVerified}
            onLoadDeck={handleLoadDeck}
            onAddToQueue={(t) =>
              setSideviewTracks((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t]))
            }
            onSelectTrack={setSelectedTrack}
            onOpenLastWave={handleOpenLastWaveUI}
            onOpenSquare={handleOpenSquareUI}
            onOpenClassic={() => setSpotifryUiOpen(false)}
            onOpenKeyboard={handleToggleKeyboard}
            isExpanded={isBrowserExpanded}
            onToggleExpand={() => setIsBrowserExpanded((prev) => !prev)}
          />
        ) : squareUiOpen ? (
          <SquareBrowser
            tracks={onlineTracks}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onSubmitSearch={handleSearchOnline}
            onLoadTrending={handleLoadTrending}
            isSearching={isSearching}
            searchError={searchError}
            onLoadDeck={handleLoadDeck}
            onAddToQueue={(t) =>
              setSideviewTracks((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t]))
            }
            onSelectTrack={setSelectedTrack}
            onOpenLastWave={handleOpenLastWaveUI}
            onOpenClassic={() => setSquareUiOpen(false)}
            onOpenKeyboard={handleToggleKeyboard}
            isExpanded={isBrowserExpanded}
            onToggleExpand={() => setIsBrowserExpanded((prev) => !prev)}
          />
        ) : lastWaveUiOpen ? (
          <LastWaveBrowser
            tracks={onlineTracks}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onSubmitSearch={handleSearchOnline}
            onLoadTrending={handleLoadTrending}
            isSearching={isSearching}
            searchError={searchError}
            listLabel={onlineListLabel}
            onLoadDeck={handleLoadDeck}
            onAddToQueue={(t) =>
              setSideviewTracks((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t]))
            }
            queueCount={sideviewTracks.length}
            automixEnabled={automixEnabled}
            onToggleAutomix={() => setAutomixEnabled((prev) => !prev)}
            onSelectTrack={setSelectedTrack}
            onCloseVisualMode={() => setLastWaveUiOpen(false)}
            onOpenSquareUI={handleOpenSquareUI}
            onOpenSpotifryUI={handleOpenSpotifryUI}
            onOpenKeyboard={handleToggleKeyboard}
            isExpanded={isBrowserExpanded}
            onToggleExpand={() => setIsBrowserExpanded((prev) => !prev)}
            lastWaveConnected={lastWaveConnected}
          />
        ) : (
          <BrowserSection
            activeSource={activeSource}
            onSelectSource={handleSelectSource}
            onPickLocalFiles={handlePickLocalFiles}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onSubmitSearch={handleSearchOnline}
            onLoadTrending={handleLoadTrending}
            tracks={activeTracks}
            isSearching={isSearching}
            searchError={searchError}
            listLabel={activeSource === 'lastwave-online' ? onlineListLabel : ''}
            selectedTrack={selectedTrack}
            onSelectTrack={setSelectedTrack}
            onLoadDeck={handleLoadDeck}
            sideviewTracks={sideviewTracks}
            onAddToSideview={(t) =>
              setSideviewTracks((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t]))
            }
            onRemoveFromSideview={(idx) =>
              setSideviewTracks((prev) => prev.filter((_, i) => i !== idx))
            }
            onReorderSideview={handleReorderSideview}
            automixEnabled={automixEnabled}
            onToggleAutomix={() => setAutomixEnabled((prev) => !prev)}
            automixStatus={automixStatus}
            onRefreshSync={() => handleScanSyncFolder(lastWaveFolder)}
            lastWaveFolder={lastWaveFolder}
            lastWaveConnected={lastWaveConnected}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenLastWaveUI={handleOpenLastWaveUI}
            onOpenSquareUI={handleOpenSquareUI}
            onOpenSpotifryUI={handleOpenSpotifryUI}
            onOpenKeyboard={handleToggleKeyboard}
          />
        )}

        {/* Live Alt-Hold DJ Keyboard Overlay (preserves browser scroll/state underneath!) */}
        {altHeld && !keyboardOpen && (
          <DJKeyboard
            activeCodes={activeKeyCodes}
            altHeld={altHeld}
            isPinned={false}
            isOverlay={true}
            onTogglePin={() => setKeyboardOpen(true)}
            onClose={() => setAltHeld(false)}
            onTriggerKey={handleTriggerDjKey}
          />
        )}
      </div>

      {/* Floating Glowing XY FX Pad */}
      <XYFxPad
        isOpen={xyPadOpen}
        onClose={() => setXyPadOpen(false)}
        onApplyXY={handleApplyXY}
        onResetXY={handleResetXY}
      />
        </>
      )}

      {/* Settings Modal (LastWave | Audio Pre-Cue | Web MIDI) */}
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        lastWaveFolder={lastWaveFolder}
        providerModuleUrl={providerModuleUrl}
        folderVerified={folderVerified}
        providerVerified={providerVerified}
        apiBase={apiBase}
        onSave={handleSaveSettings}
        masterDeviceId={masterDeviceId}
        cueDeviceId={cueDeviceId}
        splitMono={splitMono}
        onApplyAudioOutputs={handleApplyAudioOutputs}
        midiSupported={typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function'}
        midiDevices={midiDevices}
        midiMappings={midiMappings}
        midiLearningId={midiLearningId}
        onInitMidi={handleInitMidi}
        onStartMidiLearn={(ctrlId) => {
          setMidiLearningId(ctrlId);
          midiRef.current?.setLearning(ctrlId);
        }}
        onClearMidiMapping={(ctrlId) => {
          const next = midiRef.current?.clearMapping(ctrlId);
          if (next) setMidiMappings({ ...next });
        }}
        onClearAllMidiMappings={() => {
          const next = midiRef.current?.clearAllMappings();
          if (next) setMidiMappings({ ...next });
        }}
      />

      {/* Keyboard Shortcuts Overlay (?) */}
      <ShortcutsModal isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Phone-to-DJ Wi-Fi Remote QR Modal */}
      <PhoneRemoteModal
        isOpen={phoneModalOpen}
        onClose={() => setPhoneModalOpen(false)}
        remoteConnectedCount={remoteReceivedCount}
      />

      {/* Non-blocking Toast Banner (errors & cross-tab deck loads) */}
      {appToast && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[70] px-4 py-2 rounded-full text-[11px] font-extrabold text-black shadow-2xl border border-black/30 pointer-events-none"
          style={{ backgroundColor: appToast.color }}
        >
          {appToast.msg}
        </div>
      )}
    </div>
  );
}
