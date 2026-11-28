import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Orbit } from "../../components/Decor";
import { EyeIcon, MapIcon } from "../../components/icons";
import { ErrorNote, Field } from "../../components/ui";
import { useAuth } from "./auth";

export function Login() {
  const { state, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const submit = useMutation({ mutationFn: () => login(email, password) });
  const [showPassword, setShowPassword] = useState(false);

  if (state.status === "in") {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? "/admin"} replace />;
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md animate-rise flex-col justify-center p-4">
      <div className="on-plum relative overflow-hidden rounded-t-[28px] bg-plum-900 px-6 py-7 text-white">
        <Orbit className="-top-16 -right-12 size-40" />
        <div className="relative space-y-3">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-magenta shadow-magenta">
            <MapIcon className="size-6" />
          </span>
          <h1 className="screen-title">Organiser login</h1>
          <p className="max-w-[15rem] text-[13px] text-on-dark-muted">
            Manage your events, schedules and venue maps.
          </p>
        </div>
      </div>
      <form
        className="space-y-4 rounded-b-[28px] border border-t-0 border-line-soft bg-white p-6 shadow-lift"
        onSubmit={(event) => {
          event.preventDefault();
          submit.mutate();
        }}
      >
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
        <div className="relative">
          <Field label="Password">
            <input
              className="input pr-14"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <button
            type="button"
            aria-pressed={showPassword}
            aria-label="Show password"
            onClick={() => setShowPassword(!showPassword)}
            className={`absolute right-0.5 bottom-0.5 flex size-11 items-center justify-center rounded-[12px] ${
              showPassword ? "text-magenta" : "text-muted hover:text-ink"
            }`}
          >
            <EyeIcon />
          </button>
        </div>
        <ErrorNote error={submit.error} />
        <button className="btn-primary min-h-12 w-full" disabled={submit.isPending}>
          {submit.isPending ? "Logging in…" : "Log in"}
        </button>
        <Link to="/" className="text-link w-full justify-center">
          Back to the public site
        </Link>
      </form>
    </main>
  );
}
