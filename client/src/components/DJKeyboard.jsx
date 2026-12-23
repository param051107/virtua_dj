import { X, Pin, PinOff } from 'lucide-react';

// Exact Proportional 6-Row QWERTY Pro-Audio Layout (short non-wrapping action labels)
const ROWS = [
  // Row 1: Compact Stealth Function Row (0.7x height)
  {
    heightClass: 'flex-[0.72]',
    isFnRow: true,
    keys: [
      { code: 'Escape', label: 'ESC', weight: 1.25, group: 'fn' },
      { code: 'F1', label: 'F1', weight: 1, group: 'fn' },
      { code: 'F2', label: 'F2', weight: 1, group: 'fn' },
      { code: 'F3', label: 'F3', weight: 1, group: 'fn' },
      { code: 'F4', label: 'F4', weight: 1, group: 'fn' },
      { code: 'F5', label: 'F5', weight: 1, group: 'fn' },
      { code: 'F6', label: 'F6', weight: 1, group: 'fn' },
      { code: 'F7', label: 'F7', weight: 1, group: 'fn' },
      { code: 'F8', label: 'F8', weight: 1, group: 'fn' },
      { code: 'F9', label: 'F9', weight: 1, group: 'fn' },
      { code: 'F10', label: 'F10', weight: 1, group: 'fn' },
      { code: 'F11', label: 'F11', weight: 1, group: 'fn' },
      { code: 'F12', label: 'F12', weight: 1, group: 'fn' },
      { code: 'Insert', label: 'INS', weight: 1.1, group: 'fn' },
      { code: 'Delete', label: 'DEL', weight: 1.1, group: 'fn' },
    ],
  },
  // Row 2: Number Row
  {
    heightClass: 'flex-1',
    keys: [
      { code: 'Backquote', label: '`', action: 'PFL', weight: 1.2, group: 'global' },
      { code: 'Digit1', label: '1', action: 'PLAY', weight: 1, group: 'A' },
      { code: 'Digit2', label: '2', action: 'CUE', weight: 1, group: 'A' },
      { code: 'Digit3', label: '3', action: 'STOP', weight: 1, group: 'A' },
      { code: 'Digit4', label: '4', action: 'LOOP', weight: 1, group: 'A' },
      { code: 'Digit5', label: '5', action: '/2', weight: 1, group: 'A' },
      { code: 'Digit6', label: '6', action: 'x2', weight: 1, group: 'A' },
      { code: 'Digit7', label: '7', action: 'PLAY', weight: 1, group: 'B' },
      { code: 'Digit8', label: '8', action: 'CUE', weight: 1, group: 'B' },
      { code: 'Digit9', label: '9', action: 'STOP', weight: 1, group: 'B' },
      { code: 'Digit0', label: '0', action: 'LOOP', weight: 1, group: 'B' },
      { code: 'Minus', label: '-', action: '/2', weight: 1, group: 'B' },
      { code: 'Equal', label: '=', action: 'x2', weight: 1, group: 'B' },
      { code: 'Backspace', label: 'BKSP', action: 'MIX NOW', weight: 2.0, group: 'amber' },
    ],
  },
  // Row 3: QWERTY Row
  {
    heightClass: 'flex-1',
    keys: [
      { code: 'Tab', label: 'TAB', weight: 1.5, group: 'neutral' },
      { code: 'KeyQ', label: 'Q', action: 'SYNC', weight: 1, group: 'A' },
      { code: 'KeyW', label: 'W', action: 'NUDGE -', weight: 1, group: 'A' },
      { code: 'KeyE', label: 'E', action: 'NUDGE +', weight: 1, group: 'A' },
      { code: 'KeyR', label: 'R', action: 'PITCH -', weight: 1, group: 'A' },
      { code: 'KeyT', label: 'T', action: 'PITCH +', weight: 1, group: 'A' },
      { code: 'KeyY', label: 'Y', action: 'RESET', weight: 1, group: 'A' },
      { code: 'KeyU', label: 'U', action: 'SYNC', weight: 1, group: 'B' },
      { code: 'KeyI', label: 'I', action: 'NUDGE -', weight: 1, group: 'B' },
      { code: 'KeyO', label: 'O', action: 'NUDGE +', weight: 1, group: 'B' },
      { code: 'KeyP', label: 'P', action: 'PITCH -', weight: 1, group: 'B' },
      { code: 'BracketLeft', label: '[', action: 'PITCH +', weight: 1, group: 'B' },
      { code: 'BracketRight', label: ']', action: 'RESET', weight: 1, group: 'B' },
      { code: 'Backslash', label: '\\', weight: 1.5, group: 'neutral' },
    ],
  },
  // Row 4: ASDF Row
  {
    heightClass: 'flex-1',
    keys: [
      { code: 'CapsLock', label: 'CAPS', weight: 1.8, group: 'neutral' },
      { code: 'KeyA', label: 'A', action: 'PAD 1', weight: 1, group: 'A' },
      { code: 'KeyS', label: 'S', action: 'PAD 2', weight: 1, group: 'A' },
      { code: 'KeyD', label: 'D', action: 'PAD 3', weight: 1, group: 'A' },
      { code: 'KeyF', label: 'F', action: 'PAD 4', weight: 1, group: 'A' },
      { code: 'KeyG', label: 'G', action: 'PAGE', weight: 1, group: 'A' },
      { code: 'KeyH', label: 'H', weight: 1, group: 'neutral' },
      { code: 'KeyJ', label: 'J', action: 'PAD 1', weight: 1, group: 'B' },
      { code: 'KeyK', label: 'K', action: 'PAD 2', weight: 1, group: 'B' },
      { code: 'KeyL', label: 'L', action: 'PAD 3', weight: 1, group: 'B' },
      { code: 'Semicolon', label: ';', action: 'PAD 4', weight: 1, group: 'B' },
      { code: 'Quote', label: "'", action: 'PAGE', weight: 1, group: 'B' },
      { code: 'Enter', label: 'RETURN', weight: 2.2, group: 'neutral' },
    ],
  },
  // Row 5: ZXCV Row
  {
    heightClass: 'flex-1',
    keys: [
      { code: 'ShiftLeft', label: 'SHIFT', weight: 2.3, group: 'neutral' },
      { code: 'KeyZ', label: 'Z', action: 'PAD 5', weight: 1, group: 'A' },
      { code: 'KeyX', label: 'X', action: 'PAD 6', weight: 1, group: 'A' },
      { code: 'KeyC', label: 'C', action: 'PAD 7', weight: 1, group: 'A' },
      { code: 'KeyV', label: 'V', action: 'PAD 8', weight: 1, group: 'A' },
      { code: 'KeyB', label: 'B', weight: 1, group: 'neutral' },
      { code: 'KeyN', label: 'N', weight: 1, group: 'neutral' },
      { code: 'KeyM', label: 'M', action: 'PAD 5', weight: 1, group: 'B' },
      { code: 'Comma', label: ',', action: 'PAD 6', weight: 1, group: 'B' },
      { code: 'Period', label: '.', action: 'PAD 7', weight: 1, group: 'B' },
      { code: 'Slash', label: '/', action: 'PAD 8', weight: 1, group: 'B' },
      { code: 'ShiftRight', label: 'SHIFT', weight: 2.7, group: 'neutral' },
    ],
  },
  // Row 6: Bottom Control Row
  {
    heightClass: 'flex-1',
    keys: [
      { code: 'ControlLeft', label: 'CTRL', weight: 1.4, group: 'neutral' },
      { code: 'MetaLeft', label: 'WIN', weight: 1.2, group: 'neutral' },
      { code: 'AltLeft', label: 'ALT', weight: 1.2, group: 'alt' },
      { code: 'Space', label: 'SPACE', action: 'EMERGENCY PLAY', weight: 5.5, group: 'amber' },
      { code: 'AltRight', label: 'ALT', weight: 1.2, group: 'alt' },
      { code: 'ControlRight', label: 'CTRL', weight: 1.2, group: 'neutral' },
      { code: 'ArrowLeft', label: '←', action: 'XFADE <', weight: 1.1, group: 'global' },
      { code: 'ArrowRight', label: '→', action: 'XFADE >', weight: 1.1, group: 'global' },
      { code: 'ArrowUp', label: '↑', action: 'PITCH -', weight: 1.1, group: 'global' },
      { code: 'ArrowDown', label: '↓', action: 'PITCH +', weight: 1.1, group: 'global' },
    ],
  },
];

