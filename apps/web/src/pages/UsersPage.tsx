import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Search, Shield, UserCheck, UserX } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { User, UserRole } from '../types';

const ALL_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'ADVERTISER',
  'DISPLAY_PARTNER',
];

export function UsersPage() {
  const { user: currentUser, isSuperAdmin } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async (search = '') => {
    setLoading(true);
    setError(null);
    try {
      const qs = search ? `?q=${encodeURIComponent(search)}` : '';
      const data = await apiFetch<{ users: User[] }>(`/api/v1/admin/users${qs}`);
      setUsers(data.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const toggleRole = async (target: User, role: UserRole) => {
    setError(null);
    const hasRole = target.roles.includes(role);
    const nextRoles = hasRole
      ? target.roles.filter((r) => r !== role)
      : [...target.roles, role];

    if (nextRoles.length === 0) {
      setError('A user must keep at least one role.');
      return;
    }

    try {
      await apiFetch(`/api/v1/admin/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ roles: nextRoles }),
      });
      await loadUsers(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update roles');
    }
  };

  const toggleStatus = async (target: User) => {
    setError(null);
    const nextStatus = target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiFetch(`/api/v1/admin/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadUsers(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Members &amp; Roles</h2>
          <p className="mt-1 text-sm text-slate-400">
            Manage JCI member accounts, RBAC permissions, and account status.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadUsers(query);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, phone..."
              className="rounded-xl border border-slate-700 bg-slate-900 py-2 pr-3 pl-9 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-sm text-slate-200 hover:bg-slate-700"
          >
            Search
          </button>
        </form>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Loading members...</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-xs text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Roles (click to toggle)</th>
                  <th className="px-4 py-3">Businesses</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-white">
                          {u.fullName}{' '}
                          {isSelf && (
                            <span className="ml-1 text-xs text-sky-400">(You)</span>
                          )}
                        </p>
                        <p className="text-xs text-slate-400">{u.email}</p>
                        {u.externalMemberId && (
                          <p className="mt-0.5 text-[11px] text-emerald-400">
                            JCI ID: {u.externalMemberId}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {ALL_ROLES.map((role) => {
                            const active = u.roles.includes(role);
                            const locked =
                              !isSuperAdmin &&
                              (role === 'SUPER_ADMIN' || role === 'ADMIN');
                            return (
                              <button
                                key={role}
                                type="button"
                                disabled={locked}
                                onClick={() => void toggleRole(u, role)}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                                  active
                                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                                    : 'bg-slate-950 text-slate-500 ring-1 ring-slate-800 hover:text-slate-300'
                                } disabled:cursor-not-allowed disabled:opacity-40`}
                              >
                                {role === 'SUPER_ADMIN' && (
                                  <Shield className="h-2.5 w-2.5" />
                                )}
                                {role.replace('_', ' ')}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        {u._count?.businesses ?? 0}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            u.status === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void toggleStatus(u)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                              u.status === 'ACTIVE'
                                ? 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                                : 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            }`}
                          >
                            {u.status === 'ACTIVE' ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                Suspend
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                Activate
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
