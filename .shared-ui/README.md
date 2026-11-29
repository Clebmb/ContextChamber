# .shared-ui

The look of Pentasonus, lifted out of Phaser and made reusable: measurements,
palettes, the panel idiom, type scale, preferences — plain TypeScript, no engine
imports, ready for **PlayCanvas** or any renderer that can fill a rectangle.

```sh
npx tsc -p .shared-ui/tsconfig.json --noEmit   # typechecks on its own
npx vite-node .shared-ui/selfcheck.ts          # band, palettes and painter invariants
```

Start with **[AGENTS.md](AGENTS.md)** — it is the rules, the porting plan and the
traps, and it is written for whoever (or whatever) edits this next. This file is
just the map and the quick start.

## What moved

| Folder / file | Contents |
| --- | --- |
| `src/tokens.ts` | 720 × 405 canvas, page band, 4 px grid, spacing, densities, row heights, layer depths, minimum target |
| `src/layout.ts` | A worked example of stacking page bands (rename or drop it) |
| `src/color.ts` | `intToCss`, `rgba`, `shade`, `mix`, `luminance` on packed `0xRRGGBB` |
| `src/palette.ts` | `PanelPalette` / `UiColors`, base hues, `DEFAULT_COLORS`, token list |
| `src/themes.ts` | Ten themes as data + the active-theme store |
| `src/contrast.ts` | WCAG ratios, grades, per-rank floors, whole-palette guard |
| `src/typography.ts` | Three faces, the font files, seven type roles |
| `src/scale.ts` | Design units → pixels (`uiPx`) |
| `src/textScale.ts` | The three-word DOM text-size setting |
| `src/themePrefs.ts`, `src/textScalePrefs.ts` | Remembered preferences, guarded storage |
| `src/trackColor.ts` | Per-entity colours derived from the palette |
| `src/paint.ts` | The panel idiom as rect ops + 2D and vertex-buffer sinks |
| `fonts/` | Silkscreen, Alagard, Maze, Daydream, Chonkysmol (licences differ) |

Views, gestures, keyboard routing and the Phaser text/hit-zone helpers are
**not** here — they are app-bound. AGENTS.md §9 gives the rebuild order.

## Quick start

```ts
import {
  CANVAS,
  activeColors,
  applyOps,
  canvas2dSink,
  panelOps,
  insetOps,
  setActiveTheme,
  typePx,
} from './.shared-ui/src';

setActiveTheme('reliquary');
const colors = activeColors();
const ctx = canvas.getContext('2d')!;

// a framed panel with a recessed well inside it
applyOps(panelOps({ x: 8, y: 39, width: 200, height: 120 }, colors), canvas2dSink(ctx));
applyOps(insetOps({ x: 14, y: 52, width: 188, height: 18 }, colors), canvas2dSink(ctx));
ctx.font = `${typePx('content')}px Silkscreen, monospace`;
ctx.fillStyle = '#d9d3c3';
ctx.fillText('HELLO', 16, 66);
```

PlayCanvas instead of a 2D context: `toQuads(ops, CANVAS.width, CANVAS.height)`
returns positions in clip space and per-vertex RGBA for one dynamic mesh per
layer. AGENTS.md §8 covers it, including the Y-flip trap.

## Notes before you wire it in

- **The folder starts with a dot**, so some tooling (turbo/`npm pack`, certain
  glob-based configs) skips it. If your bundler does, copy `src/` to
  `src/shared-ui/` or alias the path; nothing inside cares where it lives.
- **Storage keys** (`tracklet.theme`, `tracklet.textScale`) are namespaced to the
  old app's origin. Rename them in `themePrefs.ts` / `textScalePrefs.ts`.
- **This is a snapshot.** The canonical source is Pentasonus's `src/ui/kit/` and
  `vendor/phaser-ui-canvas/src/theme/`. Port changes by hand.
- **Fonts keep their authors' terms.** The old app identified Daydream and Maze
  as personal-use fonts; check each licence before redistributing.
