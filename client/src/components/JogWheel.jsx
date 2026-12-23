import { useEffect, useRef, useState } from 'react';
import { Hand } from 'lucide-react';
import { formatTime } from '../utils/format';

export default function JogWheel({
  deckId,
  accentColor,
  isPlaying,
  isLoading = false,
  hasTrack,
  currentTime = 0,
  duration = 0,
  playbackRate = 1,
  thumbnail,
  clubMode = false,
  bassEnergy = 0,
  onScrubStart,
  onScrubDelta,
  onScrubEnd,
}) {
  const wheelRef = useRef(null);
  const [angle, setAngle] = useState(0);
  const dragRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [vinylMode, setVinylMode] = useState(true);

  // Smooth 33.3 RPM = 200 deg/sec rotation
  useEffect(() => {
    if (!hasTrack) {
      setAngle(0);
      return;
    }
    setAngle((currentTime * 200) % 360);
  }, [currentTime, hasTrack]);

  const handlePointerDown = (e) => {
    if (!hasTrack || e.button !== 0) return;
    const wheel = wheelRef.current;
    if (!wheel) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = wheel.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);

    setIsDragging(true);
    dragRef.current = { cx, cy, lastAngle: startAngle };
    onScrubStart?.();

    const handleMove = (ev) => {
      if (!dragRef.current) return;
      const a = Math.atan2(ev.clientY - dragRef.current.cy, ev.clientX - dragRef.current.cx);
      let delta = a - dragRef.current.lastAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      dragRef.current.lastAngle = a;
      onScrubDelta?.((delta / (Math.PI * 2)) * 1.8);
    };

    const handleUp = () => {
      setIsDragging(false);
      dragRef.current = null;
      onScrubEnd?.();
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // High-precision sharp strobe dot rings
  const makeDots = (count, radius, size, offset = 0, opacity = 0.95) =>
    Array.from({ length: count }).map((_, i) => {
      const rad = (((i + offset) / count) * 360 * Math.PI) / 180;
      return {
        x: 50 + radius * Math.cos(rad),
        y: 50 + radius * Math.sin(rad),
        r: size,
        opacity,
        key: `${radius}-${i}`,
      };
    });

  const strobeRings = [
    ...makeDots(72, 48.2, 0.56, 0, 0.96),
    ...makeDots(72, 46.5, 0.42, 0.5, 0.78),
  ];

  const tonearmDeg = hasTrack ? (isPlaying ? 20 : 12) : 0;
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const remainSec = Math.max(0, duration - currentTime);

  // Center OLED ring math
  const oledR = 42;
  const oledCirc = 2 * Math.PI * oledR;
  const oledDashOffset = oledCirc * (1 - progress);

  const pulseScale = clubMode && isPlaying ? 1 + bassEnergy * 0.14 : 1;
  const neonGlow =
    clubMode && isPlaying
      ? `0 0 ${14 + bassEnergy * 30}px ${accentColor}, 0 0 ${5 + bassEnergy * 16}px ${accentColor}`
      : undefined;

  return (
    <div className="relative flex items-center justify-center w-[178px] h-[178px] xl:w-[190px] xl:h-[190px] select-none shrink-0">
      {/* Bass-reactive Club Vibe neon pulse ring */}
      {clubMode && (
        <div
          className="absolute -inset-[5px] rounded-full pointer-events-none transition-transform duration-75"
          style={{
            border: `2.5px solid ${accentColor}`,
            opacity: isPlaying ? 0.35 + bassEnergy * 0.65 : 0.2,
            transform: `scale(${pulseScale})`,
            boxShadow: neonGlow,
          }}
        />
      )}

      {/* Animated buffering ring while streaming track loads */}
      {isLoading && (
        <svg
          viewBox="0 0 100 100"
          className="absolute -inset-[3px] w-[calc(100%+6px)] h-[calc(100%+6px)] pointer-events-none vdj-buffering-ring z-20"
        >
          <circle
            cx="50"
            cy="50"
            r="48.5"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.8"
            strokeDasharray="65 240"
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 4px ${accentColor})` }}
          />
        </svg>
      )}

      {/* Touch / Scratch mode hand toggle */}
      <button
        type="button"
        onClick={() => setVinylMode((v) => !v)}
        className="absolute -left-[2px] top-[6px] z-20 w-[23px] h-[23px] rounded-full flex items-center justify-center border cursor-pointer transition-all duration-150 active:scale-90 shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
        style={{
          backgroundColor: vinylMode ? '#24272D' : '#141619',
          borderColor: vinylMode ? accentColor : 'rgba(255,255,255,0.14)',
          color: vinylMode ? accentColor : '#6A6E73',
        }}
        title={`Scratch mode: ${vinylMode ? 'ON' : 'OFF'} (Deck ${deckId})`}
      >
        <Hand className="w-3 h-3" />
      </button>

      {/* Machined outer platter housing */}
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        className={`relative w-full h-full rounded-full p-[10px] border border-black/85 shadow-[inset_0_2px_6px_rgba(255,255,255,0.08),0_6px_16px_rgba(0,0,0,0.75)] ${
          hasTrack ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        } ${isDragging ? 'brightness-110' : ''}`}
        style={{
          background:
            'radial-gradient(circle at 32% 28%, #343840 0%, #191B1F 66%, #0D0E10 100%)',
        }}
        title={hasTrack ? 'Drag platter to scratch / nudge playback' : 'Load a track to use platter'}
      >
        {/* Sharp dotted strobe rim */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ transform: `rotate(${angle * 0.25}deg)` }}
        >
          {strobeRings.map((dot) => (
            <circle
              key={dot.key}
              cx={dot.x}
              cy={dot.y}
              r={dot.r}
              fill="#F3F5F8"
              opacity={dot.opacity}
            />
          ))}
        </svg>

        {/* Rotating matte metallic platter + glowing outer beat-ring */}
        <div
          className="relative w-full h-full rounded-full overflow-hidden vdj-platter-stippled border-2 flex items-center justify-center shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)]"
          style={{
            borderColor: isPlaying ? accentColor : 'rgba(255,255,255,0.1)',
            transform: `rotate(${angle}deg)`,
            boxShadow: isPlaying
              ? `0 0 14px ${accentColor}77, inset 0 2px 10px rgba(0,0,0,0.8)`
              : 'inset 0 2px 10px rgba(0,0,0,0.8)',
          }}
        >
          {/* Thin machined concentric groove ring */}
          <div className="absolute inset-[11%] rounded-full border border-white/[0.08] pointer-events-none" />

          {/* Glowing 33.3 RPM beat position indicator needle */}
          <div
            className="absolute top-[3.5%] left-1/2 -translate-x-1/2 w-[3.5px] h-[14%] rounded-full"
            style={{
              backgroundColor: hasTrack ? accentColor : 'rgba(255,255,255,0.2)',
              boxShadow: hasTrack ? `0 0 8px ${accentColor}, 0 0 3px #FFFFFF` : 'none',
            }}
          />
        </div>

        {/* Stationary Center Circular OLED Display (artwork + progress ring + timer) */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative w-[48%] h-[48%] rounded-full bg-[#07080A] border border-white/15 shadow-[0_3px_12px_rgba(0,0,0,0.9),inset_0_2px_8px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col items-center justify-center">
            {thumbnail && (
              <>
                <img
                  src={thumbnail}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover opacity-50"
                  draggable={false}
                />
                <div className="absolute inset-0 bg-radial from-black/30 to-black/85" />
              </>
            )}

            {/* SVG Elapsed/Remaining Circular Ring */}
            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
            >
              <circle
                cx="50"
                cy="50"
                r={oledR}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="4"
              />
              {hasTrack && (
                <circle
                  cx="50"
                  cy="50"
                  r={oledR}
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="4"
                  strokeDasharray={oledCirc}
                  strokeDashoffset={oledDashOffset}
                  strokeLinecap="round"
                  style={{ filter: `drop-shadow(0 0 3px ${accentColor})` }}
                />
              )}
            </svg>

            {/* OLED Readout Text */}
            <div className="relative z-10 flex flex-col items-center leading-none gap-0.5">
              {hasTrack ? (
                <>
                  <span
                    className="text-[7px] font-black tracking-[0.16em] uppercase"
                    style={{ color: accentColor }}
                  >
                    {isLoading ? 'BUFFER' : `DECK ${deckId}`}
                  </span>
                  <span className="oled-num text-[10.5px] font-bold text-white drop-shadow">
                    -{formatTime(remainSec).slice(0, 5)}
                  </span>
                  {playbackRate !== 1 && (
                    <span className="oled-num text-[7px] text-white/75">
                      {playbackRate.toFixed(2)}x
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="font-black text-[10px] tracking-tight text-white/90">
                    <span className="text-[#E53935]">V</span>DJ
                  </span>
                  <span className="text-[6.5px] font-bold tracking-[0.18em] uppercase text-white/40 mt-0.5">
                    DECK {deckId}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sleek Brushed Metallic Tonearm */}
      <svg
        viewBox="0 0 64 190"
        className="absolute -right-[14px] top-[2px] h-[94%] w-[58px] pointer-events-none overflow-visible drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
      >
        <circle cx="44" cy="24" r="16" fill="#1E2025" stroke="#0C0D10" strokeWidth="1.5" />
        <circle cx="44" cy="24" r="10.5" fill="#2E3239" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <circle cx="44" cy="24" r="4" fill={isPlaying ? accentColor : '#15171A'} />

        <g
          style={{
            transformOrigin: '44px 24px',
            transform: `rotate(${tonearmDeg}deg)`,
            transition: 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <rect x="38" y="3" width="12" height="10" rx="2" fill="#4B5058" stroke="#0E0F12" strokeWidth="0.8" />
          <path
            d="M 44 24 C 44 65, 43 92, 33 128"
            fill="none"
            stroke="#9FA6B0"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M 44 24 C 44 65, 43 92, 33 128"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="0.9"
            strokeLinecap="round"
            opacity="0.55"
          />
          <g transform="translate(31, 128) rotate(22)">
            <rect x="-4" y="-2" width="8.5" height="20" rx="1" fill="#1E2126" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
            <rect x="-1.5" y="13" width="3" height="6" fill={accentColor} />
          </g>
        </g>
      </svg>
    </div>
  );
}
