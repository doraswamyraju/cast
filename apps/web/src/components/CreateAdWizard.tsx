import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  MapPin,
  Megaphone,
  Monitor,
  Plus,
  Search,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type {
  AvailableMonitorOption,
  Business,
  Category,
  Creative,
  TargetingOptions,
} from '../types';

interface CreateAdWizardProps {
  onClose: () => void;
  onCompleted: () => void;
}

const STEPS = [
  { id: 1, label: 'Upload Ad' },
  { id: 2, label: 'Select Monitors' },
  { id: 3, label: 'Schedule & Place' },
];

function toDateInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CreateAdWizard({ onClose, onCompleted }: CreateAdWizardProps) {
  const { isAdmin } = useAuth();
  const [step, setStep] = useState(1);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [monitors, setMonitors] = useState<AvailableMonitorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quick inline business creation
  const [showQuickBiz, setShowQuickBiz] = useState(false);
  const [bizName, setBizName] = useState('');
  const [bizArea, setBizArea] = useState('');
  const [bizCategoryId, setBizCategoryId] = useState('');
  const [creatingBiz, setCreatingBiz] = useState(false);

  // Step 1: Upload creative
  const [businessId, setBusinessId] = useState('');
  const [title, setTitle] = useState('');
  const [durationSec, setDurationSec] = useState(15);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Step 2: Select monitors
  const [targetAllMonitors, setTargetAllMonitors] = useState(false);
  const [selectedMonitorIds, setSelectedMonitorIds] = useState<string[]>([]);
  const [monitorSearch, setMonitorSearch] = useState('');

  // Step 3: Schedule & submit
  const [campaignName, setCampaignName] = useState('');
  const [startDate, setStartDate] = useState(toDateInputValue(new Date()));
  const [endDate, setEndDate] = useState(
    toDateInputValue(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))
  );
  const [notes, setNotes] = useState('');
  const [approveAndActivateNow, setApproveAndActivateNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    active: boolean;
    campaignName: string;
    targetSummary: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [bizRes, catRes, targetRes] = await Promise.all([
        apiFetch<{ businesses: Business[] }>('/api/v1/businesses'),
        apiFetch<{ categories: Category[] }>('/api/v1/categories'),
        apiFetch<TargetingOptions>('/api/v1/campaigns/targeting-options'),
      ]);
      setBusinesses(bizRes.businesses);
      setCategories(catRes.categories);
      setMonitors(targetRes.displays ?? []);

      if (bizRes.businesses.length > 0) {
        setBusinessId((prev) => prev || bizRes.businesses[0].id);
      } else {
        setShowQuickBiz(true);
      }

      if ((targetRes.displays ?? []).length === 0) {
        setTargetAllMonitors(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load available monitors');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFilePick = (picked: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(picked ? URL.createObjectURL(picked) : null);
    if (picked && !title.trim()) {
      const cleanName = picked.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (cleanName.length >= 2) {
        setTitle(cleanName.slice(0, 80));
      }
    }
  };

  const handleQuickCreateBusiness = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingBiz(true);
    setError(null);
    try {
      const res = await apiFetch<{ business: Business }>('/api/v1/businesses', {
        method: 'POST',
        body: JSON.stringify({
          name: bizName,
          area: bizArea,
          city: 'Tirupati',
          categoryId: bizCategoryId || null,
          isDisplayPartner: false,
        }),
      });
      setBusinesses((prev) => [res.business, ...prev]);
      setBusinessId(res.business.id);
      setBizName('');
      setBizArea('');
      setShowQuickBiz(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create business');
    } finally {
      setCreatingBiz(false);
    }
  };

  const toggleMonitor = (id: string) => {
    setTargetAllMonitors(false);
    setSelectedMonitorIds((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  const goNextFromStep1 = () => {
    setError(null);
    if (!businessId) {
      setError('Please select or add your business first.');
      return;
    }
    if (title.trim().length < 2) {
      setError('Please enter an ad title (at least 2 characters).');
      return;
    }
    if (!file) {
      setError('Please upload a JPG, PNG, or MP4 file.');
      return;
    }
    if (!campaignName.trim()) {
      setCampaignName(`${title.trim()} Campaign`);
    }
    setStep(2);
  };

  const goNextFromStep2 = () => {
    setError(null);
    if (!targetAllMonitors && selectedMonitorIds.length === 0) {
      setError('Please select at least one monitor or choose "All Network Monitors".');
      return;
    }
    setStep(3);
  };

  const handlePlaceAd = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || !businessId) return;
    setSubmitting(true);
    setError(null);

    try {
      // 1. Upload creative to Hostinger VPS
      const form = new FormData();
      form.append('file', file);
      form.append('businessId', businessId);
      form.append('title', title.trim());
      form.append('defaultDurationSec', String(durationSec));

      const uploadRes = await apiFetch<{ creative: Creative }>('/api/v1/creatives', {
        method: 'POST',
        body: form,
      });

      const creative = uploadRes.creative;

      // 2. If Admin chose immediate activation, approve creative first
      const shouldActivateNow = isAdmin && approveAndActivateNow;
      if (shouldActivateNow) {
        await apiFetch(`/api/v1/creatives/${creative.id}/review`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'APPROVED' }),
        });
      }

      // 3. Create campaign targeting selected monitors (or ALL)
      const finalCampaignName = campaignName.trim() || `${title.trim()} Campaign`;
      await apiFetch('/api/v1/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          businessId,
          creativeId: creative.id,
          name: finalCampaignName,
          startDate: new Date(`${startDate}T00:00:00.000Z`).toISOString(),
          endDate: new Date(`${endDate}T23:59:59.999Z`).toISOString(),
          displayDurationSec: durationSec,
          priority: 1,
          targetMode: targetAllMonitors ? 'ALL' : 'DEVICES',
          targetDeviceIds: targetAllMonitors ? [] : selectedMonitorIds,
          notes: notes.trim() || null,
          activateImmediately: shouldActivateNow,
        }),
      });

      const targetSummary = targetAllMonitors
        ? 'All Tirupati Network Monitors'
        : `${selectedMonitorIds.length} selected monitor${
            selectedMonitorIds.length === 1 ? '' : 's'
          }`;

      setSubmittedResult({
        active: shouldActivateNow,
        campaignName: finalCampaignName,
        targetSummary,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to place ad');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredMonitors = monitors.filter((m) => {
    const q = monitorSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.businessName.toLowerCase().includes(q) ||
      m.area.toLowerCase().includes(q) ||
      (m.categoryName ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Create Your Ad</h2>
              <p className="text-xs text-slate-400">
                {submittedResult
                  ? 'Completed'
                  : `Step ${step} of ${STEPS.length} — Upload creative, pick monitors & launch`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stepper */}
        {!submittedResult && (
          <div className="grid grid-cols-3 gap-2 border-b border-slate-800/80 bg-slate-950/50 px-6 py-3">
            {STEPS.map((s) => {
              const active = s.id === step;
              const done = s.id < step;
              return (
                <div key={s.id} className="flex items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      done
                        ? 'bg-emerald-500 text-slate-950'
                        : active
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {done ? <Check className="h-3.5 w-3.5" /> : s.id}
                  </span>
                  <span
                    className={`truncate text-xs font-medium ${
                      active ? 'text-white' : done ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {submittedResult ? (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <h3 className="text-xl font-bold text-white">
                {submittedResult.active
                  ? 'Your Ad Is Live!'
                  : 'Your Ad Has Been Submitted!'}
              </h3>
              <p className="mx-auto max-w-md text-sm text-slate-300">
                <strong>{submittedResult.campaignName}</strong> targeting{' '}
                <strong className="text-sky-300">{submittedResult.targetSummary}</strong>{' '}
                {submittedResult.active
                  ? 'is approved and active. Paired screens will download and begin playing it within 30 seconds.'
                  : 'has been uploaded and queued for JCI Admin review. It will start playing automatically once approved.'}
              </p>
            </div>
          ) : loading ? (
            <p className="text-sm text-slate-400">Loading network details...</p>
          ) : step === 1 ? (
            /* STEP 1: Upload Creative */
            <div className="space-y-4">
              {showQuickBiz ? (
                <form
                  onSubmit={handleQuickCreateBusiness}
                  className="space-y-3 rounded-2xl border border-sky-500/30 bg-slate-950/70 p-4"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-sky-300 uppercase">
                      Add Your Business First
                    </p>
                    {businesses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowQuickBiz(false)}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={bizName}
                      onChange={(e) => setBizName(e.target.value)}
                      placeholder="Business Name"
                      className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                    />
                    <input
                      type="text"
                      required
                      value={bizArea}
                      onChange={(e) => setBizArea(e.target.value)}
                      placeholder="Area in Tirupati"
                      className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={bizCategoryId}
                      onChange={(e) => setBizCategoryId(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                    >
                      <option value="">Category (optional)...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={creatingBiz}
                      className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                    >
                      {creatingBiz ? 'Saving...' : 'Save Business'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-medium text-slate-300">
                        Advertiser Business *
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowQuickBiz(true)}
                        className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300"
                      >
                        <Plus className="h-3 w-3" />
                        New business
                      </button>
                    </div>
                    <select
                      value={businessId}
                      onChange={(e) => setBusinessId(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                    >
                      {businesses.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.area})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300">
                      Duration (sec)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={durationSec}
                      onChange={(e) => setDurationSec(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Ad Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Festive Offer 20% Off"
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Upload Image or Video (JPG, PNG, MP4 — up to 80 MB) *
                </label>
                <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center transition hover:border-sky-500/60">
                  <Upload className="h-6 w-6 text-sky-400" />
                  <span className="mt-2 text-sm font-medium text-slate-200">
                    {file ? file.name : 'Click to upload JPG, PNG, or MP4'}
                  </span>
                  <span className="mt-1 text-xs text-slate-500">
                    {file
                      ? `${formatBytes(file.size)} • ${file.type}`
                      : 'Best displayed in 1920×1080 landscape'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,video/mp4"
                    onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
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
                      className="mx-auto max-h-52 w-full object-contain"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt="Ad preview"
                      className="mx-auto max-h-52 w-full object-contain"
                    />
                  )}
                </div>
              )}
            </div>
          ) : step === 2 ? (
            /* STEP 2: Select Available Monitors */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Choose Where Your Ad Should Play
                  </h3>
                  <p className="text-xs text-slate-400">
                    Pick specific Tirupati display monitors or run across the entire network.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTargetAllMonitors((v) => !v);
                    setSelectedMonitorIds([]);
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    targetAllMonitors
                      ? 'bg-emerald-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {targetAllMonitors ? '✓ All Network Monitors' : 'Select All Network'}
                </button>
              </div>

              {monitors.length > 0 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={monitorSearch}
                    onChange={(e) => setMonitorSearch(e.target.value)}
                    placeholder="Filter monitors by business, area, or category..."
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-3 pl-9 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>
              )}

              {monitors.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/50 p-6 text-center text-xs text-slate-400">
                  No individual monitors registered yet — your ad will default to{' '}
                  <strong className="text-sky-300">All Network Monitors</strong> as soon
                  as screens come online.
                </div>
              ) : (
                <div className="grid max-h-72 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredMonitors.map((m) => {
                    const selected =
                      targetAllMonitors || selectedMonitorIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMonitor(m.id)}
                        className={`flex items-start justify-between gap-2 rounded-xl border p-3.5 text-left transition ${
                          selected
                            ? 'border-sky-500 bg-sky-500/15'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Monitor className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                            <p className="truncate text-sm font-semibold text-white">
                              {m.name}
                            </p>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-300">
                            {m.businessName}
                          </p>
                          <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-400">
                            <MapPin className="h-3 w-3 shrink-0 text-slate-500" />
                            {m.area}
                            {m.categoryName ? ` • ${m.categoryName}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              m.isOnline
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {m.isOnline ? (
                              <Wifi className="h-2.5 w-2.5" />
                            ) : (
                              <WifiOff className="h-2.5 w-2.5" />
                            )}
                            {m.isOnline ? 'Online' : 'Offline'}
                          </span>

                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                              selected
                                ? 'border-sky-400 bg-sky-500 text-slate-950'
                                : 'border-slate-700 bg-slate-900'
                            }`}
                          >
                            {selected && <Check className="h-3.5 w-3.5" />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* STEP 3: Schedule & Place */
            <form id="place-ad-form" onSubmit={handlePlaceAd} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Campaign Name *
                </label>
                <input
                  type="text"
                  required
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details for admin review"
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>

              {/* Summary Box */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-300 space-y-1">
                <p>
                  <span className="text-slate-500">Creative:</span>{' '}
                  <strong className="text-white">{title}</strong> ({file?.name},{' '}
                  {durationSec}s)
                </p>
                <p>
                  <span className="text-slate-500">Target:</span>{' '}
                  <strong className="text-sky-300">
                    {targetAllMonitors
                      ? 'All Tirupati Network Monitors'
                      : `${selectedMonitorIds.length} selected monitor(s)`}
                  </strong>
                </p>
              </div>

              {isAdmin && (
                <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={approveAndActivateNow}
                    onChange={(e) => setApproveAndActivateNow(e.target.checked)}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  Approve creative &amp; activate campaign immediately (Admin shortcut)
                </label>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/50 px-6 py-4">
          <div>
            {!submittedResult && step > 1 && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((s) => s - 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {submittedResult ? (
              <button
                type="button"
                onClick={() => {
                  onCompleted();
                  onClose();
                }}
                className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Done
              </button>
            ) : step === 1 ? (
              <button
                type="button"
                disabled={showQuickBiz}
                onClick={goNextFromStep1}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                Select Monitors
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : step === 2 ? (
              <button
                type="button"
                onClick={goNextFromStep2}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
              >
                Review &amp; Schedule
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                form="place-ad-form"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? 'Uploading & Placing Ad...' : 'Place Ad Now'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
