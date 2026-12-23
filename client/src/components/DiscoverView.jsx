import { useEffect, useRef, useState } from 'react';
import {
  Home,
  Flame,
  Search,
  Radio,
  FolderOpen,
  Settings,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Plus,
  Volume2,
  ArrowRight,
  Music2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { searchLastWaveOnline } from '../utils/api';
import { formatTimeShort } from '../utils/format';

const CAROUSEL_DEFS = [
  { id: 'new', title: 'New Releases', query: 'new pop music hits' },
  { id: 'club', title: 'Party / Club Mix', query: 'edm club party remix' },
  { id: 'desihits', title: 'Bollywood & Tollywood Hits', query: 'bollywood tollywood party hits' },
  { id: 'lofi', title: 'Cosy Season / Lo-Fi', query: 'lofi chill beats' },
];

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function getFormattedDate() {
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

function DiscoverCard({ track, onLoadDeck, onAddToQueue, onPreviewPlay }) {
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
    <article className="group w-[160px] shrink-0 snap-start flex flex-col gap-2">
      {/* 160x160 Crisp Square Rounded Artwork */}
      <div className="relative w-[160px] h-[160px] rounded-xl overflow-hidden bg-[#141414] border border-white/[0.08] shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
        {track.thumbnail ? (
          <img
            src={track.thumbnail}
            alt={track.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-[#181818]">
            <Music2 className="w-10 h-10 text-white/25" />
          </div>
        )}

        {/* Hover Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/30 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-2">
          {/* Top-right + Queue button */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAddToQueue?.(payload);
              }}
              className="h-[22px] px-2 rounded-full bg-black/70 hover:bg-emerald-500 border border-white/20 hover:border-emerald-400 text-[9px] font-bold text-white hover:text-black flex items-center gap-0.5 cursor-pointer transition-colors"
              title="Add to Automix queue"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Queue</span>
            </button>
          </div>

          {/* Center Red Play/Preview circle */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreviewPlay?.(payload);
              }}
              className="w-[42px] h-[42px] rounded-full bg-[#E53935] hover:bg-[#F44336] flex items-center justify-center shadow-[0_4px_18px_rgba(229,57,53,0.75)] hover:scale-110 transition-transform cursor-pointer"
              title="Load & preview immediately"
            >
              <Play className="w-4 h-4 fill-white text-white ml-[2px]" />
            </button>
          </div>

          {/* Bottom Load A / Load B pills */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLoadDeck('A', payload);
              }}
              className="flex-1 h-[24px] rounded-full bg-[#00A8E8] hover:bg-[#1EC0FF] text-[#050A0E] font-extrabold text-[9.5px] cursor-pointer shadow transition-transform active:scale-95"
            >
              Load A
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLoadDeck('B', payload);
              }}
              className="flex-1 h-[24px] rounded-full bg-[#E53935] hover:bg-[#FF4E4A] text-white font-extrabold text-[9.5px] cursor-pointer shadow transition-transform active:scale-95"
            >
              Load B
            </button>
          </div>
        </div>
      </div>

      {/* Metadata */}
      <div className="min-w-0 px-0.5">
        <div className="text-[12.5px] font-bold text-white truncate leading-snug">
          {track.title}
        </div>
        <div className="text-[10.5px] text-white/55 truncate leading-snug">
          {track.artist || 'Unknown Artist'}
          {track.duration && track.duration !== '--:--' ? ` • ${track.duration}` : ''}
        </div>
      </div>
    </article>
  );
}

