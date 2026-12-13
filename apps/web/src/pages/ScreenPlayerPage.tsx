import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Maximize2,
  Minimize2,
  Monitor,
  RefreshCw,
  Unlink,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { PlaylistItem } from '../types';

const DEVICE_TOKEN_KEY = 'jci_cast_device_token';
const DEVICE_INFO_KEY = 'jci_cast_device_info';
const CACHED_PLAYLIST_KEY = 'jci_cast_cached_playlist';
const EVENT_QUEUE_KEY = 'jci_cast_event_queue';

interface PairedDeviceInfo {
  id: string;
  name: string;
  businessName: string;
  area: string;
  city: string;
}

interface QueuedEvent {
  campaignId: string;
  creativeId: string;
  eventType: 'DOWNLOADED' | 'STARTED' | 'COMPLETED';
  durationPlayedSec?: number;
  occurredAt: string;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function ScreenPlayerPage() {
  const [deviceToken, setDeviceToken] = useState<string | null>(() =>
    localStorage.getItem(DEVICE_TOKEN_KEY)
  );
  const [deviceInfo, setDeviceInfo] = useState<PairedDeviceInfo | null>(() =>
    readJson<PairedDeviceInfo>(DEVICE_INFO_KEY)
  );
  const [playlist, setPlaylist] = useState<PlaylistItem[]>(
    () => readJson<PlaylistItem[]>(CACHED_PLAYLIST_KEY) ?? []
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  const [suspended, setSuspended] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Pairing form
  const [pairingCode, setPairingCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('code') ?? '').toUpperCase();
  });
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);

  const downloadedCreativesRef = useRef<Set<string>>(new Set());
  const eventQueueRef = useRef<QueuedEvent[]>(
    readJson<QueuedEvent[]>(EVENT_QUEUE_KEY) ?? []
  );
  const startedAtRef = useRef<number>(Date.now());
  const autoPairTriedRef = useRef(false);

  const enqueueEvent = useCallback((event: Omit<QueuedEvent, 'occurredAt'>) => {
    eventQueueRef.current.push({
      ...event,
      occurredAt: new Date().toISOString(),
    });
    if (eventQueueRef.current.length > 500) {
      eventQueueRef.current = eventQueueRef.current.slice(-500);
    }
    try {
      localStorage.setItem(EVENT_QUEUE_KEY, JSON.stringify(eventQueueRef.current));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const flushEvents = useCallback(async () => {
    if (!deviceToken || eventQueueRef.current.length === 0) return;
    const batch = eventQueueRef.current.slice(0, 50);
    try {
      const res = await fetch('/api/v1/device/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Token': deviceToken,
        },
        body: JSON.stringify({ events: batch }),
      });
      if (res.ok) {
        eventQueueRef.current = eventQueueRef.current.slice(batch.length);
        localStorage.setItem(EVENT_QUEUE_KEY, JSON.stringify(eventQueueRef.current));
      }
    } catch {
      // Keep queued for retry when online
    }
  }, [deviceToken]);

  const unpair = useCallback(() => {
    localStorage.removeItem(DEVICE_TOKEN_KEY);
    localStorage.removeItem(DEVICE_INFO_KEY);
    localStorage.removeItem(CACHED_PLAYLIST_KEY);
    setDeviceToken(null);
    setDeviceInfo(null);
    setPlaylist([]);
    setSuspended(false);
    setCurrentIndex(0);
  }, []);

  const submitPairing = useCallback(async (codeToPair: string) => {
    const clean = codeToPair.trim().toUpperCase();
    if (!clean) return;
    setPairing(true);
    setPairError(null);
    try {
      const res = await fetch('/api/v1/device/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pairingCode: clean,
          playerVersion: 'web-player-0.4',
          resolution: `${window.screen.width}x${window.screen.height}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message ?? 'Pairing failed');
      }
      localStorage.setItem(DEVICE_TOKEN_KEY, data.deviceToken);
      localStorage.setItem(DEVICE_INFO_KEY, JSON.stringify(data.device));
      setDeviceToken(data.deviceToken);
      setDeviceInfo(data.device);
      setSuspended(false);
      // Clean ?code= from address bar
      window.history.replaceState({}, '', '/screen');
    } catch (err) {
      setPairError(err instanceof Error ? err.message : 'Unable to pair screen');
    } finally {
      setPairing(false);
    }
  }, []);

  // Auto-pair if launched via /screen?code=XXXXXX and not yet paired
  useEffect(() => {
    if (!deviceToken && pairingCode.length >= 6 && !autoPairTriedRef.current) {
      autoPairTriedRef.current = true;
      void submitPairing(pairingCode);
    }
  }, [deviceToken, pairingCode, submitPairing]);

  const syncPlaylist = useCallback(async () => {
    if (!deviceToken) return;
    try {
      const res = await fetch('/api/v1/device/playlist', {
        headers: { 'X-Device-Token': deviceToken },
      });

      if (res.status === 403) {
        setSuspended(true);
        setIsOnline(true);
        return;
      }

      if (res.status === 401) {
        unpair();
        return;
      }

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      setSuspended(false);
      setIsOnline(true);

      if (data.device) {
        setDeviceInfo(data.device);
        localStorage.setItem(DEVICE_INFO_KEY, JSON.stringify(data.device));
      }

      const items: PlaylistItem[] = Array.isArray(data.items) ? data.items : [];
      setPlaylist(items);
      localStorage.setItem(CACHED_PLAYLIST_KEY, JSON.stringify(items));

      // Pre-warm browser cache & log DOWNLOADED once per creative per session
      for (const item of items) {
        if (!downloadedCreativesRef.current.has(item.creativeId)) {
          downloadedCreativesRef.current.add(item.creativeId);
          fetch(item.url)
            .then(() => {
              enqueueEvent({
                campaignId: item.campaignId,
                creativeId: item.creativeId,
                eventType: 'DOWNLOADED',
              });
            })
            .catch(() => {
              downloadedCreativesRef.current.delete(item.creativeId);
            });
        }
      }
    } catch {
      // Offline fallback: keep playing cached playlist!
      setIsOnline(false);
    }
  }, [deviceToken, enqueueEvent, unpair]);

  // Initial sync + periodic playlist/heartbeat/event sync
  useEffect(() => {
    if (!deviceToken) return;

    void syncPlaylist();

    const syncInterval = window.setInterval(() => {
      void syncPlaylist();
    }, 30_000);

    const flushInterval = window.setInterval(() => {
      void flushEvents();
    }, 15_000);

    return () => {
      window.clearInterval(syncInterval);
      window.clearInterval(flushInterval);
    };
  }, [deviceToken, syncPlaylist, flushEvents]);

  // Keep index valid when playlist changes
  useEffect(() => {
    if (playlist.length > 0 && currentIndex >= playlist.length) {
      setCurrentIndex(0);
    }
  }, [playlist, currentIndex]);

  const currentItem = playlist.length > 0 ? playlist[currentIndex % playlist.length] : null;

  const advanceSlot = useCallback(
    (item: PlaylistItem) => {
      const elapsedSec = Math.max(
        1,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );
      enqueueEvent({
        campaignId: item.campaignId,
        creativeId: item.creativeId,
        eventType: 'COMPLETED',
        durationPlayedSec: elapsedSec,
      });
      setCurrentIndex((prev) => (playlist.length > 0 ? (prev + 1) % playlist.length : 0));
    },
    [enqueueEvent, playlist.length]
  );

  // Track STARTED & schedule timer for IMAGE slides (or safety fallback for VIDEO)
  useEffect(() => {
    if (!deviceToken || suspended || !currentItem) return;

    startedAtRef.current = Date.now();
    enqueueEvent({
      campaignId: currentItem.campaignId,
      creativeId: currentItem.creativeId,
      eventType: 'STARTED',
    });

    const timeoutMs =
      currentItem.type === 'IMAGE'
        ? currentItem.durationSec * 1000
        : Math.max(currentItem.durationSec, 30) * 1000 + 5000;

    const timer = window.setTimeout(() => {
      advanceSlot(currentItem);
    }, timeoutMs);

    return () => window.clearTimeout(timer);
  }, [deviceToken, suspended, currentItem, currentIndex, advanceSlot, enqueueEvent]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection
    }
  };

  // 1. Unpaired Screen
  if (!deviceToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/80 p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-500/15 ring-1 ring-sky-400/30">
            <Monitor className="h-8 w-8 text-sky-400" />
          </div>
          <p className="mt-4 text-xs font-semibold tracking-wider text-sky-400 uppercase">
            JCI Tirupati Innovations
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Pair Display Screen</h1>
          <p className="mt-2 text-sm text-slate-400">
            Enter the 6-character pairing code from your JCI Cast Admin Dashboard →
            Display Monitors.
          </p>

          {pairError && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {pairError}
            </div>
          )}

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void submitPairing(pairingCode);
            }}
            className="mt-6 space-y-4"
          >
            <input
              type="text"
              required
              maxLength={12}
              value={pairingCode}
              onChange={(e) => setPairingCode(e.target.value.toUpperCase())}
              placeholder="A1B2C3"
              className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-4 text-center font-mono text-2xl font-bold tracking-[0.25em] text-white uppercase outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              disabled={pairing || !pairingCode.trim()}
              className="w-full rounded-2xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              {pairing ? 'Pairing Screen...' : 'Connect Display'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 2. Suspended Screen
  if (suspended) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-8 text-center text-slate-100">
        <AlertTriangle className="h-14 w-14 text-rose-400" />
        <h1 className="mt-4 text-2xl font-bold text-white">
          Display Suspended by Administrator
        </h1>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          {deviceInfo?.name} ({deviceInfo?.businessName}) is currently paused. Playback
          will resume automatically once reactivated.
        </p>
      </div>
    );
  }

  // 3. Active Fullscreen Player
  return (
    <div className="group relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black text-white select-none">
      {currentItem ? (
        currentItem.type === 'VIDEO' ? (
          <video
            key={`${currentIndex}-${currentItem.creativeId}`}
            src={currentItem.url}
            autoPlay
            muted
            playsInline
            onEnded={() => advanceSlot(currentItem)}
            onError={() => advanceSlot(currentItem)}
            className="h-full w-full object-contain"
          />
        ) : (
          <img
            key={`${currentIndex}-${currentItem.creativeId}`}
            src={currentItem.url}
            alt={currentItem.title}
            onError={() => advanceSlot(currentItem)}
            className="h-full w-full object-contain"
          />
        )
      ) : (
        <div className="flex flex-col items-center px-6 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-sky-500/15 ring-1 ring-sky-400/30">
            <Monitor className="h-10 w-10 text-sky-400" />
          </div>
          <p className="mt-6 text-xs font-semibold tracking-[0.2em] text-sky-400 uppercase">
            JCI Tirupati Innovations
          </p>
          <h1 className="mt-2 text-3xl font-bold text-white">
            Digital Advertising Network
          </h1>
          <p className="mt-3 text-sm text-slate-400">
            {deviceInfo?.name} • {deviceInfo?.businessName} ({deviceInfo?.area})
          </p>
          <p className="mt-6 rounded-full border border-slate-800 bg-slate-900 px-4 py-1.5 text-xs text-slate-400">
            Connected &amp; waiting for active scheduled campaigns...
          </p>
        </div>
      )}

      {/* Subtle Hover HUD (hidden during normal playback unless mouse moves/hovers) */}
      <div className="pointer-events-auto absolute top-4 right-4 flex items-center gap-2 rounded-2xl border border-slate-700/70 bg-slate-950/85 px-3 py-2 text-xs opacity-0 backdrop-blur-md transition-opacity duration-300 group-hover:opacity-100">
        <span className="inline-flex items-center gap-1.5 pr-1 text-slate-300">
          {isOnline ? (
            <Wifi className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <WifiOff className="h-3.5 w-3.5 text-amber-400" />
          )}
          {deviceInfo?.name ?? 'Screen'}
          {playlist.length > 0 && (
            <span className="text-slate-500">
              ({(currentIndex % playlist.length) + 1}/{playlist.length})
            </span>
          )}
        </span>

        <button
          type="button"
          onClick={() => void syncPlaylist()}
          title="Sync playlist now"
          className="rounded-lg bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title="Toggle fullscreen"
          className="rounded-lg bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (window.confirm('Unpair this display screen?')) unpair();
          }}
          title="Unpair screen"
          className="rounded-lg bg-rose-500/20 p-1.5 text-rose-300 hover:bg-rose-500/30"
        >
          <Unlink className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
