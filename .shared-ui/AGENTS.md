# AGENTS

Instructions for an agent working on or with the UI in `.shared-ui/`.

This folder is a **framework-free snapshot of a shipped design system**. It came
out of Pentasonus, a browser DAW drawn on a 720 × 405 pixel canvas, which used
Phaser plus a bundled `phaser-ui-canvas` component framework. The design
language — measurements, palettes, panel idiom, type scale, preferences — does
not actually depend on Phaser, so it lives here as plain TypeScript with no
engine imports, ready to sit under **PlayCanvas** (or anything else that can
fill a rectangle).

Read this file before touching a colour, a size or a painter.

---

## 1. What is here, and what is not

| File | What it owns |
| --- | --- |
| `src/tokens.ts` | The canvas, the page band, the 4 px grid, spacing, densities, row heights, layer depths, minimum target, label fitting. Pure numbers. |
| `src/layout.ts` | A **worked example** of stacking page bands (a timeline shell and an editor shell) with the arithmetic in comments. Rename or delete it; keep the method. |
| `src/color.ts` | Packed `0xRRGGBB` maths: `intToCss`, `rgba`, `shade`, `mix`, `luminance`. |
| `src/palette.ts` | `PanelPalette` / `UiColors` types, the base hues, `DEFAULT_COLORS`, the token list. |
| `src/themes.ts` | Ten looks as data, plus the active-theme store (`setActiveTheme`, `activeColors`, `onThemeChanged`). |
| `src/contrast.ts` | WCAG ratios and grades, per-rank contrast floors, and `paletteContrastFailures()` — the whole-palette guard. |
| `src/typography.ts` | The three faces, the font files, and the seven text roles. |
| `src/scale.ts` | Design units → canvas pixels (`uiPx`, `setUiScale`). |
| `src/textScale.ts` | The DOM text-size setting as one of three words. |
| `src/themePrefs.ts` / `src/textScalePrefs.ts` | The two remembered preferences, with guarded `localStorage`. |
| `src/trackColor.ts` | Per-entity colours derived from the palette (the pattern for any identity colour). |
| `src/paint.ts` | The panel idiom as `PaintOp[]`: panel, well, divider, bar, knob; sinks for a 2D context; `toQuads` for a vertex-buffer renderer. |
| `fonts/` | Silkscreen, Alagard, Maze, Daydream, Chonkysmol. Licences differ — check each author's terms before redistributing. |
| `selfcheck.ts` | Runnable assertion of the invariants below. |

**Not here, deliberately:** the 80-odd view classes (`TimelineView`, `MixerView`,
`AppearanceMenu`, the `UiSurface` text/hit-zone bookkeeping, keyboard routing,
pointer gestures). They are app-specific and Phaser-bound. §9 says what to
rebuild and in what order.

**Provenance / drift.** This is a snapshot, not a fork to be maintained forever.
The canonical source in Pentasonus is `src/ui/kit/`, `src/ui/contrast.ts`,
`src/ui/textScale.ts`, `src/ui/trackColor.ts`, `vendor/phaser-ui-canvas/src/theme/`
and `vendor/phaser-ui-canvas/src/styles/`. If the design changes there, port the
change here by hand; do not expect an automatic sync.

---

## 2. The rules

These are the non-negotiable ones. A change that breaks one of them is a bug
even if it looks fine in a screenshot.

1. **Integers.** Every coordinate and size is a whole pixel. Snap with
   `snapGrid` / `Math.round` at the boundary. Half-pixel fills turn a 1 px border
   into a 2 px smear.
2. **A 4 px grid.** Every authored size and gap comes from
   `2 · 4 · 6 · 8 · 12 · 16 · 24`. There is no 5, 7, 9 or 11.
3. **One canvas, one band.** `CANVAS` is 720 × 405; pages draw in `PAGE`
   (39–341) and cover it. A page may not write `720`, `341` or `y: 39` in its own
   file — import the token. This was the original project's worst drift: pages
   with their own copy of the canvas.
4. **A clock may redraw `overlay` and nothing else.** Playheads, meters and hover
   marks live on their own layer. A timer that clears a layer holding data erases
   the data — the original bug that made clip blocks vanish 30 times a second.
5. **Colour is identity plus state, and always has a non-colour companion.** A
   muted row says `M`, selected has an outline, a missing asset says so, playing
   moves a meter. Never colour alone.
6. **Every colour comes from the active palette.** No literal `0x…` in a view.
   Derive per-entity colours from `trackColor`-style blends.
