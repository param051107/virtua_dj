import { X, Keyboard } from 'lucide-react';

const SHORTCUT_GROUPS = [
  {
    title: 'Deck A (Hold Alt + Key)',
    items: [
      { keys: ['Alt', '1 / 2 / 3'], desc: 'Play / Cue / Stop Deck A' },
      { keys: ['Alt', '4 / 5 / 6'], desc: 'Loop / Loop ÷2 / Loop ×2' },
      { keys: ['Alt', 'Q'], desc: 'Sync Tempo & Phase (Deck A)' },
      { keys: ['Alt', 'W / E'], desc: 'Nudge Backward / Forward' },
      { keys: ['Alt', 'R / T / Y'], desc: 'Pitch - / Pitch + / Reset 0%' },
      { keys: ['Alt', 'A S D F'], desc: 'Pads 1–4 (Deck A)' },
      { keys: ['Alt', 'Z X C V'], desc: 'Pads 5–8 (Deck A)' },
      { keys: ['Alt', 'G'], desc: 'Cycle Pad Mode (Deck A)' },
    ],
  },
  {
    title: 'Deck B (Hold Alt + Key)',
    items: [
      { keys: ['Alt', '7 / 8 / 9'], desc: 'Play / Cue / Stop Deck B' },
      { keys: ['Alt', '0 / - / ='], desc: 'Loop / Loop ÷2 / Loop ×2' },
      { keys: ['Alt', 'U'], desc: 'Sync Tempo & Phase (Deck B)' },
      { keys: ['Alt', 'I / O'], desc: 'Nudge Backward / Forward' },
      { keys: ['Alt', 'P / [ / ]'], desc: 'Pitch - / Pitch + / Reset 0%' },
      { keys: ['Alt', 'J K L ;'], desc: 'Pads 1–4 (Deck B)' },
      { keys: ['Alt', 'M , . /'], desc: 'Pads 5–8 (Deck B)' },
      { keys: ['Alt', "'"], desc: 'Cycle Pad Mode (Deck B)' },
    ],
  },
  {
    title: 'Global Controls',
    items: [
      { keys: ['Hold Alt'], desc: 'Show live DJ Keyboard overlay' },
      { keys: ['Alt', '`'], desc: 'Switch Headphone PFL' },
      { keys: ['Alt', 'Bksp'], desc: 'MIX NOW (4s auto-sync crossfade)' },
      { keys: ['Alt', 'Space'], desc: 'Emergency Play' },
      { keys: ['Alt', '← / →'], desc: 'Crossfader Left / Right' },
      { keys: ['Alt', '↑ / ↓'], desc: 'All Decks Pitch + / -' },
    ],
  },
  {
    title: 'Interface',
    items: [
      { keys: ['?'], desc: 'Toggle Shortcuts Overlay' },
      { keys: ['Esc'], desc: 'Close active modal / XY Pad' },
    ],
  },
];

export default function ShortcutsModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[620px] vdj-panel-surface rounded-[4px] border border-[#4A4A4A] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[38px] px-3 bg-[#202020] border-b border-[#3A3A3A] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
            <Keyboard className="w-4 h-4 text-[#00A8E8]" />
            <span>Alt + Key DJ Shortcuts</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#999999] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-1.5">
              <h3 className="text-[10px] font-bold uppercase tracking-wider text-[#00A8E8] border-b border-[#343434] pb-1">
                {group.title}
              </h3>
              {group.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="text-[#CCCCCC] text-[10.5px]">{item.desc}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((k) => (
                      <kbd
                        key={k}
                        className="px-1.5 py-0.5 min-w-[22px] text-center rounded-[2px] bg-[#141414] border border-[#484848] font-mono text-[9.5px] font-bold text-white shadow-inner"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="px-4 py-2 bg-[#1D1D1D] border-t border-[#323232] flex items-center justify-between text-[10px] text-[#8A8A8A]">
          <span>Hold Alt anytime to preview the keyboard overlay. Clicking keycaps works without Alt.</span>
          <button
            type="button"
            onClick={onClose}
            className="vdj-btn-flat h-[24px] px-3 rounded-[2px] text-[#E0E0E0] font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
