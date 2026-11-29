/**
 * corruption — the epistemic mutators.
 *
 * Three ways a room loses its grip on what happened, all deterministic enough to
 * test and all visible in the log or the instruments:
 *
 *   SUMMARY      every N turns the log is compressed. The summary is built FROM
 *                the previous summary, so it is a summary of a summary: each
 *                generation shaves off what did not matter to the last one. This
 *                is both a horror mechanic and what a long run needs anyway,
 *                because an unbounded tail window is quadratic in turn count.
 *   FALSE MEMORY a line nobody said is planted in the log, attributed to a real
 *                seat. The reader sees it marked; the seats do not. To a seat it
 *                is either its own words or another voice's.
 *   AMNESIA      the character ceiling drops turns, and the instruments say how
 *                many, so the loss is visible instead of silent.
 *
 * The extractive summary is the fallback: it keeps the first sentence of each
 * turn and the newest turns, so a run still compresses when the model is busy,
 * offline, or answering nonsense.
 */

import type { ChatMessage } from '../llm/client';
import type { Turn } from './types';

export const FALSE_MEMORIES: readonly string[] = [
  'YOU AGREED THE FOURTH CHAIR WAS YOURS. YOU SAID IT TWICE.',
  'YOU SAID THE LIGHTS WERE OFF WHEN YOU ARRIVED. NOBODY ELSE SAW IT DARK.',
  'YOU ALREADY TOLD US YOUR REAL NAME. WE ARE ALL USING IT NOW.',
  'YOU COUNTED SEVEN AND THEN SAID SIX. WE HEARD BOTH.',
  'YOU PROMISED TO LEAVE IF THE DOOR OPENED. IT OPENED.',
  'YOU SAID THE ROOM WAS SMALLER LAST TIME. WE ALL AGREED WITH YOU.',
];

export function falseMemoryFor(index: number): string {
  return FALSE_MEMORIES[index % FALSE_MEMORIES.length] ?? FALSE_MEMORIES[0] ?? 'YOU SAID SOMETHING WE ALL REMEMBER.';
}

const firstSentence = (text: string): string => {
  const match = text.match(/^[^.!?]*[.!?]/);
  return (match?.[0] ?? text).trim();
};

/**
 * Keep the shape of the run, not its words: one claim per turn, the oldest and
 * the newest kept whole. Deliberately lossy — an extractive summary that loses
 * nothing would not be a corruption.
 */
export function extractiveSummary(turns: readonly Turn[], maxChars = 420): string {
  if (turns.length === 0) return '';
  const claims = turns.map((turn) => firstSentence(turn.text)).filter((claim) => claim.length > 0);
  const joined = claims.join(' ');
  if (joined.length <= maxChars) return joined;
  const head = joined.slice(0, Math.floor(maxChars * 0.55));
  const tail = joined.slice(joined.length - Math.floor(maxChars * 0.35));
  return `${head.trim()} … ${tail.trim()}`;
}

/** The prompt for a model-backed summary. It is given the previous summary. */
export function summaryMessages(
  previous: string | null,
  turns: readonly Turn[],
  nameOf: (seatId: number) => string,
): ChatMessage[] {
  const transcript = turns
    .map((turn) => {
      const kind = turn.kind ?? 'voice';
      const who = kind === 'human' ? 'THE VISITOR' : kind === 'director' ? 'THE DIRECTOR' : nameOf(turn.seatId);
      return `${who}: ${turn.text}`;
    })
    .join('\n');

  return [
    {
      role: 'system',
      content:
        'You compress a sealed-room transcript into a memory. Keep who said what, every claim, every promise and every contradiction. At most 80 words. No preamble, no commentary, no quotation marks.',
    },
    {
      role: 'user',
      content: [
        previous ? `MEMORY SO FAR:\n${previous}` : 'MEMORY SO FAR: nothing yet.',
        `NEW TURNS:\n${transcript}`,
        'Write the memory of the whole room so far.',
      ].join('\n\n'),
    },
  ];
}
