import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, MapPin, Plus, Trash2 } from 'lucide-react';
import { GlassReveal } from './GlassMotion';
import type { Appointment, CalendarEvent } from '../types/everyday';

interface CalendarModuleProps {
  events: CalendarEvent[];
  appointments: Appointment[];
  timezone: string;
  onCreateEvent: (payload: {
    title: string;
    description: string;
    start_time: string;
    end_time: string;
    location: string;
    category: string;
    recurrence: CalendarEvent['recurrence'];
    reminder_minutes: number;
    timezone: string;
  }) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
}

export const CalendarModule: React.FC<CalendarModuleProps> = ({
  events,
  appointments,
  timezone,
  onCreateEvent,
  onDeleteEvent,
}) => {
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());

  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Personal');
  const [recurrence, setRecurrence] = useState<CalendarEvent['recurrence']>('none');
  const [reminderMinutes, setReminderMinutes] = useState(30);
  const [saving, setSaving] = useState(false);

  const monthStart = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
  const daysInMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth() + 1, 0).getDate();
  const startDayOfWeek = monthStart.getDay();

  const monthCells = useMemo(() => {
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startDayOfWeek; i++) cells.push({ iso: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${cursorDate.getFullYear()}-${String(cursorDate.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [cursorDate, daysInMonth, startDayOfWeek]);

  const weekDays = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(start.getDate() - start.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, [cursorDate]);

  const selectedDayIso = cursorDate.toISOString().slice(0, 10);

  const itemsForDay = (iso: string) => {
    const evs = events
      .filter((e) => e.start_time.startsWith(iso))
      .map((e) => ({ id: e.id, title: e.title, time: e.start_time.slice(11, 16), kind: 'event' as const, raw: e }));
    const appts = appointments
      .filter((a) => a.status !== 'cancelled' && a.start_time.startsWith(iso))
      .map((a) => ({ id: a.id, title: a.title, time: a.start_time.slice(11, 16), kind: 'appointment' as const, raw: a }));
    return [...evs, ...appts].sort((a, b) => a.time.localeCompare(b.time));
  };

  const shiftCursor = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (view === 'month') next.setMonth(next.getMonth() + dir);
    if (view === 'week') next.setDate(next.getDate() + dir * 7);
    if (view === 'day') next.setDate(next.getDate() + dir);
    setCursorDate(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreateEvent({
        title: title.trim(),
        description: description.trim(),
        start_time: `${startDate}T${startTime}:00`,
        end_time: `${startDate}T${endTime}:00`,
        location: location.trim(),
        category,
        recurrence,
        reminder_minutes: reminderMinutes,
        timezone,
      });
      setTitle('');
      setLocation('');
      setDescription('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Smart Calendar &amp; Scheduling</h1>
          <p className="text-sm text-[#9AA5A0]">Timezone: {timezone}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="eos-glass-subtle flex items-center gap-1 rounded-xl p-1">
            {(['day', 'week', 'month'] as const).map((mode) => {
              const active = view === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setView(mode)}
                  className={`relative rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    active ? 'text-[#090C0A] font-semibold' : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="calendar-view-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-lg bg-[#E4B464]"
                    />
                  )}
                  <span className="relative z-10">{mode}</span>
                </button>
              );
            })}
          </div>

          <div className="eos-glass-subtle flex items-center gap-2 rounded-xl px-2 py-1">
            <button
              type="button"
              aria-label="Previous period"
              onClick={() => shiftCursor(-1)}
              className="p-1 text-[#9AA5A0] hover:text-[#F6F3EC]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono text-xs text-[#F6F3EC] px-2 tabular-nums">
              {view === 'month'
                ? cursorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
                : selectedDayIso}
            </span>
            <button
              type="button"
              aria-label="Next period"
              onClick={() => shiftCursor(1)}
              className="p-1 text-[#9AA5A0] hover:text-[#F6F3EC]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Add Event Form */}
      <GlassReveal>
        <form onSubmit={handleSubmit} className="eos-glass-elevated rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Schedule Event or Meeting</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="evt-title" className="block text-xs text-[#9AA5A0] mb-1">Event title</label>
              <input
                id="evt-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Project sync or Dentist"
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="evt-date" className="block text-xs text-[#9AA5A0] mb-1">Date</label>
              <input
                id="evt-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="evt-start" className="block text-xs text-[#9AA5A0] mb-1">Start</label>
              <input
                id="evt-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="evt-end" className="block text-xs text-[#9AA5A0] mb-1">End</label>
              <input
                id="evt-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="evt-cat" className="block text-xs text-[#9AA5A0] mb-1">Category</label>
              <select
                id="evt-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="Personal">Personal</option>
                <option value="Work">Work</option>
                <option value="Health">Health</option>
                <option value="Family">Family</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <input
                type="text"
                aria-label="Event location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location or video link"
                className="eos-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-4">
              <input
                type="text"
                aria-label="Event description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Event description"
                className="eos-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <select
                aria-label="Event recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as CalendarEvent['recurrence'])}
                className="eos-input w-full rounded-xl px-2 py-2 text-xs"
              >
                <option value="none">No Repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div className="md:col-span-2 flex gap-2">
              <select
                aria-label="Reminder lead time"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(Number(e.target.value))}
                className="eos-input flex-1 rounded-xl px-2 py-2 text-xs"
              >
                <option value={15}>15m alert</option>
                <option value={30}>30m alert</option>
                <option value={60}>1h alert</option>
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
        </form>
      </GlassReveal>

      {/* Month Grid */}
      {view === 'month' && (
        <GlassReveal delay={0.04}>
          <div className="eos-glass rounded-3xl overflow-hidden">
            <div className="grid grid-cols-7 border-b border-white/10 bg-white/5 text-center text-xs font-medium text-[#9AA5A0]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-2.5">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {monthCells.map((cell, idx) => {
                if (!cell.iso) {
                  return <div key={`empty_${idx}`} className="min-h-[104px] border-b border-r border-white/5 bg-black/20" />;
                }
                const items = itemsForDay(cell.iso);
                const isToday = cell.iso === new Date().toISOString().slice(0, 10);
                return (
                  <div
                    key={cell.iso}
                    className={`min-h-[104px] border-b border-r border-white/10 p-2 space-y-1 transition-colors hover:bg-white/[0.03] ${
                      isToday ? 'bg-[#E4B464]/12' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setCursorDate(new Date(`${cell.iso}T12:00:00`));
                        setStartDate(cell.iso!);
                      }}
                      className={`font-mono text-xs tabular-nums ${
                        isToday ? 'font-bold text-[#38D399]' : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
                      }`}
                    >
                      {cell.day}
                    </button>
                    <div className="space-y-1">
                      {items.slice(0, 3).map((item) => (
                        <div
                          key={item.id}
                          className={`truncate rounded px-1.5 py-0.5 text-[11px] ${
                            item.kind === 'event'
                              ? 'bg-[#E4B464]/25 text-[#F6F3EC]'
                              : 'bg-[#38D399]/20 text-[#38D399]'
                          }`}
                        >
                          {item.time} {item.title}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </GlassReveal>
      )}

      {/* Week View */}
      {view === 'week' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {weekDays.map((iso) => {
            const items = itemsForDay(iso);
            return (
              <div key={iso} className="eos-glass rounded-2xl p-3 space-y-2 min-h-[180px]">
                <p className="font-mono text-xs font-semibold text-[#38D399] tabular-nums">{iso}</p>
                {items.length === 0 ? (
                  <p className="text-xs text-[#9AA5A0]">No events</p>
                ) : (
                  items.map((item) => (
                    <div key={item.id} className="eos-glass-subtle rounded-lg p-2">
                      <p className="font-mono text-[11px] text-[#9AA5A0]">{item.time}</p>
                      <p className="text-xs font-medium text-[#F6F3EC]">{item.title}</p>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Day View */}
      {view === 'day' && (
        <div className="eos-glass rounded-3xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold text-[#F6F3EC]">
            Agenda for {selectedDayIso}
          </h3>
          {itemsForDay(selectedDayIso).length === 0 ? (
            <p className="text-sm text-[#9AA5A0]">No events or appointments scheduled for this date.</p>
          ) : (
            <div className="space-y-3">
              {itemsForDay(selectedDayIso).map((item) => (
                <div key={item.id} className="eos-glass-subtle flex items-center justify-between rounded-xl p-4">
                  <div>
                    <p className="font-mono text-xs text-[#38D399] tabular-nums">{item.time} · {item.kind}</p>
                    <p className="text-sm font-semibold text-[#F6F3EC]">{item.title}</p>
                  </div>
                  {item.kind === 'event' && (
                    <button
                      type="button"
                      aria-label={`Delete event ${item.title}`}
                      onClick={() => onDeleteEvent(item.id)}
                      className="rounded-lg border border-white/10 p-2 text-[#9AA5A0] hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* All Scheduled Events List */}
      <GlassReveal delay={0.08}>
        <section className="eos-glass rounded-3xl p-6 space-y-3">
          <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Upcoming Events Directory</h2>
          {events.length === 0 ? (
            <p className="text-sm text-[#9AA5A0]">No events created yet. Schedule your first personal or work event above.</p>
          ) : (
            <div className="divide-y divide-white/10">
              {events.map((evt) => (
                <div key={evt.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#F6F3EC]">{evt.title}</p>
                    <p className="text-xs text-[#9AA5A0] tabular-nums">
                      {evt.start_time.replace('T', ' ').slice(0, 16)} · {evt.category}
                      {evt.recurrence !== 'none' ? ` · Repeats ${evt.recurrence}` : ''}
                      {evt.location && (
                        <span className="inline-flex items-center gap-1 ml-2">
                          <MapPin className="h-3 w-3 inline" /> {evt.location}
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete event ${evt.title}`}
                    onClick={() => onDeleteEvent(evt.id)}
                    className="eos-glass-subtle self-start rounded-lg px-3 py-1.5 text-xs text-[#9AA5A0] hover:border-rose-500/50 hover:text-rose-400"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </GlassReveal>
    </div>
  );
};
