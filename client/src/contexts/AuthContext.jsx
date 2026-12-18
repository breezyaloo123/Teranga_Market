import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { fetchCurrentUser, login as loginRequest, register as registerRequest } from '../services/authService.js';

const AUTH_STORAGE_KEY = 'teranga-market-session';

export const AuthContext = createContext(null);

function readStoredSession() {
  try {
    const storedSession = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!storedSession) return null;

    const session = JSON.parse(storedSession);
    if (!session?.accessToken || !session?.user) return null;
    return session;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readStoredSession);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const persistSession = useCallback((nextSession) => {
    setSession(nextSession);

    try {
      if (nextSession) {
        window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextSession));
      } else {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // La session reste utilisable en mémoire si localStorage est indisponible.
    }
  }, []);

  useEffect(() => {
    if (!session?.accessToken) {
      setIsCheckingSession(false);
      return undefined;
    }

    let isCancelled = false;

    fetchCurrentUser(session.accessToken)
      .then((user) => {
        if (!isCancelled) persistSession({ ...session, user });
      })
      .catch(() => {
        if (!isCancelled) persistSession(null);
      })
      .finally(() => {
        if (!isCancelled) setIsCheckingSession(false);
      });

    return () => {
      isCancelled = true;
    };
  }, []); // La vérification est volontairement effectuée une seule fois au chargement.

  const login = useCallback(async (email, password) => {
    const nextSession = await loginRequest(email, password);
    persistSession(nextSession);
    return nextSession;
  }, [persistSession]);

  const register = useCallback(async (email, password) => {
    const nextSession = await registerRequest(email, password);
    persistSession(nextSession);
    return nextSession;
  }, [persistSession]);

  const logout = useCallback(() => persistSession(null), [persistSession]);

  const value = useMemo(() => ({
    accessToken: session?.accessToken ?? null,
    user: session?.user ?? null,
    isAuthenticated: Boolean(session?.accessToken),
    isCheckingSession,
    login,
    register,
    logout,
  }), [isCheckingSession, login, logout, register, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
