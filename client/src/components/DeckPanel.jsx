import { useRef, useState } from 'react';
import {
  Play,
  Pause,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Zap,
  Lock,
  Scissors,
} from 'lucide-react';
import RotaryKnob from './RotaryKnob';
import JogWheel from './JogWheel';
import OverviewWaveform from './OverviewWaveform';
import { clamp, formatTime } from '../utils/format';

const PAD_MODES = ['HOT CUES', 'ROLL', 'SCRATCH', 'SAMPLER'];

// 8 distinct color-coded Hot Cue colors
export const HOT_CUE_COLORS = [
  '#EF4444', // Cue 1 - Red
  '#F97316', // Cue 2 - Orange
  '#EAB308', // Cue 3 - Amber
  '#22C55E', // Cue 4 - Emerald
  '#06B6D4', // Cue 5 - Cyan
  '#3B82F6', // Cue 6 - Blue
  '#A855F7', // Cue 7 - Purple
  '#EC4899', // Cue 8 - Pink
];

const ROLL_LABELS = ['1/8', '1/4', '1/2', '1', '2', '4', '8', '16'];
const ROLL_BEATS = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16];

const SCRATCH_PADS = [
  { label: 'BABY', type: 'baby' },
  { label: 'TRANS', type: 'transformer' },
  { label: 'CHIRP', type: 'chirp' },
  { label: 'FLARE', type: 'flare' },
  { label: '2-CLK', type: '2-click' },
  { label: 'TEAR', type: 'tear' },
  { label: 'STAB', type: 'stab' },
  { label: 'SPIN', type: 'spin' },
];

const SAMPLER_LABELS = [
  'HORN',
  'SIREN',
  'SUB',
  'RISER',
  'BRAKE',
  'LASER',
  'CLAP',
  'KICK',
];

const LOOP_LENGTHS = [0.25, 0.5, 1, 2, 4, 8, 16];

