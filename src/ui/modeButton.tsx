/**
 * modeButton — the mode, as a chip that opens a list.
 *
 * The old chip cycled through four modes on click, which hid three options behind
 * repeated clicking and told nobody what any of them meant. A menu names all four
 * at once and carries the one sentence each of them needs.
 *
 * Same pattern as the palette chip: a transparent button over the painted panel,
 * a wrapper that owns the dropdown's geometry, and a full-stage shade so a click
 * anywhere closes it.
 */

import { intToCss, type UiColors } from '../kit';
import { box, type ShellLayout } from '../app/layout';
import { MODE_HINT, MODE_LABEL, MODES, type Mode } from '../app/modes';
import { typeStyle } from './type';

export function ModeButton({
  layout,
  colors,
  mode,
  open,
  onToggle,
  onPick,
}: {
  layout: ShellLayout;
  colors: UiColors;
  mode: Mode;
  open: boolean;
  onToggle: () => void;
  onPick: (mode: Mode) => void;
}) {
  return (
    <div style={{ position: 'absolute', ...box(layout.modeChip), zIndex: open ? 40 : 5 }}>
      <button
        type="button"
        className="press"
        onClick={onToggle}
        title="Change mode"
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{
          left: 0,
          top: 0,
          width: layout.modeChip.width,
          height: layout.modeChip.height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
          ...typeStyle('content', colors),
        }}
      >
        {MODE_LABEL[mode]}
        <i className="caret" aria-hidden="true" />
      </button>

      {open ? (
        <div className="menu modeMenu" role="listbox" aria-label="Mode">
          <div className="menuHead" style={typeStyle('sectionLabel', colors)}>
            MODE
          </div>
          {MODES.map((one) => (
            <button
              key={one}
              type="button"
              role="option"
              aria-selected={one === mode}
              className="menuRow modeRow"
              onClick={() => onPick(one)}
            >
              <span className="modeName" style={{ color: intToCss(colors.textPrimary) }}>
                {MODE_LABEL[one]}
              </span>
              <span className="modeHint" style={{ color: intToCss(colors.textDim) }}>
                {MODE_HINT[one]}
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
