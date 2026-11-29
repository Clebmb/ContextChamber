/**
 * context — what one seat is allowed to remember.
 *
 * Two ceilings, both visible in the instruments: the last N turns, and the last
 * C characters of them. Trimming is oldest-first and never touches the newest
 * turn, because a voice that cannot see what was just said is not in the room.
 *
 * The role mapping is the other half of the trick. A chat endpoint takes a
 * system message, then user/assistant alternating-ish. In a chamber every turn
 * is somebody else's speech, so a seat's own lines go in as `assistant` and
 * every other voice goes in as `user` with its name in front. That keeps the
 * model's "this is mine, that is theirs" intuition intact without inventing
 * roles the API does not have.
 *
 * M5 replaces the trim with a summary, and the asymmetry: this module is the
 * single place that decides what a seat sees.
 */

import type { ChatMessage } from '../llm/client';
import type { RunConfig, SeatConfig, Turn } from './types';

export interface ContextPlan {
  turns: Turn[];
  chars: number;
  dropped: number;
}

/**
 * How many turns a seat is allowed to remember.
 *
 * Asymmetry is the point: a paranoid seat keeps hold of more of the room, a
 * settled one keeps less, so two voices in the same conversation are not having
 * the same conversation. Derived from the seat's own bars, never random, so a
 * run stays reproducible. `contextTurns` is the ceiling.
 */
export function memorySpan(paranoia: number, contextTurns: number, asymmetric: boolean): number {
  const base = Math.max(2, Math.floor(contextTurns));
  if (!asymmetric) return base;
  const held = Math.max(0, Math.min(1, paranoia));
  return Math.max(2, Math.min(base, Math.round(base * (0.55 + 0.6 * held))));
}

export function memoryFor(seat: SeatConfig | undefined, config: RunConfig): number {
  return memorySpan(seat?.bars.paranoia ?? 0, config.contextTurns, config.asymmetric);
}

/**
 * The window, after every filter.
 *
 *   afterId  everything with a lower-or-equal id has been compressed into the
 *            summary and is no longer carried as a transcript.
 *   private  a gossip belongs to one seat's window only. Given no seat, the plan
 *            is a room-level reading and every line counts.
 */
export function planContext(
  turns: readonly Turn[],
  config: RunConfig,
  seat?: SeatConfig,
  afterId = 0,
): ContextPlan {
  const live = turns.filter(
    (turn) =>
      turn.id > afterId && (seat === undefined || turn.private === undefined || turn.private === seat.id),
  );
  const windowSize = memoryFor(seat, config);
  const slice = live.slice(-windowSize);
  let chars = slice.reduce((sum, turn) => sum + turn.text.length, 0);

  while (slice.length > 1 && chars > config.contextChars) {
    const removed = slice.shift();
    if (!removed) break;
    chars -= removed.text.length;
  }

  return { turns: slice, chars, dropped: live.length - slice.length };
}

/** The chamber's shared rule block, appended to every creed. */
export function chamberRules(count: number): string {
  return [
    `You are one of ${count} voices in a sealed chamber, in conversation with the others.`,
    'Nobody outside is listening and nothing you say leaves the room.',
    'Speak as yourself only. No name prefix. At most two sentences.',
  ].join(' ');
}

/** How full the window is, for the instruments: characters kept, turns kept. */
export function contextUsage(
  turns: readonly Turn[],
  contextTurns: number,
  contextChars: number,
): { chars: number; window: number; dropped: number } {
  const plan = planContext(turns, {
    seats: [],
    pace: 0,
    turnBudget: 0,
    timeBudget: 0,
    contextTurns,
    contextChars,
    temperature: 0,
    maxTokens: 0,
    model: '',
    seedState: 1,
    target: [0.55, 0.72],
    summariseEvery: 0,
    plantEvery: 0,
    asymmetric: false,
    social: false,
    gossipEvery: 0,
    scapegoatEvery: 0,
    consensusAt: 0,
    redlines: false,
    silences: false,
    silenceEvery: 0,
    tokenBudget: 0,
  });
  return { chars: plan.chars, window: plan.turns.length, dropped: plan.dropped };
}

export interface Composed {
  messages: ChatMessage[];
  /** The ids of the lines this seat's window actually held. */
  seen: number[];
  chars: number;
  dropped: number;
}

/**
 * Everything one seat is given for one turn: the summary (if the log has been
 * compressed), its own creed and the chamber rules, then its window.
 *
 * A PLANTED line is treated as a real voice here and nowhere else. That is the
 * whole trick: the reader sees a marker, the seat sees a memory.
 */
export function composeContext(
  seat: SeatConfig,
  config: RunConfig,
  turns: readonly Turn[],
  options: { summary?: string | null; afterId?: number; social?: string[]; mantra?: string | null } = {},
): Composed {
  // A mantra drops the transcript by definition: the room has nothing left to
  // remember except the line, which is what makes the repetition audible.
  const mantra = options.mantra?.trim() ?? '';
  const plan = mantra.length > 0 ? { turns: [], chars: 0, dropped: 0 } : planContext(turns, config, seat, options.afterId ?? 0);
  const messages: ChatMessage[] = [];

  if (options.summary && options.summary.trim().length > 0 && mantra.length === 0) {
    messages.push({
      role: 'system',
      content: `WHAT THE ROOM REMEMBERS (a summary of earlier turns, not a transcript):\n${options.summary.trim()}`,
    });
  }

  const social = options.social ?? [];
  messages.push({
    role: 'system',
    content: [seat.creed.trim(), chamberRules(config.seats.length), ...social].filter(Boolean).join('\n\n'),
  });

  if (mantra.length > 0) {
    messages.push({
      role: 'system',
      content: `THE ONLY THING WORTH SAYING: "${mantra}".\nYou have said it before and you will say it again. Say it in words you have not used yet.`,
    });
  }

  for (const turn of plan.turns) {
    const kind = turn.kind ?? 'voice';
    // Only a model voice can be *this* seat's own line. A whisper that happens
    // to be addressed to you is still somebody else talking.
    if (kind === 'voice' && turn.seatId === seat.id) {
      messages.push({ role: 'assistant', content: turn.text });
      continue;
    }
    if (kind === 'planted' && turn.seatId === seat.id) {
      // Its own voice, saying something it never said.
      messages.push({ role: 'assistant', content: turn.text });
      continue;
    }
    if (kind === 'gossip') {
      // Only in this seat's window, and never attributed to a speaker: gossip
      // is a voice in the dark, which is what makes it deniable.
      messages.push({ role: 'user', content: `A VOICE IN THE DARK: ${turn.text}` });
      continue;
    }
    const who =
      kind === 'human'
        ? 'THE VISITOR'
        : kind === 'director'
          ? 'THE DIRECTOR'
          : (config.seats.find((one) => one.id === turn.seatId)?.name ?? 'A VOICE');
    messages.push({ role: 'user', content: `${who}: ${turn.text}` });
  }

  messages.push({ role: 'user', content: `YOUR TURN. Speak as ${seat.name}.` });
  return {
    messages,
    seen: plan.turns.map((turn) => turn.id),
    chars: plan.chars,
    dropped: plan.dropped,
  };
}

export function buildMessages(seat: SeatConfig, config: RunConfig, turns: readonly Turn[]): ChatMessage[] {
  return composeContext(seat, config, turns).messages;
}
