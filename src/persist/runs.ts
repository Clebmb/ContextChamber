/**
 * runs — the case file, in IndexedDB.
 *
 * One key, one record: the newest run. It is written after every turn (throttled)
 * and on HOLD, and read once at boot. A run that cannot survive a reload is a run
 * you cannot leave running while you make tea.
 *
 * The record is versioned and validated on read: IndexedDB is as untrusted as
 * `localStorage` — it survives an upgrade that changes the shape — and a broken
 * record must produce an empty chamber, not a crash on boot.
 */

import { del, get, set } from 'idb-keyval';
import type { RunStatus, StopReason } from '../engine/chamber';
import type { RunConfig, Turn } from '../engine/types';

const KEY = 'contextchamber.run.v1';

export interface SavedRun {
  version: 1;
  savedAt: number;
  config: RunConfig;
  turns: Turn[];
  cursor: number | null;
  seedState: number;
  status: RunStatus;
  reason: StopReason | null;
}

export async function saveRun(run: SavedRun): Promise<void> {
  try {
    await set(KEY, run);
  } catch {
    // Private window, blocked storage, quota. Forgetting is not failing.
  }
}

export async function loadRun(): Promise<SavedRun | null> {
  try {
    const raw = (await get(KEY)) as SavedRun | undefined;
    if (!raw || raw.version !== 1) return null;
    if (!Array.isArray(raw.turns) || !raw.config || !Array.isArray(raw.config.seats)) return null;
    return raw;
  } catch {
    return null;
  }
}

export async function clearRun(): Promise<void> {
  try {
    await del(KEY);
  } catch {
    // Same as above.
  }
}
