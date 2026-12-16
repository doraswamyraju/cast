import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  ListVideo,
  Monitor,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { Business, ComputedPlaylist, DisplayDevice } from '../types';

export function DisplaysPage({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { isAdmin } = useAuth();
  const [displays, setDisplays] = useState<DisplayDevice[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add monitor form
  const [showForm, setShowForm] = useState(false);
  const [businessId, setBusinessId] = useState('');
  const [name, setName] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const [resolution, setResolution] = useState('1920x1080');
  const [saving, setSaving] = useState(false);

  // Playlist preview modal
  const [preview, setPreview] = useState<{
    deviceName: string;
    businessName: string;
    playlist: ComputedPlaylist;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dispRes, bizRes] = await Promise.all([
        apiFetch<{ displays: DisplayDevice[] }>('/api/v1/displays'),
        apiFetch<{ businesses: Business[] }>('/api/v1/businesses'),
      ]);
      setDisplays(dispRes.displays);
      setBusinesses(bizRes.businesses);
      if (!businessId && bizRes.businesses.length > 0) {
        setBusinessId(bizRes.businesses[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load displays');
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/v1/displays', {
        method: 'POST',
        body: JSON.stringify({
          businessId,
          name,
          locationNote: locationNote || null,
          resolution: resolution || '1920x1080',
        }),
      });
      setName('');
      setLocationNote('');
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register display');
    } finally {
      setSaving(false);
    }
  };

  const regenerateCode = async (display: DisplayDevice) => {
    if (
      display.isPaired &&
      !window.confirm(
        `Reset pairing for "${display.name}"? The currently paired screen will be disconnected until re-paired.`
      )
    ) {
      return;
    }
    setError(null);
    try {
      await apiFetch(`/api/v1/displays/${display.id}/regenerate-code`, {
        method: 'POST',
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate code');
    }
  };

  const toggleSuspend = async (display: DisplayDevice) => {
    setError(null);
    const nextStatus = display.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    try {
      await apiFetch(`/api/v1/displays/${display.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update display status');
    }
  };

  const openPlaylistPreview = async (display: DisplayDevice) => {
    setError(null);
    try {
      const data = await apiFetch<{
        device: { name: string; businessName: string };
        playlist: ComputedPlaylist;
      }>(`/api/v1/displays/${display.id}/playlist-preview`);
      setPreview({
        deviceName: data.device.name,
        businessName: data.device.businessName,
        playlist: data.playlist,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load playlist preview');
    }
  };

  const deleteDisplay = async (display: DisplayDevice) => {
    if (!window.confirm(`Remove display monitor "${display.name}"?`)) return;
    setError(null);
    try {
      await apiFetch(`/api/v1/displays/${display.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete display');
    }
  };

  const copyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Display Monitors</h2>
          <p className="mt-1 text-sm text-slate-400">
            Register partner screens, generate pairing codes, preview assigned playlists,
            and monitor live heartbeats.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <Plus className="h-4 w-4" />
            {showForm ? 'Close Form' : 'Register Monitor'}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Windows Monitor Player Download Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-500/25 bg-sky-500/10 p-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
            <Monitor className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              JCI Cast Windows Monitor Player (.exe)
            </p>
            <p className="mt-0.5 text-xs text-slate-300">
              Install once on any partner Windows PC — auto-starts on reboot, locks
              fullscreen to Monitor 2 without touching Monitor 1, and caches ads offline.
            </p>
          </div>
        </div>
        <a
          href="https://github.com/doraswamyraju/cast/releases/latest"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          <Download className="h-3.5 w-3.5" />
          Download Windows Installer
        </a>
      </div>

      {showForm && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
          {businesses.length === 0 ? (
            <div className="py-4 text-center">
              <p className="text-sm text-slate-300">
                Register a business first before attaching a display monitor.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('businesses')}
                className="mt-3 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Go to Businesses →
              </button>
            </div>
          ) : (
            <form onSubmit={handleCreate} className="space-y-4">
              <h3 className="text-base font-semibold text-white">
                Register New Display Monitor
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Business Location *
                  </label>
                  <select
                    required
                    value={businessId}
                    onChange={(e) => setBusinessId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                  >
                    {businesses.map((biz) => (
                      <option key={biz.id} value={biz.id}>
                        {biz.name} ({biz.area})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Monitor Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Reception Monitor 1"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Placement Note (optional)
                  </label>
                  <input
                    type="text"
                    value={locationNote}
                    onChange={(e) => setLocationNote(e.target.value)}
                    placeholder="e.g., Front desk facing customer waiting area"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Target Resolution
                  </label>
                  <input
                    type="text"
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    placeholder="1920x1080"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {saving ? 'Generating Code...' : 'Register & Generate Pairing Code'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Displays Grid */}
      {loading ? (
        <p className="text-sm text-slate-400">Loading display monitors...</p>
      ) : displays.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
          <Monitor className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-300">
            No display monitors registered yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Register a monitor to get a 6-character pairing code and test live playback on{' '}
            <code className="text-sky-400">/screen</code>.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {displays.map((d) => (
            <div
              key={d.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">{d.name}</h3>
                    <p className="mt-0.5 text-xs text-sky-400">
                      {d.business.name} • {d.business.area}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                      d.status === 'SUSPENDED'
                        ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
                        : d.isOnline
                          ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                          : d.status === 'PENDING_PAIRING'
                            ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                            : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {d.isOnline ? (
                      <Wifi className="h-3 w-3" />
                    ) : (
                      <WifiOff className="h-3 w-3" />
                    )}
                    {d.status === 'SUSPENDED'
                      ? 'Suspended'
                      : d.isOnline
                        ? 'Online'
                        : d.status === 'PENDING_PAIRING'
                          ? 'Pending Pairing'
                          : 'Offline'}
                  </span>
                </div>

                {d.locationNote && (
                  <p className="mt-2 text-xs text-slate-400">{d.locationNote}</p>
                )}

                {/* Pairing Code Box */}
                {d.pairingCode && d.status !== 'SUSPENDED' && (
                  <div className="mt-4 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-medium text-sky-300 uppercase">
                          Pairing Code
                        </p>
                        <p className="mt-0.5 font-mono text-2xl font-bold tracking-[0.2em] text-white">
                          {d.pairingCode}
                        </p>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyCode(d.id, d.pairingCode!)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                        >
                          {copiedId === d.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                        <a
                          href={`/screen?code=${encodeURIComponent(d.pairingCode)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open Screen
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                  <span>Resolution: {d.resolution ?? '1920x1080'}</span>
                  <span>Player: {d.playerVersion ?? 'Not paired yet'}</span>
                  {d.lastSeenAt && (
                    <span>Last seen: {new Date(d.lastSeenAt).toLocaleString()}</span>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void openPlaylistPreview(d)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <ListVideo className="h-3.5 w-3.5 text-sky-400" />
                    Playlist
                  </button>

                  <button
                    type="button"
                    onClick={() => void regenerateCode(d)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {d.isPaired ? 'Re-pair' : 'New Code'}
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void toggleSuspend(d)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                        d.status === 'SUSPENDED'
                          ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                          : 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {d.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void deleteDisplay(d)}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Playlist Preview Modal */}
      {preview && (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-white">
                  Active Playlist — {preview.deviceName}
                </h3>
                <p className="text-xs text-slate-400">
                  {preview.businessName} • {preview.playlist.itemCount} slot(s) • Loop:{' '}
                  {preview.playlist.totalLoopDurationSec}s • Version:{' '}
                  <span className="font-mono text-sky-400">
                    {preview.playlist.playlistVersion}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5">
              {preview.playlist.items.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  No active campaigns currently target this display monitor. Create or
                  activate a campaign targeting All Network Displays, this area, category,
                  or business.
                </p>
              ) : (
                <div className="space-y-3">
                  {preview.playlist.items.map((item) => (
                    <div
                      key={`${item.slotIndex}-${item.campaignId}`}
                      className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-xs font-bold text-sky-400">
                        {item.slotIndex + 1}
                      </span>
                      <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black">
                        {item.type === 'VIDEO' ? (
                          <video src={item.url} muted className="h-full w-full object-cover" />
                        ) : (
                          <img
                            src={item.url}
                            alt={item.title}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">
                          {item.campaignName}
                        </p>
                        <p className="truncate text-xs text-slate-400">
                          {item.businessName} • {item.title} ({item.type})
                        </p>
                      </div>
                      <div className="text-right text-xs text-slate-300">
                        <p className="font-semibold">{item.durationSec}s</p>
                        <p className="text-[11px] text-slate-500">P{item.priority}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
