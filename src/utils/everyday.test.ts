import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBytes,
  formatCurrency,
  getDocumentExpirationStatus,
  getGreeting,
  getNextRecurrenceDate,
  getTaskCompletionStats,
  normalizePhMobile,
  OFFICIAL_GCASH_NUMBER,
  summarizeFinances,
  validateEmail,
  validateGcashReference,
  validatePositiveAmount,
} from './everyday';

test('formatCurrency supports Philippine Peso (PHP) and USD', () => {
  const php = formatCurrency(4320.5, 'PHP');
  assert.ok(php.includes('4,320.50'), `Expected formatted PHP amount, got ${php}`);
  assert.ok(php.includes('₱') || php.includes('PHP'), `Expected PHP currency symbol, got ${php}`);

  const usd = formatCurrency(1250, 'USD');
  assert.ok(usd.includes('$1,250.00'), `Expected $1,250.00, got ${usd}`);
});

test('formatBytes formats storage sizes accurately', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024 * 5), '5.0 KB');
  assert.equal(formatBytes(1024 * 1024 * 2.5), '2.5 MB');
});

test('getGreeting returns time-appropriate greeting', () => {
  assert.equal(getGreeting(8, 'Maya Santos'), 'Good morning, Maya');
  assert.equal(getGreeting(14, 'Maya Santos'), 'Good afternoon, Maya');
  assert.equal(getGreeting(20, 'Maya Santos'), 'Good evening, Maya');
});

test('summarizeFinances aggregates income, expenses, bills, and category share', () => {
  const summary = summarizeFinances(
    [
      { id: '1', user_id: 'u1', source: 'Salary', amount: 50000, received_date: '2026-12-01', notes: '', recurring: true, created_at: '' },
      { id: '2', user_id: 'u1', source: 'Bonus', amount: 10000, received_date: '2026-11-15', notes: '', recurring: false, created_at: '' },
    ],
    [
      { id: 'e1', user_id: 'u1', title: 'Rent', amount: 15000, category: 'Housing', expense_date: '2026-12-02', notes: '', recurring: true, created_at: '' },
      { id: 'e2', user_id: 'u1', title: 'Food', amount: 5000, category: 'Groceries', expense_date: '2026-12-03', notes: '', recurring: false, created_at: '' },
    ],
    [
      { id: 'b1', user_id: 'u1', name: 'Meralco', amount: 4200, due_date: '2026-12-10', recurrence: 'monthly', status: 'unpaid', category: 'Utilities', notes: '' },
      { id: 'b2', user_id: 'u1', name: 'Water', amount: 600, due_date: '2026-12-01', recurrence: 'monthly', status: 'paid', category: 'Utilities', notes: '' },
    ],
    '2026-12'
  );

  assert.equal(summary.totalIncome, 50000);
  assert.equal(summary.totalExpenses, 20000);
  assert.equal(summary.netBalance, 30000);
  assert.equal(summary.unpaidBillsTotal, 4200);
  assert.equal(summary.upcomingBillsCount, 1);
  assert.equal(summary.categoryTotals[0].category, 'Housing');
  assert.equal(summary.categoryTotals[0].share, 75);
});

test('getTaskCompletionStats calculates completion and overdue metrics', () => {
  const stats = getTaskCompletionStats([
    {
      id: 't1',
      user_id: 'u1',
      title: 'Done',
      description: '',
      status: 'completed',
      priority: 'low',
      category: 'Personal',
      labels: [],
      due_date: '2020-01-01',
      recurrence: 'none',
      subtasks: [],
      created_at: '',
      updated_at: '',
    },
    {
      id: 't2',
      user_id: 'u1',
      title: 'Overdue',
      description: '',
      status: 'todo',
      priority: 'high',
      category: 'Work',
      labels: [],
      due_date: '2020-01-01',
      recurrence: 'none',
      subtasks: [],
      created_at: '',
      updated_at: '',
    },
  ]);

  assert.equal(stats.total, 2);
  assert.equal(stats.completed, 1);
  assert.equal(stats.overdue, 1);
  assert.equal(stats.percent, 50);
});

test('getDocumentExpirationStatus classifies none, valid, expiring_soon, and expired', () => {
  assert.equal(getDocumentExpirationStatus({ expiration_date: null }, '2026-12-05'), 'none');
  assert.equal(getDocumentExpirationStatus({ expiration_date: '2026-12-01' }, '2026-12-05'), 'expired');
  assert.equal(getDocumentExpirationStatus({ expiration_date: '2026-12-20' }, '2026-12-05'), 'expiring_soon');
  assert.equal(getDocumentExpirationStatus({ expiration_date: '2027-06-01' }, '2026-12-05'), 'valid');
});

test('validation and recurrence helpers work reliably', () => {
  assert.equal(validateEmail('maya@everydayos.app'), true);
  assert.equal(validateEmail('not-an-email'), false);
  assert.equal(validatePositiveAmount('250.556'), 250.56);
  assert.equal(validatePositiveAmount('-10'), null);
  assert.equal(getNextRecurrenceDate('2026-12-05', 'weekly'), '2026-12-12');
  assert.equal(getNextRecurrenceDate('2026-12-05', 'none'), null);
});

test('empty-first state returns clean zeroes without NaN', () => {
  const emptyFinance = summarizeFinances([], [], [], '2026-12');
  assert.equal(emptyFinance.totalIncome, 0);
  assert.equal(emptyFinance.totalExpenses, 0);
  assert.equal(emptyFinance.netBalance, 0);
  assert.equal(emptyFinance.unpaidBillsTotal, 0);
  assert.equal(emptyFinance.upcomingBillsCount, 0);
  assert.deepEqual(emptyFinance.categoryTotals, []);

  const emptyTasks = getTaskCompletionStats([]);
  assert.equal(emptyTasks.total, 0);
  assert.equal(emptyTasks.completed, 0);
  assert.equal(emptyTasks.inProgress, 0);
  assert.equal(emptyTasks.overdue, 0);
  assert.equal(emptyTasks.percent, 0);
});

test('GCash-only payment configuration and validators enforce 09650967695 and valid PH inputs', () => {
  assert.equal(OFFICIAL_GCASH_NUMBER, '09650967695');
  assert.equal(normalizePhMobile('0965 096 7695'), '09650967695');
  assert.equal(normalizePhMobile('+639171234567'), '09171234567');
  assert.equal(normalizePhMobile('12345'), null);
  assert.equal(validateGcashReference(' 9012345678901 '), '9012345678901');
  assert.equal(validateGcashReference('bad ref!'), null);
});


