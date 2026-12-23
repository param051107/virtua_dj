import { useState } from 'react';
import {
  Search,
  Loader2,
  AlertCircle,
  Music2,
  Plus,
  LayoutList,
  Keyboard,
  Play,
  Maximize2,
  Minimize2,
  Zap,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { prefetchSpotifryIds, searchSpotifry } from '../utils/api';
import { formatTimeShort } from '../utils/format';
import SkeletonCards from './SkeletonCards';

function QualityBadge({ quality }) {
  const q = String(quality || 'OPUS').toUpperCase();
  if (q.includes('LOSSLESS') || q.includes('FLAC')) {
    return (
      <span className="px-1.5 py-[1px] rounded text-[7.5px] font-black tracking-wider bg-violet-950/90 border border-violet-400/70 text-violet-200">
        LOSSLESS
      </span>
    );
  }
  if (q.includes('320')) {
    return (
      <span className="px-1.5 py-[1px] rounded text-[7.5px] font-black tracking-wider bg-emerald-950/90 border border-emerald-400/70 text-emerald-300">
        320K
      </span>
    );
  }
  return (
    <span className="px-1.5 py-[1px] rounded text-[7.5px] font-black tracking-wider bg-cyan-950/90 border border-cyan-400/70 text-cyan-300">
      {q}
    </span>
  );
}

export default function SpotifryBrowser({
  losslessConnected = false,
  onLoadDeck,
  onAddToQueue,
  onSelectTrack,
  onOpenLastWave,
  onOpenSquare,
  onOpenClassic,
  onOpenKeyboard,
  isExpanded,
  onToggleExpand,
}) {
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'jiosaavn' | 'yt'
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [prefetchedCount, setPrefetchedCount] = useState(0);

  const handleSearch = async (qOverride) => {
    const targetQ = (qOverride ?? query).trim();
    if (!targetQ) return;
    setLoading(true);
    setError(null);
    setPrefetchedCount(0);
    try {
      const items = await searchSpotifry(targetQ, sourceFilter);
      setResults(items);

      // Background pre-fetch top 3 YT Music IDs for sub-second deck loading
      const ytIds = items
        .filter((t) => t.source === 'lastwave' && t.id && !String(t.id).startsWith('js:'))
        .slice(0, 3)
        .map((t) => t.id);
      if (ytIds.length > 0) {
        setPrefetchedCount(ytIds.length);
        prefetchSpotifryIds(ytIds);
      }
    } catch (err) {
      setError(err?.message || 'Spotifry multi-source search failed.');
    } finally {
      setLoading(false);
    }
  };

  const buildPayload = (track) => ({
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
    stream_url: track.stream_url || '',
    quality: track.quality || (track.source === 'jiosaavn' ? '320K' : 'OPUS'),
    source: track.source || 'lastwave',
  });

  const handleDragStart = (e, track) => {
    const payload = JSON.stringify(buildPayload(track));
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.setData('application/x-vdj-track', payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <section className="flex-1 min-h-0 flex flex-col bg-[#0A0E0C] border-t border-emerald-900/40 text-white overflow-hidden">
      {/* Single-Row Spotifry Header Bar (46px) */}
      <div className="h-[46px] shrink-0 px-3 bg-[#0F1412] border-b border-white/10 flex items-center gap-2 overflow-hidden">
        {/* Brand */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="w-[24px] h-[24px] rounded-full bg-emerald-500 flex items-center justify-center shadow-[0_0_10px_rgba(34,197,94,0.5)]">
            <Zap className="w-3.5 h-3.5 fill-black text-black" />
          </div>
          <span className="text-[12.5px] font-black tracking-tight text-white hidden sm:inline">
            Spoti<span className="text-emerald-400">fry</span>
          </span>
        </div>

        {/* Source Priority Bar */}
        <div className="flex items-center gap-1 p-[2px] rounded-full bg-black/50 border border-white/15 shrink-0">
          {[
            { id: 'all', label: 'All' },
            { id: 'jiosaavn', label: '320K JioSaavn' },
            { id: 'yt', label: 'YouTube Music' },
          ].map((src) => {
            const active = sourceFilter === src.id;
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => setSourceFilter(src.id)}
                className="h-[22px] px-2 rounded-full text-[9px] font-bold cursor-pointer whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: active ? '#22C55E' : 'transparent',
                  color: active ? '#000000' : '#D1D5DB',
                }}
              >
                {src.label}
              </button>
            );
          })}
        </div>

        {/* Lossless Add-ons badge */}
        <span
          className="hidden xl:inline-flex items-center gap-1 px-2 h-[22px] rounded-full text-[8.5px] font-bold uppercase tracking-wider border shrink-0"
          style={{
            backgroundColor: losslessConnected ? 'rgba(139,92,246,0.2)' : 'rgba(255,255,255,0.04)',
            borderColor: losslessConnected ? 'rgba(167,139,250,0.6)' : 'rgba(255,255,255,0.12)',
            color: losslessConnected ? '#DDD6FE' : '#9CA3AF',
          }}
        >
          <Sparkles className="w-2.5 h-2.5" />
          <span>{losslessConnected ? 'Lossless Ready' : 'Lossless Add-on'}</span>
        </span>

        {/* Search Input */}
        <div className="flex-1 max-w-[340px] min-w-[140px] relative">
          <Search className="w-3.5 h-3.5 text-white/50 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Search 320K JioSaavn + YT Music..."
            className="w-full h-[28px] pl-8 pr-14 rounded-full bg-black/60 border border-white/15 text-[11px] text-white placeholder:text-white/40 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="button"
            onClick={() => handleSearch()}
            disabled={loading}
            className="absolute right-1 top-1/2 -translate-y-1/2 h-[20px] px-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black text-[9.5px] font-extrabold cursor-pointer disabled:opacity-50"
          >
            {loading ? '...' : 'Go'}
          </button>
        </div>

        {/* Right Switchers */}
        <div className="flex items-center gap-1 ml-auto shrink-0">
          <button
            type="button"
            onClick={onToggleExpand}
            className="h-[25px] px-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[9.5px] flex items-center gap-1 cursor-pointer"
          >
            {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onOpenKeyboard}
            className="h-[25px] px-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-cyan-200 cursor-pointer"
          >
            <Keyboard className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onOpenSquare}
            className="h-[25px] px-2 rounded-full bg-white/[0.08] hover:bg-white/[0.18] border border-white/25 text-[9.5px] font-bold text-white cursor-pointer hidden md:inline-flex items-center"
          >
            Square
          </button>
          <button
            type="button"
            onClick={onOpenLastWave}
            className="h-[25px] px-2 rounded-full bg-[#E53935]/90 hover:bg-[#E53935] text-white text-[9.5px] font-bold hidden sm:inline-flex items-center gap-1 cursor-pointer"
          >
            <Play className="w-2.5 h-2.5 fill-white" />
            <span>LastWave</span>
          </button>
          <button
            type="button"
            onClick={onOpenClassic}
            className="h-[25px] px-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[9.5px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <LayoutList className="w-3 h-3" />
            <span className="hidden lg:inline">Classic</span>
          </button>
        </div>
      </div>

      {/* Scrollable Results Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 pb-5">
        {prefetchedCount > 0 && !loading && (
          <div className="mb-2 flex items-center gap-1.5 text-[10px] text-emerald-300/90 font-medium">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            <span>Pre-fetching top {prefetchedCount} YouTube Music hits into cache for instant deck loading</span>
          </div>
        )}

        {error && (
          <div className="mb-2 p-2 rounded-lg bg-red-950/60 border border-red-500/40 text-red-200 text-[11px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <SkeletonCards count={12} />
        ) : results.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center gap-2 text-white/55 text-xs text-center px-4">
            <Music2 className="w-8 h-8 opacity-40" />
            <span>
              Search any song to combine <strong>320 kbps JioSaavn</strong> and{' '}
              <strong>YouTube Music OPUS</strong> with automatic top-3 cache pre-fetch.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5">
            {results.map((track, idx) => (
              <article
                key={`${track.id}-${idx}`}
                draggable={true}
                onDragStart={(e) => handleDragStart(e, track)}
                onClick={() => onSelectTrack?.(track)}
                className="group rounded-xl bg-[#141A17] hover:bg-[#1C2420] border border-white/10 hover:border-emerald-400/50 p-2 flex items-center gap-2.5 cursor-grab active:cursor-grabbing transition-all min-w-0"
              >
                <div className="w-[52px] h-[52px] rounded-lg overflow-hidden bg-black/70 shrink-0">
                  {track.thumbnail ? (
                    <img
                      src={track.thumbnail}
                      alt=""
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                      draggable={false}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Music2 className="w-5 h-5 text-white/35" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                  <div className="text-[11.5px] font-bold text-white truncate leading-tight">
                    {track.title}
                  </div>
                  <div className="text-[10px] text-white/60 truncate leading-tight">
                    {track.artist}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <QualityBadge quality={track.quality} />
                    <span className="text-[9px] font-mono text-white/45">
                      {track.duration || formatTimeShort(track.duration_seconds)}
                    </span>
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
                      className="w-[23px] h-[20px] rounded bg-[#00A8E828] hover:bg-[#00A8E8] border border-[#00A8E8] text-[#7DD3FC] hover:text-black font-black text-[9.5px] cursor-pointer"
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onLoadDeck('B', buildPayload(track));
                      }}
                      className="w-[23px] h-[20px] rounded bg-[#E5393528] hover:bg-[#E53935] border border-[#E53935] text-[#FCA5A5] hover:text-white font-black text-[9.5px] cursor-pointer"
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
                    className="w-full h-[17px] rounded bg-white/[0.08] hover:bg-emerald-500/30 border border-white/15 text-white/80 text-[8.5px] font-bold flex items-center justify-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>Q</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
