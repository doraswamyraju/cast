import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileImage,
  Film,
  Plus,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { Business, Creative, CreativeStatus } from '../types';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CreativesPage({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { isAdmin } = useAuth();
  const [creatives, setCreatives] = useState<Creative[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [filter, setFilter] = useState<'ALL' | CreativeStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Upload form
  const [showUpload, setShowUpload] = useState(false);
  const [businessId, setBusinessId] = useState('');
  const [title, setTitle] = useState('');
  const [defaultDurationSec, setDefaultDurationSec] = useState(15);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Reject inline modal state
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [crRes, bizRes] = await Promise.all([
        apiFetch<{ creatives: Creative[] }>('/api/v1/creatives'),
        apiFetch<{ businesses: Business[] }>('/api/v1/businesses'),
      ]);
      setCreatives(crRes.creatives);
      setBusinesses(bizRes.businesses);
      if (!businessId && bizRes.businesses.length > 0) {
        setBusinessId(bizRes.businesses[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load creatives');
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (selected: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : null);
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !businessId) return;
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('businessId', businessId);
      form.append('title', title);
      form.append('defaultDurationSec', String(defaultDurationSec));

      await apiFetch('/api/v1/creatives', {
        method: 'POST',
        body: form,
      });

      setTitle('');
      setDefaultDurationSec(15);
      handleFileChange(null);
      setShowUpload(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const reviewCreative = async (
    id: string,
    status: 'APPROVED' | 'REJECTED',
    reason?: string
  ) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/creatives/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          rejectionReason: reason,
        }),
      });
      setRejectingId(null);
      setRejectionReason('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review action failed');
    }
  };

  const deleteCreative = async (creative: Creative) => {
    if (!window.confirm(`Delete creative "${creative.title}"?`)) return;
    setError(null);
    try {
      await apiFetch(`/api/v1/creatives/${creative.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const pendingCount = creatives.filter((c) => c.status === 'PENDING').length;
  const visibleCreatives =
    filter === 'ALL' ? creatives : creatives.filter((c) => c.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Creatives &amp; Media</h2>
          <p className="mt-1 text-sm text-slate-400">
            Upload JPG, PNG, or MP4 ads directly to your Hostinger VPS. Every creative
            requires admin approval before playback.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowUpload((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          <Plus className="h-4 w-4" />
          {showUpload ? 'Close Uploader' : 'Upload Creative'}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {showUpload && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
          {businesses.length === 0 ? (
            <div className="text-center py-4">
              <p className="text-sm text-slate-300">
                Register at least one business before uploading an advertisement creative.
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
            <form onSubmit={handleUpload} className="space-y-4">
              <h3 className="text-base font-semibold text-white">
                Upload Advertisement Creative
              </h3>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Business *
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
                    Creative Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Pongal Mega Sale Banner"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Default Duration (seconds)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={defaultDurationSec}
                    onChange={(e) => setDefaultDurationSec(Number(e.target.value))}
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Media File (JPG, PNG, or MP4 — up to 80 MB) *
                </label>
                <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center transition hover:border-sky-500/60">
                  <Upload className="h-6 w-6 text-sky-400" />
                  <span className="mt-2 text-sm font-medium text-slate-200">
                    {file ? file.name : 'Click to choose an image or MP4 video'}
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    {file
                      ? `${formatBytes(file.size)} • ${file.type}`
                      : 'Recommended: 1920×1080 landscape (16:9)'}
                  </span>
                  <input
                    type="file"
                    required
                    accept="image/jpeg,image/png,video/mp4"
                    onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>
              </div>

              {previewUrl && file && (
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
                  {file.type.startsWith('video/') ? (
                    <video
                      src={previewUrl}
                      controls
                      className="mx-auto max-h-64 w-full object-contain"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt="Creative preview"
                      className="mx-auto max-h-64 w-full object-contain"
                    />
                  )}
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !file}
                  className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {uploading ? 'Uploading to VPS...' : 'Submit for Approval'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilter(status)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              filter === status
                ? 'bg-sky-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            {status === 'ALL'
              ? `All (${creatives.length})`
              : status === 'PENDING'
                ? `Pending Review (${pendingCount})`
                : status}
          </button>
        ))}
      </div>

      {/* Creative Grid */}
      {loading ? (
        <p className="text-sm text-slate-400">Loading creatives...</p>
      ) : visibleCreatives.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
          <FileImage className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-300">
            No creatives match this filter
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Upload a JPG, PNG, or MP4 advertisement to get started.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {visibleCreatives.map((creative) => (
            <div
              key={creative.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"
            >
              {/* Media Preview */}
              <div className="relative aspect-video bg-slate-950">
                {creative.type === 'VIDEO' ? (
                  <video
                    src={creative.publicUrl}
                    controls
                    preload="metadata"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <img
                    src={creative.publicUrl}
                    alt={creative.title}
                    className="h-full w-full object-contain"
                  />
                )}
                <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur-xs">
                  {creative.type === 'VIDEO' ? (
                    <Film className="h-3 w-3 text-sky-400" />
                  ) : (
                    <FileImage className="h-3 w-3 text-sky-400" />
                  )}
                  {creative.type} • {creative.defaultDurationSec}s
                </span>

                <span
                  className={`absolute top-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    creative.status === 'APPROVED'
                      ? 'bg-emerald-500/90 text-slate-950'
                      : creative.status === 'REJECTED'
                        ? 'bg-rose-500/90 text-white'
                        : 'bg-amber-400/90 text-slate-950'
                  }`}
                >
                  {creative.status}
                </span>
              </div>

              {/* Details */}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <h3 className="text-base font-semibold text-white">{creative.title}</h3>
                  <p className="mt-0.5 text-xs text-sky-400">
                    {creative.business.name} • {creative.business.area}
                  </p>
                  <p className="mt-2 text-[11px] text-slate-400">
                    {formatBytes(creative.fileSizeBytes)} • SHA-256:{' '}
                    <span className="font-mono text-slate-500">
                      {creative.sha256.slice(0, 12)}
                    </span>{' '}
                    • Uploaded by {creative.uploadedBy.fullName}
                  </p>

                  {creative.rejectionReason && (
                    <p className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
                      Rejection reason: {creative.rejectionReason}
                    </p>
                  )}
                </div>

                {/* Inline Rejection Form */}
                {rejectingId === creative.id && (
                  <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Enter reason for rejection..."
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white outline-none focus:border-rose-500"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectionReason('');
                        }}
                        className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!rejectionReason.trim()}
                        onClick={() =>
                          void reviewCreative(
                            creative.id,
                            'REJECTED',
                            rejectionReason.trim()
                          )
                        }
                        className="rounded-lg bg-rose-500 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-40"
                      >
                        Confirm Reject
                      </button>
                    </div>
                  </div>
                )}

                {/* Footer Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                  <div className="flex flex-wrap gap-2">
                    {isAdmin && creative.status !== 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => void reviewCreative(creative.id, 'APPROVED')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </button>
                    )}
                    {isAdmin && creative.status !== 'REJECTED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(creative.id);
                          setRejectionReason('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/25"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void deleteCreative(creative)}
                    className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
