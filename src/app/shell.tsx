/**
 * shell — the stage, the four regions, and the run they are watching.
 *
 * All state comes from the store, so this file is geometry plus layout: read the
 * store, compute the design rectangle, hand the same numbers to the canvas and
 * the text layer, and render the two overlays that can open (connection, seat).
 */

import { useEffect, useRef, useState } from 'react';
import { intToCss, rememberTheme, setActiveTheme, THEMES } from '../kit';
import { contextUsage, memorySpan } from '../engine/context';
import { speechCount, tokensSpent } from '../engine/types';
import { DEFAULT_RUN } from './defaults';
import {
  addSeat,
  caseAsJson,
  caseAsMarkdown,
  clearFailure,
  holdRun,
  loadCaseFile,
  logDirectorEvent,
  removeSeat,
  resumeRun,
  setConnection,
  setMode,
  setToken,
  startRun,
  stepPlayhead,
  stepRun,
  updateSeat,
  useChamber,
} from '../state/store';
import { HUMAN_SEAT, quietTurns } from './modes';
import { box, shellLayout, type RunView } from './layout';
import { useViewport } from './viewport';
import { Chrome } from '../ui/chrome';
import { Connect } from '../ui/connect';
import { CaseMenu } from '../ui/caseMenu';
import { ModeButton } from '../ui/modeButton';
import { PresetButton } from '../ui/presetButton';
import { downloadText, fileStamp } from './download';
import { Instruments } from '../ui/instruments';
import { Roster } from '../ui/roster';
import { Composer } from '../ui/composer';
import { SeatEditor } from '../ui/seat';
import { Settings } from '../ui/settings';
import { SettingsButton } from '../ui/settingsButton';
import { ThemeButton } from '../ui/themeButton';
import { Transcript } from '../ui/transcript';
import { Transport } from '../ui/transport';
import { typeStyle } from '../ui/type';
import { useActiveTheme } from '../ui/theme';

const KNOWN_THEMES = THEMES.map((theme) => theme.id);

