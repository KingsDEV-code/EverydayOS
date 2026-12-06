import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { getDb, VAULT_DIR } from './db.ts';
import {
  createRateLimiter,
  createSession,
  recordAuditLog,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import { OFFICIAL_GCASH_NUMBER } from '../src/utils/everyday';

const adminAuthLimiter = createRateLimiter(20, 60 * 1000);
const OWNER_USERNAME_DEFAULT = 'kingsdev';
const OWNER_EMAIL_INTERNAL = 'kingsdev@everydayos.local';
// Salted scrypt hash for server-side verification when ADMIN_PASSWORD env override is unset.
const OWNER_PASSWORD_HASH =
  '3aa1daf841d8d528b8c3dc79f2dd291b:047a1ce9762d23267a4a3c109967bed1e39795c926b2b06ed6af5dcc15cea3891d26c5e652e3fe362f4e163dce56a52cb9fb840c5d424eb5d355870514a948fe';

function safeStringCompare(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function createAdminRouter(): express.Router {
  const router = express.Router();

  router.get('/bootstrap-status', (_req, res) => {
    const db = getDb();
    const row = db.prepare(`SELECT COUNT(*) as cnt FROM user_roles WHERE role = 'super_admin'`).get() as { cnt: number };
    res.json({
      hasSuperAdmin: row.cnt > 0,
      ownerOnly: true,
      claimOpen: false,
    });
  });

  // Owner-only Super Admin authentication (username + password)
  router.post('/login', adminAuthLimiter, (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      res.status(400).json({ error: 'Administrator username and password are required.' });
      return;
    }

    const expectedUsername = (process.env.ADMIN_USERNAME || OWNER_USERNAME_DEFAULT).trim();
    const envPassword = process.env.ADMIN_PASSWORD;

    const usernameMatches = safeStringCompare(username.toLowerCase(), expectedUsername.toLowerCase());
    const passwordMatches =
      envPassword && envPassword.length > 0
        ? safeStringCompare(password, envPassword)
        : verifyPassword(password, OWNER_PASSWORD_HASH);

    if (!usernameMatches || !passwordMatches) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    const db = getDb();
    const now = new Date().toISOString();
    const existingProfile = db.prepare('SELECT id FROM profiles WHERE email = ?').get(OWNER_EMAIL_INTERNAL) as
      | { id: string }
      | undefined;

    let adminUserId: string;
    if (existingProfile) {
      adminUserId = existingProfile.id;
      db.prepare(`UPDATE profiles SET status = 'active', updated_at = ? WHERE id = ?`).run(now, adminUserId);
      db.prepare(`
        INSERT INTO user_roles (id, user_id, role, assigned_at)
        VALUES (?, ?, 'super_admin', ?)
        ON CONFLICT(user_id) DO UPDATE SET role = 'super_admin', assigned_at = excluded.assigned_at
      `).run(crypto.randomUUID(), adminUserId, now);
    } else {
      adminUserId = crypto.randomUUID();
      db.prepare(`
        INSERT INTO profiles (id, email, password_hash, full_name, avatar_url, timezone, currency, status, email_verified, is_demo, plan_slug, created_at, updated_at)
        VALUES (?, ?, ?, 'KingsDev (Owner)', '/src/assets/images/avatar_admin_owner_1796527141208.jpg', 'Asia/Manila', 'PHP', 'active', 1, 0, 'premium', ?, ?)
      `).run(adminUserId, OWNER_EMAIL_INTERNAL, OWNER_PASSWORD_HASH, now, now);

      db.prepare(`INSERT INTO user_roles (id, user_id, role, assigned_at) VALUES (?, ?, 'super_admin', ?)`).run(
        crypto.randomUUID(),
        adminUserId,
        now
      );
      db.prepare(`INSERT INTO user_preferences (user_id) VALUES (?)`).run(adminUserId);
      db.prepare(`
        INSERT INTO subscriptions (id, user_id, plan_slug, status, promotional_note, started_at)
        VALUES (?, ?, 'premium', 'active', 'Platform Owner', ?)
      `).run(crypto.randomUUID(), adminUserId, now);
    }

    const { token } = createSession(adminUserId, req.headers['user-agent'] || '');
    setSessionCookie(req, res, token);

    recordAuditLog(adminUserId, OWNER_EMAIL_INTERNAL, 'OWNER_ADMIN_LOGIN', 'session', adminUserId, `Owner ${expectedUsername} signed into Admin Portal.`);

    const profile = db
      .prepare(`
        SELECT p.id, p.email, p.full_name, p.avatar_url, p.bio, p.timezone, p.currency, p.status, p.email_verified, p.is_demo, p.plan_slug, p.created_at, p.updated_at, p.last_login_at, r.role
        FROM profiles p JOIN user_roles r ON r.user_id = p.id
        WHERE p.id = ?
      `)
      .get(adminUserId) as Record<string, unknown>;

    res.json({
      token,
      user: {
        ...profile,
        email_verified: Boolean(profile.email_verified),
        is_demo: Boolean(profile.is_demo),
      },
    });
  });

  // Public self-claim is disabled: only the configured owner credentials grant admin access.
  router.post('/claim', adminAuthLimiter, (_req, res) => {
    res.status(403).json({
      error: 'Admin access is restricted strictly to the platform owner account.',
    });
  });

  // Protected Super Admin routes — strictly server-side verified
  router.use(requireAuth, requireAdmin);

  router.get('/overview', (_req, res) => {
    const db = getDb();
    const totalUsers = (db.prepare('SELECT COUNT(*) as cnt FROM profiles').get() as { cnt: number }).cnt;
    const activeUsers = (db.prepare(`SELECT COUNT(*) as cnt FROM profiles WHERE status = 'active'`).get() as { cnt: number }).cnt;
    const suspendedUsers = (db.prepare(`SELECT COUNT(*) as cnt FROM profiles WHERE status = 'suspended'`).get() as { cnt: number }).cnt;
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const newRegistrations = (db.prepare('SELECT COUNT(*) as cnt FROM profiles WHERE created_at >= ?').get(sevenDaysAgo) as { cnt: number }).cnt;

    const freeCount = (db.prepare(`SELECT COUNT(*) as cnt FROM profiles WHERE plan_slug = 'free'`).get() as { cnt: number }).cnt;
    const premiumCount = (db.prepare(`SELECT COUNT(*) as cnt FROM profiles WHERE plan_slug = 'premium'`).get() as { cnt: number }).cnt;
    const storageBytes = (db.prepare('SELECT COALESCE(SUM(file_size), 0) as total FROM documents').get() as { total: number }).total;
    const totalDocumentsCount = (db.prepare('SELECT COUNT(*) as cnt FROM documents').get() as { cnt: number }).cnt;
    const openSupport = (db.prepare(`SELECT COUNT(*) as cnt FROM conversations WHERE status != 'resolved'`).get() as { cnt: number }).cnt;
    const activeSessions = (db.prepare('SELECT COUNT(*) as cnt FROM sessions WHERE expires_at > ?').get(new Date().toISOString()) as { cnt: number }).cnt;
    const paymentRecordsCount = (db.prepare('SELECT COUNT(*) as cnt FROM payment_records').get() as { cnt: number }).cnt;
    const pendingPaymentsCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM payment_records WHERE status = 'pending_verification'`).get() as { cnt: number }
    ).cnt;

    const settingsRows = db.prepare('SELECT key, value FROM platform_settings').all() as Array<{ key: string; value: string }>;
    const settings: Record<string, string> = {};
    for (const s of settingsRows) settings[s.key] = s.value;

    res.json({
      metrics: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        newRegistrations,
        freeCount,
        premiumCount,
        storageBytes,
        totalDocumentsCount,
        openSupport,
        activeSessions,
        paymentRecordsCount,
        pendingPaymentsCount,
        paymentConfigured: true,
        gcashNumber: OFFICIAL_GCASH_NUMBER,
      },
      settings,
    });
  });

  router.get('/users', (req, res) => {
    const db = getDb();
    const q = String(req.query.q || '').trim().toLowerCase();
    const statusFilter = String(req.query.status || 'all');

    // Privacy check: Admin NEVER receives users' private notes, tasks, finance records, or documents!
    let sql = `
      SELECT
        p.id, p.email, p.full_name, p.status, p.email_verified, p.is_demo, p.plan_slug,
        p.timezone, p.currency, p.created_at, p.last_login_at,
        COALESCE(r.role, 'user') as role,
        (SELECT COUNT(*) FROM sessions s WHERE s.user_id = p.id AND s.expires_at > ?) as active_sessions
      FROM profiles p
      LEFT JOIN user_roles r ON r.user_id = p.id
      WHERE 1=1
    `;
    const params: Array<string> = [new Date().toISOString()];

    if (q) {
      sql += ' AND (LOWER(p.email) LIKE ? OR LOWER(p.full_name) LIKE ?)';
      params.push(`%${q}%`, `%${q}%`);
    }
    if (statusFilter !== 'all') {
      sql += ' AND p.status = ?';
      params.push(statusFilter);
    }
    sql += ' ORDER BY p.created_at DESC';

    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    res.json({
      users: rows.map((u) => ({
        ...u,
        email_verified: Boolean(u.email_verified),
        is_demo: Boolean(u.is_demo),
      })),
    });
  });

  router.patch('/users/:id', (req: AuthRequest, res) => {
    const db = getDb();
    const target = db
      .prepare(`
        SELECT p.id, p.email, p.status, p.plan_slug, COALESCE(r.role, 'user') as role
        FROM profiles p LEFT JOIN user_roles r ON r.user_id = p.id
        WHERE p.id = ?
      `)
      .get(req.params.id) as { id: string; email: string; status: string; plan_slug: string; role: string } | undefined;

    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const now = new Date().toISOString();
    const changes: string[] = [];

    if (req.body?.status && ['active', 'suspended'].includes(String(req.body.status))) {
      if (target.id === req.user!.id && req.body.status === 'suspended') {
        res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
        return;
      }
      const nextStatus = String(req.body.status);
      db.prepare('UPDATE profiles SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, now, target.id);
      if (nextStatus === 'suspended') {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(target.id);
      }
      changes.push(`status: ${target.status} -> ${nextStatus}`);
    }

    if (req.body?.role && ['user', 'super_admin'].includes(String(req.body.role))) {
      const nextRole = String(req.body.role);
      if (nextRole === 'super_admin' && target.email !== OWNER_EMAIL_INTERNAL) {
        res.status(403).json({ error: 'Super Administrator privileges are locked exclusively to the platform owner account.' });
        return;
      }
      if (target.id === req.user!.id && nextRole !== 'super_admin') {
        res.status(400).json({ error: 'You cannot revoke your own Super Administrator role.' });
        return;
      }
      db.prepare(`
        INSERT INTO user_roles (id, user_id, role, assigned_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, assigned_at = excluded.assigned_at
      `).run(crypto.randomUUID(), target.id, nextRole, now);
      changes.push(`role: ${target.role} -> ${nextRole}`);
    }

    if (req.body?.plan_slug && ['free', 'premium'].includes(String(req.body.plan_slug))) {
      const nextPlan = String(req.body.plan_slug);
      db.prepare('UPDATE profiles SET plan_slug = ?, updated_at = ? WHERE id = ?').run(nextPlan, now, target.id);
      db.prepare(`
        INSERT INTO subscriptions (id, user_id, plan_slug, status, promotional_note, started_at)
        VALUES (?, ?, ?, 'active', ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET plan_slug = excluded.plan_slug, promotional_note = excluded.promotional_note
      `).run(crypto.randomUUID(), target.id, nextPlan, String(req.body?.promotional_note || 'Admin assigned'), now);
      changes.push(`plan: ${target.plan_slug} -> ${nextPlan}`);
    }

    if (changes.length > 0) {
      recordAuditLog(req.user!.id, req.user!.email, 'ADMIN_UPDATED_USER', 'profile', target.id, `${target.email}: ${changes.join(', ')}`);
    }

    res.json({ ok: true });
  });

  router.delete('/users/:id', (req: AuthRequest, res) => {
    if (req.params.id === req.user!.id) {
      res.status(400).json({ error: 'Cannot delete the active administrator account.' });
      return;
    }
    const db = getDb();
    const target = db.prepare('SELECT id, email, is_demo FROM profiles WHERE id = ?').get(req.params.id) as
      | { id: string; email: string; is_demo: number }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.is_demo) {
      res.status(400).json({ error: 'Built-in demo workspace cannot be deleted.' });
      return;
    }

    const userVaultDir = path.resolve(VAULT_DIR, target.id);
    if (userVaultDir.startsWith(VAULT_DIR + path.sep) && fs.existsSync(userVaultDir)) {
      fs.rmSync(userVaultDir, { recursive: true, force: true });
    }

    db.prepare('DELETE FROM profiles WHERE id = ?').run(target.id);
    recordAuditLog(req.user!.id, req.user!.email, 'ADMIN_DELETED_USER', 'profile', target.id, `Deleted account ${target.email}`);
    res.json({ ok: true });
  });

  // Subscription Plans & GCash-Only Payments (09650967695)
  router.get('/plans', (_req, res) => {
    const db = getDb();
    const plans = (db.prepare('SELECT * FROM subscription_plans').all() as Array<Record<string, unknown>>).map((p) => ({
      ...p,
      ai_enabled: Boolean(p.ai_enabled),
      advanced_finance: Boolean(p.advanced_finance),
      features: JSON.parse(String(p.features || '[]')),
      active: Boolean(p.active),
    }));
    const payments = db
      .prepare(`
        SELECT pr.*, p.email as user_email, p.full_name as user_name
        FROM payment_records pr
        JOIN profiles p ON p.id = pr.user_id
        ORDER BY pr.created_at DESC
        LIMIT 100
      `)
      .all();
    res.json({
      plans,
      payments,
      paymentConfigured: true,
      gcashNumber: OFFICIAL_GCASH_NUMBER,
    });
  });

  router.patch('/payments/:id', (req: AuthRequest, res) => {
    const status = String(req.body?.status || '').trim();
    if (!['approved', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'Payment status must be approved or rejected.' });
      return;
    }

    const db = getDb();
    const payment = db
      .prepare(`
        SELECT pr.*, p.email as user_email
        FROM payment_records pr
        JOIN profiles p ON p.id = pr.user_id
        WHERE pr.id = ?
      `)
      .get(req.params.id) as
      | {
          id: string;
          user_id: string;
          user_email: string;
          plan_slug: string;
          provider_reference: string;
          amount: number;
          status: string;
          notes: string;
        }
      | undefined;

    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }

    const now = new Date().toISOString();
    const notes = req.body?.notes !== undefined ? String(req.body.notes).trim().slice(0, 300) : payment.notes;

    db.prepare(`
      UPDATE payment_records
      SET status = ?, notes = ?, reviewed_at = ?, reviewed_by = ?
      WHERE id = ?
    `).run(status, notes, now, req.user!.id, payment.id);

    if (status === 'approved') {
      const targetPlan = payment.plan_slug === 'free' ? 'free' : 'premium';
      db.prepare('UPDATE profiles SET plan_slug = ?, updated_at = ? WHERE id = ?').run(targetPlan, now, payment.user_id);
      db.prepare(`
        INSERT INTO subscriptions (id, user_id, plan_slug, status, promotional_note, started_at)
        VALUES (?, ?, ?, 'active', ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET plan_slug = excluded.plan_slug, status = 'active', promotional_note = excluded.promotional_note
      `).run(crypto.randomUUID(), payment.user_id, targetPlan, `GCash Verified (${payment.provider_reference})`, now);

      db.prepare(`
        INSERT INTO notifications (id, user_id, title, body, category, is_read, created_at)
        VALUES (?, ?, ?, ?, 'system', 0, ?)
      `).run(
        crypto.randomUUID(),
        payment.user_id,
        'GCash Payment Approved',
        `Your GCash payment (Ref #${payment.provider_reference}, PHP ${Number(payment.amount).toFixed(2)}) has been verified. EverydayOS Pro is now active.`,
        now
      );
    } else {
      db.prepare(`
        INSERT INTO notifications (id, user_id, title, body, category, is_read, created_at)
        VALUES (?, ?, ?, ?, 'system', 0, ?)
      `).run(
        crypto.randomUUID(),
        payment.user_id,
        'GCash Payment Declined',
        `Ref #${payment.provider_reference} could not be verified${notes ? `: ${notes}` : '. Please check your GCash receipt and resubmit.'}`,
        now
      );
    }

    recordAuditLog(
      req.user!.id,
      req.user!.email,
      status === 'approved' ? 'ADMIN_APPROVED_GCASH_PAYMENT' : 'ADMIN_REJECTED_GCASH_PAYMENT',
      'payment_record',
      payment.id,
      `${payment.user_email} · Ref=${payment.provider_reference} · PHP ${Number(payment.amount).toFixed(2)}`
    );

    res.json({ ok: true });
  });

  router.patch('/plans/:id', (req: AuthRequest, res) => {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM subscription_plans WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }

    const priceMonthly =
      req.body?.price_monthly === null || req.body?.price_monthly === ''
        ? null
        : Number(req.body.price_monthly);
    const maxDocsMb = Math.max(10, Number(req.body?.max_documents_mb ?? existing.max_documents_mb));
    const aiEnabled = req.body?.ai_enabled !== undefined ? Number(Boolean(req.body.ai_enabled)) : Number(existing.ai_enabled);
    const advancedFinance = req.body?.advanced_finance !== undefined ? Number(Boolean(req.body.advanced_finance)) : Number(existing.advanced_finance);
    const tagline = req.body?.tagline !== undefined ? String(req.body.tagline) : String(existing.tagline);

    db.prepare(`
      UPDATE subscription_plans
      SET price_monthly = ?, max_documents_mb = ?, ai_enabled = ?, advanced_finance = ?, tagline = ?
      WHERE id = ?
    `).run(priceMonthly, maxDocsMb, aiEnabled, advancedFinance, tagline, req.params.id);

    recordAuditLog(
      req.user!.id,
      req.user!.email,
      'ADMIN_UPDATED_PLAN',
      'subscription_plan',
      req.params.id,
      `Updated ${existing.slug}: storage=${maxDocsMb}MB, price=${priceMonthly ?? 'Unset'}`
    );

    res.json({ ok: true });
  });

  // Announcements
  router.get('/announcements', (_req, res) => {
    const db = getDb();
    const rows = (db.prepare('SELECT * FROM announcements ORDER BY created_at DESC').all() as Array<Record<string, unknown>>).map((a) => ({
      ...a,
      active: Boolean(a.active),
    }));
    res.json({ announcements: rows });
  });

  router.post('/announcements', (req: AuthRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    const severity = ['info', 'update', 'maintenance'].includes(String(req.body?.severity))
      ? String(req.body.severity)
      : 'info';
    if (!title || !body) {
      res.status(400).json({ error: 'Announcement title and message are required.' });
      return;
    }
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO announcements (id, title, body, severity, active, created_by, created_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `).run(id, title, body, severity, req.user!.id, now);

    recordAuditLog(req.user!.id, req.user!.email, 'ADMIN_CREATED_ANNOUNCEMENT', 'announcement', id, title);
    res.status(201).json({ announcement: { id, title, body, severity, active: true, created_by: req.user!.id, created_at: now } });
  });

  router.patch('/announcements/:id', (req: AuthRequest, res) => {
    const db = getDb();
    const active = Number(Boolean(req.body?.active));
    db.prepare('UPDATE announcements SET active = ? WHERE id = ?').run(active, req.params.id);
    recordAuditLog(req.user!.id, req.user!.email, 'ADMIN_TOGGLED_ANNOUNCEMENT', 'announcement', req.params.id, `active=${Boolean(active)}`);
    res.json({ ok: true });
  });

  router.delete('/announcements/:id', (req: AuthRequest, res) => {
    const db = getDb();
    db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id);
    recordAuditLog(req.user!.id, req.user!.email, 'ADMIN_DELETED_ANNOUNCEMENT', 'announcement', req.params.id, '');
    res.json({ ok: true });
  });

  // Support Queue Management
  router.get('/support', (_req, res) => {
    const db = getDb();
    const rows = db.prepare(`
      SELECT
        c.*, p.email as user_email, p.full_name as user_name,
        (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_role = 'user' AND m.is_read = 0) as unread_count
      FROM conversations c
      JOIN profiles p ON p.id = c.user_id
      ORDER BY c.updated_at DESC
    `).all();
    res.json({ conversations: rows });
  });

  router.post('/support/:id/reply', (req: AuthRequest, res) => {
    const db = getDb();
    const conv = db.prepare('SELECT id, user_id, subject FROM conversations WHERE id = ?').get(req.params.id) as
      | { id: string; user_id: string; subject: string }
      | undefined;
    if (!conv) {
      res.status(404).json({ error: 'Support conversation not found.' });
      return;
    }
    const body = String(req.body?.body || '').trim();
    if (!body) {
      res.status(400).json({ error: 'Reply message is required.' });
      return;
    }
    const now = new Date().toISOString();
    const msgId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO messages (id, conversation_id, sender_id, sender_role, body, is_read, created_at)
      VALUES (?, ?, ?, 'super_admin', ?, 0, ?)
    `).run(msgId, conv.id, req.user!.id, body, now);

    db.prepare(`UPDATE conversations SET status = 'in_review', updated_at = ? WHERE id = ?`).run(now, conv.id);
    db.prepare(`UPDATE messages SET is_read = 1 WHERE conversation_id = ? AND sender_role = 'user'`).run(conv.id);

    db.prepare(`
      INSERT INTO notifications (id, user_id, title, body, category, is_read, created_at)
      VALUES (?, ?, ?, ?, 'support', 0, ?)
    `).run(crypto.randomUUID(), conv.user_id, `Support Reply: ${conv.subject}`, body.slice(0, 140), now);

    recordAuditLog(req.user!.id, req.user!.email, 'ADMIN_REPLIED_SUPPORT', 'conversation', conv.id, conv.subject);
    res.status(201).json({ ok: true });
  });

  router.patch('/support/:id/status', (req: AuthRequest, res) => {
    const status = ['open', 'in_review', 'resolved'].includes(String(req.body?.status)) ? String(req.body.status) : 'open';
    const db = getDb();
    db.prepare('UPDATE conversations SET status = ?, updated_at = ? WHERE id = ?').run(status, new Date().toISOString(), req.params.id);
    recordAuditLog(req.user!.id, req.user!.email, 'ADMIN_UPDATED_SUPPORT_STATUS', 'conversation', req.params.id, `status=${status}`);
    res.json({ ok: true });
  });

  // Platform Settings
  router.patch('/settings', (req: AuthRequest, res) => {
    const db = getDb();
    const allowedKeys = ['allow_registrations', 'maintenance_mode', 'ai_assistant_enabled', 'retention_days', 'platform_name'];
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO platform_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
    const updated: string[] = [];
    for (const key of allowedKeys) {
      if (req.body?.[key] !== undefined) {
        const val = String(req.body[key]).slice(0, 120);
        stmt.run(key, val, now);
        updated.push(`${key}=${val}`);
      }
    }
    if (updated.length > 0) {
      recordAuditLog(req.user!.id, req.user!.email, 'ADMIN_UPDATED_SETTINGS', 'platform_settings', 'global', updated.join(', '));
    }
    res.json({ ok: true });
  });

  // Audit Logs
  router.get('/audit-logs', (_req, res) => {
    const db = getDb();
    const logs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200').all();
    res.json({ logs });
  });

  return router;
}
