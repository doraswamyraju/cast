import fs from 'node:fs';
import path from 'node:path';
import type { PersistedState, QueuedPlaybackEvent } from './types';

export const DEFAULT_SERVER_URL = 'https://cast.jcitirupatiinnovations.com';

const DEFAULT_STATE: PersistedState = {
  serverUrl: DEFAULT_SERVER_URL,
  deviceToken: null,
  deviceInfo: null,
  selectedDisplayId: 'auto',
  autoStart: true,
  playlistVersion: null,
  cachedPlaylist: [],
  eventQueue: [],
};

export class StateStore {
  private filePath: string;
  private state: PersistedState;

  constructor(userDataDir: string) {
    fs.mkdirSync(userDataDir, { recursive: true });
    this.filePath = path.join(userDataDir, 'state.json');
    this.state = this.load();
  }

  private load(): PersistedState {
    try {
      if (!fs.existsSync(this.filePath)) {
        return { ...DEFAULT_STATE };
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        ...DEFAULT_STATE,
        ...parsed,
        serverUrl: normalizeServerUrl(parsed.serverUrl ?? DEFAULT_SERVER_URL),
        cachedPlaylist: Array.isArray(parsed.cachedPlaylist)
          ? parsed.cachedPlaylist
          : [],
        eventQueue: Array.isArray(parsed.eventQueue) ? parsed.eventQueue : [],
      };
    } catch {
      return { ...DEFAULT_STATE };
    }
  }

  private save(): void {
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  get(): PersistedState {
    return this.state;
  }

  update(patch: Partial<PersistedState>): PersistedState {
    this.state = {
      ...this.state,
      ...patch,
      ...(patch.serverUrl !== undefined
        ? { serverUrl: normalizeServerUrl(patch.serverUrl) }
        : {}),
    };
    this.save();
    return this.state;
  }

  enqueueEvent(event: Omit<QueuedPlaybackEvent, 'occurredAt'>): void {
    this.state.eventQueue.push({
      ...event,
      occurredAt: new Date().toISOString(),
    });
    if (this.state.eventQueue.length > 1000) {
      this.state.eventQueue = this.state.eventQueue.slice(-1000);
    }
    this.save();
  }

  shiftEvents(count: number): void {
    if (count <= 0) return;
    this.state.eventQueue = this.state.eventQueue.slice(count);
    this.save();
  }
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_SERVER_URL;
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}
