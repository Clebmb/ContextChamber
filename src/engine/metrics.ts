/**
 * metrics — is this spiral interesting, or is it stuck?
 *
 * Every mutator in the roadmap is judged by these numbers, so they have to mean
 * something a person could explain without a paper. Five cheap signals over the
 * last N turns:
 *
 *   repetition   share of word-trigrams that are not new. "I am I am I am"
 *                scores 1.0; six distinct sentences score near 0.
 *   ttr          type-token ratio: unique words over total words. Falls as a
 *                voice runs out of things to say.
 *   response     mean Jaccard overlap of content words between consecutive
 *                turns — are they actually answering each other, or orating?
 *   stability    one minus the coefficient of variation of turn lengths. A
 *                chamber that has collapsed into one-line chants is very
 *                stable, which is a warning, not a compliment.
 *   selfReference density of first-person words, scaled so ~12% of a turn
 *                being "I/me/my/we" reads as fully self-absorbed.
 *
 * Chaos and coherence are two AXES, not one number flipped: a run can be
 * repetitive AND responsive. Chaos leans on repetition and self-absorption;
 * coherence leans on vocabulary, responsiveness and length stability.
 *
 * Everything here is a pure function of the transcript. No clocks, no network.
 */

import type { Turn } from './types';

export interface Metrics {
  turns: number;
  words: number;
  chars: number;
  ttr: number;
  repetition: number;
  response: number;
  stability: number;
  selfReference: number;
  chaos: number;
  coherence: number;
}

export const EMPTY_METRICS: Metrics = {
  turns: 0,
  words: 0,
  chars: 0,
  ttr: 0,
  repetition: 0,
  response: 0,
  stability: 0,
  selfReference: 0,
  chaos: 0,
  coherence: 0,
};

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

const WORDS = /[a-z']+/g;

const SELF = new Set(['i', 'me', 'my', 'mine', 'myself', 'we', 'our', 'ours', 'us']);

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(WORDS) ?? [];
}

/** How many turns back the instruments look. Short enough to react within a run. */
export const METRICS_WINDOW = 12;

export function measure(turns: readonly Turn[], window = METRICS_WINDOW): Metrics {
  const slice = turns.slice(-Math.max(1, window));
  if (slice.length === 0) return EMPTY_METRICS;

  const texts = slice.map((turn) => turn.text);
  const perTurnWords = texts.map(wordsOf);
  const all = perTurnWords.flat();
  const chars = texts.reduce((sum, text) => sum + text.length, 0);

  const total = all.length;
  const unique = new Set(all).size;
  const ttr = total > 0 ? unique / total : 0;

  const grams: string[] = [];
  for (const words of perTurnWords) {
    for (let i = 0; i + 3 <= words.length; i += 1) {
      grams.push(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
    }
  }
  const repetition = grams.length > 0 ? 1 - new Set(grams).size / grams.length : 0;

  const selfCount = all.filter((word) => SELF.has(word)).length;
  const selfReference = total > 0 ? clamp01((selfCount / total) * 8) : 0;

  let overlap = 0;
  let pairs = 0;
  const sets = perTurnWords.map((words) => new Set(words.filter((word) => word.length > 3)));
  for (let i = 1; i < sets.length; i += 1) {
    const a = sets[i - 1];
    const b = sets[i];
    if (!a || !b) continue;
    const union = new Set([...a, ...b]);
    if (union.size === 0) continue;
    let shared = 0;
    for (const word of a) if (b.has(word)) shared += 1;
    overlap += shared / union.size;
    pairs += 1;
  }
  const response = pairs > 0 ? overlap / pairs : 0;

  const lengths = texts.map((text) => text.length);
  const mean = chars / lengths.length;
  const variance = lengths.reduce((sum, length) => sum + (length - mean) ** 2, 0) / lengths.length;
  const variation = mean > 0 ? Math.sqrt(variance) / mean : 0;
  const stability = clamp01(1 - variation);

  const chaos = clamp01(0.55 * repetition + 0.25 * (1 - ttr) + 0.2 * selfReference);
  // Responsiveness only counts as coherence if the turns are also saying
  // something new: two identical chants overlap perfectly and understand
  // nothing, so the response term is gated by novelty.
  const coherence = clamp01(
    0.4 * ttr + 0.3 * response * (1 - repetition) + 0.2 * stability + 0.1 * (1 - repetition),
  );

  return {
    turns: slice.length,
    words: total,
    chars,
    ttr,
    repetition,
    response,
    stability,
    selfReference,
    chaos,
    coherence,
  };
}

/** The threshold that pauses a run: the chamber has stopped saying anything new. */
export const COLLAPSE_FLOOR = 0.45;

/** A one-line reading for a status bar. */
export function describe(metrics: Metrics): string {
  if (metrics.turns === 0) return 'NO OUTPUT YET';
  return `REP ${(metrics.repetition * 100).toFixed(0)}% · TTR ${(metrics.ttr * 100).toFixed(0)}% · RESP ${(metrics.response * 100).toFixed(0)}%`;
}
