"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LuLoaderCircle, LuX } from "react-icons/lu";

/**
 * A small dialog with one name field, shared by "Rename topic" and "Rename
 * note". `onSubmit` returns an error message to show under the field, or null
 * when the rename went through (the caller then navigates away).
 */
export function RenameDialog({
  title,
  label,
  initialValue,
  suffix,
  hint,
  onSubmit,
  onClose,
}: {
  title: string;
  label: string;
  initialValue: string;
  /** Fixed ending shown after the field, e.g. ".md". */
  suffix?: string;
  hint?: string;
  onSubmit: (value: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const ids = useId();
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Select the current name once, when the dialog opens.
  useEffect(() => {
    input.current?.select();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const trimmed = value.trim();
  const unchanged = trimmed === initialValue;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !trimmed || unchanged) return;
    setBusy(true);
    setError(null);
    const err = await onSubmit(trimmed);
    setBusy(false);
    if (err) {
      setError(err);
      input.current?.focus();
    }
  };

  return (
    <div
      className="palette-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form className="palette upload rename" role="dialog" aria-modal="true" aria-labelledby={`${ids}-title`} onSubmit={submit}>
        <div className="upload__head">
          <h2 id={`${ids}-title`} className="upload__title">
            {title}
          </h2>
          <button type="button" className="upload__close" onClick={onClose} disabled={busy} aria-label="Close">
            <LuX size={18} aria-hidden />
          </button>
        </div>

        <div className="upload__body">
          <div className="upload__field">
            <label htmlFor={`${ids}-name`}>{label}</label>
            <div className="rename__row">
              <input
                ref={input}
                id={`${ids}-name`}
                className="auth__input"
                value={value}
                disabled={busy}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(null);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${ids}-err` : hint ? `${ids}-hint` : undefined}
                autoComplete="off"
                spellCheck={false}
              />
              {suffix ? <span className="rename__suffix">{suffix}</span> : null}
            </div>
          </div>
          {error ? (
            <p id={`${ids}-err`} className="form-error" role="alert">
              {error}
            </p>
          ) : hint ? (
            <p id={`${ids}-hint`} className="rename__hint">
              {hint}
            </p>
          ) : null}
        </div>

        <div className="upload__foot">
          <span className="upload__note">Renaming makes one commit to your notes repo.</span>
          <button type="submit" className="btn-primary" disabled={busy || !trimmed || unchanged}>
            {busy ? <LuLoaderCircle size={15} className="auth__spin" aria-hidden /> : null}
            Rename
          </button>
        </div>
      </form>
    </div>
  );
}
