import { useEffect, useState } from 'react';

const SEGMENTS = 12;

export default function VuMeter({ engineRef }) {
  const [levels, setLevels] = useState({ A: 0, B: 0 });

  useEffect(() => {
    let rafId = 0;
    let lastUpdate = 0;

    const loop = (now) => {
      if (now - lastUpdate > 45) {
        lastUpdate = now;
        const engine = engineRef.current;
        if (engine) {
          setLevels(engine.getVuLevels());
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [engineRef]);

  const renderColumn = (level, key) => {
    const litCount = Math.round(level * SEGMENTS);
    return (
      <div key={key} className="flex flex-col-reverse gap-[3px]">
        {Array.from({ length: SEGMENTS }).map((_, i) => {
          const isLit = i < litCount;
          let color = '#22C55E';
          if (i >= 10) color = '#E53935';
          else if (i >= 8) color = '#FACC15';

          return (
            <div
              key={i}
              className="w-[6px] h-[6px] rounded-full transition-opacity duration-75"
              style={{
                backgroundColor: isLit ? color : '#1B1D1F',
                border: '1px solid #111213',
                boxShadow: isLit ? `0 0 4px ${color}AA` : 'inset 0 1px 1px rgba(0,0,0,0.8)',
              }}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="w-[14px] h-[8px] rounded-[1px] bg-[#181A1B] border border-[#242628] flex items-center justify-center">
        <span className="w-0 h-0 border-l-[3px] border-r-[3px] border-t-[4px] border-l-transparent border-r-transparent border-t-[#8E9296]" />
      </div>
      <div className="flex items-end gap-[3px]">
        {renderColumn(levels.A, 'A')}
        {renderColumn(levels.B, 'B')}
      </div>
    </div>
  );
}
