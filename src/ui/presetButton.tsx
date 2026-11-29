/**
 * presetButton — the roster, put away and taken out again.
 *
 * A chip on the roster's head row opens a short list: a name field, SAVE, and
 * every roster already kept. Clicking a row loads it; the small × forgets it.
 * The list is a menu rather than a dialog because loading a cast is one click and
 * naming one is one line of text — a modal for that would be a form pretending
 * to be a decision.
 *
 * The open state lives in the shell so every menu on the stage shares one
 * click-away; this component owns only the name field and the stored list.
 */

import { useState } from 'react';
import { intToCss, type UiColors } from '../kit';
import { box, type ShellLayout } from '../app/layout';
import { loadPresets, removePreset, savePreset, type Preset } from '../app/presets';
import { applyPreset, useChamber } from '../state/store';
import { typeStyle } from './type';

export function PresetButton({
  layout,
  colors,
  open,
  onToggle,
}: {
  layout: ShellLayout;
  colors: UiColors;
  open: boolean;
  onToggle: () => void;
}) {
  const [name, setName] = useState('');
  const [presets, setPresets] = useState<Preset[]>(() => loadPresets());
  const seats = useChamber((state) => state.seats);
  const chip = layout.presetChip;
  if (!chip) return null;

  const save = (): void => {
    setPresets(savePreset(name, seats));
    setName('');
  };

  return (
    <div style={{ position: 'absolute', ...box(chip), zIndex: open ? 40 : 5 }}>
      <button
        type="button"
        className="press"
        onClick={() => {
          // The list may have changed in another tab; a menu opening is the one
          // moment where re-reading storage is free.
          setPresets(loadPresets());
          onToggle();
        }}
        title="Save this roster, or load one"
        aria-haspopup="menu"
        aria-expanded={open}
        style={{
          left: 0,
          top: 0,
          width: chip.width,
          height: chip.height,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...typeStyle('secondary', colors),
          color: intToCss(colors.textDim),
        }}
      >
        ROSTERS
      </button>

      {open ? (
        <div
          className="menu presetMenu"
          role="menu"
          // Right-aligned to the rail's edge would hang off the window: the rail
          // is flush against the left, so the list opens rightward over the room.
          style={{ left: 0, right: 'auto', top: chip.height + 2, width: 208 }}
        >
          <div className="menuHead" style={typeStyle('sectionLabel', colors)}>
            SAVE THIS ROSTER
          </div>
          <div className="presetSave">
            <input
              className="field"
              value={name}
              maxLength={24}
              placeholder="NAME THIS ROOM"
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') save();
              }}
              style={{
                position: 'relative',
                width: 128,
                height: 16,
                fontSize: 8,
                lineHeight: '16px',
                ...typeStyle('content', colors),
              }}
            />
            <button
              type="button"
              className="press"
              onClick={save}
              disabled={seats.length === 0}
              style={{
                position: 'relative',
                left: 0,
                top: 0,
                width: 60,
                height: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                ...typeStyle('content', colors),
                color: intToCss(colors.textPrimary),
              }}
            >
              SAVE
            </button>
          </div>

          {presets.length === 0 ? (
            <div className="menuEmpty" style={typeStyle('secondary', colors)}>
              NO ROSTERS SAVED
            </div>
          ) : (
            presets.map((preset) => (
              <div key={preset.id} className="presetRow">
                <button
                  type="button"
                  role="menuitem"
                  className="menuRow presetLoad"
                  onClick={() => {
                    applyPreset(preset.seats);
                    onToggle();
                  }}
                  title={`Load ${preset.seats.length} seats`}
                >
                  <span>{preset.name}</span>
                  <span className="presetCount" style={{ color: intToCss(colors.textDim) }}>
                    {preset.seats.length}
                  </span>
                </button>
                <button
                  type="button"
                  className="presetDel"
                  aria-label={`Forget ${preset.name}`}
                  title={`Forget ${preset.name}`}
                  onClick={() => setPresets(removePreset(preset.id))}
                  style={typeStyle('content', colors)}
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
