/**
 * connection — what the app remembers about the endpoint, and what it refuses to.
 *
 * A connection is not document data: it belongs to this browser, on this
 * machine, and it is allowed to fail. Same contract as the kit's preference
 * modules — validate before use, never write what could not be read back.
 *
 * The token is deliberately the exception. An API token is a credential, so it
 * goes to `sessionStorage`: it survives a reload, dies with the tab, and never
 * sits in a file, a URL or a log.
 */

import { normalizeBaseUrl } from '../llm/client';

export interface Connection {
  baseUrl: string;
  model: string;
  temperature: number;
  maxTokens: number;
}

export const DEFAULT_CONNECTION: Connection = {
  baseUrl: 'http://127.0.0.1:1234/v1',
  model: '',
  temperature: 0.9,
  maxTokens: 120,
};

const CONNECTION_KEY = 'contextchamber.connection';
const TOKEN_KEY = 'contextchamber.token';

const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value));

function store(kind: 'local' | 'session'): Storage | null {
  try {
    const found = kind === 'local' ? localStorage : sessionStorage;
    return found ?? null;
  } catch {
    return null;
  }
}

export function loadConnection(): Connection {
  try {
    const raw = store('local')?.getItem(CONNECTION_KEY);
    if (!raw) return DEFAULT_CONNECTION;
    const parsed = JSON.parse(raw) as Partial<Connection>;
    const baseUrl = typeof parsed.baseUrl === 'string' ? parsed.baseUrl : DEFAULT_CONNECTION.baseUrl;
    const model = typeof parsed.model === 'string' ? parsed.model : '';
    const temperature =
      typeof parsed.temperature === 'number' && Number.isFinite(parsed.temperature)
        ? clamp(parsed.temperature, 0, 2)
        : DEFAULT_CONNECTION.temperature;
    const maxTokens =
      typeof parsed.maxTokens === 'number' && Number.isFinite(parsed.maxTokens)
        ? clamp(Math.round(parsed.maxTokens), 16, 4096)
        : DEFAULT_CONNECTION.maxTokens;
    return { baseUrl, model, temperature, maxTokens };
  } catch {
    return DEFAULT_CONNECTION;
  }
}

export function saveConnection(connection: Connection): void {
  try {
    store('local')?.setItem(
      CONNECTION_KEY,
      JSON.stringify({
        ...connection,
        baseUrl: normalizeBaseUrl(connection.baseUrl),
        temperature: clamp(connection.temperature, 0, 2),
        maxTokens: clamp(Math.round(connection.maxTokens), 16, 4096),
      }),
    );
  } catch {
    // Private window, full quota, or a blocked store. Forgetting is not failing.
  }
}

export function loadToken(): string {
  try {
    return store('session')?.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveToken(token: string): void {
  try {
    if (token) store('session')?.setItem(TOKEN_KEY, token);
    else store('session')?.removeItem(TOKEN_KEY);
  } catch {
    // Same as above.
  }
}
