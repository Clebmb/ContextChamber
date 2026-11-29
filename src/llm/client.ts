/**
 * client — the OpenAI-compatible client, by hand.
 *
 * Why not a SDK: the chamber mutates `temperature`, `top_p`, `presence_penalty`,
 * `frequency_penalty`, `repeat_penalty`, `seed` and `logit_bias` per turn, and
 * LM Studio accepts all of them. The SDK's types do not, so every interesting
 * request would need a cast. This file also needs three things an SDK hides:
 * the raw body it sent (the run log records it), the retry-with-backoff state a
 * shared endpoint produces, and a diagnostic per failure mode.
 *
 * Two rules from the roadmap live here:
 *
 *   • ASSUME CONTENTION. One LM Studio has one model in memory and queues
 *     everyone else, so a 503 or 429 is `QUEUED` and retried, never an error.
 *   • NAME THE FAILURE. "Failed to fetch" is a browser shrug that covers a dead
 *     host AND a CORS block. Those have different fixes, so they are told apart
 *     with a no-cors probe and reported in different words.
 */

export type FailureKind =
  | 'cors'
  | 'unreachable'
  | 'auth'
  | 'not-found'
  | 'model'
  | 'busy'
  | 'timeout'
  | 'cancelled'
  | 'server'
  | 'shape';

export interface Failure {
  kind: FailureKind;
  title: string;
  /** What to do about it, in one sentence. */
  fix: string;
  /** Whatever the endpoint said, or an empty string. */
  detail: string;
}

const COPY: Record<FailureKind, { title: string; fix: string }> = {
  cors: {
    title: 'BLOCKED BY CORS',
    fix: 'LM STUDIO → DEVELOPER → SERVER SETTINGS → ENABLE CORS, or start it with: lms server start --cors',
  },
  unreachable: {
    title: 'NO ANSWER FROM ENDPOINT',
    fix: 'CHECK THE ADDRESS AND PORT, THAT LM STUDIO IS SERVING, AND THAT "SERVE ON LOCAL NETWORK" IS ON.',
  },
  auth: {
    title: 'ENDPOINT REFUSED THE TOKEN',
    fix: 'CREATE A TOKEN IN LM STUDIO → DEVELOPER → MANAGE TOKENS, THEN PASTE IT ABOVE.',
  },
  'not-found': {
    title: 'NO SUCH ENDPOINT',
    fix: 'THE BASE URL USUALLY ENDS IN /v1 — E.G. http://HOST:1234/v1.',
  },
  model: {
    title: 'THE MODEL OR THE REQUEST WAS REFUSED',
    fix: 'PICK A MODEL FROM THE LIST AND LOAD IT IN LM STUDIO. IF IT IS LOADED, THE SERVER REFUSED A SAMPLING VALUE INSTEAD (TEMPERATURE, MAX TOKENS OR A PENALTY) — ITS OWN WORDS ARE ABOVE.',
  },
  busy: {
    title: 'ENDPOINT BUSY',
    fix: 'ANOTHER CLIENT IS USING THE MODEL. THE REQUEST IS QUEUED AND RETRIED.',
  },
  timeout: {
    title: 'NO FIRST TOKEN',
    fix: 'A COLD MODEL CAN TAKE A MINUTE TO LOAD. TRY AGAIN, OR LOAD IT IN LM STUDIO FIRST.',
  },
  cancelled: {
    title: 'STOPPED',
    fix: 'THE REQUEST WAS CANCELLED.',
  },
  server: {
    title: 'ENDPOINT ERROR',
    fix: 'CHECK THE LM STUDIO LOG (lms log stream) FOR THE SERVER-SIDE REASON.',
  },
  shape: {
    title: 'REQUEST NOT SENT',
    fix: 'A BASE URL AND A MODEL ARE BOTH REQUIRED.',
  },
};

export function failure(kind: FailureKind, detail = ''): Failure {
  return { kind, title: COPY[kind].title, fix: COPY[kind].fix, detail };
}

export function asFailure(error: unknown): Failure {
  if (typeof error === 'object' && error !== null && 'kind' in error && 'title' in error) {
    return error as Failure;
  }
  const detail = error instanceof Error ? error.message : String(error);
  return failure('server', detail);
}

