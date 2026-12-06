import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Calendar as CalendarIcon, CheckCircle2, Circle, Columns3, List, Plus, Search, Trash2 } from 'lucide-react';
import { getTaskCompletionStats } from '../utils/everyday';
import { GlassReveal } from './GlassMotion';
import type { Task } from '../types/everyday';

interface TasksModuleProps {
  tasks: Task[];
  onCreateTask: (payload: {
    title: string;
    description: string;
    priority: Task['priority'];
    category: string;
    due_date: string | null;
    recurrence: Task['recurrence'];
    labels: string[];
    subtasks: string[];
  }) => Promise<void>;
  onUpdateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onAddSubtask: (taskId: string, title: string) => Promise<void>;
  onToggleSubtask: (subtaskId: string, completed: boolean) => Promise<void>;
}

export const TasksModule: React.FC<TasksModuleProps> = ({
  tasks,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onAddSubtask,
  onToggleSubtask,
}) => {
  const [viewMode, setViewMode] = useState<'list' | 'board' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Task['priority']>('medium');
  const [category, setCategory] = useState('Personal');
  const [dueDate, setDueDate] = useState('');
  const [recurrence, setRecurrence] = useState<Task['recurrence']>('none');
  const [labelsInput, setLabelsInput] = useState('');
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtaskInputs, setSubtaskInputs] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);

  const categories = useMemo(() => {
    const set = new Set(['Personal', 'Work', 'Finance', 'Health', 'Documents']);
    tasks.forEach((t) => set.add(t.category));
    return Array.from(set);
  }, [tasks]);

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.labels.some((l) => l.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [tasks, priorityFilter, categoryFilter, search]);

  const stats = useMemo(() => getTaskCompletionStats(tasks), [tasks]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      await onCreateTask({
        title: title.trim(),
        description: description.trim(),
        priority,
        category,
        due_date: dueDate || null,
        recurrence,
        labels: labelsInput.split(',').map((l) => l.trim()).filter(Boolean),
        subtasks: subtaskDraft.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setTitle('');
      setDescription('');
      setDueDate('');
      setLabelsInput('');
      setSubtaskDraft('');
    } finally {
      setCreating(false);
    }
  };

  const renderTaskCard = (task: Task) => {
    const doneCount = task.subtasks.filter((s) => s.completed).length;
    return (
      <div
        key={task.id}
        className="eos-glass eos-glass-interactive rounded-2xl p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              aria-label={`Toggle completion for ${task.title}`}
              onClick={() =>
                onUpdateTask(task.id, {
                  status: task.status === 'completed' ? 'todo' : 'completed',
                })
              }
              className="mt-0.5 text-[#E4B464] hover:text-[#38D399] transition-colors shrink-0"
            >
              {task.status === 'completed' ? (
                <CheckCircle2 className="h-5 w-5 text-[#38D399]" />
              ) : (
                <Circle className="h-5 w-5" />
              )}
            </button>
            <div className="min-w-0">
              <p
                className={`text-sm font-semibold ${
                  task.status === 'completed' ? 'line-through text-[#9AA5A0]' : 'text-[#F6F3EC]'
                }`}
              >
                {task.title}
              </p>
              {task.description && (
                <p className="mt-1 text-xs text-[#9AA5A0]">{task.description}</p>
              )}
              <p className="mt-1.5 text-xs text-[#9AA5A0] tabular-nums">
                {task.category} · Priority: {task.priority}
                {task.due_date ? ` · Due ${task.due_date}` : ''}
                {task.recurrence !== 'none' ? ` · Repeats ${task.recurrence}` : ''}
                {task.labels.length > 0 ? ` · ${task.labels.join(', ')}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label={`Status for ${task.title}`}
              value={task.status}
              onChange={(e) => onUpdateTask(task.id, { status: e.target.value as Task['status'] })}
              className="eos-input rounded-lg px-2.5 py-1 text-xs"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
            <button
              type="button"
              aria-label={`Delete task ${task.title}`}
              onClick={() => onDeleteTask(task.id)}
              className="eos-glass-subtle rounded-lg p-1.5 text-[#9AA5A0] hover:border-rose-500/50 hover:text-rose-400 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {(task.subtasks.length > 0 || task.status !== 'completed') && (
          <div className="border-t border-white/10 pt-3 space-y-2">
            {task.subtasks.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#9AA5A0] tabular-nums">
                  Subtasks ({doneCount}/{task.subtasks.length})
                </p>
                {task.subtasks.map((sub) => (
                  <label key={sub.id} className="flex items-center gap-2 text-xs text-[#F6F3EC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sub.completed}
                      onChange={(e) => onToggleSubtask(sub.id, e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#38D399]"
                    />
                    <span className={sub.completed ? 'line-through text-[#9AA5A0]' : ''}>{sub.title}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Add subtask..."
                aria-label={`Add subtask for ${task.title}`}
                value={subtaskInputs[task.id] || ''}
                onChange={(e) => setSubtaskInputs((prev) => ({ ...prev, [task.id]: e.target.value }))}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const val = (subtaskInputs[task.id] || '').trim();
                    if (!val) return;
                    await onAddSubtask(task.id, val);
                    setSubtaskInputs((prev) => ({ ...prev, [task.id]: '' }));
                  }
                }}
                className="eos-input flex-1 rounded-lg px-2.5 py-1 text-xs placeholder-[#9AA5A0]/50"
              />
              <button
                type="button"
                onClick={async () => {
                  const val = (subtaskInputs[task.id] || '').trim();
                  if (!val) return;
                  await onAddSubtask(task.id, val);
                  setSubtaskInputs((prev) => ({ ...prev, [task.id]: '' }));
                }}
                className="eos-glass-subtle rounded-lg px-2.5 py-1 text-xs font-medium text-[#F6F3EC] hover:border-[#E4B464]"
              >
                Add
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of filtered) {
      const key = t.due_date || 'Unscheduled';
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Task &amp; Productivity Manager</h1>
          <p className="text-sm text-[#9AA5A0] tabular-nums">
            {stats.total === 0
              ? 'No tasks yet · Add your first task below'
              : `${stats.completed} completed · ${stats.inProgress} in progress · ${stats.overdue} overdue (${stats.percent}% overall)`}
          </p>
        </div>

        <div className="eos-glass-subtle flex items-center gap-1 rounded-xl p-1 self-start">
          {(
            [
              ['list', 'List', List],
              ['board', 'Board', Columns3],
              ['calendar', 'Calendar', CalendarIcon],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = viewMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setViewMode(id)}
                className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'text-[#090C0A] font-semibold' : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="tasks-view-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-[#E4B464]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Create Task Form */}
      <GlassReveal>
        <form onSubmit={handleSubmit} className="eos-glass-elevated rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Create New Task</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
              <label htmlFor="task-title" className="block text-xs text-[#9AA5A0] mb-1">Task title</label>
              <input
                id="task-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Prepare quarterly budget report"
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="task-priority" className="block text-xs text-[#9AA5A0] mb-1">Priority</label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Task['priority'])}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="task-category" className="block text-xs text-[#9AA5A0] mb-1">Category</label>
              <select
                id="task-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label htmlFor="task-due" className="block text-xs text-[#9AA5A0] mb-1">Due date</label>
              <input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <input
                type="text"
                aria-label="Task description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional notes or context"
                className="eos-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-3">
              <input
                type="text"
                aria-label="Task labels comma separated"
                value={labelsInput}
                onChange={(e) => setLabelsInput(e.target.value)}
                placeholder="Labels (comma-separated)"
                className="eos-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-3">
              <input
                type="text"
                aria-label="Initial subtasks comma separated"
                value={subtaskDraft}
                onChange={(e) => setSubtaskDraft(e.target.value)}
                placeholder="Subtasks (comma-separated)"
                className="eos-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2 flex gap-2">
              <select
                aria-label="Task recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as Task['recurrence'])}
                className="eos-input flex-1 rounded-xl px-2 py-2 text-xs"
              >
                <option value="none">Once</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
              <button
                type="submit"
                disabled={creating}
                className="eos-btn-primary inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Task
              </button>
            </div>
          </div>
        </form>
      </GlassReveal>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks, labels, or categories..."
            aria-label="Search tasks"
            className="eos-input w-full rounded-xl pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="eos-input rounded-xl px-3 py-2 text-sm"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="eos-input rounded-xl px-3 py-2 text-sm"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>

      {/* Views */}
      {viewMode === 'list' && (
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="eos-glass rounded-3xl p-12 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#F6F3EC]">
                {tasks.length === 0 ? 'Your task workspace is empty' : 'No matching tasks found'}
              </p>
              <p className="text-xs text-[#9AA5A0]">
                {tasks.length === 0
                  ? 'Add a task above with priority, category, due date, and subtasks.'
                  : 'Try clearing your search query or switching priority/category filters.'}
              </p>
            </div>
          ) : (
            filtered.map(renderTaskCard)
          )}
        </div>
      )}

      {viewMode === 'board' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {(['todo', 'in_progress', 'completed'] as const).map((col) => {
            const colTasks = filtered.filter((t) => t.status === col);
            const label = col === 'todo' ? 'To Do' : col === 'in_progress' ? 'In Progress' : 'Completed';
            return (
              <div key={col} className="eos-glass rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="font-display text-sm font-semibold text-[#F6F3EC]">{label}</h3>
                  <span className="font-mono text-xs text-[#9AA5A0] tabular-nums">{colTasks.length}</span>
                </div>
                <div className="space-y-3">
                  {colTasks.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#9AA5A0]">No tasks in {label}</p>
                  ) : (
                    colTasks.map(renderTaskCard)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'calendar' && (
        <div className="space-y-4">
          {tasksByDate.length === 0 ? (
            <div className="eos-glass rounded-3xl p-12 text-center text-sm text-[#9AA5A0]">
              No tasks scheduled yet.
            </div>
          ) : (
            tasksByDate.map(([dateKey, group]) => (
              <div key={dateKey} className="eos-glass rounded-3xl p-5 space-y-3">
                <h3 className="font-mono text-sm font-semibold text-[#38D399] tabular-nums">
                  {dateKey} ({group.length})
                </h3>
                <div className="space-y-3">{group.map(renderTaskCard)}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
