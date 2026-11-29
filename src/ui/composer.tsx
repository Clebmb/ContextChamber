/**
 * composer — the one place a human writes into the room.
 *
 * In SÉANCE it speaks as the visitor; in DIRECTOR it whispers as the stage. In
 * AUTO there is no seat, so the field says so instead of pretending. In AUTOPSY
 * the field is replaced by a scrubber, because reading a run back and adding to
 * it are different acts and should not share a control.
 *
 * The pressure line lives in the field's placeholder: it is dim, it is where you
 * would type, and it disappears the moment you do — which is the point.
 */

import { useState } from 'react';
import { intToCss, type UiColors } from '../kit';
import { box, type ShellLayout } from '../app/layout';
import { canSpeak, quietLabel, QUIET_FLOOR, type Mode } from '../app/modes';
import { sendToRoom, stepPlayhead } from '../state/store';
import { fieldStyle, typeStyle } from './type';

export function Composer({
  layout,
  colors,
  mode,
  quiet,
  disabled,
}: {
  layout: ShellLayout;
  colors: UiColors;
  mode: Mode;
  quiet: number;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState('');
  const scrubbing = layout.composerMode === 'scrub';

  if (scrubbing) {
    return (
      <div>
        <button
          type="button"
          className="press"
          onClick={() => stepPlayhead(-1)}
          style={{
            ...box(layout.composerField),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...typeStyle('content', colors),
          }}
        >
          ‹ PREV
        </button>
        <button
          type="button"
          className="press"
          onClick={() => stepPlayhead(1)}
          style={{
            ...box(layout.composerSend),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...typeStyle('content', colors),
          }}
        >
          NEXT ›
        </button>
      </div>
    );
  }

  const speakable = canSpeak(mode) && !disabled;
  const placeholder =
    mode === 'seance'
      ? quiet >= QUIET_FLOOR
        ? quietLabel(quiet)
        : 'SPEAK INTO THE ROOM'
      : mode === 'director'
        ? 'WHISPER TO WHICHEVER VOICE SPEAKS NEXT'
        : 'AUTO · MODELS ONLY, NO SEAT FOR YOU';

  return (
    <div>
      <input
        className="field"
        value={draft}
        disabled={!speakable}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          sendToRoom(draft);
          setDraft('');
        }}
        style={{ ...box(layout.composerField), ...fieldStyle('content', colors) }}
      />
      <button
        type="button"
        className="press"
        disabled={!speakable || draft.trim().length === 0}
        onClick={() => {
          sendToRoom(draft);
          setDraft('');
        }}
        style={{
          ...box(layout.composerSend),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...typeStyle('content', colors),
          color: speakable ? intToCss(colors.textPrimary) : intToCss(colors.textDim),
        }}
      >
        {mode === 'director' ? 'WHISPER' : 'SPEAK'}
      </button>
    </div>
  );
}
