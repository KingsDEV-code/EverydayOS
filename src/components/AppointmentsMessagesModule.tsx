import React, { useEffect, useState } from 'react';
import { CalendarClock, MapPin, MessageSquare, Plus, Send, Trash2, User } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { GlassReveal } from './GlassMotion';
import type { Appointment, Conversation, SupportMessage } from '../types/everyday';

interface AppointmentsModuleProps {
  appointments: Appointment[];
  onCreateAppointment: (payload: {
    title: string;
    with_person: string;
    location: string;
    description: string;
    start_time: string;
    duration_minutes: number;
  }) => Promise<void>;
  onUpdateAppointment: (id: string, patch: Partial<Appointment>) => Promise<void>;
  onDeleteAppointment: (id: string) => Promise<void>;
}

export const AppointmentsModule: React.FC<AppointmentsModuleProps> = ({
  appointments,
  onCreateAppointment,
  onUpdateAppointment,
  onDeleteAppointment,
}) => {
  const [title, setTitle] = useState('');
  const [withPerson, setWithPerson] = useState('');
  const [location, setLocation] = useState('');
  const [startTime, setStartTime] = useState(() => `${new Date().toISOString().slice(0, 10)}T10:00`);
  const [duration, setDuration] = useState(30);
  const [description, setDescription] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreateAppointment({
      title: title.trim(),
      with_person: withPerson.trim(),
      location: location.trim(),
      description: description.trim(),
      start_time: startTime,
      duration_minutes: duration,
    });
    setTitle('');
    setWithPerson('');
    setLocation('');
    setDescription('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Appointments &amp; Bookings</h1>
        <p className="text-sm text-[#9AA5A0]">Track consultations, clinic visits, and scheduled bookings with durations and locations.</p>
      </div>

      <GlassReveal>
        <form onSubmit={handleSubmit} className="eos-glass-elevated rounded-3xl p-6 space-y-3">
          <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Book Appointment</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <input
              type="text"
              required
              aria-label="Appointment title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Appointment title"
              className="eos-input md:col-span-4 rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="text"
              aria-label="Appointment contact person"
              value={withPerson}
              onChange={(e) => setWithPerson(e.target.value)}
              placeholder="With (doctor, advisor, client)"
              className="eos-input md:col-span-3 rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="datetime-local"
              required
              aria-label="Appointment date and time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="eos-input md:col-span-3 rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={5}
              step={5}
              aria-label="Duration minutes"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="eos-input md:col-span-2 rounded-xl px-3 py-2 text-sm font-mono"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <input
              type="text"
              aria-label="Appointment location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location / address"
              className="eos-input md:col-span-5 rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              aria-label="Appointment notes"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Preparation notes or agenda"
              className="eos-input md:col-span-5 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="eos-btn-primary md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Schedule
            </button>
          </div>
        </form>
      </GlassReveal>

      <div className="space-y-3">
        {appointments.length === 0 ? (
          <div className="eos-glass rounded-3xl p-12 text-center space-y-2">
            <p className="font-display text-base font-semibold text-[#F6F3EC]">No appointments scheduled yet</p>
            <p className="text-xs text-[#9AA5A0]">
              Book personal consultations, clinic visits, or client meetings above.
            </p>
          </div>
        ) : (
          appointments.map((appt, idx) => (
            <GlassReveal key={appt.id} delay={Math.min(idx * 0.04, 0.2)}>
              <div className="eos-glass eos-glass-interactive rounded-2xl p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[#38D399]" />
                    <h3 className="font-display text-base font-semibold text-[#F6F3EC]">{appt.title}</h3>
                  </div>
                  <p className="text-xs text-[#9AA5A0] tabular-nums">
                    {appt.start_time.replace('T', ' ').slice(0, 16)} · {appt.duration_minutes} mins · Status: {appt.status}
                  </p>
                  <p className="text-xs text-[#9AA5A0] flex flex-wrap items-center gap-3">
                    {appt.with_person && (
                      <span className="inline-flex items-center gap-1"><User className="h-3 w-3" /> {appt.with_person}</span>
                    )}
                    {appt.location && (
                      <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {appt.location}</span>
                    )}
                  </p>
                  {appt.description && <p className="text-xs text-[#F6F3EC]/80">{appt.description}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status for appointment ${appt.title}`}
                    value={appt.status}
                    onChange={(e) => onUpdateAppointment(appt.id, { status: e.target.value as Appointment['status'] })}
                    className="eos-input rounded-xl px-3 py-1.5 text-xs"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <button
                    type="button"
                    aria-label={`Delete appointment ${appt.title}`}
                    onClick={() => onDeleteAppointment(appt.id)}
                    className="eos-glass-subtle rounded-xl p-2 text-[#9AA5A0] hover:border-rose-500/50 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </GlassReveal>
          ))
        )}
      </div>
    </div>
  );
};

interface MessagesModuleProps {
  conversations: Conversation[];
  onRefresh: () => Promise<void>;
}

export const MessagesModule: React.FC<MessagesModuleProps> = ({ conversations, onRefresh }) => {
  const [selectedId, setSelectedId] = useState<string | null>(conversations[0]?.id || null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [subject, setSubject] = useState('');
  const [initialBody, setInitialBody] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [attachmentName, setAttachmentName] = useState('');

  useEffect(() => {
    if (!selectedId && conversations[0]) {
      setSelectedId(conversations[0].id);
    }
  }, [conversations, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    apiFetch<{ messages: SupportMessage[] }>(`/api/conversations/${selectedId}/messages`)
      .then((res) => setMessages(res.messages))
      .catch(() => setMessages([]));
  }, [selectedId]);

  const handleStartTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !initialBody.trim()) return;
    const res = await apiFetch<{ conversation: Conversation }>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ subject: subject.trim(), body: initialBody.trim() }),
    });
    setSubject('');
    setInitialBody('');
    await onRefresh();
    setSelectedId(res.conversation.id);
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyBody.trim()) return;
    const res = await apiFetch<{ message: SupportMessage }>(`/api/conversations/${selectedId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body: replyBody.trim(), attachment_name: attachmentName.trim() || null }),
    });
    setMessages((prev) => [...prev, res.message]);
    setReplyBody('');
    setAttachmentName('');
  };

  const activeConv = conversations.find((c) => c.id === selectedId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Private Support Messaging</h1>
        <p className="text-sm text-[#9AA5A0]">Direct, confidential conversation history with the platform administrator.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={handleStartTicket} className="eos-glass-elevated rounded-3xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">New Support Request</h2>
            <input
              type="text"
              required
              aria-label="Support subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="eos-input w-full rounded-xl px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              required
              aria-label="Support message"
              value={initialBody}
              onChange={(e) => setInitialBody(e.target.value)}
              placeholder="Describe how the platform owner can help..."
              className="eos-input w-full rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="eos-btn-primary w-full rounded-xl py-2.5 text-xs font-semibold"
            >
              Send Support Request
            </button>
          </form>

          <div className="eos-glass rounded-3xl p-5 space-y-2.5">
            <h3 className="text-xs font-semibold text-[#9AA5A0]">Your Conversations</h3>
            {conversations.length === 0 ? (
              <p className="py-4 text-xs text-[#9AA5A0]">No support threads yet.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition-colors ${
                    selectedId === c.id
                      ? 'border-[#E4B464]/60 bg-[#E4B464]/15'
                      : 'eos-glass-subtle hover:border-[#E4B464]/40'
                  }`}
                >
                  <p className="text-sm font-medium text-[#F6F3EC] truncate">{c.subject}</p>
                  <p className="mt-0.5 text-xs text-[#9AA5A0] tabular-nums">
                    Status: {c.status.replace('_', ' ')} · {c.updated_at.slice(0, 10)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="eos-glass lg:col-span-7 rounded-3xl p-6 flex flex-col justify-between min-h-[420px]">
          {!activeConv ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-sm text-[#9AA5A0] space-y-2">
              <MessageSquare className="h-6 w-6 text-[#E4B464]" />
              <p>Select a conversation or open a new support request.</p>
            </div>
          ) : (
            <>
              <div className="border-b border-white/10 pb-3 mb-4">
                <h2 className="font-display text-base font-semibold text-[#F6F3EC]">{activeConv.subject}</h2>
                <p className="text-xs text-[#9AA5A0]">Status: {activeConv.status.replace('_', ' ')}</p>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto max-h-[300px] pr-1">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-2xl p-3.5 max-w-lg ${
                      m.sender_role === 'user'
                        ? 'ml-auto bg-[#E4B464]/22 border border-[#E4B464]/45'
                        : 'mr-auto eos-glass-subtle border-[#38D399]/35'
                    }`}
                  >
                    <p className="text-[11px] font-medium text-[#9AA5A0] tabular-nums">
                      {m.sender_role === 'super_admin' ? 'Platform Administrator' : m.sender_name || 'You'} · {m.created_at.slice(0, 16).replace('T', ' ')}
                    </p>
                    <p className="mt-1 text-sm text-[#F6F3EC]">{m.body}</p>
                    {m.attachment_name && (
                      <p className="mt-1 text-xs font-mono text-[#38D399]">Attachment: {m.attachment_name}</p>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleReply} className="mt-4 border-t border-white/10 pt-4 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    aria-label="Reply message"
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write a reply..."
                    className="eos-input flex-1 rounded-xl px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="eos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </div>
                <input
                  type="text"
                  aria-label="Optional attachment reference"
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                  placeholder="Optional reference filename (e.g., invoice_dec.pdf)"
                  className="eos-input w-full rounded-xl px-3 py-1.5 text-xs"
                />
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
