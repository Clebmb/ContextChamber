/**
 * store — the one mutable state, and the only place the engine is wired up.
 *
 * The engine owns the turn list while it runs and mirrors it here; the UI reads
 * this store and calls the exported actions. Keeping the wiring in one module
 * means a component never holds an engine reference, and the persistence hooks
 * sit next to the mutations that need saving.
 *
 * Zustand over React state because the engine is not a component: it needs to
 * write from a promise, and the transport needs to read without prop drilling.
 */

import { create } from 'zustand';
import { INITIAL_SEATS, DEFAULT_RUN, defaultConfig, initialsOf, makeGremlin, makeSeat } from '../app/defaults';
import type { Mode } from '../app/modes';
import { loadConnection, loadToken, saveConnection, saveToken, type Connection } from '../app/connection';
import { Chamber, type ContextReading, type DirectiveEvent, type RunStatus, type StopReason } from '../engine/chamber';
import { applyRedline } from '../engine/redline';
import { caseToJson, caseToMarkdown, makeCaseFile, parseCaseFile, type CaseFile } from '../engine/casefile';
import { DEFAULT_GOVERNOR, type GovernorState } from '../engine/governor';
import { EMPTY_METRICS, measure, type Metrics } from '../engine/metrics';
import { endpointSpeaker, endpointSummariser } from '../engine/speaker';
import { speechCount, type RunConfig, type SeatConfig, type Turn } from '../engine/types';
import { abortAllRequests, asFailure, listModels, type Failure, type ModelInfo } from '../llm/client';
import { clearRun, loadRun, saveRun } from '../persist/runs';

export interface Streaming {
  seatId: number;
  tokens: number;
  /** What the speaking model has thought so far, live. */
  reasoning: string;
}

export interface ChamberState {
  seats: SeatConfig[];
  pace: number;
  turnBudget: number;
  contextTurns: number;
  contextChars: number;
  connection: Connection;
  token: string;
  /**
   * The last model list the endpoint gave, shared by every surface that picks
   * one: the CONNECT panel and each seat's model field read the same scan.
   */
  models: ModelInfo[];
  /** True while a scan is in flight, so a caller can say it is asking. */
  scanning: boolean;
  status: RunStatus;
  reason: StopReason | null;
  note: string;
  turns: Turn[];
  streaming: Streaming | null;
  cursor: number | null;
  seedState: number;
  failure: Failure | null;
  metrics: Metrics;
  governor: GovernorState;
  /** The last 24 chaos readings, oldest first. */
  spark: number[];
  mode: Mode;
  /** In AUTOPSY: how many turns of the log are on screen. Null everywhere else. */
  playhead: number | null;
  /** What the last speaker's window actually held. */
  context: ContextReading;
  /** The line the room is locked into, and the speech count it locked on. */
  mantra: { text: string; since: number } | null;
  /** The whole room's shared purse, in SSE chunks. */
  tokenBudget: number;
}

const PACE_LADDER = [500, 1000, 2000, 4000, 8000];

const initialConnection = loadConnection();
const initialToken = loadToken();

export const useChamber = create<ChamberState>()(() => ({
  seats: INITIAL_SEATS,
  pace: DEFAULT_RUN.pace,
  turnBudget: DEFAULT_RUN.turnBudget,
  contextTurns: DEFAULT_RUN.contextTurns,
  contextChars: DEFAULT_RUN.contextChars,
  tokenBudget: DEFAULT_RUN.tokenBudget,
  connection: initialConnection,
  token: initialToken,
  models: [],
  scanning: false,
  status: 'idle',
  reason: null,
  note: 'NO MODEL SELECTED · OPEN CONNECT',
  turns: [],
  streaming: null,
  cursor: null,
  seedState: DEFAULT_RUN.seedState,
  failure: null,
  metrics: EMPTY_METRICS,
  governor: DEFAULT_GOVERNOR(initialConnection.temperature),
  spark: [],
  mode: 'auto',
  playhead: null,
  context: { chars: 0, dropped: 0, window: 0, summaryTurns: 0 },
  mantra: null,
}));

// --- the engine -------------------------------------------------------------

