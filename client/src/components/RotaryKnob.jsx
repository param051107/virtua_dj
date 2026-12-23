import { useRef, useState } from 'react';
import { clamp } from '../utils/format';

export default function RotaryKnob({
  label,
  subLabel,
  labelPosition = 'bottom', // 'bottom' | 'right'
  value = 0,
  min = -1,
  max = 1,
  defaultValue = 0,
  bipolar = true,
  size = 30,
  accentColor = '#00A8E8',
  onChange,
  title,
  centerIcon = null,
}) {
  const dragRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const norm = clamp((value - min) / (max - min), 0, 1);
  const startAngle = -135;
  const endAngle = 135;
  const angle = startAngle + norm * (endAngle - startAngle);
  const isModified = Math.abs(value - defaultValue) > 0.03;

  const viewSize = size + 10;
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const radius = size * 0.48;

  const polarToCartesian = (r, deg) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  };

  const describeArc = (r, a1, a2) => {
    const from = Math.min(a1, a2);
    const to = Math.max(a1, a2);
    if (to - from < 1) return '';
    const start = polarToCartesian(r, to);
    const end = polarToCartesian(r, from);
    const largeArc = to - from <= 180 ? '0' : '1';
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
  };

  const trackPath = describeArc(radius, startAngle, endAngle);
  const zeroNorm = clamp((defaultValue - min) / (max - min), 0, 1);
  const zeroAngle = startAngle + zeroNorm * (endAngle - startAngle);
  const activePath = bipolar
    ? describeArc(radius, zeroAngle, angle)
    : describeArc(radius, startAngle, angle);

  // 11 subtle LED dots around the outer arc
  const ledDots = Array.from({ length: 11 }).map((_, i) => {
    const frac = i / 10;
    const dotAngle = startAngle + frac * (endAngle - startAngle);
    const pos = polarToCartesian(radius, dotAngle);
    const lit = bipolar
      ? norm >= zeroNorm
        ? frac >= zeroNorm - 0.02 && frac <= norm + 0.02 && isModified
        : frac <= zeroNorm + 0.02 && frac >= norm - 0.02 && isModified
      : frac <= norm + 0.01 && norm > 0.03;
    return { x: pos.x, y: pos.y, lit, i };
  });

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
    dragRef.current = { startY: e.clientY, startVal: value };

    const handleMove = (ev) => {
      if (!dragRef.current) return;
      const dy = dragRef.current.startY - ev.clientY;
      const range = max - min;
      const sensitivity = ev.shiftKey ? 280 : 120;
      const next = clamp(dragRef.current.startVal + (dy / sensitivity) * range, min, max);
      onChange?.(next);
    };

    const handleUp = () => {
      setDragging(false);
      dragRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleDoubleClick = (e) => {
    e.preventDefault();
    onChange?.(defaultValue);
  };

  const displayPercent = bipolar
    ? `${value >= 0 ? '+' : ''}${Math.round(value * 100)}%`
    : `${Math.round(norm * 100)}%`;

  const knobElement = (
    <div
      onPointerDown={handlePointerDown}
      onDoubleClick={handleDoubleClick}
      className={`relative cursor-ns-resize rounded-full flex items-center justify-center shrink-0 transition-transform duration-150 ${
        dragging ? 'scale-105' : 'hover:scale-[1.03]'
      }`}
      style={{ width: viewSize, height: viewSize }}
    >
      {/* Outer SVG LED Arc */}
      <svg
        width={viewSize}
        height={viewSize}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        className="absolute inset-0 pointer-events-none"
      >
        <path
          d={trackPath}
          fill="none"
          stroke="rgba(0,0,0,0.8)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {ledDots.map((dot) => (
          <circle
            key={dot.i}
            cx={dot.x}
            cy={dot.y}
            r={dot.lit ? 1.15 : 0.75}
            fill={dot.lit ? accentColor : 'rgba(255,255,255,0.16)'}
            style={{
              filter: dot.lit ? `drop-shadow(0 0 2.5px ${accentColor})` : 'none',
            }}
          />
        ))}
        {activePath && isModified && (
          <path
            d={activePath}
            fill="none"
            stroke={accentColor}
            strokeWidth="2"
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 3px ${accentColor})`,
            }}
          />
        )}
      </svg>

      {/* Dark brushed metallic knob cap */}
      <div
        className="rounded-full relative border border-black/90 flex items-center justify-center shadow-[0_3px_6px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.22)]"
        style={{
          width: size * 0.74,
          height: size * 0.74,
          background:
            'radial-gradient(circle at 32% 26%, #4A4F57 0%, #26292E 52%, #131518 100%)',
          transform: centerIcon ? 'none' : `rotate(${angle}deg)`,
        }}
      >
        {centerIcon ? (
          <div className="pointer-events-none opacity-85">{centerIcon}</div>
        ) : (
          <span
            className="absolute left-1/2 -translate-x-1/2 rounded-full"
            style={{
              top: 2,
              width: 2,
              height: Math.max(5, size * 0.28),
              backgroundColor: isModified ? accentColor : '#ECEEF1',
              boxShadow: isModified ? `0 0 5px ${accentColor}` : 'none',
            }}
          />
        )}
      </div>
    </div>
  );

  if (labelPosition === 'right') {
    return (
      <div
        className="flex items-center gap-1 select-none"
        title={title || `${label}: ${displayPercent} (drag vertically, double-click to reset)`}
      >
        {knobElement}
        <div className="flex flex-col leading-none">
          {label && (
            <span className="text-[8px] font-bold tracking-wider text-[var(--text-secondary)] uppercase whitespace-nowrap">
              {label}
            </span>
          )}
          {subLabel && (
            <span className="text-[7px] font-medium tracking-wider text-white/40 uppercase whitespace-nowrap mt-0.5">
              {subLabel}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col items-center gap-0.5 select-none"
      title={title || `${label}: ${displayPercent} (drag vertically, double-click to reset)`}
    >
      {knobElement}
      {label && (
        <span className="text-[8px] font-bold tracking-wider text-[var(--text-secondary)] leading-none uppercase whitespace-nowrap">
          {label}
        </span>
      )}
      {subLabel && (
        <span className="text-[7px] font-medium tracking-wider text-white/40 leading-none uppercase whitespace-nowrap">
          {subLabel}
        </span>
      )}
    </div>
  );
}
