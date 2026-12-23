import { app, watching } from './app.ts';
import { play, unlockAudio } from './audio.ts';
import { changeSetting, clickCard, layArschloch, layDurak, laySelection, openOverlay } from './controller.ts';
import { canvas, size } from './render/stage.ts';
import { hoveredButton, mainButton, mouse, spaceButton } from './render/widgets.ts';
import { overDurakTable } from './ui/durakHud.ts';
import { closeEmotes } from './ui/emotes.ts';
import { settings } from './settings.ts';
import { hoveredArschlochCard } from './table/arschlochCards.ts';
import { hoveredCard } from './table/cards.ts';
import { hoveredDurakCard } from './table/durakCards.ts';
import { layout } from './table/layout.ts';

function track(e: PointerEvent): void {
  mouse.x = (e.clientX * size.dpr) / size.scale;
  mouse.y = (e.clientY * size.dpr) / size.scale;
}

export function initInput(): void {
  canvas.addEventListener('pointermove', track);
  canvas.addEventListener('pointerleave', () => { mouse.x = mouse.y = -99; });
  canvas.addEventListener('pointerdown', e => {
    track(e); unlockAudio();
    const b = hoveredButton();
    if (b) { if (b.on) { play('karte-waehlen'); b.fn(); } else play('ungueltig'); return; }
    closeEmotes();
    const card = hoveredCard() ?? hoveredDurakCard() ?? hoveredArschlochCard();
    if (card) { clickCard(card.id, card.zone, card.slot); return; }
    if (app.view?.status !== 'game' || app.overlay || watching(app.view)) return;
    const { x, y } = layout.pile;
    if (app.view.mode === 'durak') { if (overDurakTable(mouse.x, mouse.y)) layDurak(); }
    else if (Math.abs(mouse.x - x) < 60 && Math.abs(mouse.y - y) < 42) { if (app.view.mode === 'arschloch') layArschloch(); else laySelection(); }
  });
  window.addEventListener('keydown', e => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === 'Escape') { closeEmotes(); if (app.overlay) openOverlay(null); else if (app.view) app.sel = []; else app.screen = app.screen === 'games' ? 'online' : 'menu'; }
    else if (e.key === 'm') changeSetting('sound', !settings.sound);
    else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); unlockAudio(); (e.key === ' ' ? spaceButton() : mainButton())?.fn(); }
  });
}
