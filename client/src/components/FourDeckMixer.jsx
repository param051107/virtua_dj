import { Headphones } from 'lucide-react';
import RotaryKnob from './RotaryKnob';
import { clamp } from '../utils/format';

const DECK_META = [
  { id: 'A', color: '#00A8E8' },
  { id: 'B', color: '#E53935' },
  { id: 'C', color: '#FF9800' },
  { id: 'D', color: '#00E676' },
];

export default function FourDeckMixer({
  volumes,
  trims,
  pflStates,
  xfAssigns,
  crossfader,
  onVolumeChange,
  onTrimChange,
  onTogglePfl,
  onChangeAssign,
  onCrossfaderChange,
}) {
  const xfNorm = (crossfader + 1) * 0.5;

  const handleFaderDown = (deckId) => (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const apply = (clientY) => {
      const frac = 1 - clamp((clientY - rect.top) / rect.height, 0, 1);
      onVolumeChange(deckId, Math.round(frac * 100) / 100);
    };
    apply(e.clientY);
    const onMove = (ev) => apply(ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleCrossfaderDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const apply = (clientX) => {
      const frac = clamp((clientX - rect.left) / rect.width, 0, 1);
      onCrossfaderChange(Math.round((frac * 2 - 1) * 100) / 100);
    };
    apply(e.clientX);
    const onMove = (ev) => apply(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside className="vdj-deck-surface rounded-[2px] w-[264px] shrink-0 flex flex-col justify-between p-2 gap-1.5 h-full">
      <div className="text-center text-[9px] font-bold uppercase tracking-widest text-[#B8BCC0] border-b border-[#242628] pb-1">
        4-Channel Mixer
      </div>

      {/* 4 Channel Columns: A | B | C | D */}
      <div className="flex-1 grid grid-cols-4 gap-1 min-h-0">
        {DECK_META.map(({ id, color }) => {
          const vol = volumes[id] ?? 0.8;
          const trim = trims[id] ?? 0;
          const pfl = Boolean(pflStates[id]);
          const assign = xfAssigns[id] || (id === 'A' ? 'A' : id === 'B' ? 'B' : 'THRU');

          return (
            <div key={id} className="flex flex-col items-center justify-between gap-1 h-full bg-[#2B2D2F]/60 rounded-[2px] py-1 px-0.5 border border-[#232527]">
              <span className="text-[10px] font-black leading-none" style={{ color }}>
                {id}
              </span>

              <RotaryKnob
                label="GAIN"
                value={trim}
                min={-1}
                max={1}
                defaultValue={0}
                bipolar={true}
                size={20}
                accentColor={color}
                onChange={(v) => onTrimChange(id, v)}
              />

              {/* Crossfader Assignment Toggle: A / B / THRU */}
              <div className="flex items-center gap-[1px] w-full justify-center">
                {['A', 'B', 'THRU'].map((opt) => {
                  const active = assign === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => onChangeAssign(id, opt)}
                      className="px-[3px] h-[14px] rounded-[1px] text-[6.5px] font-bold border cursor-pointer"
                      style={{
                        backgroundColor: active ? color : '#1B1D1F',
                        borderColor: active ? color : '#34373A',
                        color: active ? '#0A0A0A' : '#9AA0A6',
                      }}
                      title={`Assign Deck ${id} to crossfader ${opt}`}
                    >
                      {opt === 'THRU' ? 'T' : opt}
                    </button>
                  );
                })}
              </div>

              {/* Channel Volume Fader */}
              <div
                onPointerDown={handleFaderDown(id)}
                onDoubleClick={() => onVolumeChange(id, 0.85)}
                className="relative flex-1 min-h-[76px] w-[24px] flex items-center justify-center cursor-ns-resize select-none"
                title={`Deck ${id} volume: ${Math.round(vol * 100)}%`}
              >
                <div className="w-[4px] h-[calc(100%-6px)] rounded-full bg-[#141516] border border-[#242628] relative overflow-hidden">
                  <div
                    className="absolute bottom-0 left-0 right-0"
                    style={{ height: `${vol * 100}%`, backgroundColor: color }}
                  />
                </div>
                <div
                  className="vdj-fader-cap absolute left-1/2 -translate-x-1/2 w-[22px] h-[12px] rounded-[2px] pointer-events-none flex items-center justify-center"
                  style={{ bottom: `calc(${vol * 100}% - ${vol * 12}px)` }}
                >
                  <span className="w-full h-[1.5px]" style={{ backgroundColor: color }} />
                </div>
              </div>

              {/* Pre-Fader Headphone Cue Button */}
              <button
                type="button"
                onClick={() => onTogglePfl(id)}
                className="w-[26px] h-[20px] rounded-[2px] border flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: pfl ? color : '#1E2022',
                  borderColor: pfl ? color : '#35383B',
                  color: pfl ? '#0A0A0A' : '#9AA0A6',
                }}
                title={`Pre-Cue Deck ${id} in Headphones (PFL)`}
              >
                <Headphones className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Horizontal Crossfader */}
      <div className="flex items-center gap-2 px-2 pt-1 shrink-0">
        <span className="text-[9.5px] font-black text-[#00A8E8]">A</span>
        <div
          onPointerDown={handleCrossfaderDown}
          onDoubleClick={() => onCrossfaderChange(0)}
          className="relative flex-1 h-[20px] flex items-center cursor-ew-resize select-none"
        >
          <div className="w-full h-[5px] rounded-full bg-[#151617] border border-[#222426] relative overflow-hidden">
            <div className="absolute left-0 top-0 bottom-0" style={{ width: `${xfNorm * 100}%`, backgroundColor: '#00A8E8' }} />
            <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[1px] bg-white/30" />
          </div>
          <div
            className="vdj-crossfader-cap absolute top-1/2 -translate-y-1/2 w-[14px] h-[20px] rounded-[2px] pointer-events-none"
            style={{ left: `calc(${xfNorm * 100}% - ${xfNorm * 14}px)` }}
          />
        </div>
        <span className="text-[9.5px] font-black text-[#E53935]">B</span>
      </div>
    </aside>
  );
}
