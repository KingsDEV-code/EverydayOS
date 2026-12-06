import {
  buildStaticFinanceCsv,
  getStaticDocumentDataUrl,
  handleStaticApi,
} from './staticFallback';

// In-memory session token holder (never persisted to localStorage/sessionStorage;
// HttpOnly cookie handles reload persistence alongside X-Requested-With header).
let inMemoryToken: string | null = null;
let staticHostDetected =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');

export function setInMemoryToken(token: string | null): void {
  inMemoryToken = token;
}

export function isStaticHostMode(): boolean {
  return staticHostDetected;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (staticHostDetected) {
    return handleStaticApi<T>(path, options);
  }

  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'EverydayOS');
  if (inMemoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (err) {
    // Offline or static host without backend API
    staticHostDetected = true;
    try {
      return await handleStaticApi<T>(path, options);
    } catch {
      throw err;
    }
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const isJsonResponse = contentType.includes('application/json');

  // If a static web server (GitHub Pages / Netlify / preview) returns HTML instead of JSON for /api/*
  if (!isJsonResponse && (res.status === 404 || res.status === 405 || res.ok)) {
    staticHostDetected = true;
    return handleStaticApi<T>(path, options);
  }

  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = { error: text };
    }
  }

  if (!res.ok) {
    throw new ApiError(
      String(json.error || `Request failed (${res.status})`),
      res.status,
      json
    );
  }

  return json as T;
}

export async function fetchDocumentBlob(docId: string, inline: boolean): Promise<Blob> {
  if (staticHostDetected) {
    const info = getStaticDocumentDataUrl(docId);
    if (!info) throw new Error('Document not found or access denied.');
    const res = await fetch(info.dataUrl);
    return res.blob();
  }

  const headers: Record<string, string> = { 'X-Requested-With': 'EverydayOS' };
  if (inMemoryToken) headers.Authorization = `Bearer ${inMemoryToken}`;
  const res = await fetch(`/api/documents/${docId}/download${inline ? '?inline=1' : ''}`, {
    credentials: 'include',
    headers,
  });
  if (!res.ok) throw new Error('Could not load private document.');
  return res.blob();
}

export async function downloadFinanceCsv(): Promise<void> {
  let csvContent: string;
  if (staticHostDetected) {
    csvContent = buildStaticFinanceCsv();
  } else {
    const headers: Record<string, string> = { 'X-Requested-With': 'EverydayOS' };
    if (inMemoryToken) headers.Authorization = `Bearer ${inMemoryToken}`;
    const res = await fetch('/api/finance/export.csv', { credentials: 'include', headers });
    if (!res.ok) throw new Error('Could not export CSV.');
    csvContent = await res.text();
  }
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'everydayos-finance-report.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
