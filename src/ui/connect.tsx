/**
 * connect — the CONNECTION panel: address, token, models, failure copy.
 *
 * A modal, in the kit's order: a curtain that blocks the page and closes on a
 * click, a frame on the frame layer, copy on top, `Esc` closes. All of its
 * geometry is local to the frame, because an overlay that owns its own box is
 * simpler than teaching the shell about a mode.
 *
 * This panel is where every endpoint failure is explained: a title, what the
 * server said, and the sentence that fixes it. Never `Failed to fetch`.
 */

import { useEffect, useRef, useState } from 'react';
import {
  activeTextScale,
  applyOps,
  canvas2dSink,
  insetOps,
  intToCss,
  nextTextScale,
  panelOps,
  rememberTextScale,
  setTextScale,
  textScaleLabel,
  truncate,
  type PaintOp,
  type Rect,
  type TextScale,
  type UiColors,
} from '../kit';
import { asFailure, listModels, type Failure } from '../llm/client';
import type { Connection as EndpointConfig } from '../app/connection';
import { at, box, wrap } from '../app/layout';
import { setModels, useChamber } from '../state/store';
import type { Viewport } from '../app/viewport';
import { fieldStyle, typeStyle } from './type';

const PAD = 12;

export interface Geo {
  width: number;
  height: number;
  title: { x: number; y: number };
  close: Rect;
  closeAt: { x: number; y: number };
  baseLabel: { x: number; y: number };
  baseField: Rect;
  tokenLabel: { x: number; y: number };
  tokenField: Rect;
  modelLabel: { x: number; y: number };
  /**
   * One scrolling box, not a fixed handful of slots: the endpoint may list
   * thirty models, and the four that fit are not the four you want.
   */
  modelList: Rect;
  modelNote: { x: number; y: number };
  tempLabel: { x: number; y: number };
  tempField: Rect;
  textLabel: { x: number; y: number };
  textChip: Rect;
  maxLabel: { x: number; y: number };
  maxField: Rect;
  status: { x: number; y: number };
  statusWidth: number;
  refresh: Rect;
  use: Rect;
  hint: { x: number; y: number } | null;
}

export function geometry(width: number, height: number, compact: boolean): Geo {
  const x = PAD;
  const w = width - PAD * 2;
  const rows = compact ? 2 : 4;
  const listTop = 118;
  const afterList = listTop + rows * 18 + 8;
  const buttonY = height - 30;

  return {
    width,
    height,
    title: { x, y: 10 },
    close: { x: width - 26, y: 8, width: 16, height: 16 },
    closeAt: { x: width - 23, y: 9 },
    baseLabel: { x, y: 34 },
    baseField: { x, y: 44, width: w, height: 22 },
    tokenLabel: { x, y: 72 },
    tokenField: { x, y: 82, width: w, height: 22 },
    modelLabel: { x, y: 108 },
    modelList: { x, y: listTop, width: w, height: rows * 18 },
    modelNote: { x, y: afterList },
    tempLabel: { x, y: afterList + 16 },
    tempField: { x, y: afterList + 26, width: 72, height: 22 },
    // The text-size knob lives here because this is the panel of settings: it is
    // a preference, not a run parameter, and the header has no room for it.
    textLabel: { x: x + 196, y: afterList + 16 },
    textChip: { x: x + 196, y: afterList + 26, width: 96, height: 22 },
    maxLabel: { x: x + 84, y: afterList + 16 },
    maxField: { x: x + 84, y: afterList + 26, width: 88, height: 22 },
    status: { x, y: afterList + 58 },
    statusWidth: w,
    refresh: { x, y: buttonY, width: 72, height: 22 },
    use: { x: x + w - 76, y: buttonY, width: 76, height: 22 },
    hint: compact ? null : { x, y: buttonY - 16 },
  };
}