function CarouselRow({ title, tracks, loading, onLoadDeck, onAddToQueue, onPreviewPlay }) {
  const rowRef = useRef(null);

  const scroll = (dir) => {
    rowRef.current?.scrollBy({ left: dir * 520, behavior: 'smooth' });
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[18px] font-extrabold tracking-tight text-white">{title}</h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scroll(-1)}
            className="w-[28px] h-[28px] rounded-full bg-[#181818] hover:bg-[#262626] border border-white/10 flex items-center justify-center text-white/80 cursor-pointer"
            aria-label={`Scroll ${title} left`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            className="w-[28px] h-[28px] rounded-full bg-[#181818] hover:bg-[#262626] border border-white/10 flex items-center justify-center text-white/80 cursor-pointer"
            aria-label={`Scroll ${title} right`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="w-[160px] shrink-0 flex flex-col gap-2">
              <div className="w-[160px] h-[160px] rounded-xl vdj-skeleton" />
              <div className="h-[12px] w-4/5 rounded vdj-skeleton" />
              <div className="h-[10px] w-3/5 rounded vdj-skeleton" />
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={rowRef}
          className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory no-scrollbar scroll-smooth"
        >
          {tracks.map((tr, i) => (
            <DiscoverCard
              key={`${tr.id}-${i}`}
              track={tr}
              onLoadDeck={onLoadDeck}
              onAddToQueue={onAddToQueue}
              onPreviewPlay={onPreviewPlay}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function DiscoverView({
  focusSearchTrigger,
  deckA,
  deckB,
  crossfader,
  masterVolume,
  onCrossfaderChange,
  onMasterVolumeChange,
  onTogglePlayA,
  onTogglePlayB,
  onSeekActive,
  onLoadDeck,
  onAddToQueue,
  onBackToConsole,
  onOpenSettings,
  onPickLocalFiles,
  localTracks,
}) {
  const searchInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const [navSection, setNavSection] = useState('home'); // home | charts | search | radio | local
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState(null);

  const [shelves, setShelves] = useState({});
  const [shelvesLoading, setShelvesLoading] = useState(true);

  // Auto-focus search when triggered via Ctrl+K / Ctrl+F
  useEffect(() => {
    if (focusSearchTrigger > 0) {
      setNavSection('search');
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [focusSearchTrigger]);

  // Populate 4 rich horizontal carousels on mount
  useEffect(() => {
    let cancelled = false;
    setShelvesLoading(true);
    Promise.allSettled(
      CAROUSEL_DEFS.map((def) =>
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

  const runSearch = async (qOverride) => {
    const q = (qOverride ?? searchText).trim();
    if (!q) return;
    setSearching(true);
    setSearchErr(null);
    setNavSection('search');
    try {
      const res = await searchLastWaveOnline(q);
      setSearchResults(res);
    } catch (err) {
      setSearchErr(err?.message || 'Search failed. Is FastAPI running on port 8000?');
    } finally {
      setSearching(false);
    }
  };

  // Preview Play loads onto idle deck (or A if both empty) & starts playing
  const handlePreviewPlay = async (track) => {
    const target = !deckA.isPlaying ? 'A' : !deckB.isPlaying ? 'B' : 'A';
    await onLoadDeck(target, track, { autoPlay: true });
  };

  const dominantDeck = crossfader <= 0 ? deckA : deckB;
  const dominantProgress =
    dominantDeck.duration > 0
      ? Math.max(0, Math.min(1, dominantDeck.currentTime / dominantDeck.duration))
      : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#08080A] text-white overflow-hidden">
      {/* Hidden local picker for "Add folder / files" */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.flac,.m4a,.ogg,.opus,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) onPickLocalFiles?.(files);
          e.target.value = '';
        }}
      />

      {/* Main Split: Left 56px Icon Rail + Scrollable Discover Canvas */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Icon Rail (56px, #0A0A0A) */}
        <aside className="w-[56px] shrink-0 bg-[#0A0A0A] border-r border-white/[0.08] flex flex-col items-center justify-between py-4">
          <div className="flex flex-col items-center gap-2.5">
            {[
              { id: 'home', icon: Home, label: 'Home' },
              { id: 'charts', icon: Flame, label: 'Charts / Trending' },
              { id: 'search', icon: Search, label: 'Search' },
              { id: 'radio', icon: Radio, label: 'Radio / Mixes' },
              { id: 'local', icon: FolderOpen, label: 'Local Library' },
            ].map(({ id, icon: Icon, label }) => {
              const active = navSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setNavSection(id);
                    if (id === 'search') setTimeout(() => searchInputRef.current?.focus(), 40);
                    if (id === 'radio') runSearch('club dj mix non stop');
                    if (id === 'charts') runSearch('global top charts');
                  }}
                  className="w-[38px] h-[38px] rounded-xl flex items-center justify-center cursor-pointer transition-all duration-150 active:scale-95"
                  style={{
                    backgroundColor: active ? 'rgba(229, 57, 53, 0.2)' : 'transparent',
                    color: active ? '#FF6B6B' : 'rgba(255,255,255,0.55)',
                    border: active ? '1px solid rgba(229,57,53,0.45)' : '1px solid transparent',
                  }}
                  title={label}
                  aria-label={label}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-[38px] h-[38px] rounded-xl flex items-center justify-center text-white/55 hover:text-white hover:bg-white/[0.08] cursor-pointer transition-colors"
            title="Settings"
          >
            <Settings className="w-[18px] h-[18px]" />
          </button>
        </aside>

        {/* Scrollable Discover Canvas */}
        <main className="flex-1 min-h-0 overflow-y-auto px-6 py-5 pb-10 flex flex-col gap-7 bg-gradient-to-b from-[#111217] via-[#09090B] to-[#060608]">
          {/* Top Header & Greeting + Search Pill */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-[24px] font-black tracking-tight text-white leading-tight">
                {getGreeting()}
              </h1>
              <p className="text-[12px] text-white/50 mt-0.5">
                {getFormattedDate()} • picked for you
              </p>
            </div>

            <div className="relative w-full max-w-[360px]">
              <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && runSearch()}
                placeholder="Search songs, artists, remixes (Ctrl+F)..."
                className="w-full h-[38px] pl-10 pr-20 rounded-full bg-[#16171C] border border-white/12 text-[12.5px] text-white placeholder:text-white/40 focus:outline-none focus:border-[#E53935] transition-colors"
              />
              <button
                type="button"
                onClick={() => runSearch()}
                disabled={searching}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-[28px] px-3.5 rounded-full bg-[#E53935] hover:bg-[#F44336] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                {searching ? '...' : 'Search'}
              </button>
            </div>
          </div>

          {/* Hero Banner ("YOUR LISTENING ROOM") */}
          {navSection === 'home' && (
            <div className="rounded-2xl bg-[#141414] border border-white/[0.1] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-[0_14px_40px_rgba(0,0,0,0.55)] relative overflow-hidden">
              <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-[#E53935]/15 blur-3xl pointer-events-none" />
              <div className="absolute right-24 -bottom-24 w-64 h-64 rounded-full bg-[#00A8E8]/12 blur-3xl pointer-events-none" />

              <div className="relative z-10 flex flex-col gap-2 max-w-[540px]">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#E53935]">
                  Your Listening Room
                </span>
                <h2 className="text-[28px] sm:text-[32px] font-black tracking-tight text-white leading-tight">
                  Find your next favorite.
                </h2>
                <p className="text-[13px] text-white/60">
                  Explore YouTube Music or add your local collection — send any track straight to Deck A or Deck B without stopping the mix.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 mt-2">
                  <button
                    type="button"
                    onClick={() => searchInputRef.current?.focus()}
                    className="h-[36px] px-5 rounded-full bg-[#E53935] hover:bg-[#F44336] text-white font-bold text-[12px] flex items-center gap-2 cursor-pointer shadow-[0_4px_18px_rgba(229,57,53,0.5)] transition-all active:scale-95"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Find music</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-[36px] px-5 rounded-full bg-[#222328] hover:bg-[#2F3138] border border-white/15 text-white font-semibold text-[12px] flex items-center gap-2 cursor-pointer transition-all active:scale-95"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#00A8E8]" />
                    <span>Add folder</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Search Results Section */}
          {(navSection === 'search' || navSection === 'charts' || navSection === 'radio') && (
            <section className="flex flex-col gap-3">
              <h2 className="text-[18px] font-extrabold text-white flex items-center gap-2">
                <span>
                  {navSection === 'charts'
                    ? 'Charts / Trending'
                    : navSection === 'radio'
                    ? 'Radio / Non-Stop Mixes'
                    : searchText
                    ? `Results for "${searchText}"`
                    : 'Search Results'}
                </span>
                {searching && <Loader2 className="w-4 h-4 animate-spin text-[#E53935]" />}
              </h2>

              {searchErr && (
                <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400" />
                  <span>{searchErr}</span>
                </div>
              )}

              {searching ? (
                <div className="flex gap-4 flex-wrap">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="w-[160px] flex flex-col gap-2">
                      <div className="w-[160px] h-[160px] rounded-xl vdj-skeleton" />
                      <div className="h-[12px] w-4/5 rounded vdj-skeleton" />
                    </div>
                  ))}
                </div>
              ) : searchResults.length === 0 ? (
                <p className="text-xs text-white/50">
                  Type a song, artist, or vibe in the search box above and press Enter.
                </p>
              ) : (
                <div className="flex flex-wrap gap-4">
                  {searchResults.map((tr, i) => (
                    <DiscoverCard
                      key={`${tr.id}-${i}`}
                      track={tr}
                      onLoadDeck={onLoadDeck}
                      onAddToQueue={onAddToQueue}
                      onPreviewPlay={handlePreviewPlay}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Local Library Section */}
          {navSection === 'local' && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[18px] font-extrabold text-white">Local Library</h2>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-[30px] px-3.5 rounded-full bg-[#00A8E8] text-black text-[11px] font-bold cursor-pointer"
                >
                  + Add Local Files
                </button>
              </div>
              {localTracks.length === 0 ? (
                <p className="text-xs text-white/50">
                  No local tracks added yet. Click "+ Add Local Files" to import MP3/WAV/FLAC tracks.
                </p>
              ) : (
                <div className="flex flex-wrap gap-4">
                  {localTracks.map((tr, i) => (
                    <DiscoverCard
                      key={`${tr.id}-${i}`}
                      track={tr}
                      onLoadDeck={onLoadDeck}
                      onAddToQueue={onAddToQueue}
                      onPreviewPlay={handlePreviewPlay}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Horizontal Scrollable Carousels */}
          {CAROUSEL_DEFS.map((def) => (
            <CarouselRow
              key={def.id}
              title={def.title}
              tracks={shelves[def.id] || []}
              loading={shelvesLoading}
              onLoadDeck={onLoadDeck}
              onAddToQueue={onAddToQueue}
              onPreviewPlay={handlePreviewPlay}
            />
          ))}
        </main>
      </div>

      {/* Bottom Mini-DJ Dock (ONLY visible inside Discover tab) */}
      <footer className="h-[66px] shrink-0 px-4 bg-[#101115]/95 backdrop-blur-2xl border-t border-white/12 flex items-center justify-between gap-4 z-20">
        {/* Left: Deck A & Deck B live mini monitors */}
        <div className="flex items-center gap-3 min-w-0 flex-1 max-w-[460px]">
          {[
            { id: 'A', st: deckA, color: '#00A8E8', toggle: onTogglePlayA },
            { id: 'B', st: deckB, color: '#E53935', toggle: onTogglePlayB },
          ].map(({ id, st, color, toggle }) => (
            <div
              key={id}
              className="flex items-center gap-2 min-w-0 flex-1 bg-white/[0.04] border border-white/[0.09] rounded-xl px-2 py-1.5"
            >
              <div className="w-[34px] h-[34px] rounded-lg overflow-hidden bg-black shrink-0 relative">
                {st.track?.thumbnail ? (
                  <img src={st.track.thumbnail} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[10px] font-black" style={{ color }}>
                    {id}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10.5px] font-bold text-white truncate">
                  {st.track?.title || `Deck ${id} Empty`}
                </div>
                <div className="text-[9px] text-white/50 truncate">
                  {st.track?.artist || 'Click Load ' + id}
                </div>
              </div>
              <button
                type="button"
                onClick={toggle}
                disabled={!st.track}
                className="w-[28px] h-[28px] rounded-full flex items-center justify-center cursor-pointer disabled:opacity-35 shrink-0 transition-transform active:scale-90"
                style={{ backgroundColor: st.isPlaying ? color : 'rgba(255,255,255,0.12)', color: st.isPlaying && id === 'A' ? '#000' : '#fff' }}
                title={st.isPlaying ? `Pause Deck ${id}` : `Play Deck ${id}`}
              >
                {st.isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current ml-[1px]" />}
              </button>
            </div>
          ))}
        </div>

        {/* Center: Mini Crossfader + Live Scrub Progress Bar */}
        <div className="hidden md:flex flex-col items-center gap-1.5 w-[280px] shrink-0">
          <div className="flex items-center gap-2 w-full">
            <span className="text-[9.5px] font-black text-[#00A8E8]">A</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.01}
              value={crossfader}
              onChange={(e) => onCrossfaderChange(parseFloat(e.target.value))}
              className="vdj-range flex-1"
              aria-label="Mini crossfader"
            />
            <span className="text-[9.5px] font-black text-[#E53935]">B</span>
          </div>

          <div
            onClick={(e) => {
              if (!dominantDeck.duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              onSeekActive(crossfader <= 0 ? 'A' : 'B', frac * dominantDeck.duration);
            }}
            className="w-full h-[5px] rounded-full bg-white/10 overflow-hidden cursor-pointer"
            title="Click to scrub dominant deck"
          >
            <div
              className="h-full rounded-full transition-all duration-100"
              style={{
                width: `${dominantProgress * 100}%`,
                backgroundColor: crossfader <= 0 ? '#00A8E8' : '#E53935',
              }}
            />
          </div>
        </div>

        {/* Right: Master Volume + Back to DJ Console */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-white/60" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={masterVolume}
              onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
              className="vdj-range w-20"
              aria-label="Master volume"
            />
          </div>

          <button
            type="button"
            onClick={onBackToConsole}
            className="h-[34px] px-4 rounded-full bg-white hover:bg-white/90 text-black font-extrabold text-[11px] flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shrink-0"
          >
            <span>Back to DJ Console</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
}