export interface Endpoint {
  baseUrl: string;
  apiKey?: string;
}

export interface Sampling {
  temperature: number;
  maxTokens: number;
  seed?: number;
  /** LM Studio accepts these per request; the governor moves them per turn. */
  presencePenalty?: number;
  frequencyPenalty?: number;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ModelInfo {
  id: string;
  /** Known only when the server's native model endpoint answered. */
  loaded: boolean | null;
}

export type StreamEvent =
  | { type: 'queued'; attempt: number; waitMs: number }
  | { type: 'open' }
  | { type: 'token'; text: string }
  /** A reasoning model thinking out loud. Progress, not speech. */
  | { type: 'thinking'; text: string; tokens: number };

export interface StreamResult {
  /** SSE chunks received: a cheap proxy for tokens, not a tokenizer's count. */
  tokens: number;
  ms: number;
  /** Everything the model produced, content and reasoning together. */
  text: string;
  /** True when it only ever thought: the text above is the reasoning. */
  reasoningOnly: boolean;
}

/**
 * Every request this tab currently has open, so they can all be stopped at once.
 *
 * There is no "cancel generation" route in an OpenAI-compatible server: the only
 * cancellation HTTP offers is closing the connection, and a killed tab closes
 * all of its own. That leaves other clients alone, which is the point — the
 * machine serving the models is not ours to stop.
 */
const inflight = new Set<AbortController>();

/** Abort every open request from this tab. Returns how many were stopped. */
export function abortAllRequests(): number {
  const count = inflight.size;
  for (const controller of inflight) controller.abort();
  inflight.clear();
  return count;
}

const MAX_ATTEMPTS = 4;
const FIRST_TOKEN_MS = 45_000;
const PROBE_MS = 2_500;

/**
 * A base URL the rest of this file can trust: scheme, no trailing slash, and
 * ending in `/v1`. Forgiving on input because "LM Studio on :1234" is what
 * people paste, and the `/v1` is the part everyone forgets.
 */
export function normalizeBaseUrl(raw: string): string {
  let value = raw.trim();
  if (!value) return '';
  if (!/^https?:\/\//i.test(value)) value = `http://${value}`;
  value = value.replace(/\/+$/, '');
  value = value.replace(/\/(v1\/)?(chat\/completions|completions|models)$/i, '/v1');
  if (!/\/v1$/i.test(value)) value = `${value}/v1`;
  return value;
}

function originOf(base: string): string {
  return base.replace(/\/v1$/, '');
}

function headers(apiKey?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
  };
}

function isAbort(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: string }).name === 'AbortError';
}

const wait = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(failure('cancelled'));
      },
      { once: true },
    );
  });

/**
 * Is anything listening there at all? A `no-cors` request cannot read the
 * answer, which is exactly the point: it resolves for a 401 or a 404, and
 * rejects only when nothing answered. That is what separates "CORS is off" from
 * "that host is not up".
 */
async function reachable(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_MS);
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function networkFailure(base: string, error: unknown): Promise<Failure> {
  if (isAbort(error)) return failure('cancelled');
  const answered = await reachable(`${base}/models`);
  return answered ? failure('cors') : failure('unreachable', `${base}/models`);
}

async function responseFailure(response: Response): Promise<Failure> {
  const detail = (await response.text().catch(() => '')).slice(0, 400);
  if (response.status === 401 || response.status === 403) return failure('auth', detail || `${response.status}`);
  // A 404 is the base URL being wrong (no such route) or the model id being
  // wrong (LM Studio answers 404 for an unloaded model on some builds). The
  // body is the only thing that tells them apart, and they need different fixes.
  if (response.status === 404 && /model/i.test(detail)) return failure('model', detail);
  if (response.status === 404) return failure('not-found', detail || '404');
  if (response.status === 429 || response.status === 503) return failure('busy', detail || `${response.status}`);
  if (response.status === 400 || response.status === 422) return failure('model', detail || `${response.status}`);
  if (response.status >= 500) return failure('server', `${response.status} ${detail}`.trim());
  return failure('server', `${response.status} ${detail}`.trim());
}

/**
 * The models the server offers, and — where the server's own REST API answers —
 * which of them are actually held in memory. Loaded matters: with JIT loading
 * and "keep only the last model", two seats on different models evict each other
 * on every turn.
 */
