import React, { useCallback, useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, CreditCard, ShieldAlert, Smartphone, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { OFFICIAL_GCASH_NUMBER } from '../utils/everyday';
import { resolveAvatarUrl } from '../lib/assets';
import { GlassReveal } from './GlassMotion';
import type {
  CurrencyCode,
  GcashPaymentConfig,
  PaymentRecord,
  Profile,
  SubscriptionPlan,
  UserPreferences,
} from '../types/everyday';

interface SettingsModuleProps {
  user: Profile;
  preferences: UserPreferences;
  plans: SubscriptionPlan[];
  onUpdateProfile: (patch: Partial<Profile>) => Promise<void>;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  onAccountDeleted: () => void;
  onUserRefreshed: (user: Profile) => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  user,
  preferences,
  plans,
  onUpdateProfile,
  onUpdatePreferences,
  onAccountDeleted,
  onUserRefreshed,
}) => {
  const [fullName, setFullName] = useState(user.full_name);
  const [bio, setBio] = useState(user.bio || '');
  const [timezone, setTimezone] = useState(user.timezone);
  const [currency, setCurrency] = useState<CurrencyCode>(user.currency);
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [verifyCode, setVerifyCode] = useState('');
  const [previewVerifyCode, setPreviewVerifyCode] = useState<string | null>(null);
  const [deletePassword, setDeletePassword] = useState('');

  // GCash-only payment state
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [gcashConfig, setGcashConfig] = useState<GcashPaymentConfig>({
    method: 'GCash',
    gcashNumber: OFFICIAL_GCASH_NUMBER,
    accountName: 'KingsDev',
    exclusive: true,
  });
  const [copiedGcash, setCopiedGcash] = useState(false);
  const [gcashRef, setGcashRef] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const proPlan = plans.find((p) => p.slug === 'premium');
  const [amountSent, setAmountSent] = useState(
    proPlan?.price_monthly ? String(proPlan.price_monthly) : ''
  );
  const [paymentNotes, setPaymentNotes] = useState('');
  const [submittingPayment, setSubmittingPayment] = useState(false);

  const loadPayments = useCallback(async () => {
    try {
      const res = await apiFetch<{ payments: PaymentRecord[]; paymentMethod: GcashPaymentConfig }>('/api/payments');
      setPayments(res.payments);
      if (res.paymentMethod) setGcashConfig(res.paymentMethod);
    } catch {
      // ignore initial load error
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    if (!amountSent && proPlan?.price_monthly) {
      setAmountSent(String(proPlan.price_monthly));
    }
  }, [proPlan?.price_monthly, amountSent]);

  useEffect(() => {
    if (!user.email_verified) {
      apiFetch<{ emailVerified: boolean; previewCode: string | null }>('/api/auth/verification-preview')
        .then((res) => setPreviewVerifyCode(res.previewCode))
        .catch(() => {});
    }
  }, [user.email_verified]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await onUpdateProfile({ full_name: fullName, bio, timezone, currency, avatar_url: avatarUrl || null });
      setMessage('Profile settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ user: Profile }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode }),
      });
      onUserRefreshed(res.user);
      setPreviewVerifyCode(null);
      setMessage('Email address verified.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleAvatarFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 350 * 1024) {
      setError('Profile picture must be under 350 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleCopyGcash = async () => {
    try {
      await navigator.clipboard.writeText(gcashConfig.gcashNumber);
      setCopiedGcash(true);
      setTimeout(() => setCopiedGcash(false), 2000);
    } catch {
      setMessage(`GCash Number: ${gcashConfig.gcashNumber}`);
    }
  };

  const handleSubmitGcash = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmittingPayment(true);
    try {
      await apiFetch<{ payment: PaymentRecord }>('/api/payments/gcash', {
        method: 'POST',
        body: JSON.stringify({
          method: 'GCash',
          planSlug: 'premium',
          referenceNumber: gcashRef,
          senderNumber,
          amount: Number(amountSent),
          notes: paymentNotes,
        }),
      });
      setGcashRef('');
      setSenderNumber('');
      setPaymentNotes('');
      setMessage(`GCash payment submitted for owner verification (${gcashConfig.gcashNumber}).`);
      await loadPayments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit GCash payment.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      onAccountDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete account.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Account &amp; Workspace Settings</h1>
        <p className="text-sm text-[#9AA5A0]">
          Manage your private profile, regional currency, verification, GCash-only billing, and account lifecycle.
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-[#38D399]/40 bg-[#38D399]/10 backdrop-blur-md px-4 py-3 text-xs text-[#38D399]">
          {message}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/50 backdrop-blur-md px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Profile Form */}
        <GlassReveal className="lg:col-span-7">
          <form onSubmit={handleSaveProfile} className="eos-glass-elevated h-full rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Personal Profile</h2>

            <div className="flex items-center gap-4">
              <img
                src={resolveAvatarUrl(avatarUrl, user.role)}
                alt={`${user.full_name} avatar`}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-full object-cover border border-white/20"
              />
              <div>
                <label htmlFor="avatar-upload" className="block text-xs font-medium text-[#F6F3EC] mb-1">
                  Upload profile picture
                </label>
                <input
                  id="avatar-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleAvatarFile(e.target.files?.[0])}
                  className="text-xs text-[#9AA5A0] file:mr-2 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:text-[#F6F3EC] hover:file:bg-white/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-name" className="block text-xs text-[#9AA5A0] mb-1">Full name</label>
                <input
                  id="settings-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="eos-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="settings-email" className="block text-xs text-[#9AA5A0] mb-1">Email address</label>
                <input
                  id="settings-email"
                  type="email"
                  disabled
                  value={user.email}
                  className="eos-input w-full rounded-xl px-3 py-2 text-sm opacity-65"
                />
              </div>
              <div>
                <label htmlFor="settings-tz" className="block text-xs text-[#9AA5A0] mb-1">Timezone</label>
                <select
                  id="settings-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="eos-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="Asia/Manila">Asia/Manila (PHT)</option>
                  <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                  <option value="America/Los_Angeles">America/Los_Angeles (PT)</option>
                  <option value="America/New_York">America/New_York (ET)</option>
                  <option value="Europe/London">Europe/London (GMT)</option>
                  <option value="UTC">UTC</option>
                </select>
              </div>
              <div>
                <label htmlFor="settings-currency" className="block text-xs text-[#9AA5A0] mb-1">Default Currency</label>
                <select
                  id="settings-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="eos-input w-full rounded-xl px-3 py-2 text-sm"
                >
                  <option value="PHP">PHP (₱)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="SGD">SGD (S$)</option>
                  <option value="JPY">JPY (¥)</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="settings-bio" className="block text-xs text-[#9AA5A0] mb-1">Bio</label>
              <textarea
                id="settings-bio"
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="eos-btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold"
            >
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </GlassReveal>

        {/* Verification & Notification Preferences */}
        <div className="lg:col-span-5 space-y-6">
          <GlassReveal delay={0.05}>
            <section className="eos-glass rounded-3xl p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Email Verification</h2>
              {user.email_verified ? (
                <p className="inline-flex items-center gap-2 text-sm text-[#38D399]">
                  <CheckCircle2 className="h-4 w-4" />
                  Verified ({user.email})
                </p>
              ) : (
                <form onSubmit={handleVerifyEmail} className="space-y-3">
                  <p className="text-xs text-[#9AA5A0]">
                    Enter your 6-digit verification code to verify your email address.
                    {previewVerifyCode && (
                      <span className="block mt-1 font-mono text-[#38D399]">
                        Preview code: {previewVerifyCode}
                      </span>
                    )}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      aria-label="Verification code"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="6-digit code"
                      className="eos-input flex-1 rounded-xl px-3 py-2 text-sm font-mono"
                    />
                    <button
                      type="submit"
                      className="eos-btn-teal rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
                    >
                      Verify
                    </button>
                  </div>
                </form>
              )}
            </section>
          </GlassReveal>

          <GlassReveal delay={0.08}>
            <section className="eos-glass rounded-3xl p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Notification Channels</h2>
              <div className="space-y-2.5 text-xs text-[#9AA5A0]">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.email_notifications}
                    onChange={(e) => onUpdatePreferences({ email_notifications: e.target.checked })}
                    className="accent-[#E4B464]"
                  />
                  Email notifications
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.push_notifications}
                    onChange={(e) => onUpdatePreferences({ push_notifications: e.target.checked })}
                    className="accent-[#E4B464]"
                  />
                  Mobile &amp; browser push alerts
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.weekly_digest}
                    onChange={(e) => onUpdatePreferences({ weekly_digest: e.target.checked })}
                    className="accent-[#E4B464]"
                  />
                  Weekly productivity &amp; spending summary
                </label>
              </div>
            </section>
          </GlassReveal>
        </div>
      </div>

      {/* Subscription Plans & GCash-Only Payment Center */}
      <GlassReveal delay={0.1}>
        <section className="eos-glass rounded-3xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F6F3EC]">
                Subscription Plan &amp; GCash-Only Payment
              </h2>
              <p className="text-xs text-[#9AA5A0]">
                Current plan: <span className="font-semibold text-[#38D399] uppercase">{user.plan_slug}</span> · Sole accepted payment method:{' '}
                <span className="font-mono text-[#E4B464]">GCash ({gcashConfig.gcashNumber})</span>
              </p>
            </div>
            <CreditCard className="h-5 w-5 text-[#E4B464]" />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {plans.map((plan) => {
              const isCurrent = user.plan_slug === plan.slug;
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl border p-5 space-y-3 transition-colors ${
                    isCurrent ? 'border-[#E4B464]/60 bg-[#E4B464]/12' : 'eos-glass-subtle'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-[#F6F3EC]">{plan.name}</h3>
                    <span className="font-mono text-xs text-[#38D399] tabular-nums">
                      {plan.price_monthly === null
                        ? 'Pay via GCash'
                        : `PHP ${plan.price_monthly}/mo`}
                    </span>
                  </div>
                  <p className="text-xs text-[#9AA5A0]">{plan.tagline}</p>
                  <ul className="space-y-1 text-xs text-[#F6F3EC]/90">
                    <li>Vault quota: {plan.max_documents_mb} MB</li>
                    {plan.features.map((f) => <li key={f}>· {f}</li>)}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Official GCash Payment Box + Verification Form */}
          <div className="grid grid-cols-1 gap-6 border-t border-white/10 pt-6 lg:grid-cols-12">
            <div className="eos-glass-subtle rounded-2xl p-5 space-y-4 lg:col-span-5">
              <div className="flex items-center gap-2 text-[#38D399]">
                <Smartphone className="h-4 w-4" />
                <span className="font-mono text-xs uppercase tracking-wider">Official GCash Account Only</span>
              </div>
              <p className="text-xs leading-relaxed text-[#9AA5A0]">
                All EverydayOS subscription upgrades are paid exclusively via <strong className="text-[#F6F3EC]">GCash</strong> in Philippine Peso (PHP). Cards, bank transfers, and other wallets are disabled.
              </p>

              <div className="rounded-xl border border-[#E4B464]/35 bg-[#E4B464]/10 p-4 space-y-2">
                <p className="text-[11px] uppercase tracking-wider text-[#9AA5A0]">Send GCash Payment To</p>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p data-testid="official-gcash-number" className="font-mono text-xl font-bold tracking-wide text-[#E4B464] tabular-nums">
                      {gcashConfig.gcashNumber}
                    </p>
                    <p className="text-xs text-[#F6F3EC]">Account Holder: {gcashConfig.accountName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyGcash}
                    className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#F6F3EC] hover:border-[#E4B464]"
                  >
                    {copiedGcash ? <Check className="h-3.5 w-3.5 text-[#38D399]" /> : <Copy className="h-3.5 w-3.5 text-[#E4B464]" />}
                    {copiedGcash ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <div className="space-y-1 text-[11px] text-[#9AA5A0]">
                <p>1. Open your GCash app and send to <span className="font-mono text-[#F6F3EC]">{gcashConfig.gcashNumber}</span>.</p>
                <p>2. Copy the GCash Reference Number from your receipt.</p>
                <p>3. Submit the details on the right for owner verification.</p>
              </div>
            </div>

            <form onSubmit={handleSubmitGcash} className="eos-glass-subtle rounded-2xl p-5 space-y-4 lg:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-[#F6F3EC]">
                  Submit GCash Payment Proof (EverydayOS Pro)
                </h3>
                <span className="font-mono text-[11px] text-[#38D399]">GCash Only · PHP</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="gcash-ref" className="block text-xs text-[#9AA5A0] mb-1">
                    GCash Reference Number
                  </label>
                  <input
                    id="gcash-ref"
                    type="text"
                    required
                    value={gcashRef}
                    onChange={(e) => setGcashRef(e.target.value)}
                    placeholder="e.g. 9012345678901"
                    className="eos-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="gcash-sender" className="block text-xs text-[#9AA5A0] mb-1">
                    Your GCash Mobile Number
                  </label>
                  <input
                    id="gcash-sender"
                    type="tel"
                    required
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="09XXXXXXXXX"
                    className="eos-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="gcash-amount" className="block text-xs text-[#9AA5A0] mb-1">
                    Amount Sent (PHP)
                  </label>
                  <input
                    id="gcash-amount"
                    type="number"
                    required
                    min={proPlan?.price_monthly ?? 1}
                    step="0.01"
                    value={amountSent}
                    onChange={(e) => setAmountSent(e.target.value)}
                    placeholder={proPlan?.price_monthly ? String(proPlan.price_monthly) : '199.00'}
                    className="eos-input w-full rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="gcash-notes" className="block text-xs text-[#9AA5A0] mb-1">
                    Notes (Optional)
                  </label>
                  <input
                    id="gcash-notes"
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="Account name or remarks"
                    className="eos-input w-full rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingPayment}
                className="eos-btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                {submittingPayment ? 'Submitting GCash proof...' : 'Submit GCash Payment for Verification'}
              </button>
            </form>
          </div>

          {/* User's GCash Payment History */}
          {payments.length > 0 && (
            <div className="border-t border-white/10 pt-4 space-y-2.5">
              <h3 className="font-display text-sm font-semibold text-[#F6F3EC]">Your GCash Payment Submissions</h3>
              <div className="overflow-x-auto rounded-2xl border border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/5 text-[#9AA5A0]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Reference</th>
                      <th className="px-4 py-2.5 font-medium">Sender</th>
                      <th className="px-4 py-2.5 font-medium">Amount</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Submitted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 font-mono text-[#E4B464]">{p.provider_reference}</td>
                        <td className="px-4 py-2.5 font-mono text-[#9AA5A0]">{p.sender_number || '—'}</td>
                        <td className="px-4 py-2.5 font-mono text-[#F6F3EC] tabular-nums">
                          PHP {Number(p.amount).toFixed(2)}
                        </td>
                        <td className={`px-4 py-2.5 font-medium ${
                          p.status === 'approved'
                            ? 'text-[#38D399]'
                            : p.status === 'rejected'
                              ? 'text-rose-400'
                              : 'text-[#E4B464]'
                        }`}>
                          {p.status.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#9AA5A0] tabular-nums">
                          {p.created_at.slice(0, 16).replace('T', ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </GlassReveal>

      {/* Account Deletion */}
      <GlassReveal delay={0.12}>
        <section className="eos-glass rounded-3xl border-rose-500/35 p-6 space-y-3">
          <div className="flex items-center gap-2 text-rose-400">
            <ShieldAlert className="h-4 w-4" />
            <h2 className="font-display text-base font-semibold">Delete Account</h2>
          </div>
          {user.role === 'super_admin' ? (
            <p className="text-xs text-[#9AA5A0]">
              The platform owner account is protected and cannot be self-deleted from workspace settings.
            </p>
          ) : (
            <>
              <p className="text-xs text-[#9AA5A0]">
                Permanently removes your profile, tasks, calendar events, financial records, notes, and private Vault documents.
              </p>
              <form onSubmit={handleDeleteAccount} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="password"
                  required
                  aria-label="Confirm password to delete account"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter password to confirm"
                  className="eos-input rounded-xl px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/60 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/70 whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete My Account
                </button>
              </form>
            </>
          )}
        </section>
      </GlassReveal>
    </div>
  );
};
