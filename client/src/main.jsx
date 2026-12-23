import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter, Routes, Route } from 'react-router';
import App from './App.jsx';
import LastWavePage from './pages/LastWavePage.jsx';
import SquarePage from './pages/SquarePage.jsx';
import DownloadPage from './pages/DownloadPage.jsx';
import './index.css';

// Use HashRouter inside packaged Electron (file://) builds and BrowserRouter on web/Vercel
const isFileProtocol =
  typeof window !== 'undefined' && window.location.protocol === 'file:';
const Router = isFileProtocol ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/lastwave" element={<LastWavePage />} />
        <Route path="/square" element={<SquarePage />} />
        <Route path="/download" element={<DownloadPage />} />
      </Routes>
    </Router>
  </StrictMode>
);