7. **A disabled control keeps its shape and says why.** A pressable-looking thing
   that does nothing is worse than no control.
8. **Truncate with `…`**, never clip a word mid-pixel or let it overflow a panel.
9. **Minimum target 14 px** (`MIN_TARGET`) for anything a pointer hits. A 3 px
   note bar is legitimate if its padded hit area is 14 px (`ROLL.note.hitPad`).
10. **`uiScale` scales elements, not geometry.** `uiPx` multiplies design units;
    x/y/width/height stay in canvas pixels, so growing the scale means re-laying
    out the page.

---

## 3. Measurements

```
canvas        720 × 405, integer pixels
header          0 .. 39
page area      39 .. 341   (302 px)
transport     341 .. 405
side margin     8 px
```

Row heights, by density (`ROW_HEIGHT`):

| Thing | compact | standard | comfortable |
| --- | --- | --- | --- |
| lane | 24 | **30** | 38 |
| row / list row | 18 | 22 | 26 |
| clip header | 9 | 10 | 12 |
| ruler | 20 | 24 | 28 |
| footer | 40 | 44 | 48 |

Layers (`DEPTHS`), in painting order: `back 960`, `curtain 962`, `frame 970`,
`data 972`, `grid 974`, `overlay 976`, `text 980`, `toast 990+`.

How to size a shell without guessing: claim the band, stack the bands and their
fixed gaps, let the one content area be what is left, then assert the total fits
with no half row and no scrollbar. `layout.ts` is that method worked twice:
301 of 302 px for a status/ruler/7-lanes/footer shell, 299 of 302 px for a
header/options/ruler/grid/lane/footer editor.

---

## 4. Colour and theme

Eleven roles. Reach for the role, not the hex.

| Token | Means | Rules |
| --- | --- | --- |
| `ink` | the page floor, and the outline hugging every panel | **Never a text surface.** In the light theme it *is* the text colour. |
| `panelFill` | the panel interior — the surface text is read on | Also the inverse ink: words drawn ON a lit fill use it. |
| `stone` / `stoneHi` | the panel border / its top sheen | Borders only. |
| `ward` | trim, selection, second accent | Text use is large-size only. |
| `ooze` | the accent: headings, live values, selection band | Large-size text and up. |
| `oozeDim` | dim accent fills and borders | Never a fill that words sit on. |
| `textPrimary` | body text | Floors at AA (4.5:1) on `panelFill`. |
| `textDim` | secondary text, disabled rows, units | Large-text floor (3:1). |
| `textGreen` | live data accent (may equal `ooze`) | Large-text floor. |
| `danger` | destructive actions | Rust, never a bright alarm red. Never the default focus. |
| `wordmark` | the title / wordmark | Header only. |

Contrast floors live in `TEXT_CONTRAST_FLOOR`; the guard is
`paletteContrastFailures(colors)` and it checks both directions (ink on panel,
panel on a lit fill). All ten shipped palettes pass — body text on the panel runs
13.5:1 on `reliquary` and 10.0:1 on `parchment`, all graded AAA.

**A theme is data, so it can arrive half-made.** To add one:

1. Copy a block in `THEMES` and give it a new `id` (kebab-case), `name` (short,
   caps) and a one-line `note`.
2. Fill **every** token in `UI_COLOR_TOKENS`. Missing one is a compile error at
   best, an invisible control at worst.
3. Run `selfcheck.ts`. If it complains, adjust the colour — do not lower a floor
   to make a palette pass.
4. Remember it is one of the ten; a picker that hard-codes nine names is a bug.

**The light theme is the test.** `parchment` is dark text on a bone panel. Any
new rule that assumes "white text on a dark panel" breaks there, which is why
`wellFill` decides a recess's colour from the surface's brightness and why
contrast is computed on the gap rather than the brighter colour.

**A theme change is a redraw, not a recolour.** Painted layers hold coloured
commands and text caches its colour, so subscribe with `onThemeChanged` and
rebuild the chrome. Keep the choice out of undo history: it is a preference, not
document data.

---

## 5. Painting

The look is a stack of opaque rectangles, so it is expressed as data:

```ts
import { panelOps, insetOps, dividerOps, applyOps, canvas2dSink, activeColors } from './.shared-ui/src';

const ops = panelOps({ x: 8, y: 39, width: 200, height: 100 }, activeColors());
applyOps(ops, canvas2dSink(ctx));           // DOM 2D context
```