let chamber: Chamber | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function currentConfig(): RunConfig {
  const state = useChamber.getState();
  return {
    seats: state.seats,
    pace: state.pace,
    turnBudget: state.turnBudget,
    timeBudget: DEFAULT_RUN.timeBudget,
    contextTurns: state.contextTurns,
    contextChars: state.contextChars,
    temperature: state.connection.temperature,
    maxTokens: state.connection.maxTokens,
    model: state.connection.model,
    seedState: state.seedState,
    target: DEFAULT_RUN.target,
    summariseEvery: DEFAULT_RUN.summariseEvery,
    plantEvery: DEFAULT_RUN.plantEvery,
    asymmetric: DEFAULT_RUN.asymmetric,
    social: DEFAULT_RUN.social,
    gossipEvery: DEFAULT_RUN.gossipEvery,
    scapegoatEvery: DEFAULT_RUN.scapegoatEvery,
    consensusAt: DEFAULT_RUN.consensusAt,
    redlines: DEFAULT_RUN.redlines,
    silences: DEFAULT_RUN.silences,
    silenceEvery: DEFAULT_RUN.silenceEvery,
    tokenBudget: state.tokenBudget,
  };
}

/**
 * Until the saved run has been read back, the store's log is empty because it has
 * not been loaded yet — writing in that window would erase the run with the
 * emptiness. A save asked for during the read is remembered and made after it.
 */
let restoring = true;
let saveWanted = false;

let killHold = 0;

function persist(): void {
  if (restoring) {
    saveWanted = true;
    return;
  }
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const state = useChamber.getState();
    const snapshot = chamber?.snapshot();
    void saveRun({
      version: 1,
      savedAt: Date.now(),
      config: currentConfig(),
      turns: state.turns,
      cursor: snapshot?.cursor ?? state.cursor,
      seedState: snapshot?.seedState ?? state.seedState,
      // A reload must never resume INTO a run: it comes back held, so the
      // chamber does not start spending someone's GPU while the tab is asleep.
      status: state.status === 'running' ? 'held' : state.status,
      reason: state.reason,
    });
  }, 500);
}

function ensureChamber(): Chamber {
  if (chamber) return chamber;
  const state = useChamber.getState();

  chamber = new Chamber(
    {
      getConfig: currentConfig,
      speaker: (input) => {
        const live = useChamber.getState();
        return endpointSpeaker({ baseUrl: live.connection.baseUrl, apiKey: live.token || undefined })(input);
      },
      summarise: ({ previous, turns }) => {
        const live = useChamber.getState();
        const nameOf = (seatId: number): string =>
          live.seats.find((seat) => seat.id === seatId)?.name ?? 'A VOICE';
        return endpointSummariser(
          { baseUrl: live.connection.baseUrl, apiKey: live.token || undefined },
          live.connection.model,
          nameOf,
        )({ previous, turns });
      },
      onContext: (reading) => useChamber.setState({ context: reading }),
      onDirective: (event: DirectiveEvent) => {
        if (event.kind === 'prophecy') return;
        if (event.kind === 'mantra') {
          const since = speechCount(useChamber.getState().turns);
          useChamber.setState({ mantra: { text: event.line, since } });
          persist();
          return;
        }
        useChamber.setState((live) => ({
          seats: live.seats.map((seat) => {
            if (event.kind === 'instruct') {
              if (seat.id === event.targetId) return { ...seat, creed: `${seat.creed.trim()}\n${event.clause}` };
              if (seat.id !== event.seatId || seat.gremlin) return seat;
              // An instruct costs the author its will, not the target. A gremlin
              // has no will to spend: editing is all it does.
              return { ...seat, will: Math.max(0, (seat.will ?? 3) - 1) };
            }
            if (seat.id !== event.seatId) return seat;
            const will = Math.max(0, (seat.will ?? 3) - 1);
            if (event.kind === 'redline') return { ...seat, creed: applyRedline(seat.creed, event.after), will };
            const name = event.name.trim();
            return name.length === 0 ? { ...seat, will } : { ...seat, name, initials: initialsOf(name), will };
          }),
        }));
        persist();
      },
      onStart: (seatId) => {
        useChamber.setState({ streaming: { seatId, tokens: 0, reasoning: '' }, note: 'SPEAKING …' });
      },
      onDelta: (seatId, _text, tokens) => {
        // Throttled: a re-render per token would repaint the whole shell sixty
        // times a turn for a number nobody can read that fast.
        if (tokens % 8 !== 0) return;
        const live = useChamber.getState().streaming;
        const seat = useChamber.getState().seats.find((one) => one.id === seatId);
        useChamber.setState({
          streaming: { seatId, tokens, reasoning: live?.seatId === seatId ? live.reasoning : '' },
          note: `${seat?.initials ?? '··'} · ${tokens} TK …`,
        });
      },
      onReasoning: (seatId, text, tokens) => {
        // Throttled the same way: a panel that repaints per chunk would cost more
        // than the words it is drawing.
        if (tokens % 3 !== 0) return;
        const seat = useChamber.getState().seats.find((one) => one.id === seatId);
        useChamber.setState({ streaming: { seatId, tokens, reasoning: text }, note: `${seat?.initials ?? '··'} · THINKING ${tokens} TK …` });
      },
      onTurn: (turn) => {
        useChamber.setState((live) => ({ turns: [...live.turns, turn], streaming: null }));
        const snapshot = chamber?.snapshot();
        if (snapshot) useChamber.setState({ cursor: snapshot.cursor, seedState: snapshot.seedState });
        persist();
      },
      onMetrics: (metrics, governor) => {
        useChamber.setState((live) => ({
          metrics,
          governor,
          spark: [...live.spark, metrics.chaos].slice(-24),
        }));
      },
      onStatus: (status, reason) => {
        const snapshot = chamber?.snapshot();
        useChamber.setState({
          status,
          reason: reason ?? null,
          ...(status !== 'running' ? { streaming: null } : {}),
          ...(snapshot ? { cursor: snapshot.cursor, seedState: snapshot.seedState } : {}),
          ...(status === 'ended'
            ? { note: `${stopLabel(reason)} · ${useChamber.getState().turns.length} TURNS` }
            : {}),
        });
        persist();
      },
      onNote: (note) => {
        // A KILL owns the note line briefly, so the request it just cut cannot
        // report its own ending over the top of it.
        if (Date.now() < killHold) return;
        useChamber.setState({ note });
      },
      onFailure: (failure) => useChamber.setState({ failure, status: 'held', streaming: null }),
    },
    {
      turns: state.turns,
      cursor: state.cursor,
      seedState: state.seedState,
      status: state.status,
    },
  );

  return chamber;
}

