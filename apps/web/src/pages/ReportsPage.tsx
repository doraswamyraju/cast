import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Info,
  Play,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { PlaybackReport } from '../types';

function formatPlayTime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins < 60) return `${mins}m ${rem}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function ReportsPage() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<PlaybackReport | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async (rangeDays: number) => {
    setLoading(true);
    try {
      const data = await apiFetch<PlaybackReport>(
        `/api/v1/reports/playback?days=${rangeDays}`
      );
      setReport(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(days);
  }, [days, loadReport]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Proof-of-Play Analytics</h2>
          <p className="mt-1 text-sm text-slate-400">
            Track media downloads, playback starts, and completed plays across campaigns
            and display monitors.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                days === d
                  ? 'bg-sky-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
              }`}
            >
              Last {d}d
            </button>
          ))}
          <button
            type="button"
            onClick={() => void loadReport(days)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Media Downloads</span>
            <Download className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {report?.totals.downloaded ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Playbacks Started</span>
            <Play className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {report?.totals.started ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Playbacks Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {report?.totals.completed ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Total Screen Time</span>
            <Clock className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white">
            {formatPlayTime(report?.totals.totalPlaySeconds ?? 0)}
          </p>
        </div>
      </div>

      {/* Campaign Breakdown */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 border-b border-slate-800 px-5 py-4">
          <BarChart3 className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-white">By Campaign</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3 text-right">Downloaded</th>
                <th className="px-4 py-3 text-right">Started</th>
                <th className="px-4 py-3 text-right">Completed</th>
                <th className="px-4 py-3 text-right">Screen Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {report?.byCampaign.map((row) => (
                <tr key={row.campaignId} className="hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-medium text-white">
                    {row.campaignName}
                    <span className="block text-[11px] font-normal text-slate-400">
                      {row.creativeTitle}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{row.businessName}</td>
                  <td className="px-4 py-3 text-right text-slate-300">
                    {row.downloaded}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.started}</td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-400">
                    {row.completed}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">
                    {formatPlayTime(row.totalPlaySeconds)}
                  </td>
                </tr>
              ))}
              {!loading && (!report || report.byCampaign.length === 0) && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No playback events recorded in the last {days} days. Pair a screen on{' '}
                    <code className="text-sky-400">/screen</code> to start collecting
                    proof-of-play data.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Device Breakdown */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="flex items-center gap-2 border-b border-slate-800 px-5 py-4">
          <BarChart3 className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-white">By Display Monitor</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-3">Monitor</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-right">Downloaded</th>
                <th className="px-4 py-3 text-right">Started</th>
                <th className="px-4 py-3 text-right">Completed</th>
                <th className="px-4 py-3 text-right">Screen Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {report?.byDevice.map((row) => (
                <tr key={row.deviceId} className="hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-medium text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          row.isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                      />
                      {row.deviceName}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {row.businessName} ({row.area})
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">
                    {row.downloaded}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">{row.started}</td>
                  <td className="px-4 py-3 text-right font-semibold text-emerald-400">
                    {row.completed}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">
                    {formatPlayTime(row.totalPlaySeconds)}
                  </td>
                </tr>
              ))}
              {!loading && (!report || report.byDevice.length === 0) && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No monitor playback activity yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transparent Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 text-xs text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
        <span>
          {report?.disclaimer ??
            'Playback telemetry records media downloads, playback starts, and completed plays on display devices. These events do not independently verify human viewership.'}
        </span>
      </div>
    </div>
  );
}
