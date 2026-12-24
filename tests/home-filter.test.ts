import { expect, test } from 'vitest';
import { NO_FILTER, filtering, passes } from '../src/ui/HomeFilter';

const now = new Date(2026, 11, 24, 15, 0).getTime(), at = (d: number, h = 12, y = 2026) => new Date(y, 11, d, h).getTime();
const on = (f: object, t: number, who = 'Ben') => passes({ ...NO_FILTER, ...f }, t, who, now);

test('date: whole days, counted with today', () => {
  expect([on({ date: 'today' }, at(24, 0)), on({ date: 'today' }, at(23, 23))]).toEqual([true, false]);
  expect([on({ date: '7' }, at(18, 0)), on({ date: '7' }, at(17, 23))]).toEqual([true, false]);
  expect([on({ date: 'day', day: '2026-12-20' }, at(20, 23)), on({ date: 'day', day: '2026-12-20' }, at(21, 0))]).toEqual([true, false]);
});
test('year and author, together with the date', () => {
  expect([on({ year: '2025' }, at(24, 12, 2025)), on({ year: '2025' }, at(24))]).toEqual([true, false]);
  expect([on({ author: 'Ben' }, at(24)), on({ author: 'Ana' }, at(24)), on({ author: 'Ben', year: '2025' }, at(24))]).toEqual([true, false, false]);
});
test('no filter, or a day not chosen yet, hides nothing', () => {
  expect([on({}, 0), on({ date: 'day' }, 0)]).toEqual([true, true]);
  expect([filtering(NO_FILTER), filtering({ ...NO_FILTER, date: 'day' }), filtering({ ...NO_FILTER, year: '2026' })]).toEqual([false, false, true]);
});
