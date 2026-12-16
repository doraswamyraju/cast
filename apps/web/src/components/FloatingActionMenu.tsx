import { useState } from 'react';
import { Megaphone, Monitor, Plus, X } from 'lucide-react';
import { AddMonitorWizard } from './AddMonitorWizard';
import { CreateAdWizard } from './CreateAdWizard';

interface FloatingActionMenuProps {
  onMonitorAdded: () => void;
  onAdCreated: () => void;
}

export function FloatingActionMenu({
  onMonitorAdded,
  onAdCreated,
}: FloatingActionMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeWizard, setActiveWizard] = useState<'monitor' | 'ad' | null>(null);

  return (
    <>
      {/* Backdrop when speed-dial menu is open */}
      {menuOpen && (
        <button
          type="button"
          aria-label="Close quick actions"
          onClick={() => setMenuOpen(false)}
          className="modal-backdrop fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px]"
        />
      )}

      {/* Floating + Action Button & Menu */}
      <div className="fixed right-6 bottom-6 z-40 flex flex-col items-end gap-3">
        {menuOpen && (
          <div className="flex flex-col items-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setActiveWizard('monitor');
              }}
              className="group flex items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900/95 px-4 py-3 text-left shadow-2xl transition hover:border-sky-400/60 hover:bg-slate-800"
            >
              <div>
                <p className="text-sm font-semibold text-white">
                  Add Your Additional Monitor
                </p>
                <p className="text-[11px] text-slate-400">
                  Download player &amp; guided setup step by step
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-400/30 transition group-hover:bg-sky-500 group-hover:text-slate-950">
                <Monitor className="h-5 w-5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setActiveWizard('ad');
              }}
              className="group flex items-center gap-3 rounded-2xl border border-slate-700 bg-slate-900/95 px-4 py-3 text-left shadow-2xl transition hover:border-emerald-400/60 hover:bg-slate-800"
            >
              <div>
                <p className="text-sm font-semibold text-white">Create Your Ad</p>
                <p className="text-[11px] text-slate-400">
                  Upload image/video, pick monitors &amp; place ad
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/30 transition group-hover:bg-emerald-500 group-hover:text-slate-950">
                <Megaphone className="h-5 w-5" />
              </span>
            </button>
          </div>
        )}

        <button
          type="button"
          aria-label={menuOpen ? 'Close quick actions' : 'Open quick actions'}
          onClick={() => setMenuOpen((v) => !v)}
          className={`flex h-14 w-14 items-center justify-center rounded-full shadow-2xl ring-4 ring-slate-950/60 transition duration-200 ${
            menuOpen
              ? 'bg-slate-800 text-white hover:bg-slate-700'
              : 'bg-sky-500 text-slate-950 hover:scale-105 hover:bg-sky-400'
          }`}
        >
          {menuOpen ? <X className="h-6 w-6" /> : <Plus className="h-7 w-7 stroke-[2.5]" />}
        </button>
      </div>

      {/* Wizards */}
      {activeWizard === 'monitor' && (
        <AddMonitorWizard
          onClose={() => setActiveWizard(null)}
          onCompleted={onMonitorAdded}
        />
      )}

      {activeWizard === 'ad' && (
        <CreateAdWizard
          onClose={() => setActiveWizard(null)}
          onCompleted={onAdCreated}
        />
      )}
    </>
  );
}
