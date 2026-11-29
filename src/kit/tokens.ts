/**
 * tokens — the one set of measurements every page draws with.
 *
 * The visual spec fixes the canvas, the page bands, the 4 px grid, the row
 * heights, the layer depths and the minimum target size. Until this existed each
 * view restated those numbers for itself, which is how one page ended up on a
 * 21 px lane pitch while another used 18. A page that needs a measurement asks
 * here instead of inventing a second one.
 *
 * Everything in this module is pure numbers and pure functions: no renderer, no
 * theme, no DOM, so it can be tested without a canvas and reused in any engine.
 */

/** The internal resolution every coordinate in the project is expressed in. */
export const CANVAS = { width: 720, height: 405 } as const;

/** The page area between the global header and the transport. */
export const PAGE = { top: 39, bottom: 341 } as const;

/** The layout grid: every authored size and gap is a multiple of this. */
export const GRID = 4;

/** The allowed gaps, in px. A gap is one of these; never a 5, 7 or 11. */
export const SPACING = [2, 4, 6, 8, 12, 16, 24] as const;

/**
 * The layers, in painting order.
 *
 * The rule that matters: a clock may redraw `overlay` and nothing else. Data,
 * grid and frame belong to a full render, which is why a playhead lives on
 * `overlay` and the content it crosses lives on `data`.
 */
export const DEPTHS = {
  back: 960,
  curtain: 962,
  frame: 970,
  data: 972,
  grid: 974,
  overlay: 976,
  text: 980,
  toast: 990,
} as const;

/** The three densities a page may choose between. */
export const DENSITY = ['compact', 'standard', 'comfortable'] as const;
export type Density = (typeof DENSITY)[number];

/** Row heights by density. The main arranging page defaults to `standard`. */
export const ROW_HEIGHT = {
  lane: { compact: 24, standard: 30, comfortable: 38 },
  row: { compact: 18, standard: 22, comfortable: 26 },
  clipHeader: { compact: 9, standard: 10, comfortable: 12 },
  ruler: { compact: 20, standard: 24, comfortable: 28 },
  footer: { compact: 40, standard: 44, comfortable: 48 },
} as const satisfies Record<string, Record<Density, number>>;

/** Nothing a pointer has to hit may be smaller than this. */
export const MIN_TARGET = 14;

/** Round a measurement to the layout grid. */
export function snapGrid(value: number): number {
  return Math.round(value / GRID) * GRID;
}

/**
 * The part of a label that fits a pixel width, in 6 px caps.
 *
 * A page truncates with the characters it can show rather than clipping a word
 * mid-pixel; at least one character is always returned, so a narrow chip still
 * says something instead of reading as an empty well.
 */
export function fitLabel(text: string, width: number, charWidth = 6): string {
  return text.slice(0, Math.max(1, Math.floor(width / charWidth)));
}

/**
 * A label cut to a character budget, marked with `…`.
 *
 * The mark is one of the characters, so the result never exceeds the budget a
 * lane header or a chip has paid for.
 */
export function truncate(text: string, chars: number): string {
  if (chars <= 1) return '…';
  return text.length <= chars ? text : `${text.slice(0, chars - 1)}…`;
}
