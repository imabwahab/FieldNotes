import type { Metadata } from "next";
import { getConfig } from "@/lib/config";
import { Logo } from "@/components/Logo";
import { LoginForm } from "@/components/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const cfg = getConfig();
  const title = cfg.ok ? cfg.config.siteTitle : "Fieldnotes";

  return (
    <main className="auth">
      <div className="auth__card">
        <Logo size={46} className="auth__logo" />
        <h1 className="auth__title">{title}</h1>
        <p className="auth__lead">Enter the password to continue.</p>
        <LoginForm next={typeof next === "string" ? next : "/"} />
      </div>
    </main>
  );
}
