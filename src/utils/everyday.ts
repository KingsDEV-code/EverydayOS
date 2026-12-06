import type {
  Bill,
  CurrencyCode,
  ExpenseRecord,
  IncomeRecord,
  Task,
  VaultDocument,
} from '../types/everyday';

const CURRENCY_LOCALES: Record<CurrencyCode, { locale: string; symbol: string }> = {
  PHP: { locale: 'en-PH', symbol: '₱' },
  USD: { locale: 'en-US', symbol: '$' },
  EUR: { locale: 'de-DE', symbol: '€' },
  GBP: { locale: 'en-GB', symbol: '£' },
  JPY: { locale: 'ja-JP', symbol: '¥' },
  SGD: { locale: 'en-SG', symbol: 'S$' },
};

export function formatCurrency(amount: number, currency: CurrencyCode = 'PHP'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const meta = CURRENCY_LOCALES[currency] ?? CURRENCY_LOCALES.PHP;
  try {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: currency === 'JPY' ? 0 : 2,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    }).format(safeAmount);
  } catch {
    return `${meta.symbol}${safeAmount.toFixed(2)}`;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function getGreeting(hour: number, name: string): string {
  const firstName = (name || 'there').trim().split(/\s+/)[0];
  if (hour < 12) return `Good morning, ${firstName}`;
  if (hour < 18) return `Good afternoon, ${firstName}`;
  return `Good evening, ${firstName}`;
}

export interface FinanceSummary {
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  unpaidBillsTotal: number;
  upcomingBillsCount: number;
  categoryTotals: Array<{ category: string; amount: number; share: number }>;
}

export function summarizeFinances(
  incomes: IncomeRecord[],
  expenses: ExpenseRecord[],
  bills: Bill[],
  monthPrefix?: string
): FinanceSummary {
  const filteredIncome = monthPrefix
    ? incomes.filter((i) => i.received_date.startsWith(monthPrefix))
    : incomes;
  const filteredExpenses = monthPrefix
    ? expenses.filter((e) => e.expense_date.startsWith(monthPrefix))
    : expenses;

  const totalIncome = filteredIncome.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalExpenses = filteredExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const byCategory = new Map<string, number>();
  for (const exp of filteredExpenses) {
    const cat = exp.category || 'Other';
    byCategory.set(cat, (byCategory.get(cat) ?? 0) + Number(exp.amount || 0));
  }

  const categoryTotals = Array.from(byCategory.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      share: totalExpenses > 0 ? Math.round((amount / totalExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const unpaidBills = bills.filter((b) => b.status !== 'paid');
  const unpaidBillsTotal = unpaidBills.reduce((sum, b) => sum + Number(b.amount || 0), 0);

  return {
    totalIncome,
    totalExpenses,
    netBalance: totalIncome - totalExpenses,
    unpaidBillsTotal,
    upcomingBillsCount: unpaidBills.length,
    categoryTotals,
  };
}

export function getTaskCompletionStats(tasks: Task[]): {
  total: number;
  completed: number;
  inProgress: number;
  overdue: number;
  percent: number;
} {
  const todayIso = new Date().toISOString().slice(0, 10);
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const overdue = tasks.filter(
    (t) => t.status !== 'completed' && t.due_date && t.due_date < todayIso
  ).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, inProgress, overdue, percent };
}

export function getDocumentExpirationStatus(
  doc: Pick<VaultDocument, 'expiration_date'>,
  referenceIsoDate: string = new Date().toISOString().slice(0, 10)
): 'none' | 'valid' | 'expiring_soon' | 'expired' {
  if (!doc.expiration_date) return 'none';
  if (doc.expiration_date < referenceIsoDate) return 'expired';
  const expMs = new Date(doc.expiration_date).getTime();
  const refMs = new Date(referenceIsoDate).getTime();
  const diffDays = Math.ceil((expMs - refMs) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) return 'expiring_soon';
  return 'valid';
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePositiveAmount(value: unknown): number | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

export function getNextRecurrenceDate(
  dateStr: string,
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
): string | null {
  if (recurrence === 'none' || !dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;
  if (recurrence === 'daily') date.setUTCDate(date.getUTCDate() + 1);
  if (recurrence === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
  if (recurrence === 'monthly') date.setUTCMonth(date.getUTCMonth() + 1);
  if (recurrence === 'yearly') date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

export const OFFICIAL_GCASH_NUMBER = '09650967695';

export function normalizePhMobile(raw: string): string | null {
  const digits = raw.replace(/[\s\-()]/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^\+639\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^639\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  return null;
}

export function validateGcashReference(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!/^[A-Z0-9-]{6,40}$/.test(cleaned)) return null;
  return cleaned;
}

