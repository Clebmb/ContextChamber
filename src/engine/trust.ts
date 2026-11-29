/**
 * trust — what each seat believes about every other seat.
 *
 * A trust graph is not a mood, it is a number per ordered pair: how much `from`
 * believes `to`. It starts at 0.5 for everybody, because a sealed room with no
 * history starts neutral, and it moves only when something happens that a person
 * would notice — being edited, being gossiped about, being blamed, or the whole
 * room agreeing at once. Nothing here is random, so the same log produces the
 * same graph.
 *
 * The graph is deliberately asymmetric. MOTH can stop believing ORACLE while
 * ORACLE still trusts MOTH, which is the interesting case and the reason a single
 * per-seat "trust" score would be useless.
 *
 * It reads out two ways, and only two: as a line in the seat's own prompt (so the
 * behaviour can change) and as a log entry when a pair crosses into hostility (so
 * the reader can see it). There is no knot diagram; the roadmap asked for one and
 * this is the honest substitute — a number a model can act on and a sentence a
 * person can check.
 */

/** Pairs are keyed `from>to`, so the graph is a flat, JSON-able record. */
export interface TrustGraph {
  [pair: string]: number;
}

/** Where every pair starts: neutral, not suspicious. */
export const TRUST_START = 0.5;

/** Below this, a seat has stopped believing the other one exists in good faith. */
export const TRUST_HOSTILE = 0.25;

/** Above this, a seat would take the other's word over its own memory. */
export const TRUST_WARM = 0.75;

export function trustKey(from: number, to: number): string {
  return `${from}>${to}`;
}

/** How much `from` believes `to`. Absent means neutral. */
export function trustOf(graph: TrustGraph, from: number, to: number): number {
  const value = graph[trustKey(from, to)];
  return typeof value === 'number' ? value : TRUST_START;
}

/** A copy of the graph with one pair moved, clamped to 0..1. */
export function nudge(graph: TrustGraph, from: number, to: number, delta: number): TrustGraph {
  if (from === to) return graph;
  const next = Math.max(0, Math.min(1, trustOf(graph, from, to) + delta));
  return { ...graph, [trustKey(from, to)]: next };
}

export type TrustWord = 'WARM' | 'STEADY' | 'WARY' | 'HOSTILE';

/** The word a number is allowed to appear as in a prompt. */
export function trustWord(value: number): TrustWord {
  if (value >= TRUST_WARM) return 'WARM';
  if (value >= TRUST_START) return 'STEADY';
  if (value >= TRUST_HOSTILE) return 'WARY';
  return 'HOSTILE';
}

export interface Named {
  id: number;
  name: string;
}

/**
 * The seat's own reading of the room, for its prompt.
 *
 * It is stated as belief rather than fact on purpose: a model told "MOTH is
 * hostile" plays a fact, a model told "you believe MOTH is hostile" has a
 * position it can act from — and be wrong about.
 */
export function trustLine(graph: TrustGraph, seat: Named, others: readonly Named[]): string | null {
  const reads = others
    .filter((one) => one.id !== seat.id)
    .slice(0, 6)
    .map((one) => {
      const value = trustOf(graph, seat.id, one.id);
      return `${one.name} ${value.toFixed(2)} ${trustWord(value)}`;
    });
  if (reads.length === 0) return null;
  return `YOUR READ ON THE ROOM (what you believe about them, not what you know): ${reads.join(' · ')}.`;
}

/** The coldest pair in the room, for a readout: `from` trusts `to` this little. */
export function coldestPair(
  graph: TrustGraph,
  seats: readonly Named[],
): { from: Named; to: Named; value: number } | null {
  let worst: { from: Named; to: Named; value: number } | null = null;
  for (const from of seats) {
    for (const to of seats) {
      if (from.id === to.id) continue;
      const value = trustOf(graph, from.id, to.id);
      if (value < TRUST_START && (!worst || value < worst.value)) worst = { from, to, value };
    }
  }
  return worst;
}
