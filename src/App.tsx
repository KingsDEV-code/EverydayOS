import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bell,
  BellRing,
  Calendar,
  CalendarClock,
  CheckSquare,
  FileLock2,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  NotebookPen,
  Settings,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch, setInMemoryToken } from './lib/api';
import { resolveAvatarUrl } from './lib/assets';
import { AmbientGlassCanvas, GlassViewTransition, ScrollProgressBar } from './components/GlassMotion';
import { IntroSplash } from './components/IntroSplash';
import { AuthPortal } from './components/AuthPortal';
import { HomeDashboard } from './components/HomeDashboard';
import { TasksModule } from './components/TasksModule';
import { CalendarModule } from './components/CalendarModule';
import { RemindersModule } from './components/RemindersModule';
import { FinanceModule } from './components/FinanceModule';
import { DocumentsModule } from './components/DocumentsModule';
import { NotesModule } from './components/NotesModule';
import { AiAssistantModule } from './components/AiAssistantModule';
import { AppointmentsModule, MessagesModule } from './components/AppointmentsMessagesModule';
import { SettingsModule } from './components/SettingsModule';
import { AdminPortal } from './components/AdminPortal';
import type {
  Announcement,
  Appointment,
  Bill,
  Budget,
  CalendarEvent,
  Conversation,
  CurrencyCode,
  ExpenseRecord,
  IncomeRecord,
  NavSection,
  NoteItem,
  NotificationItem,
  Profile,
  Reminder,
  SavingsGoal,
  ShoppingList,
  SubscriptionPlan,
  Task,
  UserPreferences,
  VaultDocument,
} from './types/everyday';

