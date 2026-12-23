const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = '8000';
const DEV_SERVER_URL = 'http://127.0.0.1:5173';

let mainWindow = null;
let backendProcess = null;

function isBackendRunning() {
  return new Promise((resolve) => {
    const req = http.get(
      { host: BACKEND_HOST, port: Number(BACKEND_PORT), path: '/health', timeout: 800 },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

function getBundledBackendPath() {
  const exeName = process.platform === 'win32' ? 'vdj-backend.exe' : 'vdj-backend';
  const prodPath = path.join(process.resourcesPath, 'backend', exeName);
  if (fs.existsSync(prodPath)) return prodPath;

  // Allow testing packaged backend locally from server/dist/
  const localDistPath = path.join(__dirname, '..', 'server', 'dist', exeName);
  if (fs.existsSync(localDistPath)) return localDistPath;

  return null;
}

function getDevVenvPython() {
  const serverDir = path.join(__dirname, '..', 'server');
  const winPy = path.join(serverDir, '.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(winPy)) return winPy;
  const posixPy = path.join(serverDir, '.venv', 'bin', 'python');
  if (fs.existsSync(posixPy)) return posixPy;
  return null;
}

async function startBackend() {
  // Reuse an already-running backend on 127.0.0.1:8000
  if (await isBackendRunning()) {
    console.log(`[electron] Backend already running at http://${BACKEND_HOST}:${BACKEND_PORT}`);
    return;
  }

  const binPath = getBundledBackendPath();
  if (binPath) {
    console.log(`[electron] Spawning bundled backend: ${binPath}`);
    backendProcess = spawn(binPath, ['--host', BACKEND_HOST, '--port', BACKEND_PORT], {
      stdio: 'ignore',
      windowsHide: true,
      detached: false,
    });
  } else if (!app.isPackaged) {
    // Dev mode fallback: automatically launch FastAPI using server/.venv so `npm run electron:dev` just works!
    const pyPath = getDevVenvPython();
    const mainScript = path.join(__dirname, '..', 'server', 'main.py');
    if (!pyPath || !fs.existsSync(mainScript)) {
      console.warn('[electron] Dev backend not started: server/.venv python or server/main.py not found.');
      return;
    }
    console.log(`[electron] Spawning dev backend: ${pyPath} ${mainScript}`);
    backendProcess = spawn(
      pyPath,
      [mainScript, '--host', BACKEND_HOST, '--port', BACKEND_PORT],
      {
        cwd: path.join(__dirname, '..', 'server'),
        stdio: 'pipe',
        windowsHide: true,
        detached: false,
      }
    );
    backendProcess.stderr?.on('data', (chunk) => {
      const text = chunk.toString().trim();
      if (text) console.warn(`[backend] ${text}`);
    });
  } else {
    console.warn('[electron] Bundled vdj-backend binary not found.');
    return;
  }

  backendProcess.on('error', (err) => {
    console.error('[electron] Failed to start backend:', err);
    backendProcess = null;
  });

  backendProcess.on('exit', (code, signal) => {
    console.log(`[electron] Backend exited (code=${code}, signal=${signal})`);
    backendProcess = null;
  });
}

function stopBackend() {
  if (!backendProcess || !backendProcess.pid) return;
  const pid = backendProcess.pid;
  backendProcess = null;

  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      process.kill(pid, 'SIGTERM');
    }
  } catch (err) {
    console.error('[electron] Error stopping backend:', err);
  }
}

function createWindowOptions({ width = 1440, height = 900, minWidth = 1024, minHeight = 680 } = {}) {
  return {
    width,
    height,
    minWidth,
    minHeight,
    backgroundColor: '#0B0C0F',
    autoHideMenuBar: true,
    show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // Keep Web Audio, Automix, and BroadcastChannel active across background windows
      backgroundThrottling: false,
    },
  };
}

const DEV_SERVER_ORIGINS = [
  'http://127.0.0.1:5173',
  'http://localhost:5173',
];

function isInternalAppUrl(url = '') {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('file://')) return true;
  if (DEV_SERVER_ORIGINS.some((origin) => url.startsWith(origin))) return true;
  if (
    url.includes('/lastwave') ||
    url.includes('/square') ||
    url.includes('/download')
  ) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return true;
      }
    } catch {
      // Relative route like /lastwave or #/lastwave
      return true;
    }
  }
  return false;
}

function attachWindowOpenHandler(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternalAppUrl(url)) {
      // Open internal routes (/lastwave, /square, /download) in a visible dark child window
      // sharing the same origin/session so BroadcastChannel("vdj-lastwave-bridge") works!
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1280,
          height: 820,
          minWidth: 900,
          minHeight: 600,
          backgroundColor: '#0B0C0F',
          autoHideMenuBar: true,
          show: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            backgroundThrottling: false,
            preload: path.join(__dirname, 'preload.js'),
          },
        },
      };
    }

    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  win.webContents.on('did-create-window', (childWin) => {
    attachWindowOpenHandler(childWin);
    childWin.once('ready-to-show', () => {
      if (!childWin.isDestroyed()) childWin.show();
    });
  });
}

function loadAppRoute(win, hashRoute = '') {
  const cleanHash = hashRoute ? (hashRoute.startsWith('#') ? hashRoute : `#${hashRoute}`) : '';

  if (app.isPackaged) {
    const indexPath = path.join(__dirname, '..', 'client', 'dist', 'index.html');
    win.loadFile(indexPath, cleanHash ? { hash: cleanHash.replace(/^#/, '') } : undefined);
  } else {
    const routePath = cleanHash ? cleanHash.replace(/^#/, '') : '';
    win.loadURL(`${DEV_SERVER_URL}${routePath}`);
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow(createWindowOptions());
  attachWindowOpenHandler(mainWindow);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  loadAppRoute(mainWindow);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await startBackend();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  stopBackend();
});
