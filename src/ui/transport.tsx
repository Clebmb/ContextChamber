/**
 * transport — RUN, HOLD, STEP, END, and the pace.
 *
 * The buttons are real now: each one is a transparent button over its painted
 * panel or well, and a disabled one stays visibly disabled. PACE cycles the
 * ladder instead of opening a slider, because the value is three characters and
 * the pause between turns is a feel, not a setting.
 */

import { intToCss, type UiColors } from '../kit';
import { cyclePace, endRun, holdRun, killRun, startRun, stepRun } from '../state/store';
import type { ShellLayout } from '../app/layout';
import { typeStyle } from './type';

const ACTIONS = {
  run: startRun,
  hold: holdRun,
  step: stepRun,
  end: endRun,
  kill: killRun,
} as const;

export function Transport({
  layout,
  colors,
  onCase,
  onTune,
}: {
  layout: ShellLayout;
  colors: UiColors;
  onCase: () => void;
  onTune: () => void;
}) {
  return (
    <div>
      {layout.buttons.map((button) => {
        const action =
          button.id === 'case' ? onCase : button.id === 'tune' ? onTune : ACTIONS[button.id];
        return (
        <button
          key={button.id}
          type="button"
          className="press"
          disabled={!button.enabled}
          onClick={action}
          style={{
            left: button.rect.x + 8,
            top: button.rect.y + 7,
            width: button.rect.width - 12,
            height: button.rect.height,
            paddingLeft: 2,
            ...typeStyle('content', colors),
            color: button.enabled ? intToCss(colors.textPrimary) : intToCss(colors.textDim),
          }}
        >
          {button.label}
        </button>
        );
      })}

      {layout.reads.map((read) =>
        read.id === 'pace' ? (
          <button
            key={read.id}
            type="button"
            className="press"
            onClick={cyclePace}
            title="Cycle the pace between turns"
            style={{ left: read.at.x, top: read.at.y, width: read.rect.width - 10, ...typeStyle('secondary', colors) }}
          >
            {read.text}
          </button>
        ) : (
          <div key={read.id} className="label" style={{ left: read.at.x, top: read.at.y, ...typeStyle('secondary', colors) }}>
            {read.text}
          </div>
        ),
      )}
    </div>
  );
}
