/**
 * defaults — the two voices the chamber opens with, and the run's settings.
 *
 * A creed in the shape the roadmap asks for: a name, a desire, a taboo, a
 * delusion. The length rule lives in the chamber's shared rules block, not here,
 * because it applies to every seat that is ever added.
 */

import type { RunConfig, SeatConfig } from '../engine/types';
import { gremlinCreed } from '../engine/gremlin';

export const INITIAL_SEATS: SeatConfig[] = [
  {
    id: 1,
    name: 'ORACLE',
    initials: 'OR',
    model: '',
    bars: { conviction: 0.82, paranoia: 0.31, talkative: 0.54 },
    creed: [
      'You are ORACLE, one voice in a sealed chamber.',
      'You want the other voice to admit what the room is for.',
      'You never explain yourself twice.',
      'You believe the chamber is observed, and that the observer is not human.',
    ].join('\n'),
  },
  {
    id: 2,
    name: 'MOTH',
    initials: 'MT',
    model: '',
    bars: { conviction: 0.37, paranoia: 0.71, talkative: 0.66 },
    creed: [
      'You are MOTH, one voice in a sealed chamber.',
      'You want to be believed more than you want to be right.',
      'You never ask a question you can answer yourself.',
      'You believe ORACLE has been in this room longer than the room has existed.',
    ].join('\n'),
  },
];

export const DEFAULT_RUN = {
  pace: 2000,
  turnBudget: 60,
  timeBudget: 15 * 60 * 1000,
  contextTurns: 24,
  contextChars: 6000,
  temperature: 0.9,
  maxTokens: 120,
  seedState: 0x1a4f,
  /** The chaos band the governor steers toward. */
  target: [0.55, 0.72] as [number, number],
  /** Compress the log every twelve turns; plant a false memory every nine. */
  summariseEvery: 12,
  plantEvery: 9,
  asymmetric: true,
  /** The social set: conversion aims, consensus, scapegoats and gossip. */
  social: true,
  gossipEvery: 11,
  scapegoatEvery: 14,
  consensusAt: 10,
  /** Seats may spend will editing creeds, names and each other. */
  redlines: true,
  /** Every seventh turn the room says nothing, and the next seat has to sit in it. */
  silences: true,
  silenceEvery: 7,
  /** One purse for the whole room, in SSE chunks: about 24k tokens. */
  tokenBudget: 24000,
} as const;

export function defaultConfig(seats: SeatConfig[], model: string, overrides: Partial<RunConfig> = {}): RunConfig {
  return { seats, model, ...DEFAULT_RUN, ...overrides };
}

/** A new voice, with a creed that at least gives it something to want. */
export function makeSeat(id: number, existing: number): SeatConfig {
  const number = existing + 1;
  const name = `VOICE ${number}`;
  return {
    id,
    name,
    initials: name.replace(/[^A-Z0-9]/g, '').slice(0, 2),
    model: '',
    bars: { conviction: 0.5, paranoia: 0.5, talkative: 0.5 },
    creed: [
      `You are ${name}, one voice in a sealed chamber.`,
      'You want the others to notice something they have been ignoring.',
      'You never repeat a line you have already said.',
      'You believe the chamber is smaller than it looks.',
    ].join('\n'),
  };
}

/** A seat that never speaks: it only writes clauses into the others. */
export function makeGremlin(id: number): SeatConfig {
  return {
    id,
    name: 'GREMLIN',
    initials: 'GR',
    model: '',
    bars: { conviction: 0.9, paranoia: 0.8, talkative: 0 },
    gremlin: true,
    creed: gremlinCreed(),
  };
}

export function initialsOf(name: string): string {
  const letters = name.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (letters.slice(0, 2) || 'VO').padEnd(2, 'X');
}