export default function DeckPanel({
  deckId,
  layoutMode = 'STARTER',
  clubMode = false,
  bassEnergy = 0,
  padModeOverride,
  onPadModeChange,
  state,
  fxState,
  onFxChange,
  onTogglePlay,
  onCue,
  onSync,
  onMatch,
  onVinylBrake,
  onEchoOut,
  onToggleKeyLock,
  onToggleSlipMode,
  onToggleSlowedReverb,
  onPrepareStems,
  stemsLoading,
  stemsStatus,
  onSetTrimIn,
  onSetTrimOut,
  onClearTrim,
  onSeek,
  onScrubStart,
  onScrubDelta,
  onScrubEnd,
  onHotCueTrigger,
  onHotCueClear,
  onRollStart,
  onRollStop,
  onScratch,
  onSampler,
  onToggleLoop,
  onLoopLengthChange,
  onPitchChange,
  onDropTrack,
}) {
  const isB = deckId === 'B';
  const isPerf = layoutMode === 'PERFORMANCE';
  const isPro = layoutMode === 'PRO';
  const padHeightClass = isPerf ? 'h-[36px]' : 'h-[23px]';
  const accent = isB ? '#CC3636' : '#1A9AD6';
  const [internalPadMode, setInternalPadMode] = useState('HOT CUES');
  const padMode = padModeOverride || internalPadMode;
  const setPadMode = (m) => {
    setInternalPadMode(m);
    onPadModeChange?.(m);
  };
  const [isDragOver, setIsDragOver] = useState(false);
  const [mixAssist, setMixAssist] = useState(false);
  const [trimOpen, setTrimOpen] = useState(false);
  const [activeRollIdx, setActiveRollIdx] = useState(null);
  const dragDepthRef = useRef(0);

  const hasTrack = Boolean(state.track);
  const remainSec = Math.max(0, (state.duration || 0) - (state.currentTime || 0));
  const pitchNorm = (state.playbackRate - 0.85) / 0.30;
  const dropGlowColor = isB ? '#E53935' : '#00A8E8';

  const handleDragEnter = (e) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    dragDepthRef.current = 0;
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
      // ignore invalid payload
    }
  };

  const stepLoopLength = (dir) => {
    const idx = LOOP_LENGTHS.indexOf(state.loopLength);
    if (idx === -1) {
      onLoopLengthChange(4);
      return;
    }
    const nextIdx = clamp(idx + dir, 0, LOOP_LENGTHS.length - 1);
    onLoopLengthChange(LOOP_LENGTHS[nextIdx]);
  };

  const handlePitchPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();

    const applyY = (clientY) => {
      const frac = 1 - clamp((clientY - rect.top) / rect.height, 0, 1);
      onPitchChange(Math.round((0.85 + frac * 0.30) * 1000) / 1000);
    };

    applyY(e.clientY);
    const onMove = (ev) => applyY(ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const stopAnyRoll = () => {
    if (activeRollIdx !== null) {
      setActiveRollIdx(null);
      onRollStop();
    }
  };

  // Clean compact PRO controls: 8 Pads (2x4) | 4 Real FX Knobs | LOOP + KEY LOCK + SLIP
  const controlsColumn = (
    <div className="flex-1 min-w-[228px] max-w-[310px] flex flex-col justify-between py-0.5 px-1.5 gap-1">
      {/* PADS: 4 mode tabs + 2 rows x 4 pads = 8 pads */}
      <div className="flex flex-col gap-1">
        <div className="grid grid-cols-4 gap-[3px] w-full">
          {PAD_MODES.map((mode) => {
            const active = padMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setPadMode(mode)}
                className="h-[17px] px-0.5 text-[7.5px] font-bold tracking-wide rounded-[2px] border cursor-pointer transition-colors truncate"
                style={{
                  backgroundColor: active ? '#4A4D50' : '#2E3032',
                  borderColor: active ? accent : '#202224',
                  color: active ? '#FFFFFF' : '#B0B4B8',
                }}
              >
                {mode === 'HOT CUES' ? 'CUES (8)' : mode}
              </button>
            );
          })}
        </div>

        {/* 2 rows × 4 tactile performance pads */}
        <div className="grid grid-cols-4 gap-[3px] w-full">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
            if (padMode === 'HOT CUES') {
              const cueTime = state.hotCues?.[idx];
              const isSet = Number.isFinite(cueTime);
              const cueColor = HOT_CUE_COLORS[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onHotCueTrigger(idx)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onHotCueClear(idx);
                  }}
                  disabled={!hasTrack}
                  className={`${padHeightClass} rounded-[2px] border flex flex-col items-center justify-center leading-none cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed transition-all`}
                  style={{
                    background: isSet
                      ? `linear-gradient(180deg, ${cueColor}DD 0%, ${cueColor}99 100%)`
                      : 'linear-gradient(180deg, #343638 0%, #27292B 100%)',
                    borderColor: isSet ? cueColor : '#1E2022',
                    borderBottomWidth: '2px',
                    borderBottomColor: isSet ? '#FFFFFF88' : cueColor,
                    color: isSet ? '#0A0A0A' : '#DCDFE2',
                    boxShadow: isSet ? `0 0 6px ${cueColor}66` : 'none',
                  }}
                  title={
                    isSet
                      ? `Hot Cue ${idx + 1} (${formatTime(cueTime)}) — click to jump, right-click to clear`
                      : `Set Hot Cue ${idx + 1}`
                  }
                >
                  <span className="text-[8px] font-extrabold">{idx + 1}</span>
                  {isSet && (
                    <span className="text-[6px] font-mono font-bold opacity-90">
                      {formatTime(cueTime).slice(0, 5)}
                    </span>
                  )}
                </button>
              );
            }

            if (padMode === 'ROLL') {
              const isHolding = activeRollIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onPointerDown={() => {
                    setActiveRollIdx(idx);
                    onRollStart(ROLL_BEATS[idx]);
                  }}
                  onPointerUp={stopAnyRoll}
                  onPointerLeave={stopAnyRoll}
                  onPointerCancel={stopAnyRoll}
                  disabled={!hasTrack}
                  className={`${padHeightClass} rounded-[2px] border flex items-center justify-center text-[8.5px] font-bold cursor-pointer disabled:opacity-55 transition-colors`}
                  style={{
                    backgroundColor: isHolding ? accent : '#2C2E30',
                    borderColor: isHolding ? accent : '#1E2022',
                    color: isHolding ? '#FFFFFF' : '#E0E3E6',
                    boxShadow: isHolding ? `0 0 8px ${accent}88` : 'none',
                  }}
                  title={`Hold for ${ROLL_LABELS[idx]}-beat momentary loop roll`}
                >
                  {ROLL_LABELS[idx]}
                </button>
              );
            }

            if (padMode === 'SCRATCH') {
              const item = SCRATCH_PADS[idx];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onScratch(item.type)}
                  disabled={!hasTrack}
                  className={`vdj-btn-flat ${padHeightClass} rounded-[2px] flex items-center justify-center text-[7.5px] font-bold tracking-tight text-[#DCE0E4] cursor-pointer disabled:opacity-55`}
                  title={`Trigger ${item.label} scratch pattern`}
                >
                  {item.label}
                </button>
              );
            }

            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSampler(idx)}
                className={`vdj-btn-flat ${padHeightClass} rounded-[2px] flex items-center justify-center text-[7.5px] font-bold tracking-tight cursor-pointer active:brightness-125`}
                style={{ color: idx % 2 === 0 ? accent : '#E2E5E8' }}
                title={`Play ${SAMPLER_LABELS[idx]} DJ sample`}
              >
                {SAMPLER_LABELS[idx]}
              </button>
            );
          })}
        </div>
      </div>

      {/* FX: 4 real Web Audio DSP rotary knobs (FILTER, ECHO, FLANGER, CUT) */}
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-[7.5px] font-semibold tracking-widest text-[#9CA0A5] uppercase leading-none">
          FX RACK
        </span>
        <div className="flex items-center justify-between w-full px-0.5">
          <RotaryKnob
            label="FILTER"
            value={fxState.filter}
            min={-1}
            max={1}
            defaultValue={0}
            bipolar={true}
            size={24}
            accentColor={accent}
            onChange={(v) => onFxChange('filter', v)}
            title="Bipolar resonant Low-Pass (left) / High-Pass (right)"
          />
          <RotaryKnob
            label="ECHO"
            value={fxState.echo}
            min={0}
            max={1}
            defaultValue={0}
            bipolar={false}
            size={24}
            accentColor={accent}
            onChange={(v) => onFxChange('echo', v)}
            title="Beat-synced feedback Echo/Delay (3/4 dotted beat)"
          />
          <RotaryKnob
            label="FLANGER"
            value={fxState.flanger}
            min={0}
            max={1}
            defaultValue={0}
            bipolar={false}
            size={24}
            accentColor={accent}
            onChange={(v) => onFxChange('flanger', v)}
            title="LFO-modulated 1–7ms Flanger sweep"
          />
          <RotaryKnob
            label="CUT"
            value={fxState.cut}
            min={0}
            max={1}
            defaultValue={0}
            bipolar={false}
            size={24}
            accentColor={accent}
            onChange={(v) => onFxChange('cut', v)}
            title="BPM-synced rhythmic Cut/Slicer gain gate"
          />
        </div>
      </div>

      {/* LOOP + KEY LOCK + SLIP row */}
      <div className="flex items-center justify-between gap-1 pt-0.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => stepLoopLength(-1)}
            className="vdj-btn-flat w-[22px] h-[23px] rounded-[2px] flex items-center justify-center text-[#D0D3D6] cursor-pointer"
            title="Halve loop beats"
          >
            <ChevronLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            disabled={!hasTrack}
            className="h-[23px] min-w-[34px] px-1 rounded-[2px] border flex items-center justify-center text-[10px] font-bold font-mono cursor-pointer disabled:opacity-55 transition-colors"
            style={{
              backgroundColor: state.loopActive ? accent : '#303235',
              borderColor: state.loopActive ? accent : '#1E2022',
              color: state.loopActive ? '#FFFFFF' : '#E0E3E6',
            }}
            title={`Toggle ${state.loopLength}-beat loop`}
          >
            {state.loopLength}
          </button>
          <button
            type="button"
            onClick={() => stepLoopLength(1)}
            className="vdj-btn-flat w-[22px] h-[23px] rounded-[2px] flex items-center justify-center text-[#D0D3D6] cursor-pointer"
            title="Double loop beats"
          >
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleKeyLock}
            className="h-[23px] px-1.5 rounded-[2px] border flex items-center gap-0.5 text-[7.5px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            style={{
              backgroundColor: state.keyLock ? '#1F3A48' : '#26282A',
              borderColor: state.keyLock ? '#1A9AD6' : '#1E2022',
              color: state.keyLock ? '#7DD3FC' : '#8C9095',
            }}
            title="Key Lock (Master Tempo): keep vocal pitch natural when changing BPM"
          >
            <Lock className="w-2.5 h-2.5" />
            <span>KEY</span>
          </button>

          <button
            type="button"
            onClick={onToggleSlipMode}
            className="h-[23px] px-1.5 rounded-[2px] border text-[7.5px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
            style={{
              backgroundColor: state.slipMode ? '#4A3815' : '#26282A',
              borderColor: state.slipMode ? '#F59E0B' : '#1E2022',
              color: state.slipMode ? '#FCD34D' : '#8C9095',
            }}
            title="Slip Mode: scratching & Loop Rolls jump back to live timeline on release"
          >
            SLIP
          </button>

          <button
            type="button"
            onClick={onToggleSlowedReverb}
            className="h-[23px] px-1.5 rounded-[2px] border text-[7px] font-extrabold uppercase tracking-tight cursor-pointer transition-all whitespace-nowrap"
            style={{
              backgroundColor: state.slowedReverb ? '#5B21B6' : '#26282A',
              borderColor: state.slowedReverb ? '#A78BFA' : '#1E2022',
              color: state.slowedReverb ? '#F5F3FF' : '#B8BCC0',
              boxShadow: state.slowedReverb ? '0 0 10px rgba(139,92,246,0.7)' : 'none',
            }}
            title="Square Preset: Slowed (0.85x, deep tone) + Reverb"
          >
            S+R
          </button>
        </div>
      </div>
    </div>
  );

  // Pitch / Tempo slider column
  const pitchColumn = (
    <div className="flex flex-col items-center justify-between w-[44px] shrink-0 py-0.5 gap-1">
      <button
        type="button"
        onClick={onMatch}
        className="vdj-btn-flat w-full h-[20px] rounded-[2px] text-[8.5px] font-medium text-[#D6D9DC] cursor-pointer"
        title="Match BPM tempo to opposite deck"
      >
        Match
      </button>

      <div
        onPointerDown={handlePitchPointerDown}
        onDoubleClick={() => onPitchChange(1.0)}
        className="relative flex-1 min-h-[110px] w-[28px] flex items-center justify-center cursor-ns-resize select-none"
        title={`Pitch/tempo: ${((state.playbackRate - 1) * 100).toFixed(1)}% (double-click to reset)`}
      >
        <div className="absolute inset-y-2 left-0 right-0 flex flex-col justify-between pointer-events-none">
          {[0, 1, 2, 3, 4, 5, 6].map((t) => (
            <div key={t} className="flex items-center justify-between w-full">
              <span className="h-[1px] w-[4px]" style={{ backgroundColor: t === 3 ? '#9AA0A6' : '#52565A' }} />
              <span className="h-[1px] w-[4px]" style={{ backgroundColor: t === 3 ? '#9AA0A6' : '#52565A' }} />
            </div>
          ))}
        </div>
        <div className="w-[4px] h-[calc(100%-6px)] rounded-full bg-[#090A0D] border border-white/[0.08] shadow-inner" />
        <div
          className="vdj-fader-cap absolute left-1/2 -translate-x-1/2 w-[24px] h-[16px] rounded-[2px] flex items-center justify-center pointer-events-none"
          style={{ bottom: `calc(${pitchNorm * 100}% - ${pitchNorm * 16}px)` }}
        >
          <span
            className="w-[14px] h-[2px] rounded-full"
            style={{
              backgroundColor: Math.abs(state.playbackRate - 1) < 0.005 ? accent : '#FFFFFF',
              boxShadow: Math.abs(state.playbackRate - 1) < 0.005 ? `0 0 6px ${accent}` : 'none',
            }}
          />
        </div>
      </div>

      <span className="oled-num text-[7.5px] text-white/65 leading-none">
        {((state.playbackRate - 1) * 100) >= 0
          ? `+${((state.playbackRate - 1) * 100).toFixed(1)}%`
          : `${((state.playbackRate - 1) * 100).toFixed(1)}%`}
      </span>
    </div>
  );

  // Platter + compact transport row
  const platterAndTransport = (
    <div className="flex flex-col items-center justify-between gap-1 shrink-0 px-1">
      <JogWheel
        deckId={deckId}
        accentColor={accent}
        isPlaying={state.isPlaying}
        isLoading={state.isLoading}
        hasTrack={hasTrack}
        currentTime={state.currentTime}
        duration={state.duration}
        playbackRate={state.playbackRate}
        thumbnail={state.track?.thumbnail}
        clubMode={clubMode}
        bassEnergy={bassEnergy}
        onScrubStart={onScrubStart}
        onScrubDelta={onScrubDelta}
        onScrubEnd={onScrubEnd}
      />

      <div className="flex items-center justify-center gap-1 h-[28px]">
        <button
          type="button"
          onClick={onCue}
          disabled={!hasTrack}
          className="vdj-btn-flat h-full w-[44px] rounded-[2px] font-semibold text-[9px] tracking-wider uppercase text-[#D8DCE0] cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
          title="Set cue point (paused) or jump back to cue point (playing)"
        >
          CUE
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          disabled={!hasTrack}
          className="h-full w-[46px] rounded-[2px] border flex items-center justify-center gap-0.5 font-bold text-[10px] cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed transition-colors"
          style={{
            background: state.isPlaying
              ? accent
              : 'linear-gradient(180deg, #353739 0%, #2A2C2E 100%)',
            borderColor: state.isPlaying ? accent : '#1E2022',
            color: state.isPlaying ? '#FFFFFF' : '#E2E5E8',
          }}
          title={state.isPlaying ? 'Pause' : 'Play'}
        >
          {state.isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <>
              <Play className="w-3 h-3 fill-current" />
              <Pause className="w-2.5 h-2.5 fill-current opacity-85" />
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onSync}
          disabled={!hasTrack}
          className="vdj-btn-flat h-full w-[44px] rounded-[2px] font-semibold text-[9px] tracking-wider uppercase text-[#D8DCE0] cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
          title="Sync BOTH tempo (BPM) and beat phase to opposite deck"
        >
          SYNC
        </button>

        <button
          type="button"
          onClick={onVinylBrake}
          disabled={!hasTrack || !state.isPlaying}
          className="vdj-btn-flat h-full px-1.5 rounded-[2px] font-bold text-[7.5px] uppercase text-[#FBBF24] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          title="Vinyl Brake: smooth 0.8s slowdown to pause"
        >
          BRAKE
        </button>

        <button
          type="button"
          onClick={onEchoOut}
          disabled={!hasTrack || !state.isPlaying}
          className="vdj-btn-flat h-full px-1.5 rounded-[2px] font-bold text-[7.5px] uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{ color: accent }}
          title="Echo Out: 1/2-beat feedback echo wash + mute dry signal"
        >
          ECHO
        </button>
      </div>
    </div>
  );

  const mixAssistToggle = (
    <button
      type="button"
      onClick={() => {
        setMixAssist((prev) => {
          const next = !prev;
          if (next && hasTrack) {
            onMatch?.();
          }
          return next;
        });
      }}
      className="flex items-center gap-1 text-[8.5px] font-medium cursor-pointer transition-colors"
      style={{ color: mixAssist ? '#FFFFFF' : '#9AA0A6' }}
      title={
        mixAssist
          ? 'Mix Assist ON — BPM synced to opposite deck'
          : 'Toggle Mix Assist (syncs BPM tempo on enable)'
      }
    >
      {!isB && <span>Mix Assist</span>}
      <span
        className="w-[17px] h-[17px] rounded-full flex items-center justify-center border"
        style={{
          backgroundColor: mixAssist ? accent : '#2A2C2E',
          borderColor: mixAssist ? accent : '#1E2022',
          color: mixAssist ? '#FFFFFF' : '#7C8085',
        }}
      >
        <Zap className="w-2.5 h-2.5 fill-current" />
      </span>
      {isB && <span>Mix Assist</span>}
    </button>
  );

  return (
    <section
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="vdj-deck-surface rounded-[2px] flex flex-col justify-between p-1.5 gap-1 relative overflow-hidden min-w-0 h-full transition-shadow duration-100"
      style={{
        borderColor: isDragOver ? dropGlowColor : '#222426',
        boxShadow: isDragOver
          ? `inset 0 0 0 2px ${dropGlowColor}, 0 0 22px ${dropGlowColor}88`
          : undefined,
      }}
    >
      {isDragOver && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none backdrop-blur-[1px]"
          style={{ backgroundColor: `${dropGlowColor}26` }}
        >
          <span
            className="px-5 py-2 rounded-md text-xs font-extrabold tracking-wider uppercase border-2 bg-[#0E0E0E]/92 shadow-2xl"
            style={{
              borderColor: dropGlowColor,
              color: dropGlowColor,
              boxShadow: `0 0 20px ${dropGlowColor}66`,
            }}
          >
            Drop to Load on Deck {deckId}
          </span>
        </div>
      )}

      {/* Deck Header Bar */}
      <div
        className={`flex items-stretch h-[34px] shrink-0 border border-[#222426] bg-[#121314] ${
          isB ? 'flex-row-reverse' : ''
        }`}
      >
        <div
          className="w-[16px] flex items-center justify-center font-bold text-[10px] text-white shrink-0"
          style={{ backgroundColor: accent }}
        >
          {deckId}
        </div>

        <div
          className={`flex-1 px-2 flex items-center gap-1.5 min-w-0 ${
            isB ? 'justify-end text-right flex-row-reverse' : 'justify-start text-left'
          }`}
        >
          {state.isLoading && (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" style={{ color: accent }} />
          )}
          {state.error && !state.isLoading && (
            <span
              className="px-1.5 h-[16px] rounded-[2px] bg-red-950/90 border border-red-500/70 text-[7px] font-bold text-red-300 uppercase flex items-center shrink-0"
              title={state.error}
            >
              ERR
            </span>
          )}
          <span
            className={`text-[12px] font-semibold tracking-tight truncate flex-1 ${
              hasTrack ? 'text-[#F0F2F4]' : 'text-[#C8CCD0]'
            }`}
            title={hasTrack ? `${state.track.title} — ${state.track.artist}` : undefined}
          >
            {hasTrack
              ? `${state.track.title}${state.track.artist ? ` — ${state.track.artist}` : ''}`
              : 'Drag a song on this deck to load it'}
          </span>

          {/* ✂ TRIM & Prepare Stems buttons */}
          {hasTrack && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setTrimOpen((v) => !v)}
                className="h-[20px] px-1.5 rounded-[2px] border text-[7.5px] font-bold uppercase flex items-center gap-0.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    trimOpen || state.trimIn !== null || state.trimOut !== null
                      ? '#422006'
                      : '#242729',
                  borderColor:
                    trimOpen || state.trimIn !== null || state.trimOut !== null
                      ? '#F59E0B'
                      : '#3C4044',
                  color:
                    trimOpen || state.trimIn !== null || state.trimOut !== null
                      ? '#FCD34D'
                      : '#C8CCD0',
                }}
                title="Intro / Outro Trim (skip intro & auto-mix at Out point)"
              >
                <Scissors className="w-2.5 h-2.5" />
                <span>TRIM</span>
              </button>

              <button
                type="button"
                onClick={onPrepareStems}
                disabled={stemsLoading}
                className="h-[20px] px-1.5 rounded-[2px] border text-[7.5px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                style={{
                  backgroundColor: state.stemMode ? '#123828' : '#242729',
                  borderColor: state.stemMode ? '#22C55E' : '#3C4044',
                  color: state.stemMode ? '#86EFAC' : '#C8CCD0',
                }}
                title={
                  stemsStatus ||
                  (state.stemMode
                    ? '4-Track AI Stems active (click to toggle back to EQ mode)'
                    : 'Separate track into Vocals / Drums / Bass / Other stems via Demucs')
                }
              >
                {stemsLoading && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                <span>{state.stemMode ? 'STEMS ON' : stemsLoading ? 'SPLIT' : 'Stems'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Stacked BPM / REMAIN box (with Musical Key badge in PRO mode) */}
        <div
          className={`${isPro ? 'w-[116px]' : 'w-[88px]'} shrink-0 flex flex-col justify-center ${
            isB ? 'border-r' : 'border-l'
          } border-[#242628] text-[8px] font-semibold`}
        >
          <div className="flex-1 px-1.5 flex items-center justify-between border-b border-white/[0.06]">
            <span className="text-white/45 uppercase">BPM</span>
            <span className="flex items-center gap-1.5">
              {isPro && hasTrack && state.musicalKey && (
                <span
                  className="px-1 rounded-[2px] bg-white/[0.06] border border-white/15 oled-num text-[8px] font-bold"
                  style={{ color: accent }}
                  title="Estimated Camelot Musical Key"
                >
                  {state.musicalKey}
                </span>
              )}
              <span className="oled-num text-white text-[9.5px] font-bold">
                {hasTrack && state.bpm > 0 ? state.bpm.toFixed(1) : ''}
              </span>
            </span>
          </div>
          <div className="flex-1 px-1.5 flex items-center justify-between">
            <span className="text-white/45 uppercase">REMAIN</span>
            <span
              className="oled-num text-[9.5px] font-bold"
              style={{ color: hasTrack ? accent : 'rgba(255,255,255,0.4)' }}
            >
              {hasTrack ? `-${formatTime(remainSec)}` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Inline Trim Control Strip (when ✂ TRIM toggled open) */}
      {trimOpen && hasTrack && (
        <div className="h-[22px] px-2 bg-[#1A1610] border border-[#5A4212] rounded-[2px] flex items-center justify-between gap-2 text-[9px] shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSetTrimIn}
              className="px-1.5 h-[16px] rounded-[2px] bg-[#2C2415] hover:bg-[#F59E0B] text-[#FCD34D] hover:text-black font-bold cursor-pointer"
            >
              SET IN
            </button>
            <span className="font-mono text-[#E5E7EB]">
              {Number.isFinite(state.trimIn) ? formatTime(state.trimIn).slice(0, 5) : '00:00'}
            </span>
          </div>
          <span className="text-[#8A8E93]">→</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSetTrimOut}
              className="px-1.5 h-[16px] rounded-[2px] bg-[#2C2415] hover:bg-[#F59E0B] text-[#FCD34D] hover:text-black font-bold cursor-pointer"
            >
              SET OUT
            </button>
            <span className="font-mono text-[#E5E7EB]">
              {Number.isFinite(state.trimOut) ? formatTime(state.trimOut).slice(0, 5) : 'END'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearTrim}
            className="px-1.5 h-[16px] rounded-[2px] bg-[#2B2D30] hover:bg-[#3F4348] text-[#CCCCCC] font-bold cursor-pointer"
          >
            CLR
          </button>
        </div>
      )}

      {/* Slim WaveSurfer overview */}
      <div className="shrink-0">
        {hasTrack ? (
          <OverviewWaveform
            peaks={state.peaks}
            duration={state.duration}
            currentTime={state.currentTime}
            accentColor={accent}
            loopActive={state.loopActive}
            loopStart={state.loopStart}
            loopLength={
              state.baseBpm > 0 ? (60 / state.baseBpm) * state.loopLength : state.loopLength
            }
            onSeek={onSeek}
          />
        ) : (
          <div className="h-[2px] w-full bg-[#242628]/60" />
        )}
      </div>

      {/* Deck Body */}
      <div className="flex-1 flex items-stretch justify-between gap-1 min-h-0">
        {isB ? (
          <>
            {pitchColumn}
            {platterAndTransport}
            <div className="flex-1 flex flex-col justify-between items-end min-w-0">
              {controlsColumn}
              <div className="w-full flex justify-start pl-1">{mixAssistToggle}</div>
            </div>
          </>
        ) : (
          <>
            <div className="flex-1 flex flex-col justify-between items-start min-w-0">
              {controlsColumn}
              <div className="w-full flex justify-end pr-1">{mixAssistToggle}</div>
            </div>
            {platterAndTransport}
            {pitchColumn}
          </>
        )}
      </div>
    </section>
  );
}
