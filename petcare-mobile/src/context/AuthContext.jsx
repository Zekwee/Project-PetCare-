import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { authApi, bootCache, dashboardApi, householdApi, notificationsApi, setUnauthorizedHandler, tokenStore } from '../services/api';
import { registerForPush, unregisterForPush } from '../services/push';

const AuthContext = createContext(null);

// Same conditional native require as AuthScreen — absent on web and in Expo Go.
const NativeSignin = Platform.OS === 'web' ? null : require('@react-native-google-signin/google-signin');

function compactDashboard(d) {
  if (!d) return null;
  return {
    household: d.household ?? null,
    xp: d.xp ?? null,
    streak: d.streak ? { days: d.streak.days, week: d.streak.week, today: d.streak.today } : null,
    counts: d.counts ?? { pets: 0, tasks_today: 0, upcoming_care: 0 },
    pets: (d.pets ?? []).slice(0, 5).map((p) => ({
      id: p.id,
      name: p.name,
      species: p.species,
      breed: p.breed,
      age_label: p.age_label,
      photo_url: p.photo_url,
      status: p.status,
      last_fed: p.last_fed,
    })),
    care: {
      counts: d.care?.counts ?? { overdue: 0, today: 0, upcoming: 0 },
      upcoming: (d.care?.upcoming ?? []).slice(0, 2),
      recent: (d.care?.recent ?? []).slice(0, 2),
    },
    upcoming_care: [],
  };
}

export function AuthProvider({ children }) {
  const qc = useQueryClient();
  const [state, setState] = useState({ status: 'loading', user: null, household: null, bootError: null });

  const signedOut = useCallback(() => {
    qc.clear();
    bootCache.remove();
    setState({ status: 'out', user: null, household: null, bootError: null });
  }, [qc]);

  const boot = useCallback(async () => {
    const [token, cached] = await Promise.all([tokenStore.get(), bootCache.get()]);
    if (!token) return setState({ status: 'out', user: null, household: null, bootError: null });

    // Instant optimistic boot from cached session + dashboard so HomeScreen mounts & lays out
    // all cards immediately behind the splash with zero network wait.
    if (cached?.dash && !qc.getQueryData(['dashboard'])) {
      qc.setQueryData(['dashboard'], cached.dash);
    }
    if (cached?.user) {
      const verified = cached.user?.email_verified !== false;
      setState({ status: verified ? 'in' : 'verify', user: cached.user, household: cached.household ?? null, bootError: null });
    }

    try {
      const [{ user, household }, dashData] = await Promise.all([
        authApi.me(),
        qc.fetchQuery({ queryKey: ['dashboard'], queryFn: () => dashboardApi.get().then((r) => r ?? null) }),
        qc.prefetchQuery({ queryKey: ['notifications'], queryFn: () => notificationsApi.list().then((r) => r ?? { data: [], unread: 0 }) }),
      ]);
      const verified = user?.email_verified !== false;
      setState({ status: verified ? 'in' : 'verify', user, household, bootError: null });
      bootCache.set({ user, household, dash: compactDashboard(dashData) });
      if (verified) registerForPush({ ask: false });
    } catch (e) {
      if (e.response?.status === 401) return signedOut();
      if (!cached?.user) setState({ status: 'error', user: null, household: null, bootError: e });
    }
  }, [qc, signedOut]);

  useEffect(() => {
    setUnauthorizedHandler(signedOut);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    boot();
  }, [boot, signedOut]);

  const startSession = useCallback(
    async ({ token, user, household }) => {
      await tokenStore.set(token);
      qc.clear();
      const verified = user?.email_verified !== false;
      bootCache.set({ user, household });
      if (verified) {
        const [dashData] = await Promise.all([
          qc.fetchQuery({ queryKey: ['dashboard'], queryFn: () => dashboardApi.get().then((r) => r ?? null) }),
          qc.prefetchQuery({ queryKey: ['notifications'], queryFn: () => notificationsApi.list().then((r) => r ?? { data: [], unread: 0 }) }),
        ]);
        bootCache.set({ user, household, dash: compactDashboard(dashData) });
      }
      setState({ status: verified ? 'in' : 'verify', user, household, bootError: null });
      if (verified) registerForPush();
    },
    [qc],
  );

  const value = useMemo(
    () => ({
      ...state,
      retry: () => {
        setState((s) => ({ ...s, status: 'loading' }));
        boot();
      },
      login: async (body) => startSession(await authApi.login(body)),
      register: async (body) => startSession(await authApi.register(body)),
      loginWithGoogle: async (idToken) => startSession(await authApi.google(idToken)),
      verifyEmail: async (code) => {
        const { user, household } = await authApi.verifyEmail(code);
        setState({ status: 'in', user, household, bootError: null });
        registerForPush();
      },
      resendVerification: () => authApi.resendVerification(),
      logout: async () => {
        // Sever the server→device push binding while the API token is still valid.
        try {
          await unregisterForPush();
        } catch {
          // best-effort; continue with logout
        }
        try {
          await authApi.logout();
        } catch {
          // token may already be invalid; sign out locally regardless
        }
        await tokenStore.remove();
        // Drop the Google provider session so the next device user must pick an account.
        try {
          await NativeSignin?.GoogleSignin.signOut();
        } catch {
          // native module unavailable or no Google session — ignore
        }
        signedOut();
      },
      switchHousehold: async (id) => {
        const household = await householdApi.switch(id);
        setState((s) => ({ ...s, household: household.data }));
        qc.invalidateQueries();
      },
      syncHousehold: (nextHousehold) => {
        if (!nextHousehold?.id) return;
        let changedId = false;
        setState((s) => {
          if (s.household?.id === nextHousehold.id && s.household?.name === nextHousehold.name) return s;
          changedId = s.household?.id !== nextHousehold.id;
          return { ...s, household: { ...s.household, ...nextHousehold } };
        });
        if (changedId) qc.invalidateQueries();
      },
      updateProfile: async (body) => {
        const { user, household } = await authApi.update(body);
        setState((s) => ({ ...s, user, household: household ?? s.household }));
        qc.invalidateQueries({ queryKey: ['members'] });
      },
      createHousehold: async (body) => {
        const household = await householdApi.create(body);
        setState((s) => ({ ...s, household: household.data }));
        qc.invalidateQueries();
      },
    }),
    [state, boot, startSession, signedOut, qc],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
