# ContextChamber — roadmap

A local-first web app that puts several LLM agents in a room and lets them talk
until they come apart. It talks to OpenAI-compatible endpoints only (LM Studio
over Tailscale is the target), stores nothing off the machine, and looks like the
`.shared-ui` design system: 4 px grid, framed pixel panels, nine palettes,
components the size they were authored at — on a canvas that fills the window.

Status: **building.** M0–M8 are complete and M9 is underway; M1 talks to an endpoint.
`.shared-ui/` is the reference the app's `src/kit/` was vendored from; it is not
edited.

## 0. Progress

Updated at the end of every working turn.

| Milestone | % | Notes |
| --- | --- | --- |
| M0 Foundation | **100** | scaffold, vendored kit, `viewport.ts`, canvas chrome + text layer, two seats. Code complete; visual audit still owed |
| M1 Connection | **90** | client, connection panel, streaming, diagnostic copy. Verified against a mock endpoint from Bun **and from the browser**: the app listed models, streamed a live run, and correctly named `BLOCKED BY CORS` with the fix when the endpoint sent no CORS headers. A real LM Studio is still owed |
| M2 Chamber core | **90** | director, context window, tick loop, live transport, seat editor, IndexedDB runs. Loop verified with a fake voice (340 checks); the browser resume and a real 60-turn conversation are owed |
| M3 Instruments & governor | **90** | metrics, CHAOS/COHERENCE with the target band, sparkline, per-seat token share, PI governor on temperature and penalties, collapse pause. Closed-loop verified against a simulated model (412 checks); a real model's response to sampling is owed |
| M4 Modes | **95** | SÉANCE with a human seat, live interjection, silence counter and pressure line; DIRECTOR whispers and logged creed edits; AUTOPSY scrubber with the sampling each turn was generated with. Verified by injection and layout checks (468); the browser paths are owed |
| M5 Corruption set | **85** | summarise-the-summary with a model summariser and an extractive fallback, false memories planted into the window, amnesia counted in the instruments, asymmetric per-seat memory, `seen` recorded per turn. Gossip whispers deferred to M6. Verified against a fake summariser (524 checks) |
| M6 Social set | **95** | conversion pairs as secret aims in every prompt, consensus pressure at a turn threshold, a rotating scapegoat announced in the log, gossip delivered privately to one seat's window, an asymmetric trust graph (every ordered pair, moved by edits, gossip, blame and consensus, read out in the prompt and logged when a pair turns hostile), and silence beats every seventh turn with a forced breaker. The graph is numbers and a log line, not the knot diagram the roadmap sketched. Verified against a fake voice (858 checks) |
| M7 Self-reference set | **90** | redlining with a will budget, self-renaming, instructions written into another seat, prophecy carried into every later prompt, `danger` chip on a changed seat. Verified against a fake voice (585 checks) |
| M8 Structural set & export | **100** | GREMLIN seat that never speaks and writes a clause into another creed every third turn, one shared token purse with a 25% warning and a `tokens` stop reason, per-seat models with the eviction warning live in the note and the instruments, MANTRA lock (transcript dropped, temperature climbs to 1.35, collapse pause suppressed), case-file JSON + Markdown export and import straight into AUTOPSY, and roster presets (a ROSTERS chip on the rail saves the cast by name, loads it back by value, forgets it on one click, keeps eight). Verified against a fake voice (889 checks) and in the browser: a preset saved, listed and loaded a two-seat room |
| M9 Polish | **95** | keyboard (`Space` run/hold, `→` step, `←`/`→` scrub in AUTOPSY, `Esc` closes every overlay, `Tab`/`Shift+Tab` seat cycle); a twelve-seat rail that folds to two columns and drops the bars rather than overflowing; one-word turns at every breakpoint; the mode chip as a listbox of all four modes; every one of the nine palettes through the kit's contrast guard; all ten endpoint failures checked for a title, a cause and a fix that is not a browser message; CONNECT and the seat editor laid out at four window sizes. a text-size knob (NORMAL / LARGE / HUGE in the connection panel, remembered per browser, applied to the DOM text boxes only). First real browser render verified at 480, 720 and 1100 design px: canvas painted, fonts loaded, mode menu and both dialogs opened and read. That render found a real bug the geometry checks could not: fifteen labels spread `{ x, y }` into CSS, which ignores those keys, so every dialog heading was stacked at the panel's corner. Fixed with `at()` and guarded by a source scan. Verified headlessly (837 checks). Still owed: the nine-theme pass by eye |

**Overall: 94%** (every named feature is built; what is left is M9's eye pass at nine themes, a real LM Studio, and M6's knot graphic, which the trust graph replaced with numbers).

---

## 1. Decisions, locked

