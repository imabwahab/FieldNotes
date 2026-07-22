"use client";

import { useState } from "react";
import { LuArrowRight, LuLoaderCircle } from "react-icons/lu";

/** Only follow same-origin absolute paths, never an open redirect. */
function safeNext(next: string): string {
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function LoginForm({ next }: { next: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        // Full navigation so the new cookie is sent with the next request.
        window.location.href = safeNext(next);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Incorrect password.");
    } catch {
      setError("Something went wrong. Please try again.");
    }
    setLoading(false);
  };

  return (
    <form className="auth__form" onSubmit={onSubmit}>
      <input
        type="password"
        className="auth__input"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoFocus
        autoComplete="current-password"
        aria-label="Password"
      />
      {error ? (
        <p className="auth__error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="auth__submit" disabled={loading || !password}>
        {loading ? (
          <LuLoaderCircle className="auth__spin" size={16} aria-hidden />
        ) : (
          <>
            Continue <LuArrowRight size={16} aria-hidden />
          </>
        )}
      </button>
    </form>
  );
}
