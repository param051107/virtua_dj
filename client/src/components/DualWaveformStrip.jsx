import { useEffect, useRef } from 'react';
import { clamp } from '../utils/format';

const WINDOW_SECONDS = 14;
const CUE_COLORS = [
  '#EF4444',
  '#F97316',
  '#EAB308',
  '#22C55E',
  '#06B6D4',
  '#3B82F6',
  '#A855F7',
  '#EC4899',
];

export default function DualWaveformStrip({
  engineRef,
  deckAState,
  deckBState,
  height = 62,
  showPhaseMeter = false,
}) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const statesRef = useRef({ A: deckAState, B: deckBState });

  useEffect(() => {
    statesRef.current = { A: deckAState, B: deckBState };
  }, [deckAState, deckBState]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawDeckWave = (deckId, state, yTop, laneHeight, color, colorDim, width, dpr) => {
      const engine = engineRef.current;
      const deck = engine?.getDeck(deckId);
      const currentTime = deck ? deck.currentTime : state.currentTime || 0;
      const duration = deck ? deck.duration || state.duration || 0 : state.duration || 0;
      const peaks = deck?.peaks || state.peaks;
      const midY = yTop + laneHeight * 0.5;
      const centerX = width * 0.5;

      if (!peaks || !peaks.length || duration <= 0) {
        return;
      }

      const pxPerSec = width / WINDOW_SECONDS;
      const halfWindow = WINDOW_SECONDS * 0.5;
      const startTime = currentTime - halfWindow;
      const endTime = currentTime + halfWindow;

      // Active loop highlight (beat-synced)
      if (state.loopActive && state.loopLength > 0) {
        const bpmForLoop = state.baseBpm || 124;
        const loopSec = (60 / bpmForLoop) * state.loopLength;
        const lx1 = centerX + (state.loopStart - currentTime) * pxPerSec;
        const lx2 = centerX + (state.loopStart + loopSec - currentTime) * pxPerSec;
        ctx.fillStyle = deckId === 'A' ? 'rgba(26, 154, 214, 0.2)' : 'rgba(204, 54, 54, 0.2)';
        ctx.fillRect(lx1, yTop + 1, Math.max(2, lx2 - lx1), laneHeight - 2);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, dpr);
        ctx.strokeRect(lx1, yTop + 1, Math.max(2, lx2 - lx1), laneHeight - 2);
      }

      // Beat grid ticks aligned to detected beatOffset
      const bpm = state.baseBpm || 124;
      const offset = state.beatOffset || 0;
      const secPerBeat = 60 / bpm;
      const firstBeatNum = Math.floor((Math.max(0, startTime) - offset) / secPerBeat);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = Math.max(1, dpr * 0.7);
      ctx.beginPath();
      for (let b = firstBeatNum; ; b++) {
        const t = offset + b * secPerBeat;
        if (t > Math.min(duration, endTime)) break;
        if (t < 0) continue;
        const bx = centerX + (t - currentTime) * pxPerSec;
        if (((b % 4) + 4) % 4 === 0) {
          ctx.moveTo(bx, yTop);
          ctx.lineTo(bx, yTop + laneHeight);
        }
      }
      ctx.stroke();

      // Waveform bars
      const barStep = Math.max(2, Math.floor(2.4 * dpr));
      const barWidth = Math.max(1, barStep * 0.72);
      const maxAmp = laneHeight * 0.44;
      const peaksLen = peaks.length;

      for (let x = 0; x < width; x += barStep) {
        const t = currentTime + (x - centerX) / pxPerSec;
        if (t < 0 || t > duration) continue;
        const idx = clamp(Math.floor((t / duration) * peaksLen), 0, peaksLen - 1);
        const amp = peaks[idx] * maxAmp;
        ctx.fillStyle = x < centerX ? colorDim : color;
        ctx.fillRect(x, midY - amp, barWidth, amp * 2);
      }

      // 8 Color-coded Hot Cue markers
      (state.hotCues || []).forEach((cueTime, idx) => {
        if (!Number.isFinite(cueTime)) return;
        const cx = centerX + (cueTime - currentTime) * pxPerSec;
        if (cx < -10 || cx > width + 10) return;
        const cueColor = CUE_COLORS[idx] || '#FFD54F';
        ctx.strokeStyle = cueColor;
        ctx.lineWidth = Math.max(1.2, dpr);
        ctx.beginPath();
        ctx.moveTo(cx, yTop);
        ctx.lineTo(cx, yTop + laneHeight);
        ctx.stroke();
        ctx.fillStyle = cueColor;
        ctx.fillRect(cx, yTop, 10 * dpr, 9 * dpr);
        ctx.fillStyle = '#0A0A0A';
        ctx.font = `bold ${7 * dpr}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), cx + 5 * dpr, yTop + 4.5 * dpr);
      });
    };

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      const dpr = window.devicePixelRatio || 1;
      const halfH = h * 0.5;

      // Pure pitch-black VirtualDJ waveform strip
      ctx.fillStyle = '#090B0D';
      ctx.fillRect(0, 0, w, h);

      drawDeckWave('A', statesRef.current.A, 0, halfH, '#1A9AD6', 'rgba(26, 154, 214, 0.36)', w, dpr);
      drawDeckWave('B', statesRef.current.B, halfH, halfH, '#CC3636', 'rgba(204, 54, 54, 0.36)', w, dpr);

      // Clean white vertical center playhead line
      const cx = w * 0.5;
      ctx.fillStyle = '#D8DCE0';
      ctx.fillRect(cx - 0.75 * dpr, 0, Math.max(1.5, 1.5 * dpr), h);

      // Top & middle white downward triangle markers (exact VirtualDJ look)
      const triW = 4.2 * dpr;
      const triH = 5.5 * dpr;
      ctx.fillStyle = '#E6E9EC';

      // Top marker at upper lane center-ish (matching screenshot)
      const y1 = halfH * 0.28;
      ctx.beginPath();
      ctx.moveTo(cx - triW, y1);
      ctx.lineTo(cx + triW, y1);
      ctx.lineTo(cx, y1 + triH);
      ctx.closePath();
      ctx.fill();

      // Middle marker at lane split
      const y2 = halfH + 3 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx - triW, y2);
      ctx.lineTo(cx + triW, y2);
      ctx.lineTo(cx, y2 + triH);
      ctx.closePath();
      ctx.fill();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [engineRef]);

  const handlePointerDown = (e) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    const rect = canvas.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    const deckId = relY < rect.height / 2 ? 'A' : 'B';
    const deck = engine.getDeck(deckId);
    if (!deck || !deck.track) return;

    engine.ensureResumed();
    const relX = e.clientX - rect.left;
    const pxPerSec = rect.width / WINDOW_SECONDS;
    const timeDelta = (relX - rect.width * 0.5) / pxPerSec;

    dragRef.current = {
      startX: e.clientX,
      startTime: deck.currentTime,
      pxPerSec,
      moved: false,
    };

    const onMove = (ev) => {
      if (!dragRef.current) return;
      const dx = dragRef.current.startX - ev.clientX;
      if (Math.abs(dx) > 2) dragRef.current.moved = true;
      deck.seek(dragRef.current.startTime + dx / dragRef.current.pxPerSec);
    };

    const onUp = () => {
      if (dragRef.current && !dragRef.current.moved) {
        deck.seek(dragRef.current.startTime + timeDelta);
      }
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Live beatgrid phase offset between Deck A & B (PRO layout)
  const phaseDiffPct = (() => {
    if (!showPhaseMeter || !deckAState.track || !deckBState.track) return 0;
    const bpmA = (deckAState.baseBpm || 124) * (deckAState.playbackRate || 1);
    const bpmB = (deckBState.baseBpm || 124) * (deckBState.playbackRate || 1);
    const spbA = 60 / bpmA;
    const spbB = 60 / bpmB;
    const pA = (((deckAState.currentTime - (deckAState.beatOffset || 0)) % spbA) + spbA) % spbA / spbA;
    const pB = (((deckBState.currentTime - (deckBState.beatOffset || 0)) % spbB) + spbB) % spbB / spbB;
    let diff = pA - pB;
    if (diff > 0.5) diff -= 1;
    if (diff < -0.5) diff += 1;
    return diff; // -0.5 .. +0.5
  })();

  return (
    <div className="shrink-0 w-full flex flex-col">
      <div
        className="w-full bg-[#090B0D] border-b border-[#202224] relative overflow-hidden"
        style={{ height: `${height}px` }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          className="w-full h-full block cursor-ew-resize"
          title="Click or drag Deck A (top, cyan) or Deck B (bottom, red) waveform to seek"
        />
      </div>

      {/* PRO Beatgrid Phase Alignment Meter */}
      {showPhaseMeter && (
        <div className="h-[14px] w-full bg-[#121416] border-b border-[#242628] flex items-center justify-center gap-2 px-4 text-[8px] font-mono">
          <span className="text-[#1A9AD6] font-bold">PHASE A</span>
          <div className="relative w-[220px] h-[6px] rounded-full bg-[#090B0D] border border-[#2C3034]">
            <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[1.5px] bg-white/75" />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-[10px] h-[6px] rounded-full transition-all duration-75"
              style={{
                left: `calc(${(0.5 + phaseDiffPct) * 100}% - 5px)`,
                backgroundColor: Math.abs(phaseDiffPct) < 0.06 ? '#22C55E' : '#F59E0B',
              }}
            />
          </div>
          <span className="text-[#CC3636] font-bold">PHASE B</span>
        </div>
      )}
    </div>
  );
}
