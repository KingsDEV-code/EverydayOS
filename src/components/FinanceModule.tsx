import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Download, Plus, Trash2, Wallet } from 'lucide-react';
import { downloadFinanceCsv } from '../lib/api';
import { formatCurrency, summarizeFinances } from '../utils/everyday';
import { GlassReveal } from './GlassMotion';
import type {
  Bill,
  Budget,
  CurrencyCode,
  ExpenseRecord,
  IncomeRecord,
  SavingsGoal,
} from '../types/everyday';

interface FinanceModuleProps {
  currency: CurrencyCode;
  incomes: IncomeRecord[];
  expenses: ExpenseRecord[];
  budgets: Budget[];
  bills: Bill[];
  savingsGoals: SavingsGoal[];
  onChangeCurrency: (currency: CurrencyCode) => Promise<void>;
  onAddIncome: (payload: { source: string; amount: number; received_date: string; notes: string; recurring: boolean }) => Promise<void>;
  onDeleteIncome: (id: string) => Promise<void>;
  onAddExpense: (payload: { title: string; amount: number; category: string; expense_date: string; notes: string; recurring: boolean }) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onSaveBudget: (payload: { category: string; monthly_limit: number; month_key: string }) => Promise<void>;
  onAddBill: (payload: { name: string; amount: number; due_date: string; recurrence: Bill['recurrence']; category: string }) => Promise<void>;
  onUpdateBillStatus: (id: string, status: Bill['status']) => Promise<void>;
  onDeleteBill: (id: string) => Promise<void>;
  onAddGoal: (payload: { name: string; target_amount: number; current_amount: number; target_date: string | null }) => Promise<void>;
  onUpdateGoal: (id: string, current_amount: number) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

const EXPENSE_CATEGORIES = ['Food & Groceries', 'Housing', 'Utilities', 'Transport', 'Healthcare', 'Subscriptions', 'Personal', 'General'];

export const FinanceModule: React.FC<FinanceModuleProps> = ({
  currency,
  incomes,
  expenses,
  budgets,
  bills,
  savingsGoals,
  onChangeCurrency,
  onAddIncome,
  onDeleteIncome,
  onAddExpense,
  onDeleteExpense,
  onSaveBudget,
  onAddBill,
  onUpdateBillStatus,
  onDeleteBill,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [activeTab, setActiveTab] = useState<'overview' | 'ledger' | 'bills' | 'budgets'>('overview');

  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState('Food & Groceries');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expRecurring, setExpRecurring] = useState(false);

  const [incSource, setIncSource] = useState('');
  const [incAmount, setIncAmount] = useState('');
  const [incDate, setIncDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDue, setBillDue] = useState(() => new Date().toISOString().slice(0, 10));

  const [budCat, setBudCat] = useState('Food & Groceries');
  const [budLimit, setBudLimit] = useState('');

  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalAdditions, setGoalAdditions] = useState<Record<string, string>>({});

  const summary = useMemo(
    () => summarizeFinances(incomes, expenses, bills, selectedMonth),
    [incomes, expenses, bills, selectedMonth]
  );

  const yearlySummary = useMemo(
    () => summarizeFinances(incomes, expenses, bills, selectedMonth.slice(0, 4)),
    [incomes, expenses, bills, selectedMonth]
  );

