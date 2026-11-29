/**
 * governor — a PI controller that steers chaos into a band.
 *
 * Temperature alone is not a chaos dial. Crank it and a small model does not
 * become strange, it becomes a stuck record: high temperature widens the
 * distribution, the model picks a token it just picked, and repetition becomes
 * self-reinforcing. So the controller has two actuators that pull in opposite
 * directions:
 *
 *   ABOVE the band (too samey)  → raise frequency/presence penalties, ease the
 *                                 temperature DOWN. Penalties are what actually
 *                                 break a loop; cooling stops re-entering it.
 *   BELOW the band (too settled) → raise the temperature, ease the penalties.
 *   INSIDE the band             → hold, and let the integral bleed off.
 *
 * A PI rather than a P controller because the plant is slow and sticky: one
 * turn's repetition is noisy, and an integral term is what stops it hunting.
 * Both ends are clamped, so the governor can never ask for a temperature or a
 * penalty the endpoint will refuse.
 *
 * The state is a plain object so it can be logged, shown, and asserted in a
 * test that closes the loop against a simulated model.
 */

export interface GovernorState {
  temperature: number;
  /** `presence_penalty`: discourages any token already used. */
  presence: number;
  /** `frequency_penalty`: discourages repeated tokens proportionally. */
  frequency: number;
  /** Accumulated error, bled by 10% each step. */
  integral: number;
  /** The last control output, -1 .. 1. Positive means "too samey, tighten". */
  push: number;
  /** What the governor did and why, for the instruments. */
  note: string;
}

export interface GovernorBounds {
  minTemperature: number;
  maxTemperature: number;
  maxPenalty: number;
}

export const GOVERNOR_BOUNDS: GovernorBounds = {
  minTemperature: 0.2,
  maxTemperature: 1.4,
  maxPenalty: 1.5,
};

/** Proportional and integral gains. Tuned against the simulation in the check script. */
export const GOVERNOR_GAINS = { kp: 1.6, ki: 0.12 } as const;

export const DEFAULT_GOVERNOR = (temperature: number): GovernorState => ({
  temperature,
  presence: 0,
  frequency: 0,
  integral: 0,
  push: 0,
  note: 'IN BAND',
});

const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value));

export function stepGovernor(
  state: GovernorState,
  chaos: number,
  target: [number, number],
  bounds: GovernorBounds = GOVERNOR_BOUNDS,
): GovernorState {
  const [lo, hi] = target;
  // Signed error: positive is above the band, negative is below, zero inside.
  const error = chaos > hi ? chaos - hi : chaos < lo ? chaos - lo : 0;

  const integral = clamp(state.integral * 0.9 + error * GOVERNOR_GAINS.ki, -1, 1);
  const push = clamp(GOVERNOR_GAINS.kp * error + integral, -1, 1);

  const temperature = clamp(state.temperature - push * 0.18, bounds.minTemperature, bounds.maxTemperature);
  const frequency = clamp(state.frequency + push * 0.55, 0, bounds.maxPenalty);
  const presence = clamp(state.presence + push * 0.35, 0, bounds.maxPenalty);

  const note =
    push > 0.05
      ? 'TOO SAMEY · TIGHTENING'
      : push < -0.05
        ? 'TOO SETTLED · LOOSENING'
        : 'IN BAND';

  return { temperature, presence, frequency, integral, push, note };
}

/** The arrow beside the governor read-out: a shape as well as a word. */
export function pushGlyph(push: number): string {
  if (push > 0.05) return '▲';
  if (push < -0.05) return '▼';
  return '■';
}
