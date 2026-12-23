import { useEffect, useRef } from 'react';
import WaveSurfer from 'wavesurfer.js';

export default function OverviewWaveform({
  peaks,
  duration,
  currentTime,
  accentColor,
  onSeek,
  loopActive,
  loopStart,
  loopLength,
}) {
  const containerRef = useRef(null);
  const wsRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ws = WaveSurfer.create({
      container: el,
      height: 18,
      waveColor: 'rgba(255,255,255,0.22)',
      progressColor: accentColor,
      cursorColor: '#FFFFFF',
      cursorWidth: 1,
      barWidth: 2,
      barGap: 1,
      barRadius: 1,
      normalize: true,
      interact: false,
      fillParent: true,
    });

    wsRef.current = ws;

    return () => {
      try {
        ws.destroy();
      } catch {
        // ignore unmount issues in StrictMode
      }
      wsRef.current = null;
    };
  }, [accentColor]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !peaks || !peaks.length || !duration || duration <= 0) return;
    try {
      // Load pre-computed peaks into WaveSurfer without re-fetching audio
      ws.load('', [Array.from(peaks)], duration);
    } catch {
      // Fallback safely if peaks format isn't ready
    }
  }, [peaks, duration]);

  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const loopLeft = duration > 0 && loopActive ? (loopStart / duration) * 100 : 0;
  const loopWidth = duration > 0 && loopActive ? (loopLength / duration) * 100 : 0;

  const handleClick = (e) => {
    if (!duration || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek?.(frac * duration);
  };

  return (
    <div
      onClick={handleClick}
      className="relative h-[20px] w-full bg-[#101010] border border-[#2E2E2E] rounded-[2px] overflow-hidden cursor-pointer"
      title="Full track overview (WaveSurfer) — click anywhere to jump"
    >
      <div ref={containerRef} className="w-full h-full opacity-90 pointer-events-none" />
      {/* Loop region overlay */}
      {loopActive && loopWidth > 0 && (
        <div
          className="absolute top-0 bottom-0 pointer-events-none border-x"
          style={{
            left: `${Math.min(100, loopLeft)}%`,
            width: `${Math.min(100 - loopLeft, loopWidth)}%`,
            backgroundColor: `${accentColor}33`,
            borderColor: accentColor,
          }}
        />
      )}
      {/* Played progress marker */}
      {duration > 0 && (
        <div
          className="absolute top-0 bottom-0 w-[1.5px] bg-white pointer-events-none shadow-[0_0_4px_#fff]"
          style={{ left: `${progress * 100}%` }}
        />
      )}
    </div>
  );
}
