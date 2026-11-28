import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ErrorNote, Field } from "../../components/ui";
import { useAuth } from "./auth";

export function Login() {
  const { state, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const submit = useMutation({ mutationFn: () => login(email, password) });

  if (state.status === "in") {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? "/admin"} replace />;
  }

  return (
    <main className="mx-auto max-w-sm p-4 pt-16">
      <form
        className="card space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit.mutate();
        }}
      >
        <h1 className="text-xl font-bold">Organiser login</h1>
        <Field label="Email">
          <input
            className="input"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password">
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <ErrorNote error={submit.error} />
        <button className="btn-primary w-full" disabled={submit.isPending}>
          Log in
        </button>
      </form>
    </main>
  );
}
