/**
 * trackColor — the colour that identifies a channel, everywhere it appears.
 *
 * It is drawn from the ACTIVE theme's own accents rather than a hard-coded
 * palette, so a channel chip in one list and that channel's notes in a grid
 * always agree, and both keep working when the theme changes — including on the
 * light `parchment` theme, whose accents are dark-on-light.
 *
 * The theme only exposes a handful of accents, and two of them are often the
 * SAME colour (`ooze` and `textGreen` in the shipped reliquary), so the last
 * four entries are blends. That is what keeps an eight-channel view readable
 * instead of cycling green, green, purple, green.
 *
 * This is the pattern for any per-entity colour in a project: derive it from the
 * palette, never store a literal.
 */

import { mix } from './color';
import type { UiColors } from './palette';

/** The colour of entity `index`, from the palette in hand. */
export function trackColor(index: number, c: UiColors): number {
  const palette = [
    c.ooze,
    c.ward,
    c.danger,
    c.textPrimary,
    mix(c.ooze, c.ward, 0.5),
    mix(c.ward, c.danger, 0.5),
    mix(c.ooze, c.danger, 0.5),
    mix(c.textPrimary, c.ward, 0.5),
  ];
  return palette[index % palette.length] as number;
}

/** How many distinct entity colours the ramp holds before it repeats. */
export const TRACK_COLORS = 8;
