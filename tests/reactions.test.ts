import { expect, test } from 'bun:test';
import { POSES } from '../src/client/render/poses.ts';
import { freeSlot, guestAvatar } from '../src/client/table/guests.ts';
import { reactionsTo } from '../src/client/table/reactions.ts';
import { assignVoices } from '../src/client/table/voices.ts';

const seats = [{ bot: false }, { bot: true }, { bot: true }];

test('Bots werden wütend, wenn sie aufnehmen müssen, und der nächste lacht sie aus', () => {
  expect(reactionsTo({ type: 'take', seat: 1, count: 5 }, seats)).toEqual([{ seat: 1, emote: 'wuetend' }, { seat: 2, emote: 'auslachen' }]);
  expect(reactionsTo({ type: 'pickUp', seat: 2, count: 5, finished: [] }, seats)).toEqual([{ seat: 2, emote: 'wuetend' }, { seat: 1, emote: 'auslachen' }]);
});

test('Bots stoßen an, wenn sie fertig sind, in jedem Spiel', () => {
  expect(reactionsTo({ type: 'lay', seat: 1, count: 1, r: 5, first: false, done: true }, seats)).toEqual([{ seat: 1, emote: 'prost' }]);
  expect(reactionsTo({ type: 'beaten', seat: 0, count: 2, finished: [1, 2] }, seats)).toEqual([{ seat: 1, emote: 'prost' }, { seat: 2, emote: 'prost' }]);
});

test('Menschen reagieren nicht von selbst', () => {
  expect(reactionsTo({ type: 'take', seat: 0, count: 5 }, seats)).toEqual([{ seat: 1, emote: 'auslachen' }]);
  expect(reactionsTo({ type: 'take', seat: 0, count: 5 }, [{ bot: false }, { bot: false }])).toEqual([]);
  expect(reactionsTo({ type: 'beaten', seat: 0, count: 2, finished: [0] }, seats)).toEqual([]);
});

test('Gegen Bots spricht jede Figur mit einer passenden Stimme', () => {
  // Uschi, Rosi und Elke haben Frauenstimmen (2 und 4), die anderen Männerstimmen
  for (let n = 1; n <= 7; n++) {
    const voices = assignVoices([-1, 0, 1, 2, 3, 4, 5, 6].slice(0, n + 1).map(avatar => ({ avatar }))).slice(1);
    voices.forEach((v, avatar) => expect(v % 2 === 0).toBe([1, 3, 5].includes(avatar)));
  }
});

test('Zu jedem Emote gibt es das Geräusch und den Spruch in allen vier Stimmen', async () => {
  for (const emote of Object.keys(POSES)) for (const name of [`emote-${emote}`, ...[1, 2, 3, 4].map(v => `spruch-${emote}-${v}`)]) {
    expect([name, await Bun.file(`${import.meta.dir}/../src/client/sounds/${name}.mp3`).exists()]).toEqual([name, true]);
  }
});

test('Zuschauer bekommen immer dieselbe Figur und einen freien Stehplatz', () => {
  for (const name of ['Tom', 'Jörg', 'A. B-9', 'Zwölf Zeiche']) {
    expect(guestAvatar(name)).toBe(guestAvatar(name));
    expect([0, 1, 2, 3, 4, 5, 6]).toContain(guestAvatar(name));
  }
  expect(freeSlot(new Map([[0, { start: 1 }], [2, { start: 1 }]]), 2)).toBe(-1);
  expect(freeSlot(new Map([[-1, { start: 1 }]]), 2)).toBe(-2);
  expect(freeSlot(new Map([[-1, { start: 5 }], [-2, { start: 3 }]]), 2)).toBe(-2);
});

test('Der Server kennt jedes Emote', async () => {
  const go = await Bun.file(`${import.meta.dir}/../server/lobby/hub.go`).text(), list = go.match(/var emotes = \[\]string\{(.*)\}/)![1]!;
  expect(list.split(',').map(s => JSON.parse(s)).sort()).toEqual(Object.keys(POSES).sort());
});
