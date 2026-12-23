import { MODE_NAME } from '../../shared/modes.ts';
import type { Mode } from '../../shared/protocol.ts';
import { app } from '../app.ts';
import { openOverlay } from '../controller.ts';
import { online } from '../net/online.ts';
import { text, wrap } from '../render/font.ts';
import { C } from '../render/palette.ts';
import { size, ui } from '../render/stage.ts';
import { button, clearButtons, panel } from '../render/widgets.ts';

const RULES: Record<Mode, [string, string][]> = { scheisskopf: [
  ['Ziel', 'Werde erst die Handkarten los, dann die offenen, dann die verdeckten. Der Letzte ist der Scheißkopf.'],
  ['Legen', 'Gleich hoch oder höher, beliebig viele vom selben Wert. Danach wird auf 5 Karten nachgezogen. Kannst du nicht, nimmst du den Stapel.'],
  ['Extra', 'Ziehst du den Wert nach, den du gerade gelegt hast, darfst du ihn dazwischenwerfen, bis der Nächste gespielt hat.'],
  ['Start', 'Einmal tauschen erlaubt: Handkarte wählen, dann offene Karte anklicken. Wer zuerst eine 4 bis 7 legt, fängt an.'],
  ['2', 'Der Nächste darf alles legen.'], ['3', 'Der Nächste muss auf die Karte darunter antworten.'], ['7', 'Der Nächste muss 7 oder niedriger legen.'],
  ['8', 'Pro 8 setzt ein Spieler aus.'], ['10', 'Stapel weg, du bist nochmal dran.'], ['J', 'Der Nächste nimmt auf. Nur eine 3 leitet weiter.'],
  ['Bombe', '4 gleiche übereinander: Stapel weg, nochmal dran.']
], durak: [
  ['Ziel', 'Werde alle Karten los. Wer am Ende als Einziger noch Karten hat, ist der Durak.'],
  ['Karten', '36 Karten, 6 bis Ass, jeder bekommt 6. Die quer liegende Karte bestimmt den Trumpf. Der niedrigste Trumpf fängt an.'],
  ['Legen', 'Du greifst deinen linken Nachbarn an, mit einer Karte oder mehreren vom selben Wert.'],
  ['Abwehr', 'Schlag jede Karte mit einer höheren derselben Farbe oder mit Trumpf. Trumpf schlägt nur ein höherer Trumpf.'],
  ['Weiter', 'Statt zu schlagen kannst du mit einer Karte vom selben Wert an den nächsten Spieler weiterleiten. Nur solange nichts geschlagen ist und er genug Karten hat.'],
  ['Mehr', 'Nachlegen dürfen nur die direkten Nachbarn des Verteidigers, und nur Werte, die schon liegen. Höchstens 6 Angriffskarten und nie mehr, als der Verteidiger Karten hat.'],
  ['Ende', 'Alles geschlagen: Karten weg, der Verteidiger greift an. Sonst nimmt er alles auf und setzt mit dem Angriff aus.'],
  ['Ziehen', 'Danach füllen alle auf 6 Karten auf, der Angreifer zuerst, der Verteidiger zuletzt.'],
], arschloch: [
  ['Ziel', 'Werde als Erster alle Karten los, dann bist du Präsident. Wer als Letzter noch Karten hat, ist das Arschloch.'],
  ['Karten', '52 Karten, alle werden verteilt. Die 3 ist die niedrigste, dann aufwärts bis zum Ass. Die 2 ist die höchste.'],
  ['Start', 'In der ersten Runde kommt raus, wer die Kreuz 3 hat. Danach immer das Arschloch der letzten Runde.'],
  ['Legen', 'Wer rauskommt, legt eine Karte oder mehrere vom selben Wert. Die anderen müssen genauso viele mit höherem Wert legen oder passen.'],
  ['Passen', 'Geht jederzeit, auch wenn du könntest. Du bist dann bis zum nächsten Stich raus.'],
  ['Stich', 'Will niemand mehr, kommen die Karten weg. Wer zuletzt gelegt hat, kommt raus. Eine 2 beendet den Stich sofort.'],
  ['Tausch', 'Vor jeder weiteren Runde fragt der Präsident das Arschloch einmal nach einem Wert. Er bekommt bis zu 2 davon und gibt gleich viele zurück. Hat es keine, gibt es nichts. Ab 4 Spielern tauschen die Vizes genauso eine Karte.'],
] };

export function drawRules(): void {
  clearButtons(); // Knöpfe darunter sperren
  const mode = app.view?.mode ?? online.room?.mode ?? app.mode;
  const bw = size.big ? 150 : 80, w = Math.min(size.W - 12, 430), rows = RULES[mode].map(([title, body]) => ({ title, lines: wrap(body, w - 62) }));
  const body = rows.reduce((sum, r) => sum + r.lines.length * 10 + 5, 0) + 37, bh = size.big ? Math.max(17, Math.min(size.tap, size.H - body - 6)) : 17;
  const h = body + bh, { x, y } = panel(w, h);
  text(ui, `So geht ${MODE_NAME[mode]}`, x + 10, y + 9, { k: 2, col: C.amber });
  let yy = y + 31;
  for (const { title, lines } of rows) {
    text(ui, title, x + 10, yy, { col: C.amber });
    lines.forEach((l, i) => text(ui, l, x + 52, yy + i * 10));
    yy += lines.length * 10 + 5;
  }
  button((size.W - bw) / 2, y + h - bh - 6, bw, bh, 'Alles klar', () => openOverlay(null), { main: true });
}
