import { useMemo } from 'react';
import { Link } from 'react-router';
import {
  ArrowLeft,
  Download,
  Monitor,
  Apple,
  Terminal,
  Cpu,
  HardDrive,
  Radio,
  Sparkles,
  ExternalLink,
} from 'lucide-react';

// Replace with your GitHub username and repository name before publishing
const RELEASES_LATEST_URL = 'https://github.com/<YOUR_USERNAME>/<YOUR_REPO>/releases/latest';

function detectUserOS() {
  if (typeof navigator === 'undefined') return 'windows';
  const ua = `${navigator.userAgent || ''} ${navigator.platform || ''}`.toLowerCase();
  if (ua.includes('mac') || ua.includes('darwin')) return 'mac';
  if (ua.includes('linux')) return 'linux';
  return 'windows';
}

const PLATFORMS = [
  {
    id: 'windows',
    name: 'Windows',
    subtitle: 'Windows 10 / 11 (x64)',
    icon: Monitor,
    accent: '#00A8E8',
    primaryLabel: 'Download Installer (.exe)',
    formats: ['NSIS Installer (.exe)'],
    notes: 'Includes bundled Python FastAPI backend and desktop shortcut.',
  },
  {
    id: 'mac',
    name: 'macOS',
    subtitle: 'Apple Silicon & Intel (arm64 / x64)',
    icon: Apple,
    accent: '#E2E8F0',
    primaryLabel: 'Download Disk Image (.dmg)',
    formats: ['macOS DMG (.dmg)'],
    notes: 'Drag into Applications. Right-click Open on first launch if unsigned.',
  },
  {
    id: 'linux',
    name: 'Linux',
    subtitle: 'Ubuntu / Debian / Arch (x64)',
    icon: Terminal,
    accent: '#22C55E',
    primaryLabel: 'Download AppImage / .deb',
    formats: ['AppImage (.AppImage)', 'Debian Package (.deb)'],
    notes: 'Run chmod +x on AppImage or install the .deb package with dpkg/apt.',
  },
];

