"use client";

import { LuLogOut } from "react-icons/lu";

/** Clears the session and returns to the login page. Shown only when the gate is on. */
export function SignOutButton() {
  const onClick = async () => {
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  };
  return (
    <button type="button" className="signout-btn" onClick={onClick} aria-label="Sign out" title="Sign out">
      <LuLogOut size={18} aria-hidden />
    </button>
  );
}
