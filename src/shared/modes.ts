import { DURAK_MAX_PLAYERS } from './durak/rules.ts';
import type { Mode } from './protocol.ts';
import { MAX_PLAYERS } from './rules.ts';

export const MODES: readonly Mode[] = ['scheisskopf', 'durak'];
export const MODE_NAME: Record<Mode, string> = { scheisskopf: 'Scheißkopf', durak: 'Durak' };
export const maxPlayers = (mode: Mode) => (mode === 'durak' ? DURAK_MAX_PLAYERS : MAX_PLAYERS);