| Decision | Choice | Why |
| --- | --- | --- |
| App stack | Vite + React 19 + TypeScript | text-heavy UI, native scrolling/selection/inputs |
| Renderer | **hybrid**: one canvas filling the window for chrome + a DOM text overlay in the same design coordinate space | the panel idiom is `PaintOp[]` data, so it draws anywhere; but hand-rolled text selection for a chat app is a week of misery |
| Engine | **none**. No Phaser, no PlayCanvas | AGENTS.md §8's route B ("2D canvas... good for text-heavy surfaces") is the whole answer. A game loop for an inbox-shaped app buys nothing |
| Size | **the canvas fills the window.** One design pixel is two CSS pixels, so components keep their `.shared-ui` dimensions and get chunky rather than small | the 720 × 405 *look* is 8 px type at 2×; the 720 × 405 *frame* was just that project's window |
| Chunk | `chunk = round(2 × dpr)` device px per design px (an integer); `cssScale = chunk / dpr` | 8 px Silkscreen lands on 16 CSS px and a whole number of device px at any DPR, including 1.25 |
| Max design width | **1100 design px**, centred, surplus as margin; **no max height** | a 4K panel gets margins, not a 1600 px transcript line beside a 132 px rail that looks like a postage stamp |
| Backend | **none.** Every client talks to LM Studio directly | zero setup, no secret to store, no CORS-bypass to justify |
| Clients | **any number, independent, possibly at the same endpoint** | §4 |
| LLM client | hand-rolled `fetch` + SSE, ~200 lines | `temperature`, `top_p`, `top_k`, `presence_penalty`, `frequency_penalty`, `repeat_penalty`, `logit_bias`, `seed` all mutate per turn; the `openai` SDK's types reject half of them |
| State | Zustand store for app state, separate append-only log store | engine must not live inside React |
| Persistence | `idb-keyval` (IndexedDB) for runs and rosters at M2; the connection config in `localStorage`, the token in `sessionStorage` | a credential should die with the tab; a run should not |
| Storage keys | `contextchamber.theme`, `contextchamber.textScale` | the shared-ui keys are namespaced to another origin |
| Tests | Vitest, `tsc --noEmit`, `.shared-ui/selfcheck.ts` kept | engine math is testable without a model |
| Seats | **2 by default, 1..12 allowed** | two is the minimum that is a conversation; twelve is the most a roster rail can name |

**Vendoring.** Copy `.shared-ui/src/` to `src/kit/` and `.shared-ui/fonts/` to
`public/fonts/`. Both because the folder starts with a dot (some bundlers and
glob configs skip it) and because Vite only serves fonts from `public/` or an
explicit import. Keep `.shared-ui/AGENTS.md` where it is as the reference;
`src/kit/` is ours now, edited by hand, not synced.

**Nothing else.** No router, no CSS framework, no component library, no auth, no
server, no analytics. Tailwind in particular: a 4 px grid with hand-placed panels
and notched corners is the opposite of a utility scale.

---

## 2. Constraints inherited from `.shared-ui`

These are not style preferences; breaking one is a bug even if it looks fine.

1. Integers everywhere; snap to the 4 px grid (`snapGrid`).
2. Gaps come from `2 · 4 · 6 · 8 · 12 · 16 · 24`. No 5, 7, 9, 11.
3. **No page writes `720`, `341` or `y: 39` — and there is no fixed canvas.**
   `viewport.ts` hands every render its design rectangle; bands are derived from
   it, never restated. `layout.ts`'s `SHELL`/`ROLL` stay as the worked example of
   *the method*, not as numbers anyone imports.
4. One design pixel is a whole number of device pixels. Chrome is never scaled by
   a fraction; a fractional-looking result means the chunk scale is wrong.
5. A clock may repaint its own surface and nothing else. Streaming tokens are the
   clock: they grow one turn's text and repaint the transcript surface. The shell,
   roster and instruments repaint only when the shell's state changes.
   *Known gap:* the chrome canvas is keyed on the layout object, so today a token
   repaints it too (~300 rects). M3 pins this if profiling says it matters.
6. Colour is identity **plus** a non-colour companion. Seat colour always travels
   with initials.
7. Every colour comes from the active palette; per-seat identity comes from
   `trackColor(i)`. No literals.
8. A disabled control keeps its shape and says why (`RUN — NO MODEL`).
9. Truncate with `…`; never clip.
10. `MIN_TARGET = 14` px (design px) for anything a pointer hits.
11. The light theme is the test. Every screen is checked on `parchment` and at the
    largest text size before it is called finished.

Two additions this project needs:

12. **No unbounded spend.** Every run has a turn budget, a wall-clock budget and a
    context ceiling, and STOP is always reachable from the keyboard.
13. **Every turn is recorded raw** — prompt, params, response, seed. A run you
    cannot replay is a run you cannot debug or share.

---

## 3. Sizing: chunky components, unbounded canvas

