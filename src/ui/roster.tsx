/**
 * roster — the seat rail: initials, name, three dials, and the way in.
 *
 * Every card is a button over the painted card, and its words are labels that
 * let clicks through. That is the smallest honest way to make a canvas-drawn
 * panel interactive without teaching the canvas about hit testing in M2.
 */

import { at, box, rosterLabel, type ShellLayout } from '../app/layout';
import { intToCss, trackColor, type UiColors } from '../kit';
import { typeStyle } from './type';

export function Roster({
  layout,
  colors,
  onEdit,
  onAdd,
}: {
  layout: ShellLayout;
  colors: UiColors;
  onEdit: (id: number) => void;
  onAdd: () => void;
}) {
  return (
    <div>
      {layout.rosterHead ? (
        <div className="label" style={{ ...at(layout.rosterHead), ...typeStyle('sectionLabel', colors) }}>
          {rosterLabel(layout.cards.length)}
        </div>
      ) : null}

      {layout.cards.map((card) => (
        <div key={card.seat.id}>
          <button
            type="button"
            className="press"
            aria-label={`Edit ${card.seat.name}`}
            onClick={() => onEdit(card.seat.id)}
            style={box(card.rect)}
          />
          <div
            className="label"
            style={{
              left: card.initialsAt.x,
              top: card.initialsAt.y,
              ...typeStyle('content', colors),
              color: intToCss(colors.panelFill),
            }}
          >
            {card.seat.initials}
          </div>
          <div
            className="label"
            style={{
              left: card.nameAt.x,
              top: card.nameAt.y,
              width: card.rect.width - (card.bars.length === 0 ? 46 : 26),
              ...typeStyle('content', colors),
            }}
          >
            {card.seat.name}
          </div>
          {card.bars.map((bar) => (
            <div
              key={bar.label}
              className="label"
              style={{ left: bar.at.x, top: bar.at.y, ...typeStyle('secondary', colors) }}
            >
              {bar.label}
            </div>
          ))}
          {card.bars.length === 0 ? (
            <div
              className="label"
              style={{
                left: card.rect.x + card.rect.width - 20,
                top: card.nameAt.y,
                ...typeStyle('secondary', colors),
                color: intToCss(trackColor(card.seat.id - 1, colors)),
              }}
            >
              {card.seat.name.slice(0, 1)}
            </div>
          ) : null}
        </div>
      ))}

      {layout.addRow ? (
        <button
          type="button"
          className="press"
          onClick={onAdd}
          style={{
            ...box(layout.addRow),
            paddingLeft: 6,
            ...typeStyle('secondary', colors),
          }}
        >
          + ADD SEAT
        </button>
      ) : null}
    </div>
  );
}
