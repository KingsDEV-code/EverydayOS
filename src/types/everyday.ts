export type UserRole = 'user' | 'super_admin';
export type AccountStatus = 'active' | 'suspended' | 'pending_verification';
export type CurrencyCode = 'PHP' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'SGD';

export type NavSection =
  | 'home'
  | 'tasks'
  | 'calendar'
  | 'reminders'
  | 'finance'
  | 'documents'
  | 'notes'
  | 'ai'
  | 'appointments'
  | 'messages'
  | 'notifications'
  | 'settings';

export type AdminSection =
  | 'overview'
  | 'users'
  | 'subscriptions'
  | 'support'
  | 'announcements'
  | 'settings'
  | 'audit';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  bio: string | null;
  timezone: string;
  currency: CurrencyCode;
  role: UserRole;
  status: AccountStatus;
  email_verified: boolean;
  is_demo: boolean;
  plan_slug: 'free' | 'premium';
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
}

export interface UserPreferences {
  user_id: string;
  email_notifications: boolean;
  push_notifications: boolean;
  task_reminders: boolean;
  bill_reminders: boolean;
  appointment_reminders: boolean;
  weekly_digest: boolean;
  dashboard_widgets: string[];
  compact_mode: boolean;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  color: string;
  scope: 'task' | 'expense' | 'note' | 'document';
}

export interface Subtask {
  id: string;
  task_id: string;
  title: string;
  completed: boolean;
  sort_order: number;
}

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'completed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category: string;
  labels: string[];
  due_date: string | null;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly';
  subtasks: Subtask[];
  created_at: string;
  updated_at: string;
}

export interface CalendarEvent {
  id: string;
  user_id: string;
  title: string;
  description: string;
  start_time: string;
  end_time: string;
  all_day: boolean;
  location: string;
  category: string;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  reminder_minutes: number;
  timezone: string;
  created_at: string;
}

export interface Appointment {
  id: string;
  user_id: string;
  title: string;
  with_person: string;
  location: string;
  description: string;
  start_time: string;
  duration_minutes: number;
  status: 'scheduled' | 'completed' | 'cancelled';
  reminder_minutes: number;
  created_at: string;
}

export interface Reminder {
  id: string;
  user_id: string;
  title: string;
  notes: string;
  remind_at: string;
  type: 'task' | 'appointment' | 'bill' | 'important_date' | 'custom';
  completed: boolean;
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  body: string;
  category: 'task' | 'appointment' | 'bill' | 'system' | 'support' | 'document';
  is_read: boolean;
  created_at: string;
}

export interface IncomeRecord {
  id: string;
  user_id: string;
  source: string;
  amount: number;
  received_date: string;
  notes: string;
  recurring: boolean;
  created_at: string;
}

export interface ExpenseRecord {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  category: string;
  expense_date: string;
  notes: string;
  recurring: boolean;
  created_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  category: string;
  monthly_limit: number;
  month_key: string;
}

export interface Bill {
  id: string;
  user_id: string;
  name: string;
  amount: number;
  due_date: string;
  recurrence: 'once' | 'monthly' | 'quarterly' | 'yearly';
  status: 'unpaid' | 'paid' | 'overdue';
  category: string;
  notes: string;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
}

export interface VaultDocument {
  id: string;
  user_id: string;
  title: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  category: string;
  tags: string[];
  expiration_date: string | null;
  notes: string;
  created_at: string;
}

export interface NoteItem {
  id: string;
  user_id: string;
  title: string;
  content: string;
  note_type: 'quick' | 'journal' | 'important' | 'todo';
  category: string;
  tags: string[];
  pinned: boolean;
  updated_at: string;
  created_at: string;
}

export interface ShoppingListItem {
  id: string;
  list_id: string;
  name: string;
  quantity: string;
  checked: boolean;
}

export interface ShoppingList {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  items: ShoppingListItem[];
}

export interface Conversation {
  id: string;
  user_id: string;
  subject: string;
  status: 'open' | 'in_review' | 'resolved';
  user_email?: string;
  user_name?: string;
  unread_count?: number;
  updated_at: string;
  created_at: string;
}

export interface SupportMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_role: UserRole;
  sender_name?: string;
  body: string;
  attachment_name: string | null;
  is_read: boolean;
  created_at: string;
}

export interface SubscriptionPlan {
  id: string;
  slug: 'free' | 'premium';
  name: string;
  tagline: string;
  price_monthly: number | null;
  currency: CurrencyCode;
  max_documents_mb: number;
  ai_enabled: boolean;
  advanced_finance: boolean;
  features: string[];
  active: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: 'info' | 'update' | 'maintenance';
  active: boolean;
  created_by: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details: string;
  created_at: string;
}

export interface AiActionProposal {
  id: string;
  actionType: 'create_task' | 'create_reminder' | 'create_shopping_list' | 'record_expense' | 'create_appointment';
  summary: string;
  requiresConfirmation: boolean;
  payload: Record<string, unknown>;
}

export interface GcashPaymentConfig {
  method: 'GCash';
  gcashNumber: string;
  accountName: string;
  exclusive: boolean;
}

export interface PaymentRecord {
  id: string;
  user_id: string;
  user_email?: string;
  user_name?: string;
  subscription_id: string | null;
  plan_slug: 'free' | 'premium';
  provider: string;
  provider_reference: string;
  sender_number: string;
  amount: number;
  currency: CurrencyCode;
  status: 'pending_verification' | 'approved' | 'rejected';
  notes: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
}

