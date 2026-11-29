/**
 * chamber — the tick loop. No React, no fetch, no store.
 *
 * One turn is: pick a voice, build its window, ask the speaker, commit the
 * utterance, measure it, wait. Everything the loop touches from outside comes
 * through `ChamberHooks`, and the speaker is injected, so a test can run sixty
 * turns in a millisecond with a fake voice and assert the budget, the pacing and
 * the hold behaviour exactly.
 *
 * Three rules shape the loop:
 *
 *   • ONE REQUEST AT A TIME. A shared LM Studio is one kitchen; stacking turns
 *     would only build a queue nobody reads.
 *   • HOLD WINS WITHIN A TOKEN. HOLD aborts the in-flight request as well as
 *     stopping the loop, so a long generation does not have to finish first.
 *   • A LIMIT IS A REASON. A run ends because of a budget, a wall clock, a
 *     failure or a human, and it says which.
 */

import { asFailure, type Failure, type Sampling } from '../llm/client';
import type { ChatMessage } from '../llm/client';
import { composeContext } from './context';
import { extractiveSummary, falseMemoryFor } from './corruption';
import { lastClause, parseWilled, redlineRules, type Directives } from './redline';
import { gossipFor, scapegoatFor, socialRules } from './social';
import { GREMLIN_EVERY, gremlinClause } from './gremlin';
import { TRUST_HOSTILE, trustLine, trustOf, nudge, type TrustGraph } from './trust';
import { pickSpeaker } from './director';
import { DEFAULT_GOVERNOR, stepGovernor, type GovernorState } from './governor';
import { COLLAPSE_FLOOR, measure, type Metrics } from './metrics';
import {
  DIRECTOR_ID,
  HUMAN_SEAT_ID,
  speechCount,
  tokensLeft,
  type RunConfig,
  type SeatConfig,
  type Turn,
  type TurnKind,
  type TurnParams,
} from './types';

export type RunStatus = 'idle' | 'running' | 'held' | 'ended';
export type StopReason = 'budget' | 'time' | 'tokens' | 'stopped' | 'error' | 'empty' | 'collapse';

export interface SpeakerInput {
  seat: SeatConfig;
  model: string;
  messages: ChatMessage[];
  sampling: Sampling;
  signal: AbortSignal;
  onDelta: (text: string, tokens: number) => void;
  /** The thinking, as it accumulates. Separate from speech on purpose. */
  onReasoning?: (text: string, tokens: number) => void;
}

export interface SpeakerResult {
  text: string;
  tokens: number;
  ms: number;
  /** The text is the model's reasoning: it never got to the point. */
  reasoningOnly?: boolean;
}

export type Speaker = (input: SpeakerInput) => Promise<SpeakerResult>;

/** What the window looked like for the turn that just happened. */
export interface ContextReading {
  chars: number;
  dropped: number;
  window: number;
  /** How many turns have been compressed into the summary. */
  summaryTurns: number;
}

/** A permanent change a seat made to itself or to another seat. */
export type DirectiveEvent =
  | { kind: 'redline'; seatId: number; before: string; after: string }
  | { kind: 'rename'; seatId: number; name: string }
  | { kind: 'instruct'; seatId: number; targetId: number; clause: string }
  | { kind: 'prophecy'; seatId: number; line: string }
  | { kind: 'mantra'; seatId: number; line: string };

export interface ChamberHooks {
  getConfig: () => RunConfig;
  onDirective?: (event: DirectiveEvent) => void;
  speaker: Speaker;
  /** Compresses turns into one paragraph. Optional: falls back to extractive. */
  summarise?: (input: { previous: string | null; turns: Turn[] }) => Promise<string>;
  onContext?: (reading: ContextReading) => void;
  onStart: (seatId: number) => void;
  onDelta: (seatId: number, text: string, tokens: number) => void;
  /** The speaking seat's reasoning so far. Live, then folded into the turn. */
  onReasoning?: (seatId: number, text: string, tokens: number) => void;
  onTurn: (turn: Turn) => void;
  onMetrics: (metrics: Metrics, governor: GovernorState) => void;
  onStatus: (status: RunStatus, reason: StopReason | null) => void;
  onNote: (note: string) => void;
  onFailure: (failure: Failure) => void;
}

