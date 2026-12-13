import { useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock,
  Database,
  FileImage,
  Megaphone,
  Monitor,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { AdminOverview, Business, HealthInfo } from '../types';

export function OverviewPage({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const { user, isAdmin } = useAuth();
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [myBusinesses, setMyBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [healthData, bizData, adminData] = await Promise.all([
          apiFetch<HealthInfo>('/api/v1/health', { skipAuth: true }),
          apiFetch<{ businesses: Business[] }>('/api/v1/businesses?scope=mine'),
          isAdmin
            ? apiFetch<AdminOverview>('/api/v1/admin/overview')
            : Promise.resolve(null),
        ]);
        if (!active) return;
        setHealth(healthData);
        setMyBusinesses(bizData.businesses);
        setOverview(adminData);
      } catch {
        // Handled cleanly in UI
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">
            Welcome back, {user?.fullName}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            {isAdmin
              ? 'JCI Tirupati Innovations Network Administration Overview'
              : 'Manage your registered businesses and prepare your advertising campaigns.'}
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900 px-3.5 py-1.5 text-xs text-slate-300">
          <Database
            className={`h-3.5 w-3.5 ${
              health?.database === 'connected' ? 'text-emerald-400' : 'text-amber-400'
            }`}
          />
          PostgreSQL: {health?.database ?? '...'} • v{health?.version ?? '0.2.0'}
        </div>
      </div>

      {/* Stat Cards */}
      {isAdmin && overview ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            onClick={() => onNavigate('users')}
            className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-sky-500/40"
          >
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-medium">Registered Members</span>
              <Users className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {overview.stats.totalUsers}
            </p>
            <p className="mt-1 text-xs text-emerald-400">
              {overview.stats.activeUsers} active
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('businesses')}
            className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-sky-500/40"
          >
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-medium">Member Businesses</span>
              <Building2 className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {overview.stats.totalBusinesses}
            </p>
            <p className="mt-1 text-xs text-slate-400">Tirupati network</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('displays')}
            className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-sky-500/40"
          >
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-medium">Display Monitors</span>
              <Monitor className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {overview.stats.onlineDisplays} / {overview.stats.totalDisplays}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Online now ({overview.stats.completedPlays24h} plays in 24h)
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('creatives')}
            className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-sky-500/40"
          >
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-medium">Creatives Queue</span>
              <FileImage className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {overview.stats.pendingCreatives}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Pending review ({overview.stats.approvedCreatives} approved)
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('campaigns')}
            className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-sky-500/40"
          >
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-medium">Active Campaigns</span>
              <Megaphone className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {overview.stats.activeCampaigns}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {overview.stats.pendingCampaigns} awaiting approval
            </p>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-medium">Your Businesses</span>
              <Building2 className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {loading ? '—' : myBusinesses.length}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('businesses')}
              className="mt-3 text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              Manage businesses →
            </button>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-medium">Account Roles</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {user?.roles.map((role) => (
                <span
                  key={role}
                  className="rounded-full bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-300 ring-1 ring-sky-500/30"
                >
                  {role.replace('_', ' ')}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recent Audit Activity (Admin) */}
      {isAdmin && overview && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">Recent Activity</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              View all logs →
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-800">
            {overview.recentLogs.length === 0 ? (
              <p className="py-4 text-sm text-slate-400">No activity recorded yet.</p>
            ) : (
              overview.recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <span className="font-mono text-xs font-semibold text-sky-300">
                      {log.action}
                    </span>
                    <span className="mx-2 text-slate-600">•</span>
                    <span className="text-slate-300">
                      {log.actor?.fullName ?? 'System'}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">
                      ({log.entityType})
                    </span>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-slate-500">
                    <Clock className="h-3 w-3" />
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
