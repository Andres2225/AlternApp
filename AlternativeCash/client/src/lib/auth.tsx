import { createContext, useContext, useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "./queryClient";
import { useLocation } from "wouter";

interface User {
  id: number;
  email: string;
  name: string;
  enrollmentNumber: string;
  userType: string;
  balance: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const { data: user, isLoading, refetch } = useQuery<User | null>({
    queryKey: ["/api/auth/me"],
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }) => {
      const response = await apiRequest("POST", "/api/auth/login", { email, password });
      return response.json();
    },
    onSuccess: (userData) => {
      queryClient.setQueryData(["/api/auth/me"], userData);
      localStorage.removeItem("alternapp_offline_pending_transactions");
      // Save user data for offline access
      localStorage.setItem('alternapp_user', JSON.stringify(userData));
      setLocation("/dashboard");
    },
  });

  const registerMutation = useMutation({
    mutationFn: async ({ name, email, password }: { name: string; email: string; password: string }) => {
      const response = await apiRequest("POST", "/api/auth/register", { name, email, password });
      return response.json();
    },
    onSuccess: (userData) => {
      queryClient.setQueryData(["/api/auth/me"], userData);
      localStorage.removeItem("alternapp_offline_pending_transactions");
      // Save user data for offline access
      localStorage.setItem('alternapp_user', JSON.stringify(userData));
      setLocation("/dashboard");
    },
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/auth/logout");
    },
    onSuccess: () => {
      queryClient.setQueryData(["/api/auth/me"], null);
      queryClient.clear();
      // Clear offline data
      localStorage.removeItem('alternapp_user');
      localStorage.removeItem('alternapp_offline_user');
      localStorage.removeItem('alternapp_offline_transactions');
      localStorage.removeItem('alternapp_offline_exchange_rate');
      localStorage.removeItem('alternapp_offline_pending_transactions');
      setLocation("/");
    },
  });

  const login = async (email: string, password: string) => {
    await loginMutation.mutateAsync({ email, password });
  };

  const register = async (name: string, email: string, password: string) => {
    await registerMutation.mutateAsync({ name, email, password });
  };

  const logout = async () => {
    await logoutMutation.mutateAsync();
  };

  const refreshUser = () => {
    refetch();
  };

  // Save user data for offline access whenever it changes
  useEffect(() => {
    if (user) {
      localStorage.setItem('alternapp_user', JSON.stringify(user));
    }
  }, [user]);

  // Load offline user data if available and no network user
  useEffect(() => {
    if (!user && !isLoading) {
      const offlineUser = localStorage.getItem('alternapp_user');
      if (offlineUser) {
        try {
          const parsedUser = JSON.parse(offlineUser);
          // Don't set as authenticated, just store for offline reference
          localStorage.setItem('alternapp_offline_user', offlineUser);
        } catch (error) {
          console.error('Error parsing offline user data:', error);
        }
      }
    }
  }, [user, isLoading]);

  return (
    <AuthContext.Provider value={{
      user: user ?? null,
      isLoading,
      login,
      register,
      logout,
      refreshUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
