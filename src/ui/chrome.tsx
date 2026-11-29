/**
 * chrome — the shell's canvas: panels, wells, bars, notches.
 *
 * Everything drawn here is a `PaintOp` from the kit, applied through
 * `canvas2dSink`. That is the whole point of the vendored design system: the
 * look is data, so it lands on this canvas exactly as it landed on the original
 * project's canvas, and nothing in this file knows what a renderer is.
 *
 * The canvas backing store is `design × chunk` device pixels and the element is
 * `design` CSS px tall inside a stage already scaled by `cssScale`, so one
 * design pixel is always a whole number of device pixels.
 */

import { useEffect, useRef } from 'react';
import {
  applyOps,
  barOps,
  canvas2dSink,
  dividerOps,
  insetOps,
  panelOps,
  trackColor,
  type PaintOp,
  type UiColors,
} from '../kit';
import { box, type ShellLayout } from '../app/layout';

export function Chrome({ layout, colors }: { layout: ShellLayout; colors: UiColors }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const { width: W, height: H, chunk } = layout.viewport;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = W * chunk;
    canvas.height = H * chunk;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(chunk, 0, 0, chunk, 0, 0);

    const ops: PaintOp[] = [{ x: 0, y: 0, w: W, h: H, color: colors.ink, alpha: 1 }];
    const add = (...lists: PaintOp[][]): void => {
      for (const list of lists) for (const one of list) ops.push(one);
    };

    // Header: one band, with the chips as its only raised controls.
    add(panelOps(layout.header, colors));
    add(panelOps(layout.themeChip, colors));
    add(panelOps(layout.connectChip, colors));
    add(panelOps(layout.settingsChip, colors));
    add(panelOps(layout.modeChip, colors));

    // Roster: a rail of seat cards. Each card is a well, its identity chip and
    // three state bars — colour plus a letter, never colour alone.
    add(panelOps(layout.roster, colors));
    if (layout.breakpoint !== 'narrow') {
      add(dividerOps(layout.roster.x + 6, layout.roster.y + 16, layout.roster.width - 12, 1, colors));
    }
    for (const card of layout.cards) {
      const identity = trackColor(card.seat.id - 1, colors);
      add(insetOps(card.rect, colors));
      // A redlined seat's chip is danger, and its name is labelled below: the
      // colour is never the only signal that its creed is not the one you wrote.
      add([
        {
          x: card.chip.x,
          y: card.chip.y,
          w: card.chip.width,
          h: card.chip.height,
          color: card.changed ? colors.danger : identity,
          alpha: 1,
        },
      ]);
      for (const bar of card.bars) {
        add(insetOps(bar.rect, colors));
        add(
          barOps(
            { x: bar.rect.x, y: bar.rect.y, width: Math.round(bar.rect.width * bar.value), height: bar.rect.height },
            identity,
          ),
        );
      }
    }
    if (layout.addRow) add(insetOps(layout.addRow, colors));
    if (layout.presetChip) add(insetOps(layout.presetChip, colors));

    // Transcript: the frame and its well. The turns themselves are painted on
    // their own canvas INSIDE the scroll container, so they scroll with the text.
    add(panelOps(layout.transcript, colors));
    add(insetOps(layout.well, colors));
    // Composer: staged for M4, so both halves are wells rather than a raised
    // control that would look pressable and do nothing.
    add(dividerOps(layout.composer.x, layout.composer.y - 4, layout.composer.width, 1, colors));
    add(insetOps(layout.composerField, colors));
    add(insetOps(layout.composerSend, colors));

    // Instruments: meters are a well plus a filled bar; the target band is a
    // lighter run inside the same well with the current value ticked on it.
    add(panelOps(layout.instruments, colors));
    if (layout.instrumentsHead) {
      add(
        dividerOps(
          layout.instruments.x + 6,
          layout.instruments.y + 16,
          layout.instruments.width - 12,
          1,
          colors,
        ),
      );
    }
    for (const meter of layout.meters) {
      add(insetOps(meter.track, colors));
      if (meter.band) {
        const [from, to] = meter.band;
        const x = meter.track.x + Math.round(meter.track.width * from);
        const width = Math.max(2, Math.round(meter.track.width * (to - from)));
        add([{ x, y: meter.track.y, w: width, h: meter.track.height, color: colors.ward, alpha: 0.55 }]);
        const tick = meter.track.x + Math.round(meter.track.width * meter.value);
        add([{ x: tick, y: meter.track.y - 1, w: 2, h: meter.track.height + 2, color: colors.ooze, alpha: 1 }]);
      } else {
        const width = Math.round(meter.track.width * meter.value);
        add(barOps({ x: meter.track.x, y: meter.track.y, width, height: meter.track.height }, colors[meter.tone === 'green' ? 'textGreen' : meter.tone]));
      }
    }

    if (layout.spark) {
      const spark = layout.spark;
      const values = layout.sparkValues;
      const step = spark.width / Math.max(1, values.length);
      const barWidth = Math.max(2, Math.floor(step) - 2);
      values.forEach((value, i) => {
        const height = Math.max(2, Math.round(spark.height * value));
        ops.push({
          x: Math.round(spark.x + i * step),
          y: spark.y + spark.height - height,
          w: barWidth,
          h: height,
          color: i === values.length - 1 ? colors.ooze : colors.oozeDim,
          alpha: 1,
        });
      });
    }

    // Transport: four controls, all disabled until M2, plus two read-out wells.
    add(panelOps(layout.transport, colors));
    for (const button of layout.buttons) {
      add(button.enabled ? panelOps(button.rect, colors) : insetOps(button.rect, colors));
    }
    for (const read of layout.reads) add(insetOps(read.rect, colors));

    applyOps(ops, canvas2dSink(ctx));
  }, [layout, colors, W, H, chunk]);

  return <canvas ref={ref} style={{ ...box({ x: 0, y: 0, width: W, height: H }), width: W, height: H }} />;
}
