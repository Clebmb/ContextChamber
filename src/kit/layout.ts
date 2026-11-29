/**
 * layout — a WORKED EXAMPLE of page bands, kept because the arithmetic is the
 * useful part.
 *
 * `tokens.ts` holds what is universal (the canvas, the 4 px grid, row heights,
 * depths). This file holds the bands of the two full-page shells the origin
 * project built, so a new project can see the method rather than re-derive it:
 *
 *   claim a band  →  stack the bands and their fixed gaps  →  let the one
 *   content area be what is LEFT  →  assert the total fits the band, with no
 *   half row and no scrollbar.
 *
 * Rename or delete this file when the new project's shells are its own; keep
 * the pattern. Do not import these numbers into a page that has different bands.
 */

import { PAGE, ROW_HEIGHT } from './tokens';

/**
 * A timeline-style shell: a status line, a ruler, seven lanes, a footer.
 *
 * The arithmetic that decides the footer's size: the 302 px page area holds a
 * status line, a standard ruler, seven standard lanes, a footer and the 2 px
 * between each pair. A 44 px footer and seven 30 px lanes cannot both be true
 * (15 + 24 + 216 + 44 + 6 gaps = 305 > 302). The lanes are what the page is for,
 * so the footer takes the compact 40 px size: 301 of the 302 px.
 *
 * `lanes` is seven rows plus the panel's 3 px top and bottom padding, so a
 * standard-density page shows its seven lanes whole with no half row.
 */
export const SHELL = {
  margin: 8,
  gap: 2,
  status: 15,
  ruler: ROW_HEIGHT.ruler.standard,
  lanes: ROW_HEIGHT.lane.standard * 7 + 6,
  footer: ROW_HEIGHT.footer.compact,
} as const;

/**
 * An editor page of a piano-roll kind: header, options, ruler, grid, lane strip,
 * footer.
 *
 * 20 + 22 + 14 + 201 + 22 + 20 = 299 of the 302 px band, so the 201 px grid
 * holds 22 whole 9 px rows plus 3 px of padding and the page needs no scroll.
 * `focusGrid` is the same page with two bands folded away: 201 + 22 + 22 = 245,
 * the same 299 px and 27 whole rows.
 */
export const ROLL = {
  header: 20,
  options: 22,
  ruler: 14,
  grid: 201,
  lane: 22,
  footer: 20,
  focusGrid: 245,
  /** The vertical keyboard's width: three 8 px characters plus the key edge. */
  gutter: 40,
  /** Whole pitch rows the 201 px grid shows at the default zoom. */
  rows: 22,
  /** Pitch zoom: one row's height, in px. */
  rowHeight: { default: 9, min: 6, max: 16 },
  /** Time zoom: one step's width, in px. */
  stepWidth: { default: 12, min: 4, max: 40 },
  note: { inset: 1, minBar: 3, hitPad: 6 },
  /** Black keys take this fraction of the gutter, anchored left. */
  blackWidthRatio: 0.62,
} as const;

/** The band a page has to cover, including the 1 px under the header/transport. */
export const PAGE_BAND = {
  top: PAGE.top - 1,
  height: PAGE.bottom - PAGE.top + 2,
} as const;