export async function listModels(endpoint: Endpoint, signal?: AbortSignal): Promise<ModelInfo[]> {
  const base = normalizeBaseUrl(endpoint.baseUrl);
  if (!base) throw failure('shape', 'BASE URL IS EMPTY');

  const own = new AbortController();
  const stopped = signal ? AbortSignal.any([signal, own.signal]) : own.signal;
  inflight.add(own);

  let response: Response;
  try {
    response = await fetch(`${base}/models`, { headers: headers(endpoint.apiKey), signal: stopped });
  } catch (error) {
    throw await networkFailure(base, error);
  } finally {
    inflight.delete(own);
  }
  if (!response.ok) throw await responseFailure(response);

  const body = (await response.json().catch(() => null)) as { data?: { id?: unknown }[] } | null;
  const ids = (body?.data ?? [])
    .map((entry) => (typeof entry.id === 'string' ? entry.id : ''))
    .filter((id) => id.length > 0);

  const loaded = await loadedIds(base, endpoint.apiKey);
  return ids.map((id) => ({ id, loaded: loaded ? loaded.has(id) : null }));
}

/** The native model list, tolerated to be absent, old, or auth-gated. */
async function loadedIds(base: string, apiKey?: string): Promise<Set<string> | null> {
  const origin = originOf(base);
  for (const path of ['/api/v1/models', '/api/v0/models']) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_MS);
    try {
      const response = await fetch(`${origin}${path}`, { headers: headers(apiKey), signal: controller.signal });
      if (!response.ok) continue;
      const body = (await response.json()) as { data?: { id?: unknown; state?: unknown }[] };
      const held = new Set<string>();
      for (const entry of body.data ?? []) {
        if (typeof entry.id === 'string' && entry.state === 'loaded') held.add(entry.id);
      }
      return held;
    } catch {
      // Older build, no native API, or a mixed-content block. Not knowing is fine.
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

interface ChatChunk {
  choices?: {
    /**
     * `content` is what the model says. `reasoning_content` (and the older
     * `reasoning`) is what a thinking model says to itself first — LM Studio
     * emits it for DeepSeek/Qwen reasoning templates, and a parser that only
     * looks at `content` sees a model that never opens its mouth.
     */
    delta?: { content?: string; reasoning_content?: string; reasoning?: string };
    message?: { content?: string; reasoning_content?: string };
    finish_reason?: string | null;
  }[];
}

/**
 * One completion, streamed. Emits `queued` while it retries a contended
 * endpoint, `open` on the first byte, then `token` per delta.
 *
 * The first-token timer is separate from the request: a cold 30B model can sit
 * silent for half a minute while it loads, and that is not the same failure as
 * a dead socket.
 */
export async function streamChat(request: {
  endpoint: Endpoint;
  model: string;
  messages: ChatMessage[];
  sampling: Sampling;
  signal?: AbortSignal;
  onEvent: (event: StreamEvent) => void;
}): Promise<StreamResult> {
  const { endpoint, model, messages, sampling, signal, onEvent } = request;
  const base = normalizeBaseUrl(endpoint.baseUrl);
  if (!base || !model) throw failure('shape');

  // Registered so KILL can reach it, and combined with the caller's own signal
  // so HOLD and KILL both stop the same request without either losing the race.
  const own = new AbortController();
  const stopped = signal ? AbortSignal.any([signal, own.signal]) : own.signal;
  inflight.add(own);

  const full = JSON.stringify({
    model,
    messages,
    temperature: sampling.temperature,
    max_tokens: sampling.maxTokens,
    stream: true,
    ...(typeof sampling.seed === 'number' ? { seed: sampling.seed } : {}),
    ...(typeof sampling.presencePenalty === 'number' ? { presence_penalty: sampling.presencePenalty } : {}),
    ...(typeof sampling.frequencyPenalty === 'number' ? { frequency_penalty: sampling.frequencyPenalty } : {}),
  });
  // The same request with nothing optional in it. A 400 is the server saying it
  // did not like the body, and on LM Studio the usual disagreement is a sampling
  // field the loaded model's template will not take — not the model id, which the
  // models route has just confirmed. So the first refusal is answered by asking
  // again with only what every OpenAI-compatible server must accept.
  const bare = JSON.stringify({ model, messages, stream: true });

  let body = full;
  let stripped = false;

  try {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    if (stopped.aborted) throw failure('cancelled');

    let response: Response;
    try {
      response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: headers(endpoint.apiKey),
        body,
        signal: stopped,
      });
    } catch (error) {
      if (isAbort(error)) throw failure('cancelled');
      throw await networkFailure(base, error);
    }

    if (!response.ok) {
      const problem = await responseFailure(response);
      if ((response.status === 400 || response.status === 422) && !stripped) {
        stripped = true;
        body = bare;
        continue;
      }
      if (problem.kind === 'busy' && attempt < MAX_ATTEMPTS) {
        const waitMs = Math.round(400 * 2 ** (attempt - 1) + Math.random() * 250);
        onEvent({ type: 'queued', attempt, waitMs });
        await wait(waitMs, stopped);
        continue;
      }
      throw problem;
    }

    try {
      return await readStream(response, onEvent, stopped);
    } catch (error) {
      // A stream cut by HOLD or KILL rejects in the reader, not in fetch; it is
      // still a cancellation, and callers branch on that.
      if (isAbort(error)) throw failure('cancelled');
      throw error;
    }
  }

  throw failure('busy', 'RETRIES EXHAUSTED');
  } finally {
    inflight.delete(own);
  }
}

