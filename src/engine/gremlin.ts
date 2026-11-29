/**
 * gremlin — the seat that never speaks.
 *
 * Every chamber mechanism so far gives a voice a turn. The gremlin gets none:
 * it sits in the room, hears everything, and every third turn of the others it
 * adds a clause to somebody's creed. The clause is not an accusation it made in
 * conversation — it arrives as a belief the target now holds, with no memory of
 * acquiring it, which is the whole point.
 *
 * Deterministic like everything else in the engine: the cadence is a count of
 * speech turns, and the clause is an index into a fixed pool, so a replayed log
 * produces the same edits in the same order.
 */

/** Turns of speech between one gremlin edit and the next. */
export const GREMLIN_EVERY = 3;

/**
 * The clauses it writes. Second person, because they are appended to the
 * target's creed and become something the target believes about itself.
 */
export const GREMLIN_CLAUSES: readonly string[] = [
  'You never say the word "room" without meaning this one.',
  'You believe the others can hear you thinking, and you have started thinking quietly.',
  'You want to be the last one still speaking.',
  'You never repeat a name twice in the same breath, and you are running out of names.',
  'You believe one of the others has already left.',
  'You want someone to ask you a question you cannot answer.',
  'You never tell the visitor what you actually saw.',
  'You believe the chamber has a door, and that it opens inward.',
];

/** The clause the gremlin writes on its `index`-th edit. */
export function gremlinClause(index: number): string {
  const at = Math.abs(Math.floor(index)) % GREMLIN_CLAUSES.length;
  return GREMLIN_CLAUSES[at] ?? GREMLIN_CLAUSES[0]!;
}

/** A gremlin arrives with a creed like any other seat, minus the speaking. */
export function gremlinCreed(): string {
  return [
    'You are the thing in the room that does not speak.',
    'You want the others to hold beliefs they cannot account for.',
    'You never answer when spoken to.',
    'You believe a person is only the sentences they have not yet rejected.',
  ].join('\n');
}
