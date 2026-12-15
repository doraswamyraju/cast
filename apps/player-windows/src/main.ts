import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  net,
  powerSaveBlocker,
  protocol,
  screen,
  Tray,
  type Display,
} from 'electron';
import { MediaCache } from './cache';
import { normalizeServerUrl, StateStore } from './state';
import type { PlaylistItem, RendererSnapshot } from './types';

const PLAYER_VERSION = `win-player-${app.getVersion()}`;
const SYNC_INTERVAL_MS = 30_000;
const EVENT_FLUSH_INTERVAL_MS = 15_000;

// Must be called before app is ready so <video> and <img> work seamlessly with jci-media://
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'jci-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let store: StateStore;
let cache: MediaCache;
let powerSaveId: number | null = null;
let syncTimer: NodeJS.Timeout | null = null;
let flushTimer: NodeJS.Timeout | null = null;
let isQuitting = false;

// Live runtime flags
let runtimeSuspended = false;
let runtimeOnline = false;
let runtimeSyncing = false;
let runtimeLastSyncAt: string | null = null;
let runtimeLastError: string | null = null;
let runtimeReadyPlaylist: PlaylistItem[] = [];

function getAssetIconPath(): string {
  return path.join(__dirname, '..', 'assets', 'icon.png');
}

function getTargetDisplay(): {
  display: Display;
  isSecondary: boolean;
  label: string;
} {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const preferredId = store.get().selectedDisplayId;

  if (preferredId !== 'auto') {
    const match = displays.find((d) => String(d.id) === preferredId);
    if (match) {
      const idx = displays.indexOf(match) + 1;
      return {
        display: match,
        isSecondary: match.id !== primary.id,
        label: `Monitor ${idx} (${match.bounds.width}×${match.bounds.height})`,
      };
    }
  }

  // Auto mode: prefer first non-primary display (Monitor 2)
  const secondary = displays.find((d) => d.id !== primary.id);
  if (secondary) {
    const idx = displays.indexOf(secondary) + 1;
    return {
      display: secondary,
      isSecondary: true,
      label: `Monitor ${idx} (${secondary.bounds.width}×${secondary.bounds.height})`,
    };
  }

  return {
    display: primary,
    isSecondary: false,
    label: `Primary Monitor (${primary.bounds.width}×${primary.bounds.height})`,
  };
}

function buildSnapshot(): RendererSnapshot {
  const s = store.get();
  const target = getTargetDisplay();
  return {
    paired: Boolean(s.deviceToken),
    suspended: runtimeSuspended,
    isOnline: runtimeOnline,
    syncing: runtimeSyncing,
    lastSyncAt: runtimeLastSyncAt,
    lastError: runtimeLastError,
    serverUrl: s.serverUrl,
    deviceInfo: s.deviceInfo,
    playlistVersion: s.playlistVersion,
    playlist: runtimeReadyPlaylist,
    cachedCount: runtimeReadyPlaylist.length,
    queuedEventsCount: s.eventQueue.length,
    displayMode:
      target.isSecondary || s.selectedDisplayId !== 'auto'
        ? 'secondary-fullscreen'
        : 'single-monitor',
    displayLabel: target.label,
    playerVersion: PLAYER_VERSION,
  };
}

function broadcastSnapshot(): void {
  const snapshot = buildSnapshot();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('player:snapshot', snapshot);
  }
  rebuildTrayMenu();
}

const WIN_RUN_REG_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const WIN_RUN_REG_VALUE = 'JCICastPlayer';

function getStartupShortcutPath(): string {
  return path.join(
    app.getPath('appData'),
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    'Startup',
    'JCI Cast Player.lnk'
  );
}

function getLaunchExecutablePath(): string {
  // For electron-builder Portable builds, process.execPath is a temporary %TEMP% path
  // that vanishes on reboot; PORTABLE_EXECUTABLE_FILE points to the real .exe location.
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
}

