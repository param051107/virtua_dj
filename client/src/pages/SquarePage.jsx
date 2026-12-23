import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Play,
  Pause,
  Search,
  Link2,
  Sparkles,
  Mic2,
  Sliders,
  Plus,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Music2,
  Loader2,
  AlertCircle,
  X,
  FolderOpen,
} from 'lucide-react';
import {
  fetchSyncedLyrics,
  getStreamUrl,
  importSpotifyUrl,
  searchLastWaveOnline,
} from '../utils/api';
import { formatTimeShort } from '../utils/format';

const CHANNEL_NAME = 'vdj-lastwave-bridge';

const SHELF_DEFS = [
  { id: 'made', title: 'Made for you', query: 'chill electronic indie hits' },
  { id: 'new', title: 'New Releases', query: 'new releases pop dance 2026' },
  { id: 'radio', title: 'Club & Party Radio', query: 'club dj party radio mix' },
  { id: 'desi', title: 'Bollywood / Tollywood', query: 'bollywood tollywood top hits' },
];

function createReverbImpulse(ctx, seconds = 2.6, decay = 2.3) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

function QualityBadge({ quality = 'OPUS' }) {
  const q = String(quality).toUpperCase();
  if (q.includes('FLAC') || q.includes('LOSSLESS')) {
    return (
      <span className="px-1.5 py-[1px] rounded-full text-[7.5px] font-black tracking-wider bg-violet-500/25 border border-violet-300/60 text-violet-200">
        FLAC
      </span>
    );
  }
  if (q.includes('320')) {
    return (
      <span className="px-1.5 py-[1px] rounded-full text-[7.5px] font-black tracking-wider bg-emerald-500/25 border border-emerald-300/60 text-emerald-200">
        320K
      </span>
    );
  }
  return (
    <span className="px-1.5 py-[1px] rounded-full text-[7.5px] font-black tracking-wider bg-cyan-500/20 border border-cyan-300/50 text-cyan-200">
      {q}
    </span>
  );
}

function GlassCard({ track, glassStyle, onHover, onPreview, onSend }) {
  const payload = {
    id: track.id,
    spotify_id: track.spotify_id,
    title: track.title,
    artist: track.artist || 'Unknown Artist',
    album: track.album || '',
    thumbnail: track.thumbnail || '',
    duration:
      track.duration && track.duration !== '--:--'
        ? track.duration
        : formatTimeShort(track.duration_seconds),
    duration_seconds: track.duration_seconds ?? null,
    quality: track.quality || (track.source === 'square-spotify' ? '320K' : 'OPUS'),
    source: track.source === 'square-spotify' ? 'square-spotify' : 'lastwave',
  };

  return (
    <article
      style={glassStyle}
      onMouseEnter={() => track.thumbnail && onHover?.(track.thumbnail)}
      className="group w-[166px] shrink-0 snap-start rounded-2xl p-2.5 flex flex-col gap-2 transition-all duration-200 hover:bg-white/[0.11] hover:border-white/[0.24]"
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-black/70 border border-white/10">
        {track.thumbnail ? (
          <img
            src={track.thumbnail}
            alt={track.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Music2 className="w-9 h-9 text-white/25" />
          </div>
        )}

        {/* Quality pill */}
        <div className="absolute top-1.5 left-1.5">
          <QualityBadge quality={payload.quality} />
        </div>

        {/* Hover overlay actions */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-2">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onSend('QUEUE', payload)}
              className="h-[22px] px-2 rounded-full bg-white/15 hover:bg-emerald-400 border border-white/25 text-[9px] font-bold text-white hover:text-black flex items-center gap-0.5 cursor-pointer backdrop-blur-md transition-colors"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Queue</span>
            </button>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => onPreview(payload)}
              className="w-[40px] h-[40px] rounded-full bg-white hover:scale-110 text-black flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.5)] cursor-pointer transition-transform"
              title="Preview in Square FX player"
            >
              <Play className="w-4 h-4 fill-black ml-[2px]" />
            </button>
          </div>

          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onSend('A', payload)}
              className="flex-1 h-[23px] rounded-full bg-[#00A8E8] hover:bg-[#32C5FF] text-black font-extrabold text-[9.5px] cursor-pointer"
            >
              Load A
            </button>
            <button
              type="button"
              onClick={() => onSend('B', payload)}
              className="flex-1 h-[23px] rounded-full bg-[#E53935] hover:bg-[#FF524E] text-white font-extrabold text-[9.5px] cursor-pointer"
            >
              Load B
            </button>
          </div>
        </div>
      </div>

      <div className="min-w-0 px-0.5">
        <div className="text-[12px] font-bold text-white truncate leading-snug">
          {track.title}
        </div>
        <div className="text-[10px] text-white/55 truncate leading-snug">
          {track.artist || 'Unknown Artist'}
        </div>
      </div>
    </article>
  );
}