const DEFAULT_PREFS: UserPreferences = {
  user_id: '',
  email_notifications: true,
  push_notifications: true,
  task_reminders: true,
  bill_reminders: true,
  appointment_reminders: true,
  weekly_digest: false,
  dashboard_widgets: ['tasks', 'events', 'bills', 'finance', 'reminders', 'notifications'],
  compact_mode: false,
};

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'reminders', label: 'Reminders', icon: BellRing },
  { id: 'finance', label: 'Finance', icon: Wallet },
  { id: 'documents', label: 'Vault', icon: FileLock2 },
  { id: 'notes', label: 'Notes', icon: NotebookPen },
  { id: 'ai', label: 'Assistant', icon: Sparkles },
  { id: 'appointments', label: 'Visits', icon: CalendarClock },
  { id: 'messages', label: 'Support', icon: MessageSquare },
  { id: 'notifications', label: 'Alerts', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const [booting, setBooting] = useState(true);
  const [allowRegistrations, setAllowRegistrations] = useState(true);
  const [user, setUser] = useState<Profile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFS);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [adminPortalOpen, setAdminPortalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Workspace data (empty until user creates records)
  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [shoppingLists, setShoppingLists] = useState<ShoppingList[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);

  const shouldReduceMotion = useReducedMotion();

  const loadWorkspace = useCallback(async () => {
    const data = await apiFetch<{
      tasks: Task[];
      events: CalendarEvent[];
      appointments: Appointment[];
      reminders: Reminder[];
      notifications: NotificationItem[];
      incomes: IncomeRecord[];
      expenses: ExpenseRecord[];
      budgets: Budget[];
      bills: Bill[];
      savingsGoals: SavingsGoal[];
      documents: VaultDocument[];
      notes: NoteItem[];
      shoppingLists: ShoppingList[];
      conversations: Conversation[];
      plans: SubscriptionPlan[];
    }>('/api/workspace/bootstrap');

    setTasks(data.tasks);
    setEvents(data.events);
    setAppointments(data.appointments);
    setReminders(data.reminders);
    setNotifications(data.notifications);
    setIncomes(data.incomes);
    setExpenses(data.expenses);
    setBudgets(data.budgets);
    setBills(data.bills);
    setSavingsGoals(data.savingsGoals);
    setDocuments(data.documents);
    setNotes(data.notes);
    setShoppingLists(data.shoppingLists);
    setConversations(data.conversations);
    setPlans(data.plans);
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const health = await apiFetch<{ allowRegistrations: boolean }>('/api/health');
        setAllowRegistrations(health.allowRegistrations);

        const session = await apiFetch<{
          authenticated: boolean;
          user: Profile | null;
          preferences?: UserPreferences;
          announcements?: Announcement[];
        }>('/api/auth/session');

        if (session.authenticated && session.user) {
          setUser(session.user);
          if (session.preferences) setPreferences(session.preferences);
          if (session.announcements) setAnnouncements(session.announcements);
          if (session.user.role === 'super_admin' && window.location.pathname.endsWith('/admin')) {
            setAdminPortalOpen(true);
          }
          await loadWorkspace();
        }
      } catch (err) {
        console.warn('EverydayOS boot recovery:', err);
      } finally {
        setBooting(false);
      }
    };
    init();
  }, [loadWorkspace]);

  const handleAuthenticated = async (
    authedUser: Profile,
    prefs?: UserPreferences,
    viaAdminLogin = false
  ) => {
    setUser(authedUser);
    if (prefs) setPreferences(prefs);
    if (authedUser.role === 'super_admin' && (viaAdminLogin || window.location.pathname.endsWith('/admin'))) {
      setAdminPortalOpen(true);
    }
    await loadWorkspace();
    const me = await apiFetch<{ announcements: Announcement[]; preferences: UserPreferences }>('/api/auth/me');
    setAnnouncements(me.announcements);
    setPreferences(me.preferences);
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setInMemoryToken(null);
    setUser(null);
    setAdminPortalOpen(false);
  };

  const renderMainContent = () => {
    if (booting) {
      return (
        <div className="relative min-h-screen bg-[#070908] flex items-center justify-center p-6">
          <AmbientGlassCanvas parallax={false} />
          <div className="relative z-10 w-full max-w-md space-y-4">
            <div className="h-6 w-36 rounded-lg bg-white/10 animate-pulse" />
            <div className="eos-glass h-32 rounded-3xl animate-pulse" />
            <div className="eos-glass h-10 rounded-xl animate-pulse" />
          </div>
        </div>
      );
    }

    if (!user) {
      return (
        <AuthPortal
          allowRegistrations={allowRegistrations}
          onAuthenticated={handleAuthenticated}
        />
      );
    }

    if (adminPortalOpen && user.role === 'super_admin') {
      return (
        <AdminPortal
          currentUser={user}
          onExitToWorkspace={() => setAdminPortalOpen(false)}
          onLogout={handleLogout}
        />
      );
    }

    const unreadCount = notifications.filter((n) => !n.is_read).length;

    return (
      <div className="relative min-h-screen bg-[#070908] text-[#F6F3EC] flex flex-col">
        <AmbientGlassCanvas parallax={false} />

        {/* Mobile Glass Slide Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/70 backdrop-blur-sm"
                onClick={() => setMobileMenuOpen(false)}
              />
              <motion.div
                initial={shouldReduceMotion ? false : { x: -260 }}
                animate={{ x: 0 }}
                exit={{ x: -260 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="relative z-10 w-64 bg-[#0D1210]/95 backdrop-blur-2xl border-r border-white/10 p-4 flex flex-col justify-between overflow-y-auto"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-bold text-[#F6F3EC]">
                      Everyday<span className="text-[#E4B464]">OS</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Close navigation menu"
                      onClick={() => setMobileMenuOpen(false)}
                      className="p-1.5 text-[#9AA5A0]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <nav aria-label="Mobile drawer navigation" className="space-y-1">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveSection(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium ${
                            activeSection === item.id
                              ? 'bg-[#E4B464] text-[#090C0A] font-semibold'
                              : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </button>
                      );
                    })}
                  </nav>
                </div>

                <div className="space-y-2 border-t border-white/10 pt-3">
                  {user.role === 'super_admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setAdminPortalOpen(true);
                      }}
                      className="w-full rounded-xl border border-[#E4B464]/45 bg-[#E4B464]/15 px-3 py-2 text-xs font-semibold text-[#E4B464]"
                    >
                      Super Admin Portal
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full rounded-xl border border-white/10 px-3 py-2 text-xs text-[#9AA5A0]"
                  >
                    Sign Out
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Top Floating Obsidian Command Header + Centered Module Dock */}
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070908]/78 backdrop-blur-2xl">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 lg:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="eos-glass-subtle rounded-lg p-1.5 text-[#9AA5A0] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('home')}
                className="font-display text-lg font-bold tracking-tight text-[#F6F3EC] whitespace-nowrap"
              >
                Everyday<span className="text-[#E4B464]">OS</span>
              </button>
              <span className="hidden sm:inline text-xs text-[#9AA5A0]">
                / <span className="text-[#F6F3EC] font-medium">{NAV_ITEMS.find((n) => n.id === activeSection)?.label || activeSection}</span>
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              {user.role === 'super_admin' && (
                <button
                  type="button"
                  onClick={() => setAdminPortalOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#E4B464]/45 bg-[#E4B464]/12 px-3 py-1.5 text-xs font-semibold text-[#E4B464] hover:bg-[#E4B464]/20 transition-colors"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Super Admin Portal
                </button>
              )}

              <button
                type="button"
                aria-label="Open notifications"
                onClick={() => setActiveSection('notifications')}
                className="eos-glass-subtle relative rounded-xl px-2.5 py-1.5 text-xs text-[#9AA5A0] hover:text-[#F6F3EC] transition-colors"
              >
                <Bell className="h-4 w-4 inline" />
                {unreadCount > 0 && <span className="ml-1.5 font-mono text-[#38D399] tabular-nums">{unreadCount}</span>}
              </button>

              <div className="hidden md:flex items-center gap-2 eos-glass-subtle rounded-xl px-2.5 py-1">
                <img
                  src={resolveAvatarUrl(user.avatar_url, user.role)}
                  alt={`${user.full_name} avatar`}
                  referrerPolicy="no-referrer"
                  className="h-6 w-6 rounded-full object-cover border border-white/15"
                />
                <span className="max-w-[130px] truncate text-xs font-medium text-[#F6F3EC]">{user.full_name}</span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign Out"
                className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-[#9AA5A0] hover:border-rose-500/40 hover:text-rose-300 transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>

          {/* Desktop Centered Horizontal Module Dock */}
          <div className="hidden lg:block border-t border-white/5 bg-[#0A0E0C]/60">
            <nav
              aria-label="Workspace navigation"
              className="mx-auto flex w-full max-w-7xl items-center justify-between gap-1 overflow-x-auto px-8 py-2"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`relative inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'text-[#090C0A] font-semibold' : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="top-dock-active"
                        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#E4B464] to-[#C8903B] shadow-[0_6px_18px_-6px_rgba(228,180,100,0.65)]"
                      />
                    )}
                    <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                    <span className="relative z-10">{item.label}</span>
                    {item.id === 'notifications' && unreadCount > 0 && (
                      <span className={`relative z-10 font-mono text-[10px] tabular-nums ${active ? 'text-[#090C0A]' : 'text-[#38D399]'}`}>
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
          <ScrollProgressBar className="w-full" />
        </header>

        {/* Main Workspace Container */}
        <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-4 py-7 pb-24 lg:px-8 lg:pb-12">
          <GlassViewTransition viewKey={activeSection}>
            {activeSection === 'home' && (
              <HomeDashboard
                user={user}
                preferences={preferences}
                tasks={tasks}
                events={events}
                appointments={appointments}
                reminders={reminders}
                bills={bills}
                incomes={incomes}
                expenses={expenses}
                notifications={notifications}
                announcements={announcements}
                onNavigate={setActiveSection}
                onToggleTask={async (task) => {
                  await apiFetch(`/api/tasks/${task.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: task.status === 'completed' ? 'todo' : 'completed' }),
                  });
                  await loadWorkspace();
                }}
                onToggleWidgets={async (widgets) => {
                  const res = await apiFetch<{ preferences: UserPreferences }>('/api/auth/preferences', {
                    method: 'PATCH',
                    body: JSON.stringify({ dashboard_widgets: widgets }),
                  });
                  setPreferences(res.preferences);
                }}
              />
            )}

            {activeSection === 'tasks' && (
              <TasksModule
                tasks={tasks}
                onCreateTask={async (payload) => {
                  await apiFetch('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onUpdateTask={async (id, patch) => {
                  await apiFetch(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
                  await loadWorkspace();
                }}
                onDeleteTask={async (id) => {
                  await apiFetch(`/api/tasks/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
                onAddSubtask={async (taskId, title) => {
                  await apiFetch(`/api/tasks/${taskId}/subtasks`, { method: 'POST', body: JSON.stringify({ title }) });
                  await loadWorkspace();
                }}
                onToggleSubtask={async (subtaskId, completed) => {
                  await apiFetch(`/api/subtasks/${subtaskId}`, { method: 'PATCH', body: JSON.stringify({ completed }) });
                  await loadWorkspace();
                }}
              />
            )}

            {activeSection === 'calendar' && (
              <CalendarModule
                events={events}
                appointments={appointments}
                timezone={user.timezone}
                onCreateEvent={async (payload) => {
                  await apiFetch('/api/events', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onDeleteEvent={async (id) => {
                  await apiFetch(`/api/events/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
              />
            )}

            {(activeSection === 'reminders' || activeSection === 'notifications') && (
              <RemindersModule
                mode={activeSection}
                reminders={reminders}
                notifications={notifications}
                preferences={preferences}
                onCreateReminder={async (payload) => {
                  await apiFetch('/api/reminders', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onToggleReminder={async (id, completed) => {
                  await apiFetch(`/api/reminders/${id}`, { method: 'PATCH', body: JSON.stringify({ completed }) });
                  await loadWorkspace();
                }}
                onDeleteReminder={async (id) => {
                  await apiFetch(`/api/reminders/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
                onMarkNotificationRead={async (id) => {
                  await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
                  await loadWorkspace();
                }}
                onMarkAllRead={async () => {
                  await apiFetch('/api/notifications/read-all', { method: 'POST' });
                  await loadWorkspace();
                }}
                onUpdatePreferences={async (patch) => {
                  const res = await apiFetch<{ preferences: UserPreferences }>('/api/auth/preferences', {
                    method: 'PATCH',
                    body: JSON.stringify(patch),
                  });
                  setPreferences(res.preferences);
                }}
              />
            )}

            {activeSection === 'finance' && (
              <FinanceModule
                currency={user.currency}
                incomes={incomes}
                expenses={expenses}
                budgets={budgets}
                bills={bills}
                savingsGoals={savingsGoals}
                onChangeCurrency={async (nextCurrency: CurrencyCode) => {
                  const res = await apiFetch<{ user: Profile }>('/api/auth/profile', {
                    method: 'PATCH',
                    body: JSON.stringify({ currency: nextCurrency }),
                  });
                  setUser(res.user);
                }}
                onAddIncome={async (payload) => {
                  await apiFetch('/api/finance/income', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onDeleteIncome={async (id) => {
                  await apiFetch(`/api/finance/income/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
                onAddExpense={async (payload) => {
                  await apiFetch('/api/finance/expenses', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onDeleteExpense={async (id) => {
                  await apiFetch(`/api/finance/expenses/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
                onSaveBudget={async (payload) => {
                  await apiFetch('/api/finance/budgets', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onAddBill={async (payload) => {
                  await apiFetch('/api/finance/bills', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onUpdateBillStatus={async (id, status) => {
                  await apiFetch(`/api/finance/bills/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
                  await loadWorkspace();
                }}
                onDeleteBill={async (id) => {
                  await apiFetch(`/api/finance/bills/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
                onAddGoal={async (payload) => {
                  await apiFetch('/api/finance/goals', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onUpdateGoal={async (id, current_amount) => {
                  await apiFetch(`/api/finance/goals/${id}`, { method: 'PATCH', body: JSON.stringify({ current_amount }) });
                  await loadWorkspace();
                }}
                onDeleteGoal={async (id) => {
                  await apiFetch(`/api/finance/goals/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
              />
            )}

            {activeSection === 'documents' && (
              <DocumentsModule
                documents={documents}
                onUploadDocument={async (formData) => {
                  await apiFetch('/api/documents', { method: 'POST', body: formData });
                  await loadWorkspace();
                }}
                onDeleteDocument={async (id) => {
                  await apiFetch(`/api/documents/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
              />
            )}

            {activeSection === 'notes' && (
              <NotesModule
                notes={notes}
                shoppingLists={shoppingLists}
                onCreateNote={async (payload) => {
                  await apiFetch('/api/notes', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onUpdateNote={async (id, patch) => {
                  await apiFetch(`/api/notes/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
                  await loadWorkspace();
                }}
                onDeleteNote={async (id) => {
                  await apiFetch(`/api/notes/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
                onCreateShoppingList={async (title, items) => {
                  await apiFetch('/api/shopping-lists', { method: 'POST', body: JSON.stringify({ title, items }) });
                  await loadWorkspace();
                }}
                onDeleteShoppingList={async (id) => {
                  await apiFetch(`/api/shopping-lists/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
                onAddShoppingItem={async (listId, name, quantity) => {
                  await apiFetch(`/api/shopping-lists/${listId}/items`, { method: 'POST', body: JSON.stringify({ name, quantity }) });
                  await loadWorkspace();
                }}
                onToggleShoppingItem={async (itemId, checked) => {
                  await apiFetch(`/api/shopping-items/${itemId}`, { method: 'PATCH', body: JSON.stringify({ checked }) });
                  await loadWorkspace();
                }}
                onDeleteShoppingItem={async (itemId) => {
                  await apiFetch(`/api/shopping-items/${itemId}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
              />
            )}

            {activeSection === 'ai' && (
              <AiAssistantModule onActionConfirmed={loadWorkspace} />
            )}

            {activeSection === 'appointments' && (
              <AppointmentsModule
                appointments={appointments}
                onCreateAppointment={async (payload) => {
                  await apiFetch('/api/appointments', { method: 'POST', body: JSON.stringify(payload) });
                  await loadWorkspace();
                }}
                onUpdateAppointment={async (id, patch) => {
                  await apiFetch(`/api/appointments/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
                  await loadWorkspace();
                }}
                onDeleteAppointment={async (id) => {
                  await apiFetch(`/api/appointments/${id}`, { method: 'DELETE' });
                  await loadWorkspace();
                }}
              />
            )}

            {activeSection === 'messages' && (
              <MessagesModule conversations={conversations} onRefresh={loadWorkspace} />
            )}

            {activeSection === 'settings' && (
              <SettingsModule
                user={user}
                preferences={preferences}
                plans={plans}
                onUpdateProfile={async (patch) => {
                  const res = await apiFetch<{ user: Profile }>('/api/auth/profile', {
                    method: 'PATCH',
                    body: JSON.stringify(patch),
                  });
                  setUser(res.user);
                }}
                onUpdatePreferences={async (patch) => {
                  const res = await apiFetch<{ preferences: UserPreferences }>('/api/auth/preferences', {
                    method: 'PATCH',
                    body: JSON.stringify(patch),
                  });
                  setPreferences(res.preferences);
                }}
                onAccountDeleted={() => {
                  setInMemoryToken(null);
                  setUser(null);
                }}
                onUserRefreshed={setUser}
              />
            )}
          </GlassViewTransition>
        </main>

        {/* Mobile Frosted Bottom Navigation */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#0D1210]/90 backdrop-blur-2xl lg:hidden"
        >
          {([
            ['home', 'Home', Home],
            ['tasks', 'Tasks', CheckSquare],
            ['finance', 'Finance', Wallet],
            ['ai', 'Assistant', Sparkles],
            ['settings', 'More', Settings],
          ] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`flex flex-col items-center justify-center py-2.5 text-[11px] transition-colors ${
                activeSection === id ? 'text-[#E4B464]' : 'text-[#9AA5A0]'
              }`}
            >
              <Icon className="h-4 w-4 mb-0.5" />
              {label}
            </button>
          ))}
        </nav>
      </div>
    );
  };

  return (
    <>
      <AnimatePresence>
        {showIntro && <IntroSplash key="everydayos-intro" onComplete={() => setShowIntro(false)} />}
      </AnimatePresence>
      {renderMainContent()}
    </>
  );
}