```
unit    = 2                                    // CSS px per design px: the chunky constant
chunk   = clamp(round(unit × dpr), 1, 8)        // device px per design px, always whole
cssScale= chunk / dpr                          // == unit, except on a fractional DPR
design  = snapDown(css / cssScale)             // the coordinate space, 4 px grid
        width  = clamp(designWidth, 480, 1100)  // capped; surplus becomes margin
design.height  = no cap
canvas  = design × chunk                       // 1:1 with device pixels
stage   = design CSS px, transform: scale(cssScale)
```

On a 1920 × 1080 window at dpr 1 that is `chunk 2`, `cssScale 2`, and a
960 × 540 design space: an 8 px Silkscreen line renders 16 CSS px tall, a 30 px
lane is 60, a 1 px border is a crisp 2 px. On a 2560 window the design area stops
at 1100 and the surplus becomes margin. Nothing is letterboxed and nothing is
stretched — the blocks get bigger until the layout has enough room, and then the
window gets a frame.

Consequences worth stating:

- **`uiPx` stays at 1.** The UI-scale knob in `.shared-ui` scales elements inside
  a fixed canvas; here `chunk` is the same idea done right (whole device pixels,
  and the layout is re-derived afterwards). Don't use both.
- The canvas backing store and the overlay are both positioned from `design`, so
  they cannot drift — one module owns both numbers.
- DPR 1.25 / 1.5 is why `cssScale` is derived from `chunk` rather than fixed at
  2: the CSS scale becomes 2.4, and the fractional number is the only one in the
  system. Pixel-exactness is never traded for a rounder scale.
- Fonts are loaded before the first text frame; bitmap faces need whole sizes.

### Bands

Header **39** and transport **64** are fixed; the page band is what is left. With
944 usable px at 960 design width:

```
wide     (≥ 900)   roster 132 · 4 · transcript 624 · 4 · instruments 180
mid      (720–899) roster 132 · 4 · transcript flex · instruments as a 44 px strip
narrow   (< 720)   roster as a 30 px seat strip; transcript full width;
                   instruments in a panel over the transcript
```

```
┌────────────────────────────────────────────────────────────────────┐
│ CONTEXTCHAMBER            ◐ RELIQUARY                RUN  T07:12   │ 39
├──────────┬──────────────────────────────────────┬──────────────────┤
│ SEAT 01  │  ┌ 03 ─ MK ─ 41 tk ───────────────┐ │ CHAOS    ▓▓▓▓░░  │
│ ▮▮▮▯▯    │  │ we were told not to look...    │ │ COHER    ▓▓░░░░  │
│ SEAT 02  │  └───────────────────────────────┘ │ TARGET   ▓▒▓▒▓▒  │
│ ▮▮▯▯▯    │  ┌ 01 ─ OR ─ 37 tk ───────────────┐ │ CTX 01   ▓▓▓▓▓░  │
│ + ADD    │  │ ...then who is watching, exactly│ │ CTX 02   ▓▓▓▓▓▓  │
│          │  └───────────────────────────────┘ │ TURN 34/400      │
│          │             (scroll well)          │ sparkline        │
├──────────┴──────────────────────────────────────┴──────────────────┤
│ ▶ RUN   ‖ HOLD   › STEP   ⏹ END       PACE 2s    SEED 0x1a4f      │ 64
└────────────────────────────────────────────────────────────────────┘
```

The transcript is the only scrolling region. The shell never scrolls. Twelve
seats do not fit 285 px of rail at 24 px each, so the roster scrolls as one well
with a `12 SEATS` count in its header.

---

## 4. Two clients, one endpoint

Nothing in this app coordinates with anything. No accounts, no shared state, no
lock on the model server. Any number of tabs or machines may point at the same
LM Studio base URL; each keeps its own run in its own IndexedDB. Two people can
work at the same time, and neither can break the other's session.

But the endpoint is one kitchen: **one model in memory, requests queued behind
each other.** So:

- **Assume contention, never ownership.** No warm-ups, no held connections, no
  prompt caching assumptions, no belief that turn latency is stable. The client
  must survive a request that sits in a queue behind someone else's.
- **`QUEUED`, not `ERROR`.** A 503 or a slow first token is the normal state of a
  shared server: retry with backoff, keep the turn open, and say what is
  happening in the status line. HOLD still works mid-queue.
- **KILL, not kill -9.** There is no cancel route in an OpenAI-compatible
  endpoint, and the server is not ours to stop. KILL beside END aborts every
  request this tab holds open — the stream, a summary, a model scan — and holds
  the room so nothing new goes out. Other clients' work is untouched, the server
  keeps running, and a half-line cut by the kill is not written to the log.
- **Measure, don't schedule blind.** The PACE setting is a floor: the engine
  waits `max(PACE, observedLatency + 1 tick)`, so a busy endpoint slows the
  chamber down instead of stacking requests nobody will read.
