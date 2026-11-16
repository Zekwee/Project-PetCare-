import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { assistantApi, careApi, dashboardApi, errorMessage, householdApi, notificationsApi, petApi, prefsApi, rewardsApi, taskApi } from '../services/api';
import { mergePages } from '../utils/care';
import { notify } from '../utils/dialog';

const POLL_MS = 20000;
const STALE_MS = 10000;

/** Inactive tabs are frozen by `freezeOnBlur` on the Tab Navigator, so polling can stay static without per-switch focus listener churn. */
const usePolling = (ms = POLL_MS) => ms;

export const useDashboard = () => useQuery({ queryKey: ['dashboard'], staleTime: STALE_MS, refetchInterval: usePolling(), queryFn: () => dashboardApi.get().then((r) => r ?? null) });
export const useRewards = () => useQuery({ queryKey: ['rewards'], queryFn: () => rewardsApi.get().then((r) => r ?? null) });
export const usePets = () => useQuery({ queryKey: ['pets'], staleTime: STALE_MS, refetchInterval: usePolling(), queryFn: () => petApi.list().then((r) => r?.data ?? []) });
export const usePet = (id) => useQuery({ queryKey: ['pet', id], queryFn: () => petApi.get(id).then((r) => r?.data ?? null), enabled: !!id });
export const useRecords = (petId) =>
  useQuery({ queryKey: ['records', petId], queryFn: () => petApi.records(petId).then((r) => r?.data ?? []), enabled: !!petId });
export const useTasks = (params, { enabled = true } = {}) =>
  useQuery({ queryKey: ['tasks', params], enabled, refetchInterval: usePolling(), queryFn: () => taskApi.list(params).then((r) => r?.data ?? []) });
export const useHouseholds = () => useQuery({ queryKey: ['households'], queryFn: () => householdApi.list().then((r) => r ?? { data: [] }) });
export const useMembers = () => useQuery({ queryKey: ['members'], refetchInterval: usePolling(), queryFn: () => householdApi.members().then((r) => r?.data ?? []) });
export const usePrefs = () => useQuery({ queryKey: ['prefs'], queryFn: () => prefsApi.get().then((r) => r ?? {}) });
export const useNotifications = () => useQuery({ queryKey: ['notifications'], refetchInterval: usePolling(), queryFn: () => notificationsApi.list().then((r) => r ?? { data: [], unread: 0 }) });
export const useConversations = (enabled = true) => useQuery({ queryKey: ['assistant-conversations'], enabled, queryFn: () => assistantApi.conversations().then((r) => r ?? []) });

const useCareFeed = (kind, params, { enabled = true } = {}) => {
  const polling = usePolling();
  const query = useInfiniteQuery({
    queryKey: [`care-${kind}`, params],
    enabled,
    refetchInterval: polling,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => careApi[kind]({ ...params, page: pageParam }).then((r) => r ?? { data: [], has_more: false, page: pageParam }),
    getNextPageParam: (last) => (last?.has_more ? last.page + 1 : undefined),
  });
  const first = query.data?.pages?.[0];
  return { ...query, items: mergePages(query.data?.pages), counts: first?.counts, records: first?.records ?? [] };
};

export const useUpcomingCare = (params, options) => useCareFeed('upcoming', params, options);
export const useRecentCare = (params, options) => useCareFeed('recent', params, options);

const DATA_KEYS = ['dashboard', 'pets', 'pet', 'tasks', 'records', 'rewards', 'notifications', 'care-upcoming', 'care-recent', 'members', 'households'];

export const refreshData = (qc) => qc.invalidateQueries({ predicate: (q) => DATA_KEYS.includes(q.queryKey[0]) });

export const useRefreshAll = () => {
  const qc = useQueryClient();
  return () => refreshData(qc);
};

export const useCompleteTask = () => {
  const qc = useQueryClient();
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: (id) => taskApi.complete(id),
    onMutate: (id) => {
      const nowIso = new Date().toISOString();
      qc.cancelQueries({ queryKey: ['tasks'] });
      const snapshots = qc.getQueriesData({ queryKey: ['tasks'] });
      qc.setQueriesData({ queryKey: ['tasks'] }, (old) => {
        if (Array.isArray(old)) {
          return old.map((t) => (t.id === id ? { ...t, completed_at: nowIso } : t));
        }
        if (Array.isArray(old?.data)) {
          return { ...old, data: old.data.map((t) => (t.id === id ? { ...t, completed_at: nowIso } : t)) };
        }
        return old;
      });
      return { snapshots };
    },
    onError: (e, _id, ctx) => {
      ctx?.snapshots?.forEach(([key, data]) => qc.setQueryData(key, data));
      notify('Could not complete task', errorMessage(e), 'error');
    },
    onSettled: refresh,
  });
};

export const useUpdatePrefs = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: prefsApi.update,
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ['prefs'] });
      const previous = qc.getQueryData(['prefs']);
      qc.setQueryData(['prefs'], { ...previous, ...patch });
      return { previous };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(['prefs'], ctx.previous),
    onSettled: () => qc.invalidateQueries({ queryKey: ['prefs'] }),
  });
};
