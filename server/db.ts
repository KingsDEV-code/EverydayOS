import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const VAULT_DIR = path.resolve(DATA_DIR, 'vault');
const DB_PATH = path.resolve(DATA_DIR, 'everydayos.db');

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(VAULT_DIR, { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  initSchema(db);
  seedDefaults(db);

  _db = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      avatar_url TEXT,
      bio TEXT DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'Asia/Manila',
      currency TEXT NOT NULL DEFAULT 'PHP',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending_verification')),
      email_verified INTEGER NOT NULL DEFAULT 0,
      verification_code TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      plan_slug TEXT NOT NULL DEFAULT 'free',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'super_admin')),
      assigned_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      user_agent TEXT DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      email_notifications INTEGER NOT NULL DEFAULT 1,
      push_notifications INTEGER NOT NULL DEFAULT 1,
      task_reminders INTEGER NOT NULL DEFAULT 1,
      bill_reminders INTEGER NOT NULL DEFAULT 1,
      appointment_reminders INTEGER NOT NULL DEFAULT 1,
      weekly_digest INTEGER NOT NULL DEFAULT 0,
      dashboard_widgets TEXT NOT NULL DEFAULT '["tasks","events","bills","finance","reminders","notifications"]',
      compact_mode INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#7777FF',
      scope TEXT NOT NULL CHECK (scope IN ('task', 'expense', 'note', 'document'))
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'completed')),
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
      category TEXT NOT NULL DEFAULT 'Personal',
      labels TEXT NOT NULL DEFAULT '[]',
      due_date TEXT,
      recurrence TEXT NOT NULL DEFAULT 'none' CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subtasks (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      all_day INTEGER NOT NULL DEFAULT 0,
      location TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Personal',
      recurrence TEXT NOT NULL DEFAULT 'none',
      reminder_minutes INTEGER NOT NULL DEFAULT 30,
      timezone TEXT NOT NULL DEFAULT 'Asia/Manila',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      with_person TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      start_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
      reminder_minutes INTEGER NOT NULL DEFAULT 30,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      remind_at TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'custom' CHECK (type IN ('task', 'appointment', 'bill', 'important_date', 'custom')),
      completed INTEGER NOT NULL DEFAULT 0,
      recurrence TEXT NOT NULL DEFAULT 'none',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'system',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS income_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      source TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      received_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      recurring INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expense_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      category TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      recurring INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      monthly_limit REAL NOT NULL CHECK (monthly_limit > 0),
      month_key TEXT NOT NULL,
      UNIQUE(user_id, category, month_key)
    );

    CREATE TABLE IF NOT EXISTS bills (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      due_date TEXT NOT NULL,
      recurrence TEXT NOT NULL DEFAULT 'monthly',
      status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid', 'overdue')),
      category TEXT NOT NULL DEFAULT 'Utilities',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS savings_goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL CHECK (target_amount > 0),
      current_amount REAL NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
      target_date TEXT
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      tags TEXT NOT NULL DEFAULT '[]',
      expiration_date TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      note_type TEXT NOT NULL DEFAULT 'quick' CHECK (note_type IN ('quick', 'journal', 'important', 'todo')),
      category TEXT NOT NULL DEFAULT 'General',
      tags TEXT NOT NULL DEFAULT '[]',
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shopping_lists (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shopping_list_items (
      id TEXT PRIMARY KEY,
      list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      quantity TEXT NOT NULL DEFAULT '1',
      checked INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL CHECK (sender_role IN ('user', 'super_admin')),
      body TEXT NOT NULL,
      attachment_name TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      price_monthly REAL,
      currency TEXT NOT NULL DEFAULT 'PHP',
      max_documents_mb INTEGER NOT NULL DEFAULT 100,
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      advanced_finance INTEGER NOT NULL DEFAULT 0,
      features TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
      plan_slug TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'active',
      promotional_note TEXT DEFAULT '',
      started_at TEXT NOT NULL,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS payment_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      subscription_id TEXT REFERENCES subscriptions(id) ON DELETE SET NULL,
      plan_slug TEXT NOT NULL DEFAULT 'premium',
      provider TEXT NOT NULL DEFAULT 'GCash (09650967695)',
      provider_reference TEXT NOT NULL,
      sender_number TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'PHP',
      status TEXT NOT NULL DEFAULT 'pending_verification',
      notes TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      reviewed_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'update', 'maintenance')),
      active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON tasks(user_id, due_date);
    CREATE INDEX IF NOT EXISTS idx_events_user_start ON events(user_id, start_time);
    CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON expense_records(user_id, expense_date);
    CREATE INDEX IF NOT EXISTS idx_bills_user_due ON bills(user_id, due_date);
    CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
  `);

  // Safe migration for pre-existing payment_records tables
  const paymentCols = db.prepare(`PRAGMA table_info(payment_records)`).all() as Array<{ name: string }>;
  const colNames = new Set(paymentCols.map((c) => c.name));
  if (!colNames.has('plan_slug')) {
    db.exec(`ALTER TABLE payment_records ADD COLUMN plan_slug TEXT NOT NULL DEFAULT 'premium';`);
  }
  if (!colNames.has('sender_number')) {
    db.exec(`ALTER TABLE payment_records ADD COLUMN sender_number TEXT NOT NULL DEFAULT '';`);
  }
  if (!colNames.has('notes')) {
    db.exec(`ALTER TABLE payment_records ADD COLUMN notes TEXT NOT NULL DEFAULT '';`);
  }
  if (!colNames.has('reviewed_at')) {
    db.exec(`ALTER TABLE payment_records ADD COLUMN reviewed_at TEXT;`);
  }
  if (!colNames.has('reviewed_by')) {
    db.exec(`ALTER TABLE payment_records ADD COLUMN reviewed_by TEXT;`);
  }
}

function seedDefaults(db: DatabaseSync): void {
  const now = new Date().toISOString();

  // Seed subscription plans (pricing configurable by owner, null until owner sets it)
  const existingPlans = db.prepare('SELECT COUNT(*) as cnt FROM subscription_plans').get() as { cnt: number };
  if (existingPlans.cnt === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO subscription_plans (id, slug, name, tagline, price_monthly, currency, max_documents_mb, ai_enabled, advanced_finance, features, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPlan.run(
      'plan_free',
      'free',
      'Core Free',
      'Essential daily tasks, calendar, notes, and private vault.',
      null,
      'PHP',
      100,
      1,
      0,
      JSON.stringify([
        'Unlimited personal tasks & subtasks',
        'Interactive calendar & reminders',
        'Personal notes & shopping lists',
        '100 MB encrypted private Document Vault',
        'Standard AI assistant queries',
      ]),
      1
    );
    insertPlan.run(
      'plan_premium',
      'premium',
      'EverydayOS Pro',
      'Expanded vault, advanced financial reporting, and priority AI.',
      null,
      'PHP',
      5120,
      1,
      1,
      JSON.stringify([
        '5 GB private Document Vault with expiry alerts',
        'Advanced monthly & yearly financial reports',
        'Priority AI assistant planning & scheduling',
        'Custom dashboard layouts & unlimited budgets',
        'Priority support channel',
      ]),
      1
    );
  }

  // Seed platform settings
  const defaultSettings: Array<[string, string]> = [
    ['platform_name', 'EverydayOS'],
    ['allow_registrations', 'true'],
    ['maintenance_mode', 'false'],
    ['ai_assistant_enabled', 'true'],
    ['payment_gateway_enabled', 'true'],
    ['payment_provider', 'GCash Only (09650967695)'],
    ['gcash_number', '09650967695'],
    ['gcash_account_name', 'KingsDev'],
    ['retention_days', '30'],
  ];
  const upsertSetting = db.prepare(`
    INSERT INTO platform_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO NOTHING
  `);
  for (const [k, v] of defaultSettings) {
    upsertSetting.run(k, v, now);
  }

  // Enforce GCash-only setting if migrating from older placeholder provider
  db.prepare(`
    UPDATE platform_settings
    SET value = 'GCash Only (09650967695)', updated_at = ?
    WHERE key = 'payment_provider' AND value LIKE '%PayMongo%'
  `).run(now);
  db.prepare(`
    UPDATE platform_settings
    SET value = 'true', updated_at = ?
    WHERE key = 'payment_gateway_enabled' AND value = 'false'
  `).run(now);

  // Ensure no pre-seeded fake/demo user accounts exist in real production mode
  const demoUser = db.prepare(`SELECT id FROM profiles WHERE is_demo = 1`).get() as { id: string } | undefined;
  if (demoUser) {
    db.prepare(`DELETE FROM profiles WHERE is_demo = 1`).run();
    const demoVaultDir = path.resolve(VAULT_DIR, demoUser.id);
    if (demoVaultDir.startsWith(VAULT_DIR + path.sep) && fs.existsSync(demoVaultDir)) {
      fs.rmSync(demoVaultDir, { recursive: true, force: true });
    }
  }
}
