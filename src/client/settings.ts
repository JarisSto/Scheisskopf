/** Einstellungen des Spielers, bleiben im Browser gespeichert. */
const KEY = 'scheisskopf-einstellungen';

export const settings = {
  /** Alles hörbar */
  sound: true,
  /** Gesprochene Ansagen */
  voices: true,
  /** Einblendungen und Sprechblasen */
  shouts: true,
  /** Figuren wachsen und machen etwas, auch die der Bots */
  emotes: true,
  /** Partikel, Wackeln, Blitze, Druckwellen, Federn der Karten */
  effects: true,
  /** Mitteilungen, wenn man online dran ist. Dazu muss auch der Browser sie erlauben. */
  push: false,
};
export type Setting = keyof typeof settings;

try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<Setting, unknown>> | null;
  for (const k of Object.keys(settings) as Setting[]) if (typeof saved?.[k] === 'boolean') settings[k] = saved[k];
} catch { /* gesperrter oder kaputter Speicher: Standard behalten */ }

export function saveSetting(key: Setting, on: boolean): void {
  settings[key] = on;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* gilt dann nur bis zum Neuladen */ }
}
