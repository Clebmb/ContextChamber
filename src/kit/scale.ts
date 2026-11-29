/**
 * scale — the UI's global size knob.
 *
 * The design is drawn on an 8 px grid: an 8 px face, 11-12 px headers, 4 px
 * padding, 7×7 icons. That grid looks right on a laptop and small on a
 * television, and the answer is not to hand-edit several hundred call sites.
 * Instead every *size-like* value is expressed in DESIGN UNITS and multiplied by
 * one number here:
 *
 *   - a text call at `size: 8` draws 12 px glyphs when the scale is 1.5;
 *   - panel padding, button glyph gutters and row heights derived from `uiPx`
 *     scale with it;
 *   - every internal offset that is a multiple of the grid goes through `uiPx`.
 *
 * What does NOT scale is GEOMETRY the page hands over: x/y, widths, heights and
 * wrap widths are canvas pixels. A canvas is a fixed number of pixels, so a
 * project that scales its chrome up also has to re-lay its panels out — this
 * knob makes the *elements* bigger, not the canvas.
 *
 * At the default scale of 1 every formula below is the identity, so a project
 * that never calls `setUiScale` renders exactly as it always did.
 */

/** The scale the UI draws at until something says otherwise. */
export const DEFAULT_UI_SCALE = 1;

let scale = DEFAULT_UI_SCALE;

/**
 * Set the global UI scale. Values that are not a finite positive number are
 * ignored, and the change affects everything created *after* the call — a
 * component reads the scale as it builds, so scaling at startup is the intended
 * use (re-laying out a live screen is the app's business, not this module's).
 */
export function setUiScale(next: number): void {
  if (!Number.isFinite(next) || next <= 0) return;
  scale = next;
}

/** The active UI scale (1 by default). */
export function uiScale(): number {
  return scale;
}

/**
 * A design-grid length in canvas pixels — `uiPx(4)` is 4 at scale 1 and 6 at
 * scale 1.5. Rounded to whole pixels so nothing lands on a half-pixel and blurs.
 */
export function uiPx(units: number): number {
  return Math.round(units * scale);
}
