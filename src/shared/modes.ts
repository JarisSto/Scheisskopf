import { ARSCHLOCH_MAX_PLAYERS, ARSCHLOCH_MIN_PLAYERS } from './arschloch/rules.ts';
import { DURAK_MAX_PLAYERS } from './durak/rules.ts';
import type { Mode } from './protocol.ts';
import { MAX_PLAYERS, MIN_PLAYERS } from './rules.ts';

export const MODES: readonly Mode[] = ['scheisskopf', 'durak', 'arschloch'];
export const MODE_NAME: Record<Mode, string> = { scheisskopf: 'Scheißkopf', durak: 'Durak', arschloch: 'Arschloch' };
const MAX: Record<Mode, number> = { scheisskopf: MAX_PLAYERS, durak: DURAK_MAX_PLAYERS, arschloch: ARSCHLOCH_MAX_PLAYERS };
export const maxPlayers = (mode: Mode) => MAX[mode];
export const minPlayers = (mode: Mode) => (mode === 'arschloch' ? ARSCHLOCH_MIN_PLAYERS : MIN_PLAYERS);
