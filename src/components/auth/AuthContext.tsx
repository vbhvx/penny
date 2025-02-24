"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  defaultCurrency: string;
  locale?: string;
  timezone?: string;
  isDemo: boolean;
  onboardedAt?: string | null;
  onboardingStep?: number;
  emailVerifiedAt?: string | null;
  plan?: string;
  theme?: string;
  householdName?: string | null;
  region?: string | null;
  occupation?: string | null;
  passwordSet?: boolean;
  totpEnabledAt?: string | null;
  emailOtpEnabled?: boolean;
}

export interface ProfileUpdate {
  name?: string;
  defaultCurrency?: string;
  timezone?: string;
  locale?: string;
  theme?: "system" | "light" | "dark";
  householdName?: string;
  region?: string;
  occupation?: string;
  onboardingStep?: number;
  onboarded?: boolean;
}

interface AuthContextType {
  user: UserProfile | null;
  isLoading: boolean;
  login: (email: string, password: string, isDemo?: boolean) => Promise<void>;
  loginAsDemo: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateProfile: (update: ProfileUpdate) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = async () => {
    try {
      const res = await fetch("/api/v1/auth/me");
      if (res.ok) {
        const json = await res.json();
        setUser(json.data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email: string, password: string, isDemo = false) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, isDemoLogin: isDemo }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || "Login failed");
      }

      setUser(json.data.user);
      // A full navigation so the server layouts re-check the new session (onboarding gate, etc).
      window.location.assign("/dashboard");
    } finally {
      setIsLoading(false);
    }
  };

  const loginAsDemo = async () => {
    await login("demo@penny.finance", "DemoUser123!", true);
  };

  const updateProfile = async (update: ProfileUpdate) => {
    const res = await fetch("/api/v1/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(update),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error?.message || "Could not save your profile");
    setUser(json.data.user);
  };

  const logout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setUser(null);
    window.location.assign("/login");
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        loginAsDemo,
        logout,
        refreshUser,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

