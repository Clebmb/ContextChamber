// Self-check for the shared UI package.
//
//     npx vite-node .shared-ui/selfcheck.ts
//
// It asserts the invariants the docs promise, so a port can prove it moved the
// design system intact rather than only that it compiled: the shell fits the
// page band, every shipped palette clears its contrast floors, and the painter
// turns a panel into the ops and quads a renderer expects.
//
// Delete this file once the new project has its own test run; nothing in `src/`
// depends on it.

import {
  CANVAS,
  MIN_TARGET,
  PAGE,
  ROW_HEIGHT,
  SHELL,
  THEMES,
  activeColors,
  applyOps,
  contrastReading,
  paletteContrastFailures,
  panelOps,
  setActiveTheme,
  toQuads,
  trackColor,
  typePx,
  type PaintOp,
} from './src/index';

const failures: string[] = [];
const check = (ok: boolean, what: string): void => {
  if (!ok) failures.push(what);
};

// --- the page budget -------------------------------------------------------
const band = PAGE.bottom - PAGE.top;
const shell = SHELL.status + SHELL.ruler + SHELL.lanes + SHELL.footer + SHELL.gap * 3;
check(CANVAS.width === 720 && CANVAS.height === 405, 'canvas is 720x405');
check(band === 302, 'page band is 302 px');
check(shell <= band && band - shell <= 4, 'the shell fits the page band');
check(ROW_HEIGHT.lane.standard >= MIN_TARGET, 'a lane row clears the minimum target');
check(typePx('pageTitle') === 9, 'the page title is 9 design units at scale 1');

// --- the palettes ----------------------------------------------------------
check(THEMES.length === 10, 'ten themes ship');
for (const theme of THEMES) {
  for (const failure of paletteContrastFailures(theme.colors)) failures.push(`${theme.id}: ${failure}`);
}

// --- the painter -----------------------------------------------------------
setActiveTheme('parchment');
const colors = activeColors();
const ops = panelOps({ x: 8, y: 39, width: 200, height: 100 }, colors);
const quads = toQuads(ops, CANVAS.width, CANVAS.height);
check(ops.length === 14, 'a panel is fourteen ops');
check(quads.positions.length === ops.length * 12, 'six vertices per op, two floats each');
check(quads.colors.length === ops.length * 24, 'six vertices per op, four channels each');
check(
  quads.positions.every((value) => value >= -1 && value <= 1),
  'quad positions land in clip space',
);

let painted = 0;
const count = (_one: PaintOp): void => {
  painted += 1;
};
applyOps(ops, count);
check(painted === ops.length, 'every op reaches the sink');

const ramped = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((i) => trackColor(i, colors)));
check(ramped.size === 8, 'eight distinct entity colours');

// --- the report ------------------------------------------------------------
for (const theme of THEMES) {
  const reading = contrastReading(theme.colors.textPrimary, theme.colors.panelFill);
  console.log(`${theme.id.padEnd(11)} body text on panel ${reading.label}`);
}
console.log(`\nband ${band} px, shell ${shell} px, ${ops.length} ops per panel`);

if (failures.length > 0) {
  console.error(`\nFAILED (${failures.length})`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log('\nall checks passed');
