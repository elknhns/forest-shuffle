import React from "react";

import { AuthPage } from "../components/auth-page";

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  return <AuthPage mode="login" searchParams={searchParams} />;
}
