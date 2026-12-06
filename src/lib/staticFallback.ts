import {
  normalizePhMobile,
  OFFICIAL_GCASH_NUMBER,
  validateEmail,
  validateGcashReference,
  validatePositiveAmount,
} from '../utils/everyday';
import type {
  Announcement,
  Appointment,
  AuditLog,
  Bill,
  Budget,
  CalendarEvent,
  Conversation,
  CurrencyCode,
  ExpenseRecord,
  IncomeRecord,
  NoteItem,
  NotificationItem,
  PaymentRecord,
  Profile,
  Reminder,
  SavingsGoal,
  ShoppingList,
  SubscriptionPlan,
  SupportMessage,
  Task,
  UserPreferences,
  VaultDocument,
} from '../types/everyday';

const STORAGE_KEY = 'eos_static_db_v1';
const OWNER_EMAIL_INTERNAL = 'kingsdev@everydayos.local';
// SHA-256 digest of salted owner credentials for static-host preview verification (no plaintext secret stored).
const OWNER_CREDENTIAL_DIGEST = 'f453951167590f0cc668b38beae571ad11443cc55b3d5da7f177f48675e4f7bd';

interface StoredProfile extends Profile {
  password_digest: string;
  verification_code: string | null;
}

interface StoredDoc extends VaultDocument {
  data_url: string;
}

interface StaticDb {
  profiles: StoredProfile[];
  preferences: Record<string, UserPreferences>;
  activeSessionUserId: string | null;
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
  documents: StoredDoc[];
  notes: NoteItem[];
  shoppingLists: ShoppingList[];
  conversations: Conversation[];
  messages: SupportMessage[];
  plans: SubscriptionPlan[];
  payments: PaymentRecord[];
  announcements: Announcement[];
  auditLogs: AuditLog[];
  settings: Record<string, string>;
  passwordResets: Record<string, { userId: string; email: string }>;
}