export const DJ_KEY_CODES = new Set(
  ROWS.flatMap((r) => r.keys)
    .filter((k) => Boolean(k.action))
    .map((k) => k.code)
);

function ledColorForGroup(group) {
  if (group === 'A') return '#00D8FF';
  if (group === 'B') return '#FF3355';
  if (group === 'amber') return '#F59E0B';
  if (group === 'global') return '#E2E8F0';
  return null;
}

export default function DJKeyboard({
  activeCodes,
  altHeld = false,
  isPinned = false,
  isOverlay = false,
  onTogglePin,
  onClose,
  onTriggerKey,
}) {
  return (
    <section
      className={`${
        isOverlay
          ? 'absolute inset-0 z-40 shadow-[0_-12px_36px_rgba(0,0,0,0.92)]'
          : 'h-full flex-1 min-h-0'
      } bg-[#0B0C0F] border-t border-white/10 px-3 py-2 flex flex-col gap-1.5 overflow-hidden select-none`}
    >
      {/* Ultra-slim 22px Status Bar */}
      <div className="h-[22px] shrink-0 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="px-2 py-[2px] rounded-full text-[9px] font-mono font-bold tracking-widest uppercase border transition-all duration-150 whitespace-nowrap"
            style={{
              backgroundColor: altHeld ? 'rgba(0,216,255,0.18)' : 'rgba(255,255,255,0.04)',
              borderColor: altHeld ? '#00D8FF' : 'rgba(255,255,255,0.12)',
              color: altHeld ? '#00D8FF' : 'rgba(255,255,255,0.72)',
              boxShadow: altHeld ? '0 0 10px rgba(0,216,255,0.4)' : 'none',
            }}
          >
            {altHeld ? 'ALT HELD' : 'ALT + KEY'}
          </span>

          <div className="flex items-center gap-3 text-[9px] font-medium tracking-wider uppercase text-white/45">
            <span className="flex items-center gap-1.5">
              <span className="w-[6px] h-[6px] rounded-full bg-[#00D8FF] shadow-[0_0_6px_rgba(0,216,255,0.85)]" />
              Deck A
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-[6px] h-[6px] rounded-full bg-[#FF3355] shadow-[0_0_6px_rgba(255,51,85,0.85)]" />
              Deck B
            </span>
            <span className="hidden sm:flex items-center gap-1.5">
              <span className="w-[6px] h-[6px] rounded-full bg-[#F59E0B] shadow-[0_0_6px_rgba(245,158,11,0.75)]" />
              Mix / Play
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTogglePin}
            className="h-[20px] px-2 rounded-[4px] bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[9px] font-semibold text-white/60 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
            title={isPinned ? 'Unpin keyboard' : 'Pin keyboard permanently'}
          >
            {isPinned ? <PinOff className="w-2.5 h-2.5" /> : <Pin className="w-2.5 h-2.5" />}
            <span>{isPinned ? 'Unpin' : 'Pin'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-[20px] px-2 rounded-[4px] bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[9px] font-semibold text-white/55 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
            title="Close Keyboard (Esc)"
          >
            <X className="w-2.5 h-2.5" />
            <span className="hidden sm:inline">Esc</span>
          </button>
        </div>
      </div>

      {/* 6-Row Sculpted Backlit Hardware Keyboard Grid */}
      <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 overflow-hidden">
        {ROWS.map((row, rowIdx) => (
          <div
            key={rowIdx}
            className={`${row.heightClass} min-h-0 w-full flex items-stretch gap-1.5`}
          >
            {row.keys.map((key) => {
              const isActionable = Boolean(key.action);
              const isPressed = isActionable && Boolean(activeCodes?.has(key.code));
              const isAltLit = key.group === 'alt' && altHeld;
              const ledColor = ledColorForGroup(key.group);

              // Background & 3D skirt depth
              let faceStyle = {};
              if (isActionable) {
                const tint =
                  key.group === 'A'
                    ? 'rgba(0, 216, 255, 0.22)'
                    : key.group === 'B'
                    ? 'rgba(255, 51, 85, 0.22)'
                    : key.group === 'amber'
                    ? 'rgba(245, 158, 11, 0.22)'
                    : 'rgba(226, 232, 240, 0.16)';

                faceStyle = isPressed
                  ? {
                      background: tint,
                      borderColor: `${ledColor}AA`,
                      boxShadow: `inset 0 1px 3px rgba(0,0,0,0.85), 0 0 12px ${ledColor}55`,
                      transform: 'translateY(2px)',
                    }
                  : {
                      background: 'linear-gradient(180deg, #23262D 0%, #17191E 100%)',
                      borderColor: 'rgba(255,255,255,0.06)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.12), 0 3px 0 #0A0B0D, 0 4px 6px rgba(0,0,0,0.6)',
                    };
              } else if (isAltLit) {
                faceStyle = {
                  background: 'rgba(0, 216, 255, 0.20)',
                  borderColor: 'rgba(0, 216, 255, 0.7)',
                  boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.8), 0 0 12px rgba(0,216,255,0.45)',
                  transform: 'translateY(2px)',
                };
              } else {
                // Stealth lower-contrast unmapped / modifier caps
                faceStyle = {
                  background: '#14161A',
                  borderColor: 'rgba(255,255,255,0.03)',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 2px 0 #08090B',
                };
              }

              return (
                <button
                  key={key.code}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (isActionable) onTriggerKey?.(key.code);
                  }}
                  title={
                    isActionable
                      ? `Alt + ${key.label} → ${key.action} (or click)`
                      : key.label
                  }
                  className={`relative h-full min-h-0 min-w-0 rounded-[6px] border overflow-hidden transition-all duration-75 ${
                    isActionable ? 'cursor-pointer hover:brightness-110' : 'cursor-default'
                  }`}
                  style={{
                    flexGrow: key.weight,
                    flexBasis: 0,
                    ...faceStyle,
                  }}
                >
                  {isActionable ? (
                    <>
                      {/* Top-left monospace physical key legend */}
                      <span
                        className="absolute top-[3px] left-[5px] text-[9px] font-mono leading-none pointer-events-none"
                        style={{ color: isPressed ? 'rgba(255,255,255,0.78)' : 'rgba(255,255,255,0.35)' }}
                      >
                        {key.label}
                      </span>

                      {/* Center crisp non-wrapping action label */}
                      <span className="absolute inset-0 flex items-center justify-center pt-[4px] px-1 text-[9.5px] xl:text-[10px] font-semibold tracking-wide text-white/90 whitespace-nowrap pointer-events-none">
                        {key.action}
                      </span>

                      {/* Razor-thin 2px bottom inner LED light-bar */}
                      <span
                        className="absolute bottom-[3px] left-1/2 -translate-x-1/2 h-[2px] rounded-full pointer-events-none transition-all duration-75"
                        style={{
                          width: isPressed ? '72%' : '54%',
                          backgroundColor: ledColor,
                          boxShadow: isPressed
                            ? `0 0 10px ${ledColor}, 0 0 4px #FFFFFF`
                            : `0 0 8px ${ledColor}73`,
                        }}
                      />
                    </>
                  ) : (
                    <span
                      className={`w-full h-full flex items-center justify-center text-[9px] font-mono font-medium whitespace-nowrap pointer-events-none ${
                        isAltLit ? 'text-[#00D8FF]' : 'text-white/25'
                      }`}
                    >
                      {key.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
