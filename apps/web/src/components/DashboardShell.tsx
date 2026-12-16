import { useState, type ComponentType } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  FileImage,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Monitor,
  Moon,
  Sun,
  Tags,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { AuditLogsPage } from '../pages/AuditLogsPage';
import { BusinessesPage } from '../pages/BusinessesPage';
import { CampaignsPage } from '../pages/CampaignsPage';
import { CategoriesPage } from '../pages/CategoriesPage';
import { CreativesPage } from '../pages/CreativesPage';
import { DisplaysPage } from '../pages/DisplaysPage';
import { OverviewPage } from '../pages/OverviewPage';
import { ReportsPage } from '../pages/ReportsPage';
import { UsersPage } from '../pages/UsersPage';
import { FloatingActionMenu } from './FloatingActionMenu';

interface NavItem {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'businesses', label: 'Businesses', icon: Building2 },
  { id: 'creatives', label: 'Creatives & Media', icon: FileImage },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'displays', label: 'Display Monitors', icon: Monitor },
  { id: 'reports', label: 'Playback Reports', icon: BarChart3 },
  { id: 'users', label: 'Members & Roles', icon: Users, adminOnly: true },
  { id: 'categories', label: 'Categories', icon: Tags, adminOnly: true },
  { id: 'audit', label: 'Audit Logs', icon: Activity, adminOnly: true },
];

export function DashboardShell() {
  const { user, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const selectTab = (id: string) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewPage onNavigate={selectTab} />;
      case 'businesses':
        return <BusinessesPage />;
      case 'creatives':
        return <CreativesPage onNavigate={selectTab} />;
      case 'campaigns':
        return <CampaignsPage onNavigate={selectTab} />;
      case 'displays':
        return <DisplaysPage onNavigate={selectTab} />;
      case 'reports':
        return <ReportsPage />;
      case 'users':
        return isAdmin ? <UsersPage /> : <OverviewPage onNavigate={selectTab} />;
      case 'categories':
        return isAdmin ? <CategoriesPage /> : <OverviewPage onNavigate={selectTab} />;
      case 'audit':
        return isAdmin ? <AuditLogsPage /> : <OverviewPage onNavigate={selectTab} />;
      default:
        return (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-10 text-center">
            <p className="text-xs font-semibold tracking-wider text-sky-400 uppercase">
              Upcoming Module
            </p>
            <h3 className="mt-2 text-lg font-bold text-white">
              {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
              This module is scheduled for the next milestone (local VPS media uploads,
              admin creative approval, campaign targeting, and display monitor playlists).
            </p>
          </div>
        );
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 ring-1 ring-sky-400/30">
          <Monitor className="h-5 w-5 text-sky-400" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold tracking-wider text-sky-400 uppercase">
            JCI Tirupati
          </p>
          <p className="truncate text-sm font-bold text-white">JCI Cast</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              {item.badge && (
                <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="rounded-xl bg-slate-950/70 p-3">
          <p className="truncate text-xs font-semibold text-white">{user?.fullName}</p>
          <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {user?.roles.map((r) => (
              <span
                key={r}
                className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-sky-300"
              >
                {r.replace('_', ' ')}
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-950/50 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              Switch to Light Mode
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-sky-400" />
              Switch to Dark Mode
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => void logout()}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900/60 lg:block">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 border-r border-slate-800 bg-slate-900">
            {SidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-slate-950/70 backdrop-blur-xs"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/40 px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2">
            <Monitor className="h-5 w-5 text-sky-400" />
            <span className="text-sm font-bold text-white">JCI Cast</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="rounded-lg border border-slate-800 p-2 text-slate-300"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-sky-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main key={refreshKey} className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 pb-24">
          {renderContent()}
        </main>
      </div>

      <FloatingActionMenu
        onMonitorAdded={() => {
          setActiveTab('displays');
          setRefreshKey((k) => k + 1);
        }}
        onAdCreated={() => {
          setActiveTab('campaigns');
          setRefreshKey((k) => k + 1);
        }}
      />
    </div>
  );
}
