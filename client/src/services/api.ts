/**
 * api.ts — Axios instance with JWT interceptors.
 *
 * Parent token: stored in memory + sessionStorage (clears on tab close).
 * Child token: stored in memory + sessionStorage.
 *
 * On 401:
 *  1. Pending session POST bodies are queued in sessionStorage under 'nl_retry_queue'.
 *  2. The user is redirected to re-login via the registered 401 handler.
 *  3. After successful re-login, call flushRetryQueue() to resubmit pending sessions.
 */

import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';

// In development with the Vite proxy configured, VITE_API_URL should be empty
// so all /api/* calls go to the same origin (localhost:5173) and Vite proxies
// them to the Express server. In production set VITE_API_URL to the deployed URL.
const BASE_URL = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: false,
  headers: { 'Content-Type': 'application/json' },
});

// Expose so the error helper can reference it in messages
export const API_BASE_URL = BASE_URL || '(same origin via Vite proxy)';

// ── In-memory token store (primary; sessionStorage as backup across page refresh) ──

let _parentToken: string | null = sessionStorage.getItem('nl_parent_token');
let _childToken:  string | null = sessionStorage.getItem('nl_child_token');

// ─── Request interceptor — attach JWT ─────────────────────────────────────────
//
// Route-aware token selection:
//  • /api/children/* and /api/reports/* require a PARENT token.
//  • /api/child/*  requires a CHILD token.
//  • /api/auth/*   uses whichever is appropriate (handled per-call below).
//  • All other routes: try child first, fall back to parent.
//
// This prevents the child token from being sent to parent-only endpoints
// (which would return 403 and make the dashboard look empty).
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const url = config.url ?? '';

  let token: string | null;

  if (
    url.startsWith('/api/children') ||
    url.startsWith('/api/reports')
  ) {
    // Parent-only endpoints: never send child token
    token = _parentToken;
  } else if (url.startsWith('/api/child/')) {
    // Child-only endpoints: never send parent token
    token = _childToken;
  } else {
    // Everything else (auth, health, etc.): child token takes priority
    token = _childToken ?? _parentToken;
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─── Response interceptor — handle 401 ───────────────────────────────────────
let _on401: (() => void) | null = null;

/** Register a callback to be invoked when any request gets a 401. */
export function register401Handler(cb: () => void): void {
  _on401 = cb;
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Queue the original request config if it was a session submission
      const cfg: AxiosRequestConfig = error.config;
      if (cfg.url?.includes('/api/child/sessions') && cfg.data) {
        enqueueRetry(cfg.data as string);
      }
      // Notify the auth store so the UI can show re-login
      _on401?.();
    }
    return Promise.reject(error);
  },
);

// ─── Retry queue helpers ──────────────────────────────────────────────────────

const QUEUE_KEY = 'nl_retry_queue';

function enqueueRetry(sessionData: string): void {
  const existing: string[] = JSON.parse(sessionStorage.getItem(QUEUE_KEY) ?? '[]');
  existing.push(sessionData);
  sessionStorage.setItem(QUEUE_KEY, JSON.stringify(existing));
}

/** Call this after a successful re-login to resubmit queued session POSTs. */
export async function flushRetryQueue(): Promise<void> {
  const queue: string[] = JSON.parse(sessionStorage.getItem(QUEUE_KEY) ?? '[]');
  if (queue.length === 0) return;
  sessionStorage.removeItem(QUEUE_KEY);
  await Promise.allSettled(
    queue.map((data) => api.post('/api/child/sessions', JSON.parse(data))),
  );
}

// ─── Token helpers — always use sessionStorage (never localStorage) ───────────

export function setChildToken(token: string): void {
  _childToken = token;
  sessionStorage.setItem('nl_child_token', token);
}

export function clearChildToken(): void {
  _childToken = null;
  sessionStorage.removeItem('nl_child_token');
}

export function setParentToken(token: string): void {
  _parentToken = token;
  sessionStorage.setItem('nl_parent_token', token);
}

export function clearParentToken(): void {
  _parentToken = null;
  sessionStorage.removeItem('nl_parent_token');
}

export function getChildToken(): string | null {
  return _childToken;
}

export function getParentToken(): string | null {
  return _parentToken;
}

// ─── Structured error helpers ─────────────────────────────────────────────────

/**
 * Shape of the structured error object returned by the server on 4xx responses.
 * Older string-only errors are also handled gracefully.
 */
export interface ApiErrorBody {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Extract a structured error from an axios error.
 * Returns null if the request never reached the server (network error).
 */
export function parseApiError(err: unknown): { body: ApiErrorBody | null; isNetwork: boolean; networkMessage?: string } {
  const axiosErr = err as { response?: { data?: { error?: ApiErrorBody | string } }; request?: unknown; config?: { url?: string } };
  if (!axiosErr.response) {
    // No response = network error (server down, CORS, timeout, proxy misconfigured)
    const url = axiosErr.config?.url ?? '/api';
    const target = BASE_URL || 'localhost:3001 (via Vite proxy)';
    const networkMessage = import.meta.env.DEV
      ? `Cannot reach server at ${target} — is "npm run dev" running? (URL: ${url})`
      : 'Cannot reach the server. Check your connection.';
    return { body: null, isNetwork: Boolean(axiosErr.request), networkMessage };
  }
  const raw = axiosErr.response.data?.error;
  if (!raw) return { body: { code: 'UNKNOWN', message: 'Unknown server error' }, isNetwork: false };
  if (typeof raw === 'string') return { body: { code: 'LEGACY', message: raw }, isNetwork: false };
  return { body: raw, isNetwork: false };
}
