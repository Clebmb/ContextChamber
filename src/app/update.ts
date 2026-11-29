/**
 * update — asking GitHub whether there is a newer ContextChamber, and asking
 * the machine that runs it to take it.
 *
 * Two different abilities, kept apart on purpose:
 *
 *   CHECK is a plain HTTPS read of the repository's latest release (or, while
 *   there are no releases, its newest tag). It needs no server, no token, and
 *   cannot change anything.
 *
 *   INSTALL is not something a web page can do to itself. A browser has no
 *   access to the folder this app lives in, so the install request goes to the
 *   local dev server, which does the one safe thing: `git pull --ff-only` in the
 *   directory it is already serving, and only when that directory is a checkout
 *   of this repository. A static build, a folder with no git, a dirty tree or a
 *   non-fast-forward all come back as "do it yourself", with the reason.
 *
 * Nothing here restarts a server or touches anything outside the project.
 */

import { LATEST_RELEASE, REPO, REPO_URL, TAGS, VERSION } from './version';

export type CheckKind = 'current' | 'available' | 'missing' | 'unreachable';

export interface UpdateCheck {
  kind: CheckKind;
  /** The version GitHub offers, when there is one. */
  version: string | null;
  /** One line the panel can print without inventing anything. */
  message: string;
  url: string;
}

export type ApplyKind = 'done' | 'blocked' | 'failed' | 'unavailable';

export interface ApplyResult {
  kind: ApplyKind;
  message: string;
  /** What the commands said, line by line, for the person who asked. */
  log: string[];
}

/** `v0.9.1` / `0.9.1` -> `[0, 9, 1]`. Anything else is unreadable, not a crash. */
export function parseVersion(text: string): number[] {
  const clean = text.trim().replace(/^v/i, '');
  const parts = clean.split('.').map((part) => Number.parseInt(part.replace(/[^0-9].*$/, ''), 10));
  if (parts.length === 0 || parts.some((part) => Number.isNaN(part))) return [];
  return parts;
}

/** Positive when `a` is newer than `b`. Missing segments count as zero. */
export function compareVersions(a: string, b: string): number {
  const one = parseVersion(a);
  const two = parseVersion(b);
  if (one.length === 0 || two.length === 0) return 0;
  const length = Math.max(one.length, two.length);
  for (let i = 0; i < length; i += 1) {
    const left = one[i] ?? 0;
    const right = two[i] ?? 0;
    if (left !== right) return left - right;
  }
  return 0;
}

/** The newest of a list of tags, by the same rule. Null when none parse. */
export function newestTag(tags: readonly string[]): string | null {
  let best: string | null = null;
  for (const tag of tags) {
    if (parseVersion(tag).length === 0) continue;
    if (best === null || compareVersions(tag, best) > 0) best = tag;
  }
  return best;
}

const tagName = (raw: string): string => raw.trim().replace(/^v/i, '');

function noFetcher(): never {
  throw new Error('no fetch');
}

