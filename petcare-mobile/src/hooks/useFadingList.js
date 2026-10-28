import { useCallback, useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { useReducedMotion } from '../components/ui';

const signature = (items) => items.map((i) => i.key).join('|');

/**
 * Keeps rows that just disappeared from `items` around (flagged `leaving`) so they can fade out.
 * Tracking only happens while `active` (panel open); otherwise removals are applied instantly.
 */
export default function useFadingList(items, active) {
  const reduced = useReducedMotion();
  const [state, setState] = useState({ prev: items, sig: signature(items), leaving: [] });
  const sig = signature(items);

  if (sig !== state.sig || (!active && state.leaving.length)) {
    const keys = new Set(items.map((i) => i.key));
    const removed = active ? state.prev.map((item, index) => ({ item, index })).filter((r) => !keys.has(r.item.key)) : [];
    const kept = active ? state.leaving.filter((l) => !keys.has(l.item.key) && !removed.some((r) => r.item.key === l.item.key)) : [];
    setState({ prev: items, sig, leaving: [...kept, ...removed] });
  }

  const done = useCallback(
    (key) => {
      if (!reduced) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setState((s) => ({ ...s, leaving: s.leaving.filter((l) => l.item.key !== key) }));
    },
    [reduced],
  );

  const rows = items.map((item) => ({ ...item, leaving: false }));
  [...state.leaving]
    .sort((a, b) => a.index - b.index)
    .forEach((l) => rows.splice(Math.min(l.index, rows.length), 0, { ...l.item, leaving: true }));

  return [rows, done];
}
