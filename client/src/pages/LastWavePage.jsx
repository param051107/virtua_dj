import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Home,
  Flame,
  Search,
  Radio,
  ListMusic,
  FolderOpen,
  Settings,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Heart,
  Shuffle,
  SkipBack,
  SkipForward,
  Repeat,
  Volume2,
  Plus,
  Music2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { getStreamUrl, searchLastWaveOnline } from '../utils/api';
import { formatTimeShort } from '../utils/format';

const CHANNEL_NAME = 'vdj-lastwave-bridge';

const CAROUSELS = [
  { id: 'new', title: 'New releases', query: 'new music releases 2026' },
  { id: 'cosy', title: 'Cosy season', query: 'cosy acoustic chill lofi' },
  { id: 'party', title: 'Party & Club Hits', query: 'party club edm remix hits' },
  { id: 'trending', title: 'Trending Now', query: 'global trending top songs' },
];

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function getDateLabel() {
  try {
    return new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return 'Today';
  }
}

function AlbumCard({ track, onPreview, onSend }) {
  const payload = {
    id: track.id,
    title: track.title,
    artist: track.artist || 'Unknown Artist',
    album: track.album || '',
    thumbnail: track.thumbnail || '',
    duration:
      track.duration && track.duration !== '--:--'
        ? track.duration
        : formatTimeShort(track.duration_seconds),
    duration_seconds: track.duration_seconds ?? null,
    source: 'lastwave',
  };

  return (
    <article className="group w-[168px] shrink-0 snap-start flex flex-col gap-2">
      <div className="relative w-[168px] h-[168px] rounded-xl overflow-hidden bg-[#141414] border border-white/[0.06] shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
        {track.thumbnail ? (
          <img
            src={track.thumbnail}
            alt={track.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#191919]">
            <Music2 className="w-10 h-10 text-white/20" />
          </div>
        )}

        {/* Hover Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/40 to-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-2">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSend('QUEUE', payload);
              }}
              className="h-[22px] px-2 rounded-full bg-black/75 hover:bg-emerald-500 border border-white/20 hover:border-emerald-400 text-[9px] font-bold text-white hover:text-black flex items-center gap-0.5 cursor-pointer transition-colors"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Queue</span>
            </button>
          </div>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreview(payload);
              }}
              className="w-[44px] h-[44px] rounded-full bg-[#E53935] hover:bg-[#F44336] flex items-center justify-center shadow-[0_4px_20px_rgba(229,57,53,0.7)] hover:scale-110 transition-transform cursor-pointer"
              title="Preview song"
            >
              <Play className="w-4 h-4 fill-white text-white ml-[2px]" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSend('A', payload);
              }}
              className="flex-1 h-[24px] rounded-full bg-[#00A8E8] hover:bg-[#22C3FF] text-[#04090D] font-extrabold text-[9.5px] cursor-pointer transition-transform active:scale-95"
            >
              Load A
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSend('B', payload);
              }}
              className="flex-1 h-[24px] rounded-full bg-[#E53935] hover:bg-[#FF504C] text-white font-extrabold text-[9.5px] cursor-pointer transition-transform active:scale-95"
            >
              Load B
            </button>
          </div>
        </div>
      </div>

      <div className="min-w-0 px-0.5">
        <div className="text-[12.5px] font-bold text-white truncate leading-snug">
          {track.title}
        </div>
        <div className="text-[11px] text-white/50 truncate leading-snug">
          {track.artist || 'Unknown Artist'}
          {track.duration && track.duration !== '--:--' ? ` • ${track.duration}` : ''}
        </div>
      </div>
    </article>
  );
}

function Shelf({ title, tracks, loading, onPreview, onSend }) {
  const scrollerRef = useRef(null);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[19px] font-extrabold tracking-tight text-white">{title}</h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollerRef.current?.scrollBy({ left: -540, behavior: 'smooth' })}
            className="w-[28px] h-[28px] rounded-full bg-[#1A1A1A] hover:bg-[#272727] border border-white/10 flex items-center justify-center text-white/80 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollerRef.current?.scrollBy({ left: 540, behavior: 'smooth' })}
            className="w-[28px] h-[28px] rounded-full bg-[#1A1A1A] hover:bg-[#272727] border border-white/10 flex items-center justify-center text-white/80 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="w-[168px] shrink-0 flex flex-col gap-2">
              <div className="w-[168px] h-[168px] rounded-xl vdj-skeleton" />
              <div className="h-[12px] w-4/5 rounded vdj-skeleton" />
              <div className="h-[10px] w-3/5 rounded vdj-skeleton" />
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollerRef}
          className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory no-scrollbar scroll-smooth"
        >
          {tracks.map((tr, i) => (
            <AlbumCard key={`${tr.id}-${i}`} track={tr} onPreview={onPreview} onSend={onSend} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function LastWavePage() {
  const channelRef = useRef(null);
  const searchRef = useRef(null);
  const fileRef = useRef(null);
  const audioRef = useRef(null);

  const [nav, setNav] = useState('home');
  const [djConnected, setDjConnected] = useState(false);
  const [toast, setToast] = useState(null);

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState(null);
  const [shelves, setShelves] = useState({});
  const [shelvesLoading, setShelvesLoading] = useState(true);
  const [localTracks, setLocalTracks] = useState([]);

  // Local Preview Player state
  const [previewTrack, setPreviewTrack] = useState(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewBuffering, setPreviewBuffering] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewDur, setPreviewDur] = useState(0);
  const [previewVol, setPreviewVol] = useState(0.8);
  const [liked, setLiked] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const localBlobUrlsRef = useRef([]);

  useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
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

  const showToast = (msg, color = '#22C55E') => {
    setToast({ msg, color });
    setTimeout(() => {
      setToast((cur) => (cur?.msg === msg ? null : cur));
    }, 2200);
  };

  // Setup BroadcastChannel("vdj-lastwave-bridge")
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;

    ch.onmessage = (ev) => {
      if (ev.data?.type === 'PONG') {
        setDjConnected(true);
      }
    };

    // Ping VirtualDJ tab to detect active connection
    ch.postMessage({ type: 'PING' });
    const pingTimer = setInterval(() => {
      ch.postMessage({ type: 'PING' });
    }, 5000);

    return () => {
      clearInterval(pingTimer);
      ch.close();
      channelRef.current = null;
    };
  }, []);

  // Broadcast LOAD_DECK message to VirtualDJ tab (/)
  const handleSendToDeck = (deck, track) => {
    if (!track) return;
    const ch = channelRef.current;
    if (ch) {
      ch.postMessage({ type: 'LOAD_DECK', deck, track });
    }
    const msg =
      deck === 'A'
        ? `Sent "${track.title}" to Deck A`
        : deck === 'B'
        ? `Sent "${track.title}" to Deck B`
        : `Added "${track.title}" to Queue`;
    const color = deck === 'A' ? '#00A8E8' : deck === 'B' ? '#E53935' : '#22C55E';
    showToast(msg, color);
  };

  // Load 4 carousels on mount
  useEffect(() => {
    let cancelled = false;
    setShelvesLoading(true);
    Promise.allSettled(
      CAROUSELS.map((def) =>
        searchLastWaveOnline(def.query).then((res) => ({ id: def.id, res }))
      )
    ).then((outcomes) => {
      if (cancelled) return;
      const map = {};
      outcomes.forEach((o) => {
        if (o.status === 'fulfilled') map[o.value.id] = o.value.res;
      });
      setShelves(map);
      setShelvesLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Ctrl + F focuses search bar
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F' || e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setNav('search');
        setTimeout(() => searchRef.current?.focus(), 40);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const runSearch = async (qOverride) => {
    const q = (qOverride ?? query).trim();
    if (!q) return;
    setSearching(true);
    setSearchErr(null);
    setNav('search');
    try {
      const res = await searchLastWaveOnline(q);
      setSearchResults(res);
    } catch (err) {
      setSearchErr(err?.message || 'Search failed. Ensure FastAPI is running on port 8000.');
    } finally {
      setSearching(false);
    }
  };

  // Local <audio> preview player
  const handlePreview = (track) => {
    const el = audioRef.current;
    if (!el || !track) return;
    setPreviewTrack(track);
    setPreviewTime(0);
    setPreviewDur(track.duration_seconds || 0);
    setLiked(false);

    if (track.blobUrl) {
      el.src = track.blobUrl;
    } else {
      el.src = getStreamUrl(track.id);
    }
    el.volume = previewVol;
    el.play()
      .then(() => setPreviewPlaying(true))
      .catch(() => setPreviewPlaying(false));
  };

  const togglePreviewPlay = () => {
    const el = audioRef.current;
    if (!el || !previewTrack) return;
    if (el.paused) {
      el.play()
        .then(() => setPreviewPlaying(true))
        .catch(() => {});
    } else {
      el.pause();
      setPreviewPlaying(false);
    }
  };

  const getPreviewPlaylist = () => {
    if (nav === 'local' && localTracks.length) return localTracks;
    if (searchResults.length && (nav === 'search' || nav === 'charts' || nav === 'radio' || nav === 'playlists')) {
      return searchResults;
    }
    const all = Object.values(shelves).flat();
    return all;
  };

  const handleSkipPreview = (dir) => {
    const list = getPreviewPlaylist();
    if (!list.length) return;
    if (dir < 0 && audioRef.current && audioRef.current.currentTime > 2) {
      audioRef.current.currentTime = 0;
      setPreviewTime(0);
      return;
    }
    const curIdx = previewTrack ? list.findIndex((t) => t.id === previewTrack.id) : -1;
    let nextIdx;
    if (shuffle && list.length > 1) {
      nextIdx = Math.floor(Math.random() * list.length);
      if (nextIdx === curIdx) nextIdx = (curIdx + 1) % list.length;
    } else {
      nextIdx = curIdx === -1 ? 0 : (curIdx + dir + list.length) % list.length;
    }
    handlePreview(list[nextIdx]);
  };

  const handlePickLocal = (files) => {
    const added = files.map((file, i) => {
      const blobUrl = URL.createObjectURL(file);
      localBlobUrlsRef.current.push(blobUrl);
      return {
        id: `local-lw:${file.name}-${file.size}-${i}`,
        title: file.name.replace(/\.[^.]+$/, ''),
        artist: 'Local Library',
        duration: '--:--',
        thumbnail: '',
        blobUrl,
        source: 'Local Music',
      };
    });
    setLocalTracks((prev) => [...added, ...prev]);
    setNav('local');
    showToast(`Added ${added.length} local file(s)`, '#00A8E8');
  };

  return (
    <div className="w-screen h-screen bg-[#0E0E0E] text-white flex flex-col overflow-hidden select-none">
      {/* Hidden local preview <audio> element */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        loop={repeat}
        onTimeUpdate={(e) => setPreviewTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setPreviewDur(e.currentTarget.duration || 0)}
        onWaiting={() => setPreviewBuffering(true)}
        onPlaying={() => {
          setPreviewBuffering(false);
          setPreviewPlaying(true);
        }}
        onPlay={() => setPreviewPlaying(true)}
        onPause={() => {
          setPreviewPlaying(false);
          setPreviewBuffering(false);
        }}
        onEnded={() => {
          setPreviewPlaying(false);
          setPreviewBuffering(false);
          if (!repeat) handleSkipPreview(1);
        }}
        onError={(e) => {
          if (!e.currentTarget.getAttribute('src')) return;
          setPreviewBuffering(false);
          setPreviewPlaying(false);
          showToast('Preview stream unavailable', '#EF4444');
        }}
      />

      {/* Hidden local folder/file picker */}
      <input
        ref={fileRef}
        type="file"
        accept=".mp3,.wav,.flac,.m4a,.ogg,.opus,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) handlePickLocal(files);
          e.target.value = '';
        }}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Slim Icon Rail (56px, #0A0A0A) */}
        <aside className="w-[56px] shrink-0 bg-[#0A0A0A] border-r border-white/[0.06] flex flex-col items-center justify-between py-3">
          <div className="flex flex-col items-center gap-2">
            {/* LastWave dot logo */}
            <div className="w-[30px] h-[30px] rounded-full bg-[#E53935] flex items-center justify-center mb-2 shadow-[0_0_12px_rgba(229,57,53,0.5)]">
              <Play className="w-3.5 h-3.5 fill-white text-white ml-[1px]" />
            </div>

            {[
              { id: 'home', icon: Home, label: 'Home' },
              { id: 'charts', icon: Flame, label: 'Charts' },
              { id: 'search', icon: Search, label: 'Search' },
              { id: 'radio', icon: Radio, label: 'Radio / Mixes' },
              { id: 'playlists', icon: ListMusic, label: 'Playlists' },
              { id: 'local', icon: FolderOpen, label: 'Local Library' },
            ].map(({ id, icon: Icon, label }) => {
              const active = nav === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setNav(id);
                    if (id === 'search') setTimeout(() => searchRef.current?.focus(), 40);
                    if (id === 'charts') runSearch('top charts trending songs');
                    if (id === 'radio') runSearch('dj party club mix');
                    if (id === 'playlists') runSearch('best playlists 2026');
                  }}
                  className="w-[38px] h-[38px] rounded-xl flex items-center justify-center cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'rgba(229,57,53,0.22)' : 'transparent',
                    color: active ? '#FF6B6B' : 'rgba(255,255,255,0.55)',
                    border: active ? '1px solid rgba(229,57,53,0.45)' : '1px solid transparent',
                  }}
                  title={label}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </button>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-2">
            <Link
              to="/"
              className="w-[38px] h-[38px] rounded-xl bg-white/[0.06] hover:bg-[#00A8E8] text-white/75 hover:text-black flex items-center justify-center transition-colors"
              title="Back to VirtualDJ Console"
            >
              <ArrowLeft className="w-[18px] h-[18px]" />
            </Link>
            <button
              type="button"
              onClick={() => showToast('Open Settings inside the VirtualDJ tab', '#00A8E8')}
              className="w-[38px] h-[38px] rounded-xl text-white/50 hover:text-white hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
              title="Settings"
            >
              <Settings className="w-[17px] h-[17px]" />
            </button>
          </div>
        </aside>

        {/* Right Area: 48px Top Bar + Scrollable Main */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Top Bar (48px, #0E0E0E) */}
          <header className="h-[48px] shrink-0 px-5 bg-[#0E0E0E] border-b border-white/[0.06] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNav('home')}
                className="w-[28px] h-[28px] rounded-full bg-[#1A1A1A] hover:bg-[#262626] flex items-center justify-center text-white/75 cursor-pointer"
                title="Back"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setNav('search')}
                className="w-[28px] h-[28px] rounded-full bg-[#1A1A1A] hover:bg-[#262626] flex items-center justify-center text-white/75 cursor-pointer"
                title="Forward"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              {/* Search (Ctrl + F) */}
              <div className="relative ml-2 w-[260px] sm:w-[360px]">
                <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && runSearch()}
                  placeholder="Search (Ctrl + F)"
                  className="w-full h-[32px] pl-9 pr-16 rounded-full bg-[#1A1A1A] border border-white/[0.08] text-[12px] text-white placeholder:text-white/40 focus:outline-none focus:border-[#E53935]"
                />
                <button
                  type="button"
                  onClick={() => runSearch()}
                  disabled={searching}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-[24px] px-3 rounded-full bg-[#E53935] hover:bg-[#F44336] text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {searching ? '...' : 'Go'}
                </button>
              </div>
            </div>

            {/* Right: DJ Connected Status Pill */}
            <div className="flex items-center gap-2 shrink-0">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 h-[26px] rounded-full text-[10px] font-bold border"
                style={{
                  backgroundColor: djConnected ? 'rgba(34,197,94,0.14)' : 'rgba(255,255,255,0.05)',
                  borderColor: djConnected ? 'rgba(34,197,94,0.5)' : 'rgba(255,255,255,0.12)',
                  color: djConnected ? '#86EFAC' : '#9CA3AF',
                }}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    djConnected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-white/35'
                  }`}
                />
                {djConnected ? 'DJ Connected' : 'Bridge Ready'}
              </span>

              <Link
                to="/"
                className="h-[26px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/12 text-[10px] font-bold text-white flex items-center gap-1"
              >
                <span>Open Console</span>
              </Link>
            </div>
          </header>

          {/* Main Scrollable Content (#0E0E0E) */}
          <main className="flex-1 min-h-0 overflow-y-auto px-6 py-5 pb-10 flex flex-col gap-7 bg-[#0E0E0E]">
            {/* Greeting */}
            <div>
              <h1 className="text-[26px] font-black tracking-tight text-white leading-tight">
                {getGreeting()}
              </h1>
              <p className="text-[12px] text-white/45 mt-0.5">
                {getDateLabel()} • picked for you
              </p>
            </div>

            {/* Hero Card: YOUR LISTENING ROOM */}
            {nav === 'home' && (
              <div className="rounded-2xl bg-[#141414] border border-white/5 p-7 flex flex-col gap-2.5 relative overflow-hidden shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
                <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-[#E53935]/12 blur-3xl pointer-events-none" />
                <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#E53935] relative z-10">
                  Your Listening Room
                </span>
                <h2 className="text-[30px] font-black tracking-tight text-white leading-tight relative z-10">
                  Find your next favorite.
                </h2>
                <p className="text-[13px] text-white/55 relative z-10">
                  Explore YouTube Music or add your local collection.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 mt-2 relative z-10">
                  <button
                    type="button"
                    onClick={() => searchRef.current?.focus()}
                    className="h-[36px] px-5 rounded-full bg-[#E53935] hover:bg-[#F44336] text-white font-bold text-[12px] flex items-center gap-2 cursor-pointer shadow-[0_4px_18px_rgba(229,57,53,0.45)] transition-transform active:scale-95"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Find music</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="h-[36px] px-5 rounded-full bg-[#222222] hover:bg-[#2E2E2E] border border-white/10 text-white font-semibold text-[12px] flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#00A8E8]" />
                    <span>Add folder</span>
                  </button>
                </div>
              </div>
            )}

            {/* Search / Section Results */}
            {(nav === 'search' || nav === 'charts' || nav === 'radio' || nav === 'playlists') && (
              <section className="flex flex-col gap-3">
                <h2 className="text-[19px] font-extrabold text-white flex items-center gap-2">
                  <span>{query ? `Results for "${query}"` : 'Discover Results'}</span>
                  {searching && <Loader2 className="w-4 h-4 animate-spin text-[#E53935]" />}
                </h2>
                {searchErr && (
                  <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400" />
                    <span>{searchErr}</span>
                  </div>
                )}
                {searching ? (
                  <div className="flex flex-wrap gap-4">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="w-[168px] flex flex-col gap-2">
                        <div className="w-[168px] h-[168px] rounded-xl vdj-skeleton" />
                        <div className="h-[12px] w-4/5 rounded vdj-skeleton" />
                      </div>
                    ))}
                  </div>
                ) : searchResults.length === 0 ? (
                  <p className="text-xs text-white/45">
                    Type a song, artist, or playlist above and press Enter.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-4">
                    {searchResults.map((tr, i) => (
                      <AlbumCard
                        key={`${tr.id}-${i}`}
                        track={tr}
                        onPreview={handlePreview}
                        onSend={handleSendToDeck}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Local Library */}
            {nav === 'local' && (
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[19px] font-extrabold text-white">Local Library</h2>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="h-[30px] px-4 rounded-full bg-[#00A8E8] text-black font-bold text-[11px] cursor-pointer"
                  >
                    + Add Folder / Files
                  </button>
                </div>
                {localTracks.length === 0 ? (
                  <p className="text-xs text-white/45">Add MP3, WAV, FLAC, or M4A files to preview or send to VirtualDJ.</p>
                ) : (
                  <div className="flex flex-wrap gap-4">
                    {localTracks.map((tr, i) => (
                      <AlbumCard
                        key={`${tr.id}-${i}`}
                        track={tr}
                        onPreview={handlePreview}
                        onSend={handleSendToDeck}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 4 Horizontal Scrollable Carousels */}
            {CAROUSELS.map((def) => (
              <Shelf
                key={def.id}
                title={def.title}
                tracks={shelves[def.id] || []}
                loading={shelvesLoading}
                onPreview={handlePreview}
                onSend={handleSendToDeck}
              />
            ))}
          </main>
        </div>
      </div>

      {/* Bottom Preview Player Bar (68px, #0A0A0A) */}
      <footer className="h-[68px] shrink-0 px-4 bg-[#0A0A0A] border-t border-white/[0.08] flex items-center justify-between gap-4">
        {/* Left: Preview Artwork + Title + Artist + Heart */}
        <div className="flex items-center gap-3 min-w-0 w-[260px]">
          <div className="w-[44px] h-[44px] rounded-lg overflow-hidden bg-[#181818] shrink-0 flex items-center justify-center">
            {previewTrack?.thumbnail ? (
              <img src={previewTrack.thumbnail} alt="" className="w-full h-full object-cover" />
            ) : (
              <Music2 className="w-5 h-5 text-white/25" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-bold text-white truncate">
              {previewTrack?.title || 'Select a track to preview'}
            </div>
            <div className="text-[10.5px] text-white/45 truncate">
              {previewTrack?.artist || 'LastWave Desktop'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLiked((v) => !v)}
            className="text-white/50 hover:text-white cursor-pointer shrink-0"
            title="Like"
          >
            <Heart className={`w-4 h-4 ${liked ? 'fill-[#E53935] text-[#E53935]' : ''}`} />
          </button>
        </div>

        {/* Center: Transport + Scrub Progress Bar */}
        <div className="flex-1 max-w-[520px] flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShuffle((v) => !v)}
              className={`cursor-pointer ${shuffle ? 'text-[#E53935]' : 'text-white/50 hover:text-white'}`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleSkipPreview(-1)}
              className="text-white/70 hover:text-white cursor-pointer"
              title="Previous track (or restart)"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={togglePreviewPlay}
              disabled={!previewTrack}
              className="w-[34px] h-[34px] rounded-full bg-[#E53935] hover:bg-[#F44336] flex items-center justify-center shadow-[0_0_14px_rgba(229,57,53,0.5)] cursor-pointer disabled:opacity-40"
              title={previewPlaying ? 'Pause' : 'Play'}
            >
              {previewBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin text-white" />
              ) : previewPlaying ? (
                <Pause className="w-4 h-4 fill-white text-white" />
              ) : (
                <Play className="w-4 h-4 fill-white text-white ml-[2px]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSkipPreview(1)}
              className="text-white/70 hover:text-white cursor-pointer"
              title="Next track"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => setRepeat((v) => !v)}
              className={`cursor-pointer ${repeat ? 'text-[#E53935]' : 'text-white/50 hover:text-white'}`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="w-full flex items-center gap-2 oled-num text-[9.5px] text-white/45">
            <span className="w-8 text-right">{formatTimeShort(previewTime)}</span>
            <input
              type="range"
              min={0}
              max={previewDur || 100}
              step={0.1}
              value={previewTime}
              onChange={(e) => {
                const next = parseFloat(e.target.value);
                if (audioRef.current) audioRef.current.currentTime = next;
                setPreviewTime(next);
              }}
              className="vdj-range flex-1"
            />
            <span className="w-8">{formatTimeShort(previewDur)}</span>
          </div>
        </div>

        {/* Right: Quick Send to Deck A / B + Preview Volume */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!previewTrack}
            onClick={() => handleSendToDeck('A', previewTrack)}
            className="h-[26px] px-2.5 rounded-full bg-[#00A8E8]/20 hover:bg-[#00A8E8] border border-[#00A8E8] text-[#7DD3FC] hover:text-black text-[9.5px] font-extrabold cursor-pointer disabled:opacity-35 transition-colors"
          >
            Send to Deck A
          </button>
          <button
            type="button"
            disabled={!previewTrack}
            onClick={() => handleSendToDeck('B', previewTrack)}
            className="h-[26px] px-2.5 rounded-full bg-[#E53935]/20 hover:bg-[#E53935] border border-[#E53935] text-[#FCA5A5] hover:text-white text-[9.5px] font-extrabold cursor-pointer disabled:opacity-35 transition-colors"
          >
            Send to Deck B
          </button>
          <div className="hidden xl:flex items-center gap-1.5 ml-1">
            <Volume2 className="w-3.5 h-3.5 text-white/55" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={previewVol}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setPreviewVol(v);
                if (audioRef.current) audioRef.current.volume = v;
              }}
              className="vdj-range w-16"
            />
          </div>
        </div>
      </footer>

      {/* Floating Toast Confirmation */}
      {toast && (
        <div
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-[11px] font-extrabold shadow-2xl text-black"
          style={{ backgroundColor: toast.color }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
