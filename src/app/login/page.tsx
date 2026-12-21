import type { Metadata } from "next";
import { getConfig } from "@/lib/config";
import { Logo } from "@/components/layout/Logo";
import { LoginForm } from "@/components/auth/LoginForm";
import { LuShieldCheck } from "react-icons/lu";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const cfg = getConfig();
  const title = cfg.ok ? cfg.config.siteTitle : "Fieldnotes";
  const withUsername = Boolean((process.env.SITE_USERNAME ?? "").trim());

  return (
    <main className="auth">
      <div className="auth__card">
        <Logo size={46} className="auth__logo" />
        <h1 className="auth__title">Welcome back</h1>
        <p className="auth__lead">Sign in to continue to {title}.</p>
        <LoginForm next={typeof next === "string" ? next : "/"} withUsername={withUsername} />
        <p className="auth__foot">
          <LuShieldCheck size={13} aria-hidden /> Private library · stays signed in for 30 days
        </p>
      </div>
    </main>
  );
}