// --- actions ----------------------------------------------------------------

export const startRun = (): void => {
  const state = useChamber.getState();
  if (state.status === 'ended') {
    chamber = null;
    useChamber.setState({
      turns: [],
      cursor: null,
      seedState: DEFAULT_RUN.seedState,
      status: 'idle',
      reason: null,
      failure: null,
      note: 'NEW CHAMBER · PRESS RUN',
    });
    void clearRun();
  }
  if (!useChamber.getState().connection.model) {
    useChamber.setState({ note: 'NO MODEL SELECTED · OPEN CONNECT' });
    return;
  }
  useChamber.setState({ failure: null });
  ensureChamber().start();
};

export const holdRun = (): void => {
  chamber?.hold();
};

/**
 * KILL: stop everything this tab has asked the model server for, and nothing
 * else. Every open request is aborted (only our sockets close), the chamber is
 * held so no next turn starts, and the note says what happened — including when
 * there was nothing to stop, which is just as useful an answer.
 */
export const killRun = (): void => {
  const stopped = abortAllRequests();
  chamber?.kill();
  const state = useChamber.getState();
  // The request that was cut is unwinding right now, and a turn that finished in
  // the same breath is about to report itself. For a moment, nothing may write
  // over the note: a kill that scrolls away without being seen reads as a kill
  // that did not happen.
  killHold = Date.now() + 1600;
  useChamber.setState({
    streaming: null,
    status: state.status === 'running' ? 'held' : state.status,
    note:
      stopped > 0
        ? `KILLED · ${stopped} REQUEST${stopped === 1 ? '' : 'S'} ABORTED FROM THIS TAB`
        : 'KILLED · NOTHING FROM THIS TAB WAS RUNNING',
  });
  persist();
};

export const stepRun = (): void => {
  if (!useChamber.getState().connection.model) {
    useChamber.setState({ note: 'NO MODEL SELECTED · OPEN CONNECT' });
    return;
  }
  ensureChamber().step();
};

export const endRun = (): void => {
  chamber?.stop();
};

export function setMode(mode: Mode): void {
  const state = useChamber.getState();
  useChamber.setState({
    mode,
    // Autopsy opens at the end of the log, and leaves nothing behind.
    playhead: mode === 'autopsy' ? Math.max(1, state.turns.length) : null,
    note: mode === 'autopsy' ? 'REPLAY · ‹ › TO MOVE' : state.note,
  });
}

/** Move the autopsy playhead. Clamped to the log, never past either end. */
export function stepPlayhead(delta: number): void {
  const state = useChamber.getState();
  if (state.mode !== 'autopsy' || state.turns.length === 0) return;
  const at = Math.min(state.turns.length, Math.max(1, (state.playhead ?? state.turns.length) + delta));
  useChamber.setState({
    playhead: at,
    note: `REPLAY ${at}/${state.turns.length}`,
  });
}

/**
 * The composer's one action, routed by mode: SÉANCE speaks as the human seat,
 * DIRECTOR whispers. Both land in the log through the same injection path, so
 * a whisper is in the transcript exactly where it was injected.
 */
