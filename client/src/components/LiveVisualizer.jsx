import { useEffect, useRef, useState } from 'react';
import { Maximize2, Mic2, Loader2 } from 'lucide-react';
import { fetchSyncedLyrics } from '../utils/api';

const MODES = [
  { id: 'spectrum', label: 'Neon' },
  { id: 'tunnel', label: 'Laser' },
  { id: 'ring', label: 'Bass' },
  { id: 'lyrics', label: 'LYRICS' },
];

export default function LiveVisualizer({ engineRef, activeDeckState }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const activeLineRef = useRef(null);
  const [mode, setMode] = useState('spectrum');
  const modeRef = useRef(mode);

  const [lyricsData, setLyricsData] = useState({ found: false, synced: [], plain: '' });
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const lastFetchedTrackRef = useRef('');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // Fetch synced LRC lyrics automatically for crossfader-dominant deck when LYRICS mode is active
  useEffect(() => {
    if (mode !== 'lyrics' || !activeDeckState?.track) return;
    const key = `${activeDeckState.track.id || ''}::${activeDeckState.track.title || ''}`;
    if (key === lastFetchedTrackRef.current) return;
    lastFetchedTrackRef.current = key;

    setLyricsLoading(true);
    setLyricsData({ found: false, synced: [], plain: '' });
    fetchSyncedLyrics({
      title: activeDeckState.track.title,
      artist: activeDeckState.track.artist || '',
      duration: activeDeckState.duration || activeDeckState.track.duration_seconds || null,
    })
      .then((data) => {
        setLyricsData(data || { found: false, synced: [], plain: '' });
      })
      .catch(() => {
        setLyricsData({ found: false, synced: [], plain: '' });
      })
      .finally(() => setLyricsLoading(false));
  }, [mode, activeDeckState?.track, activeDeckState?.duration]);

  // Find currently active synced lyric line index
  const currentTime = activeDeckState?.currentTime || 0;
  const activeLineIdx = (() => {
    if (!lyricsData.synced?.length) return -1;
    let idx = 0;
    for (let i = 0; i < lyricsData.synced.length; i++) {
      if (lyricsData.synced[i].time <= currentTime + 0.15) idx = i;
      else break;
    }
    return idx;
  })();

  useEffect(() => {
    if (mode === 'lyrics' && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeLineIdx, mode]);

  useEffect(() => {
    if (mode === 'lyrics') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = 0;
    let t = 0;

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

    const draw = () => {
      t += 0.025;
      const w = canvas.width;
      const h = canvas.height;
      const dpr = window.devicePixelRatio || 1;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const freq = engineRef.current?.getMasterFreqData() || new Uint8Array(128);

      let bassSum = 0;
      for (let i = 0; i < 8; i++) bassSum += freq[i];
      const bass = bassSum / (8 * 255);

      ctx.fillStyle = modeRef.current === 'tunnel' ? 'rgba(6, 8, 12, 0.25)' : 'rgba(6, 8, 12, 0.86)';
      ctx.fillRect(0, 0, w, h);

      if (modeRef.current === 'spectrum') {
        const bars = 40;
        const barW = w / bars;
        for (let i = 0; i < bars; i++) {
          const val = freq[Math.min(freq.length - 1, Math.floor((i / bars) * 64))] / 255;
          const bh = Math.max(3 * dpr, val * h * 0.82);
          const x = i * barW;
          const grad = ctx.createLinearGradient(0, h, 0, h - bh);
          if (i < bars / 2) {
            grad.addColorStop(0, '#00A8E8');
            grad.addColorStop(1, '#7DD3FC');
          } else {
            grad.addColorStop(0, '#E53935');
            grad.addColorStop(1, '#FF8A80');
          }
          ctx.fillStyle = grad;
          ctx.fillRect(x + 1, h - bh, Math.max(1, barW - 2.2), bh);
        }
      } else if (modeRef.current === 'tunnel') {
        const rings = 9;
        for (let i = 0; i < rings; i++) {
          const progress = (t * 0.55 + i / rings) % 1;
          const radius = progress * Math.hypot(cx, cy) * (0.9 + bass * 0.45);
          ctx.strokeStyle =
            i % 2 === 0
              ? `rgba(0, 168, 232, ${1 - progress})`
              : `rgba(229, 57, 53, ${1 - progress})`;
          ctx.lineWidth = (1.5 + progress * 3 + bass * 2) * dpr;
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(2, radius), 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2 + t * 0.4;
          ctx.strokeStyle = `rgba(255,255,255,${0.08 + bass * 0.28})`;
          ctx.lineWidth = dpr;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(ang) * w, cy + Math.sin(ang) * h);
          ctx.stroke();
        }
      } else {
        const baseR = Math.min(w, h) * 0.22 + bass * Math.min(w, h) * 0.14;
        const pts = 64;
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const idx = i % pts;
          const ang = (idx / pts) * Math.PI * 2 + t * 0.3;
          const mag = (freq[idx % 48] / 255) * Math.min(w, h) * 0.22;
          const r = baseR + mag;
          const x = cx + Math.cos(ang) * r;
          const y = cy + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = bass > 0.55 ? '#E53935' : '#00A8E8';
        ctx.lineWidth = (2.5 + bass * 3) * dpr;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 12 * dpr;
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(4, baseR * 0.55), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0, 168, 232, ${0.18 + bass * 0.55})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [engineRef, mode]);

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex-1 flex flex-col bg-[#06080C] border border-[#222426] rounded-[2px] overflow-hidden relative min-h-[140px]"
    >
      {mode === 'lyrics' ? (
        <div className="flex-1 overflow-y-auto px-3 py-3 text-center flex flex-col gap-2 bg-gradient-to-b from-[#070A10] via-[#0B0F18] to-[#070A10]">
          {!activeDeckState?.track ? (
            <div className="h-full flex flex-col items-center justify-center text-[#777777] text-[10.5px] gap-1.5">
              <Mic2 className="w-6 h-6 opacity-40" />
              <span>Load a track to view live synced karaoke lyrics</span>
            </div>
          ) : lyricsLoading ? (
            <div className="h-full flex flex-col items-center justify-center text-[#9CA3AF] text-[10.5px] gap-1.5">
              <Loader2 className="w-4 h-4 animate-spin text-[#00A8E8]" />
              <span>Fetching synced lyrics...</span>
            </div>
          ) : lyricsData.synced?.length > 0 ? (
            lyricsData.synced.map((line, i) => {
              const isCurrent = i === activeLineIdx;
              return (
                <div
                  key={`${i}-${line.time}`}
                  ref={isCurrent ? activeLineRef : null}
                  className={`transition-all duration-200 px-1 leading-snug ${
                    isCurrent
                      ? 'text-[12.5px] font-black text-white drop-shadow-[0_0_8px_rgba(0,168,232,0.9)] scale-[1.03]'
                      : i < activeLineIdx
                      ? 'text-[9.5px] text-white/35'
                      : 'text-[10px] text-white/60'
                  }`}
                >
                  {line.text}
                </div>
              );
            })
          ) : lyricsData.plain ? (
            <pre className="whitespace-pre-wrap text-[10px] text-white/75 font-sans leading-relaxed">
              {lyricsData.plain}
            </pre>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-[#777777] text-[10px] gap-1">
              <Mic2 className="w-5 h-5 opacity-40" />
              <span>No synced lyrics found for "{activeDeckState.track.title}"</span>
            </div>
          )}
        </div>
      ) : (
        <canvas ref={canvasRef} className="flex-1 w-full h-full block" />
      )}

      {/* Bottom mode overlay controls */}
      <div className="h-[24px] px-1.5 bg-[#121417]/90 border-t border-[#23262A] flex items-center justify-between gap-1 shrink-0">
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className="px-1.5 h-[16px] rounded-[2px] text-[7.5px] font-bold uppercase tracking-tight cursor-pointer whitespace-nowrap flex items-center gap-0.5"
                style={{
                  backgroundColor: active
                    ? m.id === 'lyrics'
                      ? '#22C55E'
                      : '#00A8E8'
                    : '#1E2124',
                  color: active ? '#0A0A0A' : '#A8ACB0',
                }}
              >
                {m.id === 'lyrics' && <Mic2 className="w-2 h-2" />}
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleFullscreen}
          className="w-[18px] h-[16px] rounded-[2px] bg-[#1E2124] hover:bg-[#32363B] flex items-center justify-center text-[#CCCCCC] cursor-pointer shrink-0"
          title="Fullscreen Visualizer / Lyrics"
        >
          <Maximize2 className="w-2.5 h-2.5" />
        </button>
      </div>
    </div>
  );
}
