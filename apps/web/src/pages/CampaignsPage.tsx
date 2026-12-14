import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Megaphone,
  Pause,
  Play,
  Plus,
  Target,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type {
  Business,
  Campaign,
  CampaignStatus,
  CampaignTargetMode,
  Creative,
  TargetingOptions,
} from '../types';

function toDateInputValue(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function CampaignsPage({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { isAdmin } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [creatives, setCreatives] = useState<Creative[]>([]);
  const [targeting, setTargeting] = useState<TargetingOptions>({
    areas: [],
    categories: [],
    displayPartners: [],
    displays: [],
  });
  const [filter, setFilter] = useState<'ALL' | CampaignStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create form state
  const [showForm, setShowForm] = useState(false);
  const [businessId, setBusinessId] = useState('');
  const [creativeId, setCreativeId] = useState('');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(toDateInputValue(new Date()));
  const [endDate, setEndDate] = useState(
    toDateInputValue(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))
  );
  const [displayDurationSec, setDisplayDurationSec] = useState(15);
  const [priority, setPriority] = useState(1);
  const [targetMode, setTargetMode] = useState<CampaignTargetMode>('ALL');
  const [targetAreas, setTargetAreas] = useState<string[]>([]);
  const [targetCategoryIds, setTargetCategoryIds] = useState<string[]>([]);
  const [targetBusinessIds, setTargetBusinessIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [activateImmediately, setActivateImmediately] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [campRes, bizRes, crRes, targetRes] = await Promise.all([
        apiFetch<{ campaigns: Campaign[] }>('/api/v1/campaigns'),
        apiFetch<{ businesses: Business[] }>('/api/v1/businesses'),
        apiFetch<{ creatives: Creative[] }>('/api/v1/creatives'),
        apiFetch<TargetingOptions>('/api/v1/campaigns/targeting-options'),
      ]);
      setCampaigns(campRes.campaigns);
      setBusinesses(bizRes.businesses);
      setCreatives(crRes.creatives);
      setTargeting(targetRes);

      if (!businessId && bizRes.businesses.length > 0) {
        setBusinessId(bizRes.businesses[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const businessCreatives = creatives.filter(
    (c) => c.businessId === businessId && c.status !== 'REJECTED'
  );

  useEffect(() => {
    if (
      businessCreatives.length > 0 &&
      !businessCreatives.some((c) => c.id === creativeId)
    ) {
      setCreativeId(businessCreatives[0].id);
      setDisplayDurationSec(businessCreatives[0].defaultDurationSec);
    } else if (businessCreatives.length === 0) {
      setCreativeId('');
    }
  }, [businessId, businessCreatives, creativeId]);

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/v1/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          businessId,
          creativeId,
          name,
          startDate: new Date(`${startDate}T00:00:00.000Z`).toISOString(),
          endDate: new Date(`${endDate}T23:59:59.999Z`).toISOString(),
          displayDurationSec,
          priority,
          targetMode,
          targetAreas,
          targetCategoryIds,
          targetBusinessIds,
          notes: notes || null,
          activateImmediately: isAdmin ? activateImmediately : false,
        }),
      });

      setName('');
      setNotes('');
      setTargetMode('ALL');
      setTargetAreas([]);
      setTargetCategoryIds([]);
      setTargetBusinessIds([]);
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create campaign');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: CampaignStatus) => {
    setError(null);
    try {
      await apiFetch(`/api/v1/campaigns/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update campaign');
    }
  };

  const deleteCampaign = async (campaign: Campaign) => {
    if (!window.confirm(`Delete campaign "${campaign.name}"?`)) return;
    setError(null);
    try {
      await apiFetch(`/api/v1/campaigns/${campaign.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete campaign');
    }
  };

  const visibleCampaigns =
    filter === 'ALL' ? campaigns : campaigns.filter((c) => c.status === filter);

  const summarizeTarget = (c: Campaign): string => {
    if (c.targetMode === 'ALL') return 'All Tirupati Network Displays';
    if (c.targetMode === 'AREAS') {
      return `Areas: ${c.targetAreas.join(', ') || 'None selected'}`;
    }
    if (c.targetMode === 'CATEGORIES') {
      const names = c.targetCategoryIds.map(
        (id) => targeting.categories.find((cat) => cat.id === id)?.name ?? id
      );
      return `Categories: ${names.join(', ') || 'None selected'}`;
    }
    if (c.targetMode === 'DEVICES') {
      const names = (c.targetDeviceIds ?? []).map((id) => {
        const d = targeting.displays.find((disp) => disp.id === id);
        return d ? `${d.name} (${d.businessName})` : id;
      });
      return `Monitors: ${names.join(', ') || 'None selected'}`;
    }
    const names = c.targetBusinessIds.map(
      (id) => targeting.displayPartners.find((p) => p.id === id)?.name ?? id
    );
    return `Locations: ${names.join(', ') || 'None selected'}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Advertising Campaigns</h2>
          <p className="mt-1 text-sm text-slate-400">
            Schedule approved creatives across Tirupati display partners by area,
            category, or specific business locations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'New Campaign'}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {showForm && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
          {creatives.length === 0 ? (
            <div className="py-4 text-center">
              <p className="text-sm text-slate-300">
                Upload at least one creative before scheduling a campaign.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('creatives')}
                className="mt-3 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                Go to Creatives &amp; Media →
              </button>
            </div>
          ) : (
            <form onSubmit={handleCreate} className="space-y-5">
              <h3 className="text-base font-semibold text-white">Create Campaign</h3>

              <div className="grid gap-4 sm:grid-cols-2">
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
                    Creative *
                  </label>
                  <select
                    required
                    value={creativeId}
                    onChange={(e) => setCreativeId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                  >
                    {businessCreatives.length === 0 ? (
                      <option value="">No creatives for this business yet</option>
                    ) : (
                      businessCreatives.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} [{c.type} • {c.status}]
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Campaign Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Festive Tirupati Network Promo"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300">
                      Slot Duration (sec)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={displayDurationSec}
                      onChange={(e) => setDisplayDurationSec(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300">
                      Priority (1–10)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      disabled={!isAdmin}
                      value={priority}
                      onChange={(e) => setPriority(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500 disabled:opacity-50"
                    />
                  </div>
                </div>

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

              {/* Targeting */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-300 uppercase">
                  Display Targeting
                </p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['ALL', 'All Network Displays'],
                      ['AREAS', 'By Tirupati Area'],
                      ['CATEGORIES', 'By Category'],
                      ['BUSINESSES', 'Specific Display Partners'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTargetMode(mode)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        targetMode === mode
                          ? 'bg-sky-500 text-slate-950'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {targetMode === 'AREAS' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {targeting.areas.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No Display Partner areas registered yet. Mark a business as Display
                        Partner first.
                      </p>
                    ) : (
                      targeting.areas.map((area) => {
                        const selected = targetAreas.includes(area);
                        return (
                          <button
                            key={area}
                            type="button"
                            onClick={() => toggleItem(targetAreas, area, setTargetAreas)}
                            className={`rounded-full px-3 py-1 text-xs ${
                              selected
                                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                                : 'bg-slate-900 text-slate-400 ring-1 ring-slate-700'
                            }`}
                          >
                            {area}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {targetMode === 'CATEGORIES' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {targeting.categories.map((cat) => {
                      const selected = targetCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            toggleItem(targetCategoryIds, cat.id, setTargetCategoryIds)
                          }
                          className={`rounded-full px-3 py-1 text-xs ${
                            selected
                              ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                              : 'bg-slate-900 text-slate-400 ring-1 ring-slate-700'
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                {targetMode === 'BUSINESSES' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {targeting.displayPartners.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No Display Partners registered yet. Mark a business as Display
                        Partner in Businesses.
                      </p>
                    ) : (
                      targeting.displayPartners.map((partner) => {
                        const selected = targetBusinessIds.includes(partner.id);
                        return (
                          <button
                            key={partner.id}
                            type="button"
                            onClick={() =>
                              toggleItem(
                                targetBusinessIds,
                                partner.id,
                                setTargetBusinessIds
                              )
                            }
                            className={`rounded-full px-3 py-1 text-xs ${
                              selected
                                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                                : 'bg-slate-900 text-slate-400 ring-1 ring-slate-700'
                            }`}
                          >
                            {partner.name} ({partner.area})
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Campaign Notes (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional internal or sponsor notes"
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>

              {isAdmin && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={activateImmediately}
                    onChange={(e) => setActivateImmediately(e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
                  />
                  Activate immediately if the selected creative is already Approved
                </label>
              )}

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
                  disabled={saving || !creativeId}
                  className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Create Campaign'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'ACTIVE', 'PENDING_APPROVAL', 'PAUSED', 'REJECTED'] as const).map(
          (status) => (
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
              {status.replace('_', ' ')}
            </button>
          )
        )}
      </div>

      {/* Campaign List */}
      {loading ? (
        <p className="text-sm text-slate-400">Loading campaigns...</p>
      ) : visibleCampaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
          <Megaphone className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-300">No campaigns found</p>
          <p className="mt-1 text-xs text-slate-500">
            Create a campaign to schedule approved creatives onto Tirupati screens.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleCampaigns.map((campaign) => (
            <div
              key={campaign.id}
              className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center"
            >
              {/* Thumbnail */}
              <div className="h-24 w-40 shrink-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                {campaign.creative.type === 'VIDEO' ? (
                  <video
                    src={campaign.creative.publicUrl}
                    muted
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <img
                    src={campaign.creative.publicUrl}
                    alt={campaign.creative.title}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              {/* Info */}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-white">{campaign.name}</h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      campaign.status === 'ACTIVE'
                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                        : campaign.status === 'PENDING_APPROVAL'
                          ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                          : campaign.status === 'PAUSED'
                            ? 'bg-slate-700 text-slate-200'
                            : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {campaign.status.replace('_', ' ')}
                  </span>
                  {campaign.creative.status !== 'APPROVED' && (
                    <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300">
                      Creative {campaign.creative.status}
                    </span>
                  )}
                </div>

                <p className="text-xs text-sky-400">
                  {campaign.business.name} • Creative: {campaign.creative.title} (
                  {campaign.displayDurationSec}s • Priority {campaign.priority})
                </p>

                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-500" />
                    {new Date(campaign.startDate).toLocaleDateString()} –{' '}
                    {new Date(campaign.endDate).toLocaleDateString()}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Target className="h-3.5 w-3.5 text-slate-500" />
                    {summarizeTarget(campaign)}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                {isAdmin && campaign.status !== 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void updateStatus(campaign.id, 'ACTIVE')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25"
                  >
                    {campaign.status === 'PAUSED' ? (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        Resume
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Activate
                      </>
                    )}
                  </button>
                )}

                {campaign.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void updateStatus(campaign.id, 'PAUSED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/30 hover:bg-amber-500/25"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </button>
                )}

                {isAdmin && campaign.status === 'PENDING_APPROVAL' && (
                  <button
                    type="button"
                    onClick={() => void updateStatus(campaign.id, 'REJECTED')}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void deleteCampaign(campaign)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
