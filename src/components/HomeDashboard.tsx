import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  Calendar,
  CheckSquare,
  FileText,
  Plus,
  Receipt,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  formatCurrency,
  getGreeting,
  getTaskCompletionStats,
  summarizeFinances,
} from '../utils/everyday';
import { GlassReveal } from './GlassMotion';
import type {
  Announcement,
  Appointment,
  Bill,
  CalendarEvent,
  ExpenseRecord,
  IncomeRecord,
  NavSection,
  NotificationItem,
  Profile,
  Reminder,
  Task,
  UserPreferences,
} from '../types/everyday';

interface HomeDashboardProps {
  user: Profile;
  preferences: UserPreferences;
  tasks: Task[];
  events: CalendarEvent[];
  appointments: Appointment[];
  reminders: Reminder[];
  bills: Bill[];
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  notifications: NotificationItem[];
  announcements: Announcement[];
  onNavigate: (section: NavSection) => void;
  onToggleTask: (task: Task) => void;
  onToggleWidgets: (widgets: string[]) => void;
}

const AVAILABLE_WIDGETS = [
  { id: 'tasks', label: "Today's Tasks" },
  { id: 'events', label: 'Upcoming Schedule' },
  { id: 'bills', label: 'Upcoming Bills' },
  { id: 'finance', label: 'Monthly Expense Summary' },
  { id: 'reminders', label: 'Pending Reminders' },
  { id: 'notifications', label: 'Important Notifications' },
];

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  preferences,
  tasks,
  events,
  appointments,
  reminders,
  bills,
  incomes,
  expenses,
  notifications,
  announcements,
  onNavigate,
  onToggleTask,
  onToggleWidgets,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [customizing, setCustomizing] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const currentMonth = now.toISOString().slice(0, 7);
  const finance = summarizeFinances(incomes, expenses, bills, currentMonth);
  const taskStats = getTaskCompletionStats(tasks);
  const activeWidgets = new Set(preferences.dashboard_widgets || AVAILABLE_WIDGETS.map((w) => w.id));

  const toggleWidget = (id: string) => {
    const next = new Set(activeWidgets);
    if (next.has(id)) {
      if (next.size <= 1) return;
      next.delete(id);
    } else {
      next.add(id);
    }
    onToggleWidgets(Array.from(next));
  };

  const pendingTasks = tasks.filter((t) => t.status !== 'completed').slice(0, 5);
  const pendingReminders = reminders.filter((r) => !r.completed).slice(0, 4);
  const upcomingBills = bills.filter((b) => b.status !== 'paid').slice(0, 4);
  const unreadNotifications = notifications.filter((n) => !n.is_read).slice(0, 4);

  const combinedSchedule = [
    ...events.map((e) => ({ id: e.id, title: e.title, time: e.start_time, meta: e.location || e.category, kind: 'Event' })),
    ...appointments
      .filter((a) => a.status === 'scheduled')
      .map((a) => ({ id: a.id, title: a.title, time: a.start_time, meta: a.with_person || a.location, kind: 'Appointment' })),
  ]
    .sort((a, b) => a.time.localeCompare(b.time))
    .slice(0, 5);

  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="space-y-6">
      {announcements.length > 0 && (
        <GlassReveal>
          <div className="eos-glass rounded-2xl border-[#E4B464]/40 px-5 py-3.5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xs text-[#E4B464]">
                {announcements[0].severity === 'maintenance' ? 'Scheduled Notice' : 'Platform Announcement'}
              </p>
              <p className="text-sm font-medium text-[#F6F3EC]">
                {announcements[0].title} — <span className="text-[#9AA5A0] font-normal">{announcements[0].body}</span>
              </p>
            </div>
          </div>
        </GlassReveal>
      )}

      {/* Asymmetric 12-Col Bento Layout: Left Command Stack + Right Modular Bento */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left 4-Column Command Stack (Greeting + Quick Actions + 2x2 KPI Grid) */}
        <div className="space-y-5 lg:col-span-4">
          <GlassReveal>
            <section className="eos-glass-elevated rounded-3xl p-6 space-y-5">
              <div>
                <p className="font-mono text-xs text-[#38D399] tabular-nums">
                  {formattedDate} · {formattedTime}
                </p>
                <p className="font-mono text-[11px] text-[#9AA5A0] mt-0.5">{user.timezone}</p>
                <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F6F3EC]" style={{ textWrap: 'balance' }}>
                  {getGreeting(now.getHours(), user.full_name)}
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9AA5A0]">
                  {taskStats.total === 0
                    ? 'Your private workspace starts completely blank. Add your first task, schedule item, or expense whenever ready.'
                    : `${taskStats.completed} of ${taskStats.total} tasks completed · ${finance.upcomingBillsCount} upcoming bills · ${unreadNotifications.length} unread alerts`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('tasks')}
                  className="eos-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Task
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('finance')}
                  className="eos-glass-subtle inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[#F6F3EC] hover:border-[#38D399]/50 transition-colors whitespace-nowrap"
                >
                  <Wallet className="h-3.5 w-3.5 text-[#38D399]" />
                  Log Expense
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('documents')}
                  className="eos-glass-subtle inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[#F6F3EC] hover:border-[#E4B464]/50 transition-colors whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5 text-[#E4B464]" />
                  Vault Upload
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('ai')}
                  className="eos-glass-subtle inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-[#F6F3EC] hover:border-[#38D399]/50 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#38D399]" />
                  Assistant
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCustomizing((prev) => !prev)}
                aria-expanded={customizing}
                className="w-full eos-glass-subtle inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[#9AA5A0] hover:text-[#F6F3EC] transition-colors"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#E4B464]" />
                {customizing ? 'Done Customizing Widgets' : 'Customize Dashboard Widgets'}
              </button>

              <AnimatePresence>
                {customizing && (
                  <motion.div
                    initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="border-t border-white/10 pt-4 space-y-2"
                  >
                    <p className="text-xs font-medium text-[#9AA5A0]">Toggle visible modules:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {AVAILABLE_WIDGETS.map((w) => {
                        const enabled = activeWidgets.has(w.id);
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => toggleWidget(w.id)}
                            className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                              enabled
                                ? 'border-[#E4B464]/60 bg-[#E4B464]/15 text-[#F6F3EC]'
                                : 'border-white/10 bg-white/5 text-[#9AA5A0]'
                            }`}
                          >
                            {w.label}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </GlassReveal>

          {/* Compact 2x2 KPI Matrix */}
          <div className="grid grid-cols-2 gap-3.5">
            {[
              {
                label: 'Tasks Done',
                value: `${taskStats.percent}%`,
                sub: taskStats.total === 0 ? 'No tasks yet' : `${taskStats.completed}/${taskStats.total} done`,
                accent: 'text-[#E4B464]',
              },
              {
                label: 'Expenses',
                value: formatCurrency(finance.totalExpenses, user.currency),
                sub: `In: ${formatCurrency(finance.totalIncome, user.currency)}`,
                accent: 'text-[#F6F3EC]',
              },
              {
                label: 'Unpaid Bills',
                value: formatCurrency(finance.unpaidBillsTotal, user.currency),
                sub: `${finance.upcomingBillsCount} due`,
                accent: 'text-[#F6F3EC]',
              },
              {
                label: 'Net Balance',
                value: formatCurrency(finance.netBalance, user.currency),
                sub: user.currency,
                accent: finance.netBalance >= 0 ? 'text-[#38D399]' : 'text-rose-400',
              },
            ].map((kpi, idx) => (
              <GlassReveal key={kpi.label} delay={idx * 0.04}>
                <div className="eos-glass eos-glass-interactive rounded-2xl p-4">
                  <p className="text-[11px] text-[#9AA5A0]">{kpi.label}</p>
                  <p className={`mt-1.5 font-mono text-lg font-semibold tabular-nums truncate ${kpi.accent}`}>
                    {kpi.value}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#9AA5A0] truncate tabular-nums">{kpi.sub}</p>
                </div>
              </GlassReveal>
            ))}
          </div>
        </div>

        {/* Right 8-Column Bento Widget Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:col-span-8">
          {activeWidgets.has('tasks') && (
            <GlassReveal delay={0.05}>
              <section className="eos-glass h-full rounded-3xl p-6 flex flex-col justify-between">
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckSquare className="h-4 w-4 text-[#E4B464]" />
                      <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Active Tasks</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('tasks')}
                      className="text-xs font-medium text-[#E4B464] hover:underline"
                    >
                      Open Tasks
                    </button>
                  </div>
                  {pendingTasks.length === 0 ? (
                    <div className="py-7 text-center space-y-3">
                      <p className="text-sm text-[#9AA5A0]">
                        No tasks created yet. Add your first task or recurring goal.
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate('tasks')}
                        className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-[#F6F3EC] hover:border-[#E4B464]"
                      >
                        <Plus className="h-3.5 w-3.5 text-[#E4B464]" />
                        Create First Task
                      </button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-white/10">
                      {pendingTasks.map((task) => (
                        <li key={task.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="flex items-start gap-3 min-w-0">
                            <input
                              type="checkbox"
                              aria-label={`Complete task ${task.title}`}
                              checked={task.status === 'completed'}
                              onChange={() => onToggleTask(task)}
                              className="mt-1 h-4 w-4 rounded border-white/20 bg-black/40 accent-[#E4B464]"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#F6F3EC]">{task.title}</p>
                              <p className="text-xs text-[#9AA5A0]">
                                {task.category} · Priority: {task.priority}
                                {task.due_date ? ` · Due ${task.due_date}` : ''}
                              </p>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </GlassReveal>
          )}

          {activeWidgets.has('events') && (
            <GlassReveal delay={0.08}>
              <section className="eos-glass h-full rounded-3xl p-6 flex flex-col justify-between">
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#38D399]" />
                      <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Upcoming Schedule</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('calendar')}
                      className="text-xs font-medium text-[#38D399] hover:underline"
                    >
                      View Calendar
                    </button>
                  </div>
                  {combinedSchedule.length === 0 ? (
                    <div className="py-7 text-center space-y-3">
                      <p className="text-sm text-[#9AA5A0]">
                        Your schedule is clear. Add meetings, events, or appointments.
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate('calendar')}
                        className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-[#F6F3EC] hover:border-[#38D399]"
                      >
                        <Plus className="h-3.5 w-3.5 text-[#38D399]" />
                        Schedule Event
                      </button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-white/10">
                      {combinedSchedule.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-4 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#F6F3EC]">{item.title}</p>
                            <p className="text-xs text-[#9AA5A0]">
                              {item.kind} · {item.meta || 'Scheduled'}
                            </p>
                          </div>
                          <span className="font-mono text-xs text-[#9AA5A0] whitespace-nowrap tabular-nums">
                            {item.time.replace('T', ' ').slice(0, 16)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            </GlassReveal>
          )}

          {activeWidgets.has('bills') && (
            <GlassReveal delay={0.1}>
              <section className="eos-glass h-full rounded-3xl p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-[#E4B464]" />
                    <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Upcoming Bills</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('finance')}
                    className="text-xs font-medium text-[#E4B464] hover:underline"
                  >
                    Manage Bills
                  </button>
                </div>
                {upcomingBills.length === 0 ? (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-sm text-[#9AA5A0]">No upcoming bills tracked.</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('finance')}
                      className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium text-[#F6F3EC]"
                    >
                      Add Bill
                    </button>
                  </div>
                ) : (
                  <ul className="divide-y divide-white/10">
                    {upcomingBills.map((bill) => (
                      <li key={bill.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#F6F3EC]">{bill.name}</p>
                          <p className="text-xs text-[#9AA5A0]">Due {bill.due_date} · {bill.category}</p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-[#F6F3EC] tabular-nums">
                          {formatCurrency(bill.amount, user.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </GlassReveal>
          )}

          {activeWidgets.has('finance') && (
            <GlassReveal delay={0.13}>
              <section className="eos-glass h-full rounded-3xl p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-[#38D399]" />
                    <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Spending Breakdown</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('finance')}
                    className="text-xs font-medium text-[#38D399] hover:underline"
                  >
                    Full Report
                  </button>
                </div>
                {finance.categoryTotals.length === 0 ? (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-sm text-[#9AA5A0]">No expenses recorded this month.</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('finance')}
                      className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium text-[#F6F3EC]"
                    >
                      Record Expense
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {finance.categoryTotals.slice(0, 4).map((cat) => (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#F6F3EC]">{cat.category}</span>
                          <span className="font-mono text-[#9AA5A0] tabular-nums">
                            {formatCurrency(cat.amount, user.currency)} ({cat.share}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#E4B464] to-[#38D399]"
                            style={{ width: `${Math.min(100, cat.share)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </GlassReveal>
          )}

          {(activeWidgets.has('reminders') || activeWidgets.has('notifications')) && (
            <GlassReveal delay={0.16} className="md:col-span-2">
              <section className="eos-glass h-full rounded-3xl p-6">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-[#E4B464]" />
                    <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Reminders &amp; Alerts</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('reminders')}
                    className="text-xs font-medium text-[#E4B464] hover:underline"
                  >
                    Open Center
                  </button>
                </div>
                {pendingReminders.length === 0 && unreadNotifications.length === 0 ? (
                  <div className="py-5 flex flex-col items-center justify-center gap-3 text-center">
                    <p className="text-sm text-[#9AA5A0]">No reminders or alerts yet.</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('reminders')}
                      className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-medium text-[#F6F3EC]"
                    >
                      Set Reminder
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {pendingReminders.slice(0, 2).map((rem) => (
                      <div key={rem.id} className="eos-glass-subtle rounded-xl px-3.5 py-2.5">
                        <p className="text-xs font-medium text-[#F6F3EC]">{rem.title}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#9AA5A0] tabular-nums">
                          Reminder · {rem.remind_at.replace('T', ' ').slice(0, 16)}
                        </p>
                      </div>
                    ))}
                    {unreadNotifications.slice(0, 2).map((notif) => (
                      <div key={notif.id} className="eos-glass-subtle rounded-xl px-3.5 py-2.5">
                        <p className="text-xs font-medium text-[#38D399]">{notif.title}</p>
                        <p className="mt-0.5 text-[11px] text-[#9AA5A0] line-clamp-2">{notif.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </GlassReveal>
          )}
        </div>
      </div>
    </div>
  );
};
