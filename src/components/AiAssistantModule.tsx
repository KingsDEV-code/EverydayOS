import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Lock, Send, ShieldAlert, Sparkles, Unlock, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { GlassReveal } from './GlassMotion';
import type { AiActionProposal } from '../types/everyday';

interface AiAssistantModuleProps {
  onActionConfirmed: () => Promise<void>;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  proposals?: AiActionProposal[];
  confirmedIds?: string[];
  dismissedIds?: string[];
  referencedDocuments?: Array<{ id: string; title: string }>;
}

const EXAMPLE_PROMPTS = [
  'Show my upcoming tasks and priorities.',
  'Summarize my monthly expenses and unpaid bills.',
  'Create a shopping list for a healthy weekend breakfast.',
  'Remind me about my appointment tomorrow morning.',
  'Organize my schedule for this week.',
  'Find my saved documents.',
];

export const AiAssistantModule: React.FC<AiAssistantModuleProps> = ({ onActionConfirmed }) => {
  const [status, setStatus] = useState<{
    configured: boolean;
    enabledByPlatform: boolean;
    provider: string;
    model: string;
  } | null>(null);
  const [allowDocSearch, setAllowDocSearch] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    apiFetch<{ configured: boolean; enabledByPlatform: boolean; provider: string; model: string }>('/api/ai/status')
      .then(setStatus)
      .catch(() => setStatus({ configured: false, enabledByPlatform: true, provider: 'Google Gemini', model: 'gemini-4-hydrogen' }));
  }, []);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;
    setError(null);
    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text: trimmed };
    setTurns((prev) => [...prev, userTurn]);
    setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{
        configured: boolean;
        provider: string;
        model: string;
        reply: string;
        proposedActions: AiActionProposal[];
        referencedDocuments: Array<{ id: string; title: string }>;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ prompt: trimmed, allowDocumentSearch: allowDocSearch }),
      });

      setTurns((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          proposals: res.proposedActions,
          confirmedIds: [],
          dismissedIds: [],
          referencedDocuments: res.referencedDocuments,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmProposal = async (turnId: string, proposal: AiActionProposal) => {
    try {
      await apiFetch('/api/ai/confirm-action', {
        method: 'POST',
        body: JSON.stringify({ actionType: proposal.actionType, payload: proposal.payload }),
      });
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? { ...t, confirmedIds: [...(t.confirmedIds || []), proposal.id] }
            : t
        )
      );
      await onActionConfirmed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute confirmed action.');
    }
  };

  const handleDismissProposal = (turnId: string, proposalId: string) => {
    setTurns((prev) =>
      prev.map((t) =>
        t.id === turnId
          ? { ...t, dismissedIds: [...(t.dismissedIds || []), proposalId] }
          : t
      )
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">AI Personal Assistant</h1>
          <p className="text-sm text-[#9AA5A0]">
            Natural-language scheduling, summarization, and task creation with mandatory confirmation before database writes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAllowDocSearch((prev) => !prev)}
          aria-pressed={allowDocSearch}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            allowDocSearch
              ? 'border-[#38D399]/60 bg-[#38D399]/15 text-[#38D399]'
              : 'eos-glass-subtle text-[#9AA5A0] hover:text-[#F6F3EC]'
          }`}
        >
          {allowDocSearch ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          Document Search Permission: {allowDocSearch ? 'Granted' : 'Off'}
        </button>
      </div>

      {/* Clear Unconfigured Setup State */}
      {status && !status.configured && (
        <GlassReveal>
          <div className="eos-glass rounded-3xl border-amber-500/40 p-6 space-y-2">
            <div className="flex items-center gap-2 text-amber-300">
              <ShieldAlert className="h-5 w-5" />
              <h2 className="font-display text-base font-semibold">AI Provider Setup Required</h2>
            </div>
            <p className="text-sm text-[#9AA5A0] leading-relaxed">
              Server-side AI credentials (<span className="font-mono text-[#F6F3EC]">GEMINI_API_KEY</span>) are not configured in this environment.
              EverydayOS uses a server-side provider abstraction ({status.provider} / {status.model}) and will not generate simulated responses.
              Configure <span className="font-mono text-[#F6F3EC]">GEMINI_API_KEY</span> in your server Secrets panel to activate live intelligence.
            </p>
          </div>
        </GlassReveal>
      )}

      {status && !status.enabledByPlatform && (
        <div className="eos-glass rounded-2xl p-5 text-sm text-[#9AA5A0]">
          The AI Personal Assistant is currently paused by the platform administrator.
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/50 backdrop-blur-md px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Quick Suggestions */}
      <div className="flex flex-wrap gap-2">
        {EXAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={!status?.configured || !status?.enabledByPlatform || sending}
            onClick={() => sendPrompt(prompt)}
            className="eos-glass-subtle rounded-xl px-3.5 py-1.5 text-xs text-[#9AA5A0] hover:border-[#E4B464]/60 hover:text-[#F6F3EC] disabled:opacity-45 transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Conversation History */}
      <div className="eos-glass-elevated rounded-3xl p-6 space-y-4 min-h-[340px] max-h-[520px] overflow-y-auto">
        {turns.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center space-y-2">
            <Sparkles className="h-7 w-7 text-[#E4B464]" />
            <p className="font-display text-base font-semibold text-[#F6F3EC]">Ask EverydayOS anything about your workspace</p>
            <p className="max-w-md text-xs text-[#9AA5A0]">
              Try asking for a monthly expense summary, upcoming bills, a shopping list, or a reminder. Any proposed changes will wait for your explicit confirmation.
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {turns.map((turn) => (
              <motion.div
                key={turn.id}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-2xl p-4 ${
                  turn.role === 'user'
                    ? 'ml-auto max-w-2xl bg-[#E4B464]/22 border border-[#E4B464]/45 backdrop-blur-md'
                    : 'mr-auto max-w-3xl eos-glass-subtle'
                }`}
              >
                <p className="mb-1 text-[11px] font-medium text-[#9AA5A0]">
                  {turn.role === 'user' ? 'You' : `${status?.provider || 'EverydayOS Assistant'}`}
                </p>
                <p className="whitespace-pre-wrap text-sm text-[#F6F3EC] leading-relaxed">{turn.text}</p>

                {turn.referencedDocuments && turn.referencedDocuments.length > 0 && (
                  <div className="mt-3 border-t border-white/10 pt-2 text-xs text-[#38D399]">
                    Referenced Vault Documents: {turn.referencedDocuments.map((d) => d.title).join(', ')}
                  </div>
                )}

                {turn.proposals && turn.proposals.length > 0 && (
                  <div className="mt-4 space-y-2.5 border-t border-white/10 pt-3">
                    <p className="text-xs font-semibold text-[#38D399]">Confirmation Required Before Saving:</p>
                    {turn.proposals.map((prop) => {
                      const isConfirmed = turn.confirmedIds?.includes(prop.id);
                      const isDismissed = turn.dismissedIds?.includes(prop.id);
                      return (
                        <div
                          key={prop.id}
                          className="eos-glass-subtle flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <p className="text-xs font-medium text-[#F6F3EC]">{prop.summary}</p>
                            <p className="text-[11px] text-[#9AA5A0]">Action: {prop.actionType.replace(/_/g, ' ')}</p>
                          </div>
                          {isConfirmed ? (
                            <span className="text-xs font-medium text-[#38D399]">Saved to workspace</span>
                          ) : isDismissed ? (
                            <span className="text-xs text-[#9AA5A0]">Cancelled</span>
                          ) : (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleConfirmProposal(turn.id, prop)}
                                className="eos-btn-teal inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                              >
                                <Check className="h-3.5 w-3.5" />
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDismissProposal(turn.id, prop.id)}
                                className="eos-glass-subtle inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs text-[#9AA5A0] hover:text-[#F6F3EC] whitespace-nowrap"
                              >
                                <X className="h-3.5 w-3.5" />
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="flex gap-2.5"
      >
        <input
          type="text"
          aria-label="Ask EverydayOS Assistant"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!status?.configured || !status?.enabledByPlatform || sending}
          placeholder={
            status?.configured
              ? 'Ask to summarize expenses, schedule tasks, or find documents...'
              : 'Configure GEMINI_API_KEY in Secrets to enable assistant queries'
          }
          className="eos-input flex-1 rounded-2xl px-4 py-3 text-sm disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!status?.configured || !status?.enabledByPlatform || sending || !input.trim()}
          className="eos-btn-primary inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <Send className="h-4 w-4" />
          {sending ? 'Thinking...' : 'Send'}
        </button>
      </form>
    </div>
  );
};
