import { GoogleGenAI, Type } from '@google/genai';
import type { AiActionProposal } from '../src/types/everyday';

export interface AiUserContext {
  fullName: string;
  currency: string;
  todayIso: string;
  tasksSummary: Array<{ id: string; title: string; status: string; priority: string; due_date: string | null }>;
  eventsSummary: Array<{ title: string; start_time: string; location: string }>;
  billsSummary: Array<{ name: string; amount: number; due_date: string; status: string }>;
  monthlyExpensesTotal: number;
  monthlyIncomeTotal: number;
  documentsSummary: Array<{ id: string; title: string; category: string; expiration_date: string | null }>;
  notesSummary: Array<{ title: string; note_type: string; category: string }>;
}

export interface AiAssistantReply {
  configured: boolean;
  provider: string;
  model: string;
  reply: string;
  proposedActions: AiActionProposal[];
  referencedDocuments: Array<{ id: string; title: string }>;
}

export interface AiProvider {
  readonly name: string;
  readonly model: string;
  isConfigured(): boolean;
  respond(prompt: string, context: AiUserContext, allowDocumentSearch: boolean): Promise<AiAssistantReply>;
}

export class GeminiAiProvider implements AiProvider {
  readonly name = 'Google Gemini';
  readonly model = 'gemini-4-hydrogen';

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  }

  async respond(
    prompt: string,
    context: AiUserContext,
    allowDocumentSearch: boolean
  ): Promise<AiAssistantReply> {
    if (!this.isConfigured()) {
      return {
        configured: false,
        provider: this.name,
        model: this.model,
        reply: 'AI credentials are not configured on the server yet. Set GEMINI_API_KEY in your server environment secrets to activate the EverydayOS Personal Assistant.',
        proposedActions: [],
        referencedDocuments: [],
      };
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const sanitizedContext = {
      ...context,
      documentsSummary: allowDocumentSearch ? context.documentsSummary : [],
    };

    const systemInstruction = `You are the EverydayOS Personal Assistant. You help users organize their daily tasks, calendar, reminders, shopping lists, expenses, appointments, and personal documents.
Today's date is ${context.todayIso}. The user's preferred currency is ${context.currency}.
You must be concise, accurate, and grounded strictly in the provided user workspace data. Never invent fake tasks, bills, or documents that are not in the context.
If document search permission is disabled (allowDocumentSearch=${allowDocumentSearch}), explain politely if the user asks to search their documents that Document Search Permission needs to be toggled on.
When the user asks to create a task, reminder, shopping list, expense record, or appointment, emit a structured item in proposedActions with requiresConfirmation: true and clear human-readable summary so the user can confirm before any database write occurs.`;

    const response = await ai.models.generateContent({
      model: this.model,
      contents: `User workspace snapshot:\n${JSON.stringify(sanitizedContext)}\n\nUser request:\n${prompt}`,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Helpful natural language answer grounded in the user workspace data.',
            },
            proposedActions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actionType: {
                    type: Type.STRING,
                    description: 'One of: create_task, create_reminder, create_shopping_list, record_expense, create_appointment',
                  },
                  summary: {
                    type: Type.STRING,
                    description: 'Human-readable summary of the proposed action for confirmation.',
                  },
                  title: { type: Type.STRING },
                  dueDate: { type: Type.STRING },
                  priority: { type: Type.STRING },
                  category: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  startTime: { type: Type.STRING },
                  location: { type: Type.STRING },
                },
              },
            },
            referencedDocumentIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['reply'],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as {
      reply?: string;
      proposedActions?: Array<Record<string, unknown>>;
      referencedDocumentIds?: string[];
    };

    const allowedTypes = new Set([
      'create_task',
      'create_reminder',
      'create_shopping_list',
      'record_expense',
      'create_appointment',
    ]);

    const proposedActions: AiActionProposal[] = (parsed.proposedActions ?? [])
      .filter((a) => allowedTypes.has(String(a.actionType)))
      .map((a, idx) => ({
        id: `prop_${Date.now()}_${idx}`,
        actionType: String(a.actionType) as AiActionProposal['actionType'],
        summary: String(a.summary || a.title || 'Confirm action'),
        requiresConfirmation: true,
        payload: {
          title: a.title ?? '',
          dueDate: a.dueDate ?? context.todayIso,
          priority: a.priority ?? 'medium',
          category: a.category ?? 'Personal',
          amount: a.amount ?? 0,
          items: Array.isArray(a.items) ? a.items : [],
          startTime: a.startTime ?? `${context.todayIso}T09:00:00`,
          location: a.location ?? '',
        },
      }));

    const referencedIds = new Set(parsed.referencedDocumentIds ?? []);
    const referencedDocuments = allowDocumentSearch
      ? context.documentsSummary
          .filter((d) => referencedIds.has(d.id))
          .map((d) => ({ id: d.id, title: d.title }))
      : [];

    return {
      configured: true,
      provider: this.name,
      model: this.model,
      reply: parsed.reply || 'Here is what I found in your workspace.',
      proposedActions,
      referencedDocuments,
    };
  }
}

export const aiProvider: AiProvider = new GeminiAiProvider();
