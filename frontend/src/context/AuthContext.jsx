import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  setUnauthorizedHandler,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '../services/api';
import { fetchCurrentUser, loginAccount, registerAccount } from '../services/authService';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const toast = useToast();
  const [token, setToken] = useState(readStoredToken);
  const [user, setUser] = useState(readStoredUser);
  const [isInitializing, setIsInitializing] = useState(() => Boolean(readStoredToken()));

  const clearSession = useCallback(() => {
    setToken(null);
    setUser(null);
    try {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const persistSession = useCallback((nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    try {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((message) => {
      clearSession();
      toast.warning(message || 'Your session has expired. Please sign in again.', 'Session Expired');
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession, toast]);

  useEffect(() => {
    let cancelled = false;

    async function verifySession() {
      const currentToken = readStoredToken();
      if (!currentToken) {
        setIsInitializing(false);
        return;
      }

      try {
        const verifiedUser = await fetchCurrentUser();
        if (!cancelled) {
          persistSession(currentToken, verifiedUser);
        }
      } catch {
        if (!cancelled) {
          clearSession();
        }
      } finally {
        if (!cancelled) {
          setIsInitializing(false);
        }
      }
    }

    verifySession();
    return () => {
      cancelled = true;
    };
  }, [clearSession, persistSession]);

  const login = useCallback(
    async (credentials) => {
      const data = await loginAccount(credentials);
      persistSession(data.access_token, data.user);
      return data.user;
    },
    [persistSession],
  );

  const register = useCallback(
    async (payload) => {
      const data = await registerAccount(payload);
      persistSession(data.access_token, data.user);
      return data.user;
    },
    [persistSession],
  );

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isInitializing,
      isOrganiser: user?.role === 'organiser',
      login,
      register,
      logout,
    }),
    [user, token, isInitializing, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
