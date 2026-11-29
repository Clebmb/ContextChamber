/**
 * layout — every rectangle the shell draws or writes on, in design px.
 *
 * This module exists so that geometry has ONE owner. The chrome canvas and the
 * DOM text layer are different renderers, and the classic failure of a hybrid
 * UI is the two of them disagreeing by a pixel (or by a whole band, after
 * someone changes one and not the other). Here neither renderer does
 * arithmetic: the layout computes rects and text anchors once, and both paint
 * what they are given.
 *
 * Bands, top to bottom: header 39, a status line, the page area, transport 64.
 * Only the page area flexes; the transcript is the only scrolling region.
 */

import { truncate, type Rect } from '../kit';
import { pushGlyph } from '../engine/governor';
import { HUMAN_SEAT_ID, type SeatConfig, type Turn } from '../engine/types';
import { HUMAN_SEAT, type Mode } from './modes';
import type { Viewport } from './viewport';

export const SHELL = {
  header: 39,
  transport: 64,
  margin: 8,
  gap: 4,
  rail: 132,
  instruments: 180,
  strip: 44,
  seatStrip: 30,
} as const;

export type Breakpoint = 'wide' | 'mid' | 'narrow';

/** The three tones a meter may take. Color is a token, never a literal. */
export type Tone = 'ooze' | 'green' | 'ward' | 'danger';

export interface Point {
  x: number;
  y: number;
}

/** Everything the shell needs to know about the run, and nothing about the engine. */
export interface RunView {
  turn: number;
  budget: number;
  contextChars: number;
  contextCap: number;
  windowTurns: number;
  pace: number;
  seed: number;
  running: boolean;
  ended: boolean;
  model: string;
  chaos: number;
  coherence: number;
  target: [number, number];
  /** The last 24 chaos readings, oldest first. */
  spark: number[];
  governor: { temperature: number; presence: number; frequency: number; push: number; note: string };
  mode: Mode;
  /** Turns the character ceiling threw away before this seat spoke. */
  dropped: number;
  /** Turns that have been compressed into the summary. Zero means none. */
  summaryTurns: number;
  /** How many turns each seat is allowed to remember. */
  memories: { id: number; initials: string; window: number }[];
  /** Turns since the human last spoke; drives the SÉANCE pressure line. */
  quiet: number;
  /** In AUTOPSY, how many turns of the log are visible. Null otherwise. */
  playhead: number | null;
  /** In AUTOPSY, the sampling the visible turn was generated with. */
  replay: string | null;
  /** What is left of the room's shared token purse. Null when it has none. */
  tokensLeft: number | null;
  tokenBudget: number;
  /** Distinct models the seats are pointed at. More than one invites eviction. */
  models: number;
  /** The line the room is locked into, if a seat wrote one. */
  mantra: string | null;
  /** Seats that never speak and only edit. */
  gremlins: number;
  /** The speaking seat's reasoning, while it is still being written. */
  live: { seatId: number; initials: string; text: string; tokens: number } | null;
}

export interface SeatBar {
  label: string;
  at: Point;
  rect: Rect;
  value: number;
}

export interface SeatCard {
  seat: SeatConfig;
  rect: Rect;
  chip: Rect;
  initialsAt: Point;
  nameAt: Point;
  /** Empty in the narrow strip, where the card is identity only. */
  bars: SeatBar[];
  /** This seat rewrote itself during the run: its chip is drawn in danger. */
  changed: boolean;
}

export interface Meter {
  id: string;
  label: string;
  labelAt: Point;
  track: Rect;
  value: number;
  tone: Tone;
  /** A target band drawn inside the track, `0..1` of its width. */
  band?: [number, number];
  /**
   * What the meter prints beside its label, when a percentage would be a lie.
   * The meter owns this text: a second readout at the same point prints the same
   * words twice, one on top of the other.
   */
  valueText?: string;
}

/**
 * A run setting, in the instruments panel, with the two buttons that move it.
 * The panel reports measurements and owns these four numbers: a gauge you cannot
 * touch and a setting you cannot see are the same mistake twice.
 */
export interface SettingRow {
  key: 'turnBudget' | 'contextTurns' | 'contextChars' | 'tokenBudget';
  label: string;
  text: string;
  value: number;
  step: number;
  at: Point;
  minus: Rect;
  plus: Rect;
}

