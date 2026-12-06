import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  CheckSquare,
  FileLock2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  Wallet,
} from 'lucide-react';
import { apiFetch, setInMemoryToken } from '../lib/api';
import { AmbientGlassCanvas, GlassReveal, ScrollProgressBar } from './GlassMotion';
import type { Profile, SubscriptionPlan, UserPreferences } from '../types/everyday';

interface AuthPortalProps {
  allowRegistrations: boolean;
  onAuthenticated: (user: Profile, preferences?: UserPreferences, viaAdminLogin?: boolean) => void;
}

type AuthMode = 'signin' | 'signup' | 'forgot' | 'admin_login';

export const AuthPortal: React.FC<AuthPortalProps> = ({
  allowRegistrations,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [currency, setCurrency] = useState<'PHP' | 'USD' | 'EUR' | 'SGD'>('PHP');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewResetToken, setPreviewResetToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [publicPlans, setPublicPlans] = useState<SubscriptionPlan[]>([]);

  const authStageRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const heroY = useTransform(scrollY, [0, 500], [0, shouldReduceMotion ? 0 : 24]);
  const stageY = useTransform(scrollY, [0, 600], [0, shouldReduceMotion ? 0 : -14]);

  useEffect(() => {
    apiFetch<{ plans: SubscriptionPlan[] }>('/api/plans/public')
      .then((res) => setPublicPlans(res.plans))
      .catch(() => setPublicPlans([]));
  }, []);

  const focusAuthMode = (target: AuthMode) => {
    setMode(target);
    setError(null);
    setInfo(null);
    authStageRef.current?.scrollIntoView({ behavior: shouldReduceMotion ? 'auto' : 'smooth', block: 'center' });
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: Profile; preferences: UserPreferences }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setInMemoryToken(data.token);
      onAuthenticated(data.user, data.preferences, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const data = await apiFetch<{
        token: string;
        user: Profile;
        preferences: UserPreferences;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, fullName, currency }),
      });
      setInMemoryToken(data.token);
      onAuthenticated(data.user, data.preferences, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ message: string; previewResetToken: string | null }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setInfo(data.message);
      if (data.previewResetToken) {
        setPreviewResetToken(data.previewResetToken);
        setResetToken(data.previewResetToken);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      setInfo(data.message);
      setPreviewResetToken(null);
      setMode('signin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: Profile }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username: adminUsername, password }),
      });
      setInMemoryToken(data.token);
      onAuthenticated(data.user, undefined, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#070908] text-[#F6F3EC] flex flex-col">
      <AmbientGlassCanvas parallax />

      {/* Sticky 3-Zone Obsidian Frosted Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070908]/72 backdrop-blur-2xl">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-6 px-6 py-4">
          <a
            href="#platform"
            className="font-display text-lg font-bold tracking-tight text-[#F6F3EC] whitespace-nowrap shrink-0"
          >
            Everyday<span className="text-[#E4B464]">OS</span>
          </a>

          <nav aria-label="Portal navigation" className="hidden md:flex items-center gap-8 text-sm text-[#9AA5A0]">
            <a href="#platform" className="hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#modules" className="hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0">
              Modules
            </a>
            <a href="#architecture" className="hover:text-[#F6F3EC] transition-colors whitespace-nowrap shrink-0">
              Architecture &amp; Plans
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => focusAuthMode('admin_login')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-[#9AA5A0] hover:border-[#E4B464]/45 hover:text-[#E4B464] transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </button>
            <button
              type="button"
              onClick={() => focusAuthMode('signup')}
              className="eos-btn-primary rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Create Account
            </button>
          </div>
        </div>
        <ScrollProgressBar className="w-full" />
      </header>

      <main className="relative z-10 flex-1">
        {/* Centered Editorial Hero */}
        <section id="platform" className="mx-auto w-full max-w-6xl px-6 pt-9 pb-7 text-center lg:pt-11 lg:pb-8">
          <motion.div style={{ y: heroY }} className="mx-auto max-w-3xl space-y-4">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#E4B464]">
              Personal Life Operating Platform · Web &amp; Mobile Ready
            </p>

            <h1
              className="font-display text-4xl font-bold tracking-tight text-[#F6F3EC] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Your Entire Life. One Intelligent Platform.
            </h1>

            <p className="mx-auto max-w-2xl text-sm sm:text-base leading-relaxed text-[#9AA5A0]">
              Organize daily tasks, schedules, recurring bills in PHP or global currencies, private vault files,
              and confirmation-gated AI planning inside one completely empty-first private account.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => focusAuthMode('signup')}
                className="eos-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
              >
                Create Personal Account
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => focusAuthMode('signin')}
                className="eos-glass-subtle rounded-xl px-5 py-2.5 text-sm font-medium text-[#F6F3EC] hover:border-[#E4B464]/50 transition-colors whitespace-nowrap"
              >
                Sign In to Workspace
              </button>
            </div>
          </motion.div>
        </section>

        {/* Centered Split Glass Auth Stage */}
        <section ref={authStageRef} className="mx-auto w-full max-w-5xl px-6 pb-16">
          <motion.div
            style={{ y: stageY }}
            className="eos-glass-elevated grid grid-cols-1 overflow-hidden rounded-3xl lg:grid-cols-12"
          >
            {/* Left Context Rail inside Auth Stage */}
            <div className="flex flex-col justify-between gap-6 border-b border-white/10 bg-black/25 p-6 sm:p-7 lg:col-span-5 lg:border-b-0 lg:border-r">
              <div className="space-y-4">
                <p className="font-mono text-xs text-[#38D399]">00 · PRIVATE ACCESS STAGE</p>
                <h2 className="font-display text-2xl font-bold text-[#F6F3EC]" style={{ textWrap: 'balance' }}>
                  Zero clutter on day one
                </h2>
                <p className="text-sm leading-relaxed text-[#9AA5A0]">
                  Every new personal account starts blank across tasks, budgets, calendar schedules, and documents—ready strictly for your own life data.
                </p>
              </div>

              <div className="space-y-3 border-t border-white/10 pt-5 text-xs">
                <div className="flex items-start gap-3">
                  <CheckSquare className="mt-0.5 h-4 w-4 text-[#E4B464] shrink-0" />
                  <div>
                    <p className="font-semibold text-[#F6F3EC]">Empty-First Isolation</p>
                    <p className="text-[#9AA5A0]">No pre-populated demo profiles or shared folders.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Wallet className="mt-0.5 h-4 w-4 text-[#38D399] shrink-0" />
                  <div>
                    <p className="font-semibold text-[#F6F3EC]">Multi-Currency &amp; PHP (₱)</p>
                    <p className="text-[#9AA5A0]">Manual ledger &amp; bills with full CSV export.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 text-[#E4B464] shrink-0" />
                  <div>
                    <p className="font-semibold text-[#F6F3EC]">Owner-Locked Governance</p>
                    <p className="text-[#9AA5A0]">Super Admin portal restricted strictly to owner credentials.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Interactive Auth Form */}
            <div className="p-6 sm:p-7 lg:col-span-7">
              <div className="eos-glass-subtle mb-6 grid grid-cols-3 gap-1 rounded-xl p-1">
                {(
                  [
                    ['signin', 'Sign In'],
                    ['signup', 'Sign Up'],
                    ['admin_login', 'Admin Access'],
                  ] as const
                ).map(([tabId, label]) => {
                  const active = mode === tabId;
                  return (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => {
                        setMode(tabId);
                        setError(null);
                        setInfo(null);
                      }}
                      className={`relative rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? tabId === 'admin_login'
                            ? 'text-[#E4B464]'
                            : 'text-[#F6F3EC]'
                          : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="auth-tab-pill"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-[#E4B464]/15 border border-[#E4B464]/35"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>

              {error && (
                <div role="alert" className="mb-4 rounded-xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs text-rose-200">
                  {error}
                </div>
              )}
              {info && (
                <div className="mb-4 rounded-xl border border-[#38D399]/40 bg-[#38D399]/10 px-4 py-3 text-xs text-[#38D399]">
                  {info}
                </div>
              )}

              <AnimatePresence mode="wait">
                {mode === 'signin' && (
                  <motion.form
                    key="signin"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    onSubmit={handleSignIn}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#F6F3EC]">Sign in to EverydayOS</h3>
                      <p className="mt-1 text-xs text-[#9AA5A0]">
                        Open your encrypted personal life management workspace.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="signin-email" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                        Email address
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
                        <input
                          id="signin-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@domain.com"
                          className="eos-input w-full rounded-xl pl-9 pr-3 py-2.5 text-sm placeholder-[#9AA5A0]/45"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signin-password" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                        Password
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
                        <input
                          id="signin-password"
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="eos-input w-full rounded-xl pl-9 pr-3 py-2.5 text-sm placeholder-[#9AA5A0]/45"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => { setMode('forgot'); setError(null); setInfo(null); }}
                        className="text-[#E4B464] hover:underline"
                      >
                        Forgot password?
                      </button>
                      <span className="text-[#9AA5A0]">HttpOnly server session</span>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="eos-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
                    >
                      {loading ? 'Signing in...' : 'Sign In'}
                    </button>
                  </motion.form>
                )}

                {mode === 'signup' && (
                  <motion.form
                    key="signup"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    onSubmit={handleSignUp}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#F6F3EC]">Create personal account</h3>
                      <p className="mt-1 text-xs text-[#9AA5A0]">
                        {allowRegistrations
                          ? 'Begin with a fresh, completely empty EverydayOS account.'
                          : 'Registrations are currently paused by the administrator.'}
                      </p>
                    </div>

                    <div>
                      <label htmlFor="signup-name" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                        Full name
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
                        <input
                          id="signup-name"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Your full name"
                          className="eos-input w-full rounded-xl pl-9 pr-3 py-2.5 text-sm placeholder-[#9AA5A0]/45"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="signup-email" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                        Email address
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
                        <input
                          id="signup-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@domain.com"
                          className="eos-input w-full rounded-xl pl-9 pr-3 py-2.5 text-sm placeholder-[#9AA5A0]/45"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="signup-password" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                          Password (8+ chars)
                        </label>
                        <input
                          id="signup-password"
                          type="password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min. 8 characters"
                          className="eos-input w-full rounded-xl px-3 py-2.5 text-sm placeholder-[#9AA5A0]/45"
                        />
                      </div>
                      <div>
                        <label htmlFor="signup-currency" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                          Default currency
                        </label>
                        <select
                          id="signup-currency"
                          value={currency}
                          onChange={(e) => setCurrency(e.target.value as 'PHP' | 'USD' | 'EUR' | 'SGD')}
                          className="eos-input w-full rounded-xl px-3 py-2.5 text-sm"
                        >
                          <option value="PHP">PHP (₱)</option>
                          <option value="USD">USD ($)</option>
                          <option value="EUR">EUR (€)</option>
                          <option value="SGD">SGD (S$)</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !allowRegistrations}
                      className="eos-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
                    >
                      {loading ? 'Creating account...' : 'Create Personal Account'}
                    </button>
                  </motion.form>
                )}

                {mode === 'forgot' && (
                  <motion.div
                    key="forgot"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#F6F3EC]">Password recovery</h3>
                      <p className="mt-1 text-xs text-[#9AA5A0]">Request a time-limited reset token for your account.</p>
                    </div>

                    {!previewResetToken ? (
                      <form onSubmit={handleForgot} className="space-y-4">
                        <div>
                          <label htmlFor="forgot-email" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                            Account email
                          </label>
                          <input
                            id="forgot-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@domain.com"
                            className="eos-input w-full rounded-xl px-3 py-2.5 text-sm"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={loading}
                          className="eos-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold"
                        >
                          Issue Recovery Token
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleResetPassword} className="space-y-4">
                        <div className="eos-glass-subtle rounded-xl p-3 text-xs text-[#9AA5A0]">
                          Recovery Token: <span className="font-mono text-[#38D399] break-all">{previewResetToken}</span>
                        </div>
                        <div>
                          <label htmlFor="reset-token" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                            Recovery token
                          </label>
                          <input
                            id="reset-token"
                            type="text"
                            required
                            value={resetToken}
                            onChange={(e) => setResetToken(e.target.value)}
                            className="eos-input w-full rounded-xl px-3 py-2.5 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label htmlFor="reset-new-password" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                            New password (8+ chars)
                          </label>
                          <input
                            id="reset-new-password"
                            type="password"
                            required
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="eos-input w-full rounded-xl px-3 py-2.5 text-sm"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={loading}
                          className="eos-btn-teal w-full rounded-xl py-2.5 text-sm font-semibold"
                        >
                          Save New Password
                        </button>
                      </form>
                    )}

                    <button
                      type="button"
                      onClick={() => setMode('signin')}
                      className="text-xs text-[#9AA5A0] hover:text-[#F6F3EC]"
                    >
                      Back to Sign In
                    </button>
                  </motion.div>
                )}

                {mode === 'admin_login' && (
                  <motion.form
                    key="admin_login"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    onSubmit={handleAdminLogin}
                    className="space-y-4"
                  >
                    <div className="flex items-start gap-3">
                      <ShieldCheck className="h-5 w-5 text-[#E4B464] shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#F6F3EC]">
                          Owner Administrator Sign In
                        </h3>
                        <p className="mt-1 text-xs text-[#9AA5A0]">
                          Restricted exclusively to the EverydayOS platform owner. Ordinary user accounts cannot access the Super Admin console.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="admin-username" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                        Administrator username
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
                        <input
                          id="admin-username"
                          type="text"
                          required
                          autoComplete="username"
                          value={adminUsername}
                          onChange={(e) => setAdminUsername(e.target.value)}
                          placeholder="Administrator username"
                          className="eos-input w-full rounded-xl pl-9 pr-3 py-2.5 text-sm placeholder-[#9AA5A0]/45"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="admin-password" className="block text-xs font-medium text-[#9AA5A0] mb-1.5">
                        Administrator password
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
                        <input
                          id="admin-password"
                          type="password"
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="eos-input w-full rounded-xl pl-9 pr-3 py-2.5 text-sm placeholder-[#9AA5A0]/45"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="eos-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
                    >
                      {loading ? 'Verifying owner credentials...' : 'Enter Super Admin Portal'}
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </section>

        {/* Scroll-Triggered 3-Column Architectural Modules Grid */}
        <section id="modules" className="mx-auto w-full max-w-7xl px-6 py-20 border-t border-white/10">
          <GlassReveal>
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl space-y-2">
                <p className="font-mono text-xs uppercase tracking-wider text-[#E4B464]">01 · Unified Ecosystem</p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-[#F6F3EC] sm:text-4xl" style={{ textWrap: 'balance' }}>
                  Modular precision for every part of daily life
                </h2>
              </div>
              <p className="max-w-sm text-sm text-[#9AA5A0]">
                Clean, private workspaces backed by real server persistence and zero shared sample data.
              </p>
            </div>
          </GlassReveal>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            <GlassReveal delay={0.04}>
              <div className="eos-glass eos-glass-interactive h-full rounded-3xl p-7 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 text-[#E4B464]">
                    <CheckSquare className="h-5 w-5" />
                    <span className="font-mono text-xs text-[#9AA5A0]">TASKS &amp; CALENDAR</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#F6F3EC]">
                    List, Board &amp; Interactive Schedules
                  </h3>
                  <p className="text-sm text-[#9AA5A0] leading-relaxed">
                    Prioritize subtasks, recurring habits, clinic appointments, and timezone-aware calendar agendas from one command bar.
                  </p>
                </div>
                <div className="border-t border-white/10 pt-4 flex items-center justify-between text-xs text-[#9AA5A0]">
                  <span>Kanban + Monthly Grid</span>
                  <Calendar className="h-4 w-4 text-[#E4B464]" />
                </div>
              </div>
            </GlassReveal>

            <GlassReveal delay={0.08}>
              <div className="eos-glass eos-glass-interactive h-full rounded-3xl p-7 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 text-[#38D399]">
                    <Wallet className="h-5 w-5" />
                    <span className="font-mono text-xs text-[#9AA5A0]">PERSONAL FINANCE</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#F6F3EC]">
                    PHP (₱) &amp; Multi-Currency Ledger
                  </h3>
                  <p className="text-sm text-[#9AA5A0] leading-relaxed">
                    Log income, monitor monthly category budgets, track bill due dates, build savings milestones, and export CSVs anytime.
                  </p>
                </div>
                <div className="border-t border-white/10 pt-4 flex items-center justify-between text-xs text-[#9AA5A0]">
                  <span>Zero Bank Scraping</span>
                  <span className="font-mono text-[#38D399]">PHP / USD / EUR</span>
                </div>
              </div>
            </GlassReveal>

            <GlassReveal delay={0.12}>
              <div className="eos-glass eos-glass-interactive h-full rounded-3xl p-7 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2.5 text-[#E4B464]">
                    <FileLock2 className="h-5 w-5" />
                    <span className="font-mono text-xs text-[#9AA5A0]">DOCUMENT VAULT</span>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#F6F3EC]">
                    Access-Controlled File Storage
                  </h3>
                  <p className="text-sm text-[#9AA5A0] leading-relaxed">
                    Upload personal IDs, receipts, PDFs, and media with expiration alerts, inline previews, and authenticated downloads.
                  </p>
                </div>
                <div className="border-t border-white/10 pt-4 flex items-center justify-between text-xs text-[#9AA5A0]">
                  <span>Private Disk Isolation</span>
                  <span className="font-mono text-[#E4B464]">10 MB Max</span>
                </div>
              </div>
            </GlassReveal>
          </div>

          <GlassReveal delay={0.15} className="mt-6">
            <div className="eos-glass-elevated rounded-3xl p-7 sm:p-8 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono text-[#38D399]">
                  <Sparkles className="h-4 w-4" />
                  CONFIRMATION-FIRST AI ASSISTANT
                </div>
                <h3 className="font-display text-xl font-semibold text-[#F6F3EC]">
                  Natural-language organization that always asks before modifying your records
                </h3>
                <p className="text-sm text-[#9AA5A0]">
                  Summarize spending, build shopping lists, or stage tasks and reminders—with explicit approval required before writes and strict opt-in permission for vault search.
                </p>
              </div>
              <button
                type="button"
                onClick={() => focusAuthMode('signup')}
                className="eos-btn-teal inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 self-start lg:self-center"
              >
                Start With Clean Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </GlassReveal>
        </section>

        {/* Architecture & Subscription Tiers Side-by-Side */}
        <section id="architecture" className="mx-auto w-full max-w-7xl px-6 py-20 border-t border-white/10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
            <GlassReveal className="lg:col-span-5">
              <div className="eos-glass-elevated rounded-3xl p-7 space-y-5">
                <p className="font-mono text-xs uppercase tracking-wider text-[#38D399]">02 · Privacy Model</p>
                <h2 className="font-display text-2xl font-bold text-[#F6F3EC]" style={{ textWrap: 'balance' }}>
                  Empty by design. Private by architecture.
                </h2>
                <p className="text-sm text-[#9AA5A0] leading-relaxed">
                  Your private tasks, expenses, notes, and vault uploads remain isolated to your authenticated session. Even the platform owner manages tiers and support without reading user records.
                </p>
                <div className="space-y-3 border-t border-white/10 pt-4 text-xs text-[#9AA5A0]">
                  <p>· Zero seeded dummy users or sample transactions</p>
                  <p>· Owner-only Super Admin authentication via server-side verification</p>
                  <p>· GCash-only upgrades (<span className="font-mono text-[#E4B464]">09650967695</span>) verified directly by the platform owner</p>
                  <p>· Full self-service account deletion removes data &amp; vault files</p>
                </div>
              </div>
            </GlassReveal>

            <div className="lg:col-span-7 space-y-5">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                {publicPlans.map((plan, idx) => (
                  <GlassReveal key={plan.id} delay={idx * 0.06}>
                    <div className="eos-glass eos-glass-interactive rounded-3xl p-7 h-full flex flex-col justify-between gap-6">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="font-display text-xl font-semibold text-[#F6F3EC]">{plan.name}</h3>
                          <span className="font-mono text-xs text-[#E4B464] tabular-nums">
                            {plan.price_monthly === null
                              ? 'Owner-configured'
                              : `PHP ${plan.price_monthly}/mo`}
                          </span>
                        </div>
                        <p className="text-sm text-[#9AA5A0]">{plan.tagline}</p>
                        <ul className="space-y-2 border-t border-white/10 pt-4 text-xs text-[#F6F3EC]/90">
                          <li className="font-mono text-[#38D399]">· Vault Quota: {plan.max_documents_mb} MB</li>
                          {plan.features.map((f) => (
                            <li key={f}>· {f}</li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => focusAuthMode('signup')}
                        className={`w-full rounded-xl py-2.5 text-xs font-semibold ${
                          plan.slug === 'premium'
                            ? 'eos-btn-primary'
                            : 'eos-glass-subtle text-[#F6F3EC] hover:border-[#E4B464]/50'
                        }`}
                      >
                        Create Account
                      </button>
                    </div>
                  </GlassReveal>
                ))}
              </div>

              <GlassReveal delay={0.14}>
                <div className="eos-glass rounded-2xl px-5 py-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs">
                  <div>
                    <p className="font-mono text-[#38D399] uppercase">Sole Accepted Payment Channel</p>
                    <p className="mt-0.5 text-[#9AA5A0]">
                      Upgrades are processed exclusively via GCash. No external cards or third-party gateways.
                    </p>
                  </div>
                  <div className="eos-glass-subtle rounded-xl px-4 py-2 font-mono text-sm font-semibold text-[#E4B464] whitespace-nowrap shrink-0">
                    GCash · 09650967695
                  </div>
                </div>
              </GlassReveal>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Obsidian Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#070908]/80 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-6 py-6 text-xs text-[#9AA5A0] sm:flex-row sm:items-center sm:justify-between">
          <span className="font-display font-semibold text-[#F6F3EC]">
            Everyday<span className="text-[#E4B464]">OS</span>
          </span>
          <div className="flex flex-wrap items-center gap-6">
            <button type="button" onClick={() => focusAuthMode('signin')} className="hover:text-[#F6F3EC]">
              Sign In
            </button>
            <button type="button" onClick={() => focusAuthMode('signup')} className="hover:text-[#F6F3EC]">
              Create Account
            </button>
            <button type="button" onClick={() => focusAuthMode('admin_login')} className="hover:text-[#E4B464]">
              Admin Access
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
