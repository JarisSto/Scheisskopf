import { effective } from '../shared/rules.ts';
import { app, arschlochTable, durakTable, table } from './app.ts';
import { initOnline } from './controller.ts';
import { initInput } from './input.ts';
import { updateBackdrop } from './render/backdrop.ts';
import { canvas, render, size, ui } from './render/stage.ts';
import { browse, online } from './net/online.ts';
import { clearButtons, hoveredButton, syncFields } from './render/widgets.ts';
import { hoveredArschlochCard, updateArschlochTargets } from './table/arschlochCards.ts';
import { hoveredCard, joltPile, updateTargets } from './table/cards.ts';
import { hoveredDurakCard, updateDurakTargets } from './table/durakCards.ts';
import { drawEffects, resetEffects, shakeAmount } from './table/effects.ts';
import { drawEmotes, resetEmotes } from './table/emotes.ts';
import { layout, updateLayout } from './table/layout.ts';
import { drawArschlochHud } from './ui/arschlochHud.ts';
import { drawDurakHud } from './ui/durakHud.ts';
import { drawEnd } from './ui/end.ts';
import { drawGames } from './ui/games.ts';
import { drawHud } from './ui/hud.ts';
import { drawMenu, updateShowcase } from './ui/menu.ts';
import { drawConnection, drawLobby, drawOnline } from './ui/online.ts';
import { drawRules } from './ui/rules.ts';
import { drawSettings } from './ui/settings.ts';
import { drawVote } from './ui/vote.ts';
import { drawWatchers } from './ui/watchers.ts';

let prev = performance.now();
const links = document.getElementById('links')!;

function moveCards(dt: number, missed: boolean): void {
  for (const c of app.cards.values()) { if (missed) c.snap(); c.step(dt, app.now); }
}

function frame(time: number): void {
  requestAnimationFrame(frame);
  // Tab war im Hintergrund: Verpasstes nicht nachspielen, sondern gleich den aktuellen Stand zeigen
  const missed = time - prev > 500;
  if (missed) { resetEffects(); resetEmotes(); }
  const dt = Math.max(0, Math.min(0.05, (time - prev) / 1000));
  prev = time; app.now += dt;
  ui.clearRect(0, 0, size.W, size.H);
  clearButtons();

  const view = app.view, t = table(), d = durakTable(), a = arschlochTable();
  let hover = null;
  if (t) {
    updateLayout(t.view);
    hover = hoveredCard();
    updateTargets(hover);
    moveCards(dt, missed);
    joltPile();
    drawHud(t, hover);
  } else if (d) {
    updateLayout(d.view);
    hover = hoveredDurakCard();
    updateDurakTargets(hover);
    moveCards(dt, missed);
    drawDurakHud(d);
  } else if (a) {
    updateLayout(a.view);
    hover = hoveredArschlochCard();
    updateArschlochTargets(hover);
    moveCards(dt, missed);
    drawArschlochHud(a);
  }
  updateShowcase(!view && app.screen === 'menu' && !online.room, dt);
  if (view?.status !== 'end') drawEffects(dt);
  if (view?.status === 'game') drawEmotes(view);
  browse(!view && !online.room && app.screen !== 'menu');
  if (!view && online.room) drawLobby(online.room);
  else if (!view && app.screen === 'games') drawGames();
  else if (!view && app.screen === 'online') drawOnline();
  else if (!view) drawMenu();
  else if (view.status === 'vote') drawVote(view);
  else if (view.status === 'end') { drawEnd(view); drawEffects(dt); }
  drawConnection();
  if (app.overlay === 'rules') drawRules();
  else if (app.overlay === 'settings') drawSettings();
  else if (app.overlay === 'watchers') drawWatchers();
  syncFields();
  // Impressum und Datenschutz: im Menü immer da, sonst wären sie Tisch und Fenstern im Weg
  const covered = !!view || !!online.room || app.screen !== 'menu' || !!app.overlay;
  if (links.hidden !== covered) links.hidden = covered;

  canvas.style.cursor = hoveredButton()?.on || hover ? 'pointer' : 'default';
  updateBackdrop({ dt, rank: t ? effective(t.g.pile) : 0, myTurn: !!(t ?? d ?? a)?.myTurn, pile: t ?? d ?? a ? layout.pile : null, ring: !!t, rail: layout.rail });
  render(shakeAmount());
}

document.body.appendChild(canvas);
initInput();
initOnline();
requestAnimationFrame(frame);

// Offline spielen und Mitteilungen. Den Service Worker erzeugt erst der Build, über http gibt es ihn nur auf localhost.
if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(e => console.warn('Kein Offline-Betrieb', e));

// Zugriff aus der Browserkonsole beim Entwickeln
if (process.env.NODE_ENV !== 'production') Object.assign(window, { SK: { app, size, layout, table, durakTable, arschlochTable } });
