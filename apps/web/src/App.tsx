import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Megaphone,
  Monitor,
  RefreshCw,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  port: number;
  uptimeSeconds: number;
  startedAt: string;
  timestamp: string;
}

const ROADMAP = [
  {
    step: 'Step 1',
    title: 'Core Platform & Live VPS Pipeline',
    description:
      'API + Web server on port 5095 behind Nginx at cast.jcitirupatiinnovations.com.',
    status: 'Live',
    icon: Server,
  },
  {
    step: 'Step 2',
    title: 'Database, Auth & RBAC',
    description:
      'PostgreSQL + Prisma schema, Super Admin / Ad Manager / Member roles, and JCI Members App API bridge.',
    status: 'Next',
    icon: ShieldCheck,
  },
  {
    step: 'Step 3',
    title: 'Creatives, Campaigns & Approval',
    description:
      'Local VPS media uploads (JPG/PNG/MP4), admin moderation queue, and location/category targeting.',
    status: 'Planned',
    icon: Megaphone,
  },
  {
    step: 'Step 4',
    title: 'Displays, Playlists & Proof-of-Play',
    description:
      'Monitor pairing, rotation playlists, heartbeat tracking, and Windows Monitor Player sync.',
    status: 'Planned',
    icon: Monitor,
  },
];

function formatUptime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const checkHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/health');
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data: HealthResponse = await res.json();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'Unable to reach API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="mx-auto max-w-5xl px-6 py-12">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 ring-1 ring-sky-400/30">
              <Monitor className="h-6 w-6 text-sky-400" />
            </div>
            <div>
              <p className="text-xs font-semibold tracking-wider text-sky-400 uppercase">
                JCI Tirupati Innovations
              </p>
              <h1 className="text-xl font-bold tracking-tight text-white">
                JCI Cast — Digital Advertising Network
              </h1>
            </div>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-slate-300">
            <span
              className={`h-2 w-2 rounded-full ${
                health
                  ? 'bg-emerald-400'
                  : loading
                    ? 'bg-amber-400'
                    : 'bg-rose-400'
              }`}
            />
            {health ? 'API Connected' : loading ? 'Checking API...' : 'API Offline'}
          </span>
        </header>

        {/* Live Health Card */}
        <section className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Activity className="h-5 w-5 text-sky-400" />
              <div>
                <h2 className="text-base font-semibold text-white">
                  Deployment &amp; API Health Check
                </h2>
                <p className="text-xs text-slate-400">
                  Live response from <code className="text-sky-300">/api/v1/health</code>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void checkHealth()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {health ? (
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-xs text-slate-400">Status</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  {health.status.toUpperCase()}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-xs text-slate-400">Version</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  v{health.version}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-xs text-slate-400">Environment</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {health.environment}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <p className="text-xs text-slate-400">Uptime</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {formatUptime(health.uptimeSeconds)}
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="mt-6 flex items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
              <XCircle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>Failed to reach backend API: {error}</span>
            </div>
          ) : (
            <div className="mt-6 text-sm text-slate-400">
              Connecting to backend service...
            </div>
          )}
        </section>

        {/* Build Progress */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold tracking-wider text-slate-400 uppercase">
            Build Progression
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {ROADMAP.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-sky-400">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-semibold text-slate-400">
                        {item.step}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        item.status === 'Live'
                          ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                          : item.status === 'Next'
                            ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                            : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <footer className="mt-12 border-t border-slate-800 pt-6 text-center text-xs text-slate-500">
          JCI Tirupati Innovations • Self-hosted DOOH Platform • API-First Architecture
        </footer>
      </div>
    </div>
  );
}
