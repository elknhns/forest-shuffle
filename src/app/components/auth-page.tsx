import { redirect } from "next/navigation";
import React from "react";

import { getCurrentUser } from "../../auth/server";
import { safeNextPath } from "../../auth/session";
import { AuthForm } from "./auth-form";
import styles from "./auth.module.css";
import { SiteHeader } from "./site-header";

const texts = {
  login: { title: "Welcome back", explanation: "Sign in to find your games on any device. Games you started as a guest come with you." },
  register: { title: "Keep your forests", explanation: "An account remembers your games on every device. The ones you started as a guest stay yours." }
};

type AuthPageProps = { mode: "login" | "register"; searchParams: Promise<{ error?: string; next?: string }> };

export async function AuthPage({ mode, searchParams }: AuthPageProps) {
  const { error, next } = await searchParams;
  const user = await getCurrentUser();
  if (user && !user.isGuest) {
    redirect(safeNextPath(next));
  }
  const { title, explanation } = texts[mode];
  return (
    <>
      <SiteHeader user={user} />
      <main className={`page ${styles.page}`}>
        <h1 className="display">{title}</h1>
        <p>{explanation}</p>
        <AuthForm error={error} mode={mode} nextPath={safeNextPath(next)} />
      </main>
    </>
  );
}
