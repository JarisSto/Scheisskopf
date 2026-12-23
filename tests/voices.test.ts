import { expect, test } from 'bun:test';
import { assignVoices } from '../src/client/table/voices.ts';

const seats = (...avatars: number[]) => avatars.map(avatar => ({ avatar }));

test('Standardrunde: vier Spieler, vier Stimmen passend zur Figur', () => {
  expect(assignVoices(seats(-1, 0, 1, 2))).toEqual([4, 1, 2, 3]);
});

test('Gleiche Wunschstimme: weicht aus, zuerst auf dasselbe Geschlecht', () => {
  expect(assignVoices(seats(0, 4, 1, 5))).toEqual([1, 3, 2, 4]);
});

test('Acht Spieler: jede Stimme genau zweimal', () => {
  expect(assignVoices(seats(-1, 0, 1, 2, 3, 4, 5, 6)).sort()).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
});
