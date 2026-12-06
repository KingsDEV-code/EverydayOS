import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Pin, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { GlassReveal } from './GlassMotion';
import type { NoteItem, ShoppingList } from '../types/everyday';

interface NotesModuleProps {
  notes: NoteItem[];
  shoppingLists: ShoppingList[];
  onCreateNote: (payload: {
    title: string;
    content: string;
    note_type: NoteItem['note_type'];
    category: string;
    tags: string[];
    pinned: boolean;
  }) => Promise<void>;
  onUpdateNote: (id: string, patch: Partial<NoteItem>) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onCreateShoppingList: (title: string, items: string[]) => Promise<void>;
  onDeleteShoppingList: (id: string) => Promise<void>;
  onAddShoppingItem: (listId: string, name: string, quantity: string) => Promise<void>;
  onToggleShoppingItem: (itemId: string, checked: boolean) => Promise<void>;
  onDeleteShoppingItem: (itemId: string) => Promise<void>;
}

export const NotesModule: React.FC<NotesModuleProps> = ({
  notes,
  shoppingLists,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onCreateShoppingList,
  onDeleteShoppingList,
  onAddShoppingItem,
  onToggleShoppingItem,
  onDeleteShoppingItem,
}) => {
  const [tab, setTab] = useState<'notes' | 'shopping'>('notes');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteType, setNoteType] = useState<NoteItem['note_type']>('quick');
  const [noteCategory, setNoteCategory] = useState('Personal');
  const [noteTags, setNoteTags] = useState('');

  const [listTitle, setListTitle] = useState('');
  const [listItemsDraft, setListItemsDraft] = useState('');
  const [itemDrafts, setItemDrafts] = useState<Record<string, string>>({});

  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      if (typeFilter !== 'all' && n.note_type !== typeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [notes, typeFilter, search]);

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    await onCreateNote({
      title: noteTitle.trim(),
      content: noteContent.trim(),
      note_type: noteType,
      category: noteCategory,
      tags: noteTags.split(',').map((t) => t.trim()).filter(Boolean),
      pinned: false,
    });
    setNoteTitle('');
    setNoteContent('');
    setNoteTags('');
  };

  const handleListSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listTitle.trim()) return;
    await onCreateShoppingList(
      listTitle.trim(),
      listItemsDraft.split(',').map((i) => i.trim()).filter(Boolean)
    );
    setListTitle('');
    setListItemsDraft('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Personal Notes &amp; Shopping Lists</h1>
          <p className="text-sm text-[#9AA5A0]">Quick notes, daily journal entries, important records, and interactive shopping lists.</p>
        </div>

        <div className="eos-glass-subtle flex items-center gap-1 rounded-xl p-1 self-start">
          {([
            ['notes', `Notes & Journal (${notes.length})`],
            ['shopping', `Shopping Lists (${shoppingLists.length})`],
          ] as const).map(([key, label]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`relative rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#090C0A] font-semibold' : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="notes-tab-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-lg bg-[#E4B464]"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'notes' && (
        <div className="space-y-6">
          <GlassReveal>
            <form onSubmit={handleNoteSubmit} className="eos-glass-elevated rounded-3xl p-6 space-y-3">
              <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Write a Note</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <input
                  type="text"
                  required
                  aria-label="Note title"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title"
                  className="eos-input md:col-span-5 rounded-xl px-3 py-2 text-sm"
                />
                <select
                  aria-label="Note type"
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as NoteItem['note_type'])}
                  className="eos-input md:col-span-2 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="quick">Quick Note</option>
                  <option value="journal">Personal Journal</option>
                  <option value="important">Important Info</option>
                  <option value="todo">To-Do List</option>
                </select>
                <input
                  type="text"
                  aria-label="Note category"
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value)}
                  placeholder="Category"
                  className="eos-input md:col-span-2 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  aria-label="Note tags"
                  value={noteTags}
                  onChange={(e) => setNoteTags(e.target.value)}
                  placeholder="Tags (comma separated)"
                  className="eos-input md:col-span-3 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <textarea
                rows={3}
                aria-label="Note content"
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write your note, journal reflection, or key information..."
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="eos-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save Note
                </button>
              </div>
            </form>
          </GlassReveal>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
              <input
                type="search"
                aria-label="Search notes"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes..."
                className="eos-input w-full rounded-xl pl-9 pr-3 py-2 text-sm"
              />
            </div>
            <select
              aria-label="Filter note type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="eos-input rounded-xl px-3 py-2 text-sm"
            >
              <option value="all">All Types</option>
              <option value="quick">Quick Notes</option>
              <option value="journal">Personal Journal</option>
              <option value="important">Important Info</option>
              <option value="todo">To-Do Lists</option>
            </select>
          </div>

          {filteredNotes.length === 0 ? (
            <div className="eos-glass rounded-3xl p-12 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#F6F3EC]">
                {notes.length === 0 ? 'No notes saved yet' : 'No matching notes found'}
              </p>
              <p className="text-xs text-[#9AA5A0]">
                {notes.length === 0
                  ? 'Capture quick thoughts, private journal entries, or important reference records above.'
                  : 'Try adjusting your search query or note type filter.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredNotes.map((note, idx) => (
                <GlassReveal key={note.id} delay={Math.min(idx * 0.04, 0.2)}>
                  <article className="eos-glass eos-glass-interactive h-full rounded-2xl p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#F6F3EC]">{note.title}</h3>
                        <p className="text-xs text-[#9AA5A0]">
                          {note.note_type} · {note.category}
                          {note.tags.length > 0 ? ` · ${note.tags.join(', ')}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`${note.pinned ? 'Unpin' : 'Pin'} note ${note.title}`}
                          onClick={() => onUpdateNote(note.id, { pinned: !note.pinned })}
                          className={`eos-glass-subtle rounded-lg p-1.5 transition-colors ${
                            note.pinned ? 'border-[#38D399]/50 text-[#38D399]' : 'text-[#9AA5A0] hover:text-[#F6F3EC]'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete note ${note.title}`}
                          onClick={() => onDeleteNote(note.id)}
                          className="eos-glass-subtle rounded-lg p-1.5 text-[#9AA5A0] hover:border-rose-500/50 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap text-sm text-[#F6F3EC]/90 leading-relaxed">{note.content}</p>
                  </article>
                </GlassReveal>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'shopping' && (
        <div className="space-y-6">
          <GlassReveal>
            <form onSubmit={handleListSubmit} className="eos-glass-elevated rounded-3xl p-6 grid grid-cols-1 gap-3 md:grid-cols-12">
              <input
                type="text"
                required
                aria-label="Shopping list title"
                value={listTitle}
                onChange={(e) => setListTitle(e.target.value)}
                placeholder="List name (e.g., Weekly Groceries)"
                className="eos-input md:col-span-4 rounded-xl px-3 py-2 text-sm"
              />
              <input
                type="text"
                aria-label="Initial shopping items"
                value={listItemsDraft}
                onChange={(e) => setListItemsDraft(e.target.value)}
                placeholder="Items (comma-separated, e.g., Milk, Bread, Eggs)"
                className="eos-input md:col-span-6 rounded-xl px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="eos-btn-primary md:col-span-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
              >
                Create List
              </button>
            </form>
          </GlassReveal>

          {shoppingLists.length === 0 ? (
            <div className="eos-glass rounded-3xl p-12 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#F6F3EC]">No shopping lists created yet</p>
              <p className="text-xs text-[#9AA5A0]">
                Create a grocery, household, or travel packing checklist above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {shoppingLists.map((list, idx) => (
                <GlassReveal key={list.id} delay={Math.min(idx * 0.04, 0.2)}>
                  <div className="eos-glass h-full rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShoppingBag className="h-4 w-4 text-[#38D399]" />
                        <h3 className="font-display text-base font-semibold text-[#F6F3EC]">{list.title}</h3>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete shopping list ${list.title}`}
                        onClick={() => onDeleteShoppingList(list.id)}
                        className="text-[#9AA5A0] hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {list.items.length === 0 ? (
                      <p className="text-xs text-[#9AA5A0]">List is empty. Add your first item below.</p>
                    ) : (
                      <ul className="space-y-2">
                        {list.items.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                            <label className="flex items-center gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.checked}
                                onChange={(e) => onToggleShoppingItem(item.id, e.target.checked)}
                                className="h-4 w-4 accent-[#38D399]"
                              />
                              <span className={item.checked ? 'line-through text-[#9AA5A0]' : 'text-[#F6F3EC]'}>
                                {item.name} ({item.quantity})
                              </span>
                            </label>
                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={() => onDeleteShoppingItem(item.id)}
                              className="text-xs text-[#9AA5A0] hover:text-rose-400"
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex gap-2 border-t border-white/10 pt-3">
                      <input
                        type="text"
                        aria-label={`Add item to ${list.title}`}
                        value={itemDrafts[list.id] || ''}
                        onChange={(e) => setItemDrafts((prev) => ({ ...prev, [list.id]: e.target.value }))}
                        placeholder="Add item..."
                        className="eos-input flex-1 rounded-xl px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const val = (itemDrafts[list.id] || '').trim();
                          if (!val) return;
                          await onAddShoppingItem(list.id, val, '1');
                          setItemDrafts((prev) => ({ ...prev, [list.id]: '' }));
                        }}
                        className="eos-glass-subtle rounded-xl px-3 py-1.5 text-xs font-medium text-[#F6F3EC] hover:border-[#E4B464] whitespace-nowrap"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </GlassReveal>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