export interface Readout {
  id: string;
  text: string;
  at: Point;
  width?: number;
  align?: 'left' | 'right';
  tone?: Tone;
}

export interface WellRead {
  id: string;
  text: string;
  rect: Rect;
  at: Point;
}

export interface TurnBox {
  turn: Turn;
  seat: SeatConfig;
  /** Content-local coordinates: 0,0 is the top-left of the scroll well. */
  rect: Rect;
  chip: Rect;
  headAt: Point;
  tokens: Rect;
  /** The × that takes this line out of the room's memory. */
  del: Rect;
  bodyAt: Point;
  lines: string[];
  /** The name shown in the turn's head: a seat, YOU, DIRECTOR, ORACLE? or →MT. */
  label: string;
  /** The folded reasoning, when the model thought before speaking. */
  reason: { toggle: Rect; at: Point; lines: string[] } | null;
}

export interface ShellLayout {
  viewport: Viewport;
  breakpoint: Breakpoint;

  header: Rect;
  wordmark: Point;
  themeChip: Rect;
  connectChip: Rect;
  /** The settings chip, at the far right: updates and what this build is. */
  settingsChip: Rect;

  /** The run's one-line note, drawn in the transport's read row rather than in
   *  a band of its own: one line of text should not cost the room 17 px. */
  noteAt: Point;
  noteWidth: number;

  roster: Rect;
  /** The seat count, where the rail leaves room for it. */
  rosterHead: Point | null;
  cards: SeatCard[];
  addRow: Rect | null;
  /** The roster-preset chip, on the rail's head row. Null in the narrow strip. */
  presetChip: Rect | null;
  /** Show/hide the seat rail. Null where the seats are a strip, not a column. */
  rosterToggle: Rect | null;
  /** True while the seats are folded away to their handle. */
  rosterFolded: boolean;

  transcript: Rect;
  well: Rect;
  contentHeight: number;
  turns: TurnBox[];
  /** Centre of the empty-state word, or null when there are turns. */
  emptyAt: Point | null;
  composer: Rect;
  composerField: Rect;
  composerSend: Rect;

  instruments: Rect;
  instrumentsHead: Point | null;
  /** Show/hide the instruments. In a strip the whole bar is the button. */
  instrumentsToggle: Rect | null;
  /** True while the instruments are folded away to their handle. */
  instrumentsFolded: boolean;
  meters: Meter[];
  settings: SettingRow[];
  /** The speaking seat's live reasoning panel, under the transcript. */
  liveReason: Rect | null;
  live: RunView['live'];
  readouts: Readout[];
  spark: Rect | null;
  sparkValues: number[];

  /** The mode chip in the header, left of CONNECT. */
  modeChip: Rect;
  /** What the bottom row of the transcript does: take a line, or scrub. */
  composerMode: 'send' | 'scrub';
  transport: Rect;
  buttons: {
    id: 'run' | 'hold' | 'step' | 'end' | 'kill' | 'case' | 'tune';
    label: string;
    rect: Rect;
    enabled: boolean;
  }[];
  reads: WellRead[];
}

/** A rect as inline CSS. */
export function box(r: Rect): { left: number; top: number; width: number; height: number } {
  return { left: r.x, top: r.y, width: r.width, height: r.height };
}

/**
 * A point as inline CSS.
 *
 * `{ x, y }` is NOT `{ left, top }`: spreading a `Point` straight into a style
 * object is silently ignored by CSS, which leaves every label at the panel's
 * top-left corner, stacked on itself. Points go through here for the same reason
 * rects go through `box`.
 */
export function at(p: Point): { left: number; top: number } {
  return { left: p.x, top: p.y };
}

/**
 * Greedy word wrap to a character budget. The transcript is monospace pixel
 * type, so a character count is an exact width — no measuring, no reflow, and
 * the box height is known before a line is drawn.
 */
