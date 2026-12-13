import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  MapPin,
  Monitor,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { Business, Category } from '../types';

export function BusinessesPage() {
  const { isAdmin } = useAuth();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('Tirupati');
  const [address, setAddress] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [isDisplayPartner, setIsDisplayPartner] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bizRes, catRes] = await Promise.all([
        apiFetch<{ businesses: Business[] }>('/api/v1/businesses'),
        apiFetch<{ categories: Category[] }>('/api/v1/categories'),
      ]);
      setBusinesses(bizRes.businesses);
      setCategories(catRes.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load businesses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/v1/businesses', {
        method: 'POST',
        body: JSON.stringify({
          name,
          categoryId: categoryId || null,
          area,
          city,
          address: address || null,
          contactPhone: contactPhone || null,
          isDisplayPartner,
        }),
      });
      setName('');
      setCategoryId('');
      setArea('');
      setAddress('');
      setContactPhone('');
      setIsDisplayPartner(false);
      setShowForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create business');
    } finally {
      setSaving(false);
    }
  };

  const toggleDisplayPartner = async (biz: Business) => {
    try {
      await apiFetch(`/api/v1/businesses/${biz.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isDisplayPartner: !biz.isDisplayPartner }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update business');
    }
  };

  const deleteBusiness = async (biz: Business) => {
    if (!window.confirm(`Remove "${biz.name}"?`)) return;
    try {
      await apiFetch(`/api/v1/businesses/${biz.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove business');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">
            {isAdmin ? 'All Member Businesses' : 'My Businesses'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Register businesses as advertisers and/or display partner locations in Tirupati.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'Add Business'}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 space-y-4"
        >
          <h3 className="text-base font-semibold text-white">Register New Business</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Business Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Sri Balaji Electronics"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
              >
                <option value="">Select category...</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Area / Locality *
              </label>
              <input
                type="text"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g., Air Bypass Road, KT Road"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">City *</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Contact Phone
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Full Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop/building address"
                className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={isDisplayPartner}
              onChange={(e) => setIsDisplayPartner(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
            Host a JCI Cast display monitor at this location (Display Partner)
          </label>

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
              {saving ? 'Saving...' : 'Save Business'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Loading businesses...</p>
      ) : businesses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
          <Building2 className="mx-auto h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-300">
            No businesses registered yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Click &ldquo;Add Business&rdquo; to register your first Tirupati business location.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {businesses.map((biz) => (
            <div
              key={biz.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-white">{biz.name}</h3>
                  <p className="mt-0.5 text-xs text-sky-400">
                    {biz.category?.name ?? 'Uncategorized'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleDisplayPartner(biz)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    biz.isDisplayPartner
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25'
                      : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  <Monitor className="h-3 w-3" />
                  {biz.isDisplayPartner ? 'Display Partner' : 'Advertiser Only'}
                </button>
              </div>

              <div className="mt-4 space-y-1.5 text-xs text-slate-400">
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-500" />
                  {biz.area}, {biz.city}
                  {biz.address ? ` — ${biz.address}` : ''}
                </p>
                {biz.contactPhone && (
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-500" />
                    {biz.contactPhone}
                  </p>
                )}
                {isAdmin && (
                  <p className="pt-1 text-slate-500">
                    Owner: <span className="text-slate-300">{biz.owner.fullName}</span> (
                    {biz.owner.email})
                  </p>
                )}
              </div>

              <div className="mt-4 flex justify-end border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => void deleteBusiness(biz)}
                  className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
