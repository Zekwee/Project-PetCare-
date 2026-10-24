export const UPCOMING_GROUPS = [
  { key: 'overdue', title: 'Overdue' },
  { key: 'today', title: 'Today' },
  { key: 'later', title: 'Coming up' },
];

/** Flattens infinite-query pages and drops items that appear twice (pages can shift between fetches). */
export const mergePages = (pages = [], keyOf = (item) => item.key ?? item.id) => {
  const seen = new Set();
  const out = [];
  pages.forEach((page) =>
    (page?.data ?? []).forEach((item) => {
      const key = keyOf(item);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(item);
    }),
  );
  return out;
};

/** Sections for the Upcoming list; empty groups are left out. */
export const groupUpcoming = (items = []) =>
  UPCOMING_GROUPS.map(({ key, title }) => ({ key, title, data: items.filter((i) => i.group === key) })).filter((s) => s.data.length);

export const upcomingSummary = (counts) => {
  if (!counts) return '';
  const parts = [
    counts.overdue ? `${counts.overdue} overdue` : null,
    counts.today ? `${counts.today} today` : null,
    counts.later ? `${counts.later} coming up` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'All caught up';
};

export const RECENT_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'tasks', label: 'Tasks' },
  { key: 'feedings', label: 'Feedings' },
  { key: 'missed', label: 'Missed' },
];

const STATUS = {
  completed: { label: 'Done', ok: true },
  fed: { label: 'Fed', ok: true },
  missed: { label: 'Missed', ok: false },
  overdue: { label: 'Overdue', ok: false },
  upcoming: { label: 'Upcoming', ok: true },
};

export const statusInfo = (status) => STATUS[status] ?? { label: status ?? '', ok: true };

/** One-line description of a history row, e.g. "Browny · by Dad". */
export const recentSubtitle = (item) => {
  const who = item.by?.name ? `by ${item.by.name}` : null;
  const missed = item.status === 'missed' ? 'was due' : null;
  return [item.pet_name, who ?? missed].filter(Boolean).join(' · ');
};

/** "2 of 3 tasks today. Still needed: afternoon, evening." */
export const streakProgress = (today) => {
  if (!today) return '';
  const missing = Object.entries(today.periods ?? {})
    .filter(([, done]) => !done)
    .map(([name]) => name);
  if (today.qualified) return `Today counts! ${today.count} tasks done across the day.`;
  const base = `${Math.min(today.count, today.target)} of ${today.target} tasks today`;
  if (!missing.length) return `${base}. Almost there, one more task.`;
  return `${base}. Still needed: ${missing.join(', ')}.`;
};

/** Splits server schedule guidance into what needs confirmation and what is just a reminder. */
export const splitScheduleWarnings = (results = []) => {
  const all = results.flatMap((r) => r?.warnings ?? []);
  const unique = (list) => [...new Set(list.map((w) => w.message))];
  return {
    warnings: unique(all.filter((w) => w.level === 'warning')),
    tips: unique(all.filter((w) => w.level !== 'warning')),
    duplicates: results.reduce((sum, r) => sum + (r?.duplicates ?? 0), 0),
    savable: results.reduce((sum, r) => sum + (r?.count ?? 0), 0),
  };
};