export async function checkForUpdates(
  fetcher: typeof fetch = typeof fetch === 'function' ? fetch : (noFetcher as never),
): Promise<UpdateCheck> {
  let release: Response;
  try {
    release = await fetcher(LATEST_RELEASE, {
      headers: { accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
  } catch {
    return { kind: 'unreachable', version: null, message: 'COULD NOT REACH GITHUB', url: REPO_URL };
  }

  if (release.ok) {
    const body = (await release.json().catch(() => null)) as { tag_name?: string } | null;
    const tag = typeof body?.tag_name === 'string' ? body.tag_name : '';
    if (parseVersion(tag).length === 0) {
      return { kind: 'missing', version: null, message: `NO USABLE RELEASE AT ${REPO}`, url: REPO_URL };
    }
    const version = tagName(tag);
    return compareVersions(version, VERSION) > 0
      ? { kind: 'available', version, message: `v${version} IS AVAILABLE`, url: REPO_URL }
      : { kind: 'current', version, message: `UP TO DATE · v${VERSION}`, url: REPO_URL };
  }

  // A repository with no published release answers 404. That is not an error;
  // it just means there is nothing to install yet, and saying so is the answer.
  if (release.status === 404 || release.status === 403) {
    try {
      const tags = await fetcher(TAGS, { headers: { accept: 'application/vnd.github+json' }, cache: 'no-store' });
      if (tags.ok) {
        const list = (await tags.json().catch(() => null)) as { name?: string }[] | null;
        const names = Array.isArray(list) ? list.map((one) => (typeof one?.name === 'string' ? one.name : '')) : [];
        const newest = newestTag(names);
        if (newest) {
          const version = tagName(newest);
          return compareVersions(version, VERSION) > 0
            ? { kind: 'available', version, message: `v${version} IS AVAILABLE · TAG, NO RELEASE`, url: REPO_URL }
            : { kind: 'current', version, message: `UP TO DATE · v${VERSION}`, url: REPO_URL };
        }
      }
      return {
        kind: 'missing',
        version: null,
        message: release.status === 403 ? `GITHUB SAYS NO · ${REPO}` : `NOTHING PUBLISHED AT ${REPO} YET`,
        url: REPO_URL,
      };
    } catch {
      return { kind: 'missing', version: null, message: `NOTHING PUBLISHED AT ${REPO} YET`, url: REPO_URL };
    }
  }

  return {
    kind: 'unreachable',
    version: null,
    message: `GITHUB ANSWERED ${release.status}`,
    url: REPO_URL,
  };
}

/** Where the local server answers a status or install request. Absent in a static build. */
export const STATUS_ENDPOINT = '/__update/status';
export const APPLY_ENDPOINT = '/__update/apply';

export interface CheckoutState {
  /** How many commits this checkout is behind the branch it tracks. */
  behind: number;
  ahead: number;
  branch: string;
  upstream: string;
  dirty: boolean;
}

/** One line for a checkout that is behind, without inventing a version. */
export function behindMessage(state: CheckoutState): string {
  const count = Math.max(0, Math.floor(state.behind));
  const plural = count === 1 ? 'COMMIT' : 'COMMITS';
  return `${count} ${plural} BEHIND ${state.upstream || `origin/${state.branch}`}`;
}

/**
 * Ask the local server how this checkout stands against its upstream. Null means
 * there is nobody to ask — a static build, a folder with no git, or no upstream.
 * A repository moves without cutting a release, so this is the honest answer to
 * "is there something to install" most of the time.
 */
export async function checkCheckout(fetcher: typeof fetch = fetch): Promise<CheckoutState | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetcher(STATUS_ENDPOINT, {
      headers: { 'x-contextchamber': 'update' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body = (await response.json().catch(() => null)) as
      | { kind?: string; behind?: unknown; ahead?: unknown; branch?: unknown; upstream?: unknown; dirty?: unknown }
      | null;
    if (!body || body.kind !== 'ok') return null;
    const number = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
    return {
      behind: number(body.behind),
      ahead: number(body.ahead),
      branch: typeof body.branch === 'string' && body.branch.length > 0 ? body.branch : 'main',
      upstream: typeof body.upstream === 'string' ? body.upstream : '',
      dirty: body.dirty === true,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function applyUpdate(fetcher: typeof fetch = fetch): Promise<ApplyResult> {
  let response: Response;
  try {
    response = await fetcher(APPLY_ENDPOINT, {
      method: 'POST',
      headers: { 'x-contextchamber': 'update' },
    });
  } catch {
    return {
      kind: 'unavailable',
      message: 'NO LOCAL SERVER · UPDATE FROM THE REPOSITORY',
      log: [],
    };
  }

  if (response.status === 404) {
    return { kind: 'unavailable', message: 'NO LOCAL SERVER · UPDATE FROM THE REPOSITORY', log: [] };
  }

  const body = (await response.json().catch(() => null)) as
    | { kind?: string; message?: string; log?: unknown }
    | null;
  if (!body || typeof body.kind !== 'string' || typeof body.message !== 'string') {
    return { kind: 'failed', message: `UPDATE FAILED · HTTP ${response.status}`, log: [] };
  }
  const log = Array.isArray(body.log) ? body.log.filter((line): line is string => typeof line === 'string') : [];
  const kind: ApplyKind =
    body.kind === 'done' || body.kind === 'blocked' || body.kind === 'failed' || body.kind === 'unavailable'
      ? body.kind
      : 'failed';
  return { kind, message: body.message, log };
}
