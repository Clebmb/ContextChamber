/**
 * typography — the three faces and the seven text roles.
 *
 * The old build's type was "8 px caps, everywhere", which is why nothing on a
 * page looked primary. The scale below is the fix: seven named roles, each with
 * a size in DESIGN UNITS, a face and a palette token for its colour. A page asks
 * for a role (`typeSpec('pageTitle')`), never for a size.
 *
 * Sizes are design units, so they go through `uiPx` and follow the UI scale.
 * Colours are TOKEN NAMES resolved against a theme, never literal numbers, so
 * the type recolours with the palette.
 */

import type { UiColors, UiColorToken } from './palette';
import { uiPx } from './scale';

/**
 * The faces.
 *
 *   silkscreen  the UI face — designed at 1 px strokes, crisp from 8 px up
 *   alagard     pixel blackletter, for a heading that wants a little character
 *   unbalanced  heavy display face with narrow, high-contrast strokes
 *   sangoku     pixel face from a 1994 SNES title screen; the wordmark and the
 *               empty-state word. Pixel fonts are drawn on a grid, so it is
 *               sharpest at 16 CSS px and multiples of it.
 */
export type UiFont = 'silkscreen' | 'alagard' | 'unbalanced' | 'sangoku';

/** The CSS family stack for each face (with a sane fallback). */
export function uiFontFamily(font: UiFont = 'silkscreen'): string {
  switch (font) {
    case 'alagard': return 'Alagard, serif';
    case 'unbalanced': return 'Unbalanced, serif';
    case 'sangoku': return 'Sangoku4, serif';
    default: return 'Silkscreen, monospace';
  }
}

/**
 * The font files, as shipped in `fonts/` beside this folder.
 *
 * Load them ONCE at boot, before the first frame that draws text, and keep the
 * family names above as the CSS family names your loader registers. `maze.ttf`
 * and `daydream.otf` are display faces the original project used for banners;
 * `chonkysmol.ttf` is the heavy face the framework calls `unbalanced`.
 * Licences differ per file — check the authors' terms before redistributing.
 */
export const FONT_FILES: Record<string, { file: string; role: string }> = {
  silkscreen: { file: 'fonts/silkscreen.ttf', role: 'the UI face, 8 px and up' },
  alagard: { file: 'fonts/alagard.ttf', role: 'display blackletter, headings' },
  unbalanced: { file: 'fonts/chonkysmol.ttf', role: 'heavy display' },
  sangoku: { file: 'fonts/sangoku4/Sangoku4.ttf', role: 'the wordmark and the empty-state word' },
  maze: { file: 'fonts/maze.ttf', role: 'display, rare' },
  daydream: { file: 'fonts/daydream.otf', role: 'display, rare' },
};

/** The seven text roles a page may use. Nothing else is a size. */
export type TypeRole =
  | 'pageTitle'
  | 'sectionLabel'
  | 'content'
  | 'secondary'
  | 'numeric'
  | 'display'
  | 'songTitle';

export interface TypeSpec {
  /** Size in design units: multiply by `uiPx` before drawing. */
  size: number;
  font: UiFont;
  /** The palette token this role's words wear. */
  color: UiColorToken;
  /** What the role is for, so a page can pick one without guessing. */
  use: string;
}

/**
 * The type scale.
 *
 * Rules that go with it: no more than three colours in one panel; caps for
 * labels, sentence case for explanatory copy; truncate with `…` rather than
 * clipping. `display` is for ONE empty-state word, never for data.
 */
export const TYPE_SCALE: Record<TypeRole, TypeSpec> = {
  pageTitle: { size: 9, font: 'silkscreen', color: 'ooze', use: 'the page name: TIMELINE, MIXER, an editor kind' },
  sectionLabel: { size: 8, font: 'silkscreen', color: 'textDim', use: 'CLIPS, AUTOMATION, OUTPUT' },
  content: { size: 8, font: 'silkscreen', color: 'textPrimary', use: 'names, values, notes' },
  secondary: { size: 8, font: 'silkscreen', color: 'textDim', use: 'units, hints, counts' },
  numeric: { size: 8, font: 'silkscreen', color: 'textPrimary', use: 'tabulated readouts that must align' },
  display: { size: 12, font: 'sangoku', color: 'textPrimary', use: 'the wordmark and one empty-state word, never data' },
  songTitle: { size: 8, font: 'alagard', color: 'wordmark', use: 'the header only' },
};

/** A role's size in canvas pixels, after the UI scale. */
export function typePx(role: TypeRole): number {
  return uiPx(TYPE_SCALE[role].size);
}

/** A role's colour, from the palette in hand (usually `activeColors()`). */
export function typeColor(role: TypeRole, colors: UiColors): number {
  return colors[TYPE_SCALE[role].color];
}

/** A role's family stack, ready for a DOM/CSS `font-family`. */
export function typeFamily(role: TypeRole): string {
  return uiFontFamily(TYPE_SCALE[role].font);
}

