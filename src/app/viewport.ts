/**
 * viewport — how the design system's units land on a window of any size.
 *
 * The `.shared-ui` kit was authored inside a 720 × 405 canvas, so its sizes are
 * small in absolute terms: 8 px type, 22 px rows, a 2 px notch. The look people
 * mean by "chunky pixel UI" is those numbers at 2×, where an 8 px line is 16 and
 * a 1 px border is a clean 2. So the design pixel is the unit, and this module
 * decides how many CSS and device pixels one of them is worth.
 *
 * Three rules make it exact:
 *
 *   • ONE DESIGN PIXEL IS `DESIGN.unit` CSS PIXELS. That is the chunky constant;
 *     it does not vary with the window, which is what stops the UI growing
 *     miniature on a big monitor.
 *   • THE DEVICE MAPPING IS A WHOLE NUMBER. `chunk = round(unit × dpr)`, so the
 *     canvas backing store is an integer multiple of the design area and no
 *     border is ever resampled. At dpr 1.25 the CSS scale becomes 2.4 rather
 *     than 2, which is the only fractional number in the system — and it costs
 *     nothing, because the backing store is still 1:1 with device pixels.
 *   • THE WIDTH IS CAPPED. Past `DESIGN.maxWidth` the extra window becomes
 *     margin, not a 1600 px transcript line. Height has no cap: a scrolling
 *     transcript can always use more rows.
 *
 * A resize only ever changes integers: the design area is snapped DOWN to the
 * 4 px grid so it can never exceed the window and clip.
 */

import { useEffect, useState } from 'react';
import { GRID } from '../kit';

export const DESIGN = {
  /** CSS pixels per design pixel. 8 px type reads as 16. */
  unit: 2,
  /** The widest the design area ever gets; beyond this the window gains margins. */
  maxWidth: 1100,
  /** The narrowest the shell will draw itself; below this the stage overflows. */
  minWidth: 480,
} as const;

export interface Viewport {
  /** The design rectangle, in design px: the coordinate space every page uses. */
  width: number;
  height: number;
  /** Device pixels per design pixel. Always a whole number. */
  chunk: number;
  /** CSS pixels per design pixel. Fractional only when the display is. */
  cssScale: number;
  dpr: number;
  /** Inset in CSS px when the capped design area is narrower than the window. */
  offsetX: number;
  offsetY: number;
}

const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value));

const snapDown = (value: number): number => Math.floor(value / GRID) * GRID;

export function measureViewport(cssWidth: number, cssHeight: number, dpr: number): Viewport {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const chunk = clamp(Math.round(DESIGN.unit * ratio), 1, 8);
  const cssScale = chunk / ratio;

  const width = clamp(snapDown(cssWidth / cssScale), DESIGN.minWidth, DESIGN.maxWidth);
  const height = snapDown(Math.max(0, cssHeight / cssScale));

  return {
    width,
    height,
    chunk,
    cssScale,
    dpr: ratio,
    offsetX: Math.max(0, Math.floor((cssWidth - width * cssScale) / 2)),
    offsetY: Math.max(0, Math.floor((cssHeight - height * cssScale) / 2)),
  };
}

/** The live viewport, re-measured on resize and on a DPR change (zoom, monitor move). */
export function useViewport(): Viewport {
  const [viewport, setViewport] = useState<Viewport>(() =>
    measureViewport(window.innerWidth, window.innerHeight, window.devicePixelRatio),
  );

  useEffect(() => {
    const update = (): void => {
      setViewport(measureViewport(window.innerWidth, window.innerHeight, window.devicePixelRatio));
    };
    window.addEventListener('resize', update);
    const dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    dprQuery.addEventListener('change', update);
    return () => {
      window.removeEventListener('resize', update);
      dprQuery.removeEventListener('change', update);
    };
  }, []);

  return viewport;
}
