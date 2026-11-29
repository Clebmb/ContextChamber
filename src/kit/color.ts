/**
 * color — small helpers for packed `0xRRGGBB` integers.
 *
 * Colours travel as numbers, not strings: they are compared, blended and
 * assigned arithmetically (see `contrast.ts` and `trackColor.ts`), and a string
 * would have to be parsed back at every step. Convert to text only at the
 * boundary — a DOM style, a CSS canvas context — with `intToCss`.
 *
 * No renderer, no DOM needed for the maths.
 */

/** `0x7ec850` -> `'#7ec850'`. Always six digits, lower-case. */
export function intToCss(color: number): string {
  return '#' + ((color >>> 0) & 0xffffff).toString(16).padStart(6, '0');
}

/** The same thing under the name the component kit used. */
export function cssColor(color: number): string {
  return intToCss(color);
}

/** `0x7ec850, 0.4` -> `'rgba(126,200,80,0.4)'`, for DOM/CSS canvases. */
export function rgba(color: number, alpha = 1): string {
  const a = Math.max(0, Math.min(1, alpha));
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgba(${r},${g},${b},${a})`;
}

/** Scale a colour's channels toward black (`0..1`, 1 = unchanged). */
export function shade(color: number, factor: number): number {
  const f = Math.max(0, Math.min(1, factor));
  const r = Math.round(((color >> 16) & 0xff) * f);
  const g = Math.round(((color >> 8) & 0xff) * f);
  const b = Math.round((color & 0xff) * f);
  return (r << 16) | (g << 8) | b;
}

/** Linear blend `a` -> `b` by `t` (`0..1`). Symmetric: `mix(a, b, 0.5)` agrees with `mix(b, a, 0.5)`. */
export function mix(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
  const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const b2 = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | b2;
}

/**
 * Perceived luminance of a packed colour, 0..1 — a cheap "is this dark?" test.
 * For deciding whether text is legible on a colour, use `contrastRatio` in
 * `contrast.ts` instead: this one is not the WCAG curve.
 */
export function luminance(color: number): number {
  const r = ((color >> 16) & 0xff) / 255;
  const g = ((color >> 8) & 0xff) / 255;
  const b = (color & 0xff) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
