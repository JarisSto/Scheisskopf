---
name: emote-hinzufuegen
description: Neues Emote für die großen Figuren in Scheißkopf hinzufügen (Animation, Spruch, Geräusch, Auswahl, Bot-Reaktion) oder ein vorhandenes ändern. Verwenden, wenn jemand ein Emote möchte, z. B. „füg Auslachen hinzu“, „neues Emote Furz“, „mach das Prost länger“.
---

# Emote hinzufügen

Ein Emote gilt immer für alle sieben Figuren. Neu gezeichnet wird nur die Bewegung, die Figuren selbst stehen in `src/client/render/figure.ts`. Vorbilder für alles: `prost` und `wuetend`.

## Vorher klären

- **Name** (klein, ohne Umlaute, z. B. `auslachen`), **Beschriftung** des Knopfs, **Spruch**, **Geräusch**, was die Figur tut. Fehlt etwas, sinnvoll selbst wählen und in der Antwort nennen.
- **Pfad zur Datei mit dem ElevenLabs-Key.** Nur den Pfad erfragen. Den Key nie ausgeben, in Code, Befehle oder Commits schreiben. Das Skript liest die Datei selbst.
- Pro Emote entstehen fünf Aufnahmen (ein Geräusch, vier Stimmen). Das verbraucht Guthaben: vor dem ersten Erzeugen und vor jedem Neuerzeugen muss der Nutzer einverstanden sein.

## Schritte

1. **Name:** in `src/shared/protocol.ts` den Typ `Emote` erweitern und denselben Namen in `emotes` in `server/lobby/hub.go` eintragen, sonst lehnt der Server ihn ab. Danach zeigt `bun run typecheck`, wo noch Einträge fehlen.
2. **Bewegung:** in `src/client/render/poses.ts` eine Funktion `(t: number) => Pose` schreiben und in `POSES` eintragen.
   - `t` = Sekunden seit Beginn. Die Felder von `Pose` (Kopf, Augen, Mund, Röte, Dampf …) sind dort erklärt.
   - `props` zeichnet den rechten Arm und Gegenstände, immer mit den Farben aus `paint`, damit es zu jeder Figur passt. Auch wenn der Arm nichts tut, muss er gezeichnet werden.
   - Bild: 64x56 Pixel, Gesicht etwa x 19 bis 45 und y 13 bis 41, Tischkante ab y 50. Was über den Rand ragt, wird abgeschnitten.
   - Farben aus `C` (`palette.ts`) als `#rrggbb`. Zeichnen mit `rect`, `blob`, `sleeve`, Übergänge mit `ease` und `mix` (`pixels.ts`).
   - Zeitpunkte, zu denen ein Geräusch gehört, als Konstante exportieren (wie `CLINK`, `HITS`).
   - Fehlt ein Gesichtsausdruck (z. B. Tränen), ein neues optionales Feld in `Pose` ergänzen und in `drawFigure` für alle Figuren zeichnen: Brille, Bart und lange Haare beachten.
3. **Ansehen:** `bun scripts/figures.ts <name> <scratchpad>/<name>.png <länge>` und das Bild öffnen. Jede der sieben Zeilen prüfen: Ist das Emote auf einen Blick zu erkennen? Ist etwas abgeschnitten oder verdeckt? Nachbessern, bis es passt. Auch die vorhandenen Emotes ansehen, falls `figure.ts` geändert wurde.
4. **Ton:** in `scripts/sounds.ts` einen Eintrag in `EMOTES` ergänzen (`say` = Spruch, `tone` = Sprechweise auf Englisch, `prompt` = Geräusch auf Englisch, endet meist mit `${DRY}`). Dann nur die neuen Dateien erzeugen:
   `bun scripts/sounds.ts "<key-datei>" emote-<name> spruch-<name>-1 spruch-<name>-2 spruch-<name>-3 spruch-<name>-4`
   Das Skript schreibt auch `src/client/sounds/index.ts` und `sounds/index.html`. Lachen oder Schluchzen geht als Spruch mit passendem `tone` und lautmalerischem Text.
5. **Ablauf:** in `src/client/table/emotes.ts` einen Eintrag in `EMOTES`: `label`, `line` (Sprechblase, ohne Apostroph, nur Zeichen aus `render/font.ts`), `length` in Sekunden (2 bis 3, länger als der Spruch plus 0,25), `cues` für Geräusche. `rattle` lässt das Bild wackeln. Die Auswahl im Spiel füllt sich von allein.
6. **Bots:** passt das Emote zu einem Ereignis, in `reactionsTo` (`reactions.ts`) ergänzen und in `tests/reactions.test.ts` testen. Sonst weglassen.

## Prüfen

- `bun run typecheck` und `bun test`. Der CSP-Test in `site.test.ts` schlägt unter Windows fehl, wenn `index.html` mit CRLF ausgecheckt ist. Das hat nichts mit Emotes zu tun.
- Im Browser (`scheisskopf-dev`) eine Partie gegen Bots starten, Bierkrug-Knopf, Emote wählen. Quer- und Hochformat ansehen, die Auswahl darf nichts Wichtiges verdecken, die Konsole bleibt leer.
- Erscheint im Browser-Fenster nichts, ist es vermutlich gedrosselt: Bei Bildpausen über 500 ms verwirft das Spiel laufende Effekte.
- Töne kann Claude nicht hören. Den Nutzer bitten, sie in `sounds/index.html` anzuhören.

## Grenzen

- Online verteilt der Server Emotes an alle am Tisch. Zuschauer stehen klein mit Namen am linken Rand (`guests.ts`). Bots reagieren nur in lokalen Partien.
- Der Mensch steht ohne eigene Figur (-1) als Günter da.