export function wrap(text: string, chars: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line.length === 0) line = word;
    else if (line.length + 1 + word.length <= chars) line = `${line} ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

const paceLabel = (ms: number): string => (ms >= 1000 ? `${Math.round(ms / 1000)}s` : `${ms}ms`);

export function shellLayout(
  viewport: Viewport,
  seats: SeatConfig[],
  turns: Turn[],
  run: RunView,
  /** Turn ids whose folded reasoning is open. */
  expandedReasoning: readonly number[] = [],
  /** Panels the reader has folded away. Everything they covered goes to the log. */
  folded: { roster?: boolean; instruments?: boolean } = {},
): ShellLayout {
  const { width: W, height: H } = viewport;
  const m = SHELL.margin;

  const breakpoint: Breakpoint = W >= 900 ? 'wide' : W >= 720 ? 'mid' : 'narrow';

  const header: Rect = { x: 0, y: 0, width: W, height: SHELL.header };
  const transport: Rect = { x: 0, y: H - SHELL.transport, width: W, height: SHELL.transport };

  const mainTop = SHELL.header + m;
  const mainHeight = Math.max(120, H - SHELL.transport - m - mainTop);

  // --- columns -------------------------------------------------------------
  let roster: Rect;
  let transcript: Rect;
  let instruments: Rect;

  // A folded panel keeps a handle and gives everything else to the log. The
  // seats are a column in wide and mid, a strip in narrow — a strip has no
  // second edge to fold toward, so it keeps its seats.
  const rosterFolded = breakpoint !== 'narrow' && folded.roster === true;
  const instrumentsFolded = folded.instruments === true;
  /** A folded column: a chevron and its own edge, nothing else. */
  const HANDLE = 16;
  /** A folded strip: one row, and the row is the button. */
  const ROW = 16;

  if (breakpoint === 'wide') {
    const rail = rosterFolded ? HANDLE : SHELL.rail;
    const side = instrumentsFolded ? HANDLE : SHELL.instruments;
    roster = { x: m, y: mainTop, width: rail, height: mainHeight };
    instruments = { x: W - m - side, y: mainTop, width: side, height: mainHeight };
    const left = roster.x + roster.width + SHELL.gap;
    transcript = { x: left, y: mainTop, width: instruments.x - SHELL.gap - left, height: mainHeight };
  } else if (breakpoint === 'mid') {
    roster = { x: m, y: mainTop, width: rosterFolded ? HANDLE : SHELL.rail, height: mainHeight };
    const stripHeight = instrumentsFolded
      ? ROW
      : Math.min(SHELL.strip, Math.max(0, mainHeight - 200));
    instruments = { x: m, y: mainTop + mainHeight - stripHeight, width: W - m * 2, height: stripHeight };
    const left = roster.x + roster.width + SHELL.gap;
    transcript = {
      x: left,
      y: mainTop,
      width: W - m - left,
      height: mainHeight - stripHeight - (stripHeight > 0 ? SHELL.gap : 0),
    };
  } else {
    roster = { x: m, y: mainTop, width: W - m * 2, height: SHELL.seatStrip };
    const stripHeight = instrumentsFolded ? ROW : mainHeight > 240 ? SHELL.strip : 0;
    instruments = { x: m, y: mainTop + mainHeight - stripHeight, width: W - m * 2, height: stripHeight };
    transcript = {
      x: m,
      y: mainTop + roster.height + SHELL.gap,
      width: W - m * 2,
      height: mainHeight - roster.height - SHELL.gap - (stripHeight > 0 ? stripHeight + SHELL.gap : 0),
    };
  }

  // --- header --------------------------------------------------------------
  // The palette is a symbol, not a word: three swatches and a caret of space.
  const settingsChip: Rect = { x: W - m - 26, y: 8, width: 26, height: 22 };
  const themeChip: Rect = { x: settingsChip.x - SHELL.gap - 40, y: 8, width: 40, height: 22 };
  const connectChip: Rect = { x: themeChip.x - SHELL.gap - 88, y: 8, width: 88, height: 22 };
  const modeChip: Rect = { x: connectChip.x - SHELL.gap - 84, y: 8, width: 84, height: 22 };

  // --- roster --------------------------------------------------------------
  // The fold chevron lives where the head used to start, so the label moves over
  // when there is one and the rail has no head at all when there is nothing to
  // count.
  let rosterHead: Point | null = rosterFolded ? null : { x: roster.x + (breakpoint === 'narrow' ? 6 : 18), y: roster.y + 4 };
  const cards: SeatCard[] = [];
  // A seat that rewrote its own creed is marked for the rest of the run.
  const redlined = new Set(turns.filter((turn) => turn.kind === 'redline').map((turn) => turn.seatId));
  let addRow: Rect | null = null;

  // Rosters live on the rail's head row, right of the count. The narrow strip is
  // thirty pixels of cards with no room for a second control, so it has none.
  const presetChip: Rect | null =
    breakpoint === 'narrow' || rosterFolded
      ? null
      : { x: roster.x + roster.width - 58, y: roster.y + 3, width: 52, height: 14 };

  if (rosterFolded) {
    // Folded: a handle on an edge and nothing behind it.
  } else if (breakpoint === 'narrow') {
    const count = Math.max(1, seats.length);
    const cardWidth = Math.min(
      132,
      Math.floor((roster.width - 12 - SHELL.gap * (count - 1)) / count),
    );
    seats.forEach((seat, i) => {
      const rect: Rect = {
        x: roster.x + 6 + i * (cardWidth + SHELL.gap),
        y: roster.y + 4,
        width: cardWidth,
        height: roster.height - 8,
      };
      const chip: Rect = { x: rect.x + 3, y: rect.y + 5, width: 14, height: 14 };
      cards.push({
        seat,
        rect,
        chip,
        initialsAt: { x: chip.x + 1, y: chip.y + 2 },
        nameAt: { x: chip.x + 18, y: rect.y + 7 },
        bars: [],
        changed: redlined.has(seat.id),
      });
    });

    // The strip is one row of cards on the same line the count would take. It
    // goes to the far end when the cards leave room, and stays away when they
    // do not: a count printed over the first seat's name is worse than no count.
    const lastCard = cards[cards.length - 1];
    const stripRight = roster.x + roster.width - 6;
    const afterCards = lastCard ? lastCard.rect.x + lastCard.rect.width + 8 : roster.x + 6;
    rosterHead = stripRight - 70 >= afterCards ? { x: stripRight - 70, y: roster.y + 4 } : null;
  } else {
    // A full room: one column while the cards can breathe, two when they cannot,
    // and the three bars are the first thing to go. Twelve seats must all be on
    // the screen — a seat you cannot click is a seat you cannot edit.
    const gap = SHELL.gap;
    const columns = seats.length > 8 ? 2 : 1;
    const colGap = 4;
    const rows = Math.ceil(seats.length / columns);
    const top = roster.y + 20;
    const bottom = roster.y + roster.height - (seats.length < 12 ? 22 : 6);
    const available = Math.max(40, bottom - top);
    const height = Math.max(20, Math.min(48, Math.floor((available - gap * (rows - 1)) / rows)));
    const width = Math.floor((roster.width - 12 - colGap * (columns - 1)) / columns);
    const showBars = height >= 40 && columns === 1;

    seats.forEach((seat, index) => {
      const rect: Rect = {
        x: roster.x + 6 + (index % columns) * (width + colGap),
        y: top + Math.floor(index / columns) * (height + gap),
        width,
        height,
      };
      const chip: Rect = { x: rect.x + 4, y: rect.y + 4, width: 14, height: 14 };
      const bars: SeatBar[] =
        !showBars || seat.id === HUMAN_SEAT_ID
          ? []
          : (['conviction', 'paranoia', 'talkative'] as const).map((key, row) => ({
              label: key.slice(0, 1).toUpperCase(),
              at: { x: rect.x + 6, y: rect.y + 20 + row * 10 },
              rect: { x: rect.x + 16, y: rect.y + 23 + row * 10, width: rect.width - 22, height: 3 },
              value: seat.bars[key],
            }));
      cards.push({
        seat,
        rect,
        chip,
        initialsAt: { x: chip.x + 1, y: chip.y + 2 },
        nameAt: { x: rect.x + 22, y: rect.y + 4 },
        bars,
        changed: redlined.has(seat.id),
      });
    });

    const last = cards[cards.length - 1];
    const cursor = last ? last.rect.y + last.rect.height + gap : top;
    if (seats.length < 12 && cursor + 16 <= roster.y + roster.height - 18) {
      addRow = { x: roster.x + 6, y: cursor, width: roster.width - 12, height: 16 };
    }
  }

  // --- transcript ----------------------------------------------------------
  const composerHeight = 22;
  const composerY = transcript.y + transcript.height - 6 - composerHeight;
  const composer: Rect = {
    x: transcript.x + 6,
    y: composerY,
    width: transcript.width - 12,
    height: composerHeight,
  };
  const composerSend: Rect = {
    x: composer.x + composer.width - 56,
    y: composer.y,
    width: 56,
    height: composerHeight,
  };
  const composerField: Rect = {
    x: composer.x,
    y: composer.y,
    width: composer.width - 60,
    height: composerHeight,
  };
  // AUTOPSY replaces the composer with a scrubber; every other mode takes a line.
  const composerMode: 'send' | 'scrub' = run.mode === 'autopsy' ? 'scrub' : 'send';
  // While a model is thinking, its reasoning gets a panel of its own between the
  // log and the composer: the words that explain the turn, as they are written.
  const liveH = run.live ? 62 : 0;
  const well: Rect = {
    x: transcript.x + 6,
    y: transcript.y + 6,
    width: transcript.width - 12,
    height: Math.max(40, composer.y - SHELL.gap - (transcript.y + 6) - liveH),
  };
  const liveReason: Rect | null = run.live
    ? { x: well.x, y: well.y + well.height + 4, width: well.width, height: liveH - 4 }
    : null;

  const chars = Math.max(24, Math.floor((well.width - 20) / 6));
  const boxes: TurnBox[] = [];
  let cursorY = 6;
  for (const turn of turns) {
    // A human or director line resolves to the human card whatever the roster
    // is showing now: the log outlives the mode it was written in.
    // Only the human and the director are not seats. A planted line and a gossip
    // belong to a real seat, and keep its colour and its initials.
    const turnKind = turn.kind ?? 'voice';
    const seat =
      turnKind === 'human' || turnKind === 'director'
        ? HUMAN_SEAT
        : (seats.find((one) => one.id === turn.seatId) ?? seats[0] ?? HUMAN_SEAT);
    if (!seat) continue;
    const lines = wrap(turn.text, chars);
    // A turn that thought keeps its reasoning folded under it: one row for the
    // switch, and the words only when the switch is open.
    const reasoning = (turn.reasoning ?? '').trim();
    const reasonLines = reasoning.length > 0 ? wrap(reasoning, Math.max(20, chars - 2)) : [];
    const open = reasonLines.length > 0 && expandedReasoning.includes(turn.id);
    const reasonRows = reasonLines.length > 0 ? 12 + (open ? reasonLines.length * 9 + 4 : 0) : 0;
    const height = 22 + lines.length * 10 + reasonRows;
    const rect: Rect = { x: 6, y: cursorY, width: well.width - 12, height };
    const kind = turn.kind ?? 'voice';
    const label =
      kind === 'human'
        ? 'YOU'
        : kind === 'director'
          ? 'DIRECTOR'
          : kind === 'planted'
            ? `${seat.initials}?`
            : kind === 'gossip'
              ? `→${seats.find((one) => one.id === turn.private)?.initials ?? '??'}`
              : kind === 'redline'
                ? 'REDLINE'
                : seat.initials;
    boxes.push({
      turn,
      seat,
      rect,
      label,
      chip: { x: rect.x, y: rect.y, width: 2, height },
      headAt: { x: rect.x + 8, y: rect.y + 6 },
      tokens: { x: rect.x + rect.width - 84, y: rect.y + 6, width: 56, height: 10 },
      del: { x: rect.x + rect.width - 16, y: rect.y + 3, width: 12, height: 12 },
      bodyAt: { x: rect.x + 8, y: rect.y + 18 },
      reason:
        reasonLines.length > 0
          ? {
              toggle: { x: rect.x + 8, y: rect.y + 20 + lines.length * 10, width: 132, height: 10 },
              at: { x: rect.x + 8, y: rect.y + 33 + lines.length * 10 },
              lines: open ? reasonLines : [],
            }
          : null,
      lines,
    });
    cursorY = rect.y + height + SHELL.gap;
  }
  const contentHeight = Math.max(well.height, cursorY + 2);
  const emptyAt: Point | null =
    boxes.length === 0
      ? { x: well.x + Math.max(8, Math.round((well.width - 48) / 2)), y: well.y + Math.round(well.height / 2) - 8 }
      : null;

  // --- instruments ---------------------------------------------------------
  // Two measured axes, the window they are measured over, the governor that
  // steers them, and each seat's share of the room. Nothing is a fixture.
  const instrumentsHead: Point | null =
    breakpoint === 'wide' && !instrumentsFolded ? { x: instruments.x + 8, y: instruments.y + 4 } : null;
  const meters: Meter[] = [];
  const settings: SettingRow[] = [];
  const readouts: Readout[] = [];
  const fill = run.contextCap > 0 ? Math.min(1, run.contextChars / run.contextCap) : 0;
  const sparkValues = run.spark.slice(-24);
  let spark: Rect | null = null;

  if (instrumentsFolded) {
    // Folded: the panel is its handle. Nothing is measured, because there is no
    // room to print a measurement — that is what folding asked for.
  } else if (breakpoint === 'wide') {
    const x = instruments.x + 8;
    const w = instruments.width - 16;
    const floor = instruments.y + instruments.height - 58;
    let y = instruments.y + 22;

    readouts.push({ id: 'turn', text: `TURN ${run.turn}/${run.budget}`, at: { x, y } });
    y += 12;
    readouts.push({ id: 'model', text: `MODEL ${truncate(run.model || 'NONE', 20)}`, at: { x, y } });
    y += 12;
    if (run.tokenBudget > 0) {
      const left = Math.max(0, run.tokensLeft ?? 0);
      readouts.push({
        id: 'tokens',
        text: `TOK ${(left / 1000).toFixed(1)}k/${Math.round(run.tokenBudget / 1000)}k`,
        at: { x, y },
        tone: left <= run.tokenBudget * 0.25 ? 'danger' : undefined,
      });
      y += 12;
    }
    if (run.models > 1) {
      readouts.push({ id: 'models', text: `${run.models} MODELS · EVICT`, at: { x, y }, tone: 'danger' });
      y += 12;
    }
    if (run.gremlins > 0) {
      readouts.push({ id: 'gremlin', text: `GREMLIN ${run.gremlins} · EDITING`, at: { x, y }, tone: 'danger' });
      y += 12;
    }
    if (run.mantra) {
      readouts.push({ id: 'mantra', text: 'MANTRA · LOCKED', at: { x, y }, tone: 'ooze' });
      y += 12;
    }
    if (run.replay) {
      readouts.push({ id: 'replay', text: run.replay, at: { x, y }, tone: 'ward' });
      y += 12;
    }

    meters.push({
      id: 'chaos',
      label: 'CHAOS',
      tone: 'ooze',
      value: run.chaos,
      band: run.target,
      labelAt: { x, y },
      track: { x, y: y + 12, width: w, height: 4 },
    });
    y += 28;

    meters.push({
      id: 'coherence',
      label: 'COHERENCE',
      tone: 'green',
      value: run.coherence,
      labelAt: { x, y },
      track: { x, y: y + 12, width: w, height: 4 },
    });
    y += 28;

    meters.push({
      id: 'context',
      label: 'CONTEXT',
      tone: 'ward',
      value: fill,
      labelAt: { x, y },
      track: { x, y: y + 12, width: w, height: 4 },
      valueText: run.dropped > 0 ? `${run.contextChars} CH -${run.dropped}` : `${run.contextChars} CH`,
    });
    y += 28;

    // The four numbers this panel sets, not just measures. Same keys as TUNE,
    // same store: either place changes the run, and both show the result.
    if (y + 4 * 15 + 10 < floor) {
      const rows: { key: SettingRow['key']; label: string; value: number; step: number }[] = [
        { key: 'turnBudget', label: 'TURNS', value: run.budget, step: 10 },
        { key: 'contextTurns', label: 'WINDOW', value: run.windowTurns, step: 1 },
        { key: 'contextChars', label: 'CHARS', value: run.contextCap, step: 2000 },
        { key: 'tokenBudget', label: 'PURSE', value: run.tokenBudget, step: 4000 },
      ];
      for (const row of rows) {
        settings.push({
          ...row,
          text: row.value >= 1000 ? `${Math.round(row.value / 100) / 10}k` : String(row.value),
          at: { x, y },
          minus: { x: x + w - 58, y: y - 2, width: 14, height: 12 },
          plus: { x: x + w - 14, y: y - 2, width: 14, height: 12 },
        });
        y += 15;
      }
      y += 8;
    }

    // The corruption, stated: how much of the run is now one paragraph, and how
    // long each seat's memory is. Numbers, not a mood.
    if (run.summaryTurns > 0) {
      readouts.push({ id: 'summary', text: `SUMMARY ${run.summaryTurns} TURNS`, at: { x, y }, tone: 'ooze' });
      y += 12;
    }
    if (run.memories.length > 1) {
      readouts.push({
        id: 'memory',
        text: `MEM ${run.memories.map((one) => one.window).join('/')}`,
        at: { x, y },
      });
      y += 12;
    }

    if (sparkValues.length > 1 && y + 42 < floor) {
      readouts.push({ id: 'spark-label', text: `CHAOS / ${sparkValues.length}`, at: { x, y } });
      spark = { x, y: y + 12, width: w, height: 24 };
      y += 44;
    }

    const shares = seatShares(seats, turns);
    if (shares.length > 1 && y + shares.length * 12 + 4 < floor) {
      for (const share of shares.slice(0, 4)) {
        meters.push({
          id: `share-${share.id}`,
          label: share.initials,
          tone: 'ward',
          value: share.share,
          labelAt: { x, y },
          track: { x: x + 26, y: y + 1, width: w - 32, height: 4 },
        });
        y += 12;
      }
      y += 4;
    }

    const gy = instruments.y + instruments.height - 52;
    const tight = run.governor.push > 0.05;
    const loose = run.governor.push < -0.05;
    readouts.push({ id: 'gov-head', text: 'GOVERNOR', at: { x, y: gy } });
    readouts.push({ id: 'gov-temp', text: `TEMP ${run.governor.temperature.toFixed(2)}`, at: { x, y: gy + 10 } });
    readouts.push({ id: 'gov-freq', text: `FREQ ${run.governor.frequency.toFixed(2)}`, at: { x, y: gy + 20 } });
    readouts.push({
      id: 'gov-push',
      text: `${pushGlyph(run.governor.push)} ${run.governor.note}`,
      at: { x, y: gy + 30 },
      tone: tight ? 'ooze' : loose ? 'green' : 'ward',
    });
  } else if (instruments.height > 0) {
    const x = instruments.x + 8;
    // The strip keeps its chevron at the right end, clear of the value text.
    const w = instruments.width - 34;
    const half = Math.max(60, Math.floor((w - 96) / 2));
    readouts.push({ id: 'turn', text: `TURN ${run.turn}/${run.budget}`, at: { x, y: instruments.y + 6 } });

    meters.push({
      id: 'chaos',
      label: 'CHAOS',
      tone: 'ooze',
      value: run.chaos,
      band: run.target,
      labelAt: { x: x + 96, y: instruments.y + 5 },
      track: { x: x + 96, y: instruments.y + 17, width: half - 8, height: 5 },
    });

    meters.push({
      id: 'coherence',
      label: 'COH',
      tone: 'green',
      value: run.coherence,
      labelAt: { x: x + 96 + half, y: instruments.y + 5 },
      track: { x: x + 96 + half, y: instruments.y + 17, width: half - 8, height: 5 },
    });

    const speedText =
      run.replay ?? `PACE ${paceLabel(run.pace)}${run.summaryTurns > 0 ? ` · SUM ${run.summaryTurns}T` : ''}`;
    readouts.push({
      id: 'speed',
      text: run.dropped > 0 && !run.replay ? `${speedText} · -${run.dropped}` : speedText,
      at: { x, y: instruments.y + 28 },
      tone: run.replay ? 'ward' : undefined,
    });
  }

  // --- transport -----------------------------------------------------------
  const buttonRow = transport.y + 10;
  const defs: ['run' | 'hold' | 'step' | 'end' | 'kill' | 'case' | 'tune', string, number][] = [
    ['run', run.ended ? 'NEW' : 'RUN', 56],
    ['hold', 'HOLD', 56],
    ['step', 'STEP', 52],
    ['end', 'END', 48],
    // Next to END on purpose: END ends the room, KILL ends what this tab asked
    // for and nothing else. It is always live, because "is anything still
    // running?" is exactly the question you press it to answer.
    ['kill', 'KILL', 52],
    ['case', 'CASE', 48],
    ['tune', 'TUNE', 48],
  ];
  const enabled: Record<'run' | 'hold' | 'step' | 'end' | 'kill' | 'case' | 'tune', boolean> = {
    run: !run.running && Boolean(run.model),
    hold: run.running,
    step: !run.running && !run.ended && Boolean(run.model),
    end: run.running || run.turn > 0,
    kill: true,
    tune: true,
    case: run.turn > 0,
  };
  let bx = m;
  const buttons = defs.map(([id, label, width]) => {
    const rect: Rect = { x: bx, y: buttonRow, width, height: 22 };
    bx += width + SHELL.gap;
    return { id, label, rect, enabled: enabled[id] };
  });

  const readY = transport.y + 36;
  const seed: Rect = { x: W - m - 96, y: readY, width: 96, height: 20 };
  const pace: Rect = { x: seed.x - SHELL.gap - 72, y: readY, width: 72, height: 20 };
  const reads: WellRead[] = [
    { id: 'pace', text: `PACE ${paceLabel(run.pace)} ›`, rect: pace, at: { x: pace.x + 6, y: pace.y + 5 } },
    {
      id: 'seed',
      text: `SEED 0x${(run.seed >>> 0).toString(16).toUpperCase().padStart(4, '0')}`,
      rect: seed,
      at: { x: seed.x + 6, y: seed.y + 5 },
    },
  ];

  // The handles. A folded column is narrow enough that the chevron IS the panel;
  // a folded strip is one row, and the whole row is the button that reopens it.
  const rosterToggle: Rect | null =
    breakpoint === 'narrow'
      ? null
      : rosterFolded
        ? { x: roster.x + 3, y: roster.y + 3, width: 10, height: 14 }
        : { x: roster.x + 4, y: roster.y + 4, width: 10, height: 10 };

  const instrumentsToggle: Rect | null =
    instruments.height <= 0
      ? null
      : instrumentsFolded
        ? breakpoint === 'wide'
          ? { x: instruments.x + 3, y: instruments.y + 3, width: 10, height: 14 }
          : { ...instruments }
        : {
            x: instruments.x + instruments.width - 18,
            y: instruments.y + (breakpoint === 'wide' ? 4 : 3),
            width: 10,
            height: 10,
          };

  return {
    viewport,
    breakpoint,
    header,
    wordmark: { x: m + 6, y: 10 },
    themeChip,
    connectChip,
    settingsChip,
    modeChip,
    noteAt: { x: m, y: readY },
    noteWidth: Math.max(120, pace.x - SHELL.gap - m),
    roster,
    rosterHead,
    rosterToggle,
    rosterFolded,
    cards,
    addRow,
    presetChip,
    transcript,
    well,
    contentHeight,
    turns: boxes,
    emptyAt,
    composer,
    composerField,
    composerSend,
    composerMode,
    instruments,
    instrumentsHead,
    instrumentsToggle,
    instrumentsFolded,
    meters,
    settings,
    liveReason,
    live: run.live,
    readouts,
    spark,
    sparkValues,
    transport,
    buttons,
    reads,
  };
}

/** Each seat's share of the tokens spent so far: who is hogging the room. */
function seatShares(seats: SeatConfig[], turns: Turn[]): { id: number; initials: string; share: number }[] {
  const total = turns.reduce((sum, turn) => sum + Math.max(1, turn.tokens), 0);
  return seats.map((seat) => {
    const mine = turns
      .filter((turn) => turn.seatId === seat.id)
      .reduce((sum, turn) => sum + Math.max(1, turn.tokens), 0);
    return { id: seat.id, initials: seat.initials, share: total > 0 ? mine / total : 0 };
  });
}

/** `SEATS 2/12` — the roster's own count, kept next to the geometry that shows it. */
export const rosterLabel = (count: number): string => `SEATS ${count}/12`;

/** Round a turn's tokens for the transcript's right-hand tag. */
export const tokenLabel = (tokens: number): string => `${tokens} TK`;

/** The seat id a turn belongs to, as a two-digit prefix. */
export const seatLabel = (id: number): string => pad2(id);
