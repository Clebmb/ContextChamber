/**
 * transcript — the conversation, and the only thing on screen that scrolls.
 *
 * Two layers live INSIDE the scroll container: a canvas that paints the turn
 * panels in content coordinates, and the DOM runs of text on top. That is why
 * the frames scroll with the words — a canvas behind the scroller would leave
 * the boxes standing still while the text slid past them.
 *
 * Wrap points were computed by the layout, so every box height is known and no
 * line is measured at render time.
 *
 * A thinking model leaves a third kind of thing here: the reasoning it wrote
 * before it spoke. While it is being written the words stream into a panel of
 * their own under the log; once the turn lands they fold into it, one line tall,
 * and a click reopens them. The fold is part of the turn's height, because the
 * layout is told which turns are open — nothing here may change a box's size
 * behind the layout's back.
 */

import { useEffect, useRef } from 'react';
import { applyOps, canvas2dSink, panelOps, trackColor, type PaintOp, type UiColors } from '../kit';
import { box, type ShellLayout } from '../app/layout';
import { deleteTurn } from '../state/store';
import { typeStyle } from './type';
import { intToCss } from '../kit';

export function Transcript({
  layout,
  colors,
  onReason,
}: {
  layout: ShellLayout;
  colors: UiColors;
  onReason: (id: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const live = useRef<HTMLDivElement | null>(null);
  const well = layout.well;
  const contentHeight = layout.contentHeight;
  const chunk = layout.viewport.chunk;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = well.width * chunk;
    canvas.height = contentHeight * chunk;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(chunk, 0, 0, chunk, 0, 0);

    const ops: PaintOp[] = [];
    for (const turn of layout.turns) {
      ops.push(...panelOps(turn.rect, colors));
      // The identity strip: colour with a label beside it, never colour alone.
      // A human line is accent, a whisper is ward, a voice is its seat's track.
      const kind = turn.turn.kind ?? 'voice';
      ops.push({
        x: turn.chip.x,
        y: turn.chip.y,
        w: turn.chip.width,
        h: turn.chip.height,
                        color:
          kind === 'human'
            ? colors.ooze
            : kind === 'director' || kind === 'gossip'
              ? colors.ward
              : kind === 'planted'
                ? colors.textDim
                : trackColor(turn.seat.id - 1, colors),
        alpha: 1,
      });
    }
    applyOps(ops, canvas2dSink(ctx));
  }, [layout, colors, well.width, contentHeight, chunk]);

  // Follow the tail: a chamber that keeps talking must not leave the reader behind.
  // Keyed on the content height, which grows with each streamed token.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [layout.contentHeight]);

  // The live panel follows its own tail as the model thinks.
  useEffect(() => {
    const element = live.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [layout.live?.text]);

  return (
    <>
      <div ref={scroller} className="scroller" style={{ position: 'absolute', ...box(well) }}>
        <div style={{ position: 'relative', width: well.width, height: contentHeight }}>
          <canvas
            ref={canvasRef}
            style={{ position: 'absolute', left: 0, top: 0, width: well.width, height: contentHeight }}
          />
          {layout.turns.map((turn) => (
            <div key={turn.turn.id}>
              <div className="ink" style={{ left: turn.headAt.x, top: turn.headAt.y, ...typeStyle('secondary', colors) }}>
                {turn.turn.kind && turn.turn.kind !== 'voice' ? '--' : String(turn.seat.id).padStart(2, '0')}
                <span style={{ color: intToCss(colors.textDim) }}>{' · '}</span>
                <span
                  style={{
                    color: intToCss(
                      turn.turn.kind === 'human'
                        ? colors.ooze
                        : turn.turn.kind === 'director'
                          ? colors.ward
                          : trackColor(turn.seat.id - 1, colors),
                    ),
                  }}
                >
                  {turn.label}
                </span>
              </div>
              <button
                type="button"
                className="turnDel"
                aria-label={`Delete ${turn.label}'s line`}
                title="Delete this line from the room's memory"
                onClick={() => deleteTurn(turn.turn.id)}
                style={{
                  left: turn.del.x,
                  top: turn.del.y,
                  width: turn.del.width,
                  height: turn.del.height,
                  lineHeight: `${turn.del.height}px`,
                }}
              >
                ×
              </button>
              <div
                className="ink"
                style={{
                  left: turn.tokens.x,
                  top: turn.tokens.y,
                  width: turn.tokens.width,
                  textAlign: 'right',
                  ...typeStyle('secondary', colors),
                }}
              >
                {`${turn.turn.tokens} TK`}
              </div>
              <div
                className="ink"
                style={{
                  left: turn.bodyAt.x,
                  top: turn.bodyAt.y,
                  width: turn.rect.width - 16,
                  whiteSpace: 'normal',
                  ...typeStyle('content', colors),
                }}
              >
                {turn.lines.map((line, index) => (
                  <div key={index} style={{ height: 10 }}>
                    {line}
                  </div>
                ))}
              </div>

              {turn.reason ? (
                <>
                  <button
                    type="button"
                    className="reasonToggle"
                    aria-expanded={turn.reason.lines.length > 0}
                    onClick={() => onReason(turn.turn.id)}
                    style={{
                      left: turn.reason.toggle.x,
                      top: turn.reason.toggle.y,
                      width: turn.reason.toggle.width,
                      height: turn.reason.toggle.height,
                      lineHeight: `${turn.reason.toggle.height}px`,
                      color: intToCss(colors.textDim),
                      ...typeStyle('secondary', colors),
                    }}
                  >
                    {`REASONING ${turn.reason.lines.length > 0 ? '▾' : '▸'}`}
                  </button>
                  {turn.reason.lines.length > 0 ? (
                    <div
                      className="ink"
                      style={{
                        left: turn.reason.at.x,
                        top: turn.reason.at.y,
                        width: turn.rect.width - 16,
                        whiteSpace: 'normal',
                        opacity: 0.78,
                        ...typeStyle('secondary', colors),
                        color: intToCss(colors.textDim),
                      }}
                    >
                      {turn.reason.lines.map((line, index) => (
                        <div key={index} style={{ height: 9 }}>
                          {line}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      {layout.liveReason && layout.live ? (
        <div className="liveReason" style={{ position: 'absolute', ...box(layout.liveReason) }}>
          <div className="liveHead" style={{ color: intToCss(colors.ward), ...typeStyle('secondary', colors) }}>
            {`${layout.live.initials} IS THINKING · ${layout.live.tokens} TK`}
          </div>
          <div ref={live} className="liveText" style={{ color: intToCss(colors.textDim), ...typeStyle('secondary', colors) }}>
            {layout.live.text}
          </div>
        </div>
      ) : null}
    </>
  );
}
