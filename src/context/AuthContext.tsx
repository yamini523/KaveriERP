import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiClient, registerUnauthorizedHandler, setAuthToken } from '../api/client';
import type { User } from '../types/erp';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
  setAuthenticatedSession: (accessToken: string, user: User) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  const logout = () => {
    setAuthToken(null);
    setUser(null);
  };

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null);
    });
  }, []);

  const setAuthenticatedSession = (accessToken: string, loggedUser: User) => {
    setAuthToken(accessToken);
    setUser(loggedUser);
  };

  const login = async (username: string, password: string): Promise<User> => {
    const { data } = await apiClient.post<{ access: string; refresh: string; user: User }>('/accounts/login/', {
      username,
      password,
    });
    setAuthenticatedSession(data.access, data.user);
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        logout,
        setAuthenticatedSession,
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
