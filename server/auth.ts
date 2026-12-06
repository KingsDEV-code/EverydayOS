import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from './db.ts';
import type { AccountStatus, CurrencyCode, UserRole } from '../src/types/everyday';

export interface AuthenticatedUser {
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

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  authMethod?: 'bearer' | 'cookie';
  sessionTokenHash?: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createSession(userId: string, userAgent: string = ''): { token: string; expiresAt: string } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, user_agent, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), userId, tokenHash, userAgent.slice(0, 200), expires.toISOString(), now.toISOString());

  db.prepare(`UPDATE profiles SET last_login_at = ? WHERE id = ?`).run(now.toISOString(), userId);

  return { token, expiresAt: expires.toISOString() };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `eos_session=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=604800',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = ['eos_session=', 'HttpOnly', 'Path=/', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let rawToken: string | null = null;
  let authMethod: 'bearer' | 'cookie' = 'bearer';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
    authMethod = 'bearer';
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.eos_session) {
      rawToken = cookies.eos_session;
      authMethod = 'cookie';
    }
  }

  if (!rawToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  // CSRF defense on cookie-authenticated mutations
  if (authMethod === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const xrw = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    let originMatchesHost = false;
    if (origin && host) {
      try {
        originMatchesHost = new URL(origin).host === host;
      } catch {
        originMatchesHost = false;
      }
    }
    if (xrw !== 'EverydayOS' && !originMatchesHost) {
      res.status(403).json({ error: 'Request verification failed.' });
      return;
    }
  }

  const tokenHash = hashToken(rawToken);
  const db = getDb();
  const row = db
    .prepare(`
      SELECT
        p.id, p.email, p.full_name, p.avatar_url, p.bio, p.timezone, p.currency,
        p.status, p.email_verified, p.is_demo, p.plan_slug, p.created_at, p.updated_at, p.last_login_at,
        COALESCE(r.role, 'user') as role,
        s.expires_at
      FROM sessions s
      JOIN profiles p ON p.id = s.user_id
      LEFT JOIN user_roles r ON r.user_id = p.id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as (Record<string, unknown> & { expires_at: string }) | undefined;

  if (!row) {
    res.status(401).json({ error: 'Session is invalid or expired.' });
    return;
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  if (row.status === 'suspended') {
    res.status(403).json({ error: 'Your account is suspended. Contact platform support.' });
    return;
  }

  req.user = {
    id: String(row.id),
    email: String(row.email),
    full_name: String(row.full_name),
    avatar_url: row.avatar_url ? String(row.avatar_url) : null,
    bio: row.bio ? String(row.bio) : '',
    timezone: String(row.timezone),
    currency: String(row.currency) as CurrencyCode,
    role: String(row.role) as UserRole,
    status: String(row.status) as AccountStatus,
    email_verified: Boolean(row.email_verified),
    is_demo: Boolean(row.is_demo),
    plan_slug: (String(row.plan_slug) === 'premium' ? 'premium' : 'free'),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    last_login_at: row.last_login_at ? String(row.last_login_at) : null,
  };
  req.authMethod = authMethod;
  req.sessionTokenHash = tokenHash;
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'super_admin') {
    res.status(403).json({ error: 'Super administrator permissions required.' });
    return;
  }
  next();
}

export function recordAuditLog(
  actorId: string,
  actorEmail: string,
  action: string,
  targetType: string,
  targetId: string,
  details: string = ''
): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO audit_logs (id, actor_id, actor_email, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), actorId, actorEmail, action, targetType, targetId, details, new Date().toISOString());
}

const rateBuckets = new Map<string, number[]>();

export function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl || req.path}`;
    const now = Date.now();
    const history = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    history.push(now);
    rateBuckets.set(key, history);
    next();
  };
}