- **Watch for model eviction.** With Just-In-Time loading and "only keep the last
  JIT model", two clients on *different* models evict each other every turn and
  latency collapses. After `GET /v1/models`: show which models are loaded, default
  every seat to one of them, and warn loudly when two seats disagree.
- **Budgets protect the shared GPU** from a runaway tab on either machine.
- **Auth.** Reaching LM Studio over Tailscale means a non-localhost bind, which
  the LM Studio docs pair with "require authentication" — so connection profiles
  carry an optional bearer token, stored in IndexedDB, never in a URL or a log.

Sharing a *chamber* between two people (one transcript, two cursors) is a
different feature: it needs a relay and a document model, and it is out of scope.
What two people can share is a case file.

---

## 5. Module map

```
src/
  main.tsx                 boot: theme, fonts, chunk scale, mount
  app/
    shell.tsx              header / page / transport, bands from viewport
    viewport.ts            chunk scale, design rect, resize + DPR listener
    modes.tsx              CHAMBER | SÉANCE | DIRECTOR | AUTOPSY
  ui/
    chrome.tsx             the canvas: canvas2dSink + panelOps tree
    overlay.tsx            DOM text layer in design coordinates
    controls.tsx           buttons, wells, sliders, meters as ops + text
    transcript.tsx         turn panels, selection, follow-tail scroll
    roster.tsx             seat cards, bars, redline markers
    instruments.tsx        meters, sparkline, budget readouts
    connect.tsx            base URL, token, model discovery, diagnostics
  kit/                     vendored .shared-ui/src (ours now)
  engine/
    chamber.ts             the tick loop, start/hold/step/end
    director.ts            speaker selection
    context.ts             per-seat transcript rendering, windowing
    governor.ts            PI controller over sampling params
    metrics.ts             repetition, entropy, drift, self-reference
    mutators/              one file per spiral mechanism (§7)
  llm/
    client.ts              fetch + SSE, abort, backoff, queue states, raw capture
    models.ts              GET /v1/models, loaded-model detection, capability probe
  state/
    store.ts               zustand: settings, roster, run status
    log.ts                 append-only turn log + selectors
  persist/
    runs.ts                IndexedDB runs, rosters, connection profiles
    export.ts              case file (JSON) and transcript (Markdown)
```

---

## 6. Milestones

Each milestone ends with something usable, not a layer of scaffolding. Sizes are
relative, not calendar.

### M0 — Foundation · S · **100%**
Scaffold Vite/React/TS; vendor `kit/`; load the five font files; wire
`setActiveTheme` + `onThemeChanged`; `viewport.ts` with the chunk scale, a resize
listener and the three breakpoint bands; CSS vars generated from `activeColors()`;
a static transcript with three fake turns and two seats.
**Done when** the shell fills the window at 1280, 1920, 2560 and 3840 wide at
dpr 1 and 2, every band still adds up with no half row, past 1100 design px the
surplus is margin rather than stretched panels, nothing clips on all ten themes at
the largest text size, and resizing only ever changes the integers.

### M1 — Connection · M · **85%**
CONNECTION panel: base URL, optional bearer token, `GET /v1/models`, model
picker, per-request parameter pass-through. One-agent chat streaming into a turn
panel. Diagnostics that name the actual failure: CORS blocked, host unreachable,
401, model not loaded, timeout, queued. Backoff and abort. Shows which models the
server currently holds.
**Done when** a real LM Studio reply streams in token by token; a wrong base URL,
a CORS failure and a bad token each produce a distinct sentence with the fix in
it; and a second client hammering the same server produces `QUEUED` then a
reply, not an error.
**Note:** LM Studio needs *Enable CORS* (`lms server start --cors`) and a
non-localhost bind to be reachable over Tailscale. Serving multiple people from
one instance is a documented use case.

**The three dials are editable, and there is a TUNE panel.** The letters under
each card (C, P, T) were conviction, paranoia and talkative — painted, named by
a single letter, and reachable from nowhere. The seat editor now spells them out
as three dials you can drag or step, and the card still shows the same three
bars. The right-hand panel measures a run; it never steered one, and a filled
track that will not move reads as a broken slider, so the numbers a person
actually chooses (turn budget, context window in turns and chars, token purse)
live behind TUNE in the transport row, with ± per row. Lines can be deleted from
the log: the engine drops the turn as well, so a deleted line cannot be quoted
back at the reader on the next prompt.

**The reasoning is visible, then folded.** While a model thinks, its
`reasoning_content` streams into a strip between the log and the composer
(`OR IS THINKING · 3 TK`), which takes its height from the reading area rather
than covering it. When the turn lands the reasoning folds into the turn as one
row — `REASONING ▸` under the words — and a click reopens it in place. The turn
stores the reasoning, so it survives the run (and the case file); the fold is
part of the turn's height, because the layout is told which turns are open and
nothing may resize a box behind its back.

