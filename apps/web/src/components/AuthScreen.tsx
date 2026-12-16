import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  LogIn,
  Moon,
  Sun,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiFetch } from '../lib/api';
import {
  signInWithGooglePopup,
  type AuthConfigResponse,
} from '../lib/firebaseAuth';
import type { HealthInfo } from '../types';

function GoogleLogo() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export function AuthScreen() {
  const { login, loginWithGoogleToken, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse | null>(null);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [isDisplayPartner, setIsDisplayPartner] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<HealthInfo>('/api/v1/health', { skipAuth: true })
      .then(setHealth)
      .catch(() => setHealth(null));

    apiFetch<AuthConfigResponse>('/api/v1/auth/config', { skipAuth: true })
      .then(setAuthConfig)
      .catch(() => setAuthConfig(null));
  }, []);

  const handleGoogleContinue = async () => {
    if (!authConfig?.firebase) return;
    setError(null);
    setGoogleLoading(true);
    try {
      const idToken = await signInWithGooglePopup(authConfig.firebase);
      await loginWithGoogleToken(idToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(identifier, password);
      } else {
        await register({
          fullName,
          email,
          phone: phone.trim() || undefined,
          password: regPassword,
          isDisplayPartner,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-10 text-slate-100">
      {/* Light / Dark Mode Toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute top-5 right-5 inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs font-medium text-slate-200 shadow-xs transition hover:border-slate-700 hover:bg-slate-800"
      >
        {theme === 'dark' ? (
          <>
            <Sun className="h-3.5 w-3.5 text-amber-400" />
            Light Mode
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5 text-sky-400" />
            Dark Mode
          </>
        )}
      </button>

      <div className="w-full max-w-md">
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="rounded-2xl bg-white px-5 py-3 shadow-lg shadow-sky-500/10 ring-1 ring-white/20">
            <img
              src="/jci-logo.png"
              alt="JCI Tirupati Innovations"
              className="h-14 w-auto object-contain"
            />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
            JCI Cast Portal
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Digital Out-of-Home Advertising Network
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition ${
                mode === 'login'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LogIn className="h-4 w-4" />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition ${
                mode === 'register'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Register
            </button>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Continue with Google (Firebase OAuth 2.0) */}
          {authConfig?.googleAuthEnabled && (
            <div className="mt-5">
              <button
                type="button"
                disabled={googleLoading || submitting}
                onClick={() => void handleGoogleContinue()}
                className="google-signin-btn flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-700 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-xs transition hover:bg-slate-100 disabled:opacity-50"
              >
                <GoogleLogo />
                {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
              </button>

              <div className="relative my-5 flex items-center">
                <div className="flex-1 border-t border-slate-800" />
                <span className="px-3 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                  or continue with email
                </span>
                <div className="flex-1 border-t border-slate-800" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'login' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Email or Phone
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin@jcitirupatiinnovations.com"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your Name"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="member@business.com"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Phone Number (optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Password (min 8 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-sky-500"
                  />
                </div>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <input
                    type="checkbox"
                    checked={isDisplayPartner}
                    onChange={(e) => setIsDisplayPartner(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-700 bg-slate-900 accent-sky-500"
                  />
                  <span className="text-xs leading-relaxed text-slate-300">
                    I also want to host an advertising monitor at my business premises (
                    <strong className="text-sky-300">Display Partner</strong>)
                  </span>
                </label>
              </>
            )}

            <button
              type="submit"
              disabled={submitting || googleLoading}
              className="w-full rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In to Dashboard'
                  : 'Create Member Account'}
            </button>
          </form>
        </div>

        {/* Live System Status Footer */}
        <div className="mt-5 flex items-center justify-center gap-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            {health?.database === 'connected' ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Database className="h-3.5 w-3.5 text-amber-400" />
            )}
            API v{health?.version ?? '0.4.0'} • DB:{' '}
            <strong
              className={
                health?.database === 'connected' ? 'text-emerald-400' : 'text-amber-400'
              }
            >
              {health?.database ?? 'checking...'}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
}
