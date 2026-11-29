/**
 * theme — the live palette, and its CSS variables.
 *
 * Canvas ops take packed numbers straight from `UiColors`, but the DOM text
 * layer is styled by CSS, so every token is mirrored onto `:root` as
 * `--cc-<token>`. One writer, one place to look when a word is the wrong colour
 * on one theme and right on nine others.
 */

import { useEffect, useState } from 'react';
import { activeTheme, intToCss, onThemeChanged, type BuiltinTheme, type UiColors } from '../kit';

/** `stoneHi` -> `--cc-stone-hi`. */
function variableName(token: string): string {
  return `--cc-${token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

export function applyThemeVars(colors: UiColors): void {
  const root = document.documentElement;
  for (const [token, value] of Object.entries(colors)) {
    // `panelFillAlpha` is an opacity, not a colour; painting it as one would be
    // near-black dressed up as a palette token.
    if (typeof value !== 'number' || token === 'panelFillAlpha') continue;
    root.style.setProperty(variableName(token), intToCss(value));
  }
}

/**
 * The active theme, re-rendering on a change. A theme change is a REDRAW, not a
 * recolour: the chrome canvas puts colours inside its ops, so it must be told.
 */
export function useActiveTheme(): BuiltinTheme {
  const [theme, setTheme] = useState<BuiltinTheme>(activeTheme);

  useEffect(() => {
    const off = onThemeChanged(setTheme);
    return () => {
      off();
    };
  }, []);

  useEffect(() => {
    applyThemeVars(theme.colors);
  }, [theme]);

  return theme;
}
