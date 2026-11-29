/**
 * presets — a roster you can put away and bring back.
 *
 * A cast of twelve creeds is an hour of writing, and losing it to a reload is
 * the kind of thing that stops people writing a second one. A preset is the
 * seat list, by value, under a name the person chose: no ids that could dangle,
 * no reference to a run, nothing that changes when a seat is edited afterwards.
 *
 * Storage is `localStorage`, namespaced, and treated as untrusted at both ends:
 * everything read back is validated seat by seat and a preset that does not
 * parse is dropped rather than repaired into something surprising. The cap is
 * eight, because a menu, not a library.
 */

import { webStore, type KeyValueStore } from '../kit/themePrefs';
import type { SeatConfig } from '../engine/types';

export const PRESETS_KEY = 'contextchamber.presets';

/** How many rosters a browser keeps. The newest save wins over the oldest. */
export const MAX_PRESETS = 8;

export interface Preset {
  id: string;
  name: string;
  savedAt: number;
  seats: SeatConfig[];
}

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** One seat, or null if it is not a seat we could run. */
export function readSeat(input: unknown): SeatConfig | null {
  if (typeof input !== 'object' || input === null) return null;
  const one = input as Partial<SeatConfig> & { bars?: Partial<SeatConfig['bars']> };
  if (!isFiniteNumber(one.id) || typeof one.name !== 'string' || typeof one.creed !== 'string') return null;
  const bars = (one.bars ?? {}) as Partial<SeatConfig['bars']>;
  return {
    id: one.id,
    name: one.name.slice(0, 12),
    initials: (one.initials ?? one.name.slice(0, 2)).slice(0, 2).toUpperCase(),
    model: typeof one.model === 'string' ? one.model : '',
    creed: one.creed.slice(0, 2000),
    bars: {
      conviction: isFiniteNumber(bars.conviction) ? bars.conviction : 0.5,
      paranoia: isFiniteNumber(bars.paranoia) ? bars.paranoia : 0.5,
      talkative: isFiniteNumber(bars.talkative) ? bars.talkative : 0.5,
    },
    ...(typeof one.will === 'number' ? { will: one.will } : {}),
    ...(one.gremlin ? { gremlin: true } : {}),
  };
}

function readPreset(input: unknown): Preset | null {
  if (typeof input !== 'object' || input === null) return null;
  const one = input as Partial<Preset>;
  if (typeof one.id !== 'string' || typeof one.name !== 'string' || !Array.isArray(one.seats)) return null;
  const seats = one.seats.map(readSeat).filter((seat): seat is SeatConfig => seat !== null);
  if (seats.length === 0) return null;
  return {
    id: one.id,
    name: one.name.slice(0, 24),
    savedAt: isFiniteNumber(one.savedAt) ? one.savedAt : 0,
    seats: seats.slice(0, 12),
  };
}

/** Every stored roster, newest first. A broken store costs the presets, not the app. */
export function loadPresets(store: KeyValueStore | null = webStore()): Preset[] {
  try {
    const raw = store?.getItem(PRESETS_KEY) ?? null;
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(readPreset).filter((one): one is Preset => one !== null).slice(0, MAX_PRESETS);
  } catch {
    return [];
  }
}

function write(store: KeyValueStore | null, presets: Preset[]): boolean {
  try {
    if (!store) return false;
    store.setItem(PRESETS_KEY, JSON.stringify(presets.slice(0, MAX_PRESETS)));
    return true;
  } catch {
    return false;
  }
}

/** The name a preset gets when the field was left empty. */
export function presetName(raw: string, existing: readonly Preset[]): string {
  const trimmed = raw.trim().slice(0, 24);
  if (trimmed.length > 0) return trimmed.toUpperCase();
  const room = new Date().toISOString().slice(5, 16).replace('T', ' ');
  return `ROOM ${room} (${existing.length + 1})`;
}

/**
 * Save the live roster under a name. The same name replaces: two presets called
 * THE SAME THING are a trap, not a feature.
 */
export function savePreset(
  rawName: string,
  seats: readonly SeatConfig[],
  store: KeyValueStore | null = webStore(),
  now = Date.now(),
): Preset[] {
  const existing = loadPresets(store);
  const name = presetName(rawName, existing);
  const clean = seats.map(readSeat).filter((seat): seat is SeatConfig => seat !== null);
  if (clean.length === 0) return existing;
  const preset: Preset = { id: `p${now.toString(36)}`, name, savedAt: now, seats: clean };
  const next = [preset, ...existing.filter((one) => one.name !== name)].slice(0, MAX_PRESETS);
  write(store, next);
  return next;
}

/** Forget one preset. Returns the list that is left. */
export function removePreset(id: string, store: KeyValueStore | null = webStore()): Preset[] {
  const next = loadPresets(store).filter((one) => one.id !== id);
  write(store, next);
  return next;
}
