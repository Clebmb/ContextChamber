/**
 * casefile — the run, as a document that survives the tab.
 *
 * A case file is the run's own log plus the config it ran under: no endpoint, no
 * key, no model weights, just what was said, when, at what sampling, and which
 * seat said it. Importing one rebuilds the log exactly, which is why AUTOPSY on
 * an imported file replays identically: the replay reads the recorded turns and
 * never asks a model anything.
 *
 * The Markdown export is the same data for a human: the log in order, with the
 * sampling of every line, because "it spiralled" is a claim and the parameters
 * are the evidence.
 */

import type { RunConfig, Turn } from './types';

export const CASE_APP = 'contextchamber';
export const CASE_VERSION = 1;

export interface CaseFile {
  app: typeof CASE_APP;
  version: number;
  savedAt: number;
  config: RunConfig;
  turns: Turn[];
  cursor: number | null;
  seedState: number;
}

export function makeCaseFile(input: {
  config: RunConfig;
  turns: readonly Turn[];
  cursor: number | null;
  seedState: number;
  now?: number;
}): CaseFile {
  return {
    app: CASE_APP,
    version: CASE_VERSION,
    savedAt: input.now ?? Date.now(),
    config: input.config,
    turns: input.turns.map((turn) => ({ ...turn })),
    cursor: input.cursor,
    seedState: input.seedState,
  };
}

export function caseToJson(file: CaseFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** Epoch ms, as a stable local stamp: 2026-11-29 01:20. */
export function stamp(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

const clock = (at: number): string => {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

/** The log as Markdown, with the evidence a claim of spiralling needs. */
export function caseToMarkdown(file: CaseFile): string {
  const seats = file.config.seats;
  const nameOf = (id: number): string => {
    if (id === 0) return 'THE VISITOR';
    if (id < 0) return 'THE DIRECTOR';
    return seats.find((seat) => seat.id === id)?.name ?? `SEAT ${id}`;
  };
  const lines: string[] = [];

  lines.push('# ContextChamber case file', '');
  lines.push(`- **Saved** ${stamp(file.savedAt)}`);
  lines.push(`- **Turns** ${file.turns.length} (${file.turns.filter((turn) => !turn.kind || turn.kind === 'voice').length} spoken)`);
  lines.push(`- **Model** ${file.config.model || 'none'}`);
  lines.push(`- **Seed** 0x${(file.seedState >>> 0).toString(16).toUpperCase().padStart(4, '0')}`);
  lines.push(`- **Pace** ${file.config.pace}ms · **Budget** ${file.config.turnBudget} turns · **Tokens** ${file.config.tokenBudget || 'unbounded'}`);
  lines.push('');

  lines.push('## Seats', '');
  for (const seat of seats) {
    const model = seat.model || file.config.model;
    const tag = seat.gremlin ? ' · **gremlin** (never speaks)' : '';
    lines.push(`### ${seat.name} (${seat.initials})${tag}`);
    lines.push(`Model: ${model || 'none'} · will ${seat.will ?? 3}`);
    lines.push('');
    lines.push(seat.creed.split('\n').map((line) => `> ${line}`).join('\n'));
    lines.push('');
  }

  lines.push('## Log', '');
  for (const turn of file.turns) {
    const kind = turn.kind ?? 'voice';
    const head = [`\`${clock(turn.at)}\``, `**${nameOf(turn.seatId)}**`];
    if (kind === 'planted') head.push('_(a memory nobody had)_');
    if (kind === 'redline') head.push('_(edit)_');
    if (kind === 'gossip') head.push('_(private)_');
    if (kind === 'director') head.push('_(stage direction)_');
    if (turn.private !== undefined) head.push(`→ ${nameOf(turn.private)} only`);
    if (turn.params) {
      head.push(
        `t ${turn.params.temperature.toFixed(2)} · f ${turn.params.frequency.toFixed(2)} · p ${turn.params.presence.toFixed(2)}`,
      );
    }
    head.push(`${turn.tokens} tk`);
    if (turn.partial) head.push('**cut**');
    lines.push(head.join(' · '));
    lines.push('');
    lines.push(
      turn.text
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n'),
    );
    lines.push('');
  }

  lines.push('---', '', 'Replay in AUTOPSY: the log is the run, and no model is asked anything.');
  return `${lines.join('\n')}\n`;
}

/** Parse and vet an imported file. Null means "not a case file we can read". */
export function parseCaseFile(raw: string): CaseFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const file = parsed as Partial<CaseFile>;
  if (file.app !== CASE_APP || typeof file.version !== 'number') return null;
  if (!Array.isArray(file.turns) || typeof file.config !== 'object' || file.config === null) return null;

  const turns: Turn[] = [];
  for (const one of file.turns) {
    if (typeof one !== 'object' || one === null) return null;
    const turn = one as Partial<Turn>;
    if (typeof turn.id !== 'number' || typeof turn.seatId !== 'number' || typeof turn.text !== 'string') return null;
    turns.push({
      id: turn.id,
      seatId: turn.seatId,
      tokens: typeof turn.tokens === 'number' ? turn.tokens : 0,
      text: turn.text,
      at: typeof turn.at === 'number' ? turn.at : 0,
      ms: typeof turn.ms === 'number' ? turn.ms : 0,
      ...(turn.partial ? { partial: true } : {}),
      ...(turn.kind ? { kind: turn.kind } : {}),
      ...(turn.params ? { params: turn.params } : {}),
      ...(turn.seen ? { seen: turn.seen } : {}),
      ...(turn.private !== undefined ? { private: turn.private } : {}),
    });
  }

  const config = file.config as RunConfig;
  if (!Array.isArray(config.seats) || config.seats.length === 0) return null;

  return {
    app: CASE_APP,
    version: file.version,
    savedAt: typeof file.savedAt === 'number' ? file.savedAt : 0,
    config,
    turns,
    cursor: typeof file.cursor === 'number' ? file.cursor : null,
    seedState: typeof file.seedState === 'number' ? file.seedState : 1,
  };
}
