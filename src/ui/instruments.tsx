/**
 * instruments — the numbers that tell an interesting run from a stuck one.
 *
 * In M2 that is what is actually measured: the turn count, how full the context
 * window is, and which model the chamber is pointed at. Chaos and coherence are
 * M3's, and the panel says so rather than printing a fixture that never moves.
 */

import { intToCss, type UiColors } from '../kit';
import { at, type ShellLayout, type Tone } from '../app/layout';
import { setRunSetting } from '../state/store';
import { typeStyle } from './type';

function toneColor(tone: Tone | undefined, colors: UiColors): string {
  if (tone === 'green') return intToCss(colors.textGreen);
  if (tone === 'ward') return intToCss(colors.ward);
  if (tone === 'ooze') return intToCss(colors.ooze);
  return intToCss(colors.textDim);
}

export function Instruments({ layout, colors }: { layout: ShellLayout; colors: UiColors }) {
  return (
    <div>
      {layout.instrumentsHead ? (
        <div className="label" style={{ ...at(layout.instrumentsHead), ...typeStyle('sectionLabel', colors) }}>
          INSTRUMENTS · READ &amp; SET
        </div>
      ) : null}

      {layout.meters.map((meter) => (
        <div key={meter.id}>
          <div
            className="label"
            style={{ left: meter.labelAt.x, top: meter.labelAt.y, ...typeStyle('sectionLabel', colors) }}
          >
            {meter.label}
          </div>
          <div
            className="label"
            style={{
              left: meter.labelAt.x,
              top: meter.labelAt.y,
              width: meter.track.width,
              textAlign: 'right',
              ...typeStyle('secondary', colors),
              color: intToCss(colors.textPrimary),
            }}
          >
            {meter.valueText ?? `${Math.round(meter.value * 100)}%`}
          </div>
        </div>
      ))}

      {layout.settings.map((row) => (
        <div key={row.key}>
          <div className="label" style={{ ...at(row.at), ...typeStyle('sectionLabel', colors) }}>
            {row.label}
          </div>
          <div
            className="label"
            style={{ left: row.minus.x + 14, top: row.at.y, width: 24, textAlign: 'right', ...typeStyle('secondary', colors) }}
          >
            {row.text}
          </div>
          {(['minus', 'plus'] as const).map((side) => (
            <button
              key={side}
              type="button"
              className="press stepButton"
              aria-label={`${row.label} ${side === 'minus' ? 'less' : 'more'}`}
              onClick={() => setRunSetting(row.key, row.value + (side === 'minus' ? -row.step : row.step))}
              style={{
                left: row[side].x,
                top: row[side].y,
                width: row[side].width,
                height: row[side].height,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                ...typeStyle('secondary', colors),
                color: intToCss(colors.textPrimary),
              }}
            >
              {side === 'minus' ? '−' : '+'}
            </button>
          ))}
        </div>
      ))}

      {layout.readouts.map((readout) => (
        <div
          key={readout.id}
          className="label"
          style={{
            left: readout.at.x,
            top: readout.at.y,
            width: readout.width,
            textAlign: readout.align ?? 'left',
            ...typeStyle('secondary', colors),
            color: toneColor(readout.tone, colors),
          }}
        >
          {readout.text}
        </div>
      ))}
    </div>
  );
}