export function Shell() {
  const viewport = useViewport();
  const theme = useActiveTheme();
  const colors = theme.colors;
  const state = useChamber();

  const [connectOpen, setConnectOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const [tuneOpen, setTuneOpen] = useState(false);
  // Which turns have their reasoning unfolded. Reading is a click, not a window.
  const [openReason, setOpenReason] = useState<number[]>([]);
  // Panels folded away to their handle. Not saved with the run: a layout is a
  // preference of the screen you are looking at, not a fact about the chamber.
  const [folded, setFolded] = useState({ roster: false, instruments: false });
  const caseInput = useRef<HTMLInputElement | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  // The creed as it was when the editor opened, so a live edit can be logged
  // as one director event instead of one per keystroke.
  const [editingCreed, setEditingCreed] = useState('');

  useEffect(() => {
    void resumeRun();
  }, []);

  const pickTheme = (id: string): void => {
    setActiveTheme(id);
    rememberTheme(id, KNOWN_THEMES);
    setThemeOpen(false);
  };

  // AUTOPSY shows the log up to the playhead and nothing after it.
  const visible =
    state.mode === 'autopsy' && state.playhead !== null ? state.turns.slice(0, state.playhead) : state.turns;
  const quiet = quietTurns(state.turns);
  // A seat with its own model makes the shared endpoint swap weights between
  // requests, which is slow and sometimes silently wrong. Say so while idle.
  const models = new Set(
    state.seats
      .filter((seat) => !seat.gremlin)
      .map((seat) => seat.model || state.connection.model)
      .filter(Boolean),
  ).size;
  // SÉANCE puts the human in the roster. The engine never sees this seat.
  const rosterSeats = state.mode === 'seance' ? [HUMAN_SEAT, ...state.seats] : state.seats;

  // Reading the log back shows the raw window; a live run shows what the engine
  // actually handed the last speaker, summary and amnesia included.
  const usage =
    state.mode === 'autopsy'
      ? contextUsage(visible, state.contextTurns, state.contextChars)
      : { chars: state.context.chars, window: state.context.window, dropped: state.context.dropped };
  const run: RunView = {
    turn: speechCount(visible),
    budget: state.turnBudget,
    contextChars: usage.chars,
    contextCap: state.contextChars,
    windowTurns: usage.window,
    pace: state.pace,
    seed: state.seedState,
    running: state.status === 'running',
    ended: state.status === 'ended',
    model: state.connection.model,
    chaos: state.metrics.chaos,
    coherence: state.metrics.coherence,
    target: DEFAULT_RUN.target,
    spark: state.spark,
    governor: {
      temperature: state.governor.temperature,
      presence: state.governor.presence,
      frequency: state.governor.frequency,
      push: state.governor.push,
      note: state.governor.note,
    },
    mode: state.mode,
    dropped: usage.dropped,
    summaryTurns: state.mode === 'autopsy' ? 0 : state.context.summaryTurns,
    memories: state.seats.map((seat) => ({
      id: seat.id,
      initials: seat.initials,
      window: memorySpan(seat.bars.paranoia, state.contextTurns, DEFAULT_RUN.asymmetric),
    })),
    quiet,
    tokensLeft: state.tokenBudget > 0 ? Math.max(0, state.tokenBudget - tokensSpent(visible)) : null,
    tokenBudget: state.tokenBudget,
    models,
    mantra: state.mantra?.text ?? null,
    gremlins: state.seats.filter((seat) => seat.gremlin).length,
    live:
      state.streaming && state.streaming.reasoning.trim().length > 0
        ? {
            seatId: state.streaming.seatId,
            initials: rosterSeats.find((seat) => seat.id === state.streaming!.seatId)?.initials ?? '··',
            text: state.streaming.reasoning,
            tokens: state.streaming.tokens,
          }
        : null,
    playhead: state.playhead,
    replay:
      state.mode === 'autopsy' && visible.length > 0 && visible[visible.length - 1]?.params
        ? `T ${visible[visible.length - 1]!.params!.temperature.toFixed(2)} · F ${visible[
            visible.length - 1
          ]!.params!.frequency.toFixed(2)}`
        : null,
  };
  const layout = shellLayout(viewport, rosterSeats, visible, run, openReason, folded);
  const note =
    models > 1 && state.status !== 'running'
      ? `MIXED MODELS · THE SERVER SWAPS BETWEEN REQUESTS`
      : state.note;

  // Keyboard, the way the roadmap asks: space runs and holds, the arrows step
  // (or scrub in AUTOPSY), escape closes whatever is open. A keystroke that
  // lands in a field is typing, never a shortcut.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (event.key === 'Escape') {
        setConnectOpen(false);
        setThemeOpen(false);
        setSettingsOpen(false);
        setModeOpen(false);
        setCaseOpen(false);
        setPresetOpen(false);
        setTuneOpen(false);
        setEditing(null);
        return;
      }
      if (event.key === 'Tab') {
        // Seat cycle, as the roadmap asks. Only on the stage: inside a menu or
        // the connection panel, Tab is still Tab.
        if (connectOpen || themeOpen || settingsOpen || modeOpen || caseOpen || presetOpen) return;
        const list = state.seats;
        if (list.length === 0) return;
        event.preventDefault();
        const at = list.findIndex((seat) => seat.id === editing);
        const step = event.shiftKey ? -1 : 1;
        const from = at === -1 ? (step > 0 ? -1 : 0) : at;
        const next = list[((from + step) % list.length + list.length) % list.length];
        if (next) setEditing(next.id);
        return;
      }
      if (event.key === ' ') {
        event.preventDefault();
        if (state.status === 'running') holdRun();
        else startRun();
        return;
      }
      if (event.key === 'ArrowRight') {
        if (state.mode === 'autopsy') stepPlayhead(1);
        else stepRun();
        return;
      }
      if (event.key === 'ArrowLeft' && state.mode === 'autopsy') stepPlayhead(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.mode, state.status, state.seats, editing, connectOpen, themeOpen, settingsOpen, modeOpen, caseOpen, presetOpen]);

  const editingSeat = state.seats.find((seat) => seat.id === editing) ?? null;

  return (
    <div
      className="stage"
      style={{
        left: viewport.offsetX,
        top: viewport.offsetY,
        width: viewport.width,
        height: viewport.height,
        transform: `scale(${viewport.cssScale})`,
        background: intToCss(colors.ink),
      }}
    >
      <Chrome layout={layout} colors={colors} />

      {/* One click-away for every menu on the stage, under all of them. */}
      {themeOpen || settingsOpen || modeOpen || caseOpen || presetOpen ? (
        <div
          className="menuShade"
          onClick={() => {
            setThemeOpen(false);
            setSettingsOpen(false);
            setModeOpen(false);
            setCaseOpen(false);
            setPresetOpen(false);
          }}
        />
      ) : null}

      <div
        className="label"
        style={{
          left: layout.wordmark.x,
          top: layout.wordmark.y,
          ...typeStyle('display', colors),
          color: intToCss(colors.wordmark),
        }}
      >
        ContextChamber
      </div>

      <button
        type="button"
        className="press"
        onClick={() => setConnectOpen(true)}
        style={{
          ...box(layout.connectChip),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...typeStyle('content', colors),
        }}
      >
        CONNECT
      </button>

      <ModeButton
        layout={layout}
        colors={colors}
        mode={state.mode}
        open={modeOpen}
        onToggle={() => setModeOpen((open) => !open)}
        onPick={(next) => {
          setMode(next);
          setModeOpen(false);
        }}
      />

      <ThemeButton
        layout={layout}
        colors={colors}
        name={theme.name}
        open={themeOpen}
        onToggle={() => setThemeOpen((open) => !open)}
        activeId={theme.id}
        themes={THEMES}
        onPick={pickTheme}
      />

      <SettingsButton
        layout={layout}
        colors={colors}
        open={settingsOpen}
        onToggle={() => {
          const next = !settingsOpen;
          setSettingsOpen(next);
          // One menu at a time: the header has four now, and two open menus
          // stacked on each other is a bug with a nice name.
          if (next) {
            setThemeOpen(false);
            setModeOpen(false);
            setCaseOpen(false);
            setPresetOpen(false);
          }
        }}
      />

      <div
        className="label"
        style={{
          left: layout.noteAt.x,
          top: layout.noteAt.y,
          width: layout.noteWidth,
          overflow: 'hidden',
          ...typeStyle('secondary', colors),
        }}
      >
        {note}
      </div>

      <Roster
        layout={layout}
        colors={colors}
        onEdit={(id) => {
          setEditingCreed(state.seats.find((seat) => seat.id === id)?.creed ?? '');
          setEditing(id);
        }}
        onAdd={() => {
          const seat = addSeat();
          if (seat) setEditing(seat.id);
        }}
      />
      <PresetButton
        layout={layout}
        colors={colors}
        open={presetOpen}
        onToggle={() => setPresetOpen((open) => !open)}
      />

      {layout.rosterToggle ? (
        <button
          type="button"
          className="press paneToggle"
          aria-expanded={!layout.rosterFolded}
          aria-label={layout.rosterFolded ? 'Show the seats' : 'Hide the seats'}
          title={layout.rosterFolded ? 'Show the seats' : 'Hide the seats'}
          onClick={() => setFolded((one) => ({ ...one, roster: !one.roster }))}
          style={{
            left: layout.rosterToggle.x,
            top: layout.rosterToggle.y,
            width: layout.rosterToggle.width,
            height: layout.rosterToggle.height,
            ...typeStyle('secondary', colors),
            color: layout.rosterFolded ? intToCss(colors.ward) : intToCss(colors.textDim),
          }}
        >
          {layout.rosterFolded ? '\u203a' : '\u2039'}
        </button>
      ) : null}
      <Transcript
        layout={layout}
        colors={colors}
        onReason={(id) =>
          setOpenReason((open) => (open.includes(id) ? open.filter((one) => one !== id) : [...open, id]))
        }
      />

      {layout.emptyAt ? (
        <>
          <div
            className="label"
            style={{
              left: layout.emptyAt.x,
              top: layout.emptyAt.y,
              ...typeStyle('display', colors),
              color: intToCss(colors.textDim),
            }}
          >
            SILENT
          </div>
          <div
            className="label"
            style={{
              left: layout.well.x + 8,
              top: layout.emptyAt.y + 22,
              width: layout.well.width - 16,
              textAlign: 'center',
              ...typeStyle('secondary', colors),
            }}
          >
            {state.mode === 'seance'
              ? 'TYPE BELOW, OR RUN · THE ROOM IS LISTENING'
              : state.mode === 'director'
                ? 'RUN, THEN WHISPER · THE ROOM OBEYS'
                : 'CONNECT, THEN RUN · TWO VOICES, NOBODY ELSE'}
          </div>
        </>
      ) : null}

      <Instruments layout={layout} colors={colors} />
      {layout.instrumentsToggle ? (
        <button
          type="button"
          className="press paneToggle"
          aria-expanded={!layout.instrumentsFolded}
          aria-label={layout.instrumentsFolded ? 'Show the instruments' : 'Hide the instruments'}
          title={layout.instrumentsFolded ? 'Show the instruments' : 'Hide the instruments'}
          onClick={() => setFolded((one) => ({ ...one, instruments: !one.instruments }))}
          style={{
            left: layout.instrumentsToggle.x,
            top: layout.instrumentsToggle.y,
            width: layout.instrumentsToggle.width,
            height: layout.instrumentsToggle.height,
            textAlign: layout.instrumentsFolded && layout.breakpoint !== 'wide' ? 'left' : 'center',
            paddingLeft: layout.instrumentsFolded && layout.breakpoint !== 'wide' ? 6 : 0,
            ...typeStyle('secondary', colors),
            color: layout.instrumentsFolded ? intToCss(colors.ward) : intToCss(colors.textDim),
          }}
        >
          {layout.instrumentsFolded
            ? layout.breakpoint === 'wide'
              ? '\u2039'
              : 'INSTRUMENTS \u203a'
            : '\u203a'}
        </button>
      ) : null}
      <Transport
        layout={layout}
        colors={colors}
        onCase={() => setCaseOpen((open) => !open)}
        onTune={() => setTuneOpen(true)}
      />
      <CaseMenu
        layout={layout}
        colors={colors}
        open={caseOpen}
        onJson={() => {
          downloadText(`chamber-${fileStamp()}.json`, caseAsJson(), 'application/json');
          setCaseOpen(false);
        }}
        onMarkdown={() => {
          downloadText(`chamber-${fileStamp()}.md`, caseAsMarkdown(), 'text/markdown');
          setCaseOpen(false);
        }}
        onOpen={() => caseInput.current?.click()}
      />
      <input
        ref={caseInput}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          setCaseOpen(false);
          if (!file) return;
          void file.text().then((raw) => {
            loadCaseFile(raw);
          });
        }}
      />

      <Composer
        layout={layout}
        colors={colors}
        mode={state.mode}
        quiet={quiet}
        disabled={state.status === 'ended'}
      />

      {connectOpen ? (
        <Connect
          colors={colors}
          viewport={viewport}
          connection={state.connection}
          onChange={setConnection}
          token={state.token}
          onToken={setToken}
          onClose={() => setConnectOpen(false)}
          problem={state.failure}
          onProblem={(next) => {
            if (!next) clearFailure();
          }}
        />
      ) : null}

      {tuneOpen ? (
        <Settings colors={colors} viewport={viewport} onClose={() => setTuneOpen(false)} />
      ) : null}

      {editingSeat ? (
        <SeatEditor
          colors={colors}
          viewport={viewport}
          seat={editingSeat}
          canDelete={state.seats.length > 1}
          onChange={(patch) => updateSeat(editingSeat.id, patch)}
          onDelete={() => {
            removeSeat(editingSeat.id);
            setEditing(null);
          }}
          onClose={() => {
            if (editingSeat.creed !== editingCreed) {
              logDirectorEvent(`CREED EDITED · ${editingSeat.name}`);
            }
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}