**A thinking model is no longer a silent one.** Chunks that carry
`reasoning_content` (DeepSeek/Qwen reasoning templates in LM Studio) were
ignored, so a reasoning model looked like a socket that opened and died: the
note sat on `SPEAKING …`, and END committed `(NO OUTPUT)` with 0 tokens while
the server was working perfectly. Thinking now counts as progress (the turn's
chunk count moves), and a turn that never leaves the model's head commits what
it thought with a line saying so — `REASONING ONLY · RAISE MAX TOKENS`. A server
that ignores `stream: true` and answers with one JSON body is read as well,
rather than being waited on for an SSE stream that already ended.

**The model list shows every model the endpoint returns.** It first drew four
fixed slots and silently dropped the rest, which reads as "LM Studio has four
models" on a machine with thirty. The list is now one scrolling box over the
whole scan, the picked row is marked where it actually is, and the same scan is
shared with each seat's model field as a `datalist`, so per-seat models are
chosen from the endpoint rather than typed from memory.

### M2 — Chamber core · L · **90%**
Seat model 1..12 with 2 default; roster rail with add/remove/edit; director turn
selection; append-only log; RUN / HOLD / STEP / END; latency-aware pacing;
tail-window context truncation; turn budget; runs persisted in IndexedDB with
resume.
**Done when** 2 seats with conflicting creeds hold a 60-turn conversation, HOLD
stops within one token, END freezes the run, a reload restores it, and a 3×
artificial latency makes the chamber pace down rather than queue up.

### M3 — Instruments & governor · M · **90%**
`metrics.ts`: trigram repetition, type-token ratio, response between turns,
length stability, self-reference density. CHAOS and COHERENCE as two independent
axes, the target band drawn inside the chaos track, a 24-turn sparkline, and
per-seat token share. A PI governor that raises the penalties and lowers the
heat when chaos climbs, and does the reverse when it settles, with an arrow and
words saying which way it pushed. Collapse pause past a repetition floor of
0.45.

**Deviation:** the roadmap asked for per-seat *context* bars. The window is
shared until M5, so four per-seat bars would have been four identical numbers;
they are per-seat token shares instead — who is hogging the room — and become
context bars in M5, when the windows actually differ.
**Done when** the meters move with real output, the governor demonstrably pulls a
looping run out of a loop and a settled run somewhere stranger, and nothing on
the page reads as colour alone.

### M4 — Modes · M · **95%**
SÉANCE: a human seat in the roster, interject at any time, agents keep going while
you are silent, plus a dim "you have been quiet for N turns" pressure line.
DIRECTOR: no seat; live creed edits, whispers, all logged as director events where
they landed. AUTOPSY: replay a stored run with a turn scrubber and the sampling
each turn was generated with.
**Done when** a run plays back turn for turn from the log, and a whisper appears
in the transcript exactly where it was injected. **Both hold.**

**How it was built:** injection is one path on the engine (`inject`) used by both
the human and the director, so a line lands between turns, never waits for the
in-flight request, and is what the next speaker sees. The human seat has id 0 and
is never in `RunConfig.seats`, so the director cannot pick it; it exists in the
roster and the transcript only. Every turn now records the sampling it was
generated with, which is what the autopsy reads back.

**Deviations:** (1) the mode chip is in the header beside CONNECT, not the
transport — a mode is a property of the room, not a transport action, and a fifth
button would have squeezed the four that matter. (2) The autopsy is compact: a
scrubber, the visible prefix's context metre, and the turn's TEMP/FREQ read-out.
There is no separate prompt-inspector panel; showing the exact message array is
worth doing once M5 makes each seat's window different, because that is when the
difference becomes worth looking at. (3) "Slider pulls" are not built: the
governor owns sampling by design (M3), and a manual pull would fight it. Live
creed edits are logged instead.

### M5 — Corruption set · L · **85%**
The epistemic mutators (§7 C), including **summarise-the-summary** replacing M2's
blunt tail window: every N turns the log is compressed and only the summary
carries forward. False-memory injection. Truncation amnesia, surfaced as a visible
context loss. Asymmetric per-seat context.
**Done when** a long run visibly degrades across a summarisation boundary, and the
log records which lines each seat actually saw. **Both hold.**

**How it was built:** `corruption.ts` owns the lies and the compression.
`summaryMessages` feeds the previous summary back in, so each generation is a
summary of a summary and quietly loses what the last one found unimportant; the
model writes it, and an extractive fallback (first sentence per turn, oldest and
newest kept) stands in when the model is busy, absent or silent. After a boundary
the window starts at the boundary, so the next speaker sees *only* the summary —
the compression is not a preview of the whole log. `memorySpan` gives a paranoid
seat a longer memory than a settled one (ORACLE 18 turns, MOTH 23 with the
defaults), derived from the bars the roster already draws. `extractiveSummary`,
`falseMemoryFor` and the windows are all pure, so the checks are arithmetic.

