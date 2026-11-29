/**
 * .shared-ui — the look, framework-free.
 *
 * A snapshot of the component kit's design system from Pentasonus, lifted out of
 * Phaser so it can sit under any renderer (the next project uses PlayCanvas).
 *
 * Import the barrel:
 *
 *     import { CANVAS, ROW_HEIGHT, activeColors, themeById, panelOps, canvas2dSink } from './.shared-ui/src';
 *
 * Layering, bottom to top:
 *
 *   tokens      measurements: canvas, grid, spacing, densities, depths, targets
 *   layout      a worked example of stacking page bands (rename or drop it)
 *   color       packed-colour maths (mix, shade, css text)
 *   palette     the palette's types and the default look
 *   themes      ten looks as data + the active-theme store
 *   contrast    WCAG ratios, grades, and a whole-palette guard
 *   typography  the three faces and the seven type roles
 *   scale       design units -> canvas pixels
 *   textScale   the DOM text-size setting, as one word
 *   themePrefs / textScalePrefs   the two remembered preferences
 *   trackColor  per-entity colours derived from the palette
 *   paint       the panel idiom as rectangle ops, plus sinks and a quad builder
 */

export * from './tokens';
export * from './layout';
export * from './color';
export * from './palette';
export * from './themes';
export * from './contrast';
export * from './typography';
export * from './scale';
export * from './textScale';
export * from './themePrefs';
export * from './textScalePrefs';
export * from './trackColor';
export * from './paint';
