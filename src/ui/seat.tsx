/**
 * seat — the creed editor, and the three dials that were only ever painted.
 *
 * Naming a voice and writing its creed is the only authoring this app has, so it
 * gets a real form: a name, a model, three dials, a multi-line creed, delete
 * (armed once, because a creed is the one thing here that is hand-written and
 * irreplaceable), and done.
 *
 * The dials are conviction, paranoia and talkative. They were single letters
 * under each card with no way in — readable, not editable — so the card showed
 * a temperament you could neither set nor understand. Here they are sliders with
 * their names spelled out.
 *
 * MODEL offers what the endpoint last listed, chosen from a list, rather than an
 * id typed from memory: a room with several models is the point of the override.
 *
 * CREED offers twelve stances, from a menu on the creed's own label row. Picking
 * one replaces the field; it does not empty it and leave the person writing from
 * nothing, which is the part of this app people stall on.
 *
 * Edits write through immediately: a director that changes a creed mid-run is
 * the point of M4, and there is no document to save.
 */

import { useEffect, useRef, useState } from 'react';
import {
  applyOps,
  canvas2dSink,
  insetOps,
  intToCss,
  panelOps,
  truncate,
  type PaintOp,
  type Rect,
  type UiColors,
} from '../kit';
import { at, box, type Point } from '../app/layout';
import type { SeatConfig } from '../engine/types';
import type { Viewport } from '../app/viewport';
import { CREED_PRESETS } from '../app/creeds';
import { scanModels, useChamber } from '../state/store';
import { fieldStyle, typeStyle } from './type';

const PAD = 12;

export type DialKey = 'conviction' | 'paranoia' | 'talkative';

export const DIALS: { key: DialKey; label: string }[] = [
  { key: 'conviction', label: 'CONVICTION' },
  { key: 'paranoia', label: 'PARANOIA' },
  { key: 'talkative', label: 'TALKATIVE' },
];

export interface Geo {
  width: number;
  height: number;
  title: Point;
  close: Rect;
  closeAt: Point;
  nameLabel: Point;
  nameField: Rect;
  modelLabel: Point;
  modelPick: Rect;
  gremlin: Rect;
  /** Where the model list opens, over the dials and the creed. */
  modelMenu: Rect;
  dialLabel: Point;
  dials: { letter: Point; track: Rect; value: Point }[];
  creedLabel: Point;
  /** The creed preset button, on the creed's label row. */
  creedPreset: Rect;
  /** Where the twelve creeds open, over the field. */
  creedMenu: Rect;
  creedField: Rect;
  remove: Rect;
  done: Rect;
}

export function geometry(width: number, height: number): Geo {
  const x = PAD;
  const w = width - PAD * 2;
  const buttonY = height - 30;
  const dialTop = 122;
  return {
    width,
    height,
    title: { x, y: 10 },
    close: { x: width - 26, y: 8, width: 16, height: 16 },
    closeAt: { x: width - 23, y: 9 },
    nameLabel: { x, y: 30 },
    nameField: { x, y: 40, width: w, height: 22 },
    modelLabel: { x, y: 68 },
    modelPick: { x, y: 78, width: w - 110, height: 22 },
    gremlin: { x: x + w - 104, y: 78, width: 104, height: 22 },
    modelMenu: { x, y: 102, width: w - 110, height: 8 * 18 },
    dialLabel: { x, y: 108 },
    dials: DIALS.map((_, i) => ({
      letter: { x, y: dialTop + i * 20 + 2 },
      track: { x: x + 82, y: dialTop + i * 20 + 4, width: w - 130, height: 8 },
      value: { x: x + w - 40, y: dialTop + i * 20 + 1 },
    })),
    creedLabel: { x, y: 190 },
    creedPreset: { x: x + w - 92, y: 186, width: 92, height: 12 },
    creedMenu: { x: x + w - 150, y: 202, width: 150, height: Math.min(12 * 18 + 4, buttonY - 206) },
    creedField: { x, y: 200, width: w, height: Math.max(40, buttonY - 232) },
    remove: { x, y: buttonY, width: 84, height: 22 },
    done: { x: x + w - 60, y: buttonY, width: 60, height: 22 },
  };
}

