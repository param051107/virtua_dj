import {
  Search,
  Play,
  Loader2,
  AlertCircle,
  LayoutList,
  Flame,
  Music2,
  Sparkles,
  Maximize2,
  Minimize2,
  Plus,
  Zap,
  Keyboard,
} from 'lucide-react';
import { formatTimeShort } from '../utils/format';
import SkeletonCards from './SkeletonCards';

const GENRE_PILLS = [
  { label: 'Top Hits', query: 'top hits' },
  { label: 'Trending', query: 'trending songs' },
  { label: 'EDM', query: 'edm club remix' },
  { label: 'Hip-Hop', query: 'hip hop hits' },
  { label: 'Bollywood', query: 'bollywood party hits' },
  { label: 'Tollywood', query: 'tollywood mass songs' },
];

export default function LastWaveBrowser({
  tracks,
  searchQuery,
  onSearchQueryChange,
  onSubmitSearch,
  onLoadTrending,
  isSearching,
  searchError,
  listLabel,
  onLoadDeck,
  onAddToQueue,
  queueCount,
  automixEnabled,
  onToggleAutomix,
  onSelectTrack,
  onCloseVisualMode,
  onOpenSquareUI,
  onOpenSpotifryUI,
  onOpenKeyboard,
  isExpanded,
  onToggleExpand,
  lastWaveConnected,
}) {
  const buildDragPayload = (track) => ({
    id: track.id,
    title: track.title,
    artist: track.artist || 'Unknown Artist',
    thumbnail: track.thumbnail || '',
    duration:
      track.duration && track.duration !== '--:--'
        ? track.duration
        : formatTimeShort(track.duration_seconds),
    duration_seconds: track.duration_seconds ?? null,
    album: track.album || '',
    source: 'lastwave',
  });

  const handleDragStart = (e, track) => {
    const payload = JSON.stringify(buildDragPayload(track));
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.setData('application/x-vdj-track', payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onSubmitSearch(searchQuery || 'trending');
    }
  };

  return (
    <section className="flex-1 min-h-0 flex flex-col bg-[#0E0E0E] text-white overflow-hidden">
      {/* SINGLE COMPACT 44px TOP BAR: Logo | Search | Genre Pills | Controls */}
      <div className="h-[44px] shrink-0 px-3 bg-[#121212] border-b border-[#232323] flex items-center gap-2.5 overflow-hidden">
        {/* LastWave Brand Mark */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="w-[24px] h-[24px] rounded-full bg-[#E53935] flex items-center justify-center shadow-[0_0_8px_rgba(229,57,53,0.45)]">
            <Play className="w-3 h-3 fill-white text-white ml-[1px]" />
          </div>
          <span className="text-[12.5px] font-black tracking-tight text-white hidden sm:inline">
            Last<span className="text-[#E53935]">Wave</span>
          </span>
          {lastWaveConnected && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_5px_#34d399]"
              title="LastWave Connected"
            />
          )}
        </div>

        {/* Compact Search Input + Button */}
        <div className="relative w-[195px] sm:w-[235px] md:w-[260px] shrink-0">
          <Search className="w-3 h-3 text-[#7E7E7E] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search LastWave..."
            className="w-full h-[28px] pl-7 pr-14 rounded-full bg-[#1C1C1C] border border-[#2F2F2F] text-[11px] text-white placeholder:text-[#6E6E6E] focus:outline-none focus:border-[#E53935] transition-colors"
          />
          <button
            type="button"
            onClick={() => onSubmitSearch(searchQuery || 'top hits')}
            disabled={isSearching}
            className="absolute right-1 top-1/2 -translate-y-1/2 h-[20px] px-2.5 rounded-full bg-[#E53935] hover:bg-[#F44336] text-white text-[9.5px] font-bold cursor-pointer disabled:opacity-50"
          >
            {isSearching ? '...' : 'Go'}
          </button>
        </div>

        {/* Scrollable Genre Pills (single line) */}
        <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {GENRE_PILLS.map((genre) => {
            const isActive =
              listLabel && listLabel.toLowerCase().includes(genre.query.toLowerCase());
            return (
              <button
                key={genre.label}
                type="button"
                onClick={() => {
                  onSearchQueryChange(genre.query);
                  onSubmitSearch(genre.query);
                }}
                className="h-[24px] px-2.5 rounded-full border text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor: isActive ? '#E53935' : '#181818',
                  borderColor: isActive ? '#E53935' : '#2C2C2C',
                  color: isActive ? '#FFFFFF' : '#C8C8C8',
                }}
              >
                {genre.label}
              </button>
            );
          })}
        </div>

        {/* Right Actions: Automix pill, Trending refresh, Expand/Collapse, Classic View */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleAutomix}
            className="h-[26px] px-2.5 rounded-full border text-[9.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
            style={{
              backgroundColor: automixEnabled ? '#134E4A' : '#1C1C1C',
              borderColor: automixEnabled ? '#2DD4BF' : '#333333',
              color: automixEnabled ? '#5EEAD4' : '#CCCCCC',
            }}
            title={`Toggle Automix (${queueCount || 0} queued in Sideview)`}
          >
            <Zap className="w-3 h-3 fill-current" />
            <span className="hidden lg:inline">Automix</span>
            <span className="font-mono text-[9px] opacity-85">({queueCount || 0})</span>
          </button>

          <button
            type="button"
            onClick={onLoadTrending}
            disabled={isSearching}
            className="h-[26px] w-[26px] rounded-full bg-[#1C1C1C] hover:bg-[#2A2A2A] border border-[#2F2F2F] flex items-center justify-center text-[#E53935] cursor-pointer disabled:opacity-50"
            title="Refresh Trending / Quick Picks"
            aria-label="Refresh Trending"
          >
            <Flame className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleExpand}
            className="h-[26px] px-2.5 rounded-full bg-[#1C1C1C] hover:bg-[#2A2A2A] border border-[#333333] text-[10px] font-semibold text-[#E2E2E2] flex items-center gap-1 cursor-pointer transition-colors"
            title={isExpanded ? 'Collapse browser and show full decks' : 'Expand browser for comfortable browsing'}
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-3 h-3 text-[#E53935]" />
                <span className="hidden md:inline">Collapse</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3 h-3 text-[#00A8E8]" />
                <span className="hidden md:inline">Expand</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSquareUI}
            className="h-[26px] px-2.5 rounded-full bg-white/[0.1] hover:bg-white/[0.2] border border-white/25 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer transition-colors"
            title="Switch to Square Liquid Glass UI"
          >
            <span>Square</span>
          </button>

          <button
            type="button"
            onClick={onOpenSpotifryUI}
            className="h-[26px] px-2.5 rounded-full bg-emerald-950/70 hover:bg-emerald-500 border border-emerald-500/60 text-[10px] font-bold text-emerald-300 hover:text-black flex items-center gap-1 cursor-pointer transition-colors"
            title="Switch to Spotifry 320K JioSaavn UI"
          >
            <span>Spotifry</span>
          </button>

          <button
            type="button"
            onClick={onOpenKeyboard}
            className="h-[26px] px-2.5 rounded-full bg-[#1C1C1C] hover:bg-[#2A2A2A] border border-[#333333] text-[10px] font-semibold text-[#7DD3FC] flex items-center gap-1 cursor-pointer transition-colors"
            title="Open interactive on-screen DJ Keyboard"
          >
            <Keyboard className="w-3 h-3" />
            <span className="hidden lg:inline">Keyboard</span>
          </button>

          <button
            type="button"
            onClick={onCloseVisualMode}
            className="h-[26px] px-2.5 rounded-full bg-[#1C1C1C] hover:bg-[#2A2A2A] border border-[#333333] text-[10px] font-semibold text-[#D6D6D6] flex items-center gap-1 cursor-pointer transition-colors"
            title="Switch back to Classic VirtualDJ Table View"
          >
            <LayoutList className="w-3 h-3 text-[#1A9AD6]" />
            <span className="hidden sm:inline">Classic View</span>
          </button>
        </div>
      </div>

      {/* VERTICALLY SCROLLABLE MULTI-COLUMN SONG GRID */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 pb-5">
        {searchError && (
          <div className="mb-2.5 p-2 rounded-lg bg-[#2A1414] border border-[#6E2626] text-[#FFB4B4] text-[11px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#E53935] shrink-0" />
            <span>{searchError}</span>
          </div>
        )}

        {isSearching ? (
          <SkeletonCards count={12} />
        ) : tracks.length === 0 ? (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center gap-2.5 text-[#777777] text-xs">
            <Music2 className="w-8 h-8 opacity-35" />
            <span>No tracks loaded yet. Pick a genre above or load Featured picks.</span>
            <button
              type="button"
              onClick={onLoadTrending}
              className="h-[28px] px-4 rounded-full bg-[#E53935] hover:bg-[#F44336] text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Load Quick Picks</span>
            </button>
          </div>
        ) : (
          <>
            {/* Compact section meta row */}
            <div className="flex items-center justify-between mb-2 px-0.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold tracking-wide text-[#E5E5E5]">
                  {listLabel || 'Featured / Quick Picks'}
                </span>
                <span className="text-[10px] font-mono text-[#777777]">
                  {tracks.length} tracks
                </span>
              </div>
              <span className="text-[9.5px] text-[#6E6E6E] hidden sm:inline">
                Drag any card onto Deck A or Deck B
              </span>
            </div>

            {/* Responsive Multi-Column Grid of Compact Landscape Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5">
              {tracks.map((track, idx) => {
                const durationText =
                  track.duration && track.duration !== '--:--'
                    ? track.duration
                    : formatTimeShort(track.duration_seconds);

                return (
                  <article
                    key={`${track.id}-${idx}`}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, track)}
                    onClick={() => onSelectTrack?.(track)}
                    className="group rounded-lg bg-[#181818] hover:bg-[#222222] border border-[#242424] hover:border-[#3A3A3A] p-2 flex items-center gap-2.5 cursor-grab active:cursor-grabbing transition-all duration-150 shadow-[0_2px_8px_rgba(0,0,0,0.4)] min-w-0"
                    title={`Drag "${track.title}" onto Deck A or Deck B`}
                  >
                    {/* 56px Square Thumbnail */}
                    <div className="relative w-[54px] h-[54px] rounded-md overflow-hidden bg-[#0E0E0E] shrink-0">
                      {track.thumbnail ? (
                        <img
                          src={track.thumbnail}
                          alt={track.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          loading="lazy"
                          draggable={false}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#202020]">
                          <Music2 className="w-5 h-5 text-[#555555]" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="w-[22px] h-[22px] rounded-full bg-[#E53935] flex items-center justify-center shadow">
                          <Play className="w-2.5 h-2.5 fill-white text-white ml-[1px]" />
                        </span>
                      </div>
                    </div>

                    {/* Title, Artist, Duration */}
                    <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
                      <h3 className="text-[11.5px] font-bold text-white truncate leading-tight">
                        {track.title}
                      </h3>
                      <p className="text-[10px] text-[#A2A2A2] truncate leading-tight">
                        {track.artist || 'Unknown Artist'}
                      </p>
                      <span className="text-[9.5px] font-mono text-[#737373] leading-tight mt-0.5">
                        {durationText}
                      </span>
                    </div>

                    {/* Always-visible Crisp A / B / +Q Quick-Load Buttons */}
                    <div className="flex flex-col gap-0.5 shrink-0">
                      <div className="flex gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onLoadDeck('A', buildDragPayload(track));
                          }}
                          className="w-[24px] h-[21px] rounded bg-[#00A8E822] hover:bg-[#00A8E8] border border-[#00A8E8] text-[#00A8E8] hover:text-[#0A0A0A] font-black text-[9.5px] cursor-pointer transition-colors"
                          title="Load onto Deck A"
                        >
                          A
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onLoadDeck('B', buildDragPayload(track));
                          }}
                          className="w-[24px] h-[21px] rounded bg-[#E5393522] hover:bg-[#E53935] border border-[#E53935] text-[#E53935] hover:text-white font-black text-[9.5px] cursor-pointer transition-colors"
                          title="Load onto Deck B"
                        >
                          B
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddToQueue?.(buildDragPayload(track));
                        }}
                        className="w-full h-[18px] rounded bg-[#232323] hover:bg-[#134E4A] border border-[#353535] hover:border-[#2DD4BF] text-[#CCCCCC] hover:text-[#5EEAD4] font-bold text-[8.5px] flex items-center justify-center gap-0.5 cursor-pointer transition-colors"
                        title="Add to Sideview Automix queue"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>Q</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