`panelOps(rect, colors, alpha)` returns fourteen ops, in this order: ink outline
(1 px outside), stone border, solid fill, 1 px top sheen, ward trim across the
top border, bottom shadow, four corner notches, four 1 px ward glints on the
surviving diagonal. That order *is* the look; do not reorder it.

- `insetOps` — a recess: darker than its surface (`wellFill`), light bottom lip,
  ink top edge. Slider tracks, input wells, progress channels.
- `dividerOps` — a 1 px seam plus a shadow hairline.
- `barOps` — a filled bar with a lighter top edge (the "on" part of a slider).
- `knobOps` — the 3 px octagonal handle.

Writing a sink is three lines. Two ready ones:

- `canvas2dSink(ctx)` — a DOM 2D context, rounded to whole pixels.
- `toQuads(ops, width, height)` — a non-indexed triangle list in clip space
  (`-1..1`, **+Y up**, six vertices per op, RGBA per vertex) for a vertex buffer.

Add a control by writing a function that returns `PaintOp[]`, not by calling a
renderer. Text, images and non-axis-aligned lines stay renderer features — the
ops cover the chrome, which is what makes the look recognisable.

---

## 6. Type

Seven roles, nothing else is a size: `pageTitle` 9, `sectionLabel` 8, `content`
8, `secondary` 8, `numeric` 8, `display` 12, `songTitle` 8 — all Silkscreen
except `display` (heavy display face) and `songTitle` (blackletter). Ask with
`typePx(role)` / `typeColor(role, colors)` / `typeFamily(role)`.

Rules: no more than three colours in one panel; caps for labels, sentence case
for explanatory copy; one `display` word only for an empty state, never for data;
`…` for truncation.

`uiPx` (the design scale) is a startup decision. The **text size** setting
(`textScale.ts`) is different: it multiplies only the real DOM text surfaces (a
script `<textarea>`, a name `<input>`), because growing the canvas chrome would
mean re-laying out every panel. Do not merge the two knobs.

---

## 7. Preferences

`themePrefs` / `textScalePrefs` are the contract for anything remembered in the
browser, and both facts in their headers matter:

- **Untrusted input.** `localStorage` is editable by hand and survives an upgrade
  that removes a theme. Validate before use (`isThemeId`, `isTextScale`), and
  validate before writing — never write what could not be read back.
- **Allowed to fail.** Private windows throw on *access*. Every touch is guarded;
  failing to remember is never failing to apply.

Once you port, rename the storage keys (`tracklet.theme`, `tracklet.textScale`):
the origin is shared with every other script on the host.

---

## 8. Porting the drawing to PlayCanvas

Two routes, both fed by the same ops. Pick per surface, not per project.

**A. One dynamic mesh per layer (the default).** All ops for a layer go into one
vertex buffer built by `toQuads`. Make one `pc.Mesh` with `setPositions` and
`setColors` (RGBA, 0..1) and `update(PRIMITIVE_TRIANGLES)`, with a
`pc.BasicMaterial` (`useLighting = false`, vertex colours on, blend `ALPHA`,
depth test off) on a `pc.MeshInstance` in the UI layer. Rebuild the buffers only
when state changes — never per frame, never on pointer move.

- Map each entry of `DEPTHS` to its own mesh, a layer, or a z offset. Keep rule 4:
  the playhead/meter mesh is the only one a clock touches.
- `toQuads` already produces +Y-up clip space, so **do not** flip Y again at the
  call site. That double flip is the classic PlayCanvas port bug.
- Positions are clip space, not pixels: the canvas fits the window without
  re-laying out, exactly as the original did.

**B. A 2D canvas uploaded as a texture (for text-heavy or slow surfaces).**
`canvas2dSink` into an offscreen `CanvasRenderingContext2D`, then upload it as a
`pc.Texture` with `FILTER_NEAREST`, no mipmaps, `addressU/V = CLAMP`. Good for a
tooltip, a menu, a debug override; wasteful for something redrawn at 30 Hz.

Also true on PlayCanvas:

- **Pixel fonts need integer sizes and nearest filtering**, and a texture atlas
  for anything bitmap. A font drawn at 8.3 px is mush.
- **Snap to device pixels.** At a fractional canvas scale a 1 px border either
  vanishes or doubles. Prefer an integer upscale of the whole 720 × 405 canvas
  (letterboxed), which is what the original did, over per-element scaling.
- **Element/entity layout uses +Y up.** `toQuads` accounts for it; if you place
  `pc.Entity` UI by hand, convert: `entity.setLocalPosition(x, -y, 0)` from a
  top-left origin, or anchor from the top.
