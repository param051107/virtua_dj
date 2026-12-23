/**
 * Open an internal app route (/lastwave, /square, /download) in a new window/tab.
 * Automatically uses HashRouter URLs on file:// (packaged Electron) and origin paths on web/dev.
 */
export function openAppRoute(route) {
  if (typeof window === 'undefined') return;
  const normalized = route.startsWith('/') ? route : `/${route}`;
  const isHashMode =
    window.location.protocol === 'file:' ||
    window.location.hash.startsWith('#/');

  const targetUrl = isHashMode
    ? `${window.location.href.split('#')[0]}#${normalized}`
    : `${window.location.origin}${normalized}`;

  window.open(targetUrl, '_blank');
}
