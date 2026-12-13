"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { UserEntitlements } from "@/lib/auth/quotas";
import { authClient } from "@/lib/auth/client";

export interface ClientAuthUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  role: string | null;
  emailVerified: boolean;
}

export interface GuestDemoChatState {
  used: number;
  limit: number;
  remaining: number;
}

export interface ArdyClientSession {
  authConfigured: boolean;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  user: ClientAuthUser | null;
  entitlements: UserEntitlements;
  guestDemoChat: GuestDemoChatState | null;
}

interface AuthSessionContextValue {
  session: ArdyClientSession;
  loading: boolean;
  refreshSession: () => Promise<ArdyClientSession | null>;
  setGuestDemoChat: (next: GuestDemoChatState) => void;
  signOut: () => Promise<void>;
  getSignInHref: (mode?: "sign-in" | "sign-up") => string;
}

const DEFAULT_GUEST_SESSION: ArdyClientSession = {
  authConfigured: true,
  isAuthenticated: false,
  isSuperAdmin: false,
  user: null,
  entitlements: {
    planTier: "GUEST",
    maxFields: 0,
    maxAreaHectares: 0,
    forceRefreshCooldownMinutes: 9999,
    dailyLiveScans: 0,
    dailyAiMessages: 3,
    guestDemoChatLimit: 3,
    canCreateFields: false,
    canManageDemoFields: false,
    canForceRefresh: false,
    canPersistChat: false,
  },
  guestDemoChat: { used: 0, limit: 3, remaining: 3 },
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ArdyClientSession>(DEFAULT_GUEST_SESSION);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async (): Promise<ArdyClientSession | null> => {
    try {
      const res = await fetch("/api/session", { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as ArdyClientSession;
      setSession(data);
      return data;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/session", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<ArdyClientSession>) : null))
      .then((data) => {
        if (active && data) setSession(data);
      })
      .catch(() => {
        // Keep safe guest fallback if session fetch fails transiently
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const setGuestDemoChat = useCallback((next: GuestDemoChatState) => {
    setSession((prev) => ({
      ...prev,
      guestDemoChat: next,
    }));
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authClient.signOut();
    } catch {
      // Ignore transport errors and still refresh session
    }
    await refreshSession();
  }, [refreshSession]);

  const getSignInHref = useCallback((mode: "sign-in" | "sign-up" = "sign-in") => {
    if (typeof window === "undefined") return `/auth/${mode}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (!current || current === "/app" || current.startsWith("/auth/")) {
      return `/auth/${mode}`;
    }
    return `/auth/${mode}?redirectTo=${encodeURIComponent(current)}`;
  }, []);

  return (
    <AuthSessionContext.Provider
      value={{
        session,
        loading,
        refreshSession,
        setGuestDemoChat,
        signOut,
        getSignInHref,
      }}
    >
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useArdySession(): AuthSessionContextValue {
  const ctx = useContext(AuthSessionContext);
  if (!ctx) {
    return {
      session: DEFAULT_GUEST_SESSION,
      loading: false,
      refreshSession: async () => null,
      setGuestDemoChat: () => {},
      signOut: async () => {},
      getSignInHref: (mode = "sign-in") => `/auth/${mode}`,
    };
  }
  return ctx;
}