function GlassShelf({ title, tracks, loading, glassStyle, onHover, onPreview, onSend }) {
  const ref = useRef(null);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-extrabold tracking-tight text-white">{title}</h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => ref.current?.scrollBy({ left: -520, behavior: 'smooth' })}
            style={glassStyle}
            className="w-[28px] h-[28px] rounded-full flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => ref.current?.scrollBy({ left: 520, behavior: 'smooth' })}
            style={glassStyle}
            className="w-[28px] h-[28px] rounded-full flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex gap-3.5 overflow-hidden">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="w-[166px] h-[222px] shrink-0 rounded-2xl vdj-skeleton" />
          ))}
        </div>
      ) : (
        <div
          ref={ref}
          className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory no-scrollbar scroll-smooth"
        >
          {tracks.map((tr, i) => (
            <GlassCard
              key={`${tr.id}-${i}`}
              track={tr}
              glassStyle={glassStyle}
              onHover={onHover}
              onPreview={onPreview}
              onSend={onSend}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function SquarePage() {
  const channelRef = useRef(null);
  const fileRef = useRef(null);
  const activeLyricRef = useRef(null);

  // Web Audio preview chain refs (never stored in state!)
  const audioElRef = useRef(null);
  const audioCtxRef = useRef(null);
  const reverbWetRef = useRef(null);
  const reverbDryRef = useRef(null);
  const karaokeNotchRef = useRef(null);

  const [tab, setTab] = useState('home'); // home | new | radio | library | search
  const [sourceMode, setSourceMode] = useState('ytm'); // ytm | spotify
  const [glassFrost, setGlassFrost] = useState(28); // blur px
  const [djConnected, setDjConnected] = useState(false);
  const [toast, setToast] = useState(null);
  const [ambientUrl, setAmbientUrl] = useState('');

  // Data
  const [shelves, setShelves] = useState({});
  const [shelvesLoading, setShelvesLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [spotifyInput, setSpotifyInput] = useState('');
  const [spotifyTracks, setSpotifyTracks] = useState([]);
  const [spotifyMeta, setSpotifyMeta] = useState(null);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [localTracks, setLocalTracks] = useState([]);

  // Preview Player + Real-Time FX State
  const [previewTrack, setPreviewTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [curTime, setCurTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const localBlobUrlsRef = useRef([]);

  // Clean up AudioContext & object URLs on unmount (StrictMode-safe)
  useEffect(() => {
    const el = audioElRef.current;
    return () => {
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      localBlobUrlsRef.current.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      });
      localBlobUrlsRef.current = [];
    };
  }, []);
  const [fxOpen, setFxOpen] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [pitchLock, setPitchLock] = useState(true);
  const [reverbAmt, setReverbAmt] = useState(0);
  const [karaokeOn, setKaraokeOn] = useState(false);
  const [slowedPreset, setSlowedPreset] = useState(false);

  // Synced Lyrics Side Sheet
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsData, setLyricsData] = useState({ found: false, synced: [], plain: '' });
  const [lyricsLoading, setLyricsLoading] = useState(false);

  const glassTint = 0.04 + (glassFrost / 48) * 0.06;
  const glassStyle = {
    backgroundColor: `rgba(255, 255, 255, ${glassTint.toFixed(3)})`,
    backdropFilter: `blur(${glassFrost}px) saturate(1.45)`,
    WebkitBackdropFilter: `blur(${glassFrost}px) saturate(1.45)`,
    border: '1px solid rgba(255, 255, 255, 0.12)',
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.18)',
  };

  const showToast = (msg, color = '#22C55E') => {
    setToast({ msg, color });
    setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 2200);
  };

  // BroadcastChannel bridge ("vdj-lastwave-bridge")
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;
    ch.onmessage = (ev) => {
      if (ev.data?.type === 'PONG') setDjConnected(true);
    };
    ch.postMessage({ type: 'PING' });
    const t = setInterval(() => ch.postMessage({ type: 'PING' }), 5000);
    return () => {
      clearInterval(t);
      ch.close();
      channelRef.current = null;
    };
  }, []);

  const sendToDeck = (deck, track) => {
    if (!track) return;
    channelRef.current?.postMessage({ type: 'LOAD_DECK', deck, track });
    const msg =
      deck === 'A'
        ? `Sent "${track.title}" to Deck A`
        : deck === 'B'
        ? `Sent "${track.title}" to Deck B`
        : `Added "${track.title}" to Queue`;
    showToast(msg, deck === 'A' ? '#00A8E8' : deck === 'B' ? '#E53935' : '#22C55E');
  };

  // Initialize Preview Web Audio Graph lazily on first preview play
  const ensureAudioGraph = () => {
    const el = audioElRef.current;
    if (!el || audioCtxRef.current) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const src = ctx.createMediaElementSource(el);

    // Karaoke vocal reduction peaking notch (centered ~1.4kHz)
    const karaoke = ctx.createBiquadFilter();
    karaoke.type = 'peaking';
    karaoke.frequency.value = 1400;
    karaoke.Q.value = 0.85;
    karaoke.gain.value = 0;

    // Reverb dry/wet
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    dry.gain.value = 1;
    wet.gain.value = 0;
    const conv = ctx.createConvolver();
    conv.buffer = createReverbImpulse(ctx, 2.6, 2.2);

    src.connect(karaoke);
    karaoke.connect(dry);
    dry.connect(ctx.destination);
    karaoke.connect(conv);
    conv.connect(wet);
    wet.connect(ctx.destination);

    audioCtxRef.current = ctx;
    karaokeNotchRef.current = karaoke;
    reverbDryRef.current = dry;
    reverbWetRef.current = wet;
  };

  // Apply live FX sliders to Web Audio nodes
  useEffect(() => {
    const el = audioElRef.current;
    if (el) {
      el.playbackRate = speed;
      if ('preservesPitch' in el) el.preservesPitch = pitchLock;
      if ('webkitPreservesPitch' in el) el.webkitPreservesPitch = pitchLock;
    }
    const ctx = audioCtxRef.current;
    if (ctx && reverbWetRef.current && reverbDryRef.current && karaokeNotchRef.current) {
      reverbWetRef.current.gain.setTargetAtTime(reverbAmt * 0.72, ctx.currentTime, 0.04);
      reverbDryRef.current.gain.setTargetAtTime(1 - reverbAmt * 0.25, ctx.currentTime, 0.04);
      karaokeNotchRef.current.gain.setTargetAtTime(karaokeOn ? -18 : 0, ctx.currentTime, 0.04);
    }
  }, [speed, pitchLock, reverbAmt, karaokeOn]);

  const toggleSlowedPreset = () => {
    if (!slowedPreset) {
      setSlowedPreset(true);
      setSpeed(0.85);
      setPitchLock(false);
      setReverbAmt(0.65);
    } else {
      setSlowedPreset(false);
      setSpeed(1.0);
      setPitchLock(true);
      setReverbAmt(0);
    }
  };

  // Load shelves on mount
  useEffect(() => {
    let cancelled = false;
    setShelvesLoading(true);
    Promise.allSettled(
      SHELF_DEFS.map((d) => searchLastWaveOnline(d.query).then((res) => ({ id: d.id, res })))
    ).then((outcomes) => {
      if (cancelled) return;
      const map = {};
      outcomes.forEach((o) => {
        if (o.status === 'fulfilled') {
          map[o.value.id] = o.value.res;
          if (!ambientUrl && o.value.res?.[0]?.thumbnail) {
            setAmbientUrl(o.value.res[0].thumbnail);
          }
        }
      });
      setShelves(map);
      setShelvesLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch synced lyrics whenever lyrics sheet is open & track changes
  useEffect(() => {
    if (!lyricsOpen || !previewTrack) return;
    setLyricsLoading(true);
    setLyricsData({ found: false, synced: [], plain: '' });
    fetchSyncedLyrics({
      title: previewTrack.title,
      artist: previewTrack.artist || '',
      duration: duration || previewTrack.duration_seconds || null,
    })
      .then((d) => setLyricsData(d || { found: false, synced: [], plain: '' }))
      .catch(() => setLyricsData({ found: false, synced: [], plain: '' }))
      .finally(() => setLyricsLoading(false));
  }, [lyricsOpen, previewTrack?.id, previewTrack?.title]);

  const activeLyricIdx = (() => {
    if (!lyricsData.synced?.length) return -1;
    let idx = 0;
    for (let i = 0; i < lyricsData.synced.length; i++) {
      if (lyricsData.synced[i].time <= curTime + 0.15) idx = i;
      else break;
    }
    return idx;
  })();

  useEffect(() => {
    if (lyricsOpen && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLyricIdx, lyricsOpen]);

  const handlePreview = async (track) => {
    ensureAudioGraph();
    if (audioCtxRef.current?.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {});
    }
    const el = audioElRef.current;
    if (!el || !track) return;

    let resolved = track;
    if (track.source === 'square-spotify' || String(track.id || '').startsWith('sp:')) {
      try {
        showToast(`Resolving "${track.title}"...`, '#00A8E8');
        const hits = await searchLastWaveOnline(`${track.title} ${track.artist || ''}`.trim());
        if (!hits.length) throw new Error('No matching stream');
        resolved = { ...track, id: hits[0].id, thumbnail: track.thumbnail || hits[0].thumbnail };
      } catch {
        showToast('Could not resolve Spotify preview', '#EF4444');
        return;
      }
    }

    setPreviewTrack(resolved);
    if (resolved.thumbnail) setAmbientUrl(resolved.thumbnail);
    setCurTime(0);
    setDuration(resolved.duration_seconds || 0);
    el.src = resolved.blobUrl || getStreamUrl(resolved.id);
    el.playbackRate = speed;
    if ('preservesPitch' in el) el.preservesPitch = pitchLock;
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  const togglePlay = async () => {
    ensureAudioGraph();
    if (audioCtxRef.current?.state === 'suspended') {
      await audioCtxRef.current.resume().catch(() => {});
    }
    const el = audioElRef.current;
    if (!el || !previewTrack) return;
    if (el.paused) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setErrorMsg(null);
    setTab('search');
    try {
      const res = await searchLastWaveOnline(q);
      setSearchResults(res);
    } catch (err) {
      setErrorMsg(err?.message || 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleImportSpotify = async () => {
    const url = spotifyInput.trim();
    if (!url) return;
    setImporting(true);
    setErrorMsg(null);
    try {
      const data = await importSpotifyUrl(url);
      setSpotifyTracks(Array.isArray(data.results) ? data.results : []);
      setSpotifyMeta({ name: data.name, count: data.count });
      if (data.image) setAmbientUrl(data.image);
      setTab('library');
      showToast(`Imported ${data.count} tracks from Spotify`, '#22C55E');
    } catch (err) {
      setErrorMsg(err?.message || 'Spotify import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="relative w-screen h-screen bg-[#000000] text-white flex flex-col overflow-hidden select-none">
      {/* Dynamic blurred album-art ambient glow */}
      {ambientUrl && (
        <div
          className="fixed inset-0 pointer-events-none transition-all duration-1000"
          style={{
            backgroundImage: `url(${ambientUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'blur(90px) saturate(1.7)',
            opacity: 0.28,
            transform: 'scale(1.2)',
          }}
        />
      )}
      <div className="fixed inset-0 pointer-events-none bg-gradient-to-b from-black/40 via-black/65 to-black/95" />

      {/* Preview audio element */}
      <audio
        ref={audioElRef}
        crossOrigin="anonymous"
        onTimeUpdate={(e) => setCurTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
        onError={(e) => {
          if (!e.currentTarget.getAttribute('src')) return;
          setIsBuffering(false);
          setIsPlaying(false);
          showToast('Preview stream unavailable', '#EF4444');
        }}
      />

      {/* Local file picker */}
      <input
        ref={fileRef}
        type="file"
        accept=".mp3,.wav,.flac,.m4a,.ogg,.opus,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (!files.length) return;
          const added = files.map((file, i) => {
            const blobUrl = URL.createObjectURL(file);
            localBlobUrlsRef.current.push(blobUrl);
            return {
              id: `sq-local:${file.name}-${file.size}-${i}`,
              title: file.name.replace(/\.[^.]+$/, ''),
              artist: 'Local Library',
              duration: '--:--',
              quality: file.name.toLowerCase().endsWith('.flac') ? 'FLAC' : '320K',
              blobUrl,
              source: 'Local Music',
            };
          });
          setLocalTracks((p) => [...added, ...p]);
          setTab('library');
          e.target.value = '';
        }}
      />

      {/* Floating Glass Navigation Bar */}
      <header
        style={glassStyle}
        className="relative z-20 mx-4 mt-3 h-[50px] px-3.5 rounded-2xl flex items-center justify-between gap-3 shrink-0"
      >
        <div className="flex items-center gap-3 min-w-0">
          {/* Square Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-[28px] h-[28px] rounded-lg bg-white/15 border border-white/30 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
              <div className="w-[11px] h-[11px] rounded-[2px] border-2 border-white" />
            </div>
            <span className="font-black text-[14px] tracking-tight">Square</span>
          </div>

          {/* Nav Tabs */}
          <nav className="hidden md:flex items-center gap-1">
            {[
              { id: 'home', label: 'Home' },
              { id: 'new', label: 'New' },
              { id: 'radio', label: 'Radio' },
              { id: 'library', label: 'Library' },
              { id: 'search', label: 'Search' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="h-[28px] px-3 rounded-full text-[11px] font-bold cursor-pointer transition-all"
                style={{
                  backgroundColor: tab === t.id ? 'rgba(255,255,255,0.92)' : 'transparent',
                  color: tab === t.id ? '#000000' : 'rgba(255,255,255,0.72)',
                }}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {/* Source Switcher Pill: YouTube Music | Spotify Link */}
          <div className="flex items-center p-[2px] rounded-full bg-black/50 border border-white/15 shrink-0">
            <button
              type="button"
              onClick={() => setSourceMode('ytm')}
              className="h-[24px] px-2.5 rounded-full text-[9.5px] font-bold cursor-pointer transition-colors"
              style={{
                backgroundColor: sourceMode === 'ytm' ? '#FFFFFF' : 'transparent',
                color: sourceMode === 'ytm' ? '#000000' : 'rgba(255,255,255,0.7)',
              }}
            >
              YouTube Music
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('spotify')}
              className="h-[24px] px-2.5 rounded-full text-[9.5px] font-bold cursor-pointer transition-colors"
              style={{
                backgroundColor: sourceMode === 'spotify' ? '#22C55E' : 'transparent',
                color: sourceMode === 'spotify' ? '#000000' : 'rgba(255,255,255,0.7)',
              }}
            >
              Spotify Link
            </button>
          </div>
        </div>

        {/* Right: Glass Frost Slider, DJ Connected, Back to VirtualDJ */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden xl:flex items-center gap-1.5 text-[9.5px] text-white/60">
            <span>Frost</span>
            <input
              type="range"
              min={8}
              max={48}
              value={glassFrost}
              onChange={(e) => setGlassFrost(Number(e.target.value))}
              className="vdj-range w-16"
            />
          </div>

          <span
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-[26px] rounded-full text-[10px] font-bold border"
            style={{
              backgroundColor: djConnected ? 'rgba(34,197,94,0.16)' : 'rgba(255,255,255,0.06)',
              borderColor: djConnected ? 'rgba(34,197,94,0.5)' : 'rgba(255,255,255,0.14)',
              color: djConnected ? '#86EFAC' : '#D1D5DB',
            }}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                djConnected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-white/40'
              }`}
            />
            {djConnected ? 'DJ Connected' : 'Bridge Ready'}
          </span>

          <Link
            to="/"
            className="h-[28px] px-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold text-white flex items-center gap-1"
          >
            <ArrowLeft className="w-3 h-3" />
            <span className="hidden sm:inline">VirtualDJ</span>
          </Link>
        </div>
      </header>

      {/* Main Content + Optional Synced Lyrics Side Sheet */}
      <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
        <main className="flex-1 min-h-0 overflow-y-auto px-5 py-4 pb-8 flex flex-col gap-6">
          {/* Unified Search / Paste Spotify Link Bar */}
          <div className="max-w-[640px] w-full">
            {sourceMode === 'spotify' ? (
              <div className="relative">
                <Link2 className="w-4 h-4 text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={spotifyInput}
                  onChange={(e) => setSpotifyInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleImportSpotify()}
                  placeholder="Paste Spotify / Square track, album, or playlist link..."
                  style={glassStyle}
                  className="w-full h-[42px] pl-10 pr-24 rounded-full text-[12.5px] text-white placeholder:text-white/45 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={handleImportSpotify}
                  disabled={importing}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-[30px] px-4 rounded-full bg-emerald-400 hover:bg-emerald-300 text-black text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {importing ? '...' : 'Import'}
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="w-4 h-4 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder="Search songs, artists, remixes in Square..."
                  style={glassStyle}
                  className="w-full h-[42px] pl-10 pr-24 rounded-full text-[12.5px] text-white placeholder:text-white/45 focus:outline-none focus:border-white/45"
                />
                <button
                  type="button"
                  onClick={handleSearch}
                  disabled={searching}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-[30px] px-4 rounded-full bg-white hover:bg-white/90 text-black text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {searching ? '...' : 'Search'}
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-400/40 text-red-200 text-xs flex items-center gap-2 max-w-[640px]">
              <AlertCircle className="w-4 h-4 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Library Tab: Imported Spotify playlists + Local Files */}
          {tab === 'library' && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-extrabold text-white">
                  {spotifyMeta ? `${spotifyMeta.name} (${spotifyMeta.count})` : 'Library'}
                </h2>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  style={glassStyle}
                  className="h-[30px] px-3.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-white/15"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#00A8E8]" />
                  <span>Add Local Files</span>
                </button>
              </div>
              {spotifyTracks.length === 0 && localTracks.length === 0 ? (
                <p className="text-xs text-white/50">
                  Paste a Spotify link above or add local FLAC/MP3 files to build your Square library.
                </p>
              ) : (
                <div className="flex flex-wrap gap-3.5">
                  {[...spotifyTracks, ...localTracks].map((tr, i) => (
                    <GlassCard
                      key={`${tr.id}-${i}`}
                      track={tr}
                      glassStyle={glassStyle}
                      onHover={setAmbientUrl}
                      onPreview={handlePreview}
                      onSend={sendToDeck}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Search Results */}
          {tab === 'search' && (
            <section className="flex flex-col gap-3">
              <h2 className="text-[18px] font-extrabold text-white flex items-center gap-2">
                <span>{searchQuery ? `Results for "${searchQuery}"` : 'Search'}</span>
                {searching && <Loader2 className="w-4 h-4 animate-spin" />}
              </h2>
              <div className="flex flex-wrap gap-3.5">
                {searchResults.map((tr, i) => (
                  <GlassCard
                    key={`${tr.id}-${i}`}
                    track={tr}
                    glassStyle={glassStyle}
                    onHover={setAmbientUrl}
                    onPreview={handlePreview}
                    onSend={sendToDeck}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Curated Liquid Glass Shelves */}
          {(tab === 'home' || tab === 'new' || tab === 'radio') &&
            SHELF_DEFS.filter((s) =>
              tab === 'new' ? s.id === 'new' || s.id === 'made' : tab === 'radio' ? s.id === 'radio' || s.id === 'desi' : true
            ).map((def) => (
              <GlassShelf
                key={def.id}
                title={def.title}
                tracks={shelves[def.id] || []}
                loading={shelvesLoading}
                glassStyle={glassStyle}
                onHover={setAmbientUrl}
                onPreview={handlePreview}
                onSend={sendToDeck}
              />
            ))}
        </main>

        {/* Glass Synced Lyrics Side Sheet */}
        {lyricsOpen && (
          <aside
            style={glassStyle}
            className="w-[310px] shrink-0 my-3 mr-4 rounded-2xl flex flex-col overflow-hidden"
          >
            <div className="h-[42px] px-3.5 border-b border-white/10 flex items-center justify-between shrink-0">
              <span className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                <Mic2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Synced Lyrics</span>
              </span>
              <button
                type="button"
                onClick={() => setLyricsOpen(false)}
                className="text-white/55 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 text-center flex flex-col gap-2.5">
              {!previewTrack ? (
                <p className="text-xs text-white/45 m-auto">Preview a track to see synced lyrics.</p>
              ) : lyricsLoading ? (
                <Loader2 className="w-5 h-5 animate-spin m-auto text-white/60" />
              ) : lyricsData.synced?.length > 0 ? (
                lyricsData.synced.map((line, i) => (
                  <div
                    key={`${i}-${line.time}`}
                    ref={i === activeLyricIdx ? activeLyricRef : null}
                    className={`transition-all duration-200 leading-snug ${
                      i === activeLyricIdx
                        ? 'text-[14px] font-black text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.85)] scale-[1.03]'
                        : i < activeLyricIdx
                        ? 'text-[11px] text-white/30'
                        : 'text-[11.5px] text-white/55'
                    }`}
                  >
                    {line.text}
                  </div>
                ))
              ) : lyricsData.plain ? (
                <pre className="whitespace-pre-wrap text-[11px] text-white/75 font-sans leading-relaxed">
                  {lyricsData.plain}
                </pre>
              ) : (
                <p className="text-xs text-white/45 m-auto">No lyrics found.</p>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Floating FX Popover */}
      {fxOpen && (
        <div
          style={glassStyle}
          className="fixed bottom-[86px] right-5 z-40 w-[275px] rounded-2xl p-4 flex flex-col gap-3 shadow-2xl"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-violet-300" />
              <span>Preview Audio FX</span>
            </span>
            <button
              type="button"
              onClick={() => setFxOpen(false)}
              className="text-white/55 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleSlowedPreset}
            className="h-[30px] rounded-xl border text-[10.5px] font-extrabold uppercase tracking-wider cursor-pointer transition-all"
            style={{
              backgroundColor: slowedPreset ? '#7C3AED' : 'rgba(255,255,255,0.08)',
              borderColor: slowedPreset ? '#C4B5FD' : 'rgba(255,255,255,0.16)',
              color: '#FFFFFF',
            }}
          >
            {slowedPreset ? 'Slowed + Reverb ON' : 'Slowed + Reverb Preset'}
          </button>

          <label className="flex flex-col gap-1 text-[10px] text-white/75">
            <div className="flex justify-between oled-num">
              <span>Speed</span>
              <span>{speed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.65}
              max={1.35}
              step={0.01}
              value={speed}
              onChange={(e) => {
                setSlowedPreset(false);
                setSpeed(parseFloat(e.target.value));
              }}
              className="vdj-range w-full"
            />
          </label>

          <label className="flex flex-col gap-1 text-[10px] text-white/75">
            <div className="flex justify-between oled-num">
              <span>Reverb</span>
              <span>{Math.round(reverbAmt * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={reverbAmt}
              onChange={(e) => {
                setSlowedPreset(false);
                setReverbAmt(parseFloat(e.target.value));
              }}
              className="vdj-range w-full"
            />
          </label>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPitchLock((v) => !v)}
              className="flex-1 h-[26px] rounded-lg border text-[9.5px] font-bold cursor-pointer"
              style={{
                backgroundColor: pitchLock ? 'rgba(0,168,232,0.22)' : 'rgba(255,255,255,0.06)',
                borderColor: pitchLock ? '#00A8E8' : 'rgba(255,255,255,0.14)',
                color: pitchLock ? '#7DD3FC' : '#D1D5DB',
              }}
            >
              Pitch Lock: {pitchLock ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setKaraokeOn((v) => !v)}
              className="flex-1 h-[26px] rounded-lg border text-[9.5px] font-bold cursor-pointer"
              style={{
                backgroundColor: karaokeOn ? 'rgba(34,197,94,0.22)' : 'rgba(255,255,255,0.06)',
                borderColor: karaokeOn ? '#22C55E' : 'rgba(255,255,255,0.14)',
                color: karaokeOn ? '#86EFAC' : '#D1D5DB',
              }}
            >
              Karaoke: {karaokeOn ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}

      {/* Floating Liquid Glass Preview Player Dock */}
      <footer
        style={glassStyle}
        className="relative z-20 rounded-2xl mx-4 mb-3 h-[64px] px-4 flex items-center justify-between gap-4 shrink-0"
      >
        {/* Left: Art, Title, Artist, Quality Badge */}
        <div className="flex items-center gap-3 min-w-0 w-[250px]">
          <div className="w-[42px] h-[42px] rounded-xl overflow-hidden bg-black/70 border border-white/15 shrink-0 flex items-center justify-center">
            {previewTrack?.thumbnail ? (
              <img src={previewTrack.thumbnail} alt="" className="w-full h-full object-cover" />
            ) : (
              <Music2 className="w-4 h-4 text-white/30" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-bold text-white truncate">
              {previewTrack?.title || 'Square Preview Player'}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <QualityBadge quality={previewTrack?.quality || 'OPUS'} />
              <span className="text-[10px] text-white/55 truncate">
                {previewTrack?.artist || 'Select a track'}
              </span>
            </div>
          </div>
        </div>

        {/* Center: Play/Pause, Scrub bar, Quick Load A / B */}
        <div className="flex-1 max-w-[520px] flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!previewTrack}
            className="w-[34px] h-[34px] rounded-full bg-white text-black flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0 shadow-[0_0_16px_rgba(255,255,255,0.4)]"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isBuffering ? (
              <Loader2 className="w-4 h-4 animate-spin text-black" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-black" />
            ) : (
              <Play className="w-4 h-4 fill-black ml-[2px]" />
            )}
          </button>

          <div className="flex-1 flex items-center gap-2 oled-num text-[9.5px] text-white/55">
            <span>{formatTimeShort(curTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.1}
              value={curTime}
              onChange={(e) => {
                const n = parseFloat(e.target.value);
                if (audioElRef.current) audioElRef.current.currentTime = n;
                setCurTime(n);
              }}
              className="vdj-range flex-1"
            />
            <span>{formatTimeShort(duration)}</span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!previewTrack}
              onClick={() => sendToDeck('A', previewTrack)}
              className="h-[26px] px-2.5 rounded-full bg-[#00A8E8] text-black text-[9.5px] font-extrabold cursor-pointer disabled:opacity-35"
            >
              Load A
            </button>
            <button
              type="button"
              disabled={!previewTrack}
              onClick={() => sendToDeck('B', previewTrack)}
              className="h-[26px] px-2.5 rounded-full bg-[#E53935] text-white text-[9.5px] font-extrabold cursor-pointer disabled:opacity-35"
            >
              Load B
            </button>
          </div>
        </div>

        {/* Right: FX Popover & Lyrics Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFxOpen((v) => !v)}
            className="h-[30px] px-3 rounded-full border text-[10.5px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor: fxOpen || slowedPreset || karaokeOn || reverbAmt > 0 ? 'rgba(124,58,237,0.45)' : 'rgba(255,255,255,0.08)',
              borderColor: fxOpen ? '#C4B5FD' : 'rgba(255,255,255,0.16)',
            }}
          >
            <Sliders className="w-3 h-3" />
            <span>FX</span>
          </button>

          <button
            type="button"
            onClick={() => setLyricsOpen((v) => !v)}
            className="h-[30px] px-3 rounded-full border text-[10.5px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor: lyricsOpen ? 'rgba(34,197,94,0.3)' : 'rgba(255,255,255,0.08)',
              borderColor: lyricsOpen ? '#4ADE80' : 'rgba(255,255,255,0.16)',
              color: lyricsOpen ? '#BBF7D0' : '#FFFFFF',
            }}
          >
            <Mic2 className="w-3 h-3" />
            <span>Lyrics</span>
          </button>
        </div>
      </footer>

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-[86px] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-[11px] font-extrabold text-black shadow-2xl"
          style={{ backgroundColor: toast.color }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
