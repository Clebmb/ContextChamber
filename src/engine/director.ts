/**
 * director — who speaks next.
 *
 * Deterministic on purpose: the same seats, the same last speaker and the same
 * seed pick the same voice, so a run can be replayed and a test can assert the
 * schedule. The randomness lives in one number that the engine carries forward,
 * not in a closure, so it can be written to IndexedDB and resumed.
 *
 * The policy is small and legible: weight by how talkative a seat is, and put a
 * thumb on the scale against the seat that just spoke, because two agents
 * ping-ponging forever is the most common way a chamber goes dull.
 */

export interface SeatLike {
  id: number;
  bars?: { talkative: number };
}

/** mulberry32: 32 bits of state, one line of arithmetic, good enough to pick a voice. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How much the seat that just spoke is damped. */
export const REPEAT_PENALTY = 0.2;

export function pickSpeaker(
  seats: readonly SeatLike[],
  lastSeatId: number | null,
  seed: number,
): { seatId: number; seed: number } {
  if (seats.length === 0) return { seatId: 0, seed };
  if (seats.length === 1) return { seatId: seats[0]!.id, seed };

  const rand = mulberry32(seed);
  const roll = rand() * 0xffffffff; // advance the stream even for one seat
  const nextSeed = Math.floor(rand() * 0xffffffff) || 1;

  const weights = seats.map((seat) => {
    const talkative = Math.max(0.05, seat.bars?.talkative ?? 0.5);
    return { id: seat.id, weight: talkative * (seat.id === lastSeatId ? REPEAT_PENALTY : 1) };
  });
  const total = weights.reduce((sum, one) => sum + one.weight, 0);
  let target = (roll / 0xffffffff) * total;
  for (const one of weights) {
    target -= one.weight;
    if (target <= 0) return { seatId: one.id, seed: nextSeed };
  }
  return { seatId: weights[weights.length - 1]!.id, seed: nextSeed };
}