export function Connect({
  colors,
  viewport,
  connection,
  onChange,
  token,
  onToken,
  onClose,
  problem,
  onProblem,
}: {
  colors: UiColors;
  viewport: Viewport;
  connection: EndpointConfig;
  onChange: (next: EndpointConfig) => void;
  token: string;
  onToken: (next: string) => void;
  onClose: () => void;
  problem: Failure | null;
  onProblem: (next: Failure | null) => void;
}) {
  const width = Math.min(560, viewport.width - 32);
  const height = Math.min(410, viewport.height - 32);
  const compact = height < 380;
  const geo = geometry(width, height, compact);
  const frame: Rect = {
    x: Math.round((viewport.width - width) / 2),
    y: Math.round((viewport.height - height) / 2),
    width,
    height,
  };

  // The scan is shared state: a seat's model field offers the same list.
  const models = useChamber((state) => state.models);
  const [note, setNote] = useState('NOT CHECKED');
  const [localProblem, setLocalProblem] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState<TextScale>(activeTextScale());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const shown = problem ?? localProblem;
  const chunk = viewport.chunk;

  const refresh = async (): Promise<void> => {
    setBusy(true);
    setLocalProblem(null);
    onProblem(null);
    setNote('ASKING THE ENDPOINT …');
    try {
      const found = await listModels({ baseUrl: connection.baseUrl, apiKey: token || undefined });
      setModels(found);
      const held = found.filter((model) => model.loaded === true).length;
      setNote(
        found.length === 0
          ? 'THE ENDPOINT LISTS NO MODELS'
          : found.length > 0 && held === 0
            ? `${found.length} MODELS · NONE HELD · LOAD ONE IN LM STUDIO TO CHAT`
            : `${found.length} MODELS · ${held} HELD IN MEMORY`,
      );
      if (!connection.model && found.length > 0) {
        const pick = found.find((model) => model.loaded === true) ?? found[0];
        if (pick) onChange({ ...connection, model: pick.id });
      }
    } catch (error) {
      const failure = asFailure(error);
      // The list from the last good scan stays: the endpoint being down does not
      // make the ids it gave a minute ago any less real.
      setLocalProblem(failure);
      setNote(failure.title);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void refresh();
    // One probe when the panel opens; REFRESH re-asks after that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = width * chunk;
    canvas.height = height * chunk;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(chunk, 0, 0, chunk, 0, 0);

    const ops: PaintOp[] = [...panelOps({ x: 0, y: 0, width, height }, colors)];
    for (const field of [geo.baseField, geo.tokenField, geo.tempField, geo.maxField, geo.textChip]) {
      ops.push(...insetOps(field, colors));
    }
    ops.push(...insetOps(geo.modelList, colors));
    ops.push(...panelOps(geo.refresh, colors));
    ops.push(...panelOps(geo.use, colors));
    applyOps(ops, canvas2dSink(ctx));
  }, [geo, colors, models, connection.model, width, height, chunk]);

  const chars = Math.max(24, Math.floor((geo.statusWidth - 8) / 6));
  const lines: { text: string; tone: 'danger' | 'dim' | 'text' }[] = [];
  if (shown) {
    lines.push({ text: shown.title, tone: 'danger' });
    if (shown.detail) {
      for (const one of wrap(shown.detail, chars).slice(0, 2)) lines.push({ text: one, tone: 'dim' });
    }
    for (const one of wrap(shown.fix, chars).slice(0, 2)) lines.push({ text: one, tone: 'text' });
  } else {
    lines.push({ text: note, tone: 'dim' });
    lines.push({ text: busy ? 'WAITING …' : 'REFRESH ASKS THE ENDPOINT AGAIN', tone: 'dim' });
  }

  const toneColor = (tone: 'danger' | 'dim' | 'text'): string =>
    tone === 'danger' ? 'var(--cc-danger)' : tone === 'text' ? 'var(--cc-text-primary)' : 'var(--cc-text-dim)';

  return (
    <div className="curtain" onClick={onClose} role="presentation">
      <div
        onClick={(event) => event.stopPropagation()}
        style={{ position: 'absolute', left: frame.x, top: frame.y, width, height }}
      >
        <canvas ref={canvasRef} style={{ position: 'absolute', left: 0, top: 0, width, height }} />

        <div className="ink" style={{ ...at(geo.title), ...typeStyle('pageTitle', colors) }}>
          CONNECTION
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

        <div className="ink" style={{ ...at(geo.baseLabel), ...typeStyle('sectionLabel', colors) }}>
          BASE URL
        </div>
        <input
          className="field"
          spellCheck={false}
          value={connection.baseUrl}
          placeholder="http://100.64.0.5:1234/v1"
          onChange={(event) => onChange({ ...connection, baseUrl: event.target.value })}
          style={{ ...box(geo.baseField), ...fieldStyle('content', colors) }}
        />

        <div className="ink" style={{ ...at(geo.tokenLabel), ...typeStyle('sectionLabel', colors) }}>
          TOKEN · OPTIONAL · KEPT FOR THIS TAB ONLY
        </div>
        <input
          className="field"
          spellCheck={false}
          value={token}
          placeholder="OPTIONAL · SK-… · THIS TAB ONLY"
          onChange={(event) => onToken(event.target.value)}
          style={{ ...box(geo.tokenField), ...fieldStyle('content', colors) }}
        />

        <div className="ink" style={{ ...at(geo.modelLabel), ...typeStyle('sectionLabel', colors) }}>
          {models.length > 0 ? `MODELS · ${models.length}` : 'MODELS'}
        </div>
        <div className="modelList" style={{ ...box(geo.modelList), ...typeStyle('content', colors) }}>
          {models.map((model) => {
            const tag = model.loaded === true ? ' · HELD' : model.loaded === false ? ' · COLD' : '';
            const picked = model.id === connection.model;
            return (
              <button
                key={model.id}
                type="button"
                className={`modelRow${picked ? ' isPicked' : ''}`}
                onClick={() => onChange({ ...connection, model: model.id })}
                title={model.id}
                style={{ color: intToCss(picked ? colors.ward : colors.textPrimary) }}
              >
                {truncate(`${model.id}${tag}`, Math.floor((geo.modelList.width - 18) / 6))}
              </button>
            );
          })}
          {models.length === 0 ? (
            <div className="modelEmpty" style={{ color: intToCss(colors.textDim) }}>
              NO MODEL LIST YET
            </div>
          ) : null}
        </div>
        <div className="ink" style={{ ...at(geo.modelNote), ...typeStyle('secondary', colors) }}>
          {models.length === 0
            ? 'REFRESH ASKS THE ENDPOINT'
            : `SELECTED · ${truncate(connection.model || 'NONE', 30)} · ${models.length} FOUND`}
        </div>

        <div className="ink" style={{ ...at(geo.tempLabel), ...typeStyle('sectionLabel', colors) }}>
          TEMP · START
        </div>
        <input
          className="field"
          inputMode="decimal"
          value={String(connection.temperature)}
          placeholder="0.90"
          onChange={(event) => {
            const value = Number.parseFloat(event.target.value);
            onChange({ ...connection, temperature: Number.isFinite(value) ? value : 0 });
          }}
          style={{ ...box(geo.tempField), ...fieldStyle('numeric', colors) }}
        />
        <div className="ink" style={{ ...at(geo.maxLabel), ...typeStyle('sectionLabel', colors) }}>
          MAX TOKENS
        </div>
        <input
          className="field"
          inputMode="numeric"
          value={String(connection.maxTokens)}
          placeholder="120"
          onChange={(event) => {
            const value = Number.parseInt(event.target.value, 10);
            onChange({ ...connection, maxTokens: Number.isFinite(value) ? value : 16 });
          }}
          style={{ ...box(geo.maxField), ...fieldStyle('numeric', colors) }}
        />

        <div className="ink" style={{ ...at(geo.textLabel), ...typeStyle('sectionLabel', colors) }}>
          TEXT SIZE
        </div>
        <button
          type="button"
          className="press"
          title="How big the text boxes are — labels stay put so the layout cannot overflow"
          onClick={() => {
            const next = nextTextScale(scale);
            setTextScale(next);
            rememberTextScale(next);
            setScale(next);
          }}
          style={{
            ...box(geo.textChip),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...typeStyle('content', colors),
          }}
        >
          {textScaleLabel(scale)}
        </button>

        {lines.map((line, index) => (
          <div
            key={`${index}-${line.text}`}
            className="ink"
            style={{
              left: geo.status.x,
              top: geo.status.y + index * 10,
              width: geo.statusWidth,
              ...typeStyle('secondary', colors),
              color: toneColor(line.tone),
            }}
          >
            {line.text}
          </div>
        ))}

        <button
          type="button"
          className="press"
          onClick={() => void refresh()}
          style={{
            ...box(geo.refresh),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...typeStyle('content', colors),
          }}
        >
          {busy ? 'ASKING' : 'REFRESH'}
        </button>
        <button
          type="button"
          className="press"
          onClick={onClose}
          style={{
            ...box(geo.use),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...typeStyle('content', colors),
          }}
        >
          USE THIS
        </button>

        {geo.hint ? (
          <div className="ink" style={{ ...at(geo.hint), ...typeStyle('secondary', colors) }}>
            TAILSCALE? ENABLE CORS AND A TOKEN IN LM STUDIO.
          </div>
        ) : null}
      </div>
    </div>
  );
}