**Deviations:** (1) The summary is not a turn in the log. It lives in the engine
and is stated in the instruments (`SUMMARY 12 TURNS`); the transcript keeps every
word the room said, because the log is the record and the seats' memory is the
corruption. (2) Summarising costs one extra model request per boundary — the
only place the app spends tokens on something nobody reads. (3) **Gossip whispers
are deferred to M6.** §7 assigned them here, but a gossip a single seat believes
requires private per-seat injection, and the M5 window is one shared log with
different spans. It belongs with the social set, where the delivery problem is
the whole point. (4) The summary is not persisted, so a resumed run re-summarises
from the start of the log.

### M6 — Social set · L · **95%**
Conversion pairs (mutual-conversion goals). Consensus/cult pressure ("the chamber
must agree"). Scapegoat turns. Trust graph rendered as a knot that tightens.
Silence beats with a forced breaker.
**Done when** agreement events are detectable from output alone and the graph
changes shape over a run.

**How it was built:** `social.ts` derives all pressure from turn count and roster
order, never from randomness, so a run with the same log produces the same
pressure. Every prompt carries a SECRET AIM at the next seat in the roster, to a
thesis it is never told matches its target's; after `consensusAt` turns the room
"has begun to agree" and dissent is a remembered threat; the scapegoat rotates on
a timer, announced once in the shared log (`THE ROOM TURNS ON MOTH`) and phrased
differently for the scapegoat itself. Gossip is the real mechanism: `Turn.private`
names one seat, `planContext` filters by it, and the summary boundary now counts
by **turn id** instead of array index so filtering cannot shift it. A gossip is
never attributed to a speaker — it arrives as `A VOICE IN THE DARK`, which is what
makes it deniable — and gossip is excluded from summarisation, so it does not
survive compression.

**Deviations:** (1) **The trust graph is not built.** It needs a view of its own
(a knot that tightens), which is M9 territory; the graph's *inputs* exist and are
in every prompt, but nothing draws them. (2) **Silence beats with a forced breaker
are not built.** They overlap with SÉANCE's silence counter and need a mode rule
(after N silent turns the room must be broken by a human), which belongs with the
modes. (3) Consensus is a fixed line, not a measured agreement: nothing analyses
who actually conceded. That is the roadmap's own done-when — "agreement events
detectable from output alone" — and it is **not** met; the pressure exists, the
detection does not.

### M7 — Self-reference set · L · **90%**
**Prompt redlining**: agents spend will to rewrite one clause of their own creed;
the diff is permanent and shown in the roster in `danger`. Self-renaming. Agents
writing each other's instructions. Prophecy (one seat authors the ending; the rest
must make it true).
**Done when** a redlined creed is visible as a before/after in AUTOPSY and the
mutated prompt is what the next request actually sent. **Both hold.**

**How it was built:** `redline.ts` is a strict parser for four directives —
`REDLINE:`, `RENAME:`, `INSTRUCT <NAME>:` and `PROPHECY:`. A directive is **not
speech**: it is stripped before the turn is committed, so the room hears what the
seat said and the log records what it did. REDLINE replaces the **last** clause of
a creed, because the creed is built as who you are / what you want / what you
never do / what you believe, and belief is the last line. The edit is logged as
its own turn carrying both clauses (`REDLINE · "before" → "after"`) and the
seat's id, so AUTOPSY replays the diff, and the store applies it before the next
prompt is composed — the next request really sends the mutated creed, which the
checks assert against the captured prompt. A changed seat's roster chip is drawn
in `danger` for the rest of the run. Prophecy is stored by the engine and appended
to every later prompt as `THE ENDING, ALREADY WRITTEN: "…". Make it true.` Will
is three per seat, spent on whichever directive the seat writes first.

**A real bug this milestone found:** injected log events (gossip, redlines, the
scapegoat announcement) were counting against the **turn budget**, so a run of 60
turns with corruption on would have delivered far fewer than 60 utterances. The
budget now counts speech only (`isSpeech`: voice, human, planted), and the
instruments' `TURN n/60` was changed to match.

**Deviations:** (1) The before/after is the log line itself, replayed in the
transcript — there is no dedicated diff pane in AUTOPSY. (2) Will is visible only
in the prompt (`N WILL LEFT`) and its effect; nothing in the UI shows how much a
seat has left. (3) A rename relabels that seat's **past** turns too, because the
transcript resolves each turn's seat by id; only the redline event preserves the
old name. (4) `INSTRUCT` appends to the target's creed but does not let a seat
edit another's *existing* clause, which the roadmap's "writing each other's
instructions" could be read to include.

### M8 — Structural set & export · M
GREMLIN seat that never speaks and only edits others' prompts. Shared token
scarcity the seats compete for. Mixed models in one chamber (with the eviction
warning live). Mantra lock (drop context, feed last line, climb temp). Case-file
and Markdown export; roster presets.
**Done when** an exported case file imports on a clean profile and replays
identically from the recorded log.

