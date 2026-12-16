import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  apiFetch,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  saveTokens,
} from '../lib/api';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  loginWithGoogleToken: (idToken: string) => Promise<void>;
  register: (payload: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    isDisplayPartner: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!getAccessToken() && !getRefreshToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: User }>('/api/v1/auth/me');
      setUser(data.user);
    } catch {
      clearTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (identifier: string, password: string) => {
    const data = await apiFetch<{
      user: User;
      accessToken: string;
      refreshToken: string;
    }>('/api/v1/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ identifier, password }),
    });
    saveTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
  }, []);

  const loginWithGoogleToken = useCallback(async (idToken: string) => {
    const data = await apiFetch<{
      user: User;
      accessToken: string;
      refreshToken: string;
    }>('/api/v1/auth/firebase', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ idToken }),
    });
    saveTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
  }, []);

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      phone?: string;
      password: string;
      isDisplayPartner: boolean;
    }) => {
      const data = await apiFetch<{
        user: User;
        accessToken: string;
        refreshToken: string;
      }>('/api/v1/auth/register', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify(payload),
      });
      saveTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
    },
    []
  );

  const logout = useCallback(async () => {
    const refreshToken = getRefreshToken();
    try {
      if (refreshToken) {
        await apiFetch('/api/v1/auth/logout', {
          method: 'POST',
          skipAuth: true,
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // Ignore logout network errors
    } finally {
      clearTokens();
      setUser(null);
    }
  }, []);

  const isSuperAdmin = Boolean(user?.roles.includes('SUPER_ADMIN'));
  const isAdmin = Boolean(isSuperAdmin || user?.roles.includes('ADMIN'));

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin,
        isSuperAdmin,
        login,
        loginWithGoogleToken,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