export function sendToRoom(text: string): void {
  const state = useChamber.getState();
  const body = text.trim();
  if (body.length === 0) return;
  if (state.status === 'ended') {
    useChamber.setState({ note: 'RUN ENDED · PRESS NEW TO START ANOTHER' });
    return;
  }
  const live = ensureChamber();
  live.inject(body, state.mode === 'director' ? 'director' : 'human');
  persist();
}

/** Log a live edit as a director event, where it happened in the run. */
export function logDirectorEvent(text: string): void {
  const state = useChamber.getState();
  if (!chamber || state.turns.length === 0 || state.status === 'ended') return;
  chamber.inject(text, 'director');
  persist();
}

export const cyclePace = (): void => {
  const index = PACE_LADDER.indexOf(useChamber.getState().pace);
  const next = PACE_LADDER[(index + 1) % PACE_LADDER.length] ?? DEFAULT_RUN.pace;
  useChamber.setState({ pace: next });
};

export function addSeat(): SeatConfig | null {
  const state = useChamber.getState();
  if (state.seats.length >= 12) return null;
  const id = state.seats.reduce((max, seat) => Math.max(max, seat.id), 0) + 1;
  const seat = makeSeat(id, state.seats.length);
  useChamber.setState({ seats: [...state.seats, seat] });
  return seat;
}

export function updateSeat(
  id: number,
  patch: Partial<Pick<SeatConfig, 'name' | 'creed' | 'model' | 'gremlin' | 'bars'>>,
): void {
  useChamber.setState((state) => ({
    seats: state.seats.map((seat) => {
      if (seat.id !== id) return seat;
      const name = patch.name ?? seat.name;
      return {
        ...seat,
        ...patch,
        name,
        initials: patch.name ? initialsOf(name) : seat.initials,
      };
    }),
  }));
}

export function removeSeat(id: number): void {
  const state = useChamber.getState();
  if (state.seats.length <= 1) return;
  useChamber.setState({ seats: state.seats.filter((seat) => seat.id !== id) });
}

export function setConnection(connection: Connection): void {
  useChamber.setState({ connection });
  saveConnection(connection);
}

/**
 * Take one line out of the run. The engine drops it too, so the next prompt is
 * built from what is left; the metrics are re-measured on the shortened log
 * rather than left describing text that is no longer in the room.
 */
export function deleteTurn(id: number): void {
  const current = useChamber.getState();
  if (!current.turns.some((turn) => turn.id === id)) return;
  // A resumed run has no live chamber until something asks it to speak, so the
  // screen and the engine are kept separately: the engine forgets it if it has
  // it, and the log is emptied either way.
  chamber?.removeTurn(id);
  const turns = current.turns.filter((turn) => turn.id !== id);
  useChamber.setState({ turns, metrics: measure(turns), note: 'LINE DELETED' });
  // The log in IndexedDB is the run. Without this the deletion lasts until the
  // next reload, which then restores the line the reader removed.
  persist();
}

/** A run parameter, from the TUNE panel. Clamped where a zero would break a run. */
export function setRunSetting(key: 'turnBudget' | 'contextTurns' | 'contextChars' | 'tokenBudget', value: number): void {
  if (!Number.isFinite(value)) return;
  const next =
    key === 'turnBudget'
      ? Math.max(1, Math.min(400, Math.round(value)))
      : key === 'contextTurns'
        ? Math.max(1, Math.min(60, Math.round(value)))
        : key === 'contextChars'
          ? Math.max(1000, Math.min(60000, Math.round(value / 1000) * 1000))
          : Math.max(0, Math.min(200000, Math.round(value / 1000) * 1000));
  useChamber.setState({ [key]: next } as Pick<ChamberState, typeof key>);
  persist();
}

export function setModels(models: ModelInfo[]): void {
  useChamber.setState({ models, scanning: false });
}

/**
 * Ask the endpoint what it can run. Shared, so opening CONNECT or a seat's model
 * field fills the same list, and the room's own model pick survives a rescan.
 */
export async function scanModels(): Promise<ModelInfo[]> {
  const { connection, token } = useChamber.getState();
  useChamber.setState({ scanning: true });
  try {
    const found = await listModels({ baseUrl: connection.baseUrl, apiKey: token || undefined });
    setModels(found);
    return found;
  } catch (error) {
    // The old list stays: a model id you have already seen is still usable, and
    // a failed scan should not empty a picker that was working a moment ago.
    useChamber.setState({ scanning: false, failure: asFailure(error) });
    return [];
  }
}

export function setToken(token: string): void {
  useChamber.setState({ token });
  saveToken(token);
}

