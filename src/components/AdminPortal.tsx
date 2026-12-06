import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowLeft,
  CreditCard,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatBytes, OFFICIAL_GCASH_NUMBER } from '../utils/everyday';
import { resolveAvatarUrl } from '../lib/assets';
import { AmbientGlassCanvas, GlassReveal, GlassViewTransition, ScrollProgressBar } from './GlassMotion';
import type {
  AdminSection,
  Announcement,
  AuditLog,
  Conversation,
  PaymentRecord,
  Profile,
  SubscriptionPlan,
  SupportMessage,
} from '../types/everyday';

interface AdminPortalProps {
  currentUser: Profile;
  onExitToWorkspace: () => void;
  onLogout: () => void;
}

interface AdminOverviewMetrics {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  newRegistrations: number;
  freeCount: number;
  premiumCount: number;
  storageBytes: number;
  totalDocumentsCount: number;
  openSupport: number;
  activeSessions: number;
  paymentRecordsCount: number;
  pendingPaymentsCount: number;
  paymentConfigured: boolean;
  gcashNumber: string;
}

interface AdminUserRow {
  id: string;
  email: string;
  full_name: string;
  status: 'active' | 'suspended' | 'pending_verification';
  email_verified: boolean;
  is_demo: boolean;
  plan_slug: 'free' | 'premium';
  role: 'user' | 'super_admin';
  active_sessions: number;
  created_at: string;
  last_login_at: string | null;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  currentUser,
  onExitToWorkspace,
  onLogout,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [metrics, setMetrics] = useState<AdminOverviewMetrics | null>(null);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [supportThreads, setSupportThreads] = useState<Conversation[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [threadMessages, setThreadMessages] = useState<SupportMessage[]>([]);
  const [supportReply, setSupportReply] = useState('');
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annSeverity, setAnnSeverity] = useState<Announcement['severity']>('info');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [ov, usr, pl, ann, sup, logs] = await Promise.all([
        apiFetch<{ metrics: AdminOverviewMetrics; settings: Record<string, string> }>('/api/admin/overview'),
        apiFetch<{ users: AdminUserRow[] }>(`/api/admin/users?q=${encodeURIComponent(userSearch)}&status=${userStatusFilter}`),
        apiFetch<{ plans: SubscriptionPlan[]; payments: PaymentRecord[] }>('/api/admin/plans'),
        apiFetch<{ announcements: Announcement[] }>('/api/admin/announcements'),
        apiFetch<{ conversations: Conversation[] }>('/api/admin/support'),
        apiFetch<{ logs: AuditLog[] }>('/api/admin/audit-logs'),
      ]);
      setMetrics(ov.metrics);
      setSettings(ov.settings);
      setUsers(usr.users);
      setPlans(pl.plans);
      setPayments(pl.payments || []);
      setAnnouncements(ann.announcements);
      setSupportThreads(sup.conversations);
      setAuditLogs(logs.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin portal data.');
    }
  }, [userSearch, userStatusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedThreadId) {
      setThreadMessages([]);
      return;
    }
    apiFetch<{ messages: SupportMessage[] }>(`/api/conversations/${selectedThreadId}/messages`)
      .then((res) => setThreadMessages(res.messages))
      .catch(() => setThreadMessages([]));
  }, [selectedThreadId]);

  const updateUser = async (id: string, patch: Record<string, unknown>, label: string) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setFeedback(label);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const deleteUser = async (id: string, email: string) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
      setFeedback(`Deleted account ${email}`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete user.');
    }
  };

  const updatePlan = async (plan: SubscriptionPlan, priceVal: string, storageMb: number) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/plans/${plan.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          price_monthly: priceVal === '' ? null : Number(priceVal),
          max_documents_mb: storageMb,
          ai_enabled: plan.ai_enabled,
          advanced_finance: plan.advanced_finance,
        }),
      });
      setFeedback(`Updated ${plan.name} configuration.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update plan.');
    }
  };

  const reviewPayment = async (paymentId: string, status: 'approved' | 'rejected') => {
    setError(null);
    try {
      await apiFetch(`/api/admin/payments/${paymentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(status === 'approved' ? 'GCash payment approved and Pro plan activated.' : 'GCash payment rejected.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update GCash payment.');
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    await apiFetch('/api/admin/announcements', {
      method: 'POST',
      body: JSON.stringify({ title: annTitle.trim(), body: annBody.trim(), severity: annSeverity }),
    });
    setAnnTitle('');
    setAnnBody('');
    setFeedback('Announcement published.');
    await loadAll();
  };

  const handleSupportReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThreadId || !supportReply.trim()) return;
    await apiFetch(`/api/admin/support/${selectedThreadId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body: supportReply.trim() }),
    });
    setSupportReply('');
    const res = await apiFetch<{ messages: SupportMessage[] }>(`/api/conversations/${selectedThreadId}/messages`);
    setThreadMessages(res.messages);
    await loadAll();
  };

  const updateSetting = async (key: string, value: string) => {
    await apiFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ [key]: value }),
    });
    setFeedback(`Updated setting ${key}.`);
    await loadAll();
  };

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard },
    { id: 'support', label: 'Support Queue', icon: MessageSquare },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
    { id: 'audit', label: 'Audit Logs', icon: ShieldCheck },
  ];

  return (
    <div className="relative min-h-screen bg-[#070908] text-[#F6F3EC] flex flex-col">
      <AmbientGlassCanvas parallax={false} />

      {/* Top Obsidian Governance Command Bar + Centered Pill Dock */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070908]/82 backdrop-blur-2xl">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="eos-glass-subtle flex h-9 w-9 items-center justify-center rounded-xl border border-[#E4B464]/40">
              <ShieldCheck className="h-4 w-4 text-[#E4B464]" />
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#38D399]">EverydayOS Governance</p>
              <h1 className="font-display text-base font-bold text-[#F6F3EC] leading-tight">Super Admin Portal</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 eos-glass-subtle rounded-xl px-3 py-1.5">
              <img
                src={resolveAvatarUrl(currentUser.avatar_url, 'super_admin')}
                alt="Platform Owner avatar"
                referrerPolicy="no-referrer"
                className="h-6 w-6 rounded-full object-cover border border-[#E4B464]/40"
              />
              <span className="text-xs font-semibold text-[#E4B464]">{currentUser.full_name}</span>
            </div>

            <button
              type="button"
              onClick={onExitToWorkspace}
              className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#F6F3EC] hover:border-[#E4B464]/50 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#E4B464]" />
              Personal Workspace
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs text-[#9AA5A0] hover:border-rose-500/40 hover:text-rose-400 transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Centered Governance Dock */}
        <div className="border-t border-white/5 bg-[#0A0E0C]/65">
          <nav
            aria-label="Super Administrator Navigation"
            className="mx-auto flex w-full max-w-7xl items-center gap-1.5 overflow-x-auto px-5 py-2 lg:px-8"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`relative flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-[#090C0A] font-semibold' : 'text-[#9AA5A0] hover:bg-white/5 hover:text-[#F6F3EC]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="admin-nav-pill"
                      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#E4B464] to-[#C8903B] shadow-[0_6px_18px_-6px_rgba(228,180,100,0.65)]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
        <ScrollProgressBar className="w-full" />
      </header>

      {/* Admin Content */}
      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 p-5 sm:p-7 lg:p-8 space-y-6">
        {/* Privacy Enforcement Callout */}
        <div className="eos-glass rounded-2xl px-4 py-3.5 flex items-center gap-3 text-xs text-[#9AA5A0]">
          <Lock className="h-4 w-4 text-[#38D399] shrink-0" />
          <span>
            Privacy Boundary Active: Super Administrators govern accounts, plans, announcements, and support queues. Users&apos; private vault files, personal notes, and financial records remain isolated and inaccessible.
          </span>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/50 backdrop-blur-md px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}
        {feedback && (
          <div className="rounded-xl border border-[#38D399]/40 bg-[#38D399]/10 backdrop-blur-md px-4 py-3 text-xs text-[#38D399]">
            {feedback}
          </div>
        )}

        <GlassViewTransition viewKey={section}>
          {section === 'overview' && metrics && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-[#F6F3EC]">Platform Overview</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  {
                    label: 'Registered Accounts',
                    value: String(metrics.totalUsers),
                    sub: `${metrics.activeUsers} active · ${metrics.suspendedUsers} suspended`,
                    accent: 'text-[#E4B464]',
                  },
                  {
                    label: 'New Registrations (7d)',
                    value: String(metrics.newRegistrations),
                    sub: `${metrics.activeSessions} active sessions`,
                    accent: 'text-[#38D399]',
                  },
                  {
                    label: 'Vault Storage Usage',
                    value: formatBytes(metrics.storageBytes),
                    sub: `${metrics.totalDocumentsCount} private files`,
                    accent: 'text-[#F6F3EC]',
                  },
                  {
                    label: 'Subscriptions & Support',
                    value: `${metrics.freeCount} Free / ${metrics.premiumCount} Pro`,
                    sub: `${metrics.openSupport} open support tickets`,
                    accent: 'text-[#F6F3EC]',
                  },
                ].map((kpi, idx) => (
                  <GlassReveal key={kpi.label} delay={idx * 0.04}>
                    <div className="eos-glass eos-glass-interactive rounded-2xl p-5">
                      <p className="text-xs text-[#9AA5A0]">{kpi.label}</p>
                      <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${kpi.accent}`}>
                        {kpi.value}
                      </p>
                      <p className="mt-1 text-xs text-[#9AA5A0] tabular-nums">{kpi.sub}</p>
                    </div>
                  </GlassReveal>
                ))}
              </div>

              <GlassReveal delay={0.08}>
                <div className="eos-glass rounded-3xl p-6 space-y-2">
                  <h3 className="font-display text-base font-semibold text-[#F6F3EC]">
                    Sole Payment Channel · GCash ({metrics.gcashNumber || OFFICIAL_GCASH_NUMBER})
                  </h3>
                  <p className="text-sm text-[#9AA5A0]">
                    GCash ({metrics.gcashNumber || OFFICIAL_GCASH_NUMBER}) is configured as the exclusive payment method for EverydayOS ({metrics.paymentRecordsCount} total submissions · {metrics.pendingPaymentsCount} awaiting owner verification).
                  </p>
                </div>
              </GlassReveal>
            </div>
          )}

          {section === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="font-display text-2xl font-bold text-[#F6F3EC]">User Account Management</h2>
                <div className="flex gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
                    <input
                      type="search"
                      aria-label="Search platform users"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search email or name..."
                      className="eos-input rounded-xl pl-9 pr-3 py-2 text-xs"
                    />
                  </div>
                  <select
                    aria-label="Filter users by account status"
                    value={userStatusFilter}
                    onChange={(e) => setUserStatusFilter(e.target.value)}
                    className="eos-input rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="eos-glass overflow-x-auto rounded-3xl">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/5 text-[#9AA5A0]">
                    <tr>
                      <th className="px-4 py-3.5 font-medium">Account</th>
                      <th className="px-4 py-3.5 font-medium">Role</th>
                      <th className="px-4 py-3.5 font-medium">Status</th>
                      <th className="px-4 py-3.5 font-medium">Plan</th>
                      <th className="px-4 py-3.5 font-medium">Last Login</th>
                      <th className="px-4 py-3.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#9AA5A0]">
                          No accounts match your current filter.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.id} className="hover:bg-white/5 transition-colors">
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#F6F3EC]">{u.full_name}</p>
                            <p className="text-[#9AA5A0]">{u.email}</p>
                          </td>
                          <td className="px-4 py-3 font-mono text-[#E4B464]">{u.role}</td>
                          <td className={`px-4 py-3 font-medium ${u.status === 'suspended' ? 'text-rose-400' : 'text-[#38D399]'}`}>
                            {u.status}
                          </td>
                          <td className="px-4 py-3 font-mono uppercase">{u.plan_slug}</td>
                          <td className="px-4 py-3 font-mono text-[#9AA5A0] tabular-nums">
                            {u.last_login_at ? u.last_login_at.slice(0, 16).replace('T', ' ') : 'Never'}
                          </td>
                          <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                updateUser(
                                  u.id,
                                  { plan_slug: u.plan_slug === 'free' ? 'premium' : 'free', promotional_note: 'Owner granted' },
                                  `Updated ${u.email} plan`
                                )
                              }
                              className="eos-glass-subtle rounded-lg px-2.5 py-1 text-xs text-[#F6F3EC] hover:border-[#E4B464]"
                            >
                              {u.plan_slug === 'free' ? 'Grant Pro' : 'Set Free'}
                            </button>
                            {u.id !== currentUser.id && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateUser(
                                      u.id,
                                      { status: u.status === 'suspended' ? 'active' : 'suspended' },
                                      `${u.status === 'suspended' ? 'Reactivated' : 'Suspended'} ${u.email}`
                                    )
                                  }
                                  className="eos-glass-subtle rounded-lg px-2.5 py-1 text-xs text-amber-300 hover:border-amber-400"
                                >
                                  {u.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteUser(u.id, u.email)}
                                  className="eos-glass-subtle rounded-lg px-2.5 py-1 text-xs text-rose-400 hover:border-rose-500"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'subscriptions' && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#F6F3EC]">Subscription Plans &amp; GCash Billing</h2>
                <p className="text-sm text-[#9AA5A0]">
                  Configure storage quotas and monthly PHP pricing. All upgrades accept <span className="font-mono text-[#E4B464]">GCash ({OFFICIAL_GCASH_NUMBER})</span> exclusively.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {plans.map((plan) => (
                  <PlanEditorCard key={plan.id} plan={plan} onSave={updatePlan} />
                ))}
              </div>

              <div className="eos-glass rounded-3xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#F6F3EC]">
                      GCash Payment Verification Queue ({OFFICIAL_GCASH_NUMBER})
                    </h3>
                    <p className="text-xs text-[#9AA5A0]">
                      Verify incoming GCash Reference Numbers against your GCash app before activating Pro access.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-[#E4B464] tabular-nums">
                    {payments.filter((p) => p.status === 'pending_verification').length} pending
                  </span>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-white/5 text-[#9AA5A0]">
                      <tr>
                        <th className="px-4 py-3 font-medium">User</th>
                        <th className="px-4 py-3 font-medium">GCash Ref</th>
                        <th className="px-4 py-3 font-medium">Sender Mobile</th>
                        <th className="px-4 py-3 font-medium">Amount</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        <th className="px-4 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {payments.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#9AA5A0]">
                            No GCash payment submissions yet.
                          </td>
                        </tr>
                      ) : (
                        payments.map((p) => (
                          <tr key={p.id} className="hover:bg-white/5 transition-colors">
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#F6F3EC]">{p.user_name || 'User'}</p>
                              <p className="text-[#9AA5A0]">{p.user_email}</p>
                            </td>
                            <td className="px-4 py-3 font-mono text-[#E4B464]">{p.provider_reference}</td>
                            <td className="px-4 py-3 font-mono text-[#9AA5A0]">{p.sender_number || '—'}</td>
                            <td className="px-4 py-3 font-mono text-[#F6F3EC] tabular-nums">
                              PHP {Number(p.amount).toFixed(2)}
                            </td>
                            <td className={`px-4 py-3 font-medium ${
                              p.status === 'approved'
                                ? 'text-[#38D399]'
                                : p.status === 'rejected'
                                  ? 'text-rose-400'
                                  : 'text-[#E4B464]'
                            }`}>
                              {p.status.replace('_', ' ')}
                            </td>
                            <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                              {p.status === 'pending_verification' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => reviewPayment(p.id, 'approved')}
                                    className="eos-btn-teal rounded-lg px-3 py-1 text-xs font-semibold"
                                  >
                                    Approve &amp; Activate
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => reviewPayment(p.id, 'rejected')}
                                    className="eos-glass-subtle rounded-lg px-2.5 py-1 text-xs text-rose-400 hover:border-rose-500"
                                  >
                                    Reject
                                  </button>
                                </>
                              ) : (
                                <span className="font-mono text-[11px] text-[#9AA5A0]">Reviewed</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'support' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="eos-glass lg:col-span-5 rounded-3xl p-5 space-y-3">
                <h2 className="font-display text-base font-semibold text-[#F6F3EC]">User Support Requests</h2>
                {supportThreads.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#9AA5A0]">
                    No support requests yet. Threads opened by users will appear here.
                  </p>
                ) : (
                  supportThreads.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedThreadId(t.id)}
                      className={`w-full rounded-2xl border p-3.5 text-left transition-colors ${
                        selectedThreadId === t.id
                          ? 'border-[#E4B464]/60 bg-[#E4B464]/15'
                          : 'eos-glass-subtle hover:border-[#E4B464]/40'
                      }`}
                    >
                      <p className="text-sm font-medium text-[#F6F3EC]">{t.subject}</p>
                      <p className="text-xs text-[#9AA5A0]">
                        {t.user_name} ({t.user_email}) · {t.status}
                      </p>
                    </button>
                  ))
                )}
              </div>

              <div className="eos-glass lg:col-span-7 rounded-3xl p-6 space-y-4">
                {!selectedThreadId ? (
                  <div className="py-12 text-center text-sm text-[#9AA5A0]">
                    Select a support conversation to view and respond.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <h3 className="font-display text-base font-semibold text-[#F6F3EC]">Conversation</h3>
                      <div className="flex gap-2">
                        {(['open', 'in_review', 'resolved'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/admin/support/${selectedThreadId}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: st }),
                              });
                              await loadAll();
                            }}
                            className="eos-glass-subtle rounded-lg px-2.5 py-1 text-xs text-[#9AA5A0] hover:text-[#F6F3EC] whitespace-nowrap"
                          >
                            Mark {st.replace('_', ' ')}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-3 max-h-[300px] overflow-y-auto">
                      {threadMessages.map((m) => (
                        <div key={m.id} className="eos-glass-subtle rounded-2xl p-3.5">
                          <p className="text-[11px] text-[#38D399] tabular-nums">
                            {m.sender_role === 'super_admin' ? 'Platform Owner' : m.sender_name} · {m.created_at.slice(0, 16).replace('T', ' ')}
                          </p>
                          <p className="mt-1 text-sm text-[#F6F3EC]">{m.body}</p>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handleSupportReply} className="flex gap-2">
                      <input
                        type="text"
                        required
                        aria-label="Admin support reply"
                        value={supportReply}
                        onChange={(e) => setSupportReply(e.target.value)}
                        placeholder="Reply to user..."
                        className="eos-input flex-1 rounded-xl px-3 py-2 text-sm"
                      />
                      <button type="submit" className="eos-btn-primary rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap">
                        Send Reply
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          )}

          {section === 'announcements' && (
            <div className="space-y-6">
              <h2 className="font-display text-2xl font-bold text-[#F6F3EC]">Platform Announcements</h2>
              <form onSubmit={handleCreateAnnouncement} className="eos-glass-elevated rounded-3xl p-6 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    aria-label="Announcement title"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="Announcement title"
                    className="eos-input sm:col-span-2 rounded-xl px-3 py-2 text-sm"
                  />
                  <select
                    aria-label="Announcement severity"
                    value={annSeverity}
                    onChange={(e) => setAnnSeverity(e.target.value as Announcement['severity'])}
                    className="eos-input rounded-xl px-3 py-2 text-sm"
                  >
                    <option value="info">General Info</option>
                    <option value="update">Feature Update</option>
                    <option value="maintenance">Maintenance Notice</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  aria-label="Announcement body"
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Write announcement message shown to users..."
                  className="eos-input w-full rounded-xl px-3 py-2 text-sm"
                />
                <button type="submit" className="eos-btn-primary rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap">
                  Publish Announcement
                </button>
              </form>

              {announcements.length === 0 ? (
                <div className="eos-glass rounded-3xl p-10 text-center text-sm text-[#9AA5A0]">
                  No platform announcements published yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {announcements.map((a) => (
                    <div key={a.id} className="eos-glass rounded-2xl p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#F6F3EC]">{a.title}</p>
                        <p className="text-xs text-[#9AA5A0]">{a.body}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/announcements/${a.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ active: !a.active }),
                            });
                            await loadAll();
                          }}
                          className="eos-glass-subtle rounded-lg px-3 py-1 text-xs text-[#38D399]"
                        >
                          {a.active ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE' });
                            await loadAll();
                          }}
                          className="eos-glass-subtle rounded-lg px-3 py-1 text-xs text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'settings' && (
            <div className="eos-glass-elevated rounded-3xl p-6 space-y-5">
              <h2 className="font-display text-xl font-bold text-[#F6F3EC]">Platform Controls &amp; Feature Flags</h2>
              <div className="space-y-3">
                {[
                  { key: 'allow_registrations', label: 'Allow New User Registrations' },
                  { key: 'ai_assistant_enabled', label: 'Enable AI Personal Assistant Globally' },
                  { key: 'maintenance_mode', label: 'Maintenance Mode Banner' },
                ].map((item) => {
                  const enabled = settings[item.key] === 'true';
                  return (
                    <div key={item.key} className="eos-glass-subtle flex items-center justify-between rounded-2xl p-4">
                      <span className="text-sm font-medium text-[#F6F3EC]">{item.label}</span>
                      <button
                        type="button"
                        onClick={() => updateSetting(item.key, enabled ? 'false' : 'true')}
                        className={`rounded-xl px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                          enabled ? 'eos-btn-teal' : 'eos-glass-subtle text-[#9AA5A0]'
                        }`}
                      >
                        {enabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'audit' && (
            <div className="space-y-4">
              <h2 className="font-display text-2xl font-bold text-[#F6F3EC]">Security &amp; Administrative Audit Logs</h2>
              <div className="eos-glass overflow-x-auto rounded-3xl">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-white/5 text-[#9AA5A0]">
                    <tr>
                      <th className="px-4 py-3.5 font-medium">Timestamp</th>
                      <th className="px-4 py-3.5 font-medium">Actor</th>
                      <th className="px-4 py-3.5 font-medium">Action</th>
                      <th className="px-4 py-3.5 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-sm text-[#9AA5A0]">
                          No administrative audit events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-white/5 transition-colors">
                          <td className="px-4 py-2.5 font-mono text-[#9AA5A0] whitespace-nowrap tabular-nums">
                            {log.created_at.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="px-4 py-2.5 text-[#F6F3EC]">{log.actor_email}</td>
                          <td className="px-4 py-2.5 font-mono text-[#E4B464]">{log.action}</td>
                          <td className="px-4 py-2.5 text-[#9AA5A0]">{log.details}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </GlassViewTransition>
      </main>
    </div>
  );
};

const PlanEditorCard: React.FC<{
  plan: SubscriptionPlan;
  onSave: (plan: SubscriptionPlan, priceVal: string, storageMb: number) => Promise<void>;
}> = ({ plan, onSave }) => {
  const [price, setPrice] = useState(plan.price_monthly === null ? '' : String(plan.price_monthly));
  const [storageMb, setStorageMb] = useState(plan.max_documents_mb);

  return (
    <div className="eos-glass rounded-3xl p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-semibold text-[#F6F3EC]">{plan.name}</h3>
        <span className="font-mono text-xs text-[#38D399] uppercase">{plan.slug}</span>
      </div>
      <p className="text-xs text-[#9AA5A0]">{plan.tagline}</p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-[#9AA5A0] mb-1">Monthly Price ({plan.currency})</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Unset"
            className="eos-input w-full rounded-xl px-3 py-2 text-xs font-mono"
          />
        </div>
        <div>
          <label className="block text-xs text-[#9AA5A0] mb-1">Vault Quota (MB)</label>
          <input
            type="number"
            min="10"
            value={storageMb}
            onChange={(e) => setStorageMb(Number(e.target.value))}
            className="eos-input w-full rounded-xl px-3 py-2 text-xs font-mono"
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => onSave(plan, price, storageMb)}
        className="eos-btn-primary rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
      >
        Save Plan Configuration
      </button>
    </div>
  );
};
