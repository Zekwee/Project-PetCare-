import assert from 'node:assert/strict';
import { test } from 'node:test';

import { groupUpcoming, mergePages, recentSubtitle, splitScheduleWarnings, statusInfo, streakProgress, upcomingSummary } from './care.js';

test('mergePages flattens pages and drops duplicates that shifted between fetches', () => {
  const pages = [{ data: [{ id: 1 }, { id: 2 }] }, { data: [{ id: 2 }, { id: 3 }] }, undefined, { data: [{ id: 3 }, { id: 4 }] }];
  assert.deepEqual(
    mergePages(pages).map((i) => i.id),
    [1, 2, 3, 4],
  );
});

test('mergePages prefers the history key so a task and a feeding with the same id both stay', () => {
  const pages = [{ data: [{ key: 'task-1', id: 1 }, { key: 'feeding-1', id: 1 }] }];
  assert.equal(mergePages(pages).length, 2);
});

test('groupUpcoming orders groups overdue, today, later and omits empty ones', () => {
  const items = [
    { id: 1, group: 'later' },
    { id: 2, group: 'overdue' },
    { id: 3, group: 'later' },
  ];
  const sections = groupUpcoming(items);
  assert.deepEqual(
    sections.map((s) => [s.key, s.data.map((i) => i.id)]),
    [
      ['overdue', [2]],
      ['later', [1, 3]],
    ],
  );
  assert.deepEqual(groupUpcoming([]), []);
});

test('upcomingSummary reads naturally and handles no tasks', () => {
  assert.equal(upcomingSummary({ overdue: 1, today: 2, later: 0 }), '1 overdue · 2 today');
  assert.equal(upcomingSummary({ overdue: 0, today: 0, later: 0 }), 'All caught up');
  assert.equal(upcomingSummary(undefined), '');
});

test('statusInfo labels known statuses and falls back for unknown ones', () => {
  assert.deepEqual(statusInfo('missed'), { label: 'Missed', ok: false });
  assert.deepEqual(statusInfo('completed'), { label: 'Done', ok: true });
  assert.deepEqual(statusInfo('weird'), { label: 'weird', ok: true });
});

test('recentSubtitle shows the pet and who did it', () => {
  assert.equal(recentSubtitle({ pet_name: 'Browny', by: { name: 'Dad' }, status: 'completed' }), 'Browny · by Dad');
  assert.equal(recentSubtitle({ pet_name: 'Browny', by: null, status: 'missed' }), 'Browny · was due');
  assert.equal(recentSubtitle({ pet_name: null, by: null, status: 'fed' }), '');
});

test('streakProgress explains what is still needed today', () => {
  const periods = { morning: true, afternoon: false, evening: false };
  assert.equal(streakProgress({ count: 1, target: 3, qualified: false, periods }), '1 of 3 tasks today. Still needed: afternoon, evening.');
  assert.equal(streakProgress({ count: 3, target: 3, qualified: false, periods: { morning: true, afternoon: false, evening: true } }), '3 of 3 tasks today. Still needed: afternoon.');
  assert.equal(streakProgress({ count: 3, target: 3, qualified: true, periods: { morning: true, afternoon: true, evening: true } }), 'Today counts! 3 tasks done across the day.');
  assert.equal(streakProgress(undefined), '');
});

test('streakProgress never reports more than the target', () => {
  const text = streakProgress({ count: 7, target: 3, qualified: false, periods: { morning: true, afternoon: false, evening: false } });
  assert.match(text, /^3 of 3 tasks today/);
});

test('splitScheduleWarnings separates confirmations from tips and dedupes messages', () => {
  const results = [
    { warnings: [{ level: 'warning', message: 'Too close' }, { level: 'info', message: 'Add a birthdate' }], duplicates: 0, count: 1 },
    { warnings: [{ level: 'warning', message: 'Too close' }, { level: 'info', message: 'Add a birthdate' }], duplicates: 2, count: 3 },
  ];
  assert.deepEqual(splitScheduleWarnings(results), { warnings: ['Too close'], tips: ['Add a birthdate'], duplicates: 2, savable: 4 });
  assert.deepEqual(splitScheduleWarnings([]), { warnings: [], tips: [], duplicates: 0, savable: 0 });
});
