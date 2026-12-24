import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getCurrentUser, loginUser, logoutUser, registerUser, type AuthUser } from '../services/api';
import {
  LocalProjectRepository,
  RemoteProjectRepository,
  type ProjectRepository,
} from '../services/ProjectRepository';

export type AuthMode = 'loading' | 'remote' | 'local' | 'unauthenticated';

interface AuthContextValue {
  mode: AuthMode;
  user: AuthUser | null;
  repo: ProjectRepository;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  logout: () => Promise<void>;
  enterOfflineMode: () => void;
  exitOfflineMode: () => void;
}

const OFFLINE_FLAG_KEY = 'homestudio:offline-mode';
const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<AuthMode>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  const remoteRepo = useMemo(() => new RemoteProjectRepository(), []);
  const localRepo = useMemo(() => new LocalProjectRepository(), []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      if (window.sessionStorage.getItem(OFFLINE_FLAG_KEY) === '1') {
        if (active) setMode('local');
        return;
      }
      try {
        const me = await getCurrentUser();
        if (!active) return;
        if (me) {
          setUser(me);
          setMode('remote');
        } else {
          setMode('unauthenticated');
        }
      } catch {
        // Backend unreachable -> stay unauthenticated so user can retry or click Continue offline
        if (active) setMode('unauthenticated');
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const me = await loginUser(email, password);
    window.sessionStorage.removeItem(OFFLINE_FLAG_KEY);
    setUser(me);
    setMode('remote');
  }, []);

  const register = useCallback(async (email: string, password: string, displayName: string) => {
    const me = await registerUser(email, password, displayName);
    window.sessionStorage.removeItem(OFFLINE_FLAG_KEY);
    setUser(me);
    setMode('remote');
  }, []);

  const logout = useCallback(async () => {
    if (mode === 'remote') {
      await logoutUser().catch(() => {});
    }
    window.sessionStorage.removeItem(OFFLINE_FLAG_KEY);
    setUser(null);
    setMode('unauthenticated');
  }, [mode]);

  const enterOfflineMode = useCallback(() => {
    window.sessionStorage.setItem(OFFLINE_FLAG_KEY, '1');
    setUser(null);
    setMode('local');
  }, []);

  const exitOfflineMode = useCallback(() => {
    window.sessionStorage.removeItem(OFFLINE_FLAG_KEY);
    setMode('unauthenticated');
  }, []);

  const repo: ProjectRepository = mode === 'remote' ? remoteRepo : localRepo;

  const value = useMemo<AuthContextValue>(
    () => ({ mode, user, repo, login, register, logout, enterOfflineMode, exitOfflineMode }),
    [mode, user, repo, login, register, logout, enterOfflineMode, exitOfflineMode],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