function appendStartupLog(message: string): void {
  try {
    const logPath = path.join(app.getPath('userData'), 'startup.log');
    fs.appendFileSync(
      logPath,
      `[${new Date().toISOString()}] ${message}\n`,
      'utf8'
    );
  } catch {
    // Ignore log errors
  }
}

function isAutoStartRegistered(): boolean {
  if (process.platform !== 'win32') return store.get().autoStart;
  try {
    execFileSync('reg', ['query', WIN_RUN_REG_KEY, '/v', WIN_RUN_REG_VALUE], {
      stdio: 'ignore',
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

function applyAutoStartSetting(enabled: boolean): void {
  try {
    if (!app.isPackaged) return;

    if (process.platform === 'win32') {
      const targetExe = getLaunchExecutablePath();
      const legacyShortcut = getStartupShortcutPath();

      // Remove legacy Startup folder shortcut so Windows doesn't double-launch or ignore it
      if (fs.existsSync(legacyShortcut)) {
        fs.rmSync(legacyShortcut, { force: true });
      }

      if (enabled) {
        const regCommand = `"${targetExe}" --autostart`;
        execFileSync(
          'reg',
          [
            'add',
            WIN_RUN_REG_KEY,
            '/v',
            WIN_RUN_REG_VALUE,
            '/t',
            'REG_SZ',
            '/d',
            regCommand,
            '/f',
          ],
          { stdio: 'ignore', windowsHide: true }
        );
        appendStartupLog(`Auto-start enabled in HKCU Run: ${regCommand}`);
      } else {
        try {
          execFileSync(
            'reg',
            ['delete', WIN_RUN_REG_KEY, '/v', WIN_RUN_REG_VALUE, '/f'],
            { stdio: 'ignore', windowsHide: true }
          );
        } catch {
          // Value may not exist
        }
        appendStartupLog('Auto-start disabled in HKCU Run');
      }
      return;
    }

    app.setLoginItemSettings({
      openAtLogin: enabled,
      openAsHidden: false,
    });
  } catch (err) {
    appendStartupLog(
      `Failed to configure auto-start: ${err instanceof Error ? err.message : String(err)}`
    );
    console.error('[autostart] Failed to configure HKCU Run entry:', err);
  }
}

function createOrRecreateWindow(): void {
  const s = store.get();
  const paired = Boolean(s.deviceToken);
  const target = getTargetDisplay();
  const lockToMonitor =
    paired && (target.isSecondary || s.selectedDisplayId !== 'auto');

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.destroy();
    mainWindow = null;
  }

  if (lockToMonitor) {
    const { x, y, width, height } = target.display.bounds;
    mainWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      resizable: true,
      movable: false,
      minimizable: false,
      skipTaskbar: true,
      fullscreenable: true,
      backgroundColor: '#000000',
      show: true,
      icon: getAssetIconPath(),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    const enforceMonitorFullscreen = () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const freshTarget = getTargetDisplay();
      if (!freshTarget.isSecondary && store.get().selectedDisplayId === 'auto') return;
      mainWindow.setBounds(freshTarget.display.bounds);
      mainWindow.setFullScreen(true);
      mainWindow.setAlwaysOnTop(true, 'normal');
      mainWindow.show();
      mainWindow.blur();
    };

    mainWindow.once('ready-to-show', enforceMonitorFullscreen);
    mainWindow.webContents.once('did-finish-load', enforceMonitorFullscreen);
    setTimeout(enforceMonitorFullscreen, 3000);
  } else {
    // Pairing window OR single-monitor preview window on primary display
    const primary = screen.getPrimaryDisplay();
    const width = paired ? 960 : 500;
    const height = paired ? 580 : 620;
    const x = Math.round(primary.workArea.x + (primary.workArea.width - width) / 2);
    const y = Math.round(primary.workArea.y + (primary.workArea.height - height) / 2);

    mainWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      minWidth: 440,
      minHeight: 520,
      frame: true,
      autoHideMenuBar: true,
      backgroundColor: '#020617',
      title: 'JCI Cast Player',
      icon: getAssetIconPath(),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
  }

  mainWindow.on('close', (e) => {
    if (!isQuitting && store.get().deviceToken) {
      // Minimize to tray instead of killing ad playback accidentally
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    broadcastSnapshot();
  });

  void mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

function rebuildTrayMenu(): void {
  if (!tray) return;

  const s = store.get();
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();

  const statusText = !s.deviceToken
    ? 'Not Paired'
    : runtimeSuspended
      ? 'Suspended by Admin'
      : runtimeOnline
        ? `Online • ${s.deviceInfo?.name ?? 'Display'}`
        : `Offline (Cached Playback) • ${s.deviceInfo?.name ?? 'Display'}`;

  tray.setToolTip(`JCI Cast Player — ${statusText}`);

  const displayMenuItems: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'Auto (Secondary Monitor)',
      type: 'radio',
      checked: s.selectedDisplayId === 'auto',
      click: () => {
        store.update({ selectedDisplayId: 'auto' });
        createOrRecreateWindow();
        broadcastSnapshot();
      },
    },
    { type: 'separator' },
    ...displays.map((d, index) => ({
      label: `Monitor ${index + 1} (${d.bounds.width}×${d.bounds.height})${
        d.id === primary.id ? ' — Primary' : ''
      }`,
      type: 'radio' as const,
      checked: s.selectedDisplayId === String(d.id),
      click: () => {
        store.update({ selectedDisplayId: String(d.id) });
        createOrRecreateWindow();
        broadcastSnapshot();
      },
    })),
  ];

  const menu = Menu.buildFromTemplate([
    { label: `JCI Cast Player (${PLAYER_VERSION})`, enabled: false },
    { label: statusText, enabled: false },
    { type: 'separator' },
    {
      label: 'Show Player Window',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) {
          createOrRecreateWindow();
        } else {
          const target = getTargetDisplay();
          mainWindow.setBounds(target.display.bounds);
          if (target.isSecondary || store.get().selectedDisplayId !== 'auto') {
            mainWindow.setFullScreen(true);
          }
          mainWindow.show();
          mainWindow.blur();
        }
      },
    },
    {
      label: 'Select Display Monitor',
      submenu: displayMenuItems,
    },
    {
      label: 'Sync Playlist Now',
      enabled: Boolean(s.deviceToken),
      click: () => {
        void syncPlaylist();
      },
    },
    {
      label: isAutoStartRegistered()
        ? 'Start Automatically with Windows (Active)'
        : 'Start Automatically with Windows',
      type: 'checkbox',
      checked: s.autoStart,
      click: (item) => {
        store.update({ autoStart: item.checked });
        applyAutoStartSetting(item.checked);
        rebuildTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Re-pair / Change Screen',
      enabled: Boolean(s.deviceToken),
      click: () => {
        performUnpair();
      },
    },
    {
      label: 'Quit JCI Cast Player',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
}

function setupTray(): void {
  const icon = nativeImage.createFromPath(getAssetIconPath()).resize({
    width: 16,
    height: 16,
  });
  tray = new Tray(icon);
  tray.on('double-click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createOrRecreateWindow();
    } else {
      mainWindow.show();
    }
  });
  rebuildTrayMenu();
}

function performUnpair(): void {
  store.update({
    deviceToken: null,
    deviceInfo: null,
    playlistVersion: null,
    cachedPlaylist: [],
  });
  runtimeReadyPlaylist = [];
  runtimeSuspended = false;
  runtimeOnline = false;
  runtimeLastError = null;
  createOrRecreateWindow();
  broadcastSnapshot();
}

async function syncPlaylist(): Promise<void> {
  const s = store.get();
  if (!s.deviceToken || runtimeSyncing) return;

  runtimeSyncing = true;
  broadcastSnapshot();

  try {
    const target = getTargetDisplay();
    // Send heartbeat metadata (playerVersion + resolution) alongside playlist sync
    void fetch(`${s.serverUrl}/api/v1/device/heartbeat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Token': s.deviceToken,
      },
      body: JSON.stringify({
        playerVersion: PLAYER_VERSION,
        resolution: `${target.display.bounds.width}x${target.display.bounds.height}`,
      }),
    }).catch(() => {});

    const res = await fetch(`${s.serverUrl}/api/v1/device/playlist`, {
      headers: { 'X-Device-Token': s.deviceToken },
    });

    if (res.status === 403) {
      runtimeSuspended = true;
      runtimeOnline = true;
      runtimeLastError = 'Display suspended by administrator.';
      return;
    }

    if (res.status === 401) {
      performUnpair();
      return;
    }

    if (!res.ok) {
      throw new Error(`Server returned HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      device?: PersistedDevicePayload;
      playlistVersion?: string;
      items?: PlaylistItem[];
    };

    runtimeSuspended = false;
    runtimeOnline = true;
    runtimeLastError = null;
    runtimeLastSyncAt = new Date().toISOString();

    const items = Array.isArray(data.items) ? data.items : [];
    const { readyItems, newlyDownloaded } = await cache.syncPlaylistMedia(
      s.serverUrl,
      items
    );

    for (const downloaded of newlyDownloaded) {
      store.enqueueEvent({
        campaignId: downloaded.campaignId,
        creativeId: downloaded.creativeId,
        eventType: 'DOWNLOADED',
      });
    }

    runtimeReadyPlaylist = readyItems;
    store.update({
      deviceInfo: data.device ?? s.deviceInfo,
      playlistVersion: data.playlistVersion ?? null,
      cachedPlaylist: items,
    });
  } catch (err) {
    runtimeOnline = false;
    runtimeLastError =
      err instanceof Error ? err.message : 'Network error (playing cached media)';
    // Keep playing whatever is already verified on local disk
    if (runtimeReadyPlaylist.length === 0 && s.cachedPlaylist.length > 0) {
      runtimeReadyPlaylist = cache.resolveCachedItems(s.cachedPlaylist);
    }
  } finally {
    runtimeSyncing = false;
    broadcastSnapshot();
  }
}

interface PersistedDevicePayload {
  id: string;
  name: string;
  businessName: string;
  area: string;
  city: string;
  status?: string;
}

async function flushEvents(): Promise<void> {
  const s = store.get();
  if (!s.deviceToken || s.eventQueue.length === 0) return;

  const batch = s.eventQueue.slice(0, 50);
  try {
    const res = await fetch(`${s.serverUrl}/api/v1/device/events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Token': s.deviceToken,
      },
      body: JSON.stringify({ events: batch }),
    });
    if (res.ok) {
      store.shiftEvents(batch.length);
      broadcastSnapshot();
    }
  } catch {
    // Keep queued locally for next retry
  }
}

function startBackgroundLoops(): void {
  if (syncTimer) clearInterval(syncTimer);
  if (flushTimer) clearInterval(flushTimer);

  syncTimer = setInterval(() => {
    void syncPlaylist();
  }, SYNC_INTERVAL_MS);

  flushTimer = setInterval(() => {
    void flushEvents();
  }, EVENT_FLUSH_INTERVAL_MS);
}

function registerIpcHandlers(): void {
  ipcMain.handle('player:get-snapshot', () => buildSnapshot());

  ipcMain.handle(
    'player:pair',
    async (_event, payload: { pairingCode: string; serverUrl?: string }) => {
      const code = String(payload.pairingCode ?? '').trim().toUpperCase();
      if (!code) {
        return { ok: false, error: 'Please enter the 6-character pairing code.' };
      }

      const serverUrl = normalizeServerUrl(
        payload.serverUrl ?? store.get().serverUrl
      );
      const target = getTargetDisplay();

      try {
        const res = await fetch(`${serverUrl}/api/v1/device/pair`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pairingCode: code,
            playerVersion: PLAYER_VERSION,
            resolution: `${target.display.bounds.width}x${target.display.bounds.height}`,
          }),
        });

        const data = (await res.json()) as {
          deviceToken?: string;
          device?: PersistedDevicePayload;
          message?: string;
        };

        if (!res.ok || !data.deviceToken) {
          return { ok: false, error: data.message ?? `Pairing failed (HTTP ${res.status})` };
        }

        store.update({
          serverUrl,
          deviceToken: data.deviceToken,
          deviceInfo: data.device ?? null,
        });

        runtimeSuspended = false;
        runtimeOnline = true;
        runtimeLastError = null;

        // Immediately snap to Monitor 2 fullscreen and sync playlist
        createOrRecreateWindow();
        void syncPlaylist();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? `Could not connect to ${serverUrl}: ${err.message}`
              : 'Network connection failed.',
        };
      }
    }
  );

  ipcMain.handle('player:unpair', () => {
    performUnpair();
  });

  ipcMain.handle('player:sync-now', async () => {
    await syncPlaylist();
    await flushEvents();
  });

  ipcMain.handle('player:toggle-fullscreen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  ipcMain.handle(
    'player:record-event',
    (
      _event,
      ev: {
        campaignId: string;
        creativeId: string;
        eventType: 'STARTED' | 'COMPLETED';
        durationPlayedSec?: number;
      }
    ) => {
      store.enqueueEvent(ev);
    }
  );
}

// Enforce single instance
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
    }
  });

  app.whenReady().then(() => {
    const userDataDir = app.getPath('userData');
    appendStartupLog(
      `App ready (v${app.getVersion()}) argv=${JSON.stringify(process.argv)} execPath=${process.execPath} displays=${screen.getAllDisplays().length}`
    );
    store = new StateStore(userDataDir);
    cache = new MediaCache(userDataDir);

    // Serve cached local media securely with Range support for MP4 videos
    protocol.handle('jci-media', (request) => {
      try {
        const parsed = new URL(request.url);
        const fileName = decodeURIComponent(path.basename(parsed.pathname));
        const localPath = cache.getLocalFilePath(fileName);
        if (!fs.existsSync(localPath)) {
          return new Response('Not found', { status: 404 });
        }
        return net.fetch(pathToFileURL(localPath).toString(), {
          headers: request.headers,
        });
      } catch {
        return new Response('Bad request', { status: 400 });
      }
    });

    // Load cached offline playlist immediately so ads start even before Wi-Fi connects after reboot
    runtimeReadyPlaylist = cache.resolveCachedItems(store.get().cachedPlaylist);

    // Prevent Windows from sleeping the ad monitor
    powerSaveId = powerSaveBlocker.start('prevent-display-sleep');

    // Ensure auto-start matches saved preference
    applyAutoStartSetting(store.get().autoStart);

    registerIpcHandlers();
    setupTray();
    startBackgroundLoops();

    const launchedFromStartup = process.argv.includes('--autostart');
    const launchWindow = () => {
      createOrRecreateWindow();
      if (store.get().deviceToken) {
        void syncPlaylist();
        void flushEvents();
      }
    };

    if (launchedFromStartup) {
      // Wait briefly on Windows login so Explorer & Monitor 2 driver finish initializing
      setTimeout(launchWindow, 5000);
      // Secondary check at 15s in case an HDMI monitor wakes slowly after login
      setTimeout(() => {
        if (store.get().deviceToken && (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible())) {
          launchWindow();
        }
      }, 15000);
    } else {
      launchWindow();
    }

    // Auto-recover if Monitor 2 is plugged in / unplugged / rearranged
    const handleDisplayChange = () => {
      if (store.get().deviceToken) {
        createOrRecreateWindow();
      }
      broadcastSnapshot();
    };
    screen.on('display-added', handleDisplayChange);
    screen.on('display-removed', handleDisplayChange);
    screen.on('display-metrics-changed', handleDisplayChange);
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (syncTimer) clearInterval(syncTimer);
    if (flushTimer) clearInterval(flushTimer);
    if (powerSaveId !== null && powerSaveBlocker.isStarted(powerSaveId)) {
      powerSaveBlocker.stop(powerSaveId);
    }
  });
}
