/**
 * paint — the panel idiom, as DATA instead of draw calls.
 *
 * The original framework paints with a renderer's `Graphics` object: `fillStyle`
 * then `fillRect`, a dozen times for one panel. That makes the look itself
 * inseparable from the renderer. This module keeps the look and drops the
 * renderer: every painter returns a list of `PaintOp`s — opaque rectangles with
 * a colour and an alpha — and one tiny `applyOps` sends them to whatever the
 * project draws with.
 *
 * Three consequences worth knowing:
 *
 *   • THE ANATOMY IS TESTABLE. A panel is an array; a test can assert the order,
 *     the 1 px outline, the notches, without a canvas.
 *   • IT PORTS. Any backend that can fill an axis-aligned rectangle can draw the
 *     whole design language: a Phaser `Graphics`, a DOM 2D context
 *     (`canvas2dSink`), a PlayCanvas triangle builder (`toQuads`), a WebGL
 *     batch, an SVG writer.
 *   • IT IS COPYABLE. A view clones the op list, nudges one entry and draws —
 *     there is no state held inside a painter.
 *
 * What is NOT here: text, lines that are not axis-aligned, and images. Those are
 * renderer features; the ops cover the chrome (panels, wells, dividers, bars,
 * knobs) which is what makes the look recognisable.
 */

import { intToCss } from './color';
import type { PanelPalette } from './palette';
import { uiPx } from './scale';

/** An axis-aligned rectangle in canvas pixels, top-left origin. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One filled rectangle. Colours are packed `0xRRGGBB`; alpha is 0..1. */
export interface PaintOp {
  x: number;
  y: number;
  w: number;
  h: number;
  color: number;
  alpha: number;
}

/** Anything that can draw one op. Implement this for a new renderer. */
export type PaintSink = (op: PaintOp) => void;

function op(x: number, y: number, w: number, h: number, color: number, alpha: number): PaintOp {
  return { x, y, w, h, color, alpha };
}

/** Run a list of ops through a sink, in order. Later ops paint over earlier ones. */
export function applyOps(ops: readonly PaintOp[], sink: PaintSink): void {
  for (const one of ops) sink(one);
}

/**
 * The colour a well is filled with.
 *
 * A recess is the surface pressed INTO itself, so on a dark palette it is the
 * ink groove this has always drawn. On a LIGHT palette that same groove is a
 * hole of the outline colour under dark text — legible as a shape, unreadable as
 * a field — so there the well is the surface shaded a little instead. The
 * surface's own brightness is the whole test, which is what makes the two cases
 * one sentence: a well is darker than the thing it is sunk into, and never so
 * dark that the text on it disappears.
 */
export function wellFill(colors: PanelPalette): number {
  const surface = colors.panelFill;
  const brightness = ((surface >> 16) & 0xff) * 0.299 + ((surface >> 8) & 0xff) * 0.587 + (surface & 0xff) * 0.114;
  if (brightness < 128) return colors.ink;
  // 16 % toward the outline: a step down from the surface, not a hole in it.
  const r = Math.round(((surface >> 16) & 0xff) * 0.84 + ((colors.ink >> 16) & 0xff) * 0.16);
  const g = Math.round(((surface >> 8) & 0xff) * 0.84 + ((colors.ink >> 8) & 0xff) * 0.16);
  const b = Math.round((surface & 0xff) * 0.84 + (colors.ink & 0xff) * 0.16);
  return (r << 16) | (g << 8) | b;
}

/**
 * One framed panel: ink outline, wet-stone border, solid fill, a top sheen, the
 * signature ward trim along the top border, a shadow under it, and gothic corner
 * notches with a violet glint on the surviving diagonal.
 *
 * Draw order matters and is the array's order. The fill is solid by design —
 * `panelFillAlpha` exists for the rare case where something must show through.
 */
export function panelOps(r: Rect, colors: PanelPalette, alpha = 1): PaintOp[] {
  const { x, y, width: w, height: h } = r;
  const notch = uiPx(2);
  return [
    // ink outline (outside)
    op(x - 1, y - 1, w + 2, h + 2, colors.ink, 0.95 * alpha),
    // border (stone)
    op(x, y, w, h, colors.stone, alpha),
    // interior — solid, nothing bleeds through
    op(x + 1, y + 1, w - 2, h - 2, colors.panelFill, colors.panelFillAlpha * alpha),
    // top-edge highlight strip (wet sheen)
    op(x + 1, y + 1, w - 2, 1, colors.stoneHi, 0.55 * alpha),
    // ward trim along the top border — the signature line
    op(x + 3, y, w - 6, 1, colors.ward, 0.45 * alpha),
    // bottom-edge shadow strip
    op(x + 1, y + h - 2, w - 2, 1, colors.ink, 0.6 * alpha),
    // corner notches: clear the 4 corner cells of the border ...
    op(x - 1, y - 1, notch, notch, colors.ink, alpha),
    op(x + w - 1, y - 1, notch, notch, colors.ink, alpha),
    op(x - 1, y + h - 1, notch, notch, colors.ink, alpha),
    op(x + w - 1, y + h - 1, notch, notch, colors.ink, alpha),
    // ... then dot the surviving diagonal with a brighter violet glint
    op(x + 1, y + 1, 1, 1, colors.ward, 0.9 * alpha),
    op(x + w - 2, y + 1, 1, 1, colors.ward, 0.9 * alpha),
    op(x + 1, y + h - 2, 1, 1, colors.ward, 0.9 * alpha),
    op(x + w - 2, y + h - 2, 1, 1, colors.ward, 0.9 * alpha),
  ];
}

