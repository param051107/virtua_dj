const API_BASE_KEY = 'vdj_api_base_url';
const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000')
  .trim()
  .replace(/\/+$/, '');
export const DEFAULT_API_BASE = API_BASE;

export function getApiBase() {
  try {
    const saved = localStorage.getItem(API_BASE_KEY);
    return (saved && saved.trim()) ? saved.trim().replace(/\/+$/, '') : DEFAULT_API_BASE;
  } catch {
    return DEFAULT_API_BASE;
  }
}

export async function checkHealth() {
  const res = await fetch(`${getApiBase()}/health`, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchTrendingLastWave() {
  const base = getApiBase();
  try {
    const res = await fetch(`${base}/trending`, { signal: AbortSignal.timeout(10000) });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.results) && data.results.length > 0) {
        return data.results;
      }
    }
  } catch {
    // Fallback to quick picks search
  }
  return searchLastWaveOnline('top hits dance remix');
}

export async function verifyProviderModule(providerUrl) {
  const url = `${getApiBase()}/verify-provider?url=${encodeURIComponent(providerUrl)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Verification failed (${res.status})`);
  }
  return res.json();
}

export async function searchLastWaveOnline(query) {
  const url = `${getApiBase()}/search?q=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Search failed (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}

export function getStreamUrl(videoId) {
  return `${getApiBase()}/stream/${encodeURIComponent(videoId)}`;
}

export async function requestStemsSeparation(videoId) {
  const res = await fetch(`${getApiBase()}/stems/${encodeURIComponent(videoId)}`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Stems request failed (${res.status})`);
  }
  const data = await res.json();
  if (data.status === 'ready' && data.stems) {
    const base = getApiBase();
    const resolved = {};
    for (const [key, path] of Object.entries(data.stems)) {
      resolved[key] = path.startsWith('http') ? path : `${base}${path}`;
    }
    return { ...data, stems: resolved };
  }
  return data;
}

export async function scanLastWaveLocal(folder) {
  const url = `${getApiBase()}/lastwave-local?folder=${encodeURIComponent(folder)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Folder scan failed (${res.status})`);
  }
  return res.json();
}

export async function importSpotifyUrl(spotifyUrl) {
  const url = `${getApiBase()}/spotify/import?url=${encodeURIComponent(spotifyUrl)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Spotify import failed (${res.status})`);
  }
  return res.json();
}

export async function fetchNetworkInfo() {
  const res = await fetch(`${getApiBase()}/network-info`, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function pollRemoteQueue(sinceSeq = 0) {
  const res = await fetch(`${getApiBase()}/remote/queue?since=${sinceSeq}`, {
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function searchSpotifry(query, source = 'all') {
  const url = `${getApiBase()}/spotifry/search?q=${encodeURIComponent(query)}&source=${encodeURIComponent(source)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Spotifry search failed (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data.results) ? data.results : [];
}

export function getSpotifryProxyUrl(streamUrl) {
  return `${getApiBase()}/spotifry/proxy-audio?url=${encodeURIComponent(streamUrl)}`;
}

export async function prefetchSpotifryIds(ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  try {
    await fetch(`${getApiBase()}/spotifry/prefetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
  } catch {
    // Non-blocking background optimization
  }
}

export async function fetchSyncedLyrics({ title, artist = '', duration = null }) {
  const params = new URLSearchParams({ title: title || '' });
  if (artist) params.set('artist', artist);
  if (duration && duration > 0) params.set('duration', String(Math.round(duration)));
  const res = await fetch(`${getApiBase()}/lyrics?${params.toString()}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Lyrics request failed (${res.status})`);
  return res.json();
}

export async function exportBackupJson(payload) {
  const res = await fetch(`${getApiBase()}/backup/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Backup export failed (${res.status})`);
  return res.blob();
}

export function getLocalFileUrl(filepath) {
  return `${getApiBase()}/local-file?path=${encodeURIComponent(filepath)}`;
}
