import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, TOKEN_KEY, USER_KEY } from '../lib/api';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(readStoredUser);
  const [permissions, setPermissions] = useState(() => readStoredUser()?.permissions || {});
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      if (!localStorage.getItem(TOKEN_KEY)) {
        setLoading(false);
        return;
      }
      try {
        const response = await api.get('/auth/me');
        if (!active) return;
        setUser(response.data.data.user);
        setPermissions(response.data.data.permissions || {});
        localStorage.setItem(USER_KEY, JSON.stringify(response.data.data.user));
      } catch {
        if (!active) return;
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        setToken(null);
        setUser(null);
        setPermissions({});
      } finally {
        if (active) setLoading(false);
      }
    }
    bootstrap();
    return () => { active = false; };
  }, []);

  const login = useCallback(async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    const { token: nextToken, user: nextUser, permissions: nextPermissions } = response.data.data;
    localStorage.setItem(TOKEN_KEY, nextToken);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
    setPermissions(nextPermissions || {});
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Local session is cleared regardless of network state.
    }
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
    setPermissions({});
  }, []);

  const refresh = useCallback(async () => {
    const response = await api.get('/auth/me');
    setUser(response.data.data.user);
    setPermissions(response.data.data.permissions || {});
    localStorage.setItem(USER_KEY, JSON.stringify(response.data.data.user));
  }, []);

  const can = useCallback((module, action = 'view') => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return Boolean(permissions?.[module]?.[action]);
  }, [permissions, user]);

  const value = useMemo(() => ({
    token, user, permissions, loading, login, logout, refresh, can,
  }), [token, user, permissions, loading, login, logout, refresh, can]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
