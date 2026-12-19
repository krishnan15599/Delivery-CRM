import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import type { User, UserRole } from '../types/auth';
import { authService, isGuestSession } from '../services/authService';
import api from '../services/api';
import { API_ENDPOINTS } from '../constants/endpoints';

export interface AuthContextType {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isGuest: boolean;
  login: (email: string, password?: string) => Promise<User>;
  loginAsGuest: () => User;
  logout: () => void;
  updatePreferredLanguage: (preferredLanguage: string) => Promise<void>;
  hasRole: (allowedRoles: UserRole[]) => boolean;
  canAccessRoute: (pathname: string) => boolean;
  getDefaultRoute: () => string;
}

export const getDefaultRouteForRole = (role?: UserRole | null): string => {
  switch (role) {
    case 'SuperAdmin':
      return '/platform';
    case 'Agent':
      return '/deliveries';
    case 'Manager':
    case 'Admin':
      return '/dashboard';
    default:
      return '/login';
  }
};

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Route access matrix by role
export const ROLE_ROUTE_PERMISSIONS: Record<UserRole, string[]> = {
  SuperAdmin: ['/platform'],
  Admin: [
    '/dashboard',
    '/customers',
    '/deliveries',
    '/agents',
    '/live-map',
    '/collections',
    '/chat',
    '/notifications',
    '/reports',
    '/settings',
    '/components',
  ],
  Manager: [
    '/dashboard',
    '/customers',
    '/deliveries',
    '/agents',
    '/live-map',
    '/chat',
    '/notifications',
    '/reports',
    '/settings',
  ],
  Agent: [
    '/deliveries',
    '/chat',
    '/notifications',
  ],
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const token = authService.getStoredToken();
    if (!token) return null;
    return authService.getStoredUser();
  });
  const [isLoading, setIsLoading] = useState(false);

  const isAuthenticated = Boolean(user && authService.getStoredToken());
  const isGuest = Boolean(user?.isGuest || isGuestSession());
  const role: UserRole | null = user?.role || null;

  useEffect(() => {
    const token = authService.getStoredToken();
    if (token) {
      authService.getMe().then((me) => {
        if (me) setUser(me);
      });
    }
  }, []);

  const login = useCallback(async (email: string, password?: string): Promise<User> => {
    setIsLoading(true);
    try {
      const res = await authService.login(email, password);
      setUser(res.user);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loginAsGuest = useCallback((): User => {
    const res = authService.loginAsGuest();
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
  }, []);

  const updatePreferredLanguage = useCallback(async (preferredLanguage: string) => {
    if (isGuestSession()) {
      setUser((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, preferredLanguage };
        localStorage.setItem('delivery_crm_auth_user', JSON.stringify(updated));
        return updated;
      });
      return;
    }

    const { data } = await api.patch<{
      success: boolean;
      data: { preferredLanguage: string };
    }>(API_ENDPOINTS.PROFILES.MY_LANGUAGE, { preferredLanguage });

    const savedLanguage = data?.data?.preferredLanguage || preferredLanguage;
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, preferredLanguage: savedLanguage };
      localStorage.setItem('delivery_crm_auth_user', JSON.stringify(updated));
      return updated;
    });
  }, []);


  const hasRole = useCallback(
    (allowedRoles: UserRole[]): boolean => {
      if (!user) return false;
      return allowedRoles.includes(user.role);
    },
    [user]
  );

  const canAccessRoute = useCallback(
    (pathname: string): boolean => {
      if (!user) return false;
      const allowed = ROLE_ROUTE_PERMISSIONS[user.role] || [];
      return allowed.some((route) => pathname.startsWith(route));
    },
    [user]
  );

  const getDefaultRoute = useCallback((): string => {
    return getDefaultRouteForRole(role);
  }, [role]);

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        isAuthenticated,
        isLoading,
        isGuest,
        login,
        loginAsGuest,
        logout,
        updatePreferredLanguage,
        hasRole,
        canAccessRoute,
        getDefaultRoute,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
