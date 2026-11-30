"use client";

import { useId, useState } from "react";
import { LuArrowRight, LuEye, LuEyeOff, LuLoaderCircle, LuLock, LuUser } from "react-icons/lu";

/** Only follow same-origin absolute paths, never an open redirect. */
function safeNext(next: string): string {
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

/**
 * The sign-in form. Labelled fields with icons, a show/hide toggle on the
 * password, a Caps Lock warning, and a username field when SITE_USERNAME is
 * configured. Real autocomplete hints, so password managers fill it in.
 */
export function LoginForm({ next, withUsername }: { next: string; withUsername: boolean }) {
  const ids = useId();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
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
        body: JSON.stringify(withUsername ? { username, password } : { password }),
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

  const onKey = (e: React.KeyboardEvent) => setCapsLock(e.getModifierState?.("CapsLock") ?? false);
  const canSubmit = !loading && password.length > 0 && (!withUsername || username.trim().length > 0);

  return (
    <form className="auth__form" onSubmit={onSubmit} noValidate>
      {withUsername ? (
        <div className="auth__field">
          <label htmlFor={`${ids}-user`} className="auth__label">
            Username
          </label>
          <div className="auth__control">
            <LuUser size={16} aria-hidden className="auth__icon" />
            <input
              id={`${ids}-user`}
              type="text"
              className="auth__input auth__input--icon"
              placeholder="Your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(error)}
            />
          </div>
        </div>
      ) : null}

      <div className="auth__field">
        <label htmlFor={`${ids}-pass`} className="auth__label">
          Password
        </label>
        <div className="auth__control">
          <LuLock size={16} aria-hidden className="auth__icon" />
          <input
            id={`${ids}-pass`}
            type={visible ? "text" : "password"}
            className="auth__input auth__input--icon auth__input--toggle"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={onKey}
            onKeyUp={onKey}
            autoFocus={!withUsername}
            autoComplete="current-password"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${ids}-err` : undefined}
          />
          <button
            type="button"
            className="auth__reveal"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Hide password" : "Show password"}
            aria-pressed={visible}
            title={visible ? "Hide password" : "Show password"}
          >
            {visible ? <LuEyeOff size={17} aria-hidden /> : <LuEye size={17} aria-hidden />}
          </button>
        </div>
        {capsLock ? <p className="auth__hint">Caps Lock is on.</p> : null}
      </div>

      {error ? (
        <p id={`${ids}-err`} className="auth__error" role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" className="auth__submit" disabled={!canSubmit}>
        {loading ? (
          <LuLoaderCircle className="auth__spin" size={16} aria-hidden />
        ) : (
          <>
            Sign in <LuArrowRight size={16} aria-hidden />
          </>
        )}
      </button>
    </form>
  );
}
