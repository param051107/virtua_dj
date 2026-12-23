import {
  Settings,
  Volume2,
  ChevronDown,
  HelpCircle,
  Zap,
  Smartphone,
  Palette,
  ExternalLink,
  Download,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { openAppRoute } from '../utils/openAppRoute';

const LAYOUT_OPTIONS = [
  { id: 'STARTER', label: 'STARTER', desc: 'Clean 2-deck view' },
  { id: 'PRO', label: 'PRO', desc: 'EQ Trim, Key, Phase Meter & FX' },
  { id: '4-DECKS', label: '4-DECKS', desc: 'Decks A/B/C/D + 4-ch Mixer' },
  { id: 'PERFORMANCE', label: 'PERFORMANCE', desc: 'Big waveforms & 8-pad grid' },
];

const THEME_META = {
  'vdj-pro': { label: 'VDJ Pro', dot: '#00A8E8' },
  cyberpunk: { label: 'Cyberpunk', dot: '#7B61FF' },
  'liquid-glass': { label: 'Glass', dot: '#FFFFFF' },
};

export default function TopBar({
  masterVolume,
  onMasterVolumeChange,
  onOpenSettings,
  onOpenShortcuts,
  layoutMode,
  onChangeLayout,
  workspaceMode = 'console',
  onChangeWorkspace,
  themeMode = 'vdj-pro',
  onCycleTheme,
  serverOnline,
  lastWaveConnected,
  onOpenPhoneRemote,
  clubMode,
  onToggleClubMode,
  isRecording,
  recordSeconds,
  onToggleRecord,
  beatSourcePlaying,
  beatBpm,
  lastWaveFolder,
}) {
  const navigate = useNavigate();
  const [activeBeat, setActiveBeat] = useState(0);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const layoutMenuRef = useRef(null);

  useEffect(() => {
    if (!layoutMenuOpen) return;
    const onOutside = (e) => {
      if (layoutMenuRef.current && !layoutMenuRef.current.contains(e.target)) {
        setLayoutMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [layoutMenuOpen]);

  useEffect(() => {
    if (!beatSourcePlaying || !beatBpm || beatBpm <= 0) {
      return;
    }
    const msPerBeat = Math.max(250, Math.min(1200, (60 / beatBpm) * 1000));
    const timer = setInterval(() => {
      setActiveBeat((prev) => (prev + 1) % 4);
    }, msPerBeat);
    return () => clearInterval(timer);
  }, [beatSourcePlaying, beatBpm]);

  const formatRecTime = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const tMeta = THEME_META[themeMode] || THEME_META['vdj-pro'];

  return (
    <header className="h-[40px] shrink-0 w-full vdj-chrome-bar flex items-center justify-between px-3 gap-3 z-30">
      {/* Left: Brand Badge + Layout Switcher Dropdown + Status Dot */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center select-none pr-0.5">
          <div className="flex items-center h-[22px] rounded-[3px] overflow-hidden border border-black/70 shadow-[0_2px_6px_rgba(0,0,0,0.5)]">
            <span className="px-1.5 h-full flex items-center bg-[#D32F2F] text-white font-black italic text-[11px] tracking-tight leading-none">
              VIRTUAL
            </span>
            <span className="px-1.5 h-full flex items-center bg-[#0D0F12] text-white font-black italic text-[11px] tracking-tight leading-none">
              DJ
            </span>
          </div>
          <span className="ml-1.5 hidden sm:inline text-[9px] font-black tracking-[0.18em] uppercase text-white/55">
            PRO
          </span>
        </div>

        {/* Top-Level Workspace Switcher: DJ Console | Discover */}
        <div className="inline-flex items-center p-[2px] rounded-full vdj-oled-well shrink-0">
          <button
            type="button"
            onClick={() => onChangeWorkspace?.('console')}
            className="h-[22px] px-2.5 rounded-full text-[9.5px] font-bold tracking-wide cursor-pointer transition-all duration-150 whitespace-nowrap"
            style={{
              backgroundColor: workspaceMode === 'console' ? 'var(--deck-a)' : 'transparent',
              color: workspaceMode === 'console' ? '#05090D' : 'var(--text-secondary)',
            }}
          >
            DJ Console
          </button>
          <button
            type="button"
            onClick={() => onChangeWorkspace?.('discover')}
            className="h-[22px] px-2.5 rounded-full text-[9.5px] font-bold tracking-wide cursor-pointer transition-all duration-150 whitespace-nowrap"
            style={{
              backgroundColor: workspaceMode === 'discover' ? '#E53935' : 'transparent',
              color: workspaceMode === 'discover' ? '#FFFFFF' : 'var(--text-secondary)',
            }}
            title="Full-screen LastWave Discover view (Ctrl+K or Ctrl+F)"
          >
            Discover
          </button>
        </div>

        {/* Working LAYOUT Switcher Dropdown */}
        <div ref={layoutMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setLayoutMenuOpen((v) => !v)}
            className="vdj-btn-flat flex items-center gap-1.5 h-[26px] px-2.5 rounded-[4px] text-[9.5px] tracking-wider uppercase cursor-pointer"
            title="Switch console layout mode"
          >
            <span className="text-[var(--text-secondary)] font-semibold">Layout</span>
            <span className="text-[var(--text-primary)] font-extrabold">
              {layoutMode || 'STARTER'}
            </span>
            <ChevronDown className="w-3 h-3 text-[var(--text-secondary)]" />
          </button>

          {layoutMenuOpen && (
            <div className="absolute left-0 top-[31px] z-50 w-[225px] rounded-lg bg-[#16181D]/95 backdrop-blur-2xl border border-white/15 shadow-2xl overflow-hidden py-1">
              {LAYOUT_OPTIONS.map((opt) => {
                const active = (layoutMode || 'STARTER') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeLayout?.(opt.id);
                      setLayoutMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left flex flex-col gap-0.5 cursor-pointer transition-colors hover:bg-white/[0.06]"
                    style={{
                      backgroundColor: active ? 'rgba(0, 168, 232, 0.14)' : undefined,
                      borderLeft: active ? '2.5px solid var(--deck-a)' : '2.5px solid transparent',
                    }}
                  >
                    <span
                      className="text-[10px] font-extrabold tracking-wider uppercase"
                      style={{ color: active ? 'var(--deck-a)' : '#ECEEF1' }}
                    >
                      {opt.label}
                    </span>
                    <span className="text-[9px] text-white/55">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Tiny API/LastWave status indicator */}
        <span
          className="hidden lg:inline-flex items-center gap-1.5 text-[9px] font-semibold tracking-wider uppercase text-white/45"
          title={
            lastWaveConnected
              ? 'LastWave Connected'
              : serverOnline
              ? 'FastAPI Backend Online'
              : 'Backend Offline (Local files still work)'
          }
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor: lastWaveConnected
                ? '#22C55E'
                : serverOnline
                ? 'var(--deck-a)'
                : '#F59E0B',
              boxShadow: lastWaveConnected
                ? '0 0 6px #22C55E'
                : serverOnline
                ? '0 0 6px var(--deck-a)'
                : 'none',
            }}
          />
          <span className="hidden xl:inline">
            {lastWaveConnected ? 'Connected' : serverOnline ? 'Online' : 'Offline'}
          </span>
        </span>
      </div>

      {/* Center: Recessed OLED Beat Phase Bar */}
      <div className="hidden sm:flex items-center gap-2 vdj-oled-well rounded-md px-2.5 py-1">
        <div className="flex flex-col gap-[3px]">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center gap-[4px]">
              {[0, 1, 2, 3].map((seg) => {
                const isActive = beatSourcePlaying && activeBeat === seg;
                const activeColor = row === 0 ? 'var(--deck-a)' : 'var(--deck-b)';
                return (
                  <div
                    key={seg}
                    className="w-6 md:w-8 h-[5px] rounded-[1px] transition-all duration-75"
                    style={{
                      backgroundColor: isActive ? activeColor : 'rgba(255,255,255,0.08)',
                      boxShadow: isActive ? `0 0 8px ${activeColor}` : 'none',
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
        {beatBpm > 0 && (
          <span className="oled-num text-[10px] font-bold text-white/80 min-w-[38px] text-right">
            {beatBpm.toFixed(1)}
          </span>
        )}
      </div>

      {/* Right: Compact Icon Pills (REC, CLUB VIBE, THEME, PHONE QR, MASTER, ?, SETTINGS) */}
      <div className="flex items-center gap-1.5">
        {/* REC */}
        <button
          type="button"
          onClick={onToggleRecord}
          className="h-[26px] px-2 rounded-[4px] border flex items-center gap-1.5 text-[9.5px] font-extrabold tracking-wider uppercase cursor-pointer transition-all duration-150 active:scale-95 shrink-0"
          style={{
            backgroundColor: isRecording ? 'rgba(220,38,38,0.22)' : 'rgba(255,255,255,0.04)',
            borderColor: isRecording ? '#EF4444' : 'rgba(255,255,255,0.1)',
            color: isRecording ? '#FCA5A5' : '#D1D5DB',
            boxShadow: isRecording ? '0 0 12px rgba(239,68,68,0.5)' : 'none',
          }}
          title={isRecording ? 'Stop recording and download mix (.webm)' : 'Record master DJ mix'}
        >
          <span
            className={`w-[7px] h-[7px] rounded-full shrink-0 ${
              isRecording ? 'bg-[#EF4444] animate-pulse shadow-[0_0_6px_#EF4444]' : 'bg-[#CC3636]'
            }`}
          />
          <span className="hidden md:inline">REC</span>
          {isRecording && (
            <span className="oled-num text-[9.5px] text-white">{formatRecTime(recordSeconds)}</span>
          )}
        </button>

        {/* CLUB VIBE */}
        <button
          type="button"
          onClick={onToggleClubMode}
          className="h-[26px] px-2 rounded-[4px] border flex items-center gap-1 text-[9px] font-extrabold tracking-wider uppercase cursor-pointer transition-all duration-150 active:scale-95 shrink-0"
          style={{
            backgroundColor: clubMode ? 'rgba(124,58,237,0.85)' : 'rgba(255,255,255,0.04)',
            borderColor: clubMode ? '#C084FC' : 'rgba(255,255,255,0.1)',
            color: clubMode ? '#FFFFFF' : '#C8CCD0',
            boxShadow: clubMode ? '0 0 14px rgba(168,85,247,0.65)' : 'none',
          }}
          title="Toggle Club Vibe (bass-reactive neon rings & kick strobe)"
        >
          <Zap className="w-3 h-3 fill-current" />
          <span className="hidden xl:inline">Club</span>
        </button>

        {/* 1-Click THEME Switcher */}
        <button
          type="button"
          onClick={onCycleTheme}
          className="vdj-btn-flat h-[26px] px-2 rounded-[4px] flex items-center gap-1.5 text-[9px] font-bold tracking-wider uppercase text-[var(--text-primary)] cursor-pointer shrink-0"
          title={`Switch Theme (current: ${tMeta.label}) — VDJ Pro / Cyberpunk / Liquid Glass`}
        >
          <Palette className="w-3 h-3" style={{ color: tMeta.dot }} />
          <span className="hidden lg:inline">{tMeta.label}</span>
        </button>

        {/* Open Standalone LastWave Page in a new tab / Electron window */}
        <button
          type="button"
          onClick={() => openAppRoute('/lastwave')}
          className="vdj-btn-flat h-[26px] px-2 rounded-[4px] flex items-center gap-1 text-[9px] font-bold text-[#FF8A80] hover:text-white cursor-pointer shrink-0"
          title="Open standalone LastWave Page (/lastwave) in a new window"
        >
          <ExternalLink className="w-3 h-3" />
          <span className="hidden 2xl:inline">LastWave ↗</span>
        </button>

        {/* Open Standalone Square Page in a new tab / Electron window */}
        <button
          type="button"
          onClick={() => openAppRoute('/square')}
          className="vdj-btn-flat h-[26px] px-2 rounded-[4px] flex items-center gap-1 text-[9px] font-bold text-white/90 hover:text-white cursor-pointer shrink-0"
          title="Open standalone Square Liquid Glass Page (/square) in a new window"
        >
          <ExternalLink className="w-3 h-3 text-white/70" />
          <span className="hidden 2xl:inline">Square ↗</span>
        </button>

        {/* Download Desktop App (/download) */}
        <button
          type="button"
          onClick={() => navigate('/download')}
          className="vdj-btn-flat h-[26px] px-2 rounded-[4px] flex items-center gap-1 text-[9px] font-bold text-[#7DD3FC] hover:text-white cursor-pointer shrink-0"
          title="Download Desktop App (Windows .exe, macOS .dmg, Linux .AppImage/.deb)"
        >
          <Download className="w-3 h-3" />
          <span className="hidden 2xl:inline">Download</span>
        </button>

        {/* PHONE QR */}
        <button
          type="button"
          onClick={onOpenPhoneRemote}
          className="vdj-btn-flat h-[26px] w-[28px] rounded-[4px] flex items-center justify-center text-emerald-300 cursor-pointer shrink-0"
          title="Connect Phone (QR) — Wi-Fi Remote"
          aria-label="Connect Phone QR"
        >
          <Smartphone className="w-3.5 h-3.5" />
        </button>

        {/* MASTER Volume Well */}
        <div className="hidden sm:flex items-center gap-1.5 vdj-oled-well rounded-[4px] px-2 h-[26px]">
          <Volume2 className="w-3.5 h-3.5 text-white/60 shrink-0" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={masterVolume}
            onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
            className="vdj-range w-16 md:w-20"
            aria-label="Master volume"
            title={`Master volume: ${Math.round(masterVolume * 100)}%`}
          />
          <span className="oled-num text-[9px] text-white/75 w-7 text-right">
            {Math.round(masterVolume * 100)}%
          </span>
        </div>

        {/* Shortcuts (?) */}
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="vdj-btn-flat h-[26px] w-[26px] rounded-[4px] flex items-center justify-center text-white/75 hover:text-white cursor-pointer shrink-0"
          title="Keyboard Shortcuts (?)"
          aria-label="Keyboard Shortcuts"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        {/* Settings */}
        <button
          type="button"
          onClick={onOpenSettings}
          className="vdj-btn-flat h-[26px] w-[26px] rounded-[4px] flex items-center justify-center text-white/80 hover:text-white cursor-pointer shrink-0"
          title={
            lastWaveFolder
              ? `Settings (LastWave folder: ${lastWaveFolder})`
              : 'Open Settings (LastWave, Audio Pre-Cue, MIDI, Backup)'
          }
          aria-label="Settings"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
