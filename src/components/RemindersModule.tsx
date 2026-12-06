import React, { useState } from 'react';
import { Bell, Check, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import { GlassReveal } from './GlassMotion';
import type { NotificationItem, Reminder, UserPreferences } from '../types/everyday';

interface RemindersModuleProps {
  mode: 'reminders' | 'notifications';
  reminders: Reminder[];
  notifications: NotificationItem[];
  preferences: UserPreferences;
  onCreateReminder: (payload: {
    title: string;
    notes: string;
    remind_at: string;
    type: Reminder['type'];
    recurrence: Reminder['recurrence'];
  }) => Promise<void>;
  onToggleReminder: (id: string, completed: boolean) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onMarkNotificationRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
}

export const RemindersModule: React.FC<RemindersModuleProps> = ({
  mode,
  reminders,
  notifications,
  preferences,
  onCreateReminder,
  onToggleReminder,
  onDeleteReminder,
  onMarkNotificationRead,
  onMarkAllRead,
  onUpdatePreferences,
}) => {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [remindAt, setRemindAt] = useState(() => `${new Date().toISOString().slice(0, 10)}T09:00`);
  const [type, setType] = useState<Reminder['type']>('custom');
  const [recurrence, setRecurrence] = useState<Reminder['recurrence']>('none');
  const [notifCategory, setNotifCategory] = useState<string>('all');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreateReminder({
        title: title.trim(),
        notes: notes.trim(),
        remind_at: remindAt,
        type,
        recurrence,
      });
      setTitle('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const filteredNotifications = notifications.filter(
    (n) => notifCategory === 'all' || n.category === notifCategory
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">
            {mode === 'reminders' ? 'Reminders & Alerts' : 'Notification Center'}
          </h1>
          <p className="text-sm text-[#9AA5A0]">
            Manage task, appointment, bill, and custom reminders alongside centralized alerts.
          </p>
        </div>
        {notifications.some((n) => !n.is_read) && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-[#F6F3EC] hover:border-[#38D399]"
          >
            <Check className="h-3.5 w-3.5 text-[#38D399]" />
            Mark All Read
          </button>
        )}
      </div>

      {/* Create Reminder Form */}
      <GlassReveal>
        <form onSubmit={handleSubmit} className="eos-glass-elevated rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Create Reminder</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="rem-title" className="block text-xs text-[#9AA5A0] mb-1">Reminder title</label>
              <input
                id="rem-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Renew vehicle registration"
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="rem-when" className="block text-xs text-[#9AA5A0] mb-1">Date &amp; time</label>
              <input
                id="rem-when"
                type="datetime-local"
                required
                value={remindAt}
                onChange={(e) => setRemindAt(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="rem-type" className="block text-xs text-[#9AA5A0] mb-1">Category</label>
              <select
                id="rem-type"
                value={type}
                onChange={(e) => setType(e.target.value as Reminder['type'])}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="custom">Custom</option>
                <option value="task">Task</option>
                <option value="appointment">Appointment</option>
                <option value="bill">Bill Payment</option>
                <option value="important_date">Important Date</option>
              </select>
            </div>
            <div className="md:col-span-3 flex items-end gap-2">
              <select
                aria-label="Reminder recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as Reminder['recurrence'])}
                className="eos-input flex-1 rounded-xl px-2.5 py-2 text-sm"
              >
                <option value="none">Once</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
              <button
                type="submit"
                disabled={saving}
                className="eos-btn-primary inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Save
              </button>
            </div>
          </div>
          <input
            type="text"
            aria-label="Reminder notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional reminder notes"
            className="eos-input w-full rounded-xl px-3 py-2 text-xs"
          />
        </form>
      </GlassReveal>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <GlassReveal delay={0.04} className="lg:col-span-6">
          <section className="eos-glass rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#F6F3EC]">
              Scheduled Reminders ({reminders.length})
            </h2>
            {reminders.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#9AA5A0]">
                No reminders scheduled yet. Create one above to stay ahead of tasks, bills, or important dates.
              </p>
            ) : (
              <ul className="divide-y divide-white/10">
                {reminders.map((rem) => (
                  <li key={rem.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        aria-label={`Toggle reminder ${rem.title}`}
                        onClick={() => onToggleReminder(rem.id, !rem.completed)}
                        className="mt-0.5 text-[#E4B464]"
                      >
                        {rem.completed ? (
                          <CheckCircle2 className="h-5 w-5 text-[#38D399]" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>
                      <div>
                        <p className={`text-sm font-medium ${rem.completed ? 'line-through text-[#9AA5A0]' : 'text-[#F6F3EC]'}`}>
                          {rem.title}
                        </p>
                        <p className="text-xs text-[#9AA5A0] tabular-nums">
                          {rem.type.replace('_', ' ')} · {rem.remind_at.replace('T', ' ').slice(0, 16)}
                          {rem.recurrence !== 'none' ? ` · ${rem.recurrence}` : ''}
                        </p>
                        {rem.notes && <p className="mt-1 text-xs text-[#9AA5A0]">{rem.notes}</p>}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete reminder ${rem.title}`}
                      onClick={() => onDeleteReminder(rem.id)}
                      className="eos-glass-subtle rounded-lg p-1.5 text-[#9AA5A0] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </GlassReveal>

        <GlassReveal delay={0.08} className="lg:col-span-6">
          <section className="eos-glass rounded-3xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#38D399]" />
                <h2 className="font-display text-base font-semibold text-[#F6F3EC]">In-App Notifications</h2>
              </div>
              <select
                aria-label="Filter notifications by category"
                value={notifCategory}
                onChange={(e) => setNotifCategory(e.target.value)}
                className="eos-input rounded-lg px-2.5 py-1 text-xs"
              >
                <option value="all">All Alerts</option>
                <option value="bill">Bills</option>
                <option value="task">Tasks</option>
                <option value="appointment">Appointments</option>
                <option value="document">Documents</option>
                <option value="support">Support</option>
                <option value="system">System</option>
              </select>
            </div>

            {filteredNotifications.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#9AA5A0]">
                No notifications yet. Activity alerts and support replies will appear here.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {filteredNotifications.map((n) => (
                  <li
                    key={n.id}
                    className={`eos-glass-subtle rounded-xl p-3.5 flex items-start justify-between gap-3 ${
                      n.is_read ? 'opacity-75' : 'border-[#E4B464]/50'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-[#F6F3EC]">{n.title}</p>
                      <p className="mt-1 text-xs text-[#9AA5A0]">{n.body}</p>
                      <p className="mt-1 font-mono text-[11px] text-[#9AA5A0] tabular-nums">
                        {n.category} · {n.created_at.slice(0, 10)}
                      </p>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => onMarkNotificationRead(n.id)}
                        className="eos-glass-subtle rounded-lg px-2.5 py-1 text-xs text-[#38D399] hover:border-[#38D399] whitespace-nowrap"
                      >
                        Mark read
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-white/10 pt-4 space-y-2.5">
              <h3 className="text-xs font-semibold text-[#F6F3EC]">Notification Preferences</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs text-[#9AA5A0]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.task_reminders}
                    onChange={(e) => onUpdatePreferences({ task_reminders: e.target.checked })}
                    className="accent-[#E4B464]"
                  />
                  Task reminders
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.bill_reminders}
                    onChange={(e) => onUpdatePreferences({ bill_reminders: e.target.checked })}
                    className="accent-[#E4B464]"
                  />
                  Bill payment reminders
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.appointment_reminders}
                    onChange={(e) => onUpdatePreferences({ appointment_reminders: e.target.checked })}
                    className="accent-[#E4B464]"
                  />
                  Appointment reminders
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.email_notifications}
                    onChange={(e) => onUpdatePreferences({ email_notifications: e.target.checked })}
                    className="accent-[#E4B464]"
                  />
                  Email digest alerts
                </label>
              </div>
            </div>
          </section>
        </GlassReveal>
      </div>
    </div>
  );
};
