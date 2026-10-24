import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayRange, monthGrid, parseTime, parseTime12, toDateKey, weekOf } from './format.js';

test('toDateKey uses the local calendar day, not UTC', () => {
  assert.equal(toDateKey(new Date(2026, 9, 11, 0, 30)), '2026-10-11');
  assert.equal(toDateKey(new Date(2026, 9, 11, 23, 59)), '2026-10-11');
});

test('dayRange covers exactly the local day', () => {
  const { from, to } = dayRange(new Date(2026, 9, 11, 15, 45));
  const start = new Date(from);
  const end = new Date(to);
  assert.equal(toDateKey(start), '2026-10-11');
  assert.equal(toDateKey(end), '2026-10-11');
  assert.deepEqual([start.getHours(), start.getMinutes()], [0, 0]);
  assert.deepEqual([end.getHours(), end.getMinutes(), end.getSeconds()], [23, 59, 59]);
});

test('weekOf returns Monday to Sunday and contains the given day', () => {
  const week = weekOf(new Date(2026, 9, 11));
  assert.equal(week.length, 7);
  assert.equal(week[0].getDay(), 1);
  assert.equal(week[6].getDay(), 0);
  assert.ok(week.some((d) => toDateKey(d) === '2026-10-11'));
});

test('parseTime accepts valid 24h times and rejects bad input', () => {
  assert.deepEqual(parseTime('18:30'), { h: 18, min: 30 });
  assert.deepEqual(parseTime(' 7:05 '), { h: 7, min: 5 });
  for (const bad of ['24:00', '12:60', 'abc', '', '1830', '12:5']) assert.equal(parseTime(bad), null, bad);
});

test('parseTime12 converts 12-hour times to 24-hour', () => {
  assert.deepEqual(parseTime12('6:30', 'PM'), { h: 18, min: 30 });
  assert.deepEqual(parseTime12('12:05', 'AM'), { h: 0, min: 5 });
  assert.deepEqual(parseTime12('12:00', 'PM'), { h: 12, min: 0 });
  for (const bad of ['0:30', '13:00', '5:60', 'abc']) assert.equal(parseTime12(bad, 'AM'), null, bad);
});

test('monthGrid builds Monday-to-Sunday weeks covering the entire month', () => {
  const weeks = monthGrid(new Date(2026, 9, 24));
  assert.ok(weeks.length >= 4 && weeks.length <= 6);
  for (const w of weeks) {
    assert.equal(w.length, 7);
    assert.equal(w[0].getDay(), 1);
    assert.equal(w[6].getDay(), 0);
  }
  const flatKeys = weeks.flat().map(toDateKey);
  assert.ok(flatKeys.includes('2026-10-01'));
  assert.ok(flatKeys.includes('2026-10-31'));
});