export class StaticApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Minimal pure-JS SHA-256 fallback for non-HTTPS plain-IP environments
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const utf8 = unescape(encodeURIComponent(input));
  const words: number[] = [];
  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] = (words[i >> 2] || 0) | (utf8.charCodeAt(i) << (24 - (i % 4) * 8));
  }
  const bitLen = utf8.length * 8;
  words[bitLen >> 5] = (words[bitLen >> 5] || 0) | (0x80 << (24 - (bitLen % 32)));
  words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));
  const w = new Array<number>(64);
  for (let i = 0; i < words.length; i += 16) {
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      if (t < 16) w[t] = words[i + t] || 0;
      else {
        const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
        const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

function createInitialDb(): StaticDb {
  return {
    profiles: [],
    preferences: {},
    activeSessionUserId: null,
    tasks: [],
    events: [],
    appointments: [],
    reminders: [],
    notifications: [],
    incomes: [],
    expenses: [],
    budgets: [],
    bills: [],
    savingsGoals: [],
    documents: [],
    notes: [],
    shoppingLists: [],
    conversations: [],
    messages: [],
    plans: [
      {
        id: 'plan_free',
        slug: 'free',
        name: 'Core Free',
        tagline: 'Essential daily tasks, calendar, notes, and private vault.',
        price_monthly: null,
        currency: 'PHP',
        max_documents_mb: 100,
        ai_enabled: true,
        advanced_finance: false,
        features: [
          'Unlimited personal tasks & subtasks',
          'Interactive calendar & reminders',
          'Personal notes & shopping lists',
          '100 MB encrypted private Document Vault',
          'Standard AI assistant queries',
        ],
        active: true,
      },
      {
        id: 'plan_premium',
        slug: 'premium',
        name: 'EverydayOS Pro',
        tagline: 'Expanded vault, advanced financial reporting, and priority AI.',
        price_monthly: null,
        currency: 'PHP',
        max_documents_mb: 5120,
        ai_enabled: true,
        advanced_finance: true,
        features: [
          '5 GB private Document Vault with expiry alerts',
          'Advanced monthly & yearly financial reports',
          'Priority AI assistant planning & scheduling',
          'Custom dashboard layouts & unlimited budgets',
          'Priority support channel',
        ],
        active: true,
      },
    ],
    payments: [],
    announcements: [],
    auditLogs: [],
    settings: {
      platform_name: 'EverydayOS',
      allow_registrations: 'true',
      maintenance_mode: 'false',
      ai_assistant_enabled: 'true',
      payment_gateway_enabled: 'true',
      payment_provider: `GCash Only (${OFFICIAL_GCASH_NUMBER})`,
      gcash_number: OFFICIAL_GCASH_NUMBER,
      gcash_account_name: 'KingsDev',
      retention_days: '30',
    },
    passwordResets: {},
  };
}

function loadDb(): StaticDb {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialDb();
    const parsed = JSON.parse(raw) as Partial<StaticDb>;
    const base = createInitialDb();
    return {
      ...base,
      ...parsed,
      plans: parsed.plans && parsed.plans.length > 0 ? parsed.plans : base.plans,
      settings: { ...base.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return createInitialDb();
  }
}

function saveDb(db: StaticDb): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota warnings on full storage
  }
}

function stripProfile(p: StoredProfile): Profile {
  const { password_digest: _pd, verification_code: _vc, ...safe } = p;
  return safe;
}

function defaultPrefs(userId: string): UserPreferences {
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

function requireUser(db: StaticDb): StoredProfile {
  const user = db.profiles.find((p) => p.id === db.activeSessionUserId);
  if (!user || user.status === 'suspended') {
    throw new StaticApiError('Authentication required.', 401);
  }
  return user;
}

function requireAdminUser(db: StaticDb): StoredProfile {
  const user = requireUser(db);
  if (user.role !== 'super_admin') {
    throw new StaticApiError('Super Administrator privileges required.', 403);
  }
  return user;
}

function addAudit(db: StaticDb, actor: StoredProfile, action: string, targetType: string, targetId: string, details: string): void {
  db.auditLogs.unshift({
    id: uid(),
    actor_id: actor.id,
    actor_email: actor.email,
    action,
    target_type: targetType,
    target_id: targetId,
    details,
    created_at: new Date().toISOString(),
  });
  db.auditLogs = db.auditLogs.slice(0, 200);
}

function parseJsonBody(options: RequestInit): Record<string, unknown> {
  if (!options.body || options.body instanceof FormData) return {};
  try {
    return JSON.parse(String(options.body)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export async function handleStaticApi<T>(rawPath: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const [pathname, queryStr = ''] = rawPath.split('?');
  const params = new URLSearchParams(queryStr);
  const body = parseJsonBody(options);
  const db = loadDb();
  const now = new Date().toISOString();

  // Public health & plans
  if (method === 'GET' && pathname === '/api/health') {
    return {
      ok: true,
      platformName: db.settings.platform_name || 'EverydayOS',
      allowRegistrations: db.settings.allow_registrations !== 'false',
      maintenanceMode: db.settings.maintenance_mode === 'true',
      aiConfigured: false,
      hasSuperAdmin: db.profiles.some((p) => p.role === 'super_admin'),
      ownerOnlyAdmin: true,
      paymentMethod: {
        method: 'GCash',
        gcashNumber: OFFICIAL_GCASH_NUMBER,
        accountName: db.settings.gcash_account_name || 'KingsDev',
        exclusive: true,
      },
    } as T;
  }

  if (method === 'GET' && pathname === '/api/plans/public') {
    return {
      plans: db.plans.filter((p) => p.active),
      paymentMethod: {
        method: 'GCash',
        gcashNumber: OFFICIAL_GCASH_NUMBER,
        accountName: db.settings.gcash_account_name || 'KingsDev',
        exclusive: true,
      },
    } as T;
  }

  // Session & auth
  if (method === 'GET' && pathname === '/api/auth/session') {
    const user = db.profiles.find((p) => p.id === db.activeSessionUserId);
    if (!user || user.status === 'suspended') {
      return { authenticated: false, user: null } as T;
    }
    return {
      authenticated: true,
      user: stripProfile(user),
      preferences: db.preferences[user.id] || defaultPrefs(user.id),
      announcements: db.announcements.filter((a) => a.active).slice(0, 5),
    } as T;
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const user = requireUser(db);
    return {
      user: stripProfile(user),
      preferences: db.preferences[user.id] || defaultPrefs(user.id),
      announcements: db.announcements.filter((a) => a.active).slice(0, 5),
    } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    if (db.settings.allow_registrations === 'false') {
      throw new StaticApiError('New account registrations are currently paused by the platform administrator.', 403);
    }
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const fullName = String(body.fullName || '').trim();
    const currency = (['PHP', 'USD', 'EUR', 'GBP', 'JPY', 'SGD'].includes(String(body.currency))
      ? String(body.currency)
      : 'PHP') as CurrencyCode;

    if (!validateEmail(email)) throw new StaticApiError('Please enter a valid email address.', 400);
    if (password.length < 8) throw new StaticApiError('Password must be at least 8 characters long.', 400);
    if (fullName.length < 2) throw new StaticApiError('Please enter your full name.', 400);
    if (db.profiles.some((p) => p.email === email)) {
      throw new StaticApiError('An account with this email already exists.', 409);
    }

    const userId = uid();
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const profile: StoredProfile = {
      id: userId,
      email,
      password_digest: await sha256Hex(`${email}:${password}`),
      full_name: fullName,
      avatar_url: null,
      bio: '',
      timezone: 'Asia/Manila',
      currency,
      role: 'user',
      status: 'active',
      email_verified: false,
      verification_code: code,
      is_demo: false,
      plan_slug: 'free',
      created_at: now,
      updated_at: now,
      last_login_at: now,
    };
    db.profiles.push(profile);
    db.preferences[userId] = defaultPrefs(userId);
    db.activeSessionUserId = userId;
    addAudit(db, profile, 'USER_REGISTERED', 'profile', userId, 'New personal account created.');
    saveDb(db);

    return {
      token: `static_${userId}`,
      user: stripProfile(profile),
      preferences: db.preferences[userId],
      verificationPreviewCode: code,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!validateEmail(email) || !password) {
      throw new StaticApiError('Email and password are required.', 400);
    }
    const digest = await sha256Hex(`${email}:${password}`);
    const user = db.profiles.find((p) => p.email === email && p.password_digest === digest);
    if (!user) throw new StaticApiError('Invalid email or password.', 401);
    if (user.status === 'suspended') {
      throw new StaticApiError('Account is suspended. Please contact platform support.', 403);
    }
    user.last_login_at = now;
    db.activeSessionUserId = user.id;
    addAudit(db, user, 'USER_LOGIN', 'session', user.id, `Role: ${user.role}`);
    saveDb(db);
    return {
      token: `static_${user.id}`,
      user: stripProfile(user),
      preferences: db.preferences[user.id] || defaultPrefs(user.id),
    } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    db.activeSessionUserId = null;
    saveDb(db);
    return { ok: true } as T;
  }

  if (method === 'GET' && pathname === '/api/auth/verification-preview') {
    const user = requireUser(db);
    return {
      emailVerified: user.email_verified,
      previewCode: user.email_verified ? null : user.verification_code,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/verify-email') {
    const user = requireUser(db);
    if (!user.email_verified) {
      if (String(body.code || '').trim() !== user.verification_code) {
        throw new StaticApiError('Invalid verification code.', 400);
      }
      user.email_verified = true;
      user.verification_code = null;
      user.updated_at = now;
      saveDb(db);
    }
    return { ok: true, user: stripProfile(user) } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    const email = String(body.email || '').trim().toLowerCase();
    if (!validateEmail(email)) throw new StaticApiError('Please enter a valid email address.', 400);
    const user = db.profiles.find((p) => p.email === email);
    let previewResetToken: string | null = null;
    if (user) {
      previewResetToken = uid().replace(/-/g, '');
      db.passwordResets[previewResetToken] = { userId: user.id, email };
      saveDb(db);
    }
    return {
      ok: true,
      message: 'If an account matches that email, a password recovery token has been issued.',
      previewResetToken,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    const token = String(body.token || '').trim();
    const newPassword = String(body.newPassword || '');
    const reset = db.passwordResets[token];
    if (!reset || newPassword.length < 8) {
      throw new StaticApiError('Recovery token is invalid or password is under 8 characters.', 400);
    }
    const user = db.profiles.find((p) => p.id === reset.userId);
    if (!user) throw new StaticApiError('Account not found.', 404);
    user.password_digest = await sha256Hex(`${user.email}:${newPassword}`);
    user.updated_at = now;
    delete db.passwordResets[token];
    saveDb(db);
    return { ok: true, message: 'Password updated. Please sign in with your new password.' } as T;
  }

  if (method === 'PATCH' && pathname === '/api/auth/profile') {
    const user = requireUser(db);
    if (body.full_name !== undefined) {
      const name = String(body.full_name).trim();
      if (name.length < 2) throw new StaticApiError('Full name must be at least 2 characters.', 400);
      user.full_name = name;
    }
    if (body.bio !== undefined) user.bio = String(body.bio).slice(0, 400);
    if (body.timezone !== undefined) user.timezone = String(body.timezone).slice(0, 64);
    if (body.currency !== undefined) user.currency = String(body.currency) as CurrencyCode;
    if (body.avatar_url !== undefined) {
      user.avatar_url = body.avatar_url === null ? null : String(body.avatar_url).slice(0, 500000);
    }
    user.updated_at = now;
    saveDb(db);
    return { user: stripProfile(user) } as T;
  }

  if (method === 'PATCH' && pathname === '/api/auth/preferences') {
    const user = requireUser(db);
    const current = db.preferences[user.id] || defaultPrefs(user.id);
    const next: UserPreferences = {
      ...current,
      email_notifications: body.email_notifications !== undefined ? Boolean(body.email_notifications) : current.email_notifications,
      push_notifications: body.push_notifications !== undefined ? Boolean(body.push_notifications) : current.push_notifications,
      task_reminders: body.task_reminders !== undefined ? Boolean(body.task_reminders) : current.task_reminders,
      bill_reminders: body.bill_reminders !== undefined ? Boolean(body.bill_reminders) : current.bill_reminders,
      appointment_reminders: body.appointment_reminders !== undefined ? Boolean(body.appointment_reminders) : current.appointment_reminders,
      weekly_digest: body.weekly_digest !== undefined ? Boolean(body.weekly_digest) : current.weekly_digest,
      dashboard_widgets: Array.isArray(body.dashboard_widgets)
        ? body.dashboard_widgets.map((w) => String(w)).slice(0, 12)
        : current.dashboard_widgets,
      compact_mode: body.compact_mode !== undefined ? Boolean(body.compact_mode) : current.compact_mode,
    };
    db.preferences[user.id] = next;
    saveDb(db);
    return { preferences: next } as T;
  }

  if (method === 'DELETE' && pathname === '/api/auth/account') {
    const user = requireUser(db);
    const password = String(body.password || '');
    const digest = await sha256Hex(`${user.email}:${password}`);
    if (digest !== user.password_digest) {
      throw new StaticApiError('Incorrect password confirmation.', 401);
    }
    db.profiles = db.profiles.filter((p) => p.id !== user.id);
    db.tasks = db.tasks.filter((t) => t.user_id !== user.id);
    db.events = db.events.filter((e) => e.user_id !== user.id);
    db.appointments = db.appointments.filter((a) => a.user_id !== user.id);
    db.reminders = db.reminders.filter((r) => r.user_id !== user.id);
    db.notifications = db.notifications.filter((n) => n.user_id !== user.id);
    db.incomes = db.incomes.filter((i) => i.user_id !== user.id);
    db.expenses = db.expenses.filter((e) => e.user_id !== user.id);
    db.budgets = db.budgets.filter((b) => b.user_id !== user.id);
    db.bills = db.bills.filter((b) => b.user_id !== user.id);
    db.savingsGoals = db.savingsGoals.filter((g) => g.user_id !== user.id);
    db.documents = db.documents.filter((d) => d.user_id !== user.id);
    db.notes = db.notes.filter((n) => n.user_id !== user.id);
    db.shoppingLists = db.shoppingLists.filter((s) => s.user_id !== user.id);
    db.conversations = db.conversations.filter((c) => c.user_id !== user.id);
    db.activeSessionUserId = null;
    saveDb(db);
    return { ok: true } as T;
  }

  // Owner Admin Login & Bootstrap
  if (method === 'GET' && pathname === '/api/admin/bootstrap-status') {
    return {
      hasSuperAdmin: db.profiles.some((p) => p.role === 'super_admin'),
      ownerOnly: true,
      claimOpen: false,
    } as T;
  }

  if (method === 'POST' && pathname === '/api/admin/claim') {
    throw new StaticApiError('Admin access is restricted strictly to the platform owner account.', 403);
  }

  if (method === 'POST' && pathname === '/api/admin/login') {
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!username || !password) {
      throw new StaticApiError('Administrator username and password are required.', 400);
    }
    const candidateDigest = await sha256Hex(`everydayos-owner-salt:${username}:${password}`);
    if (candidateDigest !== OWNER_CREDENTIAL_DIGEST) {
      throw new StaticApiError('Invalid administrator credentials.', 401);
    }

    let owner = db.profiles.find((p) => p.email === OWNER_EMAIL_INTERNAL);
    if (!owner) {
      owner = {
        id: uid(),
        email: OWNER_EMAIL_INTERNAL,
        password_digest: candidateDigest,
        full_name: 'KingsDev (Owner)',
        avatar_url: null,
        bio: '',
        timezone: 'Asia/Manila',
        currency: 'PHP',
        role: 'super_admin',
        status: 'active',
        email_verified: true,
        verification_code: null,
        is_demo: false,
        plan_slug: 'premium',
        created_at: now,
        updated_at: now,
        last_login_at: now,
      };
      db.profiles.push(owner);
      db.preferences[owner.id] = defaultPrefs(owner.id);
    } else {
      owner.status = 'active';
      owner.role = 'super_admin';
      owner.last_login_at = now;
    }
    db.activeSessionUserId = owner.id;
    addAudit(db, owner, 'OWNER_ADMIN_LOGIN', 'session', owner.id, 'Owner signed into Admin Portal.');
    saveDb(db);
    return { token: `static_${owner.id}`, user: stripProfile(owner) } as T;
  }

  // Workspace bootstrap
  if (method === 'GET' && pathname === '/api/workspace/bootstrap') {
    const user = requireUser(db);
    return {
      tasks: db.tasks.filter((t) => t.user_id === user.id),
      events: db.events.filter((e) => e.user_id === user.id),
      appointments: db.appointments.filter((a) => a.user_id === user.id),
      reminders: db.reminders.filter((r) => r.user_id === user.id),
      notifications: db.notifications.filter((n) => n.user_id === user.id),
      incomes: db.incomes.filter((i) => i.user_id === user.id),
      expenses: db.expenses.filter((e) => e.user_id === user.id),
      budgets: db.budgets.filter((b) => b.user_id === user.id),
      bills: db.bills.filter((b) => b.user_id === user.id),
      savingsGoals: db.savingsGoals.filter((g) => g.user_id === user.id),
      documents: db.documents
        .filter((d) => d.user_id === user.id)
        .map(({ data_url: _du, ...doc }) => doc),
      notes: db.notes.filter((n) => n.user_id === user.id),
      shoppingLists: db.shoppingLists.filter((s) => s.user_id === user.id),
      conversations: db.conversations.filter((c) => c.user_id === user.id),
      plans: db.plans.filter((p) => p.active),
    } as T;
  }

  // Tasks & Subtasks
  if (method === 'POST' && pathname === '/api/tasks') {
    const user = requireUser(db);
    const title = String(body.title || '').trim();
    if (!title) throw new StaticApiError('Task title is required.', 400);
    const taskId = uid();
    const rawSubs = Array.isArray(body.subtasks) ? body.subtasks : [];
    const task: Task = {
      id: taskId,
      user_id: user.id,
      title,
      description: String(body.description || ''),
      status: (['todo', 'in_progress', 'completed'].includes(String(body.status)) ? body.status : 'todo') as Task['status'],
      priority: (['low', 'medium', 'high', 'urgent'].includes(String(body.priority)) ? body.priority : 'medium') as Task['priority'],
      category: String(body.category || 'Personal'),
      labels: Array.isArray(body.labels) ? body.labels.map(String) : [],
      due_date: body.due_date ? String(body.due_date).slice(0, 10) : null,
      recurrence: (['none', 'daily', 'weekly', 'monthly'].includes(String(body.recurrence)) ? body.recurrence : 'none') as Task['recurrence'],
      subtasks: rawSubs.map((st, idx) => ({
        id: uid(),
        task_id: taskId,
        title: typeof st === 'string' ? st : String((st as { title?: string })?.title || ''),
        completed: false,
        sort_order: idx,
      })).filter((s) => s.title.trim()),
      created_at: now,
      updated_at: now,
    };
    db.tasks.unshift(task);
    saveDb(db);
    return { task } as T;
  }

  const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
  if (taskMatch) {
    const user = requireUser(db);
    const idx = db.tasks.findIndex((t) => t.id === taskMatch[1] && t.user_id === user.id);
    if (idx === -1) throw new StaticApiError('Task not found.', 404);
    if (method === 'PATCH') {
      const existing = db.tasks[idx];
      db.tasks[idx] = {
        ...existing,
        title: body.title !== undefined ? String(body.title).trim() : existing.title,
        description: body.description !== undefined ? String(body.description) : existing.description,
        status: (body.status ?? existing.status) as Task['status'],
        priority: (body.priority ?? existing.priority) as Task['priority'],
        category: body.category !== undefined ? String(body.category) : existing.category,
        due_date: body.due_date !== undefined ? (body.due_date ? String(body.due_date).slice(0, 10) : null) : existing.due_date,
        updated_at: now,
      };
      saveDb(db);
      return { task: db.tasks[idx] } as T;
    }
    if (method === 'DELETE') {
      db.tasks.splice(idx, 1);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  const subTaskCreateMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/subtasks$/);
  if (method === 'POST' && subTaskCreateMatch) {
    const user = requireUser(db);
    const task = db.tasks.find((t) => t.id === subTaskCreateMatch[1] && t.user_id === user.id);
    if (!task) throw new StaticApiError('Task not found.', 404);
    const title = String(body.title || '').trim();
    if (!title) throw new StaticApiError('Subtask title is required.', 400);
    const subtask = { id: uid(), task_id: task.id, title, completed: false, sort_order: task.subtasks.length };
    task.subtasks.push(subtask);
    saveDb(db);
    return { subtask } as T;
  }

  const subtaskMatch = pathname.match(/^\/api\/subtasks\/([^/]+)$/);
  if (subtaskMatch) {
    const user = requireUser(db);
    for (const task of db.tasks.filter((t) => t.user_id === user.id)) {
      const subIdx = task.subtasks.findIndex((s) => s.id === subtaskMatch[1]);
      if (subIdx !== -1) {
        if (method === 'PATCH') {
          if (body.completed !== undefined) task.subtasks[subIdx].completed = Boolean(body.completed);
          if (body.title !== undefined) task.subtasks[subIdx].title = String(body.title).trim();
          saveDb(db);
          return { subtask: task.subtasks[subIdx] } as T;
        }
        if (method === 'DELETE') {
          task.subtasks.splice(subIdx, 1);
          saveDb(db);
          return { ok: true } as T;
        }
      }
    }
    throw new StaticApiError('Subtask not found.', 404);
  }

  // Events & Appointments
  if (method === 'POST' && pathname === '/api/events') {
    const user = requireUser(db);
    const event: CalendarEvent = {
      id: uid(),
      user_id: user.id,
      title: String(body.title || '').trim(),
      description: String(body.description || ''),
      start_time: String(body.start_time || ''),
      end_time: String(body.end_time || body.start_time || ''),
      all_day: Boolean(body.all_day),
      location: String(body.location || ''),
      category: String(body.category || 'Personal'),
      recurrence: (body.recurrence || 'none') as CalendarEvent['recurrence'],
      reminder_minutes: Number(body.reminder_minutes ?? 30),
      timezone: String(body.timezone || user.timezone),
      created_at: now,
    };
    db.events.push(event);
    saveDb(db);
    return { event } as T;
  }

  const eventDel = pathname.match(/^\/api\/events\/([^/]+)$/);
  if (method === 'DELETE' && eventDel) {
    const user = requireUser(db);
    db.events = db.events.filter((e) => !(e.id === eventDel[1] && e.user_id === user.id));
    saveDb(db);
    return { ok: true } as T;
  }

  if (method === 'POST' && pathname === '/api/appointments') {
    const user = requireUser(db);
    const appointment: Appointment = {
      id: uid(),
      user_id: user.id,
      title: String(body.title || '').trim(),
      with_person: String(body.with_person || ''),
      location: String(body.location || ''),
      description: String(body.description || ''),
      start_time: String(body.start_time || ''),
      duration_minutes: Math.max(5, Number(body.duration_minutes || 30)),
      status: 'scheduled',
      reminder_minutes: 30,
      created_at: now,
    };
    db.appointments.push(appointment);
    saveDb(db);
    return { appointment } as T;
  }

  const apptMatch = pathname.match(/^\/api\/appointments\/([^/]+)$/);
  if (apptMatch) {
    const user = requireUser(db);
    const idx = db.appointments.findIndex((a) => a.id === apptMatch[1] && a.user_id === user.id);
    if (idx === -1) throw new StaticApiError('Appointment not found.', 404);
    if (method === 'PATCH') {
      db.appointments[idx] = { ...db.appointments[idx], ...body } as Appointment;
      saveDb(db);
      return { appointment: db.appointments[idx] } as T;
    }
    if (method === 'DELETE') {
      db.appointments.splice(idx, 1);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  // Reminders & Notifications
  if (method === 'POST' && pathname === '/api/reminders') {
    const user = requireUser(db);
    const reminder: Reminder = {
      id: uid(),
      user_id: user.id,
      title: String(body.title || '').trim(),
      notes: String(body.notes || ''),
      remind_at: String(body.remind_at || ''),
      type: (body.type || 'custom') as Reminder['type'],
      completed: false,
      recurrence: (body.recurrence || 'none') as Reminder['recurrence'],
      created_at: now,
    };
    db.reminders.push(reminder);
    saveDb(db);
    return { reminder } as T;
  }

  const remMatch = pathname.match(/^\/api\/reminders\/([^/]+)$/);
  if (remMatch) {
    const user = requireUser(db);
    const idx = db.reminders.findIndex((r) => r.id === remMatch[1] && r.user_id === user.id);
    if (idx === -1) throw new StaticApiError('Reminder not found.', 404);
    if (method === 'PATCH') {
      db.reminders[idx].completed = Boolean(body.completed);
      saveDb(db);
      return { reminder: db.reminders[idx] } as T;
    }
    if (method === 'DELETE') {
      db.reminders.splice(idx, 1);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  const notifRead = pathname.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (method === 'PATCH' && notifRead) {
    const user = requireUser(db);
    const n = db.notifications.find((item) => item.id === notifRead[1] && item.user_id === user.id);
    if (n) n.is_read = true;
    saveDb(db);
    return { ok: true } as T;
  }

  if (method === 'POST' && pathname === '/api/notifications/read-all') {
    const user = requireUser(db);
    db.notifications.forEach((n) => {
      if (n.user_id === user.id) n.is_read = true;
    });
    saveDb(db);
    return { ok: true } as T;
  }

  // Personal Finance
  if (method === 'POST' && pathname === '/api/finance/income') {
    const user = requireUser(db);
    const amount = validatePositiveAmount(body.amount);
    if (!body.source || amount === null) throw new StaticApiError('Income source and positive amount are required.', 400);
    const income: IncomeRecord = {
      id: uid(),
      user_id: user.id,
      source: String(body.source).trim(),
      amount,
      received_date: String(body.received_date || now.slice(0, 10)).slice(0, 10),
      notes: String(body.notes || ''),
      recurring: Boolean(body.recurring),
      created_at: now,
    };
    db.incomes.unshift(income);
    saveDb(db);
    return { income } as T;
  }

  const incDel = pathname.match(/^\/api\/finance\/income\/([^/]+)$/);
  if (method === 'DELETE' && incDel) {
    const user = requireUser(db);
    db.incomes = db.incomes.filter((i) => !(i.id === incDel[1] && i.user_id === user.id));
    saveDb(db);
    return { ok: true } as T;
  }

  if (method === 'POST' && pathname === '/api/finance/expenses') {
    const user = requireUser(db);
    const amount = validatePositiveAmount(body.amount);
    if (!body.title || amount === null) throw new StaticApiError('Expense title and positive amount are required.', 400);
    const expense: ExpenseRecord = {
      id: uid(),
      user_id: user.id,
      title: String(body.title).trim(),
      amount,
      category: String(body.category || 'General'),
      expense_date: String(body.expense_date || now.slice(0, 10)).slice(0, 10),
      notes: String(body.notes || ''),
      recurring: Boolean(body.recurring),
      created_at: now,
    };
    db.expenses.unshift(expense);
    saveDb(db);
    return { expense } as T;
  }

  const expDel = pathname.match(/^\/api\/finance\/expenses\/([^/]+)$/);
  if (method === 'DELETE' && expDel) {
    const user = requireUser(db);
    db.expenses = db.expenses.filter((e) => !(e.id === expDel[1] && e.user_id === user.id));
    saveDb(db);
    return { ok: true } as T;
  }

  if (method === 'POST' && pathname === '/api/finance/budgets') {
    const user = requireUser(db);
    const limit = validatePositiveAmount(body.monthly_limit);
    const category = String(body.category || '').trim();
    const monthKey = String(body.month_key || now.slice(0, 7)).slice(0, 7);
    if (!category || limit === null) throw new StaticApiError('Category and limit required.', 400);
    const existing = db.budgets.find((b) => b.user_id === user.id && b.category === category && b.month_key === monthKey);
    if (existing) {
      existing.monthly_limit = limit;
      saveDb(db);
      return { budget: existing } as T;
    }
    const budget: Budget = { id: uid(), user_id: user.id, category, monthly_limit: limit, month_key: monthKey };
    db.budgets.push(budget);
    saveDb(db);
    return { budget } as T;
  }

  if (method === 'POST' && pathname === '/api/finance/bills') {
    const user = requireUser(db);
    const amount = validatePositiveAmount(body.amount);
    if (!body.name || amount === null) throw new StaticApiError('Bill name and amount required.', 400);
    const bill: Bill = {
      id: uid(),
      user_id: user.id,
      name: String(body.name).trim(),
      amount,
      due_date: String(body.due_date || now.slice(0, 10)).slice(0, 10),
      recurrence: (body.recurrence || 'monthly') as Bill['recurrence'],
      status: 'unpaid',
      category: String(body.category || 'Utilities'),
      notes: String(body.notes || ''),
    };
    db.bills.push(bill);
    saveDb(db);
    return { bill } as T;
  }

  const billMatch = pathname.match(/^\/api\/finance\/bills\/([^/]+)$/);
  if (billMatch) {
    const user = requireUser(db);
    const idx = db.bills.findIndex((b) => b.id === billMatch[1] && b.user_id === user.id);
    if (idx === -1) throw new StaticApiError('Bill not found.', 404);
    if (method === 'PATCH') {
      db.bills[idx].status = (body.status || db.bills[idx].status) as Bill['status'];
      saveDb(db);
      return { bill: db.bills[idx] } as T;
    }
    if (method === 'DELETE') {
      db.bills.splice(idx, 1);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  if (method === 'POST' && pathname === '/api/finance/goals') {
    const user = requireUser(db);
    const target = validatePositiveAmount(body.target_amount);
    if (!body.name || target === null) throw new StaticApiError('Goal name and target required.', 400);
    const goal: SavingsGoal = {
      id: uid(),
      user_id: user.id,
      name: String(body.name).trim(),
      target_amount: target,
      current_amount: Math.max(0, Number(body.current_amount || 0)),
      target_date: body.target_date ? String(body.target_date).slice(0, 10) : null,
    };
    db.savingsGoals.push(goal);
    saveDb(db);
    return { goal } as T;
  }

  const goalMatch = pathname.match(/^\/api\/finance\/goals\/([^/]+)$/);
  if (goalMatch) {
    const user = requireUser(db);
    const idx = db.savingsGoals.findIndex((g) => g.id === goalMatch[1] && g.user_id === user.id);
    if (idx === -1) throw new StaticApiError('Goal not found.', 404);
    if (method === 'PATCH') {
      db.savingsGoals[idx].current_amount = Math.max(0, Number(body.current_amount ?? db.savingsGoals[idx].current_amount));
      saveDb(db);
      return { goal: db.savingsGoals[idx] } as T;
    }
    if (method === 'DELETE') {
      db.savingsGoals.splice(idx, 1);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  // Vault Documents (Browser-local Data URL storage for static hosts)
  if (method === 'POST' && pathname === '/api/documents') {
    const user = requireUser(db);
    const fd = options.body instanceof FormData ? options.body : null;
    const file = fd?.get('file');
    if (!(file instanceof File)) throw new StaticApiError('Please select a file to upload.', 400);
    if (file.size > 3 * 1024 * 1024) {
      throw new StaticApiError('Static GitHub Pages mode limits individual file size to 3 MB.', 400);
    }
    const dataUrl = await fileToDataUrl(file);
    const doc: StoredDoc = {
      id: uid(),
      user_id: user.id,
      title: String(fd?.get('title') || file.name).trim(),
      file_name: file.name,
      mime_type: file.type || 'application/octet-stream',
      file_size: file.size,
      category: String(fd?.get('category') || 'General'),
      tags: String(fd?.get('tags') || '').split(',').map((t) => t.trim()).filter(Boolean),
      expiration_date: fd?.get('expiration_date') ? String(fd.get('expiration_date')).slice(0, 10) : null,
      notes: String(fd?.get('notes') || ''),
      created_at: now,
      data_url: dataUrl,
    };
    db.documents.unshift(doc);
    saveDb(db);
    const { data_url: _du, ...safeDoc } = doc;
    return { document: safeDoc } as T;
  }

  const docDel = pathname.match(/^\/api\/documents\/([^/]+)$/);
  if (method === 'DELETE' && docDel) {
    const user = requireUser(db);
    db.documents = db.documents.filter((d) => !(d.id === docDel[1] && d.user_id === user.id));
    saveDb(db);
    return { ok: true } as T;
  }

  // Notes & Shopping Lists
  if (method === 'POST' && pathname === '/api/notes') {
    const user = requireUser(db);
    const note: NoteItem = {
      id: uid(),
      user_id: user.id,
      title: String(body.title || '').trim(),
      content: String(body.content || ''),
      note_type: (body.note_type || 'quick') as NoteItem['note_type'],
      category: String(body.category || 'General'),
      tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
      pinned: Boolean(body.pinned),
      created_at: now,
      updated_at: now,
    };
    db.notes.unshift(note);
    saveDb(db);
    return { note } as T;
  }

  const noteMatch = pathname.match(/^\/api\/notes\/([^/]+)$/);
  if (noteMatch) {
    const user = requireUser(db);
    const idx = db.notes.findIndex((n) => n.id === noteMatch[1] && n.user_id === user.id);
    if (idx === -1) throw new StaticApiError('Note not found.', 404);
    if (method === 'PATCH') {
      db.notes[idx] = { ...db.notes[idx], ...body, updated_at: now } as NoteItem;
      saveDb(db);
      return { note: db.notes[idx] } as T;
    }
    if (method === 'DELETE') {
      db.notes.splice(idx, 1);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  if (method === 'POST' && pathname === '/api/shopping-lists') {
    const user = requireUser(db);
    const listId = uid();
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const shoppingList: ShoppingList = {
      id: listId,
      user_id: user.id,
      title: String(body.title || '').trim(),
      created_at: now,
      items: rawItems.map((it) => ({
        id: uid(),
        list_id: listId,
        name: typeof it === 'string' ? it : String((it as { name?: string })?.name || ''),
        quantity: typeof it === 'object' && it ? String((it as { quantity?: string })?.quantity || '1') : '1',
        checked: false,
      })).filter((i) => i.name.trim()),
    };
    db.shoppingLists.unshift(shoppingList);
    saveDb(db);
    return { shoppingList } as T;
  }

  const listDel = pathname.match(/^\/api\/shopping-lists\/([^/]+)$/);
  if (method === 'DELETE' && listDel) {
    const user = requireUser(db);
    db.shoppingLists = db.shoppingLists.filter((l) => !(l.id === listDel[1] && l.user_id === user.id));
    saveDb(db);
    return { ok: true } as T;
  }

  const listAddItem = pathname.match(/^\/api\/shopping-lists\/([^/]+)\/items$/);
  if (method === 'POST' && listAddItem) {
    const user = requireUser(db);
    const list = db.shoppingLists.find((l) => l.id === listAddItem[1] && l.user_id === user.id);
    if (!list) throw new StaticApiError('Shopping list not found.', 404);
    const item = { id: uid(), list_id: list.id, name: String(body.name || '').trim(), quantity: String(body.quantity || '1'), checked: false };
    list.items.push(item);
    saveDb(db);
    return { item } as T;
  }

  const shopItemMatch = pathname.match(/^\/api\/shopping-items\/([^/]+)$/);
  if (shopItemMatch) {
    const user = requireUser(db);
    for (const list of db.shoppingLists.filter((l) => l.user_id === user.id)) {
      const idx = list.items.findIndex((i) => i.id === shopItemMatch[1]);
      if (idx !== -1) {
        if (method === 'PATCH') {
          list.items[idx].checked = Boolean(body.checked);
          saveDb(db);
          return { item: list.items[idx] } as T;
        }
        if (method === 'DELETE') {
          list.items.splice(idx, 1);
          saveDb(db);
          return { ok: true } as T;
        }
      }
    }
    throw new StaticApiError('Item not found.', 404);
  }

  // Support Messaging
  if (method === 'POST' && pathname === '/api/conversations') {
    const user = requireUser(db);
    const conv: Conversation = {
      id: uid(),
      user_id: user.id,
      subject: String(body.subject || '').trim(),
      status: 'open',
      user_email: user.email,
      user_name: user.full_name,
      created_at: now,
      updated_at: now,
    };
    db.conversations.unshift(conv);
    db.messages.push({
      id: uid(),
      conversation_id: conv.id,
      sender_id: user.id,
      sender_role: 'user',
      sender_name: user.full_name,
      body: String(body.body || '').trim(),
      attachment_name: body.attachment_name ? String(body.attachment_name) : null,
      is_read: false,
      created_at: now,
    });
    saveDb(db);
    return { conversation: conv } as T;
  }

  const convMsgMatch = pathname.match(/^\/api\/conversations\/([^/]+)\/messages$/);
  if (convMsgMatch) {
    const user = requireUser(db);
    const conv = db.conversations.find((c) => c.id === convMsgMatch[1]);
    if (!conv || (conv.user_id !== user.id && user.role !== 'super_admin')) {
      throw new StaticApiError('Conversation not found.', 404);
    }
    if (method === 'GET') {
      return {
        conversation: conv,
        messages: db.messages.filter((m) => m.conversation_id === conv.id),
      } as T;
    }
    if (method === 'POST') {
      const msg: SupportMessage = {
        id: uid(),
        conversation_id: conv.id,
        sender_id: user.id,
        sender_role: 'user',
        sender_name: user.full_name,
        body: String(body.body || '').trim(),
        attachment_name: body.attachment_name ? String(body.attachment_name) : null,
        is_read: false,
        created_at: now,
      };
      db.messages.push(msg);
      conv.updated_at = now;
      saveDb(db);
      return { message: msg } as T;
    }
  }

  // AI Status (Server-side key required; honest status on static GitHub Pages)
  if (method === 'GET' && pathname === '/api/ai/status') {
    requireUser(db);
    return {
      configured: false,
      enabledByPlatform: db.settings.ai_assistant_enabled !== 'false',
      provider: 'Google Gemini',
      model: 'gemini-4-hydrogen',
    } as T;
  }

  // GCash-Only Payments
  if (method === 'GET' && pathname === '/api/payments') {
    const user = requireUser(db);
    return {
      payments: db.payments.filter((p) => p.user_id === user.id),
      paymentMethod: {
        method: 'GCash',
        gcashNumber: OFFICIAL_GCASH_NUMBER,
        accountName: db.settings.gcash_account_name || 'KingsDev',
        exclusive: true,
      },
    } as T;
  }

  if (method === 'POST' && pathname === '/api/payments/gcash') {
    const user = requireUser(db);
    const referenceNumber = validateGcashReference(String(body.referenceNumber || ''));
    if (!referenceNumber) {
      throw new StaticApiError('Please enter a valid GCash Reference Number (6-40 alphanumeric characters).', 400);
    }
    const senderNumber = normalizePhMobile(String(body.senderNumber || ''));
    if (!senderNumber) {
      throw new StaticApiError('Please enter a valid Philippine GCash mobile number (e.g., 09XXXXXXXXX).', 400);
    }
    const amount = validatePositiveAmount(body.amount);
    if (amount === null) throw new StaticApiError('Please enter a valid PHP payment amount.', 400);
    if (db.payments.some((p) => p.provider_reference.toUpperCase() === referenceNumber)) {
      throw new StaticApiError('This GCash Reference Number has already been submitted.', 409);
    }

    const payment: PaymentRecord = {
      id: uid(),
      user_id: user.id,
      user_email: user.email,
      user_name: user.full_name,
      subscription_id: null,
      plan_slug: body.planSlug === 'free' ? 'free' : 'premium',
      provider: `GCash (${OFFICIAL_GCASH_NUMBER})`,
      provider_reference: referenceNumber,
      sender_number: senderNumber,
      amount,
      currency: 'PHP',
      status: 'pending_verification',
      notes: String(body.notes || '').trim(),
      reviewed_at: null,
      reviewed_by: null,
      created_at: now,
    };
    db.payments.unshift(payment);
    db.notifications.unshift({
      id: uid(),
      user_id: user.id,
      title: 'GCash Payment Submitted',
      body: `Ref #${referenceNumber} (PHP ${amount.toFixed(2)}) sent to GCash ${OFFICIAL_GCASH_NUMBER} is awaiting owner verification.`,
      category: 'bill',
      is_read: false,
      created_at: now,
    });
    addAudit(db, user, 'GCASH_PAYMENT_SUBMITTED', 'payment_record', payment.id, `Ref=${referenceNumber}, PHP ${amount.toFixed(2)}`);
    saveDb(db);
    return { payment } as T;
  }

  // Super Admin Portal endpoints
  if (method === 'GET' && pathname === '/api/admin/overview') {
    requireAdminUser(db);
    return {
      metrics: {
        totalUsers: db.profiles.length,
        activeUsers: db.profiles.filter((p) => p.status === 'active').length,
        suspendedUsers: db.profiles.filter((p) => p.status === 'suspended').length,
        newRegistrations: db.profiles.length,
        freeCount: db.profiles.filter((p) => p.plan_slug === 'free').length,
        premiumCount: db.profiles.filter((p) => p.plan_slug === 'premium').length,
        storageBytes: db.documents.reduce((sum, d) => sum + d.file_size, 0),
        totalDocumentsCount: db.documents.length,
        openSupport: db.conversations.filter((c) => c.status !== 'resolved').length,
        activeSessions: db.activeSessionUserId ? 1 : 0,
        paymentRecordsCount: db.payments.length,
        pendingPaymentsCount: db.payments.filter((p) => p.status === 'pending_verification').length,
        paymentConfigured: true,
        gcashNumber: OFFICIAL_GCASH_NUMBER,
      },
      settings: db.settings,
    } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/users') {
    requireAdminUser(db);
    const q = (params.get('q') || '').trim().toLowerCase();
    const st = params.get('status') || 'all';
    const users = db.profiles
      .filter((p) => {
        if (st !== 'all' && p.status !== st) return false;
        if (q && !p.email.toLowerCase().includes(q) && !p.full_name.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((p) => ({
        ...stripProfile(p),
        active_sessions: db.activeSessionUserId === p.id ? 1 : 0,
      }));
    return { users } as T;
  }

  const adminUserMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (adminUserMatch) {
    const admin = requireAdminUser(db);
    const idx = db.profiles.findIndex((p) => p.id === adminUserMatch[1]);
    if (idx === -1) throw new StaticApiError('User not found.', 404);
    const target = db.profiles[idx];
    if (method === 'PATCH') {
      if (body.status === 'suspended' && target.id === admin.id) {
        throw new StaticApiError('You cannot suspend your own administrator account.', 400);
      }
      if (body.status) target.status = String(body.status) as Profile['status'];
      if (body.plan_slug) target.plan_slug = String(body.plan_slug) as Profile['plan_slug'];
      target.updated_at = now;
      addAudit(db, admin, 'ADMIN_UPDATED_USER', 'profile', target.id, target.email);
      saveDb(db);
      return { ok: true } as T;
    }
    if (method === 'DELETE') {
      if (target.id === admin.id) throw new StaticApiError('Cannot delete active admin.', 400);
      db.profiles.splice(idx, 1);
      addAudit(db, admin, 'ADMIN_DELETED_USER', 'profile', target.id, target.email);
      saveDb(db);
      return { ok: true } as T;
    }
  }

  if (method === 'GET' && pathname === '/api/admin/plans') {
    requireAdminUser(db);
    return {
      plans: db.plans,
      payments: db.payments,
      paymentConfigured: true,
      gcashNumber: OFFICIAL_GCASH_NUMBER,
    } as T;
  }

  const adminPlanPatch = pathname.match(/^\/api\/admin\/plans\/([^/]+)$/);
  if (method === 'PATCH' && adminPlanPatch) {
    const admin = requireAdminUser(db);
    const plan = db.plans.find((p) => p.id === adminPlanPatch[1]);
    if (!plan) throw new StaticApiError('Plan not found.', 404);
    plan.price_monthly = body.price_monthly === null || body.price_monthly === '' ? null : Number(body.price_monthly);
    plan.max_documents_mb = Math.max(10, Number(body.max_documents_mb ?? plan.max_documents_mb));
    addAudit(db, admin, 'ADMIN_UPDATED_PLAN', 'subscription_plan', plan.id, plan.slug);
    saveDb(db);
    return { ok: true } as T;
  }

  const adminPayPatch = pathname.match(/^\/api\/admin\/payments\/([^/]+)$/);
  if (method === 'PATCH' && adminPayPatch) {
    const admin = requireAdminUser(db);
    const payment = db.payments.find((p) => p.id === adminPayPatch[1]);
    if (!payment) throw new StaticApiError('Payment record not found.', 404);
    const status = String(body.status) === 'rejected' ? 'rejected' : 'approved';
    payment.status = status;
    payment.reviewed_at = now;
    payment.reviewed_by = admin.id;
    const owner = db.profiles.find((p) => p.id === payment.user_id);
    if (owner && status === 'approved') {
      owner.plan_slug = payment.plan_slug === 'free' ? 'free' : 'premium';
      db.notifications.unshift({
        id: uid(),
        user_id: owner.id,
        title: 'GCash Payment Approved',
        body: `Your GCash payment (Ref #${payment.provider_reference}) has been verified. EverydayOS Pro is now active.`,
        category: 'system',
        is_read: false,
        created_at: now,
      });
    }
    addAudit(db, admin, status === 'approved' ? 'ADMIN_APPROVED_GCASH_PAYMENT' : 'ADMIN_REJECTED_GCASH_PAYMENT', 'payment_record', payment.id, payment.provider_reference);
    saveDb(db);
    return { ok: true } as T;
  }

  if (pathname === '/api/admin/announcements') {
    const admin = requireAdminUser(db);
    if (method === 'GET') return { announcements: db.announcements } as T;
    if (method === 'POST') {
      const ann: Announcement = {
        id: uid(),
        title: String(body.title || '').trim(),
        body: String(body.body || '').trim(),
        severity: (body.severity || 'info') as Announcement['severity'],
        active: true,
        created_by: admin.id,
        created_at: now,
      };
      db.announcements.unshift(ann);
      saveDb(db);
      return { announcement: ann } as T;
    }
  }

  const annMatch = pathname.match(/^\/api\/admin\/announcements\/([^/]+)$/);
  if (annMatch) {
    requireAdminUser(db);
    const idx = db.announcements.findIndex((a) => a.id === annMatch[1]);
    if (idx !== -1) {
      if (method === 'PATCH') db.announcements[idx].active = Boolean(body.active);
      if (method === 'DELETE') db.announcements.splice(idx, 1);
      saveDb(db);
    }
    return { ok: true } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/support') {
    requireAdminUser(db);
    return { conversations: db.conversations } as T;
  }

  const supReply = pathname.match(/^\/api\/admin\/support\/([^/]+)\/reply$/);
  if (method === 'POST' && supReply) {
    const admin = requireAdminUser(db);
    const conv = db.conversations.find((c) => c.id === supReply[1]);
    if (!conv) throw new StaticApiError('Conversation not found.', 404);
    db.messages.push({
      id: uid(),
      conversation_id: conv.id,
      sender_id: admin.id,
      sender_role: 'super_admin',
      sender_name: 'Platform Owner',
      body: String(body.body || '').trim(),
      attachment_name: null,
      is_read: false,
      created_at: now,
    });
    conv.status = 'in_review';
    conv.updated_at = now;
    saveDb(db);
    return { ok: true } as T;
  }

  const supStatus = pathname.match(/^\/api\/admin\/support\/([^/]+)\/status$/);
  if (method === 'PATCH' && supStatus) {
    requireAdminUser(db);
    const conv = db.conversations.find((c) => c.id === supStatus[1]);
    if (conv) {
      conv.status = (body.status || 'open') as Conversation['status'];
      conv.updated_at = now;
      saveDb(db);
    }
    return { ok: true } as T;
  }

  if (method === 'PATCH' && pathname === '/api/admin/settings') {
    const admin = requireAdminUser(db);
    for (const [k, v] of Object.entries(body)) {
      db.settings[k] = String(v);
    }
    addAudit(db, admin, 'ADMIN_UPDATED_SETTINGS', 'platform_settings', 'global', Object.keys(body).join(', '));
    saveDb(db);
    return { ok: true } as T;
  }

  if (method === 'GET' && pathname === '/api/admin/audit-logs') {
    requireAdminUser(db);
    return { logs: db.auditLogs } as T;
  }

  throw new StaticApiError(`Endpoint unavailable in static mode: ${pathname}`, 404);
}

export function getStaticDocumentDataUrl(docId: string): { fileName: string; mimeType: string; dataUrl: string } | null {
  const db = loadDb();
  const user = db.profiles.find((p) => p.id === db.activeSessionUserId);
  if (!user) return null;
  const doc = db.documents.find((d) => d.id === docId && d.user_id === user.id);
  if (!doc) return null;
  return { fileName: doc.file_name, mimeType: doc.mime_type, dataUrl: doc.data_url };
}

export function buildStaticFinanceCsv(): string {
  const db = loadDb();
  const user = db.profiles.find((p) => p.id === db.activeSessionUserId);
  if (!user) return 'Type,Date,Title/Source,Category,Amount,Currency,Notes\n';
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const incomes = db.incomes.filter((i) => i.user_id === user.id);
  const expenses = db.expenses.filter((e) => e.user_id === user.id);
  return [
    'Type,Date,Title/Source,Category,Amount,Currency,Notes',
    ...incomes.map((i) => ['Income', i.received_date, i.source, 'Income', i.amount, user.currency, i.notes].map(esc).join(',')),
    ...expenses.map((e) => ['Expense', e.expense_date, e.title, e.category, e.amount, user.currency, e.notes].map(esc).join(',')),
  ].join('\n');
}
