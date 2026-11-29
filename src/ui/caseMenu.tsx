/**
 * caseMenu — the three exits a run has.
 *
 * A case file is the log; a script is the same log for a human; opening one puts
 * the room back in AUTOPSY with no model attached. They live behind one chip
 * because they are the same object in three directions.
 */

import { intToCss, type UiColors } from '../kit';
import type { ShellLayout } from '../app/layout';
import { typeStyle } from './type';

export function CaseMenu({
  layout,
  colors,
  open,
  onJson,
  onMarkdown,
  onOpen,
}: {
  layout: ShellLayout;
  colors: UiColors;
  open: boolean;
  onJson: () => void;
  onMarkdown: () => void;
  onOpen: () => void;
}) {
  const chip = layout.buttons.find((button) => button.id === 'case');
  if (!open || !chip) return null;

  return (
    <div
      className="menu"
      style={{
        position: 'absolute',
        left: chip.rect.x,
        top: chip.rect.y + chip.rect.height + 2,
        width: 168,
        zIndex: 40,
      }}
      role="menu"
    >
      <div className="menuHead" style={{ ...typeStyle('sectionLabel', colors), color: intToCss(colors.textDim) }}>
        CASE FILE
      </div>
      <button type="button" className="menuRow" role="menuitem" onClick={onJson} style={{ color: intToCss(colors.textPrimary) }}>
        SAVE .JSON
      </button>
      <button
        type="button"
        className="menuRow"
        role="menuitem"
        onClick={onMarkdown}
        style={{ color: intToCss(colors.textPrimary) }}
      >
        SAVE SCRIPT .MD
      </button>
      <button type="button" className="menuRow" role="menuitem" onClick={onOpen} style={{ color: intToCss(colors.textPrimary) }}>
        OPEN CASE FILE…
      </button>
    </div>
  );
}