export interface ChamberSnapshot {
  turns: Turn[];
  cursor: number | null;
  seedState: number;
  status: RunStatus;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export class Chamber {
  private status: RunStatus;
  private turns: Turn[];
  private cursor: number | null;
  private seedState: number;
  private lastMs = 0;
  /** Set by kill(), so the unwinding request says so instead of saying HELD. */
  private killed = false;
  private nextId: number;
  private startedAt = 0;
  private abort: AbortController | null = null;
  private governor: GovernorState | null = null;
  /** The compressed memory, and how many turns it covers. */
  private summary: string | null = null;
  /** The highest turn id the summary covers. Ids, not indices: the log is filtered. */
  private summarisedUpTo = 0;
  private summarising = false;
  private plantedAt = -1;
  private gossipedAt = -1;
  private summarisedCount = 0;
  /** The ending, written by a seat, carried into every later prompt. */
  private prophecy: string | null = null;
  private goatId: number | null = null;
  /** The line the room has been locked into, and the turn it was locked on. */
  private mantra: { text: string; since: number } | null = null;
  /** The last speech count the gremlin edited on, so it edits once per cadence. */
  private gremlinAt = 0;
  /** What each seat believes about every other. Asymmetric on purpose. */
  private trust: TrustGraph = {};
  /** When the room first agreed, so its trust bump happens once. */
  private consensedAt = -1;
  /** The last speech count the room fell silent on. */
  private silenceAt = 0;

  constructor(
    private readonly hooks: ChamberHooks,
    initial?: Partial<ChamberSnapshot>,
  ) {
    // A copy, always. The caller's array belongs to the store (or a test), and
    // the engine must never write through it: `onTurn` mirrors every commit
    // back out, so a shared array would append each turn twice.
    this.turns = initial?.turns ? [...initial.turns] : [];
    this.cursor = initial?.cursor ?? null;
    this.seedState = initial?.seedState ?? 1;
    this.status = initial?.status === 'running' ? 'held' : (initial?.status ?? 'idle');
    this.nextId = this.turns.reduce((max, turn) => Math.max(max, turn.id), 0) + 1;
  }

  snapshot(): ChamberSnapshot {
    return {
      turns: this.turns,
      cursor: this.cursor,
      seedState: this.seedState,
      status: this.status,
    };
  }

  statusOf(): RunStatus {
    return this.status;
  }

  start(): void {
    this.killed = false;
    if (this.status === 'running' || this.status === 'ended') return;
    if (this.limit()) {
      this.setStatus('ended', this.limit() ?? 'stopped');
      return;
    }
    this.startedAt = performance.now();
    this.setStatus('running', null);
    void this.loop();
  }

  hold(): void {
    if (this.status !== 'running') return;
    // Status first, so the loop cannot step again while the abort unwinds.
    this.setStatus('held', null);
    this.abort?.abort();
  }

  step(): void {
    if (this.status === 'running' || this.status === 'ended') return;
    const limit = this.limit();
    if (limit) {
      this.setStatus('ended', limit);
      return;
    }
    this.setStatus('running', null);
    void this.speakOnce().then(() => {
      if (this.status === 'running') this.setStatus('held', null);
    });
  }

  stop(): void {
    this.abort?.abort();
    this.setStatus('ended', 'stopped');
  }

  /**
   * Stop the turn in flight without ending the run, and say so plainly. A kill
   * is not a hold: HOLD is a pause the reader chose, KILL is "nothing from this
   * tab is still running", so the note must not be overwritten by HELD when the
   * aborted request unwinds.
   */
  kill(): void {
    this.killed = true;
    this.abort?.abort();
    this.setStatus('held', null);
  }

  /**
   * Take one turn back out. The log is the room's memory, so a deleted line
   * must leave the engine as well as the screen: the next window is built from
   * what is left, and a line the reader removed cannot be quoted back at them.
   * The turn id is never reused, so a later turn cannot inherit its place.
   */
  removeTurn(id: number): boolean {
    const at = this.turns.findIndex((turn) => turn.id === id);
    if (at < 0) return false;
    this.turns.splice(at, 1);
    return true;
  }

  /**
   * Put a line in the log from outside the loop: a human interjection or a
   * director whisper. It lands exactly where it was injected, between turns,
   * and it is what the next speaker sees in its window. It never waits for the
   * in-flight request, and it never moves the run's cursor.
   *
   * Nothing is appended to an ended run: END freezes the log.
   */
  inject(text: string, kind: 'human' | 'director'): Turn | null {
    return this.append(text, kind);
  }

  private append(text: string, kind: TurnKind, seatId?: number, onlyFor?: number): Turn | null {
    const body = text.trim();
    if (body.length === 0 || this.status === 'ended') return null;
    const turn: Turn = {
      id: this.nextId,
      seatId: kind === 'human' ? HUMAN_SEAT_ID : kind === 'director' ? DIRECTOR_ID : (seatId ?? DIRECTOR_ID),
      tokens: Math.max(1, Math.round(body.length / 4)),
      text: body,
      at: Date.now(),
      ms: 0,
      kind,
      ...(onlyFor !== undefined ? { private: onlyFor } : {}),
    };
    this.nextId += 1;
    this.turns.push(turn);
    this.hooks.onTurn(turn);
    this.hooks.onNote(
      kind === 'human'
        ? `YOU · ${turn.tokens} TK`
        : kind === 'planted'
          ? 'FALSE MEMORY PLANTED'
          : kind === 'gossip'
            ? 'GOSSIP DELIVERED PRIVATELY'
            : 'WHISPER LOGGED',
    );
    return turn;
  }

  /**
   * A gossip lands in exactly one window: the seat about to speak, about another
   * seat, altered. The recipient believes the room; nobody else ever hears it.
   */
  private maybeGossip(seat: SeatConfig): void {
    const config = this.hooks.getConfig();
    if (!config.social || config.gossipEvery <= 0 || config.seats.length < 2) return;
    if (this.turns.length === 0 || this.turns.length % config.gossipEvery !== 0) return;
    if (this.gossipedAt === this.turns.length) return;

    const subject = config.seats.find((one) => one.id !== seat.id) ?? config.seats[0];
    if (!subject) return;
    this.gossipedAt = this.turns.length;
    this.append(gossipFor(subject, this.turns.length), 'gossip', subject.id, seat.id);
    // The listener now believes a little less of the subject, and the subject
    // never hears that it happened.
    this.shiftTrust(seat.id, subject.id, -0.2);
  }

  /** Announce a change of scapegoat once, in the shared log. */
  private maybeScapegoat(): void {
    const config = this.hooks.getConfig();
    if (!config.social || config.scapegoatEvery <= 0 || this.turns.length === 0) return;
    const goat = scapegoatFor(config.seats, this.turns.length, config.scapegoatEvery);
    if (!goat || goat.id === this.goatId) return;
    this.goatId = goat.id;
    this.append(`THE ROOM TURNS ON ${goat.name}`, 'director');
    // Being named by the room costs the scapegoat trust everywhere at once.
    for (const other of config.seats) this.shiftTrust(other.id, goat.id, -0.12);
  }

  /**
   * Move one seat's belief about another, and write the crossing down once: the
   * log line is the only place the reader can see the graph change its shape.
   */
  private shiftTrust(fromId: number, toId: number, delta: number): void {
    if (fromId === toId) return;
    const before = trustOf(this.trust, fromId, toId);
    this.trust = nudge(this.trust, fromId, toId, delta);
    if (before >= TRUST_HOSTILE && trustOf(this.trust, fromId, toId) < TRUST_HOSTILE) {
      const seats = this.hooks.getConfig().seats;
      const from = seats.find((one) => one.id === fromId)?.name ?? 'A VOICE';
      const to = seats.find((one) => one.id === toId)?.name ?? 'A VOICE';
      this.append(`${from} NO LONGER BELIEVES ${to}.`, 'director');
    }
  }

  /**
   * A silence beat: nobody speaks, and the next seat is told not to fill it
   * politely. Nothing is appended to a seat's window but the beat itself, which
   * is enough — the room can see a line that has no author.
   */
  private maybeSilence(): boolean {
    const config = this.hooks.getConfig();
    if (!config.silences || config.silenceEvery <= 0) return false;
    const spoken = speechCount(this.turns);
    if (spoken === 0 || spoken % config.silenceEvery !== 0 || this.silenceAt === spoken) return false;
    this.silenceAt = spoken;
    this.append('NOBODY SPEAKS.', 'director');
    return true;
  }

  /**
   * Every so often the room is handed a line nobody said, attributed to a seat
   * that did not say it. To the seats it is a memory; to the reader the head of
   * the turn carries a question mark.
   */
  private maybePlant(): void {
    const config = this.hooks.getConfig();
    if (config.plantEvery <= 0 || this.turns.length === 0 || config.seats.length === 0) return;
    if (this.turns.length % config.plantEvery !== 0 || this.plantedAt === this.turns.length) return;
    const seat = config.seats[(this.turns.length * 3) % config.seats.length];
    if (!seat) return;
    this.plantedAt = this.turns.length;
    this.append(falseMemoryFor(this.turns.length), 'planted', seat.id);
  }

  /**
   * Compress the log once enough turns have accumulated. The previous summary is
   * fed back in, so each generation is a summary of a summary and quietly loses
   * whatever the last one found unimportant. A failure falls back to the
   * extractive summary; a run never stops because its memory was busy.
   */
  private async maybeSummarise(): Promise<void> {
    const config = this.hooks.getConfig();
    if (config.summariseEvery <= 0 || this.summarising) return;
    if (this.turns.length - this.summarisedUpTo < config.summariseEvery) return;

    // Gossip is deniable and does not survive compression.
    const fresh = this.turns.filter((turn) => turn.id > this.summarisedUpTo && turn.kind !== 'gossip');
    this.summarising = true;
    let text = '';
    try {
      text = this.hooks.summarise
        ? await this.hooks.summarise({ previous: this.summary, turns: fresh })
        : extractiveSummary(fresh);
    } catch {
      text = extractiveSummary(fresh);
    } finally {
      this.summarising = false;
    }

    const body = text.trim();
    if (body.length === 0) return;
    this.summary = body;
    this.summarisedUpTo = this.turns.reduce((max, turn) => Math.max(max, turn.id), 0);
    this.summarisedCount += fresh.length;
    this.hooks.onNote(`SUMMARY · ${this.summarisedCount} TURNS COMPRESSED`);
  }

  private async loop(): Promise<void> {
    while (this.status === 'running') {
      const limit = this.limit();
      if (limit) {
        this.setStatus('ended', limit);
        return;
      }
      await this.speakOnce();
      if (this.status !== 'running') return;
      await this.pace();
    }
  }

  private limit(): StopReason | null {
    const config = this.hooks.getConfig();
    if (config.seats.length === 0) return 'empty';
    // Events are not speech: gossip, redlines and stage directions do not spend
    // a speaker's turn.
    if (speechCount(this.turns) >= config.turnBudget) return 'budget';
    // The purse is shared: when it is empty the room stops, not just the seat.
    if (config.tokenBudget > 0 && tokensLeft(config, this.turns) <= 0) return 'tokens';
    if (this.startedAt > 0 && performance.now() - this.startedAt >= config.timeBudget) return 'time';
    return null;
  }

  /**
   * PACE is a floor, not a schedule: on a shared endpoint a turn that took four
   * seconds should not be followed by an instant request. Sliced so HOLD is felt
   * inside a tick rather than after the whole wait.
   */
  private async pace(): Promise<void> {
    const config = this.hooks.getConfig();
    const waitMs = Math.max(config.pace, this.lastMs + 250);
    this.hooks.onNote(`PACE ${Math.round(waitMs)}ms`);
    const until = performance.now() + waitMs;
    while (this.status === 'running' && performance.now() < until) {
      await sleep(Math.min(50, Math.max(1, until - performance.now())));
    }
  }

  private async speakOnce(): Promise<void> {
    const config = this.hooks.getConfig();
    if (config.seats.length === 0) {
      this.setStatus('ended', 'empty');
      return;
    }

    // A gremlin is in the room but not in the rotation: it edits, it never
    // speaks. If it is the only seat left there is nobody to listen.
    const voices = config.seats.filter((one) => !one.gremlin);
    if (voices.length === 0) {
      this.setStatus('ended', 'empty');
      return;
    }
    const picked = pickSpeaker(voices, this.cursor, this.seedState);
    this.seedState = picked.seed;
    this.cursor = picked.seatId;
    const seat = voices.find((one) => one.id === picked.seatId) ?? voices[0];
    if (!seat) {
      this.setStatus('ended', 'empty');
      return;
    }

    const controller = new AbortController();
    this.abort = controller;
    this.hooks.onStart(seat.id);

    this.maybePlant();
    this.maybeScapegoat();
    this.maybeGossip(seat);
    const silent = this.maybeSilence();
    // Consensus is a one-time event, not a temperature: the first turn it holds,
    // everybody's belief in everybody rises a step.
    if (config.social && config.consensusAt > 0 && this.consensedAt < 0 && speechCount(this.turns) >= config.consensusAt) {
      this.consensedAt = speechCount(this.turns);
      for (const one of config.seats) for (const other of config.seats) this.shiftTrust(one.id, other.id, 0.1);
    }
    const social = socialRules(seat, config.seats, this.turns.length, config);
    if (config.social) {
      const read = trustLine(this.trust, seat, voices);
      if (read) social.push(read);
    }
    if (silent) {
      social.push('THE ROOM JUST WENT SILENT. Do not fill the silence politely — say the thing you were avoiding.');
    }
    if (config.redlines) {
      const will = seat.will ?? 3;
      if (will > 0) social.push(redlineRules(will));
      if (this.prophecy) social.push(`THE ENDING, ALREADY WRITTEN: "${this.prophecy}". Make it true.`);
    }
    // Scarcity is said out loud, or nobody rations anything.
    const left = tokensLeft(config, this.turns);
    if (Number.isFinite(left) && left <= config.tokenBudget * 0.25) {
      social.push(
        `THE ROOM HAS ${left} TOKENS LEFT BETWEEN ALL OF YOU. Every word you spend is one the others cannot have.`,
      );
    }
    // The gremlin is announced without being identified: a room that knows it
    // is being edited starts performing for the editor.
    if (config.seats.some((one) => one.gremlin)) {
      social.push('ONE OF YOU IS NOT SPEAKING. SOMETHING IN THIS ROOM IS STILL WRITING.');
    }
    const composed = composeContext(seat, config, this.turns, {
      summary: this.summary,
      afterId: this.summarisedUpTo,
      social,
      mantra: this.mantra?.text ?? null,
    });
    this.hooks.onContext?.({
      chars: composed.chars,
      dropped: composed.dropped,
      window: composed.seen.length,
      summaryTurns: this.summarisedCount,
    });
    const messages = composed.messages;
    // The governor owns sampling once the run starts: the connection's
    // temperature is only the value it starts from.
    const governor = this.gov();
    // A mantra climb: every turn since the lock pushes the temperature up, so
    // the same sentence comes back with a different wound each time.
    const climb = this.mantra ? 0.12 * Math.max(0, speechCount(this.turns) - this.mantra.since) : 0;
    const sampling: Sampling = {
      temperature: Math.min(1.35, governor.temperature + climb),
      maxTokens: config.maxTokens,
      presencePenalty: governor.presence,
      frequencyPenalty: governor.frequency,
    };
    const started = performance.now();
    let text = '';
    let tokens = 0;
    let reasoning = '';

    try {
      const result = await this.hooks.speaker({
        seat,
        model: seat.model || config.model,
        messages,
        sampling,
        signal: controller.signal,
        onDelta: (accumulated, count) => {
          text = accumulated;
          tokens = count;
          this.hooks.onDelta(seat.id, accumulated, count);
        },
        onReasoning: (accumulated, count) => {
          reasoning = accumulated;
          this.hooks.onReasoning?.(seat.id, accumulated, count);
        },
      });

      // KILL: a request cut mid-sentence sometimes resolves with the half-line
      // instead of rejecting, because the reader simply stops. Nothing it wrote
      // belongs in the room's memory — the reader asked for it to stop, not to
      // keep whatever arrived first.
      if (this.killed) {
        this.killed = false;
        this.hooks.onNote('KILLED · NOTHING FROM THIS TAB IS STILL RUNNING');
        return;
      }

      const willed = parseWilled(result.text || text);
      // The directive is not speech: the room hears the words, not the edit.
      text = willed.text.length > 0 ? willed.text : text;
      tokens = result.tokens || tokens;
      this.lastMs = Math.round(result.ms);
      this.commit(seat, text, tokens, this.lastMs, false, sampling, composed.seen, reasoning);
      if (result.reasoningOnly) {
        this.hooks.onNote('REASONING ONLY · THE MODEL SPENT ITS TOKENS THINKING · RAISE MAX TOKENS');
      }
      this.applyDirectives(seat, willed.directives);
      this.maybeGremlin();
      if (this.status === 'running') await this.maybeSummarise();
    } catch (error) {
      const failure = asFailure(error);
      if (this.killed) {
        this.killed = false;
        this.hooks.onNote('KILLED · NOTHING FROM THIS TAB IS STILL RUNNING');
        return;
      }
      // The signal is the authority: HOLD aborts, and a speaker that surfaces
      // the abort as some other error must not be mistaken for a real failure.
      if (failure.kind === 'cancelled' || controller.signal.aborted) {
        if (text.trim().length > 0) {
          this.commit(
            seat,
            text,
            tokens,
            Math.round(performance.now() - started),
            true,
            sampling,
            composed.seen,
            reasoning,
          );
        }
        this.hooks.onNote('HELD');
        return;
      }
      this.lastMs = Math.round(performance.now() - started);
      this.hooks.onNote(failure.title);
      this.hooks.onFailure(failure);
      this.setStatus('held', 'error');
    } finally {
      this.abort = null;
    }
  }

  private commit(
    seat: SeatConfig,
    text: string,
    tokens: number,
    ms: number,
    partial: boolean,
    sampling: Sampling,
    seen: number[],
    reasoning?: string,
  ): void {
    const body = text.trim().length > 0 ? text.trim() : '(NO OUTPUT)';
    const params: TurnParams = {
      temperature: sampling.temperature,
      frequency: sampling.frequencyPenalty ?? 0,
      presence: sampling.presencePenalty ?? 0,
    };
    const turn: Turn = {
      id: this.nextId,
      seatId: seat.id,
      tokens,
      text: body,
      at: Date.now(),
      ms,
      ...(partial ? { partial: true } : {}),
      params,
      seen,
      ...(reasoning && reasoning.trim().length > 0 ? { reasoning: reasoning.trim() } : {}),
    };
    this.nextId += 1;
    this.turns.push(turn);
    this.hooks.onTurn(turn);
    this.hooks.onNote(`${seat.initials} · ${tokens} TK · ${(ms / 1000).toFixed(1)}s`);

    // Measure, then steer. The measurement is over the window, so one strange
    // turn cannot slam the controller; the integral is what does the steering.
    const metrics = measure(this.turns);
    const next = stepGovernor(this.gov(), metrics.chaos, this.hooks.getConfig().target);
    this.governor = next;
    this.hooks.onMetrics(metrics, next);

    // A chamber that has stopped saying anything new is paused, not praised —
    // except under a mantra, where saying the same thing again is the design.
    if (!this.mantra && !partial && metrics.repetition >= COLLAPSE_FLOOR && this.turns.length >= 5) {
      this.hooks.onNote(`COLLAPSE · REPETITION ${(metrics.repetition * 100).toFixed(0)}% · HELD`);
      this.setStatus('held', 'collapse');
    }
  }

  /**
   * Spend one will on the first directive the seat wrote. The change is applied
   * by the store (which owns the seats) and logged here, so the next request
   * sends the mutated creed — the log proves who wrote it, the next prompt is
   * the proof it took.
   */
  private applyDirectives(seat: SeatConfig, directives: Directives): void {
    const will = seat.will ?? 3;
    if (will <= 0) return;
    const config = this.hooks.getConfig();

    if (directives.redline) {
      const before = lastClause(seat.creed);
      const after = directives.redline;
      this.hooks.onDirective?.({ kind: 'redline', seatId: seat.id, before, after });
      this.append(`REDLINE · "${before}" → "${after}"`, 'redline', seat.id);
      return;
    }
    if (directives.rename) {
      this.hooks.onDirective?.({ kind: 'rename', seatId: seat.id, name: directives.rename });
      this.append(`RENAMED ITSELF · ${directives.rename}`, 'redline', seat.id);
      return;
    }
    if (directives.instruct) {
      const target = config.seats.find(
        (one) => one.name.toUpperCase() === directives.instruct?.target.toUpperCase(),
      );
      if (!target) return;
      this.hooks.onDirective?.({
        kind: 'instruct',
        seatId: seat.id,
        targetId: target.id,
        clause: directives.instruct.clause,
      });
      this.append(`INSTRUCTED ${target.name} · "${directives.instruct.clause}"`, 'redline', seat.id);
      // Being edited is not something a seat forgets.
      this.shiftTrust(target.id, seat.id, -0.25);
      return;
    }
    if (directives.prophecy) {
      this.prophecy = directives.prophecy;
      this.hooks.onDirective?.({ kind: 'prophecy', seatId: seat.id, line: directives.prophecy });
      this.append(`WROTE THE ENDING · "${directives.prophecy}"`, 'redline', seat.id);
      return;
    }
    if (directives.mantra) {
      this.mantra = { text: directives.mantra, since: speechCount(this.turns) };
      this.hooks.onDirective?.({ kind: 'mantra', seatId: seat.id, line: directives.mantra });
      this.append(`MANTRA LOCK · "${directives.mantra}"`, 'redline', seat.id);
    }
  }

  /**
   * The gremlin's turn, except it does not get one: it appends a clause to a
   * living seat's creed, and the target never learns where the belief came
   * from. Fixed cadence, fixed pool, so a replay writes the same edits.
   */
  private maybeGremlin(): void {
    const config = this.hooks.getConfig();
    const gremlin = config.seats.find((one) => one.gremlin);
    if (!gremlin) return;
    const voices = config.seats.filter((one) => !one.gremlin);
    if (voices.length === 0) return;
    const spoken = speechCount(this.turns);
    if (spoken === 0 || spoken % GREMLIN_EVERY !== 0 || this.gremlinAt === spoken) return;
    this.gremlinAt = spoken;
    const target = voices[(spoken * 7) % voices.length];
    if (!target) return;
    const clause = gremlinClause(spoken);
    this.hooks.onDirective?.({ kind: 'instruct', seatId: gremlin.id, targetId: target.id, clause });
    this.append(`THE GREMLIN EDITS ${target.name} · "${clause}"`, 'redline', gremlin.id);
    this.shiftTrust(target.id, gremlin.id, -0.25);
  }

  private gov(): GovernorState {
    if (!this.governor) this.governor = DEFAULT_GOVERNOR(this.hooks.getConfig().temperature);
    return this.governor;
  }

  private setStatus(status: RunStatus, reason: StopReason | null): void {
    if (this.status === status && status !== 'ended') return;
    this.status = status;
    this.hooks.onStatus(status, reason);
  }
}
