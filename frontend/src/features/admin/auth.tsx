import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import * as api from "../../api/admin";
import { Loading } from "../../components/ui";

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

export function RequireAuth() {
  const { state, logout } = useAuth();
  const location = useLocation();

  if (state.status === "unknown") return <Loading />;
  if (state.status === "out") {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }
  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2 text-sm">
          <Link to="/admin" className="font-bold">
            Organiser
          </Link>
          <Link to="/" className="text-slate-600 hover:underline">
            Public site
          </Link>
          <span className="ml-auto text-slate-500">{state.email}</span>
          <button className="btn-secondary" onClick={() => void logout()}>
            Log out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4">
        <Outlet />
      </main>
    </>
  );
}
