import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Download, Eye, FileText, Lock, Search, Trash2, Upload, X } from 'lucide-react';
import { fetchDocumentBlob } from '../lib/api';
import { formatBytes, getDocumentExpirationStatus } from '../utils/everyday';
import { GlassReveal } from './GlassMotion';
import type { VaultDocument } from '../types/everyday';

interface DocumentsModuleProps {
  documents: VaultDocument[];
  onUploadDocument: (formData: FormData) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
}

export const DocumentsModule: React.FC<DocumentsModuleProps> = ({
  documents,
  onUploadDocument,
  onDeleteDocument,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Identity');
  const [tags, setTags] = useState('');
  const [expirationDate, setExpirationDate] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const [previewDoc, setPreviewDoc] = useState<{
    doc: VaultDocument;
    textContent?: string;
    blobUrl?: string;
  } | null>(null);

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      if (catFilter !== 'all' && d.category !== catFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          d.title.toLowerCase().includes(q) ||
          d.file_name.toLowerCase().includes(q) ||
          d.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [documents, catFilter, search]);

  const totalUsedBytes = useMemo(
    () => documents.reduce((sum, d) => sum + d.file_size, 0),
    [documents]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please select a file from your device.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', title.trim() || file.name);
      fd.append('category', category);
      fd.append('tags', tags);
      if (expirationDate) fd.append('expiration_date', expirationDate);
      fd.append('notes', notes);
      await onUploadDocument(fd);
      setTitle('');
      setTags('');
      setExpirationDate('');
      setNotes('');
      setFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handlePreview = async (doc: VaultDocument) => {
    try {
      const blob = await fetchDocumentBlob(doc.id, true);
      if (doc.mime_type.startsWith('text/') || doc.mime_type === 'application/json') {
        const textContent = await blob.text();
        setPreviewDoc({ doc, textContent });
      } else {
        const blobUrl = URL.createObjectURL(blob);
        setPreviewDoc({ doc, blobUrl });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview unavailable.');
    }
  };

  const handleDownload = async (doc: VaultDocument) => {
    try {
      const blob = await fetchDocumentBlob(doc.id, false);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.file_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download unavailable.');
    }
  };

  const closePreview = () => {
    if (previewDoc?.blobUrl) URL.revokeObjectURL(previewDoc.blobUrl);
    setPreviewDoc(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Private Document Vault</h1>
          <p className="text-sm text-[#9AA5A0]">
            Access-controlled personal storage. Documents are strictly private to your account and never exposed publicly.
          </p>
        </div>
        <div className="eos-glass-subtle inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs text-[#9AA5A0] font-mono tabular-nums shrink-0">
          <Lock className="h-3.5 w-3.5 text-[#38D399]" />
          {documents.length} files · {formatBytes(totalUsedBytes)} used
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/50 backdrop-blur-md px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Upload Form */}
      <GlassReveal>
        <form onSubmit={handleSubmit} className="eos-glass-elevated rounded-3xl p-6 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#F6F3EC]">Upload Private Document</h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <label htmlFor="doc-file" className="block text-xs text-[#9AA5A0] mb-1">
                Select file (PDF, image, text, office, max 10 MB)
              </label>
              <input
                id="doc-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.md,.json,.docx,.xlsx"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="eos-input w-full rounded-xl px-3 py-1.5 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#E4B464] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[#090C0A]"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="doc-title" className="block text-xs text-[#9AA5A0] mb-1">Document title</label>
              <input
                id="doc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Passport Scan"
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="doc-category" className="block text-xs text-[#9AA5A0] mb-1">Category</label>
              <select
                id="doc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="Identity">Identity</option>
                <option value="Financial">Financial</option>
                <option value="Medical">Medical</option>
                <option value="Legal">Legal</option>
                <option value="Work">Work</option>
                <option value="General">General</option>
              </select>
            </div>
            <div className="md:col-span-3">
              <label htmlFor="doc-exp" className="block text-xs text-[#9AA5A0] mb-1">Expiration date (optional)</label>
              <input
                id="doc-exp"
                type="date"
                value={expirationDate}
                onChange={(e) => setExpirationDate(e.target.value)}
                className="eos-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-4">
              <input
                type="text"
                aria-label="Document tags comma separated"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Tags (comma-separated, e.g., GovID, 2026)"
                className="eos-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-6">
              <input
                type="text"
                aria-label="Document notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Private notes or reference number"
                className="eos-input w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={uploading}
                className="eos-btn-primary w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? 'Uploading...' : 'Upload'}
              </button>
            </div>
          </div>
        </form>
      </GlassReveal>

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#9AA5A0]" />
          <input
            type="search"
            aria-label="Search documents"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search documents by title, filename, or tag..."
            className="eos-input w-full rounded-xl pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          aria-label="Filter documents by category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="eos-input rounded-xl px-3 py-2 text-sm"
        >
          <option value="all">All Categories</option>
          <option value="Identity">Identity</option>
          <option value="Financial">Financial</option>
          <option value="Medical">Medical</option>
          <option value="Legal">Legal</option>
          <option value="Work">Work</option>
          <option value="General">General</option>
        </select>
      </div>

      {/* Document Grid */}
      {filtered.length === 0 ? (
        <div className="eos-glass rounded-3xl p-12 text-center space-y-2">
          <p className="font-display text-base font-semibold text-[#F6F3EC]">
            {documents.length === 0 ? 'Your Private Vault is empty' : 'No matching documents found'}
          </p>
          <p className="text-xs text-[#9AA5A0]">
            {documents.length === 0
              ? 'Upload IDs, receipts, contracts, or medical files above to keep them isolated in your private vault.'
              : 'Try adjusting your search query or category filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((doc, idx) => {
            const expState = getDocumentExpirationStatus(doc);
            return (
              <GlassReveal key={doc.id} delay={Math.min(idx * 0.04, 0.2)}>
                <div className="eos-glass eos-glass-interactive rounded-2xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <FileText className="h-5 w-5 text-[#E4B464] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#F6F3EC]">{doc.title}</p>
                        <p className="truncate text-xs text-[#9AA5A0] tabular-nums">
                          {doc.category} · {formatBytes(doc.file_size)} · {doc.file_name}
                        </p>
                        {doc.tags.length > 0 && (
                          <p className="mt-1 text-xs text-[#9AA5A0]">Tags: {doc.tags.join(', ')}</p>
                        )}
                        {doc.expiration_date && (
                          <p
                            className={`mt-1 text-xs font-mono tabular-nums ${
                              expState === 'expired'
                                ? 'text-rose-400'
                                : expState === 'expiring_soon'
                                  ? 'text-amber-300'
                                  : 'text-[#38D399]'
                            }`}
                          >
                            {expState === 'expired'
                              ? `Expired ${doc.expiration_date}`
                              : expState === 'expiring_soon'
                                ? `Expiring soon: ${doc.expiration_date}`
                                : `Valid until ${doc.expiration_date}`}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => handlePreview(doc)}
                      className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-[#F6F3EC] hover:border-[#E4B464] transition-colors whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownload(doc)}
                      className="eos-glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-[#38D399] hover:border-[#38D399] transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete document ${doc.title}`}
                      onClick={() => onDeleteDocument(doc.id)}
                      className="eos-glass-subtle ml-auto inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs text-[#9AA5A0] hover:border-rose-500/50 hover:text-rose-400 transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </GlassReveal>
            );
          })}
        </div>
      )}

      {/* Private Preview Modal */}
      <AnimatePresence>
        {previewDoc && (
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${previewDoc.doc.title}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="eos-glass-elevated w-full max-w-3xl rounded-3xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#F6F3EC]">{previewDoc.doc.title}</h3>
                  <p className="text-xs text-[#9AA5A0]">{previewDoc.doc.file_name} · Private Authenticated Preview</p>
                </div>
                <button
                  type="button"
                  aria-label="Close document preview"
                  onClick={closePreview}
                  className="eos-glass-subtle rounded-xl p-1.5 text-[#9AA5A0] hover:text-[#F6F3EC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="eos-glass-subtle max-h-[65vh] overflow-auto rounded-2xl p-4">
                {previewDoc.textContent !== undefined ? (
                  <pre className="whitespace-pre-wrap font-mono text-xs text-[#F6F3EC]">{previewDoc.textContent}</pre>
                ) : previewDoc.doc.mime_type.startsWith('image/') && previewDoc.blobUrl ? (
                  <img
                    src={previewDoc.blobUrl}
                    alt={previewDoc.doc.title}
                    className="mx-auto max-h-[55vh] rounded-lg object-contain"
                  />
                ) : previewDoc.doc.mime_type === 'application/pdf' && previewDoc.blobUrl ? (
                  <iframe
                    title={previewDoc.doc.title}
                    src={previewDoc.blobUrl}
                    className="h-[55vh] w-full rounded-lg"
                  />
                ) : (
                  <p className="text-sm text-[#9AA5A0]">
                    Inline preview is not supported for this file format. Use Download to open locally.
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
