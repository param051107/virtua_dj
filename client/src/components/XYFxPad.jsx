import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { clamp } from '../utils/format';

export default function XYFxPad({ isOpen, onClose, onApplyXY, onResetXY }) {
  const [target, setTarget] = useState('BOTH'); // 'A' | 'B' | 'BOTH'
  const [pos, setPos] = useState({ x: 0.5, y: 0.0 }); // x: filter (-1..1), y: echo (0..1)
  const [dragging, setDragging] = useState(false);
  const canvasRef = useRef(null);
  const trailRef = useRef([]);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = 'rgba(10, 12, 16, 0.25)';
      ctx.fillRect(0, 0, w, h);

      // Grid lines
      ctx.strokeStyle = 'rgba(0, 168, 232, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo((w / 4) * i, 0);
        ctx.lineTo((w / 4) * i, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, (h / 4) * i);
        ctx.lineTo(w, (h / 4) * i);
        ctx.stroke();
      }

      // Draw glowing neon trail
      const trail = trailRef.current;
      if (trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(trail[0].x * w, (1 - trail[0].y) * h);
        for (let i = 1; i < trail.length; i++) {
          ctx.lineTo(trail[i].x * w, (1 - trail[i].y) * h);
        }
        ctx.strokeStyle = '#00A8E8';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#00A8E8';
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      if (trail.length > 18) trail.shift();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen]);

  if (!isOpen) return null;

  const updateFromEvent = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const y = 1 - clamp((e.clientY - rect.top) / rect.height, 0, 1);
    setPos({ x, y });
    trailRef.current.push({ x, y });
    onApplyXY?.(target, x * 2 - 1, y);
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    updateFromEvent(e);
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    updateFromEvent(e);
  };

  const handlePointerUp = (e) => {
    if (!dragging) return;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    setDragging(false);
    setPos({ x: 0.5, y: 0 });
    trailRef.current = [];
    onResetXY?.(target);
  };

  return (
    <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 w-[300px] rounded-md bg-[#16181A] border border-[#00A8E8] shadow-[0_0_28px_rgba(0,168,232,0.4)] overflow-hidden select-none">
      {/* Header */}
      <div className="h-[30px] px-2.5 bg-[#1E2124] border-b border-[#2F3338] flex items-center justify-between">
        <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#7DD3FC]">
          XY FX Pad
        </span>
        <div className="flex items-center gap-1">
          {['A', 'BOTH', 'B'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTarget(t)}
              className="px-1.5 h-[18px] rounded-[2px] text-[8px] font-bold cursor-pointer"
              style={{
                backgroundColor: target === t ? (t === 'B' ? '#E53935' : '#00A8E8') : '#2A2E33',
                color: target === t ? '#0A0A0A' : '#CCCCCC',
              }}
            >
              {t}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="ml-1 text-[#999999] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive XY Grid */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative w-full h-[185px] cursor-crosshair touch-none bg-[#0A0C10]"
      >
        <canvas ref={canvasRef} width={300} height={185} className="w-full h-full block" />

        {/* Crosshair Labels */}
        <span className="absolute left-2 top-1.5 text-[8px] font-bold uppercase text-[#E53935]/85 pointer-events-none">
          ECHO MAX
        </span>
        <span className="absolute left-2 bottom-1.5 text-[8px] font-bold uppercase text-[#00A8E8]/85 pointer-events-none">
          LPF
        </span>
        <span className="absolute right-2 bottom-1.5 text-[8px] font-bold uppercase text-[#00A8E8]/85 pointer-events-none">
          HPF
        </span>

        {/* Neon Cursor Puck */}
        <div
          className="absolute w-5 h-5 rounded-full border-2 border-white -translate-x-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-75"
          style={{
            left: `${pos.x * 100}%`,
            top: `${(1 - pos.y) * 100}%`,
            backgroundColor: dragging ? '#E53935' : '#00A8E8',
            boxShadow: dragging
              ? '0 0 18px #E53935, 0 0 6px #FFFFFF'
              : '0 0 12px #00A8E8',
          }}
        />
      </div>

      <div className="px-2.5 py-1 bg-[#121417] border-t border-[#24272B] flex items-center justify-between text-[9px] font-mono text-[#9AA0A6]">
        <span>FILTER: {(pos.x * 2 - 1).toFixed(2)}</span>
        <span>ECHO: {Math.round(pos.y * 100)}%</span>
        <span className="text-[#6E7277]">Release = Bypass</span>
      </div>
    </div>
  );
}