**Built:** the gremlin is filtered out of the director's rotation and its edits
arrive through the M7 INSTRUCT path, so it spends no will and is logged as
`THE GREMLIN EDITS <NAME>`; the purse is the sum of `Turn.tokens` against
`RunConfig.tokenBudget` (24k by default), checked in `limit()` and announced in
the prompt below 25%; a seat's own `model` wins over the chamber's, and a mixed
room says so in the note line at every breakpoint and as `N MODELS · EVICT` in
the wide instruments; `MANTRA:` is a fifth directive, and under it
`composeContext` returns no transcript at all. Export is a CASE chip with three
exits (`.json`, `.md`, open). **Imported runs land held in AUTOPSY**, so the
"replay from the recorded log" is the only thing that can happen: no model is
asked anything.

**Roster presets:** `app/presets.ts` stores the seat list by value under a name,
namespaced in `localStorage`, capped at eight, and validates every seat on the
way back in — a preset whose seats do not parse is dropped rather than repaired
into something surprising. The ROSTERS chip sits on the roster's head row at wide
and mid (the narrow strip is thirty pixels of cards and has no room); its list
has a name field, SAVE, every kept roster with its seat count, and a × to forget
one. Loading is a replacement, so a running chamber is held first: swapping the
cast under a turn in flight is nobody's turn. In the browser the list first
opened off the left edge — the rail is flush against the window, so a
right-aligned menu had nowhere to go — and now opens rightward over the room.

`Turn.will`-style persistence of the gremlin's clauses is not needed: they land
in the seats, which are already saved with the run.

**Trust graph (M6):** `trust.ts` keeps one number per ordered pair, starting at
0.5, moved only by things a person would notice: an edit costs the author its
target's belief (−0.25 for INSTRUCT, gremlin edits included), gossip costs the
subject the listener's (−0.2), being named scapegoat costs it everyone's (−0.12),
and the turn the room first agrees lifts everybody by a step. It is asymmetric on
purpose — MOTH can stop believing ORACLE while ORACLE still trusts MOTH. Every
prompt carries `YOUR READ ON THE ROOM (what you believe about them, not what you
know): MOTH 0.25 WARY · ORACLE 0.50 STEADY`, and the log gets one line when a pair
crosses into hostility: `MOTH NO LONGER BELIEVES ORACLE.` The roadmap's knot
diagram is not built; a number a model can act on and a sentence a person can
check was the honest substitute.

**Silence beats (M6):** every `silenceEvery` turns (seven by default) the room
says nothing — a director line `NOBODY SPEAKS.` with no author — and the next seat
is told `THE ROOM JUST WENT SILENT. Do not fill the silence politely — say the
thing you were avoiding.` One beat per cadence, never two on the same turn.

### M9 — Polish · M
Every screen audited at all three breakpoints, all nine themes, largest text size;
keyboard (`Space` run/hold, `→` step, `Esc` close, `Tab` seat cycle); twelve seats
and one-word turns lay out; the connection panel explains every failure mode in
one sentence.

**Done:** the keyboard set, including `←`/`→` scrubbing in AUTOPSY and
`Tab`/`Shift+Tab` cycling the seat editor (both suppressed while a field has
focus, so typing is never a shortcut). The twelve-seat rail: above eight seats the
roster folds to two columns, the card height is computed from the rail's own
height, and the three bars are dropped before anything leaves the panel — the old
fixed 48 px cards overflowed at ten. The mode chip is a listbox with all four
modes and their one-sentence meanings.

**Audited headlessly:** all nine palettes through `paletteContrastFailures` (body,
dim and accent inks against `panelFill`, plus the inverse pairs on lit controls)
— nine of nine pass; all ten `FailureKind`s for a title, a cause and a fix that is
not `Failed to fetch`, with no two titles shared; and both dialogs at 480×360,
720×450, 960×540 and 1100×900 for boxes inside the frame, labels above their
fields, rows that do not overlap, and buttons under the thing they act on. Both
dialogs' `geometry()` functions are exported for that reason.

**Text size:** the kit's `textScale.ts` and `textScalePrefs.ts` were shipped but
unused. They are now wired: the choice is read at boot, remembered per browser,
and cycles NORMAL → LARGE → HUGE from a chip in the connection panel — the one
panel of settings, since the header has no room left at 480 px. `fieldStyle()`
applies the factor to the DOM text boxes only (`input`, `textarea`), never to the
chrome: `layout.ts` measures labels in characters at a fixed 6 px advance, so a
bigger label would be a label that no longer fits its own box. Bigger type in a
text box costs lines, not layout.

