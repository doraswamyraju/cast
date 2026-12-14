import { contextBridge, ipcRenderer } from 'electron';
import type { RendererSnapshot } from './types';

contextBridge.exposeInMainWorld('jciPlayer', {
  getSnapshot: (): Promise<RendererSnapshot> => ipcRenderer.invoke('player:get-snapshot'),

  pair: (payload: {
    pairingCode: string;
    serverUrl?: string;
  }): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('player:pair', payload),

  unpair: (): Promise<void> => ipcRenderer.invoke('player:unpair'),

  syncNow: (): Promise<void> => ipcRenderer.invoke('player:sync-now'),

  toggleFullscreen: (): Promise<void> => ipcRenderer.invoke('player:toggle-fullscreen'),

  recordEvent: (event: {
    campaignId: string;
    creativeId: string;
    eventType: 'STARTED' | 'COMPLETED';
    durationPlayedSec?: number;
  }): Promise<void> => ipcRenderer.invoke('player:record-event', event),

  onSnapshot: (callback: (snapshot: RendererSnapshot) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, snapshot: RendererSnapshot) => {
      callback(snapshot);
    };
    ipcRenderer.on('player:snapshot', listener);
    return () => ipcRenderer.removeListener('player:snapshot', listener);
  },
});
