import { useRef, useState } from 'react';
import { Play, Pause, Loader2, Repeat } from 'lucide-react';
import RotaryKnob from './RotaryKnob';
import OverviewWaveform from './OverviewWaveform';
import { formatTime } from '../utils/format';

export default function CompactDeckStrip({
  deckId,
  accentColor,
  state,
  fxState,
  onFxChange,
  onTogglePlay,
  onCue,
  onSync,
  onSeek,
  onToggleLoop,
  onDropTrack,
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const depthRef = useRef(0);
  const hasTrack = Boolean(state.track);
  const remainSec = Math.max(0, (state.duration || 0) - (state.currentTime || 0));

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
    <section
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="vdj-deck-surface rounded-[2px] flex flex-col justify-between p-1.5 gap-1.5 relative overflow-hidden min-w-0 flex-1"
      style={{
        borderColor: isDragOver ? accentColor : '#222426',
        boxShadow: isDragOver ? `inset 0 0 0 2px ${accentColor}, 0 0 16px ${accentColor}88` : undefined,
      }}
    >
      {isDragOver && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none font-black text-[11px] uppercase tracking-wider"
          style={{ backgroundColor: `${accentColor}28`, color: accentColor }}
        >
          Drop to Load on Deck {deckId}
        </div>
      )}

      {/* Header */}
      <div className="flex items-stretch h-[28px] bg-[#121314] border border-[#222426] shrink-0">
        <div
          className="w-[18px] flex items-center justify-center font-black text-[10px] text-[#0A0A0A] shrink-0"
          style={{ backgroundColor: accentColor }}
        >
          {deckId}
        </div>
        <div className="flex-1 px-2 flex items-center gap-1.5 min-w-0">
          {state.isLoading && (
            <Loader2 className="w-3 h-3 animate-spin shrink-0" style={{ color: accentColor }} />
          )}
          <span className="text-[11px] font-semibold text-[#F0F2F4] truncate">
            {hasTrack ? state.track.title : `Drag a song onto Deck ${deckId}`}
          </span>
        </div>
        <div className="px-2 flex items-center gap-2 border-l border-[#242628] text-[9px] font-mono shrink-0">
          {hasTrack && state.musicalKey && (
            <span className="font-bold" style={{ color: accentColor }}>
              {state.musicalKey}
            </span>
          )}
          <span className="text-[#E0E3E6]">
            {hasTrack && state.bpm > 0 ? state.bpm.toFixed(1) : '--.-'}
          </span>
          <span style={{ color: hasTrack ? accentColor : '#777777' }}>
            {hasTrack ? `-${formatTime(remainSec).slice(0, 5)}` : '--:--'}
          </span>
        </div>
      </div>

      {/* Overview Waveform */}
      <OverviewWaveform
        peaks={state.peaks}
        duration={state.duration}
        currentTime={state.currentTime}
        accentColor={accentColor}
        loopActive={state.loopActive}
        loopStart={state.loopStart}
        loopLength={state.baseBpm > 0 ? (60 / state.baseBpm) * state.loopLength : state.loopLength}
        onSeek={onSeek}
      />

      {/* Transport & FX Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCue}
            disabled={!hasTrack}
            className="vdj-btn-flat h-[24px] w-[42px] rounded-[2px] text-[9px] font-bold text-[#E0E3E6] cursor-pointer disabled:opacity-50"
          >
            CUE
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!hasTrack}
            className="h-[24px] w-[46px] rounded-[2px] border flex items-center justify-center cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: state.isPlaying ? accentColor : '#2C2E30',
              borderColor: state.isPlaying ? accentColor : '#1E2022',
              color: state.isPlaying ? '#0A0A0A' : '#FFFFFF',
            }}
          >
            {state.isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
          </button>
          <button
            type="button"
            onClick={onSync}
            disabled={!hasTrack}
            className="vdj-btn-flat h-[24px] w-[42px] rounded-[2px] text-[9px] font-bold cursor-pointer disabled:opacity-50"
            style={{ color: accentColor }}
          >
            SYNC
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            disabled={!hasTrack}
            className="h-[24px] px-1.5 rounded-[2px] border text-[8.5px] font-bold flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: state.loopActive ? accentColor : '#26282A',
              borderColor: state.loopActive ? accentColor : '#1E2022',
              color: state.loopActive ? '#0A0A0A' : '#CCCCCC',
            }}
          >
            <Repeat className="w-2.5 h-2.5" />
            <span>{state.loopLength}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <RotaryKnob
            label="FILTER"
            labelPosition="right"
            value={fxState?.filter ?? 0}
            min={-1}
            max={1}
            defaultValue={0}
            bipolar={true}
            size={22}
            accentColor={accentColor}
            onChange={(v) => onFxChange('filter', v)}
          />
          <RotaryKnob
            label="ECHO"
            labelPosition="right"
            value={fxState?.echo ?? 0}
            min={0}
            max={1}
            defaultValue={0}
            bipolar={false}
            size={22}
            accentColor={accentColor}
            onChange={(v) => onFxChange('echo', v)}
          />
        </div>
      </div>
    </section>
  );
}
