/**
 * types — the chamber's data, with no React and no network in sight.
 *
 * A seat is a voice: a name, a creed, and three dials the mutators move later.
 * A turn is one utterance, append-only. A RunConfig is everything the engine
 * reads while it runs, so a test can hand it a fake speaker and a fake clock and
 * still exercise the real loop.
 */

export interface SeatConfig {
  id: number;
  name: string;
  initials: string;
  /** The whole persona, in six lines or fewer. One desire, one taboo, one delusion. */
  creed: string;
  /** Empty means "the chamber's model". M8 gives seats different ones. */
  model: string;
  bars: { conviction: number; paranoia: number; talkative: number };
  /** Spent on redlines and renames. Absent means the default of three. */
  will?: number;
  /**
   * A gremlin is in the room but not in the rotation. It never speaks; every
   * few turns of the others it spends one of them editing somebody's creed.
   */
  gremlin?: boolean;
}

/** Who put this line in the log. Absent means a model voice. */
export type TurnKind = 'voice' | 'human' | 'director' | 'planted' | 'gossip' | 'redline';

/** What the governor was asking for when this turn was generated. */
export interface TurnParams {
  temperature: number;
  frequency: number;
  presence: number;
}

/** The human seat is not a model seat: it is never picked and never prompted. */
export const HUMAN_SEAT_ID = 0;

/** Director events are not a seat at all; they are the room's stage directions. */
export const DIRECTOR_ID = -1;

export interface Turn {
  id: number;
  seatId: number;
  /** SSE chunks received. A proxy for tokens, not a tokenizer's count. */
  tokens: number;
  text: string;
  /** Epoch ms, for the log and the case file. */
  at: number;
  /** Wall time of the request that produced it. */
  ms: number;
  /** Set when a HOLD cut the utterance short. */
  partial?: boolean;
  /** Absent means `voice`, so runs saved before M4 still read correctly. */
  kind?: TurnKind;
  /** The sampling the governor chose, kept so the autopsy can show the history. */
  params?: TurnParams;
  /** The ids of the lines this seat's window actually held when it spoke. */
  seen?: number[];
  /** Delivered to this seat's window only; nobody else can see it. */
  private?: number;
  /**
   * What a thinking model said to itself before speaking. Kept with the turn so
   * the reasoning can be reopened later: it is the only record of why.
   */
  reasoning?: string;
}

/**
 * A turn of speech, as opposed to a log event. The budget counts these: a
 * planted lie and a redline are things that happened in the room, but they are
 * not somebody talking, so they must not eat a speaker's slot.
 */
export function isSpeech(turn: Turn): boolean {
  const kind = turn.kind ?? 'voice';
  return kind === 'voice' || kind === 'human' || kind === 'planted';
}

export function speechCount(turns: readonly Turn[]): number {
  return turns.reduce((count, turn) => count + (isSpeech(turn) ? 1 : 0), 0);
}

export interface RunConfig {
  seats: SeatConfig[];
  /** Floor between turns, ms. The engine also waits out observed latency. */
  pace: number;
  turnBudget: number;
  timeBudget: number;
  /** Tail window: at most this many turns ... */
  contextTurns: number;
  /** ... and at most this many characters of them. */
  contextChars: number;
  /** The starting temperature; the governor owns it once the run begins. */
  temperature: number;
  maxTokens: number;
  model: string;
  seedState: number;
  /** The chaos band the governor steers toward. */
  target: [number, number];
  /** Compress the log every N turns. Zero disables the summary entirely. */
  summariseEvery: number;
  /** Plant a false memory every N turns. Zero never plants one. */
  plantEvery: number;
  /** Give each seat its own memory span, derived from its paranoia. */
  asymmetric: boolean;
  /** Conversion aims, consensus pressure and scapegoat turns. */
  social: boolean;
  /** Deliver a private gossip every N turns. Zero disables them. */
  gossipEvery: number;
  /** Rotate the scapegoat every N turns. */
  scapegoatEvery: number;
  /** Let the room fall silent every N turns, and tell the next seat not to fill it. */
  silences: boolean;
  silenceEvery: number;
  /** The turn at which the room "begins to agree". Zero never. */
  consensusAt: number;
  /** Let seats spend will rewriting creeds, names and each other. */
  redlines: boolean;
  /**
   * The whole room shares one token purse. Zero means the budget is unbounded
   * and the only limits are the turn count and the clock.
   */
  tokenBudget: number;
}

/** SSE chunks received across the whole log: the purse's spend so far. */
export function tokensSpent(turns: readonly Turn[]): number {
  return turns.reduce((sum, turn) => sum + Math.max(0, turn.tokens), 0);
}

/** What is left in the purse, or Infinity when the room has no purse. */
export function tokensLeft(config: RunConfig, turns: readonly Turn[]): number {
  if (config.tokenBudget <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, config.tokenBudget - tokensSpent(turns));
}
