import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Plus, Tags } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Category } from '../types';

export function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ categories: Category[] }>(
        '/api/v1/categories?includeInactive=true'
      );
      setCategories(data.categories);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load categories');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/v1/categories', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description: description || undefined,
        }),
      });
      setName('');
      setDescription('');
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add category');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (cat: Category) => {
    try {
      await apiFetch(`/api/v1/categories/${cat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !cat.isActive }),
      });
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update category');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Advertisement Categories</h2>
        <p className="mt-1 text-sm text-slate-400">
          Organize businesses and campaign targeting across Tirupati display categories.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
      >
        <div className="min-w-[200px] flex-1">
          <label className="block text-xs font-medium text-slate-300">
            New Category Name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Automotive & Mobility"
            className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
          />
        </div>
        <div className="min-w-[240px] flex-[2]">
          <label className="block text-xs font-medium text-slate-300">
            Description (optional)
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief description of businesses in this category"
            className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-slate-400">Loading categories...</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-start justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-sky-400">
                  <Tags className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">{cat.name}</h3>
                  {cat.description && (
                    <p className="mt-0.5 text-xs text-slate-400">{cat.description}</p>
                  )}
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {cat._count?.businesses ?? 0} linked businesses
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void toggleActive(cat)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                  cat.isActive
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-slate-800 text-slate-500'
                }`}
              >
                {cat.isActive ? 'Active' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
