import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, type ReactNode } from "react";

import { Loader } from "../components/ui";
import { api, ApiError, SESSION_EXPIRED } from "../lib/api";
import type { StaffMe } from "../lib/types";

interface AuthValue {
  user: StaffMe | null;
  can: (permission: string) => boolean;
  refresh: () => Promise<unknown>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api.me();
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
        throw error;
      }
    },
    staleTime: 5 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    const onExpired = () => {
      client.clear();
      client.setQueryData(["me"], null);
    };
    window.addEventListener(SESSION_EXPIRED, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED, onExpired);
  }, [client]);

  if (me.isPending) return <Loader />;
  const user = me.data ?? null;
  const value: AuthValue = {
    user,
    can: (permission) => !!user?.permissions.includes(permission),
    refresh: () => me.refetch(),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth outside AuthProvider");
  return value;
}