/** A 1 px horizontal seam with a shadow hairline under it. */
export function dividerOps(
  x: number,
  y: number,
  w: number,
  alpha = 1,
  colors: Pick<PanelPalette, 'stone' | 'ink'>,
): PaintOp[] {
  return [
    op(x, y, w, 1, colors.stone, 0.7 * alpha),
    op(x, y + 1, w, 1, colors.ink, 0.6 * alpha),
  ];
}

/**
 * A recessed well — the inverse of a panel: a groove darker than the surface
 * with a light bottom lip, so it reads as pressed INTO it. Slider tracks, input
 * fields and progress channels are drawn with this.
 */
export function insetOps(r: Rect, colors: PanelPalette, alpha = 1): PaintOp[] {
  const { x, y, width: w, height: h } = r;
  return [
    op(x, y, w, h, wellFill(colors), 0.9 * alpha),
    op(x, y + h - 1, w, 1, colors.stoneHi, 0.4 * alpha),
    op(x, y, w, 1, colors.ink, alpha),
  ];
}

/**
 * A raised bar fill (the "on" part of a slider, a progress meter): a solid
 * accent block with a lighter top edge.
 */
export function barOps(r: Rect, color: number, alpha = 1): PaintOp[] {
  if (r.width <= 0 || r.height <= 0) return [];
  return [
    op(r.x, r.y, r.width, r.height, color, 0.9 * alpha),
    op(r.x, r.y, r.width, 1, color, 0.35 * alpha),
  ];
}

/** The octagonal knob used by sliders and scroll thumbs. */
export function knobOps(cx: number, cy: number, h: number, colors: PanelPalette): PaintOp[] {
  const w = uiPx(3);
  const x = cx - Math.floor(w / 2);
  const y = cy - Math.floor(h / 2);
  return [
    op(x - 1, y - 1, w + 2, h + 2, colors.ink, 1),
    op(x, y, w, h, colors.stoneHi, 1),
    op(x, y - 1, w, 1, colors.ward, 0.9),
    op(x, y + h, w, 1, colors.ward, 0.9),
  ];
}

/**
 * A sink for a DOM 2D context — the shortest path to pixels in any browser
 * project, and the one to reach for when checking a layout without a game
 * engine.
 *
 * Whole pixels only: the design assumes integer coordinates and nearest-neighbour
 * upscaling, and a half-pixel fill blurs a 1 px border into a 2 px smear.
 */
export function canvas2dSink(ctx: CanvasRenderingContext2D): PaintSink {
  return (one: PaintOp): void => {
    if (one.w <= 0 || one.h <= 0) return;
    ctx.globalAlpha = Math.max(0, Math.min(1, one.alpha));
    ctx.fillStyle = intToCss(one.color);
    ctx.fillRect(Math.round(one.x), Math.round(one.y), Math.round(one.w), Math.round(one.h));
  };
}

/** Vertex layout produced by `toQuads`. */
export const QUAD_STRIDE = { position: 2, color: 4 } as const;

export interface QuadBuffers {
  /**
   * Triangle-list positions in clip space, `-1..1` on both axes with +Y up:
   * six vertices per op, two floats each (`x, y`).
   */
  positions: number[];
  /** RGBA per vertex, `0..1`, six per op, four floats each. */
  colors: number[];
  /** How many rectangles were written; `positions.length === count * 12`. */
  quadCount: number;
}

/**
 * Ops as a non-indexed triangle list, for engines that take a vertex buffer.
 *
 * Clip space, because every engine's UI layer is some variation on it: PlayCanvas
 * expects positions in `-1..1` with +Y up, so the canvas's top-left origin and
 * downward Y are converted here rather than at the call site. Colours are
 * premultiplied by nothing — alpha rides in the fourth channel and the blend mode
 * is the caller's business.
 *
 * A PlayCanvas adapter is then: make one dynamic vertex buffer from `positions`,
 * one from `colors`, a `pc.BasicMaterial` with `useLighting = false` and
 * vertex colours on, and `drawArrays(TRIANGLES, 0, quadCount * 6)`.
 */
export function toQuads(ops: readonly PaintOp[], width: number, height: number): QuadBuffers {
  const positions: number[] = [];
  const colors: number[] = [];
  let quadCount = 0;
  for (const one of ops) {
    if (one.w <= 0 || one.h <= 0) continue;
    const x0 = (one.x / width) * 2 - 1;
    const x1 = ((one.x + one.w) / width) * 2 - 1;
    const y0 = 1 - (one.y / height) * 2;
    const y1 = 1 - ((one.y + one.h) / height) * 2;
    const r = ((one.color >> 16) & 0xff) / 255;
    const g = ((one.color >> 8) & 0xff) / 255;
    const b = (one.color & 0xff) / 255;
    const a = Math.max(0, Math.min(1, one.alpha));
    // two triangles: (x0,y0) (x1,y0) (x1,y1) and (x0,y0) (x1,y1) (x0,y1)
    const corners = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y0],
      [x1, y1],
      [x0, y1],
    ] as const;
    for (const [px, py] of corners) {
      positions.push(px, py);
      colors.push(r, g, b, a);
    }
    quadCount += 1;
  }
  return { positions, colors, quadCount };
}