- Engine APIs move between versions (`pc.Mesh` especially). The shape above is
  stable; check the installed `playcanvas` version's docs for exact signatures.

---

## 9. Rebuilding the view layer

Nothing here draws a *page*; that is the next project's job. Build it in this
order, because each step is testable before the next:

1. **A paint layer** — a sink for one canvas, then `panelOps` for a frame and
   `insetOps` for a well. Two rects on screen is the whole foundation.
2. **A text factory** — one function that snaps to integer coordinates, applies
   `typePx` / `typeFamily` / `typeColor`, and takes a colour so redraws are cheap.
3. **A surface/bookkeeping type** — the thing that remembers what a page made so
   it can be hidden, cleared and rebuilt. Keep it dumb: no state, no layout.
4. **Hit targets** — one invisible rect per region with arithmetic hit-testing.
   One zone per lane or canvas, not one per cell; the original's grid would have
   needed thousands.
5. **A modal/overlay** — dim (`DEPTHS.back`), curtain (a full-screen click
   blocker on `curtain`), frame on `frame`, copy on `text`, `Esc` closes.
6. **A page shell** — status line, content, footer, using `layout.ts`'s method.

Do not port a page before steps 1–3 exist; that is how the original acquired
eight slightly different "clear and redraw" implementations.

---

## 10. Verification

```sh
npx tsc -p .shared-ui/tsconfig.json --noEmit   # the package typechecks alone
npx vite-node .shared-ui/selfcheck.ts          # band, palettes, painter invariants
```

`selfcheck.ts` asserts the shell fits the band, every palette clears its floors,
a panel is fourteen ops, quads stay in clip space, and eight entity colours are
distinct. Extend it when you add a rule worth keeping.

Arithmetic does not replace looking. Before calling a UI change done, on every
shipped theme and the largest text size:

- [ ] Nothing is clipped, overlapped or drawn outside its panel.
- [ ] The page has one dominant picture, visible at a glance.
- [ ] Empty, loading, playing, selected, hovered, muted, disabled and error
      states are drawn where they apply.
- [ ] Every pressable thing does something; every disabled one says why.
- [ ] Every action writes one status line; every refusal says how to fix it.
- [ ] Colours are palette-derived and every state has a text or shape companion.
- [ ] The clock does not erase content.
- [ ] Long names, sixteen rows and a three-unit-wide item all lay out correctly.
- [ ] Keyboard hints are visible and correct.

Never claim "it looks right" without a screenshot at both the standard and the
largest text size. This package has no visual regression suite by design; the
honest gate is the arithmetic above plus a pair of eyes.

---

## 11. Recipes

| Want | Do |
| --- | --- |
| A new panel | `panelOps(rect, activeColors())`; size it from `ROW_HEIGHT`/`SHELL`, place it on the 4 px grid. |
| A new look | Copy a `THEMES` entry, fill every token, run `selfcheck.ts`. |
| A new colour role | Add it to `UiColors` **and** `UI_COLOR_TOKENS` **and** every theme, then set its floor in `TEXT_CONTRAST_FLOOR`. A role that exists in one theme only is a bug. |
| A new control | Return `PaintOp[]`; put its states in the op list (hover = extra op on the overlay, pressed = swapped well, disabled = `textDim` word on the same inset). |
| A new page | Claim its band, stack the bands, assert the total ≤ `PAGE.bottom - PAGE.top` with ≤ 4 px slack. |
| Bigger UI | `setUiScale(1.25)` at boot, then re-lay out the page; do not scale geometry. |
| Bigger text boxes | `setTextScale('large')` plus `rememberTextScale`, nothing else. |

---

## 12. Traps

1. A clock clearing a data layer. (The playhead bug: 30 Hz, clips gone.)
2. A page writing `720`, `341` or `39` instead of importing tokens.
3. Painting a well with `ink` on the light theme — a hole of the text colour.
4. Painting text on `ink` instead of `panelFill`; in `parchment` they are the
   same colour and the text vanishes.
5. Reordering `panelOps` — the trim and glints are what make it read as the same
   family.
6. Colouring an entity with a literal; it then disagrees with its own chips.
7. Recolouring text objects on a theme change instead of rebuilding the chrome.
8. Trusting `localStorage` without validating, or writing an id that cannot be
   read back.
9. Scaling x/y with `uiPx` and discovering every panel has moved.
10. Flipping Y in `toQuads` output or at the PlayCanvas call site — twice is
    upside down.
11. Assuming light-on-dark in a new component; the light theme is the test.
12. Letting a control look pressable with no action, or disabled with no reason.
