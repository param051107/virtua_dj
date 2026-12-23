import { useRef, useState } from 'react';
import { Play, Pause, Loader2, Maximize2 } from 'lucide-react';

function MiniDeckDropZone({ deckId, state, onTogglePlay, onDropTrack }) {
  const isB = deckId === 'B';
  const color = isB ? '#E53935' : '#00A8E8';
  const [isDragOver, setIsDragOver] = useState(false);
  const depthRef = useRef(0);
  const hasTrack = Boolean(state.track);

  const handleDragEnter = (e) => {
    e.preventDefault();
    depthRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    depthRef.current = Math.max(0, depthRef.current - 1);
    if (depthRef.current === 0) setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    depthRef.current = 0;
    setIsDragOver(false);
    const raw =
      e.dataTransfer.getData('application/json') ||
      e.dataTransfer.getData('application/x-vdj-track') ||
      e.dataTransfer.getData('text/plain');
    if (!raw) return;
    try {
      const track = JSON.parse(raw);
      if (track && (track.title || track.id || track.path)) {
        onDropTrack?.(deckId, track);
      }
    } catch {
      // ignore
    }
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="flex-1 h-[44px] rounded-[3px] bg-[#151718] border flex items-center gap-2 px-2 min-w-0 transition-all relative overflow-hidden"
      style={{
        borderColor: isDragOver ? color : '#2B2E31',
        boxShadow: isDragOver ? `0 0 14px ${color}88, inset 0 0 0 1px ${color}` : undefined,
      }}
    >
      {isDragOver && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center font-extrabold text-[11px] uppercase tracking-wider pointer-events-none"
          style={{ backgroundColor: `${color}28`, color }}
        >
          Drop to Load on Deck {deckId}
        </div>
      )}

      <span
        className="w-[22px] h-[28px] rounded-[2px] flex items-center justify-center font-black text-xs text-white shrink-0"
        style={{ backgroundColor: color }}
      >
        {deckId}
      </span>

      <div className="min-w-0 flex-1 flex items-center gap-1.5">
        {state.isLoading && (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" style={{ color }} />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold text-[#F0F2F4] truncate leading-tight">
            {hasTrack ? state.track.title : `Drop a song here for Deck ${deckId}`}
          </div>
          <div className="text-[9.5px] text-[#8E9296] truncate leading-tight">
            {hasTrack ? state.track.artist || 'Ready' : 'Drag & drop or click ' + deckId}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onTogglePlay}
        disabled={!hasTrack}
        className="w-[28px] h-[28px] rounded-full border flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
        style={{
          backgroundColor: state.isPlaying ? color : '#25282B',
          borderColor: state.isPlaying ? color : '#3E4246',
          color: '#FFFFFF',
        }}
        title={state.isPlaying ? `Pause Deck ${deckId}` : `Play Deck ${deckId}`}
      >
        {state.isPlaying ? (
          <Pause className="w-3 h-3 fill-current" />
        ) : (
          <Play className="w-3 h-3 fill-current ml-[1px]" />
        )}
      </button>
    </div>
  );
}

export default function MiniDeckDropBar({
  deckA,
  deckB,
  onTogglePlayA,
  onTogglePlayB,
  onDropTrack,
  onShowDecks,
}) {
  return (
    <div className="h-[54px] shrink-0 px-2 bg-[#2B2D2F] border-b border-[#1E2022] flex items-center gap-2">
      <MiniDeckDropZone
        deckId="A"
        state={deckA}
        onTogglePlay={onTogglePlayA}
        onDropTrack={onDropTrack}
      />

      <button
        type="button"
        onClick={onShowDecks}
        className="vdj-btn-flat h-[34px] px-2.5 rounded-[3px] text-[10px] font-semibold text-[#D6D9DC] flex items-center gap-1 cursor-pointer shrink-0"
        title="Restore full VirtualDJ Decks & Mixer"
      >
        <Maximize2 className="w-3 h-3 text-[#00A8E8]" />
        <span className="hidden sm:inline">Show Decks</span>
      </button>

      <MiniDeckDropZone
        deckId="B"
        state={deckB}
        onTogglePlay={onTogglePlayB}
        onDropTrack={onDropTrack}
      />
    </div>
  );
}
