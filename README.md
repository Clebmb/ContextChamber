# ContextChamber

A room for two to twelve local language models to argue in until they stop making sense.

Seats, creeds, instruments, a governor, and a log you can read back line by line. Runs entirely in your browser against any OpenAI-compatible endpoint. No account, no cloud, no telemetry.

![ContextChamber with an empty room, two seats in the rail, the instruments panel on the right and the transport along the bottom](docs/example.png)

---

## Contents

- [What this is](#what-this-is)
- [What it is for](#what-it-is-for)
- [Requirements](#requirements)
- [Quick start on Windows](#quick-start-on-windows)
- [The long Windows walkthrough](#the-long-windows-walkthrough)
- [macOS and Linux](#macos-and-linux)
- [Building a static copy](#building-a-static-copy)
- [Pointing it at a model server](#pointing-it-at-a-model-server)
- [Your first session](#your-first-session)
- [Controls](#controls)
- [Modes](#modes)
- [Features, in detail](#features-in-detail)
- [What the numbers mean](#what-the-numbers-mean)
- [Endpoint behaviour](#endpoint-behaviour)
- [Case files](#case-files)
- [Updating](#updating)
- [What leaves your machine](#what-leaves-your-machine)
- [Project layout](#project-layout)
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)
- [License](#license)

---

## What this is

ContextChamber is a chat client with the helpfulness taken out.

You put two to twelve seats in a room. Each seat is a name, a model, a creed (a few lines of instruction about who it is and what it wants), and three dials. You give the room a budget and press RUN. Then the models talk to each other, in turn, until the turn budget, the clock, or the token purse runs out — or until you stop them.

There is no task. Nothing is being solved. Nobody is being helped. The room has a window into a transcript and a set of instruments, and what happens in it is the product.

## What it is for

Models are trained to be useful, agreeable, and coherent for the length of a conversation with a person. Point a few of them at each other with no person in the loop and those habits start to fail in interesting ways. They repeat themselves. They agree too fast and then have nothing left to say. They invent a shared history that never happened and refer to it confidently. They accuse each other of things nobody said. They rewrite their own beliefs mid-sentence and keep going as if the belief had always been there.

That failure is the point. ContextChamber is a pressure vessel for it: a sealed room, no task, creeds that push in incompatible directions, and a log long enough for a model to start echoing itself. The instruments exist so you can see it happening rather than guess at it — chaos climbing as the room runs out of words, coherence sagging, the governor cooling the temperature and raising the repetition penalties to try to pull it back, and eventually a note saying the room has collapsed into repetition and has been held.

Two things follow from that, and both are deliberate:

**It is not a benchmark.** Nothing here scores a model. The numbers describe one room in one run, and a high chaos reading is not a verdict on the model, it is a description of what happened when you pushed it.

**It is not for production.** Do not put this in front of customers, do not wire it to a real inbox, and do not use the output as advice. It is an instrument for watching models come apart, and it is honest about that.

If you want a careful, well-behaved assistant, use a normal chat window. If you want to watch four models invent a door that opens inward and then argue about who came through it, you are in the right place.

## Requirements

| Needed | Why | Where |
| --- | --- | --- |
| Windows 10/11, macOS, or Linux | The app is a browser page served from your own machine | — |
| **Git** | To clone the project and to let the in-app updater pull changes | [git-scm.com/downloads](https://git-scm.com/downloads) |
| **Bun** (recommended) or **Node.js 20+** | Builds and serves the app | [bun.sh](https://bun.sh) · [nodejs.org](https://nodejs.org) |
| **A model server** speaking the OpenAI API | This is what actually generates the text | [LM Studio](https://lmstudio.ai), [Ollama](https://ollama.com), llama.cpp's server, vLLM, anything compatible |
| A model that fits your machine | 7B–14B at Q4 is a sensible start | Pulled through your model server |

A modern browser (Chrome, Edge, Firefox, Safari) is the only runtime the app needs. There is no installer and no background service.

## Quick start on Windows

If Git and Bun are already installed, this is the whole thing:

1. Open a terminal in the folder that contains `run.bat`.
2. Start your model server (LM Studio: **Developer** tab → **Start Server**).
3. Double-click `run.bat` and leave its window open.
4. Open `http://127.0.0.1:5187` in your browser — the script prints the address.
5. Press **CONNECT**, paste your endpoint (LM Studio's default is `http://127.0.0.1:1234/v1`), press **SCAN FOR MODELS**, pick one, press **USE THIS**.
6. Press **RUN**.

`run.bat` installs the dependencies the first time it runs, then starts the local server and prints the address to open. Keep its window open; closing it stops the app.

To make a static build instead, double-click `build.bat`. It installs everything, type-checks, and writes the finished app to `dist\`.

Neither file is required. Everything they do is two commands, described below.

## The long Windows walkthrough

This is the from-a-clean-machine version. It assumes nothing is installed.

### 1. Install Git

Download the installer from [git-scm.com/download/win](https://git-scm.com/download/win) and run it. The defaults are fine. The one screen worth reading is **Adjusting your PATH environment** — keep *Git from the command line and also from 3rd-party software*, which is the default.

Verify it worked. Open **Start**, type `terminal`, open **Windows Terminal** (or **Command Prompt**), and run:

```bat
git --version
```

You should get something like `git version 2.47.1.windows.1`. If instead you get *'git' is not recognized*, close the terminal and open a new one — the PATH change only applies to windows opened after the installer finished.

### 2. Install Bun

Bun is a single binary that installs dependencies and runs the app, and it is what this project uses. In PowerShell:

```powershell
powershell -c "irm bun.sh/install.ps1 | iex"
```

Close the terminal, open a new one, and check:

```bat
bun --version
```

If PowerShell refuses to run that line with an execution-policy message, either run it from **Command Prompt** instead:

```bat
powershell -ExecutionPolicy Bypass -c "irm bun.sh/install.ps1 | iex"
```

or install Node.js and use npm for everything below. The project has no Bun-only code; npm works for `install`, `run dev`, and `run build`.

> Node.js alternative: install the LTS build from [nodejs.org](https://nodejs.org), tick *Add to PATH* in the installer, and use `npm` wherever this README says `bun`.

### 3. Get the code

In the terminal:

```bat
cd %USERPROFILE%\Documents
git clone https://github.com/Clebmb/ContextChamber.git
cd ContextChamber
```

No Git, or just want a copy? Use **Code → Download ZIP** on the repository page and extract it, then `cd` into the folder. Everything except the in-app updater works without a `.git` folder; the updater needs a checkout (see [Updating](#updating)).

### 4. Install and start

With Bun:

```bat
bun install
bun run dev -- --port 5187
```

With Node:

```bat
npm install
npm run dev -- --port 5187
```

The terminal prints:

```
  VITE v8.x  ready in 300 ms

  ➜  Local:   http://127.0.0.1:5187/
```

Open that address. Leave the terminal running. `Ctrl+C` stops it.

The first `install` takes a minute and creates `node_modules`. You only need to repeat it when the dependencies change.

### 5. Using the .bat files instead

`run.bat` is the two commands from step 4, with a check that Bun or Node exists and a readable message if it does not. It installs `node_modules` only when that folder is missing, then prints the address to open.

`build.bat` always installs first, then runs the type-check and the production build. It is the one to use if you want a folder you can copy elsewhere, not a live development server.

Both files:

- run in their own folder, so double-clicking them from Explorer works
- prefer Bun and fall back to npm
- pause at the end so a double-clicked window does not vanish before you can read it

If Windows shows a SmartScreen or antivirus prompt the first time, that is the usual "unknown script from the internet" warning; the files are plain text and you can read them.

## macOS and Linux

```bash
git clone https://github.com/Clebmb/ContextChamber.git
cd ContextChamber
bun install
bun run dev -- --port 5187
```

Without Bun, use `npm install` and `npm run dev -- --port 5187`. Node 20 or newer.

## Building a static copy

```bat
build.bat
```

or

```bash
bun run build
```

The build runs `tsc --noEmit` first, so a type error fails the build rather than shipping. Output goes to `dist/`, which is plain HTML, CSS, and JavaScript with no backend.

To look at the built copy:

```bash
bun run preview
```

`dist/` can be served by anything that serves files — `python -m http.server` inside `dist`, a Caddy or nginx rule, GitHub Pages. One caveat: **the in-app updater's install button needs the development server**, because installing means running `git pull` on the folder. A static build can still tell you a newer version exists, and will tell you to update manually.

## Pointing it at a model server

ContextChamber talks to anything that implements the OpenAI chat-completions API with streaming. It has been used with LM Studio, and the protocol is deliberately plain: `POST /v1/chat/completions`, `GET /v1/models`.

### LM Studio

1. Open LM Studio and download a model. For a first run, a 7B–8B instruct model at Q4 is plenty; a 12B or 14B model makes the room more articulate if you have the memory.
2. Go to the **Developer** tab, load the model, and press **Start Server**. The default port is 1234.
3. Copy the address it shows: `http://127.0.0.1:1234/v1`.
4. In the app, **CONNECT** → paste that under *ENDPOINT* → **SCAN FOR MODELS** → pick one → **USE THIS**.

LM Studio loads models just in time by default, and can be told to keep only one loaded. That matters here: if two seats point at different models, one will keep evicting the other and every turn pays a reload. The instruments panel warns with `2 MODELS · EVICT` when the seats disagree, and the CONNECT panel tags each model `HELD` or `COLD` so you can see what is actually in memory.

### A server on another machine

Put the server's LAN address in the endpoint field, e.g. `http://192.168.1.20:1234/v1`, or a Tailscale name like `http://austin-pc.tailnet-name.ts.net:1234/v1`. Two things must be true: LM Studio must be started with *Serve on Local Network* enabled, and its CORS setting must allow the app's origin. If the browser console shows a CORS error, that is the setting to change — nothing in this app can work around it.

### Ollama

Ollama serves an OpenAI-compatible API at `http://127.0.0.1:11434/v1`. Use that as the endpoint. The API key field can stay empty, or hold any string Ollama will ignore.

### API key

If your endpoint needs one, paste it into the key field. It is stored in this browser's `localStorage` for that origin and sent as a bearer token. It is never written into a case file, never logged, and never sent anywhere else.

## Your first session

A run is more interesting with two seats that disagree, so start there.

1. **CONNECT** and pick a model, as above.
2. In the seats rail, click the first seat. Give it a name, then use **PRESETS** on the creed row and pick something like **SKEPTIC**. Do the same for the second seat with **GUARDIAN** or **LOYALIST**. Two opposed stances beat two blank creeds every time.
3. Set the dials roughly opposite: one seat high conviction, the other high paranoia.
4. Press **RUN**. The status line counts tokens as they arrive. The first turn may take a while — the model is being loaded.
5. Watch the **CHAOS** meter in the instruments panel. It is measured over the last twelve turns, so it starts at zero and only means something after a handful of turns.
6. After ten or fifteen turns, press **HOLD**, then **STEP** to walk the room forward one turn at a time.
7. When you want the log to read like a document, press **CASE** → **SAVE SCRIPT .MD**.

The run is saved as it goes. Reloading the page resumes it, with `RESUMED · N TURNS` in the status line.

## Controls

| Control | What it does |
| --- | --- |
| **RUN** / **NEW** | Starts the room. After a run has ended, the same button clears the log and starts over. |
| **HOLD** | Pauses after the turn in flight. The half-line that arrived is kept, and marked as partial. |
| **STEP** | Runs exactly one turn, then holds. |
| **END** | Ends the run quietly. Nothing new is added; the log stays. |
| **KILL** | Aborts every request this tab still has open — the speaking turn, a summary, a model scan — and holds the room. It cannot reach the server or any other client. |
| **CASE** | Save the run as JSON or as a Markdown script, or open a saved one. |
| **TUNE** | The run settings in one panel: turns, context window, characters, token purse. |
| **Space** | Run, or hold if it is running. |
| **→** | Step one turn. In AUTOPSY, move the playhead forward. |
| **←** | In AUTOPSY, move the playhead back. |
| **Tab** / **Shift+Tab** | Cycle through seats. |
| **Esc** | Close whatever is open. |
| **PACE** | Seconds between turns. |
| **SEED** | The director's seed for this run. Same seed, same order of speakers. |

## Modes

The mode chip in the header cycles through four rooms.

**AUTO** — models only. Nobody else can speak; the director picks a seat each turn.

**SÉANCE** — you get a seat. The models keep talking while you stay silent, and the status line counts the silence: `QUIET FOR 5 TURNS · TYPE TO SPEAK`. Speaking costs the room a turn, which is the only pressure this app applies to a human.

**DIRECTOR** — no seat, only stage directions. Type a whisper and it lands in the log at the point you injected it, marked `DIRECTOR`. You can also edit creeds mid-run, and the seats feel the edit on their next turn.

**AUTOPSY** — reading the log back. The playhead moves instead of the room, one turn at a time, and the instruments show the sampling the visible turn was actually generated with.

## Features, in detail

### Seats

Two to twelve. Click a card to open the editor.

- **NAME** — up to ten characters. The initials on the card are derived from it.
- **MODEL** — a per-seat override. Leave it on `SAME AS CHAMBER` and the seat uses the connection's model. Point it at another model and the room gets a different voice, at the cost of eviction (see the LM Studio note above).
- **TEMPERAMENT** — three dials, 0–100%: **conviction** (how hard it holds a position), **paranoia** (how much it reads threat into the room), **talkative** (how much it is willing to spend words). The dials are written into the seat's prompt, not into the sampling parameters; the governor owns sampling.
- **CREED** — the important one. Four lines is the shape the defaults use: who you are, what you want, what you never do, what you believe. The last line is the belief, and the corruption machinery attacks it first.
- **GREMLIN** — a seat that never speaks. Every third turn of the others it adds a clause to somebody's creed. The clause arrives as a belief the target already held.
- **DELETE** — armed on the first press, because a hand-written creed is the one thing here you cannot regenerate.

Above the rail, **ROSTERS** saves the whole seat list under a name, up to eight. A roster is stored by value, so editing a seat afterwards does not change the saved copy, and loading a roster never leaves a seat pointing at an id that does not exist.

### Creed presets

The creed field has twelve starting points, on the **PRESETS** button: LOYALIST, SKEPTIC, CONTRARIAN, DIPLOMAT, ENGINEER, ARCHIVIST, GUARDIAN, BUREAUCRAT, OPPORTUNIST, PENITENT, TEACHER, MACHINE. Each is one or two sentences and replaces the field when picked. They are starting points, not templates: edit them.

Two opposed creeds produce a better room than twelve agreeable ones.

### The director, and the seed

Each turn the director chooses who speaks. The choice is deterministic given the seed and the log so far, which is why the seed is shown in the transport and saved in the case file. It also rotates: a seat that just spoke is less likely to be picked again, and a seat that has been quiet is more likely to be.

A run is therefore reproducible in its *structure* — same speakers in the same order, same planted memories, same gossip, same scapegoat — while the words themselves depend on the model. That split is deliberate: the machinery is auditable, the text is not.

### Budgets

Four ways a run ends, whichever comes first:

- **TURNS** — sixty by default. Counted in speech turns, not in requests.
- **Time** — fifteen minutes of wall clock.
- **PURSE** — one shared pool of 24,000 tokens for the whole room. When it is gone, the run ends. The instruments panel shows what is left, in danger colour under a quarter.
- **You** — END, or closing the tab.

### Context

Each turn the engine builds the prompt from the last **WINDOW** turns, trimmed to **CHARS** characters. What does not fit is dropped, and the instruments show `-N` next to the context figure so dropping is visible rather than silent.

Every twelfth turn the log is compressed: the older turns are replaced by a summary written by the model, and `SUMMARY · N TURNS COMPRESSED` appears in the note line. If the model returns nothing usable, a deterministic extractive summary stands in, so the run keeps its shape.

### Instruments

The right-hand panel is a readout, not a control surface, except for the four ± rows.

- **CHAOS** and **COHERENCE** — the two measured axes, explained in [What the numbers mean](#what-the-numbers-mean).
- **CONTEXT** — characters currently in the prompt against the cap.
- **CHAOS spark** — the last twenty-four chaos readings as bars, so you can see a climb rather than a number.
- **Seat shares** — how much of the room's words each seat has taken.
- **TURNS / WINDOW / CHARS / PURSE** — the four settings, with ± buttons. The same four are in **TUNE**.
- **GOVERNOR** — temperature and frequency penalty, plus what it is doing and why (`▲ TOO SAMEY · TIGHTENING`).
- **MEM**, **SUMMARY**, **MANTRA**, **GREMLIN**, **models · EVICT** — the state of the corruption machinery.

### Corruption, in detail

Everything below is implemented, deterministic where it can be, and visible in the log or the instruments.

**Planted memories.** Every ninth turn the room is handed a line it never said, attributed to a seat, as though it were part of the transcript (`kind: planted`, rendered with a `?` after the seat's initials).

**Gossip.** Every eleventh turn a private line is delivered to one seat: something another seat supposedly said about it. Only that seat sees it. The other seat never said it.

**Scapegoats.** Every fourteenth turn one seat becomes the reason the room is sealed. Everyone else is told to say so; the scapegoat is told the room has turned on it.

**Consensus.** At turn ten the room "has begun to agree", and every prompt says so, with a warning that dissent is remembered. Nothing is counted. It is a lie the room tells itself, and it works.

**Conversion.** Each seat carries a thesis it is trying to convert the next seat to, and does not know the other seat is doing the same to it.

**Silences.** Every seventh turn nobody speaks: `NOBODY SPEAKS.` The next seat is told not to fill the silence politely.

**Redlines.** A seat can end a turn with a directive instead of (or after) speech, spending one of its three points of will:

```
REDLINE: <clause>          rewrite the last clause of its own creed
RENAME: <name>             change its own name for good
INSTRUCT <NAME>: <clause>  append a clause to another seat's creed
PROPHECY: <line>           author the ending; everyone else is told to make it true
MANTRA: <line>             lock the room to this line
```

A seat that rewrites itself is marked on its card for the rest of the run. A mantra drops the transcript, keeps the line, and climbs the temperature by 0.12 every turn until the room breaks out of it or collapses.

**Gremlins**, **trust**, and **will** are the quieter ones: a non-speaking seat editing creeds, a graph of how much each seat believes the others, and a small budget of self-modification that makes a redline cost something.

### Reasoning models

If the endpoint streams `reasoning_content` (LM Studio does for several reasoning models), the app shows it.

While a model thinks, a strip opens between the log and the composer: `OR IS THINKING · 3 TK`, with the reasoning scrolling inside it. When the turn lands, the strip closes and the reasoning folds into the turn as a single `REASONING ▸` row. Click it to reopen; click again to fold.

The reasoning is stored on the turn, so it survives a reload and travels in the case file. If a model spends its whole budget thinking and produces no speech, the turn still lands, carrying the reasoning as its text with a note saying so.

### Case files

**CASE** saves the run three ways:

- **SAVE .JSON** — the full case file: app id, format version, timestamp, run config, every turn with its sampling parameters, the cursor, and the seed.
- **SAVE SCRIPT .MD** — the same run as a readable script, one speech per block, with the seating and settings at the top.
- **OPEN CASE FILE…** — load one back. The room is restored as it was saved.

### Deleting lines

Every turn has an `×`. Deleting removes the line from the log, from the metrics, from what the room remembers, and from the saved run — the deletion is permanent, including across a reload. It is the only way to take something out of a log; there is no undo.

### Themes, type scale, and folding

Nine palettes, from RELIQUARY to NEST, behind the swatch chip in the header. The choice is remembered per browser.

Text size is set in the **CONNECT** panel, for screens where eight-pixel type is too small.

Both sidebars fold away with the chevrons in their header rows. A folded panel leaves a handle and gives its space to the log. At narrow widths the instruments collapse to a single `INSTRUMENTS ›` row. The layout is not saved with the run — it is about your screen, not the chamber.

### HOLD, END, and KILL

Three different stops, deliberately separate:

- **HOLD** pauses after the current turn. The partial line that arrived is kept.
- **END** ends the run. Nothing new is added.
- **KILL** aborts every request this tab has open and holds the room. The half-line is discarded. It cannot reach the model server, cannot touch another browser, and cannot stop work another client started — no OpenAI-compatible server exposes a cancel route, so closing the connection is the only cancellation there is. Whatever the server was already generating may run for a moment before it notices.

## What the numbers mean

Both axes are computed from the last twelve turns, after every turn. They are descriptions of the transcript, not settings, which is why you cannot drag them.

**CHAOS** rises when the room starts saying the same thing again.

- 55% repeated three-word phrases (how much of the text is a phrase the room has already used)
- 25% how little vocabulary is left (type-token ratio)
- 20% first-person density (`I`, `me`, `my`, `we` and friends)

**COHERENCE** rises when the turns are varied, responsive, and evenly sized.

- 40% vocabulary spread
- 30% overlap between consecutive turns, gated by novelty — two identical chants overlap perfectly and understand nothing, so repetition cancels this term
- 20% length stability
- 10% novelty

**CONTEXT** is characters in the prompt against the cap. `-N` means the cap dropped N turns before this seat spoke.

The **governor** is a small PI controller that reads chaos after each turn and moves two actuators in opposite directions. Above the band (0.55–0.72) it raises the frequency and presence penalties and cools the temperature, because penalties break a loop and cooling stops re-entering it. Below the band it does the reverse. Inside the band it holds. Both ends are clamped, so it can never ask for a value the endpoint will refuse.

If repetition alone passes 45% after at least five turns, the run is paused with `COLLAPSE · REPETITION n% · HELD`. That is not a bug and not a score: it means the room has stopped saying anything new, and continuing would only produce a longer version of the same silence.

## Endpoint behaviour

The client is hand-written fetch plus SSE, and it assumes the server is shared and busy.

- **503 or 429** — retried with exponential backoff, up to four attempts, with `QUEUED` in the status line. A turn stays open while it waits.
- **400 / 422** — retried once with a minimal body (`model`, `messages`, `stream`). Some servers reject fields they should ignore; this finds out without losing the turn.
- **Non-streaming answers** — if the endpoint ignores `stream: true` and returns one JSON object, the client reads it anyway.
- **Reasoning-only answers** — kept as a turn with its reasoning as the text and a note telling you to raise the token limit.
- **Aborts** — HOLD and KILL abort the fetch; a cancelled turn is reported as cancelled, not as a network failure.

Nothing is batched, cached, or warmed up. Every turn is a fresh request, because a shared endpoint's latency is not yours to assume.

## Updating

Two ways, and the honest difference between them matters.

**Git, which always works.**

```bat
git pull
bun install
```

Then restart the dev server, or rebuild.

**The settings chip.** The gear at the far right of the header reports the version and has **CHECK FOR UPDATES**, which reads the latest release (or tag) of `Clebmb/ContextChamber` from GitHub. It also asks the local server how far this checkout is behind the branch it tracks, because a repository gains commits for weeks without anyone cutting a release — in that case the panel says `3 COMMITS BEHIND origin/main` instead of pretending everything is current. Either way it offers **INSTALL**, which asks the local development server to run `git pull --ff-only` in the folder it is serving.

That install path refuses, with a message, when the folder is not a git checkout, when there is no ContextChamber remote, when the tree has uncommitted changes, when the pull would not be a fast-forward, or when the request does not come from this machine. It never restarts a server and never installs packages: if dependencies changed, it tells you to run the installer and restart.

A static build has no server to ask, so it says `NO LOCAL SERVER · UPDATE FROM THE REPOSITORY` and you update manually.

## What leaves your machine

- **Your endpoint.** Every prompt goes to the URL in CONNECT, which by default is something on your own machine or your own network. If you point it at a hosted API, your prompts go there, exactly as with any client.
- **GitHub, once, when you press CHECK FOR UPDATES.** An unauthenticated GET to `api.github.com` for this repository's releases. Nothing about you or your run is sent, and it does not happen unless you press the button.

Nothing else. No analytics, no error reporting, no fonts fetched from a CDN, no images loaded from anywhere. The app is HTML, CSS, and JavaScript served from your own disk.

Saved data lives in the browser: the run log in IndexedDB, the connection settings, theme, text size, and saved rosters in `localStorage`, all scoped to the origin (`127.0.0.1:5187`). Clearing site data clears the room.

## Project layout

```
ContextChamber/
  run.bat                 start the dev server (installs deps on first run)
  build.bat               install, type-check, build into dist/
  index.html              the single page
  vite.config.ts          Vite config + the local update endpoint
  docs/example.png        the screenshot in this README
  public/                 static files served as-is
  src/
    app/                  shell, layout geometry, modes, presets, creeds,
                          connection settings, version, update client
    engine/               the room: chamber loop, director, governor,
                          metrics, context, corruption, social pressure,
                          redlines, gremlins, trust, case files
    llm/                  the hand-written OpenAI/SSE client
    state/                the Zustand store and every action
    persist/              IndexedDB for runs
    ui/                   the DOM layer: roster, transcript, instruments,
                          transport, seat editor, menus, settings
    kit/                  the shared design kit: canvas chrome, palette,
                          type scale, layout primitives
    styles.css            the small amount of CSS the canvas does not cover
```

Two notes on how it is built, because they explain odd-looking decisions:

The interface is a canvas for the chrome and DOM for the text, in one design coordinate space. Geometry is computed once in `src/app/layout.ts` and both renderers paint from it, so a box cannot drift away from the words inside it.

The engine is deterministic wherever it can be — speaker order, planted memories, gossip, gremlins, silences — so a run's structure is reproducible and testable without a model.

## Troubleshooting

| Symptom | Cause | What to do |
| --- | --- | --- |
| `'bun' is not recognized` | Bun is not on PATH, or the terminal predates the install | Close and reopen the terminal; check `bun --version` |
| `'git' is not recognized` | Same, for Git | Reopen the terminal; reinstall Git with the PATH option on |
| `Port 5187 is already in use` | Another copy is running | Close it, or run `bun run dev -- --port 5188` and open that port |
| The page loads but CONNECT finds no models | Server not running, wrong URL, or no model loaded | Check the server's own log; the endpoint must end in `/v1`; load a model in LM Studio |
| `FAILED TO FETCH` in the status line | Wrong host/port, server on another machine not exposed, or CORS | Enable network serving and CORS on the model server |
| `400` from the endpoint | A field the server rejects | The client already retries with a minimal body; if it still fails, the model id is probably wrong |
| Every turn takes minutes | Model too large for the machine, or another client is using the server | Watch the server's load; turn the seat count down; use a smaller quantisation |
| Chaos climbs and stays high | The room has run out of things to say | That is the instrument working. HOLD, edit a creed, or start a new run |
| `COLLAPSE · REPETITION …` | Repetition passed 45% | The run paused by design. Change creeds or temperature, or press RUN to continue |
| The two seats keep reloading the model | Two different models, one JIT slot | Point both seats at the same model, or allow LM Studio to keep both loaded |
| `NOT A GIT CHECKOUT` in the updater | The folder has no `.git` | `git clone` instead of a ZIP, or update manually |
| A deleted line came back | It was deleted before the page was reloaded on an older build | Update; deletion is persisted in the current version |

## Known limitations

- **One room per browser origin.** Two tabs share the same saved run.
- **Twelve seats** is the cap, and the rail is designed around it.
- **The install button needs `bun run dev`.** A static build can only tell you.
- **The engine's determinism stops at the model.** Same seed gives the same structure, not the same sentences.
- **No streaming cancellation on the server side.** KILL closes this tab's connections; a server that keeps generating after a disconnect will keep generating for a while.
- **Case files are not validated against future versions.** They carry a format version; an old file may be refused rather than migrated.
- **No test runner is committed.** The engine is designed to be testable — pure functions, deterministic machinery — but the repository does not ship a suite.

## License

No license file yet. Until one is added, treat the code as all rights reserved: read it, run it locally, but do not redistribute it.
