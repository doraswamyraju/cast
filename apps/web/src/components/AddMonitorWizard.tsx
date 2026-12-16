import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  Plus,
  ShieldCheck,
  Wifi,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Business, Category, DisplayDevice } from '../types';

const PLAYER_DOWNLOAD_URL =
  'https://github.com/doraswamyraju/cast/releases/latest';

interface AddMonitorWizardProps {
  onClose: () => void;
  onCompleted: () => void;
}

const STEPS = [
  { id: 1, label: 'Hardware' },
  { id: 2, label: 'Download' },
  { id: 3, label: 'Register' },
  { id: 4, label: 'Pair Live' },
];

export function AddMonitorWizard({ onClose, onCompleted }: AddMonitorWizardProps) {
  const [step, setStep] = useState(1);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingBiz, setLoadingBiz] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quick inline business creation (in case member has no business yet)
  const [showQuickBiz, setShowQuickBiz] = useState(false);
  const [bizName, setBizName] = useState('');
  const [bizArea, setBizArea] = useState('');
  const [bizCategoryId, setBizCategoryId] = useState('');
  const [creatingBiz, setCreatingBiz] = useState(false);

  // Step 3 monitor registration fields
  const [businessId, setBusinessId] = useState('');
  const [monitorName, setMonitorName] = useState('');
  const [locationNote, setLocationNote] = useState('');
  const [registering, setRegistering] = useState(false);

  // Step 4 pairing verification state
  const [registeredDisplay, setRegisteredDisplay] = useState<DisplayDevice | null>(
    null
  );
  const [copied, setCopied] = useState(false);
  const [liveOnline, setLiveOnline] = useState(false);
  const [livePaired, setLivePaired] = useState(false);

  const loadBusinesses = useCallback(async () => {
    setLoadingBiz(true);
    try {
      const [bizRes, catRes] = await Promise.all([
        apiFetch<{ businesses: Business[] }>('/api/v1/businesses'),
        apiFetch<{ categories: Category[] }>('/api/v1/categories'),
      ]);
      setBusinesses(bizRes.businesses);
      setCategories(catRes.categories);
      if (bizRes.businesses.length > 0) {
        setBusinessId((prev) => prev || bizRes.businesses[0].id);
      } else {
        setShowQuickBiz(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load businesses');
    } finally {
      setLoadingBiz(false);
    }
  }, []);

  useEffect(() => {
    void loadBusinesses();
  }, [loadBusinesses]);

  // Poll live display status during Step 4 so the user sees instant green confirmation
  useEffect(() => {
    if (step !== 4 || !registeredDisplay) return;

    const checkStatus = async () => {
      try {
        const res = await apiFetch<{ displays: DisplayDevice[] }>('/api/v1/displays');
        const found = res.displays.find((d) => d.id === registeredDisplay.id);
        if (found) {
          setLivePaired(found.isPaired);
          setLiveOnline(found.isOnline);
        }
      } catch {
        // Ignore transient polling errors
      }
    };

    void checkStatus();
    const timer = window.setInterval(() => void checkStatus(), 4000);
    return () => window.clearInterval(timer);
  }, [step, registeredDisplay]);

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
          isDisplayPartner: true,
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

  const handleRegisterMonitor = async (e: FormEvent) => {
    e.preventDefault();
    if (!businessId) {
      setError('Please select or add a business first.');
      return;
    }
    setRegistering(true);
    setError(null);
    try {
      const res = await apiFetch<{ display: DisplayDevice }>('/api/v1/displays', {
        method: 'POST',
        body: JSON.stringify({
          businessId,
          name: monitorName,
          locationNote: locationNote || null,
          resolution: '1920x1080',
        }),
      });
      setRegisteredDisplay(res.display);
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register monitor');
    } finally {
      setRegistering(false);
    }
  };

  const copyCode = async () => {
    if (!registeredDisplay?.pairingCode) return;
    try {
      await navigator.clipboard.writeText(registeredDisplay.pairingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard rejection
    }
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Add Your Additional Monitor
              </h2>
              <p className="text-xs text-slate-400">
                Step {step} of {STEPS.length} — Guided setup for Display Partners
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
        <div className="grid grid-cols-4 gap-2 border-b border-slate-800/80 bg-slate-950/50 px-6 py-3">
          {STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step || (s.id === 4 && livePaired);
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: Hardware & Extended Display */}
          {step === 1 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">
                Step 1: Connect Your Second Monitor in Extended Mode
              </h3>
              <p className="text-sm text-slate-300">
                Your primary monitor stays 100% free for daily office/shop work while the
                second monitor displays JCI Tirupati advertisements automatically.
              </p>

              <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
                    1
                  </span>
                  <p className="text-sm text-slate-300">
                    Connect the additional monitor to your existing Windows desktop/laptop
                    using an <strong className="text-white">HDMI, DisplayPort, or VGA</strong>{' '}
                    cable and power it on.
                  </p>
                </div>

                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
                    2
                  </span>
                  <p className="text-sm text-slate-300">
                    On that Windows PC, press{' '}
                    <kbd className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-sky-300">
                      Win + P
                    </kbd>{' '}
                    and select <strong className="text-white">Extend</strong> (do{' '}
                    <em>not</em> choose Duplicate).
                  </p>
                </div>

                <div className="flex items-start gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-300">
                    3
                  </span>
                  <p className="text-sm text-slate-300">
                    Ensure the PC has an active internet connection. Once set up, cached
                    ads keep playing even if broadband disconnects temporarily.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Download & Install Player */}
          {step === 2 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">
                Step 2: Download &amp; Install JCI Cast Player on Windows
              </h3>
              <p className="text-sm text-slate-300">
                Install the lightweight JCI Cast Windows Player once on the computer
                connected to your additional monitor.
              </p>

              <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-white">
                      JCI Cast Windows Monitor Player
                    </p>
                    <p className="mt-1 text-xs text-slate-300">
                      Universal installer for Windows 10 &amp; 11 (32-bit &amp; 64-bit) •
                      Auto-starts on every reboot
                    </p>
                  </div>

                  <a
                    href={PLAYER_DOWNLOAD_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
                  >
                    <Download className="h-4 w-4" />
                    Download Setup (.exe)
                  </a>
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-300">
                <p className="flex items-center gap-2 font-semibold text-white">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Installation Guidelines
                </p>
                <ul className="list-disc space-y-1.5 pl-5 text-slate-300">
                  <li>
                    Download <strong>JCI-Cast-Player-Setup-*.exe</strong> (prefer Setup
                    over Portable for permanent installation).
                  </li>
                  <li>
                    If Windows SmartScreen displays <em>&ldquo;Windows protected your PC&rdquo;</em>,
                    click <strong>More info → Run anyway</strong>.
                  </li>
                  <li>
                    After finishing the installer, <strong>JCI Cast Player</strong> opens
                    automatically and asks for a 6-character pairing code (we&apos;ll generate
                    that in the next step!).
                  </li>
                  <li>
                    You never need to start it manually again — it automatically launches
                    on Monitor 2 after every computer restart.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* STEP 3: Register Monitor & Generate Code */}
          {step === 3 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-white">
                Step 3: Register This Monitor &amp; Get Your Pairing Code
              </h3>

              {loadingBiz ? (
                <p className="text-sm text-slate-400">Loading your businesses...</p>
              ) : (
                <>
                  {showQuickBiz ? (
                    <form
                      onSubmit={handleQuickCreateBusiness}
                      className="space-y-3 rounded-2xl border border-sky-500/30 bg-slate-950/70 p-4"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-sky-300 uppercase">
                          Quick Add Your Business Location
                        </p>
                        {businesses.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowQuickBiz(false)}
                            className="text-xs text-slate-400 hover:text-white"
                          >
                            Use existing business
                          </button>
                        )}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={bizName}
                          onChange={(e) => setBizName(e.target.value)}
                          placeholder="Business Name (e.g., Sri Balaji Mart)"
                          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                        />
                        <input
                          type="text"
                          required
                          value={bizArea}
                          onChange={(e) => setBizArea(e.target.value)}
                          placeholder="Tirupati Area (e.g., KT Road)"
                          className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={bizCategoryId}
                          onChange={(e) => setBizCategoryId(e.target.value)}
                          className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                        >
                          <option value="">Category (optional)...</option>
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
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
                    <form
                      id="register-monitor-form"
                      onSubmit={handleRegisterMonitor}
                      className="space-y-4"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="block text-xs font-medium text-slate-300">
                            Business Location *
                          </label>
                          <button
                            type="button"
                            onClick={() => setShowQuickBiz(true)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300"
                          >
                            <Plus className="h-3 w-3" />
                            Add new business
                          </button>
                        </div>
                        <select
                          required
                          value={businessId}
                          onChange={(e) => setBusinessId(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-500"
                        >
                          {businesses.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} — {b.area}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300">
                          Monitor Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={monitorName}
                          onChange={(e) => setMonitorName(e.target.value)}
                          placeholder="e.g., Reception Counter Screen 1"
                          className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300">
                          Placement Guideline / Note (optional)
                        </label>
                        <input
                          type="text"
                          value={locationNote}
                          onChange={(e) => setLocationNote(e.target.value)}
                          placeholder="e.g., Facing customer seating area at entrance"
                          className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-500"
                        />
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          )}

          {/* STEP 4: Pair & Verify Live */}
          {step === 4 && registeredDisplay && (
            <div className="space-y-5 text-center">
              <h3 className="text-lg font-bold text-white">
                Step 4: Enter This Code in JCI Cast Player
              </h3>

              <div className="mx-auto max-w-sm rounded-2xl border border-sky-500/40 bg-sky-500/10 p-5">
                <p className="text-xs font-semibold tracking-wider text-sky-300 uppercase">
                  Your 6-Character Pairing Code
                </p>
                <p className="mt-2 font-mono text-4xl font-bold tracking-[0.25em] text-white">
                  {registeredDisplay.pairingCode}
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyCode()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Code
                      </>
                    )}
                  </button>
                  <a
                    href={`/screen?code=${encodeURIComponent(
                      registeredDisplay.pairingCode ?? ''
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Browser Test
                  </a>
                </div>
              </div>

              {/* Live Status Indicator */}
              <div
                className={`mx-auto flex max-w-md items-center justify-center gap-2.5 rounded-xl border p-3.5 text-sm font-medium ${
                  livePaired
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300'
                }`}
              >
                {livePaired ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    <span>
                      Monitor Connected {liveOnline ? '& Online!' : '— Syncing ads...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Wifi className="h-4 w-4 animate-pulse text-amber-400" />
                    <span>Waiting for JCI Cast Player to pair...</span>
                  </>
                )}
              </div>

              <p className="text-xs text-slate-400">
                Open <strong>JCI Cast Player</strong> on the partner Windows PC, enter{' '}
                <strong className="font-mono text-white">
                  {registeredDisplay.pairingCode}
                </strong>
                , and click <strong>Connect Display</strong>. Ads will snap fullscreen
                onto Monitor 2 automatically!
              </p>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/50 px-6 py-4">
          <div>
            {step > 1 && step < 4 && (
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
            {step < 3 && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((s) => s + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
              >
                Next Step
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            {step === 3 && !showQuickBiz && (
              <button
                type="submit"
                form="register-monitor-form"
                disabled={registering || !businessId || !monitorName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
              >
                {registering ? 'Generating Code...' : 'Generate Pairing Code'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            {step === 4 && (
              <button
                type="button"
                onClick={() => {
                  onCompleted();
                  onClose();
                }}
                className="rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                {livePaired ? 'Done — View Monitors' : 'Finish & Close'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
