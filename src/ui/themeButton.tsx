/**
 * themeButton — the palette chip in the header.
 *
 * A symbol rather than a word: three swatches of the live palette, which is both
 * what a palette is and how you can see which one is on without reading a name.
 * The dropdown lists every theme with its own swatches beside the name, so the
 * choice is made by looking rather than by remembering.
 *
 * The chip's own name is in the `title` and in the menu, so the colour is never
 * the only signal — the dropdown text carries it too.
 */

import { intToCss, type BuiltinTheme, type UiColors } from '../kit';
import { box, type ShellLayout } from '../app/layout';
import { typeStyle } from './type';

export function ThemeButton({
  layout,
  colors,
  name,
  open,
  onToggle,
  themes,
  activeId,
  onPick,
}: {
  layout: ShellLayout;
  colors: UiColors;
  name: string;
  open: boolean;
  onToggle: () => void;
  themes: readonly BuiltinTheme[];
  activeId: string;
  onPick: (id: string) => void;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        ...box(layout.themeChip),
        zIndex: open ? 40 : 5,
      }}
    >
      <button
        type="button"
        className="press"
        onClick={onToggle}
        title={`Palette: ${name}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{
          left: 0,
          top: 0,
          width: layout.themeChip.width,
          height: layout.themeChip.height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
        }}
      >
        <span className="swatch" style={{ background: intToCss(colors.ooze) }} />
        <span className="swatch" style={{ background: intToCss(colors.ward) }} />
        <span className="swatch" style={{ background: intToCss(colors.danger) }} />
      </button>

      {open ? (
        <div className="menu" role="listbox" aria-label="Theme">
          <div className="menuHead" style={typeStyle('sectionLabel', colors)}>
            PALETTE
          </div>
          {themes.map((theme) => (
            <button
              key={theme.id}
              type="button"
              role="option"
              aria-selected={theme.id === activeId}
              className="menuRow"
              onClick={() => onPick(theme.id)}
              title={theme.note}
            >
              <span className="menuName">{theme.name}</span>
              <span className="menuSwatches">
                <i style={{ background: intToCss(theme.colors.ooze) }} />
                <i style={{ background: intToCss(theme.colors.ward) }} />
                <i style={{ background: intToCss(theme.colors.textPrimary) }} />
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
