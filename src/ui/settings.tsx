/**
 * settings — the run's numbers, as controls rather than readings.
 *
 * The instruments panel measures a run; it does not steer one, and a filled bar
 * that cannot be dragged reads as a broken slider. This panel is where the
 * numbers a person actually chooses live: how long the run is, how much of it
 * each seat remembers, and how big the shared purse is. Each row is a label, the
 * value, and two buttons — a chamber is a thing you nudge, not a form you submit.
 */

import { useEffect, useRef } from 'react';
import { applyOps, canvas2dSink, insetOps, intToCss, panelOps, type PaintOp, type Rect, type UiColors } from '../kit';
import { at, box, type Point } from '../app/layout';
import type { Viewport } from '../app/viewport';
import { setRunSetting, useChamber } from '../state/store';
import { typeStyle } from './type';

const PAD = 12;

export interface Row {
  key: 'turnBudget' | 'contextTurns' | 'contextChars' | 'tokenBudget';
  label: string;
  /** What one press moves. */
  step: number;
  min: number;
  max: number;
  read: (value: number) => string;
}

export const ROWS: Row[] = [
  { key: 'turnBudget', label: 'TURNS', step: 10, min: 10, max: 400, read: (v) => String(v) },
  { key: 'contextTurns', label: 'WINDOW · TURNS', step: 1, min: 1, max: 60, read: (v) => String(v) },
  { key: 'contextChars', label: 'WINDOW · CHARS', step: 2000, min: 2000, max: 60000, read: (v) => String(v) },
  { key: 'tokenBudget', label: 'PURSE · TOKENS', step: 4000, min: 0, max: 200000, read: (v) => (v === 0 ? 'NONE' : String(v)) },
];

export interface Geo {
  width: number;
  height: number;
  title: Point;
  close: Rect;
  closeAt: Point;
  rows: { label: Point; value: Point; minus: Rect; plus: Rect }[];
  note: Point;
  done: Rect;
}

export function geometry(width: number, height: number): Geo {
  const x = PAD;
  const w = width - PAD * 2;
  const top = 44;
  const buttonY = height - 30;
  return {
    width,
    height,
    title: { x, y: 10 },
    close: { x: width - 26, y: 8, width: 16, height: 16 },
    closeAt: { x: width - 23, y: 9 },
    rows: ROWS.map((_, i) => ({
      label: { x, y: top + i * 30 },
      value: { x: x + w - 120, y: top + i * 30 },
      minus: { x: x + w - 96, y: top + i * 28, width: 20, height: 18 },
      plus: { x: x + w - 20, y: top + i * 28, width: 20, height: 18 },
    })),
    note: { x, y: top + ROWS.length * 30 + 4 },
    done: { x: x + w - 60, y: buttonY, width: 60, height: 22 },
  };
}

export function Settings({
  colors,
  viewport,
  onClose,
}: {
  colors: UiColors;
  viewport: Viewport;
  onClose: () => void;
}) {
  const width = Math.min(420, viewport.width - 32);
  const height = Math.min(300, viewport.height - 32);
  const geo = geometry(width, height);
  const frame: Rect = {
    x: Math.round((viewport.width - width) / 2),
    y: Math.round((viewport.height - height) / 2),
    width,
    height,
  };
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chunk = viewport.chunk;
  const state = useChamber();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = width * chunk;
    canvas.height = height * chunk;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(chunk, 0, 0, chunk, 0, 0);
    const ops: PaintOp[] = [...panelOps({ x: 0, y: 0, width, height }, colors)];
    for (const row of geo.rows) {
      ops.push(...insetOps(row.minus, colors));
      ops.push(...insetOps(row.plus, colors));
    }
    ops.push(...panelOps(geo.done, colors));
    applyOps(ops, canvas2dSink(ctx));
  }, [geo, colors, width, height, chunk]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="curtain" onClick={onClose} role="presentation">
      <div
        onClick={(event) => event.stopPropagation()}
        style={{ position: 'absolute', left: frame.x, top: frame.y, width, height }}
      >
        <canvas ref={canvasRef} style={{ position: 'absolute', left: 0, top: 0, width, height }} />

        <div className="label" style={{ ...at(geo.title), ...typeStyle('pageTitle', colors) }}>
          RUN SETTINGS
        </div>
        <button
          type="button"
          className="press"
          onClick={onClose}
          aria-label="Close"
          style={{ ...box(geo.close), ...typeStyle('content', colors), textAlign: 'center' }}
        >
          ×
        </button>

        {ROWS.map((row, i) => {
          const place = geo.rows[i]!;
          const value = state[row.key];
          return (
            <div key={row.key}>
              <div className="label" style={{ ...at(place.label), ...typeStyle('sectionLabel', colors) }}>
                {row.label}
              </div>
              <div
                className="label"
                style={{
                  ...at(place.value),
                  width: 70,
                  textAlign: 'right',
                  ...typeStyle('content', colors),
                }}
              >
                {row.read(value)}
              </div>
              {(['minus', 'plus'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  className="press"
                  aria-label={`${row.label} ${side === 'minus' ? 'less' : 'more'}`}
                  disabled={side === 'minus' ? value <= row.min : value >= row.max}
                  onClick={() => setRunSetting(row.key, value + (side === 'minus' ? -row.step : row.step))}
                  style={{
                    ...box(place[side]),
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    ...typeStyle('content', colors),
                    color:
                      (side === 'minus' ? value <= row.min : value >= row.max)
                        ? intToCss(colors.textDim)
                        : intToCss(colors.textPrimary),
                  }}
                >
                  {side === 'minus' ? '−' : '+'}
                </button>
              ))}
            </div>
          );
        })}

        <div className="label" style={{ ...at(geo.note), width: width - PAD * 2, whiteSpace: 'normal', ...typeStyle('secondary', colors) }}>
          THE WINDOW IS WHAT A SEAT IS SHOWN; THE PURSE IS WHAT THE ROOM MAY SPEND.
        </div>

        <button
          type="button"
          className="press"
          onClick={onClose}
          style={{
            ...box(geo.done),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...typeStyle('content', colors),
          }}
        >
          DONE
        </button>
      </div>
    </div>
  );
}
