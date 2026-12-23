import { useState } from 'react';
import {
  Search,
  Sparkles,
  Loader2,
  AlertCircle,
  Music2,
  Plus,
  LayoutList,
  Keyboard,
  Play,
  Maximize2,
  Minimize2,
  Link2,
} from 'lucide-react';
import { importSpotifyUrl } from '../utils/api';
import { formatTimeShort } from '../utils/format';
import SkeletonCards from './SkeletonCards';

export default function SquareBrowser({
  tracks,
  searchQuery,
  onSearchQueryChange,
  onSubmitSearch,
  onLoadTrending,
  isSearching,
  searchError,
  onLoadDeck,
  onAddToQueue,
  onSelectTrack,
  onOpenLastWave,
  onOpenClassic,
  onOpenKeyboard,
  isExpanded,
  onToggleExpand,
}) {
  const [sourceMode, setSourceMode] = useState('ytm'); // 'ytm' | 'spotify'
  const [spotifyInput, setSpotifyInput] = useState('');
  const [spotifyTracks, setSpotifyTracks] = useState([]);
  const [spotifyMeta, setSpotifyMeta] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState(null);
  const [backdropUrl, setBackdropUrl] = useState('');

  const activeList = sourceMode === 'spotify' ? spotifyTracks : tracks;

  const buildPayload = (track) => ({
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
    source: sourceMode === 'spotify' ? 'square-spotify' : 'lastwave',
  });

  const handleDragStart = (e, track) => {
    const payload = JSON.stringify(buildPayload(track));
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.setData('application/x-vdj-track', payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleImportSpotify = async () => {
    const url = spotifyInput.trim();
    if (!url) return;
    setImporting(true);
    setImportError(null);
    try {
      const data = await importSpotifyUrl(url);
      setSpotifyTracks(Array.isArray(data.results) ? data.results : []);
      setSpotifyMeta({ name: data.name, count: data.count, kind: data.kind, image: data.image });
      if (data.image) setBackdropUrl(data.image);
      else if (data.results?.[0]?.thumbnail) setBackdropUrl(data.results[0].thumbnail);
    } catch (err) {
      setImportError(err?.message || 'Failed to import Spotify link.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <section className="relative flex-1 min-h-0 flex flex-col bg-[#000000] border-t border-white/10 text-white overflow-hidden">
      {/* Dynamic blurred album-art backdrop (Liquid Glass) */}
      {backdropUrl && (
        <div
          className="absolute inset-0 pointer-events-none transition-all duration-700"
          style={{
            backgroundImage: `url(${backdropUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: 'blur(54px) saturate(1.55)',
            opacity: 0.34,
            transform: 'scale(1.15)',
          }}
        />
      )}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/55 via-black/65 to-black/90" />

      {/* Top Single-Row Liquid Glass Bar (46px) */}
      <div className="relative z-10 h-[46px] shrink-0 px-3 border-b border-white/10 bg-black/40 backdrop-blur-2xl flex items-center gap-2.5 overflow-hidden">
        {/* Square Brand Mark */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-[24px] h-[24px] rounded-[7px] bg-white/[0.12] border border-white/30 backdrop-blur-md flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
            <div className="w-[10px] h-[10px] rounded-[2px] border-2 border-white" />
          </div>
          <span className="text-[12.5px] font-black tracking-tight text-white hidden sm:inline">
            Square
          </span>
        </div>

        {/* Source Switcher Pill: YouTube Music | Spotify Link */}
        <div className="flex items-center p-[2px] rounded-full bg-white/[0.07] border border-white/15 backdrop-blur-xl shrink-0">
          <button
            type="button"
            onClick={() => setSourceMode('ytm')}
            className="h-[22px] px-2.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: sourceMode === 'ytm' ? 'rgba(255,255,255,0.92)' : 'transparent',
              color: sourceMode === 'ytm' ? '#000000' : '#D1D5DB',
            }}
          >
            YouTube Music
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('spotify')}
            className="h-[22px] px-2.5 rounded-full text-[9.5px] font-bold transition-all cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: sourceMode === 'spotify' ? '#22C55E' : 'transparent',
              color: sourceMode === 'spotify' ? '#000000' : '#D1D5DB',
            }}
          >
            Spotify Link
          </button>
        </div>

        {/* Unified Search or Paste Spotify Link Bar */}
        <div className="flex-1 max-w-[460px] min-w-[160px] relative">
          {sourceMode === 'spotify' ? (
            <>
              <Link2 className="w-3.5 h-3.5 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={spotifyInput}
                onChange={(e) => setSpotifyInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleImportSpotify()}
                placeholder="Paste Spotify track, album, or playlist link..."
                className="w-full h-[29px] pl-8 pr-20 rounded-full bg-white/[0.08] border border-white/20 text-[11px] text-white placeholder:text-white/45 focus:outline-none focus:border-emerald-400 backdrop-blur-xl"
              />
              <button
                type="button"
                onClick={handleImportSpotify}
                disabled={importing}
                className="absolute right-1 top-1/2 -translate-y-1/2 h-[21px] px-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-[9.5px] font-extrabold cursor-pointer disabled:opacity-50"
              >
                {importing ? '...' : 'Import'}
              </button>
            </>
          ) : (
            <>
              <Search className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && onSubmitSearch(searchQuery || 'trending')}
                placeholder="Search YouTube Music in Square Liquid Glass..."
                className="w-full h-[29px] pl-8 pr-16 rounded-full bg-white/[0.08] border border-white/20 text-[11px] text-white placeholder:text-white/45 focus:outline-none focus:border-white/55 backdrop-blur-xl"
              />
              <button
                type="button"
                onClick={() => onSubmitSearch(searchQuery || 'trending')}
                disabled={isSearching}
                className="absolute right-1 top-1/2 -translate-y-1/2 h-[21px] px-3 rounded-full bg-white hover:bg-white/90 text-black text-[9.5px] font-extrabold cursor-pointer disabled:opacity-50"
              >
                {isSearching ? '...' : 'Search'}
              </button>
            </>
          )}
        </div>

        {/* Right Switchers */}
        <div className="flex items-center gap-1.5 ml-auto shrink-0">
          <button
            type="button"
            onClick={onToggleExpand}
            className="h-[26px] px-2 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span className="hidden xl:inline">{isExpanded ? 'Collapse' : 'Expand'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenKeyboard}
            className="h-[26px] px-2 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-[10px] font-semibold text-cyan-200 flex items-center gap-1 cursor-pointer"
          >
            <Keyboard className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onOpenLastWave}
            className="h-[26px] px-2.5 rounded-full bg-[#E53935]/90 hover:bg-[#E53935] text-white text-[9.5px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Play className="w-2.5 h-2.5 fill-white" />
            <span className="hidden lg:inline">LastWave</span>
          </button>
          <button
            type="button"
            onClick={onOpenClassic}
            className="h-[26px] px-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-[9.5px] font-semibold text-white/90 flex items-center gap-1 cursor-pointer"
          >
            <LayoutList className="w-3 h-3" />
            <span className="hidden sm:inline">Classic</span>
          </button>
        </div>
      </div>

      {/* Scrollable Liquid Glass Card Grid */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 py-2.5 pb-5">
        {(importError || (sourceMode === 'ytm' && searchError)) && (
          <div className="mb-2.5 p-2 rounded-xl bg-red-950/60 border border-red-400/40 backdrop-blur-md text-red-100 text-[11px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{sourceMode === 'spotify' ? importError : searchError}</span>
          </div>
        )}

        {(sourceMode === 'spotify' ? importing : isSearching) ? (
          <SkeletonCards count={12} />
        ) : activeList.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center gap-2.5 text-white/60 text-xs text-center px-4">
            <Sparkles className="w-8 h-8 opacity-60" />
            {sourceMode === 'spotify' ? (
              <span>
                Paste any Spotify <strong>track</strong>, <strong>album</strong>, or{' '}
                <strong>playlist</strong> URL above to import draggable Liquid Glass cards.
                Audio matches &amp; streams automatically via YouTube Music.
              </span>
            ) : (
              <button
                type="button"
                onClick={onLoadTrending}
                className="h-[30px] px-4 rounded-full bg-white text-black font-bold text-[11px] cursor-pointer"
              >
                Load Featured Picks
              </button>
            )}
          </div>
        ) : (
          <>
            {sourceMode === 'spotify' && spotifyMeta && (
              <div className="mb-2 px-1 flex items-center justify-between text-[11px]">
                <span className="font-bold text-emerald-300">
                  {spotifyMeta.name} • {spotifyMeta.count} tracks imported
                </span>
                <span className="text-[9.5px] text-white/55">
                  Auto-resolves audio on Load A / Load B / Drop
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5">
              {activeList.map((track, idx) => (
                <article
                  key={`${track.id}-${idx}`}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, track)}
                  onMouseEnter={() => track.thumbnail && setBackdropUrl(track.thumbnail)}
                  onClick={() => onSelectTrack?.(track)}
                  className="group rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] backdrop-blur-xl border border-white/[0.14] hover:border-white/[0.32] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_22px_rgba(0,0,0,0.45)] p-2 flex items-center gap-2.5 cursor-grab active:cursor-grabbing transition-all duration-150 min-w-0"
                >
                  <div className="w-[52px] h-[52px] rounded-xl overflow-hidden bg-black/60 border border-white/10 shrink-0">
                    {track.thumbnail ? (
                      <img
                        src={track.thumbnail}
                        alt=""
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        loading="lazy"
                        draggable={false}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Music2 className="w-5 h-5 text-white/40" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-bold text-white truncate">
                      {track.title}
                    </div>
                    <div className="text-[10px] text-white/65 truncate">
                      {track.artist || 'Unknown Artist'}
                    </div>
                    <div className="text-[9px] font-mono text-white/45 mt-0.5">
                      {track.duration && track.duration !== '--:--'
                        ? track.duration
                        : formatTimeShort(track.duration_seconds)}
                    </div>
                  </div>

                  <div className="flex flex-col gap-0.5 shrink-0">
                    <div className="flex gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onLoadDeck('A', buildPayload(track));
                        }}
                        className="w-[23px] h-[20px] rounded-md bg-[#00A8E8]/25 hover:bg-[#00A8E8] border border-[#00A8E8]/80 text-[#7DD3FC] hover:text-black font-black text-[9.5px] cursor-pointer transition-colors"
                      >
                        A
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onLoadDeck('B', buildPayload(track));
                        }}
                        className="w-[23px] h-[20px] rounded-md bg-[#E53935]/25 hover:bg-[#E53935] border border-[#E53935]/80 text-[#FCA5A5] hover:text-white font-black text-[9.5px] cursor-pointer transition-colors"
                      >
                        B
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddToQueue?.(buildPayload(track));
                      }}
                      className="w-full h-[17px] rounded-md bg-white/[0.08] hover:bg-white/[0.2] border border-white/15 text-white/80 text-[8.5px] font-bold flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>Q</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
