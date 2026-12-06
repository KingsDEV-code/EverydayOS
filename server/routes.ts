import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { getDb, VAULT_DIR } from './db.ts';
import {
  clearSessionCookie,
  createRateLimiter,
  createSession,
  hashPassword,
  hashToken,
  recordAuditLog,
  requireAuth,
  setSessionCookie,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import { aiProvider, type AiUserContext } from './ai.ts';
import {
  normalizePhMobile,
  OFFICIAL_GCASH_NUMBER,
  validateEmail,
  validateGcashReference,
  validatePositiveAmount,
} from '../src/utils/everyday';

const ALLOWED_CURRENCIES = new Set(['PHP', 'USD', 'EUR', 'GBP', 'JPY', 'SGD']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const authLimiter = createRateLimiter(40, 60 * 1000);
const aiLimiter = createRateLimiter(20, 60 * 1000);

function getSetting(key: string, fallback: string): string {
  const db = getDb();
  const row = db.prepare('SELECT value FROM platform_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

function getSafeUserById(userId: string) {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT
        p.id, p.email, p.full_name, p.avatar_url, p.bio, p.timezone, p.currency,
        p.status, p.email_verified, p.is_demo, p.plan_slug, p.created_at, p.updated_at, p.last_login_at,
        COALESCE(r.role, 'user') as role
      FROM profiles p
      LEFT JOIN user_roles r ON r.user_id = p.id
      WHERE p.id = ?
    `)
    .get(userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    ...row,
    email_verified: Boolean(row.email_verified),
    is_demo: Boolean(row.is_demo),
  };
}

function getUserPreferences(userId: string) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM user_preferences WHERE user_id = ?').get(userId) as Record<string, unknown> | undefined;
  if (!row) {
    return {
      user_id: userId,
      email_notifications: true,
      push_notifications: true,
      task_reminders: true,
      bill_reminders: true,
      appointment_reminders: true,
      weekly_digest: false,
      dashboard_widgets: ['tasks', 'events', 'bills', 'finance', 'reminders', 'notifications'],
      compact_mode: false,
    };
  }
  return {
    user_id: String(row.user_id),
    email_notifications: Boolean(row.email_notifications),
    push_notifications: Boolean(row.push_notifications),
    task_reminders: Boolean(row.task_reminders),
    bill_reminders: Boolean(row.bill_reminders),
    appointment_reminders: Boolean(row.appointment_reminders),
    weekly_digest: Boolean(row.weekly_digest),
    dashboard_widgets: JSON.parse(String(row.dashboard_widgets || '[]')),
    compact_mode: Boolean(row.compact_mode),
  };
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // Health & Public Info
  router.get('/health', (_req, res) => {
    const db = getDb();
    const adminRow = db.prepare(`SELECT COUNT(*) as cnt FROM user_roles WHERE role = 'super_admin'`).get() as { cnt: number };
    res.json({
      ok: true,
      platformName: getSetting('platform_name', 'EverydayOS'),
      allowRegistrations: getSetting('allow_registrations', 'true') === 'true',
      maintenanceMode: getSetting('maintenance_mode', 'false') === 'true',
      aiConfigured: aiProvider.isConfigured(),
      hasSuperAdmin: adminRow.cnt > 0,
      ownerOnlyAdmin: true,
      paymentMethod: {
        method: 'GCash' as const,
        gcashNumber: OFFICIAL_GCASH_NUMBER,
        accountName: getSetting('gcash_account_name', 'KingsDev'),
        exclusive: true,
      },
    });
  });

  router.get('/plans/public', (_req, res) => {
    const db = getDb();
    const plans = (db.prepare('SELECT id, slug, name, tagline, price_monthly, currency, max_documents_mb, ai_enabled, advanced_finance, features, active FROM subscription_plans WHERE active = 1').all() as Array<Record<string, unknown>>).map((p) => ({
      ...p,
      ai_enabled: Boolean(p.ai_enabled),
      advanced_finance: Boolean(p.advanced_finance),
      features: JSON.parse(String(p.features || '[]')),
      active: Boolean(p.active),
    }));
    res.json({
      plans,
      paymentMethod: {
        method: 'GCash' as const,
        gcashNumber: OFFICIAL_GCASH_NUMBER,
        accountName: getSetting('gcash_account_name', 'KingsDev'),
        exclusive: true,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // AUTHENTICATION & ACCOUNT MANAGEMENT
  // ---------------------------------------------------------------------------
  router.get('/auth/session', (req, res) => {
    const authHeader = req.headers.authorization;
    let rawToken: string | null = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      rawToken = authHeader.slice(7).trim();
    } else if (req.headers.cookie) {
      for (const part of req.headers.cookie.split(';')) {
        const idx = part.indexOf('=');
        if (idx === -1) continue;
        if (part.slice(0, idx).trim() === 'eos_session') {
          rawToken = decodeURIComponent(part.slice(idx + 1).trim());
          break;
        }
      }
    }

    if (!rawToken) {
      res.json({ authenticated: false, user: null });
      return;
    }

    const db = getDb();
    const row = db
      .prepare(`
        SELECT s.user_id, s.expires_at, p.status
        FROM sessions s
        JOIN profiles p ON p.id = s.user_id
        WHERE s.token_hash = ?
      `)
      .get(hashToken(rawToken)) as { user_id: string; expires_at: string; status: string } | undefined;

    if (!row || new Date(row.expires_at).getTime() <= Date.now() || row.status === 'suspended') {
      res.json({ authenticated: false, user: null });
      return;
    }

    const user = getSafeUserById(row.user_id);
    if (!user) {
      res.json({ authenticated: false, user: null });
      return;
    }

    const preferences = getUserPreferences(row.user_id);
    const announcements = db
      .prepare('SELECT id, title, body, severity, active, created_by, created_at FROM announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 5')
      .all();

    res.json({
      authenticated: true,
      user,
      preferences,
      announcements,
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const prefs = getUserPreferences(req.user!.id);
    const announcements = db
      .prepare('SELECT id, title, body, severity, active, created_by, created_at FROM announcements WHERE active = 1 ORDER BY created_at DESC LIMIT 5')
      .all();
    res.json({
      user: req.user,
      preferences: prefs,
      announcements,
    });
  });

  router.post('/auth/register', authLimiter, (req, res) => {
    if (getSetting('allow_registrations', 'true') !== 'true') {
      res.status(403).json({ error: 'New account registrations are currently paused by the platform administrator.' });
      return;
    }

    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || '').trim();
    const currency = ALLOWED_CURRENCIES.has(String(req.body?.currency || 'PHP'))
      ? String(req.body.currency)
      : 'PHP';
    const timezone = String(req.body?.timezone || 'Asia/Manila').slice(0, 64);

    if (!validateEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }

    const db = getDb();
    const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const verificationCode = String(crypto.randomInt(100000, 999999));
    const passwordHash = hashPassword(password);

    db.prepare(`
      INSERT INTO profiles (id, email, password_hash, full_name, timezone, currency, status, email_verified, verification_code, is_demo, plan_slug, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', 0, ?, 0, 'free', ?, ?)
    `).run(userId, email, passwordHash, fullName, timezone, currency, verificationCode, now, now);

    db.prepare(`INSERT INTO user_roles (id, user_id, role, assigned_at) VALUES (?, ?, 'user', ?)`).run(
      crypto.randomUUID(),
      userId,
      now
    );
    db.prepare(`INSERT INTO user_preferences (user_id) VALUES (?)`).run(userId);
    db.prepare(`
      INSERT INTO subscriptions (id, user_id, plan_slug, status, started_at)
      VALUES (?, ?, 'free', 'active', ?)
    `).run(crypto.randomUUID(), userId, now);

    const { token } = createSession(userId, req.headers['user-agent'] || '');
    setSessionCookie(req, res, token);

    recordAuditLog(userId, email, 'USER_REGISTERED', 'profile', userId, 'New personal account created.');

    res.status(201).json({
      token,
      user: getSafeUserById(userId),
      preferences: getUserPreferences(userId),
      verificationPreviewCode: verificationCode,
    });
  });

  router.post('/auth/login', authLimiter, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!validateEmail(email) || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare(`
        SELECT p.id, p.password_hash, p.status, COALESCE(r.role, 'user') as role
        FROM profiles p
        LEFT JOIN user_roles r ON r.user_id = p.id
        WHERE p.email = ?
      `)
      .get(email) as { id: string; password_hash: string; status: string; role: string } | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (row.status === 'suspended') {
      res.status(403).json({ error: 'Account is suspended. Please contact platform support.' });
      return;
    }

    const { token } = createSession(row.id, req.headers['user-agent'] || '');
    setSessionCookie(req, res, token);
    recordAuditLog(row.id, email, 'USER_LOGIN', 'session', row.id, `Role: ${row.role}`);

    res.json({
      token,
      user: getSafeUserById(row.id),
      preferences: getUserPreferences(row.id),
    });
  });

  router.post('/auth/logout', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    if (req.sessionTokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.post('/auth/verify-email', requireAuth, (req: AuthRequest, res) => {
    const code = String(req.body?.code || '').trim();
    const db = getDb();
    const row = db.prepare('SELECT verification_code, email_verified FROM profiles WHERE id = ?').get(req.user!.id) as
      | { verification_code: string | null; email_verified: number }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (row.email_verified) {
      res.json({ ok: true, user: getSafeUserById(req.user!.id) });
      return;
    }
    if (!code || row.verification_code !== code) {
      res.status(400).json({ error: 'Invalid verification code.' });
      return;
    }

    db.prepare('UPDATE profiles SET email_verified = 1, verification_code = NULL, updated_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      req.user!.id
    );
    res.json({ ok: true, user: getSafeUserById(req.user!.id) });
  });

  router.get('/auth/verification-preview', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const row = db.prepare('SELECT verification_code, email_verified FROM profiles WHERE id = ?').get(req.user!.id) as
      | { verification_code: string | null; email_verified: number }
      | undefined;
    res.json({
      emailVerified: Boolean(row?.email_verified),
      previewCode: row?.email_verified ? null : row?.verification_code || null,
    });
  });

  router.post('/auth/forgot-password', authLimiter, (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!validateEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const db = getDb();
    const user = db.prepare('SELECT id FROM profiles WHERE email = ? AND is_demo = 0').get(email) as { id: string } | undefined;
    let previewResetToken: string | null = null;
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const now = new Date();
      const expires = new Date(now.getTime() + 30 * 60 * 1000);
      db.prepare(`
        INSERT INTO password_resets (id, user_id, token_hash, expires_at, used, created_at)
        VALUES (?, ?, ?, ?, 0, ?)
      `).run(crypto.randomUUID(), user.id, hashToken(rawToken), expires.toISOString(), now.toISOString());
      previewResetToken = rawToken;
    }
    res.json({
      ok: true,
      message: 'If an account matches that email, a password recovery token has been issued.',
      previewResetToken,
    });
  });

  router.post('/auth/reset-password', authLimiter, (req, res) => {
    const token = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!token || newPassword.length < 8) {
      res.status(400).json({ error: 'Valid recovery token and password (8+ chars) are required.' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare('SELECT id, user_id, expires_at, used FROM password_resets WHERE token_hash = ?')
      .get(hashToken(token)) as { id: string; user_id: string; expires_at: string; used: number } | undefined;

    if (!row || row.used || new Date(row.expires_at).getTime() <= Date.now()) {
      res.status(400).json({ error: 'Recovery token is invalid or expired.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      hashPassword(newPassword),
      now,
      row.user_id
    );
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(row.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);

    res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
  });

  router.patch('/auth/profile', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const fullName = String(req.body?.full_name || req.user!.full_name).trim();
    const bio = String(req.body?.bio ?? req.user!.bio ?? '').slice(0, 400);
    const timezone = String(req.body?.timezone || req.user!.timezone).slice(0, 64);
    const currency = ALLOWED_CURRENCIES.has(String(req.body?.currency))
      ? String(req.body.currency)
      : req.user!.currency;
    const avatarUrl =
      req.body?.avatar_url === null
        ? null
        : typeof req.body?.avatar_url === 'string' &&
            (req.body.avatar_url.startsWith('/src/assets/images/') || req.body.avatar_url.startsWith('data:image/'))
          ? req.body.avatar_url.slice(0, 500000)
          : req.user!.avatar_url;

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }

    db.prepare(`
      UPDATE profiles
      SET full_name = ?, bio = ?, timezone = ?, currency = ?, avatar_url = ?, updated_at = ?
      WHERE id = ?
    `).run(fullName, bio, timezone, currency, avatarUrl, new Date().toISOString(), req.user!.id);

    res.json({ user: getSafeUserById(req.user!.id) });
  });

  router.patch('/auth/preferences', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const current = getUserPreferences(req.user!.id);
    const nextWidgets = Array.isArray(req.body?.dashboard_widgets)
      ? req.body.dashboard_widgets.map((w: unknown) => String(w)).slice(0, 12)
      : current.dashboard_widgets;

    db.prepare(`
      UPDATE user_preferences
      SET email_notifications = ?,
          push_notifications = ?,
          task_reminders = ?,
          bill_reminders = ?,
          appointment_reminders = ?,
          weekly_digest = ?,
          dashboard_widgets = ?,
          compact_mode = ?
      WHERE user_id = ?
    `).run(
      req.body?.email_notifications !== undefined ? Number(Boolean(req.body.email_notifications)) : Number(current.email_notifications),
      req.body?.push_notifications !== undefined ? Number(Boolean(req.body.push_notifications)) : Number(current.push_notifications),
      req.body?.task_reminders !== undefined ? Number(Boolean(req.body.task_reminders)) : Number(current.task_reminders),
      req.body?.bill_reminders !== undefined ? Number(Boolean(req.body.bill_reminders)) : Number(current.bill_reminders),
      req.body?.appointment_reminders !== undefined ? Number(Boolean(req.body.appointment_reminders)) : Number(current.appointment_reminders),
      req.body?.weekly_digest !== undefined ? Number(Boolean(req.body.weekly_digest)) : Number(current.weekly_digest),
      JSON.stringify(nextWidgets),
      req.body?.compact_mode !== undefined ? Number(Boolean(req.body.compact_mode)) : Number(current.compact_mode),
      req.user!.id
    );

    res.json({ preferences: getUserPreferences(req.user!.id) });
  });

  router.delete('/auth/account', requireAuth, (req: AuthRequest, res) => {
    if (req.user!.is_demo) {
      res.status(400).json({ error: 'The shared demo workspace cannot be deleted.' });
      return;
    }
    const password = String(req.body?.password || '');
    const db = getDb();
    const row = db.prepare('SELECT password_hash FROM profiles WHERE id = ?').get(req.user!.id) as { password_hash: string } | undefined;
    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Incorrect password confirmation.' });
      return;
    }

    const userVaultDir = path.resolve(VAULT_DIR, req.user!.id);
    if (userVaultDir.startsWith(VAULT_DIR + path.sep) && fs.existsSync(userVaultDir)) {
      fs.rmSync(userVaultDir, { recursive: true, force: true });
    }

    recordAuditLog(req.user!.id, req.user!.email, 'USER_SELF_DELETED', 'profile', req.user!.id, 'User deleted own account.');
    db.prepare('DELETE FROM profiles WHERE id = ?').run(req.user!.id);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // WORKSPACE BOOTSTRAP (STRICTLY USER-SCOPED)
  // ---------------------------------------------------------------------------
  router.get('/workspace/bootstrap', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const uid = req.user!.id;

    const rawTasks = db.prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC').all(uid) as Array<Record<string, unknown>>;
    const subtasksByTask = new Map<string, Array<Record<string, unknown>>>();
    const allSubtasks = db
      .prepare(`
        SELECT s.* FROM subtasks s
        JOIN tasks t ON t.id = s.task_id
        WHERE t.user_id = ?
        ORDER BY s.sort_order ASC
      `)
      .all(uid) as Array<Record<string, unknown>>;

    for (const sub of allSubtasks) {
      const tid = String(sub.task_id);
      const list = subtasksByTask.get(tid) ?? [];
      list.push({ ...sub, completed: Boolean(sub.completed) });
      subtasksByTask.set(tid, list);
    }

    const tasks = rawTasks.map((t) => ({
      ...t,
      labels: JSON.parse(String(t.labels || '[]')),
      subtasks: subtasksByTask.get(String(t.id)) ?? [],
    }));

    const events = (db.prepare('SELECT * FROM events WHERE user_id = ? ORDER BY start_time ASC').all(uid) as Array<Record<string, unknown>>).map(
      (e) => ({ ...e, all_day: Boolean(e.all_day) })
    );
    const appointments = db.prepare('SELECT * FROM appointments WHERE user_id = ? ORDER BY start_time ASC').all(uid);
    const reminders = (db.prepare('SELECT * FROM reminders WHERE user_id = ? ORDER BY remind_at ASC').all(uid) as Array<Record<string, unknown>>).map(
      (r) => ({ ...r, completed: Boolean(r.completed) })
    );
    const notifications = (
      db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(uid) as Array<Record<string, unknown>>
    ).map((n) => ({ ...n, is_read: Boolean(n.is_read) }));

    const incomes = (
      db.prepare('SELECT * FROM income_records WHERE user_id = ? ORDER BY received_date DESC').all(uid) as Array<Record<string, unknown>>
    ).map((i) => ({ ...i, recurring: Boolean(i.recurring) }));
    const expenses = (
      db.prepare('SELECT * FROM expense_records WHERE user_id = ? ORDER BY expense_date DESC').all(uid) as Array<Record<string, unknown>>
    ).map((e) => ({ ...e, recurring: Boolean(e.recurring) }));
    const budgets = db.prepare('SELECT * FROM budgets WHERE user_id = ?').all(uid);
    const bills = db.prepare('SELECT * FROM bills WHERE user_id = ? ORDER BY due_date ASC').all(uid);
    const savingsGoals = db.prepare('SELECT * FROM savings_goals WHERE user_id = ?').all(uid);

    const documents = (
      db
        .prepare('SELECT id, user_id, title, file_name, mime_type, file_size, category, tags, expiration_date, notes, created_at FROM documents WHERE user_id = ? ORDER BY created_at DESC')
        .all(uid) as Array<Record<string, unknown>>
    ).map((d) => ({ ...d, tags: JSON.parse(String(d.tags || '[]')) }));

    const notes = (db.prepare('SELECT * FROM notes WHERE user_id = ? ORDER BY pinned DESC, updated_at DESC').all(uid) as Array<Record<string, unknown>>).map(
      (n) => ({ ...n, tags: JSON.parse(String(n.tags || '[]')), pinned: Boolean(n.pinned) })
    );

    const rawLists = db.prepare('SELECT * FROM shopping_lists WHERE user_id = ? ORDER BY created_at DESC').all(uid) as Array<Record<string, unknown>>;
    const allListItems = db
      .prepare(`
        SELECT i.* FROM shopping_list_items i
        JOIN shopping_lists l ON l.id = i.list_id
        WHERE l.user_id = ?
      `)
      .all(uid) as Array<Record<string, unknown>>;
    const itemsByList = new Map<string, Array<Record<string, unknown>>>();
    for (const item of allListItems) {
      const lid = String(item.list_id);
      const arr = itemsByList.get(lid) ?? [];
      arr.push({ ...item, checked: Boolean(item.checked) });
      itemsByList.set(lid, arr);
    }
    const shoppingLists = rawLists.map((l) => ({
      ...l,
      items: itemsByList.get(String(l.id)) ?? [],
    }));

    const conversations = db.prepare('SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC').all(uid);

    const plans = (db.prepare('SELECT * FROM subscription_plans WHERE active = 1').all() as Array<Record<string, unknown>>).map((p) => ({
      ...p,
      ai_enabled: Boolean(p.ai_enabled),
      advanced_finance: Boolean(p.advanced_finance),
      features: JSON.parse(String(p.features || '[]')),
      active: Boolean(p.active),
    }));

    res.json({
      tasks,
      events,
      appointments,
      reminders,
      notifications,
      incomes,
      expenses,
      budgets,
      bills,
      savingsGoals,
      documents,
      notes,
      shoppingLists,
      conversations,
      plans,
    });
  });

  // ---------------------------------------------------------------------------
  // TASKS & SUBTASKS
  // ---------------------------------------------------------------------------
  router.post('/tasks', requireAuth, (req: AuthRequest, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const priority = ['low', 'medium', 'high', 'urgent'].includes(String(req.body?.priority))
      ? String(req.body.priority)
      : 'medium';
    const status = ['todo', 'in_progress', 'completed'].includes(String(req.body?.status))
      ? String(req.body.status)
      : 'todo';
    const recurrence = ['none', 'daily', 'weekly', 'monthly'].includes(String(req.body?.recurrence))
      ? String(req.body.recurrence)
      : 'none';
    const labels = Array.isArray(req.body?.labels) ? req.body.labels.map((l: unknown) => String(l).trim()).filter(Boolean) : [];
    const dueDate = req.body?.due_date ? String(req.body.due_date).slice(0, 10) : null;

    db.prepare(`
      INSERT INTO tasks (id, user_id, title, description, status, priority, category, labels, due_date, recurrence, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user!.id,
      title,
      String(req.body?.description || ''),
      status,
      priority,
      String(req.body?.category || 'Personal'),
      JSON.stringify(labels),
      dueDate,
      recurrence,
      now,
      now
    );

    const subtaskTitles = Array.isArray(req.body?.subtasks) ? req.body.subtasks : [];
    const createdSubtasks: Array<Record<string, unknown>> = [];
    const insertSub = db.prepare('INSERT INTO subtasks (id, task_id, title, completed, sort_order) VALUES (?, ?, ?, 0, ?)');
    subtaskTitles.forEach((st: unknown, idx: number) => {
      const stTitle = typeof st === 'string' ? st.trim() : String((st as { title?: string })?.title || '').trim();
      if (stTitle) {
        const subId = crypto.randomUUID();
        insertSub.run(subId, id, stTitle, idx);
        createdSubtasks.push({ id: subId, task_id: id, title: stTitle, completed: false, sort_order: idx });
      }
    });

    res.status(201).json({
      task: {
        id,
        user_id: req.user!.id,
        title,
        description: String(req.body?.description || ''),
        status,
        priority,
        category: String(req.body?.category || 'Personal'),
        labels,
        due_date: dueDate,
        recurrence,
        subtasks: createdSubtasks,
        created_at: now,
        updated_at: now,
      },
    });
  });

  router.patch('/tasks/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const title = req.body?.title !== undefined ? String(req.body.title).trim() : String(existing.title);
    if (!title) {
      res.status(400).json({ error: 'Task title cannot be empty.' });
      return;
    }

    const status = ['todo', 'in_progress', 'completed'].includes(String(req.body?.status))
      ? String(req.body.status)
      : String(existing.status);
    const priority = ['low', 'medium', 'high', 'urgent'].includes(String(req.body?.priority))
      ? String(req.body.priority)
      : String(existing.priority);
    const category = req.body?.category !== undefined ? String(req.body.category) : String(existing.category);
    const description = req.body?.description !== undefined ? String(req.body.description) : String(existing.description);
    const dueDate: string | null = req.body?.due_date !== undefined
      ? (req.body.due_date ? String(req.body.due_date).slice(0, 10) : null)
      : (existing.due_date ? String(existing.due_date) : null);
    const recurrence = ['none', 'daily', 'weekly', 'monthly'].includes(String(req.body?.recurrence))
      ? String(req.body.recurrence)
      : String(existing.recurrence);
    const labels = Array.isArray(req.body?.labels)
      ? req.body.labels.map((l: unknown) => String(l).trim()).filter(Boolean)
      : JSON.parse(String(existing.labels || '[]'));

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, category = ?, labels = ?, due_date = ?, recurrence = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(title, description, status, priority, category, JSON.stringify(labels), dueDate, recurrence, now, req.params.id, req.user!.id);

    const subtasks = (db.prepare('SELECT * FROM subtasks WHERE task_id = ? ORDER BY sort_order ASC').all(req.params.id) as Array<Record<string, unknown>>).map(
      (s) => ({ ...s, completed: Boolean(s.completed) })
    );

    res.json({
      task: {
        ...existing,
        title,
        description,
        status,
        priority,
        category,
        labels,
        due_date: dueDate,
        recurrence,
        subtasks,
        updated_at: now,
      },
    });
  });

  router.delete('/tasks/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/tasks/:id/subtasks', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const task = db.prepare('SELECT id FROM tasks WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Subtask title is required.' });
      return;
    }
    const subId = crypto.randomUUID();
    db.prepare('INSERT INTO subtasks (id, task_id, title, completed, sort_order) VALUES (?, ?, ?, 0, ?)').run(
      subId,
      req.params.id,
      title,
      Date.now() % 100000
    );
    res.status(201).json({ subtask: { id: subId, task_id: req.params.id, title, completed: false, sort_order: 0 } });
  });

  router.patch('/subtasks/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT s.* FROM subtasks s
        JOIN tasks t ON t.id = s.task_id
        WHERE s.id = ? AND t.user_id = ?
      `)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Subtask not found.' });
      return;
    }
    const completed = req.body?.completed !== undefined ? Number(Boolean(req.body.completed)) : Number(row.completed);
    const title = req.body?.title !== undefined ? String(req.body.title).trim() : String(row.title);
    db.prepare('UPDATE subtasks SET completed = ?, title = ? WHERE id = ?').run(completed, title, req.params.id);
    res.json({ subtask: { ...row, title, completed: Boolean(completed) } });
  });

  router.delete('/subtasks/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT s.id FROM subtasks s
        JOIN tasks t ON t.id = s.task_id
        WHERE s.id = ? AND t.user_id = ?
      `)
      .get(req.params.id, req.user!.id);
    if (!row) {
      res.status(404).json({ error: 'Subtask not found.' });
      return;
    }
    db.prepare('DELETE FROM subtasks WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // CALENDAR EVENTS & APPOINTMENTS
  // ---------------------------------------------------------------------------
  router.post('/events', requireAuth, (req: AuthRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const startTime = String(req.body?.start_time || '');
    const endTime = String(req.body?.end_time || startTime);
    if (!title || !startTime) {
      res.status(400).json({ error: 'Event title and start time are required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO events (id, user_id, title, description, start_time, end_time, all_day, location, category, recurrence, reminder_minutes, timezone, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user!.id,
      title,
      String(req.body?.description || ''),
      startTime,
      endTime,
      Number(Boolean(req.body?.all_day)),
      String(req.body?.location || ''),
      String(req.body?.category || 'Personal'),
      String(req.body?.recurrence || 'none'),
      Number(req.body?.reminder_minutes ?? 30),
      String(req.body?.timezone || req.user!.timezone),
      now
    );
    const created = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ event: { ...created, all_day: Boolean(created.all_day) } });
  });

  router.delete('/events/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM events WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/appointments', requireAuth, (req: AuthRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const startTime = String(req.body?.start_time || '');
    const duration = Math.max(5, Number(req.body?.duration_minutes || 30));
    if (!title || !startTime) {
      res.status(400).json({ error: 'Appointment title and date/time are required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO appointments (id, user_id, title, with_person, location, description, start_time, duration_minutes, status, reminder_minutes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)
    `).run(
      id,
      req.user!.id,
      title,
      String(req.body?.with_person || ''),
      String(req.body?.location || ''),
      String(req.body?.description || ''),
      startTime,
      duration,
      Number(req.body?.reminder_minutes ?? 30),
      now
    );
    res.status(201).json({ appointment: db.prepare('SELECT * FROM appointments WHERE id = ?').get(id) });
  });

  router.patch('/appointments/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM appointments WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    const status = ['scheduled', 'completed', 'cancelled'].includes(String(req.body?.status))
      ? String(req.body.status)
      : String(existing.status);
    db.prepare(`
      UPDATE appointments SET title = ?, with_person = ?, location = ?, description = ?, start_time = ?, duration_minutes = ?, status = ?
      WHERE id = ? AND user_id = ?
    `).run(
      req.body?.title !== undefined ? String(req.body.title).trim() : String(existing.title),
      req.body?.with_person !== undefined ? String(req.body.with_person) : String(existing.with_person),
      req.body?.location !== undefined ? String(req.body.location) : String(existing.location),
      req.body?.description !== undefined ? String(req.body.description) : String(existing.description),
      req.body?.start_time !== undefined ? String(req.body.start_time) : String(existing.start_time),
      req.body?.duration_minutes !== undefined ? Number(req.body.duration_minutes) : Number(existing.duration_minutes),
      status,
      req.params.id,
      req.user!.id
    );
    res.json({ appointment: db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id) });
  });

  router.delete('/appointments/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM appointments WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // REMINDERS & NOTIFICATIONS
  // ---------------------------------------------------------------------------
  router.post('/reminders', requireAuth, (req: AuthRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const remindAt = String(req.body?.remind_at || '');
    if (!title || !remindAt) {
      res.status(400).json({ error: 'Reminder title and date/time are required.' });
      return;
    }
    const type = ['task', 'appointment', 'bill', 'important_date', 'custom'].includes(String(req.body?.type))
      ? String(req.body.type)
      : 'custom';
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO reminders (id, user_id, title, notes, remind_at, type, completed, recurrence, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(id, req.user!.id, title, String(req.body?.notes || ''), remindAt, type, String(req.body?.recurrence || 'none'), now);

    const created = db.prepare('SELECT * FROM reminders WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ reminder: { ...created, completed: Boolean(created.completed) } });
  });

  router.patch('/reminders/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM reminders WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    const completed = req.body?.completed !== undefined ? Number(Boolean(req.body.completed)) : Number(existing.completed);
    db.prepare('UPDATE reminders SET completed = ? WHERE id = ? AND user_id = ?').run(completed, req.params.id, req.user!.id);
    res.json({ reminder: { ...existing, completed: Boolean(completed) } });
  });

  router.delete('/reminders/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.patch('/notifications/:id/read', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // PERSONAL FINANCE
  // ---------------------------------------------------------------------------
  router.post('/finance/income', requireAuth, (req: AuthRequest, res) => {
    const source = String(req.body?.source || '').trim();
    const amount = validatePositiveAmount(req.body?.amount);
    const receivedDate = String(req.body?.received_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    if (!source || amount === null) {
      res.status(400).json({ error: 'Income source and positive amount are required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO income_records (id, user_id, source, amount, received_date, notes, recurring, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user!.id, source, amount, receivedDate, String(req.body?.notes || ''), Number(Boolean(req.body?.recurring)), now);
    const created = db.prepare('SELECT * FROM income_records WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ income: { ...created, recurring: Boolean(created.recurring) } });
  });

  router.delete('/finance/income/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM income_records WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Income record not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/finance/expenses', requireAuth, (req: AuthRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const amount = validatePositiveAmount(req.body?.amount);
    const category = String(req.body?.category || 'General').trim();
    const expenseDate = String(req.body?.expense_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    if (!title || amount === null) {
      res.status(400).json({ error: 'Expense description and positive amount are required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO expense_records (id, user_id, title, amount, category, expense_date, notes, recurring, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user!.id, title, amount, category, expenseDate, String(req.body?.notes || ''), Number(Boolean(req.body?.recurring)), now);
    const created = db.prepare('SELECT * FROM expense_records WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ expense: { ...created, recurring: Boolean(created.recurring) } });
  });

  router.delete('/finance/expenses/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM expense_records WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Expense record not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/finance/budgets', requireAuth, (req: AuthRequest, res) => {
    const category = String(req.body?.category || '').trim();
    const limit = validatePositiveAmount(req.body?.monthly_limit);
    const monthKey = String(req.body?.month_key || new Date().toISOString().slice(0, 7)).slice(0, 7);
    if (!category || limit === null) {
      res.status(400).json({ error: 'Category and positive monthly limit are required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO budgets (id, user_id, category, monthly_limit, month_key)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, category, month_key) DO UPDATE SET monthly_limit = excluded.monthly_limit
    `).run(id, req.user!.id, category, limit, monthKey);
    const budget = db
      .prepare('SELECT * FROM budgets WHERE user_id = ? AND category = ? AND month_key = ?')
      .get(req.user!.id, category, monthKey);
    res.status(201).json({ budget });
  });

  router.delete('/finance/budgets/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  router.post('/finance/bills', requireAuth, (req: AuthRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const amount = validatePositiveAmount(req.body?.amount);
    const dueDate = String(req.body?.due_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    if (!name || amount === null) {
      res.status(400).json({ error: 'Bill name and positive amount are required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO bills (id, user_id, name, amount, due_date, recurrence, status, category, notes)
      VALUES (?, ?, ?, ?, ?, ?, 'unpaid', ?, ?)
    `).run(
      id,
      req.user!.id,
      name,
      amount,
      dueDate,
      String(req.body?.recurrence || 'monthly'),
      String(req.body?.category || 'Utilities'),
      String(req.body?.notes || '')
    );
    res.status(201).json({ bill: db.prepare('SELECT * FROM bills WHERE id = ?').get(id) });
  });

  router.patch('/finance/bills/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM bills WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Bill not found.' });
      return;
    }
    const status = ['unpaid', 'paid', 'overdue'].includes(String(req.body?.status))
      ? String(req.body.status)
      : String(existing.status);
    db.prepare('UPDATE bills SET status = ? WHERE id = ? AND user_id = ?').run(status, req.params.id, req.user!.id);
    res.json({ bill: db.prepare('SELECT * FROM bills WHERE id = ?').get(req.params.id) });
  });

  router.delete('/finance/bills/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    db.prepare('DELETE FROM bills WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  router.post('/finance/goals', requireAuth, (req: AuthRequest, res) => {
    const name = String(req.body?.name || '').trim();
    const target = validatePositiveAmount(req.body?.target_amount);
    const current = Math.max(0, Number(req.body?.current_amount || 0));
    if (!name || target === null) {
      res.status(400).json({ error: 'Goal name and positive target amount are required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, target_date)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, req.user!.id, name, target, current, req.body?.target_date ? String(req.body.target_date).slice(0, 10) : null);
    res.status(201).json({ goal: db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(id) });
  });

  router.patch('/finance/goals/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM savings_goals WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }
    const currentAmount = Math.max(0, Number(req.body?.current_amount ?? existing.current_amount));
    db.prepare('UPDATE savings_goals SET current_amount = ? WHERE id = ? AND user_id = ?').run(
      currentAmount,
      req.params.id,
      req.user!.id
    );
    res.json({ goal: db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(req.params.id) });
  });

  router.delete('/finance/goals/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    db.prepare('DELETE FROM savings_goals WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  router.get('/finance/export.csv', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const incomes = db.prepare('SELECT * FROM income_records WHERE user_id = ? ORDER BY received_date DESC').all(req.user!.id) as Array<Record<string, unknown>>;
    const expenses = db.prepare('SELECT * FROM expense_records WHERE user_id = ? ORDER BY expense_date DESC').all(req.user!.id) as Array<Record<string, unknown>>;

    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Type', 'Date', 'Title/Source', 'Category', 'Amount', 'Currency', 'Notes'].join(','),
      ...incomes.map((i) =>
        ['Income', i.received_date, i.source, 'Income', i.amount, req.user!.currency, i.notes].map(escapeCsv).join(',')
      ),
      ...expenses.map((e) =>
        ['Expense', e.expense_date, e.title, e.category, e.amount, req.user!.currency, e.notes].map(escapeCsv).join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="everydayos-finance-report.csv"');
    res.send(rows.join('\n'));
  });

  // ---------------------------------------------------------------------------
  // PRIVATE DOCUMENT VAULT (ACCESS-CONTROLLED)
  // ---------------------------------------------------------------------------
  router.post('/documents', requireAuth, upload.single('file'), (req: AuthRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a file to upload.' });
      return;
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      res.status(400).json({ error: 'Unsupported file type. Allowed: PDF, PNG, JPG, WEBP, TXT, CSV, MD, JSON, DOCX, XLSX.' });
      return;
    }

    const db = getDb();
    const plan = db.prepare('SELECT max_documents_mb FROM subscription_plans WHERE slug = ?').get(req.user!.plan_slug) as
      | { max_documents_mb: number }
      | undefined;
    const maxBytes = (plan?.max_documents_mb ?? 100) * 1024 * 1024;
    const usedRow = db.prepare('SELECT COALESCE(SUM(file_size), 0) as total FROM documents WHERE user_id = ?').get(req.user!.id) as { total: number };
    if (usedRow.total + file.size > maxBytes) {
      res.status(400).json({ error: `Storage quota exceeded for your plan (${plan?.max_documents_mb ?? 100} MB).` });
      return;
    }

    const userDir = path.resolve(VAULT_DIR, req.user!.id);
    if (!userDir.startsWith(VAULT_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid storage path.' });
      return;
    }
    fs.mkdirSync(userDir, { recursive: true });

    const safeExt = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    const fileUuid = crypto.randomUUID();
    const storageKey = `${req.user!.id}/${fileUuid}${safeExt}`;
    const fullPath = path.resolve(VAULT_DIR, storageKey);
    if (!fullPath.startsWith(userDir + path.sep)) {
      res.status(400).json({ error: 'Invalid file destination.' });
      return;
    }

    fs.writeFileSync(fullPath, file.buffer);

    const docId = crypto.randomUUID();
    const title = String(req.body?.title || file.originalname).trim().slice(0, 140);
    const category = String(req.body?.category || 'General').trim();
    const tags = String(req.body?.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const expirationDate = req.body?.expiration_date ? String(req.body.expiration_date).slice(0, 10) : null;
    const notes = String(req.body?.notes || '').slice(0, 500);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO documents (id, user_id, title, file_name, storage_key, mime_type, file_size, category, tags, expiration_date, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(docId, req.user!.id, title, file.originalname, storageKey, file.mimetype, file.size, category, JSON.stringify(tags), expirationDate, notes, now);

    res.status(201).json({
      document: {
        id: docId,
        user_id: req.user!.id,
        title,
        file_name: file.originalname,
        mime_type: file.mimetype,
        file_size: file.size,
        category,
        tags,
        expiration_date: expirationDate,
        notes,
        created_at: now,
      },
    });
  });

  router.get('/documents/:id/download', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const doc = db
      .prepare('SELECT * FROM documents WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found or access denied.' });
      return;
    }
    const fullPath = path.resolve(VAULT_DIR, String(doc.storage_key));
    const userDir = path.resolve(VAULT_DIR, req.user!.id);
    if (!fullPath.startsWith(userDir + path.sep) || !fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Document file is unavailable.' });
      return;
    }

    const inline = req.query.inline === '1';
    const disposition = inline ? 'inline' : 'attachment';
    res.setHeader('Content-Type', String(doc.mime_type));
    res.setHeader('Content-Disposition', `${disposition}; filename="${String(doc.file_name).replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(fullPath);
  });

  router.delete('/documents/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const doc = db.prepare('SELECT id, storage_key FROM documents WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as
      | { id: string; storage_key: string }
      | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const fullPath = path.resolve(VAULT_DIR, doc.storage_key);
    const userDir = path.resolve(VAULT_DIR, req.user!.id);
    if (fullPath.startsWith(userDir + path.sep) && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    db.prepare('DELETE FROM documents WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // NOTES & SHOPPING LISTS
  // ---------------------------------------------------------------------------
  router.post('/notes', requireAuth, (req: AuthRequest, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Note title is required.' });
      return;
    }
    const noteType = ['quick', 'journal', 'important', 'todo'].includes(String(req.body?.note_type))
      ? String(req.body.note_type)
      : 'quick';
    const tags = Array.isArray(req.body?.tags)
      ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : [];
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO notes (id, user_id, title, content, note_type, category, tags, pinned, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user!.id, title, String(req.body?.content || ''), noteType, String(req.body?.category || 'General'), JSON.stringify(tags), Number(Boolean(req.body?.pinned)), now, now);

    res.status(201).json({
      note: {
        id,
        user_id: req.user!.id,
        title,
        content: String(req.body?.content || ''),
        note_type: noteType,
        category: String(req.body?.category || 'General'),
        tags,
        pinned: Boolean(req.body?.pinned),
        created_at: now,
        updated_at: now,
      },
    });
  });

  router.patch('/notes/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM notes WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    const title = req.body?.title !== undefined ? String(req.body.title).trim() : String(existing.title);
    const content = req.body?.content !== undefined ? String(req.body.content) : String(existing.content);
    const pinned = req.body?.pinned !== undefined ? Number(Boolean(req.body.pinned)) : Number(existing.pinned);
    const now = new Date().toISOString();
    db.prepare('UPDATE notes SET title = ?, content = ?, pinned = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
      title,
      content,
      pinned,
      now,
      req.params.id,
      req.user!.id
    );
    res.json({
      note: {
        ...existing,
        title,
        content,
        pinned: Boolean(pinned),
        tags: JSON.parse(String(existing.tags || '[]')),
        updated_at: now,
      },
    });
  });

  router.delete('/notes/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Note not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/shopping-lists', requireAuth, (req: AuthRequest, res) => {
    const title = String(req.body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Shopping list title is required.' });
      return;
    }
    const db = getDb();
    const listId = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare('INSERT INTO shopping_lists (id, user_id, title, created_at) VALUES (?, ?, ?, ?)').run(listId, req.user!.id, title, now);
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const createdItems: Array<Record<string, unknown>> = [];
    const ins = db.prepare('INSERT INTO shopping_list_items (id, list_id, name, quantity, checked) VALUES (?, ?, ?, ?, 0)');
    for (const rawItem of items) {
      const name = typeof rawItem === 'string' ? rawItem.trim() : String((rawItem as { name?: string })?.name || '').trim();
      const quantity = typeof rawItem === 'object' && rawItem ? String((rawItem as { quantity?: string })?.quantity || '1') : '1';
      if (name) {
        const iid = crypto.randomUUID();
        ins.run(iid, listId, name, quantity);
        createdItems.push({ id: iid, list_id: listId, name, quantity, checked: false });
      }
    }
    res.status(201).json({ shoppingList: { id: listId, user_id: req.user!.id, title, created_at: now, items: createdItems } });
  });

  router.delete('/shopping-lists/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    db.prepare('DELETE FROM shopping_lists WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  router.post('/shopping-lists/:id/items', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const list = db.prepare('SELECT id FROM shopping_lists WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!list) {
      res.status(404).json({ error: 'Shopping list not found.' });
      return;
    }
    const name = String(req.body?.name || '').trim();
    const quantity = String(req.body?.quantity || '1').trim();
    if (!name) {
      res.status(400).json({ error: 'Item name is required.' });
      return;
    }
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO shopping_list_items (id, list_id, name, quantity, checked) VALUES (?, ?, ?, ?, 0)').run(
      id,
      req.params.id,
      name,
      quantity || '1'
    );
    res.status(201).json({ item: { id, list_id: req.params.id, name, quantity: quantity || '1', checked: false } });
  });

  router.patch('/shopping-items/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT i.* FROM shopping_list_items i
        JOIN shopping_lists l ON l.id = i.list_id
        WHERE i.id = ? AND l.user_id = ?
      `)
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Shopping item not found.' });
      return;
    }
    const checked = req.body?.checked !== undefined ? Number(Boolean(req.body.checked)) : Number(row.checked);
    db.prepare('UPDATE shopping_list_items SET checked = ? WHERE id = ?').run(checked, req.params.id);
    res.json({ item: { ...row, checked: Boolean(checked) } });
  });

  router.delete('/shopping-items/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT i.id FROM shopping_list_items i
        JOIN shopping_lists l ON l.id = i.list_id
        WHERE i.id = ? AND l.user_id = ?
      `)
      .get(req.params.id, req.user!.id);
    if (!row) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    db.prepare('DELETE FROM shopping_list_items WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // SUPPORT MESSAGING (USER SIDE)
  // ---------------------------------------------------------------------------
  router.post('/conversations', requireAuth, (req: AuthRequest, res) => {
    const subject = String(req.body?.subject || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!subject || !body) {
      res.status(400).json({ error: 'Subject and initial message are required.' });
      return;
    }
    const db = getDb();
    const convId = crypto.randomUUID();
    const msgId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO conversations (id, user_id, subject, status, created_at, updated_at)
      VALUES (?, ?, ?, 'open', ?, ?)
    `).run(convId, req.user!.id, subject, now, now);

    db.prepare(`
      INSERT INTO messages (id, conversation_id, sender_id, sender_role, body, attachment_name, is_read, created_at)
      VALUES (?, ?, ?, 'user', ?, ?, 0, ?)
    `).run(msgId, convId, req.user!.id, body, req.body?.attachment_name ? String(req.body.attachment_name) : null, now);

    res.status(201).json({
      conversation: db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId),
    });
  });

  router.get('/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    if (conv.user_id !== req.user!.id && req.user!.role !== 'super_admin') {
      res.status(403).json({ error: 'Access denied to this conversation.' });
      return;
    }

    const messages = db
      .prepare(`
        SELECT m.*, p.full_name as sender_name
        FROM messages m
        JOIN profiles p ON p.id = m.sender_id
        WHERE m.conversation_id = ?
        ORDER BY m.created_at ASC
      `)
      .all(req.params.id) as Array<Record<string, unknown>>;

    res.json({
      conversation: conv,
      messages: messages.map((m) => ({ ...m, is_read: Boolean(m.is_read) })),
    });
  });

  router.post('/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const conv = db.prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?').get(req.params.id, req.user!.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const body = String(req.body?.body || '').trim();
    if (!body) {
      res.status(400).json({ error: 'Message body is required.' });
      return;
    }
    const now = new Date().toISOString();
    const msgId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO messages (id, conversation_id, sender_id, sender_role, body, attachment_name, is_read, created_at)
      VALUES (?, ?, ?, 'user', ?, ?, 0, ?)
    `).run(msgId, req.params.id, req.user!.id, body, req.body?.attachment_name ? String(req.body.attachment_name) : null, now);
    db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now, req.params.id);

    res.status(201).json({
      message: {
        id: msgId,
        conversation_id: req.params.id,
        sender_id: req.user!.id,
        sender_role: 'user',
        sender_name: req.user!.full_name,
        body,
        attachment_name: req.body?.attachment_name ? String(req.body.attachment_name) : null,
        is_read: false,
        created_at: now,
      },
    });
  });

  // ---------------------------------------------------------------------------
  // AI PERSONAL ASSISTANT (SERVER-SIDE ONLY)
  // ---------------------------------------------------------------------------
  router.get('/ai/status', requireAuth, (_req, res) => {
    res.json({
      configured: aiProvider.isConfigured(),
      enabledByPlatform: getSetting('ai_assistant_enabled', 'true') === 'true',
      provider: aiProvider.name,
      model: aiProvider.model,
    });
  });

  router.post('/ai/chat', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
    if (getSetting('ai_assistant_enabled', 'true') !== 'true') {
      res.status(503).json({ error: 'AI Personal Assistant is currently paused by the platform administrator.' });
      return;
    }

    const prompt = String(req.body?.prompt || '').trim();
    const allowDocumentSearch = Boolean(req.body?.allowDocumentSearch);
    if (!prompt) {
      res.status(400).json({ error: 'Please enter a message for the assistant.' });
      return;
    }

    if (!aiProvider.isConfigured()) {
      res.status(503).json({
        configured: false,
        provider: aiProvider.name,
        model: aiProvider.model,
        error: 'AI credentials are not configured on the server.',
        reply: 'AI credentials are not configured yet. Add GEMINI_API_KEY in server Secrets to enable natural-language assistance.',
        proposedActions: [],
        referencedDocuments: [],
      });
      return;
    }

    const db = getDb();
    const uid = req.user!.id;
    const todayIso = new Date().toISOString().slice(0, 10);
    const monthPrefix = todayIso.slice(0, 7);

    const tasksSummary = db
      .prepare('SELECT id, title, status, priority, due_date FROM tasks WHERE user_id = ? ORDER BY due_date ASC LIMIT 25')
      .all(uid) as AiUserContext['tasksSummary'];
    const eventsSummary = db
      .prepare('SELECT title, start_time, location FROM events WHERE user_id = ? ORDER BY start_time ASC LIMIT 15')
      .all(uid) as AiUserContext['eventsSummary'];
    const billsSummary = db
      .prepare('SELECT name, amount, due_date, status FROM bills WHERE user_id = ? ORDER BY due_date ASC LIMIT 15')
      .all(uid) as AiUserContext['billsSummary'];
    const monthlyExpRow = db
      .prepare('SELECT COALESCE(SUM(amount), 0) as total FROM expense_records WHERE user_id = ? AND expense_date LIKE ?')
      .get(uid, `${monthPrefix}%`) as { total: number };
    const monthlyIncRow = db
      .prepare('SELECT COALESCE(SUM(amount), 0) as total FROM income_records WHERE user_id = ? AND received_date LIKE ?')
      .get(uid, `${monthPrefix}%`) as { total: number };
    const documentsSummary = db
      .prepare('SELECT id, title, category, expiration_date FROM documents WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
      .all(uid) as AiUserContext['documentsSummary'];
    const notesSummary = db
      .prepare('SELECT title, note_type, category FROM notes WHERE user_id = ? ORDER BY updated_at DESC LIMIT 15')
      .all(uid) as AiUserContext['notesSummary'];

    try {
      const reply = await aiProvider.respond(
        prompt,
        {
          fullName: req.user!.full_name,
          currency: req.user!.currency,
          todayIso,
          tasksSummary,
          eventsSummary,
          billsSummary,
          monthlyExpensesTotal: monthlyExpRow.total,
          monthlyIncomeTotal: monthlyIncRow.total,
          documentsSummary,
          notesSummary,
        },
        allowDocumentSearch
      );
      res.json(reply);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI provider request failed.';
      console.error('AI provider error:', err);
      res.status(502).json({ error: msg });
    }
  });

  router.post('/ai/confirm-action', requireAuth, (req: AuthRequest, res) => {
    const actionType = String(req.body?.actionType || '');
    const payload = (req.body?.payload || {}) as Record<string, unknown>;
    const db = getDb();
    const now = new Date().toISOString();
    const uid = req.user!.id;

    if (actionType === 'create_task') {
      const title = String(payload.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Task title missing.' });
        return;
      }
      const id = crypto.randomUUID();
      db.prepare(`
        INSERT INTO tasks (id, user_id, title, description, status, priority, category, labels, due_date, recurrence, created_at, updated_at)
        VALUES (?, ?, ?, '', 'todo', ?, ?, '["AI Assisted"]', ?, 'none', ?, ?)
      `).run(
        id,
        uid,
        title,
        ['low', 'medium', 'high', 'urgent'].includes(String(payload.priority)) ? String(payload.priority) : 'medium',
        String(payload.category || 'Personal'),
        payload.dueDate ? String(payload.dueDate).slice(0, 10) : now.slice(0, 10),
        now,
        now
      );
      res.json({ ok: true, createdType: 'task', id });
      return;
    }

    if (actionType === 'create_reminder') {
      const title = String(payload.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Reminder title missing.' });
        return;
      }
      const id = crypto.randomUUID();
      db.prepare(`
        INSERT INTO reminders (id, user_id, title, notes, remind_at, type, completed, recurrence, created_at)
        VALUES (?, ?, ?, 'Created via EverydayOS Assistant', ?, 'custom', 0, 'none', ?)
      `).run(id, uid, title, String(payload.startTime || `${now.slice(0, 10)}T09:00:00`), now);
      res.json({ ok: true, createdType: 'reminder', id });
      return;
    }

    if (actionType === 'create_shopping_list') {
      const title = String(payload.title || 'Shopping List').trim();
      const items = Array.isArray(payload.items) ? payload.items : [];
      const listId = crypto.randomUUID();
      db.prepare('INSERT INTO shopping_lists (id, user_id, title, created_at) VALUES (?, ?, ?, ?)').run(listId, uid, title, now);
      const ins = db.prepare('INSERT INTO shopping_list_items (id, list_id, name, quantity, checked) VALUES (?, ?, ?, ?, 0)');
      for (const item of items) {
        const name = String(item || '').trim();
        if (name) ins.run(crypto.randomUUID(), listId, name, '1');
      }
      res.json({ ok: true, createdType: 'shopping_list', id: listId });
      return;
    }

    if (actionType === 'record_expense') {
      const title = String(payload.title || '').trim();
      const amount = validatePositiveAmount(payload.amount);
      if (!title || amount === null) {
        res.status(400).json({ error: 'Expense title and positive amount required.' });
        return;
      }
      const id = crypto.randomUUID();
      db.prepare(`
        INSERT INTO expense_records (id, user_id, title, amount, category, expense_date, notes, recurring, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Recorded via EverydayOS Assistant', 0, ?)
      `).run(id, uid, title, amount, String(payload.category || 'General'), now.slice(0, 10), now);
      res.json({ ok: true, createdType: 'expense', id });
      return;
    }

    if (actionType === 'create_appointment') {
      const title = String(payload.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Appointment title missing.' });
        return;
      }
      const id = crypto.randomUUID();
      db.prepare(`
        INSERT INTO appointments (id, user_id, title, with_person, location, description, start_time, duration_minutes, status, reminder_minutes, created_at)
        VALUES (?, ?, ?, '', ?, 'Scheduled via EverydayOS Assistant', ?, 30, 'scheduled', 30, ?)
      `).run(id, uid, title, String(payload.location || ''), String(payload.startTime || `${now.slice(0, 10)}T10:00:00`), now);
      res.json({ ok: true, createdType: 'appointment', id });
      return;
    }

    res.status(400).json({ error: 'Unsupported action type.' });
  });

  // ---------------------------------------------------------------------------
  // GCASH-ONLY PAYMENTS (09650967695)
  // ---------------------------------------------------------------------------
  router.get('/payments', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const payments = db
      .prepare('SELECT * FROM payment_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(req.user!.id);
    res.json({
      payments,
      paymentMethod: {
        method: 'GCash' as const,
        gcashNumber: OFFICIAL_GCASH_NUMBER,
        accountName: getSetting('gcash_account_name', 'KingsDev'),
        exclusive: true,
      },
    });
  });

  router.post('/payments/gcash', requireAuth, (req: AuthRequest, res) => {
    const method = String(req.body?.method || 'GCash').trim().toLowerCase();
    if (method !== 'gcash') {
      res.status(400).json({ error: `Only GCash (${OFFICIAL_GCASH_NUMBER}) is accepted for payments.` });
      return;
    }

    const referenceNumber = validateGcashReference(String(req.body?.referenceNumber || ''));
    if (!referenceNumber) {
      res.status(400).json({ error: 'Please enter a valid GCash Reference Number (6-40 alphanumeric characters).' });
      return;
    }

    const senderNumber = normalizePhMobile(String(req.body?.senderNumber || ''));
    if (!senderNumber) {
      res.status(400).json({ error: 'Please enter a valid Philippine GCash mobile number (e.g., 09XXXXXXXXX).' });
      return;
    }

    const amount = validatePositiveAmount(req.body?.amount);
    if (amount === null || amount > 1000000) {
      res.status(400).json({ error: 'Please enter a valid PHP payment amount.' });
      return;
    }

    const planSlug = req.body?.planSlug === 'free' ? 'free' : 'premium';
    const notes = String(req.body?.notes || '').trim().slice(0, 300);

    const db = getDb();
    const plan = db.prepare('SELECT slug, name, price_monthly FROM subscription_plans WHERE slug = ?').get(planSlug) as
      | { slug: string; name: string; price_monthly: number | null }
      | undefined;
    if (!plan) {
      res.status(404).json({ error: 'Selected plan was not found.' });
      return;
    }
    if (plan.price_monthly !== null && amount < plan.price_monthly) {
      res.status(400).json({
        error: `Amount must be at least PHP ${plan.price_monthly.toFixed(2)} for ${plan.name}.`,
      });
      return;
    }

    const duplicate = db
      .prepare('SELECT id FROM payment_records WHERE UPPER(provider_reference) = ?')
      .get(referenceNumber);
    if (duplicate) {
      res.status(409).json({ error: 'This GCash Reference Number has already been submitted.' });
      return;
    }

    const sub = db.prepare('SELECT id FROM subscriptions WHERE user_id = ?').get(req.user!.id) as
      | { id: string }
      | undefined;

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO payment_records (
        id, user_id, subscription_id, plan_slug, provider, provider_reference,
        sender_number, amount, currency, status, notes, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PHP', 'pending_verification', ?, ?)
    `).run(
      id,
      req.user!.id,
      sub?.id ?? null,
      planSlug,
      `GCash (${OFFICIAL_GCASH_NUMBER})`,
      referenceNumber,
      senderNumber,
      amount,
      notes,
      now
    );

    db.prepare(`
      INSERT INTO notifications (id, user_id, title, body, category, is_read, created_at)
      VALUES (?, ?, ?, ?, 'bill', 0, ?)
    `).run(
      crypto.randomUUID(),
      req.user!.id,
      'GCash Payment Submitted',
      `Ref #${referenceNumber} (PHP ${amount.toFixed(2)}) sent to GCash ${OFFICIAL_GCASH_NUMBER} is awaiting owner verification.`,
      now
    );

    recordAuditLog(
      req.user!.id,
      req.user!.email,
      'GCASH_PAYMENT_SUBMITTED',
      'payment_record',
      id,
      `Ref=${referenceNumber}, Amount=PHP ${amount.toFixed(2)}, Sender=${senderNumber}`
    );

    const payment = db.prepare('SELECT * FROM payment_records WHERE id = ?').get(id);
    res.status(201).json({ payment });
  });

  return router;
}
