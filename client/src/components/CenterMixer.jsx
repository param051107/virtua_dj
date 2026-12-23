import { useState } from 'react';
import { Headphones, Activity, Crosshair } from 'lucide-react';
import RotaryKnob from './RotaryKnob';
import VuMeter from './VuMeter';
import LiveVisualizer from './LiveVisualizer';
import { clamp } from '../utils/format';

function ChannelFader({ value, accentColor, onChange, label }) {
  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();

    const applyY = (clientY) => {
      const frac = 1 - clamp((clientY - rect.top) / rect.height, 0, 1);
      onChange(Math.round(frac * 100) / 100);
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

  return (
    <div
      onPointerDown={handlePointerDown}
      onDoubleClick={() => onChange(0.85)}
      className="relative h-full min-h-[120px] w-[30px] flex items-center justify-center cursor-ns-resize select-none"
      title={`Deck ${label} volume: ${Math.round(value * 100)}%`}
    >
      {/* Side Tick-Mark Scales */}
      <div className="absolute inset-y-2 left-0 right-0 flex flex-col justify-between pointer-events-none">
        {[0, 1, 2, 3, 4, 5, 6].map((t) => (
          <div key={t} className="flex items-center justify-between w-full">
            <span className="h-[1px] w-[4px] bg-white/20" />
            <span className="h-[1px] w-[4px] bg-white/20" />
          </div>
        ))}
      </div>

      {/* Thin glowing recessed slot */}
      <div className="w-[4px] h-[calc(100%-8px)] rounded-full bg-[#090A0D] border border-white/[0.08] relative overflow-hidden shadow-inner">
        <div
          className="absolute bottom-0 left-0 right-0 rounded-full"
          style={{
            height: `${value * 100}%`,
            backgroundColor: accentColor,
            boxShadow: `0 0 8px ${accentColor}`,
          }}
        />
      </div>

      {/* Sculpted dark-chrome cap with glowing center notch */}
      <div
        className="vdj-fader-cap absolute left-1/2 -translate-x-1/2 w-[26px] h-[18px] rounded-[2px] flex items-center justify-center pointer-events-none"
        style={{ bottom: `calc(${value * 100}% - ${value * 18}px)` }}
      >
        <span
          className="w-[16px] h-[2px] rounded-full"
          style={{ backgroundColor: accentColor, boxShadow: `0 0 6px ${accentColor}` }}
        />
      </div>
    </div>
  );
}

function StemControlPills({ stemState, stemKey, accentColor, onMute, onSolo }) {
  const s = stemState?.[stemKey] || { muted: false, solo: false };
  return (
    <div className="flex items-center gap-[2px] mt-[1px]">
      <button
        type="button"
        onClick={onMute}
        className="w-[14px] h-[11px] rounded-[1px] text-[6.5px] font-black leading-none border cursor-pointer"
        style={{
          backgroundColor: s.muted ? '#7F1D1D' : '#1E2022',
          borderColor: s.muted ? '#EF4444' : '#35383B',
          color: s.muted ? '#FCA5A5' : '#9AA0A6',
        }}
        title={`Mute ${stemKey}`}
      >
        M
      </button>
      <button
        type="button"
        onClick={onSolo}
        className="w-[14px] h-[11px] rounded-[1px] text-[6.5px] font-black leading-none border cursor-pointer"
        style={{
          backgroundColor: s.solo ? accentColor : '#1E2022',
          borderColor: s.solo ? accentColor : '#35383B',
          color: s.solo ? '#FFFFFF' : '#9AA0A6',
        }}
        title={`Solo ${stemKey}`}
      >
        S
      </button>
    </div>
  );
}

export default function CenterMixer({
  engineRef,
  layoutMode = 'STARTER',
  mixerState,
  deckAState,
  deckBState,
  onVolumeChange,
  onTrimChange,
  onEqChange,
  onStemMute,
  onStemSolo,
  onCrossfaderChange,
  onMixFxChange,
  onSamplerVolumeChange,
  onToggleCueHeadphones,
  xyPadOpen,
  onToggleXyPad,
}) {
  const isPro = layoutMode === 'PRO';
  const [activeTab, setActiveTab] = useState('AUDIO');
  const xfNorm = (mixerState.crossfader + 1) * 0.5;

  const handleCrossfaderPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();

    const applyX = (clientX) => {
      const frac = clamp((clientX - rect.left) / rect.width, 0, 1);
      onCrossfaderChange(Math.round((frac * 2 - 1) * 100) / 100);
    };

    applyX(e.clientX);
    const onMove = (ev) => applyX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <aside className="vdj-deck-surface rounded-[2px] w-[244px] shrink-0 flex flex-col justify-between overflow-hidden h-full">
      {/* Top Tabs: AUDIO | VIDEO */}
      <div className="grid grid-cols-2 h-[24px] shrink-0 border-b border-[#222426]">
        {['AUDIO', 'VIDEO'].map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className="h-full text-[9.5px] font-semibold tracking-wider uppercase cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? '#3D3F41' : '#2E3032',
                color: active ? '#E6E9EC' : '#8A8E93',
                borderBottom: active ? '2px solid transparent' : '1px solid #222426',
              }}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {activeTab === 'AUDIO' ? (
        <div className="flex-1 flex flex-col justify-between px-2.5 py-2.5 min-h-0">
          {/* Upper Mixer Grid: Fader A | EQ A | VU | EQ B | Fader B */}
          <div className="flex-1 flex items-stretch justify-between gap-1 min-h-0">
            {/* Deck A Fader + Headphone */}
            <div className="flex flex-col items-center justify-between gap-2.5">
              <div className="flex-1 flex items-center">
                <ChannelFader
                  label="A"
                  value={mixerState.volumeA}
                  accentColor="#1A9AD6"
                  onChange={(v) => onVolumeChange('A', v)}
                />
              </div>
              <button
                type="button"
                onClick={() => onToggleCueHeadphones('A')}
                className="w-[30px] h-[26px] rounded-[2px] border flex items-center justify-center cursor-pointer transition-colors shrink-0"
                style={{
                  backgroundColor: mixerState.pflA ? '#1A9AD6' : '#303235',
                  borderColor: mixerState.pflA ? '#1A9AD6' : '#1E2022',
                  color: mixerState.pflA ? '#FFFFFF' : '#9AA0A6',
                }}
                title="Deck A Headphone Cue (PFL)"
              >
                <Headphones className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Center EQ Columns + VU + MIX FX */}
            <div className="flex-1 flex flex-col items-center justify-between px-1">
              <div className="flex-1 flex items-center justify-between w-full gap-1">
                {/* Deck A 3-band EQ / True Stems + PRO Gain Trim */}
                <div className="flex flex-col items-center justify-between h-full py-0.5">
                  {isPro && (
                    <RotaryKnob
                      label="GAIN"
                      value={mixerState.trimA ?? 0}
                      size={22}
                      accentColor="#FBBF24"
                      onChange={(v) => onTrimChange?.('A', v)}
                      title="Deck A input Gain Trim (-12dB to +12dB)"
                    />
                  )}
                  <div className="flex flex-col items-center">
                    <RotaryKnob
                      label="VOCAL"
                      value={mixerState.eqA.high}
                      size={deckAState?.stemMode ? 24 : 28}
                      accentColor="#1A9AD6"
                      onChange={(v) => onEqChange('A', 'high', v)}
                    />
                    {deckAState?.stemMode && (
                      <StemControlPills
                        stemState={deckAState.stemState}
                        stemKey="vocals"
                        accentColor="#1A9AD6"
                        onMute={() => onStemMute('A', 'vocals')}
                        onSolo={() => onStemSolo('A', 'vocals')}
                      />
                    )}
                  </div>
                  <div className="flex flex-col items-center">
                    <RotaryKnob
                      label="INSTRU"
                      value={mixerState.eqA.mid}
                      size={deckAState?.stemMode ? 24 : 28}
                      accentColor="#1A9AD6"
                      onChange={(v) => onEqChange('A', 'mid', v)}
                    />
                    {deckAState?.stemMode && (
                      <StemControlPills
                        stemState={deckAState.stemState}
                        stemKey="other"
                        accentColor="#1A9AD6"
                        onMute={() => onStemMute('A', 'other')}
                        onSolo={() => onStemSolo('A', 'other')}
                      />
                    )}
                  </div>
                  <div className="flex flex-col items-center">
                    <RotaryKnob
                      label="BEAT"
                      value={mixerState.eqA.low}
                      size={deckAState?.stemMode ? 24 : 28}
                      accentColor="#1A9AD6"
                      onChange={(v) => onEqChange('A', 'low', v)}
                    />
                    {deckAState?.stemMode && (
                      <>
                        <StemControlPills
                          stemState={deckAState.stemState}
                          stemKey="drums"
                          accentColor="#1A9AD6"
                          onMute={() => onStemMute('A', 'drums')}
                          onSolo={() => onStemSolo('A', 'drums')}
                        />
                        <button
                          type="button"
                          onClick={() => onStemMute('A', 'bass')}
                          className="mt-[2px] px-1.5 h-[13px] rounded-[2px] border text-[6.5px] font-black tracking-wider cursor-pointer"
                          style={{
                            backgroundColor: deckAState.stemState?.bass?.muted ? '#7F1D1D' : '#163A4B',
                            borderColor: deckAState.stemState?.bass?.muted ? '#EF4444' : '#1A9AD6',
                            color: deckAState.stemState?.bass?.muted ? '#FCA5A5' : '#7DD3FC',
                          }}
                          title="Toggle Deck A BASS stem"
                        >
                          BASS
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Round Dual LED VU Meter */}
                <VuMeter engineRef={engineRef} />

                {/* Deck B 3-band EQ / True Stems + PRO Gain Trim */}
                <div className="flex flex-col items-center justify-between h-full py-0.5">
                  {isPro && (
                    <RotaryKnob
                      label="GAIN"
                      value={mixerState.trimB ?? 0}
                      size={22}
                      accentColor="#FBBF24"
                      onChange={(v) => onTrimChange?.('B', v)}
                      title="Deck B input Gain Trim (-12dB to +12dB)"
                    />
                  )}
                  <div className="flex flex-col items-center">
                    <RotaryKnob
                      label="VOCAL"
                      value={mixerState.eqB.high}
                      size={deckBState?.stemMode ? 24 : 28}
                      accentColor="#CC3636"
                      onChange={(v) => onEqChange('B', 'high', v)}
                    />
                    {deckBState?.stemMode && (
                      <StemControlPills
                        stemState={deckBState.stemState}
                        stemKey="vocals"
                        accentColor="#CC3636"
                        onMute={() => onStemMute('B', 'vocals')}
                        onSolo={() => onStemSolo('B', 'vocals')}
                      />
                    )}
                  </div>
                  <div className="flex flex-col items-center">
                    <RotaryKnob
                      label="INSTRU"
                      value={mixerState.eqB.mid}
                      size={deckBState?.stemMode ? 24 : 28}
                      accentColor="#CC3636"
                      onChange={(v) => onEqChange('B', 'mid', v)}
                    />
                    {deckBState?.stemMode && (
                      <StemControlPills
                        stemState={deckBState.stemState}
                        stemKey="other"
                        accentColor="#CC3636"
                        onMute={() => onStemMute('B', 'other')}
                        onSolo={() => onStemSolo('B', 'other')}
                      />
                    )}
                  </div>
                  <div className="flex flex-col items-center">
                    <RotaryKnob
                      label="BEAT"
                      value={mixerState.eqB.low}
                      size={deckBState?.stemMode ? 24 : 28}
                      accentColor="#CC3636"
                      onChange={(v) => onEqChange('B', 'low', v)}
                    />
                    {deckBState?.stemMode && (
                      <>
                        <StemControlPills
                          stemState={deckBState.stemState}
                          stemKey="drums"
                          accentColor="#CC3636"
                          onMute={() => onStemMute('B', 'drums')}
                          onSolo={() => onStemSolo('B', 'drums')}
                        />
                        <button
                          type="button"
                          onClick={() => onStemMute('B', 'bass')}
                          className="mt-[2px] px-1.5 h-[13px] rounded-[2px] border text-[6.5px] font-black tracking-wider cursor-pointer"
                          style={{
                            backgroundColor: deckBState.stemState?.bass?.muted ? '#7F1D1D' : '#4A1F1F',
                            borderColor: deckBState.stemState?.bass?.muted ? '#EF4444' : '#CC3636',
                            color: deckBState.stemState?.bass?.muted ? '#FCA5A5' : '#FCA5A5',
                          }}
                          title="Toggle Deck B BASS stem"
                        >
                          BASS
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* MIX FX (Master Filter + Reverb), XY FX Pad toggle & SAMPLER Volume */}
              <div className="flex items-center justify-center gap-2 pt-1">
                <RotaryKnob
                  label="MIX FX"
                  value={mixerState.mixFx}
                  min={-1}
                  max={1}
                  defaultValue={0}
                  bipolar={true}
                  size={23}
                  accentColor="#E0E4E8"
                  onChange={onMixFxChange}
                  title="Master Filter + Reverb wet/dry sweep (double-click to reset)"
                  centerIcon={<Activity className="w-2.5 h-2.5 text-[#C2C6CA]" />}
                />
                <button
                  type="button"
                  onClick={onToggleXyPad}
                  className="h-[24px] px-1.5 rounded-[2px] border flex items-center gap-0.5 text-[7.5px] font-black uppercase tracking-wider cursor-pointer transition-all"
                  style={{
                    backgroundColor: xyPadOpen ? '#00A8E8' : '#24272A',
                    borderColor: xyPadOpen ? '#7DD3FC' : '#3E4246',
                    color: xyPadOpen ? '#0A0A0A' : '#7DD3FC',
                    boxShadow: xyPadOpen ? '0 0 10px rgba(0,168,232,0.65)' : 'none',
                  }}
                  title="Open glowing XY FX Pad (Filter X / Echo Y)"
                >
                  <Crosshair className="w-2.5 h-2.5" />
                  <span>XY</span>
                </button>
                <RotaryKnob
                  label="SAMPLER"
                  value={mixerState.samplerVolume}
                  min={0}
                  max={1}
                  defaultValue={0.8}
                  bipolar={false}
                  size={23}
                  accentColor="#F59E0B"
                  onChange={onSamplerVolumeChange}
                  title={`Sampler master volume: ${Math.round(mixerState.samplerVolume * 100)}%`}
                />
              </div>
            </div>

            {/* Deck B Fader + Headphone */}
            <div className="flex flex-col items-center justify-between gap-2.5">
              <div className="flex-1 flex items-center">
                <ChannelFader
                  label="B"
                  value={mixerState.volumeB}
                  accentColor="#CC3636"
                  onChange={(v) => onVolumeChange('B', v)}
                />
              </div>
              <button
                type="button"
                onClick={() => onToggleCueHeadphones('B')}
                className="w-[30px] h-[26px] rounded-[2px] border flex items-center justify-center cursor-pointer transition-colors shrink-0"
                style={{
                  backgroundColor: mixerState.pflB ? '#CC3636' : '#303235',
                  borderColor: mixerState.pflB ? '#CC3636' : '#1E2022',
                  color: mixerState.pflB ? '#FFFFFF' : '#9AA0A6',
                }}
                title="Deck B Headphone Cue (PFL)"
              >
                <Headphones className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Horizontal Equal-Power Crossfader */}
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-1 shrink-0">
            <span className="text-[10px] font-bold text-[#9CA0A5]">A</span>
            <div
              onPointerDown={handleCrossfaderPointerDown}
              onDoubleClick={() => onCrossfaderChange(0)}
              className="relative flex-1 h-[22px] flex items-center cursor-ew-resize select-none"
              title="Equal-power crossfader (double-click to center)"
            >
              {/* Recessed horizontal track */}
              <div className="w-full h-[5px] rounded-full bg-[#151617] border border-[#222426] relative overflow-hidden">
                {/* Left cyan active side */}
                <div
                  className="absolute left-0 top-0 bottom-0"
                  style={{
                    width: `${xfNorm * 100}%`,
                    backgroundColor: '#1A9AD6',
                  }}
                />
                {/* Center divider notch */}
                <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[1px] bg-white/30" />
              </div>

              {/* Vertical metallic crossfader cap */}
              <div
                className="vdj-crossfader-cap absolute top-1/2 -translate-y-1/2 w-[16px] h-[22px] rounded-[2px] flex items-center justify-center pointer-events-none"
                style={{ left: `calc(${xfNorm * 100}% - ${xfNorm * 16}px)` }}
              >
                <span className="w-[2px] h-[10px] bg-white/35 rounded-full" />
              </div>
            </div>
            <span className="text-[10px] font-bold text-[#9CA0A5]">B</span>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col p-2 gap-1.5 min-h-0">
          <LiveVisualizer
            engineRef={engineRef}
            activeDeckState={mixerState.crossfader <= 0 ? deckAState : deckBState}
          />
        </div>
      )}
    </aside>
  );
}
