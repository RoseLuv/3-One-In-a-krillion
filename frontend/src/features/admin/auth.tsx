import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import * as api from "../../api/admin";
import { Loading } from "../../components/ui";
import { AdminHeader } from "./AdminHeader";

type AuthState = { status: "unknown" } | { status: "out" } | { status: "in"; email: string };

interface AuthContextValue {
  state: AuthState;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "unknown" });
  const queryClient = useQueryClient();

  useEffect(() => {
    api.onSignedOut(() => {
      queryClient.removeQueries({ queryKey: ["admin"] });
      setState({ status: "out" });
    });
    // Do not let a slow restore overwrite a login that happened meanwhile.
    const restore = (next: AuthState) =>
      setState((current) => (current.status === "unknown" ? next : current));
    api
      .refreshSession()
      .then((result) =>
        restore(result ? { status: "in", email: result.email } : { status: "out" }),
      )
      .catch(() => restore({ status: "out" }));
  }, [queryClient]);

  const value: AuthContextValue = {
    state,
    async login(email, password) {
      const result = await api.login(email, password);
      setState({ status: "in", email: result.email });
    },
    async logout() {
      await api.logout();
      queryClient.removeQueries({ queryKey: ["admin"] });
      setState({ status: "out" });
    },
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}

/** `bare` leaves out the organiser header, for a page that visitors look at. */
export function RequireAuth({ bare = false }: { bare?: boolean }) {
  const { state, logout } = useAuth();
  const location = useLocation();

  if (state.status === "unknown") return <Loading />;
  if (state.status === "out") {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }
  if (bare) return <Outlet />;
  return (
    <>
      <AdminHeader email={state.email} onLogout={() => void logout()} />
      {/* Each page sets its own padding: the wizard needs a full-height sidebar. */}
      <Outlet />
    </>
  );
}
