const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let tray = null;
let idleCheckInterval = null;
let isPaused = false;

const isDev = process.env.NODE_ENV !== 'production' && !app.isPackaged;

// Production Logging
const userDataPath = app.getPath('userData');
const logFilePath = path.join(userDataPath, 'app.log');
const settingsFilePath = path.join(userDataPath, 'settings.json');
const soundsDirPath = path.join(userDataPath, 'sounds');

// Ensure directories exist
try {
  if (!fs.existsSync(soundsDirPath)) {
    fs.mkdirSync(soundsDirPath, { recursive: true });
  }
} catch (e) {}

function log(message) {
  const timestamp = new Date().toISOString();
  const entry = `[${timestamp}] ${message}\n`;
  try {
    fs.appendFileSync(logFilePath, entry, 'utf8');
  } catch (err) {}
  if (isDev) {
    console.log(`[LOG] ${message}`);
  }
}

log('Application starting...');

// Default Settings
const DEFAULT_SETTINGS = {
  reminderIntervalMinutes: 30,
  snoozeMinutes: 5,
  scale: 1.0,
  enableSound: true,
  volume: 0.6,
  pauseWhenIdle: true,
  startWithWindows: false,
  isDarkMode: false,
  firstLaunch: true,
  customSounds: {},
  stats: {
    drinksToday: 0,
    remindersToday: 0,
    streakDays: 1,
    lastDate: new Date().toDateString(),
  },
};

// Settings Persistence Helpers
function loadStoredSettings() {
  try {
    if (fs.existsSync(settingsFilePath)) {
      const raw = fs.readFileSync(settingsFilePath, 'utf8');
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch (err) {
    log(`Failed to read settings: ${err.message}`);
  }
  return DEFAULT_SETTINGS;
}

function saveStoredSettings(settings) {
  try {
    const existing = loadStoredSettings();
    const merged = { ...existing, ...settings };
    fs.writeFileSync(settingsFilePath, JSON.stringify(merged, null, 2), 'utf8');
    log('Settings successfully saved to userData');
    return merged;
  } catch (err) {
    log(`Failed to save settings: ${err.message}`);
    return settings;
  }
}

// Single Instance Lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  log('Another instance already running. Exiting secondary instance.');
  app.quit();
} else {
  app.on('second-instance', () => {
    log('Second instance attempted to launch. Bringing main window to front.');
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('open-settings');
    }
  });
}

function createOverlayWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  mainWindow = new BrowserWindow({
    width: width,
    height: height,
    x: 0,
    y: 0,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    hasShadow: false,
    resizable: false,
    fullscreenable: false,
    skipTaskbar: true, // Clean background utility living in system tray
    icon: path.join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false, // Ensure timer ticks smoothly in background
    },
  });

  mainWindow.setAlwaysOnTop(true, 'screen-saver', 1);
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  const distPath = app.isPackaged
    ? path.join(app.getAppPath(), 'dist/index.html')
    : path.join(__dirname, '../../dist/index.html');

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev) {
    mainWindow.loadURL('http://localhost:5173').catch(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadFile(distPath);
      }
    });
  } else {
    mainWindow.loadFile(distPath);
  }

  mainWindow.webContents.on('did-finish-load', () => {
    log('Main window finished loading');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Build and update System Tray
function updateTrayMenu() {
  if (!tray) return;

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Silly Cat Break Reminder', enabled: false },
    { type: 'separator' },
    {
      label: 'I Got Up (+1)',
      click: () => {
        if (mainWindow) mainWindow.webContents.send('action-drink');
      },
    },
    {
      label: 'Test Reminder',
      click: () => {
        if (mainWindow) mainWindow.webContents.send('trigger-reminder');
      },
    },
    {
      label: 'Settings',
      click: () => {
        if (mainWindow) mainWindow.webContents.send('open-settings');
      },
    },
    { type: 'separator' },
    {
      label: isPaused ? 'Resume Reminders' : 'Pause Reminders',
      click: () => {
        isPaused = !isPaused;
        log(`Break reminders ${isPaused ? 'paused' : 'resumed'}`);
        if (mainWindow) mainWindow.webContents.send('toggle-pause', isPaused);
        updateTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Exit',
      click: () => {
        log('User initiated exit from System Tray');
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

// Raw-pixel fallback icon (dark circle, two white eyes) — used only if the
// bundled icon files are missing. Built from a raw BGRA bitmap rather than
// an SVG buffer, since Electron's nativeImage cannot decode SVG and a
// createFromBuffer() call on SVG data silently produces an empty image
// (which is what caused the blank tray icon).
function createFallbackTrayIcon() {
  const size = 16;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 1;
  const buf = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x - cx + 0.5;
      const dy = y - cy + 0.5;
      const inCircle = dx * dx + dy * dy <= r * r;
      const isEye =
        inCircle &&
        Math.abs(dy + 1) < 1.3 &&
        (Math.abs(dx + 3) < 1.3 || Math.abs(dx - 3) < 1.3);

      if (isEye) {
        buf[idx] = 255; buf[idx + 1] = 255; buf[idx + 2] = 255; buf[idx + 3] = 255;
      } else if (inCircle) {
        buf[idx] = 15; buf[idx + 1] = 23; buf[idx + 2] = 42; buf[idx + 3] = 255;
      } else {
        buf[idx + 3] = 0;
      }
    }
  }

  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function createTray() {
  const iconCandidates =
    process.platform === 'win32'
      ? [path.join(__dirname, '../../build/icon.ico'), path.join(__dirname, '../../build/icon.png')]
      : [path.join(__dirname, '../../build/icon.png')];

  let trayIcon = null;
  for (const candidate of iconCandidates) {
    if (fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) {
        trayIcon = img.resize({ width: 16, height: 16 });
        break;
      }
    }
  }

  if (!trayIcon) {
    log('Tray icon file missing or invalid; using generated fallback icon.');
    trayIcon = createFallbackTrayIcon();
  }

  tray = new Tray(trayIcon);
  tray.setToolTip('Silly Cat Break Reminder');

  updateTrayMenu();

  const openSettings = () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('open-settings');
    }
  };

  // Left-click opens Settings directly, in addition to the double-click
  // some platforms also fire and the right-click context menu.
  tray.on('click', openSettings);
  tray.on('double-click', openSettings);

  log('System tray initialized');
}

// System Idle & Sleep/Wake Monitoring
function startSystemMonitoring() {
  if (idleCheckInterval) clearInterval(idleCheckInterval);

  idleCheckInterval = setInterval(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        const idleTime = powerMonitor.getSystemIdleTime();
        mainWindow.webContents.send('idle-status', idleTime);
      } catch (err) {}
    }
  }, 2000);

  powerMonitor.on('suspend', () => {
    log('System entered sleep/suspend. Pausing timers.');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('power-suspend');
    }
  });

  powerMonitor.on('resume', () => {
    log('System resumed from sleep. Resuming timers cleanly.');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('power-resume');
    }
  });
}

// IPC Handlers
ipcMain.handle('get-settings', () => {
  return loadStoredSettings();
});

ipcMain.handle('save-settings', (_event, settings) => {
  return saveStoredSettings(settings);
});

ipcMain.handle('get-login-item-settings', () => {
  return app.getLoginItemSettings().openAtLogin;
});

ipcMain.handle('set-login-item-settings', (_event, enabled) => {
  log(`Setting Windows login auto-start: ${enabled}`);
  app.setLoginItemSettings({
    openAtLogin: !!enabled,
    path: process.execPath,
    args: ['--hidden'],
  });
  return app.getLoginItemSettings().openAtLogin;
});

ipcMain.handle('save-custom-audio', (_event, soundType, base64Data, extension) => {
  try {
    const fileName = `${soundType}_${Date.now()}.${extension || 'mp3'}`;
    const targetPath = path.join(soundsDirPath, fileName);
    const buffer = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(targetPath, buffer);
    log(`Saved custom audio file for ${soundType} at: ${targetPath}`);
    return `file://${targetPath.replace(/\\/g, '/')}`;
  } catch (err) {
    log(`Failed to save custom audio: ${err.message}`);
    return null;
  }
});

ipcMain.on('set-ignore-mouse-events', (event, ignore, options) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    if (ignore) {
      win.setIgnoreMouseEvents(true, { forward: true, ...options });
    } else {
      win.setIgnoreMouseEvents(false);
    }
  }
});

ipcMain.on('close-app', () => {
  log('Close app requested');
  app.quit();
});

// App Lifecycle
if (gotTheLock) {
  app.whenReady().then(() => {
    // Check auto-start initial status
    const stored = loadStoredSettings();
    if (stored.startWithWindows) {
      app.setLoginItemSettings({
        openAtLogin: true,
        path: process.execPath,
        args: ['--hidden'],
      });
    }

    createOverlayWindow();
    createTray();
    startSystemMonitoring();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createOverlayWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (idleCheckInterval) clearInterval(idleCheckInterval);
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    log('Application shutting down gracefully.');
  });
}