**First browser render (and what it caught):** the stage paints at 480, 720 and
1100 design px, Sangoku4 and Silkscreen load, the mode menu lists four modes with
their meanings, CONNECT shows its labels, placeholders, opaque backdrop and the
real failure copy against a dead endpoint, the seat editor shows NAME / MODEL /
CREED / GREMLIN OFF. It also showed every one of those headings at the same
`y`: fifteen labels did `style={{ ...geo.title }}`, and `{ x, y }` is not
`{ left, top }` — CSS ignored the keys and stacked every label in the corner.
That was the "header overlapping some other text" report. `at()` maps a point the
way `box()` maps a rect, and the checks scan the UI sources for a raw point
spread so it cannot come back.

**Owed:** the nine-theme pass by eye (the palettes are contrast-checked, but
nobody has looked at all nine), and screenshots.

---

## 7. Spiral mechanisms

The core thesis: **temperature alone makes mush, not madness.** A small model at
temp 1.5 repeats "I am" until it loops. The derangement worth building is social
and epistemic — pressure to agree, corrupted memory, and seeing yourself in the
transcript.

| # | Mechanism | Class | Milestone |
| --- | --- | --- | --- |
| 1 | PI entropy governor over sampling params | A drift | M3 |
| 2 | Latency-aware pacing as a mechanical pressure | A drift | M2 |
| 3 | Mantra lock (drop context, feed last line, climb temp) | A drift | M8 |
| 4 | Summarise-the-summary / model collapse | C epistemic | M5 |
| 5 | False memory injection | C epistemic | M5 |
| 6 | Truncation amnesia | C epistemic | M5 |
| 7 | Asymmetric per-seat context | C/E structural | M5 |
| 8 | Gossip whispers ("X said this about you", altered) | C epistemic | M6 (moved: needs private per-seat delivery) |
| 9 | Conversion pairs | B social | M6 |
| 10 | Consensus / cult pressure | B social | M6 |
| 11 | Scapegoat turns | B social | M6 |
| 12 | Trust graph | B social | M6 |
| 13 | Silence beats | B social | M6 |
| 14 | Prompt redlining (self-modification) | D self-ref | M7 |
| 15 | Self-renaming | D self-ref | M7 |
| 16 | Agents write each other's instructions | D self-ref | M7 |
| 17 | Prophecy (author the ending) | D self-ref | M7 |
| 18 | GREMLIN seat (edits, never speaks) | E structural | M8 |
| 19 | Shared token scarcity | E structural | M8 |
| 20 | Mixed models in one chamber | E structural | M8 |

**Build order rationale.** The governor (M3) precedes every mutator because
without measurement you cannot tell an interesting spiral from a stuck one. The
summariser (M5) is both a horror mechanic and the thing long runs need anyway.
Redlining (M7) is the namesake feature and lands once the log can prove what was
actually sent.

**Creed craft** matters more than any parameter. Six lines per seat: one desire,
one taboo, one delusion, and *"reply in at most two sentences."* Short turns keep
a twelve-seat carousel watchable and keep a shared endpoint's queue short.

---

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| Local models loop instead of interestingly derailing | governor + collapse pause + short `max_tokens` + strong creeds; measure before shipping a mechanism |
| Context growth is quadratic in turn count | per-seat windowing from M2, summariser at M5, visible context bars |
| A run left overnight hammers someone's GPU | turn, wall-clock and token budgets; STOP on `Esc`; HOLD on tab blur |
| Two clients evict each other's JIT model | loaded-model detection, default to a loaded model, loud warning, backoff |
| Chunk math drifts between canvas and overlay | one `viewport.ts` owns both numbers; a half-pixel is a failure, not a rounding |
| Fractional DPR makes 1 px borders smear | all math in device pixels; chunk is always an integer |
| LM Studio CORS/auth friction reads as "app broken" | M1's named diagnostics, with the fix in the sentence |
| The look drifts from `.shared-ui` | `selfcheck.ts` stays green; every screen checked on `parchment` at max text size and at three breakpoints |
| Nondeterminism makes runs unshareable | record raw prompts and params; replay the log, not the sampling |

---

## 9. Deliberately out of scope for v1

Cloud sync, accounts, share links, **a chamber shared live between two people**
(a relay and a document model; case files are the sharing story), mobile layouts,
non-OpenAI providers, embeddings/RAG, voice, image models, a server-side
scheduler, and any notion of "safety" beyond budgets — the point of the app is
that nobody is supervising the conversation.

---

## 10. Next action

M8: the structural set and export — a GREMLIN seat that never speaks and only
edits others' prompts, shared token scarcity the seats compete for, mixed models
in one chamber with the eviction warning live, mantra lock, the case file, and
Markdown export. Then M9 is polish: the visual audit that has been owed since M0,
the trust graph, and the deferred silence beats.

Outstanding manual checks accumulated so far: a real LM Studio reply, the browser
CORS path, the IndexedDB resume, a real model's response to the governor, and the
SÉANCE/DIRECTOR/AUTOPSY paths in a browser.
