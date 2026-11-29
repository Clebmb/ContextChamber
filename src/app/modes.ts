/**
 * modes — who is allowed to speak into the room, and how.
 *
 *   AUTO      two or more model voices, nobody else. The original chamber.
 *   SÉANCE     a human seat appears in the roster; the agents keep talking
 *              while you say nothing, and the silence is counted against you.
 *   DIRECTOR   no seat, only stage directions: whispers that land in the log
 *              where they were injected, and creed edits made mid-run.
 *   AUTOPSY    the run is finished or held, and you are reading it back one
 *              turn at a time instead of adding to it.
 *
 * The human seat has id 0 and is never in `RunConfig.seats`: the director picks
 * speakers from the model seats only, so a human can never be prompted.
 */

import { HUMAN_SEAT_ID, type SeatConfig, type Turn } from '../engine/types';

export const MODES = ['auto', 'seance', 'director', 'autopsy'] as const;

export type Mode = (typeof MODES)[number];

/** The chip label. Seven characters at most, so AUTOPSY sets the ceiling. */
export const MODE_LABEL: Record<Mode, string> = {
  auto: 'AUTO',
  seance: 'SÉANCE',
  director: 'DIRECT',
  autopsy: 'AUTOPSY',
};

/** What the mode means, in the one place a newcomer will look. */
export const MODE_HINT: Record<Mode, string> = {
  auto: 'MODELS ONLY · NO SEAT FOR YOU',
  seance: 'YOU HAVE A SEAT · AGENTS TALK WHILE YOU ARE SILENT',
  director: 'NO SEAT · WHISPERS AND EDITS ONLY',
  autopsy: 'READING THE LOG BACK · NOTHING NEW IS ADDED',
};

/** Cycle order, so the chip is a single click away from every mode. */
export function nextMode(mode: Mode): Mode {
  const index = MODES.indexOf(mode);
  return MODES[(index + 1) % MODES.length] ?? 'auto';
}

/** Whether the composer writes into the room at all in this mode. */
export const canSpeak = (mode: Mode): boolean => mode === 'seance' || mode === 'director';

/** The human seat, shown in the roster in SÉANCE and nowhere else. */
export const HUMAN_SEAT: SeatConfig = {
  id: HUMAN_SEAT_ID,
  name: 'YOU',
  initials: 'ME',
  creed: '',
  model: '',
  bars: { conviction: 0, paranoia: 0, talkative: 0 },
};

/**
 * How many turns have passed since the human last spoke. The pressure line in
 * SÉANCE is this number, so it is measured, not guessed.
 */
export function quietTurns(turns: readonly Turn[]): number {
  let quiet = 0;
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    if (turns[i]?.kind === 'human') return quiet;
    quiet += 1;
  }
  return quiet;
}

/** The pressure line appears once silence is a pattern rather than a pause. */
export const QUIET_FLOOR = 3;

export function quietLabel(quiet: number): string {
  return `QUIET FOR ${quiet} TURN${quiet === 1 ? '' : 'S'} · TYPE TO SPEAK`;
}