export function clearFailure(): void {
  useChamber.setState({ failure: null });
}

/** Bring back the newest run, held, so the reload costs the log nothing. */
export async function resumeRun(): Promise<void> {
  const saved = await loadRun().catch(() => null);
  restoring = false;
  if (saveWanted) {
    saveWanted = false;
    persist();
  }
  if (!saved || saved.turns.length === 0) return;
  chamber = null;
  useChamber.setState({
    seats: saved.config.seats.length > 0 ? saved.config.seats : INITIAL_SEATS,
    turns: saved.turns,
    cursor: saved.cursor,
    seedState: saved.seedState,
    status: 'held',
    reason: saved.reason,
    metrics: measure(saved.turns),
    note: `RESUMED · ${saved.turns.length} TURNS`,
    tokenBudget: saved.config.tokenBudget ?? DEFAULT_RUN.tokenBudget,
    mantra: null,
    pace: saved.config.pace || DEFAULT_RUN.pace,
    turnBudget: saved.config.turnBudget || DEFAULT_RUN.turnBudget,
    ...(saved.config.model ? { connection: { ...useChamber.getState().connection, model: saved.config.model } } : {}),
  });
}

/** How a stopped run describes itself in the note line. */
function stopLabel(reason: StopReason | null): string {
  if (reason === 'budget') return 'BUDGET REACHED';
  if (reason === 'time') return 'TIME REACHED';
  if (reason === 'tokens') return 'TOKENS SPENT';
  return 'ENDED';
}

/** The run as a case file: everything but the endpoint and the key. */
export function currentCaseFile(): CaseFile {
  const state = useChamber.getState();
  const snapshot = chamber?.snapshot();
  return makeCaseFile({
    config: currentConfig(),
    turns: state.turns,
    cursor: snapshot?.cursor ?? state.cursor,
    seedState: snapshot?.seedState ?? state.seedState,
  });
}

export const caseAsJson = (): string => caseToJson(currentCaseFile());
export const caseAsMarkdown = (): string => caseToMarkdown(currentCaseFile());

/**
 * Open a case file: the log, its seats and its settings, held and in AUTOPSY at
 * the end of the log. Nothing is asked of a model, so the replay is the record.
 */
export function loadCaseFile(raw: string): { ok: boolean; turns: number; error?: string } {
  const file = parseCaseFile(raw);
  if (!file) return { ok: false, turns: 0, error: 'NOT A CASE FILE' };
  chamber?.hold();
  chamber = null;
  useChamber.setState({
    seats: file.config.seats,
    turns: file.turns,
    cursor: file.cursor,
    seedState: file.seedState,
    status: file.turns.length > 0 ? 'held' : 'idle',
    reason: null,
    failure: null,
    streaming: null,
    metrics: measure(file.turns),
    mode: 'autopsy',
    playhead: file.turns.length > 0 ? file.turns.length : null,
    note: `CASE FILE · ${file.turns.length} TURNS · REPLAY`,
    pace: file.config.pace || DEFAULT_RUN.pace,
    turnBudget: file.config.turnBudget || DEFAULT_RUN.turnBudget,
    tokenBudget: file.config.tokenBudget ?? DEFAULT_RUN.tokenBudget,
    mantra: null,
    ...(file.config.model
      ? { connection: { ...useChamber.getState().connection, model: file.config.model } }
      : {}),
  });
  persist();
  return { ok: true, turns: file.turns.length };
}

/**
 * Load a roster: the seats are replaced by value, and a running chamber is held
 * first — swapping the cast under a turn in flight is nobody's turn.
 */
export function applyPreset(seats: readonly SeatConfig[]): void {
  const clean = seats.slice(0, 12).map((seat) => ({ ...seat }));
  if (clean.length === 0) return;
  chamber?.hold();
  const current = useChamber.getState().status;
  useChamber.setState({
    seats: clean,
    status: current === 'running' ? 'held' : current,
    note: `ROSTER · ${clean.length} SEATS LOADED`,
  });
  persist();
}

/** A new seat that never speaks, or null when the room is full. */
export function addGremlin(): SeatConfig | null {
  const state = useChamber.getState();
  if (state.seats.length >= 12 || state.seats.some((seat) => seat.gremlin)) return null;
  const id = state.seats.reduce((max, seat) => Math.max(max, seat.id), 0) + 1;
  const seat = makeGremlin(id);
  useChamber.setState({ seats: [...state.seats, seat] });
  persist();
  return seat;
}

/** The config a fresh run would use — exported for the view layer's read-outs. */
export const configPreview = (): RunConfig => defaultConfig(useChamber.getState().seats, useChamber.getState().connection.model);