  const handleExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amount) || amount <= 0) return;
    await onAddExpense({
      title: expTitle.trim(),
      amount,
      category: expCategory,
      expense_date: expDate,
      notes: '',
      recurring: expRecurring,
    });
    setExpTitle('');
    setExpAmount('');
  };

  const handleIncomeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(incAmount);
    if (!incSource.trim() || !Number.isFinite(amount) || amount <= 0) return;
    await onAddIncome({
      source: incSource.trim(),
      amount,
      received_date: incDate,
      notes: '',
      recurring: false,
    });
    setIncSource('');
    setIncAmount('');
  };

  const handleBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(billAmount);
    if (!billName.trim() || !Number.isFinite(amount) || amount <= 0) return;
    await onAddBill({
      name: billName.trim(),
      amount,
      due_date: billDue,
      recurrence: 'monthly',
      category: 'Utilities',
    });
    setBillName('');
    setBillAmount('');
  };

  const handleBudgetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number(budLimit);
    if (!Number.isFinite(limit) || limit <= 0) return;
    await onSaveBudget({ category: budCat, monthly_limit: limit, month_key: selectedMonth });
    setBudLimit('');
  };

  const handleGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(goalTarget);
    const current = Number(goalCurrent || 0);
    if (!goalName.trim() || !Number.isFinite(target) || target <= 0) return;
    await onAddGoal({ name: goalName.trim(), target_amount: target, current_amount: current, target_date: null });
    setGoalName('');
    setGoalTarget('');
    setGoalCurrent('0');
  };

  const activeMonthBudgets = budgets.filter((b) => b.month_key === selectedMonth);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl">
          <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Personal Finance Manager</h1>
          <p className="text-sm text-[#9AA5A0]">
            Manual privacy-first ledger, budgets, bills, and savings goals. No automatic bank connections without explicit authorization.
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
          <input
            type="month"
            aria-label="Filter finance month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="eos-input rounded-xl px-3 py-2 text-xs font-mono whitespace-nowrap"
          />
          <select
            aria-label="Currency setting"
            value={currency}
            onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
            className="eos-input rounded-xl px-3 py-2 text-xs whitespace-nowrap"
          >
            <option value="PHP">PHP (₱)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
            <option value="SGD">SGD (S$)</option>
            <option value="JPY">JPY (¥)</option>
          </select>
          <button
            type="button"
            onClick={() => void downloadFinanceCsv()}
            className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[#F6F3EC] hover:border-[#38D399] whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-[#38D399]" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: `Monthly Income (${selectedMonth})`,
            value: formatCurrency(summary.totalIncome, currency),
            sub: `YTD: ${formatCurrency(yearlySummary.totalIncome, currency)}`,
            accent: 'text-[#38D399]',
          },
          {
            label: 'Monthly Expenses',
            value: formatCurrency(summary.totalExpenses, currency),
            sub: `YTD: ${formatCurrency(yearlySummary.totalExpenses, currency)}`,
            accent: 'text-[#F6F3EC]',
          },
          {
            label: 'Monthly Net Cashflow',
            value: formatCurrency(summary.netBalance, currency),
            sub: 'Income minus expenses',
            accent: summary.netBalance >= 0 ? 'text-[#38D399]' : 'text-rose-400',
          },
          {
            label: 'Unpaid Bills',
            value: formatCurrency(summary.unpaidBillsTotal, currency),
            sub: `${summary.upcomingBillsCount} due soon`,
            accent: 'text-[#F6F3EC]',
          },
        ].map((kpi, idx) => (
          <GlassReveal key={kpi.label} delay={idx * 0.04}>
            <div className="eos-glass eos-glass-interactive rounded-2xl p-5">
              <p className="text-xs text-[#9AA5A0]">{kpi.label}</p>
              <p className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${kpi.accent}`}>
                {kpi.value}
              </p>
              <p className="mt-1 text-xs text-[#9AA5A0] tabular-nums">{kpi.sub}</p>
            </div>
          </GlassReveal>
        ))}
      </div>

      {/* Sub-navigation tabs */}
      <div className="eos-glass-subtle flex flex-wrap items-center gap-1 rounded-xl p-1 w-fit">
        {([
          ['overview', 'Overview & Charts'],
          ['ledger', 'Income & Expenses'],
          ['bills', 'Bills Tracker'],
          ['budgets', 'Budgets & Savings'],
        ] as const).map(([key, label]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`relative rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active ? 'text-[#090C0A] font-semibold' : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="finance-tab-pill"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-lg bg-[#E4B464]"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Quick Log Expense & Income */}
          <div className="lg:col-span-6 space-y-6">
            <GlassReveal>
              <form onSubmit={handleExpenseSubmit} className="eos-glass-elevated rounded-3xl p-6 space-y-3">
                <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Record Expense</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    aria-label="Expense description"
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    placeholder="Expense item (e.g., Groceries)"
                    className="eos-input rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    aria-label="Expense amount"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder={`Amount (${currency})`}
                    className="eos-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                  <select
                    aria-label="Expense category"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="eos-input rounded-xl px-3 py-2 text-sm"
                  >
                    {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input
                    type="date"
                    aria-label="Expense date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="eos-input rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-xs text-[#9AA5A0] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={expRecurring}
                      onChange={(e) => setExpRecurring(e.target.checked)}
                      className="accent-[#E4B464]"
                    />
                    Recurring monthly expense
                  </label>
                  <button
                    type="submit"
                    className="eos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Expense
                  </button>
                </div>
              </form>
            </GlassReveal>

            <GlassReveal delay={0.05}>
              <form onSubmit={handleIncomeSubmit} className="eos-glass-elevated rounded-3xl p-6 space-y-3">
                <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Record Income</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    aria-label="Income source"
                    value={incSource}
                    onChange={(e) => setIncSource(e.target.value)}
                    placeholder="Source (Salary)"
                    className="eos-input rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    aria-label="Income amount"
                    value={incAmount}
                    onChange={(e) => setIncAmount(e.target.value)}
                    placeholder={`Amount (${currency})`}
                    className="eos-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="date"
                    aria-label="Income date"
                    value={incDate}
                    onChange={(e) => setIncDate(e.target.value)}
                    className="eos-input rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="eos-btn-teal inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Income
                  </button>
                </div>
              </form>
            </GlassReveal>
          </div>

          {/* SVG Spending Chart */}
          <GlassReveal delay={0.08} className="lg:col-span-6">
            <section className="eos-glass h-full rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#F6F3EC]">
                  Spending Distribution ({selectedMonth})
                </h2>
                <Wallet className="h-4 w-4 text-[#38D399]" />
              </div>
              {summary.categoryTotals.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="font-display text-sm font-semibold text-[#F6F3EC]">No spending recorded yet</p>
                  <p className="text-xs text-[#9AA5A0]">
                    Add your first expense for {selectedMonth} to visualize category proportions and monthly cashflow.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <svg viewBox="0 0 420 120" className="w-full h-32" role="img" aria-label="Monthly expense category bar chart">
                    {summary.categoryTotals.slice(0, 5).map((cat, idx) => {
                      const y = idx * 22 + 8;
                      const barWidth = Math.max(8, (cat.share / 100) * 240);
                      return (
                        <g key={cat.category}>
                          <text x="0" y={y + 11} fill="#9AA5A0" fontSize="10" fontFamily="DM Sans, sans-serif">
                            {cat.category.slice(0, 16)}
                          </text>
                          <rect x="115" y={y + 1} width="240" height="12" rx="4" fill="rgba(255,255,255,0.08)" />
                          <rect
                            x="115"
                            y={y + 1}
                            width={barWidth}
                            height="12"
                            rx="4"
                            fill={idx % 2 === 0 ? '#E4B464' : '#38D399'}
                          />
                          <text x="365" y={y + 11} fill="#F6F3EC" fontSize="10" fontFamily="JetBrains Mono, monospace">
                            {cat.share}%
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  <div className="divide-y divide-white/10">
                    {summary.categoryTotals.map((cat) => (
                      <div key={cat.category} className="flex items-center justify-between py-2 text-xs">
                        <span className="text-[#F6F3EC]">{cat.category}</span>
                        <span className="font-mono text-[#9AA5A0] tabular-nums">
                          {formatCurrency(cat.amount, currency)} ({cat.share}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </GlassReveal>
        </div>
      )}

      {activeTab === 'ledger' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="eos-glass rounded-3xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Expense Ledger</h2>
            {expenses.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#9AA5A0]">
                No expenses logged yet. Record an entry from the Overview tab.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {expenses.map((exp) => (
                  <div key={exp.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F6F3EC]">{exp.title}</p>
                      <p className="text-xs text-[#9AA5A0] tabular-nums">
                        {exp.category} · {exp.expense_date}{exp.recurring ? ' · Recurring' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold text-[#F6F3EC] tabular-nums">
                        {formatCurrency(exp.amount, currency)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete expense ${exp.title}`}
                        onClick={() => onDeleteExpense(exp.id)}
                        className="eos-glass-subtle rounded-lg p-1.5 text-[#9AA5A0] hover:border-rose-500/50 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="eos-glass rounded-3xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Income Ledger</h2>
            {incomes.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#9AA5A0]">
                No income logged yet. Record your first deposit from the Overview tab.
              </p>
            ) : (
              <div className="divide-y divide-white/10">
                {incomes.map((inc) => (
                  <div key={inc.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#F6F3EC]">{inc.source}</p>
                      <p className="text-xs text-[#9AA5A0] tabular-nums">{inc.received_date}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold text-[#38D399] tabular-nums">
                        +{formatCurrency(inc.amount, currency)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete income ${inc.source}`}
                        onClick={() => onDeleteIncome(inc.id)}
                        className="eos-glass-subtle rounded-lg p-1.5 text-[#9AA5A0] hover:border-rose-500/50 hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'bills' && (
        <div className="space-y-6">
          <form onSubmit={handleBillSubmit} className="eos-glass-elevated rounded-3xl p-6 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="text"
              required
              aria-label="Bill name"
              value={billName}
              onChange={(e) => setBillName(e.target.value)}
              placeholder="Bill name (e.g., Fiber Internet)"
              className="eos-input rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              aria-label="Bill amount"
              value={billAmount}
              onChange={(e) => setBillAmount(e.target.value)}
              placeholder={`Amount (${currency})`}
              className="eos-input rounded-xl px-3 py-2 text-sm font-mono"
            />
            <input
              type="date"
              required
              aria-label="Bill due date"
              value={billDue}
              onChange={(e) => setBillDue(e.target.value)}
              className="eos-input rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="eos-btn-primary rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              Add Bill
            </button>
          </form>

          <div className="eos-glass rounded-3xl p-6 divide-y divide-white/10">
            {bills.length === 0 ? (
              <div className="py-8 text-center space-y-1">
                <p className="font-display text-sm font-semibold text-[#F6F3EC]">No recurring bills tracked</p>
                <p className="text-xs text-[#9AA5A0]">Add rent, utilities, or subscriptions above to track due dates.</p>
              </div>
            ) : (
              bills.map((bill) => (
                <div key={bill.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#F6F3EC]">{bill.name}</p>
                    <p className="text-xs text-[#9AA5A0] tabular-nums">
                      Due {bill.due_date} · {bill.category} · Status: {bill.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-semibold text-[#F6F3EC] tabular-nums">
                      {formatCurrency(bill.amount, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateBillStatus(bill.id, bill.status === 'paid' ? 'unpaid' : 'paid')}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        bill.status === 'paid'
                          ? 'border-[#38D399]/40 bg-[#38D399]/10 text-[#38D399]'
                          : 'border-[#E4B464]/60 bg-[#E4B464]/15 text-[#F6F3EC] hover:bg-[#E4B464]/25'
                      }`}
                    >
                      {bill.status === 'paid' ? 'Paid (Undo)' : 'Mark Paid'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete bill ${bill.name}`}
                      onClick={() => onDeleteBill(bill.id)}
                      className="eos-glass-subtle rounded-lg p-1.5 text-[#9AA5A0] hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'budgets' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Monthly Budgets */}
          <section className="eos-glass rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Monthly Category Budgets</h2>
            <form onSubmit={handleBudgetSubmit} className="flex flex-wrap sm:flex-nowrap gap-2">
              <select
                aria-label="Budget category"
                value={budCat}
                onChange={(e) => setBudCat(e.target.value)}
                className="eos-input flex-1 rounded-xl px-3 py-2 text-xs"
              >
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                aria-label="Monthly budget limit"
                value={budLimit}
                onChange={(e) => setBudLimit(e.target.value)}
                placeholder={`Limit (${currency})`}
                className="eos-input w-32 rounded-xl px-3 py-2 text-xs font-mono"
              />
              <button type="submit" className="eos-btn-primary rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap">
                Set
              </button>
            </form>

            {activeMonthBudgets.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#9AA5A0]">
                No budgets configured for {selectedMonth} yet.
              </p>
            ) : (
              <div className="space-y-3 pt-2">
                {activeMonthBudgets.map((b) => {
                  const spent = summary.categoryTotals.find((c) => c.category === b.category)?.amount ?? 0;
                  const pct = Math.min(100, Math.round((spent / b.monthly_limit) * 100));
                  return (
                    <div key={b.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#F6F3EC]">{b.category}</span>
                        <span className="font-mono text-[#9AA5A0] tabular-nums">
                          {formatCurrency(spent, currency)} / {formatCurrency(b.monthly_limit, currency)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={`h-full rounded-full ${pct >= 95 ? 'bg-rose-500' : 'bg-[#38D399]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Savings Goals */}
          <section className="eos-glass rounded-3xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#F6F3EC]">Savings Goals</h2>
            <form onSubmit={handleGoalSubmit} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                required
                aria-label="Savings goal name"
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                placeholder="Goal name"
                className="eos-input rounded-xl px-3 py-2 text-xs"
              />
              <input
                type="number"
                step="0.01"
                min="1"
                required
                aria-label="Savings goal target"
                value={goalTarget}
                onChange={(e) => setGoalTarget(e.target.value)}
                placeholder="Target amount"
                className="eos-input rounded-xl px-3 py-2 text-xs font-mono"
              />
              <button type="submit" className="eos-btn-teal rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap">
                Create Goal
              </button>
            </form>

            {savingsGoals.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#9AA5A0]">
                No savings goals yet. Set an emergency fund, travel, or equipment target above.
              </p>
            ) : (
              <div className="space-y-4 pt-2">
                {savingsGoals.map((g) => {
                  const pct = Math.min(100, Math.round((g.current_amount / g.target_amount) * 100));
                  return (
                    <div key={g.id} className="eos-glass-subtle rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-[#F6F3EC]">{g.name}</span>
                        <button
                          type="button"
                          aria-label={`Delete goal ${g.name}`}
                          onClick={() => onDeleteGoal(g.id)}
                          className="text-[#9AA5A0] hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="font-mono text-xs text-[#9AA5A0] tabular-nums">
                        {formatCurrency(g.current_amount, currency)} / {formatCurrency(g.target_amount, currency)} ({pct}%)
                      </p>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#E4B464] to-[#38D399]" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex gap-2 pt-1">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          aria-label={`Add deposit to ${g.name}`}
                          value={goalAdditions[g.id] || ''}
                          onChange={(e) => setGoalAdditions((prev) => ({ ...prev, [g.id]: e.target.value }))}
                          placeholder="Add deposit"
                          className="eos-input flex-1 rounded-xl px-2.5 py-1.5 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const add = Number(goalAdditions[g.id] || 0);
                            if (!Number.isFinite(add) || add <= 0) return;
                            await onUpdateGoal(g.id, g.current_amount + add);
                            setGoalAdditions((prev) => ({ ...prev, [g.id]: '' }));
                          }}
                          className="eos-glass-subtle rounded-xl px-3 py-1.5 text-xs font-medium text-[#38D399] hover:border-[#38D399] whitespace-nowrap"
                        >
                          Deposit
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