async function readStream(
  response: Response,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<StreamResult> {
  if (!response.body) throw failure('server', 'NO RESPONSE BODY');

  // A server that ignored `stream: true` answers once, as JSON. There is no SSE
  // to parse, and reading it as if there were waits for a stream that is already
  // finished and returns an empty turn.
  if ((response.headers.get('content-type') ?? '').includes('application/json')) {
    const whole = (await response.json().catch(() => null)) as ChatChunk | null;
    const said = whole?.choices?.[0]?.message?.content ?? whole?.choices?.[0]?.delta?.content ?? '';
    const thought = whole?.choices?.[0]?.message?.reasoning_content ?? '';
    const text = typeof said === 'string' && said.length > 0 ? said : typeof thought === 'string' ? thought : '';
    if (text.length > 0) onEvent({ type: 'token', text });
    return { tokens: text.length > 0 ? 1 : 0, ms: 0, text, reasoningOnly: text.length > 0 && text === thought };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const started = performance.now();
  let buffer = '';
  let tokens = 0;
  let opened = false;
  let content = '';
  let reasoning = '';

  const abandon = (): void => {
    void reader.cancel().catch(() => undefined);
  };
  signal?.addEventListener('abort', abandon, { once: true });

  const timer = setTimeout(abandon, FIRST_TOKEN_MS);

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!opened) {
        opened = true;
        clearTimeout(timer);
        onEvent({ type: 'open' });
      }
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') break;
        let chunk: ChatChunk;
        try {
          chunk = JSON.parse(payload) as ChatChunk;
        } catch {
          continue;
        }
        const delta = chunk.choices?.[0]?.delta;
        const said = delta?.content;
        if (typeof said === 'string' && said.length > 0) {
          tokens += 1;
          content += said;
          onEvent({ type: 'token', text: said });
          continue;
        }
        const thought = delta?.reasoning_content ?? delta?.reasoning;
        if (typeof thought === 'string' && thought.length > 0) {
          tokens += 1;
          reasoning += thought;
          onEvent({ type: 'thinking', text: thought, tokens });
        }
      }
    }
  } catch (error) {
    if (isAbort(error) || signal?.aborted) throw failure('cancelled');
    if (performance.now() - started >= FIRST_TOKEN_MS) throw failure('timeout');
    throw failure('server', error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abandon);
    try {
      reader.releaseLock();
    } catch {
      // Already released by a cancel; nothing to do.
    }
  }

  // A thinking model with a small max_tokens can spend the whole turn in its own
  // head. Silence is then the wrong answer: what it thought is what it produced,
  // and the caller is told so it can say why the turn reads oddly.
  if (!opened) throw failure('timeout');
  const reasoningOnly = content.trim().length === 0 && reasoning.trim().length > 0;
  return {
    tokens,
    ms: performance.now() - started,
    text: content.trim().length > 0 ? content : reasoning,
    reasoningOnly,
  };
}