export function SeatEditor({
  colors,
  viewport,
  seat,
  canDelete,
  onChange,
  onDelete,
  onClose,
}: {
  colors: UiColors;
  viewport: Viewport;
  seat: SeatConfig;
  canDelete: boolean;
  onChange: (patch: Partial<Pick<SeatConfig, 'name' | 'creed' | 'model' | 'gremlin' | 'bars'>>) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const width = Math.min(460, viewport.width - 32);
  const height = Math.min(440, viewport.height - 32);
  const geo = geometry(width, height);
  const frame: Rect = {
    x: Math.round((viewport.width - width) / 2),
    y: Math.round((viewport.height - height) / 2),
    width,
    height,
  };

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [armed, setArmed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [choosingCreed, setChoosingCreed] = useState(false);
  const models = useChamber((state) => state.models);
  const scanning = useChamber((state) => state.scanning);
  const chunk = viewport.chunk;

  useEffect(() => {
    setArmed(false);
    setPicking(false);
    setChoosingCreed(false);
  }, [seat.id]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = width * chunk;
    canvas.height = height * chunk;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(chunk, 0, 0, chunk, 0, 0);
    const ops: PaintOp[] = [
      ...panelOps({ x: 0, y: 0, width, height }, colors),
      ...insetOps(geo.nameField, colors),
      ...insetOps(geo.modelPick, colors),
      ...geo.dials.flatMap((dial) => insetOps(dial.track, colors)),
      ...insetOps(geo.creedField, colors),
      ...(canDelete ? panelOps(geo.remove, colors) : insetOps(geo.remove, colors)),
      ...panelOps(geo.done, colors),
    ];
    applyOps(ops, canvas2dSink(ctx));
  }, [geo, colors, canDelete, width, height, chunk]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (picking) setPicking(false);
      else if (choosingCreed) setChoosingCreed(false);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, picking, choosingCreed]);

  const setBar = (key: DialKey, value: number): void => {
    onChange({ bars: { ...seat.bars, [key]: Math.max(0, Math.min(1, value)) } });
  };

  /** A drag anywhere on the track sets the value; twenty steps, like the card's bars. */
  const dialAt = (key: DialKey) => (event: React.PointerEvent<HTMLDivElement>): void => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - bounds.left) / bounds.width;
    setBar(key, Math.round(share * 20) / 20);
  };

  return (
    <div className="curtain" onClick={onClose} role="presentation">
      <div
        onClick={(event) => event.stopPropagation()}
        style={{ position: 'absolute', left: frame.x, top: frame.y, width, height }}
      >
        <canvas ref={canvasRef} style={{ position: 'absolute', left: 0, top: 0, width, height }} />

        <div className="label" style={{ ...at(geo.title), ...typeStyle('pageTitle', colors) }}>
          {`SEAT ${String(seat.id).padStart(2, '0')}`}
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

        <div className="label" style={{ ...at(geo.nameLabel), ...typeStyle('sectionLabel', colors) }}>
          NAME
        </div>
        <input
          className="field"
          maxLength={10}
          value={seat.name}
          onChange={(event) => onChange({ name: event.target.value.toUpperCase() })}
          style={{ ...box(geo.nameField), ...fieldStyle('content', colors) }}
        />

        <div className="label" style={{ ...at(geo.modelLabel), ...typeStyle('sectionLabel', colors) }}>
          MODEL
        </div>
        <button
          type="button"
          className="press"
          aria-haspopup="listbox"
          aria-expanded={picking}
          onClick={() => {
            // A picker with nothing in it is not a picker: ask the endpoint the
            // first time it opens, so the list is there without a trip to CONNECT.
            if (!picking && models.length === 0 && !scanning) void scanModels();
            setPicking((open) => !open);
          }}
          title="Which model this seat speaks with"
          style={{
            ...box(geo.modelPick),
            paddingLeft: 6,
            textAlign: 'left',
            ...typeStyle('content', colors),
            color: intToCss(seat.model ? colors.textPrimary : colors.textDim),
          }}
        >
          {truncate(seat.model || 'SAME AS CHAMBER', Math.floor((geo.modelPick.width - 18) / 6))}
        </button>
        <button
          type="button"
          className="press"
          onClick={() => onChange({ gremlin: !seat.gremlin })}
          title="A gremlin never speaks; every third turn it writes a clause into another seat's creed"
          style={{
            left: geo.gremlin.x + 8,
            top: geo.gremlin.y + 7,
            ...typeStyle('content', colors),
            color: seat.gremlin ? 'var(--cc-danger)' : 'var(--cc-text-dim)',
          }}
        >
          {seat.gremlin ? 'GREMLIN ON' : 'GREMLIN OFF'}
        </button>

        {picking ? (
          <div
            className="modelList menu"
            role="listbox"
            style={{ ...box(geo.modelMenu), zIndex: 5, right: 'auto', top: geo.modelMenu.y, padding: 0 }}
          >
            <button
              type="button"
              role="option"
              aria-selected={!seat.model}
              className={`modelRow${seat.model ? '' : ' isPicked'}`}
              onClick={() => {
                onChange({ model: '' });
                setPicking(false);
              }}
              style={{ color: intToCss(colors.textPrimary) }}
            >
              SAME AS CHAMBER
            </button>
            {models.map((model) => {
              const picked = model.id === seat.model;
              return (
                <button
                  key={model.id}
                  type="button"
                  role="option"
                  aria-selected={picked}
                  className={`modelRow${picked ? ' isPicked' : ''}`}
                  onClick={() => {
                    onChange({ model: model.id });
                    setPicking(false);
                  }}
                  title={model.id}
                  style={{ color: intToCss(picked ? colors.ward : colors.textPrimary) }}
                >
                  {truncate(`${model.id}${model.loaded === true ? ' · HELD' : ''}`, 40)}
                </button>
              );
            })}
            <button
              type="button"
              className="modelRow"
              onClick={() => void scanModels()}
              style={{ color: intToCss(colors.ward) }}
            >
              {scanning ? 'ASKING …' : models.length > 0 ? 'RESCAN' : 'SCAN FOR MODELS'}
            </button>
          </div>
        ) : null}

        <div className="label" style={{ ...at(geo.dialLabel), ...typeStyle('sectionLabel', colors) }}>
          TEMPERAMENT
        </div>
        {DIALS.map((dial, i) => {
          const place = geo.dials[i]!;
          const value = seat.bars[dial.key];
          return (
            <div key={dial.key}>
              <div className="label" style={{ ...at(place.letter), ...typeStyle('secondary', colors) }}>
                {dial.label}
              </div>
              <div
                className="dial"
                role="slider"
                tabIndex={0}
                aria-label={dial.label}
                aria-valuemin={0}
                aria-valuemax={1}
                aria-valuenow={value}
                onPointerDown={(event) => {
                  // Capture keeps the drag alive past the track's edge, but a
                  // pointer that has already ended cannot be captured — and a
                  // throw here would swallow the press that set the value.
                  try {
                    event.currentTarget.setPointerCapture(event.pointerId);
                  } catch {
                    /* the pointer is gone; the press still counts */
                  }
                  dialAt(dial.key)(event);
                }}
                onPointerMove={(event) => {
                  if (event.buttons === 1) dialAt(dial.key)(event);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') setBar(dial.key, value - 0.05);
                  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') setBar(dial.key, value + 0.05);
                }}
                style={{ ...box(place.track), cursor: 'ew-resize' }}
              >
                <div className="dialFill" style={{ width: `${Math.round(value * 100)}%`, background: intToCss(colors.ward) }} />
              </div>
              <div
                className="label"
                style={{ ...at(place.value), width: 32, textAlign: 'right', ...typeStyle('secondary', colors) }}
              >
                {`${Math.round(value * 100)}%`}
              </div>
            </div>
          );
        })}

        <div className="label" style={{ ...at(geo.creedLabel), ...typeStyle('sectionLabel', colors) }}>
          CREED
        </div>
        <button
          type="button"
          className="press"
          aria-haspopup="listbox"
          aria-expanded={choosingCreed}
          aria-label="Fill the creed from a preset"
          title="Fill the creed from a preset"
          onClick={() => setChoosingCreed((open) => !open)}
          style={{
            ...box(geo.creedPreset),
            textAlign: 'right',
            ...typeStyle('secondary', colors),
            color: intToCss(colors.ward),
          }}
        >
          {choosingCreed ? 'PRESETS ·\u25b4' : 'PRESETS \u25be'}
        </button>
        {choosingCreed ? (
          <div
            className="modelList menu"
            role="listbox"
            aria-label="Creed presets"
            style={{ ...box(geo.creedMenu), zIndex: 5, right: 'auto', top: geo.creedMenu.y, padding: 0 }}
          >
            {CREED_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                role="option"
                aria-selected={seat.creed === preset.creed}
                className={`modelRow creedRow${seat.creed === preset.creed ? ' isPicked' : ''}`}
                title={preset.creed}
                onClick={() => {
                  onChange({ creed: preset.creed });
                  setChoosingCreed(false);
                }}
                style={{ color: intToCss(colors.textPrimary) }}
              >
                {preset.name}
              </button>
            ))}
          </div>
        ) : null}
        <textarea
          className="field multiline"
          spellCheck={false}
          value={seat.creed}
          onChange={(event) => onChange({ creed: event.target.value })}
          style={{ ...box(geo.creedField), ...fieldStyle('content', colors) }}
        />

        <button
          type="button"
          className="press"
          disabled={!canDelete}
          onClick={() => {
            if (!canDelete) return;
            if (!armed) {
              setArmed(true);
              return;
            }
            onDelete();
          }}
          style={{
            ...box(geo.remove),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...typeStyle('content', colors),
            color: !canDelete
              ? 'var(--cc-text-dim)'
              : armed
                ? 'var(--cc-danger)'
                : 'var(--cc-text-primary)',
          }}
        >
          {armed ? 'DELETE?' : 'DELETE'}
        </button>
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
