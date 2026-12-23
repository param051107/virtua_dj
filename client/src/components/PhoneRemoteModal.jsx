import { useEffect, useState } from 'react';
import { X, Smartphone, Copy, Check, Wifi, Loader2 } from 'lucide-react';
import { fetchNetworkInfo, getApiBase } from '../utils/api';

export default function PhoneRemoteModal({ isOpen, onClose, remoteConnectedCount }) {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    fetchNetworkInfo()
      .then((data) => setInfo(data))
      .catch((err) => setError(err?.message || 'FastAPI server offline. Start it on port 8000 first.'))
      .finally(() => setLoading(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const remoteUrl = info?.remote_url || `${getApiBase()}/remote`;
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=210x210&bgcolor=0A0A0A&color=FFFFFF&margin=8&data=${encodeURIComponent(
    remoteUrl
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(remoteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[390px] rounded-2xl bg-[#111316]/95 border border-white/15 shadow-2xl overflow-hidden text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[42px] px-4 bg-white/[0.04] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
            <Smartphone className="w-4 h-4 text-[#00A8E8]" />
            <span>Phone-to-DJ Wi-Fi Remote</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center gap-3.5 text-center">
          {loading ? (
            <div className="py-10 flex flex-col items-center gap-2 text-white/70 text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-[#00A8E8]" />
              <span>Detecting local Wi-Fi IP...</span>
            </div>
          ) : error ? (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
              {error}
            </div>
          ) : (
            <>
              <div className="p-2 rounded-2xl bg-[#0A0A0A] border border-white/20 shadow-[0_0_24px_rgba(0,168,232,0.25)]">
                <img
                  src={qrImgUrl}
                  alt="Phone Remote QR Code"
                  className="w-[196px] h-[196px] rounded-lg block"
                />
              </div>

              <div className="text-xs text-white/75 leading-relaxed">
                Scan with your phone on the <strong>same Wi-Fi</strong> to search, paste Spotify/YouTube links, and send tracks directly to <strong>Deck A</strong>, <strong>Deck B</strong>, or <strong>Queue</strong>.
              </div>

              <div className="w-full flex items-center gap-1.5 bg-black/60 border border-white/15 rounded-xl px-2.5 py-2">
                <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <code className="flex-1 text-left text-[11px] font-mono text-cyan-200 truncate">
                  {remoteUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="h-[26px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {remoteConnectedCount > 0 && (
                <div className="text-[10px] font-semibold text-emerald-400">
                  {remoteConnectedCount} track{remoteConnectedCount === 1 ? '' : 's'} received from phone this session
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
