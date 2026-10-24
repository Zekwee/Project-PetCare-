import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { authApi, householdApi, setUnauthorizedHandler, tokenStore } from '../services/api';
import { registerForPush } from '../services/push';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const qc = useQueryClient();
  const [state, setState] = useState({ status: 'loading', user: null, household: null, bootError: null });

  const signedOut = useCallback(() => {
    qc.clear();
    setState({ status: 'out', user: null, household: null, bootError: null });
  }, [qc]);

  const boot = useCallback(async () => {
    const token = await tokenStore.get();
    if (!token) return setState({ status: 'out', user: null, household: null, bootError: null });
    try {
      const { user, household } = await authApi.me();
      const verified = user?.email_verified !== false;
      setState({ status: verified ? 'in' : 'verify', user, household, bootError: null });
      if (verified) registerForPush({ ask: false });
    } catch (e) {
      if (e.response?.status === 401) return signedOut();
      setState({ status: 'error', user: null, household: null, bootError: e });
    }
  }, [signedOut]);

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
        try {
          await authApi.logout();
        } catch {
          // token may already be invalid; sign out locally regardless
        }
        await tokenStore.remove();
        signedOut();
      },
      switchHousehold: async (id) => {
        const household = await householdApi.switch(id);
        setState((s) => ({ ...s, household: household.data }));
        qc.invalidateQueries();
      },
      syncHousehold: (nextHousehold) => {
        if (!nextHousehold?.id) return;
        setState((s) => {
          if (s.household?.id === nextHousehold.id && s.household?.name === nextHousehold.name) return s;
          return { ...s, household: { ...s.household, ...nextHousehold } };
        });
        qc.invalidateQueries();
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
