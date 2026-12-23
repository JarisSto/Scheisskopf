/** Löscht alles, was das Spiel im Browser speichert (settings.ts und net/online.ts). */
const PREFIXES = ['sk.', 'scheisskopf-'];

document.getElementById('clear')!.addEventListener('click', () => {
  const status = document.getElementById('cleared')!;
  try {
    for (const key of Object.keys(localStorage)) if (PREFIXES.some(p => key.startsWith(p))) localStorage.removeItem(key);
    status.textContent = 'Gelöscht.';
  } catch { status.textContent = 'Ihr Browser sperrt den Speicher, es ist nichts gespeichert.'; }
});
