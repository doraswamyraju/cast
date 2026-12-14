export interface PairedDeviceInfo {
  id: string;
  name: string;
  businessName: string;
  area: string;
  city: string;
  status?: string;
}

export interface PlaylistItem {
  slotIndex: number;
  campaignId: string;
  campaignName: string;
  creativeId: string;
  title: string;
  type: 'IMAGE' | 'VIDEO';
  mimeType: string;
  url: string;
  localUrl?: string;
  sha256: string;
  fileSizeBytes: number;
  durationSec: number;
  priority: number;
  businessName: string;
}

export interface QueuedPlaybackEvent {
  campaignId: string;
  creativeId: string;
  eventType: 'DOWNLOADED' | 'STARTED' | 'COMPLETED';
  durationPlayedSec?: number;
  occurredAt: string;
}

export interface PersistedState {
  serverUrl: string;
  deviceToken: string | null;
  deviceInfo: PairedDeviceInfo | null;
  selectedDisplayId: string; // 'auto' or String(display.id)
  autoStart: boolean;
  playlistVersion: string | null;
  cachedPlaylist: PlaylistItem[];
  eventQueue: QueuedPlaybackEvent[];
}

export interface RendererSnapshot {
  paired: boolean;
  suspended: boolean;
  isOnline: boolean;
  syncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  serverUrl: string;
  deviceInfo: PairedDeviceInfo | null;
  playlistVersion: string | null;
  playlist: PlaylistItem[];
  cachedCount: number;
  queuedEventsCount: number;
  displayMode: 'secondary-fullscreen' | 'single-monitor';
  displayLabel: string;
  playerVersion: string;
}
