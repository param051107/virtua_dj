import { useRef, useState } from 'react';
import {
  HardDrive,
  Globe,
  RefreshCw,
  History,
  Search,
  Music,
  Loader2,
  ListMusic,
  Trash2,
  Plus,
  AlertCircle,
  TrendingUp,
  FolderOpen,
  Lightbulb,
  Star,
  Play,
  Headphones,
  Shuffle,
  Mic,
  LayoutGrid,
  SlidersHorizontal,
  FolderPlus,
  ArrowUp,
  ArrowDown,
  Zap,
  Keyboard,
} from 'lucide-react';
import { formatTimeShort } from '../utils/format';

function TreeToggle({ expanded, onClick, label }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="w-[12px] h-[12px] rounded-[1px] bg-[#141516] border border-[#565A5E] hover:border-[#1A9AD6] text-[#C8CCD0] flex items-center justify-center text-[9px] leading-none font-mono shrink-0 cursor-pointer select-none"
      title={`${expanded ? 'Collapse' : 'Expand'} ${label}`}
      aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`}
    >
      {expanded ? '−' : '+'}
    </button>
  );
}

function VerticalGripDivider({ label }) {
  return (
    <div className="w-[13px] shrink-0 bg-[#3B3D3F] border-x border-[#222426] flex items-center justify-center">
      <span className="vdj-grip-label">{label}</span>
    </div>
  );
}

export default function BrowserSection({
  activeSource,
  onSelectSource,
  onPickLocalFiles,
  searchQuery,
  onSearchQueryChange,
  onSubmitSearch,
  onLoadTrending,
  tracks,
  isSearching,
  searchError,
  listLabel,
  selectedTrack,
  onSelectTrack,
  onLoadDeck,
  sideviewTracks,
  onAddToSideview,
  onRemoveFromSideview,
  onReorderSideview,
  automixEnabled,
  onToggleAutomix,
  automixStatus,
  onRefreshSync,
  lastWaveFolder,
  lastWaveConnected,
  onOpenSettings,
  onOpenLastWaveUI,
  onOpenSquareUI,
  onOpenSpotifryUI,
  onOpenKeyboard,
}) {
  const fileInputRef = useRef(null);
  const [folderFilter, setFolderFilter] = useState('');
  const [expanded, setExpanded] = useState({
    local: false,
    online: true,
    lists: false,
  });

  const toggleGroup = (key) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredTracks = (() => {
    if (activeSource === 'lastwave-online') return tracks;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.artist || '').toLowerCase().includes(q) ||
        (t.album || '').toLowerCase().includes(q)
    );
  })();

  const handleDragStart = (e, track) => {
    const payload = JSON.stringify({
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
      path: track.path,
      isBrowserLocal: track.isBrowserLocal,
      source:
        track.source === 'LastWave Online' || !track.source
          ? 'lastwave'
          : track.source,
    });
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.setData('application/x-vdj-track', payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && activeSource === 'lastwave-online') {
      e.preventDefault();
      onSubmitSearch(searchQuery);
    }
  };

  const ff = folderFilter.trim().toLowerCase();
  const showNode = (name) => !ff || name.toLowerCase().includes(ff);

  return (
    <section className="flex-1 min-h-0 flex bg-[#2B2D2F] border-t border-[#1E2022] overflow-hidden">
      {/* Hidden local file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.flac,.m4a,.ogg,.opus,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) onPickLocalFiles(files);
          e.target.value = '';
        }}
      />

      {/* Far-left narrow VirtualDJ icon rail */}
      <div className="w-[28px] shrink-0 bg-[#353739] border-r border-[#222426] flex flex-col items-center justify-between py-2 text-[#8C9095]">
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectSource('lastwave-online')}
            className="hover:text-white cursor-pointer"
            title="Search LastWave Online"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onLoadTrending}
            className="hover:text-white cursor-pointer"
            title="Trending / Quick Picks"
          >
            <Lightbulb className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="hover:text-white cursor-pointer"
            title="Add Local Files"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <span className="text-[10px] font-semibold text-[#8C9095] select-none">A+</span>
      </div>

      {/* COLUMN 1: FOLDERS TREE */}
      <aside className="w-[235px] xl:w-[270px] shrink-0 bg-[#121415] flex flex-col overflow-hidden">
        {/* Top dark search box */}
        <div className="h-[30px] px-1.5 bg-[#333537] border-b border-[#222426] flex items-center gap-1.5 shrink-0">
          <div className="relative flex-1">
            <input
              type="text"
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              placeholder=""
              aria-label="Filter folders"
              className="w-full h-[20px] px-2 rounded-[1px] bg-[#121314] border border-[#242628] text-[10.5px] text-[#E6E9EC] focus:outline-none focus:border-[#1A9AD6]"
            />
          </div>
          {lastWaveConnected && (
            <span
              className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_5px_#34d399] shrink-0"
              title="LastWave Connected"
            />
          )}
        </div>

        {/* Tree body */}
        <nav className="flex-1 overflow-y-auto px-1.5 py-1.5 flex flex-col gap-[2px] text-[11px] bg-[#111314]">
          {/* Local Music */}
          {showNode('local music') && (
            <div>
              <div
                onClick={() => toggleGroup('local')}
                className={`w-full px-1 py-[3px] flex items-center gap-1.5 cursor-pointer rounded-[1px] ${
                  activeSource === 'local' ? 'bg-[#1F2428] text-white' : 'text-[#C8CCD0] hover:bg-[#1C1E20]'
                }`}
              >
                <TreeToggle
                  expanded={expanded.local}
                  onClick={() => toggleGroup('local')}
                  label="Local Music"
                />
                <HardDrive className="w-3.5 h-3.5 text-[#C0C4C8] shrink-0" />
                <span className="truncate font-medium">Local Music</span>
              </div>

              {expanded.local && (
                <div className="ml-[11px] pl-2.5 border-l border-[#36393D] flex flex-col gap-[2px] my-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSource('local');
                      fileInputRef.current?.click();
                    }}
                    className="w-full px-1.5 py-[3px] flex items-center gap-1.5 text-left cursor-pointer text-[10.5px] text-[#B8BCC0] hover:bg-[#1C1E20] rounded-[1px]"
                  >
                    <FolderOpen className="w-3 h-3 text-[#1A9AD6] shrink-0" />
                    <span className="truncate">Browse Local Files...</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectSource('local')}
                    className={`w-full px-1.5 py-[3px] flex items-center gap-1.5 text-left cursor-pointer text-[10.5px] rounded-[1px] ${
                      activeSource === 'local'
                        ? 'bg-[#1A9AD633] text-white'
                        : 'text-[#B8BCC0] hover:bg-[#1C1E20]'
                    }`}
                  >
                    <Music className="w-3 h-3 text-[#7DD3FC] shrink-0" />
                    <span className="truncate">Loaded Files</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Online Music */}
          <div>
            <div
              onClick={() => toggleGroup('online')}
              className="w-full px-1 py-[3px] flex items-center gap-1.5 cursor-pointer text-[#C8CCD0] hover:bg-[#1C1E20] rounded-[1px]"
            >
              <TreeToggle
                expanded={expanded.online}
                onClick={() => toggleGroup('online')}
                label="Online Music"
              />
              <Globe className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
              <span className="truncate font-medium">Online Music</span>
            </div>

            {expanded.online && (
              <div className="ml-[11px] pl-2.5 border-l border-[#36393D] flex flex-col gap-[2px] my-0.5">
                {showNode('lastwave online') && (
                  <button
                    type="button"
                    onClick={() => onSelectSource('lastwave-online')}
                    className={`w-full px-1.5 py-[3px] flex items-center gap-1.5 text-left cursor-pointer text-[10.5px] rounded-[1px] ${
                      activeSource === 'lastwave-online'
                        ? 'bg-[#1A9AD636] text-white'
                        : 'text-[#C2C6CA] hover:bg-[#1C1E20]'
                    }`}
                  >
                    <Globe className="w-3 h-3 text-[#1A9AD6] shrink-0" />
                    <span className="truncate">LastWave Online</span>
                  </button>
                )}

                {showNode('lastwave sync') && (
                  <button
                    type="button"
                    onClick={() => onSelectSource('lastwave-sync')}
                    className={`w-full px-1.5 py-[3px] flex items-center justify-between gap-1 text-left cursor-pointer text-[10.5px] rounded-[1px] ${
                      activeSource === 'lastwave-sync'
                        ? 'bg-[#CC363636] text-white'
                        : 'text-[#C2C6CA] hover:bg-[#1C1E20]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <RefreshCw className="w-3 h-3 text-[#CC3636] shrink-0" />
                      <span className="truncate">LastWave Sync</span>
                    </span>
                    {lastWaveFolder && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                        title="Sync folder configured"
                      />
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* My Lists */}
          {showNode('my lists') && (
            <div>
              <div
                onClick={() => toggleGroup('lists')}
                className="w-full px-1 py-[3px] flex items-center gap-1.5 cursor-pointer text-[#C8CCD0] hover:bg-[#1C1E20] rounded-[1px]"
              >
                <TreeToggle
                  expanded={expanded.lists}
                  onClick={() => toggleGroup('lists')}
                  label="My Lists"
                />
                <ListMusic className="w-3.5 h-3.5 text-[#E57373] shrink-0" />
                <span className="truncate font-medium">My Lists</span>
              </div>

              {expanded.lists && (
                <div className="ml-[11px] pl-2.5 border-l border-[#36393D] flex flex-col gap-[2px] my-0.5">
                  <button
                    type="button"
                    onClick={() => onSelectSource('recent')}
                    className={`w-full px-1.5 py-[3px] flex items-center gap-1.5 text-left cursor-pointer text-[10.5px] rounded-[1px] ${
                      activeSource === 'recent'
                        ? 'bg-[#1A9AD636] text-white'
                        : 'text-[#C2C6CA] hover:bg-[#1C1E20]'
                    }`}
                  >
                    <History className="w-3 h-3 text-[#A78BFA] shrink-0" />
                    <span className="truncate">Recent Tracks</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </nav>
      </aside>

      <VerticalGripDivider label="folders" />

      {/* COLUMN 2: CENTER TRACK LIST */}
      <main className="flex-1 min-w-0 bg-[#121415] flex flex-col overflow-hidden">
        {/* Top search bar */}
        <div className="h-[30px] px-2 bg-[#333537] border-b border-[#222426] flex items-center gap-2 shrink-0">
          <Search className="w-3.5 h-3.5 text-[#9AA0A6] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder={
              activeSource === 'lastwave-online'
                ? 'Search LastWave Online (press Enter)...'
                : 'Filter tracks...'
            }
            className="flex-1 max-w-[340px] h-[20px] px-2 rounded-[1px] bg-[#121314] border border-[#242628] text-[10.5px] text-[#E6E9EC] placeholder:text-[#686C70] focus:outline-none focus:border-[#1A9AD6]"
          />

          <span className="text-[9.5px] text-[#A2A6AA] font-mono whitespace-nowrap">
            • {filteredTracks.length} {filteredTracks.length === 1 ? 'file' : 'files'}
          </span>

          <div className="ml-auto flex items-center gap-1.5">
            {activeSource === 'lastwave-online' && (
              <>
                <button
                  type="button"
                  onClick={() => onSubmitSearch(searchQuery)}
                  disabled={isSearching || !searchQuery.trim()}
                  className="vdj-btn-flat h-[20px] px-2 rounded-[2px] text-[9.5px] font-semibold text-[#1A9AD6] cursor-pointer disabled:opacity-45"
                >
                  Go
                </button>
                <button
                  type="button"
                  onClick={onLoadTrending}
                  disabled={isSearching}
                  className="vdj-btn-flat h-[20px] px-2 rounded-[2px] text-[9.5px] font-medium text-[#D6D9DC] cursor-pointer flex items-center gap-1 disabled:opacity-45"
                  title="Reload Trending / Quick Picks"
                >
                  <TrendingUp className="w-3 h-3 text-[#1A9AD6]" />
                  <span className="hidden xl:inline">Trending</span>
                </button>
              </>
            )}

            {activeSource === 'lastwave-sync' && (
              <button
                type="button"
                onClick={lastWaveFolder ? onRefreshSync : onOpenSettings}
                className="vdj-btn-flat h-[20px] px-2 rounded-[2px] text-[9.5px] font-medium text-[#E57373] cursor-pointer flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${isSearching ? 'animate-spin' : ''}`} />
                <span>{lastWaveFolder ? 'Rescan' : 'Set Folder'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenLastWaveUI}
              className="h-[21px] px-2 rounded-[2px] bg-[#E53935] hover:bg-[#F44336] text-white text-[9.5px] font-bold tracking-wide flex items-center gap-1 cursor-pointer shadow-[0_0_8px_rgba(229,57,53,0.4)] transition-colors shrink-0"
              title="Open visual LastWave Desktop browser with drag-and-drop song cards"
            >
              <Play className="w-2.5 h-2.5 fill-white" />
              <span>LastWave UI</span>
            </button>

            <button
              type="button"
              onClick={onOpenSquareUI}
              className="h-[21px] px-2 rounded-[2px] bg-[#0B0C0E] hover:bg-[#1F2226] border border-white/30 text-white text-[9.5px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              title="Open Square Liquid Glass UI (YouTube Music + Spotify Import)"
            >
              <span>Square</span>
            </button>

            <button
              type="button"
              onClick={onOpenSpotifryUI}
              className="h-[21px] px-2 rounded-[2px] bg-[#10281B] hover:bg-[#22C55E] border border-emerald-500/70 text-emerald-300 hover:text-black text-[9.5px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
              title="Open Spotifry 320K JioSaavn + Pre-Fetch UI"
            >
              <span>Spotifry</span>
            </button>

            <button
              type="button"
              onClick={onOpenKeyboard}
              className="vdj-btn-flat h-[21px] px-2 rounded-[2px] text-[9.5px] font-bold text-[#7DD3FC] flex items-center gap-1 cursor-pointer shrink-0"
              title="Open interactive on-screen DJ Keyboard"
            >
              <Keyboard className="w-3 h-3" />
              <span className="hidden md:inline">Keyboard</span>
            </button>

            <SlidersHorizontal className="w-3.5 h-3.5 text-[#8A8E93] ml-0.5 shrink-0" />
          </div>
        </div>

        {/* Table area */}
        <div className="flex-1 overflow-y-auto bg-[#111314] relative">
          {listLabel && activeSource === 'lastwave-online' && !searchError && filteredTracks.length > 0 && (
            <div className="px-2.5 py-1 bg-[#181A1C] border-b border-[#222426] text-[9px] uppercase tracking-wider text-[#8C9095] flex items-center justify-between">
              <span>{listLabel}</span>
              {lastWaveConnected && (
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Connected
                </span>
              )}
            </div>
          )}

          {searchError && (
            <div className="m-2 p-2 rounded-[2px] bg-[#2A1919] border border-[#6E2D2D] text-[#F1B4B4] text-[10.5px] flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-[#E57373] shrink-0" />
              <span>{searchError}</span>
            </div>
          )}

          {isSearching ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-[#8C9095] text-xs">
              <Loader2 className="w-5 h-5 animate-spin text-[#1A9AD6]" />
              <span>
                {activeSource === 'lastwave-online'
                  ? 'Loading LastWave Online tracks...'
                  : 'Scanning LastWave Downloads folder...'}
              </span>
            </div>
          ) : filteredTracks.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-[#6F7377] text-[11px] px-4 text-center">
              <Music className="w-7 h-7 opacity-35" />
              {activeSource === 'lastwave-online' ? (
                <>
                  <span>Search LastWave Online above or load Trending / Quick Picks.</span>
                  <button
                    type="button"
                    onClick={onLoadTrending}
                    className="vdj-btn-flat mt-1 h-[24px] px-3 rounded-[2px] text-[10px] font-semibold text-[#1A9AD6] cursor-pointer flex items-center gap-1"
                  >
                    <TrendingUp className="w-3 h-3" />
                    <span>Load Trending</span>
                  </button>
                </>
              ) : activeSource === 'lastwave-sync' ? (
                <span>
                  {lastWaveFolder
                    ? `No audio files found in "${lastWaveFolder}".`
                    : 'Click "Set Folder" or open Settings to connect your LastWave Downloads folder.'}
                </span>
              ) : activeSource === 'local' ? (
                <span>Expand Local Music → Browse Local Files to add MP3/WAV/FLAC tracks.</span>
              ) : (
                <span>Tracks you load to Deck A or Deck B appear here.</span>
              )}
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-[11px]">
              <thead className="sticky top-0 z-10 bg-[#232527] text-[#9A9EA3] uppercase text-[8.5px] tracking-wider border-b border-[#1A1C1E]">
                <tr>
                  <th className="py-1 pl-2 pr-1 w-[34px]"></th>
                  <th className="py-1 px-2">Title</th>
                  <th className="py-1 px-2 hidden sm:table-cell">Artist</th>
                  <th className="py-1 px-2 w-[56px] text-right">Length</th>
                  <th className="py-1 px-2 w-[144px] text-right">Load</th>
                </tr>
              </thead>
              <tbody>
                {filteredTracks.map((track, idx) => {
                  const isSelected = selectedTrack?.id === track.id;
                  return (
                    <tr
                      key={`${track.id}-${idx}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, track)}
                      onClick={() => onSelectTrack(track)}
                      onDoubleClick={() => onLoadDeck('A', track)}
                      className={`border-b border-[#1B1D1F] cursor-grab active:cursor-grabbing transition-colors ${
                        isSelected
                          ? 'bg-[#1A9AD62E] text-white'
                          : idx % 2 === 0
                          ? 'bg-[#121415] hover:bg-[#1E2124]'
                          : 'bg-[#16181A] hover:bg-[#202326]'
                      }`}
                    >
                      <td className="py-[3px] pl-2 pr-1">
                        {track.thumbnail ? (
                          <img
                            src={track.thumbnail}
                            alt=""
                            className="w-[24px] h-[24px] rounded-[1px] object-cover border border-[#2A2D30]"
                            loading="lazy"
                            draggable={false}
                          />
                        ) : (
                          <div className="w-[24px] h-[24px] rounded-[1px] bg-[#202224] border border-[#2A2D30] flex items-center justify-center">
                            <Music className="w-3 h-3 text-[#666A6F]" />
                          </div>
                        )}
                      </td>
                      <td className="py-[3px] px-2 font-medium text-[#E8EBEE] truncate max-w-[230px]">
                        {track.title}
                      </td>
                      <td className="py-[3px] px-2 text-[#9DA1A6] truncate max-w-[160px] hidden sm:table-cell">
                        {track.artist || 'Unknown Artist'}
                      </td>
                      <td className="py-[3px] px-2 text-right font-mono text-[#969AA0] text-[10px]">
                        {track.duration && track.duration !== '--:--'
                          ? track.duration
                          : formatTimeShort(track.duration_seconds)}
                      </td>
                      <td className="py-[3px] px-2">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLoadDeck('A', track);
                            }}
                            className="h-[19px] px-1.5 rounded-[2px] bg-[#1A9AD624] hover:bg-[#1A9AD6] border border-[#1A9AD6] text-[#1A9AD6] hover:text-white font-semibold text-[9px] cursor-pointer transition-colors"
                          >
                            Load A
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onLoadDeck('B', track);
                            }}
                            className="h-[19px] px-1.5 rounded-[2px] bg-[#CC363624] hover:bg-[#CC3636] border border-[#CC3636] text-[#E06C6C] hover:text-white font-semibold text-[9px] cursor-pointer transition-colors"
                          >
                            Load B
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToSideview(track);
                            }}
                            className="h-[19px] w-[19px] rounded-[2px] bg-[#242628] hover:bg-[#383B3E] border border-[#323538] text-[#B0B4B8] flex items-center justify-center cursor-pointer"
                            title="Add to Sideview"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </main>

      <VerticalGripDivider label="sideview" />

      {/* COLUMN 3: SIDEVIEW / AUTOMIX QUEUE */}
      <aside
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(e) => {
          e.preventDefault();
          const raw =
            e.dataTransfer.getData('application/json') ||
            e.dataTransfer.getData('application/x-vdj-track') ||
            e.dataTransfer.getData('text/plain');
          if (!raw) return;
          try {
            const track = JSON.parse(raw);
            if (track && (track.title || track.id || track.path)) {
              onAddToSideview(track);
            }
          } catch {
            // ignore
          }
        }}
        className="hidden lg:flex w-[196px] xl:w-[220px] shrink-0 bg-[#141617] flex-col overflow-hidden"
      >
        <div className="h-[30px] px-2 bg-[#333537] border-b border-[#222426] flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-[#B8BCC0] shrink-0">
          <span className="flex items-center gap-1">
            <Star className="w-3 h-3 fill-[#B8BCC0] text-[#B8BCC0]" />
            <span>SIDEVIEW</span>
            {sideviewTracks.length > 0 && (
              <span className="text-[8.5px] font-mono text-[#8A8E93]">({sideviewTracks.length})</span>
            )}
          </span>
          <button
            type="button"
            onClick={onToggleAutomix}
            className="h-[19px] px-1.5 rounded-[2px] border text-[8px] font-black tracking-wider uppercase flex items-center gap-0.5 cursor-pointer transition-colors"
            style={{
              backgroundColor: automixEnabled ? '#134E4A' : '#252729',
              borderColor: automixEnabled ? '#2DD4BF' : '#3C4044',
              color: automixEnabled ? '#5EEAD4' : '#B0B4B8',
            }}
            title="Automix: 15s before end, loads next track, matches BPM, and crossfades over 8s"
          >
            <Zap className="w-2.5 h-2.5 fill-current" />
            <span>AUTOMIX</span>
          </button>
        </div>

        {automixStatus && (
          <div className="px-2 py-1 bg-[#102A2B] border-b border-[#1F4A4C] text-[9px] text-[#5EEAD4] font-medium truncate">
            {automixStatus}
          </div>
        )}

        <div className="flex-1 overflow-y-auto bg-[#131516] p-1.5 flex flex-col gap-1">
          {sideviewTracks.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-2 px-2 text-[#5E6267]">
              <FolderPlus className="w-8 h-8 opacity-45" />
              <div className="text-[10px] font-semibold uppercase tracking-wider leading-tight text-[#84888D]">
                Drag tracks here for Automix
              </div>
              <div className="text-[8.5px] uppercase tracking-wider opacity-70">
                Or click + / +Q on any song
              </div>
            </div>
          ) : (
            sideviewTracks.map((t, i) => (
              <div
                key={`${t.id}-${i}`}
                draggable
                onDragStart={(e) => handleDragStart(e, t)}
                onClick={() => onSelectTrack(t)}
                className="p-1.5 rounded-[1px] bg-[#1C1E20] border border-[#282B2E] hover:border-[#42464A] flex items-center gap-1 cursor-grab"
              >
                <div className="flex flex-col gap-[1px] shrink-0">
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      onReorderSideview?.(i, i - 1);
                    }}
                    className="w-[13px] h-[11px] flex items-center justify-center text-[#7E8287] hover:text-white disabled:opacity-25 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    disabled={i === sideviewTracks.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onReorderSideview?.(i, i + 1);
                    }}
                    className="w-[13px] h-[11px] flex items-center justify-center text-[#7E8287] hover:text-white disabled:opacity-25 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-2.5 h-2.5" />
                  </button>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-medium text-[#E5E8EB] truncate">{t.title}</div>
                  <div className="text-[8.5px] text-[#8E9296] truncate">{t.artist}</div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onLoadDeck('A', t);
                    }}
                    className="w-[15px] h-[15px] rounded-[1px] bg-[#1A9AD624] border border-[#1A9AD688] text-[#1A9AD6] text-[8px] font-bold cursor-pointer"
                    title="Load Deck A"
                  >
                    A
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onLoadDeck('B', t);
                    }}
                    className="w-[15px] h-[15px] rounded-[1px] bg-[#CC363624] border border-[#CC363688] text-[#E06C6C] text-[8px] font-bold cursor-pointer"
                    title="Load Deck B"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFromSideview(i);
                    }}
                    className="w-[15px] h-[15px] flex items-center justify-center text-[#6A6E73] hover:text-[#E57373] cursor-pointer"
                    title="Remove from queue"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Bottom mini icon bar matching VirtualDJ screenshot */}
        <div className="h-[24px] px-2 bg-[#2B2D2F] border-t border-[#222426] flex items-center justify-around text-[#9AA0A6] shrink-0">
          <Music className="w-3 h-3 hover:text-white cursor-pointer" />
          <LayoutGrid className="w-3 h-3 hover:text-white cursor-pointer" />
          <Shuffle className="w-3 h-3 hover:text-white cursor-pointer" />
          <Mic className="w-3 h-3 hover:text-white cursor-pointer" />
          <ListMusic className="w-3 h-3 hover:text-white cursor-pointer" />
        </div>
      </aside>

      <VerticalGripDivider label="info" />

      {/* COLUMN 4: TRACK INFO PANEL (matching screenshot exact layout) */}
      <aside className="hidden xl:flex w-[195px] shrink-0 bg-[#333537] flex-col overflow-hidden">
        {/* Top preview play/headphones strip */}
        <div className="h-[30px] px-2 bg-[#333537] border-b border-[#222426] flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => selectedTrack && onLoadDeck('A', selectedTrack)}
            className="w-[20px] h-[20px] rounded-[1px] bg-[#252729] border border-[#1E2022] flex items-center justify-center text-[#A8ACB0] hover:text-white cursor-pointer"
            title="Load selected track to Deck A"
          >
            <Play className="w-2.5 h-2.5 fill-current" />
          </button>
          <div className="flex-1 h-[18px] bg-[#141516] border border-[#242628] rounded-[1px]" />
          <Headphones className="w-3 h-3 text-[#8C9095] shrink-0" />
        </div>

        {/* Art + stars + metadata */}
        <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2">
          {/* Square artwork */}
          <div className="w-[96px] h-[96px] bg-[#000000] border border-[#222426] overflow-hidden shrink-0">
            {selectedTrack?.thumbnail ? (
              <img
                src={selectedTrack.thumbnail}
                alt=""
                className="w-full h-full object-cover"
              />
            ) : null}
          </div>

          {/* 5-star rating row */}
          <div className="flex items-center gap-0.5 text-[#55595E]">
            {[0, 1, 2, 3, 4].map((s) => (
              <Star key={s} className="w-3 h-3 fill-[#45484C] text-[#45484C]" />
            ))}
          </div>

          {/* Metadata fields */}
          <div className="text-[10px] leading-[1.5] text-[#C0C4C8] flex flex-col">
            <div className="truncate font-semibold text-[#F0F2F4] mb-0.5">
              {selectedTrack?.title || ''}
            </div>
            <div className="truncate border-b border-[#292B2D] py-[1px]">
              <span className="text-[#888C91]">Artist: </span>
              <span>{selectedTrack?.artist || ''}</span>
            </div>
            <div className="truncate border-b border-[#292B2D] py-[1px]">
              <span className="text-[#888C91]">Album: </span>
              <span>{selectedTrack?.album || ''}</span>
            </div>
            <div className="truncate border-b border-[#292B2D] py-[1px]">
              <span className="text-[#888C91]">Length: </span>
              <span className="font-mono">
                {selectedTrack?.duration && selectedTrack.duration !== '--:--'
                  ? selectedTrack.duration
                  : selectedTrack
                  ? formatTimeShort(selectedTrack.duration_seconds)
                  : ''}
              </span>
            </div>
            <div className="truncate border-b border-[#292B2D] py-[1px]">
              <span className="text-[#888C91]">Source: </span>
              <span className="text-[#1A9AD6]">{selectedTrack?.source || ''}</span>
            </div>
          </div>
        </div>
      </aside>
    </section>
  );
}
