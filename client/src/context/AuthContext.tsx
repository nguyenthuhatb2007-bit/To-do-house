import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type RewardCaps, type UserProfile } from '../api/client';

interface AuthContextValue {
  user: UserProfile | null;
  caps: RewardCaps | null;
  loading: boolean;
  refreshMe: () => Promise<void>;
  logout: () => Promise<void>;
  patchLocalUser: (patch: Partial<UserProfile>) => void;
  setLocalCaps: (caps: RewardCaps) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [caps, setCaps] = useState<RewardCaps | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const data = await api.auth.me();
      setUser(data.user);
      setCaps(data.caps);
    } catch {
      setUser(null);
      setCaps(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } finally {
      setUser(null);
      setCaps(null);
    }
  }, []);

  const patchLocalUser = useCallback((patch: Partial<UserProfile>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const setLocalCaps = useCallback((nextCaps: RewardCaps) => {
    setCaps(nextCaps);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, caps, loading, refreshMe, logout, patchLocalUser, setLocalCaps }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
