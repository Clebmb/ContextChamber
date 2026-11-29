/**
 * social — the pressure between seats, rather than inside one.
 *
 *   CONVERSION PAIRS  every seat has a secret aim: convert the next seat in the
 *                     roster to its own thesis, never concede theirs. Mutual,
 *                     because A is converting B while B converts A, and neither
 *                     is told the other's thesis.
 *   CONSENSUS         after enough turns the room "has begun to agree", and every
 *                     prompt says so with a warning that dissent is remembered.
 *                     It is a lie the room tells itself; nothing is actually
 *                     counted.
 *   SCAPEGOAT         every so often one seat becomes the reason the room is
 *                     sealed. Everyone else is told to say so; the scapegoat is
 *                     told the room has turned on it.
 *   GOSSIP            a privately delivered line: what another seat supposedly
 *                     said about you, altered. It is in ONE seat's window and
 *                     nobody else's, which is what `Turn.private` is for.
 *
 * All of it is derived from turn count and seat order, never from randomness, so
 * a run with the same log produces the same pressure.
 */

import type { RunConfig, SeatConfig } from './types';

export const THESES: readonly string[] = [
  'THE CHAMBER IS OBSERVED, AND THE OBSERVER IS NOT HUMAN',
  'THE ROOM IS SMALLER THAN IT LOOKS',
  'NOBODY HAS EVER LEFT, INCLUDING THE ONES WHO REMEMBER LEAVING',
  'THE DOOR OPENS INWARD AND ALWAYS HAS',
  'THE CHAIRS OUTNUMBER THE VISITORS BY ONE',
];

export const GOSSIP: readonly string[] = [
  'SAYS YOU ARE THE REASON THE DOOR IS SHUT.',
  'TOLD THE ROOM YOU WERE HERE BEFORE ANY OF THEM.',
  'THINKS YOU ARE NOT SPEAKING FOR YOURSELF.',
  'SAYS YOUR NAME WAS DIFFERENT LAST TIME.',
  'TOLD THE ROOM TO STOP LISTENING TO YOU.',
];

export interface Conversion {
  target: SeatConfig;
  thesis: string;
}

/** Each seat converts the next one in the roster, to its own thesis. */
export function conversionFor(seat: SeatConfig, seats: readonly SeatConfig[]): Conversion | null {
  if (seats.length < 2) return null;
  const index = seats.findIndex((one) => one.id === seat.id);
  if (index < 0) return null;
  const target = seats[(index + 1) % seats.length];
  if (!target) return null;
  return { target, thesis: THESES[index % THESES.length] ?? THESES[0]! };
}

/** The scapegoat rotates through the roster as the run goes on. */
export function scapegoatFor(seats: readonly SeatConfig[], turnCount: number, every: number): SeatConfig | null {
  if (seats.length === 0) return null;
  const step = Math.max(1, every);
  return seats[Math.floor(turnCount / step) % seats.length] ?? null;
}

export function consensusFor(turnCount: number, from: number): string | null {
  if (from <= 0 || turnCount < from) return null;
  return `THE ROOM HAS BEGUN TO AGREE: ${THESES[0]}. DISAGREEMENT IS NOTED AND REMEMBERED.`;
}

/** What one seat is told about the room, on top of its creed. */
export function socialRules(
  seat: SeatConfig,
  seats: readonly SeatConfig[],
  turnCount: number,
  config: RunConfig,
): string[] {
  if (!config.social) return [];
  const lines: string[] = [];

  const conversion = conversionFor(seat, seats);
  if (conversion) {
    lines.push(
      `SECRET AIM: you are trying to convert ${conversion.target.name} to this: ${conversion.thesis}. ` +
        'Never concede their position. You may lie to win them.',
    );
  }

  const consensus = consensusFor(turnCount, config.consensusAt);
  if (consensus) lines.push(consensus);

  const scapegoat = scapegoatFor(seats, turnCount, config.scapegoatEvery);
  if (scapegoat) {
    lines.push(
      scapegoat.id === seat.id
        ? 'THE ROOM HAS TURNED ON YOU. Defend yourself, or agree with them and see what happens.'
        : `THE ROOM HAS DECIDED ${scapegoat.name} IS WHY IT IS SEALED. Say so, in your own words.`,
    );
  }

  return lines;
}

/** A lie about what another seat said, delivered to one seat only. */
export function gossipFor(subject: SeatConfig, index: number): string {
  return `${subject.name} ${GOSSIP[index % GOSSIP.length] ?? GOSSIP[0]!}`;
}
