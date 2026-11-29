/**
 * type — the seven roles as inline CSS.
 *
 * Sizes are the kit's design units, which are already device-independent here:
 * the stage transform is what makes 8 design px render as 16 CSS px. So a text
 * run asks for a role and gets a style, and no component ever writes a font size.
 */

import type { CSSProperties } from 'react';
import {
  activeTextScaleFactor,
  intToCss,
  typeColor,
  typeFamily,
  typePx,
  type TypeRole,
  type UiColors,
} from '../kit';

/** Line heights, in design px: one step above each size, on the 2 px grid. */
const LINE_HEIGHT: Record<TypeRole, number> = {
  pageTitle: 12,
  sectionLabel: 10,
  content: 10,
  secondary: 10,
  numeric: 10,
  display: 16,
  songTitle: 10,
};

export function typeStyle(role: TypeRole, colors: UiColors): CSSProperties {
  return {
    fontFamily: typeFamily(role),
    fontSize: typePx(role),
    lineHeight: `${LINE_HEIGHT[role]}px`,
    color: intToCss(typeColor(role, colors)),
  };
}

export function lineHeight(role: TypeRole): number {
  return LINE_HEIGHT[role];
}

/**
 * The style for a DOM text box, which is the one surface the text-size setting
 * moves.
 *
 * Labels and chrome deliberately do not scale: `layout.ts` measures them in
 * characters at a fixed 6 px advance, so growing them without re-laying-out the
 * whole stage would only produce text that no longer fits its own boxes. A text
 * box is different — an `<input>` or a `<textarea>` holds its own lines, so
 * bigger type inside the same well costs lines, not layout.
 */
export function fieldStyle(role: TypeRole, colors: UiColors): CSSProperties {
  const factor = activeTextScaleFactor();
  return {
    ...typeStyle(role, colors),
    fontSize: typePx(role) * factor,
    lineHeight: `${LINE_HEIGHT[role] * factor}px`,
  };
}