export default function DownloadPage() {
  const detectedOS = useMemo(() => detectUserOS(), []);

  return (
    <div className="min-h-screen w-screen bg-[#0B0C0F] text-white flex flex-col overflow-y-auto relative select-none">
      {/* Subtle ambient club lighting */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 left-1/4 w-[520px] h-[520px] rounded-full bg-[#00A8E8]/12 blur-[140px]" />
        <div className="absolute -bottom-40 right-1/4 w-[520px] h-[520px] rounded-full bg-[#E53935]/12 blur-[140px]" />
      </div>

      {/* Slim Top Navigation */}
      <header className="relative z-10 h-[56px] px-6 border-b border-white/[0.08] bg-[#0B0C0F]/80 backdrop-blur-xl flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center h-[24px] rounded-[3px] overflow-hidden border border-black/70 shadow-md">
            <span className="px-2 h-full flex items-center bg-[#D32F2F] text-white font-black italic text-[12px] leading-none">
              VIRTUAL
            </span>
            <span className="px-2 h-full flex items-center bg-[#0D0F12] text-white font-black italic text-[12px] leading-none">
              DJ
            </span>
          </div>
          <span className="text-[11px] font-bold tracking-[0.18em] uppercase text-white/50">
            Desktop Edition
          </span>
        </div>

        <Link
          to="/"
          className="h-[32px] px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[11px] font-bold text-white flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to DJ Console</span>
        </Link>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-[1040px] w-full mx-auto px-6 py-14 flex flex-col items-center gap-10">
        {/* Hero */}
        <div className="text-center flex flex-col items-center gap-4 max-w-[680px]">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/12 text-[10px] font-bold uppercase tracking-[0.2em] text-[#7DD3FC]">
            <Sparkles className="w-3 h-3" />
            <span>Zero Setup Required • Bundled Audio Backend</span>
          </span>

          <h1 className="text-[38px] sm:text-[48px] font-black tracking-tight leading-[1.08] bg-gradient-to-b from-white to-white/65 bg-clip-text text-transparent">
            VirtualDJ + LastWave Desktop
          </h1>

          <p className="text-[14px] sm:text-[15px] text-white/60 leading-relaxed">
            Full 4-deck Web Audio mixer, LastWave, Square Liquid Glass, Spotifry 320K, and Phone Wi-Fi Remote
            — packaged natively with an embedded FastAPI + yt-dlp backend.
          </p>

          <a
            href={RELEASES_LATEST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 h-[42px] px-6 rounded-full bg-[#00A8E8] hover:bg-[#2EC5FF] text-[#05090D] font-extrabold text-[13px] flex items-center gap-2 shadow-[0_0_28px_rgba(0,168,232,0.45)] transition-transform active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>
              Download for {PLATFORMS.find((p) => p.id === detectedOS)?.name || 'Desktop'}
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-75" />
          </a>
        </div>

        {/* OS Cards Grid */}
        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-4">
          {PLATFORMS.map((plat) => {
            const Icon = plat.icon;
            const isRecommended = plat.id === detectedOS;

            return (
              <article
                key={plat.id}
                className="relative rounded-2xl p-5 flex flex-col gap-4 transition-all bg-white/[0.04] backdrop-blur-xl border"
                style={{
                  borderColor: isRecommended ? plat.accent : 'rgba(255,255,255,0.1)',
                  boxShadow: isRecommended
                    ? `0 0 30px ${plat.accent}24, inset 0 1px 0 rgba(255,255,255,0.18)`
                    : 'inset 0 1px 0 rgba(255,255,255,0.08)',
                }}
              >
                {isRecommended && (
                  <span
                    className="absolute top-3 right-3 px-2 py-[2px] rounded-full text-[9px] font-black uppercase tracking-wider text-black"
                    style={{ backgroundColor: plat.accent }}
                  >
                    Detected OS
                  </span>
                )}

                <div className="flex items-center gap-3">
                  <div
                    className="w-[42px] h-[42px] rounded-xl flex items-center justify-center border border-white/15 bg-black/40"
                    style={{ color: plat.accent }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[16px] font-extrabold text-white">{plat.name}</h2>
                    <p className="text-[11px] text-white/50">{plat.subtitle}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {plat.formats.map((fmt) => (
                    <span
                      key={fmt}
                      className="px-2 py-0.5 rounded-md bg-black/40 border border-white/10 text-[10px] font-mono text-white/75"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>

                <p className="text-[11.5px] text-white/55 leading-relaxed flex-1">{plat.notes}</p>

                <a
                  href={RELEASES_LATEST_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-[36px] rounded-xl font-bold text-[12px] flex items-center justify-center gap-1.5 transition-all active:scale-95 border"
                  style={{
                    backgroundColor: isRecommended ? plat.accent : 'rgba(255,255,255,0.08)',
                    borderColor: isRecommended ? plat.accent : 'rgba(255,255,255,0.14)',
                    color: isRecommended ? '#05090D' : '#FFFFFF',
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{plat.primaryLabel}</span>
                </a>
              </article>
            );
          })}
        </div>

        {/* Highlights Strip */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          {[
            {
              icon: Cpu,
              title: 'Embedded FastAPI Server',
              desc: 'PyInstaller binary spawns silently on 127.0.0.1:8000 and quits cleanly with the app.',
            },
            {
              icon: HardDrive,
              title: 'OS App-Data Audio Cache',
              desc: 'Atomic temp-file downloads stored in your writable user directory for instant seeking.',
            },
            {
              icon: Radio,
              title: 'Multi-Window Sync',
              desc: 'Pop out LastWave or Square in separate desktop windows linked via BroadcastChannel.',
            },
          ].map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-4 flex items-start gap-3"
            >
              <Icon className="w-4 h-4 text-[#00A8E8] shrink-0 mt-0.5" />
              <div>
                <div className="text-[12px] font-bold text-white">{title}</div>
                <p className="text-[10.5px] text-white/50 mt-0.5 leading-relaxed">{desc}</p>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-white/35 font-mono text-center">
          Release link target: {RELEASES_LATEST_URL}
        </p>
      </main>
    </div>
  );
}
