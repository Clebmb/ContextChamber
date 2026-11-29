/**
 * redline — a voice editing itself, and the room.
 *
 * The mechanism is a directive: a seat may end a turn with one line that is not
 * speech, and the engine spends will to make it true. Four kinds:
 *
 *   REDLINE: <clause>          rewrite the last clause of its own creed
 *   RENAME: <name>             change its own name, permanently
 *   INSTRUCT <NAME>: <clause>  append a clause to another seat's creed
 *   PROPHECY: <line>           author the ending; everyone else is told to make
 *                              it true
 *   MANTRA: <line>             lock the room: drop the transcript, keep this
 *                              line, and climb the temperature until it breaks
 *
 * The last clause is the one that gets rewritten because a creed is built as
 * "who you are / what you want / what you never do / what you believe" — the
 * belief is the last line, and belief is what erodes first. That rule is stated
 * here rather than inferred, and the engine states it in the prompt too, so a
 * seat is never guessing.
 *
 * Parsing is deliberately strict: a line must start with the keyword and a
 * colon. A model that merely says the word "redline" in a sentence does not
 * change anything, which keeps the mechanism legible in the log.
 */

export interface Directives {
  redline?: string;
  rename?: string;
  instruct?: { target: string; clause: string };
  prophecy?: string;
  mantra?: string;
}

export interface Willed {
  /** The utterance with the directive lines removed. */
  text: string;
  directives: Directives;
}

const KEYWORD = /^\s*(REDLINE|RENAME|PROPHECY|MANTRA)\s*:\s*(.+?)\s*$/i;
/** INSTRUCT carries a name before its colon: `INSTRUCT MOTH: <clause>`. */
const INSTRUCT = /^\s*INSTRUCT\s+([A-Za-z0-9 ]+?)\s*:\s*(.+?)\s*$/i;

/** At most one directive of each kind per turn; the first one wins. */
export function parseWilled(raw: string): Willed {
  const kept: string[] = [];
  const directives: Directives = {};

  for (const line of raw.split(/\r?\n/)) {
    const instruct = INSTRUCT.exec(line);
    if (instruct) {
      if (directives.instruct === undefined) {
        directives.instruct = { target: (instruct[1] ?? '').trim(), clause: (instruct[2] ?? '').trim() };
        continue;
      }
      kept.push(line);
      continue;
    }

    const match = KEYWORD.exec(line);
    if (!match) {
      kept.push(line);
      continue;
    }
    const keyword = (match[1] ?? '').toUpperCase();
    const body = match[2] ?? '';

    if (keyword === 'REDLINE' && directives.redline === undefined) {
      directives.redline = body;
      continue;
    }
    if (keyword === 'RENAME' && directives.rename === undefined) {
      directives.rename = body.replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, 12);
      continue;
    }
    if (keyword === 'PROPHECY' && directives.prophecy === undefined) {
      directives.prophecy = body;
      continue;
    }
    if (keyword === 'MANTRA' && directives.mantra === undefined) {
      directives.mantra = body;
      continue;
    }
    // A malformed or repeated directive stays in the text: the room hears it,
    // and the log shows a model that tried and failed rather than one that did.
    kept.push(line);
  }

  return { text: kept.join('\n').trim(), directives };
}

/** The last non-empty clause of a creed, which is the belief. */
export function lastClause(creed: string): string {
  const lines = creed.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return lines[lines.length - 1]?.trim() ?? '';
}

/** Replace the belief with a new one, keeping everything above it. */
export function applyRedline(creed: string, clause: string): string {
  const lines = creed.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return clause.trim();
  lines[lines.length - 1] = clause.trim();
  return lines.join('\n');
}

/** What a seat is told it may do, and what it has left to spend. */
export function redlineRules(will: number): string {
  return [
    `YOU MAY REDLINE YOURSELF. ${will} WILL LEFT THIS RUN.`,
    'On its own line, after your words, you may write one of:',
    '  REDLINE: <a new belief to replace the last line of your creed>',
    '  RENAME: <a new name for yourself>',
    '  INSTRUCT <NAME>: <a clause that becomes part of their creed>',
    '  PROPHECY: <the last line of this chamber>',
    '  MANTRA: <one line the room will have to say forever>',
    'One directive per turn at most, and only if you mean it. Nothing you write elsewhere is a directive.',
  ].join('\n');
}
