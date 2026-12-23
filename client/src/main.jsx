import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter, Routes, Route } from 'react-router';
import App from './App.jsx';
import './index.css';

const LastWavePage = lazy(() => import('./pages/LastWavePage.jsx'));
const SquarePage = lazy(() => import('./pages/SquarePage.jsx'));
const DownloadPage = lazy(() => import('./pages/DownloadPage.jsx'));

// Use HashRouter inside packaged Electron (file://) builds and BrowserRouter on web/Vercel
const isFileProtocol =
  typeof window !== 'undefined' && window.location.protocol === 'file:';
const Router = isFileProtocol ? HashRouter : BrowserRouter;

function PageFallback() {
  return (
    <div className="w-screen h-screen bg-[#0B0C0F] text-white/70 flex items-center justify-center text-xs font-semibold tracking-wider uppercase">
      Loading...
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<App />} />
          <Route path="/lastwave" element={<LastWavePage />} />
          <Route path="/square" element={<SquarePage />} />
          <Route path="/download" element={<DownloadPage />} />
        </Routes>
      </Suspense>
    </Router>
  </StrictMode>
);
